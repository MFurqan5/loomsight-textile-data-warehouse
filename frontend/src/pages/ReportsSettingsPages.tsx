import React, { useEffect, useState } from 'react';
import { Download, FileBarChart2, FileSpreadsheet, Printer, Settings as SettingsIcon, Sun, Moon } from 'lucide-react';
import { ChartCard, StatusBadge } from '../components/ui';
import { apiGet, reportExportUrl } from '../services/api';
import type { FilterOptions, GlobalFilters } from '../types';

const REPORT_TYPES = [
  { id: 'sales', label: 'Sales Performance' },
  { id: 'production', label: 'Production Performance' },
  { id: 'inventory', label: 'Inventory Status' },
  { id: 'purchasing', label: 'Purchasing Expenditure' },
  { id: 'suppliers', label: 'Supplier Performance' },
];

export const ReportsPage: React.FC<{ filters: GlobalFilters; filterOptions: FilterOptions | null }> = ({
  filters,
  filterOptions,
}) => {
  const [reportType, setReportType] = useState('sales');
  const [category, setCategory] = useState('');
  const [factoryId, setFactoryId] = useState('');
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const params = {
    start_date: filters.startDate,
    end_date: filters.endDate,
    category: category || undefined,
    factory_id: factoryId || undefined,
  };

  useEffect(() => {
    setLoading(true);
    apiGet<any>(`/reports/${reportType}`, params)
      .then(setReport)
      .finally(() => setLoading(false));
  }, [reportType, filters.startDate, filters.endDate, category, factoryId]);

  const rows = report?.rows || [];
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-1.5">
          <FileBarChart2 className="h-4 w-4 text-teal-600 mr-1" />
          {REPORT_TYPES.map((r) => (
            <button
              key={r.id}
              onClick={() => setReportType(r.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                reportType === r.id
                  ? 'bg-slate-900 text-white dark:bg-teal-600'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="">All Categories</option>
            {filterOptions?.categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={factoryId}
            onChange={(e) => setFactoryId(e.target.value)}
            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="">All Factories</option>
            {filterOptions?.factories.map((f) => (
              <option key={f.factory_id} value={f.factory_id}>{f.factory_name}</option>
            ))}
          </select>
          <a
            href={reportExportUrl(reportType, 'csv', params)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </a>
          <a
            href={reportExportUrl(reportType, 'xlsx', params)}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Excel (.xlsx)
          </a>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
          >
            <Printer className="h-3.5 w-3.5" /> Export PDF / Print
          </button>
        </div>
      </div>

      <ChartCard
        title={`LoomSight Executive Report — ${report?.report || 'Loading...'}`}
        subtitle={`Reporting Window: ${filters.startDate} to ${filters.endDate} · ${report?.row_count || 0} warehouse records`}
        badge="PostgreSQL Star Schema"
      >
        {loading ? (
          <div className="py-10 text-center text-xs text-slate-500">Generating report from Data Warehouse...</div>
        ) : rows.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">No records match the selected filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                <tr>
                  {columns.map((c) => (
                    <th key={c} className="py-2 pr-3 font-mono text-[11px] uppercase whitespace-nowrap">
                      {c.replace(/_/g, ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {rows.slice(0, 75).map((row: any, idx: number) => (
                  <tr key={idx}>
                    {columns.map((c) => (
                      <td key={c} className="py-2 pr-3 whitespace-nowrap tabular-nums">
                        {row[c] === null || row[c] === undefined ? '—' : String(row[c])}
                      </td>
                    ))}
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

export const SettingsPage: React.FC<{
  darkMode: boolean;
  onToggleDarkMode: () => void;
}> = ({ darkMode, onToggleDarkMode }) => {
  const [health, setHealth] = useState<any>(null);

  useEffect(() => {
    apiGet<any>('/health').then(setHealth);
  }, []);

  const kpiFormulas = [
    { name: 'Total Revenue', formula: 'SUM(fact_sales.total_revenue)' },
    { name: 'Net Profit', formula: 'SUM(fact_sales.total_revenue - fact_sales.total_cost)' },
    { name: 'Production Efficiency', formula: '(SUM(produced_quantity) / SUM(planned_quantity)) × 100' },
    { name: 'Rejection Rate', formula: '(SUM(rejected_quantity) / SUM(produced_quantity)) × 100' },
    { name: 'Average Order Value', formula: 'Total Revenue / COUNT(DISTINCT order_id)' },
    { name: 'Inventory Value', formula: 'SUM(fact_inventory.inventory_value) [Latest Snapshot]' },
    { name: 'Purchase Expenditure', formula: 'SUM(fact_purchase.total_purchase_cost)' },
  ];

  return (
    <div className="space-y-4">
      <ChartCard title="LoomSight Platform Configuration" subtitle="Transforming Textile Data into Business Intelligence.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
          <div className="rounded-md border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">Interface Theme</div>
                <div className="text-slate-500 mt-0.5">Switch between enterprise light and dark mode</div>
              </div>
              <button
                onClick={onToggleDarkMode}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                {darkMode ? 'Light Mode' : 'Dark Mode'}
              </button>
            </div>
          </div>

          <div className="rounded-md border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <SettingsIcon className="h-4 w-4 text-teal-600" /> Active Database Engines
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <StatusBadge label={`OLTP: ${health?.oltp_engine || 'loading'}`} tone="blue" />
              <StatusBadge label={`Warehouse: ${health?.dw_engine || 'loading'}`} tone="emerald" />
              <StatusBadge label={`API: ${health?.status || 'ok'}`} tone="emerald" />
            </div>
          </div>
        </div>
      </ChartCard>

      <ChartCard title="Standardized BI Metric Definitions" subtitle="Consistent formulas across Overview, Departmental Analytics, SQL Console, and Reports">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-4">KPI Metric</th>
                <th className="py-2">Analytical Formula</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {kpiFormulas.map((f) => (
                <tr key={f.name}>
                  <td className="py-2.5 pr-4 font-semibold">{f.name}</td>
                  <td className="py-2.5 font-mono text-[11px] text-teal-700 dark:text-teal-300">{f.formula}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>
  );
};
