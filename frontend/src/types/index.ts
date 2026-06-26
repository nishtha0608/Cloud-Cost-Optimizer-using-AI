export interface ServiceCost {
  service: string;
  display_name: string;
  total_cost: number;
  usage_amount: number;
  unit: string;
  region: string;
  percentage: number;
  resource_count: number;
}

export interface IdleResource {
  resource_id: string;
  service: string;
  resource_type: string;
  region: string;
  monthly_cost: number;
  reason: string;
  last_activity?: string;
}

export interface Recommendation {
  id: string;
  type: string;
  service: string;
  resource_id?: string;
  resource_type?: string;
  region?: string;
  current_monthly_cost: number;
  estimated_monthly_savings: number;
  confidence: "high" | "medium" | "low";
  title: string;
  description: string;
  action_steps: string[];
  ai_explanation?: string;
  risk_level: string;
}

export interface CostTrend {
  date: string;
  cost: number;
  service: string;
}

export interface RegionCost {
  region: string;
  total_cost: number;
  percentage: number;
}

export interface AnalysisSummary {
  total_cost: number;
  billing_period_start: string;
  billing_period_end: string;
  top_service: string;
  idle_resource_count: number;
  potential_savings: number;
  savings_percentage: number;
  total_resources: number;
}

export interface AnalysisResult {
  report_id: string;
  filename: string;
  account_label?: string;
  created_at: string;
  summary: AnalysisSummary;
  top_services: ServiceCost[];
  idle_resources: IdleResource[];
  recommendations: Recommendation[];
  cost_by_region: RegionCost[];
  daily_costs: CostTrend[];
  forecast: ForecastPoint[];
  forecast_summary?: ForecastSummary;
  anomalies: AnomalyPoint[];
  ai_summary?: string;
  ai_insights?: string[];
  tags?: TagCost[];
  ri_coverage?: RICoverageResult;
  status: string;
}

export interface TagCost {
  tag_key: string;
  tag_value: string;
  total_cost: number;
  pct: number;
  services: Record<string, number>;
}

export interface RIOpportunity {
  service: string;
  resource_id: string;
  instance_type: string;
  monthly_cost: number;
  ri_monthly_cost: number;
  annual_savings: number;
  confidence: string;
}

export interface RICoverageResult {
  on_demand_cost: number;
  potential_ri_savings: number;
  coverage_pct: number;
  opportunities: RIOpportunity[];
}

export interface WebhookConfig {
  url: string;
  enabled: boolean;
  events: string[];
}

export interface CompareReport {
  report_id: string;
  label: string;
  total_cost: number;
  potential_savings: number;
  daily_costs: CostTrend[];
  services: ServiceCost[];
}

export interface CompareResult {
  reports: CompareReport[];
  delta_cost: number;
  delta_pct: number;
}

export interface ReportListItem {
  report_id: string;
  filename: string;
  account_label?: string;
  created_at: string;
  total_cost: number;
  potential_savings: number;
  anomaly_count: number;
  status: string;
}

export interface UploadResponse {
  report_id: string;
  filename: string;
  message: string;
  status: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ForecastPoint {
  date: string;
  projected_cost: number;
  lower_bound: number;
  upper_bound: number;
  is_forecast: boolean;
}

export interface ForecastSummary {
  next_30_days: number;
  next_60_days: number;
  next_90_days: number;
  avg_daily_current: number;
  trend: "increasing" | "decreasing" | "stable";
  trend_daily_change: number;
}

export interface AnomalyPoint {
  date: string;
  service: string;
  display_name: string;
  actual_cost: number;
  expected_cost: number;
  deviation_pct: number;
  z_score: number;
  severity: "high" | "medium" | "low";
  description: string;
}

export interface Budget {
  id: string;
  name: string;
  amount: number;
  period: "monthly" | "quarterly";
  services: string[];
  alert_threshold: number;
  created_at: string;
}

export interface BudgetAlert {
  budget: Budget;
  current_spend: number;
  percentage_used: number;
  status: "ok" | "warning" | "exceeded";
  projected_spend: number;
}

export interface AccountComparison {
  report_id: string;
  account_label: string;
  filename: string;
  total_cost: number;
  potential_savings: number;
  top_service: string;
  anomaly_count: number;
  created_at: string;
}
