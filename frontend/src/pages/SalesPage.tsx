import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DollarSign, Package, Search, ShoppingBag, TrendingUp } from 'lucide-react';
import { ChartCard, KpiCard } from '../components/ui';
import { AnimatedChartBox } from '../components/AnimatedChartBox';
import { apiGet, formatCurrency, formatNumber } from '../services/api';
import type { GlobalFilters } from '../types';

const COLORS = ['#0D9488', '#2563EB', '#059669', '#6366F1', '#F59E0B', '#EC4899'];

export const SalesPage: React.FC<{ filters: GlobalFilters; globalSearch: string }> = ({ filters, globalSearch }) => {
  const [data, setData] = useState<any>(null);
  const [records, setRecords] = useState<any>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const effectiveSearch = search || globalSearch;

  useEffect(() => {
    setLoading(true);
    apiGet<any>('/sales/analytics', {
      start_date: filters.startDate,
      end_date: filters.endDate,
      category: filters.category || undefined,
      factory_id: filters.factoryId || undefined,
    })
      .then(setData)
      .finally(() => setLoading(false));
  }, [filters]);

  useEffect(() => {
    apiGet<any>('/sales/records', {
      page,
      page_size: 12,
      search: effectiveSearch || undefined,
      category: filters.category || undefined,
    }).then(setRecords);
  }, [page, effectiveSearch, filters.category]);

  const k = data?.kpis;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard loading={loading} title="Total Revenue" value={k ? formatCurrency(k.total_revenue) : '$0'} subtitle={k ? `Profit: ${formatCurrency(k.total_profit)}` : ''} icon={<DollarSign className="h-4 w-4" />} accent="teal" />
        <KpiCard loading={loading} title="Total Orders" value={k ? formatNumber(k.total_orders) : '0'} subtitle={k ? `Margin: ${k.profit_margin_pct.toFixed(1)}%` : ''} icon={<ShoppingBag className="h-4 w-4" />} accent="blue" />
        <KpiCard loading={loading} title="Units Sold" value={k ? `${formatNumber(k.total_units_sold)} u` : '0'} subtitle="Total fabric units dispatched" icon={<Package className="h-4 w-4" />} accent="emerald" />
        <KpiCard loading={loading} title="Average Order Value" value={k ? formatCurrency(k.average_order_value) : '$0'} subtitle="Revenue / Distinct Orders" icon={<TrendingUp className="h-4 w-4" />} accent="indigo" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <ChartCard title="Monthly Revenue & Profit" subtitle="Sales growth over time" className="lg:col-span-2">
          <AnimatedChartBox hasData={Boolean(data?.monthly_trend?.length)} heightClass="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.monthly_trend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Legend />
                <Area isAnimationActive animationDuration={900} type="monotone" dataKey="revenue" name="Revenue" stroke="#0D9488" fill="#0D9488" fillOpacity={0.18} strokeWidth={2} />
                <Area isAnimationActive animationDuration={1050} type="monotone" dataKey="profit" name="Profit" stroke="#2563EB" fill="#2563EB" fillOpacity={0.14} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>

        <ChartCard title="Sales by Fabric Category" subtitle="Revenue share across fabric lines">
          <AnimatedChartBox hasData={Boolean(data?.by_category?.length)} heightClass="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie isAnimationActive animationDuration={900} data={data?.by_category || []} dataKey="revenue" nameKey="category" cx="50%" cy="50%" innerRadius={52} outerRadius={84} paddingAngle={3}>
                  {(data?.by_category || []).map((_: any, i: number) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard title="Top Customers by Revenue" subtitle="Highest-value export buyers, brands & chains">
          <AnimatedChartBox hasData={Boolean(data?.by_customer?.length)} heightClass="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={(data?.by_customer || []).slice(0, 8)} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                <YAxis type="category" dataKey="customer" width={145} tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Bar isAnimationActive animationDuration={900} dataKey="revenue" name="Revenue" fill="#2563EB" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>

        <ChartCard title="Revenue by Geographic Region" subtitle="Domestic vs export regional distribution">
          <AnimatedChartBox hasData={Boolean(data?.by_region?.length)} heightClass="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.by_region || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="region" tick={{ fontSize: 10 }} angle={-20} textAnchor="end" height={55} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Bar isAnimationActive animationDuration={900} dataKey="revenue" name="Revenue" fill="#059669" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>
      </div>

      <ChartCard
        title="Sales Transactions"
        subtitle="Searchable order line-item table from fact_sales"
        action={
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search order #, customer, product..."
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
                <th className="py-2.5 pr-3">Order #</th>
                <th className="py-2.5 pr-3">Customer</th>
                <th className="py-2.5 pr-3">Region</th>
                <th className="py-2.5 pr-3">Product</th>
                <th className="py-2.5 pr-3 text-right">Qty</th>
                <th className="py-2.5 pr-3 text-right">Revenue</th>
                <th className="py-2.5 text-right">Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {(records?.items || []).map((r: any) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-3 tabular-nums">{r.date}</td>
                  <td className="py-2.5 pr-3 font-mono text-[11px]">{r.order_number}</td>
                  <td className="py-2.5 pr-3 font-medium">{r.customer}</td>
                  <td className="py-2.5 pr-3 text-slate-500">{r.region}</td>
                  <td className="py-2.5 pr-3">{r.product}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{formatNumber(r.quantity)}</td>
                  <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">{formatCurrency(r.revenue)}</td>
                  <td className="py-2.5 text-right tabular-nums text-emerald-600">{formatCurrency(r.profit)}</td>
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
