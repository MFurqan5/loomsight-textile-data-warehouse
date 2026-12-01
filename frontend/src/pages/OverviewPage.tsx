import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Boxes,
  DollarSign,
  Factory,
  Gauge,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react';
import { ChartCard, KpiCard, StatusBadge } from '../components/ui';
import { AnimatedChartBox } from '../components/AnimatedChartBox';
import { FilterBar } from '../components/FilterBar';
import { apiGet, formatCurrency, formatNumber } from '../services/api';
import type { FilterOptions, GlobalFilters } from '../types';

const PALETTE = ['#0D9488', '#1D4ED8', '#0F766E', '#4F46E5', '#D97706', '#64748B'];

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
      product_id: filters.productId || undefined,
      customer_id: filters.customerId || undefined,
      supplier_id: filters.supplierId || undefined,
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
    <div className="space-y-4">
      <FilterBar
        filters={filters}
        options={filterOptions}
        onChange={onFiltersChange}
        showFields={['date', 'factory', 'department', 'category', 'product']}
      />

      {/* 8 Executive KPI Cards (4x2 Enterprise Grid) */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          loading={loading}
          title="Total Production"
          value={k ? `${formatNumber(k.total_production.value)} u` : '0'}
          changePct={k?.total_production.change_pct}
          subtitle={k ? `Prior: ${formatNumber(k.total_production.previous || 0)} u` : ''}
          icon={<Factory className="h-4 w-4" />}
          accent="navy"
        />
        <KpiCard
          loading={loading}
          title="Total Sales Revenue"
          value={k ? formatCurrency(k.total_revenue.value) : '$0'}
          changePct={k?.total_revenue.change_pct}
          subtitle={k ? `Prior: ${formatCurrency(k.total_revenue.previous || 0)}` : ''}
          icon={<DollarSign className="h-4 w-4" />}
          accent="teal"
        />
        <KpiCard
          loading={loading}
          title="Total Orders"
          value={k ? formatNumber(k.total_orders.value) : '0'}
          changePct={k?.total_orders.change_pct}
          subtitle={k ? `Prior: ${formatNumber(k.total_orders.previous || 0)}` : ''}
          icon={<ShoppingBag className="h-4 w-4" />}
          accent="blue"
        />
        <KpiCard
          loading={loading}
          title="Inventory Value"
          value={k ? formatCurrency(k.inventory_value.value) : '$0'}
          changePct={k?.inventory_value.change_pct}
          subtitle="Latest warehouse snapshot"
          icon={<Boxes className="h-4 w-4" />}
          accent="indigo"
        />
        <KpiCard
          loading={loading}
          title="Total Purchasing Cost"
          value={k ? formatCurrency(k.total_purchase_cost.value) : '$0'}
          changePct={k?.total_purchase_cost.change_pct}
          invertTrend
          subtitle={k ? `Prior: ${formatCurrency(k.total_purchase_cost.previous || 0)}` : ''}
          icon={<ShoppingCart className="h-4 w-4" />}
          accent="amber"
        />
        <KpiCard
          loading={loading}
          title="Net Profit"
          value={k ? formatCurrency(k.net_profit.value) : '$0'}
          changePct={k?.net_profit.change_pct}
          subtitle={k ? `Prior: ${formatCurrency(k.net_profit.previous || 0)}` : ''}
          icon={<TrendingUp className="h-4 w-4" />}
          accent="emerald"
        />
        <KpiCard
          loading={loading}
          title="Production Efficiency"
          value={k ? `${k.production_efficiency.value.toFixed(1)}%` : '0%'}
          changePct={k?.production_efficiency.change_pct}
          subtitle={k ? `Rejection rate: ${k.rejection_rate.value.toFixed(2)}%` : ''}
          icon={<Gauge className="h-4 w-4" />}
          accent="teal"
        />
        <KpiCard
          loading={loading}
          title="Average Order Value"
          value={k ? formatCurrency(k.average_order_value.value) : '$0'}
          changePct={k?.average_order_value.change_pct}
          subtitle={k ? `Prior: ${formatCurrency(k.average_order_value.previous || 0)}` : ''}
          icon={<Receipt className="h-4 w-4" />}
          accent="blue"
        />
      </div>

      {/* 8 Interactive Charts (4 Rows x 2 Columns) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* 1. Production Trends – Line chart */}
        <ChartCard title="1. Production Trends" subtitle="Monthly planned vs actual produced output" badge="fact_production">
          <AnimatedChartBox hasData={Boolean(trends?.production_trend?.length)} heightClass="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trends?.production_trend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line isAnimationActive animationDuration={950} type="monotone" dataKey="planned" name="Planned" stroke="#94A3B8" strokeWidth={2} strokeDasharray="4 4" dot={false} />
                <Line isAnimationActive animationDuration={1050} type="monotone" dataKey="produced" name="Produced" stroke="#0D9488" strokeWidth={2.2} dot={{ r: 3 }} />
                <Line isAnimationActive animationDuration={1150} type="monotone" dataKey="rejected" name="Rejected" stroke="#E11D48" strokeWidth={1.8} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>

        {/* 2. Monthly Sales Revenue – Area chart */}
        <ChartCard title="2. Monthly Sales Revenue" subtitle="Gross sales revenue trajectory from Star Schema" badge="fact_sales">
          <AnimatedChartBox hasData={Boolean(trends?.revenue_trend?.length)} heightClass="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends?.revenue_trend || []}>
                <defs>
                  <linearGradient id="biRevGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D9488" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0D9488" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area isAnimationActive animationDuration={1000} type="monotone" dataKey="revenue" name="Sales Revenue" stroke="#0D9488" strokeWidth={2.2} fill="url(#biRevGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>

        {/* 3. Sales by Product Category – Donut chart */}
        <ChartCard title="3. Sales by Product Category" subtitle="Revenue contribution across fabric lines" badge="dim_product">
          <AnimatedChartBox hasData={Boolean(trends?.sales_by_category?.length)} heightClass="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  isAnimationActive
                  animationDuration={950}
                  data={trends?.sales_by_category || []}
                  dataKey="revenue"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  innerRadius={54}
                  outerRadius={84}
                  paddingAngle={2}
                >
                  {(trends?.sales_by_category || []).map((_: any, i: number) => (
                    <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>

        {/* 4. Inventory Distribution – Bar chart */}
        <ChartCard title="4. Inventory Distribution" subtitle="Available vs reserved stock by fabric type" badge="fact_inventory">
          <AnimatedChartBox hasData={Boolean(trends?.inventory_distribution?.length)} heightClass="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trends?.inventory_distribution || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="fabric_type" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar isAnimationActive animationDuration={900} dataKey="available" name="Available" fill="#1D4ED8" radius={[3, 3, 0, 0]} />
                <Bar isAnimationActive animationDuration={1050} dataKey="reserved" name="Reserved" fill="#D97706" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>

        {/* 5. Production by Factory – Bar chart */}
        <ChartCard title="5. Production by Factory" subtitle="Plant-level planned vs actual unit output" badge="dim_factory">
          <AnimatedChartBox hasData={Boolean(trends?.production_by_factory?.length)} heightClass="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trends?.production_by_factory || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="factory" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar isAnimationActive animationDuration={900} dataKey="planned" name="Planned" fill="#CBD5E1" radius={[3, 3, 0, 0]} />
                <Bar isAnimationActive animationDuration={1050} dataKey="produced" name="Produced" fill="#0F766E" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>

        {/* 6. Monthly Profit Analysis – Line chart */}
        <ChartCard title="6. Monthly Profit Analysis" subtitle="Net profit vs COGS trend over reporting period" badge="fact_sales">
          <AnimatedChartBox hasData={Boolean(trends?.profit_trend?.length)} heightClass="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trends?.profit_trend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line isAnimationActive animationDuration={950} type="monotone" dataKey="profit" name="Net Profit" stroke="#059669" strokeWidth={2.2} dot={{ r: 3 }} />
                <Line isAnimationActive animationDuration={1100} type="monotone" dataKey="cost" name="Total Cost" stroke="#64748B" strokeWidth={1.8} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>

        {/* 7. Top-Selling Products – Horizontal bar chart */}
        <ChartCard title="7. Top-Selling Products" subtitle="Highest revenue-generating textile SKUs" badge="fact_sales">
          <AnimatedChartBox hasData={Boolean(trends?.top_products?.length)} heightClass="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={(trends?.top_products || []).slice(0, 7)} layout="vertical" margin={{ left: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                <YAxis type="category" dataKey="product" width={145} tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Bar isAnimationActive animationDuration={950} dataKey="revenue" name="Revenue" fill="#0D9488" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>

        {/* 8. Purchasing Trends – Column chart */}
        <ChartCard title="8. Purchasing Trends" subtitle="Monthly raw-material procurement expenditure" badge="fact_purchase">
          <AnimatedChartBox hasData={Boolean(trends?.purchasing_trend?.length)} heightClass="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trends?.purchasing_trend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Bar isAnimationActive animationDuration={950} dataKey="expenditure" name="Purchase Cost" fill="#1D4ED8" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>
      </div>

      {/* Recent Activity Ledger */}
      <ChartCard
        title="Recent Warehouse & Operational Activity"
        subtitle={overview?.data_lineage?.coverage_note}
        action={
          <div className="flex flex-wrap gap-1">
            {[
              { id: 'production', label: 'Production' },
              { id: 'sales', label: 'Sales' },
              { id: 'inventory_movements', label: 'Inventory' },
              { id: 'etl_runs', label: 'ETL Runs' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setActivityTab(t.id as any)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  activityTab === t.id
                    ? 'bg-slate-900 text-white dark:bg-teal-600'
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
            <thead className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800">
              {activityTab === 'production' && (
                <tr>
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Department</th>
                  <th className="py-2 pr-4">Product</th>
                  <th className="py-2 pr-4 text-right">Produced</th>
                  <th className="py-2 pr-4 text-right">Rejected</th>
                  <th className="py-2">Lineage</th>
                </tr>
              )}
              {activityTab === 'sales' && (
                <tr>
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Order #</th>
                  <th className="py-2 pr-4">Customer</th>
                  <th className="py-2 pr-4">Product</th>
                  <th className="py-2 text-right">Revenue</th>
                </tr>
              )}
              {activityTab === 'inventory_movements' && (
                <tr>
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Ref</th>
                  <th className="py-2 pr-4">Product</th>
                  <th className="py-2 pr-4">Type</th>
                  <th className="py-2 text-right">Qty</th>
                </tr>
              )}
              {activityTab === 'etl_runs' && (
                <tr>
                  <th className="py-2 pr-4">Run</th>
                  <th className="py-2 pr-4">Mode</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4 text-right">Loaded</th>
                  <th className="py-2 pr-4 text-right">Rejected</th>
                  <th className="py-2 text-right">Duration</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {activityTab === 'production' &&
                (overview?.recent_activity?.production || []).map((r: any, idx: number) => (
                  <tr key={idx}>
                    <td className="py-2 pr-4 tabular-nums">{r.date}</td>
                    <td className="py-2 pr-4 font-medium">{r.department}</td>
                    <td className="py-2 pr-4">{r.product}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{formatNumber(r.produced)}</td>
                    <td className="py-2 pr-4 text-right tabular-nums text-rose-600">{formatNumber(r.rejected)}</td>
                    <td className="py-2">
                      <StatusBadge
                        label={r.data_source === 'UCI_GARMENT_OPERATIONS' ? 'UCI Public' : r.data_source === 'USER_ENTRY' ? 'User Entry' : 'Demo ERP'}
                        tone={r.data_source === 'UCI_GARMENT_OPERATIONS' ? 'emerald' : r.data_source === 'USER_ENTRY' ? 'blue' : 'slate'}
                      />
                    </td>
                  </tr>
                ))}
              {activityTab === 'sales' &&
                (overview?.recent_activity?.sales || []).map((r: any, idx: number) => (
                  <tr key={idx}>
                    <td className="py-2 pr-4 tabular-nums">{r.date}</td>
                    <td className="py-2 pr-4 font-mono text-[11px]">{r.order_number}</td>
                    <td className="py-2 pr-4 font-medium">{r.customer}</td>
                    <td className="py-2 pr-4">{r.product}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">{formatCurrency(r.revenue)}</td>
                  </tr>
                ))}
              {activityTab === 'inventory_movements' &&
                (overview?.recent_activity?.inventory_movements || []).map((r: any, idx: number) => (
                  <tr key={idx}>
                    <td className="py-2 pr-4 tabular-nums">{r.date}</td>
                    <td className="py-2 pr-4 font-mono text-[11px]">{r.reference_code}</td>
                    <td className="py-2 pr-4">{r.product}</td>
                    <td className="py-2 pr-4">
                      <StatusBadge label={r.movement_type} tone={r.quantity > 0 ? 'emerald' : 'amber'} />
                    </td>
                    <td className="py-2 text-right font-semibold tabular-nums">
                      {r.quantity > 0 ? `+${r.quantity}` : r.quantity}
                    </td>
                  </tr>
                ))}
              {activityTab === 'etl_runs' &&
                (overview?.recent_activity?.etl_runs || []).map((r: any) => (
                  <tr key={r.run_id}>
                    <td className="py-2 pr-4 font-mono">#{r.run_id}</td>
                    <td className="py-2 pr-4 font-medium">{r.mode}</td>
                    <td className="py-2 pr-4">
                      <StatusBadge label={r.status} tone={r.status === 'SUCCESS' ? 'emerald' : 'rose'} />
                    </td>
                    <td className="py-2 pr-4 text-right tabular-nums">{formatNumber(r.records_loaded)}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{formatNumber(r.records_rejected)}</td>
                    <td className="py-2 text-right tabular-nums">{r.duration_seconds.toFixed(2)}s</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>
  );
};
