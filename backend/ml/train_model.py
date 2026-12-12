"""Train the price estimator: what would a product like this normally cost?

It learns from real DTI suggested prices (SRPs), SM Markets prices and shoppers' approved shelf
scans, and estimates a typical price from a product's category, brand and pack size, for products DTI doesn't list.

Status: not used by the app yet. It wins the practice rounds, but in the final test its typical
error is still higher than a simple category average's.

Run from the backend folder:
    python -m ml.train_model           train, test and save the model
    python -m ml.train_model --slow    same, with short pauses so you can follow the viewer page
    python -m ml.train_model --online  learn from the live website's approved scans, not this laptop's

How the score stays honest:
  * 80/20 split by brand within a category, so the test only has brand-and-category
    combinations the model has never seen.
  * Models are compared by cross-validation on the 80%. The 20% is scored once, at the end.
  * Scans are only learned from, never scored. A scan of a brand being tested is left out of that test.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from sklearn.compose import make_column_transformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import r2_score
from sklearn.model_selection import GroupKFold, GroupShuffleSplit
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder

from database import use_online
from ml.scan_prices import load_scan_prices
from ml.sm_products import brand_of, load_sm_products

BACKEND = Path(__file__).resolve().parent.parent
DATA_PATH = BACKEND / "data" / "dti_srp_history.csv"
ARTIFACTS = Path(__file__).resolve().parent / "artifacts"
REPORT_PATH = ARTIFACTS / "training_report.json"
MODEL_PATH = ARTIFACTS / "price_estimator.joblib"

SEED = 42
TREES = 120
FOLDS = 5
TOTAL_STEPS = 8
BASELINE = "Category average"
# Starts from the category average, then a Random Forest learns how far above or below it a
# product sits. A plain forest can't go past the pack sizes it has seen; the average can.
CORRECTED = "Average + Random Forest"
MODELS = ("Ridge Regression", "Random Forest", CORRECTED)


def load_products(path: Path = DATA_PATH) -> tuple[list[str], list[dict[str, Any]]]:
    """Rows sold by weight or volume. Candles and batteries have no grams or mL, so they're left out."""
    with open(path, newline="", encoding="utf-8-sig") as handle:
        rows = [r for r in csv.DictReader(handle) if r["size_value"]]
    lists = sorted({r["bulletin"] for r in rows})
    newest: dict[str, str] = {}
    for r in rows:
        newest[r["product_id"]] = max(newest.get(r["product_id"], ""), r["bulletin"])
    return lists, [
        {
            "product_id": r["product_id"],
            "product_name": r["product_name"],
            "category": r["category"],
            "brand": brand_of(r["product_name"]),
            "size": r["size"],
            "size_value": float(r["size_value"]),
            "size_unit": r["size_unit"],
            "list": lists.index(r["bulletin"]),
            "is_newest": newest[r["product_id"]] == r["bulletin"],
            "srp": float(r["dti_srp"]),
        }
        for r in rows
    ]


def features(rows: list[dict[str, Any]]) -> np.ndarray:
    return np.array([[r["category"], r["brand"], np.log(r["size_value"]), r["list"]] for r in rows], dtype=object)


def make_model(name: str, trees: int = TREES):
    learner = (
        RandomForestRegressor(n_estimators=trees, min_samples_leaf=2, random_state=SEED)
        if name != "Ridge Regression"
        else Ridge(alpha=1.0)
    )
    encode = make_column_transformer(
        (OneHotEncoder(handle_unknown="ignore", sparse_output=False), [0, 1]), ("passthrough", [2, 3])
    )
    return make_pipeline(encode, learner)


def category_average(train: list[dict[str, Any]], target: list[dict[str, Any]]) -> np.ndarray:
    """Plain rule to beat: the category's middle price per gram or mL, times the pack size."""
    per_unit: dict[str, list[float]] = {}
    for r in train:
        per_unit.setdefault(r["category"], []).append(r["srp"] / r["size_value"])
    overall = float(np.median([v for values in per_unit.values() for v in values]))
    return np.array([np.median(per_unit.get(r["category"], [overall])) * r["size_value"] for r in target])


