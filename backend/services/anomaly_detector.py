import numpy as np
import pandas as pd
from typing import List
from models.schemas import AnomalyPoint
from services.billing_parser import SERVICE_DISPLAY_NAMES


def get_display_name(service: str) -> str:
    return SERVICE_DISPLAY_NAMES.get(service, service)


def detect_anomalies(df: pd.DataFrame, z_threshold: float = 2.0) -> List[AnomalyPoint]:
    if "start_date" not in df.columns or df["start_date"].isna().all():
        return []

    df_copy = df.copy()
    df_copy["date"] = pd.to_datetime(df_copy["start_date"]).dt.normalize()

    anomalies: List[AnomalyPoint] = []

    # Per-service daily anomaly detection
    top_services = df_copy.groupby("service")["cost"].sum().nlargest(8).index.tolist()

    for service in top_services:
        svc_df = df_copy[df_copy["service"] == service]
        daily = svc_df.groupby("date")["cost"].sum().sort_index()

        if len(daily) < 5:
            continue

        values = daily.values.astype(float)
        mean = np.mean(values)
        std = np.std(values)

        if std < 0.01:
            continue

        for date, cost in daily.items():
            z = (cost - mean) / std
            if abs(z) >= z_threshold:
                deviation_pct = ((cost - mean) / mean * 100) if mean > 0 else 0
                severity = "high" if abs(z) >= 3.0 else "medium" if abs(z) >= 2.5 else "low"
                anomalies.append(AnomalyPoint(
                    date=date.strftime("%Y-%m-%d"),
                    service=service,
                    display_name=get_display_name(service),
                    actual_cost=round(float(cost), 2),
                    expected_cost=round(float(mean), 2),
                    deviation_pct=round(float(deviation_pct), 1),
                    z_score=round(float(z), 2),
                    severity=severity,
                    description=_describe_anomaly(service, cost, mean, deviation_pct),
                ))

    # Overall daily spend anomaly
    daily_total = df_copy.groupby("date")["cost"].sum().sort_index()
    if len(daily_total) >= 5:
        values = daily_total.values.astype(float)
        mean = np.mean(values)
        std = np.std(values)
        if std > 0.01:
            for date, cost in daily_total.items():
                z = (cost - mean) / std
                if abs(z) >= z_threshold + 0.5:  # slightly higher threshold for totals
                    deviation_pct = ((cost - mean) / mean * 100) if mean > 0 else 0
                    if not any(a.date == date.strftime("%Y-%m-%d") and a.service == "ALL" for a in anomalies):
                        anomalies.append(AnomalyPoint(
                            date=date.strftime("%Y-%m-%d"),
                            service="ALL",
                            display_name="Total Spend",
                            actual_cost=round(float(cost), 2),
                            expected_cost=round(float(mean), 2),
                            deviation_pct=round(float(deviation_pct), 1),
                            z_score=round(float(z), 2),
                            severity="high" if abs(z) >= 3.5 else "medium",
                            description=f"Total daily spend of ${cost:.2f} is {abs(deviation_pct):.0f}% {'above' if deviation_pct > 0 else 'below'} average (${mean:.2f})",
                        ))

    # Sort by severity then date
    severity_order = {"high": 0, "medium": 1, "low": 2}
    anomalies.sort(key=lambda a: (severity_order.get(a.severity, 3), a.date), reverse=False)
    return anomalies[:20]


def _describe_anomaly(service: str, cost: float, mean: float, deviation_pct: float) -> str:
    direction = "spike" if deviation_pct > 0 else "drop"
    display = SERVICE_DISPLAY_NAMES.get(service, service)
    return (
        f"{display} cost {direction}: ${cost:.2f} vs normal ${mean:.2f} "
        f"({abs(deviation_pct):.0f}% {'above' if deviation_pct > 0 else 'below'} average)"
    )
