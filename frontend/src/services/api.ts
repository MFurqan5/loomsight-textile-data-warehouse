const API_BASE = (import.meta.env.VITE_API_BASE_URL as string) || '/api';

export function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      qs.set(k, String(v));
    }
  });
  const s = qs.toString();
  return s ? `?${s}` : '';
}

async function parseError(res: Response, fallback: string): Promise<string> {
  try {
    const err = await res.json();
    if (err?.detail) return typeof err.detail === 'string' ? err.detail : JSON.stringify(err.detail);
  } catch {
    // ignore
  }
  return fallback;
}

export async function apiGet<T>(path: string, params?: Record<string, string | number | boolean | undefined | null>): Promise<T> {
  const url = `${API_BASE}${path}${params ? buildQuery(params) : ''}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(await parseError(res, `Request failed (${res.status})`));
  return res.json() as Promise<T>;
}

export async function apiPost<T>(path: string, body?: unknown, params?: Record<string, string | number | boolean | undefined>): Promise<T> {
  const url = `${API_BASE}${path}${params ? buildQuery(params) : ''}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(await parseError(res, `Request failed (${res.status})`));
  return res.json() as Promise<T>;
}

export async function apiPut<T>(path: string, body: unknown, params?: Record<string, string | number | boolean | undefined>): Promise<T> {
  const url = `${API_BASE}${path}${params ? buildQuery(params) : ''}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseError(res, `Update failed (${res.status})`));
  return res.json() as Promise<T>;
}

export async function apiDelete<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(await parseError(res, `Delete failed (${res.status})`));
  return res.json() as Promise<T>;
}

export async function apiUploadCsv<T>(datasetType: string, file: File): Promise<T> {
  const form = new FormData();
  form.append('dataset_type', datasetType);
  form.append('file', file);
  const res = await fetch(`${API_BASE}/sources/import-csv`, { method: 'POST', body: form });
  if (!res.ok) throw new Error(await parseError(res, `CSV upload failed (${res.status})`));
  return res.json() as Promise<T>;
}

export async function apiImportEntity<T>(entity: string, file: File): Promise<T> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${API_BASE}/manage/import/${entity}`, { method: 'POST', body: form });
  if (!res.ok) throw new Error(await parseError(res, `Import failed (${res.status})`));
  return res.json() as Promise<T>;
}

export function manageExportUrl(entity: string, format: 'csv' | 'xlsx'): string {
  return `${API_BASE}/manage/export/${entity}?format=${format}`;
}

export function reportExportUrl(
  reportType: string,
  format: 'csv' | 'xlsx',
  params?: Record<string, string | number | undefined | null>
): string {
  return `${API_BASE}/reports/${reportType}${buildQuery({ ...(params || {}), export: format })}`;
}

export function formatCurrency(n: number | null | undefined): string {
  const v = Number(n ?? 0);
  if (!Number.isFinite(v)) return '$0.00';
  if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (Math.abs(v) >= 1_000) return `$${(v / 1_000).toFixed(1)}K`;
  return `$${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatNumber(n: number | null | undefined): string {
  const v = Number(n ?? 0);
  if (!Number.isFinite(v)) return '0';
  return v.toLocaleString(undefined, { maximumFractionDigits: 1 });
}
