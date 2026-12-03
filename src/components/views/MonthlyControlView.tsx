import React, { useState, useMemo } from 'react';
import { useFinance } from '../../context/FinanceContext.tsx';
import { MetricCard } from '../common/MetricCard.tsx';
import { formatCurrencyBRL, calculatePercentageChange } from '../../utils/financialCalculations.ts';
import {
  Calendar as CalendarIcon,
  TrendingUp,
  TrendingDown,
  Wallet,
  Clock,
  Award,
  ChevronLeft,
  ChevronRight,
  BarChart2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

export const MonthlyControlView: React.FC = () => {
  const { transactions } = useFinance();
  // Selected Year & Month (Defaults to 2026-11)
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedMonth, setSelectedMonth] = useState<number>(11); // 1-12

  const monthStr = String(selectedMonth).padStart(2, '0');
  const monthKey = `${selectedYear}-${monthStr}`;

  // Previous month key for comparison
  const prevMonthDate = new Date(selectedYear, selectedMonth - 2, 1);
  const prevMonthKey = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;

  const currentMonthTransactions = useMemo(() => {
    return transactions.filter((t) => t.date.startsWith(monthKey));
  }, [transactions, monthKey]);

  const prevMonthTransactions = useMemo(() => {
    return transactions.filter((t) => t.date.startsWith(prevMonthKey));
  }, [transactions, prevMonthKey]);

  // Calculations
  const stats = useMemo(() => {
    let receita = 0;
    let despesa = 0;
    let pendente = 0;
    let cancelado = 0;
    const dailyIncomeMap = new Map<string, number>();

    for (const t of currentMonthTransactions) {
      if (t.status === 'CANCELADO') {
        cancelado += t.amount;
        continue;
      }
      if (t.status === 'PENDENTE') {
        pendente += t.amount;
      }
      if (t.status === 'PAGO') {
        if (t.type === 'receita') {
          receita += t.amount;
          dailyIncomeMap.set(t.date, (dailyIncomeMap.get(t.date) || 0) + t.amount);
        }
        if (t.type === 'despesa') despesa += t.amount;
      }
    }

    // Previous month comparison
    let prevReceita = 0;
    for (const t of prevMonthTransactions) {
      if (t.status === 'PAGO' && t.type === 'receita') prevReceita += t.amount;
    }
    const variation = calculatePercentageChange(receita, prevReceita);

    // Best day of the month
    let bestDay = '—';
    let bestAmount = 0;
    for (const [d, val] of dailyIncomeMap.entries()) {
      if (val > bestAmount) {
        bestAmount = val;
        bestDay = d;
      }
    }

    // Days in month
    const totalDays = new Date(selectedYear, selectedMonth, 0).getDate();
    const mediaDiaria = totalDays > 0 ? receita / totalDays : 0;

    return {
      receita,
      despesa,
      saldo: receita - despesa,
      pendente,
      cancelado,
      mediaDiaria,
      bestDay: bestDay !== '—' ? `${bestDay.slice(8)}/${monthStr} (${formatCurrencyBRL(bestAmount)})` : '—',
      variation,
      totalDays,
    };
  }, [currentMonthTransactions, prevMonthTransactions, selectedYear, selectedMonth, monthStr]);

  // Daily chart data for all days in month
  const dailyPerformanceData = useMemo(() => {
    const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
    const data = [];
    const dayMap = new Map<number, { receita: number; despesa: number }>();

    for (const t of currentMonthTransactions) {
      if (t.status !== 'PAGO') continue;
      const dayNum = parseInt(t.date.split('-')[2]);
      if (!dayMap.has(dayNum)) dayMap.set(dayNum, { receita: 0, despesa: 0 });
      const entry = dayMap.get(dayNum)!;
      if (t.type === 'receita') entry.receita += t.amount;
      if (t.type === 'despesa') entry.despesa += t.amount;
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const entry = dayMap.get(d) || { receita: 0, despesa: 0 };
      data.push({
        day: `${d}`,
        receita: entry.receita,
        despesa: entry.despesa,
      });
    }
    return data;
  }, [currentMonthTransactions, selectedYear, selectedMonth]);

  // Calendar Grid builder
  const calendarCells = useMemo(() => {
    const firstDayIndex = new Date(selectedYear, selectedMonth - 1, 1).getDay(); // 0 is Sun
    const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
    // Monday as start of week: 0 -> 6, 1 -> 0, etc.
    const startOffset = (firstDayIndex + 6) % 7;

    const cells: Array<{ dayNumber: number | null; dateStr: string; items: any[]; totalReceita: number; totalDespesa: number }> = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({ dayNumber: null, dateStr: '', items: [], totalReceita: 0, totalDespesa: 0 });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dStr = `${selectedYear}-${monthStr}-${String(d).padStart(2, '0')}`;
      const dayTxs = currentMonthTransactions.filter((t) => t.date === dStr);
      let dayRec = 0;
      let dayDesp = 0;
      for (const t of dayTxs) {
        if (t.status === 'PAGO') {
          if (t.type === 'receita') dayRec += t.amount;
          if (t.type === 'despesa') dayDesp += t.amount;
        }
      }
      cells.push({
        dayNumber: d,
        dateStr: dStr,
        items: dayTxs,
        totalReceita: dayRec,
        totalDespesa: dayDesp,
      });
    }

    return cells;
  }, [selectedYear, selectedMonth, monthStr, currentMonthTransactions]);

  const monthNames = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
  ];

  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      setSelectedMonth(12);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedMonth(1);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  return (
    <div className="space-y-6">
      {/* Month Navigation & Selector */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-2">
          <button
            onClick={handlePrevMonth}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="w-4 h-4 text-slate-600 dark:text-slate-300" />
          </button>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <CalendarIcon className="w-4 h-4 text-emerald-500" />
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              {monthNames[selectedMonth - 1]} de {selectedYear}
            </span>
          </div>
          <button
            onClick={handleNextMonth}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ChevronRight className="w-4 h-4 text-slate-600 dark:text-slate-300" />
          </button>
        </div>

        {/* Dropdowns */}
        <div className="flex items-center gap-2">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(parseInt(e.target.value))}
            className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          >
            {monthNames.map((name, idx) => (
              <option key={name} value={idx + 1}>
                {name}
              </option>
            ))}
          </select>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(parseInt(e.target.value))}
            className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          >
            {[2024, 2025, 2026, 2027, 2028].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Monthly Indicators */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Receita Acumulada no Mês"
          value={formatCurrencyBRL(stats.receita)}
          subtitle="vs mês anterior"
          change={stats.variation}
          icon={TrendingUp}
          variant="emerald"
        />
        <MetricCard
          title="Despesas Acumuladas no Mês"
          value={formatCurrencyBRL(stats.despesa)}
          subtitle="Total pago"
          icon={TrendingDown}
          variant="rose"
        />
        <MetricCard
          title="Lucro Líquido do Mês"
          value={formatCurrencyBRL(stats.saldo)}
          subtitle={stats.saldo >= 0 ? 'Resultado Positivo' : 'Déficit'}
          icon={Wallet}
          variant={stats.saldo >= 0 ? 'emerald' : 'rose'}
        />
        <MetricCard
          title="Melhor Dia de Faturamento"
          value={stats.bestDay}
          subtitle="Maior receita realizada"
          icon={Award}
          variant="sky"
        />
      </div>

      {/* Secondary metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Total Pendente no Mês</div>
          <div className="text-base font-bold text-amber-600 mt-1">{formatCurrencyBRL(stats.pendente)}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Valores Cancelados</div>
          <div className="text-base font-bold text-rose-600 mt-1">{formatCurrencyBRL(stats.cancelado)}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Média Diária de Receita</div>
          <div className="text-base font-bold text-emerald-600 mt-1">{formatCurrencyBRL(stats.mediaDiaria)}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Total de Lançamentos</div>
          <div className="text-base font-bold text-slate-900 dark:text-white mt-1">
            {currentMonthTransactions.length} registros
          </div>
        </div>
      </div>

      {/* Daily Performance Chart */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Desempenho Diário em {monthNames[selectedMonth - 1]}
        </h3>
        <p className="text-xs text-slate-500 mb-4">Receitas e despesas distribuídas por cada dia do mês</p>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dailyPerformanceData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `R$ ${v}`} />
              <Tooltip
                formatter={(val: any) => [formatCurrencyBRL(val)]}
                contentStyle={{ borderRadius: '12px', fontSize: '12px' }}
              />
              <Bar dataKey="receita" name="Receita" fill="#10b981" radius={[3, 3, 0, 0]} />
              <Bar dataKey="despesa" name="Despesa" fill="#ef4444" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Financial Calendar */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Calendário Financeiro Mensal
          </h3>
          <p className="text-xs text-slate-500">Visão em grade com movimentações de cada dia</p>
        </div>

        {/* Days of week header */}
        <div className="grid grid-cols-7 gap-1 text-center font-bold text-[11px] text-slate-400 mb-2">
          <div>SEG</div>
          <div>TER</div>
          <div>QUA</div>
          <div>QUI</div>
          <div>SEX</div>
          <div>SÁB</div>
          <div>DOM</div>
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-1.5">
          {calendarCells.map((cell, idx) => {
            if (!cell.dayNumber) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="h-24 rounded-xl bg-slate-50/50 dark:bg-slate-900/30 border border-transparent"
                />
              );
            }

            const daySaldo = cell.totalReceita - cell.totalDespesa;
            const hasMovements = cell.items.length > 0;

            return (
              <div
                key={`day-${cell.dayNumber}`}
                className={`h-24 p-2 rounded-xl border flex flex-col justify-between text-xs transition ${
                  hasMovements
                    ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xs'
                    : 'bg-slate-50/70 dark:bg-slate-950/20 border-slate-200/50 dark:border-slate-800/40 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-300">
                    {cell.dayNumber}
                  </span>
                  {cell.items.length > 0 && (
                    <span className="text-[10px] px-1 rounded-full bg-slate-100 dark:bg-slate-800 font-semibold text-slate-500">
                      {cell.items.length}
                    </span>
                  )}
                </div>

                {hasMovements ? (
                  <div className="space-y-0.5 text-[10px]">
                    {cell.totalReceita > 0 && (
                      <div className="text-emerald-600 dark:text-emerald-400 font-semibold truncate">
                        +{formatCurrencyBRL(cell.totalReceita)}
                      </div>
                    )}
                    {cell.totalDespesa > 0 && (
                      <div className="text-rose-600 dark:text-rose-400 font-semibold truncate">
                        -{formatCurrencyBRL(cell.totalDespesa)}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-[10px] text-slate-400 italic">Sem mov.</div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
