from pydantic import BaseModel
from typing import List, Optional, Dict, Any
from datetime import datetime
from enum import Enum


class RecommendationType(str, Enum):
    TERMINATE = "terminate"
    RESIZE = "resize"
    RESERVED_INSTANCE = "reserved_instance"
    SAVINGS_PLAN = "savings_plan"
    STORAGE_OPTIMIZATION = "storage_optimization"
    TRANSFER_OPTIMIZATION = "transfer_optimization"
    RIGHT_SIZE = "right_size"


class ConfidenceLevel(str, Enum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class ServiceCost(BaseModel):
    service: str
    display_name: str
    total_cost: float
    usage_amount: float
    unit: str
    region: str
    percentage: float
    resource_count: int


class IdleResource(BaseModel):
    resource_id: str
    service: str
    resource_type: str
    region: str
    monthly_cost: float
    reason: str
    last_activity: Optional[str] = None


class Recommendation(BaseModel):
    id: str
    type: RecommendationType
    service: str
    resource_id: Optional[str] = None
    resource_type: Optional[str] = None
    region: Optional[str] = None
    current_monthly_cost: float
    estimated_monthly_savings: float
    confidence: ConfidenceLevel
    title: str
    description: str
    action_steps: List[str]
    ai_explanation: Optional[str] = None
    risk_level: str = "low"


class CostTrend(BaseModel):
    date: str
    cost: float
    service: str


class RegionCost(BaseModel):
    region: str
    total_cost: float
    percentage: float


class AnalysisSummary(BaseModel):
    total_cost: float
    billing_period_start: str
    billing_period_end: str
    top_service: str
    idle_resource_count: int
    potential_savings: float
    savings_percentage: float
    total_resources: int


# ── Forecasting ───────────────────────────────────────────────────────────────

class ForecastPoint(BaseModel):
    date: str
    projected_cost: float
    lower_bound: float
    upper_bound: float
    is_forecast: bool


class ForecastSummary(BaseModel):
    next_30_days: float
    next_60_days: float
    next_90_days: float
    avg_daily_current: float
    trend: str           # "increasing" | "decreasing" | "stable"
    trend_daily_change: float


# ── Anomaly Detection ─────────────────────────────────────────────────────────

class AnomalyPoint(BaseModel):
    date: str
    service: str
    display_name: str
    actual_cost: float
    expected_cost: float
    deviation_pct: float
    z_score: float
    severity: str        # "high" | "medium" | "low"
    description: str


# ── Budgets ───────────────────────────────────────────────────────────────────

class BudgetCreate(BaseModel):
    name: str
    amount: float
    period: str = "monthly"     # "monthly" | "quarterly"
    services: List[str] = []    # empty = all services
    alert_threshold: float = 0.8   # 0.8 = alert at 80%


class Budget(BaseModel):
    id: str
    name: str
    amount: float
    period: str
    services: List[str]
    alert_threshold: float
    created_at: datetime


class BudgetAlert(BaseModel):
    budget: Budget
    current_spend: float
    percentage_used: float
    status: str          # "ok" | "warning" | "exceeded"
    projected_spend: float


# ── Tags / RI / Tracker / Webhooks / Compare ──────────────────────────────────

class TagCost(BaseModel):
    tag_key: str
    tag_value: str
    total_cost: float
    pct: float
    services: Dict[str, float]


class RIOpportunity(BaseModel):
    service: str
    resource_id: str
    instance_type: str
    monthly_cost: float
    ri_monthly_cost: float
    annual_savings: float
    confidence: str


class RICoverageResult(BaseModel):
    on_demand_cost: float
    potential_ri_savings: float
    coverage_pct: float
    opportunities: List[RIOpportunity]


class RecStatus(str, Enum):
    TODO = "todo"
    IN_PROGRESS = "in_progress"
    DONE = "done"
    DISMISSED = "dismissed"


class RecTrackerEntry(BaseModel):
    rec_id: str
    status: RecStatus
    updated_at: datetime


class WebhookConfig(BaseModel):
    url: str
    enabled: bool
    events: List[str]


# ── Full Analysis Result ──────────────────────────────────────────────────────

class AnalysisResult(BaseModel):
    report_id: str
    filename: str
    account_label: Optional[str] = None
    created_at: datetime
    summary: AnalysisSummary
    top_services: List[ServiceCost]
    idle_resources: List[IdleResource]
    recommendations: List[Recommendation]
    cost_by_region: List[RegionCost]
    daily_costs: List[CostTrend]
    # New fields
    forecast: List[ForecastPoint] = []
    forecast_summary: Optional[ForecastSummary] = None
    anomalies: List[AnomalyPoint] = []
    ai_summary: Optional[str] = None
    ai_insights: Optional[List[str]] = None
    tags: List[TagCost] = []
    ri_coverage: Optional[RICoverageResult] = None
    status: str = "completed"


class CompareReport(BaseModel):
    report_id: str
    label: str
    total_cost: float
    potential_savings: float
    daily_costs: List[CostTrend]
    services: List[ServiceCost]


class CompareResult(BaseModel):
    reports: List[CompareReport]
    delta_cost: float
    delta_pct: float


class UploadResponse(BaseModel):
    report_id: str
    filename: str
    message: str
    status: str


class ReportListItem(BaseModel):
    report_id: str
    filename: str
    account_label: Optional[str] = None
    created_at: datetime
    total_cost: float
    potential_savings: float
    anomaly_count: int = 0
    status: str


class AIRecommendationRequest(BaseModel):
    report_id: str
    context: Optional[str] = None


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    report_id: str
    messages: List[ChatMessage]


# ── Multi-account comparison ──────────────────────────────────────────────────

class AccountComparison(BaseModel):
    report_id: str
    account_label: str
    filename: str
    total_cost: float
    potential_savings: float
    top_service: str
    anomaly_count: int
    created_at: datetime
