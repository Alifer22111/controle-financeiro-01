import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCurrencyBRL,
  formatNumberBRL,
  parseCurrencyInput,
  evaluateTransactionImpact,
  calculateFinancialSummary,
  calculatePercentageChange,
  FinancialTransactionItem,
} from './financialCalculations.ts';

test('formatCurrencyBRL formats Brazilian Real correctly', () => {
  const result = formatCurrencyBRL(1234.56);
  assert.ok(result.includes('1.234,56') || result.includes('1234,56'));
  assert.ok(result.includes('R$'));
});

test('parseCurrencyInput handles various string inputs safely', () => {
  assert.equal(parseCurrencyInput('R$ 1.234,56'), 1234.56);
  assert.equal(parseCurrencyInput('1234.56'), 1234.56);
  assert.equal(parseCurrencyInput('1.234,56'), 1234.56);
  assert.equal(parseCurrencyInput(500), 500);
});

test('evaluateTransactionImpact handles PAGO, PENDENTE, and CANCELADO', () => {
  const paidTx: FinancialTransactionItem = {
    id: 1,
    uniqueCode: 'LAN-01',
    date: '2026-03-01',
    description: 'Venda de Software',
    categoryName: 'Vendas',
    type: 'receita',
    amount: 1000,
    status: 'PAGO',
  };
  const resPaid = evaluateTransactionImpact(paidTx);
  assert.equal(resPaid.realizedAmount, 1000);
  assert.equal(resPaid.pendingAmount, 0);
  assert.equal(resPaid.cancelledAmount, 0);

  const pendingTx: FinancialTransactionItem = {
    ...paidTx,
    id: 2,
    status: 'PENDENTE',
  };
  const resPending = evaluateTransactionImpact(pendingTx);
  assert.equal(resPending.realizedAmount, 0);
  assert.equal(resPending.pendingAmount, 1000);

  const cancelledTx: FinancialTransactionItem = {
    ...paidTx,
    id: 3,
    status: 'CANCELADO',
  };
  const resCancelled = evaluateTransactionImpact(cancelledTx);
  assert.equal(resCancelled.realizedAmount, 0);
  assert.equal(resCancelled.pendingAmount, 0);
  assert.equal(resCancelled.cancelledAmount, 1000);
});

test('evaluateTransactionImpact handles PARCIALMENTE_PAGO correctly', () => {
  const partialTx: FinancialTransactionItem = {
    id: 4,
    uniqueCode: 'LAN-04',
    date: '2026-03-05',
    description: 'Serviço consultoria',
    categoryName: 'Serviços',
    type: 'receita',
    amount: 2500,
    status: 'PARCIALMENTE_PAGO',
    partialPayments: [
      { amount: 1000, paymentDate: '2026-03-05' },
      { amount: 500, paymentDate: '2026-03-06' },
    ],
  };
  const res = evaluateTransactionImpact(partialTx);
  assert.equal(res.realizedAmount, 1500);
  assert.equal(res.pendingAmount, 1000);
  assert.equal(res.cancelledAmount, 0);
});

test('calculateFinancialSummary calculates realized net result and projected balance', () => {
  const items: FinancialTransactionItem[] = [
    {
      id: 1,
      uniqueCode: 'LAN-1',
      date: '2026-03-01',
      description: 'Cliente A',
      categoryName: 'Serviço',
      type: 'receita',
      amount: 5000,
      status: 'PAGO',
    },
    {
      id: 2,
      uniqueCode: 'LAN-2',
      date: '2026-03-02',
      description: 'Cliente B',
      categoryName: 'Serviço',
      type: 'receita',
      amount: 2000,
      status: 'PENDENTE',
    },
    {
      id: 3,
      uniqueCode: 'LAN-3',
      date: '2026-03-03',
      description: 'Aluguel',
      categoryName: 'Despesa Fixa',
      type: 'despesa',
      amount: 1500,
      status: 'PAGO',
    },
    {
      id: 4,
      uniqueCode: 'LAN-4',
      date: '2026-03-04',
      description: 'Fornecedor',
      categoryName: 'Fornecedores',
      type: 'despesa',
      amount: 500,
      status: 'PENDENTE',
    },
    {
      id: 5,
      uniqueCode: 'LAN-5',
      date: '2026-03-05',
      description: 'Serviço Cancelado',
      categoryName: 'Serviço',
      type: 'receita',
      amount: 10000,
      status: 'CANCELADO',
    },
  ];

  const summary = calculateFinancialSummary(items);
  // Realized income = 5000
  assert.equal(summary.receitaRealizada, 5000);
  // Pending income = 2000
  assert.equal(summary.receitaPendente, 2000);
  // Realized expense = 1500
  assert.equal(summary.despesaRealizada, 1500);
  // Pending expense = 500
  assert.equal(summary.despesaPendente, 500);
  // Net result = 5000 - 1500 = 3500
  assert.equal(summary.resultadoLiquido, 3500);
  // Projected balance = (5000 + 2000) - (1500 + 500) = 7000 - 2000 = 5000
  assert.equal(summary.saldoProjetado, 5000);
  // Cancelled total = 10000
  assert.equal(summary.totalCancelado, 10000);
  // Lançamentos count = 5
  assert.equal(summary.totalLançamentos, 5);
});

test('calculatePercentageChange computes positive and negative growth', () => {
  assert.equal(calculatePercentageChange(120, 100), 20);
  assert.equal(calculatePercentageChange(80, 100), -20);
  assert.equal(calculatePercentageChange(100, 0), 100);
});
