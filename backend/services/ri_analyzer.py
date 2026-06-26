import pandas as pd
import logging

logger = logging.getLogger(__name__)

EC2_RI_DISCOUNT = 0.40
RDS_RI_DISCOUNT = 0.35


def analyze_ri_coverage(df: pd.DataFrame) -> dict:
    """Detect On-Demand EC2/RDS usage and estimate Reserved Instance savings potential."""
    empty = {
        "on_demand_cost": 0.0,
        "potential_ri_savings": 0.0,
        "coverage_pct": 0.0,
        "opportunities": [],
    }
    if df is None or df.empty:
        return empty

    cols = df.columns
    has_lit = "line_item_type" in cols
    usage_type = df["usage_type"].fillna("").astype(str) if "usage_type" in cols else pd.Series([""] * len(df))

    # On-Demand usage line items: BoxUsage (EC2) / InstanceUsage (RDS)
    is_usage = df["line_item_type"].astype(str).eq("Usage") if has_lit else pd.Series([True] * len(df), index=df.index)
    is_ondemand = usage_type.str.contains("BoxUsage", case=False, na=False) | \
        usage_type.str.contains("InstanceUsage", case=False, na=False)

    od = df[is_usage & is_ondemand].copy()
    if od.empty:
        # fall back to EC2/RDS services if usage_type not present
        od = df[is_usage & df["service"].isin(["AmazonEC2", "AmazonRDS"])].copy() if "service" in cols else od
    if od.empty:
        return empty

    on_demand_cost = float(od["cost"].sum())

    opportunities = []
    total_potential = 0.0

    od["_is_rds"] = od["service"].astype(str).eq("AmazonRDS") | usage_type.loc[od.index].str.contains("InstanceUsage", case=False, na=False)

    agg = od.groupby("resource_id" if "resource_id" in od.columns else "service").agg(
        total_cost=("cost", "sum"),
        service=("service", "first"),
        instance_type=("instance_type", "first") if "instance_type" in od.columns else ("service", "first"),
        is_rds=("_is_rds", "max"),
    ).reset_index()

    rid_col = "resource_id" if "resource_id" in od.columns else "service"

    for _, row in agg.iterrows():
        monthly_cost = float(row["total_cost"])
        if monthly_cost < 10:
            continue
        is_rds = bool(row.get("is_rds", False)) or str(row["service"]) == "AmazonRDS"
        discount = RDS_RI_DISCOUNT if is_rds else EC2_RI_DISCOUNT
        ri_monthly_cost = monthly_cost * (1 - discount)
        monthly_savings = monthly_cost - ri_monthly_cost
        annual_savings = monthly_savings * 12
        total_potential += monthly_savings

        resource_id = str(row[rid_col]) if rid_col in row else ""
        if not resource_id or resource_id == "nan":
            resource_id = str(row["service"])

        # confidence based on monthly spend magnitude
        if monthly_cost >= 200:
            confidence = "high"
        elif monthly_cost >= 50:
            confidence = "medium"
        else:
            confidence = "low"

        opportunities.append({
            "service": str(row["service"]),
            "resource_id": resource_id,
            "instance_type": str(row.get("instance_type", "") or ""),
            "monthly_cost": round(monthly_cost, 2),
            "ri_monthly_cost": round(ri_monthly_cost, 2),
            "annual_savings": round(annual_savings, 2),
            "confidence": confidence,
        })

    opportunities.sort(key=lambda o: o["annual_savings"], reverse=True)

    # coverage_pct = portion of EC2/RDS cost that is NOT on-demand (already reserved)
    if "service" in cols:
        compute_total = float(df[df["service"].isin(["AmazonEC2", "AmazonRDS"])]["cost"].sum())
    else:
        compute_total = on_demand_cost
    covered = max(compute_total - on_demand_cost, 0)
    coverage_pct = round((covered / compute_total * 100) if compute_total > 0 else 0, 1)

    return {
        "on_demand_cost": round(on_demand_cost, 2),
        "potential_ri_savings": round(total_potential, 2),
        "coverage_pct": coverage_pct,
        "opportunities": opportunities[:50],
    }
