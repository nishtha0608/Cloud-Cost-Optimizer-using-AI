import { useState, useMemo } from "react";
import { useQuery } from "react-query";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from "recharts";
import { Tag, ChevronDown, ChevronUp } from "lucide-react";
import clsx from "clsx";
import { getTagAnalysis } from "../api/client";
import LoadingSpinner from "./LoadingSpinner";
import type { TagCost } from "../types";

interface Props {
  reportId: string;
}

const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899", "#84cc16"];

export default function TagAnalysis({ reportId }: Props) {
  const { data: tags, isLoading } = useQuery(
    ["tags", reportId],
    () => getTagAnalysis(reportId),
    { staleTime: 30000 }
  );
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const grouped = useMemo(() => {
    const map = new Map<string, TagCost[]>();
    for (const t of tags ?? []) {
      const arr = map.get(t.tag_key) ?? [];
      arr.push(t);
      map.set(t.tag_key, arr);
    }
    return [...map.entries()].map(([key, values]) => ({
      key,
      values: values.sort((a, b) => b.total_cost - a.total_cost),
      total: values.reduce((s, v) => s + v.total_cost, 0),
    })).sort((a, b) => b.total - a.total);
  }, [tags]);

  if (isLoading) {
    return <div className="py-10"><LoadingSpinner text="Loading tag allocation..." /></div>;
  }

  if (grouped.length === 0) {
    return (
      <div className="card text-center py-12">
        <Tag className="w-12 h-12 text-gray-700 mx-auto mb-3" />
        <p className="text-gray-200 font-semibold">No tags found in this report</p>
        <p className="text-gray-400 text-sm mt-1">
          Tags appear when your CUR includes resourceTags columns (e.g. <code className="text-gray-300">resourceTags/user:Team</code>).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {grouped.map(({ key, values, total }, idx) => {
        const isOpen = expanded[key] ?? idx === 0;
        const chartData = values.slice(0, 10).map(v => ({
          name: v.tag_value.length > 18 ? v.tag_value.slice(0, 16) + "…" : v.tag_value,
          cost: v.total_cost,
        }));
        return (
          <div key={key} className="card">
            <button
              onClick={() => setExpanded(s => ({ ...s, [key]: !isOpen }))}
              className="w-full flex items-center justify-between text-left"
            >
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-blue-400" />
                <span className="font-semibold text-gray-200">{key}</span>
                <span className="badge-blue text-xs">{values.length} value{values.length !== 1 ? "s" : ""}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-white font-bold text-sm">
                  ${total.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                </span>
                {isOpen ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}
              </div>
            </button>

            {isOpen && (
              <div className={clsx("mt-4 pt-4 border-t border-gray-800")}>
                <ResponsiveContainer width="100%" height={Math.max(chartData.length * 36, 120)}>
                  <BarChart data={chartData} layout="vertical" margin={{ top: 0, right: 30, left: 10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" horizontal={false} />
                    <XAxis type="number" tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} tick={{ fill: "#9ca3af", fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" width={110} tick={{ fill: "#d1d5db", fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(v: number) => [`$${v.toLocaleString("en-US", { maximumFractionDigits: 0 })}`, "Cost"]}
                      contentStyle={{ background: "#111827", border: "1px solid #374151", borderRadius: 8 }}
                      labelStyle={{ color: "#d1d5db" }}
                      itemStyle={{ color: "#f9fafb", fontSize: 12 }}
                      cursor={{ fill: "rgba(59,130,246,0.1)" }}
                    />
                    <Bar dataKey="cost" radius={[0, 3, 3, 0]}>
                      {chartData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
