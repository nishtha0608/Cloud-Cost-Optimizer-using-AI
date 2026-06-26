import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "react-query";
import { Webhook, Save } from "lucide-react";
import clsx from "clsx";
import toast from "react-hot-toast";
import { getWebhookConfig, saveWebhookConfig } from "../api/client";
import LoadingSpinner from "./LoadingSpinner";
import type { WebhookConfig } from "../types";

const EVENTS = [
  { id: "budget_exceeded", label: "Budget exceeded" },
  { id: "anomaly_detected", label: "Anomaly detected" },
  { id: "report_complete", label: "Report complete" },
];

export default function WebhookSettings() {
  const queryClient = useQueryClient();
  const { data: saved, isLoading } = useQuery("webhook-config", getWebhookConfig, { staleTime: 30000 });

  const [url, setUrl] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [events, setEvents] = useState<string[]>([]);

  useEffect(() => {
    if (saved && saved.url !== undefined) {
      setUrl(saved.url || "");
      setEnabled(!!saved.enabled);
      setEvents(saved.events || []);
    }
  }, [saved]);

  const mutation = useMutation(
    (config: WebhookConfig) => saveWebhookConfig(config),
    {
      onSuccess: () => { queryClient.invalidateQueries("webhook-config"); toast.success("Webhook config saved"); },
      onError: () => { toast.error("Failed to save webhook config"); },
    }
  );

  const toggleEvent = (id: string) =>
    setEvents(prev => (prev.includes(id) ? prev.filter(e => e !== id) : [...prev, id]));

  const handleSave = () => {
    if (!url.trim()) { toast.error("Webhook URL is required"); return; }
    mutation.mutate({ url: url.trim(), enabled, events });
  };

  if (isLoading) {
    return <div className="py-10"><LoadingSpinner text="Loading webhook settings..." /></div>;
  }

  return (
    <div className="card space-y-4">
      <div className="flex items-center gap-2">
        <Webhook className="w-5 h-5 text-blue-400" />
        <h3 className="font-semibold text-gray-200">Webhook / Slack Alerts</h3>
      </div>

      <div>
        <label className="text-gray-400 text-xs block mb-1">Webhook URL</label>
        <input
          type="url"
          value={url}
          onChange={e => setUrl(e.target.value)}
          placeholder="https://hooks.slack.com/services/..."
          className="w-full bg-gray-800 border border-gray-700 text-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
        />
      </div>

      <label className="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} className="accent-blue-500 w-4 h-4" />
        <span className="text-gray-300 text-sm">Enable alerts</span>
      </label>

      <div>
        <p className="text-gray-400 text-xs mb-2">Events</p>
        <div className="space-y-2">
          {EVENTS.map(ev => (
            <label key={ev.id} className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={events.includes(ev.id)} onChange={() => toggleEvent(ev.id)} className="accent-blue-500 w-4 h-4" />
              <span className="text-gray-300 text-sm">{ev.label}</span>
            </label>
          ))}
        </div>
      </div>

      <button onClick={handleSave} disabled={mutation.isLoading}
        className={clsx("btn-primary flex items-center gap-2 text-sm", mutation.isLoading && "opacity-50")}>
        <Save className="w-4 h-4" /> {mutation.isLoading ? "Saving..." : "Save"}
      </button>

      {saved && saved.url && (
        <div className="text-xs text-gray-500 pt-2 border-t border-gray-800">
          Last saved: <span className="text-gray-400">{saved.url}</span> · {saved.enabled ? "enabled" : "disabled"}
          {saved.events && saved.events.length > 0 && <> · {saved.events.join(", ")}</>}
        </div>
      )}
    </div>
  );
}
