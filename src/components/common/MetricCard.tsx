import React from 'react';
import { ArrowUpRight, ArrowDownRight, Minus, HelpCircle } from 'lucide-react';

interface MetricCardProps {
  title: string;
  value: string;
  subtitle?: string;
  change?: number; // percentage e.g. 15.4 or -8.2
  icon: React.ElementType;
  variant?: 'emerald' | 'rose' | 'amber' | 'sky' | 'navy';
  tooltip?: string;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  subtitle,
  change,
  icon: Icon,
  variant = 'navy',
  tooltip,
}) => {
  const variantStyles = {
    emerald: {
      bg: 'bg-emerald-50 dark:bg-emerald-950/20',
      border: 'border-emerald-200/80 dark:border-emerald-800/40',
      iconBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
      valueColor: 'text-emerald-700 dark:text-emerald-300',
    },
    rose: {
      bg: 'bg-rose-50 dark:bg-rose-950/20',
      border: 'border-rose-200/80 dark:border-rose-800/40',
      iconBg: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
      valueColor: 'text-rose-700 dark:text-rose-300',
    },
    amber: {
      bg: 'bg-amber-50 dark:bg-amber-950/20',
      border: 'border-amber-200/80 dark:border-amber-800/40',
      iconBg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
      valueColor: 'text-amber-700 dark:text-amber-300',
    },
    sky: {
      bg: 'bg-sky-50 dark:bg-sky-950/20',
      border: 'border-sky-200/80 dark:border-sky-800/40',
      iconBg: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
      valueColor: 'text-sky-700 dark:text-sky-300',
    },
    navy: {
      bg: 'bg-slate-50 dark:bg-slate-900/40',
      border: 'border-slate-200 dark:border-slate-800',
      iconBg: 'bg-slate-200/60 dark:bg-slate-800 text-slate-700 dark:text-slate-200',
      valueColor: 'text-slate-900 dark:text-white',
    },
  }[variant];

  return (
    <div
      className={`rounded-2xl border p-5 transition-all shadow-xs hover:shadow-md ${variantStyles.bg} ${variantStyles.border}`}
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
          {title}
          {tooltip && (
            <span title={tooltip} className="cursor-help">
              <HelpCircle className="w-3.5 h-3.5 opacity-60 hover:opacity-100" />
            </span>
          )}
        </span>
        <div className={`p-2.5 rounded-xl ${variantStyles.iconBg}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>

      <div className={`text-2xl font-bold tracking-tight mb-1 ${variantStyles.valueColor}`}>
        {value}
      </div>

      {(subtitle || change !== undefined) && (
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          {change !== undefined && (
            <span
              className={`inline-flex items-center gap-0.5 font-semibold ${
                change > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : change < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-500'
              }`}
            >
              {change > 0 ? (
                <ArrowUpRight className="w-3.5 h-3.5" />
              ) : change < 0 ? (
                <ArrowDownRight className="w-3.5 h-3.5" />
              ) : (
                <Minus className="w-3.5 h-3.5" />
              )}
              {Math.abs(change)}%
            </span>
          )}
          {subtitle && <span>{subtitle}</span>}
        </div>
      )}
    </div>
  );
};
