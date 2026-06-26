import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, AreaChart, Area,
} from "recharts";
import type { ServiceCost, CostTrend, RegionCost } from "../types";

const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899", "#84cc16"];

interface ServiceBarProps {
  services: ServiceCost[];
}

const currencyFormatter = (value: number) => `$${value.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

const CustomTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: string }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-gray-900 border border-gray-700 rounded-lg p-3 shadow-xl">
        <p className="text-gray-300 text-xs mb-2 font-medium">{label}</p>
        {payload.map((p, i) => (
          <div key={i} className="flex items-center gap-2 text-xs">
            <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
            <span className="text-gray-400">{p.name}:</span>
            <span className="text-white font-semibold">{currencyFormatter(p.value)}</span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

export function ServiceBarChart({ services }: ServiceBarProps) {
  const data = services.slice(0, 8).map(s => ({
    name: s.display_name.replace("Amazon ", "").replace("AWS ", ""),
    cost: s.total_cost,
  }));

  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={data} margin={{ top: 5, right: 20, left: 10, bottom: 60 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
        <XAxis
          dataKey="name"
          tick={{ fill: "#9ca3af", fontSize: 11 }}
          angle={-35}
          textAnchor="end"
          height={60}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tickFormatter={currencyFormatter}
          tick={{ fill: "#9ca3af", fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip content={<CustomTooltip />} />
        <Bar dataKey="cost" name="Monthly Cost" radius={[4, 4, 0, 0]}>
          {data.map((_, i) => (
            <Cell key={i} fill={COLORS[i % COLORS.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ServicePieChart({ services }: ServiceBarProps) {
  const data = services.slice(0, 6).map(s => ({
    name: s.display_name.replace("Amazon ", "").replace("AWS ", ""),
    value: s.total_cost,
    percentage: s.percentage,
  }));

  return (
    <ResponsiveContainer width="100%" height={280}>
      <PieChart>
        <Pie
          data={data}
          cx="50%"
          cy="45%"
          innerRadius={65}
          outerRadius={105}
          paddingAngle={3}
          dataKey="value"
        >
          {data.map((_, i) => (
            <Cell key={i} fill={COLORS[i % COLORS.length]} stroke="transparent" />
          ))}
        </Pie>
        <Tooltip
          formatter={(val: number) => [`$${val.toLocaleString("en-US", { maximumFractionDigits: 2 })}`, "Cost"]}
          contentStyle={{ background: "#111827", border: "1px solid #374151", borderRadius: 8 }}
          labelStyle={{ color: "#d1d5db" }}
          itemStyle={{ color: "#f9fafb" }}
        />
        <Legend
          formatter={(value) => <span style={{ color: "#9ca3af", fontSize: 11 }}>{value}</span>}
          iconType="circle"
          iconSize={8}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}

interface TrendProps {
  trends: CostTrend[];
}

export function CostTrendChart({ trends }: TrendProps) {
  if (!trends.length) {
    return (
      <div className="h-64 flex items-center justify-center text-gray-500 text-sm">
        No daily cost data available in this report
      </div>
    );
  }

  const services = [...new Set(trends.map(t => t.service))].slice(0, 5);
  const dates = [...new Set(trends.map(t => t.date))].sort();

  const chartData = dates.map(date => {
    const row: Record<string, string | number> = { date };
    for (const svc of services) {
      const found = trends.find(t => t.date === date && t.service === svc);
      row[svc] = found ? found.cost : 0;
    }
    return row;
  });

  return (
    <ResponsiveContainer width="100%" height={280}>
      <AreaChart data={chartData} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
        <defs>
          {services.map((svc, i) => (
            <linearGradient key={svc} id={`grad-${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={COLORS[i % COLORS.length]} stopOpacity={0.3} />
              <stop offset="95%" stopColor={COLORS[i % COLORS.length]} stopOpacity={0.05} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
        <XAxis dataKey="date" tick={{ fill: "#9ca3af", fontSize: 10 }} axisLine={false} tickLine={false} />
        <YAxis tickFormatter={currencyFormatter} tick={{ fill: "#9ca3af", fontSize: 10 }} axisLine={false} tickLine={false} />
        <Tooltip
          formatter={(val: number) => [`$${val.toFixed(2)}`, ""]}
          contentStyle={{ background: "#111827", border: "1px solid #374151", borderRadius: 8 }}
          labelStyle={{ color: "#d1d5db" }}
          itemStyle={{ color: "#f9fafb", fontSize: 12 }}
        />
        <Legend
          formatter={(value) => <span style={{ color: "#9ca3af", fontSize: 11 }}>{value}</span>}
          iconType="circle"
          iconSize={8}
        />
        {services.map((svc, i) => (
          <Area
            key={svc}
            type="monotone"
            dataKey={svc}
            stroke={COLORS[i % COLORS.length]}
            fill={`url(#grad-${i})`}
            strokeWidth={2}
            dot={false}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

interface RegionProps {
  regions: RegionCost[];
}

export function RegionChart({ regions }: RegionProps) {
  const data = regions.map(r => ({
    name: r.region.replace("us-", "US-").replace("eu-", "EU-").replace("ap-", "AP-"),
    cost: r.total_cost,
    pct: r.percentage,
  }));

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} layout="vertical" margin={{ top: 5, right: 50, left: 20, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" horizontal={false} />
        <XAxis type="number" tickFormatter={currencyFormatter} tick={{ fill: "#9ca3af", fontSize: 10 }} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="name" tick={{ fill: "#9ca3af", fontSize: 11 }} axisLine={false} tickLine={false} width={70} />
        <Tooltip content={<CustomTooltip />} />
        <Bar dataKey="cost" name="Cost" radius={[0, 4, 4, 0]}>
          {data.map((_, i) => (
            <Cell key={i} fill={COLORS[i % COLORS.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
