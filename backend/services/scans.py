"""Check a shelf price a shopper scanned, then save it for review.

A saved scan starts as "pending". Only scans an admin or store owner approves may be shown as
store prices or used to train the model.
"""

from __future__ import annotations

from datetime import datetime, timezone
from statistics import median
from typing import Any

from database import get_connection
from ml.anomaly_detector import evaluate_price_anomaly
from ml.sm_products import parse_size
from services.catalog import MAX_SHRINK, MIN_SHRINK
from services.price_check import check_price


def _unit_price(price_each: float, size: str) -> float | None:
    parsed = parse_size(size) if size else None
    return price_each / parsed[0] if parsed else None


def known_unit_prices(product: dict[str, Any]) -> list[float]:
    """Trusted prices per gram or mL: DTI's lists, SM Markets and approved scans."""
    prices = [_unit_price(row["srp"], product["size"]) for row in product["history"]]
    if product["sm"]:
        prices.append(_unit_price(product["sm"]["price_each"], product["sm"]["size"]))
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT price, pieces, size FROM scans WHERE product_id = ? AND seen = 'shelf' AND review = 'approved'", (product["id"],)
        ).fetchall()
    finally:
        conn.close()
    prices += [_unit_price(r["price"] / r["pieces"], r["size"]) for r in rows]
    return [p for p in prices if p]


def flag_price(unit_price: float | None, known: list[float]) -> str:
    """"unlikely" is probably a typing or reading mistake. "unusual" is saved, but marked for the reviewer."""
    if unit_price is None or not known:
        return "unchecked"
    if len(known) < 3:  # too few prices for the statistics, so only catch extreme ones
        typical = median(known)
        return "unlikely" if unit_price > typical * 3 or unit_price < typical * 0.25 else "ok"
    result = evaluate_price_anomaly(unit_price, known)
    return "unlikely" if result.is_rejected_spam else "unusual" if result.is_anomaly else "ok"


def smaller_pack(size: str, product: dict[str, Any]) -> dict[str, Any] | None:
    """Is the pack on the shelf a bit smaller than the one we have on record?"""
    seen, listed = parse_size(size) if size else None, parse_size(product["size"]) if product["size"] else None
    if not seen or not listed or seen[1] != listed[1]:
        return None
    less = 1 - seen[0] / listed[0]
    return {"listed_size": product["size"], "less_pct": round(less * 100)} if MIN_SHRINK <= less <= MAX_SHRINK else None


def check_scan(scan: dict[str, Any], product: dict[str, Any] | None) -> dict[str, Any]:
    srp, dti_size = (product["srp"], product["size"]) if product else (None, None)
    check = check_price(scan["price"], scan["size"], srp, dti_size, scan["pieces"])
    unit_price = _unit_price(scan["price"] / scan["pieces"], scan["size"])
    known = known_unit_prices(product) if product else []
    return {
        "status": check["status"],
        "price_each": check["price_each"],
        "srp": srp,
        "difference": check["difference"],
        "dti_size": dti_size if srp is not None else None,
        "smaller_pack": smaller_pack(scan["size"], product) if product else None,
        "flag": flag_price(unit_price, known),
    }


def save_scan(scan: dict[str, Any], result: dict[str, Any], user_id: int | None) -> int:
    conn = get_connection()
    try:
        saved = conn.execute(
            """
            INSERT INTO scans (product_id, product_name, size, pieces, price, seen, store, source, status, flag, srp, created_at, user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            RETURNING id
            """,
            (
                scan["product_id"], scan["product_name"], scan["size"], scan["pieces"], scan["price"], scan["seen"],
                " ".join(scan["store"].split()), scan["source"], result["status"], result["flag"], result["srp"],
                datetime.now(timezone.utc).isoformat(), user_id,
            ),
        ).fetchone()
        conn.commit()
        return saved["id"]
    finally:
        conn.close()
