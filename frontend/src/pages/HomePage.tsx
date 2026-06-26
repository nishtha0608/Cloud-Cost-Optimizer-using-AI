import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BarChart3, Shield, Zap, Download, FileText, TrendingDown, CheckCircle, AlertCircle } from "lucide-react";
import FileUpload from "../components/FileUpload";
import { checkOllamaHealth } from "../api/client";

const FEATURES = [
  {
    icon: BarChart3,
    title: "Service Cost Breakdown",
    desc: "Visualize spending across all AWS services with interactive charts and regional analysis.",
  },
  {
    icon: Zap,
    title: "Idle Resource Detection",
    desc: "Automatically identify underutilized EC2 instances, idle RDS databases, and orphaned resources.",
  },
  {
    icon: TrendingDown,
    title: "AI-Powered Recommendations",
    desc: "Ollama LLM analyzes your costs and generates actionable savings recommendations with step-by-step guides.",
  },
  {
    icon: Download,
    title: "PDF Report Export",
    desc: "Generate professional PDF reports with charts, findings, and recommendations for stakeholders.",
  },
  {
    icon: Shield,
    title: "100% Private & Local",
    desc: "Your billing data never leaves your infrastructure. All AI processing runs locally via Ollama.",
  },
  {
    icon: FileText,
    title: "AWS CUR Compatible",
    desc: "Supports AWS Cost & Usage Reports, Excel, and JSON billing exports out of the box.",
  },
];

export default function HomePage() {
  const [ollamaStatus, setOllamaStatus] = useState<null | { ollama_running: boolean; model_available: boolean; model: string }>(null);

  useEffect(() => {
    checkOllamaHealth()
      .then(setOllamaStatus)
      .catch(() => setOllamaStatus({ ollama_running: false, model_available: false, model: "llama3.2" }));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-16">
      {/* Hero */}
      <div className="text-center space-y-6 animate-fade-in">
        <div className="inline-flex items-center gap-2 bg-blue-950/50 border border-blue-800/50 rounded-full px-4 py-1.5 text-blue-400 text-sm font-medium">
          <Zap className="w-3.5 h-3.5" />
          Powered by Ollama Local AI
        </div>
        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-white leading-tight">
          Cut Your AWS Costs with{" "}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-cyan-400">
            AI Intelligence
          </span>
        </h1>
        <p className="text-gray-400 text-lg max-w-2xl mx-auto leading-relaxed">
          Upload your AWS Cost & Usage Report and get instant AI-powered analysis — identify waste, optimize spending, and generate executive-ready PDF reports. No cloud account access required.
        </p>

        {ollamaStatus && (
          <div className="flex items-center justify-center gap-2">
            {ollamaStatus.ollama_running ? (
              <div className="flex items-center gap-1.5 text-green-400 text-sm">
                <CheckCircle className="w-4 h-4" />
                Ollama running · {ollamaStatus.model}
                {ollamaStatus.model_available
                  ? " · Model ready"
                  : " · Model loading (first run may take a few minutes)"}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-yellow-400 text-sm">
                <AlertCircle className="w-4 h-4" />
                Ollama not detected · AI features may be limited
              </div>
            )}
          </div>
        )}
      </div>

      {/* Upload Zone */}
      <div className="animate-slide-up">
        <FileUpload />
        <p className="text-center mt-4 text-gray-500 text-sm">
          Or{" "}
          <a
            href="/sample_data/mock_billing.csv"
            download
            className="text-blue-400 hover:text-blue-300 underline underline-offset-2"
          >
            download sample billing CSV
          </a>{" "}
          to try it out
        </p>
      </div>

      {/* Features */}
      <div className="space-y-6">
        <h2 className="text-2xl font-bold text-white text-center">Everything you need to optimize cloud costs</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="card hover:border-gray-700 transition-colors group">
              <div className="w-10 h-10 bg-blue-600/20 rounded-lg flex items-center justify-center mb-4 border border-blue-700/30 group-hover:bg-blue-600/30 transition-colors">
                <Icon className="w-5 h-5 text-blue-400" />
              </div>
              <h3 className="font-semibold text-gray-200 mb-1.5">{title}</h3>
              <p className="text-gray-400 text-sm leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* How it works */}
      <div className="card space-y-6">
        <h2 className="text-xl font-bold text-white">How it works</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {[
            { step: "1", title: "Upload", desc: "Drop your AWS CUR CSV or billing export" },
            { step: "2", title: "Analyze", desc: "Automatic cost analysis and pattern detection" },
            { step: "3", title: "AI Insights", desc: "Ollama LLM generates recommendations" },
            { step: "4", title: "Export PDF", desc: "Download a professional report for stakeholders" },
          ].map(({ step, title, desc }) => (
            <div key={step} className="flex flex-col items-center text-center gap-2">
              <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-white font-bold text-lg">
                {step}
              </div>
              <p className="font-semibold text-gray-200 text-sm">{title}</p>
              <p className="text-gray-500 text-xs">{desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Recent reports link */}
      <div className="text-center">
        <Link to="/reports" className="btn-secondary inline-flex items-center gap-2">
          <FileText className="w-4 h-4" />
          View Previous Reports
        </Link>
      </div>
    </div>
  );
}
