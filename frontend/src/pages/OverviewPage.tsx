import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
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
import {
  AlertTriangle,
  Boxes,
  DollarSign,
  Factory,
  Gauge,
  ShoppingCart,
  Database,
  Filter,
  RotateCcw,
} from 'lucide-react';
import { ChartCard, KpiCard, StatusBadge } from '../components/ui';
import { apiGet, formatCurrency, formatNumber } from '../services/api';
import type { FilterOptions, GlobalFilters } from '../types';

export const OverviewPage: React.FC<{
  filters: GlobalFilters;
  filterOptions: FilterOptions | null;
  onFiltersChange: (f: GlobalFilters) => void;
}> = ({ filters, filterOptions, onFiltersChange }) => {
  const [overview, setOverview] = useState<any>(null);
  const [trends, setTrends] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activityTab, setActivityTab] = useState<'production' | 'sales' | 'inventory_movements' | 'etl_runs'>('production');

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = {
      start_date: filters.startDate,
      end_date: filters.endDate,
      category: filters.category || undefined,
      factory_id: filters.factoryId || undefined,
      department_id: filters.departmentId || undefined,
    };
    Promise.all([
      apiGet<any>('/dashboard/overview', params),
      apiGet<any>('/dashboard/trends', params),
    ])
      .then(([ov, tr]) => {
        if (!active) return;
        setOverview(ov);
        setTrends(tr);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [filters]);

  const k = overview?.kpis;

  return (
    <div className="space-y-6">
      {/* Filter Bar + Data Lineage Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <Filter className="h-3.5 w-3.5 text-teal-600" />
            Dimensions:
          </span>
          <input
            type="date"
            value={filters.startDate}
            onChange={(e) => onFiltersChange({ ...filters, startDate: e.target.value })}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={filters.endDate}
            onChange={(e) => onFiltersChange({ ...filters, endDate: e.target.value })}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
          <select
            value={filters.category}
            onChange={(e) => onFiltersChange({ ...filters, category: e.target.value })}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="">All Categories</option>
            {filterOptions?.categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={filters.factoryId}
            onChange={(e) => onFiltersChange({ ...filters, factoryId: e.target.value })}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="">All Factories</option>
            {filterOptions?.factories.map((f) => (
              <option key={f.factory_id} value={f.factory_id}>{f.factory_name}</option>
            ))}
          </select>
          <select
            value={filters.departmentId}
            onChange={(e) => onFiltersChange({ ...filters, departmentId: e.target.value })}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="">All Departments</option>
            {filterOptions?.departments.map((d) => (
              <option key={d.department_id} value={d.department_id}>{d.department_name}</option>
            ))}
          </select>
          {(filters.category || filters.factoryId || filters.departmentId) && (
            <button
              onClick={() => onFiltersChange({ ...filters, category: '', factoryId: '', departmentId: '' })}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-teal-600 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-950/50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <Database className="h-3.5 w-3.5 text-teal-600" />
          <span>Lineage: UCI Garment Ops + UN Comtrade + LoomSight Demo ERP</span>
        </div>
      </div>

      {/* 6 Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <KpiCard
          loading={loading}
          title="Total Revenue"
          value={k ? formatCurrency(k.total_revenue.value) : '$0'}
          changePct={k?.total_revenue.change_pct}
          icon={<DollarSign className="h-4 w-4" />}
          accent="teal"
        />
        <KpiCard
          loading={loading}
          title="Total Production"
          value={k ? `${formatNumber(k.total_production.value)} u` : '0'}
          changePct={k?.total_production.change_pct}
          icon={<Factory className="h-4 w-4" />}
          accent="blue"
        />
        <KpiCard
          loading={loading}
          title="Prod. Efficiency"
          value={k ? `${k.production_efficiency.value.toFixed(1)}%` : '0%'}
          changePct={k?.production_efficiency.change_pct}
          icon={<Gauge className="h-4 w-4" />}
          accent="emerald"
        />
        <KpiCard
          loading={loading}
          title="Inventory Value"
          value={k ? formatCurrency(k.inventory_value.value) : '$0'}
          changePct={k?.inventory_value.change_pct}
          icon={<Boxes className="h-4 w-4" />}
          accent="indigo"
        />
        <KpiCard
          loading={loading}
          title="Purchase Cost"
          value={k ? formatCurrency(k.total_purchase_cost.value) : '$0'}
          changePct={k?.total_purchase_cost.change_pct}
          invertTrend
          icon={<ShoppingCart className="h-4 w-4" />}
          accent="amber"
        />
        <KpiCard
          loading={loading}
          title="Rejection Rate"
          value={k ? `${k.rejection_rate.value.toFixed(2)}%` : '0%'}
          changePct={k?.rejection_rate.change_pct}
          invertTrend
          icon={<AlertTriangle className="h-4 w-4" />}
          accent="rose"
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard
          title="Revenue & Profit Trend"
          subtitle="Monthly sales revenue vs gross profit from fact_sales"
          badge="fact_sales"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends?.revenue_trend || []}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D9488" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#0D9488" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="profGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Legend />
                <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#0D9488" strokeWidth={2} fill="url(#revGrad)" />
                <Area type="monotone" dataKey="profit" name="Profit" stroke="#2563EB" strokeWidth={2} fill="url(#profGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title="Production Overview by Department"
          subtitle="Produced vs rejected output across manufacturing units"
          badge="fact_production"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trends?.production_by_department || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="department" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" height={50} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="produced" name="Produced" fill="#0D9488" radius={[4, 4, 0, 0]} />
                <Bar dataKey="rejected" name="Rejected" fill="#F43F5E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard
          title="Production Efficiency & Rejection Rate"
          subtitle="Monthly planned vs actual efficiency (%) and defect rate (%)"
          badge="OLAP KPI"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trends?.efficiency_trend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11 }} domain={[60, 115]} unit="%" />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} domain={[0, 10]} unit="%" />
                <Tooltip />
                <Legend />
                <Bar yAxisId="left" dataKey="efficiency" name="Efficiency %" fill="#059669" radius={[4, 4, 0, 0]} barSize={22} />
                <Line yAxisId="right" type="monotone" dataKey="rejection_rate" name="Rejection Rate %" stroke="#E11D48" strokeWidth={2.5} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title="Inventory Distribution by Fabric Type"
          subtitle="Available stock vs reserved stock (latest periodic snapshot)"
          badge="fact_inventory"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trends?.inventory_distribution || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="fabric_type" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="available" name="Available Stock" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="reserved" name="Reserved Stock" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Charts Row 3 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard
          title="Top-Selling Textile Products"
          subtitle="Highest revenue-generating fabric SKUs"
          badge="dim_product"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={(trends?.top_products || []).slice(0, 6)} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                <YAxis type="category" dataKey="product" width={145} tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Bar dataKey="revenue" name="Revenue" fill="#0D9488" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title="Purchasing Expenditure by Supplier"
          subtitle="Top raw material & chemical suppliers by spend"
          badge="fact_purchase"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={(trends?.purchasing_by_supplier || []).slice(0, 6)} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                <YAxis type="category" dataKey="supplier" width={145} tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Bar dataKey="expenditure" name="Expenditure" fill="#2563EB" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Recent Activity Panel */}
      <ChartCard
        title="Recent Operational & Warehouse Activity"
        subtitle="Live feed from Star Schema facts, OLTP inventory ledger, and ETL audit log"
        action={
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'production', label: 'Production' },
              { id: 'sales', label: 'Sales' },
              { id: 'inventory_movements', label: 'Inventory' },
              { id: 'etl_runs', label: 'ETL Runs' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setActivityTab(t.id as any)}
                className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                  activityTab === t.id
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              {activityTab === 'production' && (
                <tr>
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Department</th>
                  <th className="py-2.5 pr-4">Product</th>
                  <th className="py-2.5 pr-4 text-right">Produced</th>
                  <th className="py-2.5 pr-4 text-right">Rejected</th>
                  <th className="py-2.5">Source</th>
                </tr>
              )}
              {activityTab === 'sales' && (
                <tr>
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Order #</th>
                  <th className="py-2.5 pr-4">Customer</th>
                  <th className="py-2.5 pr-4">Product</th>
                  <th className="py-2.5 text-right">Revenue</th>
                </tr>
              )}
              {activityTab === 'inventory_movements' && (
                <tr>
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Reference</th>
                  <th className="py-2.5 pr-4">Product</th>
                  <th className="py-2.5 pr-4">Movement Type</th>
                  <th className="py-2.5 text-right">Quantity</th>
                </tr>
              )}
              {activityTab === 'etl_runs' && (
                <tr>
                  <th className="py-2.5 pr-4">Run ID</th>
                  <th className="py-2.5 pr-4">Mode</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4 text-right">Loaded</th>
                  <th className="py-2.5 pr-4 text-right">Rejected</th>
                  <th className="py-2.5 text-right">Duration</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {activityTab === 'production' &&
                (overview?.recent_activity?.production || []).map((r: any, idx: number) => (
                  <tr key={idx}>
                    <td className="py-2.5 pr-4 tabular-nums">{r.date}</td>
                    <td className="py-2.5 pr-4 font-medium">{r.department}</td>
                    <td className="py-2.5 pr-4">{r.product}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{formatNumber(r.produced)}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums text-rose-600">{formatNumber(r.rejected)}</td>
                    <td className="py-2.5">
                      <StatusBadge
                        label={r.data_source === 'UCI_GARMENT_OPERATIONS' ? 'UCI Public' : 'Demo ERP'}
                        tone={r.data_source === 'UCI_GARMENT_OPERATIONS' ? 'emerald' : 'slate'}
                      />
                    </td>
                  </tr>
                ))}
              {activityTab === 'sales' &&
                (overview?.recent_activity?.sales || []).map((r: any, idx: number) => (
                  <tr key={idx}>
                    <td className="py-2.5 pr-4 tabular-nums">{r.date}</td>
                    <td className="py-2.5 pr-4 font-mono text-[11px]">{r.order_number}</td>
                    <td className="py-2.5 pr-4 font-medium">{r.customer}</td>
                    <td className="py-2.5 pr-4">{r.product}</td>
                    <td className="py-2.5 text-right font-semibold tabular-nums">{formatCurrency(r.revenue)}</td>
                  </tr>
                ))}
              {activityTab === 'inventory_movements' &&
                (overview?.recent_activity?.inventory_movements || []).map((r: any, idx: number) => (
                  <tr key={idx}>
                    <td className="py-2.5 pr-4 tabular-nums">{r.date}</td>
                    <td className="py-2.5 pr-4 font-mono text-[11px]">{r.reference_code}</td>
                    <td className="py-2.5 pr-4">{r.product}</td>
                    <td className="py-2.5 pr-4">
                      <StatusBadge label={r.movement_type} tone={r.quantity > 0 ? 'emerald' : 'amber'} />
                    </td>
                    <td className="py-2.5 text-right font-semibold tabular-nums">
                      {r.quantity > 0 ? `+${r.quantity}` : r.quantity}
                    </td>
                  </tr>
                ))}
              {activityTab === 'etl_runs' &&
                (overview?.recent_activity?.etl_runs || []).map((r: any) => (
                  <tr key={r.run_id}>
                    <td className="py-2.5 pr-4 font-mono">#{r.run_id}</td>
                    <td className="py-2.5 pr-4 font-medium">{r.mode}</td>
                    <td className="py-2.5 pr-4">
                      <StatusBadge label={r.status} tone={r.status === 'SUCCESS' ? 'emerald' : 'rose'} />
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{formatNumber(r.records_loaded)}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{formatNumber(r.records_rejected)}</td>
                    <td className="py-2.5 text-right tabular-nums">{r.duration_seconds.toFixed(2)}s</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>
  );
};
