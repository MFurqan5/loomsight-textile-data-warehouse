import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Database,
  GitBranch,
  Play,
  RefreshCw,
  Server,
  Sliders,
} from 'lucide-react';
import { ChartCard, KpiCard, StatusBadge } from '../components/ui';
import { apiGet, apiPost, formatNumber } from '../services/api';

const STAGES = [
  { id: 'OLTP', label: 'Operational DB', desc: '14 Normalized 3NF Tables', icon: <Server className="h-4 w-4" /> },
  { id: 'EXTRACT', label: 'Extract', desc: 'Incremental / Full Read', icon: <Database className="h-4 w-4" /> },
  { id: 'TRANSFORM', label: 'Transform', desc: 'Pandas Clean & Validate', icon: <Sliders className="h-4 w-4" /> },
  { id: 'LOAD', label: 'Load', desc: 'SCD2 Dims → Fact Keys', icon: <GitBranch className="h-4 w-4" /> },
  { id: 'DW', label: 'Data Warehouse', desc: 'Star Schema OLAP', icon: <CheckCircle2 className="h-4 w-4" /> },
];

export const EtlPage: React.FC<{
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
  onEtlComplete: () => void;
}> = ({ onToast, onEtlComplete }) => {
  const [status, setStatus] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [errors, setErrors] = useState<any[]>([]);
  const [runningMode, setRunningMode] = useState<string | null>(null);
  const [activeStageIdx, setActiveStageIdx] = useState<number>(4);

  const loadAll = async () => {
    const [st, hist, errs] = await Promise.all([
      apiGet<any>('/etl/status'),
      apiGet<any>('/etl/history'),
      apiGet<any>('/etl/errors'),
    ]);
    setStatus(st);
    setHistory(hist.items || []);
    setErrors(errs.items || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const triggerRun = async (mode: 'FULL' | 'INCREMENTAL') => {
    setRunningMode(mode);
    setActiveStageIdx(1);
    const timer1 = setTimeout(() => setActiveStageIdx(2), 250);
    const timer2 = setTimeout(() => setActiveStageIdx(3), 500);
    try {
      const res = await apiPost<any>('/etl/run', { mode });
      setActiveStageIdx(4);
      onToast(
        'success',
        `${mode} ETL Run #${res.run_id} succeeded in ${res.duration_seconds}s (${res.records_loaded} loaded, ${res.records_rejected} rejected).`
      );
      await loadAll();
      onEtlComplete();
    } catch (err: any) {
      onToast('error', err.message || 'ETL pipeline failed.');
    } finally {
      clearTimeout(timer1);
      clearTimeout(timer2);
      setRunningMode(null);
    }
  };

  const last = status?.last_run;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Pipeline Status"
          value={runningMode ? `Running (${runningMode})` : status?.pipeline_status || 'IDLE'}
          subtitle={last ? `Last run #${last.run_id} (${last.mode})` : 'No runs yet'}
          icon={<GitBranch className="h-4 w-4" />}
          accent="emerald"
        />
        <KpiCard
          title="Records Loaded (Last)"
          value={last ? formatNumber(last.records_loaded) : '0'}
          subtitle={last ? `Extracted: ${formatNumber(last.records_extracted)}` : ''}
          icon={<Database className="h-4 w-4" />}
          accent="teal"
        />
        <KpiCard
          title="Rejected Records"
          value={last ? formatNumber(last.records_rejected) : '0'}
          subtitle="Captured safely in error log"
          icon={<AlertCircle className="h-4 w-4" />}
          accent="rose"
        />
        <KpiCard
          title="Last Duration"
          value={last ? `${last.duration_seconds.toFixed(2)}s` : '0.00s'}
          subtitle={`${status?.cumulative?.total_runs || 0} total executions`}
          icon={<Clock className="h-4 w-4" />}
          accent="blue"
        />
      </div>

      {/* Visual Pipeline Flow */}
      <ChartCard
        title="LoomSight ETL Orchestration Pipeline"
        subtitle="Real Python Extract → Transform → Load execution with SCD Type 2 and transactional rollback"
        action={
          <div className="flex flex-wrap gap-2">
            <button
              disabled={!!runningMode}
              onClick={() => triggerRun('INCREMENTAL')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {runningMode === 'INCREMENTAL' ? 'Running Incremental...' : 'Run Incremental ETL'}
            </button>
            <button
              disabled={!!runningMode}
              onClick={() => triggerRun('FULL')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${runningMode === 'FULL' ? 'animate-spin' : ''}`} />
              {runningMode === 'FULL' ? 'Running Full Rebuild...' : 'Run Full ETL'}
            </button>
          </div>
        }
      >
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 py-2">
          {STAGES.map((st, i) => {
            const active = i <= activeStageIdx;
            const current = runningMode && i === activeStageIdx;
            return (
              <React.Fragment key={st.id}>
                <div
                  className={`flex-1 rounded-xl border p-3.5 transition-all ${
                    current
                      ? 'border-teal-500 bg-teal-50 ring-2 ring-teal-500/20 dark:bg-teal-950/60'
                      : active
                      ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/30'
                      : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                    <span className="text-teal-600 dark:text-teal-400">{st.icon}</span>
                    {st.label}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">{st.desc}</div>
                </div>
                {i < STAGES.length - 1 && (
                  <ArrowRight className="hidden md:block h-4 w-4 shrink-0 text-slate-400" />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </ChartCard>

      {/* Execution History */}
      <ChartCard title="ETL Execution History" subtitle="Persisted audit trail in etl_runs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-3">Run ID</th>
                <th className="py-2 pr-3">Mode</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Started</th>
                <th className="py-2 pr-3 text-right">Extracted</th>
                <th className="py-2 pr-3 text-right">Transformed</th>
                <th className="py-2 pr-3 text-right">Loaded</th>
                <th className="py-2 pr-3 text-right">Rejected</th>
                <th className="py-2 text-right">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {history.map((r) => (
                <tr key={r.run_id}>
                  <td className="py-2.5 pr-3 font-mono">#{r.run_id}</td>
                  <td className="py-2.5 pr-3 font-medium">{r.mode}</td>
                  <td className="py-2.5 pr-3">
                    <StatusBadge label={r.status} tone={r.status === 'SUCCESS' ? 'emerald' : r.status === 'RUNNING' ? 'blue' : 'rose'} />
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums text-slate-500">{new Date(r.started_at).toLocaleString()}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{formatNumber(r.records_extracted)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{formatNumber(r.records_transformed)}</td>
                  <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">{formatNumber(r.records_loaded)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-rose-600">{formatNumber(r.records_rejected)}</td>
                  <td className="py-2.5 text-right tabular-nums">{r.duration_seconds.toFixed(2)}s</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>

      {/* Error Logs */}
      <ChartCard title="ETL Rejected Records & Error Logs" subtitle="Records rejected during validation are logged rather than silently discarded">
        {errors.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">
            Zero validation errors recorded — all operational rows passed schema and business rule checks.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Run</th>
                  <th className="py-2 pr-3">Stage</th>
                  <th className="py-2 pr-3">Source Table</th>
                  <th className="py-2 pr-3">Record ID</th>
                  <th className="py-2">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {errors.map((e) => (
                  <tr key={e.error_id}>
                    <td className="py-2 pr-3 font-mono">#{e.run_id}</td>
                    <td className="py-2 pr-3">{e.stage}</td>
                    <td className="py-2 pr-3 font-mono">{e.source_table}</td>
                    <td className="py-2 pr-3 font-mono">{e.source_record_id || '—'}</td>
                    <td className="py-2 text-rose-600">{e.error_reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ChartCard>
    </div>
  );
};
