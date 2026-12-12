"""ShelfMon FastAPI Backend — ML Price Analytics, Shrinkflation Detection & Gamified Scanner."""

from __future__ import annotations

import json
import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, Any, Literal

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from account_routes import optional_user, router
from database import get_connection, init_db
from ml.anomaly_detector import evaluate_price_anomaly
from ml.shrinkflation_forecaster import detect_shrinkflation, forecast_unit_price_trend
from ml.sku_matcher import match_product_sku
from services.accounts import AccountError
from services.catalog import load_catalog, suggest
from services.creature_generator import generate_creature
from services.scans import check_scan, save_scan
from services.tag_reader import read_tag
from services.vision_ocr import extract_product_from_image, parse_spoken_or_text_entry

load_dotenv()

ML_ARTIFACTS = Path(__file__).resolve().parent / "ml" / "artifacts"


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="ShelfMon AI & ML API",
    description="Gamified AI-Powered Crowdsourced Retail Price & Shrinkflation Tracker",
    version="1.0.0",
    lifespan=lifespan,
)

origins = os.getenv("CORS_ORIGINS", "*").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in origins] if origins != ["*"] else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.exception_handler(AccountError)
def account_error(_: Request, error: AccountError) -> JSONResponse:
    return JSONResponse({"detail": error.message}, error.status)


class ManualScanRequest(BaseModel):
    transcript_or_note: str = Field("", description="Optional spoken transcript or quick note")
    product_name: str | None = None
    brand: str | None = None
    category: str | None = None
    price: float | None = None
    net_weight: float | None = None
    unit: str | None = None
    barcode: str | None = None
    store_name: str = Field("Neighborhood Sari-Sari Store", min_length=1)
    store_tier: str = Field("sari_sari", pattern="^(supermarket|convenience_store|sari_sari)$")
    source_mode: str = Field("quick_tap")
    latitude: float | None = None
    longitude: float | None = None


def _rows_to_dicts(rows: list[Any]) -> list[dict[str, Any]]:
    return [dict(r) for r in rows]


