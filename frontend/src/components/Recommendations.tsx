import { useState } from "react";
import { ChevronDown, ChevronUp, TrendingDown, Zap, Server, Database, HardDrive, ArrowRight } from "lucide-react";
import clsx from "clsx";
import type { Recommendation } from "../types";

const TYPE_ICONS: Record<string, React.ElementType> = {
  terminate: Server,
  resize: Zap,
  reserved_instance: TrendingDown,
  savings_plan: TrendingDown,
  storage_optimization: HardDrive,
  transfer_optimization: ArrowRight,
  right_size: Zap,
};

const CONFIDENCE_CONFIG = {
  high: { label: "High Confidence", className: "badge-green" },
  medium: { label: "Medium Confidence", className: "badge-yellow" },
  low: { label: "Low Confidence", className: "badge-blue" },
};

const RISK_CONFIG = {
  low: "text-green-400",
  medium: "text-yellow-400",
  high: "text-red-400",
};

interface Props {
  recommendations: Recommendation[];
}

function RecommendationCard({ rec, index }: { rec: Recommendation; index: number }) {
  const [expanded, setExpanded] = useState(index < 2);
  const Icon = TYPE_ICONS[rec.type] || Zap;
  const confConf = CONFIDENCE_CONFIG[rec.confidence];

  return (
    <div className="border border-gray-800 rounded-xl overflow-hidden hover:border-gray-700 transition-colors">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full text-left p-4 flex items-start gap-4 hover:bg-gray-900/30 transition-colors"
      >
        <div className="w-10 h-10 bg-blue-600/20 rounded-lg flex items-center justify-center shrink-0 border border-blue-700/30">
          <Icon className="w-5 h-5 text-blue-400" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <h3 className="font-semibold text-gray-200 text-sm">{rec.title}</h3>
            <div className="flex items-center gap-2 shrink-0">
              <span className={clsx("badge text-xs", confConf.className)}>{confConf.label}</span>
              {expanded ? (
                <ChevronUp className="w-4 h-4 text-gray-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-gray-500" />
              )}
            </div>
          </div>
          <div className="flex items-center gap-4 mt-1.5">
            <span className="text-xs text-gray-400">
              Current: <span className="text-red-400 font-medium">${rec.current_monthly_cost.toFixed(2)}/mo</span>
            </span>
            <span className="text-xs text-green-400 font-semibold">
              Save ${rec.estimated_monthly_savings.toFixed(2)}/mo
            </span>
            <span className={clsx("text-xs capitalize", RISK_CONFIG[rec.risk_level as keyof typeof RISK_CONFIG] || "text-gray-400")}>
              {rec.risk_level} risk
            </span>
          </div>
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-4 border-t border-gray-800/50 pt-3 ml-14 space-y-3">
          <p className="text-gray-400 text-sm leading-relaxed">{rec.description}</p>

          {rec.ai_explanation && (
            <div className="bg-blue-950/30 border border-blue-800/30 rounded-lg p-3">
              <p className="text-xs text-blue-400 font-medium mb-1">🤖 AI Analysis</p>
              <p className="text-gray-300 text-sm leading-relaxed">{rec.ai_explanation}</p>
            </div>
          )}

          <div>
            <p className="text-xs font-semibold text-gray-400 mb-2 uppercase tracking-wide">Action Steps</p>
            <ol className="space-y-1.5">
              {rec.action_steps.map((step, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-400">
                  <span className="shrink-0 w-5 h-5 bg-gray-800 rounded-full flex items-center justify-center text-xs text-gray-300 font-medium">
                    {i + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-gray-800">
            <span className="text-xs text-gray-500">
              Annual savings: <span className="text-green-400 font-semibold">${(rec.estimated_monthly_savings * 12).toFixed(0)}/year</span>
            </span>
            {rec.service && (
              <span className="text-xs text-gray-600 bg-gray-800 px-2 py-0.5 rounded">
                {rec.service}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Recommendations({ recommendations }: Props) {
  const totalSavings = recommendations.reduce((sum, r) => sum + r.estimated_monthly_savings, 0);

  return (
    <div className="space-y-3">
      <div className="bg-green-950/30 border border-green-800/40 rounded-xl p-4 flex items-center justify-between">
        <div>
          <p className="text-green-400 font-semibold text-sm">Total Potential Savings</p>
          <p className="text-2xl font-bold text-green-300">${totalSavings.toFixed(2)}<span className="text-sm text-green-500 font-normal">/month</span></p>
        </div>
        <div className="text-right">
          <p className="text-gray-400 text-xs">Annual savings</p>
          <p className="text-xl font-bold text-green-400">${(totalSavings * 12).toLocaleString("en-US", { maximumFractionDigits: 0 })}</p>
        </div>
      </div>

      {recommendations.map((rec, i) => (
        <RecommendationCard key={rec.id} rec={rec} index={i} />
      ))}
    </div>
  );
}
