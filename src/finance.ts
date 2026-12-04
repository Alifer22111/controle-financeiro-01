export type TransactionType = 'receita' | 'despesa';

export type TransactionStatus =
  | 'PAGO'
  | 'PENDENTE'
  | 'CANCELADO'
  | 'ATESTADO'
  | 'PARCIALMENTE_PAGO';

export type PaymentMethod =
  | 'PIX'
  | 'BOLETO'
  | 'CARTAO_CREDITO'
  | 'CARTAO_DEBITO'
  | 'TRANSFERENCIA'
  | 'DINHEIRO'
  | 'OUTRO';

export interface PartialPaymentItem {
  id?: number;
  transactionId?: number;
  amount: number | string;
  paymentDate: string;
  paymentMethod?: string | null;
  notes?: string | null;
}

export interface FinancialTransaction {
  id: number;
  uniqueCode: string;
  date: string; // YYYY-MM-DD
  description: string;
  clientOrResponsible?: string | null;
  categoryId?: number | null;
  categoryName: string;
  type: TransactionType;
  amount: number;
  status: TransactionStatus;
  paymentDate?: string | null;
  paymentMethod?: PaymentMethod | string | null;
  notes?: string | null;
  userId?: number | null;
  userEmail?: string | null;
  createdAt?: string;
  updatedAt?: string;
  partialPayments?: PartialPaymentItem[];
}

export interface Category {
  id: number;
  name: string;
  type: TransactionType;
  color: string;
  icon: string;
  isDefault: boolean;
}

export interface FinancialGoal {
  id: number;
  title: string;
  targetAmount: number;
  currentAmount: number;
  period: 'mensal' | 'anual';
  periodReference: string;
  type: 'receita' | 'economia' | 'reducao_despesa';
}

export interface SystemBackupItem {
  id: number;
  filename: string;
  type: 'AUTOMATICO' | 'MANUAL';
  createdBy?: string | null;
  recordCount: number;
  checksum: string;
  createdAt: string;
}

export interface AuditLogItem {
  id: number;
  transactionId?: number | null;
  action: string;
  userEmail?: string | null;
  details: string;
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName?: string | null;
  photoUrl?: string | null;
  role: 'admin' | 'user';
  dbId?: number;
}

export interface SystemSettingsMap {
  atestado_status_financial_meaning: 'PENDENTE' | 'REALIZADO';
  week_start_day: 'monday' | 'sunday';
  high_expense_alert_threshold: string;
  company_name: string;
  [key: string]: string;
}

export type ActiveView =
  | 'dashboard'
  | 'transactions'
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'semiannual'
  | 'annual'
  | 'reports'
  | 'import'
  | 'backup'
  | 'users'
  | 'settings';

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
  totalRecebido: number;
  totalPago: number;
  saldoRealizado: number;
  saldoProjetado: number;
  totalCancelado: number;
  totalLançamentos: number;
  mediaDiariaReceita: number;
  resultadoLiquido: number;
  diasComMovimento: number;
}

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

export function formatNumberBRL(value: number | string | null | undefined): string {
  const num = typeof value === 'string' ? parseFloat(value) : (value ?? 0);
  if (isNaN(num)) return '0,00';
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function parseCurrencyInput(value: string | number): number {
  if (typeof value === 'number') return isNaN(value) ? 0 : value;
  if (!value) return 0;
  let str = String(value).trim().replace(/[R$\s]/g, '');
  if (!str) return 0;

  if (str.includes(',')) {
    str = str.replace(/\./g, '').replace(',', '.');
  } else if (str.split('.').length > 2) {
    str = str.replace(/\./g, '');
  }

  const num = parseFloat(str);
  return isNaN(num) ? 0 : Math.round(num * 100) / 100;
}

export function normalizeDateToISO(dateStr: string): string | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();

  const brMatch = trimmed.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (brMatch) {
    return `${brMatch[3]}-${brMatch[2].padStart(2, '0')}-${brMatch[1].padStart(2, '0')}`;
  }

  const isoMatch = trimmed.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  const d = new Date(trimmed);
  if (!isNaN(d.getTime())) {
    return d.toISOString().split('T')[0];
  }
  return null;
}

export function evaluateTransactionImpact(
  t: Pick<FinancialTransaction, 'amount' | 'status' | 'partialPayments'>,
  settings: FinancialSettingsConfig = DEFAULT_SETTINGS
): {
  realizedAmount: number;
  pendingAmount: number;
  cancelledAmount: number;
} {
  const totalAmount = typeof t.amount === 'string' ? parseFloat(t.amount) : Number(t.amount);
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
        const p = typeof curr.amount === 'string' ? parseFloat(curr.amount) : Number(curr.amount);
        return acc + (isNaN(p) ? 0 : p);
      }, 0);
    }
    const safeRealized = Math.min(totalAmount, Math.max(0, partialSum));
    const safePending = Math.max(0, totalAmount - safeRealized);
    return { realizedAmount: safeRealized, pendingAmount: safePending, cancelledAmount: 0 };
  }

  return { realizedAmount: 0, pendingAmount: totalAmount, cancelledAmount: 0 };
}

export function calculateFinancialSummary(
  transactions: FinancialTransaction[],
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

export function calculatePercentageChange(current: number, previous: number): number {
  if (previous === 0) {
    return current > 0 ? 100 : 0;
  }
  const diff = current - previous;
  const change = (diff / Math.abs(previous)) * 100;
  return Math.round(change * 10) / 10;
}

export function isDuplicateTransaction(
  candidate: { date: string; amount: number; type: string; description: string },
  existing: FinancialTransaction[]
): boolean {
  const normDesc = candidate.description.trim().toLowerCase();
  return existing.some(
    (e) =>
      e.date === candidate.date &&
      Math.abs(Number(e.amount) - candidate.amount) < 0.001 &&
      e.type === candidate.type &&
      e.description.trim().toLowerCase() === normDesc
  );
}
