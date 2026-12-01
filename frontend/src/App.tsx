import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from './layouts/AppShell';
import { ToastContainer } from './components/ui';
import { OverviewPage } from './pages/OverviewPage';
import { ProductionPage } from './pages/ProductionPage';
import { SalesPage } from './pages/SalesPage';
import { InventoryPage } from './pages/InventoryPage';
import { PurchasingPage } from './pages/PurchasingPage';
import { DataManagementPage } from './pages/DataManagementPage';
import { WarehousePage } from './pages/WarehousePage';
import { EtlPage } from './pages/EtlPage';
import { SourcesPage } from './pages/SourcesPage';
import { ReportsPage, SettingsPage } from './pages/ReportsSettingsPages';
import { apiGet } from './services/api';
import type { FilterOptions, GlobalFilters, NavPage, ToastMessage } from './types';

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>('overview');
  const [darkMode, setDarkMode] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [filters, setFilters] = useState<GlobalFilters>({
    startDate: '2025-12-01',
    endDate: '2026-11-30',
    category: '',
    factoryId: '',
    departmentId: '',
    productId: '',
    customerId: '',
    supplierId: '',
  });
  const [filterOptions, setFilterOptions] = useState<FilterOptions | null>(null);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [lastEtlStatus, setLastEtlStatus] = useState('READY');
  const [dbEngine, setDbEngine] = useState('postgresql');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4500);
  }, []);

  const refreshGlobalMeta = useCallback(() => {
    apiGet<any>('/health')
      .then((h) => setDbEngine(h?.dw_engine || 'postgresql'))
      .catch(() => {});
    apiGet<FilterOptions>('/dashboard/filters').then(setFilterOptions).catch(() => {});
    apiGet<any>('/inventory/analytics')
      .then((res) => setLowStockCount(res?.kpis?.low_stock_count || 0))
      .catch(() => {});
    apiGet<any>('/etl/status')
      .then((res) => setLastEtlStatus(res?.pipeline_status || 'IDLE'))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshGlobalMeta();
  }, [refreshGlobalMeta]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  return (
    <>
      <AppShell
        activePage={activePage}
        onNavigate={setActivePage}
        filters={filters}
        onFiltersChange={setFilters}
        globalSearch={globalSearch}
        onGlobalSearchChange={setGlobalSearch}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        lowStockCount={lowStockCount}
        lastEtlStatus={lastEtlStatus}
        dbEngine={dbEngine}
      >
        {activePage === 'overview' && (
          <OverviewPage filters={filters} filterOptions={filterOptions} onFiltersChange={setFilters} />
        )}
        {activePage === 'production' && <ProductionPage filters={filters} globalSearch={globalSearch} />}
        {activePage === 'sales' && <SalesPage filters={filters} globalSearch={globalSearch} />}
        {activePage === 'inventory' && <InventoryPage filters={filters} globalSearch={globalSearch} />}
        {activePage === 'purchasing' && <PurchasingPage filters={filters} globalSearch={globalSearch} />}
        {activePage === 'management' && (
          <DataManagementPage onToast={addToast} onDataChanged={refreshGlobalMeta} />
        )}
        {activePage === 'warehouse' && <WarehousePage onToast={addToast} />}
        {activePage === 'etl' && <EtlPage onToast={addToast} onEtlComplete={refreshGlobalMeta} />}
        {activePage === 'sources' && <SourcesPage onToast={addToast} />}
        {activePage === 'reports' && <ReportsPage filters={filters} filterOptions={filterOptions} />}
        {activePage === 'settings' && (
          <SettingsPage darkMode={darkMode} onToggleDarkMode={() => setDarkMode((d) => !d)} />
        )}
      </AppShell>
      <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))} />
    </>
  );
}
