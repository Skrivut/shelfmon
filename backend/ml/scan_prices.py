"""Approved shelf scans in the shape the price estimator learns from.

A scan is used only if:
  * it was approved, and the price was seen on a shelf
  * the training data already has its product, so we know its category and brand
  * its size is clear and in the category's unit (grams or mL)
All scans of one pack count once, at their middle price, so scanning the same thing many times
doesn't sway the model.
"""

from __future__ import annotations

from statistics import median
from typing import Any

from database import get_connection, init_db
from ml.sm_products import parse_size


def load_scan_prices(known_rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    products = {r["product_id"]: r for r in known_rows}
    newest_list = max(r["list"] for r in known_rows)
    init_db()  # makes the tables if the app has never been opened
    conn = get_connection()
    try:
        scans = conn.execute(
            "SELECT product_id, size, pieces, price FROM scans WHERE review = 'approved' AND seen = 'shelf' ORDER BY id"
        ).fetchall()
    finally:
        conn.close()

    packs: dict[tuple[str, float], list[float]] = {}
    for scan in scans:
        product, size = products.get(scan["product_id"]), parse_size(scan["size"])
        if product and size and size[1] == product["size_unit"]:
            packs.setdefault((scan["product_id"], size[0]), []).append(scan["price"] / scan["pieces"])
    return [
        {
            **{k: products[product_id][k] for k in ("product_id", "product_name", "category", "brand", "size_unit")},
            "size": f"{size:g}{products[product_id]['size_unit']}",
            "size_value": size,
            "list": newest_list,
            "is_newest": False,  # scans are only learned from, never used to score the model
            "srp": round(median(found), 2),
        }
        for (product_id, size), found in packs.items()
    ]
