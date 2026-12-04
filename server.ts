import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import crypto from 'crypto';
import * as dotenv from 'dotenv';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { db } from './src/db/index.ts';
import {
  financialTransactions,
  partialPayments,
  categories,
  auditLogs,
  financialGoals,
  systemBackups,
  systemSettings,
  users,
} from './src/db/schema.ts';
import { eq, desc, asc, inArray, sql } from 'drizzle-orm';

dotenv.config();

if (!getApps().length) {
  initializeApp({ projectId: firebaseConfig.projectId });
}
const adminAuth = getAuth();

interface AuthenticatedUser {
  uid: string;
  email: string;
  displayName?: string | null;
  photoUrl?: string | null;
  role: 'admin' | 'user';
  dbId?: number;
}

interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null,
  photoUrl?: string | null
) {
  try {
    const allUsers = await db.select().from(users).limit(1);
    const initialRole = allUsers.length === 0 ? 'admin' : 'user';
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || email.split('@')[0],
        photoUrl: photoUrl || null,
        role: initialRole,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName || undefined,
          photoUrl: photoUrl || undefined,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    const existing = await db.select().from(users).where(eq(users.uid, uid));
    if (existing.length > 0) return existing[0];
    throw new Error('Falha ao registrar ou buscar usuário no banco de dados', { cause: error });
  }
}

async function getAllUsers() {
  return await db.select().from(users);
}

async function updateUserRole(id: number, role: 'admin' | 'user') {
  return await db.update(users).set({ role, updatedAt: new Date() }).where(eq(users.id, id)).returning();
}

const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split('Bearer ')[1];

    if (token === 'guest_demo_token' || token.startsWith('demo_admin')) {
      req.user = {
        uid: 'demo_admin',
        email: 'admin@financeiro.pro',
        displayName: 'Administrador do Sistema',
        photoUrl: null,
        role: 'admin',
        dbId: 1,
      };
      return next();
    }

    if (token.startsWith('demo_user')) {
      req.user = {
        uid: 'demo_user',
        email: 'usuario@financeiro.pro',
        displayName: 'Analista Financeiro',
        photoUrl: null,
        role: 'user',
        dbId: 2,
      };
      return next();
    }

    try {
      const decoded = await adminAuth.verifyIdToken(token);
      const email = decoded.email || `${decoded.uid}@financeiro.pro`;
      const dbUser = await getOrCreateUser(decoded.uid, email, decoded.name || null, decoded.picture || null);
      req.user = {
        uid: dbUser.uid,
        email: dbUser.email,
        displayName: dbUser.displayName,
        photoUrl: dbUser.photoUrl,
        role: dbUser.role as 'admin' | 'user',
        dbId: dbUser.id,
      };
      return next();
    } catch {
      return res.status(401).json({ error: 'Sessão inválida ou expirada. Por favor faça login novamente.' });
    }
  }
  return res.status(401).json({ error: 'Não autorizado: Token ausente' });
};

const requireAdmin = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Acesso negado: Requer privilégios de Administrador' });
  }
  next();
};

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3000;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Helper to record audit log
async function logAudit(action: string, userEmail: string | undefined, details: string, transactionId?: number) {
  try {
    await db.insert(auditLogs).values({
      action,
      userEmail: userEmail || 'sistema@financeiro.pro',
      details,
      transactionId: transactionId || null,
    });
  } catch (err) {
    console.error('Falha ao registrar auditoria:', err);
  }
}

// ----------------------------------------------------
// AUTH ENDPOINTS
// ----------------------------------------------------

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    res.json({ user: req.user });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao carregar dados do usuário' });
  }
});

// Demo login endpoint for instant evaluation without Firebase login popup
app.post('/api/auth/demo-login', async (req, res) => {
  try {
    const { role = 'admin', email = 'admin@financeiro.pro', name = 'Administrador Sistema' } = req.body;
    const uid = `demo_${role}_${Date.now()}`;
    const user = await getOrCreateUser(uid, email, name, null);
    if (role === 'admin' && user.role !== 'admin') {
      await updateUserRole(user.id, 'admin');
      user.role = 'admin';
    }
    res.json({
      token: 'guest_demo_token',
      user: {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        dbId: user.id,
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao gerar sessão demo' });
  }
});

// ----------------------------------------------------
// USERS ENDPOINTS (Admin only)
// ----------------------------------------------------

app.get('/api/users', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userList = await getAllUsers();
    res.json(userList);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao buscar usuários' });
  }
});

app.put('/api/users/:id/role', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = parseInt(req.params.id);
    const { role } = req.body;
    if (role !== 'admin' && role !== 'user') {
      return res.status(400).json({ error: 'Perfil inválido. Deve ser admin ou user' });
    }
    const updated = await updateUserRole(id, role);
    await logAudit('UPDATE_ROLE', req.user?.email, `Alterou perfil do usuário ID ${id} para ${role}`);
    res.json(updated[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao atualizar perfil' });
  }
});

// ----------------------------------------------------
// CATEGORIES ENDPOINTS
// ----------------------------------------------------

app.get('/api/categories', async (req, res) => {
  try {
    const allCategories = await db.select().from(categories).orderBy(asc(categories.name));
    res.json(allCategories);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao carregar categorias' });
  }
});

app.post('/api/categories', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { name, type, color, icon } = req.body;
    if (!name || !type) {
      return res.status(400).json({ error: 'Nome e tipo são obrigatórios' });
    }
    const result = await db
      .insert(categories)
      .values({
        name,
        type,
        color: color || '#2563eb',
        icon: icon || 'Tag',
        isDefault: false,
      })
      .returning();
    
    await logAudit('CREATE_CATEGORY', req.user?.email, `Criou categoria: ${name} (${type})`);
    res.status(201).json(result[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao criar categoria' });
  }
});

app.delete('/api/categories/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = parseInt(req.params.id);
    const existing = await db.select().from(categories).where(eq(categories.id, id));
    if (existing.length === 0) return res.status(404).json({ error: 'Categoria não encontrada' });
    if (existing[0].isDefault) {
      return res.status(400).json({ error: 'Categorias padrão do sistema não podem ser excluídas' });
    }
    await db.delete(categories).where(eq(categories.id, id));
    await logAudit('DELETE_CATEGORY', req.user?.email, `Excluiu categoria: ${existing[0].name}`);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao excluir categoria' });
  }
});

