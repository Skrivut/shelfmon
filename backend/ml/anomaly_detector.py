"""Unsupervised ML (Isolation Forest) + Statistical (Z-Score / IQR) Price Anomaly Detector."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from sklearn.ensemble import IsolationForest


@dataclass
class AnomalyResult:
    is_anomaly: bool
    is_rejected_spam: bool
    z_score: float
    isolation_score: float
    iqr_bounds: tuple[float, float]
    reason: str
    method: str


def evaluate_price_anomaly(
    candidate_unit_price: float,
    historical_unit_prices: list[float],
) -> AnomalyResult:
    """Detect outlier spikes and spam submissions before updating public averages."""
    if candidate_unit_price <= 0:
        return AnomalyResult(
            is_anomaly=True,
            is_rejected_spam=True,
            z_score=0.0,
            isolation_score=-1.0,
            iqr_bounds=(0.0, 0.0),
            reason="Invalid non-positive price or weight.",
            method="validation_guard",
        )

    if len(historical_unit_prices) < 3:
        return AnomalyResult(
            is_anomaly=False,
            is_rejected_spam=False,
            z_score=0.0,
            isolation_score=0.0,
            iqr_bounds=(candidate_unit_price, candidate_unit_price),
            reason="Insufficient baseline samples (<3); accepted to build initial distribution.",
            method="cold_start",
        )

    arr = np.array(historical_unit_prices, dtype=float)
    mean = float(np.mean(arr))
    std = float(np.std(arr))
    median = float(np.median(arr))

    # Z-score (fallback to relative deviation if std is near zero)
    if std > 1e-6:
        z_score = (candidate_unit_price - mean) / std
    else:
        z_score = (candidate_unit_price - mean) / max(mean * 0.1, 1e-4)

    # Interquartile Range (IQR) bounds
    q1, q3 = np.percentile(arr, [25, 75])
    iqr = float(q3 - q1)
    lower_iqr = max(0.0, float(q1) - 1.5 * max(iqr, median * 0.08))
    upper_iqr = float(q3) + 1.5 * max(iqr, median * 0.08)

    # Isolation Forest trained on historical unit prices
    X_train = arr.reshape(-1, 1)
    iso = IsolationForest(contamination=0.12, random_state=42, n_estimators=80)
    iso.fit(X_train)
    pred = int(iso.predict(np.array([[candidate_unit_price]]))[0])  # -1 = outlier, 1 = inlier
    iso_score = float(iso.decision_function(np.array([[candidate_unit_price]]))[0])

    # Hard spam guard: extreme ratio (>3.0x or <0.25x median) or severe Z-score combined with >2.2x/<0.35x median
    extreme_ratio = candidate_unit_price > median * 3.0 or candidate_unit_price < median * 0.25
    moderate_extreme = abs(z_score) >= 6.0 and (
        candidate_unit_price > median * 2.2 or candidate_unit_price < median * 0.35
    )
    if extreme_ratio or moderate_extreme:
        return AnomalyResult(
            is_anomaly=True,
            is_rejected_spam=True,
            z_score=round(float(z_score), 3),
            isolation_score=round(iso_score, 4),
            iqr_bounds=(round(lower_iqr, 4), round(upper_iqr, 4)),
            reason=(
                f"Rejected as unrealistic outlier (Z={z_score:.2f}, IsolationForest={'outlier' if pred == -1 else 'normal'}). "
                f"Expected ~₱{median:.3f}/unit."
            ),
            method="isolation_forest+zscore_spam_guard",
        )

    outside_iqr = candidate_unit_price < lower_iqr or candidate_unit_price > upper_iqr
    is_anomaly = (pred == -1 and abs(z_score) >= 1.6) or outside_iqr or abs(z_score) >= 2.0

    if is_anomaly:
        direction = "above" if candidate_unit_price > median else "below"
        reason = (
            f"Price anomaly flagged ({direction} typical ₱{median:.3f}/unit; "
            f"Z={z_score:.2f}, IsolationForest={'outlier' if pred == -1 else 'borderline'})."
        )
    else:
        reason = f"Verified normal price within IQR [₱{lower_iqr:.3f}, ₱{upper_iqr:.3f}] (Z={z_score:.2f})."

    return AnomalyResult(
        is_anomaly=is_anomaly,
        is_rejected_spam=False,
        z_score=round(float(z_score), 3),
        isolation_score=round(iso_score, 4),
        iqr_bounds=(round(lower_iqr, 4), round(upper_iqr, 4)),
        reason=reason,
        method="isolation_forest+iqr+zscore",
    )
