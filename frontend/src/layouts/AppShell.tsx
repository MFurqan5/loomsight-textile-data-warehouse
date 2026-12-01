import React, { useState } from 'react';
import {
  LayoutDashboard,
  Factory,
  TrendingUp,
  Boxes,
  ShoppingCart,
  Database,
  GitBranch,
  HardDrive,
  FileBarChart2,
  Settings,
  ChevronLeft,
  ChevronRight,
  Search,
  Bell,
  Sun,
  Moon,
  Calendar,
  Menu,
  X,
  Layers,
  User,
} from 'lucide-react';
import type { GlobalFilters, NavPage } from '../types';

const NAV_ITEMS: { id: NavPage; label: string; group: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Overview', group: 'Analytics', icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: 'production', label: 'Production Analytics', group: 'Analytics', icon: <Factory className="h-4 w-4" /> },
  { id: 'sales', label: 'Sales Analytics', group: 'Analytics', icon: <TrendingUp className="h-4 w-4" /> },
  { id: 'inventory', label: 'Inventory Analytics', group: 'Analytics', icon: <Boxes className="h-4 w-4" /> },
  { id: 'purchasing', label: 'Purchasing Analytics', group: 'Analytics', icon: <ShoppingCart className="h-4 w-4" /> },
  { id: 'warehouse', label: 'Data Warehouse', group: 'Platform', icon: <Database className="h-4 w-4" /> },
  { id: 'etl', label: 'ETL Pipeline', group: 'Platform', icon: <GitBranch className="h-4 w-4" /> },
  { id: 'sources', label: 'Data Sources', group: 'Platform', icon: <HardDrive className="h-4 w-4" /> },
  { id: 'reports', label: 'Reports', group: 'Governance', icon: <FileBarChart2 className="h-4 w-4" /> },
  { id: 'settings', label: 'Settings', group: 'Governance', icon: <Settings className="h-4 w-4" /> },
];

const PRESETS = [
  { label: 'Last 90 Days', start: '2026-09-01', end: '2026-11-30' },
  { label: 'Last 6 Months', start: '2026-06-01', end: '2026-11-30' },
  { label: 'Last 12 Months', start: '2025-12-01', end: '2026-11-30' },
  { label: 'All Data', start: '2025-10-01', end: '2026-11-30' },
];

export const AppShell: React.FC<{
  activePage: NavPage;
  onNavigate: (p: NavPage) => void;
  filters: GlobalFilters;
  onFiltersChange: (f: GlobalFilters) => void;
  globalSearch: string;
  onGlobalSearchChange: (q: string) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  lowStockCount: number;
  lastEtlStatus: string;
  children: React.ReactNode;
}> = ({
  activePage,
  onNavigate,
  filters,
  onFiltersChange,
  globalSearch,
  onGlobalSearchChange,
  darkMode,
  onToggleDarkMode,
  lowStockCount,
  lastEtlStatus,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((i) => i.id === activePage) || NAV_ITEMS[0];

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#0B1220] text-slate-300">
      <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-4">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-sm">
            <Layers className="h-5 w-5" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-white">LoomSight</div>
              <div className="text-[10px] font-medium uppercase tracking-widest text-teal-400">
                Textile Intelligence
              </div>
            </div>
          )}
        </div>
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="hidden lg:flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {['Analytics', 'Platform', 'Governance'].map((group) => (
          <div key={group}>
            {!collapsed && (
              <div className="mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                {group}
              </div>
            )}
            <div className="space-y-1">
              {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                const active = item.id === activePage;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileOpen(false);
                    }}
                    title={collapsed ? item.label : undefined}
                    className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-teal-600/20 text-teal-300 ring-1 ring-inset ring-teal-500/30'
                        : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                    }`}
                  >
                    <span className={active ? 'text-teal-400' : 'text-slate-400'}>{item.icon}</span>
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {!collapsed && (
        <div className="border-t border-slate-800/80 p-3.5 text-xs text-slate-400">
          <div className="flex items-center justify-between">
            <span>ETL Status</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {lastEtlStatus}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Star Schema DW v1.0</div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-[80vw] h-full z-10">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1 text-slate-400 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-medium text-teal-600 dark:text-teal-400">LoomSight</span>
                <span>/</span>
                <span>{currentNav.group}</span>
              </div>
              <h1 className="truncate text-base font-semibold text-slate-900 dark:text-white">
                {currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Global Search */}
            <div className="relative hidden md:block">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Quick search..."
                className="w-44 lg:w-56 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            {/* Global Date Range Preset */}
            <div className="hidden sm:flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={`${filters.startDate}|${filters.endDate}`}
                onChange={(e) => {
                  const [startDate, endDate] = e.target.value.split('|');
                  onFiltersChange({ ...filters, startDate, endDate });
                }}
                className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none dark:text-slate-200"
              >
                {PRESETS.map((p) => (
                  <option key={p.label} value={`${p.start}|${p.end}`} className="dark:bg-slate-900">
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Theme Toggle */}
            <button
              onClick={onToggleDarkMode}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Toggle light/dark theme"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen(!notifOpen);
                  setProfileOpen(false);
                }}
                className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Bell className="h-4 w-4" />
                {lowStockCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-2 text-xs font-semibold text-slate-900 dark:text-white">System Alerts</div>
                  <div className="space-y-2 text-xs">
                    <button
                      onClick={() => {
                        onNavigate('inventory');
                        setNotifOpen(false);
                      }}
                      className="w-full rounded-lg bg-amber-50 p-2.5 text-left text-amber-900 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-200"
                    >
                      <div className="font-medium">{lowStockCount} Low-Stock SKUs Detected</div>
                      <div className="text-[11px] opacity-80">Below configured reorder levels</div>
                    </button>
                    <button
                      onClick={() => {
                        onNavigate('etl');
                        setNotifOpen(false);
                      }}
                      className="w-full rounded-lg bg-emerald-50 p-2.5 text-left text-emerald-900 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-200"
                    >
                      <div className="font-medium">ETL Pipeline: {lastEtlStatus}</div>
                      <div className="text-[11px] opacity-80">Star Schema synchronized with OLTP</div>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Profile */}
            <div className="relative">
              <button
                onClick={() => {
                  setProfileOpen(!profileOpen);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-600 text-white">
                  <User className="h-3.5 w-3.5" />
                </div>
                <span className="hidden md:inline">BI Architect</span>
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
                  <div className="font-semibold text-slate-900 dark:text-white">LoomSight Admin</div>
                  <div className="text-slate-500">DWBI Executive Workspace</div>
                  <hr className="my-2 border-slate-200 dark:border-slate-800" />
                  <button
                    onClick={() => {
                      onNavigate('settings');
                      setProfileOpen(false);
                    }}
                    className="w-full rounded-md px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Platform Settings
                  </button>
                  <button
                    onClick={() => {
                      onNavigate('warehouse');
                      setProfileOpen(false);
                    }}
                    className="w-full rounded-md px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Warehouse Explorer
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