def starting_point(name: str, train: list[dict[str, Any]], target: list[dict[str, Any]]) -> np.ndarray:
    """What the learner corrects, as a log price. Zero means it learns the whole price itself."""
    return np.log(category_average(train, target)) if name == CORRECTED else np.zeros(len(target))


def fit(name: str, rows: list[dict[str, Any]]):
    # Learning the log of the price makes a 10% miss count the same for cheap and expensive items.
    return make_model(name).fit(features(rows), np.log(prices(rows)) - starting_point(name, rows, rows))


def estimate(name: str, train: list[dict[str, Any]], target: list[dict[str, Any]]) -> np.ndarray:
    if name == BASELINE:
        return category_average(train, target)
    return np.exp(fit(name, train).predict(features(target)) + starting_point(name, train, target))


def score(actual: np.ndarray, guess: np.ndarray) -> dict[str, float]:
    miss = np.abs(guess - actual)
    return {
        "typical_error_pct": round(float(np.median(miss / actual)) * 100, 1),
        "within_20_pct": round(float(np.mean(miss / actual <= 0.20)) * 100, 1),
        "mae_pesos": round(float(miss.mean()), 2),
        "r2": round(float(r2_score(actual, guess)), 3),
    }


def prices(rows: list[dict[str, Any]]) -> np.ndarray:
    return np.array([r["srp"] for r in rows])


def pick(rows: list[dict[str, Any]], indexes) -> list[dict[str, Any]]:
    return [rows[i] for i in indexes]


