import React, { useState } from 'react';
import { FinancialTransaction } from '../../types/index.ts';
import { useFinance } from '../../context/FinanceContext.tsx';
import { formatCurrencyBRL, parseCurrencyInput } from '../../utils/financialCalculations.ts';
import { X, Check, DollarSign, Calendar, Layers } from 'lucide-react';

interface PartialPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  transaction: FinancialTransaction | null;
}

export const PartialPaymentModal: React.FC<PartialPaymentModalProps> = ({
  isOpen,
  onClose,
  transaction,
}) => {
  const { addPartialPayment } = useFinance();
  const [amountInput, setAmountInput] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMethod, setPaymentMethod] = useState('PIX');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !transaction) return null;

  const totalAmount = transaction.amount;
  const currentPaid = (transaction.partialPayments || []).reduce(
    (acc, curr) => acc + (typeof curr.amount === 'string' ? parseFloat(curr.amount) : curr.amount),
    0
  );
  const remaining = Math.max(0, totalAmount - currentPaid);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedAmount = parseCurrencyInput(amountInput);

    if (parsedAmount <= 0) {
      setError('O valor da parcela deve ser maior que R$ 0,00');
      return;
    }
    if (parsedAmount > remaining + 0.01) {
      setError(`O valor da parcela não pode exceder o saldo restante (${formatCurrencyBRL(remaining)})`);
      return;
    }

    try {
      setSubmitting(true);
      await addPartialPayment(transaction.id, parsedAmount, paymentDate, notes);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Erro ao registrar parcela');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-orange-500/10 text-orange-600">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Adicionar Pagamento Parcial
              </h3>
              <p className="text-xs text-slate-500">{transaction.uniqueCode}: {transaction.description}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Balance Overview */}
        <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-center mb-4">
          <div>
            <div className="text-[10px] uppercase font-bold text-slate-500">Valor Total</div>
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              {formatCurrencyBRL(totalAmount)}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-emerald-600">Já Liquidado</div>
            <div className="text-xs font-bold text-emerald-600">
              {formatCurrencyBRL(currentPaid)}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-orange-600">Saldo Restante</div>
            <div className="text-xs font-bold text-orange-600">
              {formatCurrencyBRL(remaining)}
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-3 p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-1">
              <DollarSign className="w-3.5 h-3.5 text-emerald-500" />
              Valor da Parcela (R$) *
            </label>
            <input
              type="text"
              required
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder={remaining.toFixed(2)}
              className="w-full px-3 py-2 text-sm font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                Data do Pagamento *
              </label>
              <input
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 block">
                Forma de Pagamento
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="PIX">PIX</option>
                <option value="BOLETO">Boleto</option>
                <option value="CARTAO_CREDITO">Cartão Crédito</option>
                <option value="TRANSFERENCIA">Transferência</option>
                <option value="DINHEIRO">Dinheiro</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 block">
              Observação da Parcela (Opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Parcela 2 de 3, comprovante #9948"
              className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-lg bg-orange-600 hover:bg-orange-500 text-white shadow-xs"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Confirmar Parcela</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
