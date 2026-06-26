import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery } from "react-query";
import {
  DollarSign, TrendingDown, AlertTriangle, Target,
  Download, MessageSquare, BarChart3, MapPin, Clock,
  ChevronRight, RefreshCw, TrendingUp, Bell, Zap,
  Tag, ShieldCheck, Calculator, Activity, FileDown,
} from "lucide-react";
import toast from "react-hot-toast";
import clsx from "clsx";
import { getAnalysis, getAnalysisStatus, getPdfUrl, exportCsv, listReports } from "../api/client";
import LoadingSpinner from "../components/LoadingSpinner";
import { ServiceBarChart, ServicePieChart, CostTrendChart, RegionChart } from "../components/CostChart";
import ChatPanel from "../components/ChatPanel";
import ForecastChart from "../components/ForecastChart";
import AnomalyPanel from "../components/AnomalyPanel";
import BudgetManager from "../components/BudgetManager";
import TagAnalysis from "../components/TagAnalysis";
import RIAnalysis from "../components/RIAnalysis";
import CostPerUnit from "../components/CostPerUnit";
import WaterfallChart from "../components/WaterfallChart";
import RecTracker from "../components/RecTracker";
import CostHeatmap from "../components/CostHeatmap";

type Tab =
  | "overview" | "services" | "forecast" | "anomalies" | "recommendations"
  | "budgets" | "idle" | "chat"
  | "tags" | "ri" | "costunit" | "waterfall";

const TABS: { id: Tab; label: string; icon: React.ElementType; badge?: (a: ReturnType<typeof useAnalysis>) => number | null }[] = [
  { id: "overview", label: "Overview", icon: BarChart3 },
  { id: "services", label: "Services", icon: DollarSign },
  { id: "forecast", label: "Forecast", icon: TrendingUp },
  { id: "anomalies", label: "Anomalies", icon: Zap, badge: a => a?.anomalies?.length || null },
  { id: "recommendations", label: "Savings", icon: TrendingDown, badge: a => a?.recommendations?.length || null },
  { id: "waterfall", label: "Waterfall", icon: Activity },
  { id: "tags", label: "Tags", icon: Tag },
  { id: "ri", label: "RI Coverage", icon: ShieldCheck },
  { id: "costunit", label: "Cost/Unit", icon: Calculator },
  { id: "budgets", label: "Budgets", icon: Bell },
  { id: "idle", label: "Idle", icon: AlertTriangle, badge: a => a?.idle_resources?.length || null },
  { id: "chat", label: "AI Chat", icon: MessageSquare },
];

function useAnalysis(reportId?: string) {
  return useQuery(
    ["analysis", reportId],
    () => getAnalysis(reportId!),
    { enabled: !!reportId, staleTime: 30000 }
  ).data;
}

