import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { FinanceProvider } from './context/FinanceContext.tsx';
import { ActiveView, FinancialTransaction } from './types/index.ts';
import { Navbar } from './components/layout/Navbar.tsx';
import { Sidebar } from './components/layout/Sidebar.tsx';
import { MobileNav } from './components/layout/MobileNav.tsx';
import { LoginView } from './components/auth/LoginView.tsx';
import { DashboardView } from './components/views/DashboardView.tsx';
import { DailyTransactionsView } from './components/views/DailyTransactionsView.tsx';
import { WeeklyControlView } from './components/views/WeeklyControlView.tsx';
import { MonthlyControlView } from './components/views/MonthlyControlView.tsx';
import { QuarterlyControlView } from './components/views/QuarterlyControlView.tsx';
import { SemiannualControlView } from './components/views/SemiannualControlView.tsx';
import { AnnualControlView } from './components/views/AnnualControlView.tsx';
import { ReportsView } from './components/views/ReportsView.tsx';
import { SpreadsheetImportView } from './components/views/SpreadsheetImportView.tsx';
import { BackupView } from './components/views/BackupView.tsx';
import { UsersView } from './components/views/UsersView.tsx';
import { SettingsView } from './components/views/SettingsView.tsx';
import { TransactionModal } from './components/modals/TransactionModal.tsx';
import { PartialPaymentModal } from './components/modals/PartialPaymentModal.tsx';

function MainApp() {
  const { user, loading, loginDemo } = useAuth();
  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Dark Mode State
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('fin_theme');
    if (saved) return saved === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('fin_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('fin_theme', 'light');
    }
  }, [darkMode]);

  // Support for ?autostart=1 or ?demo=1 query params as instructed in Ultra Mode
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if ((params.get('autostart') === '1' || params.get('demo') === '1') && !user) {
      loginDemo('admin');
    }
  }, [user, loginDemo]);

  // Modals state
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [selectedTx, setSelectedTx] = useState<FinancialTransaction | null>(null);
  const [isDuplicate, setIsDuplicate] = useState(false);

  const [partialModalOpen, setPartialModalOpen] = useState(false);
  const [txForPartial, setTxForPartial] = useState<FinancialTransaction | null>(null);

  const handleOpenNewTransaction = () => {
    setSelectedTx(null);
    setIsDuplicate(false);
    setTxModalOpen(true);
  };

  const handleEditTransaction = (tx: FinancialTransaction) => {
    setSelectedTx(tx);
    setIsDuplicate(false);
    setTxModalOpen(true);
  };

  const handleDuplicateTransaction = (tx: FinancialTransaction) => {
    setSelectedTx(tx);
    setIsDuplicate(true);
    setTxModalOpen(true);
  };

  const handleOpenPartialPayment = (tx: FinancialTransaction) => {
    setTxForPartial(tx);
    setPartialModalOpen(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0b1329] text-white">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-semibold tracking-wider uppercase text-slate-400">
            Carregando Sistema Financeiro...
          </span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  return (
    <FinanceProvider>
      <div className="min-h-screen flex bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
        {/* Desktop Sidebar */}
        <Sidebar activeView={activeView} onSelectView={setActiveView} />

        {/* Mobile Navigation Drawer & Bottom Bar */}
        <MobileNav
          activeView={activeView}
          onSelectView={setActiveView}
          isOpen={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
        />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 pb-16 lg:pb-0">
          <Navbar
            onOpenNewTransaction={handleOpenNewTransaction}
            onToggleMobileMenu={() => setMobileMenuOpen(!mobileMenuOpen)}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode(!darkMode)}
          />

          <main className="flex-1 p-4 md:p-6 overflow-y-auto max-w-7xl w-full mx-auto">
            {activeView === 'dashboard' && (
              <DashboardView
                onNavigateToTransactions={() => setActiveView('transactions')}
                onOpenNewTransaction={handleOpenNewTransaction}
              />
            )}
            {activeView === 'transactions' && (
              <DailyTransactionsView
                onOpenNewTransaction={handleOpenNewTransaction}
                onEditTransaction={handleEditTransaction}
                onDuplicateTransaction={handleDuplicateTransaction}
                onOpenPartialPayment={handleOpenPartialPayment}
              />
            )}
            {activeView === 'weekly' && (
              <WeeklyControlView
                onOpenNewTransaction={handleOpenNewTransaction}
                onEditTransaction={handleEditTransaction}
              />
            )}
            {activeView === 'monthly' && <MonthlyControlView />}
            {activeView === 'quarterly' && <QuarterlyControlView />}
            {activeView === 'semiannual' && <SemiannualControlView />}
            {activeView === 'annual' && <AnnualControlView />}
            {activeView === 'reports' && <ReportsView />}
            {activeView === 'import' && <SpreadsheetImportView />}
            {activeView === 'backup' && <BackupView />}
            {activeView === 'users' && <UsersView />}
            {activeView === 'settings' && <SettingsView />}
          </main>
        </div>

        {/* Modals */}
        <TransactionModal
          isOpen={txModalOpen}
          onClose={() => setTxModalOpen(false)}
          initialData={selectedTx}
          isDuplicate={isDuplicate}
        />

        <PartialPaymentModal
          isOpen={partialModalOpen}
          onClose={() => setPartialModalOpen(false)}
          transaction={txForPartial}
        />
      </div>
    </FinanceProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
