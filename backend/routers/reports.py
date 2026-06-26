import json
import os
import logging
from pathlib import Path
from datetime import datetime
from typing import List
from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from models.schemas import ReportListItem, AnalysisResult
from services.pdf_generator import generate_pdf_report
from config import settings

router = APIRouter()
logger = logging.getLogger(__name__)


@router.get("/reports", response_model=List[ReportListItem])
async def list_reports():
    reports_dir = Path(settings.REPORTS_DIR)
    if not reports_dir.exists():
        return []

    reports = []
    for filepath in sorted(reports_dir.glob("*.json"), key=os.path.getmtime, reverse=True):
        try:
            with open(filepath, "r") as f:
                data = json.load(f)
            reports.append(ReportListItem(
                report_id=data["report_id"],
                filename=data.get("filename", "unknown"),
                account_label=data.get("account_label"),
                created_at=data.get("created_at", datetime.utcnow().isoformat()),
                total_cost=data.get("summary", {}).get("total_cost", 0),
                potential_savings=data.get("summary", {}).get("potential_savings", 0),
                anomaly_count=len(data.get("anomalies", [])),
                status=data.get("status", "completed"),
            ))
        except Exception as e:
            logger.error(f"Error reading report {filepath}: {e}")
            continue

    return reports


@router.get("/reports/{report_id}/pdf")
async def download_pdf(report_id: str):
    report_path = Path(settings.REPORTS_DIR) / f"{report_id}.json"
    if not report_path.exists():
        raise HTTPException(status_code=404, detail="Report not found")

    try:
        with open(report_path, "r") as f:
            data = json.load(f)
        analysis = AnalysisResult(**data)
        pdf_bytes = generate_pdf_report(analysis)

        filename = f"cloud-cost-report-{report_id[:8]}.pdf"
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    except Exception as e:
        logger.error(f"PDF generation error for {report_id}: {e}")
        raise HTTPException(status_code=500, detail="Failed to generate PDF report")


@router.delete("/reports/{report_id}")
async def delete_report(report_id: str):
    report_path = Path(settings.REPORTS_DIR) / f"{report_id}.json"
    if not report_path.exists():
        raise HTTPException(status_code=404, detail="Report not found")
    try:
        os.remove(report_path)
        return {"message": "Report deleted successfully"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete report: {e}")