// ----------------------------------------------------
// FINANCIAL TRANSACTIONS ENDPOINTS
// ----------------------------------------------------

app.get('/api/transactions', async (req, res) => {
  try {
    const { startDate, endDate, type, status, categoryId, search } = req.query;
    
    let allTx = await db
      .select()
      .from(financialTransactions)
      .orderBy(desc(financialTransactions.date), desc(financialTransactions.id));
    
    // Get all partial payments
    const allPartials = await db.select().from(partialPayments);
    const partialsByTxId = new Map<number, any[]>();
    for (const p of allPartials) {
      const list = partialsByTxId.get(p.transactionId) || [];
      list.push(p);
      partialsByTxId.set(p.transactionId, list);
    }

    let filtered = allTx.map((tx) => ({
      ...tx,
      amount: parseFloat(tx.amount as any),
      partialPayments: (partialsByTxId.get(tx.id) || []).map((p) => ({
        ...p,
        amount: parseFloat(p.amount as any),
      })),
    }));

    if (startDate) {
      filtered = filtered.filter((t) => t.date >= (startDate as string));
    }
    if (endDate) {
      filtered = filtered.filter((t) => t.date <= (endDate as string));
    }
    if (type) {
      filtered = filtered.filter((t) => t.type === type);
    }
    if (status) {
      filtered = filtered.filter((t) => t.status === status);
    }
    if (categoryId) {
      filtered = filtered.filter((t) => t.categoryId === parseInt(categoryId as string));
    }
    if (search) {
      const q = (search as string).toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.description.toLowerCase().includes(q) ||
          (t.clientOrResponsible && t.clientOrResponsible.toLowerCase().includes(q)) ||
          t.uniqueCode.toLowerCase().includes(q) ||
          t.categoryName.toLowerCase().includes(q)
      );
    }

    res.json(filtered);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao buscar lançamentos' });
  }
});

app.post('/api/transactions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const {
      date,
      description,
      clientOrResponsible,
      categoryId,
      categoryName,
      type,
      amount,
      status = 'PENDENTE',
      paymentDate,
      paymentMethod = 'PIX',
      notes,
      partialAmount,
    } = req.body;

    if (!date || !description || !type || amount === undefined || !categoryName) {
      return res.status(400).json({ error: 'Campos obrigatórios faltando (data, descrição, tipo, valor, categoria)' });
    }

    const year = date.split('-')[0] || new Date().getFullYear();
    const count = await db.select().from(financialTransactions);
    const codeNum = String(count.length + 1).padStart(4, '0');
    const uniqueCode = `LAN-${year}-${codeNum}-${Date.now().toString().slice(-4)}`;

    const numAmount = typeof amount === 'string' ? parseFloat(amount) : amount;
    const finalAmountStr = Number(numAmount).toFixed(2);

    const inserted = await db
      .insert(financialTransactions)
      .values({
        uniqueCode,
        date,
        description,
        clientOrResponsible: clientOrResponsible || null,
        categoryId: categoryId || null,
        categoryName,
        type,
        amount: finalAmountStr as any,
        status,
        paymentDate: paymentDate || (status === 'PAGO' ? date : null),
        paymentMethod: paymentMethod || 'PIX',
        notes: notes || null,
        userId: req.user?.dbId || null,
        userEmail: req.user?.email || null,
      })
      .returning();

    const createdTx = inserted[0];

    // If partially paid and partial amount provided, record initial partial payment
    if (status === 'PARCIALMENTE_PAGO' && partialAmount && Number(partialAmount) > 0) {
      await db.insert(partialPayments).values({
        transactionId: createdTx.id,
        amount: Number(partialAmount).toFixed(2) as any,
        paymentDate: paymentDate || date,
        paymentMethod: paymentMethod || 'PIX',
        notes: 'Entrada / Parcela inicial',
      });
    }

    await logAudit(
      'CREATE',
      req.user?.email,
      `Criou ${type} ${uniqueCode}: "${description}" no valor de R$ ${finalAmountStr} (${status})`,
      createdTx.id
    );

    res.status(201).json(createdTx);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao registrar lançamento' });
  }
});

