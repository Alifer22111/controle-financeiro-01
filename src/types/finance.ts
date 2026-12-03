export type EntryType = 'RECEITA' | 'DESPESA';

export type EntryStatus = 'PAGO' | 'PENDENTE' | 'CANCELADO' | 'ATESTADO' | 'PARCIALMENTE PAGO';

export type UserRole = 'ADMIN' | 'USER';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  avatarUrl?: string;
  createdAt: string;
}

export interface PartialPayment {
  id: string;
  entryId: string;
  amountPaid: number;
  paymentDate: string;
  createdAt: string;
}

export interface FinancialEntry {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  client?: string;
  category: string;
  type: EntryType;
  amount: number;
  status: EntryStatus;
  paidAmount?: number; // Para status 'PARCIALMENTE PAGO'
  paymentDate?: string;
  paymentMethod?: 'PIX' | 'BOLETO' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'TRANSFERENCIA' | 'DINHEIRO' | 'OUTRO';
  notes?: string;
  userId: string;
  userName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StatusConfig {
  attestedTreatment: 'PENDENTE' | 'REALIZADO' | 'INFORMATIVO';
  weekStartsOn: 1 | 0; // 1 = Monday (default), 0 = Sunday
}

export interface FinancialSummary {
  totalRevenue: number;        // Total de receitas cadastradas (exceto canceladas)
  totalExpense: number;        // Total de despesas cadastradas (exceto canceladas)
  realizedRevenue: number;     // Receita efetivamente recebida (PAGO + parte paga)
  pendingRevenue: number;      // Receita pendente (PENDENTE + saldo parcial + atestado conforme regra)
  realizedExpense: number;     // Despesa efetivamente paga (PAGO + parte paga)
  pendingExpense: number;      // Despesa pendente a pagar
  cancelledAmount: number;     // Total cancelado
  netRealized: number;         // Receita realizada - Despesa realizada
  projectedBalance: number;    // (Receita realizada + pendente) - (Despesa realizada + pendente)
  entryCount: number;
  dailyRevenueAverage: number;
  paidCount: number;
  pendingCount: number;
  cancelledCount: number;
}

export interface FinancialGoal {
  id: string;
  title: string;
  category?: string;
  targetAmount: number;
  currentAmount: number;
  month: number; // 1-12
  year: number;
  type: 'RECEITA' | 'LIMITE_DESPESA';
}

export interface AuditLog {
  id: string;
  timestamp: string;
  userName: string;
  action: 'CRIOU' | 'EDITOU' | 'EXCLUIU' | 'RESTAURACAO' | 'IMPORTACAO';
  targetDescription: string;
  details?: string;
}

export interface BackupMetadata {
  id: string;
  createdAt: string;
  createdBy: string;
  recordCount: number;
  checksum: string;
  sizeBytes: number;
  description: string;
  dataJson: string;
}
