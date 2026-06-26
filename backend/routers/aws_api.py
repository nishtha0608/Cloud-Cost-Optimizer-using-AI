import uuid
import json
import logging
from datetime import datetime, timedelta
from pathlib import Path
import pandas as pd
import aiofiles
from fastapi import APIRouter, HTTPException
from models.schemas import AnalysisResult
from services.cost_analyzer import run_full_analysis
from services.forecasting import forecast_costs, compute_forecast_summary
from services.anomaly_detector import detect_anomalies
from services.tag_analyzer import analyze_tags
from services.ri_analyzer import analyze_ri_coverage
from config import settings

router = APIRouter()
logger = logging.getLogger(__name__)

# AWS Cost Explorer service codes are display names; map a few back to internal codes
_SERVICE_CODE_MAP = {
    "Amazon Elastic Compute Cloud - Compute": "AmazonEC2",
    "Amazon Simple Storage Service": "AmazonS3",
    "Amazon Relational Database Service": "AmazonRDS",
    "AWS Lambda": "AWSLambda",
    "Amazon CloudFront": "AmazonCloudFront",
    "Amazon DynamoDB": "AmazonDynamoDB",
}


@router.post("/aws/fetch")
async def fetch_aws_costs(payload: dict):
    try:
        import boto3  # noqa: F401
    except ImportError:
        raise HTTPException(status_code=400, detail="boto3 not installed on the server")

    access_key = payload.get("access_key")
    secret_key = payload.get("secret_key")
    if not access_key or not secret_key:
        raise HTTPException(status_code=400, detail="access_key and secret_key are required")

    region = payload.get("region", "us-east-1")
    days = int(payload.get("days", 30))

    try:
        import boto3
        client = boto3.client(
            "ce",
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
            region_name=region,
        )
        end = datetime.utcnow().date()
        start = end - timedelta(days=days)
        response = client.get_cost_and_usage(
            TimePeriod={"Start": str(start), "End": str(end)},
            Granularity="DAILY",
            Metrics=["UnblendedCost"],
            GroupBy=[{"Type": "DIMENSION", "Key": "SERVICE"}],
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"AWS Cost Explorer fetch failed: {e}")
        raise HTTPException(status_code=400, detail=f"AWS fetch failed: {e}")

    rows = []
    for result in response.get("ResultsByTime", []):
        date = result.get("TimePeriod", {}).get("Start")
        for group in result.get("Groups", []):
            svc_name = group.get("Keys", ["Unknown"])[0]
            amount = float(group.get("Metrics", {}).get("UnblendedCost", {}).get("Amount", 0))
            rows.append({
                "service": _SERVICE_CODE_MAP.get(svc_name, svc_name),
                "cost": amount,
                "usage_amount": 0.0,
                "usage_type": "",
                "resource_id": svc_name,
                "region": region,
                "description": svc_name,
                "operation": "",
                "line_item_type": "Usage",
                "instance_type": "",
                "start_date": pd.to_datetime(date),
                "end_date": pd.to_datetime(date),
            })

    if not rows:
        raise HTTPException(status_code=422, detail="No cost data returned from AWS")

    df = pd.DataFrame(rows)
    period_start = str(df["start_date"].min().date())
    period_end = str(df["end_date"].max().date())

    try:
        analysis_data = run_full_analysis(df, period_start, period_end)
    except Exception as e:
        logger.error(f"Analysis error: {e}")
        raise HTTPException(status_code=500, detail="Failed to analyze AWS data")

    try:
        forecast_points = forecast_costs(df, days_ahead=90)
        forecast_summary = compute_forecast_summary(forecast_points)
    except Exception:
        forecast_points = []
        forecast_summary = None
    try:
        anomalies = detect_anomalies(df)
    except Exception:
        anomalies = []
    try:
        tags = analyze_tags(df)
    except Exception:
        tags = []
    try:
        ri_coverage = analyze_ri_coverage(df)
    except Exception:
        ri_coverage = None

    from models.schemas import ForecastSummary
    fs = ForecastSummary(**forecast_summary) if forecast_summary else None

    report_id = str(uuid.uuid4())
    label = f"AWS Cost Explorer ({period_start} → {period_end})"
    analysis = AnalysisResult(
        report_id=report_id,
        filename=f"aws-cost-explorer-{report_id[:8]}.json",
        account_label=label,
        created_at=datetime.utcnow(),
        summary=analysis_data["summary"],
        top_services=analysis_data["top_services"],
        idle_resources=analysis_data["idle_resources"],
        recommendations=analysis_data["recommendations"],
        cost_by_region=analysis_data["region_costs"],
        daily_costs=analysis_data["cost_trends"],
        forecast=forecast_points,
        forecast_summary=fs,
        anomalies=anomalies,
        tags=tags,
        ri_coverage=ri_coverage,
        status="completed",
    )

    report_path = Path(settings.REPORTS_DIR) / f"{report_id}.json"
    Path(settings.REPORTS_DIR).mkdir(parents=True, exist_ok=True)
    async with aiofiles.open(report_path, "w") as f:
        await f.write(analysis.model_dump_json())

    return {"report_id": report_id, "message": "AWS cost data fetched and analyzed successfully"}