def _process_verified_scan(
    extracted: dict[str, Any],
    store_name: str,
    store_tier: str,
    source_mode: str,
    latitude: float | None = None,
    longitude: float | None = None,
) -> dict[str, Any]:
    conn = get_connection()
    try:
        products = _rows_to_dicts(conn.execute("SELECT * FROM products ORDER BY id ASC").fetchall())
        match = match_product_sku(
            query_name=extracted["product_name"],
            products=products,
            barcode=extracted.get("barcode"),
        )

        if match.product is None:
            # Auto-register newly discovered SKU into catalog
            cur = conn.execute(
                """
                INSERT INTO products (canonical_name, brand, category, baseline_weight, unit, barcode)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    extracted["product_name"],
                    extracted.get("brand") or "Local",
                    extracted.get("category") or "Pantry",
                    float(extracted["net_weight"]),
                    extracted["unit"],
                    extracted.get("barcode"),
                ),
            )
            conn.commit()
            product = dict(conn.execute("SELECT * FROM products WHERE id = ?", (cur.lastrowid,)).fetchone())
        else:
            product = match.product

        pid = int(product["id"])
        hist_rows = _rows_to_dicts(
            conn.execute(
                "SELECT * FROM price_logs WHERE product_id = ? AND is_rejected_spam = 0 ORDER BY created_at ASC",
                (pid,),
            ).fetchall()
        )
        hist_unit_prices = [float(r["unit_price"]) for r in hist_rows]
        baseline_unit_price = hist_unit_prices[0] if hist_unit_prices else None

        price = float(extracted["price"])
        net_weight = float(extracted["net_weight"])
        unit_price = round(price / max(net_weight, 1e-6), 4)

        anomaly = evaluate_price_anomaly(unit_price, hist_unit_prices)
        shrink = detect_shrinkflation(
            current_weight=net_weight,
            baseline_weight=float(product["baseline_weight"]),
            current_price=price,
            baseline_unit_price=baseline_unit_price,
        )

        now_iso = datetime.now(timezone.utc).isoformat()
        log_cur = conn.execute(
            """
            INSERT INTO price_logs (
                product_id, store_name, store_tier, price, net_weight, unit,
                unit_price, source_mode, is_anomaly, anomaly_reason,
                is_rejected_spam, is_shrinkflation, z_score, latitude, longitude, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                pid,
                store_name.strip(),
                store_tier,
                price,
                net_weight,
                extracted["unit"],
                unit_price,
                source_mode,
                1 if anomaly.is_anomaly else 0,
                anomaly.reason,
                1 if anomaly.is_rejected_spam else 0,
                1 if shrink.is_shrinkflation else 0,
                anomaly.z_score,
                latitude,
                longitude,
                now_iso,
            ),
        )
        log_id = int(log_cur.lastrowid)

        spawned_creature = None
        if not anomaly.is_rejected_spam:
            creature_data = generate_creature(
                product_name=product["canonical_name"],
                category=product["category"],
                store_tier=store_tier,
                is_shrinkflation=shrink.is_shrinkflation,
                is_anomaly=anomaly.is_anomaly,
                unit_price=unit_price,
                weight_drop_pct=shrink.weight_drop_pct,
            )
            c_cur = conn.execute(
                """
                INSERT INTO creatures (
                    product_id, price_log_id, name, element, rarity, is_mutant,
                    hp, attack, defense, speed, lore, svg_dna, store_tier, captured_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    pid,
                    log_id,
                    creature_data["name"],
                    creature_data["element"],
                    creature_data["rarity"],
                    creature_data["is_mutant"],
                    creature_data["hp"],
                    creature_data["attack"],
                    creature_data["defense"],
                    creature_data["speed"],
                    creature_data["lore"],
                    creature_data["svg_dna"],
                    store_tier,
                    now_iso,
                ),
            )
            creature_data["id"] = int(c_cur.lastrowid)
            creature_data["product_name"] = product["canonical_name"]
            creature_data["captured_at"] = now_iso
            spawned_creature = creature_data

        conn.commit()
        return {
            "status": "rejected_spam" if anomaly.is_rejected_spam else "verified",
            "extracted": extracted,
            "sku_match": {
                "product_id": pid,
                "canonical_name": product["canonical_name"],
                "category": product["category"],
                "similarity": match.similarity,
                "matched_by": match.matched_by,
                "is_new_sku": match.is_new_sku,
            },
            "ml_analysis": {
                "unit_price": unit_price,
                "unit": extracted["unit"],
                "anomaly": {
                    "is_anomaly": anomaly.is_anomaly,
                    "is_rejected_spam": anomaly.is_rejected_spam,
                    "z_score": anomaly.z_score,
                    "isolation_score": anomaly.isolation_score,
                    "iqr_bounds": anomaly.iqr_bounds,
                    "reason": anomaly.reason,
                    "method": anomaly.method,
                },
                "shrinkflation": {
                    "is_shrinkflation": shrink.is_shrinkflation,
                    "baseline_weight": shrink.baseline_weight,
                    "current_weight": shrink.current_weight,
                    "weight_drop_pct": shrink.weight_drop_pct,
                    "effective_inflation_pct": shrink.effective_inflation_pct,
                    "summary": shrink.summary,
                },
            },
            "creature": spawned_creature,
        }
    finally:
        conn.close()


@app.get("/api/health")
def health() -> dict[str, Any]:
    conn = get_connection()
    try:
        products_count = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
        logs_count = conn.execute("SELECT COUNT(*) FROM price_logs").fetchone()[0]
        creatures_count = conn.execute("SELECT COUNT(*) FROM creatures").fetchone()[0]
        gemini_configured = bool(os.getenv("GEMINI_API_KEY", "").strip())
        return {
            "status": "ok",
            "gemini_mode": "live" if gemini_configured else "demo_fallback",
            "ml_models": [
                "TF-IDF Char N-Gram + Cosine Similarity (SKU Matching)",
                "Isolation Forest + Z-Score / IQR (Anomaly & Spam Filtering)",
                "Linear Regression (30-Day Unit-Price Forecasting)",
            ],
            "counts": {
                "products": products_count,
                "price_logs": logs_count,
                "creatures": creatures_count,
            },
        }
    finally:
        conn.close()


@app.get("/api/demo/presets")
def demo_presets() -> list[dict[str, Any]]:
    """Curated realistic scan scenarios for smooth live mobile classroom demos."""
    return [
        {
            "id": "canton-shrink",
            "label": "Lucky Me! Pancit Canton (60g Shrinkflation)",
            "store_name": "Aling Nena Sari-Sari",
            "store_tier": "sari_sari",
            "product_name": "LM Pancit Canton Chili 60g",
            "brand": "Lucky Me!",
            "category": "Instant Noodles",
            "price": 17.50,
            "net_weight": 60.0,
            "unit": "g",
            "description": "Demonstrates TF-IDF matching ('LM' -> Lucky Me!), Shrinkflation Mutant spawn (80g -> 60g), and normal price check.",
        },
        {
            "id": "nescafe-spike",
            "label": "Nescafe Twin Pack (Price Spike Anomaly)",
            "store_name": "7-Eleven Night Shift",
            "store_tier": "convenience_store",
            "product_name": "Neskafe Creamy White Twin Pack",
            "brand": "Nescafe",
            "category": "Coffee & Beverages",
            "price": 27.00,
            "net_weight": 52.0,
            "unit": "g",
            "description": "Triggers Isolation Forest + Z-Score anomaly warning while spawning an Inflation Apex creature.",
        },
        {
            "id": "spam-guard",
            "label": "Spam / Troll Entry Test (₱999 Noodle)",
            "store_name": "Fake Store Test",
            "store_tier": "sari_sari",
            "product_name": "Lucky Me Pancit Canton Chilimansi",
            "brand": "Lucky Me!",
            "category": "Instant Noodles",
            "price": 999.00,
            "net_weight": 60.0,
            "unit": "g",
            "description": "Tests ML anti-spam guard: Isolation Forest + Z-Score rejects unrealistic outlier before it corrupts averages.",
        },
    ]


@app.post("/api/scan/image")
async def scan_image(
    file: UploadFile = File(...),
    store_name: str = Form("Local Store"),
    store_tier: str = Form("supermarket"),
    hint_text: str = Form(""),
    latitude: float | None = Form(None),
    longitude: float | None = Form(None),
) -> dict[str, Any]:
    if store_tier not in ("supermarket", "convenience_store", "sari_sari"):
        raise HTTPException(status_code=400, detail="Invalid store_tier")

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded image is empty")

    try:
        extracted = await extract_product_from_image(
            image_bytes=image_bytes,
            mime_type=file.content_type or "image/jpeg",
            filename=file.filename or "",
            hint_text=hint_text,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return _process_verified_scan(
        extracted=extracted,
        store_name=store_name,
        store_tier=store_tier,
        source_mode="camera_vision",
        latitude=latitude,
        longitude=longitude,
    )


@app.post("/api/scan/manual")
def scan_manual(req: ManualScanRequest) -> dict[str, Any]:
    if req.product_name and req.price and req.net_weight:
        extracted = {
            "product_name": req.product_name.strip(),
            "brand": (req.brand or req.product_name.split()[0]).strip(),
            "category": req.category or "Pantry",
            "net_weight": float(req.net_weight),
            "unit": (req.unit or "g").lower(),
            "price": float(req.price),
            "barcode": req.barcode,
            "confidence": 0.96,
            "extractor": req.source_mode,
            "notes": "Submitted via quick-tap / structured scanner.",
        }
    elif req.transcript_or_note.strip():
        extracted = parse_spoken_or_text_entry(req.transcript_or_note)
        if extracted["price"] <= 0:
            raise HTTPException(
                status_code=422,
                detail="Could not detect price in voice/note input. Try e.g. 'Lucky Me Pancit Canton 60g 17 pesos'.",
            )
    else:
        raise HTTPException(status_code=400, detail="Provide either transcript_or_note or structured product fields.")

    return _process_verified_scan(
        extracted=extracted,
        store_name=req.store_name,
        store_tier=req.store_tier,
        source_mode=req.source_mode,
        latitude=req.latitude,
        longitude=req.longitude,
    )


@app.get("/api/products")
def list_products(q: str = "", tier: str = "all") -> list[dict[str, Any]]:
    conn = get_connection()
    try:
        products = _rows_to_dicts(conn.execute("SELECT * FROM products ORDER BY canonical_name ASC").fetchall())
        results: list[dict[str, Any]] = []

        for p in products:
            if q.strip():
                needle = q.strip().lower()
                if needle not in p["canonical_name"].lower() and needle not in p["category"].lower() and needle not in p["brand"].lower():
                    continue

            query = "SELECT * FROM price_logs WHERE product_id = ? AND is_rejected_spam = 0"
            params: list[Any] = [p["id"]]
            if tier in ("supermarket", "convenience_store", "sari_sari"):
                query += " AND store_tier = ?"
                params.append(tier)
            query += " ORDER BY created_at DESC"

            logs = _rows_to_dicts(conn.execute(query, params).fetchall())
            if not logs:
                continue

            best_log = min(logs, key=lambda l: float(l["unit_price"]))
            avg_unit = sum(float(l["unit_price"]) for l in logs) / len(logs)
            avg_price = sum(float(l["price"]) for l in logs) / len(logs)
            latest_weight = float(logs[0]["net_weight"])
            has_shrink = any(int(l["is_shrinkflation"]) == 1 for l in logs)

            tier_averages: dict[str, float] = {}
            for t in ("supermarket", "convenience_store", "sari_sari"):
                t_logs = [float(l["unit_price"]) for l in logs if l["store_tier"] == t]
                if t_logs:
                    tier_averages[t] = round(sum(t_logs) / len(t_logs), 4)

            results.append(
                {
                    **p,
                    "log_count": len(logs),
                    "latest_weight": latest_weight,
                    "avg_price": round(avg_price, 2),
                    "avg_unit_price": round(avg_unit, 4),
                    "lowest_price": round(float(best_log["price"]), 2),
                    "lowest_unit_price": round(float(best_log["unit_price"]), 4),
                    "best_store_name": best_log["store_name"],
                    "best_store_tier": best_log["store_tier"],
                    "has_shrinkflation": has_shrink,
                    "tier_unit_averages": tier_averages,
                }
            )

        return results
    finally:
        conn.close()


@app.get("/api/products/{product_id}/analytics")
def product_analytics(product_id: int) -> dict[str, Any]:
    conn = get_connection()
    try:
        prod_row = conn.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
        if not prod_row:
            raise HTTPException(status_code=404, detail="Product not found")
        product = dict(prod_row)

        all_logs = _rows_to_dicts(
            conn.execute(
                "SELECT * FROM price_logs WHERE product_id = ? ORDER BY created_at ASC",
                (product_id,),
            ).fetchall()
        )
        valid_logs = [l for l in all_logs if not l["is_rejected_spam"]]
        forecast = forecast_unit_price_trend(valid_logs, forecast_days=30)

        tier_breakdown: list[dict[str, Any]] = []
        tier_labels = {
            "supermarket": "Supermarket",
            "convenience_store": "Convenience",
            "sari_sari": "Sari-Sari",
        }
        for tier_key, label in tier_labels.items():
            t_logs = [l for l in valid_logs if l["store_tier"] == tier_key]
            if t_logs:
                tier_breakdown.append(
                    {
                        "tier": tier_key,
                        "label": label,
                        "avg_price": round(sum(float(l["price"]) for l in t_logs) / len(t_logs), 2),
                        "avg_unit_price": round(sum(float(l["unit_price"]) for l in t_logs) / len(t_logs), 4),
                        "samples": len(t_logs),
                    }
                )

        # Plain-language consumer insight
        cheapest_tier = min(tier_breakdown, key=lambda x: x["avg_unit_price"]) if tier_breakdown else None
        shrink_logs = [l for l in valid_logs if l["is_shrinkflation"]]
        if shrink_logs:
            latest_w = float(shrink_logs[-1]["net_weight"])
            drop_pct = ((float(product["baseline_weight"]) - latest_w) / float(product["baseline_weight"])) * 100
            insight = (
                f"Shrinkflation Alert: Net weight dropped {drop_pct:.1f}% "
                f"({product['baseline_weight']:g}{product['unit']} -> {latest_w:g}{product['unit']}). "
            )
        else:
            insight = f"{product['canonical_name']} maintains its standard {product['baseline_weight']:g}{product['unit']} pack size. "

        if cheapest_tier:
            insight += (
                f"Best average unit value is in {cheapest_tier['label']} stores "
                f"(₱{cheapest_tier['avg_unit_price']:.3f}/{product['unit']}). "
            )
        insight += (
            f"ML Regression projects a {forecast['predicted_change_pct']:+.1f}% "
            f"unit-price shift over the next 30 days ({forecast['trend_direction']})."
        )

        chart_history = [
            {
                "date": l["created_at"][:10],
                "unit_price": round(float(l["unit_price"]), 4),
                "price": round(float(l["price"]), 2),
                "net_weight": float(l["net_weight"]),
                "store_name": l["store_name"],
                "store_tier": l["store_tier"],
                "is_anomaly": bool(l["is_anomaly"]),
                "is_shrinkflation": bool(l["is_shrinkflation"]),
            }
            for l in valid_logs
        ]

        return {
            "product": product,
            "chart_history": chart_history,
            "tier_breakdown": tier_breakdown,
            "forecast": forecast,
            "rejected_spam_count": len([l for l in all_logs if l["is_rejected_spam"]]),
            "anomaly_count": len([l for l in valid_logs if l["is_anomaly"]]),
            "consumer_insight": insight,
        }
    finally:
        conn.close()


@app.get("/api/shelfdex")
def list_shelfdex() -> list[dict[str, Any]]:
    conn = get_connection()
    try:
        rows = _rows_to_dicts(
            conn.execute(
                """
                SELECT c.*, p.canonical_name AS product_name, p.category
                FROM creatures c
                JOIN products p ON p.id = c.product_id
                ORDER BY c.id DESC
                """
            ).fetchall()
        )
        for row in rows:
            row["svg_dna_obj"] = json.loads(row["svg_dna"])
        return rows
    finally:
        conn.close()


@app.get("/api/catalog")
def catalog() -> list[dict[str, Any]]:
    """Real DTI and SM Markets products, with their price check, pack changes and SRP history."""
    return load_catalog()


@app.get("/api/catalog/suggest")
def catalog_suggest(q: str = "") -> list[str]:
    """Ids of the closest products when a search finds nothing, for example after a typo."""
    return suggest(q[:100], load_catalog())


class TagWord(BaseModel):
    text: str = Field(max_length=100)
    height: float = Field(ge=0)


class TagLine(BaseModel):
    text: str = Field(max_length=300)
    words: list[TagWord] = Field(max_length=60)


class TagText(BaseModel):
    lines: list[TagLine] = Field(max_length=100)


class Scan(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    product_id: str | None = Field(None, max_length=20)
    product_name: str = Field(min_length=2, max_length=120)
    size: str = Field("", max_length=20)
    pieces: int = Field(1, ge=1, le=500)
    price: float = Field(gt=0, le=100_000)
    store: str = Field(min_length=2, max_length=80)
    seen: Literal["shelf", "online"]
    source: Literal["camera", "gallery", "typed"]
    confirmed: bool = False  # the shopper checked a price we thought was a mistake


@app.post("/api/scans/read")
def read_price_tag(tag: TagText) -> dict[str, Any]:
    """Find the price, size and likely products in the text of a price tag."""
    return read_tag(tag.model_dump()["lines"], load_catalog())


@app.post("/api/scans")
def add_scan(scan: Scan, user: Annotated[dict[str, Any] | None, Depends(optional_user)]) -> dict[str, Any]:
    """Judge a scanned price and save it for review. Guests can scan too."""
    product = None
    if scan.product_id:
        product = next((p for p in load_catalog() if p["id"] == scan.product_id), None)
        if product is None:
            raise HTTPException(404, "We don't have that product.")
    data = scan.model_dump()
    result = check_scan(data, product)
    saved = result["flag"] != "unlikely" or scan.confirmed
    if saved:
        save_scan(data, result, user["id"] if user else None)
    return result | {"saved": saved}


@app.get("/api/ml/training-report")
def ml_training_report() -> dict[str, Any]:
    """Latest progress and results from ml/train_model.py and the SRP-increase experiment."""

    def read(name: str) -> dict[str, Any] | None:
        path = ML_ARTIFACTS / name
        return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None

    return {
        "training": read("training_report.json"),
        "sm_test": read("sm_test.json"),
        "experiment": read("srp_increase_experiment.json"),
    }


@app.get("/api/ml/metrics")
def ml_metrics() -> dict[str, Any]:
    """Transparency endpoint summarizing all active ML models and recent anomaly checks."""
    conn = get_connection()
    try:
        products = _rows_to_dicts(conn.execute("SELECT * FROM products").fetchall())
        recent_logs = _rows_to_dicts(
            conn.execute(
                """
                SELECT l.id, p.canonical_name, l.store_name, l.store_tier, l.price,
                       l.net_weight, l.unit, l.unit_price, l.is_anomaly, l.is_rejected_spam,
                       l.is_shrinkflation, l.z_score, l.anomaly_reason, l.created_at
                FROM price_logs l
                JOIN products p ON p.id = l.product_id
                ORDER BY l.id DESC
                LIMIT 10
                """
            ).fetchall()
        )

        forecasts = []
        for p in products:
            logs = _rows_to_dicts(
                conn.execute(
                    "SELECT * FROM price_logs WHERE product_id = ? AND is_rejected_spam = 0 ORDER BY created_at ASC",
                    (p["id"],),
                ).fetchall()
            )
            f = forecast_unit_price_trend(logs)
            forecasts.append(
                {
                    "product_id": p["id"],
                    "product_name": p["canonical_name"],
                    "unit": p["unit"],
                    **f,
                }
            )

        return {
            "pipeline": [
                {
                    "name": "SKU Fuzzy Matcher",
                    "algorithm": "TF-IDF (char_wb 2-4 n-grams) + Cosine Similarity",
                    "library": "scikit-learn",
                    "catalog_size": len(products),
                },
                {
                    "name": "Outlier & Spam Filter",
                    "algorithm": "Isolation Forest (80 trees) + Z-Score + IQR Bounds",
                    "library": "scikit-learn + NumPy",
                    "spam_threshold_z": 3.5,
                },
                {
                    "name": "Inflation Trend Forecaster",
                    "algorithm": "Ordinary Least Squares Linear Regression (30-day horizon)",
                    "library": "scikit-learn",
                    "tracked_skus": len(forecasts),
                },
            ],
            "sku_forecasts": forecasts,
            "recent_decisions": recent_logs,
        }
    finally:
        conn.close()
