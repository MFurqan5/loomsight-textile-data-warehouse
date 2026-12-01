import React from 'react';
import { Calendar, Filter, RotateCcw } from 'lucide-react';
import type { FilterOptions, GlobalFilters } from '../types';

export const FilterBar: React.FC<{
  filters: GlobalFilters;
  options: FilterOptions | null;
  onChange: (f: GlobalFilters) => void;
  showFields?: ('date' | 'factory' | 'department' | 'category' | 'product' | 'customer' | 'supplier')[];
}> = ({
  filters,
  options,
  onChange,
  showFields = ['date', 'factory', 'department', 'category', 'product'],
}) => {
  const hasActive =
    filters.category ||
    filters.factoryId ||
    filters.departmentId ||
    filters.productId ||
    filters.customerId ||
    filters.supplierId;

  const resetAll = () =>
    onChange({
      startDate: '2025-12-01',
      endDate: '2026-11-30',
      category: '',
      factoryId: '',
      departmentId: '',
      productId: '',
      customerId: '',
      supplierId: '',
    });

  const selectCls =
    'rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';

  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-slate-200/90 bg-white px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
          <Filter className="h-3.5 w-3.5 text-teal-600" />
          Slicers
        </span>

        {showFields.includes('date') && (
          <div className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 dark:border-slate-700 dark:bg-slate-800/80">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => onChange({ ...filters, startDate: e.target.value })}
              className="bg-transparent text-xs text-slate-700 focus:outline-none dark:text-slate-200"
            />
            <span className="text-[11px] text-slate-400">–</span>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => onChange({ ...filters, endDate: e.target.value })}
              className="bg-transparent text-xs text-slate-700 focus:outline-none dark:text-slate-200"
            />
          </div>
        )}

        {showFields.includes('factory') && (
          <select
            value={filters.factoryId}
            onChange={(e) => onChange({ ...filters, factoryId: e.target.value })}
            className={selectCls}
          >
            <option value="">All Factories</option>
            {options?.factories.map((f) => (
              <option key={f.factory_id} value={f.factory_id}>
                {f.factory_name}
              </option>
            ))}
          </select>
        )}

        {showFields.includes('department') && (
          <select
            value={filters.departmentId}
            onChange={(e) => onChange({ ...filters, departmentId: e.target.value })}
            className={selectCls}
          >
            <option value="">All Departments</option>
            {options?.departments.map((d) => (
              <option key={d.department_id} value={d.department_id}>
                {d.department_name}
              </option>
            ))}
          </select>
        )}

        {showFields.includes('category') && (
          <select
            value={filters.category}
            onChange={(e) => onChange({ ...filters, category: e.target.value })}
            className={selectCls}
          >
            <option value="">All Categories</option>
            {options?.categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}

        {showFields.includes('product') && (
          <select
            value={filters.productId}
            onChange={(e) => onChange({ ...filters, productId: e.target.value })}
            className={`${selectCls} max-w-[180px]`}
          >
            <option value="">All Products</option>
            {options?.products?.map((p) => (
              <option key={p.product_id} value={p.product_id}>
                {p.product_name}
              </option>
            ))}
          </select>
        )}

        {showFields.includes('customer') && (
          <select
            value={filters.customerId}
            onChange={(e) => onChange({ ...filters, customerId: e.target.value })}
            className={`${selectCls} max-w-[170px]`}
          >
            <option value="">All Customers</option>
            {options?.customers?.map((c) => (
              <option key={c.customer_id} value={c.customer_id}>
                {c.customer_name}
              </option>
            ))}
          </select>
        )}

        {showFields.includes('supplier') && (
          <select
            value={filters.supplierId}
            onChange={(e) => onChange({ ...filters, supplierId: e.target.value })}
            className={`${selectCls} max-w-[170px]`}
          >
            <option value="">All Suppliers</option>
            {options?.suppliers?.map((s) => (
              <option key={s.supplier_id} value={s.supplier_id}>
                {s.supplier_name}
              </option>
            ))}
          </select>
        )}
      </div>

      {hasActive && (
        <button
          onClick={resetAll}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-teal-700 hover:bg-teal-50 dark:border-slate-700 dark:text-teal-400 dark:hover:bg-teal-950/40"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Filters
        </button>
      )}
    </div>
  );
};
