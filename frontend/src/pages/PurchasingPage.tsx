import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Clock, DollarSign, Package, Search, ShoppingCart } from 'lucide-react';
import { ChartCard, KpiCard, StatusBadge } from '../components/ui';
import { AnimatedChartBox } from '../components/AnimatedChartBox';
import { apiGet, formatCurrency, formatNumber } from '../services/api';
import type { GlobalFilters } from '../types';

export const PurchasingPage: React.FC<{ filters: GlobalFilters; globalSearch: string }> = ({
  filters,
  globalSearch,
}) => {
  const [data, setData] = useState<any>(null);
  const [records, setRecords] = useState<any>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const effectiveSearch = search || globalSearch;

  useEffect(() => {
    setLoading(true);
    apiGet<any>('/purchasing/analytics', {
      start_date: filters.startDate,
      end_date: filters.endDate,
      factory_id: filters.factoryId || undefined,
    })
      .then(setData)
      .finally(() => setLoading(false));
  }, [filters.startDate, filters.endDate, filters.factoryId]);

  useEffect(() => {
    apiGet<any>('/purchasing/records', {
      page,
      page_size: 12,
      search: effectiveSearch || undefined,
      status: statusFilter || undefined,
    }).then(setRecords);
  }, [page, effectiveSearch, statusFilter]);

  const k = data?.kpis;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard loading={loading} title="Purchase Expenditure" value={k ? formatCurrency(k.total_expenditure) : '$0'} subtitle="SUM(total_purchase_cost)" icon={<DollarSign className="h-4 w-4" />} accent="teal" />
        <KpiCard loading={loading} title="Purchased Quantity" value={k ? `${formatNumber(k.total_quantity)} u` : '0'} subtitle="Raw fiber, yarn & chemicals" icon={<Package className="h-4 w-4" />} accent="blue" />
        <KpiCard loading={loading} title="Purchase Orders" value={k ? formatNumber(k.total_orders) : '0'} subtitle="Distinct POs in window" icon={<ShoppingCart className="h-4 w-4" />} accent="emerald" />
        <KpiCard loading={loading} title="Outstanding POs" value={k ? formatNumber(k.outstanding_orders) : '0'} subtitle="Draft / Ordered / In Transit" icon={<Clock className="h-4 w-4" />} accent="amber" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard title="Monthly Purchasing Expenditure" subtitle="Raw material procurement spend over time">
          <AnimatedChartBox hasData={Boolean(data?.monthly_trend?.length)} heightClass="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.monthly_trend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Area isAnimationActive animationDuration={900} type="monotone" dataKey="expenditure" name="Spend" stroke="#2563EB" fill="#2563EB" fillOpacity={0.18} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>

        <ChartCard title="Spend by Raw Material Category" subtitle="Fiber, yarn, and textile dye distribution">
          <AnimatedChartBox hasData={Boolean(data?.by_material?.length)} heightClass="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={(data?.by_material || []).slice(0, 8)} layout="vertical" margin={{ left: 15 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                <YAxis type="category" dataKey="material" width={125} tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Bar isAnimationActive animationDuration={900} dataKey="expenditure" name="Spend" fill="#0D9488" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>
      </div>

      <ChartCard title="Supplier Performance Scorecard" subtitle="Top suppliers ranked by expenditure, lead time, and quality rating">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-3">Supplier</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Region</th>
                <th className="py-2 pr-3 text-right">Lead Time</th>
                <th className="py-2 pr-3 text-right">Rating</th>
                <th className="py-2 pr-3 text-right">POs</th>
                <th className="py-2 text-right">Total Spend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {(data?.by_supplier || []).map((s: any, idx: number) => (
                <tr key={idx}>
                  <td className="py-2.5 pr-3 font-medium">{s.supplier}</td>
                  <td className="py-2.5 pr-3 text-slate-500">{s.supplier_type}</td>
                  <td className="py-2.5 pr-3">{s.region}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{s.lead_time_days}d</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums font-medium text-emerald-600">{s.rating.toFixed(1)} / 5</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{s.orders}</td>
                  <td className="py-2.5 text-right font-semibold tabular-nums">{formatCurrency(s.expenditure)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>

      <ChartCard
        title="Purchase Order Records"
        subtitle="Paginated procurement ledger from fact_purchase"
        action={
          <div className="flex flex-wrap gap-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">All Statuses</option>
              <option value="Received">Received</option>
              <option value="In Transit">In Transit</option>
              <option value="Ordered">Ordered</option>
              <option value="Draft">Draft</option>
            </select>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search PO #, supplier, material..."
                className="rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2.5 pr-3">Date</th>
                <th className="py-2.5 pr-3">PO #</th>
                <th className="py-2.5 pr-3">Supplier</th>
                <th className="py-2.5 pr-3">Raw Material</th>
                <th className="py-2.5 pr-3">Factory</th>
                <th className="py-2.5 pr-3 text-right">Qty</th>
                <th className="py-2.5 pr-3 text-right">Total Cost</th>
                <th className="py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {(records?.items || []).map((r: any) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-3 tabular-nums">{r.date}</td>
                  <td className="py-2.5 pr-3 font-mono text-[11px]">{r.po_number}</td>
                  <td className="py-2.5 pr-3 font-medium">{r.supplier}</td>
                  <td className="py-2.5 pr-3">{r.material}</td>
                  <td className="py-2.5 pr-3 text-slate-500">{r.factory}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{formatNumber(r.quantity)}</td>
                  <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">{formatCurrency(r.total_cost)}</td>
                  <td className="py-2.5">
                    <StatusBadge
                      label={r.status}
                      tone={r.status === 'Received' ? 'emerald' : r.status === 'In Transit' ? 'blue' : 'amber'}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
          <span>
            Page {records?.page || 1} of {Math.max(1, Math.ceil((records?.total || 0) / 12))} ({records?.total || 0} rows)
          </span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40 dark:border-slate-700">
              Previous
            </button>
            <button disabled={page * 12 >= (records?.total || 0)} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40 dark:border-slate-700">
              Next
            </button>
          </div>
        </div>
      </ChartCard>
    </div>
  );
};
