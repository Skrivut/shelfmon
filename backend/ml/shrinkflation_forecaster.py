"""Shrinkflation detection and Linear Regression unit-price trend forecasting."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any

import numpy as np
from sklearn.linear_model import LinearRegression


@dataclass
class ShrinkflationResult:
    is_shrinkflation: bool
    baseline_weight: float
    current_weight: float
    weight_drop_pct: float
    unit_price: float
    baseline_unit_price: float
    effective_inflation_pct: float
    summary: str


def detect_shrinkflation(
    current_weight: float,
    baseline_weight: float,
    current_price: float,
    baseline_unit_price: float | None = None,
) -> ShrinkflationResult:
    """Flag shrinkflation when net weight drops >=3% relative to historical SKU baseline."""
    unit_price = round(current_price / max(current_weight, 1e-6), 4)
    if baseline_weight <= 0:
        return ShrinkflationResult(
            is_shrinkflation=False,
            baseline_weight=current_weight,
            current_weight=current_weight,
            weight_drop_pct=0.0,
            unit_price=unit_price,
            baseline_unit_price=unit_price,
            effective_inflation_pct=0.0,
            summary="Baseline weight established for new SKU.",
        )

    weight_drop_pct = ((baseline_weight - current_weight) / baseline_weight) * 100.0
    ref_unit_price = baseline_unit_price if (baseline_unit_price and baseline_unit_price > 0) else unit_price
    eff_inflation = ((unit_price - ref_unit_price) / ref_unit_price) * 100.0

    is_shrink = weight_drop_pct >= 3.0
    if is_shrink:
        summary = (
            f"Shrinkflation detected! Net content dropped {weight_drop_pct:.1f}% "
            f"({baseline_weight:g} -> {current_weight:g}), pushing unit cost "
            f"{eff_inflation:+.1f}% vs baseline."
        )
    else:
        summary = f"Net content matches standard baseline ({current_weight:g} vs {baseline_weight:g})."

    return ShrinkflationResult(
        is_shrinkflation=is_shrink,
        baseline_weight=round(baseline_weight, 2),
        current_weight=round(current_weight, 2),
        weight_drop_pct=round(weight_drop_pct, 2),
        unit_price=unit_price,
        baseline_unit_price=round(ref_unit_price, 4),
        effective_inflation_pct=round(eff_inflation, 2),
        summary=summary,
    )


def forecast_unit_price_trend(logs: list[dict[str, Any]], forecast_days: int = 30) -> dict[str, Any]:
    """Fit scikit-learn LinearRegression on historical unit prices to forecast 30-day trend."""
    valid = [l for l in logs if not l.get("is_rejected_spam")]
    if len(valid) < 2:
        current = float(valid[0]["unit_price"]) if valid else 0.0
        return {
            "model": "LinearRegression (insufficient history)",
            "slope_per_day": 0.0,
            "r2_score": 0.0,
            "trend_direction": "stable",
            "current_avg_unit_price": round(current, 4),
            "predicted_30d_unit_price": round(current, 4),
            "predicted_change_pct": 0.0,
            "forecast_points": [],
        }

    parsed = sorted(
        [(datetime.fromisoformat(l["created_at"].replace("Z", "+00:00")), float(l["unit_price"])) for l in valid],
        key=lambda x: x[0],
    )
    t0 = parsed[0][0]
    days = np.array([[(dt - t0).total_seconds() / 86400.0] for dt, _ in parsed], dtype=float)
    y = np.array([val for _, val in parsed], dtype=float)

    reg = LinearRegression()
    reg.fit(days, y)

    slope = float(reg.coef_[0])
    r2 = float(reg.score(days, y)) if np.std(y) > 1e-8 else 1.0
    last_day = float(days[-1][0])
    current_pred = float(reg.predict(np.array([[last_day]]))[0])
    future_pred = max(0.01, float(reg.predict(np.array([[last_day + forecast_days]]))[0]))

    pct_change = ((future_pred - max(current_pred, 1e-6)) / max(current_pred, 1e-6)) * 100.0
    if pct_change >= 2.0:
        direction = "rising"
    elif pct_change <= -2.0:
        direction = "falling"
    else:
        direction = "stable"

    forecast_points = []
    for step in (0, 10, 20, 30):
        val = max(0.01, float(reg.predict(np.array([[last_day + step]]))[0]))
        forecast_points.append({"day_offset": step, "label": f"+{step}d" if step > 0 else "Now", "predicted_unit_price": round(val, 4)})

    return {
        "model": "scikit-learn LinearRegression",
        "slope_per_day": round(slope, 6),
        "r2_score": round(max(0.0, min(1.0, r2)), 4),
        "trend_direction": direction,
        "current_avg_unit_price": round(float(np.mean(y[-min(3, len(y)):])), 4),
        "predicted_30d_unit_price": round(future_pred, 4),
        "predicted_change_pct": round(pct_change, 2),
        "forecast_points": forecast_points,
    }
