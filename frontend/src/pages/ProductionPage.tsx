import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, DollarSign, Factory, Gauge, Search } from 'lucide-react';
import { ChartCard, KpiCard, StatusBadge } from '../components/ui';
import { AnimatedChartBox } from '../components/AnimatedChartBox';
import { apiGet, formatCurrency, formatNumber } from '../services/api';
import type { GlobalFilters } from '../types';

export const ProductionPage: React.FC<{ filters: GlobalFilters; globalSearch: string }> = ({
  filters,
  globalSearch,
}) => {
  const [data, setData] = useState<any>(null);
  const [records, setRecords] = useState<any>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const effectiveSearch = search || globalSearch;

  useEffect(() => {
    setLoading(true);
    apiGet<any>('/production/analytics', {
      start_date: filters.startDate,
      end_date: filters.endDate,
      factory_id: filters.factoryId || undefined,
      department_id: filters.departmentId || undefined,
      category: filters.category || undefined,
    })
      .then(setData)
      .finally(() => setLoading(false));
  }, [filters]);

  useEffect(() => {
    apiGet<any>('/production/records', {
      page,
      page_size: 12,
      search: effectiveSearch || undefined,
      factory_id: filters.factoryId || undefined,
      department_id: filters.departmentId || undefined,
    }).then(setRecords);
  }, [page, effectiveSearch, filters.factoryId, filters.departmentId]);

  const k = data?.kpis;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard loading={loading} title="Actual Produced" value={k ? `${formatNumber(k.produced_quantity)} u` : '0'} subtitle={k ? `Target: ${formatNumber(k.planned_quantity)} u` : ''} icon={<Factory className="h-4 w-4" />} accent="teal" />
        <KpiCard loading={loading} title="Production Efficiency" value={k ? `${k.production_efficiency.toFixed(1)}%` : '0%'} subtitle="Produced / Planned × 100" icon={<Gauge className="h-4 w-4" />} accent="emerald" />
        <KpiCard loading={loading} title="Rejected Units" value={k ? `${formatNumber(k.rejected_quantity)} u` : '0'} subtitle={k ? `Rejection rate: ${k.rejection_rate.toFixed(2)}%` : ''} icon={<AlertTriangle className="h-4 w-4" />} accent="rose" />
        <KpiCard loading={loading} title="Production Cost" value={k ? formatCurrency(k.production_cost) : '$0'} subtitle={k ? `${k.total_runs} production runs` : ''} icon={<DollarSign className="h-4 w-4" />} accent="blue" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard title="Planned vs Actual Production Trend" subtitle="Monthly manufacturing output and efficiency %">
          <AnimatedChartBox hasData={Boolean(data?.monthly_trend?.length)} heightClass="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data?.monthly_trend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} unit="%" domain={[70, 115]} />
                <Tooltip />
                <Legend />
                <Bar isAnimationActive animationDuration={850} yAxisId="left" dataKey="planned" name="Planned" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                <Bar isAnimationActive animationDuration={950} yAxisId="left" dataKey="produced" name="Produced" fill="#0D9488" radius={[4, 4, 0, 0]} />
                <Line isAnimationActive animationDuration={1100} yAxisId="right" type="monotone" dataKey="efficiency" name="Efficiency %" stroke="#2563EB" strokeWidth={2.5} />
              </ComposedChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>

        <ChartCard title="Fabric Defect & Rejection Analysis" subtitle="Rejected units grouped by quality control defect class">
          <AnimatedChartBox hasData={Boolean(data?.by_defect?.length)} heightClass="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.by_defect || []} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="defect_type" width={120} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar isAnimationActive animationDuration={900} dataKey="rejected" name="Rejected Units" fill="#E11D48" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>
      </div>

      <ChartCard title="Factory & Department Output Comparison" subtitle="Units produced by factory location">
        <AnimatedChartBox hasData={Boolean(data?.by_factory?.length)} heightClass="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data?.by_factory || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="factory" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Bar isAnimationActive animationDuration={850} dataKey="planned" name="Planned" fill="#CBD5E1" radius={[4, 4, 0, 0]} />
              <Bar isAnimationActive animationDuration={1000} dataKey="produced" name="Produced" fill="#059669" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </AnimatedChartBox>
      </ChartCard>

      <ChartCard
        title="Production Records Ledger"
        subtitle="Paginated shift/run records from fact_production"
        action={
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search product, dept, defect..."
              className="rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2.5 pr-3">Date</th>
                <th className="py-2.5 pr-3">Product</th>
                <th className="py-2.5 pr-3">Department</th>
                <th className="py-2.5 pr-3">Factory</th>
                <th className="py-2.5 pr-3 text-right">Planned</th>
                <th className="py-2.5 pr-3 text-right">Produced</th>
                <th className="py-2.5 pr-3 text-right">Rejected</th>
                <th className="py-2.5 pr-3 text-right">Eff %</th>
                <th className="py-2.5 pr-3">Defect</th>
                <th className="py-2.5">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {(records?.items || []).map((r: any) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-3 tabular-nums">{r.date}</td>
                  <td className="py-2.5 pr-3 font-medium">{r.product}</td>
                  <td className="py-2.5 pr-3">{r.department}</td>
                  <td className="py-2.5 pr-3 text-slate-500">{r.factory}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{formatNumber(r.planned)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums font-medium">{formatNumber(r.produced)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-rose-600">{formatNumber(r.rejected)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{r.efficiency.toFixed(1)}%</td>
                  <td className="py-2.5 pr-3">{r.defect_type}</td>
                  <td className="py-2.5">
                    <StatusBadge
                      label={r.data_source === 'UCI_GARMENT_OPERATIONS' ? 'UCI Public' : 'Demo ERP'}
                      tone={r.data_source === 'UCI_GARMENT_OPERATIONS' ? 'emerald' : 'slate'}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing page {records?.page || 1} of {Math.max(1, Math.ceil((records?.total || 0) / 12))} ({records?.total || 0} records)
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40 dark:border-slate-700"
            >
              Previous
            </button>
            <button
              disabled={page * 12 >= (records?.total || 0)}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40 dark:border-slate-700"
            >
              Next
            </button>
          </div>
        </div>
      </ChartCard>
    </div>
  );
};
