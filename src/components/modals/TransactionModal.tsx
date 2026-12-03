import React, { useState, useEffect } from 'react';
import { FinancialTransaction, TransactionStatus, TransactionType, PaymentMethod } from '../../types/index.ts';
import { useFinance } from '../../context/FinanceContext.tsx';
import { formatCurrencyBRL, parseCurrencyInput } from '../../utils/financialCalculations.ts';
import { X, Check, DollarSign, Calendar, Tag, CreditCard, User, FileText, AlertCircle } from 'lucide-react';

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialData?: FinancialTransaction | null;
  isDuplicate?: boolean;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  onClose,
  initialData,
  isDuplicate = false,
}) => {
  const { categories, addTransaction, updateTransaction } = useFinance();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [type, setType] = useState<TransactionType>('receita');
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [description, setDescription] = useState<string>('');
  const [clientOrResponsible, setClientOrResponsible] = useState<string>('');
  const [categoryName, setCategoryName] = useState<string>('');
  const [categoryId, setCategoryId] = useState<number | undefined>(undefined);
  const [amountInput, setAmountInput] = useState<string>('');
  const [status, setStatus] = useState<TransactionStatus>('PENDENTE');
  const [paymentDate, setPaymentDate] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | string>('PIX');
  const [notes, setNotes] = useState<string>('');
  const [partialAmount, setPartialAmount] = useState<string>('');

  useEffect(() => {
    if (initialData) {
      setType(initialData.type);
      setDate(initialData.date);
      setDescription(isDuplicate ? `${initialData.description} (Cópia)` : initialData.description);
      setClientOrResponsible(initialData.clientOrResponsible || '');
      setCategoryName(initialData.categoryName);
      setCategoryId(initialData.categoryId || undefined);
      setAmountInput(String(initialData.amount));
      setStatus(isDuplicate ? 'PENDENTE' : initialData.status);
      setPaymentDate(initialData.paymentDate || '');
      setPaymentMethod(initialData.paymentMethod || 'PIX');
      setNotes(initialData.notes || '');
      setPartialAmount('');
    } else {
      // Default reset
      setType('receita');
      setDate(new Date().toISOString().split('T')[0]);
      setDescription('');
      setClientOrResponsible('');
      const defaultCat = categories.find((c) => c.type === 'receita');
      setCategoryName(defaultCat ? defaultCat.name : 'Outras Receitas');
      setCategoryId(defaultCat?.id);
      setAmountInput('');
      setStatus('PENDENTE');
      setPaymentDate('');
      setPaymentMethod('PIX');
      setNotes('');
      setPartialAmount('');
    }
    setError(null);
  }, [initialData, isOpen, isDuplicate, categories]);

  // Adjust categories when type changes
  const availableCategories = categories.filter((c) => c.type === type);

  const handleTypeChange = (newType: TransactionType) => {
    setType(newType);
    const firstCat = categories.find((c) => c.type === newType);
    if (firstCat) {
      setCategoryName(firstCat.name);
      setCategoryId(firstCat.id);
    }
  };

  const handleStatusChange = (newStatus: TransactionStatus) => {
    setStatus(newStatus);
    if (newStatus === 'PAGO' && !paymentDate) {
      setPaymentDate(date);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedAmount = parseCurrencyInput(amountInput);
    if (!description.trim()) {
      setError('A descrição do lançamento é obrigatória.');
      return;
    }
    if (parsedAmount <= 0) {
      setError('O valor deve ser maior que R$ 0,00.');
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        date,
        description: description.trim(),
        clientOrResponsible: clientOrResponsible.trim() || null,
        categoryId: categoryId || null,
        categoryName: categoryName || (type === 'receita' ? 'Outras Receitas' : 'Outras Despesas'),
        type,
        amount: parsedAmount,
        status,
        paymentDate: status === 'PAGO' ? paymentDate || date : paymentDate || null,
        paymentMethod,
        notes: notes.trim() || null,
        partialAmount: status === 'PARCIALMENTE_PAGO' ? parseCurrencyInput(partialAmount) : undefined,
      };

      if (initialData && !isDuplicate) {
        await updateTransaction(initialData.id, payload);
      } else {
        await addTransaction(payload);
      }

      onClose();
    } catch (err: any) {
      setError(err.message || 'Erro ao salvar lançamento.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-8">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {initialData && !isDuplicate ? 'Editar Lançamento Financeiro' : isDuplicate ? 'Duplicar Lançamento' : 'Novo Lançamento Financeiro'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Preencha os dados da receita ou despesa no padrão contábil.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Segmented Type Control */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => handleTypeChange('receita')}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-bold transition-all ${
                type === 'receita'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>↑ Receita (Entrada)</span>
            </button>
            <button
              type="button"
              onClick={() => handleTypeChange('despesa')}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-bold transition-all ${
                type === 'despesa'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>↓ Despesa (Saída)</span>
            </button>
          </div>

          {/* Description & Value */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2 space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                Descrição *
              </label>
              <input
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex: Consultoria Técnica, Licença ERP, Aluguel"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <DollarSign className="w-3.5 h-3.5 text-emerald-500" />
                Valor (R$) *
              </label>
              <input
                type="text"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0,00"
                className="w-full px-3 py-2 text-sm font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Client & Category */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-slate-400" />
                Cliente ou Responsável
              </label>
              <input
                type="text"
                value={clientOrResponsible}
                onChange={(e) => setClientOrResponsible(e.target.value)}
                placeholder="Nome da empresa, cliente ou fornecedor"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <Tag className="w-3.5 h-3.5 text-slate-400" />
                Categoria *
              </label>
              <select
                value={categoryName}
                onChange={(e) => {
                  setCategoryName(e.target.value);
                  const found = categories.find((c) => c.name === e.target.value);
                  setCategoryId(found?.id);
                }}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              >
                {availableCategories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Date, Status, Payment Method */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                Data de Competência *
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Status *
              </label>
              <select
                value={status}
                onChange={(e) => handleStatusChange(e.target.value as TransactionStatus)}
                className="w-full px-3 py-2 text-sm font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              >
                <option value="PAGO">PAGO (Verde)</option>
                <option value="PENDENTE">PENDENTE (Amarelo)</option>
                <option value="ATESTADO">ATESTADO (Azul)</option>
                <option value="PARCIALMENTE_PAGO">PARCIALMENTE PAGO (Laranja)</option>
                <option value="CANCELADO">CANCELADO (Vermelho)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                Forma de Pagamento
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              >
                <option value="PIX">PIX</option>
                <option value="BOLETO">Boleto Bancário</option>
                <option value="CARTAO_CREDITO">Cartão de Crédito</option>
                <option value="CARTAO_DEBITO">Cartão de Débito</option>
                <option value="TRANSFERENCIA">Transferência / TED</option>
                <option value="DINHEIRO">Dinheiro em Espécie</option>
                <option value="OUTRO">Outro Meio</option>
              </select>
            </div>
          </div>

          {/* Conditional: Payment Date & Partial Amount */}
          {status === 'PARCIALMENTE_PAGO' && (
            <div className="p-3 rounded-xl bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800/60 space-y-2">
              <div className="text-xs font-bold text-orange-800 dark:text-orange-300">
                Pagamento Parcial: Entrada ou Parcela Inicial
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-600 dark:text-slate-400">Valor Já Pago/Recebido (R$):</label>
                  <input
                    type="text"
                    value={partialAmount}
                    onChange={(e) => setPartialAmount(e.target.value)}
                    placeholder="Ex: 500,00"
                    className="w-full px-3 py-1.5 text-sm rounded-lg border border-orange-300 dark:border-orange-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-600 dark:text-slate-400">Data do Pagamento Parcial:</label>
                  <input
                    type="date"
                    value={paymentDate || date}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm rounded-lg border border-orange-300 dark:border-orange-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>
          )}

          {status === 'PAGO' && (
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Data Efetiva da Liquidação / Pagamento
              </label>
              <input
                type="date"
                value={paymentDate || date}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          )}

          {/* Notes */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Observações (Opcional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Número de nota fiscal, detalhes do contrato, parcelamento, etc."
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white resize-none"
            />
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-2 px-5 py-2 text-sm font-bold rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 shadow-sm transition disabled:opacity-50"
            >
              {submitting ? (
                <span>Salvando...</span>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>{initialData && !isDuplicate ? 'Atualizar Lançamento' : 'Salvar Lançamento'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