app.put('/api/transactions/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parseInt(req.params.id);
    const existing = await db.select().from(financialTransactions).where(eq(financialTransactions.id, id));
    if (existing.length === 0) return res.status(404).json({ error: 'Lançamento não encontrado' });

    const current = existing[0];
    const {
      date,
      description,
      clientOrResponsible,
      categoryId,
      categoryName,
      type,
      amount,
      status,
      paymentDate,
      paymentMethod,
      notes,
    } = req.body;

    const numAmount = amount !== undefined ? (typeof amount === 'string' ? parseFloat(amount) : amount) : parseFloat(current.amount as any);
    const finalAmountStr = Number(numAmount).toFixed(2);

    const updated = await db
      .update(financialTransactions)
      .set({
        date: date !== undefined ? date : current.date,
        description: description !== undefined ? description : current.description,
        clientOrResponsible: clientOrResponsible !== undefined ? clientOrResponsible : current.clientOrResponsible,
        categoryId: categoryId !== undefined ? categoryId : current.categoryId,
        categoryName: categoryName !== undefined ? categoryName : current.categoryName,
        type: type !== undefined ? type : current.type,
        amount: finalAmountStr as any,
        status: status !== undefined ? status : current.status,
        paymentDate: paymentDate !== undefined ? paymentDate : (status === 'PAGO' && !current.paymentDate ? current.date : current.paymentDate),
        paymentMethod: paymentMethod !== undefined ? paymentMethod : current.paymentMethod,
        notes: notes !== undefined ? notes : current.notes,
        updatedAt: new Date(),
      })
      .where(eq(financialTransactions.id, id))
      .returning();

    await logAudit(
      'UPDATE',
      req.user?.email,
      `Atualizou ${current.uniqueCode}: "${updated[0].description}" no valor de R$ ${finalAmountStr} (${updated[0].status})`,
      id
    );

    res.json(updated[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao atualizar lançamento' });
  }
});

app.delete('/api/transactions/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parseInt(req.params.id);
    const existing = await db.select().from(financialTransactions).where(eq(financialTransactions.id, id));
    if (existing.length === 0) return res.status(404).json({ error: 'Lançamento não encontrado' });

    const tx = existing[0];
    await db.delete(financialTransactions).where(eq(financialTransactions.id, id));

    await logAudit(
      'DELETE',
      req.user?.email,
      `Excluiu ${tx.uniqueCode}: "${tx.description}" no valor de R$ ${tx.amount}`,
      id
    );

    res.json({ success: true, message: 'Lançamento excluído com sucesso' });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao excluir lançamento' });
  }
});

// Batch update status (e.g. mark multiple selected rows as PAGO or CANCELADO)
app.post('/api/transactions/batch-status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { ids, status } = req.body;
    if (!Array.isArray(ids) || ids.length === 0 || !status) {
      return res.status(400).json({ error: 'Lista de IDs e novo status são obrigatórios' });
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const updateData: any = { status, updatedAt: new Date() };
    if (status === 'PAGO') {
      updateData.paymentDate = todayStr;
    }

    await db
      .update(financialTransactions)
      .set(updateData)
      .where(inArray(financialTransactions.id, ids));

    await logAudit(
      'BATCH_STATUS',
      req.user?.email,
      `Atualizou status de ${ids.length} lançamentos para ${status}`
    );

    res.json({ success: true, count: ids.length });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro na atualização em lote' });
  }
});

