import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import { ChartCard, Modal, StatusBadge } from '../components/ui';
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
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [lookups, setLookups] = useState<any>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [syncEtl, setSyncEtl] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadData = () => {
    setLoading(true);
    apiGet<any>(`/manage/${entity}`, { page, page_size: 12, search: search || undefined })
      .then((res) => {
        setRows(res.items || []);
        setTotal(res.total || 0);
      })
      .catch((err) => onToast('error', err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    apiGet<any>('/manage/lookups').then(setLookups).catch(() => {});
  }, []);

  useEffect(() => {
    loadData();
  }, [entity, page, search]);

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
        onToast('success', `Updated ${entity.slice(0, -1)} record #${editingId} in PostgreSQL.`);
      } else {
        await apiPost(`/manage/${entity}`, form, { sync_etl: syncEtl });
        onToast('success', `Created new ${entity} record in PostgreSQL.`);
      }
      setModalOpen(false);
      loadData();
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
    try {
      await apiDelete(`/manage/${entity}/${deleteTarget.id}`);
      onToast('success', `Deleted record #${deleteTarget.id}.`);
      setDeleteTarget(null);
      loadData();
      onDataChanged();
    } catch (err: any) {
      onToast('error', err.message || 'Delete failed');
      setDeleteTarget(null);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await apiImportEntity<any>(entity, file);
      onToast('success', `Imported ${res.inserted} rows (${res.skipped_duplicates} duplicates skipped, ${res.error_count} errors).`);
      loadData();
      onDataChanged();
    } catch (err: any) {
      onToast('error', err.message || 'Import failed');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const activeEntityMeta = ENTITIES.find((e) => e.id === entity)!;
  const inputCls =
    'w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white';
  const labelCls = 'block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1';

  return (
    <div className="space-y-4">
      {/* Entity Tabs + Action Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-1.5">
          <Table2 className="h-4 w-4 text-teal-600 mr-1" />
          {ENTITIES.map((e) => (
            <button
              key={e.id}
              onClick={() => {
                setEntity(e.id);
                setPage(1);
                setSearch('');
              }}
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
        }
      >
        {loading ? (
          <div className="py-10 text-center text-xs text-slate-500">Loading operational records...</div>
        ) : rows.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">No records found matching your query.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800">
                <tr>
                  {entity === 'products' && (
                    <>
                      <th className="py-2 pr-3">SKU</th>
                      <th className="py-2 pr-3">Product Name</th>
                      <th className="py-2 pr-3">Fabric</th>
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3 text-right">GSM</th>
                      <th className="py-2 pr-3 text-right">Cost</th>
                      <th className="py-2 pr-3 text-right">Price</th>
                      <th className="py-2 pr-3 text-right">Reorder</th>
                    </>
                  )}
                  {entity === 'customers' && (
                    <>
                      <th className="py-2 pr-3">Code</th>
                      <th className="py-2 pr-3">Customer Name</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">City</th>
                      <th className="py-2 pr-3">Region</th>
                      <th className="py-2 pr-3">Country</th>
                    </>
                  )}
                  {entity === 'suppliers' && (
                    <>
                      <th className="py-2 pr-3">Code</th>
                      <th className="py-2 pr-3">Supplier Name</th>
                      <th className="py-2 pr-3">Material</th>
                      <th className="py-2 pr-3">Region</th>
                      <th className="py-2 pr-3 text-right">Lead Time</th>
                      <th className="py-2 pr-3 text-right">Rating</th>
                    </>
                  )}
                  {entity === 'factories' && (
                    <>
                      <th className="py-2 pr-3">Code</th>
                      <th className="py-2 pr-3">Factory Name</th>
                      <th className="py-2 pr-3">Location</th>
                      <th className="py-2 pr-3">City</th>
                      <th className="py-2 pr-3 text-right">Daily Capacity</th>
                    </>
                  )}
                  {entity === 'sales' && (
                    <>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Order #</th>
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 pr-3 text-right">Qty</th>
                      <th className="py-2 pr-3 text-right">Revenue</th>
                      <th className="py-2 pr-3">Status</th>
                    </>
                  )}
                  {entity === 'production' && (
                    <>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Order #</th>
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 pr-3">Department</th>
                      <th className="py-2 pr-3 text-right">Planned</th>
                      <th className="py-2 pr-3 text-right">Produced</th>
                      <th className="py-2 pr-3 text-right">Rejected</th>
                    </>
                  )}
                  {entity === 'purchasing' && (
                    <>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">PO #</th>
                      <th className="py-2 pr-3">Supplier</th>
                      <th className="py-2 pr-3">Material</th>
                      <th className="py-2 pr-3 text-right">Qty</th>
                      <th className="py-2 pr-3 text-right">Total Cost</th>
                      <th className="py-2 pr-3">Status</th>
                    </>
                  )}
                  {entity === 'inventory' && (
                    <>
                      <th className="py-2 pr-3">Snapshot</th>
                      <th className="py-2 pr-3">SKU</th>
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 pr-3">Factory</th>
                      <th className="py-2 pr-3 text-right">Available</th>
                      <th className="py-2 pr-3 text-right">Reserved</th>
                      <th className="py-2 pr-3 text-right">Reorder</th>
                    </>
                  )}
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    {entity === 'products' && (
                      <>
                        <td className="py-2 pr-3 font-mono text-[11px]">{r.sku}</td>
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
                        <td className="py-2 pr-3 font-mono text-[11px]">{r.customer_code}</td>
                        <td className="py-2 pr-3 font-medium">{r.customer_name}</td>
                        <td className="py-2 pr-3"><StatusBadge label={r.customer_type} tone="blue" /></td>
                        <td className="py-2 pr-3">{r.city}</td>
                        <td className="py-2 pr-3 text-slate-500">{r.region}</td>
                        <td className="py-2 pr-3">{r.country}</td>
                      </>
                    )}
                    {entity === 'suppliers' && (
                      <>
                        <td className="py-2 pr-3 font-mono text-[11px]">{r.supplier_code}</td>
                        <td className="py-2 pr-3 font-medium">{r.supplier_name}</td>
                        <td className="py-2 pr-3">{r.raw_material_type}</td>
                        <td className="py-2 pr-3 text-slate-500">{r.region}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{r.lead_time_days}d</td>
                        <td className="py-2 pr-3 text-right tabular-nums font-medium text-emerald-600">{r.rating.toFixed(1)}</td>
                      </>
                    )}
                    {entity === 'factories' && (
                      <>
                        <td className="py-2 pr-3 font-mono text-[11px]">{r.factory_code}</td>
                        <td className="py-2 pr-3 font-medium">{r.factory_name}</td>
                        <td className="py-2 pr-3 text-slate-500">{r.location}</td>
                        <td className="py-2 pr-3">{r.city}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatNumber(r.capacity_units_day)} u/d</td>
                      </>
                    )}
                    {entity === 'sales' && (
                      <>
                        <td className="py-2 pr-3 tabular-nums">{r.order_date}</td>
                        <td className="py-2 pr-3 font-mono text-[11px]">{r.order_number}</td>
                        <td className="py-2 pr-3 font-medium">{r.customer_name}</td>
                        <td className="py-2 pr-3">{r.product_name}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatNumber(r.quantity_sold)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums font-semibold">{formatCurrency(r.total_revenue)}</td>
                        <td className="py-2 pr-3"><StatusBadge label={r.status} tone="emerald" /></td>
                      </>
                    )}
                    {entity === 'production' && (
                      <>
                        <td className="py-2 pr-3 tabular-nums">{r.record_date}</td>
                        <td className="py-2 pr-3 font-mono text-[11px]">{r.order_number}</td>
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
                        <td className="py-2 pr-3 font-mono text-[11px]">{r.po_number}</td>
                        <td className="py-2 pr-3 font-medium">{r.supplier_name}</td>
                        <td className="py-2 pr-3">{r.raw_material_type}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatNumber(r.purchased_quantity)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums font-semibold">{formatCurrency(r.total_cost)}</td>
                        <td className="py-2 pr-3"><StatusBadge label={r.status} tone="blue" /></td>
                      </>
                    )}
                    {entity === 'inventory' && (
                      <>
                        <td className="py-2 pr-3 tabular-nums">{r.snapshot_date}</td>
                        <td className="py-2 pr-3 font-mono text-[11px]">{r.sku}</td>
                        <td className="py-2 pr-3 font-medium">{r.product_name}</td>
                        <td className="py-2 pr-3 text-slate-500">{r.factory_name}</td>
                        <td className="py-2 pr-3 text-right tabular-nums font-semibold">{formatNumber(r.available_quantity)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatNumber(r.reserved_quantity)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatNumber(r.reorder_level)}</td>
                      </>
                    )}
                    <td className="py-2 text-right whitespace-nowrap">
                      {entity !== 'purchasing' && (
                        <button
                          onClick={() => openEdit(r)}
                          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800 mr-1"
                          title="Edit record"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => setDeleteTarget(r)}
                        className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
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
        )}

        <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
          <span>
            Page {page} of {Math.max(1, Math.ceil(total / 12))} ({total} records)
          </span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded-md border border-slate-200 px-3 py-1 disabled:opacity-40 dark:border-slate-700">
              Previous
            </button>
            <button disabled={page * 12 >= total} onClick={() => setPage((p) => p + 1)} className="rounded-md border border-slate-200 px-3 py-1 disabled:opacity-40 dark:border-slate-700">
              Next
            </button>
          </div>
        </div>
      </ChartCard>

      {/* Add / Edit Form Modal */}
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
              <div><label className={labelCls}>Fabric Type *</label><select className={inputCls} value={form.fabric_type || 'Cotton'} onChange={(e) => setForm({ ...form, fabric_type: e.target.value })}><option>Cotton</option><option>Denim</option><option>Polyester</option><option>Linen</option><option>Blended</option></select></div>
              <div><label className={labelCls}>Category *</label><input required className={inputCls} value={form.category || ''} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
              <div><label className={labelCls}>Item Class *</label><select className={inputCls} value={form.item_class || 'Finished Goods'} onChange={(e) => setForm({ ...form, item_class: e.target.value })}><option>Finished Goods</option><option>Raw Material</option></select></div>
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
              <div><label className={labelCls}>Customer Type *</label><select className={inputCls} value={form.customer_type || 'Export Buyer'} onChange={(e) => setForm({ ...form, customer_type: e.target.value })}><option>Export Buyer</option><option>Wholesale</option><option>Retail Chain</option><option>Apparel Brand</option></select></div>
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
              <div><label className={labelCls}>Supplier Type *</label><input required className={inputCls} value={form.supplier_type || ''} onChange={(e) => setForm({ ...form, supplier_type: e.target.value })} /></div>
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
              <div><label className={labelCls}>Order Date *</label><input required type="date" className={inputCls} value={form.order_date || ''} onChange={(e) => setForm({ ...form, order_date: e.target.value })} /></div>
              <div><label className={labelCls}>Customer *</label><select className={inputCls} value={form.customer_id || 1} onChange={(e) => setForm({ ...form, customer_id: Number(e.target.value) })}>{(lookups?.customers || []).map((c: any) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></div>
              <div><label className={labelCls}>Factory *</label><select className={inputCls} value={form.factory_id || 1} onChange={(e) => setForm({ ...form, factory_id: Number(e.target.value) })}>{(lookups?.factories || []).map((f: any) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></div>
              <div className="sm:col-span-2"><label className={labelCls}>Product *</label><select className={inputCls} value={form.product_id || 1} onChange={(e) => setForm({ ...form, product_id: Number(e.target.value) })}>{(lookups?.products || []).map((p: any) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></div>
              <div><label className={labelCls}>Quantity Sold *</label><input required type="number" min={1} className={inputCls} value={form.quantity_sold ?? 100} onChange={(e) => setForm({ ...form, quantity_sold: Number(e.target.value) })} /></div>
              <div><label className={labelCls}>Unit Price ($) *</label><input required type="number" step="0.01" min={0} className={inputCls} value={form.unit_price ?? 10} onChange={(e) => setForm({ ...form, unit_price: Number(e.target.value) })} /></div>
              <div><label className={labelCls}>Status *</label><select className={inputCls} value={form.status || 'Fulfilled'} onChange={(e) => setForm({ ...form, status: e.target.value })}><option>Fulfilled</option><option>Shipped</option><option>Processing</option><option>Pending</option></select></div>
            </div>
          )}

          {entity === 'production' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className={labelCls}>Order Number *</label><input required className={inputCls} value={form.order_number || ''} onChange={(e) => setForm({ ...form, order_number: e.target.value })} /></div>
              <div><label className={labelCls}>Record Date *</label><input required type="date" className={inputCls} value={form.record_date || ''} onChange={(e) => setForm({ ...form, record_date: e.target.value })} /></div>
              <div className="sm:col-span-2"><label className={labelCls}>Product *</label><select className={inputCls} value={form.product_id || 1} onChange={(e) => setForm({ ...form, product_id: Number(e.target.value) })}>{(lookups?.products || []).map((p: any) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></div>
              <div><label className={labelCls}>Department *</label><select className={inputCls} value={form.department_id || 1} onChange={(e) => setForm({ ...form, department_id: Number(e.target.value) })}>{(lookups?.departments || []).map((d: any) => <option key={d.id} value={d.id}>{d.label}</option>)}</select></div>
              <div><label className={labelCls}>Factory *</label><select className={inputCls} value={form.factory_id || 1} onChange={(e) => setForm({ ...form, factory_id: Number(e.target.value) })}>{(lookups?.factories || []).map((f: any) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></div>
              <div><label className={labelCls}>Planned Qty *</label><input required type="number" min={1} className={inputCls} value={form.planned_quantity ?? 1000} onChange={(e) => setForm({ ...form, planned_quantity: Number(e.target.value) })} /></div>
              <div><label className={labelCls}>Produced Qty *</label><input required type="number" min={0} className={inputCls} value={form.produced_quantity ?? 950} onChange={(e) => setForm({ ...form, produced_quantity: Number(e.target.value) })} /></div>
              <div><label className={labelCls}>Rejected Qty *</label><input required type="number" min={0} className={inputCls} value={form.rejected_quantity ?? 0} onChange={(e) => setForm({ ...form, rejected_quantity: Number(e.target.value) })} /></div>
              <div><label className={labelCls}>Production Cost ($) *</label><input required type="number" step="0.01" min={0} className={inputCls} value={form.production_cost ?? 0} onChange={(e) => setForm({ ...form, production_cost: Number(e.target.value) })} /></div>
            </div>
          )}

          {entity === 'purchasing' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className={labelCls}>PO Number *</label><input required className={inputCls} value={form.po_number || ''} onChange={(e) => setForm({ ...form, po_number: e.target.value })} /></div>
              <div><label className={labelCls}>Order Date *</label><input required type="date" className={inputCls} value={form.order_date || ''} onChange={(e) => setForm({ ...form, order_date: e.target.value })} /></div>
              <div><label className={labelCls}>Supplier *</label><select className={inputCls} value={form.supplier_id || 1} onChange={(e) => setForm({ ...form, supplier_id: Number(e.target.value) })}>{(lookups?.suppliers || []).map((s: any) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></div>
              <div><label className={labelCls}>Factory *</label><select className={inputCls} value={form.factory_id || 1} onChange={(e) => setForm({ ...form, factory_id: Number(e.target.value) })}>{(lookups?.factories || []).map((f: any) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></div>
              <div><label className={labelCls}>Product *</label><select className={inputCls} value={form.product_id || 1} onChange={(e) => setForm({ ...form, product_id: Number(e.target.value) })}>{(lookups?.products || []).map((p: any) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></div>
              <div><label className={labelCls}>Raw Material Type *</label><input required className={inputCls} value={form.raw_material_type || ''} onChange={(e) => setForm({ ...form, raw_material_type: e.target.value })} /></div>
              <div><label className={labelCls}>Quantity *</label><input required type="number" min={1} className={inputCls} value={form.purchased_quantity ?? 500} onChange={(e) => setForm({ ...form, purchased_quantity: Number(e.target.value) })} /></div>
              <div><label className={labelCls}>Unit Cost ($) *</label><input required type="number" step="0.01" min={0} className={inputCls} value={form.unit_cost ?? 3} onChange={(e) => setForm({ ...form, unit_cost: Number(e.target.value) })} /></div>
            </div>
          )}

          {entity === 'inventory' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2"><label className={labelCls}>Product *</label><select className={inputCls} value={form.product_id || 1} onChange={(e) => setForm({ ...form, product_id: Number(e.target.value) })}>{(lookups?.products || []).map((p: any) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></div>
              <div><label className={labelCls}>Factory *</label><select className={inputCls} value={form.factory_id || 1} onChange={(e) => setForm({ ...form, factory_id: Number(e.target.value) })}>{(lookups?.factories || []).map((f: any) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></div>
              <div><label className={labelCls}>Snapshot Date *</label><input required type="date" className={inputCls} value={form.snapshot_date || ''} onChange={(e) => setForm({ ...form, snapshot_date: e.target.value })} /></div>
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
          <strong className="font-mono">{entity}</strong>? This action modifies the PostgreSQL operational database.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={() => setDeleteTarget(null)} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium dark:border-slate-700">
            Cancel
          </button>
          <button onClick={confirmDelete} className="rounded-md bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700">
            Delete Permanently
          </button>
        </div>
      </Modal>
    </div>
  );
};
