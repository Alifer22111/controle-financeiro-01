import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };
import {
  ActiveView,
  AuditLogItem,
  Category,
  FinancialGoal,
  FinancialSettingsConfig,
  FinancialTransaction,
  SystemBackupItem,
  SystemSettingsMap,
  TransactionStatus,
  TransactionType,
  UserProfile,
  calculateFinancialSummary,
  calculatePercentageChange,
  evaluateTransactionImpact,
  formatCurrencyBRL,
  isDuplicateTransaction,
  normalizeDateToISO,
  parseCurrencyInput,
} from './finance.ts';

// ---------------------------------------------------------------------------
// FIREBASE CLIENT INITIALIZATION
// ---------------------------------------------------------------------------
const fbApp = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const fbAuth = getAuth(fbApp);
const googleProvider = new GoogleAuthProvider();

// ---------------------------------------------------------------------------
// APPLICATION STATE
// ---------------------------------------------------------------------------
interface AppState {
  user: UserProfile | null;
  token: string | null;
  activeView: ActiveView;
  transactions: FinancialTransaction[];
  categories: Category[];
  goals: FinancialGoal[];
  settings: SystemSettingsMap;
  backups: SystemBackupItem[];
  usersList: any[];
  auditLogs: AuditLogItem[];
  selectedIds: Set<number>;
  weeklyRefDate: string;
  monthlyMonth: number;
  monthlyYear: number;
  quarterNum: number;
  quarterYear: number;
  semesterNum: number;
  semesterYear: number;
  annualYear: number;
  importRawRows: Record<string, any>[];
  importHeaders: string[];
  importMapping: Record<string, string>;
  restoreJsonContent: string;
  globalSearch: string;
  lastSync: Date;
}

const TODAY_ISO = '2026-11-09';
const state: AppState = {
  user: null,
  token: sessionStorage.getItem('fin_token'),
  activeView: 'dashboard',
  transactions: [],
  categories: [],
  goals: [],
  settings: {
    atestado_status_financial_meaning: 'PENDENTE',
    week_start_day: 'monday',
    high_expense_alert_threshold: '5000',
    company_name: 'Gestão Financeira Pro',
  },
  backups: [],
  usersList: [],
  auditLogs: [],
  selectedIds: new Set<number>(),
  weeklyRefDate: TODAY_ISO,
  monthlyMonth: 11,
  monthlyYear: 2026,
  quarterNum: 4,
  quarterYear: 2026,
  semesterNum: 2,
  semesterYear: 2026,
  annualYear: 2026,
  importRawRows: [],
  importHeaders: [],
  importMapping: {},
  restoreJsonContent: '',
  globalSearch: '',
  lastSync: new Date(),
};

const VIEW_TITLES: Record<ActiveView, string> = {
  dashboard: 'Dashboard Financeiro',
  transactions: 'Lançamentos Diários',
  weekly: 'Controle Semanal',
  monthly: 'Controle Mensal',
  quarterly: 'Controle Trimestral',
  semiannual: 'Controle Semestral',
  annual: 'Controle Anual',
  reports: 'Central de Relatórios',
  import: 'Importação de Planilha',
  backup: 'Backup e Restauração',
  users: 'Usuários e Auditoria',
  settings: 'Configurações do Sistema',
};

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

// ---------------------------------------------------------------------------
// DOM & UI UTILITIES
// ---------------------------------------------------------------------------
const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Elemento #${id} não encontrado no DOM`);
  return el as T;
};

function escapeHtml(str: string | null | undefined): string {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDateBR(iso: string | null | undefined): string {
  if (!iso) return '-';
  const parts = iso.split('T')[0].split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getFinConfig(): FinancialSettingsConfig {
  return {
    atestadoFinancialMeaning:
      state.settings.atestado_status_financial_meaning === 'REALIZADO' ? 'REALIZADO' : 'PENDENTE',
    weekStartDay: state.settings.week_start_day === 'sunday' ? 'sunday' : 'monday',
    highExpenseAlertThreshold: parseFloat(state.settings.high_expense_alert_threshold || '5000') || 5000,
  };
}

function showToast(message: string, type: 'info' | 'success' | 'error' = 'info') {
  const container = $('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type === 'success' ? 'toast-success' : type === 'error' ? 'toast-error' : ''}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3800);
}

function showConfirm(title: string, message: string): Promise<boolean> {
  return new Promise((resolve) => {
    $('confirm-title').textContent = title;
    $('confirm-message').textContent = message;
    $('confirm-modal').classList.remove('hidden');

    const okBtn = $('confirm-ok-btn');
    const cancelBtn = $('confirm-cancel-btn');

    const cleanup = (result: boolean) => {
      $('confirm-modal').classList.add('hidden');
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      resolve(result);
    };
    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);

    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
  });
}

function statusBadgeHtml(status: TransactionStatus | string): string {
  const label = status === 'PARCIALMENTE_PAGO' ? 'PARCIALMENTE PAGO' : status;
  return `<span class="status-badge status-${escapeHtml(status)}">${escapeHtml(label)}</span>`;
}

function renderKpiCard(label: string, value: string, colorStyle = '', subtitle = ''): string {
  return `
    <div class="kpi-card">
      <div class="kpi-label">${escapeHtml(label)}</div>
      <div class="kpi-value" style="${colorStyle}">${escapeHtml(value)}</div>
      ${subtitle ? `<div class="kpi-delta">${escapeHtml(subtitle)}</div>` : ''}
    </div>
  `;
}

// ---------------------------------------------------------------------------
// CRISP SVG CHART GENERATORS (ZERO EXTERNAL REACT CHART DEPENDENCY)
// ---------------------------------------------------------------------------
function renderBarComparisonSvg(
  data: Array<{ label: string; income: number; expense: number }>
): string {
  if (!data.length) return '<p style="font-size:12px;color:var(--text-muted);text-align:center;">Sem dados para o período</p>';
  const w = 520;
  const h = 210;
  const padL = 55;
  const padB = 28;
  const padT = 16;
  const chartW = w - padL - 12;
  const chartH = h - padB - padT;
  const maxVal = Math.max(100, ...data.flatMap((d) => [d.income, d.expense]));
  const groupW = chartW / data.length;
  const barW = Math.min(20, Math.max(6, groupW * 0.34));

  const bars = data
    .map((d, idx) => {
      const cx = padL + idx * groupW + groupW / 2;
      const hInc = (d.income / maxVal) * chartH;
      const hExp = (d.expense / maxVal) * chartH;
      const yInc = padT + chartH - hInc;
      const yExp = padT + chartH - hExp;
      return `
        <g>
          <rect x="${cx - barW - 1}" y="${yInc}" width="${barW}" height="${hInc}" rx="3" fill="#10b981">
            <title>${escapeHtml(d.label)} Receita: ${formatCurrencyBRL(d.income)}</title>
          </rect>
          <rect x="${cx + 1}" y="${yExp}" width="${barW}" height="${hExp}" rx="3" fill="#f43f5e">
            <title>${escapeHtml(d.label)} Despesa: ${formatCurrencyBRL(d.expense)}</title>
          </rect>
          <text x="${cx}" y="${h - 8}" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.7">${escapeHtml(d.label)}</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;color:var(--text-secondary);">
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + chartH}" stroke="var(--border-color)" />
      <line x1="${padL}" y1="${padT + chartH}" x2="${w - 10}" y2="${padT + chartH}" stroke="var(--border-color)" />
      <text x="${padL - 6}" y="${padT + 8}" text-anchor="end" font-size="9" fill="currentColor" opacity="0.65">${formatCurrencyBRL(maxVal).replace('R$', '').trim()}</text>
      <text x="${padL - 6}" y="${padT + chartH}" text-anchor="end" font-size="9" fill="currentColor" opacity="0.65">0</text>
      ${bars}
    </svg>
    <div style="display:flex;gap:14px;justify-content:center;font-size:11px;margin-top:4px;">
      <span style="color:#10b981;font-weight:700;">■ Receitas</span>
      <span style="color:#f43f5e;font-weight:700;">■ Despesas</span>
    </div>
  `;
}

function renderLineAreaSvg(data: Array<{ label: string; value: number }>, color = '#0ea5e9'): string {
  if (!data.length) return '<p style="font-size:12px;color:var(--text-muted);text-align:center;">Sem dados para exibir</p>';
  const w = 520;
  const h = 210;
  const padL = 55;
  const padB = 28;
  const padT = 16;
  const chartW = w - padL - 16;
  const chartH = h - padB - padT;
  const minVal = Math.min(0, ...data.map((d) => d.value));
  const maxVal = Math.max(100, ...data.map((d) => d.value));
  const range = Math.max(1, maxVal - minVal);

  const pts = data.map((d, i) => {
    const x = padL + (data.length === 1 ? chartW / 2 : (i / (data.length - 1)) * chartW);
    const y = padT + chartH - ((d.value - minVal) / range) * chartH;
    return { x, y, ...d };
  });

  const polyline = pts.map((p) => `${p.x},${p.y}`).join(' ');
  const zeroY = padT + chartH - ((0 - minVal) / range) * chartH;
  const area = `${pts[0].x},${zeroY} ${polyline} ${pts[pts.length - 1].x},${zeroY}`;

  const dots = pts
    .map(
      (p, i) => `
      <circle cx="${p.x}" cy="${p.y}" r="3.5" fill="${color}">
        <title>${escapeHtml(p.label)}: ${formatCurrencyBRL(p.value)}</title>
      </circle>
      ${data.length <= 12 || i % Math.ceil(data.length / 6) === 0 ? `<text x="${p.x}" y="${h - 8}" text-anchor="middle" font-size="9" fill="currentColor" opacity="0.7">${escapeHtml(p.label)}</text>` : ''}
    `
    )
    .join('');

  return `
    <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;color:var(--text-secondary);">
      <line x1="${padL}" y1="${zeroY}" x2="${w - 10}" y2="${zeroY}" stroke="var(--border-color)" stroke-dasharray="3 3" />
      <polygon points="${area}" fill="${color}" opacity="0.14" />
      <polyline points="${polyline}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" />
      <text x="${padL - 6}" y="${padT + 8}" text-anchor="end" font-size="9" fill="currentColor" opacity="0.65">${formatCurrencyBRL(maxVal).replace('R$', '').trim()}</text>
      <text x="${padL - 6}" y="${padT + chartH}" text-anchor="end" font-size="9" fill="currentColor" opacity="0.65">${formatCurrencyBRL(minVal).replace('R$', '').trim()}</text>
      ${dots}
    </svg>
  `;
}

function renderCategoryBreakdownHtml(
  items: Array<{ name: string; total: number; color: string }>
): string {
  if (!items.length) return '<p style="font-size:12px;color:var(--text-muted);text-align:center;">Sem categorias movimentadas</p>';
  const grandTotal = items.reduce((s, i) => s + i.total, 0) || 1;
  return `
    <div style="display:flex;flex-direction:column;gap:9px;">
      ${items
        .slice(0, 6)
        .map((c) => {
          const pct = Math.round((c.total / grandTotal) * 100);
          return `
            <div>
              <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
                <span style="font-weight:600;">${escapeHtml(c.name)}</span>
                <span style="font-weight:700;">${formatCurrencyBRL(c.total)} (${pct}%)</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${pct}%;background:${escapeHtml(c.color)};"></div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

// ---------------------------------------------------------------------------
// API CLIENT HELPERS
// ---------------------------------------------------------------------------
async function apiFetch(url: string, options: RequestInit = {}): Promise<any> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (state.token) {
    headers['Authorization'] = `Bearer ${state.token}`;
  }
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `Erro HTTP ${res.status}` }));
    throw new Error(err.error || `Erro HTTP ${res.status}`);
  }
  return res.json();
}