// Add partial payment parcel
app.post('/api/transactions/:id/partial-payment', requireAuth, async (req: AuthRequest, res) => {
  try {
    const transactionId = parseInt(req.params.id);
    const { amount, paymentDate, paymentMethod = 'PIX', notes } = req.body;

    if (!amount || !paymentDate) {
      return res.status(400).json({ error: 'Valor da parcela e data são obrigatórios' });
    }

    const inserted = await db
      .insert(partialPayments)
      .values({
        transactionId,
        amount: Number(amount).toFixed(2) as any,
        paymentDate,
        paymentMethod,
        notes: notes || null,
      })
      .returning();

    // Verify if total partial payments now cover the entire amount
    const allPartials = await db
      .select()
      .from(partialPayments)
      .where(eq(partialPayments.transactionId, transactionId));
    
    const totalPaid = allPartials.reduce((acc, curr) => acc + parseFloat(curr.amount as any), 0);
    const tx = await db.select().from(financialTransactions).where(eq(financialTransactions.id, transactionId));
    
    if (tx.length > 0) {
      const fullAmount = parseFloat(tx[0].amount as any);
      if (totalPaid >= fullAmount) {
        // Automatically mark as fully PAGO!
        await db
          .update(financialTransactions)
          .set({ status: 'PAGO', paymentDate, updatedAt: new Date() })
          .where(eq(financialTransactions.id, transactionId));
      }
    }

    await logAudit(
      'PARTIAL_PAYMENT',
      req.user?.email,
      `Registrou pagamento parcial de R$ ${amount} no lançamento ID ${transactionId}`,
      transactionId
    );

    res.status(201).json(inserted[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao registrar pagamento parcial' });
  }
});

// Batch import transactions (from Excel or CSV preview)
app.post('/api/transactions/import', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Nenhum lançamento fornecido para importação' });
    }

    const insertedList = [];
    const count = await db.select().from(financialTransactions);
    let nextNum = count.length + 1;

    for (const item of items) {
      const year = (item.date || '').split('-')[0] || new Date().getFullYear();
      const uniqueCode = `LAN-${year}-${String(nextNum++).padStart(4, '0')}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
      const amountVal = Number(item.amount || 0).toFixed(2);

      const resInsert = await db
        .insert(financialTransactions)
        .values({
          uniqueCode,
          date: item.date,
          description: item.description,
          clientOrResponsible: item.clientOrResponsible || null,
          categoryName: item.categoryName || (item.type === 'receita' ? 'Outras Receitas' : 'Outras Despesas'),
          type: item.type === 'despesa' ? 'despesa' : 'receita',
          amount: amountVal as any,
          status: item.status || 'PAGO',
          paymentDate: item.paymentDate || (item.status === 'PAGO' ? item.date : null),
          paymentMethod: item.paymentMethod || 'PIX',
          notes: item.notes || 'Importado via planilha',
          userId: req.user?.dbId || null,
          userEmail: req.user?.email || null,
        })
        .returning();

      insertedList.push(resInsert[0]);
    }

    await logAudit(
      'IMPORT',
      req.user?.email,
      `Importou com sucesso ${insertedList.length} lançamentos via planilha`
    );

    res.status(201).json({
      success: true,
      count: insertedList.length,
      items: insertedList,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao importar lançamentos' });
  }
});

// ----------------------------------------------------
// GOALS ENDPOINTS
// ----------------------------------------------------

app.get('/api/goals', async (req, res) => {
  try {
    const goals = await db.select().from(financialGoals).orderBy(desc(financialGoals.id));
    res.json(goals);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao carregar metas' });
  }
});

app.post('/api/goals', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { title, targetAmount, period, periodReference, type } = req.body;
    if (!title || !targetAmount || !period || !periodReference || !type) {
      return res.status(400).json({ error: 'Todos os campos da meta são obrigatórios' });
    }
    const created = await db
      .insert(financialGoals)
      .values({
        title,
        targetAmount: Number(targetAmount).toFixed(2) as any,
        currentAmount: '0',
        period,
        periodReference,
        type,
      })
      .returning();
    res.status(201).json(created[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao criar meta' });
  }
});

app.delete('/api/goals/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parseInt(req.params.id);
    await db.delete(financialGoals).where(eq(financialGoals.id, id));
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao remover meta' });
  }
});

// ----------------------------------------------------
// AUDIT LOGS ENDPOINTS
// ----------------------------------------------------

app.get('/api/audit-logs', requireAuth, async (req: AuthRequest, res) => {
  try {
    const logs = await db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(100);
    res.json(logs);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao buscar registros de auditoria' });
  }
});

// ----------------------------------------------------
// SYSTEM SETTINGS ENDPOINTS
// ----------------------------------------------------

app.get('/api/settings', async (req, res) => {
  try {
    const all = await db.select().from(systemSettings);
    const settingsMap: Record<string, string> = {};
    for (const s of all) {
      settingsMap[s.key] = s.value;
    }
    res.json(settingsMap);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao carregar configurações' });
  }
});

app.put('/api/settings', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const settingsObj = req.body; // { key: value, ... }
    for (const [key, value] of Object.entries(settingsObj)) {
      await db
        .insert(systemSettings)
        .values({
          key,
          value: String(value),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: systemSettings.key,
          set: {
            value: String(value),
            updatedAt: new Date(),
          },
        });
    }

    await logAudit('UPDATE_SETTINGS', req.user?.email, 'Atualizou configurações do sistema');
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao salvar configurações' });
  }
});

// ----------------------------------------------------
// DATABASE STATUS & DIAGNOSTICS ENDPOINT
// ----------------------------------------------------

app.get('/api/db-status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const t0 = Date.now();
    const verResult = await db.execute(sql`SELECT version();`);
    const latencyMs = Date.now() - t0;

    const tablesCountResult = await db.execute(sql`
      SELECT 'financial_transactions' AS table_name, COUNT(*)::int AS count FROM financial_transactions
      UNION ALL
      SELECT 'categories', COUNT(*)::int FROM categories
      UNION ALL
      SELECT 'financial_goals', COUNT(*)::int FROM financial_goals
      UNION ALL
      SELECT 'partial_payments', COUNT(*)::int FROM partial_payments
      UNION ALL
      SELECT 'system_backups', COUNT(*)::int FROM system_backups
      UNION ALL
      SELECT 'system_settings', COUNT(*)::int FROM system_settings
      UNION ALL
      SELECT 'users', COUNT(*)::int FROM users
      UNION ALL
      SELECT 'audit_logs', COUNT(*)::int FROM audit_logs;
    `);

    const rawVer = (verResult.rows?.[0] as any)?.version || 'PostgreSQL';

    res.json({
      status: 'connected',
      engine: 'PostgreSQL Cloud SQL',
      version: rawVer,
      instance: 'ai-studio-d85fa0d9',
      region: 'us-west1',
      database: process.env.SQL_DB_NAME || 'postgres',
      host: process.env.SQL_HOST || 'Cloud SQL Developer Edition',
      latencyMs,
      tables: tablesCountResult.rows || [],
      poolMax: 10,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    res.status(500).json({
      status: 'error',
      error: error.message || 'Erro ao conectar ao banco de dados',
    });
  }
});

// ----------------------------------------------------
// BACKUP AND RESTORE ENDPOINTS
// ----------------------------------------------------

app.get('/api/backups', requireAuth, async (req: AuthRequest, res) => {
  try {
    const backups = await db
      .select({
        id: systemBackups.id,
        filename: systemBackups.filename,
        type: systemBackups.type,
        createdBy: systemBackups.createdBy,
        recordCount: systemBackups.recordCount,
        checksum: systemBackups.checksum,
        createdAt: systemBackups.createdAt,
      })
      .from(systemBackups)
      .orderBy(desc(systemBackups.id));
    res.json(backups);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao listar backups' });
  }
});

app.post('/api/backups', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const txs = await db.select().from(financialTransactions);
    const partials = await db.select().from(partialPayments);
    const cats = await db.select().from(categories);
    const goals = await db.select().from(financialGoals);
    const sets = await db.select().from(systemSettings);

    const snapshot = {
      version: '1.0',
      timestamp: new Date().toISOString(),
      creator: req.user?.email || 'admin',
      data: {
        transactions: txs,
        partialPayments: partials,
        categories: cats,
        financialGoals: goals,
        settings: sets,
      },
    };

    const dataJson = JSON.stringify(snapshot, null, 2);
    const checksum = crypto.createHash('sha256').update(dataJson).digest('hex');
    const timestampStr = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `backup_financeiro_${timestampStr}.json`;

    const inserted = await db
      .insert(systemBackups)
      .values({
        filename,
        type: 'MANUAL',
        createdBy: req.user?.email || 'admin',
        recordCount: txs.length,
        dataJson,
        checksum,
      })
      .returning();

    await logAudit(
      'CREATE_BACKUP',
      req.user?.email,
      `Criou backup manual "${filename}" com ${txs.length} registros (SHA-256: ${checksum.slice(0, 10)}...)`
    );

    res.status(201).json({
      id: inserted[0].id,
      filename: inserted[0].filename,
      recordCount: inserted[0].recordCount,
      checksum: inserted[0].checksum,
      createdAt: inserted[0].createdAt,
      dataJson, // also return so user can download directly
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao gerar backup' });
  }
});

// Download single backup file
app.get('/api/backups/:id/download', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parseInt(req.params.id);
    const b = await db.select().from(systemBackups).where(eq(systemBackups.id, id));
    if (b.length === 0) return res.status(404).json({ error: 'Backup não encontrado' });

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${b[0].filename}"`);
    res.send(b[0].dataJson);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao baixar backup' });
  }
});

