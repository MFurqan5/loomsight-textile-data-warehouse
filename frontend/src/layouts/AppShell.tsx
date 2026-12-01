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
  Table2,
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
import type { GlobalFilters, NavPage, NotificationItem } from '../types';
import { CustomSelect } from '../components/CustomControls';

const NAV_ITEMS: { id: NavPage; label: string; group: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Executive Overview', group: 'Analytics', icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: 'production', label: 'Production Analytics', group: 'Analytics', icon: <Factory className="h-4 w-4" /> },
  { id: 'sales', label: 'Sales Analytics', group: 'Analytics', icon: <TrendingUp className="h-4 w-4" /> },
  { id: 'inventory', label: 'Inventory Analytics', group: 'Analytics', icon: <Boxes className="h-4 w-4" /> },
  { id: 'purchasing', label: 'Purchasing Analytics', group: 'Analytics', icon: <ShoppingCart className="h-4 w-4" /> },
  { id: 'management', label: 'Data Management', group: 'Data Platform', icon: <Table2 className="h-4 w-4" /> },
  { id: 'warehouse', label: 'Data Warehouse', group: 'Data Platform', icon: <Database className="h-4 w-4" /> },
  { id: 'etl', label: 'ETL Pipeline', group: 'Data Platform', icon: <GitBranch className="h-4 w-4" /> },
  { id: 'sources', label: 'Data Sources', group: 'Data Platform', icon: <HardDrive className="h-4 w-4" /> },
  { id: 'reports', label: 'Reports & Export', group: 'Governance', icon: <FileBarChart2 className="h-4 w-4" /> },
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
  notifications: NotificationItem[];
  onDismissNotification: (id: string) => void;
  onMarkAllRead: () => void;
  lastEtlStatus: string;
  dbEngine: string;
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
  notifications,
  onDismissNotification,
  onMarkAllRead,
  lastEtlStatus,
  dbEngine,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((i) => i.id === activePage) || NAV_ITEMS[0];

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#0A1628] text-slate-300 border-r border-slate-800/80">
      <div className="flex h-14 items-center justify-between border-b border-slate-800/80 px-3.5">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-teal-600 text-white">
            <Layers className="h-4 w-4" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-white leading-tight">LoomSight</div>
              <div className="text-[10px] font-medium uppercase tracking-widest text-teal-400">
                Textile BI & DW
              </div>
            </div>
          )}
        </div>
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="hidden lg:flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-white"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3.5 space-y-4">
        {['Analytics', 'Data Platform', 'Governance'].map((group) => (
          <div key={group}>
            {!collapsed && (
              <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                {group}
              </div>
            )}
            <div className="space-y-0.5">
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
                    className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors ${
                      active
                        ? 'border-l-2 border-teal-400 bg-slate-800/90 text-white'
                        : 'border-l-2 border-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-100'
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
        <div className="border-t border-slate-800/80 p-3 text-[11px] text-slate-400 space-y-1">
          <div className="flex items-center justify-between">
            <span>Warehouse</span>
            <span className="font-mono text-[10px] uppercase text-teal-400">{dbEngine}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>ETL Status</span>
            <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {lastEtlStatus}
            </span>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F4F6F9] dark:bg-[#0B1120]">
      <aside className={`no-print hidden lg:block shrink-0 transition-all duration-200 ${collapsed ? 'w-[64px]' : 'w-60'}`}>
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <div className="relative w-60 max-w-[80vw] h-full z-10">
            <button onClick={() => setMobileOpen(false)} className="absolute right-3 top-3.5 rounded p-1 text-slate-400 hover:text-white">
              <X className="h-5 w-5" />
            </button>
            {SidebarContent}
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setMobileOpen(true)} className="lg:hidden rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex items-center gap-2 text-xs">
              <span className="font-semibold text-teal-700 dark:text-teal-400 hidden sm:inline">LoomSight</span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
              <span className="text-slate-500 hidden md:inline">{currentNav.group}</span>
              <span className="text-slate-300 dark:text-slate-700 hidden md:inline">/</span>
              <h1 className="truncate text-sm font-semibold text-slate-900 dark:text-white">{currentNav.label}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative hidden md:block">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Search records..."
                className="w-44 lg:w-56 rounded-md border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="hidden sm:block w-36">
              <CustomSelect
                icon={<Calendar className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />}
                value={`${filters.startDate}|${filters.endDate}`}
                placeholder="Custom Range"
                options={PRESETS.map((p) => ({ value: `${p.start}|${p.end}`, label: p.label }))}
                onChange={(val) => {
                  const [startDate, endDate] = val.split('|');
                  onFiltersChange({ ...filters, startDate, endDate });
                }}
              />
            </div>

            <button
              onClick={onToggleDarkMode}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Toggle theme"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen(!notifOpen);
                  setProfileOpen(false);
                }}
                className="relative rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                title="Notifications"
              >
                <Bell className="h-4 w-4" />
                {notifications.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white tabular-nums">
                    {notifications.length > 9 ? '9+' : notifications.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-lg border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Notifications ({notifications.length})
                    </span>
                    {notifications.length > 0 && (
                      <button
                        onClick={onMarkAllRead}
                        className="text-[11px] font-medium text-teal-600 hover:text-teal-700 dark:text-teal-400"
                      >
                        Mark all as read
                      </button>
                    )}
                  </div>
                  {notifications.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">
                      All caught up — no unread notifications.
                    </div>
                  ) : (
                    <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
                      {notifications.map((n) => {
                        const toneCls =
                          n.tone === 'emerald'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : n.tone === 'amber'
                            ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                            : n.tone === 'rose'
                            ? 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200'
                            : 'border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-200';
                        return (
                          <button
                            key={n.id}
                            onClick={() => {
                              onDismissNotification(n.id);
                              if (n.targetPage) onNavigate(n.targetPage);
                              setNotifOpen(false);
                            }}
                            className={`w-full rounded-md border p-2.5 text-left transition-opacity hover:opacity-90 ${toneCls}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold truncate">{n.title}</span>
                              <span className="text-[10px] opacity-70 shrink-0 tabular-nums">{n.timestamp}</span>
                            </div>
                            <div className="mt-0.5 text-[11px] opacity-85 line-clamp-2">{n.detail}</div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="relative">
              <button
                onClick={() => {
                  setProfileOpen(!profileOpen);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded bg-slate-900 text-white dark:bg-teal-600">
                  <User className="h-3.5 w-3.5" />
                </div>
                <span className="hidden md:inline">BI Architect</span>
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-48 rounded-lg border border-slate-200 bg-white p-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
                  <div className="px-2 py-1.5">
                    <div className="font-semibold text-slate-900 dark:text-white">LoomSight Admin</div>
                    <div className="text-[11px] text-slate-500">Enterprise DWBI Suite</div>
                  </div>
                  <hr className="my-1 border-slate-200 dark:border-slate-800" />
                  <button onClick={() => { onNavigate('management'); setProfileOpen(false); }} className="w-full rounded px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800">
                    Data Management
                  </button>
                  <button onClick={() => { onNavigate('warehouse'); setProfileOpen(false); }} className="w-full rounded px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800">
                    Warehouse Explorer
                  </button>
                  <button onClick={() => { onNavigate('settings'); setProfileOpen(false); }} className="w-full rounded px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800">
                    Settings
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-5 max-w-[1640px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
