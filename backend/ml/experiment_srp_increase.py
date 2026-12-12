"""Experiment (not used by the app): can we predict which SRPs will rise in the next DTI list?

Result: no. With only five DTI lists, the model does worse than always guessing "no increase".
It is kept so the result can be shown and repeated. The app's model is in train_model.py.

Run from the backend folder: python -m ml.experiment_srp_increase

One example = one product in one DTI list. Features use only that list and earlier ones.
Models are compared on older lists; the newest list is used only for the final score.
"""
from __future__ import annotations

import csv
import json
import re
from collections import defaultdict
from pathlib import Path
from typing import Any

import numpy as np
from sklearn.compose import make_column_transformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    balanced_accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

BACKEND = Path(__file__).resolve().parent.parent
DATA_PATH = BACKEND / "data" / "dti_srp_history.csv"
ARTIFACTS = Path(__file__).resolve().parent / "artifacts"
RESULT_PATH = ARTIFACTS / "srp_increase_experiment.json"

SEED = 42
TREES = 120
TEXT_FEATURES = ["category", "brand", "area"]
NUMBER_FEATURES = ["srp", "price_per_100", "last_change_pct", "lists_since_rise", "category_rise_rate"]
FEATURES = TEXT_FEATURES + NUMBER_FEATURES


def load_rows(path: Path = DATA_PATH) -> list[dict[str, str]]:
    with open(path, newline="", encoding="utf-8-sig") as handle:
        return list(csv.DictReader(handle))


def build_examples(rows: list[dict[str, str]]) -> tuple[list[str], list[dict[str, Any]]]:
    """One example per product per list. `rose` is None when there is no later price to compare."""
    lists = sorted({r["bulletin"] for r in rows})
    prices: dict[str, dict[int, float]] = defaultdict(dict)
    for r in rows:
        prices[r["product_id"]][lists.index(r["bulletin"])] = float(r["dti_srp"])

    # Share of each category that rose between list i-1 and list i.
    moves: dict[tuple[int, str], list[bool]] = defaultdict(list)
    for r in rows:
        i, seen = lists.index(r["bulletin"]), prices[r["product_id"]]
        if i - 1 in seen:
            moves[(i, r["category"])].append(seen[i] > seen[i - 1])

    examples = []
    for r in rows:
        i, seen = lists.index(r["bulletin"]), prices[r["product_id"]]
        srp, size = seen[i], float(r["size_value"] or 0)
        past = [j for j in seen if j < i]
        rises = [j for j in seen if 0 < j <= i and j - 1 in seen and seen[j] > seen[j - 1]]
        category_moves = moves.get((i, r["category"]))
        examples.append(
            {
                "product_id": r["product_id"],
                "product_name": r["product_name"],
                "size": r["size"],
                "list": i,
                "category": r["category"],
                "brand": re.split(r"\s+", r["product_name"].lower())[0],
                "area": r["area"],
                "srp": srp,
                "price_per_100": srp / size * 100 if size else np.nan,
                "last_change_pct": (srp / seen[i - 1] - 1) * 100 if i - 1 in seen else np.nan,
                "lists_since_rise": i - max(rises) if rises else (i - min(past) + 1 if past else np.nan),
                "category_rise_rate": float(np.mean(category_moves)) if category_moves else np.nan,
                "rose": seen[i + 1] > srp if i + 1 in seen else None,
            }
        )
    return lists, examples


def to_xy(examples: list[dict[str, Any]]) -> tuple[np.ndarray, np.ndarray]:
    x = np.array([[e[f] for f in FEATURES] for e in examples], dtype=object)
    return x, np.array([bool(e["rose"]) for e in examples], dtype=int)


def make_model(name: str):
    text = list(range(len(TEXT_FEATURES)))
    numbers = list(range(len(TEXT_FEATURES), len(FEATURES)))
    one_hot = OneHotEncoder(handle_unknown="ignore", sparse_output=False)
    fill = SimpleImputer(strategy="constant", fill_value=-1, missing_values=np.nan, keep_empty_features=True)
    if name == "Random Forest":
        return make_pipeline(
            make_column_transformer((one_hot, text), (fill, numbers)),
            RandomForestClassifier(
                n_estimators=TREES, min_samples_leaf=3, class_weight="balanced_subsample", random_state=SEED
            ),
        )
    return make_pipeline(
        make_column_transformer((one_hot, text), (make_pipeline(fill, StandardScaler()), numbers)),
        LogisticRegression(class_weight="balanced", max_iter=2000),
    )


def score(truth: np.ndarray, guess: np.ndarray) -> dict[str, Any]:
    tn, fp, fn, tp = confusion_matrix(truth, guess, labels=[0, 1]).ravel()
    return {
        "accuracy": round(float(accuracy_score(truth, guess)), 4),
        "balanced_accuracy": round(float(balanced_accuracy_score(truth, guess)), 4),
        "precision": round(float(precision_score(truth, guess, zero_division=0)), 4),
        "recall": round(float(recall_score(truth, guess, zero_division=0)), 4),
        "f1": round(float(f1_score(truth, guess, zero_division=0)), 4),
        "confusion": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
    }


def run() -> dict[str, Any]:
    lists, examples = build_examples(load_rows())
    newest = len(lists) - 1
    by_list = {i: [e for e in examples if e["list"] == i] for i in range(newest)}
    by_list = {i: [e for e in group if e["rose"] is not None] for i, group in by_list.items()}

    candidates = []
    for name in ("Random Forest", "Logistic Regression"):
        scores = []
        for target in range(1, newest - 1):
            x, y = to_xy([e for i in range(target) for e in by_list[i]])
            x_next, y_next = to_xy(by_list[target])
            scores.append(score(y_next, make_model(name).fit(x, y).predict(x_next))["balanced_accuracy"])
        candidates.append({"name": name, "balanced_accuracy": round(float(np.mean(scores)), 4)})
    best = max(candidates, key=lambda c: c["balanced_accuracy"])["name"]

    x, y = to_xy([e for i in range(newest - 1) for e in by_list[i]])
    x_test, y_test = to_xy(by_list[newest - 1])
    return {
        "candidates": candidates,
        "selected": best,
        "test_list": lists[newest],
        "examples": len(y_test),
        "increases": int(y_test.sum()),
        "model": score(y_test, make_model(best).fit(x, y).predict(x_test)),
        "always_no": score(y_test, np.zeros_like(y_test)),
    }


if __name__ == "__main__":
    result = run()
    RESULT_PATH.parent.mkdir(parents=True, exist_ok=True)
    RESULT_PATH.write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps(result, indent=2))