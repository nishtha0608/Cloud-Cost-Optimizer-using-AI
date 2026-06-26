import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "react-query";
import { PlusCircle, Trash2, Edit2, CheckCircle, AlertTriangle, XCircle, X } from "lucide-react";
import toast from "react-hot-toast";
import clsx from "clsx";
import { listBudgets, createBudget, updateBudget, deleteBudget, checkBudgetAlerts } from "../api/client";
import type { Budget, BudgetAlert } from "../types";

const STATUS_CONFIG = {
  ok: { icon: CheckCircle, color: "text-green-400", bg: "bg-green-900/20 border-green-800/40", label: "On Track" },
  warning: { icon: AlertTriangle, color: "text-yellow-400", bg: "bg-yellow-900/20 border-yellow-800/40", label: "Warning" },
  exceeded: { icon: XCircle, color: "text-red-400", bg: "bg-red-900/20 border-red-800/40", label: "Exceeded" },
};

const COMMON_SERVICES = [
  "AmazonEC2", "AmazonRDS", "AmazonS3", "AmazonCloudFront",
  "AWSLambda", "AmazonDynamoDB", "AmazonElastiCache", "AmazonOpenSearchService",
];

interface FormState {
  name: string;
  amount: string;
  period: "monthly" | "quarterly";
  services: string[];
  alert_threshold: string;
}

const DEFAULT_FORM: FormState = {
  name: "", amount: "", period: "monthly", services: [], alert_threshold: "80",
};

interface Props { reportId: string; }

