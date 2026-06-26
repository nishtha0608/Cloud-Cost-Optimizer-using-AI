import pandas as pd
import logging
from typing import List

logger = logging.getLogger(__name__)


def analyze_tags(df: pd.DataFrame) -> List[dict]:
    """Aggregate cost by tag key/value pairs from columns matching tag_* (normalized
    resourcetags columns). Returns list of dicts sorted by total_cost desc."""
    if df is None or df.empty:
        return []

    total_cost = float(df["cost"].sum()) if "cost" in df.columns else 0.0
    if total_cost <= 0:
        return []

    tag_cols = [c for c in df.columns if c.startswith("tag_")]
    if not tag_cols:
        return []

    results: List[dict] = []
    for col in tag_cols:
        tag_key = col[len("tag_"):]
        try:
            series = df[col].fillna("").astype(str).str.strip()
        except Exception:
            continue
        sub = df[series != ""].copy()
        if sub.empty:
            continue
        sub["_tag_value"] = series[series != ""]

        grouped = sub.groupby("_tag_value")["cost"].sum()
        for tag_value, cost in grouped.items():
            cost = float(cost)
            if cost <= 0:
                continue
            svc = (
                sub[sub["_tag_value"] == tag_value]
                .groupby("service")["cost"]
                .sum()
                .sort_values(ascending=False)
            )
            services = {str(k): round(float(v), 2) for k, v in svc.items() if float(v) > 0}
            results.append({
                "tag_key": str(tag_key),
                "tag_value": str(tag_value),
                "total_cost": round(cost, 2),
                "pct": round((cost / total_cost * 100) if total_cost > 0 else 0, 1),
                "services": services,
            })

    results.sort(key=lambda r: r["total_cost"], reverse=True)
    return results