async function loadAllData() {
  try {
    const [txs, cats, goals, sets] = await Promise.all([
      apiFetch('/api/transactions'),
      apiFetch('/api/categories'),
      apiFetch('/api/goals'),
      apiFetch('/api/settings'),
    ]);
    state.transactions = txs;
    state.categories = cats;
    state.goals = goals;
    state.settings = { ...state.settings, ...sets };
    state.lastSync = new Date();

    if (state.token) {
      const [backups, usersList, auditLogs] = await Promise.all([
        apiFetch('/api/backups').catch(() => []),
        apiFetch('/api/users').catch(() => []),
        apiFetch('/api/audit-logs').catch(() => []),
      ]);
      state.backups = backups;
      state.usersList = usersList;
      state.auditLogs = auditLogs;
    }

    $('sidebar-company-name').textContent = state.settings.company_name || 'Gestão Financeira Pro';
    $('last-sync-text').textContent = `Sincronizado às ${state.lastSync.toLocaleTimeString('pt-BR')}`;
    updateNotificationBell();
    renderCurrentView();
  } catch (err: any) {
    showToast(err.message || 'Erro ao sincronizar dados', 'error');
  }
}

// ---------------------------------------------------------------------------
// AUTHENTICATION HANDLERS
// ---------------------------------------------------------------------------
function setAuthenticatedUser(user: UserProfile, token: string) {
  state.user = user;
  state.token = token;
  sessionStorage.setItem('fin_token', token);
  $('login-screen').classList.add('hidden');
  $('app-shell').classList.remove('hidden');
  $('sidebar-user-email').textContent = user.email;
  const roleBadge = $('sidebar-user-role');
  roleBadge.textContent = user.role === 'admin' ? 'ADMINISTRADOR' : 'USUÁRIO';
  roleBadge.className = `status-badge ${user.role === 'admin' ? 'status-PAGO' : 'status-ATESTADO'}`;
  loadAllData();
}

async function loginDemo(role: 'admin' | 'user') {
  try {
    const res = await fetch('/api/auth/demo-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role,
        email: role === 'admin' ? 'admin@financeiro.pro' : 'usuario@financeiro.pro',
        name: role === 'admin' ? 'Administrador Sistema' : 'Analista Financeiro',
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    const token = role === 'admin' ? 'guest_demo_token' : 'demo_user_token';
    setAuthenticatedUser(data.user, token);
    showToast(`Bem-vindo(a), ${data.user.displayName || data.user.email}!`, 'success');
  } catch (err: any) {
    showLoginError(err.message || 'Falha ao iniciar sessão demonstrativa');
  }
}

function showLoginError(msg: string) {
  const errBox = $('login-error');
  errBox.textContent = msg;
  errBox.classList.remove('hidden');
  $('login-info').classList.add('hidden');
}

function showLoginInfo(msg: string) {
  const infoBox = $('login-info');
  infoBox.textContent = msg;
  infoBox.classList.remove('hidden');
  $('login-error').classList.add('hidden');
}

async function handleLogout() {
  try {
    await signOut(fbAuth).catch(() => {});
  } finally {
    state.user = null;
    state.token = null;
    sessionStorage.removeItem('fin_token');
    $('app-shell').classList.add('hidden');
    $('login-screen').classList.remove('hidden');
    showToast('Sessão encerrada com segurança');
  }
}

// ---------------------------------------------------------------------------
// GLOBAL NOTIFICATIONS & SEARCH
// ---------------------------------------------------------------------------
function updateNotificationBell() {
  const cfg = getFinConfig();
  const pending = state.transactions.filter(
    (t) => t.status === 'PENDENTE' || t.status === 'PARCIALMENTE_PAGO'
  );
  const highExpenses = state.transactions.filter(
    (t) =>
      t.type === 'despesa' &&
      t.status !== 'CANCELADO' &&
      Number(t.amount) >= cfg.highExpenseAlertThreshold
  );
  const totalCount = pending.length + highExpenses.length;
  $('notif-badge').textContent = String(totalCount);

  const itemsHtml: string[] = [];
  if (highExpenses.length > 0) {
    itemsHtml.push(
      `<div class="alert-warning" style="padding:8px;font-size:11px;">⚠️ ${highExpenses.length} despesa(s) acima de ${formatCurrencyBRL(cfg.highExpenseAlertThreshold)}</div>`
    );
  }
  pending.slice(0, 5).forEach((t) => {
    itemsHtml.push(`
      <div style="padding:7px;border:1px solid var(--border-color);border-radius:8px;">
        <div style="font-weight:700;">${escapeHtml(t.description)}</div>
        <div style="display:flex;justify-content:space-between;color:var(--text-muted);margin-top:2px;">
          <span>${formatDateBR(t.date)}</span>
          <strong style="color:var(--amber-text);">${formatCurrencyBRL(t.amount)}</strong>
        </div>
      </div>
    `);
  });
  $('notifications-list').innerHTML =
    itemsHtml.join('') || '<span style="color:var(--text-muted);">Nenhuma pendência no momento.</span>';
}

function getFilteredGlobalTransactions(): FinancialTransaction[] {
  const q = state.globalSearch.trim().toLowerCase();
  if (!q) return state.transactions;
  return state.transactions.filter(
    (t) =>
      t.description.toLowerCase().includes(q) ||
      (t.clientOrResponsible && t.clientOrResponsible.toLowerCase().includes(q)) ||
      t.uniqueCode.toLowerCase().includes(q) ||
      t.categoryName.toLowerCase().includes(q)
  );
}

// ---------------------------------------------------------------------------
// NAVIGATION
// ---------------------------------------------------------------------------
function navigateTo(view: ActiveView) {
  state.activeView = view;
  $('navbar-page-title').textContent = VIEW_TITLES[view];

  document.querySelectorAll('.view-section').forEach((sec) => sec.classList.add('hidden'));
  $(`view-${view}`).classList.remove('hidden');

  document.querySelectorAll('[data-view]').forEach((btn) => {
    const isTarget = btn.getAttribute('data-view') === view;
    btn.classList.toggle('active', isTarget);
  });

  $('mobile-drawer-overlay').classList.add('hidden');
  renderCurrentView();
}

function renderCurrentView() {
  switch (state.activeView) {
    case 'dashboard':
      renderDashboardView();
      break;
    case 'transactions':
      renderTransactionsView();
      break;
    case 'weekly':
      renderWeeklyView();
      break;
    case 'monthly':
      renderMonthlyView();
      break;
    case 'quarterly':
      renderQuarterlyView();
      break;
    case 'semiannual':
      renderSemiannualView();
      break;
    case 'annual':
      renderAnnualView();
      break;
    case 'reports':
      renderReportsView();
      break;
    case 'import':
      renderImportPreview();
      break;
    case 'backup':
      renderBackupView();
      break;
    case 'users':
      renderUsersView();
      break;
    case 'settings':
      renderSettingsView();
      break;
  }
}

// ---------------------------------------------------------------------------
// 1. DASHBOARD VIEW
// ---------------------------------------------------------------------------
function renderDashboardView() {
  const period = ($('dash-period-filter') as HTMLSelectElement).value;
  const statusF = ($('dash-status-filter') as HTMLSelectElement).value;
  const cfg = getFinConfig();

  let list = getFilteredGlobalTransactions();
  let prevList: FinancialTransaction[] = [];

  if (period === 'month') {
    list = list.filter((t) => t.date.startsWith('2026-11'));
    prevList = getFilteredGlobalTransactions().filter((t) => t.date.startsWith('2026-10'));
  } else if (period === 'prev_month') {
    list = list.filter((t) => t.date.startsWith('2026-10'));
    prevList = getFilteredGlobalTransactions().filter((t) => t.date.startsWith('2026-09'));
  } else if (period === 'year') {
    list = list.filter((t) => t.date.startsWith('2026-'));
  }

  if (statusF !== 'ALL') {
    list = list.filter((t) => t.status === statusF);
  }

  const summary = calculateFinancialSummary(list, cfg);
  const prevSummary = calculateFinancialSummary(prevList, cfg);
  const deltaNet = prevList.length
    ? calculatePercentageChange(summary.resultadoLiquido, prevSummary.resultadoLiquido)
    : 0;

  // High expense alert
  const highExpenses = list.filter(
    (t) =>
      t.type === 'despesa' &&
      t.status !== 'CANCELADO' &&
      Number(t.amount) >= cfg.highExpenseAlertThreshold
  );
  const alertEl = $('dash-high-expense-alert');
  if (highExpenses.length > 0) {
    alertEl.innerHTML = `<span>⚠️ Alerta de Despesa Elevada: ${highExpenses.length} lançamento(s) igual ou acima de ${formatCurrencyBRL(cfg.highExpenseAlertThreshold)}.</span>`;
    alertEl.classList.remove('hidden');
  } else {
    alertEl.classList.add('hidden');
  }

  const totalReceitaCadastrada = summary.receitaRealizada + summary.receitaPendente;
  const totalDespesaCadastrada = summary.despesaRealizada + summary.despesaPendente;

  $('dash-kpis').innerHTML = [
    renderKpiCard('Receita Total', formatCurrencyBRL(totalReceitaCadastrada), 'color:var(--emerald-text);'),
    renderKpiCard('Despesas Totais', formatCurrencyBRL(totalDespesaCadastrada), 'color:var(--rose-text);'),
    renderKpiCard('Saldo Projetado', formatCurrencyBRL(summary.saldoProjetado), 'color:var(--sky-text);'),
    renderKpiCard('Total Recebido', formatCurrencyBRL(summary.receitaRealizada), 'color:var(--emerald-text);'),
    renderKpiCard('Total Pendente', formatCurrencyBRL(summary.receitaPendente + summary.despesaPendente), 'color:var(--amber-text);'),
    renderKpiCard('Total Cancelado', formatCurrencyBRL(summary.totalCancelado), 'color:var(--rose-text);'),
    renderKpiCard('Lançamentos', String(summary.totalLançamentos), ''),
    renderKpiCard('Média Diária Receita', formatCurrencyBRL(summary.mediaDiariaReceita), 'color:var(--emerald-text);'),
    renderKpiCard('Resultado Líquido', formatCurrencyBRL(summary.resultadoLiquido), summary.resultadoLiquido >= 0 ? 'color:var(--emerald-text);' : 'color:var(--rose-text);'),
    renderKpiCard('Variação Período Anterior', `${deltaNet >= 0 ? '+' : ''}${deltaNet}%`, deltaNet >= 0 ? 'color:var(--emerald-text);' : 'color:var(--rose-text);'),
  ].join('');

  // Charts: Monthly or Daily grouping
  const byMonth = new Map<string, { income: number; expense: number }>();
  for (const t of getFilteredGlobalTransactions()) {
    const ym = t.date.slice(0, 7);
    const cur = byMonth.get(ym) || { income: 0, expense: 0 };
    const imp = evaluateTransactionImpact(t, cfg);
    if (t.type === 'receita') cur.income += imp.realizedAmount;
    else cur.expense += imp.realizedAmount;
    byMonth.set(ym, cur);
  }
  const monthKeys = Array.from(byMonth.keys()).sort().slice(-6);
  $('chart-rev-exp').innerHTML = renderBarComparisonSvg(
    monthKeys.map((k) => {
      const mIdx = parseInt(k.split('-')[1], 10) - 1;
      const v = byMonth.get(k)!;
      return { label: MONTH_NAMES[mIdx]?.slice(0, 3) || k, income: v.income, expense: v.expense };
    })
  );

  // Cumulative balance line
  let running = 0;
  const balancePts = monthKeys.map((k) => {
    const v = byMonth.get(k)!;
    running += v.income - v.expense;
    const mIdx = parseInt(k.split('-')[1], 10) - 1;
    return { label: MONTH_NAMES[mIdx]?.slice(0, 3) || k, value: running };
  });
  $('chart-balance-evo').innerHTML = renderLineAreaSvg(balancePts, '#0ea5e9');

  // Daily flow
  const byDay = new Map<string, { income: number; expense: number }>();
  for (const t of list) {
    const cur = byDay.get(t.date) || { income: 0, expense: 0 };
    const imp = evaluateTransactionImpact(t, cfg);
    if (t.type === 'receita') cur.income += imp.realizedAmount;
    else cur.expense += imp.realizedAmount;
    byDay.set(t.date, cur);
  }
  const dayKeys = Array.from(byDay.keys()).sort().slice(-10);
  $('chart-daily-flow').innerHTML = renderBarComparisonSvg(
    dayKeys.map((d) => ({
      label: d.slice(8, 10) + '/' + d.slice(5, 7),
      income: byDay.get(d)!.income,
      expense: byDay.get(d)!.expense,
    }))
  );

  // Categories breakdown
  const catMap = new Map<string, number>();
  for (const t of list) {
    if (t.status === 'CANCELADO') continue;
    catMap.set(t.categoryName, (catMap.get(t.categoryName) || 0) + Number(t.amount));
  }
  const catEntries = Array.from(catMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, total]) => {
      const found = state.categories.find((c) => c.name === name);
      return { name, total, color: found?.color || '#10b981' };
    });
  $('chart-categories').innerHTML = renderCategoryBreakdownHtml(catEntries);

  // Goals
  $('dash-goals-list').innerHTML =
    state.goals.length === 0
      ? '<p style="font-size:12px;color:var(--text-muted);">Nenhuma meta cadastrada.</p>'
      : state.goals
          .map((g) => {
            const target = Number(g.targetAmount) || 1;
            const current =
              g.type === 'receita' ? summary.receitaRealizada : Number(g.currentAmount) || 0;
            const pct = Math.min(100, Math.round((current / target) * 100));
            return `
              <div>
                <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
                  <strong>${escapeHtml(g.title)}</strong>
                  <span>${formatCurrencyBRL(current)} / ${formatCurrencyBRL(target)} (${pct}%)</span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${pct}%;"></div>
                </div>
              </div>
            `;
          })
          .join('');

  // Recent rows
  $('dash-recent-tbody').innerHTML = list
    .slice(0, 6)
    .map(
      (t) => `
      <tr>
        <td>${formatDateBR(t.date)}</td>
        <td><strong>${escapeHtml(t.description)}</strong></td>
        <td class="text-right ${t.type === 'receita' ? 'type-receita' : 'type-despesa'}">
          ${t.type === 'receita' ? '+' : '-'} ${formatCurrencyBRL(t.amount)}
        </td>
        <td>${statusBadgeHtml(t.status)}</td>
      </tr>
    `
    )
    .join('') || '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);">Nenhum lançamento no filtro.</td></tr>';
}

