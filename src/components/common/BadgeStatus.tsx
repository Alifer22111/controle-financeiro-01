import React, { useState } from 'react';
import { TransactionStatus } from '../../types/index.ts';
import { CheckCircle2, Clock, XCircle, FileCheck, Layers, ChevronDown } from 'lucide-react';

interface BadgeStatusProps {
  status: TransactionStatus;
  editable?: boolean;
  onStatusChange?: (newStatus: TransactionStatus) => void;
  size?: 'sm' | 'md';
}

export const STATUS_CONFIG: Record<
  TransactionStatus,
  { label: string; bg: string; text: string; border: string; icon: React.ElementType; meaning: string }
> = {
  PAGO: {
    label: 'PAGO',
    bg: 'bg-emerald-50 dark:bg-emerald-950/40',
    text: 'text-emerald-700 dark:text-emerald-400',
    border: 'border-emerald-200 dark:border-emerald-800/60',
    icon: CheckCircle2,
    meaning: 'Valor efetivamente liquidado/recebido.',
  },
  PENDENTE: {
    label: 'PENDENTE',
    bg: 'bg-amber-50 dark:bg-amber-950/40',
    text: 'text-amber-700 dark:text-amber-400',
    border: 'border-amber-200 dark:border-amber-800/60',
    icon: Clock,
    meaning: 'Aguardando liquidação ou data de vencimento.',
  },
  CANCELADO: {
    label: 'CANCELADO',
    bg: 'bg-rose-50 dark:bg-rose-950/40',
    text: 'text-rose-700 dark:text-rose-400',
    border: 'border-rose-200 dark:border-rose-800/60',
    icon: XCircle,
    meaning: 'Operação cancelada (não compõe realizado).',
  },
  ATESTADO: {
    label: 'ATESTADO',
    bg: 'bg-sky-50 dark:bg-sky-950/40',
    text: 'text-sky-700 dark:text-sky-400',
    border: 'border-sky-200 dark:border-sky-800/60',
    icon: FileCheck,
    meaning: 'Serviço/nota atestada conferida, aguardando liquidação.',
  },
  PARCIALMENTE_PAGO: {
    label: 'PARCIAL',
    bg: 'bg-orange-50 dark:bg-orange-950/40',
    text: 'text-orange-700 dark:text-orange-400',
    border: 'border-orange-200 dark:border-orange-800/60',
    icon: Layers,
    meaning: 'Parte do valor já foi recebida/paga com parcelas.',
  },
};

export const BadgeStatus: React.FC<BadgeStatusProps> = ({
  status,
  editable = false,
  onStatusChange,
  size = 'md',
}) => {
  const [open, setOpen] = useState(false);
  const config = STATUS_CONFIG[status] || STATUS_CONFIG.PENDENTE;
  const Icon = config.icon;

  const sizeClasses =
    size === 'sm'
      ? 'px-2 py-0.5 text-xs font-semibold gap-1'
      : 'px-2.5 py-1 text-xs font-semibold gap-1.5';

  if (!editable) {
    return (
      <span
        title={config.meaning}
        className={`inline-flex items-center rounded-full border ${config.bg} ${config.text} ${config.border} ${sizeClasses} transition-colors select-none`}
      >
        <Icon className={size === 'sm' ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
        <span>{config.label}</span>
      </span>
    );
  }

  return (
    <div className="relative inline-block text-left">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        title={`${config.meaning} - Clique para alterar`}
        className={`inline-flex items-center rounded-full border ${config.bg} ${config.text} ${config.border} ${sizeClasses} hover:opacity-85 transition-opacity cursor-pointer`}
      >
        <Icon className={size === 'sm' ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
        <span>{config.label}</span>
        <ChevronDown className="w-3 h-3 ml-0.5 opacity-60" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute left-0 mt-1.5 w-44 rounded-xl bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 py-1 z-50 text-xs">
            {(Object.keys(STATUS_CONFIG) as TransactionStatus[]).map((s) => {
              const opt = STATUS_CONFIG[s];
              const OptIcon = opt.icon;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    onStatusChange?.(s);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors ${
                    s === status ? 'font-bold bg-slate-50 dark:bg-slate-800/40' : ''
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${opt.bg.replace('bg-', 'bg-')}`} />
                  <OptIcon className="w-3.5 h-3.5 text-slate-500" />
                  <span className={opt.text}>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
