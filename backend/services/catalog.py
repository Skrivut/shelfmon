"""The product catalog shoppers browse: every product on DTI's newest list plus SM Markets products.

Everything comes from the two CSV files in backend/data. Nothing here is simulated.
"""

from __future__ import annotations

import csv
import re
from pathlib import Path
from typing import Any

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from ml.sm_products import parse_size
from services.price_check import SHEET_PATH, check_price, parse_price

HISTORY_PATH = SHEET_PATH.parent / "dti_srp_history.csv"

# A pack counts as shrunk if it lost at least 3%. A drop over 30% is more likely a different product.
MIN_SHRINK, MAX_SHRINK = 0.03, 0.30


def _read(path: Path) -> list[dict[str, str]]:
    with open(path, newline="", encoding="utf-8-sig") as handle:
        return list(csv.DictReader(handle))


def _same_product(row: dict[str, str]) -> tuple[str, ...]:
    """DTI gives each pack size its own entry, so sizes of one product are linked by name."""
    return (row["category"], row["product_name"].lower(), row["area"], row["market"], row["size_unit"])


def find_shrunk_packs(history: list[dict[str, str]]) -> dict[str, dict[str, Any]]:
    """Products whose older, bigger pack left DTI's list while a slightly smaller one came in."""
    newest = max(r["bulletin"] for r in history)
    families: dict[tuple[str, ...], list[dict[str, str]]] = {}
    for row in history:
        if row["size_value"]:
            families.setdefault(_same_product(row), []).append(row)

    shrunk = {}
    for rows in families.values():
        current = {float(r["size_value"]): r for r in rows if r["bulletin"] == newest}
        # Later lists overwrite earlier ones, leaving the last price of each pack size that is gone.
        gone = {float(r["size_value"]): r for r in sorted(rows, key=lambda r: r["bulletin"])}
        gone = {size: r for size, r in gone.items() if size not in current}
        for size, row in current.items():
            first_seen = min(r["bulletin"] for r in rows if float(r["size_value"]) == size)
            bigger = [
                s for s, r in gone.items() if MIN_SHRINK <= 1 - size / s <= MAX_SHRINK and r["bulletin"] < first_seen
            ]
            if not bigger:
                continue
            old_size = min(bigger)
            old = gone[old_size]
            old_srp, new_srp = float(old["dti_srp"]), float(row["dti_srp"])
            shrunk[row["product_id"]] = {
                "before": {"list": old["bulletin"], "size": old["size"], "size_value": old_size, "srp": old_srp},
                "after": {"list": newest, "size": row["size"], "size_value": size, "srp": new_srp},
                "less_pct": round((1 - size / old_size) * 100),
                "per_unit_increase_pct": round(((new_srp / size) / (old_srp / old_size) - 1) * 100),
            }
    return shrunk


def _split_name(text: str) -> tuple[str, str]:
    """"Tide (BLUE, WHITE)" becomes a short name and its variants."""
    match = re.fullmatch(r"(.+?)\s*\((.+)\)\s*", text)
    return (match[1], match[2]) if match else (text, "")


def _per_100(price: float | None, size: str) -> dict[str, Any] | None:
    parsed = parse_size(size) if size else None
    if price is None or parsed is None:
        return None
    return {"price": round(price / parsed[0] * 100, 2), "unit": parsed[1]}


def load_catalog() -> list[dict[str, Any]]:
    history = _read(HISTORY_PATH)
    newest = max(r["bulletin"] for r in history)
    current = {r["product_id"]: r for r in history if r["bulletin"] == newest}
    shrunk = find_shrunk_packs(history)
    past: dict[str, list[dict[str, Any]]] = {}
    for row in sorted(history, key=lambda r: r["bulletin"]):
        past.setdefault(row["product_id"], []).append({"list": row["bulletin"], "srp": float(row["dti_srp"])})

    sheet = _read(SHEET_PATH)
    in_sheet = {r["product_id"] for r in sheet}
    blank = dict.fromkeys(sheet[0], "")
    sheet += [
        blank | {k: r[k] for k in ("product_id", "category", "product_name", "size", "dti_srp")}
        for r in current.values()
        if r["product_id"] not in in_sheet
    ]

    catalog = []
    for row in sheet:
        # Some SM rows share a DTI entry, such as the beef and chicken flavors of one noodle.
        shared = re.search(r"Same DTI entry as (DTI\d+)", row["notes"])
        dti_id = shared[1] if shared else row["product_id"]
        dti = current.get(dti_id)
        sm_name = re.match(r"SM name: (.+)", row["notes"])
        name, variant = _split_name(sm_name[1] if sm_name else row["product_name"])
        check = check_price(row["sm_regular_price"], row["sm_size"], row["dti_srp"], row["size"], row["sm_pieces"])
        in_store = check["store_price"] is not None
        catalog.append(
            {
                "id": row["product_id"],
                "name": name,
                "variant": variant,
                "category": row["category"],
                "size": row["size"],
                "area": dti["area"] if dti and dti["area"] != "nationwide" else None,
                "srp": check["dti_srp"],
                "status": check["status"],
                "difference": check["difference"],
                "sm": {
                    "price": check["store_price"],
                    "pieces": check["pieces"],
                    "price_each": check["price_each"],
                    "sale_price": parse_price(row["sm_sale_price"]),
                    "size": row["sm_size"],
                    "branch": "" if row["sm_branch"] == "Default Store" else row["sm_branch"],
                    "date_checked": row["date_checked"],
                }
                if in_store
                else None,
                "per_100": _per_100(check["price_each"], row["sm_size"])
                if in_store
                else _per_100(check["dti_srp"], row["size"]),
                "shrunk": shrunk.get(dti_id),
                "history": past.get(dti_id, []),
            }
        )
    return catalog


def rank_by_name(query: str, catalog: list[dict[str, Any]]) -> list[tuple[dict[str, Any], float]]:
    """Products from most to least similar, using TF-IDF letter patterns and cosine similarity."""
    if not query.strip():
        return []
    names = [f"{p['name']} {p['variant']} {p['category']}".lower() for p in catalog]
    vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4))
    scores = cosine_similarity(vectorizer.fit_transform(names), vectorizer.transform([query.lower()])).ravel()
    return [(catalog[i], float(scores[i])) for i in (-scores).argsort(kind="stable")]


def suggest(query: str, catalog: list[dict[str, Any]], limit: int = 5, minimum: float = 0.25) -> list[str]:
    """Closest product ids for a search that found nothing, such as one with a typo."""
    return [product["id"] for product, score in rank_by_name(query, catalog)[:limit] if score >= minimum]
