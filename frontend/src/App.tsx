import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import type { FilterOptions, GlobalFilters, NavPage, NotificationItem, ToastMessage } from './types';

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
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [lastEtlStatus, setLastEtlStatus] = useState('READY');
  const [dbEngine, setDbEngine] = useState('postgresql');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const seededInitialNotifs = useRef(false);

  const pushNotification = useCallback(
    (title: string, detail: string, tone: NotificationItem['tone'] = 'blue', targetPage?: NavPage) => {
      const item: NotificationItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title,
        detail,
        tone,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        targetPage,
      };
      setNotifications((prev) => [item, ...prev].slice(0, 20));
    },
    []
  );

  const addToast = useCallback(
    (type: 'success' | 'error' | 'info', text: string) => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev, { id, type, text }]);
      setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4500);
      // Mirror live system events into the dynamic notification panel
      pushNotification(
        type === 'success' ? 'Update Completed' : type === 'error' ? 'Action Alert' : 'System Notice',
        text,
        type === 'success' ? 'emerald' : type === 'error' ? 'rose' : 'blue'
      );
    },
    [pushNotification]
  );

  const refreshGlobalMeta = useCallback(() => {
    apiGet<any>('/health')
      .then((h) => setDbEngine(h?.dw_engine || 'postgresql'))
      .catch(() => {});
    apiGet<FilterOptions>('/dashboard/filters').then(setFilterOptions).catch(() => {});
    apiGet<any>('/inventory/analytics')
      .then((res) => {
        const low = res?.kpis?.low_stock_count || 0;
        if (!seededInitialNotifs.current && low > 0) {
          pushNotification(
            `${low} Low-Stock SKUs Detected`,
            'Available stock is at or below reorder threshold in the latest warehouse snapshot.',
            'amber',
            'inventory'
          );
        }
      })
      .catch(() => {});
    apiGet<any>('/etl/status')
      .then((res) => {
        const st = res?.pipeline_status || 'IDLE';
        setLastEtlStatus(st);
        if (!seededInitialNotifs.current) {
          seededInitialNotifs.current = true;
          if (res?.last_run) {
            pushNotification(
              `ETL Run #${res.last_run.run_id}: ${st}`,
              `${res.last_run.mode} sync finished in ${Number(res.last_run.duration_seconds || 0).toFixed(2)}s.`,
              st === 'SUCCESS' ? 'emerald' : 'rose',
              'etl'
            );
          }
        }
      })
      .catch(() => {});
  }, [pushNotification]);

  useEffect(() => {
    refreshGlobalMeta();
  }, [refreshGlobalMeta]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activePage]);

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
        notifications={notifications}
        onDismissNotification={(id) => setNotifications((prev) => prev.filter((n) => n.id !== id))}
        onMarkAllRead={() => setNotifications([])}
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