function BudgetForm({ initial, onSave, onCancel }: {
  initial?: FormState;
  onSave: (f: FormState) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<FormState>(initial ?? DEFAULT_FORM);

  const toggleService = (svc: string) => {
    setForm(f => ({
      ...f,
      services: f.services.includes(svc) ? f.services.filter(s => s !== svc) : [...f.services, svc],
    }));
  };

  return (
    <div className="bg-gray-800/60 border border-gray-700 rounded-xl p-5 space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-gray-400 font-medium block mb-1">Budget Name</label>
          <input
            value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
            placeholder="e.g. Production AWS"
            className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div>
          <label className="text-xs text-gray-400 font-medium block mb-1">Budget Amount ($)</label>
          <input
            type="number"
            value={form.amount}
            onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
            placeholder="5000"
            className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div>
          <label className="text-xs text-gray-400 font-medium block mb-1">Period</label>
          <select
            value={form.period}
            onChange={e => setForm(f => ({ ...f, period: e.target.value as "monthly" | "quarterly" }))}
            className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-blue-500"
          >
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-400 font-medium block mb-1">Alert at (%)</label>
          <input
            type="number"
            min="1" max="100"
            value={form.alert_threshold}
            onChange={e => setForm(f => ({ ...f, alert_threshold: e.target.value }))}
            className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      <div>
        <label className="text-xs text-gray-400 font-medium block mb-2">
          Scope to services <span className="text-gray-600">(empty = all services)</span>
        </label>
        <div className="flex flex-wrap gap-2">
          {COMMON_SERVICES.map(svc => (
            <button
              key={svc}
              type="button"
              onClick={() => toggleService(svc)}
              className={clsx(
                "text-xs px-2.5 py-1 rounded-full border transition-colors",
                form.services.includes(svc)
                  ? "bg-blue-600/30 border-blue-500 text-blue-300"
                  : "bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-500"
              )}
            >
              {svc.replace("Amazon", "").replace("AWS", "")}
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-2 pt-1">
        <button onClick={() => onSave(form)} className="btn-primary text-sm py-2 px-4">Save Budget</button>
        <button onClick={onCancel} className="btn-secondary text-sm py-2 px-4">Cancel</button>
      </div>
    </div>
  );
}

export default function BudgetManager({ reportId }: Props) {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const { data: alerts = [] } = useQuery<BudgetAlert[]>(
    ["budget-alerts", reportId],
    () => checkBudgetAlerts(reportId),
    { staleTime: 30000 }
  );

  const createMut = useMutation(
    (f: FormState) => createBudget({
      name: f.name,
      amount: parseFloat(f.amount),
      period: f.period,
      services: f.services,
      alert_threshold: parseFloat(f.alert_threshold) / 100,
    }),
    {
      onSuccess: () => { qc.invalidateQueries(["budget-alerts", reportId]); setShowForm(false); toast.success("Budget created"); },
      onError: () => { toast.error("Failed to create budget"); },
    }
  );

  const updateMut = useMutation(
    ({ id, f }: { id: string; f: FormState }) => updateBudget(id, {
      name: f.name,
      amount: parseFloat(f.amount),
      period: f.period,
      services: f.services,
      alert_threshold: parseFloat(f.alert_threshold) / 100,
    }),
    {
      onSuccess: () => { qc.invalidateQueries(["budget-alerts", reportId]); setEditingId(null); toast.success("Budget updated"); },
      onError: () => { toast.error("Failed to update budget"); },
    }
  );

  const deleteMut = useMutation(deleteBudget, {
    onSuccess: () => { qc.invalidateQueries(["budget-alerts", reportId]); toast.success("Budget deleted"); },
  });

  return (
    <div className="space-y-4">
      {/* Alert summary */}
      {alerts.filter(a => a.status !== "ok").length > 0 && (
        <div className="bg-red-950/30 border border-red-800/40 rounded-xl p-4">
          <p className="text-red-400 font-semibold text-sm mb-2 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> Budget Alerts Active
          </p>
          <div className="space-y-1">
            {alerts.filter(a => a.status !== "ok").map(a => (
              <p key={a.budget.id} className="text-gray-300 text-sm">
                <span className="font-medium">{a.budget.name}</span> — {a.percentage_used.toFixed(0)}% used
                (${a.current_spend.toFixed(0)} of ${a.budget.amount.toFixed(0)})
              </p>
            ))}
          </div>
        </div>
      )}

      {/* Budget cards */}
      {alerts.map(alert => {
        const cfg = STATUS_CONFIG[alert.status];
        const Icon = cfg.icon;
        const pct = Math.min(alert.percentage_used, 100);

        if (editingId === alert.budget.id) {
          return (
            <BudgetForm
              key={alert.budget.id}
              initial={{
                name: alert.budget.name,
                amount: String(alert.budget.amount),
                period: alert.budget.period as "monthly" | "quarterly",
                services: alert.budget.services,
                alert_threshold: String(alert.budget.alert_threshold * 100),
              }}
              onSave={f => updateMut.mutate({ id: alert.budget.id, f })}
              onCancel={() => setEditingId(null)}
            />
          );
        }

        return (
          <div key={alert.budget.id} className={clsx("border rounded-xl p-4", cfg.bg)}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <Icon className={clsx("w-5 h-5", cfg.color)} />
                <div>
                  <p className="font-semibold text-gray-200 text-sm">{alert.budget.name}</p>
                  <p className="text-gray-500 text-xs capitalize">
                    {alert.budget.period} · {alert.budget.services.length ? alert.budget.services.map(s => s.replace("Amazon", "").replace("AWS", "")).join(", ") : "All services"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className={clsx("badge text-xs", cfg.color.replace("text-", "").includes("green") ? "badge-green" : alert.status === "warning" ? "badge-yellow" : "badge-red")}>
                  {cfg.label}
                </span>
                <button onClick={() => setEditingId(alert.budget.id)} className="p-1 text-gray-500 hover:text-gray-300 transition-colors">
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => deleteMut.mutate(alert.budget.id)} className="p-1 text-gray-500 hover:text-red-400 transition-colors">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="mt-3 space-y-1.5">
              <div className="flex justify-between text-xs text-gray-400">
                <span>${alert.current_spend.toLocaleString("en-US", { maximumFractionDigits: 0 })} spent</span>
                <span>${alert.budget.amount.toLocaleString("en-US", { maximumFractionDigits: 0 })} budget</span>
              </div>
              <div className="w-full bg-gray-800 rounded-full h-2.5 overflow-hidden">
                <div
                  className={clsx("h-2.5 rounded-full transition-all duration-500",
                    alert.status === "exceeded" ? "bg-red-500" :
                    alert.status === "warning" ? "bg-yellow-500" : "bg-green-500"
                  )}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="flex justify-between text-xs">
                <span className={clsx("font-semibold", cfg.color)}>{alert.percentage_used.toFixed(1)}% used</span>
                <span className="text-gray-500">
                  Projected: ${alert.projected_spend.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                </span>
              </div>
            </div>
          </div>
        );
      })}

      {alerts.length === 0 && !showForm && (
        <div className="card text-center py-10">
          <p className="text-gray-400 text-sm">No budgets set. Add one to track spending against targets.</p>
        </div>
      )}

      {showForm ? (
        <BudgetForm onSave={f => createMut.mutate(f)} onCancel={() => setShowForm(false)} />
      ) : (
        <button onClick={() => setShowForm(true)} className="btn-secondary w-full flex items-center justify-center gap-2 text-sm py-3">
          <PlusCircle className="w-4 h-4" />
          Add Budget
        </button>
      )}
    </div>
  );
}
