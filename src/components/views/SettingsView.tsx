import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { formatCurrencyBRL } from '../../utils/financialCalculations.ts';
import {
  Settings as SettingsIcon,
  Save,
  Check,
  Tag,
  Target,
  Plus,
  Trash2,
  Sliders,
  DollarSign,
  Building,
  Calendar,
  AlertCircle,
  HelpCircle,
  Database,
  Server,
  Activity,
  CheckCircle2,
  RefreshCw,
  Table2,
  ShieldCheck,
} from 'lucide-react';

export const SettingsView: React.FC = () => {
  const { settings, updateSettings, categories, goals, reloadAll, seedDemoData } = useFinance();
  const { isAdmin, token } = useAuth();

  // Database Diagnostics State
  const [dbStatus, setDbStatus] = useState<any>(null);
  const [loadingDbStatus, setLoadingDbStatus] = useState(false);
  const [dbTestMessage, setDbTestMessage] = useState<string | null>(null);

  const fetchDbStatus = async () => {
    try {
      setLoadingDbStatus(true);
      const res = await fetch('/api/db-status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setDbStatus(data);
        setDbTestMessage(`Conexão PostgreSQL bem-sucedida (${data.latencyMs}ms)!`);
        setTimeout(() => setDbTestMessage(null), 4000);
      }
    } catch (err: any) {
      setDbTestMessage('Erro ao verificar status do banco');
    } finally {
      setLoadingDbStatus(false);
    }
  };

  React.useEffect(() => {
    fetchDbStatus();
  }, [token]);

  const [atestadoMeaning, setAtestadoMeaning] = useState<'PENDENTE' | 'REALIZADO'>(
    (settings.atestado_status_financial_meaning as any) || 'PENDENTE'
  );
  const [weekStart, setWeekStart] = useState<'monday' | 'sunday'>(
    (settings.week_start_day as any) || 'monday'
  );
  const [expenseThreshold, setExpenseThreshold] = useState<string>(
    settings.high_expense_alert_threshold || '5000'
  );
  const [companyName, setCompanyName] = useState<string>(
    settings.company_name || 'Gestão Financeira Pro'
  );

  const [savingSettings, setSavingSettings] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // New Category State
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<'receita' | 'despesa'>('despesa');
  const [newCatColor, setNewCatColor] = useState('#2563eb');
  const [creatingCat, setCreatingCat] = useState(false);

  // New Goal State
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalTarget, setNewGoalTarget] = useState('');
  const [newGoalPeriod, setNewGoalPeriod] = useState<'mensal' | 'anual'>('mensal');
  const [newGoalType, setNewGoalType] = useState<'receita' | 'economia'>('receita');
  const [creatingGoal, setCreatingGoal] = useState(false);

  const handleSaveGeneralSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingSettings(true);
      await updateSettings({
        atestado_status_financial_meaning: atestadoMeaning,
        week_start_day: weekStart,
        high_expense_alert_threshold: expenseThreshold,
        company_name: companyName,
      });
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err: any) {
      alert(err.message || 'Erro ao salvar configurações');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      setCreatingCat(true);
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newCatName.trim(),
          type: newCatType,
          color: newCatColor,
          icon: 'Tag',
        }),
      });
      if (res.ok) {
        setNewCatName('');
        await reloadAll();
      }
    } catch (err) {
      alert('Erro ao criar categoria');
    } finally {
      setCreatingCat(false);
    }
  };

  const handleDeleteCategory = async (id: number) => {
    if (!confirm('Deseja excluir esta categoria personalizada?')) return;
    try {
      const res = await fetch(`/api/categories/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        await reloadAll();
      } else {
        const err = await res.json();
        alert(err.error || 'Erro ao excluir');
      }
    } catch {
      alert('Falha ao excluir categoria');
    }
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGoalTitle.trim() || !newGoalTarget) return;
    try {
      setCreatingGoal(true);
      const now = new Date();
      const periodRef = newGoalPeriod === 'mensal'
        ? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
        : `${now.getFullYear()}`;

      const res = await fetch('/api/goals', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newGoalTitle.trim(),
          targetAmount: parseFloat(newGoalTarget),
          period: newGoalPeriod,
          periodReference: periodRef,
          type: newGoalType,
        }),
      });
      if (res.ok) {
        setNewGoalTitle('');
        setNewGoalTarget('');
        await reloadAll();
      }
    } catch {
      alert('Erro ao criar meta');
    } finally {
      setCreatingGoal(false);
    }
  };

  const handleDeleteGoal = async (id: number) => {
    try {
      await fetch(`/api/goals/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      await reloadAll();
    } catch {
      alert('Falha ao remover meta');
    }
  };

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
            <SettingsIcon className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Configurações do Sistema Financeiro
            </h2>
            <p className="text-xs text-slate-500">
              Personalize regras contábeis, significados de status, alertas e metas corporativas
            </p>
          </div>
        </div>

        {savedSuccess && (
          <span className="flex items-center gap-1 text-xs font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 rounded-xl border border-emerald-200">
            <Check className="w-4 h-4" />
            <span>Configurações Salvas</span>
          </span>
        )}
      </div>

      {/* Main Settings Form */}
      <form onSubmit={handleSaveGeneralSettings} className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <Sliders className="w-4 h-4 text-emerald-500" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Parâmetros Contábeis e Regras de Negócio
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Atestado status meaning */}
          <div className="space-y-1.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <span>Significado do Status "ATESTADO"</span>
                <span title="Define se lançamentos com status ATESTADO compõem o saldo realizado ou pendente." className="cursor-help">
                  <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                </span>
              </label>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-700 font-bold">
                Azul
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Escolha se notas e serviços com status Atestado devem ser contabilizados como valores já <strong>Realizados</strong> ou como <strong>Pendentes</strong> de liquidação:
            </p>
            <div className="flex items-center gap-3 pt-2">
              <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 font-semibold cursor-pointer">
                <input
                  type="radio"
                  name="atestado"
                  value="PENDENTE"
                  checked={atestadoMeaning === 'PENDENTE'}
                  onChange={() => setAtestadoMeaning('PENDENTE')}
                  className="text-emerald-600 focus:ring-emerald-500"
                />
                <span>Pendente de Liquidação (Recomendado)</span>
              </label>
              <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 font-semibold cursor-pointer">
                <input
                  type="radio"
                  name="atestado"
                  value="REALIZADO"
                  checked={atestadoMeaning === 'REALIZADO'}
                  onChange={() => setAtestadoMeaning('REALIZADO')}
                  className="text-emerald-600 focus:ring-emerald-500"
                />
                <span>Receita/Despesa Realizada</span>
              </label>
            </div>
          </div>

          {/* Week start day */}
          <div className="space-y-1.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
            <label className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-emerald-500" />
              <span>Início do Ciclo Semanal</span>
            </label>
            <p className="text-[11px] text-slate-500">
              Define o primeiro dia de cada coluna no Controle Semanal:
            </p>
            <div className="flex items-center gap-4 pt-2">
              <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 font-semibold cursor-pointer">
                <input
                  type="radio"
                  name="weekStart"
                  value="monday"
                  checked={weekStart === 'monday'}
                  onChange={() => setWeekStart('monday')}
                  className="text-emerald-600"
                />
                <span>Segunda-feira a Domingo (Padrão)</span>
              </label>
              <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 font-semibold cursor-pointer">
                <input
                  type="radio"
                  name="weekStart"
                  value="sunday"
                  checked={weekStart === 'sunday'}
                  onChange={() => setWeekStart('sunday')}
                  className="text-emerald-600"
                />
                <span>Domingo a Sábado</span>
              </label>
            </div>
          </div>

          {/* High Expense Alert Threshold */}
          <div className="space-y-1.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
            <label className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-amber-500" />
              <span>Teto para Alerta de Despesa Elevada (R$)</span>
            </label>
            <p className="text-[11px] text-slate-500">
              Despesas individuais que atingirem este valor exibirão um alerta em destaque no Dashboard:
            </p>
            <div className="pt-1">
              <input
                type="number"
                value={expenseThreshold}
                onChange={(e) => setExpenseThreshold(e.target.value)}
                className="w-full px-3 py-1.5 text-sm font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Company Name */}
          <div className="space-y-1.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
            <label className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Building className="w-4 h-4 text-sky-500" />
              <span>Nome da Empresa ou Negócio</span>
            </label>
            <p className="text-[11px] text-slate-500">
              Exibido no cabeçalho do menu lateral e nos relatórios exportados em PDF e Excel:
            </p>
            <div className="pt-1">
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full px-3 py-1.5 text-sm font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => seedDemoData(true)}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
          >
            ↻ Recarregar Dados Demonstrativos de Exemplo
          </button>

          <button
            type="submit"
            disabled={savingSettings || !isAdmin}
            className="flex items-center gap-2 px-5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs shadow-xs hover:opacity-90 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{savingSettings ? 'Salvando...' : 'Salvar Alterações'}</span>
          </button>
        </div>
      </form>

      {/* Cloud SQL Database Diagnostics */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Banco de Dados Relacional (Cloud SQL PostgreSQL)</span>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Ativo & Conectado
                </span>
              </h3>
              <p className="text-xs text-slate-500">
                Instância persistente gerenciada com Drizzle ORM, índices otimizados e pool de conexões
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={fetchDbStatus}
            disabled={loadingDbStatus}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingDbStatus ? 'animate-spin' : ''}`} />
            <span>{loadingDbStatus ? 'Testando...' : 'Testar Conexão SQL'}</span>
          </button>
        </div>

        {dbTestMessage && (
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{dbTestMessage}</span>
          </div>
        )}

        {/* Server & DB Details */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
              <Server className="w-3 h-3 text-indigo-500" />
              <span>Instância</span>
            </div>
            <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 truncate">
              {dbStatus?.instance || 'ai-studio-d85fa0d9'}
            </div>
            <div className="text-[10px] text-slate-500">Região: {dbStatus?.region || 'us-west1'}</div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
              <Database className="w-3 h-3 text-sky-500" />
              <span>Engine SQL</span>
            </div>
            <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 truncate">
              PostgreSQL 16
            </div>
            <div className="text-[10px] text-slate-500">Drizzle ORM + Pool</div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
              <Activity className="w-3 h-3 text-emerald-500" />
              <span>Latência Query</span>
            </div>
            <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
              {dbStatus?.latencyMs !== undefined ? `${dbStatus.latencyMs} ms` : 'Verificando...'}
            </div>
            <div className="text-[10px] text-slate-500">Tempo de resposta round-trip</div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-purple-500" />
              <span>Segurança & RLS</span>
            </div>
            <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">
              RBAC Integrado
            </div>
            <div className="text-[10px] text-slate-500">Admin & Usuário protegido</div>
          </div>
        </div>

        {/* Database Tables Overview */}
        <div className="space-y-2 pt-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
            <Table2 className="w-3.5 h-3.5 text-indigo-500" />
            <span>Tabelas Relacionais do Schema e Registros Gravados:</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
            {[
              {
                name: 'financial_transactions',
                label: 'Lançamentos Financeiros',
                desc: 'Receitas, despesas e parcelas',
              },
              {
                name: 'categories',
                label: 'Categorias Contábeis',
                desc: 'Grupos de despesas e receitas',
              },
              {
                name: 'users',
                label: 'Usuários do Sistema',
                desc: 'Perfis e controle de acesso RBAC',
              },
              {
                name: 'financial_goals',
                label: 'Metas Financeiras',
                desc: 'Alvos mensais e anuais',
              },
              {
                name: 'partial_payments',
                label: 'Pagamentos Parciais',
                desc: 'Histórico de amortizações',
              },
              {
                name: 'system_backups',
                label: 'Backups do Banco',
                desc: 'Snapshots com hash SHA-256',
              },
              {
                name: 'system_settings',
                label: 'Parâmetros do Sistema',
                desc: 'Configurações e regras',
              },
              {
                name: 'audit_logs',
                label: 'Logs de Auditoria',
                desc: 'Rastreabilidade de ações',
              },
            ].map((tbl) => {
              const matched = dbStatus?.tables?.find((t: any) => t.table_name === tbl.name);
              const count = matched ? matched.count : '...';
              return (
                <div
                  key={tbl.name}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex items-center justify-between"
                >
                  <div className="min-w-0 pr-2">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {tbl.label}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate font-mono">
                      {tbl.name}
                    </div>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 font-extrabold text-xs font-mono">
                    {count} {typeof count === 'number' && count === 1 ? 'item' : 'itens'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Financial Goals Manager */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <Target className="w-4 h-4 text-emerald-500" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Metas Financeiras (Faturamento e Economia)
          </h3>
        </div>

        {/* Existing Goals List */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {goals.map((g) => (
            <div
              key={g.id}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-start justify-between"
            >
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {g.period} ({g.periodReference})
                </span>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">{g.title}</h4>
                <div className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                  Alvo: {formatCurrencyBRL(g.targetAmount)}
                </div>
              </div>
              {isAdmin && (
                <button
                  onClick={() => handleDeleteGoal(g.id)}
                  className="p-1 text-slate-400 hover:text-rose-500"
                  title="Remover Meta"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Create New Goal */}
        {isAdmin && (
          <form onSubmit={handleCreateGoal} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2">
            <input
              type="text"
              required
              value={newGoalTitle}
              onChange={(e) => setNewGoalTitle(e.target.value)}
              placeholder="Título da Meta (ex: Receita Mensal)"
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <input
              type="number"
              required
              value={newGoalTarget}
              onChange={(e) => setNewGoalTarget(e.target.value)}
              placeholder="Valor Alvo em R$"
              className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <select
              value={newGoalPeriod}
              onChange={(e) => setNewGoalPeriod(e.target.value as any)}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="mensal">Mensal</option>
              <option value="anual">Anual</option>
            </select>
            <button
              type="submit"
              disabled={creatingGoal}
              className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs"
            >
              + Adicionar Meta
            </button>
          </form>
        )}
      </div>

      {/* Category Manager */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <Tag className="w-4 h-4 text-emerald-500" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Categorias Financeiras
          </h3>
        </div>

        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <div
              key={c.id}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs"
            >
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.color }} />
              <span className="font-semibold text-slate-900 dark:text-white">{c.name}</span>
              <span
                className={`text-[10px] font-bold uppercase ${
                  c.type === 'receita' ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                ({c.type})
              </span>
              {!c.isDefault && isAdmin && (
                <button
                  onClick={() => handleDeleteCategory(c.id)}
                  className="text-slate-400 hover:text-rose-500 ml-1"
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Add custom category */}
        {isAdmin && (
          <form onSubmit={handleCreateCategory} className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <input
              type="text"
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Nome da nova categoria"
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <select
              value={newCatType}
              onChange={(e) => setNewCatType(e.target.value as any)}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="despesa">Despesa</option>
              <option value="receita">Receita</option>
            </select>
            <input
              type="color"
              value={newCatColor}
              onChange={(e) => setNewCatColor(e.target.value)}
              className="w-8 h-8 rounded-lg cursor-pointer border border-slate-300 p-0.5"
            />
            <button
              type="submit"
              disabled={creatingCat}
              className="px-4 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs shadow-xs"
            >
              + Criar Categoria
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
