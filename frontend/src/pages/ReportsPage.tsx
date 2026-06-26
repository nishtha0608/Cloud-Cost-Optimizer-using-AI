import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "react-query";
import {
  FileText, Download, Trash2, BarChart3, Plus,
  AlertCircle, Zap, TrendingDown, DollarSign, GitCompare,
} from "lucide-react";
import toast from "react-hot-toast";
import clsx from "clsx";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, Cell,
} from "recharts";
import { listReports, deleteReport, getPdfUrl } from "../api/client";
import LoadingSpinner from "../components/LoadingSpinner";
import MultiReportOverlay from "../components/MultiReportOverlay";
import type { ReportListItem } from "../types";

const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4"];

function formatDate(dateStr: string) {
  try {
    return new Date(dateStr).toLocaleString("en-US", {
      month: "short", day: "numeric", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return dateStr;
  }
}

function MultiAccountComparison({ reports }: { reports: ReportListItem[] }) {
  if (reports.length < 2) {
    return (
      <div className="card text-center py-8 border-dashed">
        <GitCompare className="w-10 h-10 text-gray-700 mx-auto mb-2" />
        <p className="text-gray-500 text-sm">Upload 2+ reports to compare accounts side-by-side</p>
      </div>
    );
  }

  const chartData = reports.slice(0, 6).map(r => ({
    name: (r.account_label || r.filename).slice(0, 16),
    cost: r.total_cost,
    savings: r.potential_savings,
  }));

  const top = [...reports].sort((a, b) => b.total_cost - a.total_cost)[0];
  const mostSavings = [...reports].sort((a, b) => b.potential_savings - a.potential_savings)[0];

  return (
    <div className="card space-y-5">
      <div className="flex items-center gap-2">
        <GitCompare className="w-5 h-5 text-blue-400" />
        <h3 className="font-semibold text-gray-200">Multi-Account Comparison</h3>
        <span className="badge-blue text-xs">{reports.length} accounts</span>
      </div>

      {/* Key callouts */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-gray-800/60 rounded-lg p-3 border border-gray-700">
          <p className="text-gray-400 text-xs mb-1">Highest Spend</p>
          <p className="text-white font-bold truncate">{top.account_label || top.filename}</p>
          <p className="text-red-400 text-sm font-semibold">${top.total_cost.toLocaleString("en-US", { maximumFractionDigits: 0 })}/mo</p>
        </div>
        <div className="bg-gray-800/60 rounded-lg p-3 border border-gray-700">
          <p className="text-gray-400 text-xs mb-1">Most Savings Opportunity</p>
          <p className="text-white font-bold truncate">{mostSavings.account_label || mostSavings.filename}</p>
          <p className="text-green-400 text-sm font-semibold">${mostSavings.potential_savings.toLocaleString("en-US", { maximumFractionDigits: 0 })}/mo</p>
        </div>
        <div className="bg-gray-800/60 rounded-lg p-3 border border-gray-700">
          <p className="text-gray-400 text-xs mb-1">Combined Monthly Spend</p>
          <p className="text-white font-bold">All Accounts</p>
          <p className="text-blue-400 text-sm font-semibold">
            ${reports.reduce((s, r) => s + r.total_cost, 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}/mo
          </p>
        </div>
      </div>

      {/* Comparison chart */}
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={chartData} margin={{ top: 5, right: 20, left: 10, bottom: 30 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: "#9ca3af", fontSize: 10 }} angle={-25} textAnchor="end" height={50} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} tick={{ fill: "#9ca3af", fontSize: 10 }} axisLine={false} tickLine={false} />
          <Tooltip
            formatter={(v: number, name: string) => [`$${v.toLocaleString("en-US", { maximumFractionDigits: 0 })}`, name === "cost" ? "Monthly Cost" : "Potential Savings"]}
            contentStyle={{ background: "#111827", border: "1px solid #374151", borderRadius: 8 }}
            labelStyle={{ color: "#d1d5db" }}
            itemStyle={{ color: "#f9fafb", fontSize: 12 }}
          />
          <Legend formatter={v => <span style={{ color: "#9ca3af", fontSize: 11 }}>{v === "cost" ? "Monthly Cost" : "Savings Opportunity"}</span>} />
          <Bar dataKey="cost" name="cost" radius={[3, 3, 0, 0]}>
            {chartData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
          </Bar>
          <Bar dataKey="savings" name="savings" fill="#10b981" opacity={0.7} radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-gray-800 text-gray-500 uppercase tracking-wide">
              <th className="text-left py-2 px-3">Account</th>
              <th className="text-right py-2 px-3">Monthly Cost</th>
              <th className="text-right py-2 px-3">Savings</th>
              <th className="text-right py-2 px-3">Anomalies</th>
              <th className="text-right py-2 px-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {reports.map((r, i) => (
              <tr key={r.report_id} className="border-b border-gray-800/40 hover:bg-gray-900/30">
                <td className="py-2.5 px-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: COLORS[i % COLORS.length] }} />
                    <span className="text-gray-200 font-medium truncate max-w-[140px]">{r.account_label || r.filename}</span>
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right text-white font-semibold">
                  ${r.total_cost.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                </td>
                <td className="py-2.5 px-3 text-right text-green-400">
                  ${r.potential_savings.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                </td>
                <td className="py-2.5 px-3 text-right">
                  {r.anomaly_count > 0
                    ? <span className="badge-red text-xs">{r.anomaly_count}</span>
                    : <span className="text-gray-600">—</span>}
                </td>
                <td className="py-2.5 px-3 text-right">
                  <Link to={`/analysis/${r.report_id}`} className="text-blue-400 hover:text-blue-300 text-xs underline underline-offset-2">View</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function ReportsPage() {
  const queryClient = useQueryClient();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "compare">("list");
  const [compareTab, setCompareTab] = useState<"accounts" | "overlay">("accounts");

  const { data: reports, isLoading } = useQuery<ReportListItem[]>("reports", listReports, { staleTime: 10000 });

  const deleteMutation = useMutation(deleteReport, {
    onSuccess: () => { queryClient.invalidateQueries("reports"); toast.success("Report deleted"); setDeletingId(null); },
    onError: () => { toast.error("Failed to delete report"); setDeletingId(null); },
  });

  const handleDelete = (reportId: string) => {
    if (!confirm("Delete this report? This cannot be undone.")) return;
    setDeletingId(reportId);
    deleteMutation.mutate(reportId);
  };

  if (isLoading) {
    return <div className="flex items-center justify-center min-h-[60vh]"><LoadingSpinner size="lg" text="Loading reports..." /></div>;
  }

  const totalCost = reports?.reduce((s, r) => s + r.total_cost, 0) ?? 0;
  const totalSavings = reports?.reduce((s, r) => s + r.potential_savings, 0) ?? 0;
  const totalAnomalies = reports?.reduce((s, r) => s + r.anomaly_count, 0) ?? 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Reports</h1>
          <p className="text-gray-400 text-sm mt-0.5">{reports?.length ?? 0} report{reports?.length !== 1 ? "s" : ""} · all accounts</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex bg-gray-800 border border-gray-700 rounded-lg p-0.5">
            {(["list", "compare"] as const).map(v => (
              <button key={v} onClick={() => setView(v)}
                className={clsx("px-3 py-1.5 rounded-md text-xs font-medium transition-colors capitalize",
                  view === v ? "bg-blue-600 text-white" : "text-gray-400 hover:text-gray-200"
                )}>
                {v === "compare" ? "Compare" : "List"}
              </button>
            ))}
          </div>
          <Link to="/" className="btn-primary flex items-center gap-2 text-sm">
            <Plus className="w-4 h-4" /> New
          </Link>
        </div>
      </div>

      {/* Summary strip */}
      {(reports?.length ?? 0) > 0 && (
        <div className="grid grid-cols-3 gap-3">
          <div className="metric-card">
            <p className="text-gray-400 text-xs">Combined Spend</p>
            <p className="text-xl font-bold text-white">${totalCost.toLocaleString("en-US", { maximumFractionDigits: 0 })}</p>
          </div>
          <div className="metric-card border-green-800/50">
            <p className="text-gray-400 text-xs">Total Savings Opportunity</p>
            <p className="text-xl font-bold text-green-400">${totalSavings.toLocaleString("en-US", { maximumFractionDigits: 0 })}</p>
          </div>
          <div className="metric-card border-red-800/50">
            <p className="text-gray-400 text-xs">Total Anomalies</p>
            <p className="text-xl font-bold text-red-400">{totalAnomalies}</p>
          </div>
        </div>
      )}

      {view === "compare" && (
        <div className="space-y-4">
          <div className="flex bg-gray-800 border border-gray-700 rounded-lg p-0.5 w-fit">
            {([
              { id: "accounts", label: "Account Comparison" },
              { id: "overlay", label: "Cost Overlay" },
            ] as const).map(t => (
              <button key={t.id} onClick={() => setCompareTab(t.id)}
                className={clsx("px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
                  compareTab === t.id ? "bg-blue-600 text-white" : "text-gray-400 hover:text-gray-200"
                )}>
                {t.label}
              </button>
            ))}
          </div>
          {compareTab === "accounts" && <MultiAccountComparison reports={reports ?? []} />}
          {compareTab === "overlay" && <MultiReportOverlay reports={reports ?? []} />}
        </div>
      )}

      {view === "list" && (
        <>
          {reports?.length === 0 && (
            <div className="card text-center py-16 space-y-4">
              <FileText className="w-16 h-16 text-gray-700 mx-auto" />
              <p className="text-gray-300 font-semibold text-lg">No reports yet</p>
              <p className="text-gray-500 text-sm">Upload an AWS billing file to generate your first report</p>
              <Link to="/" className="btn-primary inline-flex items-center gap-2"><Plus className="w-4 h-4" /> Upload</Link>
            </div>
          )}

          <div className="space-y-3">
            {reports?.map((report) => (
              <div key={report.report_id} className="card hover:border-gray-700 transition-all">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <div className="w-10 h-10 bg-blue-600/20 rounded-lg flex items-center justify-center border border-blue-700/30 shrink-0">
                      <FileText className="w-5 h-5 text-blue-400" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-200 truncate">
                        {report.account_label || report.filename}
                      </p>
                      {report.account_label && (
                        <p className="text-gray-600 text-xs truncate">{report.filename}</p>
                      )}
                      <p className="text-gray-500 text-xs mt-0.5">{formatDate(report.created_at)}</p>
                      <div className="flex items-center gap-4 mt-1.5 flex-wrap">
                        <span className="flex items-center gap-1 text-sm text-white font-medium">
                          <DollarSign className="w-3 h-3 text-gray-400" />
                          ${report.total_cost.toLocaleString("en-US", { maximumFractionDigits: 0 })}/mo
                        </span>
                        {report.potential_savings > 0 && (
                          <span className="flex items-center gap-1 text-green-400 text-xs">
                            <TrendingDown className="w-3 h-3" />
                            Save ${report.potential_savings.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                          </span>
                        )}
                        {report.anomaly_count > 0 && (
                          <span className="flex items-center gap-1 text-red-400 text-xs">
                            <Zap className="w-3 h-3" />
                            {report.anomaly_count} anomal{report.anomaly_count === 1 ? "y" : "ies"}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link to={`/analysis/${report.report_id}`} className="btn-secondary flex items-center gap-1.5 text-xs">
                      <BarChart3 className="w-3.5 h-3.5" /> View
                    </Link>
                    <a href={getPdfUrl(report.report_id)} target="_blank" rel="noopener noreferrer"
                      className="btn-secondary flex items-center gap-1.5 text-xs" onClick={() => toast.success("Generating PDF...")}>
                      <Download className="w-3.5 h-3.5" /> PDF
                    </a>
                    <button onClick={() => handleDelete(report.report_id)} disabled={deletingId === report.report_id}
                      className="p-2 text-gray-500 hover:text-red-400 hover:bg-red-950/20 rounded-lg transition-colors disabled:opacity-50">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
