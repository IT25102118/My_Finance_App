import React from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Clock,
  CreditCard,
  HandCoins,
  Home,
  LayoutDashboard,
  Lock,
  Menu,
  Moon,
  PiggyBank,
  Plus,
  Repeat,
  Settings,
  Sun,
  Target,
  Wallet,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useUIStore } from '@/stores/uiStore';
import { useFinanceStore } from '@/stores/financeStore';
import { useAuthStore } from '@/stores/authStore';
import { SyncBadge } from '@/components/shared/SyncBadge';
import { PwaUpdateBanner } from '@/components/shared/PwaUpdateBanner';
import { isSupabaseConfigured } from '@/lib/supabase';
import { cn } from '@/utils/cn';

const SIDEBAR_ITEMS = [
  { to: '/', labelKey: 'nav.dashboard', icon: LayoutDashboard, end: true },
  { to: '/transactions', labelKey: 'nav.transactions', icon: Repeat },
  { to: '/wallets', labelKey: 'nav.wallets', icon: Wallet },
  { to: '/credit-cards', labelKey: 'nav.creditCards', icon: CreditCard },
  { to: '/loans', labelKey: 'nav.loans', icon: HandCoins },
  { to: '/budgets', labelKey: 'nav.budgets', icon: PiggyBank },
  { to: '/savings', labelKey: 'nav.savings', icon: Target },
  { to: '/reminders', labelKey: 'nav.reminders', icon: Clock },
  { to: '/reports', labelKey: 'nav.reports', icon: BarChart3 },
  { to: '/settings', labelKey: 'nav.settings', icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const location = useLocation();
  const theme = useUIStore((s) => s.theme);
  const language = useUIStore((s) => s.language);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const toggleLanguage = useUIStore((s) => s.toggleLanguage);
  const hasPin = useAuthStore((s) => s.hasPin);
  const lockApp = useAuthStore((s) => s.lockApp);
  const notifications = useFinanceStore((s) => s.dataset.notifications);
  const unreadCount = notifications.filter((n) => !n.isRead && !n.deletedAt).length;

  const activeNav = SIDEBAR_ITEMS.find((i) =>
    i.end ? location.pathname === i.to : location.pathname.startsWith(i.to),
  );
  const headerTitle = location.pathname === '/transactions/new'
    ? t('transactions.addTitle')
    : activeNav
      ? t(activeNav.labelKey)
      : t('app.name');

  return (
    <div className="min-h-dvh flex bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-border bg-surface">
        <Link to="/" className="flex items-center gap-3 px-5 h-16 border-b border-border shrink-0">
          <img src="/icons/icon.svg" alt="" className="h-9 w-9 rounded-xl" />
          <div>
            <p className="text-sm font-bold leading-tight text-foreground">{t('app.name')}</p>
            <p className="text-[11px] text-muted-foreground leading-tight">LKR • Asia/Colombo</p>
          </div>
        </Link>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
          {SIDEBAR_ITEMS.map(({ to, labelKey, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 min-h-[44px] px-3 rounded-xl text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary/15 text-primary border border-primary/25'
                    : 'text-muted-foreground hover:bg-card hover:text-foreground border border-transparent',
                )
              }
            >
              <Icon size={18} aria-hidden="true" />
              <span className="truncate">{t(labelKey)}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-border">
          <Link
            to="/transactions/new"
            className="flex items-center justify-center gap-2 min-h-[44px] w-full rounded-xl bg-primary-button text-white text-sm font-semibold hover:bg-primary/90 transition-colors"
          >
            <Plus size={18} />
            <span>{t('transactions.addTitle')}</span>
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Navigation Bar */}
        <header className="no-print sticky top-0 z-30 h-16 bg-surface/95 backdrop-blur border-b border-border flex items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link to="/" className="lg:hidden shrink-0" aria-label={t('app.name')}>
              <img src="/icons/icon.svg" alt="" className="h-8 w-8 rounded-lg" />
            </Link>
            <h1 className="text-base sm:text-lg font-semibold truncate">{headerTitle}</h1>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <div className="hidden sm:flex">
              <SyncBadge />
            </div>
            <div className="flex sm:hidden">
              <SyncBadge compact />
            </div>

            <button
              type="button"
              onClick={toggleLanguage}
              className="min-h-[40px] px-2.5 rounded-lg border border-border bg-card text-xs font-semibold text-foreground hover:border-primary/50 transition-colors"
              aria-label="Toggle language"
            >
              {language === 'en' ? 'සිං' : 'EN'}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-border bg-card text-foreground hover:border-primary/50 transition-colors"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            <Link
              to="/notifications"
              className="relative min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-border bg-card text-foreground hover:border-primary/50 transition-colors"
              aria-label={t('nav.notifications')}
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-expense text-[10px] font-bold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>

            {hasPin && (
              <button
                type="button"
                onClick={lockApp}
                className="hidden sm:inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-border bg-card text-foreground hover:border-primary/50 transition-colors"
                aria-label={t('auth.lockNow')}
                title={t('auth.lockNow')}
              >
                <Lock size={17} />
              </button>
            )}
          </div>
        </header>

        {/* Honest offline/local-mode notice when Supabase isn't configured */}
        {!isSupabaseConfigured && (
          <div className="no-print bg-primary/10 border-b border-primary/20 px-4 py-1.5 text-[11px] text-foreground flex items-center justify-between gap-2">
            <span className="truncate">
              <strong>{t('sync.localMode')}:</strong> {t('sync.localModeDesc')}
            </span>
            <Link to="/sync" className="text-primary font-semibold whitespace-nowrap hover:underline">
              {t('nav.sync')}
            </Link>
          </div>
        )}

        {/* Page Container */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 mb-nav-safe lg:mb-6">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur border-t border-border shadow-nav pb-safe"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5 items-end h-16 px-1 max-w-md mx-auto">
          <MobileNavItem to="/" end icon={Home} label={t('nav.home')} />
          <MobileNavItem to="/transactions" icon={Repeat} label={t('nav.history')} />

          {/* Prominent Center Circular Emerald Add Button */}
          <div className="flex justify-center -mt-6">
            <Link
              to="/transactions/new"
              aria-label={t('transactions.addTitle')}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-button text-white shadow-lg ring-4 ring-background hover:bg-primary transition-transform active:scale-95"
            >
              <Plus size={28} strokeWidth={2.5} />
            </Link>
          </div>

          <MobileNavItem to="/reports" icon={BarChart3} label={t('nav.reports')} />
          <MobileNavItem to="/more" icon={Menu} label={t('nav.more')} />
        </div>
      </nav>

      <PwaUpdateBanner />
    </div>
  );
}

function MobileNavItem({
  to,
  icon: Icon,
  label,
  end,
}: {
  to: string;
  icon: React.ComponentType<{ size?: number }>;
  label: string;
  end?: boolean;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[10px] font-medium transition-colors',
          isActive ? 'text-primary' : 'text-muted-foreground',
        )
      }
    >
      <Icon size={20} />
      <span className="truncate max-w-[64px]">{label}</span>
    </NavLink>
  );
}
