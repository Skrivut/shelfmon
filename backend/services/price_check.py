"""Compare an SM Markets price with the DTI SRP.

DTI only sets SRPs for some basic goods, so a product without one is a normal
case here, not an error: it gets the status "no_dti_srp" and no verdict.
"""

from __future__ import annotations

import csv
import re
from pathlib import Path
from typing import Any

SHEET_PATH = Path(__file__).resolve().parent.parent / "data" / "sm_markets_prices.csv"

WITHIN_SRP = "within_srp"
ABOVE_SRP = "above_srp"
NO_DTI_SRP = "no_dti_srp"
SIZE_MISMATCH = "size_mismatch"
NO_PRICE = "no_price"

MESSAGES = {
    WITHIN_SRP: "At or below the DTI suggested price.",
    ABOVE_SRP: "Above the DTI suggested price.",
    NO_DTI_SRP: "DTI has no suggested price for this product, so we only show the store price.",
    SIZE_MISMATCH: "The pack size is missing or differs from DTI's list, so the prices can't be compared.",
    NO_PRICE: "No store price recorded yet.",
}


def parse_price(value: Any) -> float | None:
    """Read 22.5, "22.50" or "₱1,022.50". Blank, invalid or non-positive values give None."""
    text = re.sub(r"[₱,\s]|php", "", str(value if value is not None else ""), flags=re.IGNORECASE)
    if not re.fullmatch(r"\d+(\.\d+)?", text):
        return None
    return float(text) or None


def normalize_size(value: Any) -> str:
    """Make sizes comparable: "1 L", "1000mL" and "1000 ml" are all "1000ml"."""
    text = re.sub(r"\s+", "", str(value or "")).lower()
    match = re.fullmatch(r"(\d+(?:\.\d+)?)(kg|g|l|ml)", text)
    if not match:
        return text
    amount, unit = float(match[1]), match[2]
    if unit in ("kg", "l"):
        amount, unit = amount * 1000, {"kg": "g", "l": "ml"}[unit]
    return f"{amount:g}{unit}"


def parse_pieces(value: Any) -> int:
    """How many pieces are in the pack. Blank or invalid means a single item."""
    text = str(value or "").strip()
    return int(text) if text.isdigit() and int(text) > 0 else 1


def check_price(
    store_price: Any, store_size: Any, dti_srp: Any = None, dti_size: Any = None, pieces: Any = 1
) -> dict[str, Any]:
    """Judge one price. DTI prices are per piece, so a multipack is judged by its price per piece."""
    price, srp, count = parse_price(store_price), parse_price(dti_srp), parse_pieces(pieces)
    price_each = price / count if price is not None else None
    difference = None

    if price is None:
        status = NO_PRICE
    elif srp is None:
        status = NO_DTI_SRP
    elif not normalize_size(store_size) or normalize_size(store_size) != normalize_size(dti_size):
        status = SIZE_MISMATCH
    else:
        difference = round(price_each - srp, 2)
        status = ABOVE_SRP if difference > 0 else WITHIN_SRP

    return {
        "status": status,
        "message": MESSAGES[status],
        "dti_listed": srp is not None,
        "store_price": price,
        "pieces": count,
        "price_each": None if price_each is None else round(price_each, 2),
        "dti_srp": srp,
        "difference": difference,
    }


def load_price_sheet(path: Path = SHEET_PATH) -> list[dict[str, Any]]:
    """Read the SM Markets sheet. The regular price is judged; a sale price is only shown."""
    with open(path, newline="", encoding="utf-8-sig") as handle:
        return [
            {
                "product_id": row["product_id"],
                "product_name": row["product_name"],
                "category": row["category"],
                "size": row["sm_size"] or row["size"],
                "sale_price": parse_price(row["sm_sale_price"]),
                **check_price(row["sm_regular_price"], row["sm_size"], row["dti_srp"], row["size"], row["sm_pieces"]),
            }
            for row in csv.DictReader(handle)
        ]
