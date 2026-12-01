import React, { useEffect, useState } from 'react';
import { Database, Globe, Play, ShieldCheck, Table as TableIcon } from 'lucide-react';
import { ChartCard, StatusBadge } from '../components/ui';
import { apiGet, apiPost, formatCurrency, formatNumber } from '../services/api';

export const WarehousePage: React.FC<{ onToast: (type: 'success' | 'error' | 'info', text: string) => void }> = ({
  onToast,
}) => {
  const [meta, setMeta] = useState<any>(null);
  const [selectedTable, setSelectedTable] = useState<string>('fact_sales');
  const [preview, setPreview] = useState<any>(null);
  const [predefined, setPredefined] = useState<any[]>([]);
  const [sql, setSql] = useState<string>('');
  const [queryResult, setQueryResult] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const [tradeBenchmarks, setTradeBenchmarks] = useState<any>(null);
  const [tab, setTab] = useState<'explorer' | 'sql' | 'trade'>('explorer');

  useEffect(() => {
    apiGet<any>('/warehouse/tables').then(setMeta);
    apiGet<any>('/warehouse/predefined-queries').then((res) => {
      setPredefined(res.queries || []);
      if (res.queries?.[0]) setSql(res.queries[0].sql);
    });
    apiGet<any>('/warehouse/trade-benchmarks').then(setTradeBenchmarks);
  }, []);

  useEffect(() => {
    if (!selectedTable) return;
    apiGet<any>('/warehouse/table-records', { table_name: selectedTable, limit: 15 }).then(setPreview);
  }, [selectedTable]);

  const runSql = async (queryText?: string) => {
    const q = queryText ?? sql;
    setRunning(true);
    try {
      const res = await apiPost<any>('/warehouse/query', { sql: q, limit: 100 });
      setQueryResult(res);
      onToast('success', `Query returned ${res.row_count} rows.`);
    } catch (err: any) {
      onToast('error', err.message || 'SQL execution blocked or failed.');
    } finally {
      setRunning(false);
    }
  };

  const activeMeta = meta?.tables?.find((t: any) => t.table_name === selectedTable);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div>
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-teal-600" />
            <span className="text-sm font-semibold">Star Schema Data Warehouse Explorer</span>
            <StatusBadge label={meta?.engine?.toUpperCase() || 'DW'} tone="blue" />
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {meta?.schema_pattern} • Last refreshed:{' '}
            {meta?.last_refreshed_at ? new Date(meta.last_refreshed_at).toLocaleString() : 'N/A'}
          </p>
        </div>
        <div className="flex gap-1.5">
          {[
            { id: 'explorer', label: 'Schema & Tables', icon: <TableIcon className="h-3.5 w-3.5" /> },
            { id: 'sql', label: 'Analytical SQL Console', icon: <Play className="h-3.5 w-3.5" /> },
            { id: 'trade', label: 'UN Comtrade Benchmarks', icon: <Globe className="h-3.5 w-3.5" /> },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === t.id
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'explorer' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <ChartCard title="Warehouse Tables" subtitle="6 Dimensions (incl. SCD Type 2) + 4 Facts + Benchmarks">
            <div className="space-y-1.5">
              {(meta?.tables || []).map((t: any) => (
                <button
                  key={t.table_name}
                  onClick={() => setSelectedTable(t.table_name)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs transition-colors ${
                    selectedTable === t.table_name
                      ? 'bg-teal-50 text-teal-900 ring-1 ring-teal-500/30 dark:bg-teal-950/60 dark:text-teal-200'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div>
                    <div className="font-mono font-semibold">{t.table_name}</div>
                    <div className="text-[11px] text-slate-500">{t.table_type}</div>
                  </div>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] dark:bg-slate-800">
                    {formatNumber(t.record_count)}
                  </span>
                </button>
              ))}
            </div>
          </ChartCard>

          <div className="lg:col-span-2 space-y-5">
            {activeMeta && (
              <ChartCard title={`Structure: ${activeMeta.table_name}`} subtitle={activeMeta.description} badge={activeMeta.table_type}>
                <div className="flex flex-wrap gap-2 mb-3">
                  {activeMeta.columns.map((c: any) => (
                    <span
                      key={c.name}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-800"
                    >
                      {c.name} <span className="text-slate-400">({c.type})</span>
                    </span>
                  ))}
                </div>
                {activeMeta.foreign_keys?.length > 0 && (
                  <div className="text-xs text-slate-500">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Foreign Keys: </span>
                    {activeMeta.foreign_keys.map((fk: any) => `${fk.column} → ${fk.references}`).join(' · ')}
                  </div>
                )}
              </ChartCard>
            )}

            <ChartCard title={`Sample Records: ${selectedTable}`} subtitle="First 15 rows from Data Warehouse">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                    <tr>
                      {(preview?.columns || []).map((c: string) => (
                        <th key={c} className="py-2 pr-3 font-mono text-[11px] whitespace-nowrap">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {(preview?.rows || []).map((row: any, i: number) => (
                      <tr key={i}>
                        {(preview?.columns || []).map((c: string) => (
                          <td key={c} className="py-2 pr-3 whitespace-nowrap max-w-[200px] truncate tabular-nums">
                            {row[c] === null || row[c] === undefined ? '—' : String(row[c])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ChartCard>
          </div>
        </div>
      )}

      {tab === 'sql' && (
        <div className="space-y-5">
          <ChartCard
            title="Read-Only Analytical SQL Console"
            subtitle="Strictly restricted to SELECT / WITH analytical queries; DDL/DML statements are blocked"
            badge="Read-Only"
            action={
              <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-4 w-4" /> Protected
              </span>
            }
          >
            <div className="mb-3 flex flex-wrap gap-1.5">
              {predefined.map((q) => (
                <button
                  key={q.id}
                  onClick={() => {
                    setSql(q.sql);
                    runSql(q.sql);
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {q.title}
                </button>
              ))}
            </div>
            <textarea
              rows={7}
              value={sql}
              onChange={(e) => setSql(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-emerald-300 focus:border-teal-500 focus:outline-none dark:border-slate-700"
            />
            <div className="mt-3 flex items-center justify-between">
              <span className="text-xs text-slate-500">Max 100 rows returned per execution.</span>
              <button
                disabled={running}
                onClick={() => runSql()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                {running ? 'Running...' : 'Execute Query'}
              </button>
            </div>
          </ChartCard>

          {queryResult && (
            <ChartCard title="Query Results" subtitle={`${queryResult.row_count} rows returned`}>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                    <tr>
                      {queryResult.columns.map((c: string) => (
                        <th key={c} className="py-2 pr-3 font-mono text-[11px] whitespace-nowrap">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {queryResult.rows.map((r: any, idx: number) => (
                      <tr key={idx}>
                        {queryResult.columns.map((c: string) => (
                          <td key={c} className="py-2 pr-3 whitespace-nowrap tabular-nums">
                            {r[c] === null || r[c] === undefined ? '—' : String(r[c])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ChartCard>
          )}
        </div>
      )}

      {tab === 'trade' && (
        <ChartCard
          title="UN Comtrade Global Textile & Apparel Trade Benchmarks (2023)"
          subtitle={tradeBenchmarks?.source}
          badge="Real Public Dataset"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Year</th>
                  <th className="py-2 pr-3">Reporter</th>
                  <th className="py-2 pr-3">Partner</th>
                  <th className="py-2 pr-3">Flow</th>
                  <th className="py-2 pr-3">HS</th>
                  <th className="py-2 pr-3">Commodity</th>
                  <th className="py-2 text-right">Trade Value (USD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {(tradeBenchmarks?.items || []).map((r: any, idx: number) => (
                  <tr key={idx}>
                    <td className="py-2 pr-3 tabular-nums">{r.period_year}</td>
                    <td className="py-2 pr-3 font-medium">{r.reporter}</td>
                    <td className="py-2 pr-3">{r.partner}</td>
                    <td className="py-2 pr-3">
                      <StatusBadge label={r.flow} tone={r.flow === 'Export' ? 'emerald' : 'blue'} />
                    </td>
                    <td className="py-2 pr-3 font-mono">{r.hs_code}</td>
                    <td className="py-2 pr-3">{r.commodity}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">{formatCurrency(r.trade_value_usd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ChartCard>
      )}
    </div>
  );
};
