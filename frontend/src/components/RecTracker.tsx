import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "react-query";
import { CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";
import clsx from "clsx";
import toast from "react-hot-toast";
import { getRecStatuses, setRecStatus } from "../api/client";
import LoadingSpinner from "./LoadingSpinner";
import type { Recommendation } from "../types";

interface Props {
  reportId: string;
  recommendations: Recommendation[];
}

const STATUS_OPTIONS = [
  { value: "todo", label: "To Do" },
  { value: "in_progress", label: "In Progress" },
  { value: "done", label: "Done" },
  { value: "dismissed", label: "Dismissed" },
];

const STATUS_STYLE: Record<string, { border: string; badge: string; icon: React.ElementType; color: string }> = {
  todo: { border: "border-gray-800", badge: "badge-blue", icon: Circle, color: "text-gray-400" },
  in_progress: { border: "border-yellow-800/50", badge: "badge-yellow", icon: Loader2, color: "text-yellow-400" },
  done: { border: "border-green-800/50", badge: "badge-green", icon: CheckCircle2, color: "text-green-400" },
  dismissed: { border: "border-gray-800 opacity-60", badge: "badge", icon: XCircle, color: "text-gray-500" },
};

export default function RecTracker({ reportId, recommendations }: Props) {
  const queryClient = useQueryClient();
  const queryKey = ["rec-tracker", reportId];
  const { data: statuses, isLoading } = useQuery(queryKey, () => getRecStatuses(reportId), { staleTime: 5000 });
  const [pending, setPending] = useState<string | null>(null);

  const mutation = useMutation(
    ({ recId, status }: { recId: string; status: string }) => setRecStatus(reportId, recId, status),
    {
      onSuccess: () => { queryClient.invalidateQueries(queryKey); toast.success("Status updated"); },
      onError: () => { toast.error("Failed to update status"); },
      onSettled: () => setPending(null),
    }
  );

  if (isLoading) {
    return <div className="py-10"><LoadingSpinner text="Loading tracker..." /></div>;
  }

  const getStatus = (id: string) => statuses?.[id] ?? "todo";
  const total = recommendations.length;
  const doneCount = recommendations.filter(r => getStatus(r.id) === "done").length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  return (
    <div className="space-y-3">
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
        <div className="flex items-center justify-between mb-2">
          <p className="font-semibold text-gray-200 text-sm">Recommendation Progress</p>
          <span className="text-green-400 font-bold text-sm">{doneCount}/{total} done</span>
        </div>
        <div className="w-full bg-gray-800 rounded-full h-2">
          <div className="bg-green-500 h-2 rounded-full transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {recommendations.map(rec => {
        const status = getStatus(rec.id);
        const style = STATUS_STYLE[status] ?? STATUS_STYLE.todo;
        const Icon = style.icon;
        return (
          <div key={rec.id} className={clsx("card transition-colors", style.border)}>
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <Icon className={clsx("w-5 h-5 shrink-0 mt-0.5", style.color, status === "in_progress" && "animate-spin")} />
                <div className="min-w-0">
                  <p className="font-medium text-gray-200 text-sm">{rec.title}</p>
                  <p className="text-gray-500 text-xs mt-0.5 line-clamp-2">{rec.description}</p>
                  <p className="text-green-400 text-xs font-semibold mt-1">
                    Save ${rec.estimated_monthly_savings.toLocaleString("en-US", { maximumFractionDigits: 0 })}/mo
                  </p>
                </div>
              </div>
              <select
                value={status}
                disabled={pending === rec.id}
                onChange={e => { setPending(rec.id); mutation.mutate({ recId: rec.id, status: e.target.value }); }}
                className="bg-gray-800 border border-gray-700 text-gray-200 text-xs rounded-lg px-2 py-1.5 shrink-0 focus:outline-none focus:border-blue-500"
              >
                {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
          </div>
        );
      })}
    </div>
  );
}
