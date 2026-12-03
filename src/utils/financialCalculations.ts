export interface FinancialTransactionItem {
  id: number;
  uniqueCode: string;
  date: string; // YYYY-MM-DD
  description: string;
  clientOrResponsible?: string | null;
  categoryId?: number | null;
  categoryName: string;
  type: 'receita' | 'despesa';
  amount: number | string;
  status: 'PAGO' | 'PENDENTE' | 'CANCELADO' | 'ATESTADO' | 'PARCIALMENTE_PAGO';
  paymentDate?: string | null;
  paymentMethod?: string | null;
  notes?: string | null;
  userEmail?: string | null;
  partialPayments?: Array<{
    amount: number | string;
    paymentDate: string;
    paymentMethod?: string | null;
  }>;
}

export interface FinancialSettingsConfig {
  atestadoFinancialMeaning: 'PENDENTE' | 'REALIZADO';
  weekStartDay: 'monday' | 'sunday';
  highExpenseAlertThreshold: number;
}

export const DEFAULT_SETTINGS: FinancialSettingsConfig = {
  atestadoFinancialMeaning: 'PENDENTE',
  weekStartDay: 'monday',
  highExpenseAlertThreshold: 5000,
};

export interface PeriodSummary {
  receitaRealizada: number;
  receitaPendente: number;
  despesaRealizada: number;
  despesaPendente: number;
  totalRecebido: number; // alias for receitaRealizada
  totalPago: number; // alias for despesaRealizada
  saldoRealizado: number; // receitaRealizada - despesaRealizada
  saldoProjetado: number; // (receitaRealizada + receitaPendente) - (despesaRealizada + despesaPendente)
  totalCancelado: number;
  totalLançamentos: number;
  mediaDiariaReceita: number;
  resultadoLiquido: number;
  diasComMovimento: number;
}

/**
 * Format a number to Brazilian currency: R$ 1.234,56
 */
