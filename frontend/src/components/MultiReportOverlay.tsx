import { useState, useMemo } from "react";
import { useQueries } from "react-query";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import { Layers } from "lucide-react";
import { getAnalysis } from "../api/client";
import LoadingSpinner from "./LoadingSpinner";
import type { ReportListItem } from "../types";

interface Props {
  reports: ReportListItem[];
}

const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];
const MAX_SELECT = 5;

export default function MultiReportOverlay({ reports }: Props) {
  const [selected, setSelected] = useState<string[]>(() => reports.slice(0, 2).map(r => r.report_id));

  const toggle = (id: string) => {
    setSelected(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      if (prev.length >= MAX_SELECT) return prev;
      return [...prev, id];
    });
  };

  const queries = useQueries(
    selected.map(id => ({
      queryKey: ["analysis", id],
      queryFn: () => getAnalysis(id),
      staleTime: 30000,
    }))
  );

  const isLoading = queries.some(q => q.isLoading);

  const labelFor = (id: string) => {
    const r = reports.find(x => x.report_id === id);
    return (r?.account_label || r?.filename || id).slice(0, 20);
  };

  const { chartData, seriesKeys } = useMemo(() => {
    const dateMap = new Map<string, Record<string, number | string>>();
    const keys: string[] = [];
    queries.forEach((q, idx) => {
      if (!q.data) return;
      const id = selected[idx];
      const key = labelFor(id);
      keys.push(key);
      // aggregate daily_costs (which are per service) by date
      const perDate = new Map<string, number>();
      for (const dc of q.data.daily_costs) {
        perDate.set(dc.date, (perDate.get(dc.date) ?? 0) + dc.cost);
      }
      for (const [date, cost] of perDate.entries()) {
        const row = dateMap.get(date) ?? { date };
        row[key] = Math.round(cost);
        dateMap.set(date, row);
      }
    });
    const rows = [...dateMap.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
    return { chartData: rows, seriesKeys: keys };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queries.map(q => q.dataUpdatedAt).join(","), selected.join(",")]);

  return (
    <div className="card space-y-4">
      <div className="flex items-center gap-2">
        <Layers className="w-5 h-5 text-blue-400" />
        <h3 className="font-semibold text-gray-200">Cost Overlay</h3>
        <span className="text-gray-500 text-xs">Select up to {MAX_SELECT} reports</span>
      </div>

      {reports.length === 0 ? (
        <p className="text-gray-500 text-sm text-center py-6">No reports available to overlay.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {reports.map(r => {
              const active = selected.includes(r.report_id);
              const disabled = !active && selected.length >= MAX_SELECT;
              return (
                <button
                  key={r.report_id}
                  onClick={() => toggle(r.report_id)}
                  disabled={disabled}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    active
                      ? "bg-blue-600/20 text-blue-400 border-blue-700/50"
                      : disabled
                        ? "text-gray-600 border-gray-800 cursor-not-allowed"
                        : "text-gray-400 border-gray-700 hover:text-gray-200 hover:bg-gray-800"
                  }`}
                >
                  {(r.account_label || r.filename).slice(0, 22)}
                </button>
              );
            })}
          </div>

          {isLoading ? (
            <div className="py-10"><LoadingSpinner text="Loading daily costs..." /></div>
          ) : chartData.length === 0 ? (
            <p className="text-gray-500 text-sm text-center py-6">Select reports to overlay their daily costs.</p>
          ) : (
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: "#9ca3af", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} tick={{ fill: "#9ca3af", fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v: number, name: string) => [`$${v.toLocaleString("en-US", { maximumFractionDigits: 0 })}`, name]}
                  contentStyle={{ background: "#111827", border: "1px solid #374151", borderRadius: 8 }}
                  labelStyle={{ color: "#d1d5db" }}
                  itemStyle={{ fontSize: 12 }}
                />
                <Legend formatter={v => <span style={{ color: "#9ca3af", fontSize: 11 }}>{v}</span>} />
                {seriesKeys.map((k, i) => (
                  <Line key={k} type="monotone" dataKey={k} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
        </>
      )}
    </div>
  );
}
