import React, { useEffect, useState } from 'react';
import { Clock, Database, Download, Globe, History, Key, Link2, Network, Play, Search, ShieldCheck, Table as TableIcon } from 'lucide-react';
import { ChartCard, StatusBadge } from '../components/ui';
import { StarSchemaDiagram } from '../components/StarSchemaDiagram';
import { apiGet, apiPost, formatCurrency, formatNumber } from '../services/api';

interface QueryHistoryEntry {
  sql: string;
  rowCount: number;
  ms: number;
  timestamp: string;
}

export const WarehousePage: React.FC<{ onToast: (type: 'success' | 'error' | 'info', text: string) => void }> = ({
  onToast,
}) => {
  const [meta, setMeta] = useState<any>(null);
  const [selectedTable, setSelectedTable] = useState<string>('fact_sales');
  const [schemaSearch, setSchemaSearch] = useState('');
  const [preview, setPreview] = useState<any>(null);
  const [predefined, setPredefined] = useState<any[]>([]);
  const [sql, setSql] = useState<string>('');
  const [queryResult, setQueryResult] = useState<any>(null);
  const [queryHistory, setQueryHistory] = useState<QueryHistoryEntry[]>([]);
  const [running, setRunning] = useState(false);
  const [tradeBenchmarks, setTradeBenchmarks] = useState<any>(null);
  const [tab, setTab] = useState<'explorer' | 'diagram' | 'sql' | 'trade'>('explorer');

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
      setQueryHistory((prev) => [
        { sql: q, rowCount: res.row_count, ms: res.execution_time_ms || 0, timestamp: new Date().toLocaleTimeString() },
        ...prev.slice(0, 9),
      ]);
      onToast('success', `Returned ${res.row_count} rows in ${res.execution_time_ms ?? 0} ms.`);
    } catch (err: any) {
      onToast('error', err.message || 'SQL execution blocked or failed.');
    } finally {
      setRunning(false);
    }
  };

  const downloadQueryCsv = () => {
    if (!queryResult?.rows?.length) return;
    const cols: string[] = queryResult.columns;
    const lines = [
      cols.join(','),
      ...queryResult.rows.map((r: any) => cols.map((c) => JSON.stringify(r[c] ?? '')).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'loomsight_sql_result.csv';
    a.click();
  };

  const filteredTables = (meta?.tables || []).filter(
    (t: any) =>
      !schemaSearch ||
      t.table_name.toLowerCase().includes(schemaSearch.toLowerCase()) ||
      t.columns?.some((c: any) => c.name.toLowerCase().includes(schemaSearch.toLowerCase()))
  );

  const activeMeta = meta?.tables?.find((t: any) => t.table_name === selectedTable);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900">
        <div>
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-teal-600" />
            <span className="text-sm font-semibold">Star Schema Data Warehouse Explorer</span>
            <StatusBadge label={meta?.engine?.toUpperCase() || 'DW'} tone="blue" />
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {meta?.schema_pattern} · Last refreshed:{' '}
            {meta?.last_refreshed_at ? new Date(meta.last_refreshed_at).toLocaleString() : 'Never'}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'explorer', label: 'Schema Explorer', icon: <TableIcon className="h-3.5 w-3.5" /> },
            { id: 'diagram', label: 'Visual Star Schema', icon: <Network className="h-3.5 w-3.5" /> },
            { id: 'sql', label: 'Analytical SQL Console', icon: <Play className="h-3.5 w-3.5" /> },
            { id: 'trade', label: 'UN Comtrade Benchmarks', icon: <Globe className="h-3.5 w-3.5" /> },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === t.id
                  ? 'bg-slate-900 text-white dark:bg-teal-600'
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
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <ChartCard
            title="Warehouse Tables"
            subtitle="Search tables or columns"
            action={
              <div className="relative w-36">
                <Search className="pointer-events-none absolute left-2 top-2 h-3 w-3 text-slate-400" />
                <input
                  value={schemaSearch}
                  onChange={(e) => setSchemaSearch(e.target.value)}
                  placeholder="Filter..."
                  className="w-full rounded border border-slate-200 bg-slate-50 pl-6 pr-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            }
          >
            <div className="space-y-1">
              {filteredTables.map((t: any) => (
                <button
                  key={t.table_name}
                  onClick={() => setSelectedTable(t.table_name)}
                  className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition-colors ${
                    selectedTable === t.table_name
                      ? 'bg-teal-50 text-teal-900 border border-teal-200 dark:bg-teal-950/60 dark:text-teal-200 dark:border-teal-800'
                      : 'border border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div>
                    <div className="font-mono font-semibold">{t.table_name}</div>
                    <div className="text-[10px] text-slate-500">{t.table_type}</div>
                  </div>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold dark:bg-slate-800">
                    {formatNumber(t.record_count)}
                  </span>
                </button>
              ))}
            </div>
          </ChartCard>

          <div className="lg:col-span-2 space-y-4">
            {activeMeta && (
              <ChartCard title={`Schema: ${activeMeta.table_name}`} subtitle={activeMeta.description} badge={activeMeta.table_type}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-slate-800">
                      <tr>
                        <th className="py-1.5 pr-3">Column</th>
                        <th className="py-1.5 pr-3">Data Type</th>
                        <th className="py-1.5 pr-3">Constraint</th>
                        <th className="py-1.5">Nullable</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {activeMeta.columns.map((c: any) => {
                        const fk = activeMeta.foreign_keys?.find((f: any) => f.column === c.name);
                        return (
                          <tr key={c.name}>
                            <td className="py-1.5 pr-3 font-mono font-medium">{c.name}</td>
                            <td className="py-1.5 pr-3 font-mono text-[11px] text-slate-500">{c.type}</td>
                            <td className="py-1.5 pr-3">
                              {c.is_pk && (
                                <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300">
                                  <Key className="h-2.5 w-2.5" /> PK
                                </span>
                              )}
                              {fk && (
                                <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300">
                                  <Link2 className="h-2.5 w-2.5" /> FK → {fk.references}
                                </span>
                              )}
                            </td>
                            <td className="py-1.5 text-[11px] text-slate-500">{c.nullable ? 'NULL' : 'NOT NULL'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </ChartCard>
            )}

            <ChartCard title={`Sample Records: ${selectedTable}`} subtitle="Live preview (first 15 rows) directly from Data Warehouse">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                    <tr>
                      {(preview?.columns || []).map((c: string) => (
                        <th key={c} className="py-2 pr-3 font-mono text-[11px] whitespace-nowrap">{c}</th>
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

      {tab === 'diagram' && (
        <StarSchemaDiagram
          tables={meta?.tables || []}
          onInspectTable={(tableName) => {
            setSelectedTable(tableName);
            setTab('explorer');
          }}
        />
      )}

      {tab === 'sql' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
          <div className="lg:col-span-3 space-y-4">
            <ChartCard
              title="Read-Only Analytical SQL Console"
              subtitle="Connected directly to PostgreSQL Star Schema (loomsight_dw) · DDL/DML blocked"
              action={
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="h-4 w-4" /> Read-Only Guard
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
                    className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-teal-600 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {q.title}
                  </button>
                ))}
              </div>
              <textarea
                rows={8}
                value={sql}
                onChange={(e) => setSql(e.target.value)}
                spellCheck={false}
                className="w-full rounded-md border border-slate-700 bg-[#0B1120] p-3.5 font-mono text-xs leading-relaxed text-teal-300 focus:border-teal-500 focus:outline-none"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">
                  {queryResult ? `Last run: ${queryResult.row_count} rows in ${queryResult.execution_time_ms ?? 0} ms` : 'Max 100 rows per execution'}
                </span>
                <div className="flex gap-2">
                  {queryResult?.rows?.length > 0 && (
                    <button
                      onClick={downloadQueryCsv}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                    >
                      <Download className="h-3.5 w-3.5" /> Export CSV
                    </button>
                  )}
                  <button
                    disabled={running}
                    onClick={() => runSql()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-teal-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {running ? 'Executing...' : 'Run Query'}
                  </button>
                </div>
              </div>
            </ChartCard>

            {queryResult && (
              <ChartCard
                title="Query Output"
                subtitle={`${queryResult.row_count} rows · Execution time: ${queryResult.execution_time_ms ?? 0} ms`}
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                      <tr>
                        {queryResult.columns.map((c: string) => (
                          <th key={c} className="py-2 pr-3 font-mono text-[11px] whitespace-nowrap">{c}</th>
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

          <ChartCard title="Query History" subtitle="Recent executions" action={<History className="h-3.5 w-3.5 text-slate-400" />}>
            {queryHistory.length === 0 ? (
              <p className="text-xs text-slate-500">Execute a query to record history.</p>
            ) : (
              <div className="space-y-2">
                {queryHistory.map((h, i) => (
                  <button
                    key={i}
                    onClick={() => setSql(h.sql)}
                    className="w-full rounded-md border border-slate-200 p-2.5 text-left hover:border-teal-500 dark:border-slate-800"
                  >
                    <div className="font-mono text-[10px] text-slate-700 dark:text-slate-300 line-clamp-2">{h.sql}</div>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500">
                      <span>{h.rowCount} rows</span>
                      <span className="inline-flex items-center gap-0.5"><Clock className="h-2.5 w-2.5" /> {h.ms}ms</span>
                      <span>{h.timestamp}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </ChartCard>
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
