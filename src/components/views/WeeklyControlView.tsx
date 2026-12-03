import React, { useState, useMemo } from 'react';
import { FinancialTransaction } from '../../types/index.ts';
import { useFinance } from '../../context/FinanceContext.tsx';
import { BadgeStatus } from '../common/BadgeStatus.tsx';
import { formatCurrencyBRL, calculatePercentageChange } from '../../utils/financialCalculations.ts';
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  TrendingUp,
  TrendingDown,
  Wallet,
  Clock,
  XCircle,
  Plus,
} from 'lucide-react';

interface WeeklyControlViewProps {
  onOpenNewTransaction: () => void;
  onEditTransaction: (tx: FinancialTransaction) => void;
}

export const WeeklyControlView: React.FC<WeeklyControlViewProps> = ({
  onOpenNewTransaction,
  onEditTransaction,
}) => {
  const { transactions, settings } = useFinance();
  // Selected reference date in week (defaults to today 2026-11-09)
  const [referenceDate, setReferenceDate] = useState<Date>(new Date(2026, 10, 9));

  // Compute 7 days of the week based on reference date and settings
  const weekDays = useMemo(() => {
    const startOnMonday = settings.week_start_day === 'monday';
    const curr = new Date(referenceDate);
    const day = curr.getDay(); // 0 is Sunday, 1 is Monday
    const diff = curr.getDate() - day + (startOnMonday ? (day === 0 ? -6 : 1) : 0);
    const startOfWeek = new Date(curr.setDate(diff));

    const days: Date[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + i);
      days.push(d);
    }
    return days;
  }, [referenceDate, settings.week_start_day]);

  // Navigate weeks
  const handlePrevWeek = () => {
    const next = new Date(referenceDate);
    next.setDate(referenceDate.getDate() - 7);
    setReferenceDate(next);
  };

  const handleNextWeek = () => {
    const next = new Date(referenceDate);
    next.setDate(referenceDate.getDate() + 7);
    setReferenceDate(next);
  };

  const handleDateSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.value) {
      const parts = e.target.value.split('-');
      setReferenceDate(new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])));
    }
  };

  // Group transactions by date string YYYY-MM-DD
  const txByDay = useMemo(() => {
    const map = new Map<string, FinancialTransaction[]>();
    for (const d of weekDays) {
      const dateStr = d.toISOString().split('T')[0];
      map.set(dateStr, []);
    }
    for (const tx of transactions) {
      if (map.has(tx.date)) {
        map.get(tx.date)!.push(tx);
      }
    }
    return map;
  }, [weekDays, transactions]);

  // Weekly Consolidated Totals
  const weeklySummary = useMemo(() => {
    let receita = 0;
    let despesa = 0;
    let pendente = 0;
    let cancelado = 0;
    let count = 0;

    for (const d of weekDays) {
      const dateStr = d.toISOString().split('T')[0];
      const dayList = txByDay.get(dateStr) || [];
      for (const t of dayList) {
        if (t.status === 'CANCELADO') {
          cancelado += t.amount;
          continue;
        }
        if (t.status === 'PENDENTE') {
          pendente += t.amount;
        }
        const isPaid = t.status === 'PAGO' || (t.status === 'ATESTADO' && settings.atestado_status_financial_meaning === 'REALIZADO');
        if (isPaid) {
          if (t.type === 'receita') receita += t.amount;
          if (t.type === 'despesa') despesa += t.amount;
        }
        count++;
      }
    }

    return {
      receita,
      despesa,
      saldo: receita - despesa,
      pendente,
      cancelado,
      count,
    };
  }, [weekDays, txByDay, settings]);

  const weekLabel = `${weekDays[0].toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} a ${weekDays[6].toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;

  return (
    <div className="space-y-4">
      {/* Navigation and Period Header */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-2">
          <button
            onClick={handlePrevWeek}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Semana Anterior"
          >
            <ChevronLeft className="w-4 h-4 text-slate-600 dark:text-slate-300" />
          </button>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <Calendar className="w-4 h-4 text-emerald-500" />
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Semana: {weekLabel}
            </span>
          </div>
          <button
            onClick={handleNextWeek}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Próxima Semana"
          >
            <ChevronRight className="w-4 h-4 text-slate-600 dark:text-slate-300" />
          </button>
        </div>

        {/* Date Picker Shortcut */}
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={referenceDate.toISOString().split('T')[0]}
            onChange={handleDateSelect}
            className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          />
          <button
            onClick={onOpenNewTransaction}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Lançar</span>
          </button>
        </div>
      </div>

      {/* Weekly Consolidated Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40">
          <div className="text-[10px] font-bold text-emerald-800 dark:text-emerald-400 uppercase">Receita Semanal</div>
          <div className="text-base font-bold text-emerald-700 dark:text-emerald-300 mt-1">
            {formatCurrencyBRL(weeklySummary.receita)}
          </div>
        </div>
        <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/40">
          <div className="text-[10px] font-bold text-rose-800 dark:text-rose-400 uppercase">Despesa Semanal</div>
          <div className="text-base font-bold text-rose-700 dark:text-rose-300 mt-1">
            {formatCurrencyBRL(weeklySummary.despesa)}
          </div>
        </div>
        <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <div className="text-[10px] font-bold text-slate-500 uppercase">Resultado Líquido</div>
          <div
            className={`text-base font-bold mt-1 ${
              weeklySummary.saldo >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatCurrencyBRL(weeklySummary.saldo)}
          </div>
        </div>
        <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40">
          <div className="text-[10px] font-bold text-amber-800 dark:text-amber-400 uppercase">Pendente Semana</div>
          <div className="text-base font-bold text-amber-700 dark:text-amber-300 mt-1">
            {formatCurrencyBRL(weeklySummary.pendente)}
          </div>
        </div>
        <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/30 border border-slate-200 dark:border-slate-700">
          <div className="text-[10px] font-bold text-slate-500 uppercase">Cancelados</div>
          <div className="text-base font-bold text-slate-600 dark:text-slate-400 mt-1">
            {formatCurrencyBRL(weeklySummary.cancelado)}
          </div>
        </div>
        <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/30 border border-slate-200 dark:border-slate-700">
          <div className="text-[10px] font-bold text-slate-500 uppercase">Lançamentos</div>
          <div className="text-base font-bold text-slate-900 dark:text-white mt-1">
            {weeklySummary.count} itens
          </div>
        </div>
      </div>

      {/* 7 Columns Layout - One per Day */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        {weekDays.map((d) => {
          const dateStr = d.toISOString().split('T')[0];
          const items = txByDay.get(dateStr) || [];
          const dayName = d.toLocaleDateString('pt-BR', { weekday: 'short' }).toUpperCase();
          const dayFormatted = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

          let dayReceita = 0;
          let dayDespesa = 0;
          let dayPendente = 0;

          for (const item of items) {
            if (item.status === 'CANCELADO') continue;
            if (item.status === 'PENDENTE') dayPendente += item.amount;
            if (item.status === 'PAGO') {
              if (item.type === 'receita') dayReceita += item.amount;
              if (item.type === 'despesa') dayDespesa += item.amount;
            }
          }
          const daySaldo = dayReceita - dayDespesa;

          return (
            <div
              key={dateStr}
              className="flex flex-col h-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden"
            >
              {/* Day Header */}
              <div className="p-3 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                    {dayName}
                  </span>
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    {dayFormatted}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">Saldo:</span>
                  <span
                    className={`font-bold ${
                      daySaldo >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatCurrencyBRL(daySaldo)}
                  </span>
                </div>
              </div>

              {/* Day Transactions List */}
              <div className="flex-1 p-2 space-y-2 overflow-y-auto max-h-96">
                {items.length === 0 ? (
                  <div className="h-28 flex items-center justify-center text-[11px] text-slate-400 italic">
                    Sem lançamentos
                  </div>
                ) : (
                  items.map((tx) => (
                    <div
                      key={tx.id}
                      onClick={() => onEditTransaction(tx)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700 transition cursor-pointer text-xs space-y-1 shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-slate-900 dark:text-white truncate">
                          {tx.description}
                        </span>
                        <BadgeStatus status={tx.status} size="sm" />
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {tx.categoryName} {tx.clientOrResponsible ? `• ${tx.clientOrResponsible}` : ''}
                      </div>
                      <div
                        className={`font-bold text-right ${
                          tx.type === 'receita'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {tx.type === 'despesa' ? '- ' : '+ '}
                        {formatCurrencyBRL(tx.amount)}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Column Footer Subtotals */}
              <div className="p-2.5 bg-slate-50/80 dark:bg-slate-950/40 border-t border-slate-200 dark:border-slate-800 text-[10px] space-y-0.5">
                <div className="flex justify-between text-slate-500">
                  <span>Recebido:</span>
                  <span className="font-semibold text-emerald-600">{formatCurrencyBRL(dayReceita)}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Pago:</span>
                  <span className="font-semibold text-rose-600">{formatCurrencyBRL(dayDespesa)}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Pendente:</span>
                  <span className="font-semibold text-amber-600">{formatCurrencyBRL(dayPendente)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