def latest_only(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Score each product once, at its newest price, so repeated lists don't inflate the count."""
    return [r for r in rows if r["is_newest"]]


def brand_group(row: dict[str, Any]) -> str:
    return f"{row['category']}|{row['brand']}"


def with_scans(known: list[dict[str, Any]], target: list[dict[str, Any]], scans: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Add scans to the training rows, except brands in the target, so no test answer leaks in."""
    hidden = {brand_group(r) for r in target}
    return known + [s for s in scans if brand_group(s) not in hidden]


class Progress:
    """Prints each step and saves it, so the viewer page can follow along."""

    def __init__(self, slow: bool):
        self.pause = 0.6 if slow else 0.0
        self.report: dict[str, Any] = {
            "status": "training",
            "total_steps": TOTAL_STEPS,
            "started_at": datetime.now(timezone.utc).isoformat(),
            "steps": [],
            "tree_curve": [],
        }

    def save(self) -> None:
        ARTIFACTS.mkdir(parents=True, exist_ok=True)
        temp = REPORT_PATH.with_suffix(".tmp")
        temp.write_text(json.dumps(self.report, indent=2, ensure_ascii=False), encoding="utf-8")
        for attempt in range(10):
            try:
                os.replace(temp, REPORT_PATH)
                break
            except PermissionError:  # Windows: the viewer may be reading the file right now
                if attempt == 9:
                    raise
                time.sleep(0.05)
        time.sleep(self.pause)

    def step(self, title: str, detail: str, **data: Any) -> None:
        self.report["steps"].append({"title": title, "detail": detail})
        self.report.update(data)
        print(f"[{len(self.report['steps'])}/{TOTAL_STEPS}] {title}: {detail}", flush=True)
        self.save()


def train(slow: bool = False) -> dict[str, Any]:
    log = Progress(slow)
    try:
        return _train(log)
    except Exception:
        log.report["status"] = "failed"
        log.save()
        raise


def _train(log: Progress) -> dict[str, Any]:
    lists, rows = load_products()
    sm_rows = load_sm_products(rows)
    dti_count, rows = len(rows), rows + sm_rows
    scans = load_scan_prices(rows)
    log.step(
        "Load the prices",
        f"{dti_count} from {len(lists)} DTI lists, {len(sm_rows)} from SM Markets and {len(scans)} from approved shelf scans",
    )

    groups = np.array([brand_group(r) for r in rows])
    train_index, test_index = next(GroupShuffleSplit(1, test_size=0.2, random_state=SEED).split(rows, groups=groups))
    known_rows, test_rows = pick(rows, train_index), latest_only(pick(rows, test_index))
    train_rows = with_scans(known_rows, test_rows, scans)
    log.step(
        "Split 80/20 by brand",
        f"Training on {len(train_rows)} prices; {len(test_rows)} products from unseen brands are locked away",
        dataset={
            "lists": lists,
            "prices": len(rows) + len(scans),
            "scan_prices": len(scans),
            "training_prices": len(train_rows),
            "training_products": len({r["product_id"] for r in train_rows}),
            "test_products": len(test_rows),
        },
    )

    folds = []
    for a, b in GroupKFold(FOLDS).split(known_rows, groups=groups[train_index]):
        target = latest_only(pick(known_rows, b))
        # Brands in the final test stay hidden during practice too.
        folds.append((with_scans(pick(known_rows, a), target + test_rows, scans), target))
    actual = np.concatenate([prices(target) for _, target in folds])
    candidates = []
    for name in (BASELINE, *MODELS):
        guesses = np.concatenate([estimate(name, known, target) for known, target in folds])
        candidates.append({"name": name, **score(actual, guesses)})
        log.step(
            f"Practice round: {name}",
            f"Typically off by {candidates[-1]['typical_error_pct']}%",
            candidates=list(candidates),
        )
    best = min((c for c in candidates if c["name"] != BASELINE), key=lambda c: c["typical_error_pct"])["name"]
    log.report["selected"] = best

    # Grow the forest a few trees at a time to show the practice error settling.
    grown = best if best != "Ridge Regression" else "Random Forest"
    log.report["tree_curve_model"] = grown
    encoders = [make_model(grown)[0].fit(features(known)) for known, _ in folds]
    forests = [make_model(grown)[1].set_params(warm_start=True) for _ in folds]
    for count in range(10, TREES + 1, 10):
        guesses = [
            np.exp(
                forest.set_params(n_estimators=count)
                .fit(encoder.transform(features(known)), np.log(prices(known)) - starting_point(grown, known, known))
                .predict(encoder.transform(features(target)))
                + starting_point(grown, known, target)
            )
            for (known, target), encoder, forest in zip(folds, encoders, forests)
        ]
        error = score(actual, np.concatenate(guesses))["typical_error_pct"]
        log.report["tree_curve"].append({"trees": count, "typical_error_pct": error})
        print(f"      {count:>3} trees: typically off by {error}%", flush=True)
        log.save()

    # The one and only look at the locked-away products.
    guesses = estimate(best, train_rows, test_rows)
    result, baseline = score(prices(test_rows), guesses), score(prices(test_rows), estimate(BASELINE, train_rows, test_rows))
    log.step(
        "Final test",
        f"{best} is typically off by {result['typical_error_pct']}% on unseen brands (category average: {baseline['typical_error_pct']}%)",
        test={
            "beats_baseline": result["typical_error_pct"] < baseline["typical_error_pct"],
            "model": result,
            "baseline": baseline,
            "products": [
                {k: r[k] for k in ("product_id", "product_name", "size", "category", "srp")} | {"estimate": round(float(g), 2)}
                for r, g in sorted(zip(test_rows, guesses), key=lambda pair: pair[0]["srp"])
            ],
        },
    )

    rows = rows + scans
    sizes: dict[str, dict[str, Any]] = {}
    for r in rows:
        seen = sizes.setdefault(r["category"], {"unit": r["size_unit"], "min": r["size_value"], "max": r["size_value"]})
        seen["min"], seen["max"] = min(seen["min"], r["size_value"]), max(seen["max"], r["size_value"])
    joblib.dump(
        {
            "model": fit(best, rows),
            "name": best,
            "training_rows": rows,
            "newest_list": len(lists) - 1,
            "sizes": sizes,
            "typical_error_pct": result["typical_error_pct"],
        },
        MODEL_PATH,
    )
    log.report.update(status="done", finished_at=datetime.now(timezone.utc).isoformat())
    log.step("Save the model", f"Trained again on all {len(rows)} prices and saved as {MODEL_PATH.name}")
    return log.report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--slow", action="store_true", help="pause between steps so you can follow the viewer page")
    parser.add_argument("--online", action="store_true", help="learn from the live website's approved scans")
    options = parser.parse_args()
    if options.online:
        use_online()
    train(slow=options.slow)
