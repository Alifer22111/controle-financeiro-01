import React from 'react';
import { ActiveView } from '../../types/index.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useFinance } from '../../context/FinanceContext.tsx';
import {
  LayoutDashboard,
  Table,
  CalendarDays,
  Calendar,
  Layers,
  PieChart,
  BarChart3,
  FileSpreadsheet,
  UploadCloud,
  Database,
  Users,
  Settings,
  Shield,
  TrendingUp,
  CreditCard,
} from 'lucide-react';

interface SidebarProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeView, onSelectView }) => {
  const { user, isAdmin } = useAuth();
  const { settings, transactions } = useFinance();

  const navItems: Array<{
    id: ActiveView;
    label: string;
    icon: React.ElementType;
    badge?: string | number;
    adminOnly?: boolean;
    group?: string;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'VISÃO GERAL' },
    { id: 'transactions', label: 'Lançamentos (Diário)', icon: Table, badge: transactions.length, group: 'GESTÃO FINANCEIRA' },
    { id: 'weekly', label: 'Controle Semanal', icon: CalendarDays, group: 'GESTÃO FINANCEIRA' },
    { id: 'monthly', label: 'Controle Mensal', icon: Calendar, group: 'GESTÃO FINANCEIRA' },
    { id: 'quarterly', label: 'Trimestral', icon: Layers, group: 'PERÍODOS CONSOLIDADOS' },
    { id: 'semiannual', label: 'Semestral', icon: PieChart, group: 'PERÍODOS CONSOLIDADOS' },
    { id: 'annual', label: 'Controle Anual', icon: BarChart3, group: 'PERÍODOS CONSOLIDADOS' },
    { id: 'reports', label: 'Relatórios & Exportação', icon: FileSpreadsheet, group: 'FERRAMENTAS' },
    { id: 'import', label: 'Importar Planilha', icon: UploadCloud, group: 'FERRAMENTAS' },
    { id: 'backup', label: 'Backup & Restauração', icon: Database, group: 'SISTEMA & SEGURANÇA' },
    { id: 'users', label: 'Usuários & Auditoria', icon: Users, group: 'SISTEMA & SEGURANÇA' },
    { id: 'settings', label: 'Configurações', icon: Settings, group: 'SISTEMA & SEGURANÇA' },
  ];

  let currentGroup = '';

  return (
    <aside className="hidden lg:flex flex-col w-64 shrink-0 bg-[#0b1329] text-slate-300 border-r border-slate-800 select-none">
      {/* Brand Header */}
      <div className="flex items-center gap-3 h-16 px-5 border-b border-slate-800/80">
        <div className="p-2 rounded-xl bg-gradient-to-tr from-emerald-600 to-sky-500 text-white shadow-sm">
          <TrendingUp className="w-5 h-5" />
        </div>
        <div className="leading-tight truncate">
          <h1 className="font-bold text-sm text-white tracking-wide truncate">
            {settings.company_name || 'Financeiro Pro'}
          </h1>
          <span className="text-[10px] text-emerald-400 font-medium tracking-wider uppercase">
            Gestão Contábil
          </span>
        </div>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const showGroup = item.group && item.group !== currentGroup;
          if (showGroup) {
            currentGroup = item.group!;
          }

          const isActive = activeView === item.id;
          const Icon = item.icon;

          return (
            <React.Fragment key={item.id}>
              {showGroup && (
                <div className="pt-3 pb-1 px-3 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  {item.group}
                </div>
              )}
              <button
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-xs'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon
                    className={`w-4 h-4 transition-colors ${
                      isActive ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </div>
                {item.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      isActive
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            </React.Fragment>
          );
        })}
      </nav>

      {/* User Card at bottom */}
      <div className="p-3 border-t border-slate-800/80 bg-slate-950/40">
        <div className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-900/80 border border-slate-800">
          <div className="w-8 h-8 rounded-full bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-bold text-xs shrink-0">
            {user?.displayName?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || 'A'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-white truncate">
              {user?.displayName || user?.email?.split('@')[0]}
            </p>
            <p className="text-[10px] text-slate-400 flex items-center gap-1 truncate">
              <Shield className="w-2.5 h-2.5 text-emerald-400" />
              <span>{isAdmin ? 'Administrador' : 'Usuário Padrão'}</span>
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
};
