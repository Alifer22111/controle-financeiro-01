import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCurrencyBRL,
  parseCurrencyBRL,
  calculateFinancialSummary,
  calculatePercentageChange,
  isDuplicateEntry,
  normalizeDateToISO,
} from './finance';
import { FinancialEntry } from '../types/finance';

test('formatCurrencyBRL formats number properly to Brazilian Real format', () => {
  assert.equal(formatCurrencyBRL(1234.56), 'R$\u00a01.234,56');
  assert.equal(formatCurrencyBRL(0), 'R$\u00a00,00');
  assert.equal(formatCurrencyBRL(-500.5), '-R$\u00a0500,50');
});

test('parseCurrencyBRL parses brazilian and standard currency strings correctly', () => {
  assert.equal(parseCurrencyBRL('R$ 1.234,56'), 1234.56);
  assert.equal(parseCurrencyBRL('1.234,56'), 1234.56);
  assert.equal(parseCurrencyBRL('1234.56'), 1234.56);
  assert.equal(parseCurrencyBRL('250,00'), 250);
  assert.equal(parseCurrencyBRL(''), 0);
  assert.equal(parseCurrencyBRL(980.5), 980.5);
});

test('calculateFinancialSummary computes realized revenue, expense, and partial payments properly', () => {
  const entries: FinancialEntry[] = [
    {
      id: '1',
      date: '2026-11-01',
      description: 'Consultoria Financeira',
      category: 'Serviços',
      type: 'RECEITA',
      amount: 1000,
      status: 'PAGO',
      userId: 'u1',
      userName: 'Admin',
      createdAt: '2026-11-01',
      updatedAt: '2026-11-01',
    },
    {
      id: '2',
      date: '2026-11-02',
      description: 'Venda de Software',
      category: 'Vendas',
      type: 'RECEITA',
      amount: 2000,
      status: 'PARCIALMENTE PAGO',
      paidAmount: 800,
      userId: 'u1',
      userName: 'Admin',
      createdAt: '2026-11-02',
      updatedAt: '2026-11-02',
    },
    {
      id: '3',
      date: '2026-11-03',
      description: 'Aluguel do Escritório',
      category: 'Estrutura',
      type: 'DESPESA',
      amount: 500,
      status: 'PAGO',
      userId: 'u1',
      userName: 'Admin',
      createdAt: '2026-11-03',
      updatedAt: '2026-11-03',
    },
    {
      id: '4',
      date: '2026-11-04',
      description: 'Servidor Cloud',
      category: 'TI',
      type: 'DESPESA',
      amount: 300,
      status: 'PENDENTE',
      userId: 'u1',
      userName: 'Admin',
      createdAt: '2026-11-04',
      updatedAt: '2026-11-04',
    },
    {
      id: '5',
      date: '2026-11-05',
      description: 'Venda Cancelada',
      category: 'Vendas',
      type: 'RECEITA',
      amount: 4000,
      status: 'CANCELADO',
      userId: 'u1',
      userName: 'Admin',
      createdAt: '2026-11-05',
      updatedAt: '2026-11-05',
    },
  ];

  const summary = calculateFinancialSummary(entries);

  // Realized revenue = 1000 (entry 1) + 800 (entry 2 partial) = 1800
  assert.equal(summary.realizedRevenue, 1800);

  // Pending revenue = 1200 (entry 2 remaining 2000 - 800)
  assert.equal(summary.pendingRevenue, 1200);

  // Realized expense = 500 (entry 3)
  assert.equal(summary.realizedExpense, 500);

  // Pending expense = 300 (entry 4)
  assert.equal(summary.pendingExpense, 300);

  // Net realized = 1800 - 500 = 1300
  assert.equal(summary.netRealized, 1300);

  // Projected balance = (1800 + 1200) - (500 + 300) = 3000 - 800 = 2200
  assert.equal(summary.projectedBalance, 2200);

  // Cancelled amount = 4000
  assert.equal(summary.cancelledAmount, 4000);
});

test('calculatePercentageChange computes positive and negative delta correctly', () => {
  assert.equal(calculatePercentageChange(150, 100), 50);
  assert.equal(calculatePercentageChange(80, 100), -20);
  assert.equal(calculatePercentageChange(100, 0), 100);
});

test('isDuplicateEntry detects duplicate entries reliably', () => {
  const existing: FinancialEntry[] = [
    {
      id: '1',
      date: '2026-11-01',
      description: 'Honorários Contábeis',
      category: 'Serviços',
      type: 'DESPESA',
      amount: 1500,
      status: 'PAGO',
      userId: 'u1',
      userName: 'Admin',
      createdAt: '2026-11-01',
      updatedAt: '2026-11-01',
    },
  ];

  assert.equal(
    isDuplicateEntry(
      { date: '2026-11-01', amount: 1500, type: 'DESPESA', description: 'Honorários Contábeis' },
      existing
    ),
    true
  );

  assert.equal(
    isDuplicateEntry(
      { date: '2026-11-02', amount: 1500, type: 'DESPESA', description: 'Honorários Contábeis' },
      existing
    ),
    false
  );
});

test('normalizeDateToISO handles brazilian and iso date formats', () => {
  assert.equal(normalizeDateToISO('15/11/2026'), '2026-11-15');
  assert.equal(normalizeDateToISO('05/03/2026'), '2026-03-05');
  assert.equal(normalizeDateToISO('2026-11-15'), '2026-11-15');
});
