import React from 'react';
import { motion } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type { ToastMessage } from '../types';

export const KpiCard: React.FC<{
  title: string;
  value: string;
  changePct?: number;
  invertTrend?: boolean;
  subtitle?: string;
  icon: React.ReactNode;
  accent?: 'teal' | 'emerald' | 'blue' | 'amber' | 'rose' | 'indigo';
  loading?: boolean;
}> = ({ title, value, changePct, invertTrend = false, subtitle, icon, accent = 'teal', loading }) => {
  const accentMap = {
    teal: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
    emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    blue: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    rose: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    indigo: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 animate-pulse">
        <div className="h-3.5 w-24 rounded bg-slate-200 dark:bg-slate-800 mb-4" />
        <div className="h-7 w-32 rounded bg-slate-200 dark:bg-slate-800 mb-3" />
        <div className="h-3 w-28 rounded bg-slate-100 dark:bg-slate-800" />
      </div>
    );
  }

  const hasChange = typeof changePct === 'number';
  const isUp = (changePct ?? 0) >= 0;
  const isPositive = invertTrend ? !isUp : isUp;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm hover:shadow-md transition-shadow dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {title}
        </span>
        <div className={`rounded-lg p-2 ${accentMap[accent]}`}>{icon}</div>
      </div>
      <div className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
        {value}
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs">
        {hasChange && (
          <span
            className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-medium tabular-nums ${
              isPositive
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                : 'bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
            }`}
          >
            {isUp ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
            {Math.abs(changePct!).toFixed(1)}%
          </span>
        )}
        <span className="text-slate-500 dark:text-slate-400 truncate">{subtitle || 'vs prior period'}</span>
      </div>
    </motion.div>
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
  <div
    className={`rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 ${className}`}
  >
    <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
      <div>
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
          {badge && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {badge}
            </span>
          )}
        </div>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {action}
    </div>
    {children}
  </div>
);

export const StatusBadge: React.FC<{ label: string; tone?: 'emerald' | 'amber' | 'rose' | 'blue' | 'slate' }> = ({
  label,
  tone = 'slate',
}) => {
  const styles = {
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300',
    rose: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300',
    blue: 'bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-950/60 dark:text-blue-300',
    slate: 'bg-slate-100 text-slate-700 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${styles[tone]}`}>
      {label}
    </span>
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
        className={`cursor-pointer flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-lg backdrop-blur ${
          t.type === 'success'
            ? 'border-emerald-200 bg-emerald-50/95 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/95 dark:text-emerald-100'
            : t.type === 'error'
            ? 'border-rose-200 bg-rose-50/95 text-rose-900 dark:border-rose-800 dark:bg-rose-950/95 dark:text-rose-100'
            : 'border-blue-200 bg-blue-50/95 text-blue-900 dark:border-blue-800 dark:bg-blue-950/95 dark:text-blue-100'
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
