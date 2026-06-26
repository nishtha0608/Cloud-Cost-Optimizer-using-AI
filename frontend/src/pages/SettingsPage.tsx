import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Cloud, KeyRound, Download } from "lucide-react";
import clsx from "clsx";
import toast from "react-hot-toast";
import { fetchAwsCosts } from "../api/client";
import WebhookSettings from "../components/WebhookSettings";

export default function SettingsPage() {
  const navigate = useNavigate();
  const [accessKey, setAccessKey] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [region, setRegion] = useState("us-east-1");
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(false);

  const handleFetch = async () => {
    if (!accessKey.trim() || !secretKey.trim()) {
      toast.error("Access key and secret key are required");
      return;
    }
    setLoading(true);
    try {
      const res = await fetchAwsCosts({
        access_key: accessKey.trim(),
        secret_key: secretKey.trim(),
        region: region.trim() || "us-east-1",
        days,
      });
      toast.success(res.message || "Fetched AWS costs");
      navigate(`/analysis/${res.report_id}`);
    } catch (e: unknown) {
      const msg =
        typeof e === "object" && e !== null && "response" in e
          ? // @ts-expect-error narrow axios error shape at runtime
            e.response?.data?.detail
          : undefined;
      toast.error(msg || "Failed to fetch AWS costs");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Settings</h1>
        <p className="text-gray-400 text-sm mt-0.5">Configure alerts and pull live data from AWS</p>
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wide">Webhook Alerts</h2>
        <WebhookSettings />
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wide">AWS Cost Explorer</h2>
        <div className="card space-y-4">
          <div className="flex items-center gap-2">
            <Cloud className="w-5 h-5 text-blue-400" />
            <h3 className="font-semibold text-gray-200">Pull live cost data</h3>
          </div>
          <p className="text-gray-500 text-xs flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5" />
            Keys are sent directly to your backend and used once to call AWS Cost Explorer. They are not stored.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-gray-400 text-xs block mb-1">Access Key ID</label>
              <input type="text" value={accessKey} onChange={e => setAccessKey(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 text-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500" />
            </div>
            <div>
              <label className="text-gray-400 text-xs block mb-1">Secret Access Key</label>
              <input type="password" value={secretKey} onChange={e => setSecretKey(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 text-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500" />
            </div>
            <div>
              <label className="text-gray-400 text-xs block mb-1">Region</label>
              <input type="text" value={region} onChange={e => setRegion(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 text-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500" />
            </div>
            <div>
              <label className="text-gray-400 text-xs block mb-1">Days of history</label>
              <input type="number" min={1} max={365} value={days} onChange={e => setDays(Number(e.target.value))}
                className="w-full bg-gray-800 border border-gray-700 text-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500" />
            </div>
          </div>

          <button onClick={handleFetch} disabled={loading}
            className={clsx("btn-primary flex items-center gap-2 text-sm", loading && "opacity-50")}>
            <Download className="w-4 h-4" /> {loading ? "Fetching..." : "Fetch Costs"}
          </button>
        </div>
      </section>
    </div>
  );
}
