import csv
import io
import json
import logging
from pathlib import Path
from typing import List, Dict
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse
from models.schemas import (
    TagCost, RICoverageResult, WebhookConfig, CompareResult, CompareReport,
)
from config import settings
from services import recommendation_tracker, webhook_service

router = APIRouter()
logger = logging.getLogger(__name__)


def _load_report_data(report_id: str) -> dict:
    report_path = Path(settings.REPORTS_DIR) / f"{report_id}.json"
    if not report_path.exists():
        raise HTTPException(status_code=404, detail=f"Report {report_id} not found")
    try:
        with open(report_path, "r") as f:
            return json.load(f)
    except Exception as e:
        logger.error(f"Error loading report {report_id}: {e}")
        raise HTTPException(status_code=500, detail="Failed to load report")


@router.get("/analysis/{report_id}/tags", response_model=List[TagCost])
async def get_tags(report_id: str):
    data = _load_report_data(report_id)
    return data.get("tags", []) or []


@router.get("/analysis/{report_id}/ri-coverage", response_model=RICoverageResult)
async def get_ri_coverage(report_id: str):
    data = _load_report_data(report_id)
    ri = data.get("ri_coverage")
    if not ri:
        return RICoverageResult(
            on_demand_cost=0, potential_ri_savings=0, coverage_pct=0, opportunities=[]
        )
    return ri


@router.get("/analysis/{report_id}/export/csv")
async def export_csv(report_id: str):
    data = _load_report_data(report_id)
    services = data.get("top_services", [])

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Service", "Monthly Cost", "% of Total", "Savings Opportunity"])

    recs = data.get("recommendations", [])
    savings_by_service: Dict[str, float] = {}
    for r in recs:
        svc = r.get("service", "")
        savings_by_service[svc] = savings_by_service.get(svc, 0) + float(r.get("estimated_monthly_savings", 0))

    for s in services:
        writer.writerow([
            s.get("display_name", s.get("service", "")),
            f"{float(s.get('total_cost', 0)):.2f}",
            f"{float(s.get('percentage', 0)):.1f}%",
            f"{savings_by_service.get(s.get('service', ''), 0):.2f}",
        ])

    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=costs.csv"},
    )


@router.get("/compare", response_model=CompareResult)
async def compare_reports(ids: str = Query(...)):
    id_list = [i.strip() for i in ids.split(",") if i.strip()]
    if len(id_list) < 1:
        raise HTTPException(status_code=400, detail="Provide at least one report id")

    reports: List[CompareReport] = []
    for rid in id_list:
        data = _load_report_data(rid)
        summary = data.get("summary", {})
        reports.append(CompareReport(
            report_id=rid,
            label=data.get("account_label") or data.get("filename", rid),
            total_cost=float(summary.get("total_cost", 0)),
            potential_savings=float(summary.get("potential_savings", 0)),
            daily_costs=data.get("daily_costs", []),
            services=data.get("top_services", []),
        ))

    if len(reports) >= 2:
        first, last = reports[0].total_cost, reports[-1].total_cost
        delta_cost = last - first
        delta_pct = (delta_cost / first * 100) if first > 0 else 0
    else:
        delta_cost = 0.0
        delta_pct = 0.0

    return CompareResult(
        reports=reports,
        delta_cost=round(delta_cost, 2),
        delta_pct=round(delta_pct, 1),
    )


@router.get("/rec-tracker/{report_id}", response_model=Dict[str, str])
async def get_rec_statuses(report_id: str):
    return recommendation_tracker.get_statuses(report_id)


@router.post("/rec-tracker/{report_id}/{rec_id}")
async def set_rec_status(report_id: str, rec_id: str, payload: dict):
    status = payload.get("status")
    valid = {"todo", "in_progress", "done", "dismissed"}
    if status not in valid:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of {valid}")
    recommendation_tracker.set_status(report_id, rec_id, status)
    return {"report_id": report_id, "rec_id": rec_id, "status": status}


@router.get("/webhooks")
async def get_webhooks():
    return webhook_service.get_config()


@router.post("/webhooks", response_model=WebhookConfig)
async def save_webhooks(config: WebhookConfig):
    webhook_service.save_config(config.model_dump())
    return config