// ---------------------------------------------------------------------------
// 2. DAILY TRANSACTIONS VIEW (SPREADSHEET)
// ---------------------------------------------------------------------------
function getFilteredDailyTransactions(): FinancialTransaction[] {
  const search = ($('tx-filter-search') as HTMLInputElement).value.trim().toLowerCase();
  const start = ($('tx-filter-start') as HTMLInputElement).value;
  const end = ($('tx-filter-end') as HTMLInputElement).value;
  const type = ($('tx-filter-type') as HTMLSelectElement).value;
  const status = ($('tx-filter-status') as HTMLSelectElement).value;
  const sortBy = ($('tx-sort-by') as HTMLSelectElement).value;

  let list = getFilteredGlobalTransactions().filter((t) => {
    if (search) {
      const m =
        t.description.toLowerCase().includes(search) ||
        t.uniqueCode.toLowerCase().includes(search) ||
        t.categoryName.toLowerCase().includes(search) ||
        (t.clientOrResponsible || '').toLowerCase().includes(search);
      if (!m) return false;
    }
    if (start && t.date < start) return false;
    if (end && t.date > end) return false;
    if (type !== 'ALL' && t.type !== type) return false;
    if (status !== 'ALL' && t.status !== status) return false;
    return true;
  });

  list = [...list].sort((a, b) => {
    if (sortBy === 'date_asc') return a.date.localeCompare(b.date);
    if (sortBy === 'amount_desc') return Number(b.amount) - Number(a.amount);
    if (sortBy === 'amount_asc') return Number(a.amount) - Number(b.amount);
    return b.date.localeCompare(a.date) || b.id - a.id;
  });
  return list;
}

function renderTransactionsView() {
  const list = getFilteredDailyTransactions();
  const sum = calculateFinancialSummary(list, getFinConfig());

  $('tx-totals-strip').innerHTML = [
    renderKpiCard('Registros Filtrados', String(list.length)),
    renderKpiCard('Receita Realizada', formatCurrencyBRL(sum.receitaRealizada), 'color:var(--emerald-text);'),
    renderKpiCard('Despesa Realizada', formatCurrencyBRL(sum.despesaRealizada), 'color:var(--rose-text);'),
    renderKpiCard('Pendente Total', formatCurrencyBRL(sum.receitaPendente + sum.despesaPendente), 'color:var(--amber-text);'),
    renderKpiCard('Resultado Líquido', formatCurrencyBRL(sum.resultadoLiquido), sum.resultadoLiquido >= 0 ? 'color:var(--emerald-text);' : 'color:var(--rose-text);'),
  ].join('');

  const batchBar = $('tx-batch-bar');
  if (state.selectedIds.size > 0) {
    batchBar.classList.remove('hidden');
    $('tx-batch-count').textContent = `${state.selectedIds.size} registro(s) selecionado(s)`;
  } else {
    batchBar.classList.add('hidden');
  }

  $('tx-table-body').innerHTML =
    list
      .map((t) => {
        const checked = state.selectedIds.has(t.id) ? 'checked' : '';
        const partialPaid = (t.partialPayments || []).reduce((s, p) => s + Number(p.amount), 0);
        return `
        <tr>
          <td><input type="checkbox" class="tx-row-check" data-id="${t.id}" ${checked} /></td>
          <td class="font-mono" style="font-size:11px;">${escapeHtml(t.uniqueCode)}</td>
          <td>${formatDateBR(t.date)}</td>
          <td>
            <strong>${escapeHtml(t.description)}</strong>
            ${t.clientOrResponsible ? `<div style="font-size:11px;color:var(--text-muted);">${escapeHtml(t.clientOrResponsible)}</div>` : ''}
          </td>
          <td>${escapeHtml(t.categoryName)}</td>
          <td><span class="${t.type === 'receita' ? 'type-receita' : 'type-despesa'}">${t.type === 'receita' ? 'Receita' : 'Despesa'}</span></td>
          <td class="text-right font-mono" style="font-weight:700;">
            ${formatCurrencyBRL(t.amount)}
            ${t.status === 'PARCIALMENTE_PAGO' ? `<div style="font-size:10px;color:var(--orange-text);">Pago: ${formatCurrencyBRL(partialPaid)}</div>` : ''}
          </td>
          <td>
            <select class="select tx-quick-status" data-id="${t.id}" style="padding:4px 8px;font-size:11px;width:auto;">
              <option value="PAGO" ${t.status === 'PAGO' ? 'selected' : ''}>PAGO</option>
              <option value="PENDENTE" ${t.status === 'PENDENTE' ? 'selected' : ''}>PENDENTE</option>
              <option value="ATESTADO" ${t.status === 'ATESTADO' ? 'selected' : ''}>ATESTADO</option>
              <option value="PARCIALMENTE_PAGO" ${t.status === 'PARCIALMENTE_PAGO' ? 'selected' : ''}>PARCIALMENTE PAGO</option>
              <option value="CANCELADO" ${t.status === 'CANCELADO' ? 'selected' : ''}>CANCELADO</option>
            </select>
          </td>
          <td style="font-size:12px;">${escapeHtml(t.paymentMethod || '-')}<div style="font-size:10px;color:var(--text-muted);">${formatDateBR(t.paymentDate)}</div></td>
          <td style="font-size:11px;color:var(--text-muted);">${escapeHtml(t.userEmail || 'Sistema')}</td>
          <td class="text-right" style="white-space:nowrap;">
            <button type="button" class="btn btn-outline btn-sm tx-edit-btn" data-id="${t.id}" title="Editar">✏️</button>
            <button type="button" class="btn btn-outline btn-sm tx-dup-btn" data-id="${t.id}" title="Duplicar">📄</button>
            <button type="button" class="btn btn-outline btn-sm tx-partial-btn" data-id="${t.id}" title="Parcela">💰</button>
            <button type="button" class="btn btn-danger btn-sm tx-del-btn" data-id="${t.id}" title="Excluir">🗑️</button>
          </td>
        </tr>
      `;
      })
      .join('') ||
    '<tr><td colspan="11" style="text-align:center;color:var(--text-muted);padding:24px;">Nenhum lançamento encontrado com os filtros atuais.</td></tr>';
}

// ---------------------------------------------------------------------------
// 3. WEEKLY 7-COLUMN CONTROL VIEW
// ---------------------------------------------------------------------------
function getWeekBounds(refIso: string, startsOn: 'monday' | 'sunday'): string[] {
  const base = new Date(`${refIso}T12:00:00`);
  const day = base.getDay(); // 0=Sun..6=Sat
  const diff = startsOn === 'monday' ? (day === 0 ? -6 : 1 - day) : -day;
  const start = new Date(base);
  start.setDate(base.getDate() + diff);

  const days: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    days.push(d.toISOString().split('T')[0]);
  }
  return days;
}

