import numpy as np
import pandas as pd
from datetime import datetime, timedelta
from typing import List, Dict
from models.schemas import ForecastPoint


def _daily_totals(df: pd.DataFrame) -> pd.Series:
    if "start_date" not in df.columns or df["start_date"].isna().all():
        return pd.Series(dtype=float)
    df_copy = df.copy()
    df_copy["date"] = pd.to_datetime(df_copy["start_date"]).dt.normalize()
    return df_copy.groupby("date")["cost"].sum().sort_index()


def forecast_costs(df: pd.DataFrame, days_ahead: int = 90) -> List[ForecastPoint]:
    daily = _daily_totals(df)
    if len(daily) < 3:
        return _flat_forecast(df, days_ahead)

    x = np.arange(len(daily))
    y = daily.values.astype(float)

    # Fit linear trend
    coeffs = np.polyfit(x, y, deg=1)
    poly = np.poly1d(coeffs)

    # Residual std for confidence interval
    residuals = y - poly(x)
    std = float(np.std(residuals))

    result: List[ForecastPoint] = []

    # Include historical points
    for i, (date, cost) in enumerate(daily.items()):
        fitted = float(poly(i))
        result.append(ForecastPoint(
            date=date.strftime("%Y-%m-%d"),
            projected_cost=round(float(cost), 2),
            lower_bound=round(max(0, fitted - 1.5 * std), 2),
            upper_bound=round(fitted + 1.5 * std, 2),
            is_forecast=False,
        ))

    # Future projections
    last_date = daily.index[-1]
    for d in range(1, days_ahead + 1):
        future_x = len(daily) - 1 + d
        projected = float(poly(future_x))
        projected = max(0, projected)
        future_date = last_date + timedelta(days=d)
        result.append(ForecastPoint(
            date=future_date.strftime("%Y-%m-%d"),
            projected_cost=round(projected, 2),
            lower_bound=round(max(0, projected - 1.5 * std), 2),
            upper_bound=round(projected + 1.5 * std, 2),
            is_forecast=True,
        ))

    return result


def _flat_forecast(df: pd.DataFrame, days_ahead: int) -> List[ForecastPoint]:
    """Fallback when not enough daily data — use monthly average."""
    total = float(df["cost"].sum())
    daily_avg = total / 30.0
    today = datetime.utcnow().date()
    result = []
    for d in range(days_ahead):
        future_date = today + timedelta(days=d)
        result.append(ForecastPoint(
            date=future_date.strftime("%Y-%m-%d"),
            projected_cost=round(daily_avg, 2),
            lower_bound=round(daily_avg * 0.8, 2),
            upper_bound=round(daily_avg * 1.2, 2),
            is_forecast=True,
        ))
    return result


def forecast_by_service(df: pd.DataFrame, days_ahead: int = 30) -> Dict[str, List[ForecastPoint]]:
    if "start_date" not in df.columns or df["start_date"].isna().all():
        return {}

    df_copy = df.copy()
    df_copy["date"] = pd.to_datetime(df_copy["start_date"]).dt.normalize()

    top_services = df_copy.groupby("service")["cost"].sum().nlargest(5).index.tolist()
    result = {}

    for svc in top_services:
        svc_df = df_copy[df_copy["service"] == svc]
        daily = svc_df.groupby("date")["cost"].sum().sort_index()
        if len(daily) < 2:
            continue

        x = np.arange(len(daily))
        y = daily.values.astype(float)
        coeffs = np.polyfit(x, y, deg=1)
        poly = np.poly1d(coeffs)
        std = float(np.std(y - poly(x)))

        points = []
        last_date = daily.index[-1]
        for d in range(1, days_ahead + 1):
            future_x = len(daily) - 1 + d
            projected = max(0, float(poly(future_x)))
            future_date = last_date + timedelta(days=d)
            points.append(ForecastPoint(
                date=future_date.strftime("%Y-%m-%d"),
                projected_cost=round(projected, 2),
                lower_bound=round(max(0, projected - std), 2),
                upper_bound=round(projected + std, 2),
                is_forecast=True,
            ))
        result[svc] = points

    return result


def compute_forecast_summary(forecasts: List[ForecastPoint]) -> Dict:
    future = [f for f in forecasts if f.is_forecast]
    if not future:
        return {}

    next_30 = sum(f.projected_cost for f in future[:30])
    next_60 = sum(f.projected_cost for f in future[:60])
    next_90 = sum(f.projected_cost for f in future[:90])

    historical = [f for f in forecasts if not f.is_forecast]
    avg_daily = (sum(f.projected_cost for f in historical) / len(historical)) if historical else 0
    trend_daily = (future[-1].projected_cost - future[0].projected_cost) / max(len(future), 1)

    return {
        "next_30_days": round(next_30, 2),
        "next_60_days": round(next_60, 2),
        "next_90_days": round(next_90, 2),
        "avg_daily_current": round(avg_daily, 2),
        "trend": "increasing" if trend_daily > 0.5 else "decreasing" if trend_daily < -0.5 else "stable",
        "trend_daily_change": round(trend_daily, 2),
    }
