import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Boxes, DollarSign, Lock, Search } from 'lucide-react';
import { ChartCard, KpiCard, StatusBadge } from '../components/ui';
import { AnimatedChartBox } from '../components/AnimatedChartBox';
import { apiGet, formatCurrency, formatNumber } from '../services/api';
import type { GlobalFilters } from '../types';

export const InventoryPage: React.FC<{ filters: GlobalFilters; globalSearch: string }> = ({
  filters,
  globalSearch,
}) => {
  const [data, setData] = useState<any>(null);
  const [records, setRecords] = useState<any>(null);
  const [movements, setMovements] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const effectiveSearch = search || globalSearch;

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiGet<any>('/inventory/analytics', { factory_id: filters.factoryId || undefined }),
      apiGet<any>('/inventory/movements', { limit: 12 }),
    ])
      .then(([an, mv]) => {
        setData(an);
        setMovements(mv.items || []);
      })
      .finally(() => setLoading(false));
  }, [filters.factoryId]);

  useEffect(() => {
    apiGet<any>('/inventory/records', {
      page,
      page_size: 12,
      search: effectiveSearch || undefined,
      low_stock_only: lowOnly,
    }).then(setRecords);
  }, [page, effectiveSearch, lowOnly]);

  const k = data?.kpis;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard loading={loading} title="Inventory Valuation" value={k ? formatCurrency(k.total_inventory_value) : '$0'} subtitle={data?.snapshot_date ? `Snapshot: ${data.snapshot_date}` : ''} icon={<DollarSign className="h-4 w-4" />} accent="teal" />
        <KpiCard loading={loading} title="Available Stock" value={k ? `${formatNumber(k.available_stock)} u` : '0'} subtitle={k ? `Total Stock: ${formatNumber(k.total_stock)} u` : ''} icon={<Boxes className="h-4 w-4" />} accent="blue" />
        <KpiCard loading={loading} title="Reserved Stock" value={k ? `${formatNumber(k.reserved_stock)} u` : '0'} subtitle="Allocated to open orders" icon={<Lock className="h-4 w-4" />} accent="amber" />
        <KpiCard loading={loading} title="Low-Stock Alerts" value={k ? String(k.low_stock_count) : '0'} subtitle="Available ≤ Reorder Level" icon={<AlertTriangle className="h-4 w-4" />} accent="rose" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard title="Stock by Fabric Type" subtitle="Available vs reserved units (never conflated with total stock)">
          <AnimatedChartBox hasData={Boolean(data?.by_fabric?.length)} heightClass="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.by_fabric || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="fabric_type" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar isAnimationActive animationDuration={900} dataKey="available" name="Available" fill="#0D9488" radius={[4, 4, 0, 0]} />
                <Bar isAnimationActive animationDuration={1050} dataKey="reserved" name="Reserved" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>

        <ChartCard title="Stock-In vs Stock-Out Trend" subtitle="Monthly inbound vs outbound inventory movement ledger">
          <AnimatedChartBox hasData={Boolean(data?.stock_movements_trend?.length)} heightClass="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.stock_movements_trend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar isAnimationActive animationDuration={900} dataKey="stock_in" name="Stock In" fill="#059669" radius={[3, 3, 0, 0]} />
                <Bar isAnimationActive animationDuration={1050} dataKey="stock_out" name="Stock Out" fill="#E11D48" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </AnimatedChartBox>
        </ChartCard>
      </div>

      <ChartCard title="Slow-Moving / High-Holding Inventory" subtitle="Highest on-hand stock SKUs tying up working capital">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-3">SKU</th>
                <th className="py-2 pr-3">Product</th>
                <th className="py-2 pr-3">Fabric</th>
                <th className="py-2 pr-3">Factory</th>
                <th className="py-2 pr-3 text-right">Available</th>
                <th className="py-2 pr-3 text-right">Reserved</th>
                <th className="py-2 text-right">Capital Tied</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {(data?.slow_moving_items || []).map((s: any, idx: number) => (
                <tr key={idx}>
                  <td className="py-2 pr-3 font-mono text-[11px]">{s.sku}</td>
                  <td className="py-2 pr-3 font-medium">{s.product}</td>
                  <td className="py-2 pr-3">{s.fabric_type}</td>
                  <td className="py-2 pr-3 text-slate-500">{s.factory}</td>
                  <td className="py-2 pr-3 text-right tabular-nums font-semibold">{formatNumber(s.available)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{formatNumber(s.reserved)}</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatCurrency(s.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>

      <ChartCard
        title="Current Stock Status & Reorder Monitoring"
        subtitle="Filterable inventory snapshot from fact_inventory"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={lowOnly}
                onChange={(e) => {
                  setLowOnly(e.target.checked);
                  setPage(1);
                }}
                className="rounded border-slate-300 text-teal-600"
              />
              Low-stock only
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search SKU, fabric, factory..."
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
                <th className="py-2.5 pr-3">SKU</th>
                <th className="py-2.5 pr-3">Product</th>
                <th className="py-2.5 pr-3">Class</th>
                <th className="py-2.5 pr-3">Factory</th>
                <th className="py-2.5 pr-3 text-right">Available</th>
                <th className="py-2.5 pr-3 text-right">Reserved</th>
                <th className="py-2.5 pr-3 text-right">Total</th>
                <th className="py-2.5 pr-3 text-right">Reorder</th>
                <th className="py-2.5 pr-3 text-right">Value</th>
                <th className="py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {(records?.items || []).map((r: any) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-3 font-mono text-[11px]">{r.sku}</td>
                  <td className="py-2.5 pr-3 font-medium">{r.product}</td>
                  <td className="py-2.5 pr-3">{r.item_class}</td>
                  <td className="py-2.5 pr-3 text-slate-500">{r.factory}</td>
                  <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">{formatNumber(r.available)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{formatNumber(r.reserved)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{formatNumber(r.total_stock)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-slate-500">{formatNumber(r.reorder_level)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{formatCurrency(r.value)}</td>
                  <td className="py-2.5">
                    <StatusBadge label={r.status} tone={r.status === 'Low Stock' ? 'rose' : 'emerald'} />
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

      <ChartCard title="Recent Stock Movement History" subtitle="Latest operational inventory_movements transactions">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Ref</th>
                <th className="py-2 pr-3">Product</th>
                <th className="py-2 pr-3">Factory</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 text-right">Qty</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {movements.map((m) => (
                <tr key={m.id}>
                  <td className="py-2 pr-3 tabular-nums">{m.date}</td>
                  <td className="py-2 pr-3 font-mono text-[11px]">{m.reference}</td>
                  <td className="py-2 pr-3 font-medium">{m.product}</td>
                  <td className="py-2 pr-3 text-slate-500">{m.factory}</td>
                  <td className="py-2 pr-3">
                    <StatusBadge label={m.type} tone={m.quantity > 0 ? 'emerald' : 'amber'} />
                  </td>
                  <td className="py-2 text-right font-semibold tabular-nums">
                    {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>
  );
};
