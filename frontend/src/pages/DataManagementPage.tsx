import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Loader2,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import { ChartCard, Modal, StatusBadge } from '../components/ui';
import { CustomDatePicker, CustomSelect } from '../components/CustomControls';
import {
  apiDelete,
  apiGet,
  apiImportEntity,
  apiPost,
  apiPut,
  formatCurrency,
  formatNumber,
  manageExportUrl,
} from '../services/api';

type EntityKey = 'products' | 'customers' | 'suppliers' | 'factories' | 'sales' | 'production' | 'purchasing' | 'inventory';

const ENTITIES: { id: EntityKey; label: string; supportsImport?: boolean }[] = [
  { id: 'products', label: 'Products', supportsImport: true },
  { id: 'customers', label: 'Customers', supportsImport: true },
  { id: 'suppliers', label: 'Suppliers', supportsImport: true },
  { id: 'factories', label: 'Factories' },
  { id: 'sales', label: 'Sales Orders' },
  { id: 'production', label: 'Production' },
  { id: 'purchasing', label: 'Purchase Orders' },
  { id: 'inventory', label: 'Inventory' },
];

export const DataManagementPage: React.FC<{
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
  onDataChanged: () => void;
}> = ({ onToast, onDataChanged }) => {
  const [entity, setEntity] = useState<EntityKey>('products');
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortBy, setSortBy] = useState('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showSpinner, setShowSpinner] = useState(false);
  const [lookups, setLookups] = useState<any>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [syncEtl, setSyncEtl] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [deleting, setDeleting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadData = (targetEntity: EntityKey = entity) => {
    setLoading(true);
    const timer = setTimeout(() => setShowSpinner(true), 180);
    apiGet<any>(`/manage/${targetEntity}`, {
      page,
      page_size: pageSize,
      search: search || undefined,
      sort_by: sortBy || undefined,
      sort_dir: sortDir,
    })
      .then((res) => {
        setRows(res.items || []);
        setTotal(res.total || 0);
      })
      .catch((err) => {
        setRows([]);
        onToast('error', err.message || `Failed to load ${targetEntity}`);
      })
      .finally(() => {
        clearTimeout(timer);
        setLoading(false);
        setShowSpinner(false);
      });
  };

  useEffect(() => {
    apiGet<any>('/manage/lookups').then(setLookups).catch(() => {});
  }, []);

  useEffect(() => {
    loadData(entity);
  }, [entity, page, pageSize, sortBy, sortDir, search]);

  const switchEntity = (next: EntityKey) => {
    setRows([]);
    setTotal(0);
    setLoading(true);
    setPage(1);
    setSortBy('');
    setSortDir('desc');
    setSearch('');
    setEntity(next);
  };

  const toggleSort = (colKey: string) => {
    setPage(1);
    if (sortBy === colKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(colKey);
      setSortDir('asc');
    }
  };

  const SortTh: React.FC<{ col: string; label: string; align?: 'left' | 'right' }> = ({
    col,
    label,
    align = 'left',
  }) => {
    const active = sortBy === col;
    return (
      <th className={`py-2 pr-3 ${align === 'right' ? 'text-right' : 'text-left'}`}>
        <button
          type="button"
          onClick={() => toggleSort(col)}
          className={`inline-flex items-center gap-1 font-semibold uppercase tracking-wider hover:text-teal-700 dark:hover:text-teal-400 transition-colors ${
            active ? 'text-teal-700 dark:text-teal-400' : ''
          }`}
        >
          <span>{label}</span>
          {active ? (
            sortDir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
          ) : (
            <ArrowUpDown className="h-3 w-3 opacity-40" />
          )}
        </button>
      </th>
    );
  };

  const SORT_OPTIONS_BY_ENTITY: Record<EntityKey, { value: string; label: string }[]> = {
    products: [
      { value: '', label: 'Default (Newest)' },
      { value: 'sku', label: 'SKU' },
      { value: 'product_name', label: 'Product Name' },
      { value: 'fabric_type', label: 'Fabric' },
      { value: 'gsm', label: 'GSM' },
      { value: 'unit_cost', label: 'Unit Cost' },
      { value: 'selling_price', label: 'Selling Price' },
    ],
    customers: [
      { value: '', label: 'Default (Newest)' },
      { value: 'customer_code', label: 'Code' },
      { value: 'customer_name', label: 'Customer Name' },
      { value: 'city', label: 'City' },
      { value: 'region', label: 'Region' },
    ],
    suppliers: [
      { value: '', label: 'Default (Newest)' },
      { value: 'supplier_name', label: 'Supplier Name' },
      { value: 'lead_time_days', label: 'Lead Time' },
      { value: 'rating', label: 'Rating' },
    ],
    factories: [
      { value: '', label: 'Default (Newest)' },
      { value: 'factory_name', label: 'Factory Name' },
      { value: 'city', label: 'City' },
      { value: 'capacity_units_day', label: 'Daily Capacity' },
    ],
    sales: [
      { value: 'order_date', label: 'Order Date' },
      { value: 'order_number', label: 'Order #' },
      { value: 'customer_name', label: 'Customer' },
      { value: 'quantity_sold', label: 'Quantity' },
      { value: 'total_revenue', label: 'Revenue' },
    ],
    production: [
      { value: 'record_date', label: 'Date' },
      { value: 'order_number', label: 'Order #' },
      { value: 'planned_quantity', label: 'Planned Qty' },
      { value: 'produced_quantity', label: 'Produced Qty' },
      { value: 'rejected_quantity', label: 'Rejected Qty' },
    ],
    purchasing: [
      { value: 'order_date', label: 'Order Date' },
      { value: 'po_number', label: 'PO #' },
      { value: 'supplier_name', label: 'Supplier' },
      { value: 'purchased_quantity', label: 'Quantity' },
      { value: 'total_cost', label: 'Total Cost' },
    ],
    inventory: [
      { value: 'snapshot_date', label: 'Snapshot Date' },
      { value: 'sku', label: 'SKU' },
      { value: 'available_quantity', label: 'Available Stock' },
      { value: 'reserved_quantity', label: 'Reserved Stock' },
    ],
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const startIdx = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIdx = Math.min(total, page * pageSize);

  const pageNumbers = (): number[] => {
    if (totalPages <= 3) return Array.from({ length: totalPages }, (_, i) => i + 1);
    if (page <= 1) return [1, 2, 3];
    if (page >= totalPages) return [totalPages - 2, totalPages - 1, totalPages];
    return [page - 1, page, page + 1];
  };

  const defaultFormFor = (ent: EntityKey): Record<string, any> => {
    const today = '2026-11-30';
    switch (ent) {
      case 'products':
        return {
          sku: '',
          product_name: '',
          fabric_type: 'Cotton',
          category: 'Woven Cotton',
          item_class: 'Finished Goods',
          color: 'Indigo',
          gsm: 180,
          composition: '100% Combed Cotton',
          unit_cost: 5.2,
          selling_price: 9.5,
          reorder_level: 250,
        };
      case 'customers':
        return {
          customer_code: '',
          customer_name: '',
          customer_type: 'Export Buyer',
          email: '',
          city: 'Lahore',
          region: 'Punjab',
          country: 'Pakistan',
        };
      case 'suppliers':
        return {
          supplier_code: '',
          supplier_name: '',
          supplier_type: 'Yarn Mill',
          raw_material_type: 'Cotton Yarn',
          city: 'Faisalabad',
          region: 'Punjab',
          lead_time_days: 7,
          rating: 4.5,
        };
      case 'factories':
        return {
          factory_code: '',
          factory_name: '',
          location: '',
          city: 'Faisalabad',
          region: 'Punjab',
          capacity_units_day: 12000,
        };
      case 'sales':
        return {
          order_number: `SO-NEW-${Date.now().toString().slice(-5)}`,
          customer_id: lookups?.customers?.[0]?.id || 1,
          factory_id: lookups?.factories?.[0]?.id || 1,
          product_id: lookups?.products?.[0]?.id || 1,
          order_date: today,
          status: 'Fulfilled',
          quantity_sold: 250,
          unit_price: 11.5,
        };
      case 'production':
        return {
          order_number: `PRD-NEW-${Date.now().toString().slice(-5)}`,
          product_id: lookups?.products?.[0]?.id || 1,
          department_id: lookups?.departments?.[0]?.id || 1,
          factory_id: lookups?.factories?.[0]?.id || 1,
          record_date: today,
          planned_quantity: 1000,
          produced_quantity: 960,
          rejected_quantity: 18,
          defect_type: 'Shade Variation',
          production_cost: 4200,
          shift: 'Morning',
        };
      case 'purchasing':
        return {
          po_number: `PO-NEW-${Date.now().toString().slice(-5)}`,
          supplier_id: lookups?.suppliers?.[0]?.id || 1,
          factory_id: lookups?.factories?.[0]?.id || 1,
          product_id: lookups?.products?.[0]?.id || 1,
          order_date: today,
          status: 'Received',
          raw_material_type: 'Raw Cotton',
          purchased_quantity: 1200,
          unit_cost: 3.1,
          shipping_cost: 240,
        };
      case 'inventory':
        return {
          product_id: lookups?.products?.[0]?.id || 1,
          factory_id: lookups?.factories?.[0]?.id || 1,
          snapshot_date: today,
          available_quantity: 850,
          reserved_quantity: 150,
          reorder_level: 250,
        };
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(defaultFormFor(entity));
    setModalOpen(true);
  };

  const openEdit = (row: any) => {
    setEditingId(row.id);
    setForm({ ...row });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId && entity !== 'purchasing') {
        await apiPut(`/manage/${entity}/${editingId}`, form, { sync_etl: syncEtl });
        onToast('success', `Updated ${entity} record #${editingId} in PostgreSQL.`);
      } else {
        await apiPost(`/manage/${entity}`, form, { sync_etl: syncEtl });
        onToast('success', `Created new ${entity} record in PostgreSQL.`);
      }
      setModalOpen(false);
      loadData(entity);
      apiGet<any>('/manage/lookups').then(setLookups).catch(() => {});
      onDataChanged();
    } catch (err: any) {
      onToast('error', err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiDelete(`/manage/${entity}/${deleteTarget.id}`);
      onToast('success', `Deleted record #${deleteTarget.id} from PostgreSQL.`);
      setDeleteTarget(null);
      loadData(entity);
      onDataChanged();
    } catch (err: any) {
      onToast('error', err.message || 'Delete failed due to foreign key references.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await apiImportEntity<any>(entity, file);
      onToast('success', `Imported ${res.inserted} rows (${res.skipped_duplicates} duplicates skipped, ${res.error_count} errors).`);
      loadData(entity);
      onDataChanged();
    } catch (err: any) {
      onToast('error', err.message || 'Import failed');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const activeEntityMeta = ENTITIES.find((e) => e.id === entity)!;
  const inputCls =
    'w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/15 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white';
  const labelCls = 'block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1';

  const productOpts = (lookups?.products || []).map((p: any) => ({ value: String(p.id), label: p.label }));
  const customerOpts = (lookups?.customers || []).map((c: any) => ({ value: String(c.id), label: c.label }));
  const supplierOpts = (lookups?.suppliers || []).map((s: any) => ({ value: String(s.id), label: s.label }));
  const factoryOpts = (lookups?.factories || []).map((f: any) => ({ value: String(f.id), label: f.label }));
  const deptOpts = (lookups?.departments || []).map((d: any) => ({ value: String(d.id), label: d.label }));

  return (
    <div className="space-y-4">
      {/* Entity Tabs + Action Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-1.5">
          <Table2 className="h-4 w-4 text-teal-600 mr-1" />
          {ENTITIES.map((e) => (
            <button
              key={e.id}
              onClick={() => switchEntity(e.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                entity === e.id
                  ? 'bg-slate-900 text-white dark:bg-teal-600'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {e.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeEntityMeta.supportsImport && (
            <>
              <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" onChange={handleImportFile} className="hidden" />
              <button
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Upload className="h-3.5 w-3.5" /> Import CSV/Excel
              </button>
            </>
          )}
          <a
            href={manageExportUrl(entity, 'csv')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </a>
          <a
            href={manageExportUrl(entity, 'xlsx')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Excel
          </a>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-md bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
          >
            <Plus className="h-3.5 w-3.5" /> Add Record
          </button>
        </div>
      </div>

      {/* Data Grid */}
      <ChartCard
        title={`Manage ${activeEntityMeta.label}`}
        subtitle={`Live PostgreSQL OLTP records (${total} total) — all changes persist directly to database`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-40">
              <CustomSelect
                value={sortBy}
                placeholder="Sort By"
                options={SORT_OPTIONS_BY_ENTITY[entity]}
                onChange={(v) => {
                  setSortBy(v);
                  setPage(1);
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                setPage(1);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              title="Toggle Ascending / Descending order"
            >
              {sortDir === 'asc' ? <ArrowUp className="h-3.5 w-3.5 text-teal-600" /> : <ArrowDown className="h-3.5 w-3.5 text-teal-600" />}
              {sortDir === 'asc' ? 'Asc' : 'Desc'}
            </button>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={`Search ${activeEntityMeta.label.toLowerCase()}...`}
                className="rounded-md border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
        }
      >
        {rows.length === 0 && loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
            <span>Loading {activeEntityMeta.label.toLowerCase()} from PostgreSQL...</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">No records found matching your query.</div>
        ) : (
          <div className="relative">
            {showSpinner && (
              <div className="absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden bg-teal-100 dark:bg-teal-950">
                <div className="h-full w-1/3 animate-pulse bg-teal-600" />
              </div>
            )}
            <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800">
                <tr>
                  {entity === 'products' && (
                    <>
                      <SortTh col="sku" label="SKU" />
                      <SortTh col="product_name" label="Product Name" />
                      <SortTh col="fabric_type" label="Fabric" />
                      <SortTh col="category" label="Category" />
                      <SortTh col="gsm" label="GSM" align="right" />
                      <SortTh col="unit_cost" label="Cost" align="right" />
                      <SortTh col="selling_price" label="Price" align="right" />
                      <SortTh col="reorder_level" label="Reorder" align="right" />
                    </>
                  )}
                  {entity === 'customers' && (
                    <>
                      <SortTh col="customer_code" label="Code" />
                      <SortTh col="customer_name" label="Customer Name" />
                      <SortTh col="customer_type" label="Type" />
                      <SortTh col="city" label="City" />
                      <SortTh col="region" label="Region" />
                      <SortTh col="country" label="Country" />
                    </>
                  )}
                  {entity === 'suppliers' && (
                    <>
                      <SortTh col="supplier_code" label="Code" />
                      <SortTh col="supplier_name" label="Supplier Name" />
                      <SortTh col="raw_material_type" label="Material" />
                      <SortTh col="region" label="Region" />
                      <SortTh col="lead_time_days" label="Lead Time" align="right" />
                      <SortTh col="rating" label="Rating" align="right" />
                    </>
                  )}
                  {entity === 'factories' && (
                    <>
                      <SortTh col="factory_code" label="Code" />
                      <SortTh col="factory_name" label="Factory Name" />
                      <SortTh col="location" label="Location" />
                      <SortTh col="city" label="City" />
                      <SortTh col="capacity_units_day" label="Daily Capacity" align="right" />
                    </>
                  )}
                  {entity === 'sales' && (
                    <>
                      <SortTh col="order_date" label="Date" />
                      <SortTh col="order_number" label="Order #" />
                      <SortTh col="customer_name" label="Customer" />
                      <SortTh col="product_name" label="Product" />
                      <SortTh col="quantity_sold" label="Qty" align="right" />
                      <SortTh col="total_revenue" label="Revenue" align="right" />
                      <SortTh col="status" label="Status" />
                    </>
                  )}
                  {entity === 'production' && (
                    <>
                      <SortTh col="record_date" label="Date" />
                      <SortTh col="order_number" label="Order #" />
                      <SortTh col="product_name" label="Product" />
                      <SortTh col="department_name" label="Department" />
                      <SortTh col="planned_quantity" label="Planned" align="right" />
                      <SortTh col="produced_quantity" label="Produced" align="right" />
                      <SortTh col="rejected_quantity" label="Rejected" align="right" />
                    </>
                  )}
                  {entity === 'purchasing' && (
                    <>
                      <SortTh col="order_date" label="Date" />
                      <SortTh col="po_number" label="PO #" />
                      <SortTh col="supplier_name" label="Supplier" />
                      <SortTh col="raw_material_type" label="Material" />
                      <SortTh col="purchased_quantity" label="Qty" align="right" />
                      <SortTh col="total_cost" label="Total Cost" align="right" />
                      <SortTh col="status" label="Status" />
                    </>
                  )}
                  {entity === 'inventory' && (
                    <>
                      <SortTh col="snapshot_date" label="Snapshot" />
                      <SortTh col="sku" label="SKU" />
                      <SortTh col="product_name" label="Product" />
                      <SortTh col="factory_name" label="Factory" />
                      <SortTh col="available_quantity" label="Available" align="right" />
                      <SortTh col="reserved_quantity" label="Reserved" align="right" />
                      <SortTh col="reorder_level" label="Reorder" align="right" />
                    </>
                  )}
                  <th className="sticky right-0 bg-white dark:bg-slate-900 py-2 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    {entity === 'products' && (
                      <>
                        <td className="py-2 pr-3 font-medium text-[11px]">{r.sku}</td>
                        <td className="py-2 pr-3 font-medium">{r.product_name}</td>
                        <td className="py-2 pr-3">{r.fabric_type}</td>
                        <td className="py-2 pr-3 text-slate-500">{r.category}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{r.gsm}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatCurrency(r.unit_cost)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums font-medium">{formatCurrency(r.selling_price)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{r.reorder_level}</td>
                      </>
                    )}
                    {entity === 'customers' && (
                      <>
                        <td className="py-2 pr-3 text-[11px]">{r.customer_code}</td>
                        <td className="py-2 pr-3 font-medium">{r.customer_name}</td>
                        <td className="py-2 pr-3"><StatusBadge label={r.customer_type || 'N/A'} tone="blue" /></td>
                        <td className="py-2 pr-3">{r.city}</td>
                        <td className="py-2 pr-3 text-slate-500">{r.region}</td>
                        <td className="py-2 pr-3">{r.country}</td>
                      </>
                    )}
                    {entity === 'suppliers' && (
                      <>
                        <td className="py-2 pr-3 text-[11px]">{r.supplier_code}</td>
                        <td className="py-2 pr-3 font-medium">{r.supplier_name}</td>
                        <td className="py-2 pr-3">{r.raw_material_type}</td>
                        <td className="py-2 pr-3 text-slate-500">{r.region}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{r.lead_time_days ?? 0}d</td>
                        <td className="py-2 pr-3 text-right tabular-nums font-medium text-emerald-600">{Number(r.rating ?? 0).toFixed(1)}</td>
                      </>
                    )}
                    {entity === 'factories' && (
                      <>
                        <td className="py-2 pr-3 text-[11px]">{r.factory_code}</td>
                        <td className="py-2 pr-3 font-medium">{r.factory_name}</td>
                        <td className="py-2 pr-3 text-slate-500">{r.location}</td>
                        <td className="py-2 pr-3">{r.city}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatNumber(r.capacity_units_day)} u/d</td>
                      </>
                    )}
                    {entity === 'sales' && (
                      <>
                        <td className="py-2 pr-3 tabular-nums">{r.order_date}</td>
                        <td className="py-2 pr-3 text-[11px]">{r.order_number}</td>
                        <td className="py-2 pr-3 font-medium">{r.customer_name}</td>
                        <td className="py-2 pr-3">{r.product_name}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatNumber(r.quantity_sold)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums font-semibold">{formatCurrency(r.total_revenue)}</td>
                        <td className="py-2 pr-3"><StatusBadge label={r.status || 'Fulfilled'} tone="emerald" /></td>
                      </>
                    )}
                    {entity === 'production' && (
                      <>
                        <td className="py-2 pr-3 tabular-nums">{r.record_date}</td>
                        <td className="py-2 pr-3 text-[11px]">{r.order_number}</td>
                        <td className="py-2 pr-3 font-medium">{r.product_name}</td>
                        <td className="py-2 pr-3">{r.department_name}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatNumber(r.planned_quantity)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums font-semibold">{formatNumber(r.produced_quantity)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums text-rose-600">{formatNumber(r.rejected_quantity)}</td>
                      </>
                    )}
                    {entity === 'purchasing' && (
                      <>
                        <td className="py-2 pr-3 tabular-nums">{r.order_date}</td>
                        <td className="py-2 pr-3 text-[11px]">{r.po_number}</td>
                        <td className="py-2 pr-3 font-medium">{r.supplier_name}</td>
                        <td className="py-2 pr-3">{r.raw_material_type}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatNumber(r.purchased_quantity)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums font-semibold">{formatCurrency(r.total_cost)}</td>
                        <td className="py-2 pr-3"><StatusBadge label={r.status || 'Received'} tone="blue" /></td>
                      </>
                    )}
                    {entity === 'inventory' && (
                      <>
                        <td className="py-2 pr-3 tabular-nums">{r.snapshot_date}</td>
                        <td className="py-2 pr-3 text-[11px]">{r.sku}</td>
                        <td className="py-2 pr-3 font-medium">{r.product_name}</td>
                        <td className="py-2 pr-3 text-slate-500">{r.factory_name}</td>
                        <td className="py-2 pr-3 text-right tabular-nums font-semibold">{formatNumber(r.available_quantity)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatNumber(r.reserved_quantity)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatNumber(r.reorder_level)}</td>
                      </>
                    )}
                    <td className="sticky right-0 bg-white dark:bg-slate-900 py-2 pl-3 text-right whitespace-nowrap">
                      {entity !== 'purchasing' && (
                        <button
                          onClick={() => openEdit(r)}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800 mr-1"
                          title="Edit record"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => setDeleteTarget(r)}
                        className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                        title="Delete record"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        )}

        {/* Enterprise Pagination Footer */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-4">
            <span className="tabular-nums text-[13px]">
              Showing <strong className="text-slate-900 dark:text-white">{startIdx}–{endIdx}</strong> of{' '}
              <strong className="text-slate-900 dark:text-white">{formatNumber(total)}</strong> records
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[13px]">Rows per page:</span>
              <div className="w-36">
                <CustomSelect
                  direction="up"
                  value={String(pageSize)}
                  options={[
                    { value: '10', label: '10 / page' },
                    { value: '25', label: '25 / page' },
                    { value: '50', label: '50 / page' },
                    { value: '100', label: '100 / page' },
                    { value: '250', label: '250 / page' },
                  ]}
                  onChange={(v) => {
                    setPageSize(Number(v));
                    setPage(1);
                  }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 hover:bg-slate-50 disabled:opacity-35 dark:border-slate-700 dark:hover:bg-slate-800 transition-colors"
              title="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            {pageNumbers().map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => setPage(num)}
                className={`flex h-9 min-w-[36px] items-center justify-center rounded-md px-3 text-sm font-medium tabular-nums transition-colors duration-150 ${
                  page === num
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'border border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
                }`}
              >
                {num}
              </button>
            ))}

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 hover:bg-slate-50 disabled:opacity-35 dark:border-slate-700 dark:hover:bg-slate-800 transition-colors"
              title="Next page"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </ChartCard>

      {/* Add / Edit Form Modal — 100% Custom Theme-Matched Controls */}
      <Modal
        open={modalOpen}
        title={editingId ? `Edit ${activeEntityMeta.label} (#${editingId})` : `Add New ${activeEntityMeta.label}`}
        subtitle="Validated form — persists directly to PostgreSQL OLTP"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          {entity === 'products' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className={labelCls}>SKU *</label><input required className={inputCls} value={form.sku || ''} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="TEX-COT-099" /></div>
              <div><label className={labelCls}>Product Name *</label><input required className={inputCls} value={form.product_name || ''} onChange={(e) => setForm({ ...form, product_name: e.target.value })} placeholder="Navy Cotton Twill 220GSM" /></div>
              <div>
                <label className={labelCls}>Fabric Type *</label>
                <CustomSelect
                  value={form.fabric_type || 'Cotton'}
                  options={['Cotton', 'Denim', 'Polyester', 'Linen', 'Blended'].map((v) => ({ value: v, label: v }))}
                  onChange={(v) => setForm({ ...form, fabric_type: v })}
                />
              </div>
              <div><label className={labelCls}>Category *</label><input required className={inputCls} value={form.category || ''} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
              <div>
                <label className={labelCls}>Item Class *</label>
                <CustomSelect
                  value={form.item_class || 'Finished Goods'}
                  options={[{ value: 'Finished Goods', label: 'Finished Goods' }, { value: 'Raw Material', label: 'Raw Material' }]}
                  onChange={(v) => setForm({ ...form, item_class: v })}
                />
              </div>
              <div><label className={labelCls}>Color *</label><input required className={inputCls} value={form.color || ''} onChange={(e) => setForm({ ...form, color: e.target.value })} /></div>
              <div><label className={labelCls}>GSM (1–2000) *</label><input required type="number" min={1} max={2000} className={inputCls} value={form.gsm ?? 180} onChange={(e) => setForm({ ...form, gsm: Number(e.target.value) })} /></div>
              <div><label className={labelCls}>Composition *</label><input required className={inputCls} value={form.composition || ''} onChange={(e) => setForm({ ...form, composition: e.target.value })} /></div>
              <div><label className={labelCls}>Unit Cost ($) *</label><input required type="number" step="0.01" min={0} className={inputCls} value={form.unit_cost ?? 0} onChange={(e) => setForm({ ...form, unit_cost: Number(e.target.value) })} /></div>
              <div><label className={labelCls}>Selling Price ($) *</label><input required type="number" step="0.01" min={0} className={inputCls} value={form.selling_price ?? 0} onChange={(e) => setForm({ ...form, selling_price: Number(e.target.value) })} /></div>
              <div><label className={labelCls}>Reorder Level *</label><input required type="number" min={0} className={inputCls} value={form.reorder_level ?? 250} onChange={(e) => setForm({ ...form, reorder_level: Number(e.target.value) })} /></div>
            </div>
          )}

          {entity === 'customers' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className={labelCls}>Customer Code *</label><input required className={inputCls} value={form.customer_code || ''} onChange={(e) => setForm({ ...form, customer_code: e.target.value })} placeholder="CUST-099" /></div>
              <div><label className={labelCls}>Customer Name *</label><input required className={inputCls} value={form.customer_name || ''} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} /></div>
              <div>
                <label className={labelCls}>Customer Type *</label>
                <CustomSelect
                  value={form.customer_type || 'Export Buyer'}
                  options={['Export Buyer', 'Wholesale', 'Retail Chain', 'Apparel Brand'].map((v) => ({ value: v, label: v }))}
                  onChange={(v) => setForm({ ...form, customer_type: v })}
                />
              </div>
              <div><label className={labelCls}>Email</label><input type="email" className={inputCls} value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
              <div><label className={labelCls}>City *</label><input required className={inputCls} value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
              <div><label className={labelCls}>Region *</label><input required className={inputCls} value={form.region || ''} onChange={(e) => setForm({ ...form, region: e.target.value })} /></div>
              <div><label className={labelCls}>Country *</label><input required className={inputCls} value={form.country || ''} onChange={(e) => setForm({ ...form, country: e.target.value })} /></div>
            </div>
          )}

          {entity === 'suppliers' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className={labelCls}>Supplier Code *</label><input required className={inputCls} value={form.supplier_code || ''} onChange={(e) => setForm({ ...form, supplier_code: e.target.value })} placeholder="SUP-099" /></div>
              <div><label className={labelCls}>Supplier Name *</label><input required className={inputCls} value={form.supplier_name || ''} onChange={(e) => setForm({ ...form, supplier_name: e.target.value })} /></div>
              <div>
                <label className={labelCls}>Supplier Type *</label>
                <CustomSelect
                  value={form.supplier_type || 'Yarn Mill'}
                  options={['Yarn Mill', 'Fiber Mill', 'Chemical Supplier', 'Synthetic Producer', 'Export Mill', 'Specialty Yarn'].map((v) => ({ value: v, label: v }))}
                  onChange={(v) => setForm({ ...form, supplier_type: v })}
                />
              </div>
              <div><label className={labelCls}>Raw Material *</label><input required className={inputCls} value={form.raw_material_type || ''} onChange={(e) => setForm({ ...form, raw_material_type: e.target.value })} /></div>
              <div><label className={labelCls}>City *</label><input required className={inputCls} value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
              <div><label className={labelCls}>Region *</label><input required className={inputCls} value={form.region || ''} onChange={(e) => setForm({ ...form, region: e.target.value })} /></div>
              <div><label className={labelCls}>Lead Time (days) *</label><input required type="number" min={0} className={inputCls} value={form.lead_time_days ?? 7} onChange={(e) => setForm({ ...form, lead_time_days: Number(e.target.value) })} /></div>
              <div><label className={labelCls}>Rating (0–5) *</label><input required type="number" step="0.1" min={0} max={5} className={inputCls} value={form.rating ?? 4.5} onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })} /></div>
            </div>
          )}

          {entity === 'factories' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className={labelCls}>Factory Code *</label><input required className={inputCls} value={form.factory_code || ''} onChange={(e) => setForm({ ...form, factory_code: e.target.value })} placeholder="FAC-06" /></div>
              <div><label className={labelCls}>Factory Name *</label><input required className={inputCls} value={form.factory_name || ''} onChange={(e) => setForm({ ...form, factory_name: e.target.value })} /></div>
              <div><label className={labelCls}>Location *</label><input required className={inputCls} value={form.location || ''} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
              <div><label className={labelCls}>City *</label><input required className={inputCls} value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
              <div><label className={labelCls}>Region *</label><input required className={inputCls} value={form.region || ''} onChange={(e) => setForm({ ...form, region: e.target.value })} /></div>
              <div><label className={labelCls}>Daily Capacity *</label><input required type="number" min={1} className={inputCls} value={form.capacity_units_day ?? 10000} onChange={(e) => setForm({ ...form, capacity_units_day: Number(e.target.value) })} /></div>
            </div>
          )}

          {entity === 'sales' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className={labelCls}>Order Number *</label><input required className={inputCls} value={form.order_number || ''} onChange={(e) => setForm({ ...form, order_number: e.target.value })} /></div>
              <div>
                <label className={labelCls}>Order Date *</label>
                <CustomDatePicker value={form.order_date || '2026-11-30'} onChange={(d) => setForm({ ...form, order_date: d })} />
              </div>
              <div>
                <label className={labelCls}>Customer *</label>
                <CustomSelect searchable value={String(form.customer_id || 1)} options={customerOpts} onChange={(v) => setForm({ ...form, customer_id: Number(v) })} />
              </div>
              <div>
                <label className={labelCls}>Factory *</label>
                <CustomSelect value={String(form.factory_id || 1)} options={factoryOpts} onChange={(v) => setForm({ ...form, factory_id: Number(v) })} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Product *</label>
                <CustomSelect searchable value={String(form.product_id || 1)} options={productOpts} onChange={(v) => setForm({ ...form, product_id: Number(v) })} />
              </div>
              <div><label className={labelCls}>Quantity Sold *</label><input required type="number" min={1} className={inputCls} value={form.quantity_sold ?? 100} onChange={(e) => setForm({ ...form, quantity_sold: Number(e.target.value) })} /></div>
              <div><label className={labelCls}>Unit Price ($) *</label><input required type="number" step="0.01" min={0} className={inputCls} value={form.unit_price ?? 10} onChange={(e) => setForm({ ...form, unit_price: Number(e.target.value) })} /></div>
              <div>
                <label className={labelCls}>Status *</label>
                <CustomSelect
                  value={form.status || 'Fulfilled'}
                  options={['Fulfilled', 'Shipped', 'Processing', 'Pending'].map((v) => ({ value: v, label: v }))}
                  onChange={(v) => setForm({ ...form, status: v })}
                />
              </div>
            </div>
          )}

          {entity === 'production' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className={labelCls}>Order Number *</label><input required className={inputCls} value={form.order_number || ''} onChange={(e) => setForm({ ...form, order_number: e.target.value })} /></div>
              <div>
                <label className={labelCls}>Record Date *</label>
                <CustomDatePicker value={form.record_date || '2026-11-30'} onChange={(d) => setForm({ ...form, record_date: d })} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Product *</label>
                <CustomSelect searchable value={String(form.product_id || 1)} options={productOpts} onChange={(v) => setForm({ ...form, product_id: Number(v) })} />
              </div>
              <div>
                <label className={labelCls}>Department *</label>
                <CustomSelect value={String(form.department_id || 1)} options={deptOpts} onChange={(v) => setForm({ ...form, department_id: Number(v) })} />
              </div>
              <div>
                <label className={labelCls}>Factory *</label>
                <CustomSelect value={String(form.factory_id || 1)} options={factoryOpts} onChange={(v) => setForm({ ...form, factory_id: Number(v) })} />
              </div>
              <div><label className={labelCls}>Planned Qty *</label><input required type="number" min={1} className={inputCls} value={form.planned_quantity ?? 1000} onChange={(e) => setForm({ ...form, planned_quantity: Number(e.target.value) })} /></div>
              <div><label className={labelCls}>Produced Qty *</label><input required type="number" min={0} className={inputCls} value={form.produced_quantity ?? 950} onChange={(e) => setForm({ ...form, produced_quantity: Number(e.target.value) })} /></div>
              <div><label className={labelCls}>Rejected Qty *</label><input required type="number" min={0} className={inputCls} value={form.rejected_quantity ?? 0} onChange={(e) => setForm({ ...form, rejected_quantity: Number(e.target.value) })} /></div>
              <div><label className={labelCls}>Production Cost ($) *</label><input required type="number" step="0.01" min={0} className={inputCls} value={form.production_cost ?? 0} onChange={(e) => setForm({ ...form, production_cost: Number(e.target.value) })} /></div>
            </div>
          )}

          {entity === 'purchasing' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className={labelCls}>PO Number *</label><input required className={inputCls} value={form.po_number || ''} onChange={(e) => setForm({ ...form, po_number: e.target.value })} /></div>
              <div>
                <label className={labelCls}>Order Date *</label>
                <CustomDatePicker value={form.order_date || '2026-11-30'} onChange={(d) => setForm({ ...form, order_date: d })} />
              </div>
              <div>
                <label className={labelCls}>Supplier *</label>
                <CustomSelect searchable value={String(form.supplier_id || 1)} options={supplierOpts} onChange={(v) => setForm({ ...form, supplier_id: Number(v) })} />
              </div>
              <div>
                <label className={labelCls}>Factory *</label>
                <CustomSelect value={String(form.factory_id || 1)} options={factoryOpts} onChange={(v) => setForm({ ...form, factory_id: Number(v) })} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Product *</label>
                <CustomSelect searchable value={String(form.product_id || 1)} options={productOpts} onChange={(v) => setForm({ ...form, product_id: Number(v) })} />
              </div>
              <div><label className={labelCls}>Raw Material Type *</label><input required className={inputCls} value={form.raw_material_type || ''} onChange={(e) => setForm({ ...form, raw_material_type: e.target.value })} /></div>
              <div><label className={labelCls}>Quantity *</label><input required type="number" min={1} className={inputCls} value={form.purchased_quantity ?? 500} onChange={(e) => setForm({ ...form, purchased_quantity: Number(e.target.value) })} /></div>
              <div><label className={labelCls}>Unit Cost ($) *</label><input required type="number" step="0.01" min={0} className={inputCls} value={form.unit_cost ?? 3} onChange={(e) => setForm({ ...form, unit_cost: Number(e.target.value) })} /></div>
            </div>
          )}

          {entity === 'inventory' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelCls}>Product *</label>
                <CustomSelect searchable value={String(form.product_id || 1)} options={productOpts} onChange={(v) => setForm({ ...form, product_id: Number(v) })} />
              </div>
              <div>
                <label className={labelCls}>Factory *</label>
                <CustomSelect value={String(form.factory_id || 1)} options={factoryOpts} onChange={(v) => setForm({ ...form, factory_id: Number(v) })} />
              </div>
              <div>
                <label className={labelCls}>Snapshot Date *</label>
                <CustomDatePicker value={form.snapshot_date || '2026-11-30'} onChange={(d) => setForm({ ...form, snapshot_date: d })} />
              </div>
              <div><label className={labelCls}>Available Qty *</label><input required type="number" min={0} className={inputCls} value={form.available_quantity ?? 500} onChange={(e) => setForm({ ...form, available_quantity: Number(e.target.value) })} /></div>
              <div><label className={labelCls}>Reserved Qty *</label><input required type="number" min={0} className={inputCls} value={form.reserved_quantity ?? 50} onChange={(e) => setForm({ ...form, reserved_quantity: Number(e.target.value) })} /></div>
              <div><label className={labelCls}>Reorder Level *</label><input required type="number" min={0} className={inputCls} value={form.reorder_level ?? 250} onChange={(e) => setForm({ ...form, reorder_level: Number(e.target.value) })} /></div>
            </div>
          )}

          <label className="flex items-center gap-2 pt-1 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input type="checkbox" checked={syncEtl} onChange={(e) => setSyncEtl(e.target.checked)} className="rounded border-slate-300 text-teal-600" />
            Automatically synchronize changes into Star Schema Data Warehouse (ETL)
          </label>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3.5 dark:border-slate-800">
            <button type="button" onClick={() => setForm(defaultFormFor(entity))} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300">
              Clear
            </button>
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-md bg-teal-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50">
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Record'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal open={!!deleteTarget} title="Confirm Record Deletion" onClose={() => setDeleteTarget(null)}>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Are you sure you want to permanently delete record <strong>#{deleteTarget?.id}</strong> from{' '}
          <strong>{activeEntityMeta.label}</strong>?
          {(entity === 'products' || entity === 'customers' || entity === 'suppliers' || entity === 'factories') && (
            <span className="block mt-2 text-amber-700 dark:text-amber-400">
              Note: PostgreSQL referential integrity blocks deleting master records that are already referenced by existing orders or inventory snapshots. Newly created unreferenced records or transactional orders delete immediately.
            </span>
          )}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={() => setDeleteTarget(null)} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium dark:border-slate-700">
            Cancel
          </button>
          <button
            disabled={deleting}
            onClick={confirmDelete}
            className="rounded-md bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            {deleting ? 'Deleting...' : 'Delete Permanently'}
          </button>
        </div>
      </Modal>
    </div>
  );
};
