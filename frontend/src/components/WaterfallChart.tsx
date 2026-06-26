import { useMemo } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell, ReferenceLine,
} from "recharts";
import { TrendingDown } from "lucide-react";

interface Props {
  currentCost: number;
  recommendations: { title: string; estimated_monthly_savings: number }[];
}

export default function WaterfallChart({ currentCost, recommendations }: Props) {
  const data = useMemo(() => {
    const recs = [...recommendations]
      .filter(r => r.estimated_monthly_savings > 0)
      .sort((a, b) => b.estimated_monthly_savings - a.estimated_monthly_savings);

    let remaining = currentCost;
    const rows: { name: string; remaining: number; savings: number }[] = [
      { name: "Current", remaining: currentCost, savings: 0 },
    ];
    for (const r of recs) {
      remaining = Math.max(remaining - r.estimated_monthly_savings, 0);
      rows.push({
        name: r.title.length > 22 ? r.title.slice(0, 20) + "…" : r.title,
        remaining: Math.round(remaining),
        savings: Math.round(r.estimated_monthly_savings),
      });
    }
    return rows;
  }, [currentCost, recommendations]);

  if (currentCost <= 0 || recommendations.length === 0) {
    return (
      <div className="text-center py-10 text-gray-500 text-sm">
        <TrendingDown className="w-10 h-10 mx-auto mb-2 text-gray-700" />
        No recommendations available to build a savings waterfall.
      </div>
    );
  }

  const optimized = data[data.length - 1].remaining;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="bg-gray-800/60 rounded-lg p-3 border border-gray-700">
          <p className="text-gray-400 text-xs">Current Spend</p>
          <p className="text-white font-bold">${currentCost.toLocaleString("en-US", { maximumFractionDigits: 0 })}</p>
        </div>
        <div className="bg-gray-800/60 rounded-lg p-3 border border-green-800/50">
          <p className="text-gray-400 text-xs">Optimized Spend</p>
          <p className="text-green-400 font-bold">${optimized.toLocaleString("en-US", { maximumFractionDigits: 0 })}</p>
        </div>
        <div className="bg-gray-800/60 rounded-lg p-3 border border-blue-800/50">
          <p className="text-gray-400 text-xs">Total Reduction</p>
          <p className="text-blue-400 font-bold">${(currentCost - optimized).toLocaleString("en-US", { maximumFractionDigits: 0 })}</p>
        </div>
      </div>

      <ResponsiveContainer width="100%" height={320}>
        <BarChart data={data} margin={{ top: 10, right: 20, left: 10, bottom: 60 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: "#9ca3af", fontSize: 10 }} angle={-30} textAnchor="end" height={70} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} tick={{ fill: "#9ca3af", fontSize: 10 }} axisLine={false} tickLine={false} />
          <Tooltip
            formatter={(v: number) => [`$${v.toLocaleString("en-US", { maximumFractionDigits: 0 })}`, "Remaining"]}
            contentStyle={{ background: "#111827", border: "1px solid #374151", borderRadius: 8 }}
            labelStyle={{ color: "#d1d5db" }}
            itemStyle={{ color: "#f9fafb", fontSize: 12 }}
          />
          <ReferenceLine y={currentCost} stroke="#ef4444" strokeDasharray="4 4"
            label={{ value: "Current", fill: "#ef4444", fontSize: 10, position: "right" }} />
          <Bar dataKey="remaining" radius={[3, 3, 0, 0]}>
            {data.map((_, i) => (
              <Cell key={i} fill={i === 0 ? "#ef4444" : i === data.length - 1 ? "#10b981" : "#3b82f6"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