function renderWeeklyView() {
  const cfg = getFinConfig();
  const days = getWeekBounds(state.weeklyRefDate, cfg.weekStartDay);
  ($('week-date-picker') as HTMLInputElement).value = state.weeklyRefDate;
  $('weekly-range-label').textContent = `Semana de ${formatDateBR(days[0])} até ${formatDateBR(days[6])}`;

  const weekTxs = state.transactions.filter((t) => t.date >= days[0] && t.date <= days[6]);
  const prevRef = new Date(`${days[0]}T12:00:00`);
  prevRef.setDate(prevRef.getDate() - 7);
  const prevDays = getWeekBounds(prevRef.toISOString().split('T')[0], cfg.weekStartDay);
  const prevWeekTxs = state.transactions.filter((t) => t.date >= prevDays[0] && t.date <= prevDays[6]);

  const sum = calculateFinancialSummary(weekTxs, cfg, 7);
  const prevSum = calculateFinancialSummary(prevWeekTxs, cfg, 7);
  const delta = calculatePercentageChange(sum.resultadoLiquido, prevSum.resultadoLiquido);

  $('weekly-summary-kpis').innerHTML = [
    renderKpiCard('Receita Semanal', formatCurrencyBRL(sum.receitaRealizada), 'color:var(--emerald-text);'),
    renderKpiCard('Despesas Semanais', formatCurrencyBRL(sum.despesaRealizada), 'color:var(--rose-text);'),
    renderKpiCard('Resultado Líquido', formatCurrencyBRL(sum.resultadoLiquido), sum.resultadoLiquido >= 0 ? 'color:var(--emerald-text);' : 'color:var(--rose-text);'),
    renderKpiCard('Pendentes Semana', formatCurrencyBRL(sum.receitaPendente + sum.despesaPendente), 'color:var(--amber-text);'),
    renderKpiCard('Cancelados', formatCurrencyBRL(sum.totalCancelado), 'color:var(--rose-text);'),
    renderKpiCard('Vs Semana Anterior', `${delta >= 0 ? '+' : ''}${delta}%`),
  ].join('');

  const weekNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  $('weekly-board').innerHTML = days
    .map((dayIso) => {
      const dayTxs = weekTxs.filter((t) => t.date === dayIso);
      const dSum = calculateFinancialSummary(dayTxs, cfg, 1);
      const dObj = new Date(`${dayIso}T12:00:00`);
      const dayLabel = `${weekNames[dObj.getDay()]} ${formatDateBR(dayIso).slice(0, 5)}`;

      return `
        <div class="week-col ${dayIso === TODAY_ISO ? 'week-col-today' : ''}">
          <div class="week-col-header">
            <strong style="font-size:12px;">${dayLabel}</strong>
            <span style="font-size:11px;color:var(--text-muted);">${dayTxs.length} item(ns)</span>
          </div>
          <div class="week-col-body">
            ${
              dayTxs
                .map(
                  (t) => `
                <div class="week-item" data-edit-tx="${t.id}">
                  <div style="font-weight:700;margin-bottom:3px;">${escapeHtml(t.description)}</div>
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <span class="${t.type === 'receita' ? 'type-receita' : 'type-despesa'}">${formatCurrencyBRL(t.amount)}</span>
                    ${statusBadgeHtml(t.status)}
                  </div>
                </div>
              `
                )
                .join('') || '<span style="font-size:11px;color:var(--text-muted);text-align:center;margin-top:20px;">Sem registros</span>'
            }
          </div>
          <div class="week-col-footer">
            <div style="display:flex;justify-content:space-between;"><span>Recebido:</span><strong style="color:var(--emerald-text);">${formatCurrencyBRL(dSum.receitaRealizada)}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span>Pendente:</span><strong style="color:var(--amber-text);">${formatCurrencyBRL(dSum.receitaPendente)}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span>Despesas:</span><strong style="color:var(--rose-text);">${formatCurrencyBRL(dSum.despesaRealizada)}</strong></div>
            <div style="display:flex;justify-content:space-between;border-top:1px solid var(--border-color);padding-top:3px;"><span>Saldo Dia:</span><strong>${formatCurrencyBRL(dSum.saldoRealizado)}</strong></div>
          </div>
        </div>
      `;
    })
    .join('');
}

