import {
  ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ReferenceLine,
} from "recharts";
import type { ForecastPoint, ForecastSummary } from "../types";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

interface Props {
  forecast: ForecastPoint[];
  summary?: ForecastSummary;
}

const fmt = (v: number) => `$${v.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

export default function ForecastChart({ forecast, summary }: Props) {
  if (!forecast.length) {
    return (
      <div className="h-64 flex items-center justify-center text-gray-500 text-sm">
        Not enough historical data to generate a forecast
      </div>
    );
  }

  const today = new Date().toISOString().split("T")[0];
  const chartData = forecast.map(p => ({
    date: p.date,
    actual: !p.is_forecast ? p.projected_cost : undefined,
    projected: p.is_forecast ? p.projected_cost : undefined,
    lower: p.lower_bound,
    upper: p.upper_bound,
    isForecast: p.is_forecast,
  }));

  const TrendIcon = summary?.trend === "increasing" ? TrendingUp
    : summary?.trend === "decreasing" ? TrendingDown : Minus;
  const trendColor = summary?.trend === "increasing" ? "text-red-400"
    : summary?.trend === "decreasing" ? "text-green-400" : "text-gray-400";

  return (
    <div className="space-y-4">
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Next 30 Days", value: summary.next_30_days },
            { label: "Next 60 Days", value: summary.next_60_days },
            { label: "Next 90 Days", value: summary.next_90_days },
            { label: "Avg Daily", value: summary.avg_daily_current },
          ].map(({ label, value }) => (
            <div key={label} className="bg-gray-800/60 rounded-lg p-3 border border-gray-700">
              <p className="text-gray-400 text-xs">{label}</p>
              <p className="text-white font-bold text-lg">{fmt(value)}</p>
            </div>
          ))}
        </div>
      )}

      {summary && (
        <div className={`flex items-center gap-2 text-sm ${trendColor}`}>
          <TrendIcon className="w-4 h-4" />
          <span className="font-medium capitalize">{summary.trend} trend</span>
          <span className="text-gray-500">
            · ${Math.abs(summary.trend_daily_change).toFixed(2)}/day
            {summary.trend === "increasing" ? " increase" : summary.trend === "decreasing" ? " decrease" : ""}
          </span>
        </div>
      )}

      <ResponsiveContainer width="100%" height={300}>
        <ComposedChart data={chartData} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
          <defs>
            <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="forecastGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.25} />
              <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="bandGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.12} />
              <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.04} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
          <XAxis
            dataKey="date"
            tick={{ fill: "#9ca3af", fontSize: 10 }}
            tickFormatter={d => d.slice(5)}
            axisLine={false} tickLine={false}
          />
          <YAxis
            tickFormatter={fmt}
            tick={{ fill: "#9ca3af", fontSize: 10 }}
            axisLine={false} tickLine={false}
          />
          <Tooltip
            formatter={(val: number, name: string) => [fmt(val), name === "actual" ? "Actual" : name === "projected" ? "Projected" : name]}
            contentStyle={{ background: "#111827", border: "1px solid #374151", borderRadius: 8 }}
            labelStyle={{ color: "#d1d5db" }}
            itemStyle={{ color: "#f9fafb", fontSize: 12 }}
          />
          <Legend formatter={v => <span style={{ color: "#9ca3af", fontSize: 11 }}>{v === "actual" ? "Historical" : v === "projected" ? "Forecast" : v}</span>} />
          <ReferenceLine x={today} stroke="#6b7280" strokeDasharray="4 4" label={{ value: "Today", fill: "#6b7280", fontSize: 10 }} />
          <Area dataKey="upper" fill="url(#bandGrad)" stroke="none" legendType="none" />
          <Area dataKey="lower" fill="#111827" stroke="none" legendType="none" />
          <Area dataKey="actual" stroke="#3b82f6" fill="url(#actualGrad)" strokeWidth={2} dot={false} connectNulls />
          <Line dataKey="projected" stroke="#f59e0b" strokeWidth={2} strokeDasharray="5 4" dot={false} connectNulls />
        </ComposedChart>
      </ResponsiveContainer>
      <p className="text-xs text-gray-600 text-center">Shaded band = 90% confidence interval · Dashed = forecast</p>
    </div>
  );
}
