import React, { useState, useMemo } from 'react';
import { FinancialTransaction, TransactionStatus, TransactionType } from '../../types/index.ts';
import { useFinance } from '../../context/FinanceContext.tsx';
import { BadgeStatus } from '../common/BadgeStatus.tsx';
import { formatCurrencyBRL } from '../../utils/financialCalculations.ts';
import {
  Search,
  Filter,
  Plus,
  Trash2,
  Copy,
  Edit2,
  Layers,
  ArrowUpDown,
  Download,
  CheckSquare,
  Square,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  DollarSign,
} from 'lucide-react';
import * as XLSX from 'xlsx';

interface DailyTransactionsViewProps {
  onOpenNewTransaction: () => void;
  onEditTransaction: (tx: FinancialTransaction) => void;
  onDuplicateTransaction: (tx: FinancialTransaction) => void;
  onOpenPartialPayment: (tx: FinancialTransaction) => void;
}

export const DailyTransactionsView: React.FC<DailyTransactionsViewProps> = ({
  onOpenNewTransaction,
  onEditTransaction,
  onDuplicateTransaction,
  onOpenPartialPayment,
}) => {
  const {
    filteredTransactions,
    deleteTransaction,
    updateTransaction,
    batchUpdateStatus,
    typeFilter,
    setTypeFilter,
    statusFilter,
    setStatusFilter,
    searchQuery,
    setSearchQuery,
    dateFilter,
    setDateFilter,
  } = useFinance();

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [sortField, setSortField] = useState<'date' | 'amount' | 'description'>('date');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [txToDelete, setTxToDelete] = useState<FinancialTransaction | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Sorting
  const sortedTransactions = useMemo(() => {
    return [...filteredTransactions].sort((a, b) => {
      let comparison = 0;
      if (sortField === 'date') {
        comparison = a.date.localeCompare(b.date);
      } else if (sortField === 'amount') {
        comparison = a.amount - b.amount;
      } else if (sortField === 'description') {
        comparison = a.description.localeCompare(b.description);
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [filteredTransactions, sortField, sortDirection]);

  // Totals of currently filtered transactions
  const totals = useMemo(() => {
    let receita = 0;
    let despesa = 0;
    for (const t of sortedTransactions) {
      if (t.status === 'CANCELADO') continue;
      if (t.type === 'receita') receita += t.amount;
      if (t.type === 'despesa') despesa += t.amount;
    }
    return {
      receita,
      despesa,
      saldo: receita - despesa,
      count: sortedTransactions.length,
    };
  }, [sortedTransactions]);

  const toggleSort = (field: 'date' | 'amount' | 'description') => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  // Selection handlers
  const handleSelectAll = () => {
    if (selectedIds.length === sortedTransactions.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(sortedTransactions.map((t) => t.id));
    }
  };

  const toggleSelectOne = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleBatchStatus = async (status: TransactionStatus) => {
    if (selectedIds.length === 0) return;
    await batchUpdateStatus(selectedIds, status);
    setSelectedIds([]);
  };

  const confirmDelete = async () => {
    if (!txToDelete) return;
    try {
      setIsDeleting(true);
      await deleteTransaction(txToDelete.id);
      setTxToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  // Quick export to Excel
  const handleExportXLSX = () => {
    const exportData = sortedTransactions.map((t) => ({
      Código: t.uniqueCode,
      Data: t.date,
      Descrição: t.description,
      'Cliente / Responsável': t.clientOrResponsible || '',
      Categoria: t.categoryName,
      Tipo: t.type === 'receita' ? 'Receita' : 'Despesa',
      'Valor (R$)': t.amount,
      Status: t.status,
      'Data Liquidação': t.paymentDate || '',
      'Forma de Pagamento': t.paymentMethod || '',
      Observações: t.notes || '',
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Lançamentos');
    XLSX.writeFile(wb, `lancamentos_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  return (
    <div className="space-y-4">
      {/* Top Filter and Action Bar */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por descrição, cliente, código..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Quick Date Inputs */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span>De:</span>
              <input
                type="date"
                value={dateFilter.startDate}
                onChange={(e) =>
                  setDateFilter((prev) => ({ ...prev, startDate: e.target.value, periodPreset: 'custom' }))
                }
                className="px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span>Até:</span>
              <input
                type="date"
                value={dateFilter.endDate}
                onChange={(e) =>
                  setDateFilter((prev) => ({ ...prev, endDate: e.target.value, periodPreset: 'custom' }))
                }
                className="px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Right Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportXLSX}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar Excel</span>
            </button>
            <button
              onClick={onOpenNewTransaction}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition"
            >
              <Plus className="w-4 h-4" />
              <span>Novo Lançamento</span>
            </button>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-400 font-semibold mr-1">Tipo:</span>
            {(['all', 'receita', 'despesa'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                  typeFilter === t
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t === 'all' ? 'Todos' : t === 'receita' ? 'Receitas' : 'Despesas'}
              </button>
            ))}

            <span className="text-slate-400 font-semibold ml-3 mr-1">Status:</span>
            {['all', 'PAGO', 'PENDENTE', 'ATESTADO', 'PARCIALMENTE_PAGO', 'CANCELADO'].map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                  statusFilter === s
                    ? 'bg-emerald-600 text-white font-bold'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {s === 'all' ? 'Todos Status' : s.replace('_', ' ')}
              </button>
            ))}
          </div>

          {/* Batch Actions Bar (when items selected) */}
          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2 p-1 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
              <span className="font-bold">{selectedIds.length} selecionado(s):</span>
              <button
                onClick={() => handleBatchStatus('PAGO')}
                className="px-2 py-0.5 rounded-md bg-emerald-600 text-white font-semibold hover:bg-emerald-500"
              >
                Marcar como PAGO
              </button>
              <button
                onClick={() => handleBatchStatus('PENDENTE')}
                className="px-2 py-0.5 rounded-md bg-amber-600 text-white font-semibold hover:bg-amber-500"
              >
                Marcar PENDENTE
              </button>
              <button
                onClick={() => handleBatchStatus('CANCELADO')}
                className="px-2 py-0.5 rounded-md bg-rose-600 text-white font-semibold hover:bg-rose-500"
              >
                CANCELAR
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Financial Spreadsheet Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#0b1329] text-slate-200 uppercase text-[10px] tracking-wider sticky top-0 z-10 select-none">
              <tr>
                <th className="py-3 px-3 w-8 text-center">
                  <button onClick={handleSelectAll} className="cursor-pointer">
                    {selectedIds.length === sortedTransactions.length && sortedTransactions.length > 0 ? (
                      <CheckSquare className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400" />
                    )}
                  </button>
                </th>
                <th className="py-3 px-3">Código</th>
                <th
                  onClick={() => toggleSort('date')}
                  className="py-3 px-3 cursor-pointer hover:text-white"
                >
                  <div className="flex items-center gap-1">
                    <span>Data</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort('description')}
                  className="py-3 px-3 cursor-pointer hover:text-white"
                >
                  <div className="flex items-center gap-1">
                    <span>Descrição / Detalhes</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-3 px-3">Cliente / Fornecedor</th>
                <th className="py-3 px-3">Categoria</th>
                <th className="py-3 px-3">Tipo</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Pagamento</th>
                <th
                  onClick={() => toggleSort('amount')}
                  className="py-3 px-3 text-right cursor-pointer hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Valor (R$)</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-3 px-3 text-center w-28">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sortedTransactions.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400 text-xs">
                    Nenhum lançamento encontrado com os filtros atuais.
                  </td>
                </tr>
              ) : (
                sortedTransactions.map((tx) => {
                  const isSelected = selectedIds.includes(tx.id);
                  const isPartial = tx.status === 'PARCIALMENTE_PAGO';

                  return (
                    <tr
                      key={tx.id}
                      className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                        isSelected ? 'bg-emerald-50/50 dark:bg-emerald-950/20' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => toggleSelectOne(tx.id)}
                          className="cursor-pointer"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-300 dark:text-slate-600" />
                          )}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {tx.uniqueCode}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300 font-medium">
                        {tx.date}
                      </td>
                      <td className="py-2.5 px-3 max-w-xs">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {tx.description}
                        </div>
                        {tx.notes && (
                          <div className="text-[10px] text-slate-400 truncate">{tx.notes}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {tx.clientOrResponsible || '—'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium text-[11px]">
                          {tx.categoryName}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-bold text-[11px] ${
                            tx.type === 'receita'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {tx.type === 'receita' ? (
                            <>
                              <TrendingUp className="w-3 h-3" />
                              <span>Receita</span>
                            </>
                          ) : (
                            <>
                              <TrendingDown className="w-3 h-3" />
                              <span>Despesa</span>
                            </>
                          )}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <BadgeStatus
                          status={tx.status}
                          editable
                          onStatusChange={(newStatus) => updateTransaction(tx.id, { status: newStatus })}
                          size="sm"
                        />
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-500 text-[11px]">
                        <div>{tx.paymentMethod || 'PIX'}</div>
                        {tx.paymentDate && (
                          <div className="text-[10px] text-slate-400">Liq: {tx.paymentDate}</div>
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-bold whitespace-nowrap text-sm ${
                          tx.type === 'receita'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {tx.type === 'despesa' ? '- ' : '+ '}
                        {formatCurrencyBRL(tx.amount)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-center">
                        <div className="flex items-center justify-center gap-1">
                          {isPartial && (
                            <button
                              type="button"
                              onClick={() => onOpenPartialPayment(tx)}
                              title="Adicionar Parcela"
                              className="p-1 rounded-md text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/40"
                            >
                              <Layers className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditTransaction(tx)}
                            title="Editar"
                            className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateTransaction(tx)}
                            title="Duplicar Lançamento"
                            className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setTxToDelete(tx)}
                            title="Excluir Lançamento"
                            className="p-1 rounded-md text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {/* Automatic Totals Footer */}
            <tfoot className="bg-slate-100 dark:bg-slate-800/90 font-bold text-xs border-t-2 border-slate-300 dark:border-slate-700">
              <tr>
                <td colSpan={6} className="py-3 px-4 text-slate-600 dark:text-slate-300">
                  Total Geral Filtrado ({totals.count} registros)
                </td>
                <td colSpan={2} className="py-3 px-3 text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                  Receitas: {formatCurrencyBRL(totals.receita)}
                </td>
                <td className="py-3 px-3 text-rose-600 dark:text-rose-400 whitespace-nowrap">
                  Despesas: {formatCurrencyBRL(totals.despesa)}
                </td>
                <td
                  className={`py-3 px-3 text-right text-sm whitespace-nowrap ${
                    totals.saldo >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  Saldo: {formatCurrencyBRL(totals.saldo)}
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {txToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Confirmar Exclusão
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Tem certeza que deseja excluir o lançamento{' '}
              <strong>"{txToDelete.description}"</strong> no valor de{' '}
              <strong>{formatCurrencyBRL(txToDelete.amount)}</strong> ({txToDelete.uniqueCode})? Esta
              ação recalculará todos os relatórios e não pode ser desfeita.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setTxToDelete(null)}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-xs"
              >
                {isDeleting ? 'Excluindo...' : 'Sim, Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
