import uuid
import json
import os
import aiofiles
import logging
from datetime import datetime
from pathlib import Path
from fastapi import APIRouter, UploadFile, File, HTTPException, BackgroundTasks, Form
from typing import Optional
from models.schemas import UploadResponse, AnalysisResult
from services.billing_parser import process_billing_file
from services.cost_analyzer import run_full_analysis
from services.forecasting import forecast_costs, compute_forecast_summary
from services.anomaly_detector import detect_anomalies
from services.tag_analyzer import analyze_tags
from services.ri_analyzer import analyze_ri_coverage
from services import ollama_service
from config import settings

router = APIRouter()
logger = logging.getLogger(__name__)


def get_report_path(report_id: str) -> Path:
    return Path(settings.REPORTS_DIR) / f"{report_id}.json"


async def run_ai_enrichment(report_id: str):
    report_path = get_report_path(report_id)
    if not report_path.exists():
        return
    try:
        async with aiofiles.open(report_path, "r") as f:
            data = json.loads(await f.read())
        analysis = AnalysisResult(**data)

        ai_summary = await ollama_service.generate_ai_summary(
            analysis.summary, analysis.top_services, analysis.recommendations,
        )
        if ai_summary:
            analysis.ai_summary = ai_summary

        ai_insights = await ollama_service.generate_ai_insights(
            analysis.summary, analysis.top_services,
        )
        if ai_insights:
            analysis.ai_insights = ai_insights

        async with aiofiles.open(report_path, "w") as f:
            await f.write(analysis.model_dump_json())

        logger.info(f"AI enrichment completed for {report_id}")
    except Exception as e:
        logger.error(f"AI enrichment failed for {report_id}: {e}")


@router.post("/upload", response_model=UploadResponse)
async def upload_billing_file(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    account_label: Optional[str] = Form(None),
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file provided")

    allowed_extensions = {".csv", ".xlsx", ".xls", ".json"}
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in allowed_extensions:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type. Please upload: {', '.join(allowed_extensions)}",
        )

    content = await file.read()
    if len(content) > settings.MAX_FILE_SIZE_MB * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"File too large. Max: {settings.MAX_FILE_SIZE_MB}MB")
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="File is empty")

    try:
        parsed = process_billing_file(content, file.filename)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error(f"File parsing error: {e}")
        raise HTTPException(status_code=500, detail="Failed to parse billing file")

    df = parsed["dataframe"]
    report_id = str(uuid.uuid4())

    try:
        analysis_data = run_full_analysis(df, parsed["period_start"], parsed["period_end"])
    except Exception as e:
        logger.error(f"Analysis error: {e}")
        raise HTTPException(status_code=500, detail="Failed to analyze billing data")

    # Forecasting
    try:
        forecast_points = forecast_costs(df, days_ahead=90)
        forecast_summary = compute_forecast_summary(forecast_points)
    except Exception as e:
        logger.warning(f"Forecasting failed: {e}")
        forecast_points = []
        forecast_summary = None

    # Anomaly detection
    try:
        anomalies = detect_anomalies(df)
    except Exception as e:
        logger.warning(f"Anomaly detection failed: {e}")
        anomalies = []

    # Tag-based allocation + RI coverage
    try:
        tags = analyze_tags(df)
    except Exception as e:
        logger.warning(f"Tag analysis failed: {e}")
        tags = []
    try:
        ri_coverage = analyze_ri_coverage(df)
    except Exception as e:
        logger.warning(f"RI analysis failed: {e}")
        ri_coverage = None

    from models.schemas import ForecastSummary
    fs = ForecastSummary(**forecast_summary) if forecast_summary else None

    analysis = AnalysisResult(
        report_id=report_id,
        filename=file.filename,
        account_label=account_label or file.filename.replace(".csv", "").replace(".xlsx", ""),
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
        ai_summary=None,
        ai_insights=None,
        tags=tags,
        ri_coverage=ri_coverage,
        status="completed",
    )

    report_path = get_report_path(report_id)
    Path(settings.REPORTS_DIR).mkdir(parents=True, exist_ok=True)
    async with aiofiles.open(report_path, "w") as f:
        await f.write(analysis.model_dump_json())

    background_tasks.add_task(run_ai_enrichment, report_id)

    return UploadResponse(
        report_id=report_id,
        filename=file.filename,
        message=f"Analyzed successfully. Found {len(anomalies)} anomalies. AI insights generating in background.",
        status="completed",
    )
