import { useState } from "react";
import { Calculator } from "lucide-react";
import type { ServiceCost } from "../types";

interface Props {
  services: ServiceCost[];
}

export default function CostPerUnit({ services }: Props) {
  const [unitCount, setUnitCount] = useState<number>(1000);
  const [unitLabel, setUnitLabel] = useState<string>("requests");

  const totalCost = services.reduce((s, svc) => s + svc.total_cost, 0);
  const divisor = unitCount > 0 ? unitCount : 1;
  const sorted = [...services].sort((a, b) => b.total_cost - a.total_cost);

  return (
    <div className="space-y-4">
      <div className="card">
        <div className="flex items-center gap-2 mb-3">
          <Calculator className="w-4 h-4 text-blue-400" />
          <h3 className="font-semibold text-gray-200">Cost per Unit</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-gray-400 text-xs block mb-1">Unit count (denominator)</label>
            <input
              type="number"
              min={0}
              value={unitCount}
              onChange={e => setUnitCount(Number(e.target.value))}
              className="w-full bg-gray-800 border border-gray-700 text-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="text-gray-400 text-xs block mb-1">Unit label</label>
            <input
              type="text"
              value={unitLabel}
              onChange={e => setUnitLabel(e.target.value)}
              placeholder="e.g. requests, users, GB"
              className="w-full bg-gray-800 border border-gray-700 text-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      <div className="card border-blue-800/40 bg-blue-950/20 flex items-center justify-between">
        <p className="text-blue-400 text-sm font-medium">Total cost per {unitLabel || "unit"}</p>
        <p className="text-2xl font-bold text-white">
          ${(totalCost / divisor).toLocaleString("en-US", { maximumFractionDigits: 4 })}
        </p>
      </div>

      <div className="card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800 text-gray-400 text-xs uppercase tracking-wide">
                <th className="text-left py-3 px-4">Service</th>
                <th className="text-right py-3 px-4">Monthly Cost</th>
                <th className="text-right py-3 px-4">$ / {unitLabel || "unit"}</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((svc, i) => (
                <tr key={i} className="border-b border-gray-800/50 hover:bg-gray-900/30 transition-colors">
                  <td className="py-3 px-4 font-medium text-gray-200">{svc.display_name}</td>
                  <td className="py-3 px-4 text-right text-white font-semibold">
                    ${svc.total_cost.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                  </td>
                  <td className="py-3 px-4 text-right text-blue-400 font-medium">
                    ${(svc.total_cost / divisor).toLocaleString("en-US", { maximumFractionDigits: 4 })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
