"""TF-IDF + Cosine Similarity SKU Matcher for noisy OCR and voice product names."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

# Common Philippine retail abbreviations expanded before vectorization
ABBREVIATIONS: dict[str, str] = {
    "lm": "lucky me",
    "pc": "pancit canton",
    "chilli": "chilimansi",
    "chili": "chilimansi",
    "neskafe": "nescafe",
    "3n1": "3 in 1",
    "dp": "datu puti",
    "ss": "silver swan",
    "bb": "bear brand",
    "ct": "century tuna",
}


def normalize_text(text: str) -> str:
    cleaned = text.lower().strip()
    cleaned = re.sub(r"[^a-z0-9\s]", " ", cleaned)
    tokens = [ABBREVIATIONS.get(tok, tok) for tok in cleaned.split()]
    return " ".join(tokens)


@dataclass
class SKUMatchResult:
    product: dict[str, Any] | None
    similarity: float
    matched_by: str
    is_new_sku: bool


def match_product_sku(
    query_name: str,
    products: list[dict[str, Any]],
    barcode: str | None = None,
    threshold: float = 0.28,
) -> SKUMatchResult:
    """Match an OCR/voice product string against known canonical SKUs using char n-gram TF-IDF."""
    if not products:
        return SKUMatchResult(product=None, similarity=0.0, matched_by="none", is_new_sku=True)

    if barcode:
        clean_code = barcode.strip()
        for prod in products:
            if prod.get("barcode") and prod["barcode"].strip() == clean_code:
                return SKUMatchResult(
                    product=prod,
                    similarity=1.0,
                    matched_by="barcode",
                    is_new_sku=False,
                )

    corpus = [normalize_text(f"{p['canonical_name']} {p['brand']} {p['category']}") for p in products]
    norm_query = normalize_text(query_name)

    if not norm_query:
        return SKUMatchResult(product=None, similarity=0.0, matched_by="empty", is_new_sku=True)

    vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4))
    matrix = vectorizer.fit_transform(corpus + [norm_query])
    scores = cosine_similarity(matrix[-1], matrix[:-1]).flatten()

    best_idx = int(scores.argmax())
    best_score = float(scores[best_idx])

    if best_score >= threshold:
        return SKUMatchResult(
            product=products[best_idx],
            similarity=round(best_score, 4),
            matched_by="tfidf_cosine",
            is_new_sku=False,
        )

    return SKUMatchResult(
        product=None,
        similarity=round(best_score, 4),
        matched_by="below_threshold",
        is_new_sku=True,
    )
