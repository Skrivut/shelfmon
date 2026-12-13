"""Turn the text read from a shelf price tag into a price, a pack size and likely products.

The phone's browser reads the photo with Tesseract, so only the text reaches this file.
Anything uncertain is left blank for the shopper to fill in, never guessed.
"""

from __future__ import annotations

import re
from difflib import SequenceMatcher
from typing import Any

from ml.sm_products import brand_of, parse_size
from services.catalog import rank_by_name

# The centavos must be readable. "22" with tiny raised "50" often comes out as "225", so it's not trusted.
PRICE = re.compile(r"^[^\d]{0,3}(\d{1,3}(?:,\d{3})+|\d{1,5})[.,](\d{2})[^\d\w%]*$")
# Looser, only for counting prices: blurry ones lose the dot, such as "P2400".
ANY_PRICE = re.compile(r"^(?:[₱P£$#]\s?\d{2,5}|[^\d]{0,3}\d{1,5}[.,]\d{2})[^\d\w%]*$")
OTHER_PRICE = re.compile(r"\b(was|reg|regular|srp|save|less|off|per|unit)\b", re.IGNORECASE)
SIZE = re.compile(r"(?<![\d.])(\d{1,4}(?:\.\d{1,2})?)\s?(kg|g|ml|l|oz)\b", re.IGNORECASE)
PIECES = re.compile(r"\b(\d{1,3})\s?(?:pcs?|pieces|sachets?|packs?)\b", re.IGNORECASE)
UNIT_WORD = re.compile(r"^(kg|g|ml|l|oz|%)\b", re.IGNORECASE)

SIZE_BONUS = 0.15
MIN_SCORE, SURE_SCORE, SURE_LEAD = 0.2, 0.45, 0.05


def find_price(lines: list[dict[str, Any]]) -> float | None:
    """The biggest readable price on the tag. An old "WAS 24.00" price only counts if nothing else does."""
    found = []
    for line in lines:
        words = line["words"]
        for i, word in enumerate(words):
            match = PRICE.match(word["text"])
            if not match or (i + 1 < len(words) and UNIT_WORD.match(words[i + 1]["text"])):
                continue
            price = float(f"{match[1].replace(',', '')}.{match[2]}")
            if price > 0:
                found.append((not OTHER_PRICE.search(line["text"]), word["height"], price))
    return max(found)[2] if found else None


def has_several_products(lines: list[dict[str, Any]]) -> bool:
    """Two or more different prices of about the same size mean the photo shows more than one product."""
    found = {}
    for line in lines:
        if not OTHER_PRICE.search(line["text"]):
            found |= {word["text"]: word["height"] for word in line["words"] if ANY_PRICE.match(word["text"])}
    return sum(height >= 0.7 * max(found.values()) for height in found.values()) >= 2


def _is_name_word(word: str) -> bool:
    """Leaves out prices, sizes, dates and barcodes. Short numbers stay because of brands like 555."""
    if SIZE.fullmatch(word):
        return False
    return len(re.findall(r"[A-Za-z]", word)) >= 2 or bool(re.fullmatch(r"\d{1,3}", word))


def _brand_on_tag(product: dict[str, Any], tag_words: list[str]) -> bool:
    """Two snacks can have similar names, so the brand must be on the tag too. One misread letter is fine."""
    brand = brand_of(product["name"])
    return any(SequenceMatcher(None, brand, word).ratio() >= 0.8 for word in tag_words)


def read_tag(lines: list[dict[str, Any]], catalog: list[dict[str, Any]]) -> dict[str, Any]:
    text = "\n".join(line["text"] for line in lines)
    # Packs often print both, such as "2.12 oz (60g)". DTI sizes are in grams and milliliters.
    sizes = list(SIZE.finditer(text))
    size = next((s for s in sizes if s[2].lower() != "oz"), sizes[0] if sizes else None)
    pieces = PIECES.search(text)
    size_text = size[1] + {"ml": "mL", "l": "L"}.get(size[2].lower(), size[2].lower()) if size else ""

    name = " ".join(filter(_is_name_word, text.split()))
    wanted = parse_size(size_text) if size_text else None
    scored = []
    for product, score in rank_by_name(name, catalog):
        if score < MIN_SCORE:
            break
        sizes = {parse_size(s) for s in (product["size"], (product["sm"] or {}).get("size")) if s}
        scored.append((score + (SIZE_BONUS if wanted and wanted in sizes else 0), product))
    scored.sort(key=lambda item: -item[0])
    sure = (
        bool(scored)
        and scored[0][0] >= SURE_SCORE
        and (len(scored) == 1 or scored[0][0] - scored[1][0] >= SURE_LEAD)
        and _brand_on_tag(scored[0][1], name.lower().split())
    )
    several = has_several_products(lines)
    return {
        "several": several,
        "price": None if several else find_price(lines),
        "size": size_text,
        "pieces": int(pieces[1]) if pieces and int(pieces[1]) > 0 else 1,
        "name": name[:120],
        "matches": [product["id"] for _, product in scored[:4]],
        "sure": sure and not several,
    }
