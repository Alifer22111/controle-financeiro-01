import React, { useMemo } from 'react';
import { useFinance } from '../../context/FinanceContext.tsx';
import { MetricCard } from '../common/MetricCard.tsx';
import { BadgeStatus } from '../common/BadgeStatus.tsx';
import { formatCurrencyBRL, calculatePercentageChange } from '../../utils/financialCalculations.ts';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Clock,
  XCircle,
  Hash,
  BarChart2,
  Calendar,
  AlertTriangle,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';

interface DashboardViewProps {
  onNavigateToTransactions: () => void;
  onOpenNewTransaction: () => void;
}

const CATEGORY_COLORS = [
  '#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6',
  '#ec4899', '#06b6d4', '#14b8a6', '#f97316', '#64748b',
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigateToTransactions,
  onOpenNewTransaction,
}) => {
  const { summary, filteredTransactions, transactions, settings } = useFinance();

  // High expense alert threshold
  const threshold = parseFloat(settings.high_expense_alert_threshold) || 5000;
  const highExpenses = useMemo(() => {
    return filteredTransactions.filter((t) => t.type === 'despesa' && t.amount >= threshold);
  }, [filteredTransactions, threshold]);

  // Group by day for chronological charts
  const dailyChartData = useMemo(() => {
    const map = new Map<string, { date: string; receita: number; despesa: number; saldo: number }>();
    
    // Sort transactions by date ascending
    const sorted = [...filteredTransactions].sort((a, b) => a.date.localeCompare(b.date));
    let accumulatedBalance = 0;

    for (const t of sorted) {
      if (t.status === 'CANCELADO') continue;
      const d = t.date;
      if (!map.has(d)) {
        map.set(d, { date: d.slice(5), receita: 0, despesa: 0, saldo: 0 });
      }
      const entry = map.get(d)!;
      const isPaid = t.status === 'PAGO' || (t.status === 'ATESTADO' && settings.atestado_status_financial_meaning === 'REALIZADO');
      
      if (isPaid) {
        if (t.type === 'receita') entry.receita += t.amount;
        if (t.type === 'despesa') entry.despesa += t.amount;
      }
    }

    const data = Array.from(map.values());
    for (const item of data) {
      accumulatedBalance += item.receita - item.despesa;
      item.saldo = accumulatedBalance;
    }
    return data;
  }, [filteredTransactions, settings]);

  // Group by Category for Pie Chart
  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of filteredTransactions) {
      if (t.type === 'despesa' && t.status !== 'CANCELADO') {
        const cat = t.categoryName || 'Outras';
        map.set(cat, (map.get(cat) || 0) + t.amount);
      }
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value: Math.round(value) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [filteredTransactions]);

  // Monthly Comparison (last 4 months)
  const monthlyComparisonData = useMemo(() => {
    const monthsMap = new Map<string, { month: string; receita: number; despesa: number }>();
    for (const t of transactions) {
      if (t.status === 'CANCELADO') continue;
      if (t.status !== 'PAGO') continue;
      const monthKey = t.date.slice(0, 7); // YYYY-MM
      if (!monthsMap.has(monthKey)) {
        monthsMap.set(monthKey, { month: monthKey, receita: 0, despesa: 0 });
      }
      const entry = monthsMap.get(monthKey)!;
      if (t.type === 'receita') entry.receita += t.amount;
      if (t.type === 'despesa') entry.despesa += t.amount;
    }
    return Array.from(monthsMap.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6);
  }, [transactions]);

  // Recent transactions list
  const recentTransactions = useMemo(() => {
    return [...filteredTransactions].slice(0, 7);
  }, [filteredTransactions]);

  return (
    <div className="space-y-6">
      {/* High Expense Alert Banner if any */}
      {highExpenses.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 shrink-0 mt-0.5">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                Alerta de Despesa Elevada Detectado
              </h3>
              <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                Existem {highExpenses.length} despesa(s) no período que ultrapassam o teto de{' '}
                <strong>{formatCurrencyBRL(threshold)}</strong> (ex: {highExpenses[0].description} -{' '}
                {formatCurrencyBRL(highExpenses[0].amount)}).
              </p>
            </div>
          </div>
          <button
            onClick={onNavigateToTransactions}
            className="text-xs font-bold text-amber-800 dark:text-amber-300 hover:underline shrink-0"
          >
            Ver Detalhes →
          </button>
        </div>
      )}

      {/* Main Metric Cards Grid (10 Requested Indicators) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <MetricCard
          title="Receita Realizada"
          value={formatCurrencyBRL(summary.receitaRealizada)}
          subtitle="Efetivamente recebido"
          icon={TrendingUp}
          variant="emerald"
          tooltip="Soma das receitas com status PAGO (e parcelas já liquidadas)."
        />
        <MetricCard
          title="Despesas Realizadas"
          value={formatCurrencyBRL(summary.despesaRealizada)}
          subtitle="Efetivamente pago"
          icon={TrendingDown}
          variant="rose"
          tooltip="Soma das despesas com status PAGO (e parcelas pagas)."
        />
        <MetricCard
          title="Saldo Líquido Realizado"
          value={formatCurrencyBRL(summary.resultadoLiquido)}
          subtitle={summary.resultadoLiquido >= 0 ? 'Superávit / Lucro' : 'Déficit no Período'}
          icon={Wallet}
          variant={summary.resultadoLiquido >= 0 ? 'emerald' : 'rose'}
          tooltip="Receita recebida menos despesas pagas."
        />
        <MetricCard
          title="Total Pendente"
          value={formatCurrencyBRL(summary.receitaPendente + summary.despesaPendente)}
          subtitle={`A receber: ${formatCurrencyBRL(summary.receitaPendente)}`}
          icon={Clock}
          variant="amber"
          tooltip="Valores a pagar e a receber com status PENDENTE."
        />
        <MetricCard
          title="Saldo Projetado"
          value={formatCurrencyBRL(summary.saldoProjetado)}
          subtitle="Realizado + Pendências"
          icon={BarChart2}
          variant={summary.saldoProjetado >= 0 ? 'sky' : 'rose'}
          tooltip="Saldo considerando valores futuros e pendentes."
        />
      </div>

      {/* Secondary Row of Indicators */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Total Cancelado
          </div>
          <div className="text-lg font-bold text-rose-600 dark:text-rose-400 mt-1">
            {formatCurrencyBRL(summary.totalCancelado)}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Excluído do resultado</div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Total Lançamentos
          </div>
          <div className="text-lg font-bold text-slate-900 dark:text-white mt-1">
            {summary.totalLançamentos} reg.
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">No filtro selecionado</div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Média Diária de Receita
          </div>
          <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {formatCurrencyBRL(summary.mediaDiariaReceita)}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Por dia com atividade</div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Margem Financeira
          </div>
          <div className="text-lg font-bold text-sky-600 dark:text-sky-400 mt-1">
            {summary.receitaRealizada > 0
              ? `${Math.round((summary.resultadoLiquido / summary.receitaRealizada) * 100)}%`
              : '0%'}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Resultado / Receita</div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Flow: Receitas vs Despesas por Dia */}
        <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Fluxo Diário: Receitas versus Despesas
              </h3>
              <p className="text-xs text-slate-500">Valores liquidados ao longo do período selecionado</p>
            </div>
          </div>
          <div className="h-64 w-full">
            {dailyChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyChartData}>
                  <defs>
                    <linearGradient id="colorRec" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorDesp" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `R$ ${v}`} />
                  <Tooltip
                    formatter={(val: any) => [formatCurrencyBRL(val)]}
                    contentStyle={{ borderRadius: '12px', fontSize: '12px' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="receita"
                    name="Receita"
                    stroke="#10b981"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorRec)"
                  />
                  <Area
                    type="monotone"
                    dataKey="despesa"
                    name="Despesa"
                    stroke="#ef4444"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorDesp)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Nenhum lançamento registrado no período selecionado.
              </div>
            )}
          </div>
        </div>

        {/* Expenses by Category */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Distribuição por Categoria
            </h3>
            <p className="text-xs text-slate-500">Composição das principais despesas</p>
          </div>
          <div className="h-52 w-full my-auto">
            {categoryData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {categoryData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={CATEGORY_COLORS[index % CATEGORY_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: any) => [formatCurrencyBRL(val)]}
                    contentStyle={{ borderRadius: '12px', fontSize: '12px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Sem despesas no período.
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5 pt-2 text-[11px]">
            {categoryData.map((cat, idx) => (
              <div key={cat.name} className="flex items-center gap-1.5 truncate">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length] }}
                />
                <span className="truncate text-slate-600 dark:text-slate-300">{cat.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2 of Charts: Evolução do Saldo & Comparação entre Meses */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Evolução do Saldo Acumulado</h3>
          <p className="text-xs text-slate-500 mb-4">Curva patrimonial de resultado líquido acumulado</p>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dailyChartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `R$ ${v}`} />
                <Tooltip
                  formatter={(val: any) => [formatCurrencyBRL(val), 'Saldo Acumulado']}
                  contentStyle={{ borderRadius: '12px', fontSize: '12px' }}
                />
                <Line
                  type="monotone"
                  dataKey="saldo"
                  stroke="#38bdf8"
                  strokeWidth={3}
                  dot={{ r: 3 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Comparação entre Meses</h3>
          <p className="text-xs text-slate-500 mb-4">Receitas e despesas liquidadas mês a mês</p>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyComparisonData}>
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
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Transactions Table Preview */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Últimos Lançamentos Registrados
            </h3>
            <p className="text-xs text-slate-500">Transações mais recentes no sistema financeiro</p>
          </div>
          <button
            onClick={onNavigateToTransactions}
            className="flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
          >
            <span>Ver Planilha Completa</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] tracking-wider border-y border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-3">Código</th>
                <th className="py-2.5 px-3">Data</th>
                <th className="py-2.5 px-3">Descrição</th>
                <th className="py-2.5 px-3">Categoria</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Valor (R$)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentTransactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                  <td className="py-2 px-3 font-mono text-[11px] text-slate-500">{tx.uniqueCode}</td>
                  <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{tx.date}</td>
                  <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">
                    {tx.description}
                  </td>
                  <td className="py-2 px-3 text-slate-500">{tx.categoryName}</td>
                  <td className="py-2 px-3">
                    <BadgeStatus status={tx.status} size="sm" />
                  </td>
                  <td
                    className={`py-2 px-3 text-right font-bold ${
                      tx.type === 'receita'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {tx.type === 'despesa' ? '- ' : '+ '}
                    {formatCurrencyBRL(tx.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
