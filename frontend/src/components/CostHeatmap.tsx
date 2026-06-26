import { useMemo } from "react";
import { Grid3x3 } from "lucide-react";

interface Props {
  data: { service: string; region: string; cost: number }[];
}

export default function CostHeatmap({ data }: Props) {
  const { services, regions, lookup, maxCost } = useMemo(() => {
    const svcTotals = new Map<string, number>();
    const regSet = new Set<string>();
    const map = new Map<string, number>();
    let max = 0;
    for (const d of data) {
      regSet.add(d.region);
      svcTotals.set(d.service, (svcTotals.get(d.service) ?? 0) + d.cost);
      const key = `${d.service}|${d.region}`;
      const v = (map.get(key) ?? 0) + d.cost;
      map.set(key, v);
      if (v > max) max = v;
    }
    const svcs = [...svcTotals.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]).slice(0, 12);
    const regs = [...regSet].sort();
    return { services: svcs, regions: regs, lookup: map, maxCost: max };
  }, [data]);

  if (!data || data.length === 0 || services.length === 0) {
    return (
      <div className="text-center py-10 text-gray-500 text-sm">
        <Grid3x3 className="w-10 h-10 mx-auto mb-2 text-gray-700" />
        No service/region data available for a heatmap.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="border-separate" style={{ borderSpacing: 2 }}>
        <thead>
          <tr>
            <th className="text-left text-xs text-gray-500 font-medium px-2 py-1 sticky left-0 bg-gray-900">Service</th>
            {regions.map(r => (
              <th key={r} className="text-xs text-gray-400 font-medium px-2 py-1 whitespace-nowrap">{r}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {services.map(svc => (
            <tr key={svc}>
              <td className="text-xs text-gray-300 font-medium pr-3 py-1 sticky left-0 bg-gray-900 max-w-[160px] truncate" title={svc}>
                {svc.length > 22 ? svc.slice(0, 20) + "…" : svc}
              </td>
              {regions.map(reg => {
                const cost = lookup.get(`${svc}|${reg}`) ?? 0;
                const opacity = maxCost > 0 ? Math.max(cost / maxCost, cost > 0 ? 0.08 : 0) : 0;
                return (
                  <td key={reg} className="text-center align-middle rounded"
                    style={{ background: cost > 0 ? `rgba(59,130,246,${opacity})` : "rgba(31,41,55,0.4)", minWidth: 64 }}
                    title={`${svc} · ${reg}: $${cost.toLocaleString("en-US", { maximumFractionDigits: 0 })}`}>
                    <span className="text-[10px] font-medium block px-1.5 py-2"
                      style={{ color: opacity > 0.5 ? "#fff" : "#9ca3af" }}>
                      {cost > 0 ? `$${cost.toLocaleString("en-US", { maximumFractionDigits: 0 })}` : "—"}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
