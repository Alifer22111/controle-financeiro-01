import { FinancialEntry, FinancialSummary, StatusConfig } from '../types/finance';

export const DEFAULT_STATUS_CONFIG: StatusConfig = {
  attestedTreatment: 'PENDENTE',
  weekStartsOn: 1, // Segunda-feira
};

/**
 * Formata um valor numérico no padrão monetário brasileiro R$ 1.234,56
 */
export function formatCurrencyBRL(value: number): string {
  if (isNaN(value) || value === null || value === undefined) {
    return 'R$ 0,00';
  }
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/**
 * Converte uma string de valor monetário (ex: "R$ 1.234,56", "1.234,56", "1234.56") para número float
 */
export function parseCurrencyBRL(input: string | number): number {
  if (typeof input === 'number') {
    return isNaN(input) ? 0 : input;
  }
  if (!input || typeof input !== 'string') {
    return 0;
  }

  // Remove símbolos monetários e espaços
  let clean = input.replace(/[R$\s]/g, '').trim();

  // Verifica se o formato usa vírgula como decimal (padrão brasileiro 1.234,56)
  if (clean.includes(',') && clean.includes('.')) {
    // 1.234,56 -> remove ponto e troca vírgula por ponto
    clean = clean.replace(/\./g, '').replace(',', '.');
  } else if (clean.includes(',')) {
    // 1234,56 -> 1234.56
    clean = clean.replace(',', '.');
  }

  const num = parseFloat(clean);
  return isNaN(num) ? 0 : Math.round(num * 100) / 100;
}

/**
 * Calcula os resumos e indicadores financeiros com rigor matemático
 */
export function calculateFinancialSummary(
  entries: FinancialEntry[],
  config: StatusConfig = DEFAULT_STATUS_CONFIG
): FinancialSummary {
  let totalRevenue = 0;
  let totalExpense = 0;
  let realizedRevenue = 0;
  let pendingRevenue = 0;
  let realizedExpense = 0;
  let pendingExpense = 0;
  let cancelledAmount = 0;
  let paidCount = 0;
  let pendingCount = 0;
  let cancelledCount = 0;

  const activeDates = new Set<string>();

  for (const entry of entries) {
    const amount = Number(entry.amount) || 0;
    const paidAmount = entry.paidAmount !== undefined ? Number(entry.paidAmount) : 0;
    const isRevenue = entry.type === 'RECEITA';

    if (entry.status === 'CANCELADO') {
      cancelledAmount += amount;
      cancelledCount++;
      continue; // Cancelamentos não entram no realizado nem no projetado
    }

    activeDates.add(entry.date);

    if (isRevenue) {
      totalRevenue += amount;
    } else {
      totalExpense += amount;
    }

    switch (entry.status) {
      case 'PAGO':
        if (isRevenue) {
          realizedRevenue += amount;
        } else {
          realizedExpense += amount;
        }
        paidCount++;
        break;

      case 'PENDENTE':
        if (isRevenue) {
          pendingRevenue += amount;
        } else {
          pendingExpense += amount;
        }
        pendingCount++;
        break;

      case 'PARCIALMENTE PAGO': {
        const received = Math.min(paidAmount, amount);
        const remainder = Math.max(0, amount - received);

        if (isRevenue) {
          realizedRevenue += received;
          pendingRevenue += remainder;
        } else {
          realizedExpense += received;
          pendingExpense += remainder;
        }
        if (received > 0) paidCount++;
        if (remainder > 0) pendingCount++;
        break;
      }

      case 'ATESTADO':
        if (config.attestedTreatment === 'REALIZADO') {
          if (isRevenue) {
            realizedRevenue += amount;
          } else {
            realizedExpense += amount;
          }
          paidCount++;
        } else if (config.attestedTreatment === 'PENDENTE') {
          if (isRevenue) {
            pendingRevenue += amount;
          } else {
            pendingExpense += amount;
          }
          pendingCount++;
        }
        // Se 'INFORMATIVO', não adiciona a nenhum dos saldos financeiros ativos
        break;
    }
  }

  const netRealized = Math.round((realizedRevenue - realizedExpense) * 100) / 100;
  const projectedBalance = Math.round(
    (realizedRevenue + pendingRevenue - (realizedExpense + pendingExpense)) * 100
  ) / 100;

  const daysCount = activeDates.size || 1;
  const dailyRevenueAverage =
    daysCount > 0 ? Math.round((realizedRevenue / daysCount) * 100) / 100 : 0;

  return {
    totalRevenue: Math.round(totalRevenue * 100) / 100,
    totalExpense: Math.round(totalExpense * 100) / 100,
    realizedRevenue: Math.round(realizedRevenue * 100) / 100,
    pendingRevenue: Math.round(pendingRevenue * 100) / 100,
    realizedExpense: Math.round(realizedExpense * 100) / 100,
    pendingExpense: Math.round(pendingExpense * 100) / 100,
    cancelledAmount: Math.round(cancelledAmount * 100) / 100,
    netRealized,
    projectedBalance,
    entryCount: entries.length,
    dailyRevenueAverage,
    paidCount,
    pendingCount,
    cancelledCount,
  };
}

/**
 * Calcula variação percentual entre período atual e período anterior
 */
export function calculatePercentageChange(current: number, previous: number): number {
  if (previous === 0) {
    return current > 0 ? 100 : current < 0 ? -100 : 0;
  }
  const diff = current - previous;
  return Math.round((diff / Math.abs(previous)) * 1000) / 10;
}

/**
 * Detecta duplicatas com base na data, valor, tipo e descrição idêntica
 */
export function isDuplicateEntry(
  candidate: { date: string; amount: number; type: string; description: string },
  existing: FinancialEntry[]
): boolean {
  const normDesc = candidate.description.trim().toLowerCase();
  return existing.some(
    (e) =>
      e.date === candidate.date &&
      Math.abs(e.amount - candidate.amount) < 0.001 &&
      e.type === candidate.type &&
      e.description.trim().toLowerCase() === normDesc
  );
}

/**
 * Normaliza datas variadas (DD/MM/YYYY, YYYY-MM-DD, etc.) para o padrão ISO YYYY-MM-DD
 */
export function normalizeDateToISO(dateStr: string): string | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();

  // Padrão DD/MM/YYYY ou D/M/YYYY
  const brMatch = trimmed.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
  if (brMatch) {
    const day = brMatch[1].padStart(2, '0');
    const month = brMatch[2].padStart(2, '0');
    const year = brMatch[3];
    return `${year}-${month}-${day}`;
  }

  // Padrão YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (isoMatch) {
    const year = isoMatch[1];
    const month = isoMatch[2].padStart(2, '0');
    const day = isoMatch[3].padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Tentativa com Date nativo
  const d = new Date(trimmed);
  if (!isNaN(d.getTime())) {
    return d.toISOString().split('T')[0];
  }

  return null;
}
