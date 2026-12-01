import React, { useEffect, useState } from 'react';
import { CheckCircle2, Database, FileUp, HardDrive, ShieldCheck, Wifi } from 'lucide-react';
import { ChartCard, StatusBadge } from '../components/ui';
import { apiGet, apiPost, apiUploadCsv, formatNumber } from '../services/api';

export const SourcesPage: React.FC<{ onToast: (type: 'success' | 'error' | 'info', text: string) => void }> = ({
  onToast,
}) => {
  const [data, setData] = useState<any>(null);
  const [connResult, setConnResult] = useState<any>(null);
  const [validationResult, setValidationResult] = useState<any>(null);
  const [datasetType, setDatasetType] = useState('products');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<any>(null);

  const loadSources = () => apiGet<any>('/sources').then(setData);

  useEffect(() => {
    loadSources();
  }, []);

  const handleTestConn = async () => {
    try {
      const res = await apiPost<any>('/sources/test');
      setConnResult(res);
      onToast('success', `Connectivity check: ${res.overall_status} (OLTP: ${res.oltp.dialect}, DW: ${res.warehouse.dialect})`);
    } catch (err: any) {
      onToast('error', err.message || 'Connectivity test failed');
    }
  };

  const handleValidate = async () => {
    try {
      const res = await apiPost<any>('/sources/validate');
      setValidationResult(res);
      onToast(res.passed_all ? 'success' : 'error', res.passed_all ? 'All operational data quality rules passed.' : 'Validation found constraint violations.');
    } catch (err: any) {
      onToast('error', err.message || 'Validation failed');
    }
  };

  const handleCsvUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      onToast('error', 'Please select a .csv file first.');
      return;
    }
    setUploading(true);
    try {
      const res = await apiUploadCsv<any>(datasetType, file);
      setUploadResult(res);
      onToast('success', `Imported ${res.inserted} rows into ${res.dataset_type} (${res.skipped_duplicates} duplicates skipped).`);
      loadSources();
    } catch (err: any) {
      onToast('error', err.message || 'CSV import failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div>
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-teal-600" />
            <span className="text-sm font-semibold">Operational & Public Data Sources Registry</span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Credentials are never exposed to the frontend. Original public datasets are preserved untouched in <code>data/raw/</code>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleTestConn}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            <Wifi className="h-3.5 w-3.5" /> Test Connectivity
          </button>
          <button
            onClick={handleValidate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <ShieldCheck className="h-3.5 w-3.5" /> Run Data Validation
          </button>
        </div>
      </div>

      {connResult && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs dark:border-emerald-900 dark:bg-emerald-950/40">
            <div className="flex items-center gap-2 font-semibold text-emerald-900 dark:text-emerald-200">
              <Database className="h-4 w-4" /> Operational Database (OLTP)
            </div>
            <div className="mt-1 text-emerald-700 dark:text-emerald-300">
              Status: {connResult.oltp.connected ? 'Connected' : 'Disconnected'} · Engine: {connResult.oltp.dialect}
            </div>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs dark:border-blue-900 dark:bg-blue-950/40">
            <div className="flex items-center gap-2 font-semibold text-blue-900 dark:text-blue-200">
              <Database className="h-4 w-4" /> Data Warehouse (Star Schema)
            </div>
            <div className="mt-1 text-blue-700 dark:text-blue-300">
              Status: {connResult.warehouse.connected ? 'Connected' : 'Disconnected'} · Engine: {connResult.warehouse.dialect}
            </div>
          </div>
        </div>
      )}

      {validationResult && (
        <ChartCard title="Operational Data Quality Check Results" subtitle="Real-time integrity audit against OLTP tables">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {validationResult.checks.map((c: any, idx: number) => (
              <div
                key={idx}
                className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs dark:border-slate-800"
              >
                <span className="flex items-center gap-2">
                  <CheckCircle2 className={`h-4 w-4 ${c.passed ? 'text-emerald-500' : 'text-rose-500'}`} />
                  {c.check}
                </span>
                <StatusBadge label={c.passed ? 'Passed' : `${c.violations} violations`} tone={c.passed ? 'emerald' : 'rose'} />
              </div>
            ))}
          </div>
        </ChartCard>
      )}

      <ChartCard title="Connected Data Sources & Lineage" subtitle="Real public datasets clearly distinguished from demonstration extensions">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2.5 pr-3">Source Name</th>
                <th className="py-2.5 pr-3">Category</th>
                <th className="py-2.5 pr-3">Type</th>
                <th className="py-2.5 pr-3">Origin</th>
                <th className="py-2.5 pr-3 text-right">Records</th>
                <th className="py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {(data?.sources || []).map((s: any) => (
                <tr key={s.id}>
                  <td className="py-2.5 pr-3 font-medium">
                    <div>{s.name}</div>
                    {s.license && <div className="text-[11px] text-slate-400">{s.license}</div>}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-500">{s.category}</td>
                  <td className="py-2.5 pr-3">{s.database_type}</td>
                  <td className="py-2.5 pr-3">
                    <StatusBadge
                      label={
                        s.data_origin === 'REAL_PUBLIC_DATASET'
                          ? 'Real Public Data'
                          : s.data_origin === 'INTEGRATED_OLTP'
                          ? 'Integrated OLTP'
                          : 'Demo Extension'
                      }
                      tone={s.data_origin === 'REAL_PUBLIC_DATASET' ? 'emerald' : s.data_origin === 'INTEGRATED_OLTP' ? 'blue' : 'slate'}
                    />
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatNumber(s.record_count || 0)}</td>
                  <td className="py-2.5">
                    <StatusBadge label={s.connection_status} tone={s.connection_status === 'Connected' || s.connection_status === 'Available' ? 'emerald' : 'amber'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>

      <ChartCard title="Validated CSV Dataset Importer" subtitle="Upload CSV files into OLTP with strict column validation and duplicate skipping">
        <form onSubmit={handleCsvUpload} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Target Dataset</label>
              <select
                value={datasetType}
                onChange={(e) => setDatasetType(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="products">Products (Textile SKUs)</option>
                <option value="customers">Customers</option>
                <option value="suppliers">Suppliers</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">CSV File</label>
              <input
                type="file"
                accept=".csv"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
          {data?.supported_csv_datasets?.[datasetType] && (
            <div className="rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
              <span className="font-semibold">Required CSV Columns: </span>
              <code className="font-mono">{data.supported_csv_datasets[datasetType].join(', ')}</code>
            </div>
          )}
          <button
            type="submit"
            disabled={uploading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
          >
            <FileUp className="h-3.5 w-3.5" />
            {uploading ? 'Validating & Importing...' : 'Upload & Import CSV'}
          </button>
        </form>
        {uploadResult && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
            Imported <strong>{uploadResult.inserted}</strong> new records · Skipped{' '}
            <strong>{uploadResult.skipped_duplicates}</strong> duplicates · Errors:{' '}
            <strong>{uploadResult.error_count}</strong>. Run Incremental ETL to sync into the Star Schema.
          </div>
        )}
      </ChartCard>
    </div>
  );
};
