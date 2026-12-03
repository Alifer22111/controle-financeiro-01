import React, { useState, useMemo } from 'react';
import { useFinance } from '../../context/FinanceContext.tsx';
import { MetricCard } from '../common/MetricCard.tsx';
import { formatCurrencyBRL, calculatePercentageChange } from '../../utils/financialCalculations.ts';
import {
  Layers,
  TrendingUp,
  TrendingDown,
  Wallet,
  Download,
  Calendar,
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
} from 'recharts';
import * as XLSX from 'xlsx';

export const QuarterlyControlView: React.FC = () => {
  const { transactions } = useFinance();
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedQuarter, setSelectedQuarter] = useState<1 | 2 | 3 | 4>(4); // Q1, Q2, Q3, Q4

  const quartersDef = [
    { q: 1, name: '1º Trimestre (Jan - Mar)', months: ['01', '02', '03'], names: ['Janeiro', 'Fevereiro', 'Março'] },
    { q: 2, name: '2º Trimestre (Abr - Jun)', months: ['04', '05', '06'], names: ['Abril', 'Maio', 'Junho'] },
    { q: 3, name: '3º Trimestre (Jul - Set)', months: ['07', '08', '09'], names: ['Julho', 'Agosto', 'Setembro'] },
    { q: 4, name: '4º Trimestre (Out - Dez)', months: ['10', '11', '12'], names: ['Outubro', 'Novembro', 'Dezembro'] },
  ];

  const currentQDef = quartersDef[selectedQuarter - 1];

  // Current quarter data
  const quarterStats = useMemo(() => {
    const monthlyBreakdown = currentQDef.months.map((mStr, idx) => {
      const prefix = `${selectedYear}-${mStr}`;
      const mItems = transactions.filter((t) => t.date.startsWith(prefix));
      let receita = 0;
      let despesa = 0;
      let pendente = 0;
      for (const t of mItems) {
        if (t.status === 'CANCELADO') continue;
        if (t.status === 'PENDENTE') pendente += t.amount;
        if (t.status === 'PAGO') {
          if (t.type === 'receita') receita += t.amount;
          if (t.type === 'despesa') despesa += t.amount;
        }
      }
      return {
        monthKey: prefix,
        monthName: currentQDef.names[idx],
        receita,
        despesa,
        saldo: receita - despesa,
        pendente,
        count: mItems.length,
      };
    });

    const totalReceita = monthlyBreakdown.reduce((acc, m) => acc + m.receita, 0);
    const totalDespesa = monthlyBreakdown.reduce((acc, m) => acc + m.despesa, 0);
    const totalSaldo = totalReceita - totalDespesa;
    const mediaMensal = totalReceita / 3;

    // Previous Quarter comparison
    const prevQ = selectedQuarter === 1 ? 4 : selectedQuarter - 1;
    const prevQYear = selectedQuarter === 1 ? selectedYear - 1 : selectedYear;
    const prevQDef = quartersDef[prevQ - 1];
    let prevTotalReceita = 0;

    for (const mStr of prevQDef.months) {
      const prefix = `${prevQYear}-${mStr}`;
      for (const t of transactions) {
        if (t.date.startsWith(prefix) && t.status === 'PAGO' && t.type === 'receita') {
          prevTotalReceita += t.amount;
        }
      }
    }

    const quarterGrowth = calculatePercentageChange(totalReceita, prevTotalReceita);

    return {
      monthlyBreakdown,
      totalReceita,
      totalDespesa,
      totalSaldo,
      mediaMensal,
      quarterGrowth,
      prevQName: `${prevQDef.name} (${prevQYear})`,
    };
  }, [transactions, selectedYear, selectedQuarter, currentQDef]);

  const handleExport = () => {
    const data = quarterStats.monthlyBreakdown.map((m) => ({
      Mês: m.monthName,
      'Receita (R$)': m.receita,
      'Despesa (R$)': m.despesa,
      'Resultado Líquido (R$)': m.saldo,
      'Valores Pendentes (R$)': m.pendente,
      'Qtd Lançamentos': m.count,
    }));
    data.push({
      Mês: 'TOTAL TRIMESTRE',
      'Receita (R$)': quarterStats.totalReceita,
      'Despesa (R$)': quarterStats.totalDespesa,
      'Resultado Líquido (R$)': quarterStats.totalSaldo,
      'Valores Pendentes (R$)': 0,
      'Qtd Lançamentos': data.reduce((a, b) => a + (b['Qtd Lançamentos'] || 0), 0),
    });

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Q${selectedQuarter}_${selectedYear}`);
    XLSX.writeFile(wb, `relatorio_trimestral_Q${selectedQuarter}_${selectedYear}.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* Header Selector */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Controle Financeiro Trimestral
            </h2>
            <p className="text-xs text-slate-500">
              Consolidação de 3 meses com evolução e médias contábeis
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Quarter Pills */}
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-semibold">
            {[1, 2, 3, 4].map((q) => (
              <button
                key={q}
                onClick={() => setSelectedQuarter(q as any)}
                className={`px-3 py-1.5 rounded-lg transition ${
                  selectedQuarter === q
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                Q{q}
              </button>
            ))}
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
          title={`Receita Total (${currentQDef.name.slice(0, 12)})`}
          value={formatCurrencyBRL(quarterStats.totalReceita)}
          subtitle="vs trimestre anterior"
          change={quarterStats.quarterGrowth}
          icon={TrendingUp}
          variant="emerald"
        />
        <MetricCard
          title="Despesas Totais do Trimestre"
          value={formatCurrencyBRL(quarterStats.totalDespesa)}
          subtitle="Pagamentos consolidados"
          icon={TrendingDown}
          variant="rose"
        />
        <MetricCard
          title="Resultado Líquido do Trimestre"
          value={formatCurrencyBRL(quarterStats.totalSaldo)}
          subtitle={quarterStats.totalSaldo >= 0 ? 'Superávit Trimestral' : 'Déficit'}
          icon={Wallet}
          variant={quarterStats.totalSaldo >= 0 ? 'emerald' : 'rose'}
        />
        <MetricCard
          title="Média Mensal de Receita"
          value={formatCurrencyBRL(quarterStats.mediaMensal)}
          subtitle="Média por mês do trimestre"
          icon={Calendar}
          variant="sky"
        />
      </div>

      {/* Monthly Chart Comparison in Quarter */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Evolução Mês a Mês ({currentQDef.name})
        </h3>
        <p className="text-xs text-slate-500 mb-4">Comparativo direto entre os 3 meses do trimestre</p>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={quarterStats.monthlyBreakdown}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
              <XAxis dataKey="monthName" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `R$ ${v}`} />
              <Tooltip
                formatter={(val: any) => [formatCurrencyBRL(val)]}
                contentStyle={{ borderRadius: '12px', fontSize: '12px' }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="receita" name="Receitas Realizadas" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="despesa" name="Despesas Pagas" fill="#ef4444" radius={[4, 4, 0, 0]} />
              <Bar dataKey="saldo" name="Resultado Líquido" fill="#38bdf8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Monthly Breakdown Table */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          Demonstrativo Detalhado por Mês
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 uppercase text-[10px] text-slate-400">
              <tr>
                <th className="py-2.5 px-3">Mês</th>
                <th className="py-2.5 px-3 text-right">Receita Realizada</th>
                <th className="py-2.5 px-3 text-right">Despesas Pagas</th>
                <th className="py-2.5 px-3 text-right">Resultado Líquido</th>
                <th className="py-2.5 px-3 text-right">Margem Líquida</th>
                <th className="py-2.5 px-3 text-center">Registros</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {quarterStats.monthlyBreakdown.map((m) => {
                const margin = m.receita > 0 ? Math.round((m.saldo / m.receita) * 100) : 0;
                return (
                  <tr key={m.monthKey} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-3 font-bold text-slate-900 dark:text-white">
                      {m.monthName}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatCurrencyBRL(m.receita)}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-rose-600 dark:text-rose-400">
                      {formatCurrencyBRL(m.despesa)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-bold ${
                        m.saldo >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatCurrencyBRL(m.saldo)}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-slate-600 dark:text-slate-300">
                      {margin}%
                    </td>
                    <td className="py-3 px-3 text-center text-slate-500">{m.count}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 font-bold">
              <tr>
                <td className="py-3 px-3 text-slate-900 dark:text-white">TOTAL CONSOLIDADO</td>
                <td className="py-3 px-3 text-right text-emerald-600 dark:text-emerald-400">
                  {formatCurrencyBRL(quarterStats.totalReceita)}
                </td>
                <td className="py-3 px-3 text-right text-rose-600 dark:text-rose-400">
                  {formatCurrencyBRL(quarterStats.totalDespesa)}
                </td>
                <td
                  className={`py-3 px-3 text-right ${
                    quarterStats.totalSaldo >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatCurrencyBRL(quarterStats.totalSaldo)}
                </td>
                <td className="py-3 px-3 text-right">
                  {quarterStats.totalReceita > 0
                    ? `${Math.round((quarterStats.totalSaldo / quarterStats.totalReceita) * 100)}%`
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
