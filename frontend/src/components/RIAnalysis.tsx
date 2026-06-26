import { useQuery } from "react-query";
import { ShieldCheck, TrendingDown } from "lucide-react";
import clsx from "clsx";
import { getRICoverage } from "../api/client";
import LoadingSpinner from "./LoadingSpinner";

interface Props {
  reportId: string;
}

const CONF_BADGE: Record<string, string> = {
  high: "badge-green",
  medium: "badge-yellow",
  low: "badge-blue",
};

export default function RIAnalysis({ reportId }: Props) {
  const { data, isLoading } = useQuery(
    ["ri-coverage", reportId],
    () => getRICoverage(reportId),
    { staleTime: 30000 }
  );

  if (isLoading) {
    return <div className="py-10"><LoadingSpinner text="Analyzing RI coverage..." /></div>;
  }

  if (!data || (data.opportunities.length === 0 && data.on_demand_cost === 0)) {
    return (
      <div className="card text-center py-12">
        <ShieldCheck className="w-12 h-12 text-green-400 mx-auto mb-3" />
        <p className="text-gray-200 font-semibold">No On-Demand compute detected</p>
        <p className="text-gray-400 text-sm mt-1">
          RI opportunities appear when your report includes On-Demand EC2 or RDS usage.
        </p>
      </div>
    );
  }

  const pct = Math.max(0, Math.min(100, data.coverage_pct));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Gauge */}
        <div className="card flex flex-col items-center justify-center">
          <p className="text-gray-400 text-xs mb-2">RI/SP Coverage</p>
          <div className="relative w-32 h-32">
            <svg viewBox="0 0 120 120" className="w-32 h-32 -rotate-90">
              <circle cx="60" cy="60" r="50" fill="none" stroke="#1f2937" strokeWidth="12" />
              <circle
                cx="60" cy="60" r="50" fill="none" stroke="#10b981" strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={`${(pct / 100) * 314} 314`}
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-2xl font-bold text-white">{pct.toFixed(0)}%</span>
            </div>
          </div>
        </div>

        <div className="card flex flex-col justify-center">
          <p className="text-gray-400 text-xs">On-Demand Spend</p>
          <p className="text-2xl font-bold text-red-400">
            ${data.on_demand_cost.toLocaleString("en-US", { maximumFractionDigits: 0 })}
          </p>
          <p className="text-gray-500 text-xs mt-1">Eligible for Reserved Instances</p>
        </div>

        <div className="card flex flex-col justify-center border-green-800/50">
          <p className="text-gray-400 text-xs">Potential RI Savings</p>
          <p className="text-2xl font-bold text-green-400">
            ${data.potential_ri_savings.toLocaleString("en-US", { maximumFractionDigits: 0 })}
          </p>
          <p className="text-gray-500 text-xs mt-1">per month estimated</p>
        </div>
      </div>

      <div className="card">
        <div className="flex items-center gap-2 mb-4">
          <TrendingDown className="w-4 h-4 text-blue-400" />
          <h3 className="font-semibold text-gray-200">RI Opportunities</h3>
        </div>
        {data.opportunities.length === 0 ? (
          <p className="text-gray-500 text-sm text-center py-6">No significant opportunities found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-gray-400 text-xs uppercase tracking-wide">
                  <th className="text-left py-3 px-3">Service</th>
                  <th className="text-left py-3 px-3">Resource</th>
                  <th className="text-left py-3 px-3">Type</th>
                  <th className="text-right py-3 px-3">On-Demand/mo</th>
                  <th className="text-right py-3 px-3">RI/mo</th>
                  <th className="text-right py-3 px-3">Annual Savings</th>
                  <th className="text-right py-3 px-3">Confidence</th>
                </tr>
              </thead>
              <tbody>
                {data.opportunities.map((o, i) => (
                  <tr key={i} className="border-b border-gray-800/50 hover:bg-gray-900/30 transition-colors">
                    <td className="py-3 px-3 text-gray-200">{o.service}</td>
                    <td className="py-3 px-3 text-gray-400 font-mono text-xs max-w-[160px] truncate" title={o.resource_id}>{o.resource_id}</td>
                    <td className="py-3 px-3 text-gray-400 text-xs">{o.instance_type || "—"}</td>
                    <td className="py-3 px-3 text-right text-red-400">${o.monthly_cost.toLocaleString("en-US", { maximumFractionDigits: 0 })}</td>
                    <td className="py-3 px-3 text-right text-gray-300">${o.ri_monthly_cost.toLocaleString("en-US", { maximumFractionDigits: 0 })}</td>
                    <td className="py-3 px-3 text-right text-green-400 font-semibold">${o.annual_savings.toLocaleString("en-US", { maximumFractionDigits: 0 })}</td>
                    <td className="py-3 px-3 text-right">
                      <span className={clsx("badge text-xs capitalize", CONF_BADGE[o.confidence] ?? "badge-blue")}>{o.confidence}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
