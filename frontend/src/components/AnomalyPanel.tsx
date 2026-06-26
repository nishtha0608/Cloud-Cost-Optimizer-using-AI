import { AlertTriangle, TrendingUp, TrendingDown, Info } from "lucide-react";
import clsx from "clsx";
import type { AnomalyPoint } from "../types";

interface Props {
  anomalies: AnomalyPoint[];
}

const SEVERITY = {
  high: { label: "High", cls: "badge-red", icon: AlertTriangle, bar: "bg-red-500" },
  medium: { label: "Medium", cls: "badge-yellow", icon: TrendingUp, bar: "bg-yellow-500" },
  low: { label: "Low", cls: "badge-blue", icon: Info, bar: "bg-blue-500" },
};

export default function AnomalyPanel({ anomalies }: Props) {
  if (!anomalies.length) {
    return (
      <div className="card text-center py-12">
        <div className="w-14 h-14 bg-green-900/30 rounded-full flex items-center justify-center mx-auto mb-3 border border-green-800/40">
          <TrendingDown className="w-7 h-7 text-green-400" />
        </div>
        <p className="text-gray-200 font-semibold">No anomalies detected</p>
        <p className="text-gray-500 text-sm mt-1">Your spending patterns look consistent</p>
      </div>
    );
  }

  const highCount = anomalies.filter(a => a.severity === "high").length;
  const medCount = anomalies.filter(a => a.severity === "medium").length;

  return (
    <div className="space-y-4">
      {/* Summary bar */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "High Severity", count: highCount, color: "text-red-400", bg: "bg-red-900/20 border-red-800/40" },
          { label: "Medium Severity", count: medCount, color: "text-yellow-400", bg: "bg-yellow-900/20 border-yellow-800/40" },
          { label: "Total Anomalies", count: anomalies.length, color: "text-blue-400", bg: "bg-blue-900/20 border-blue-800/40" },
        ].map(({ label, count, color, bg }) => (
          <div key={label} className={clsx("rounded-xl p-4 border text-center", bg)}>
            <p className={clsx("text-2xl font-bold", color)}>{count}</p>
            <p className="text-gray-400 text-xs mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Anomaly list */}
      <div className="space-y-2">
        {anomalies.map((a, i) => {
          const cfg = SEVERITY[a.severity];
          const Icon = cfg.icon;
          const isSpike = a.deviation_pct > 0;

          return (
            <div key={i} className="card hover:border-gray-700 transition-colors py-3.5">
              <div className="flex items-start gap-3">
                <div className={clsx(
                  "w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
                  a.severity === "high" ? "bg-red-900/40 border border-red-800/40"
                    : a.severity === "medium" ? "bg-yellow-900/40 border border-yellow-800/40"
                    : "bg-blue-900/40 border border-blue-800/40"
                )}>
                  <Icon className={clsx("w-4 h-4", a.severity === "high" ? "text-red-400" : a.severity === "medium" ? "text-yellow-400" : "text-blue-400")} />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-gray-200 text-sm">{a.display_name}</span>
                    <span className={clsx("badge text-xs", cfg.cls)}>{cfg.label}</span>
                    <span className="text-gray-500 text-xs">{a.date}</span>
                  </div>
                  <p className="text-gray-400 text-sm mt-0.5">{a.description}</p>

                  {/* Visual deviation bar */}
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex-1 bg-gray-800 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={clsx("h-1.5 rounded-full", cfg.bar)}
                        style={{ width: `${Math.min(Math.abs(a.deviation_pct), 100)}%` }}
                      />
                    </div>
                    <span className={clsx(
                      "text-xs font-semibold shrink-0",
                      isSpike ? "text-red-400" : "text-green-400"
                    )}>
                      {isSpike ? "+" : ""}{a.deviation_pct.toFixed(0)}%
                    </span>
                    <span className="text-gray-600 text-xs shrink-0">z={a.z_score.toFixed(1)}</span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-white font-bold text-sm">${a.actual_cost.toFixed(2)}</p>
                  <p className="text-gray-500 text-xs">vs ${a.expected_cost.toFixed(2)}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
