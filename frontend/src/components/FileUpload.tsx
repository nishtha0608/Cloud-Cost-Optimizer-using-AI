import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Upload, FileText, AlertCircle, CheckCircle, Download } from "lucide-react";
import clsx from "clsx";
import { uploadBillingFile } from "../api/client";

export default function FileUpload() {
  const navigate = useNavigate();
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<"idle" | "uploading" | "analyzing" | "done" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) return;

    setUploading(true);
    setStatus("uploading");
    setProgress(0);

    try {
      setStatus("uploading");
      const result = await uploadBillingFile(file, (pct) => setProgress(pct));
      setStatus("analyzing");
      setProgress(100);

      toast.success("Analysis complete! AI insights are being generated in the background.");
      setTimeout(() => navigate(`/analysis/${result.report_id}`), 500);
    } catch (err: unknown) {
      setStatus("error");
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      const message = detail || "Upload failed. Please check the file format and try again.";
      setErrorMsg(message);
      toast.error(message, { duration: 6000 });
    } finally {
      setUploading(false);
    }
  }, [navigate]);

  const { getRootProps, getInputProps, isDragActive, isDragReject } = useDropzone({
    onDrop,
    accept: {
      "text/csv": [".csv"],
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
      "application/vnd.ms-excel": [".xls"],
      "application/json": [".json"],
    },
    maxFiles: 1,
    disabled: uploading,
  });

  const statusMessages: Record<string, string> = {
    uploading: `Uploading... ${progress}%`,
    analyzing: "Analyzing costs and generating recommendations...",
    done: "Analysis complete! Redirecting...",
    error: "Upload failed. Please try again.",
  };

  return (
    <div className="w-full max-w-2xl mx-auto">
      <div
        {...getRootProps()}
        className={clsx(
          "relative border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all duration-200",
          isDragActive && !isDragReject && "border-blue-500 bg-blue-950/30 scale-[1.02]",
          isDragReject && "border-red-500 bg-red-950/20",
          !isDragActive && !uploading && "border-gray-700 hover:border-blue-600 hover:bg-gray-900/50",
          uploading && "border-blue-700 bg-blue-950/20 cursor-not-allowed"
        )}
      >
        <input {...getInputProps()} />

        {status === "idle" && (
          <div className="space-y-4">
            <div className="w-16 h-16 bg-blue-600/20 rounded-2xl flex items-center justify-center mx-auto border border-blue-700/50">
              <Upload className="w-8 h-8 text-blue-400" />
            </div>
            <div>
              <p className="text-lg font-semibold text-gray-200">
                {isDragActive ? "Drop your billing report here" : "Drop your AWS Billing Report"}
              </p>
              <p className="text-gray-400 mt-1 text-sm">
                or <span className="text-blue-400 font-medium">click to browse</span>
              </p>
            </div>
            <div className="flex items-center justify-center gap-4 text-xs text-gray-500">
              <span className="flex items-center gap-1">
                <FileText className="w-3.5 h-3.5" /> CSV
              </span>
              <span className="flex items-center gap-1">
                <FileText className="w-3.5 h-3.5" /> Excel
              </span>
              <span className="flex items-center gap-1">
                <FileText className="w-3.5 h-3.5" /> JSON
              </span>
              <span className="text-gray-600">Max 20MB</span>
            </div>
            <p className="text-xs text-gray-500">
              Compatible with AWS Cost & Usage Reports (CUR)
            </p>
          </div>
        )}

        {(status === "uploading" || status === "analyzing") && (
          <div className="space-y-4">
            <div className="w-16 h-16 bg-blue-600/20 rounded-2xl flex items-center justify-center mx-auto border border-blue-700/50">
              <div className="w-8 h-8 border-2 border-gray-700 border-t-blue-500 rounded-full animate-spin" />
            </div>
            <p className="text-gray-200 font-medium">{statusMessages[status]}</p>
            {status === "uploading" && (
              <div className="w-full bg-gray-800 rounded-full h-2">
                <div
                  className="bg-blue-500 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            )}
            {status === "analyzing" && (
              <p className="text-xs text-gray-500">
                Detecting idle resources · Calculating savings · Generating AI recommendations
              </p>
            )}
          </div>
        )}

        {status === "done" && (
          <div className="space-y-3">
            <CheckCircle className="w-16 h-16 text-green-400 mx-auto" />
            <p className="text-green-400 font-semibold">Analysis Complete!</p>
          </div>
        )}

        {status === "error" && (
          <div className="space-y-3" onClick={e => e.stopPropagation()}>
            <AlertCircle className="w-12 h-12 text-red-400 mx-auto" />
            <p className="text-red-400 font-semibold">Upload Failed</p>
            <p className="text-gray-300 text-sm max-w-sm mx-auto">{errorMsg}</p>
            <div className="flex flex-col items-center gap-2 pt-1">
              <a
                href="/sample_data/mock_billing.csv"
                download
                className="flex items-center gap-1.5 text-blue-400 hover:text-blue-300 text-sm underline underline-offset-2"
              >
                <Download className="w-3.5 h-3.5" />
                Download sample billing CSV to test
              </a>
              <button
                onClick={() => { setStatus("idle"); setErrorMsg(""); }}
                className="text-gray-500 hover:text-gray-300 text-xs"
              >
                Try again
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
