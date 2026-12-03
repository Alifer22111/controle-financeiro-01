import React, { useState, useMemo } from 'react';
import { useFinance } from '../../context/FinanceContext.tsx';
import { MetricCard } from '../common/MetricCard.tsx';
import { formatCurrencyBRL, calculatePercentageChange } from '../../utils/financialCalculations.ts';
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Wallet,
  Calendar,
  Award,
  AlertOctagon,
  Download,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  Line,
  ComposedChart,
} from 'recharts';
import * as XLSX from 'xlsx';

export const AnnualControlView: React.FC = () => {
  const { transactions } = useFinance();
  const [selectedYear, setSelectedYear] = useState<number>(2026);

  const monthNames = [
    'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
    'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
  ];

  const annualStats = useMemo(() => {
    const monthsData = [];
    let totalReceita = 0;
    let totalDespesa = 0;
    let totalPendente = 0;
    let totalCancelado = 0;

    let bestMonth = { name: '—', value: 0 };
    let worstMonth = { name: '—', value: Infinity };

    for (let m = 1; m <= 12; m++) {
      const mStr = String(m).padStart(2, '0');
      const prefix = `${selectedYear}-${mStr}`;
      const items = transactions.filter((t) => t.date.startsWith(prefix));

      let mReceita = 0;
      let mDespesa = 0;
      let mPendente = 0;
      let mCancelado = 0;

      for (const t of items) {
        if (t.status === 'CANCELADO') {
          mCancelado += t.amount;
          continue;
        }
        if (t.status === 'PENDENTE') {
          mPendente += t.amount;
        }
        if (t.status === 'PAGO') {
          if (t.type === 'receita') mReceita += t.amount;
          if (t.type === 'despesa') mDespesa += t.amount;
        }
      }

      totalReceita += mReceita;
      totalDespesa += mDespesa;
      totalPendente += mPendente;
      totalCancelado += mCancelado;

      const mSaldo = mReceita - mDespesa;

      if (mReceita > bestMonth.value) {
        bestMonth = { name: monthNames[m - 1], value: mReceita };
      }
      if (mReceita < worstMonth.value && items.length > 0) {
        worstMonth = { name: monthNames[m - 1], value: mReceita };
      }

      monthsData.push({
        monthNumber: m,
        monthName: monthNames[m - 1],
        receita: mReceita,
        despesa: mDespesa,
        saldo: mSaldo,
        pendente: mPendente,
        cancelado: mCancelado,
        count: items.length,
      });
    }

    if (worstMonth.value === Infinity) worstMonth = { name: '—', value: 0 };

    // Compare with previous year
    let prevYearReceita = 0;
    for (const t of transactions) {
      if (t.date.startsWith(`${selectedYear - 1}`) && t.status === 'PAGO' && t.type === 'receita') {
        prevYearReceita += t.amount;
      }
    }

    const yearGrowth = calculatePercentageChange(totalReceita, prevYearReceita);
    const mediaMensal = totalReceita / 12;

    return {
      monthsData,
      totalReceita,
      totalDespesa,
      totalSaldo: totalReceita - totalDespesa,
      totalPendente,
      totalCancelado,
      mediaMensal,
      bestMonth,
      worstMonth,
      yearGrowth,
    };
  }, [transactions, selectedYear]);

  const handleExport = () => {
    const data = annualStats.monthsData.map((m) => ({
      Mês: m.monthName,
      'Receita (R$)': m.receita,
      'Despesa (R$)': m.despesa,
      'Resultado Líquido (R$)': m.saldo,
      'Pendente (R$)': m.pendente,
      'Lançamentos': m.count,
    }));
    data.push({
      Mês: `CONSOLIDADO ${selectedYear}`,
      'Receita (R$)': annualStats.totalReceita,
      'Despesa (R$)': annualStats.totalDespesa,
      'Resultado Líquido (R$)': annualStats.totalSaldo,
      'Pendente (R$)': annualStats.totalPendente,
      'Lançamentos': data.reduce((a, b) => a + (b['Lançamentos'] || 0), 0),
    });

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Anual_${selectedYear}`);
    XLSX.writeFile(wb, `controle_anual_${selectedYear}.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Controle Financeiro Anual
            </h2>
            <p className="text-xs text-slate-500">
              Desempenho consolidado dos 12 meses do exercício {selectedYear}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(parseInt(e.target.value))}
            className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          >
            {[2024, 2025, 2026, 2027, 2028].map((y) => (
              <option key={y} value={y}>
                Ano {y}
              </option>
            ))}
          </select>

          <button
            onClick={handleExport}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar XLSX</span>
          </button>
        </div>
      </div>

      {/* Main Annual Indicator Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title={`Receita Anual (${selectedYear})`}
          value={formatCurrencyBRL(annualStats.totalReceita)}
          subtitle={`vs ano ${selectedYear - 1}`}
          change={annualStats.yearGrowth}
          icon={TrendingUp}
          variant="emerald"
        />
        <MetricCard
          title="Despesas Anuais Pagas"
          value={formatCurrencyBRL(annualStats.totalDespesa)}
          subtitle="Total acumulado"
          icon={TrendingDown}
          variant="rose"
        />
        <MetricCard
          title="Resultado Líquido Anual"
          value={formatCurrencyBRL(annualStats.totalSaldo)}
          subtitle={annualStats.totalSaldo >= 0 ? 'Lucro Acumulado' : 'Déficit'}
          icon={Wallet}
          variant={annualStats.totalSaldo >= 0 ? 'emerald' : 'rose'}
        />
        <MetricCard
          title="Média Mensal do Ano"
          value={formatCurrencyBRL(annualStats.mediaMensal)}
          subtitle="Faturamento médio/mês"
          icon={Calendar}
          variant="sky"
        />
      </div>

      {/* Secondary Annual Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Melhor Mês do Ano</div>
          <div className="text-base font-bold text-emerald-600 mt-1">
            {annualStats.bestMonth.name} ({formatCurrencyBRL(annualStats.bestMonth.value)})
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Pior Mês do Ano</div>
          <div className="text-base font-bold text-rose-600 mt-1">
            {annualStats.worstMonth.name} ({formatCurrencyBRL(annualStats.worstMonth.value)})
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Total Pendente no Ano</div>
          <div className="text-base font-bold text-amber-600 mt-1">{formatCurrencyBRL(annualStats.totalPendente)}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Total Cancelado no Ano</div>
          <div className="text-base font-bold text-slate-600 mt-1">{formatCurrencyBRL(annualStats.totalCancelado)}</div>
        </div>
      </div>

      {/* 12-Month Chart */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Evolução dos 12 Meses de {selectedYear}
        </h3>
        <p className="text-xs text-slate-500 mb-4">Comportamento de receitas e despesas ao longo do exercício</p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={annualStats.monthsData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
              <XAxis dataKey="monthName" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `R$ ${v}`} />
              <Tooltip
                formatter={(val: any) => [formatCurrencyBRL(val)]}
                contentStyle={{ borderRadius: '12px', fontSize: '12px' }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="receita" name="Receita" fill="#10b981" radius={[3, 3, 0, 0]} />
              <Bar dataKey="despesa" name="Despesa" fill="#ef4444" radius={[3, 3, 0, 0]} />
              <Line type="monotone" dataKey="saldo" name="Resultado Líquido" stroke="#38bdf8" strokeWidth={3} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 12-Month Table */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          Demonstrativo Mensal Consolidado dos 12 Meses
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 uppercase text-[10px] text-slate-400">
              <tr>
                <th className="py-2.5 px-3">Mês</th>
                <th className="py-2.5 px-3 text-right">Receita (R$)</th>
                <th className="py-2.5 px-3 text-right">Despesa (R$)</th>
                <th className="py-2.5 px-3 text-right">Resultado Líquido</th>
                <th className="py-2.5 px-3 text-right">Margem</th>
                <th className="py-2.5 px-3 text-center">Registros</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {annualStats.monthsData.map((m) => {
                const margin = m.receita > 0 ? Math.round((m.saldo / m.receita) * 100) : 0;
                return (
                  <tr key={m.monthNumber} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                      {m.monthName}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-emerald-600">
                      {formatCurrencyBRL(m.receita)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-rose-600">
                      {formatCurrencyBRL(m.despesa)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-bold ${
                        m.saldo >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {formatCurrencyBRL(m.saldo)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-600 dark:text-slate-300 font-semibold">
                      {margin}%
                    </td>
                    <td className="py-2.5 px-3 text-center text-slate-500">{m.count}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 font-bold">
              <tr>
                <td className="py-3 px-3">TOTAL ANUAL ({selectedYear})</td>
                <td className="py-3 px-3 text-right text-emerald-600">
                  {formatCurrencyBRL(annualStats.totalReceita)}
                </td>
                <td className="py-3 px-3 text-right text-rose-600">
                  {formatCurrencyBRL(annualStats.totalDespesa)}
                </td>
                <td className="py-3 px-3 text-right text-emerald-600">
                  {formatCurrencyBRL(annualStats.totalSaldo)}
                </td>
                <td className="py-3 px-3 text-right">
                  {annualStats.totalReceita > 0
                    ? `${Math.round((annualStats.totalSaldo / annualStats.totalReceita) * 100)}%`
                    : '0%'}
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
