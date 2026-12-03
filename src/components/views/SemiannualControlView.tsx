import React, { useState, useMemo } from 'react';
import { useFinance } from '../../context/FinanceContext.tsx';
import { MetricCard } from '../common/MetricCard.tsx';
import { formatCurrencyBRL, calculatePercentageChange } from '../../utils/financialCalculations.ts';
import { PieChart as PieIcon, TrendingUp, TrendingDown, Wallet, Calendar, Download } from 'lucide-react';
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

export const SemiannualControlView: React.FC = () => {
  const { transactions } = useFinance();
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedSemester, setSelectedSemester] = useState<1 | 2>(2); // 1 = S1, 2 = S2

  const semesterMonths = selectedSemester === 1
    ? [
        { code: '01', name: 'Janeiro' },
        { code: '02', name: 'Fevereiro' },
        { code: '03', name: 'Março' },
        { code: '04', name: 'Abril' },
        { code: '05', name: 'Maio' },
        { code: '06', name: 'Junho' },
      ]
    : [
        { code: '07', name: 'Julho' },
        { code: '08', name: 'Agosto' },
        { code: '09', name: 'Setembro' },
        { code: '10', name: 'Outubro' },
        { code: '11', name: 'Novembro' },
        { code: '12', name: 'Dezembro' },
      ];

  const semesterStats = useMemo(() => {
    const monthlyList = semesterMonths.map((m) => {
      const prefix = `${selectedYear}-${m.code}`;
      const items = transactions.filter((t) => t.date.startsWith(prefix));
      let receita = 0;
      let despesa = 0;
      for (const t of items) {
        if (t.status === 'PAGO') {
          if (t.type === 'receita') receita += t.amount;
          if (t.type === 'despesa') despesa += t.amount;
        }
      }
      return {
        month: m.name,
        monthCode: m.code,
        receita,
        despesa,
        saldo: receita - despesa,
        count: items.length,
      };
    });

    const totalReceita = monthlyList.reduce((acc, m) => acc + m.receita, 0);
    const totalDespesa = monthlyList.reduce((acc, m) => acc + m.despesa, 0);
    const totalSaldo = totalReceita - totalDespesa;
    const mediaMensal = totalReceita / 6;

    // Compare with the other semester
    const otherSem = selectedSemester === 1 ? 2 : 1;
    const otherYear = selectedSemester === 1 ? selectedYear - 1 : selectedYear;
    const otherMonths = otherSem === 1
      ? ['01', '02', '03', '04', '05', '06']
      : ['07', '08', '09', '10', '11', '12'];

    let otherReceita = 0;
    for (const mCode of otherMonths) {
      const prefix = `${otherYear}-${mCode}`;
      for (const t of transactions) {
        if (t.date.startsWith(prefix) && t.status === 'PAGO' && t.type === 'receita') {
          otherReceita += t.amount;
        }
      }
    }

    const variation = calculatePercentageChange(totalReceita, otherReceita);

    return {
      monthlyList,
      totalReceita,
      totalDespesa,
      totalSaldo,
      mediaMensal,
      variation,
      otherLabel: `${otherSem}º Semestre de ${otherYear}`,
    };
  }, [transactions, selectedYear, selectedSemester, semesterMonths]);

  const handleExport = () => {
    const data = semesterStats.monthlyList.map((m) => ({
      Mês: m.month,
      'Receita (R$)': m.receita,
      'Despesa (R$)': m.despesa,
      'Resultado Líquido (R$)': m.saldo,
      'Total Lançamentos': m.count,
    }));
    data.push({
      Mês: `TOTAL ${selectedSemester}º SEMESTRE`,
      'Receita (R$)': semesterStats.totalReceita,
      'Despesa (R$)': semesterStats.totalDespesa,
      'Resultado Líquido (R$)': semesterStats.totalSaldo,
      'Total Lançamentos': data.reduce((a, b) => a + (b['Total Lançamentos'] || 0), 0),
    });

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Semestre_${selectedSemester}_${selectedYear}`);
    XLSX.writeFile(wb, `controle_semestral_S${selectedSemester}_${selectedYear}.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* Header Selector */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-sky-500/10 text-sky-600">
            <PieIcon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Controle Financeiro Semestral
            </h2>
            <p className="text-xs text-slate-500">
              {selectedSemester === 1 ? '1º Semestre: Janeiro a Junho' : '2º Semestre: Julho a Dezembro'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-semibold">
            <button
              onClick={() => setSelectedSemester(1)}
              className={`px-3 py-1.5 rounded-lg transition ${
                selectedSemester === 1
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              1º Semestre (Jan-Jun)
            </button>
            <button
              onClick={() => setSelectedSemester(2)}
              className={`px-3 py-1.5 rounded-lg transition ${
                selectedSemester === 2
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              2º Semestre (Jul-Dez)
            </button>
          </div>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(parseInt(e.target.value))}
            className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          >
            {[2024, 2025, 2026, 2027].map((y) => (
              <option key={y} value={y}>
                {y}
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

      {/* Main Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title={`Receita Total (${selectedSemester}º Semestre)`}
          value={formatCurrencyBRL(semesterStats.totalReceita)}
          subtitle={`vs ${semesterStats.otherLabel}`}
          change={semesterStats.variation}
          icon={TrendingUp}
          variant="emerald"
        />
        <MetricCard
          title="Despesas Pagas do Semestre"
          value={formatCurrencyBRL(semesterStats.totalDespesa)}
          subtitle="Consolidação dos 6 meses"
          icon={TrendingDown}
          variant="rose"
        />
        <MetricCard
          title="Resultado Líquido do Semestre"
          value={formatCurrencyBRL(semesterStats.totalSaldo)}
          subtitle={semesterStats.totalSaldo >= 0 ? 'Superávit Semestral' : 'Déficit'}
          icon={Wallet}
          variant={semesterStats.totalSaldo >= 0 ? 'emerald' : 'rose'}
        />
        <MetricCard
          title="Média Mensal do Semestre"
          value={formatCurrencyBRL(semesterStats.mediaMensal)}
          subtitle="Receita média por mês"
          icon={Calendar}
          variant="sky"
        />
      </div>

      {/* Composed Chart of the 6 Months */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Evolução dos 6 Meses do {selectedSemester}º Semestre
        </h3>
        <p className="text-xs text-slate-500 mb-4">Barras de receita e despesa com linha de saldo líquido</p>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={semesterStats.monthlyList}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `R$ ${v}`} />
              <Tooltip
                formatter={(val: any) => [formatCurrencyBRL(val)]}
                contentStyle={{ borderRadius: '12px', fontSize: '12px' }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="receita" name="Receita" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="despesa" name="Despesa" fill="#ef4444" radius={[4, 4, 0, 0]} />
              <Line type="monotone" dataKey="saldo" name="Saldo Líquido" stroke="#38bdf8" strokeWidth={3} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Consolidated Semester Table */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          Tabela Comparativa dos 6 Meses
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
              {semesterStats.monthlyList.map((m) => {
                const margin = m.receita > 0 ? Math.round((m.saldo / m.receita) * 100) : 0;
                return (
                  <tr key={m.monthCode} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-3 font-bold text-slate-900 dark:text-white">{m.month}</td>
                    <td className="py-3 px-3 text-right font-semibold text-emerald-600">{formatCurrencyBRL(m.receita)}</td>
                    <td className="py-3 px-3 text-right font-semibold text-rose-600">{formatCurrencyBRL(m.despesa)}</td>
                    <td
                      className={`py-3 px-3 text-right font-bold ${
                        m.saldo >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {formatCurrencyBRL(m.saldo)}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-600 dark:text-slate-300 font-semibold">{margin}%</td>
                    <td className="py-3 px-3 text-center text-slate-500">{m.count}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 font-bold">
              <tr>
                <td className="py-3 px-3">TOTAL CONSOLIDADO</td>
                <td className="py-3 px-3 text-right text-emerald-600">{formatCurrencyBRL(semesterStats.totalReceita)}</td>
                <td className="py-3 px-3 text-right text-rose-600">{formatCurrencyBRL(semesterStats.totalDespesa)}</td>
                <td className="py-3 px-3 text-right text-emerald-600">{formatCurrencyBRL(semesterStats.totalSaldo)}</td>
                <td className="py-3 px-3 text-right">
                  {semesterStats.totalReceita > 0 ? `${Math.round((semesterStats.totalSaldo / semesterStats.totalReceita) * 100)}%` : '0%'}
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
