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
  amount: number;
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
  periodReference: string; // e.g. '2026-11' or '2026'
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
