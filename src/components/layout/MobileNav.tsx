import React from 'react';
import { ActiveView } from '../../types/index.ts';
import {
  LayoutDashboard,
  Table,
  CalendarDays,
  FileSpreadsheet,
  Settings,
  X,
  TrendingUp,
} from 'lucide-react';

interface MobileNavProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  activeView,
  onSelectView,
  isOpen,
  onClose,
}) => {
  const allViews: Array<{ id: ActiveView; label: string }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'transactions', label: 'Lançamentos (Diário)' },
    { id: 'weekly', label: 'Controle Semanal' },
    { id: 'monthly', label: 'Controle Mensal' },
    { id: 'quarterly', label: 'Trimestral' },
    { id: 'semiannual', label: 'Semestral' },
    { id: 'annual', label: 'Anual' },
    { id: 'reports', label: 'Relatórios' },
    { id: 'import', label: 'Importar Planilha' },
    { id: 'backup', label: 'Backup & Restauração' },
    { id: 'users', label: 'Usuários' },
    { id: 'settings', label: 'Configurações' },
  ];

  return (
    <>
      {/* Mobile Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={onClose} />
          <div className="relative w-72 max-w-[85%] bg-[#0b1329] text-slate-200 h-full p-4 flex flex-col justify-between z-10 shadow-2xl">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-4">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-emerald-600 text-white">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                  <span className="font-bold text-white text-sm">Financeiro Pro</span>
                </div>
                <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-1">
                {allViews.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      onSelectView(item.id);
                      onClose();
                    }}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition ${
                      activeView === item.id
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="text-center text-[11px] text-slate-500 py-2 border-t border-slate-800">
              Controle Financeiro Profissional
            </div>
          </div>
        </div>
      )}

      {/* Bottom Navigation Bar for Mobile */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-around py-2 px-1">
        <button
          onClick={() => onSelectView('dashboard')}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${
            activeView === 'dashboard'
              ? 'text-emerald-600 dark:text-emerald-400 font-bold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span>Dashboard</span>
        </button>
        <button
          onClick={() => onSelectView('transactions')}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${
            activeView === 'transactions'
              ? 'text-emerald-600 dark:text-emerald-400 font-bold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Table className="w-5 h-5" />
          <span>Lançamentos</span>
        </button>
        <button
          onClick={() => onSelectView('weekly')}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${
            activeView === 'weekly'
              ? 'text-emerald-600 dark:text-emerald-400 font-bold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <CalendarDays className="w-5 h-5" />
          <span>Semanal</span>
        </button>
        <button
          onClick={() => onSelectView('reports')}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${
            activeView === 'reports'
              ? 'text-emerald-600 dark:text-emerald-400 font-bold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <FileSpreadsheet className="w-5 h-5" />
          <span>Relatórios</span>
        </button>
        <button
          onClick={() => onSelectView('settings')}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${
            activeView === 'settings'
              ? 'text-emerald-600 dark:text-emerald-400 font-bold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Settings className="w-5 h-5" />
          <span>Ajustes</span>
        </button>
      </div>
    </>
  );
};
