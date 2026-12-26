import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { useAuthStore } from '@/stores/authStore';
import { useFinanceStore } from '@/stores/financeStore';
import { useUIStore } from '@/stores/uiStore';
import { AppShell } from '@/components/layout/AppShell';
import {
  ForgotPasswordPage,
  LoginPage,
  PinSetupPage,
  PinUnlockScreen,
  RegisterPage,
  ResetPasswordPage,
  SplashScreen,
} from '@/features/auth/AuthScreens';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { TransactionsPage } from '@/features/transactions/TransactionsPage';
import { TransactionFormPage } from '@/features/transactions/TransactionFormPage';
import { WalletsPage } from '@/features/wallets/WalletsPage';
import { CreditCardsPage } from '@/features/credit-cards/CreditCardsPage';
import { LoansPage } from '@/features/loans/LoansPage';
import { BudgetsPage } from '@/features/budgets/BudgetsPage';
import { SavingsGoalsPage } from '@/features/savings/SavingsGoalsPage';
import { RemindersPage } from '@/features/reminders/RemindersPage';
import { NotificationsPage } from '@/features/reminders/NotificationsPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import {
  BackupRestorePage,
  MoreMenuPage,
  SettingsPage,
  SyncStatusPage,
} from '@/features/settings/SettingsPages';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

function AppContent() {
  const theme = useUIStore((s) => s.theme);
  const initialized = useAuthStore((s) => s.initialized);
  const mode = useAuthStore((s) => s.mode);
  const userId = useAuthStore((s) => s.userId);
  const isLocked = useAuthStore((s) => s.isLocked);
  const initAuth = useAuthStore((s) => s.init);
  const touchActivity = useAuthStore((s) => s.touchActivity);
  const checkAutoLock = useAuthStore((s) => s.checkAutoLock);

  const hydrated = useFinanceStore((s) => s.hydrated);
  const hydrate = useFinanceStore((s) => s.hydrate);
  const syncNow = useFinanceStore((s) => s.syncNow);

  useEffect(() => {
    void initAuth();
  }, [initAuth]);

  useEffect(() => {
    if (initialized && mode !== 'unauthenticated') {
      void hydrate(userId);
    }
  }, [initialized, mode, userId, hydrate]);

  // Activity listener for auto-lock
  useEffect(() => {
    const onActivity = () => touchActivity();
    window.addEventListener('pointerdown', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity, { passive: true });
    const interval = window.setInterval(() => checkAutoLock(), 15_000);
    return () => {
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
      window.clearInterval(interval);
    };
  }, [touchActivity, checkAutoLock]);

  // Auto-sync when connectivity returns
  useEffect(() => {
    const onOnline = () => {
      void syncNow();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [syncNow]);

  if (!initialized || (mode !== 'unauthenticated' && !hydrated)) {
    return <SplashScreen />;
  }

  return (
    <BrowserRouter>
      <Toaster
        position="bottom-right"
        theme={theme}
        toastOptions={{
          style: {
            background: 'var(--bg-surface)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-color)',
          },
        }}
      />

      {mode === 'unauthenticated' ? (
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      ) : isLocked ? (
        <PinUnlockScreen />
      ) : (
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/pin-setup" element={<PinSetupPage />} />
          <Route
            path="/*"
            element={
              <AppShell>
                <Routes>
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/transactions" element={<TransactionsPage />} />
                  <Route path="/transactions/new" element={<TransactionFormPage />} />
                  <Route path="/transactions/:id/edit" element={<TransactionFormPage />} />
                  <Route path="/wallets" element={<WalletsPage />} />
                  <Route path="/credit-cards" element={<CreditCardsPage />} />
                  <Route path="/loans" element={<LoansPage />} />
                  <Route path="/budgets" element={<BudgetsPage />} />
                  <Route path="/savings" element={<SavingsGoalsPage />} />
                  <Route path="/reminders" element={<RemindersPage />} />
                  <Route path="/notifications" element={<NotificationsPage />} />
                  <Route path="/reports" element={<ReportsPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/backup" element={<BackupRestorePage />} />
                  <Route path="/sync" element={<SyncStatusPage />} />
                  <Route path="/more" element={<MoreMenuPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </AppShell>
            }
          />
        </Routes>
      )}
    </BrowserRouter>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppContent />
    </QueryClientProvider>
  );
}
