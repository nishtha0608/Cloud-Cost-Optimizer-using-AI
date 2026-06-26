import { ReactNode } from "react";
import clsx from "clsx";

interface Props {
  label: string;
  value: string;
  subvalue?: string;
  icon: ReactNode;
  trend?: "up" | "down" | "neutral";
  color?: "blue" | "green" | "red" | "yellow";
}

const colorMap = {
  blue: "from-blue-600/20 to-blue-800/10 border-blue-700/50",
  green: "from-green-600/20 to-green-800/10 border-green-700/50",
  red: "from-red-600/20 to-red-800/10 border-red-700/50",
  yellow: "from-yellow-600/20 to-yellow-800/10 border-yellow-700/50",
};

const valueColorMap = {
  blue: "text-blue-400",
  green: "text-green-400",
  red: "text-red-400",
  yellow: "text-yellow-400",
};

export default function MetricCard({ label, value, subvalue, icon, color = "blue" }: Props) {
  return (
    <div className={clsx(
      "bg-gradient-to-br border rounded-xl p-5",
      colorMap[color]
    )}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-gray-400 text-sm font-medium">{label}</p>
          <p className={clsx("text-2xl font-bold mt-1 tracking-tight", valueColorMap[color])}>
            {value}
          </p>
          {subvalue && (
            <p className="text-gray-500 text-xs mt-1">{subvalue}</p>
          )}
        </div>
        <div className={clsx(
          "w-10 h-10 rounded-lg flex items-center justify-center",
          `bg-${color}-600/30`
        )}>
          {icon}
        </div>
      </div>
    </div>
  );
}