// ---------------------------------------------------------------------------
// 4. MONTHLY CONTROL VIEW
// ---------------------------------------------------------------------------
function renderMonthlyView() {
  const ym = `${state.monthlyYear}-${String(state.monthlyMonth).padStart(2, '0')}`;
  const prevDate = new Date(state.monthlyYear, state.monthlyMonth - 2, 1);
  const prevYm = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const cfg = getFinConfig();

  const monthTxs = state.transactions.filter((t) => t.date.startsWith(ym));
  const prevTxs = state.transactions.filter((t) => t.date.startsWith(prevYm));
  const sum = calculateFinancialSummary(monthTxs, cfg, 30);
  const prevSum = calculateFinancialSummary(prevTxs, cfg, 30);
  const delta = calculatePercentageChange(sum.resultadoLiquido, prevSum.resultadoLiquido);

  const daysInMonth = new Date(state.monthlyYear, state.monthlyMonth, 0).getDate();
  const dailyStats: Array<{ label: string; income: number; expense: number }> = [];
  let bestDay = { day: '-', val: 0 };

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${ym}-${String(d).padStart(2, '0')}`;
    const dSum = calculateFinancialSummary(monthTxs.filter((t) => t.date === iso), cfg, 1);
    dailyStats.push({ label: String(d), income: dSum.receitaRealizada, expense: dSum.despesaRealizada });
    if (dSum.receitaRealizada > bestDay.val) {
      bestDay = { day: `${String(d).padStart(2, '0')}/${String(state.monthlyMonth).padStart(2, '0')}`, val: dSum.receitaRealizada };
    }
  }

  $('monthly-kpis').innerHTML = [
    renderKpiCard('Receita Recebida', formatCurrencyBRL(sum.receitaRealizada), 'color:var(--emerald-text);'),
    renderKpiCard('Despesas Pagas', formatCurrencyBRL(sum.despesaRealizada), 'color:var(--rose-text);'),
    renderKpiCard('Resultado Líquido', formatCurrencyBRL(sum.resultadoLiquido), sum.resultadoLiquido >= 0 ? 'color:var(--emerald-text);' : 'color:var(--rose-text);'),
    renderKpiCard('Pendente', formatCurrencyBRL(sum.receitaPendente + sum.despesaPendente), 'color:var(--amber-text);'),
    renderKpiCard('Cancelado', formatCurrencyBRL(sum.totalCancelado), 'color:var(--rose-text);'),
    renderKpiCard('Média Diária Receita', formatCurrencyBRL(sum.mediaDiariaReceita)),
    renderKpiCard('Melhor Dia', `${bestDay.day} (${formatCurrencyBRL(bestDay.val)})`, 'color:var(--emerald-text);'),
    renderKpiCard('Vs Mês Anterior', `${delta >= 0 ? '+' : ''}${delta}%`),
  ].join('');

  $('monthly-daily-chart').innerHTML = renderBarComparisonSvg(dailyStats.filter((_, idx) => idx % 2 === 0 || dailyStats[idx].income > 0 || dailyStats[idx].expense > 0));

  const firstWeekday = new Date(state.monthlyYear, state.monthlyMonth - 1, 1).getDay();
  const headers = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
    .map((w) => `<div class="calendar-weekday">${w}</div>`)
    .join('');
  const blanks = Array.from({ length: firstWeekday }, () => '<div class="calendar-day calendar-day-empty"></div>').join('');
  const cells = Array.from({ length: daysInMonth }, (_, i) => {
    const d = i + 1;
    const iso = `${ym}-${String(d).padStart(2, '0')}`;
    const dSum = calculateFinancialSummary(monthTxs.filter((t) => t.date === iso), cfg, 1);
    return `
      <div class="calendar-day">
        <div style="display:flex;justify-content:space-between;font-weight:700;">
          <span>${d}</span>
        </div>
        <div>
          ${dSum.receitaRealizada > 0 ? `<div style="color:var(--emerald-text);font-weight:700;">+${formatCurrencyBRL(dSum.receitaRealizada)}</div>` : ''}
          ${dSum.despesaRealizada > 0 ? `<div style="color:var(--rose-text);font-weight:700;">-${formatCurrencyBRL(dSum.despesaRealizada)}</div>` : ''}
          ${dSum.receitaPendente > 0 ? `<div style="color:var(--amber-text);">Pend: ${formatCurrencyBRL(dSum.receitaPendente)}</div>` : ''}
        </div>
      </div>
    `;
  }).join('');

  $('monthly-calendar-grid').innerHTML = headers + blanks + cells;
}

// ---------------------------------------------------------------------------
// 5, 6, 7. QUARTERLY, SEMIANNUAL & ANNUAL VIEWS
// ---------------------------------------------------------------------------
function summarizeMonthsRange(year: number, months: number[]) {
  const cfg = getFinConfig();
  return months.map((m) => {
    const ym = `${year}-${String(m).padStart(2, '0')}`;
    const list = state.transactions.filter((t) => t.date.startsWith(ym));
    return {
      month: m,
      label: MONTH_NAMES[m - 1],
      short: MONTH_NAMES[m - 1].slice(0, 3),
      summary: calculateFinancialSummary(list, cfg, 30),
    };
  });
}

function renderQuarterlyView() {
  const startMonth = (state.quarterNum - 1) * 3 + 1;
  const months = [startMonth, startMonth + 1, startMonth + 2];
  const rows = summarizeMonthsRange(state.quarterYear, months);
  const allQuarterTxs = state.transactions.filter((t) => {
    const [y, m] = t.date.split('-').map(Number);
    return y === state.quarterYear && months.includes(m);
  });
  const sum = calculateFinancialSummary(allQuarterTxs, getFinConfig(), 90);

  $('quarterly-kpis').innerHTML = [
    renderKpiCard('Receita do Trimestre', formatCurrencyBRL(sum.receitaRealizada), 'color:var(--emerald-text);'),
    renderKpiCard('Despesa do Trimestre', formatCurrencyBRL(sum.despesaRealizada), 'color:var(--rose-text);'),
    renderKpiCard('Resultado Líquido', formatCurrencyBRL(sum.resultadoLiquido)),
    renderKpiCard('Média Mensal Receita', formatCurrencyBRL(sum.receitaRealizada / 3)),
  ].join('');

  $('quarterly-chart').innerHTML = renderBarComparisonSvg(
    rows.map((r) => ({ label: r.short, income: r.summary.receitaRealizada, expense: r.summary.despesaRealizada }))
  );

  $('quarterly-tbody').innerHTML = rows
    .map(
      (r) => `
      <tr>
        <td><strong>${r.label}</strong></td>
        <td class="text-right type-receita">${formatCurrencyBRL(r.summary.receitaRealizada)}</td>
        <td class="text-right type-despesa">${formatCurrencyBRL(r.summary.despesaRealizada)}</td>
        <td class="text-right"><strong>${formatCurrencyBRL(r.summary.resultadoLiquido)}</strong></td>
      </tr>
    `
    )
    .join('');
}

function renderSemiannualView() {
  const months = state.semesterNum === 1 ? [1, 2, 3, 4, 5, 6] : [7, 8, 9, 10, 11, 12];
  const rows = summarizeMonthsRange(state.semesterYear, months);
  const list = state.transactions.filter((t) => {
    const [y, m] = t.date.split('-').map(Number);
    return y === state.semesterYear && months.includes(m);
  });
  const sum = calculateFinancialSummary(list, getFinConfig(), 180);

  $('semiannual-kpis').innerHTML = [
    renderKpiCard('Receita Semestral', formatCurrencyBRL(sum.receitaRealizada), 'color:var(--emerald-text);'),
    renderKpiCard('Despesas Semestrais', formatCurrencyBRL(sum.despesaRealizada), 'color:var(--rose-text);'),
    renderKpiCard('Resultado Líquido', formatCurrencyBRL(sum.resultadoLiquido)),
    renderKpiCard('Valores Pendentes', formatCurrencyBRL(sum.receitaPendente + sum.despesaPendente), 'color:var(--amber-text);'),
  ].join('');

  $('semiannual-chart').innerHTML = renderBarComparisonSvg(
    rows.map((r) => ({ label: r.short, income: r.summary.receitaRealizada, expense: r.summary.despesaRealizada }))
  );

  $('semiannual-tbody').innerHTML = rows
    .map(
      (r) => `
      <tr>
        <td><strong>${r.label}</strong></td>
        <td class="text-right type-receita">${formatCurrencyBRL(r.summary.receitaRealizada)}</td>
        <td class="text-right" style="color:var(--amber-text);">${formatCurrencyBRL(r.summary.receitaPendente)}</td>
        <td class="text-right type-despesa">${formatCurrencyBRL(r.summary.despesaRealizada)}</td>
        <td class="text-right"><strong>${formatCurrencyBRL(r.summary.resultadoLiquido)}</strong></td>
      </tr>
    `
    )
    .join('');
}

function renderAnnualView() {
  const months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const rows = summarizeMonthsRange(state.annualYear, months);
  const yearTxs = state.transactions.filter((t) => t.date.startsWith(`${state.annualYear}-`));
  const prevYearTxs = state.transactions.filter((t) => t.date.startsWith(`${state.annualYear - 1}-`));
  const sum = calculateFinancialSummary(yearTxs, getFinConfig(), 365);
  const prevSum = calculateFinancialSummary(prevYearTxs, getFinConfig(), 365);
  const growth = calculatePercentageChange(sum.receitaRealizada, prevSum.receitaRealizada);

  const best = [...rows].sort((a, b) => b.summary.resultadoLiquido - a.summary.resultadoLiquido)[0];
  const worst = [...rows].sort((a, b) => a.summary.resultadoLiquido - b.summary.resultadoLiquido)[0];

  $('annual-kpis').innerHTML = [
    renderKpiCard('Receita Anual', formatCurrencyBRL(sum.receitaRealizada), 'color:var(--emerald-text);'),
    renderKpiCard('Despesas Anuais', formatCurrencyBRL(sum.despesaRealizada), 'color:var(--rose-text);'),
    renderKpiCard('Resultado Líquido Anual', formatCurrencyBRL(sum.resultadoLiquido)),
    renderKpiCard('Média Mensal Receita', formatCurrencyBRL(sum.receitaRealizada / 12)),
    renderKpiCard('Melhor Mês', `${best.short} (${formatCurrencyBRL(best.summary.resultadoLiquido)})`, 'color:var(--emerald-text);'),
    renderKpiCard('Pior Mês', `${worst.short} (${formatCurrencyBRL(worst.summary.resultadoLiquido)})`, 'color:var(--rose-text);'),
    renderKpiCard('Crescimento vs Ano Anterior', `${growth >= 0 ? '+' : ''}${growth}%`),
  ].join('');

  $('annual-chart').innerHTML = renderBarComparisonSvg(
    rows.map((r) => ({ label: r.short, income: r.summary.receitaRealizada, expense: r.summary.despesaRealizada }))
  );

  $('annual-tbody').innerHTML = rows
    .map(
      (r) => `
      <tr>
        <td><strong>${r.label}</strong></td>
        <td class="text-right type-receita">${formatCurrencyBRL(r.summary.receitaRealizada)}</td>
        <td class="text-right type-despesa">${formatCurrencyBRL(r.summary.despesaRealizada)}</td>
        <td class="text-right" style="color:var(--amber-text);">${formatCurrencyBRL(r.summary.receitaPendente + r.summary.despesaPendente)}</td>
        <td class="text-right"><strong>${formatCurrencyBRL(r.summary.resultadoLiquido)}</strong></td>
      </tr>
    `
    )
    .join('');
}

// ---------------------------------------------------------------------------
// 8. REPORTS & EXPORTS (PDF, XLSX, CSV, PRINT)
// ---------------------------------------------------------------------------
function getReportFilteredTransactions(): FinancialTransaction[] {
  const start = ($('rep-start') as HTMLInputElement).value;
  const end = ($('rep-end') as HTMLInputElement).value;
  const type = ($('rep-type') as HTMLSelectElement).value;
  const status = ($('rep-status') as HTMLSelectElement).value;
  const cat = ($('rep-category') as HTMLSelectElement).value;

  return state.transactions.filter((t) => {
    if (start && t.date < start) return false;
    if (end && t.date > end) return false;
    if (type !== 'ALL' && t.type !== type) return false;
    if (status !== 'ALL' && t.status !== status) return false;
    if (cat !== 'ALL' && t.categoryName !== cat) return false;
    return true;
  });
}

function renderReportsView() {
  const list = getReportFilteredTransactions();
  const sum = calculateFinancialSummary(list, getFinConfig());

  $('rep-kpis').innerHTML = [
    renderKpiCard('Lançamentos no Relatório', String(list.length)),
    renderKpiCard('Receita Realizada', formatCurrencyBRL(sum.receitaRealizada), 'color:var(--emerald-text);'),
    renderKpiCard('Despesa Realizada', formatCurrencyBRL(sum.despesaRealizada), 'color:var(--rose-text);'),
    renderKpiCard('Resultado Líquido', formatCurrencyBRL(sum.resultadoLiquido)),
  ].join('');

  $('rep-tbody').innerHTML =
    list
      .map(
        (t) => `
      <tr>
        <td class="font-mono" style="font-size:11px;">${escapeHtml(t.uniqueCode)}</td>
        <td>${formatDateBR(t.date)}</td>
        <td>${escapeHtml(t.description)}</td>
        <td>${escapeHtml(t.categoryName)}</td>
        <td><span class="${t.type === 'receita' ? 'type-receita' : 'type-despesa'}">${t.type}</span></td>
        <td class="text-right font-mono">${formatCurrencyBRL(t.amount)}</td>
        <td>${statusBadgeHtml(t.status)}</td>
      </tr>
    `
      )
      .join('') || '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);">Nenhum registro no período.</td></tr>';
}

function exportTransactionsToXLSX(list: FinancialTransaction[], filename: string) {
  const rows = list.map((t) => ({
    Código: t.uniqueCode,
    Data: formatDateBR(t.date),
    Descrição: t.description,
    Cliente: t.clientOrResponsible || '',
    Categoria: t.categoryName,
    Tipo: t.type === 'receita' ? 'Receita' : 'Despesa',
    'Valor (R$)': Number(t.amount),
    Status: t.status,
    'Pagamento': t.paymentMethod || '',
    'Data Pagamento': formatDateBR(t.paymentDate),
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Lançamentos');
  XLSX.writeFile(wb, filename);
  showToast('Arquivo Excel exportado com sucesso!', 'success');
}

function exportReportsToCSV(list: FinancialTransaction[]) {
  const header = ['Código', 'Data', 'Descrição', 'Categoria', 'Tipo', 'Valor', 'Status'];
  const lines = list.map((t) =>
    [t.uniqueCode, formatDateBR(t.date), `"${t.description.replace(/"/g, '""')}"`, t.categoryName, t.type, Number(t.amount).toFixed(2), t.status].join(';')
  );
  const csv = '\uFEFF' + [header.join(';'), ...lines].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `relatorio_financeiro_${TODAY_ISO}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Relatório CSV exportado!', 'success');
}

function exportReportsToPDF(list: FinancialTransaction[]) {
  const sum = calculateFinancialSummary(list, getFinConfig());
  const doc = new jsPDF();
  doc.setFillColor(11, 19, 41);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text(state.settings.company_name || 'Gestão Financeira Pro', 14, 13);
  doc.setFontSize(9);
  doc.text(`Relatório Financeiro • Gerado em ${new Date().toLocaleString('pt-BR')}`, 14, 21);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text(
    `Receita Realizada: ${formatCurrencyBRL(sum.receitaRealizada)}   |   Despesa Realizada: ${formatCurrencyBRL(sum.despesaRealizada)}   |   Resultado: ${formatCurrencyBRL(sum.resultadoLiquido)}`,
    14,
    37
  );

  autoTable(doc, {
    startY: 43,
    head: [['Código', 'Data', 'Descrição', 'Categoria', 'Tipo', 'Valor', 'Status']],
    body: list.map((t) => [
      t.uniqueCode,
      formatDateBR(t.date),
      t.description,
      t.categoryName,
      t.type.toUpperCase(),
      formatCurrencyBRL(t.amount),
      t.status,
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [11, 19, 41] },
  });

  doc.save(`relatorio_financeiro_${TODAY_ISO}.pdf`);
  showToast('Relatório PDF gerado!', 'success');
}

// ---------------------------------------------------------------------------
// 9. SPREADSHEET IMPORTER (.XLSX / .CSV)
// ---------------------------------------------------------------------------
function renderImportPreview() {
  if (!state.importRawRows.length) return;
  $('import-mapping-box').classList.remove('hidden');

  const fields = [
    { key: 'date', label: 'Coluna Data' },
    { key: 'description', label: 'Coluna Descrição' },
    { key: 'amount', label: 'Coluna Valor' },
    { key: 'type', label: 'Coluna Tipo' },
    { key: 'categoryName', label: 'Coluna Categoria' },
    { key: 'status', label: 'Coluna Status' },
    { key: 'clientOrResponsible', label: 'Coluna Cliente' },
    { key: 'paymentMethod', label: 'Coluna Pagamento' },
  ];

  $('import-mapping-fields').innerHTML = fields
    .map(
      (f) => `
      <div>
        <label class="form-label">${f.label}</label>
        <select class="select import-map-sel" data-field="${f.key}">
          <option value="">(Ignorar)</option>
          ${state.importHeaders
            .map((h) => `<option value="${escapeHtml(h)}" ${state.importMapping[f.key] === h ? 'selected' : ''}>${escapeHtml(h)}</option>`)
            .join('')}
        </select>
      </div>
    `
    )
    .join('');

  let validCount = 0;
  let dupCount = 0;
  const rowsHtml = state.importRawRows.slice(0, 30).map((row) => {
    const rawDate = String(row[state.importMapping.date] || '');
    const isoDate = normalizeDateToISO(rawDate) || TODAY_ISO;
    const desc = String(row[state.importMapping.description] || '').trim();
    const amount = parseCurrencyInput(row[state.importMapping.amount]);
    const rawType = String(row[state.importMapping.type] || '').toLowerCase();
    const type: TransactionType = rawType.includes('desp') || rawType.includes('sa') ? 'despesa' : 'receita';
    const cat = String(row[state.importMapping.categoryName] || (type === 'receita' ? 'Outras Receitas' : 'Outras Despesas'));
    const statusRaw = String(row[state.importMapping.status] || 'PAGO').toUpperCase();
    const status = ['PAGO', 'PENDENTE', 'CANCELADO', 'ATESTADO', 'PARCIALMENTE_PAGO'].includes(statusRaw)
      ? statusRaw
      : 'PAGO';

    const dup = desc && amount > 0 ? isDuplicateTransaction({ date: isoDate, amount, type, description: desc }, state.transactions) : false;
    const valid = Boolean(desc && amount > 0 && !dup);
    if (dup) dupCount++;
    else if (valid) validCount++;

    return `
      <tr>
        <td>${dup ? '<span class="status-badge status-PENDENTE">DUPLICADO</span>' : valid ? '<span class="status-badge status-PAGO">VÁLIDO</span>' : '<span class="status-badge status-CANCELADO">INVÁLIDO</span>'}</td>
        <td>${formatDateBR(isoDate)}</td>
        <td>${escapeHtml(desc || '(sem descrição)')}</td>
        <td>${escapeHtml(cat)}</td>
        <td>${type}</td>
        <td class="text-right">${formatCurrencyBRL(amount)}</td>
        <td>${statusBadgeHtml(status)}</td>
      </tr>
    `;
  });

  $('import-preview-stats').textContent = `${state.importRawRows.length} linhas lidas • ${validCount} válidas • ${dupCount} possíveis duplicidades`;
  $('import-preview-tbody').innerHTML = rowsHtml.join('');
}

// ---------------------------------------------------------------------------
// 10, 11, 12. BACKUP, USERS & SETTINGS VIEWS
// ---------------------------------------------------------------------------
function renderBackupView() {
  $('backup-tbody').innerHTML =
    state.backups
      .map(
        (b) => `
      <tr>
        <td><strong>${escapeHtml(b.filename)}</strong></td>
        <td>${new Date(b.createdAt).toLocaleString('pt-BR')}</td>
        <td>${escapeHtml(b.createdBy || 'Sistema')}</td>
        <td>${b.recordCount} registros</td>
        <td class="font-mono" style="font-size:11px;">${escapeHtml(b.checksum.slice(0, 16))}...</td>
        <td class="text-right">
          <button type="button" class="btn btn-outline btn-sm download-backup-btn" data-id="${b.id}" data-filename="${escapeHtml(b.filename)}">Download JSON</button>
        </td>
      </tr>
    `
      )
      .join('') || '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);">Nenhum backup gerado ainda.</td></tr>';
}

function renderUsersView() {
  const isAdmin = state.user?.role === 'admin';
  $('users-tbody').innerHTML =
    state.usersList
      .map(
        (u) => `
      <tr>
        <td><strong>${escapeHtml(u.displayName || u.email)}</strong><div style="font-size:11px;color:var(--text-muted);">${escapeHtml(u.email)}</div></td>
        <td><span class="status-badge ${u.role === 'admin' ? 'status-PAGO' : 'status-ATESTADO'}">${u.role.toUpperCase()}</span></td>
        <td class="text-right">
          ${
            isAdmin
              ? `<button type="button" class="btn btn-outline btn-sm toggle-role-btn" data-id="${u.id}" data-role="${u.role === 'admin' ? 'user' : 'admin'}">Mudar para ${u.role === 'admin' ? 'Usuário' : 'Admin'}</button>`
              : '<span style="font-size:11px;color:var(--text-muted);">Somente Admin</span>'
          }
        </td>
      </tr>
    `
      )
      .join('') || '<tr><td colspan="3" style="text-align:center;color:var(--text-muted);">Sem usuários listados.</td></tr>';

  $('audit-tbody').innerHTML =
    state.auditLogs
      .map(
        (l) => `
      <tr>
        <td style="font-size:11px;white-space:nowrap;">${new Date(l.createdAt).toLocaleString('pt-BR')}</td>
        <td style="font-size:11px;">${escapeHtml(l.userEmail || '-')}</td>
        <td><span class="status-badge status-ATESTADO">${escapeHtml(l.action)}</span></td>
        <td style="font-size:12px;">${escapeHtml(l.details)}</td>
      </tr>
    `
      )
      .join('') || '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);">Sem eventos de auditoria.</td></tr>';
}

async function fetchAndRenderDbStatus() {
  try {
    const info = await apiFetch('/api/db-status');
    $('db-status-grid').innerHTML = [
      renderKpiCard('Status Banco', 'Conectado', 'color:var(--emerald-text);', `${info.latencyMs}ms latência`),
      renderKpiCard('Engine / Instância', 'PostgreSQL', '', info.instance),
      ...(info.tables || []).map((tb: any) =>
        renderKpiCard(`Tabela: ${tb.table_name}`, `${tb.count} itens`, 'color:var(--sky-text);')
      ),
    ].join('');
  } catch (err: any) {
    $('db-status-grid').innerHTML = `<div class="alert-error">${escapeHtml(err.message)}</div>`;
  }
}

function renderSettingsView() {
  ($('set-atestado') as HTMLSelectElement).value = state.settings.atestado_status_financial_meaning || 'PENDENTE';
  ($('set-week-start') as HTMLSelectElement).value = state.settings.week_start_day || 'monday';
  ($('set-expense-threshold') as HTMLInputElement).value = state.settings.high_expense_alert_threshold || '5000';
  ($('set-company-name') as HTMLInputElement).value = state.settings.company_name || 'Gestão Financeira Pro';

  $('settings-goals-list').innerHTML =
    state.goals
      .map(
        (g) => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border:1px solid var(--border-color);border-radius:8px;">
        <div>
          <strong style="font-size:13px;">${escapeHtml(g.title)}</strong>
          <div style="font-size:11px;color:var(--text-muted);">${g.period} (${g.periodReference}) • Alvo: ${formatCurrencyBRL(g.targetAmount)}</div>
        </div>
        <button type="button" class="btn btn-danger btn-sm del-goal-btn" data-id="${g.id}">✕</button>
      </div>
    `
      )
      .join('') || '<span style="font-size:12px;color:var(--text-muted);">Nenhuma meta cadastrada.</span>';

  $('settings-categories-list').innerHTML = state.categories
    .map(
      (c) => `
      <span class="status-badge" style="background:var(--bg-subtle);border:1px solid var(--border-color);color:var(--text-primary);">
        <span style="width:8px;height:8px;border-radius:50%;background:${escapeHtml(c.color)};display:inline-block;"></span>
        ${escapeHtml(c.name)} (${c.type})
        ${!c.isDefault ? `<button type="button" class="del-cat-btn" data-id="${c.id}" style="background:none;border:none;color:var(--rose);cursor:pointer;font-weight:700;">×</button>` : ''}
      </span>
    `
    )
    .join('');

  fetchAndRenderDbStatus();
}