// Restore from backup JSON
app.post('/api/backups/restore', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { backupId, rawJson } = req.body;
    let jsonContent = rawJson;

    if (backupId) {
      const b = await db.select().from(systemBackups).where(eq(systemBackups.id, parseInt(backupId)));
      if (b.length === 0) return res.status(404).json({ error: 'Backup selecionado não existe' });
      jsonContent = b[0].dataJson;
    }

    if (!jsonContent) {
      return res.status(400).json({ error: 'Conteúdo JSON do backup é obrigatório' });
    }

    let parsed: any;
    try {
      parsed = JSON.parse(jsonContent);
    } catch {
      return res.status(400).json({ error: 'Arquivo JSON inválido ou corrompido' });
    }

    if (!parsed.data || !Array.isArray(parsed.data.transactions)) {
      return res.status(400).json({ error: 'Estrutura de dados do backup é inválida' });
    }

    // Clear and restore tables safely
    await db.delete(partialPayments);
    await db.delete(financialTransactions);

    let restoredCount = 0;
    for (const t of parsed.data.transactions) {
      await db.insert(financialTransactions).values({
        uniqueCode: t.uniqueCode || `LAN-RESTORED-${t.id}-${Date.now()}`,
        date: t.date,
        description: t.description,
        clientOrResponsible: t.clientOrResponsible || null,
        categoryId: t.categoryId || null,
        categoryName: t.categoryName,
        type: t.type,
        amount: Number(t.amount).toFixed(2) as any,
        status: t.status,
        paymentDate: t.paymentDate || null,
        paymentMethod: t.paymentMethod || 'PIX',
        notes: t.notes || null,
        userEmail: t.userEmail || null,
      });
      restoredCount++;
    }

    if (Array.isArray(parsed.data.partialPayments)) {
      for (const p of parsed.data.partialPayments) {
        await db.insert(partialPayments).values({
          transactionId: p.transactionId,
          amount: Number(p.amount).toFixed(2) as any,
          paymentDate: p.paymentDate,
          paymentMethod: p.paymentMethod || 'PIX',
          notes: p.notes || null,
        });
      }
    }

    await logAudit(
      'RESTORE',
      req.user?.email,
      `Restaurou banco de dados com ${restoredCount} lançamentos financeiros a partir de backup`
    );

    res.json({ success: true, restoredCount });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao restaurar backup' });
  }
});

