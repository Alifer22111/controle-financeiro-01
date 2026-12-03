import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useFinance } from '../../context/FinanceContext.tsx';
import { PWAInstallButton } from '../common/PWAInstallButton.tsx';
import {
  Plus,
  RefreshCw,
  Search,
  Sun,
  Moon,
  LogOut,
  User,
  Shield,
  ChevronDown,
  Menu,
  CheckCircle,
} from 'lucide-react';

interface NavbarProps {
  onOpenNewTransaction: () => void;
  onToggleMobileMenu: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenNewTransaction,
  onToggleMobileMenu,
  darkMode,
  onToggleDarkMode,
}) => {
  const { user, logout, isAdmin } = useAuth();
  const {
    refreshing,
    reloadAll,
    searchQuery,
    setSearchQuery,
    dateFilter,
    setDateFilter,
    settings,
  } = useFinance();
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  // Period Preset changer
  const handlePresetChange = (preset: string) => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');

    if (preset === 'today') {
      setDateFilter({
        startDate: `${y}-${m}-${d}`,
        endDate: `${y}-${m}-${d}`,
        periodPreset: 'today',
      });
    } else if (preset === 'this_week') {
      // Find Monday
      const day = now.getDay();
      const diff = now.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(now.setDate(diff));
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      setDateFilter({
        startDate: monday.toISOString().split('T')[0],
        endDate: sunday.toISOString().split('T')[0],
        periodPreset: 'this_week',
      });
    } else if (preset === 'this_month') {
      setDateFilter({
        startDate: `${y}-${m}-01`,
        endDate: `${y}-${m}-31`,
        periodPreset: 'this_month',
      });
    } else if (preset === 'this_year') {
      setDateFilter({
        startDate: `${y}-01-01`,
        endDate: `${y}-12-31`,
        periodPreset: 'this_year',
      });
    } else if (preset === 'all') {
      setDateFilter({
        startDate: '',
        endDate: '',
        periodPreset: 'all',
      });
    }
  };

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between h-16 px-4 md:px-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 transition-colors">
      {/* Left: Mobile hamburger & Search */}
      <div className="flex items-center gap-3 flex-1 max-w-xl">
        <button
          onClick={onToggleMobileMenu}
          className="lg:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Menu de navegação"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Search */}
        <div className="relative w-full max-w-md hidden sm:block">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pesquisar lançamentos, clientes, códigos..."
            className="w-full pl-9 pr-4 py-1.5 text-xs rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-transparent focus:border-slate-300 dark:focus:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden transition"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {/* Center/Right: Period Quick Selector */}
      <div className="hidden xl:flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-medium">
        <button
          onClick={() => handlePresetChange('this_month')}
          className={`px-3 py-1 rounded-lg transition ${
            dateFilter.periodPreset === 'this_month'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Este Mês
        </button>
        <button
          onClick={() => handlePresetChange('this_week')}
          className={`px-3 py-1 rounded-lg transition ${
            dateFilter.periodPreset === 'this_week'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Esta Semana
        </button>
        <button
          onClick={() => handlePresetChange('this_year')}
          className={`px-3 py-1 rounded-lg transition ${
            dateFilter.periodPreset === 'this_year'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Ano 2026
        </button>
        <button
          onClick={() => handlePresetChange('all')}
          className={`px-3 py-1 rounded-lg transition ${
            dateFilter.periodPreset === 'all'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Todos
        </button>
      </div>

      {/* Right Actions */}
      <div className="flex items-center gap-2">
        {/* PWA Install */}
        <PWAInstallButton />

        {/* Reload / Refresh */}
        <button
          onClick={reloadAll}
          title="Recarregar dados do banco"
          disabled={refreshing}
          className="p-2 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-emerald-500' : ''}`} />
        </button>

        {/* Dark Mode */}
        <button
          onClick={onToggleDarkMode}
          title={darkMode ? 'Mudar para Modo Claro' : 'Mudar para Modo Escuro'}
          className="p-2 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Primary Action Button: Novo Lançamento */}
        <button
          onClick={onOpenNewTransaction}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm hover:shadow transition"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Novo Lançamento</span>
        </button>

        {/* User Dropdown */}
        <div className="relative">
          <button
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <div className="w-8 h-8 rounded-full bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center font-bold text-xs ring-2 ring-slate-200 dark:ring-slate-700 overflow-hidden">
              {user?.photoUrl ? (
                <img src={user.photoUrl} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                user?.displayName?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || 'U'
              )}
            </div>
            <div className="hidden md:block text-left text-xs">
              <div className="font-semibold text-slate-900 dark:text-white leading-tight">
                {user?.displayName || user?.email?.split('@')[0]}
              </div>
              <div className="text-[10px] text-slate-400 capitalize">
                {isAdmin ? 'Administrador' : 'Usuário'}
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden md:block" />
          </button>

          {userMenuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setUserMenuOpen(false)} />
              <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl py-2 z-50 text-xs">
                <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800">
                  <p className="font-bold text-slate-900 dark:text-white truncate">
                    {user?.displayName || 'Usuário'}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">{user?.email}</p>
                  <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-700 dark:text-slate-300">
                    <Shield className="w-3 h-3 text-emerald-500" />
                    <span>{isAdmin ? 'Perfil: Administrador' : 'Perfil: Usuário'}</span>
                  </div>
                </div>

                <div className="px-2 py-1">
                  <div className="px-2 py-1.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    {settings.company_name}
                  </div>
                </div>

                <div className="border-t border-slate-100 dark:border-slate-800 px-1 pt-1">
                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition font-semibold"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Encerrar Sessão</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