export function formatCurrencyBRL(value: number | string | null | undefined): string {
  const num = typeof value === 'string' ? parseFloat(value) : (value ?? 0);
  if (isNaN(num)) return 'R$ 0,00';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

/**
 * Format raw number string or decimal to clean pt-BR representation without R$
 */
export function formatNumberBRL(value: number | string | null | undefined): string {
  const num = typeof value === 'string' ? parseFloat(value) : (value ?? 0);
  if (isNaN(num)) return '0,00';
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

/**
 * Parse currency string (e.g. "R$ 1.234,56" or "1.234,56" or "1234.56") to number
 */
export function parseCurrencyInput(value: string | number): number {
  if (typeof value === 'number') return isNaN(value) ? 0 : value;
  if (!value) return 0;
  let str = String(value).trim().replace(/[R$\s]/g, '');
  if (!str) return 0;
  
  if (str.includes(',')) {
    // Brazilian format: 1.234,56 -> remove dots, replace comma with dot
    str = str.replace(/\./g, '').replace(',', '.');
  } else if (str.split('.').length > 2) {
    // Multiple dots without comma: e.g. 1.234.567
    str = str.replace(/\./g, '');
  }
  
  const num = parseFloat(str);
  return isNaN(num) ? 0 : num;
}

/**
 * Calculate realized and pending parts for a single transaction according to configured rules
 */
export function evaluateTransactionImpact(
  t: FinancialTransactionItem,
  settings: FinancialSettingsConfig = DEFAULT_SETTINGS
): {
  realizedAmount: number;
  pendingAmount: number;
  cancelledAmount: number;
} {
  const totalAmount = typeof t.amount === 'string' ? parseFloat(t.amount) : t.amount;
  if (isNaN(totalAmount) || totalAmount <= 0) {
    return { realizedAmount: 0, pendingAmount: 0, cancelledAmount: 0 };
  }

  if (t.status === 'CANCELADO') {
    return { realizedAmount: 0, pendingAmount: 0, cancelledAmount: totalAmount };
  }

  if (t.status === 'PAGO') {
    return { realizedAmount: totalAmount, pendingAmount: 0, cancelledAmount: 0 };
  }

  if (t.status === 'PENDENTE') {
    return { realizedAmount: 0, pendingAmount: totalAmount, cancelledAmount: 0 };
  }

  if (t.status === 'ATESTADO') {
    if (settings.atestadoFinancialMeaning === 'REALIZADO') {
      return { realizedAmount: totalAmount, pendingAmount: 0, cancelledAmount: 0 };
    }
    return { realizedAmount: 0, pendingAmount: totalAmount, cancelledAmount: 0 };
  }

  if (t.status === 'PARCIALMENTE_PAGO') {
    let partialSum = 0;
    if (t.partialPayments && t.partialPayments.length > 0) {
      partialSum = t.partialPayments.reduce((acc, curr) => {
        const p = typeof curr.amount === 'string' ? parseFloat(curr.amount) : curr.amount;
        return acc + (isNaN(p) ? 0 : p);
      }, 0);
    }
    const safeRealized = Math.min(totalAmount, Math.max(0, partialSum));
    const safePending = Math.max(0, totalAmount - safeRealized);
    return { realizedAmount: safeRealized, pendingAmount: safePending, cancelledAmount: 0 };
  }

  return { realizedAmount: 0, pendingAmount: totalAmount, cancelledAmount: 0 };
}

/**
 * Calculate totals and key financial metrics for an array of transactions
 */
export function calculateFinancialSummary(
  transactions: FinancialTransactionItem[],
  settings: FinancialSettingsConfig = DEFAULT_SETTINGS,
  totalDaysInPeriod: number = 30
): PeriodSummary {
  let receitaRealizada = 0;
  let receitaPendente = 0;
  let despesaRealizada = 0;
  let despesaPendente = 0;
  let totalCancelado = 0;
  const distinctDays = new Set<string>();

  for (const t of transactions) {
    if (t.date) distinctDays.add(t.date);
    const { realizedAmount, pendingAmount, cancelledAmount } = evaluateTransactionImpact(t, settings);

    if (t.status === 'CANCELADO') {
      totalCancelado += cancelledAmount;
      continue;
    }

    if (t.type === 'receita') {
      receitaRealizada += realizedAmount;
      receitaPendente += pendingAmount;
    } else if (t.type === 'despesa') {
      despesaRealizada += realizedAmount;
      despesaPendente += pendingAmount;
    }
  }

  // Round all metrics to 2 decimals
  const round2 = (num: number) => Math.round((num + Number.EPSILON) * 100) / 100;

  const realizedIncome = round2(receitaRealizada);
  const realizedExpense = round2(despesaRealizada);
  const saldoRealizado = round2(realizedIncome - realizedExpense);
  const saldoProjetado = round2(
    realizedIncome + round2(receitaPendente) - (realizedExpense + round2(despesaPendente))
  );

  const daysCount = Math.max(1, distinctDays.size || totalDaysInPeriod || 1);
  const mediaDiariaReceita = round2(realizedIncome / daysCount);

  return {
    receitaRealizada: realizedIncome,
    receitaPendente: round2(receitaPendente),
    despesaRealizada: realizedExpense,
    despesaPendente: round2(despesaPendente),
    totalRecebido: realizedIncome,
    totalPago: realizedExpense,
    saldoRealizado,
    saldoProjetado,
    totalCancelado: round2(totalCancelado),
    totalLançamentos: transactions.length,
    mediaDiariaReceita,
    resultadoLiquido: saldoRealizado,
    diasComMovimento: distinctDays.size,
  };
}

/**
 * Calculate percentage variation between current and previous values
 */
export function calculatePercentageChange(current: number, previous: number): number {
  if (previous === 0) {
    return current > 0 ? 100 : 0;
  }
  const diff = current - previous;
  const change = (diff / Math.abs(previous)) * 100;
  return Math.round(change * 10) / 10;
}