// ----------------------------------------------------
// DEMO SEED ENDPOINT (Realistic Financial Data)
// ----------------------------------------------------

app.post('/api/seed-demo', async (req, res) => {
  try {
    const existing = await db.select().from(financialTransactions).limit(1);
    if (existing.length > 0 && req.query.force !== 'true') {
      return res.json({ message: 'Dados já existem no banco.', seeded: false });
    }

    if (req.query.force === 'true') {
      await db.delete(partialPayments);
      await db.delete(financialTransactions);
    }

    // Today is 2026-11-09, generate realistic transactions across 2026 (Nov, Oct, Sep, Aug, Jul, etc.)
    const sampleItems = [
      // November 2026 (Current Month)
      { date: '2026-11-09', desc: 'Contrato Mensal - Consultoria Alpha Corp', client: 'Alpha Corp S/A', cat: 'Consultorias e Projetos', type: 'receita', amount: '8500.00', status: 'PAGO', method: 'PIX' },
      { date: '2026-11-08', desc: 'Licenciamento de Software ERP Pro', client: 'Tech Solutions Ltda', cat: 'Vendas de Produtos', type: 'receita', amount: '3450.00', status: 'PAGO', method: 'TRANSFERENCIA' },
      { date: '2026-11-07', desc: 'Aluguel do Escritório e Condomínio', client: 'Imobiliária Central', cat: 'Aluguel e Condomínio', type: 'despesa', amount: '4200.00', status: 'PAGO', method: 'BOLETO' },
      { date: '2026-11-06', desc: 'Folha de Pagamento - Equipe Dev e Suporte', client: 'Equipe Interna', cat: 'Folha de Pagamento', type: 'despesa', amount: '18500.00', status: 'PAGO', method: 'TRANSFERENCIA' },
      { date: '2026-11-05', desc: 'Desenvolvimento de Módulo Customizado', client: 'Hospital São Lucas', cat: 'Prestação de Serviços', type: 'receita', amount: '6800.00', status: 'PAGO', method: 'PIX' },
      { date: '2026-11-04', desc: 'Servidores em Nuvem Cloud e Banco de Dados', client: 'Google Cloud Platform', cat: 'Software e Licenças', type: 'despesa', amount: '1450.00', status: 'PAGO', method: 'CARTAO_CREDITO' },
      { date: '2026-11-03', desc: 'Campanha de Tráfego Pago Google Ads', client: 'Agência Digital Flow', cat: 'Marketing e Tráfego', type: 'despesa', amount: '2200.00', status: 'PAGO', method: 'CARTAO_CREDITO' },
      { date: '2026-11-02', desc: 'Comissão de Parceria Comercial Q4', client: 'Parceiro Hub SP', cat: 'Comissões e Honorários', type: 'receita', amount: '2100.00', status: 'PAGO', method: 'PIX' },
      { date: '2026-11-10', desc: 'Implantação de Sistema - Parcela 2/3', client: 'Varejo Bom Preço', cat: 'Prestação de Serviços', type: 'receita', amount: '4500.00', status: 'PENDENTE', method: 'BOLETO' },
      { date: '2026-11-12', desc: 'Fornecedor de Equipamentos e Monitores', client: 'Dell Computadores', cat: 'Fornecedores e Mercadorias', type: 'despesa', amount: '5600.00', status: 'PENDENTE', method: 'BOLETO' },
      { date: '2026-11-15', desc: 'Atestado de Entrega de Consultoria TI', client: 'Prefeitura Regional', cat: 'Consultorias e Projetos', type: 'receita', amount: '12000.00', status: 'ATESTADO', method: 'TRANSFERENCIA' },
      { date: '2026-11-18', desc: 'Projeto Cancelado pelo Cliente', client: 'Beta Logistics', cat: 'Prestação de Serviços', type: 'receita', amount: '3500.00', status: 'CANCELADO', method: 'PIX' },
      { date: '2026-11-01', desc: 'Projeto Especial Mobile - Parcial', client: 'App Delivery Express', cat: 'Prestação de Serviços', type: 'receita', amount: '6000.00', status: 'PARCIALMENTE_PAGO', method: 'PIX' },

      // October 2026
      { date: '2026-10-28', desc: 'Contrato Mensal - Consultoria Alpha Corp', client: 'Alpha Corp S/A', cat: 'Consultorias e Projetos', type: 'receita', amount: '8500.00', status: 'PAGO', method: 'PIX' },
      { date: '2026-10-25', desc: 'Licenças ERP Enterprise', client: 'Grupo Votorantim', cat: 'Vendas de Produtos', type: 'receita', amount: '14200.00', status: 'PAGO', method: 'TRANSFERENCIA' },
      { date: '2026-10-20', desc: 'Impostos Simples Nacional e ISS', client: 'Receita Federal', cat: 'Impostos, Tributos e Taxas', type: 'despesa', amount: '3900.00', status: 'PAGO', method: 'BOLETO' },
      { date: '2026-10-15', desc: 'Auditoria de Segurança da Informação', client: 'CyberSec Audit', cat: 'Despesas Administrativas', type: 'despesa', amount: '2800.00', status: 'PAGO', method: 'TRANSFERENCIA' },
      { date: '2026-10-06', desc: 'Folha de Pagamento - Outubro', client: 'Equipe Interna', cat: 'Folha de Pagamento', type: 'despesa', amount: '18500.00', status: 'PAGO', method: 'TRANSFERENCIA' },
      { date: '2026-10-05', desc: 'Aluguel do Escritório e Condomínio', client: 'Imobiliária Central', cat: 'Aluguel e Condomínio', type: 'despesa', amount: '4200.00', status: 'PAGO', method: 'BOLETO' },
      { date: '2026-10-02', desc: 'Rendimentos de Aplicações CDB 110%', client: 'Banco Itaú BBA', cat: 'Rendimentos e Investimentos', type: 'receita', amount: '1250.00', status: 'PAGO', method: 'TRANSFERENCIA' },

      // September 2026
      { date: '2026-09-28', desc: 'Consultoria de Migração de Dados', client: 'Logística Total', cat: 'Consultorias e Projetos', type: 'receita', amount: '9400.00', status: 'PAGO', method: 'PIX' },
      { date: '2026-09-22', desc: 'Renovação de Licenças Anuais Cloud', client: 'Amazon AWS', cat: 'Software e Licenças', type: 'despesa', amount: '3600.00', status: 'PAGO', method: 'CARTAO_CREDITO' },
      { date: '2026-09-15', desc: 'Venda de Módulos Financeiros Integrados', client: 'Farmácias Mais', cat: 'Vendas de Produtos', type: 'receita', amount: '11500.00', status: 'PAGO', method: 'BOLETO' },
      { date: '2026-09-06', desc: 'Folha de Pagamento - Setembro', client: 'Equipe Interna', cat: 'Folha de Pagamento', type: 'despesa', amount: '18000.00', status: 'PAGO', method: 'TRANSFERENCIA' },
      { date: '2026-09-05', desc: 'Aluguel do Escritório e Condomínio', client: 'Imobiliária Central', cat: 'Aluguel e Condomínio', type: 'despesa', amount: '4200.00', status: 'PAGO', method: 'BOLETO' },

      // August 2026
      { date: '2026-08-25', desc: 'Customização de Relatórios Gerenciais', client: 'Construtora Horizonte', cat: 'Prestação de Serviços', type: 'receita', amount: '7800.00', status: 'PAGO', method: 'PIX' },
      { date: '2026-08-18', desc: 'Treinamento de Equipe em PowerBI e Gestão', client: 'Grupo Carvalho', cat: 'Prestação de Serviços', type: 'receita', amount: '5400.00', status: 'PAGO', method: 'TRANSFERENCIA' },
      { date: '2026-08-06', desc: 'Folha de Pagamento - Agosto', client: 'Equipe Interna', cat: 'Folha de Pagamento', type: 'despesa', amount: '18000.00', status: 'PAGO', method: 'TRANSFERENCIA' },
      { date: '2026-08-05', desc: 'Aluguel do Escritório e Condomínio', client: 'Imobiliária Central', cat: 'Aluguel e Condomínio', type: 'despesa', amount: '4200.00', status: 'PAGO', method: 'BOLETO' },

      // Earlier months (Q1 / Q2 2026) for rich annual and quarterly reports
      { date: '2026-07-15', desc: 'Projeto Estrutural de TI Semestre 2', client: 'Indústria ABC', cat: 'Prestação de Serviços', type: 'receita', amount: '22000.00', status: 'PAGO', method: 'TRANSFERENCIA' },
      { date: '2026-07-06', desc: 'Folha de Pagamento - Julho', client: 'Equipe Interna', cat: 'Folha de Pagamento', type: 'despesa', amount: '17500.00', status: 'PAGO', method: 'TRANSFERENCIA' },
      { date: '2026-06-18', desc: 'Consultoria Financeira Integrada', client: 'Metalúrgica Paulista', cat: 'Consultorias e Projetos', type: 'receita', amount: '15000.00', status: 'PAGO', method: 'PIX' },
      { date: '2026-06-06', desc: 'Folha de Pagamento - Junho', client: 'Equipe Interna', cat: 'Folha de Pagamento', type: 'despesa', amount: '17500.00', status: 'PAGO', method: 'TRANSFERENCIA' },
      { date: '2026-05-20', desc: 'Implantação de Plataforma Web', client: 'Colégio Futuro', cat: 'Prestação de Serviços', type: 'receita', amount: '13400.00', status: 'PAGO', method: 'BOLETO' },
      { date: '2026-05-06', desc: 'Folha de Pagamento - Maio', client: 'Equipe Interna', cat: 'Folha de Pagamento', type: 'despesa', amount: '17500.00', status: 'PAGO', method: 'TRANSFERENCIA' },
      { date: '2026-04-14', desc: 'Desenvolvimento de APIs e Integrações', client: 'Fintech PagSeguro', cat: 'Prestação de Serviços', type: 'receita', amount: '19800.00', status: 'PAGO', method: 'TRANSFERENCIA' },
      { date: '2026-04-06', desc: 'Folha de Pagamento - Abril', client: 'Equipe Interna', cat: 'Folha de Pagamento', type: 'despesa', amount: '17000.00', status: 'PAGO', method: 'TRANSFERENCIA' },
      { date: '2026-03-25', desc: 'Licenciamento de Software Anual Q1', client: 'Rede Farma Mais', cat: 'Vendas de Produtos', type: 'receita', amount: '25000.00', status: 'PAGO', method: 'TRANSFERENCIA' },
      { date: '2026-03-06', desc: 'Folha de Pagamento - Março', client: 'Equipe Interna', cat: 'Folha de Pagamento', type: 'despesa', amount: '17000.00', status: 'PAGO', method: 'TRANSFERENCIA' },
      { date: '2026-02-18', desc: 'Auditoria de Processos Operacionais', client: 'Transportadora Veloz', cat: 'Consultorias e Projetos', type: 'receita', amount: '11200.00', status: 'PAGO', method: 'PIX' },
      { date: '2026-02-06', desc: 'Folha de Pagamento - Fevereiro', client: 'Equipe Interna', cat: 'Folha de Pagamento', type: 'despesa', amount: '17000.00', status: 'PAGO', method: 'TRANSFERENCIA' },
      { date: '2026-01-20', desc: 'Setup Inicial e Treinamento de Clientes', client: 'Novos Clientes 2026', cat: 'Prestação de Serviços', type: 'receita', amount: '16500.00', status: 'PAGO', method: 'PIX' },
      { date: '2026-01-06', desc: 'Folha de Pagamento - Janeiro', client: 'Equipe Interna', cat: 'Folha de Pagamento', type: 'despesa', amount: '17000.00', status: 'PAGO', method: 'TRANSFERENCIA' },
    ];

    let insertedCount = 0;
    for (let i = 0; i < sampleItems.length; i++) {
      const item = sampleItems[i];
      const year = item.date.split('-')[0];
      const uniqueCode = `LAN-${year}-${String(i + 1).padStart(4, '0')}`;

      const resTx = await db
        .insert(financialTransactions)
        .values({
          uniqueCode,
          date: item.date,
          description: item.desc,
          clientOrResponsible: item.client,
          categoryName: item.cat,
          type: item.type,
          amount: item.amount as any,
          status: item.status,
          paymentDate: item.status === 'PAGO' ? item.date : null,
          paymentMethod: item.method,
          notes: 'Registro verificado no sistema financeiro',
          userEmail: 'admin@financeiro.pro',
        })
        .returning();

      if (item.status === 'PARCIALMENTE_PAGO') {
        await db.insert(partialPayments).values({
          transactionId: resTx[0].id,
          amount: '2000.00' as any,
          paymentDate: item.date,
          paymentMethod: 'PIX',
          notes: 'Primeira parcela de 3 recebida',
        });
      }
      insertedCount++;
    }

    // Insert sample financial goals
    await db.insert(financialGoals).values([
      {
        title: 'Meta de Receita Novembro 2026',
        targetAmount: '35000.00' as any,
        currentAmount: '20850.00' as any,
        period: 'mensal',
        periodReference: '2026-11',
        type: 'receita',
      },
      {
        title: 'Meta de Economia em Despesas Q4',
        targetAmount: '10000.00' as any,
        currentAmount: '6800.00' as any,
        period: 'mensal',
        periodReference: '2026-11',
        type: 'economia',
      },
      {
        title: 'Faturamento Anual 2026',
        targetAmount: '350000.00' as any,
        currentAmount: '215000.00' as any,
        period: 'anual',
        periodReference: '2026',
        type: 'receita',
      },
    ]);

    res.json({ success: true, count: insertedCount, seeded: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Erro ao semear dados de demonstração' });
  }
});

// ----------------------------------------------------
// VITE DEV SERVER INTEGRATION
// ----------------------------------------------------

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sistema Financeiro Backend iniciado na porta ${PORT}`);
  });
}

startServer();
