import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import {
  FinancialTransaction,
  Category,
  FinancialGoal,
  SystemSettingsMap,
  TransactionStatus,
  TransactionType,
} from '../types/index.ts';
import {
  calculateFinancialSummary,
  PeriodSummary,
  FinancialSettingsConfig,
  DEFAULT_SETTINGS,
} from '../utils/financialCalculations.ts';
import { useAuth } from './AuthContext.tsx';

interface FinanceContextType {
  transactions: FinancialTransaction[];
  filteredTransactions: FinancialTransaction[];
  categories: Category[];
  goals: FinancialGoal[];
  settings: SystemSettingsMap;
  loading: boolean;
  refreshing: boolean;
  summary: PeriodSummary;
  dateFilter: {
    startDate: string;
    endDate: string;
    periodPreset: string;
  };
  setDateFilter: React.Dispatch<
    React.SetStateAction<{
      startDate: string;
      endDate: string;
      periodPreset: string;
    }>
  >;
  typeFilter: 'all' | 'receita' | 'despesa';
  setTypeFilter: (t: 'all' | 'receita' | 'despesa') => void;
  statusFilter: string;
  setStatusFilter: (s: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  reloadAll: () => Promise<void>;
  addTransaction: (data: Partial<FinancialTransaction> & { partialAmount?: number }) => Promise<void>;
  updateTransaction: (id: number, data: Partial<FinancialTransaction>) => Promise<void>;
  deleteTransaction: (id: number) => Promise<void>;
  batchUpdateStatus: (ids: number[], status: TransactionStatus) => Promise<void>;
  addPartialPayment: (id: number, amount: number, paymentDate: string, notes?: string) => Promise<void>;
  importTransactionsList: (items: any[]) => Promise<number>;
  updateSettings: (newSettings: Partial<SystemSettingsMap>) => Promise<void>;
  seedDemoData: (force?: boolean) => Promise<void>;
}

const FinanceContext = createContext<FinanceContextType | undefined>(undefined);

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { token } = useAuth();
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [goals, setGoals] = useState<FinancialGoal[]>([]);
  const [settings, setSettings] = useState<SystemSettingsMap>({
    atestado_status_financial_meaning: 'PENDENTE',
    week_start_day: 'monday',
    high_expense_alert_threshold: '5000',
    company_name: 'Gestão Financeira Pro',
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [dateFilter, setDateFilter] = useState<{
    startDate: string;
    endDate: string;
    periodPreset: string;
  }>(() => {
    // Default: Current month
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    return {
      startDate: `${year}-${month}-01`,
      endDate: `${year}-${month}-31`,
      periodPreset: 'this_month',
    };
  });

  const [typeFilter, setTypeFilter] = useState<'all' | 'receita' | 'despesa'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const authHeaders = useMemo(() => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) h['Authorization'] = `Bearer ${token}`;
    return h;
  }, [token]);

  // Load all data
  const reloadAll = async () => {
    try {
      setRefreshing(true);
      const [txRes, catRes, goalRes, setRes] = await Promise.all([
        fetch('/api/transactions'),
        fetch('/api/categories'),
        fetch('/api/goals'),
        fetch('/api/settings'),
      ]);

      if (txRes.ok) {
        const txs = await txRes.json();
        setTransactions(txs);
        // If empty on first visit, automatically seed demo data so user doesn't see a blank slate
        if (txs.length === 0) {
          await fetch('/api/seed-demo', { method: 'POST' });
          const retryRes = await fetch('/api/transactions');
          if (retryRes.ok) setTransactions(await retryRes.json());
        }
      }
      if (catRes.ok) setCategories(await catRes.json());
      if (goalRes.ok) setGoals(await goalRes.json());
      if (setRes.ok) {
        const s = await setRes.json();
        if (s && Object.keys(s).length > 0) {
          setSettings((prev) => ({ ...prev, ...s }));
        }
      }
    } catch (err) {
      console.error('Failed to load financial data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    reloadAll();
  }, [token]);

  // Derived filtered transactions
  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      // Date filter
      if (dateFilter.startDate && t.date < dateFilter.startDate) return false;
      if (dateFilter.endDate && t.date > dateFilter.endDate) return false;

      // Type filter
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;

      // Status filter
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          t.description.toLowerCase().includes(q) ||
          (t.clientOrResponsible && t.clientOrResponsible.toLowerCase().includes(q)) ||
          t.uniqueCode.toLowerCase().includes(q) ||
          t.categoryName.toLowerCase().includes(q);
        if (!match) return false;
      }