export default function AnalysisPage() {
  const { reportId } = useParams<{ reportId: string }>();
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [aiReady, setAiReady] = useState(false);

  const { data: analysis, isLoading, error, refetch } = useQuery(
    ["analysis", reportId],
    () => getAnalysis(reportId!),
    { enabled: !!reportId, staleTime: 30000 }
  );

  const { data: allReports } = useQuery("reports", listReports, { staleTime: 30000 });

  useEffect(() => {
    if (!reportId || !analysis) return;
    if (analysis.ai_summary) { setAiReady(true); return; }
    const interval = setInterval(async () => {
      try {
        const status = await getAnalysisStatus(reportId);
        if (status.has_ai_summary) { setAiReady(true); refetch(); clearInterval(interval); }
      } catch { clearInterval(interval); }
    }, 3000);
    return () => clearInterval(interval);
  }, [reportId, analysis, refetch]);

  if (isLoading) {
    return <div className="flex items-center justify-center min-h-[60vh]"><LoadingSpinner size="lg" text="Loading analysis..." /></div>;
  }

  if (error || !analysis) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <AlertTriangle className="w-16 h-16 text-red-400 mx-auto" />
        <h2 className="text-xl font-semibold text-gray-200">Report not found</h2>
        <Link to="/" className="btn-primary inline-flex items-center gap-2">Upload New Report</Link>
      </div>
    );
  }

  const { summary } = analysis;
  const highAnomalies = analysis.anomalies?.filter(a => a.severity === "high").length ?? 0;

  // Month-over-month: previous report is the next one (older) in the newest-first list
  let momPrev: { label: string; total: number } | null = null;
  if (allReports && allReports.length > 1) {
    const idx = allReports.findIndex(r => r.report_id === reportId);
    const prev = idx >= 0 && idx < allReports.length - 1 ? allReports[idx + 1] : null;
    if (prev) momPrev = { label: prev.account_label || prev.filename, total: prev.total_cost };
  }
  const momDelta = momPrev ? summary.total_cost - momPrev.total : 0;
  const momPct = momPrev && momPrev.total > 0 ? (momDelta / momPrev.total) * 100 : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-gray-400 text-sm mb-1">
            <Link to="/" className="hover:text-gray-200 transition-colors">Home</Link>
            <ChevronRight className="w-3 h-3" />
            <Link to="/reports" className="hover:text-gray-200 transition-colors">Reports</Link>
            <ChevronRight className="w-3 h-3" />
            <span className="text-gray-300 truncate max-w-[200px]">{analysis.account_label || analysis.filename}</span>
          </div>
          <h1 className="text-2xl font-bold text-white">Cost Analysis</h1>
          <p className="text-gray-400 text-sm mt-0.5">
            <Clock className="w-3.5 h-3.5 inline mr-1" />
            {summary.billing_period_start} → {summary.billing_period_end}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {highAnomalies > 0 && (
            <button onClick={() => setActiveTab("anomalies")} className="flex items-center gap-1.5 text-red-400 text-xs bg-red-900/20 border border-red-800/50 px-3 py-1.5 rounded-lg hover:bg-red-900/30 transition-colors">
              <Zap className="w-3.5 h-3.5" /> {highAnomalies} high anomal{highAnomalies === 1 ? "y" : "ies"}
            </button>
          )}
          {!aiReady && (
            <div className="flex items-center gap-1.5 text-yellow-400 text-xs bg-yellow-900/20 border border-yellow-800/50 px-3 py-1.5 rounded-lg">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Generating AI insights...
            </div>
          )}
          <a href={getPdfUrl(reportId!)} target="_blank" rel="noopener noreferrer"
            className="btn-secondary flex items-center gap-2 text-sm" onClick={() => toast.success("Generating PDF...")}>
            <Download className="w-4 h-4" /> PDF
          </a>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="metric-card">
          <p className="text-gray-400 text-xs font-medium">Total Monthly Cost</p>
          <p className="text-2xl font-bold text-white">${summary.total_cost.toLocaleString("en-US", { maximumFractionDigits: 0 })}</p>
          <p className="text-gray-500 text-xs">{summary.total_resources} resources</p>
        </div>
        <div className="metric-card border-green-800/50">
          <p className="text-gray-400 text-xs font-medium">Potential Savings</p>
          <p className="text-2xl font-bold text-green-400">${summary.potential_savings.toLocaleString("en-US", { maximumFractionDigits: 0 })}</p>
          <p className="text-gray-500 text-xs">{summary.savings_percentage}% reducible</p>
        </div>
        <div className="metric-card border-yellow-800/50">
          <p className="text-gray-400 text-xs font-medium">90-Day Forecast</p>
          <p className="text-2xl font-bold text-yellow-400">
            ${analysis.forecast_summary ? analysis.forecast_summary.next_90_days.toLocaleString("en-US", { maximumFractionDigits: 0 }) : "—"}
          </p>
          <p className="text-gray-500 text-xs capitalize">{analysis.forecast_summary?.trend ?? "calculating..."}</p>
        </div>
        <div className="metric-card border-red-800/50">
          <p className="text-gray-400 text-xs font-medium">Anomalies Detected</p>
          <p className="text-2xl font-bold text-red-400">{analysis.anomalies?.length ?? 0}</p>
          <p className="text-gray-500 text-xs">{highAnomalies} high severity</p>
        </div>
      </div>

      {/* AI Summary */}
      {analysis.ai_summary && (
        <div className="card border-blue-800/40 bg-blue-950/20">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 bg-blue-600/30 rounded-lg flex items-center justify-center shrink-0 border border-blue-700/30">
              <Target className="w-4 h-4 text-blue-400" />
            </div>
            <div className="flex-1">
              <p className="text-blue-400 text-sm font-semibold mb-1.5">AI Executive Summary</p>
              <p className="text-gray-300 text-sm leading-relaxed">{analysis.ai_summary}</p>
              {analysis.ai_insights && analysis.ai_insights.length > 0 && (
                <div className="mt-3 pt-3 border-t border-blue-800/30 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {analysis.ai_insights.map((insight, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-gray-400">
                      <span className="text-blue-400 mt-0.5">→</span>{insight}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-0.5 border-b border-gray-800 overflow-x-auto">
        {TABS.map(({ id, label, icon: Icon, badge }) => {
          const count = badge ? badge(analysis) : null;
          return (
            <button key={id} onClick={() => setActiveTab(id)}
              className={clsx(
                "flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors",
                activeTab === id ? "border-blue-500 text-blue-400" : "border-transparent text-gray-400 hover:text-gray-200"
              )}>
              <Icon className="w-4 h-4" />
              {label}
              {count ? (
                <span className={clsx("badge text-xs ml-0.5",
                  id === "anomalies" ? "badge-red" : id === "idle" ? "badge-yellow" : "badge-blue"
                )}>{count}</span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="animate-fade-in">
        {activeTab === "overview" && (
          <div className="space-y-6">
          {/* Month-over-month */}
          {momPrev ? (
            <div className="card flex items-center justify-between gap-4 flex-wrap">
              <div>
                <p className="text-gray-400 text-xs">Month-over-Month vs <span className="text-gray-300">{momPrev.label}</span></p>
                <p className="text-gray-500 text-xs mt-0.5">
                  Previous: ${momPrev.total.toLocaleString("en-US", { maximumFractionDigits: 0 })} · Current: ${summary.total_cost.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                </p>
              </div>
              <div className={clsx("flex items-center gap-2 text-lg font-bold", momDelta > 0 ? "text-red-400" : momDelta < 0 ? "text-green-400" : "text-gray-400")}>
                {momDelta > 0 ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
                {momDelta >= 0 ? "+" : "−"}${Math.abs(momDelta).toLocaleString("en-US", { maximumFractionDigits: 0 })}
                <span className="text-sm">({momPct >= 0 ? "+" : ""}{momPct.toFixed(1)}%)</span>
              </div>
            </div>
          ) : (
            <div className="card border-dashed text-center py-4">
              <p className="text-gray-500 text-sm">Upload a previous month's report to compare month-over-month.</p>
            </div>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card">
              <h3 className="font-semibold text-gray-200 mb-4 flex items-center gap-2"><BarChart3 className="w-4 h-4 text-blue-400" /> Cost by Service</h3>
              <ServiceBarChart services={analysis.top_services} />
            </div>
            <div className="card">
              <h3 className="font-semibold text-gray-200 mb-4 flex items-center gap-2"><DollarSign className="w-4 h-4 text-blue-400" /> Distribution</h3>
              <ServicePieChart services={analysis.top_services} />
            </div>
            <div className="card">
              <h3 className="font-semibold text-gray-200 mb-4 flex items-center gap-2"><MapPin className="w-4 h-4 text-blue-400" /> Cost by Region</h3>
              <RegionChart regions={analysis.cost_by_region} />
            </div>
            <div className="card">
              <h3 className="font-semibold text-gray-200 mb-4 flex items-center gap-2"><TrendingDown className="w-4 h-4 text-blue-400" /> Daily Trends</h3>
              <CostTrendChart trends={analysis.daily_costs} />
            </div>
            <div className="card lg:col-span-2">
              <h3 className="font-semibold text-gray-200 mb-4 flex items-center gap-2"><BarChart3 className="w-4 h-4 text-blue-400" /> Service × Region Heatmap</h3>
              <CostHeatmap data={analysis.top_services.map(s => ({ service: s.display_name, region: s.region, cost: s.total_cost }))} />
            </div>
          </div>
          </div>
        )}

        {activeTab === "services" && (
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-gray-200">Service Cost Breakdown</h3>
              <button onClick={() => { exportCsv(reportId!); toast.success("Downloading CSV..."); }}
                className="btn-secondary flex items-center gap-1.5 text-xs">
                <FileDown className="w-3.5 h-3.5" /> Export CSV
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800 text-gray-400 text-xs uppercase tracking-wide">
                    <th className="text-left py-3 px-4">Service</th>
                    <th className="text-right py-3 px-4">Monthly Cost</th>
                    <th className="text-right py-3 px-4">Usage</th>
                    <th className="text-right py-3 px-4">Resources</th>
                    <th className="text-right py-3 px-4">Region</th>
                    <th className="text-right py-3 px-4">% of Total</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.top_services.map((svc, i) => (
                    <tr key={i} className="border-b border-gray-800/50 hover:bg-gray-900/30 transition-colors">
                      <td className="py-3 px-4">
                        <span className="font-medium text-gray-200">{svc.display_name}</span>
                        <span className="text-gray-500 text-xs ml-2">{svc.service}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-white">${svc.total_cost.toLocaleString("en-US", { maximumFractionDigits: 2 })}</td>
                      <td className="py-3 px-4 text-right text-gray-400">{svc.usage_amount.toLocaleString("en-US", { maximumFractionDigits: 0 })} {svc.unit}</td>
                      <td className="py-3 px-4 text-right text-gray-400">{svc.resource_count}</td>
                      <td className="py-3 px-4 text-right text-gray-400 text-xs">{svc.region}</td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <div className="w-16 bg-gray-800 rounded-full h-1.5">
                            <div className="bg-blue-500 h-1.5 rounded-full" style={{ width: `${Math.min(svc.percentage, 100)}%` }} />
                          </div>
                          <span className="text-gray-400 text-xs w-8">{svc.percentage}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "forecast" && (
          <div className="card">
            <h3 className="font-semibold text-gray-200 mb-1 flex items-center gap-2"><TrendingUp className="w-4 h-4 text-yellow-400" /> 90-Day Cost Forecast</h3>
            <p className="text-gray-500 text-xs mb-4">Linear regression on your historical daily spend. Shaded area shows the confidence interval.</p>
            <ForecastChart forecast={analysis.forecast ?? []} summary={analysis.forecast_summary} />
          </div>
        )}

        {activeTab === "anomalies" && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-red-400" />
              <h3 className="font-semibold text-gray-200">Cost Anomalies</h3>
              <span className="text-gray-500 text-xs">Z-score deviation from expected daily spend per service</span>
            </div>
            <AnomalyPanel anomalies={analysis.anomalies ?? []} />
          </div>
        )}

        {activeTab === "recommendations" && (
          <RecTracker reportId={reportId!} recommendations={analysis.recommendations} />
        )}

        {activeTab === "waterfall" && (
          <div className="card">
            <h3 className="font-semibold text-gray-200 mb-1 flex items-center gap-2"><Activity className="w-4 h-4 text-blue-400" /> Savings Waterfall</h3>
            <p className="text-gray-500 text-xs mb-4">Current spend stepping down as each recommendation is applied.</p>
            <WaterfallChart currentCost={analysis.summary.total_cost} recommendations={analysis.recommendations} />
          </div>
        )}

        {activeTab === "tags" && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 mb-1">
              <Tag className="w-4 h-4 text-blue-400" />
              <h3 className="font-semibold text-gray-200">Tag-Based Cost Allocation</h3>
              <span className="text-gray-500 text-xs">Cost grouped by resourceTags from your CUR</span>
            </div>
            <TagAnalysis reportId={reportId!} />
          </div>
        )}

        {activeTab === "ri" && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 mb-1">
              <ShieldCheck className="w-4 h-4 text-blue-400" />
              <h3 className="font-semibold text-gray-200">Reserved Instance Coverage</h3>
              <span className="text-gray-500 text-xs">On-Demand usage and RI savings potential</span>
            </div>
            <RIAnalysis reportId={reportId!} />
          </div>
        )}

        {activeTab === "costunit" && (
          <CostPerUnit services={analysis.top_services} />
        )}

        {activeTab === "budgets" && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 mb-1">
              <Bell className="w-4 h-4 text-blue-400" />
              <h3 className="font-semibold text-gray-200">Budget Tracking</h3>
              <span className="text-gray-500 text-xs">Set spending limits and get alerted when approaching them</span>
            </div>
            <BudgetManager reportId={reportId!} />
          </div>
        )}

        {activeTab === "idle" && (
          <div className="space-y-3">
            {analysis.idle_resources.length === 0 ? (
              <div className="card text-center py-12">
                <Target className="w-12 h-12 text-green-400 mx-auto mb-3" />
                <p className="text-gray-200 font-semibold">No idle resources detected</p>
                <p className="text-gray-400 text-sm mt-1">Your infrastructure appears to be well-utilized.</p>
              </div>
            ) : (
              analysis.idle_resources.map((res, i) => (
                <div key={i} className="card border-yellow-800/30 hover:border-yellow-700/50 transition-colors">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="w-5 h-5 text-yellow-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-medium text-gray-200 text-sm">{res.resource_type}</p>
                        <p className="text-gray-500 text-xs font-mono mt-0.5">{res.resource_id}</p>
                        <p className="text-gray-400 text-sm mt-1.5">{res.reason}</p>
                        <div className="flex items-center gap-3 mt-2">
                          <span className="text-xs text-gray-500">{res.service}</span>
                          <span className="text-xs text-gray-500">{res.region}</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-red-400 font-bold">${res.monthly_cost.toFixed(2)}</p>
                      <p className="text-gray-500 text-xs">/month</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === "chat" && (
          <div className="card">
            <div className="flex items-center gap-2 mb-4 pb-4 border-b border-gray-800">
              <MessageSquare className="w-5 h-5 text-blue-400" />
              <h3 className="font-semibold text-gray-200">AI Cost Advisor</h3>
              <span className="badge-blue text-xs">Ollama</span>
            </div>
            <ChatPanel reportId={reportId!} />
          </div>
        )}
      </div>
    </div>
  );
}
