"""Works out what a shopper is asking the helper: which topic, product, size and price.

The topic comes from a small text classifier (TF-IDF and logistic regression) trained on the example
questions in data/helper_questions.csv. It only picks a topic. It never writes an answer.
"""

from __future__ import annotations

import csv
import re
from dataclasses import dataclass
from difflib import get_close_matches
from functools import lru_cache
from pathlib import Path
from typing import Any

from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline, make_pipeline, make_union

from services.catalog import load_catalog
from services.price_check import SHEET_PATH

QUESTIONS_PATH = SHEET_PATH.parent / "helper_questions.csv"
TEST_PATH = SHEET_PATH.parent / "helper_test_questions.csv"  # only for the final test, never for training

# Below this, the helper says it isn't sure instead of guessing.
SURE = 0.3

SIZE = re.compile(r"(?<![\d.])(\d{1,4}(?:\.\d{1,2})?)\s?(kg|g|grams?|ml|l|liters?)\b")
PESOS = re.compile(r"(?:₱|\bphp\s?|\bp(?=\d))\s?(\d{1,5}(?:\.\d{1,2})?)\b|\b(\d{1,5}(?:\.\d{1,2})?)\s?(?:pesos?|php)\b")
NUMBER = re.compile(r"(?<![\w.-])(\d{1,5}(?:\.\d{1,2})?)(?![\w-])(?!\.\d)")
YEAR = re.compile(r"20[12]\d")

# Words in product names that are also ordinary words in a question.
ORDINARY = set("and the with less free set max good great super plus pack full long regular own get heavy power value hot town mini".split())
# Everyday words for products, in English, Tagalog and Cebuano.
ALIASES = {
    "gatas": "milk", "kape": "coffee", "sabon": "soap", "tubig": "water", "asin": "salt", "suka": "vinegar",
    "kandila": "candles", "tinapay": "bread", "sardinas": "sardines", "sardine": "sardines", "battery": "batteries",
    "baterya": "batteries", "noodle": "noodles", "candle": "candles", "cornbeef": "corned beef", "beaf": "beef", "cornedbeef": "corned beef",
}


@dataclass
class Question:
    product_words: list[str]  # spelled the way the product list spells them
    unknown_words: list[str]  # maybe a brand we don't have
    size: str
    amount: float | None
    masked: str  # what the classifier reads: products, sizes and prices become placeholders


def plain(text: str) -> str:
    return re.sub(r"['’]", "", text.lower())


def words_of(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", plain(text).replace("lucky me", "luckyme"))  # "me" alone means nothing


def load_questions(path: Path = QUESTIONS_PATH) -> list[dict[str, str]]:
    with open(path, newline="", encoding="utf-8-sig") as handle:
        rows = [{k: (row.get(k) or "").strip() for k in ("topic", "question")} for row in csv.DictReader(handle)]
    return [r for r in rows if r["topic"] and r["question"]]


def words_in(products: list[dict[str, Any]]) -> frozenset[str]:
    words = {w for p in products for w in words_of(f"{p['name']} {p['variant']} {p['category']}")}
    return frozenset(w for w in words if w == "555" or (len(w) >= 3 and not w[0].isdigit() and w not in ORDINARY))


@lru_cache(maxsize=1)
def product_vocabulary() -> frozenset[str]:
    """From the files only, so the classifier always learns the same way."""
    return words_in(load_catalog())


def question_words(questions: list[dict[str, str]]) -> frozenset[str]:
    """Ordinary question words, so "cheap" or "magkano" isn't mistaken for a brand or a typo."""
    found = {w for q in questions for w in words_of(q["question"])} | ENGLISH_STOP_WORDS | ORDINARY
    return frozenset(found - product_vocabulary() - set(ALIASES))


def read_question(text: str, ordinary: frozenset[str], added: list[dict[str, Any]] = ()) -> Question:
    # An added product called "Cheap Chips" must not turn "cheap" into a product word.
    vocabulary = product_vocabulary() | (words_in(added) - ordinary)
    text = re.sub(r"(?<=\d),(?=\d{3}\b)", "", plain(text))
    text = re.sub(r"\b3[ -]?in[ -]?1\b", "coffee", text)
    text = re.sub(r"\b7[ -]?(?:eleven|11)\b", "store", text)

    size = SIZE.search(text)
    size_text = f"{size[1]}{'mL' if size[2] == 'ml' else 'L' if size[2][0] == 'l' else 'kg' if size[2] == 'kg' else 'g'}" if size else ""
    text = SIZE.sub(" xsize ", text)
    pesos = PESOS.search(text)
    amount = float(pesos[1] or pesos[2]) if pesos else None
    text = PESOS.sub(" xprice ", text)
    if amount is None:
        numbers = [n for n in NUMBER.findall(text) if n != "555" and not YEAR.fullmatch(n)]
        if numbers:
            amount = float(numbers[0])
            text = re.sub(rf"(?<![\w.]){re.escape(numbers[0])}(?![\w.])", " xprice ", text, count=1)

    products, unknown, masked = [], [], []
    for word in words_of(text):
        if word in ("xsize", "xprice"):
            masked.append(word)
            continue
        known = ALIASES.get(word) or (word if word in vocabulary else None)
        if known is None and word not in ordinary and len(word) >= 4:
            known = next(iter(get_close_matches(word, sorted(vocabulary), n=1, cutoff=0.8)), None)
        if known:
            products += known.split()
            if masked[-1:] != ["xproduct"]:
                masked.append("xproduct")
        else:
            masked.append(word)
            if word not in ordinary and len(word) >= 3 and not word.isdigit():
                unknown.append(word)
    return Question(list(dict.fromkeys(products)), unknown, size_text, amount or None, " ".join(masked))


def new_model() -> Pipeline:
    features = make_union(
        TfidfVectorizer(ngram_range=(1, 2), token_pattern=r"\w+", sublinear_tf=True),
        TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4), sublinear_tf=True),
    )
    return make_pipeline(features, LogisticRegression(C=20, class_weight="balanced", max_iter=2000))


def _train(_: float) -> dict[str, Any]:
    questions = load_questions()
    ordinary = question_words(questions)
    model = new_model().fit([read_question(q["question"], ordinary).masked for q in questions], [q["topic"] for q in questions])
    return {"model": model, "ordinary": ordinary}


_trained = lru_cache(maxsize=1)(_train)


def understand(text: str, added: list[dict[str, Any]] = ()) -> tuple[str | None, float, Question]:
    """The most likely topic (None if unsure), how sure it is, and what was found in the question.

    `added` are products an admin added, so their names are recognized right away.
    """
    trained = _trained(QUESTIONS_PATH.stat().st_mtime)  # learns again by itself when the file changes
    question = read_question(text, trained["ordinary"], added)
    chances = trained["model"].predict_proba([question.masked])[0]
    best = int(chances.argmax())
    return (str(trained["model"].classes_[best]) if chances[best] >= SURE else None), float(chances[best]), question
