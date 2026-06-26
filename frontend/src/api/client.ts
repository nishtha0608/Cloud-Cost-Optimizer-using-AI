import axios from "axios";
import type { AnalysisResult, ReportListItem, UploadResponse } from "../types";

const API_BASE = "/api";

const api = axios.create({
  baseURL: API_BASE,
  timeout: 60000,
});

export async function uploadBillingFile(
  file: File,
  onProgress?: (pct: number) => void
): Promise<UploadResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await api.post<UploadResponse>("/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (e) => {
      if (onProgress && e.total) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    },
  });
  return response.data;
}

export async function getAnalysis(reportId: string): Promise<AnalysisResult> {
  const response = await api.get<AnalysisResult>(`/analysis/${reportId}`);
  return response.data;
}

export async function getAnalysisStatus(reportId: string) {
  const response = await api.get(`/analysis/${reportId}/status`);
  return response.data;
}

export async function listReports(): Promise<ReportListItem[]> {
  const response = await api.get<ReportListItem[]>("/reports");
  return response.data;
}

export async function deleteReport(reportId: string): Promise<void> {
  await api.delete(`/reports/${reportId}`);
}

export async function checkOllamaHealth() {
  const response = await api.get("/ollama/health");
  return response.data;
}

export async function streamChat(
  reportId: string,
  messages: Array<{ role: string; content: string }>,
  onChunk: (text: string) => void
): Promise<void> {
  const response = await fetch(`${API_BASE}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ report_id: reportId, messages }),
  });

  if (!response.ok) throw new Error("Chat request failed");
  if (!response.body) return;

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    onChunk(decoder.decode(value, { stream: true }));
  }
}

export const getPdfUrl = (reportId: string) =>
  `${API_BASE}/reports/${reportId}/pdf`;

// Budgets
import type { Budget, BudgetAlert } from "../types";

export async function listBudgets(): Promise<Budget[]> {
  const r = await api.get<Budget[]>("/budgets");
  return r.data;
}

export async function createBudget(payload: {
  name: string; amount: number; period: string;
  services: string[]; alert_threshold: number;
}): Promise<Budget> {
  const r = await api.post<Budget>("/budgets", payload);
  return r.data;
}

export async function updateBudget(id: string, payload: {
  name: string; amount: number; period: string;
  services: string[]; alert_threshold: number;
}): Promise<Budget> {
  const r = await api.put<Budget>(`/budgets/${id}`, payload);
  return r.data;
}

export async function deleteBudget(id: string): Promise<void> {
  await api.delete(`/budgets/${id}`);
}

export async function checkBudgetAlerts(reportId: string): Promise<BudgetAlert[]> {
  const r = await api.get<BudgetAlert[]>(`/budgets/check/${reportId}`);
  return r.data;
}

// ── Extras: tags / RI / export / compare / tracker / webhooks / aws ───────────
import type { TagCost, RICoverageResult, WebhookConfig, CompareResult } from "../types";

export async function getTagAnalysis(reportId: string): Promise<TagCost[]> {
  const r = await api.get<TagCost[]>(`/analysis/${reportId}/tags`);
  return r.data;
}

export async function getRICoverage(reportId: string): Promise<RICoverageResult> {
  const r = await api.get<RICoverageResult>(`/analysis/${reportId}/ri-coverage`);
  return r.data;
}

export async function exportCsv(reportId: string): Promise<void> {
  const url = `${API_BASE}/analysis/${reportId}/export/csv`;
  const a = document.createElement("a");
  a.href = url;
  a.download = "costs.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function compareReports(ids: string[]): Promise<CompareResult> {
  const r = await api.get<CompareResult>("/compare", { params: { ids: ids.join(",") } });
  return r.data;
}

export async function getRecStatuses(reportId: string): Promise<Record<string, string>> {
  const r = await api.get<Record<string, string>>(`/rec-tracker/${reportId}`);
  return r.data;
}

export async function setRecStatus(reportId: string, recId: string, status: string): Promise<void> {
  await api.post(`/rec-tracker/${reportId}/${recId}`, { status });
}

export async function getWebhookConfig(): Promise<WebhookConfig> {
  const r = await api.get<WebhookConfig>("/webhooks");
  return r.data;
}

export async function saveWebhookConfig(config: WebhookConfig): Promise<WebhookConfig> {
  const r = await api.post<WebhookConfig>("/webhooks", config);
  return r.data;
}

export async function fetchAwsCosts(payload: {
  access_key: string; secret_key: string; region: string; days: number;
}): Promise<{ report_id: string; message: string }> {
  const r = await api.post<{ report_id: string; message: string }>("/aws/fetch", payload);
  return r.data;
}
