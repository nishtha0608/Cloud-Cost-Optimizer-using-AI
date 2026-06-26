import json
import logging
from pathlib import Path
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse
from models.schemas import AnalysisResult, ChatRequest
from services import ollama_service
from config import settings
from services.billing_parser import SERVICE_DISPLAY_NAMES
from services.cost_analyzer import get_display_name

router = APIRouter()
logger = logging.getLogger(__name__)


def load_report(report_id: str) -> AnalysisResult:
    report_path = Path(settings.REPORTS_DIR) / f"{report_id}.json"
    if not report_path.exists():
        raise HTTPException(status_code=404, detail=f"Report {report_id} not found")
    try:
        with open(report_path, "r") as f:
            data = json.load(f)
        return AnalysisResult(**data)
    except Exception as e:
        logger.error(f"Error loading report {report_id}: {e}")
        raise HTTPException(status_code=500, detail="Failed to load report")


@router.get("/analysis/{report_id}", response_model=AnalysisResult)
async def get_analysis(report_id: str):
    return load_report(report_id)


@router.get("/analysis/{report_id}/status")
async def get_analysis_status(report_id: str):
    report_path = Path(settings.REPORTS_DIR) / f"{report_id}.json"
    if not report_path.exists():
        raise HTTPException(status_code=404, detail="Report not found")

    with open(report_path, "r") as f:
        data = json.load(f)

    return {
        "report_id": report_id,
        "status": data.get("status", "unknown"),
        "has_ai_summary": data.get("ai_summary") is not None,
        "has_ai_insights": data.get("ai_insights") is not None,
    }


@router.post("/chat")
async def chat_with_report(request: ChatRequest):
    analysis = load_report(request.report_id)

    # Build context string from the report
    services_text = "\n".join(
        f"  - {s.display_name}: ${s.total_cost:.2f}/month ({s.percentage:.1f}%)"
        for s in analysis.top_services[:8]
    )
    recs_text = "\n".join(
        f"  - {r.title}: Save ${r.estimated_monthly_savings:.2f}/month"
        for r in analysis.recommendations[:6]
    )
    idle_text = "\n".join(
        f"  - {r.resource_id} ({r.resource_type}): ${r.monthly_cost:.2f}/month — {r.reason}"
        for r in analysis.idle_resources[:5]
    )

    context = f"""AWS Cost Report: {analysis.filename}
Period: {analysis.summary.billing_period_start} to {analysis.summary.billing_period_end}
Total Cost: ${analysis.summary.total_cost:,.2f}/month
Top Service: {analysis.summary.top_service}
Total Resources: {analysis.summary.total_resources}
Idle Resources: {analysis.summary.idle_resource_count}
Potential Savings: ${analysis.summary.potential_savings:,.2f}/month ({analysis.summary.savings_percentage:.1f}%)

Services:
{services_text}

Recommendations:
{recs_text}

Idle/Underutilized Resources:
{idle_text}

AI Summary: {analysis.ai_summary or 'Not yet generated'}"""

    messages = [{"role": m.role, "content": m.content} for m in request.messages]

    async def stream_response():
        async for chunk in ollama_service.chat_with_context(messages, context):
            yield chunk

    return StreamingResponse(stream_response(), media_type="text/plain")


@router.get("/ollama/health")
async def ollama_health():
    is_healthy = await ollama_service.check_ollama_health()
    model_available = await ollama_service.ensure_model_available() if is_healthy else False
    return {
        "ollama_running": is_healthy,
        "model_available": model_available,
        "model": settings.OLLAMA_MODEL,
        "ollama_url": settings.OLLAMA_BASE_URL,
    }
