import { relations } from 'drizzle-orm';
import {
  boolean,
  decimal,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// Users table (links to Firebase Auth UID)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').default('user').notNull(), // 'admin' | 'user'
  photoUrl: text('photo_url'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Categories table
export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type').notNull(), // 'receita' | 'despesa'
  color: text('color').default('#2563eb'),
  icon: text('icon').default('Tag'),
  isDefault: boolean('is_default').default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

// Financial Transactions table
export const financialTransactions = pgTable('financial_transactions', {
  id: serial('id').primaryKey(),
  uniqueCode: text('unique_code').notNull().unique(), // e.g. LAN-2026-0001
  date: text('date').notNull(), // YYYY-MM-DD
  description: text('description').notNull(),
  clientOrResponsible: text('client_or_responsible'),
  categoryId: integer('category_id').references(() => categories.id),
  categoryName: text('category_name').notNull(),
  type: text('type').notNull(), // 'receita' | 'despesa'
  amount: decimal('amount', { precision: 14, scale: 2 }).notNull(),
  status: text('status').default('PENDENTE').notNull(), // 'PAGO' | 'PENDENTE' | 'CANCELADO' | 'ATESTADO' | 'PARCIALMENTE_PAGO'
  paymentDate: text('payment_date'), // YYYY-MM-DD
  paymentMethod: text('payment_method').default('PIX'), // 'PIX' | 'BOLETO' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'TRANSFERENCIA' | 'DINHEIRO' | 'OUTRO'
  notes: text('notes'),
  userId: integer('user_id').references(() => users.id),
  userEmail: text('user_email'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Partial Payments table (for 'PARCIALMENTE_PAGO' status)
export const partialPayments = pgTable('partial_payments', {
  id: serial('id').primaryKey(),
  transactionId: integer('transaction_id')
    .references(() => financialTransactions.id, { onDelete: 'cascade' })
    .notNull(),
  amount: decimal('amount', { precision: 14, scale: 2 }).notNull(),
  paymentDate: text('payment_date').notNull(),
  paymentMethod: text('payment_method').default('PIX'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

// Audit / Change Logs table
export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  transactionId: integer('transaction_id'),
  action: text('action').notNull(), // 'CREATE' | 'UPDATE' | 'DELETE' | 'STATUS_CHANGE' | 'RESTORE'
  userEmail: text('user_email'),
  details: text('details').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// Financial Goals table
export const financialGoals = pgTable('financial_goals', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  targetAmount: decimal('target_amount', { precision: 14, scale: 2 }).notNull(),
  currentAmount: decimal('current_amount', { precision: 14, scale: 2 }).default('0'),
  period: text('period').notNull(), // 'mensal' | 'anual'
  periodReference: text('period_reference').notNull(), // '2026-03' or '2026'
  type: text('type').notNull(), // 'receita' | 'economia' | 'reducao_despesa'
  createdAt: timestamp('created_at').defaultNow(),
});

// System Backups table
export const systemBackups = pgTable('system_backups', {
  id: serial('id').primaryKey(),
  filename: text('filename').notNull(),
  type: text('type').notNull(), // 'AUTOMATICO' | 'MANUAL'
  createdBy: text('created_by'),
  recordCount: integer('record_count').notNull(),
  dataJson: text('data_json').notNull(),
  checksum: text('checksum').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// System Settings table
export const systemSettings = pgTable('system_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  description: text('description'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Relationships
export const usersRelations = relations(users, ({ many }) => ({
  transactions: many(financialTransactions),
}));

export const financialTransactionsRelations = relations(financialTransactions, ({ one, many }) => ({
  user: one(users, {
    fields: [financialTransactions.userId],
    references: [users.id],
  }),
  category: one(categories, {
    fields: [financialTransactions.categoryId],
    references: [categories.id],
  }),
  partialPayments: many(partialPayments),
}));

export const partialPaymentsRelations = relations(partialPayments, ({ one }) => ({
  transaction: one(financialTransactions, {
    fields: [partialPayments.transactionId],
    references: [financialTransactions.id],
  }),
}));