      return true;
    });
  }, [transactions, dateFilter, typeFilter, statusFilter, searchQuery]);

  // Configuration mapping for calculation engine
  const calculationConfig: FinancialSettingsConfig = useMemo(() => ({
    atestadoFinancialMeaning: settings.atestado_status_financial_meaning || 'PENDENTE',
    weekStartDay: settings.week_start_day || 'monday',
    highExpenseAlertThreshold: parseFloat(settings.high_expense_alert_threshold) || 5000,
  }), [settings]);

  // Summary computed using pure financial calculations engine
  const summary: PeriodSummary = useMemo(() => {
    return calculateFinancialSummary(filteredTransactions, calculationConfig);
  }, [filteredTransactions, calculationConfig]);

  // CRUD actions
  const addTransaction = async (data: Partial<FinancialTransaction> & { partialAmount?: number }) => {
    const res = await fetch('/api/transactions', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao adicionar lançamento');
    }
    await reloadAll();
  };

  const updateTransaction = async (id: number, data: Partial<FinancialTransaction>) => {
    const res = await fetch(`/api/transactions/${id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao atualizar lançamento');
    }
    await reloadAll();
  };

  const deleteTransaction = async (id: number) => {
    const res = await fetch(`/api/transactions/${id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao excluir lançamento');
    }
    await reloadAll();
  };

  const batchUpdateStatus = async (ids: number[], status: TransactionStatus) => {
    const res = await fetch('/api/transactions/batch-status', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ ids, status }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao atualizar lançamentos em lote');
    }
    await reloadAll();
  };

  const addPartialPayment = async (
    id: number,
    amount: number,
    paymentDate: string,
    notes?: string
  ) => {
    const res = await fetch(`/api/transactions/${id}/partial-payment`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ amount, paymentDate, notes }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao registrar pagamento parcial');
    }
    await reloadAll();
  };

  const importTransactionsList = async (items: any[]) => {
    const res = await fetch('/api/transactions/import', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ items }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao importar planilha');
    }
    const data = await res.json();
    await reloadAll();
    return data.count || items.length;
  };

  const updateSettings = async (newSettings: Partial<SystemSettingsMap>) => {
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify(newSettings),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao salvar configurações');
    }
    setSettings((prev) => ({ ...prev, ...newSettings } as SystemSettingsMap));
  };

  const seedDemoData = async (force = false) => {
    const res = await fetch(`/api/seed-demo${force ? '?force=true' : ''}`, {
      method: 'POST',
      headers: authHeaders,
    });
    if (res.ok) {
      await reloadAll();
    }
  };

  return (
    <FinanceContext.Provider
      value={{
        transactions,
        filteredTransactions,
        categories,
        goals,
        settings,
        loading,
        refreshing,
        summary,
        dateFilter,
        setDateFilter,
        typeFilter,
        setTypeFilter,
        statusFilter,
        setStatusFilter,
        searchQuery,
        setSearchQuery,
        reloadAll,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        batchUpdateStatus,
        addPartialPayment,
        importTransactionsList,
        updateSettings,
        seedDemoData,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
};

export const useFinance = () => {
  const context = useContext(FinanceContext);
  if (!context) throw new Error('useFinance must be used within a FinanceProvider');
  return context;
};
