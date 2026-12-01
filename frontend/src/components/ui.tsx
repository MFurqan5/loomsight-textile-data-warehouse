import React from 'react';
import { motion } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight, AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types';

export const KpiCard: React.FC<{
  title: string;
  value: string;
  changePct?: number;
  invertTrend?: boolean;
  subtitle?: string;
  icon: React.ReactNode;
  accent?: 'teal' | 'emerald' | 'blue' | 'amber' | 'rose' | 'indigo' | 'navy';
  loading?: boolean;
}> = ({ title, value, changePct, invertTrend = false, subtitle, icon, accent = 'teal', loading }) => {
  const barMap = {
    teal: 'border-t-teal-600',
    emerald: 'border-t-emerald-600',
    blue: 'border-t-blue-600',
    amber: 'border-t-amber-500',
    rose: 'border-t-rose-600',
    indigo: 'border-t-indigo-600',
    navy: 'border-t-slate-800 dark:border-t-slate-400',
  };

  if (loading) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 animate-pulse">
        <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-800 mb-3" />
        <div className="h-6 w-28 rounded bg-slate-200 dark:bg-slate-800 mb-2.5" />
        <div className="h-3 w-32 rounded bg-slate-100 dark:bg-slate-800" />
      </div>
    );
  }

  const hasChange = typeof changePct === 'number' && !Number.isNaN(changePct);
  const isUp = (changePct ?? 0) >= 0;
  const isPositive = invertTrend ? !isUp : isUp;

  return (
    <div
      className={`rounded-lg border border-slate-200/90 border-t-2 ${barMap[accent]} bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
          {title}
        </span>
        <span className="text-slate-400 dark:text-slate-500">{icon}</span>
      </div>
      <div className="mt-2 text-xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
        {value}
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
        {hasChange ? (
          <span
            className={`inline-flex items-center gap-0.5 font-semibold tabular-nums ${
              isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {isUp ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
            {Math.abs(changePct!).toFixed(1)}%
          </span>
        ) : (
          <span />
        )}
        <span className="text-slate-500 dark:text-slate-400 truncate">{subtitle || 'vs prior period'}</span>
      </div>
    </div>
  );
};

export const ChartCard: React.FC<{
  title: string;
  subtitle?: string;
  badge?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, badge, action, children, className = '' }) => (
  <motion.div
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.35, ease: 'easeOut' }}
    className={`rounded-lg border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900 ${className}`}
  >
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800/80">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">{title}</h3>
          {badge && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {badge}
            </span>
          )}
        </div>
        {subtitle && <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">{subtitle}</p>}
      </div>
      {action}
    </div>
    <div className="p-4">{children}</div>
  </motion.div>
);

export const StatusBadge: React.FC<{ label: string; tone?: 'emerald' | 'amber' | 'rose' | 'blue' | 'slate' }> = ({
  label,
  tone = 'slate',
}) => {
  const styles = {
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    amber: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    rose: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    blue: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    slate: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  };
  return (
    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium ${styles[tone]}`}>
      {label}
    </span>
  );
};

export const Modal: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ open, title, subtitle, onClose, children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-xl rounded-lg border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[82vh] overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
};

export const ToastContainer: React.FC<{ toasts: ToastMessage[]; onDismiss: (id: number) => void }> = ({
  toasts,
  onDismiss,
}) => (
  <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
    {toasts.map((t) => (
      <div
        key={t.id}
        onClick={() => onDismiss(t.id)}
        className={`cursor-pointer flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs font-medium shadow-lg ${
          t.type === 'success'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100'
            : t.type === 'error'
            ? 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-100'
            : 'border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-100'
        }`}
      >
        {t.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
        {t.type === 'error' && <AlertCircle className="h-4 w-4 shrink-0" />}
        {t.type === 'info' && <Info className="h-4 w-4 shrink-0" />}
        <span>{t.text}</span>
      </div>
    ))}
  </div>
);
