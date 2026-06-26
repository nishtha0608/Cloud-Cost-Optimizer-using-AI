import json
import uuid
import logging
from pathlib import Path
from datetime import datetime
from typing import List
from fastapi import APIRouter, HTTPException
from models.schemas import Budget, BudgetAlert, BudgetCreate
from config import settings

router = APIRouter()
logger = logging.getLogger(__name__)

BUDGETS_FILE = Path(settings.REPORTS_DIR) / "budgets.json"


def load_budgets() -> List[Budget]:
    BUDGETS_FILE.parent.mkdir(parents=True, exist_ok=True)
    if not BUDGETS_FILE.exists():
        return []
    try:
        with open(BUDGETS_FILE) as f:
            data = json.load(f)
        return [Budget(**b) for b in data]
    except Exception:
        return []


def save_budgets(budgets: List[Budget]):
    BUDGETS_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(BUDGETS_FILE, "w") as f:
        json.dump([b.model_dump(mode="json") for b in budgets], f, default=str)


@router.get("/budgets", response_model=List[Budget])
async def list_budgets():
    return load_budgets()


@router.post("/budgets", response_model=Budget)
async def create_budget(payload: BudgetCreate):
    budgets = load_budgets()
    budget = Budget(
        id=str(uuid.uuid4()),
        name=payload.name,
        amount=payload.amount,
        period=payload.period,
        services=payload.services,
        alert_threshold=payload.alert_threshold,
        created_at=datetime.utcnow(),
    )
    budgets.append(budget)
    save_budgets(budgets)
    return budget


@router.put("/budgets/{budget_id}", response_model=Budget)
async def update_budget(budget_id: str, payload: BudgetCreate):
    budgets = load_budgets()
    for i, b in enumerate(budgets):
        if b.id == budget_id:
            budgets[i] = Budget(
                id=budget_id,
                name=payload.name,
                amount=payload.amount,
                period=payload.period,
                services=payload.services,
                alert_threshold=payload.alert_threshold,
                created_at=b.created_at,
            )
            save_budgets(budgets)
            return budgets[i]
    raise HTTPException(status_code=404, detail="Budget not found")


@router.delete("/budgets/{budget_id}")
async def delete_budget(budget_id: str):
    budgets = load_budgets()
    budgets = [b for b in budgets if b.id != budget_id]
    save_budgets(budgets)
    return {"message": "Budget deleted"}


@router.get("/budgets/check/{report_id}", response_model=List[BudgetAlert])
async def check_budget_alerts(report_id: str):
    from routers.analysis import load_report
    analysis = load_report(report_id)
    budgets = load_budgets()
    alerts: List[BudgetAlert] = []

    for budget in budgets:
        if budget.services:
            current = sum(
                s.total_cost for s in analysis.top_services
                if s.service in budget.services
            )
        else:
            current = analysis.summary.total_cost

        # Scale to budget period
        period_multiplier = 3 if budget.period == "quarterly" else 1
        budget_amount = budget.amount * period_multiplier
        pct_used = (current / budget_amount * 100) if budget_amount > 0 else 0

        projected = current * 1.05  # simple 5% growth projection

        if pct_used >= budget.alert_threshold * 100:
            status = "exceeded" if pct_used >= 100 else "warning"
        else:
            status = "ok"

        alerts.append(BudgetAlert(
            budget=budget,
            current_spend=round(current, 2),
            percentage_used=round(pct_used, 1),
            status=status,
            projected_spend=round(projected, 2),
        ))

    alerts.sort(key=lambda a: a.percentage_used, reverse=True)
    return alerts
