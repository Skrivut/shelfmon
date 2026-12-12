"""SM Markets products in the shape the price estimator learns from.

A product is used only if:
  * DTI covers its category, so there is something to compare it with
  * it is not a DTI-listed product, because the DTI data already has that price
  * its size is clear and in grams or mL
Multipacks count per piece, at the regular price (sales are temporary).
"""

from __future__ import annotations

import csv
import re
from pathlib import Path
from typing import Any

from services.price_check import SHEET_PATH, parse_pieces, parse_price

UNITS = {"g": (1, "g"), "kg": (1000, "g"), "oz": (28.3495, "g"), "ml": (1, "ml"), "l": (1000, "ml")}


def brand_of(product_name: str) -> str:
    return re.split(r"\s+", product_name.strip().lower().replace("\u2019", "'"))[0]


def parse_size(size: str) -> tuple[float, str] | None:
    match = re.fullmatch(r"([\d.]+)\s*(kg|g|oz|ml|l)", size.strip().lower())
    if not match:
        return None
    scale, unit = UNITS[match[2]]
    return float(match[1]) * scale, unit


def load_sm_products(dti_rows: list[dict[str, Any]], path: Path = SHEET_PATH) -> list[dict[str, Any]]:
    units = {r["category"]: r["size_unit"] for r in dti_rows}
    newest_list = max(r["list"] for r in dti_rows)
    products = []
    with open(path, newline="", encoding="utf-8-sig") as handle:
        for row in csv.DictReader(handle):
            size, price = parse_size(row["sm_size"]), parse_price(row["sm_regular_price"])
            if row["dti_listed"] == "yes" or size is None or price is None or units.get(row["category"]) != size[1]:
                continue
            products.append(
                {
                    "product_id": row["product_id"],
                    "product_name": row["product_name"],
                    "category": row["category"],
                    "brand": brand_of(row["product_name"]),
                    "size": row["sm_size"],
                    "size_value": size[0],
                    "size_unit": size[1],
                    "list": newest_list,
                    "is_newest": True,
                    "srp": round(price / parse_pieces(row["sm_pieces"]), 2),
                }
            )
    return products