// ---------------------------------------------------------------------------
// MODALS: CREATE / EDIT / DUPLICATE / PARTIAL PAYMENT
// ---------------------------------------------------------------------------
function populateCategorySelect(type: TransactionType, selectedName?: string) {
  const sel = $('tx-category') as HTMLSelectElement;
  const filtered = state.categories.filter((c) => c.type === type);
  sel.innerHTML = (filtered.length ? filtered : state.categories)
    .map(
      (c) =>
        `<option value="${escapeHtml(c.name)}" ${c.name === selectedName ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
    )
    .join('');
}

function openTransactionModal(tx?: FinancialTransaction, duplicate = false) {
  const isEdit = Boolean(tx && !duplicate);
  $('tx-modal-title').textContent = duplicate
    ? 'Duplicar Lançamento'
    : isEdit
    ? `Editar ${tx!.uniqueCode}`
    : 'Novo Lançamento Financeiro';

  ($('tx-id') as HTMLInputElement).value = isEdit ? String(tx!.id) : '';
  const type: TransactionType = tx?.type || 'receita';
  ($('tx-type') as HTMLSelectElement).value = type;
  ($('tx-date') as HTMLInputElement).value = tx?.date || TODAY_ISO;
  ($('tx-description') as HTMLInputElement).value = tx ? (duplicate ? `${tx.description} (Cópia)` : tx.description) : '';
  ($('tx-client') as HTMLInputElement).value = tx?.clientOrResponsible || '';
  populateCategorySelect(type, tx?.categoryName);
  ($('tx-amount') as HTMLInputElement).value = tx ? String(tx.amount) : '';
  const status = tx?.status || 'PAGO';
  ($('tx-status') as HTMLSelectElement).value = status;
  ($('tx-payment-date') as HTMLInputElement).value = tx?.paymentDate || (status === 'PAGO' ? TODAY_ISO : '');
  ($('tx-payment-method') as HTMLSelectElement).value = (tx?.paymentMethod as string) || 'PIX';
  ($('tx-notes') as HTMLTextAreaElement).value = tx?.notes || '';
  $('tx-partial-initial-wrap').classList.toggle('hidden', status !== 'PARCIALMENTE_PAGO' || isEdit);
  $('tx-modal').classList.remove('hidden');
}

function openPartialPaymentModal(tx: FinancialTransaction) {
  ($('partial-tx-id') as HTMLInputElement).value = String(tx.id);
  const paid = (tx.partialPayments || []).reduce((s, p) => s + Number(p.amount), 0);
  const remaining = Math.max(0, Number(tx.amount) - paid);
  $('partial-info').innerHTML = `
    <strong>${escapeHtml(tx.description)}</strong><br/>
    Total: <strong>${formatCurrencyBRL(tx.amount)}</strong> • Pago: <strong style="color:var(--emerald-text);">${formatCurrencyBRL(paid)}</strong> • Restante: <strong style="color:var(--amber-text);">${formatCurrencyBRL(remaining)}</strong>
  `;
  $('partial-history').innerHTML =
    (tx.partialPayments || [])
      .map(
        (p) =>
          `<div style="padding:6px 8px;background:var(--bg-subtle);border-radius:6px;display:flex;justify-content:space-between;"><span>${formatDateBR(p.paymentDate)} (${escapeHtml(p.paymentMethod)})</span><strong>${formatCurrencyBRL(p.amount)}</strong></div>`
      )
      .join('') || '<span style="color:var(--text-muted);">Nenhuma parcela registrada ainda.</span>';
  ($('partial-amount') as HTMLInputElement).value = remaining > 0 ? String(remaining.toFixed(2)) : '';
  ($('partial-date') as HTMLInputElement).value = TODAY_ISO;
  $('partial-modal').classList.remove('hidden');
}

// ---------------------------------------------------------------------------
// BOOTSTRAP, EVENT LISTENERS & PWA
// ---------------------------------------------------------------------------
function initSelectors() {
  const repCat = $('rep-category') as HTMLSelectElement;
  const mSel = $('monthly-month-select') as HTMLSelectElement;
  mSel.innerHTML = MONTH_NAMES.map((name, i) => `<option value="${i + 1}" ${i + 1 === state.monthlyMonth ? 'selected' : ''}>${name}</option>`).join('');

  const years = [2024, 2025, 2026, 2027];
  ['monthly-year-select', 'quarter-year-select', 'semester-year-select', 'annual-year-select'].forEach((id) => {
    $(id).innerHTML = years.map((y) => `<option value="${y}" ${y === 2026 ? 'selected' : ''}>${y}</option>`).join('');
  });

  // Mobile drawer links clone
  $('mobile-drawer-links').innerHTML = Array.from(document.querySelectorAll('#sidebar-nav .nav-item'))
    .map((btn) => `<button class="nav-item" data-view="${btn.getAttribute('data-view')}">${btn.textContent}</button>`)
    .join('');

  // Populate report categories on data load safely
  const originalLoad = loadAllData;
  void originalLoad;
  setInterval(() => {
    const existingOpts = new Set(Array.from(repCat.options).map((o) => o.value));
    for (const c of state.categories) {
      if (!existingOpts.has(c.name)) {
        const opt = document.createElement('option');
        opt.value = c.name;
        opt.textContent = c.name;
        repCat.appendChild(opt);
      }
    }
  }, 1500);
}

function initPWAAndTheme() {
  // Theme
  const savedTheme = localStorage.getItem('fin_theme');
  const isDark = savedTheme ? savedTheme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.classList.toggle('dark', isDark);
  $('theme-toggle-btn').textContent = isDark ? '☀️' : '🌙';

  $('theme-toggle-btn').addEventListener('click', () => {
    const next = !document.documentElement.classList.contains('dark');
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('fin_theme', next ? 'dark' : 'light');
    $('theme-toggle-btn').textContent = next ? '☀️' : '🌙';
  });

  // Offline status
  const syncOnline = () => $('offline-banner').classList.toggle('hidden', navigator.onLine);
  window.addEventListener('online', syncOnline);
  window.addEventListener('offline', syncOnline);
  syncOnline();

  // PWA Install
  let deferredPrompt: any = null;
  const installBtn = $('pwa-install-btn');
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
  const isIOS = /iphone|ipad|ipod/.test(navigator.userAgent.toLowerCase());

  if (!isStandalone && isIOS) {
    installBtn.classList.remove('hidden');
    installBtn.addEventListener('click', () => $('ios-modal').classList.remove('hidden'));
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (!isStandalone) installBtn.classList.remove('hidden');
  });

  installBtn.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    deferredPrompt = null;
    installBtn.classList.add('hidden');
  });

  $('close-ios-modal').addEventListener('click', () => $('ios-modal').classList.add('hidden'));
}

function attachEvents() {
  // Login events
  let recoveryMode = false;
  $('toggle-password-vis').addEventListener('click', () => {
    const pwd = $('login-password') as HTMLInputElement;
    const isPass = pwd.type === 'password';
    pwd.type = isPass ? 'text' : 'password';
    $('toggle-password-vis').textContent = isPass ? 'OCULTAR' : 'MOSTRAR';
  });

  $('toggle-recovery-btn').addEventListener('click', () => {
    recoveryMode = !recoveryMode;
    $('login-submit-btn').textContent = recoveryMode ? 'Enviar E-mail de Recuperação' : 'Entrar no Sistema';
    $('login-password').classList.toggle('hidden', recoveryMode);
    $('toggle-password-vis').classList.toggle('hidden', recoveryMode);
    $('toggle-recovery-btn').textContent = recoveryMode ? 'Voltar ao login' : 'Esqueci a senha';
  });

  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = ($('login-email') as HTMLInputElement).value.trim();
    const password = ($('login-password') as HTMLInputElement).value;
    try {
      if (recoveryMode) {
        await sendPasswordResetEmail(fbAuth, email);
        showLoginInfo('Link de recuperação enviado para seu e-mail!');
        return;
      }
      const cred = await signInWithEmailAndPassword(fbAuth, email, password);
      const token = await cred.user.getIdToken();
      const me = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json());
      setAuthenticatedUser(me.user, token);
    } catch (err: any) {
      showLoginError(err.message || 'Credenciais inválidas');
    }
  });

  $('google-login-btn').addEventListener('click', async () => {
    try {
      const cred = await signInWithPopup(fbAuth, googleProvider);
      const token = await cred.user.getIdToken();
      const me = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json());
      setAuthenticatedUser(me.user, token);
    } catch (err: any) {
      showLoginError(err.message || 'Não foi possível autenticar com Google');
    }
  });

  $('demo-admin-btn').addEventListener('click', () => loginDemo('admin'));
  $('demo-user-btn').addEventListener('click', () => loginDemo('user'));
  $('logout-btn').addEventListener('click', handleLogout);

  // Navigation clicks (Sidebar, Drawer, Bottom Bar)
  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const navBtn = target.closest('[data-view]');
    if (navBtn) {
      navigateTo(navBtn.getAttribute('data-view') as ActiveView);
    }
  });

  $('open-mobile-drawer').addEventListener('click', () => $('mobile-drawer-overlay').classList.remove('hidden'));
  $('close-mobile-drawer').addEventListener('click', () => $('mobile-drawer-overlay').classList.add('hidden'));

  // Navbar search & notifications
  $('global-search-input').addEventListener('input', (e) => {
    state.globalSearch = (e.target as HTMLInputElement).value;
    renderCurrentView();
  });

  $('notifications-btn').addEventListener('click', () => {
    $('notifications-panel').classList.toggle('hidden');
  });

  // Dashboard filters
  $('dash-period-filter').addEventListener('change', renderDashboardView);
  $('dash-status-filter').addEventListener('change', renderDashboardView);
  $('dash-see-all-btn').addEventListener('click', () => navigateTo('transactions'));

  // Transaction modal triggers
  $('new-tx-btn').addEventListener('click', () => openTransactionModal());
  $('tx-add-btn').addEventListener('click', () => openTransactionModal());
  $('close-tx-modal').addEventListener('click', () => $('tx-modal').classList.add('hidden'));
  $('cancel-tx-modal').addEventListener('click', () => $('tx-modal').classList.add('hidden'));
  $('close-partial-modal').addEventListener('click', () => $('partial-modal').classList.add('hidden'));

  $('tx-type').addEventListener('change', (e) => {
    populateCategorySelect((e.target as HTMLSelectElement).value as TransactionType);
  });

  $('tx-status').addEventListener('change', (e) => {
    const st = (e.target as HTMLSelectElement).value;
    const isEdit = Boolean(($('tx-id') as HTMLInputElement).value);
    $('tx-partial-initial-wrap').classList.toggle('hidden', st !== 'PARCIALMENTE_PAGO' || isEdit);
  });

  $('tx-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = ($('tx-id') as HTMLInputElement).value;
    const payload = {
      type: ($('tx-type') as HTMLSelectElement).value,
      date: ($('tx-date') as HTMLInputElement).value,
      description: ($('tx-description') as HTMLInputElement).value.trim(),
      clientOrResponsible: ($('tx-client') as HTMLInputElement).value.trim() || null,
      categoryName: ($('tx-category') as HTMLSelectElement).value,
      amount: parseFloat(($('tx-amount') as HTMLInputElement).value),
      status: ($('tx-status') as HTMLSelectElement).value,
      partialAmount: parseFloat(($('tx-partial-amount') as HTMLInputElement).value) || 0,
      paymentDate: ($('tx-payment-date') as HTMLInputElement).value || null,
      paymentMethod: ($('tx-payment-method') as HTMLSelectElement).value,
      notes: ($('tx-notes') as HTMLTextAreaElement).value.trim() || null,
    };

    try {
      if (id) {
        await apiFetch(`/api/transactions/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Lançamento atualizado!', 'success');
      } else {
        await apiFetch('/api/transactions', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Lançamento criado com sucesso!', 'success');
      }
      $('tx-modal').classList.add('hidden');
      await loadAllData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  });

  $('partial-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const txId = ($('partial-tx-id') as HTMLInputElement).value;
    try {
      await apiFetch(`/api/transactions/${txId}/partial-payment`, {
        method: 'POST',
        body: JSON.stringify({
          amount: parseFloat(($('partial-amount') as HTMLInputElement).value),
          paymentDate: ($('partial-date') as HTMLInputElement).value,
          paymentMethod: ($('partial-method') as HTMLSelectElement).value,
        }),
      });
      $('partial-modal').classList.add('hidden');
      showToast('Parcela registrada com sucesso!', 'success');
      await loadAllData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  });

  // Daily transactions filters & actions
  ['tx-filter-search', 'tx-filter-start', 'tx-filter-end', 'tx-filter-type', 'tx-filter-status', 'tx-sort-by'].forEach((id) => {
    $(id).addEventListener('input', renderTransactionsView);
    $(id).addEventListener('change', renderTransactionsView);
  });

  $('tx-select-all').addEventListener('change', (e) => {
    const checked = (e.target as HTMLInputElement).checked;
    const list = getFilteredDailyTransactions();
    state.selectedIds = checked ? new Set(list.map((t) => t.id)) : new Set();
    renderTransactionsView();
  });

  $('tx-export-xlsx-btn').addEventListener('click', () => {
    exportTransactionsToXLSX(getFilteredDailyTransactions(), `lancamentos_${TODAY_ISO}.xlsx`);
  });

  document.addEventListener('click', async (e) => {
    const target = e.target as HTMLElement;

    const batchBtn = target.closest('[data-batch-status]');
    if (batchBtn) {
      const status = batchBtn.getAttribute('data-batch-status')!;
      try {
        await apiFetch('/api/transactions/batch-status', {
          method: 'POST',
          body: JSON.stringify({ ids: Array.from(state.selectedIds), status }),
        });
        state.selectedIds.clear();
        showToast('Status atualizado em lote!', 'success');
        await loadAllData();
      } catch (err: any) {
        showToast(err.message, 'error');
      }
      return;
    }

    const editBtn = target.closest('.tx-edit-btn, [data-edit-tx]');
    if (editBtn) {
      const id = Number(editBtn.getAttribute('data-id') || editBtn.getAttribute('data-edit-tx'));
      const tx = state.transactions.find((t) => t.id === id);
      if (tx) openTransactionModal(tx, false);
      return;
    }

    const dupBtn = target.closest('.tx-dup-btn');
    if (dupBtn) {
      const id = Number(dupBtn.getAttribute('data-id'));
      const tx = state.transactions.find((t) => t.id === id);
      if (tx) openTransactionModal(tx, true);
      return;
    }

    const partBtn = target.closest('.tx-partial-btn');
    if (partBtn) {
      const id = Number(partBtn.getAttribute('data-id'));
      const tx = state.transactions.find((t) => t.id === id);
      if (tx) openPartialPaymentModal(tx);
      return;
    }

    const delBtn = target.closest('.tx-del-btn');
    if (delBtn) {
      const id = Number(delBtn.getAttribute('data-id'));
      const ok = await showConfirm('Excluir Lançamento', 'Tem certeza que deseja excluir este lançamento permanentemente?');
      if (!ok) return;
      try {
        await apiFetch(`/api/transactions/${id}`, { method: 'DELETE' });
        showToast('Lançamento excluído!', 'success');
        await loadAllData();
      } catch (err: any) {
        showToast(err.message, 'error');
      }
      return;
    }

    const roleBtn = target.closest('.toggle-role-btn');
    if (roleBtn) {
      const id = roleBtn.getAttribute('data-id');
      const role = roleBtn.getAttribute('data-role');
      try {
        await apiFetch(`/api/users/${id}/role`, { method: 'PUT', body: JSON.stringify({ role }) });
        showToast('Perfil de usuário atualizado!', 'success');
        await loadAllData();
      } catch (err: any) {
        showToast(err.message, 'error');
      }
      return;
    }

    const delGoalBtn = target.closest('.del-goal-btn');
    if (delGoalBtn) {
      await apiFetch(`/api/goals/${delGoalBtn.getAttribute('data-id')}`, { method: 'DELETE' });
      showToast('Meta removida!', 'success');
      await loadAllData();
      return;
    }

    const delCatBtn = target.closest('.del-cat-btn');
    if (delCatBtn) {
      await apiFetch(`/api/categories/${delCatBtn.getAttribute('data-id')}`, { method: 'DELETE' });
      showToast('Categoria removida!', 'success');
      await loadAllData();
      return;
    }

    const dlBackupBtn = target.closest('.download-backup-btn');
    if (dlBackupBtn) {
      const id = dlBackupBtn.getAttribute('data-id');
      const filename = dlBackupBtn.getAttribute('data-filename') || 'backup.json';
      const res = await fetch(`/api/backups/${id}/download`, {
        headers: state.token ? { Authorization: `Bearer ${state.token}` } : {},
      });
      if (!res.ok) {
        showToast('Erro ao baixar backup', 'error');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Download iniciado!', 'success');
    }
  });

  document.addEventListener('change', async (e) => {
    const target = e.target as HTMLElement;
    if (target.classList.contains('tx-row-check')) {
      const id = Number(target.getAttribute('data-id'));
      if ((target as HTMLInputElement).checked) state.selectedIds.add(id);
      else state.selectedIds.delete(id);
      renderTransactionsView();
    } else if (target.classList.contains('tx-quick-status')) {
      const id = Number(target.getAttribute('data-id'));
      const status = (target as HTMLSelectElement).value;
      try {
        await apiFetch(`/api/transactions/${id}`, { method: 'PUT', body: JSON.stringify({ status }) });
        showToast(`Status alterado para ${status}`, 'success');
        await loadAllData();
      } catch (err: any) {
        showToast(err.message, 'error');
      }
    } else if (target.classList.contains('import-map-sel')) {
      const field = target.getAttribute('data-field')!;
      state.importMapping[field] = (target as HTMLSelectElement).value;
      renderImportPreview();
    }
  });

  // Weekly navigation
  $('week-prev-btn').addEventListener('click', () => {
    const d = new Date(`${state.weeklyRefDate}T12:00:00`);
    d.setDate(d.getDate() - 7);
    state.weeklyRefDate = d.toISOString().split('T')[0];
    renderWeeklyView();
  });
  $('week-next-btn').addEventListener('click', () => {
    const d = new Date(`${state.weeklyRefDate}T12:00:00`);
    d.setDate(d.getDate() + 7);
    state.weeklyRefDate = d.toISOString().split('T')[0];
    renderWeeklyView();
  });
  $('week-date-picker').addEventListener('change', (e) => {
    state.weeklyRefDate = (e.target as HTMLInputElement).value || TODAY_ISO;
    renderWeeklyView();
  });

  // Monthly, Quarterly, Semiannual, Annual selectors
  $('monthly-month-select').addEventListener('change', (e) => {
    state.monthlyMonth = Number((e.target as HTMLSelectElement).value);
    renderMonthlyView();
  });
  $('monthly-year-select').addEventListener('change', (e) => {
    state.monthlyYear = Number((e.target as HTMLSelectElement).value);
    renderMonthlyView();
  });
  $('quarter-select').addEventListener('change', (e) => {
    state.quarterNum = Number((e.target as HTMLSelectElement).value);
    renderQuarterlyView();
  });
  $('quarter-year-select').addEventListener('change', (e) => {
    state.quarterYear = Number((e.target as HTMLSelectElement).value);
    renderQuarterlyView();
  });
  $('quarter-export-btn').addEventListener('click', () => {
    const startM = (state.quarterNum - 1) * 3 + 1;
    const months = [startM, startM + 1, startM + 2];
    const list = state.transactions.filter((t) => {
      const [y, m] = t.date.split('-').map(Number);
      return y === state.quarterYear && months.includes(m);
    });
    exportTransactionsToXLSX(list, `trimestre_${state.quarterNum}_${state.quarterYear}.xlsx`);
  });

  $('semester-select').addEventListener('change', (e) => {
    state.semesterNum = Number((e.target as HTMLSelectElement).value);
    renderSemiannualView();
  });
  $('semester-year-select').addEventListener('change', (e) => {
    state.semesterYear = Number((e.target as HTMLSelectElement).value);
    renderSemiannualView();
  });
  $('semester-export-btn').addEventListener('click', () => {
    const months = state.semesterNum === 1 ? [1, 2, 3, 4, 5, 6] : [7, 8, 9, 10, 11, 12];
    const list = state.transactions.filter((t) => {
      const [y, m] = t.date.split('-').map(Number);
      return y === state.semesterYear && months.includes(m);
    });
    exportTransactionsToXLSX(list, `semestre_${state.semesterNum}_${state.semesterYear}.xlsx`);
  });

  $('annual-year-select').addEventListener('change', (e) => {
    state.annualYear = Number((e.target as HTMLSelectElement).value);
    renderAnnualView();
  });
  $('annual-export-btn').addEventListener('click', () => {
    const list = state.transactions.filter((t) => t.date.startsWith(`${state.annualYear}-`));
    exportTransactionsToXLSX(list, `anual_${state.annualYear}.xlsx`);
  });

  // Reports filters & exports
  $('rep-preset').addEventListener('change', (e) => {
    const p = (e.target as HTMLSelectElement).value;
    const sEl = $('rep-start') as HTMLInputElement;
    const eEl = $('rep-end') as HTMLInputElement;
    if (p === 'today') {
      sEl.value = TODAY_ISO;
      eEl.value = TODAY_ISO;
    } else if (p === 'month') {
      sEl.value = '2026-11-01';
      eEl.value = '2026-11-30';
    } else if (p === 'week') {
      const d = getWeekBounds(TODAY_ISO, getFinConfig().weekStartDay);
      sEl.value = d[0];
      eEl.value = d[6];
    } else if (p === 'quarter') {
      sEl.value = '2026-10-01';
      eEl.value = '2026-12-31';
    } else if (p === 'semester') {
      sEl.value = '2026-07-01';
      eEl.value = '2026-12-31';
    } else if (p === 'year') {
      sEl.value = '2026-01-01';
      eEl.value = '2026-12-31';
    }
    renderReportsView();
  });

  ['rep-start', 'rep-end', 'rep-type', 'rep-status', 'rep-category'].forEach((id) => {
    $(id).addEventListener('change', renderReportsView);
  });
  $('rep-pdf-btn').addEventListener('click', () => exportReportsToPDF(getReportFilteredTransactions()));
  $('rep-xlsx-btn').addEventListener('click', () => exportTransactionsToXLSX(getReportFilteredTransactions(), `relatorio_${TODAY_ISO}.xlsx`));
  $('rep-csv-btn').addEventListener('click', () => exportReportsToCSV(getReportFilteredTransactions()));
  $('rep-print-btn').addEventListener('click', () => window.print());

  // Import Spreadsheet
  $('import-file-input').addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });
    if (!rows.length) {
      showToast('Planilha vazia', 'error');
      return;
    }
    state.importRawRows = rows;
    state.importHeaders = Object.keys(rows[0]);
    const findCol = (kws: string[]) =>
      state.importHeaders.find((h) => kws.some((k) => h.toLowerCase().includes(k))) || '';
    state.importMapping = {
      date: findCol(['data', 'date']),
      description: findCol(['desc', 'historico', 'nome']),
      amount: findCol(['valor', 'amount', 'total']),
      type: findCol(['tipo', 'type']),
      categoryName: findCol(['cat']),
      status: findCol(['status', 'sit']),
      clientOrResponsible: findCol(['client', 'resp', 'fornec']),
      paymentMethod: findCol(['pag', 'forma', 'method']),
    };
    renderImportPreview();
  });

  $('import-confirm-btn').addEventListener('click', async () => {
    const items = state.importRawRows
      .map((row) => {
        const date = normalizeDateToISO(String(row[state.importMapping.date] || '')) || TODAY_ISO;
        const description = String(row[state.importMapping.description] || '').trim();
        const amount = parseCurrencyInput(row[state.importMapping.amount]);
        const rawType = String(row[state.importMapping.type] || '').toLowerCase();
        const type: TransactionType = rawType.includes('desp') ? 'despesa' : 'receita';
        const categoryName = String(row[state.importMapping.categoryName] || (type === 'receita' ? 'Outras Receitas' : 'Outras Despesas'));
        const status = String(row[state.importMapping.status] || 'PAGO').toUpperCase();
        return {
          date,
          description,
          amount,
          type,
          categoryName,
          status: ['PAGO', 'PENDENTE', 'CANCELADO', 'ATESTADO', 'PARCIALMENTE_PAGO'].includes(status) ? status : 'PAGO',
          clientOrResponsible: String(row[state.importMapping.clientOrResponsible] || ''),
          paymentMethod: String(row[state.importMapping.paymentMethod] || 'PIX'),
        };
      })
      .filter((it) => it.description && it.amount > 0 && !isDuplicateTransaction(it, state.transactions));

    if (!items.length) {
      showToast('Nenhum registro válido ou inédito para importar', 'error');
      return;
    }

    try {
      const res = await apiFetch('/api/transactions/import', {
        method: 'POST',
        body: JSON.stringify({ items }),
      });
      const box = $('import-result-box');
      box.textContent = `✓ Importação concluída: ${res.count} lançamento(s) salvo(s) no PostgreSQL.`;
      box.classList.remove('hidden');
      showToast(`${res.count} registros importados!`, 'success');
      await loadAllData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  });

  // Backup & Restore
  $('backup-create-btn').addEventListener('click', async () => {
    try {
      await apiFetch('/api/backups', { method: 'POST' });
      showToast('Backup completo gerado com checksum SHA-256!', 'success');
      await loadAllData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  });

  $('backup-export-xlsx-btn').addEventListener('click', () => {
    exportTransactionsToXLSX(state.transactions, `backup_completo_${TODAY_ISO}.xlsx`);
  });

  $('restore-file-input').addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) state.restoreJsonContent = await file.text();
  });

  $('restore-submit-btn').addEventListener('click', async () => {
    const word = ($('restore-confirm-word') as HTMLInputElement).value.trim();
    if (word !== 'RESTAURAR') {
      showToast('Digite RESTAURAR para confirmar a restauração', 'error');
      return;
    }
    if (!state.restoreJsonContent) {
      showToast('Selecione um arquivo de backup .json primeiro', 'error');
      return;
    }
    try {
      const res = await apiFetch('/api/backups/restore', {
        method: 'POST',
        body: JSON.stringify({ rawJson: state.restoreJsonContent }),
      });
      showToast(`Banco restaurado com ${res.restoredCount} registros!`, 'success');
      ($('restore-confirm-word') as HTMLInputElement).value = '';
      await loadAllData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  });

  // Settings, Goals, Categories & DB Test
  $('settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          atestado_status_financial_meaning: ($('set-atestado') as HTMLSelectElement).value,
          week_start_day: ($('set-week-start') as HTMLSelectElement).value,
          high_expense_alert_threshold: ($('set-expense-threshold') as HTMLInputElement).value,
          company_name: ($('set-company-name') as HTMLInputElement).value.trim(),
        }),
      });
      showToast('Configurações salvas!', 'success');
      await loadAllData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  });

  $('reseed-demo-btn').addEventListener('click', async () => {
    const ok = await showConfirm('Recarregar Exemplo', 'Deseja recarregar os dados demonstrativos de exemplo no banco?');
    if (!ok) return;
    await apiFetch('/api/seed-demo?force=true', { method: 'POST' });
    showToast('Dados de exemplo recarregados!', 'success');
    await loadAllData();
  });

  $('test-db-btn').addEventListener('click', fetchAndRenderDbStatus);

  $('goal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const period = ($('goal-period') as HTMLSelectElement).value;
    try {
      await apiFetch('/api/goals', {
        method: 'POST',
        body: JSON.stringify({
          title: ($('goal-title') as HTMLInputElement).value.trim(),
          targetAmount: parseFloat(($('goal-target') as HTMLInputElement).value),
          period,
          periodReference: period === 'mensal' ? '2026-11' : '2026',
          type: 'receita',
        }),
      });
      ($('goal-title') as HTMLInputElement).value = '';
      ($('goal-target') as HTMLInputElement).value = '';
      showToast('Meta adicionada!', 'success');
      await loadAllData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  });

  $('category-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: ($('cat-name') as HTMLInputElement).value.trim(),
          type: ($('cat-type') as HTMLSelectElement).value,
          color: ($('cat-color') as HTMLInputElement).value,
          icon: 'Tag',
        }),
      });
      ($('cat-name') as HTMLInputElement).value = '';
      showToast('Categoria criada!', 'success');
      await loadAllData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  });
}

// ---------------------------------------------------------------------------
// BOOTSTRAP APP
// ---------------------------------------------------------------------------
function bootstrap() {
  initSelectors();
  initPWAAndTheme();
  attachEvents();

  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1' || params.get('demo') === '1') {
    loginDemo('admin');
    return;
  }

  if (state.token === 'guest_demo_token' || state.token === 'demo_user_token') {
    apiFetch('/api/auth/me')
      .then((res) => setAuthenticatedUser(res.user, state.token!))
      .catch(() => {
        sessionStorage.removeItem('fin_token');
        state.token = null;
      });
    return;
  }

  onAuthStateChanged(fbAuth, async (fbUser) => {
    if (fbUser && !state.user) {
      try {
        const token = await fbUser.getIdToken();
        const me = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json());
        if (me.user) setAuthenticatedUser(me.user, token);
      } catch {
        // Stay on login screen
      }
    }
  });
}

bootstrap();
