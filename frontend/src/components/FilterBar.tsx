import React from 'react';
import { Filter, RotateCcw } from 'lucide-react';
import { CustomDatePicker, CustomSelect } from './CustomControls';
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
    filters.supplierId ||
    filters.startDate !== '2025-12-01' ||
    filters.endDate !== '2026-11-30';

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

  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-slate-200/90 bg-white px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
          <Filter className="h-3.5 w-3.5 text-teal-600" />
          Filters
        </span>

        {showFields.includes('date') && (
          <div className="flex items-center gap-1.5">
            <CustomDatePicker
              label="From"
              value={filters.startDate}
              onChange={(d) => onChange({ ...filters, startDate: d })}
            />
            <CustomDatePicker
              label="To"
              value={filters.endDate}
              onChange={(d) => onChange({ ...filters, endDate: d })}
            />
          </div>
        )}

        {showFields.includes('factory') && (
          <CustomSelect
            className="w-44"
            value={filters.factoryId}
            placeholder="All Factories"
            options={[
              { value: '', label: 'All Factories' },
              ...(options?.factories || []).map((f) => ({ value: String(f.factory_id), label: f.factory_name })),
            ]}
            onChange={(v) => onChange({ ...filters, factoryId: v })}
          />
        )}

        {showFields.includes('department') && (
          <CustomSelect
            className="w-40"
            value={filters.departmentId}
            placeholder="All Departments"
            options={[
              { value: '', label: 'All Departments' },
              ...(options?.departments || []).map((d) => ({ value: String(d.department_id), label: d.department_name })),
            ]}
            onChange={(v) => onChange({ ...filters, departmentId: v })}
          />
        )}

        {showFields.includes('category') && (
          <CustomSelect
            className="w-40"
            value={filters.category}
            placeholder="All Categories"
            options={[
              { value: '', label: 'All Categories' },
              ...(options?.categories || []).map((c) => ({ value: c, label: c })),
            ]}
            onChange={(v) => onChange({ ...filters, category: v })}
          />
        )}

        {showFields.includes('product') && (
          <CustomSelect
            className="w-48"
            searchable
            value={filters.productId}
            placeholder="All Products"
            options={[
              { value: '', label: 'All Products' },
              ...(options?.products || []).map((p) => ({ value: String(p.product_id), label: p.product_name })),
            ]}
            onChange={(v) => onChange({ ...filters, productId: v })}
          />
        )}

        {showFields.includes('customer') && (
          <CustomSelect
            className="w-44"
            searchable
            value={filters.customerId}
            placeholder="All Customers"
            options={[
              { value: '', label: 'All Customers' },
              ...(options?.customers || []).map((c) => ({ value: String(c.customer_id), label: c.customer_name })),
            ]}
            onChange={(v) => onChange({ ...filters, customerId: v })}
          />
        )}

        {showFields.includes('supplier') && (
          <CustomSelect
            className="w-44"
            searchable
            value={filters.supplierId}
            placeholder="All Suppliers"
            options={[
              { value: '', label: 'All Suppliers' },
              ...(options?.suppliers || []).map((s) => ({ value: String(s.supplier_id), label: s.supplier_name })),
            ]}
            onChange={(v) => onChange({ ...filters, supplierId: v })}
          />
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
