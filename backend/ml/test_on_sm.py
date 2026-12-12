"""Outside test: train on DTI prices only, then estimate SM Markets prices the model has never seen.

Run from the backend folder:
    python -m ml.test_on_sm
"""

from __future__ import annotations

import json

from ml.sm_products import load_sm_products
from ml.train_model import ARTIFACTS, BASELINE, estimate, load_products, prices, score

REPORT_PATH = ARTIFACTS / "sm_test.json"
MODEL = "Random Forest"  # the method chosen in the practice rounds, before any SM price was used


def main() -> None:
    _, dti_rows = load_products()
    sm_rows = load_sm_products(dti_rows)
    actual = prices(sm_rows)
    guesses, simple = estimate(MODEL, dti_rows, sm_rows), estimate(BASELINE, dti_rows, sm_rows)
    report = {
        "products": len(sm_rows),
        "model": score(actual, guesses),
        "baseline": score(actual, simple),
        "estimates": [
            {k: r[k] for k in ("product_name", "size", "category")}
            | {"price": r["srp"], "model": round(float(g), 2), "baseline": round(float(b), 2)}
            for r, g, b in zip(sm_rows, guesses, simple)
        ],
    }
    ARTIFACTS.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")

    for r in report["estimates"]:
        print(f"{r['category'][:16]:16} {r['product_name'][:40]:40} {r['size']:>7}  real {r['price']:>7.2f}  model {r['model']:>7.2f}  average {r['baseline']:>7.2f}")
    print(f"\n{len(sm_rows)} SM products\n{MODEL}: {report['model']}\n{BASELINE}: {report['baseline']}")


if __name__ == "__main__":
    main()
