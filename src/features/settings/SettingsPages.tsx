import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  Clock,
  CloudOff,
  CreditCard,
  DatabaseBackup,
  Download,
  Globe,
  HandCoins,
  KeyRound,
  LogOut,
  Moon,
  PiggyBank,
  RefreshCw,
  Settings as SettingsIcon,
  ShieldCheck,
  Smartphone,
  Sun,
  Target,
  Upload,
  Wallet,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useUIStore } from '@/stores/uiStore';
import { useAuthStore } from '@/stores/authStore';
import { useFinanceStore } from '@/stores/financeStore';
import { isSupabaseConfigured } from '@/lib/supabase';
import { createEncryptedBackup, parseAndVerifyEncryptedBackup } from '@/services/backupService';
import type { BackupPayload } from '@/types/finance';
import { Badge, Button, Card, ConfirmDialog, Input, Label, Select } from '@/components/ui/primitives';

export function SettingsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const theme = useUIStore((s) => s.theme);
  const language = useUIStore((s) => s.language);
  const setTheme = useUIStore((s) => s.setTheme);
  const setLanguage = useUIStore((s) => s.setLanguage);

  const mode = useAuthStore((s) => s.mode);
  const email = useAuthStore((s) => s.email);
  const displayName = useAuthStore((s) => s.displayName);
  const hasPin = useAuthStore((s) => s.hasPin);
  const autoLockMinutes = useAuthStore((s) => s.autoLockMinutes);
  const setAutoLockMinutes = useAuthStore((s) => s.setAutoLockMinutes);
  const signOut = useAuthStore((s) => s.signOut);

  return (
    <div className="space-y-4 max-w-2xl">
      <h1 className="text-xl font-bold">{t('settings.title')}</h1>

      {/* Profile */}
      <Card className="p-5 flex items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-sm">{displayName}</p>
          <p className="text-xs text-muted-foreground">
            {email ?? t('sync.localMode')} • {mode}
          </p>
        </div>
        {isSupabaseConfigured && mode === 'authenticated' ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              await signOut();
              navigate('/login');
            }}
          >
            <LogOut size={15} />
            {t('auth.logout')}
          </Button>
        ) : (
          <Link to="/login">
            <Button variant="secondary" size="sm">{t('auth.login')}</Button>
          </Link>
        )}
      </Card>

      {/* Appearance & Language */}
      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-semibold">{t('settings.appearance')}</h2>
        <div className="grid grid-cols-2 gap-2">
          <Button variant={theme === 'dark' ? 'primary' : 'secondary'} onClick={() => setTheme('dark')}>
            <Moon size={16} />
            {t('settings.darkTheme')}
          </Button>
          <Button variant={theme === 'light' ? 'primary' : 'secondary'} onClick={() => setTheme('light')}>
            <Sun size={16} />
            {t('settings.lightTheme')}
          </Button>
        </div>

        <h2 className="text-sm font-semibold pt-2">{t('settings.language')}</h2>
        <div className="grid grid-cols-2 gap-2">
          <Button variant={language === 'en' ? 'primary' : 'secondary'} onClick={() => setLanguage('en')}>
            <Globe size={16} />
            {t('settings.english')}
          </Button>
          <Button variant={language === 'si' ? 'primary' : 'secondary'} onClick={() => setLanguage('si')}>
            <Globe size={16} />
            {t('settings.sinhala')}
          </Button>
        </div>
      </Card>

      {/* Security & PIN */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-primary" />
            <h2 className="text-sm font-semibold">{t('settings.security')}</h2>
          </div>
          <Badge tone={hasPin ? 'income' : 'neutral'}>{hasPin ? 'PIN Active' : 'No PIN'}</Badge>
        </div>
        <div className="flex flex-wrap gap-2 items-end">
          <Link to="/pin-setup">
            <Button variant="secondary" size="sm">
              <KeyRound size={15} />
              {hasPin ? t('settings.changePin') : t('settings.setupPin')}
            </Button>
          </Link>
          <div className="flex-1 min-w-[160px]">
            <Label htmlFor="auto-lock">{t('auth.autoLock')}</Label>
            <Select
              id="auto-lock"
              value={String(autoLockMinutes)}
              onChange={(e) => setAutoLockMinutes(Number(e.target.value))}
            >
              <option value="1">1 min</option>
              <option value="5">5 min</option>
              <option value="15">15 min</option>
              <option value="30">30 min</option>
              <option value="0">Off</option>
            </Select>
          </div>
        </div>
      </Card>

      {/* Backup & Sync Links */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Link to="/backup">
          <Card className="p-4 flex items-center gap-3 hover:border-primary/40 transition-colors">
            <DatabaseBackup size={20} className="text-primary" />
            <span className="text-sm font-medium">{t('settings.backupLink')}</span>
          </Card>
        </Link>
        <Link to="/sync">
          <Card className="p-4 flex items-center gap-3 hover:border-primary/40 transition-colors">
            <RefreshCw size={20} className="text-primary" />
            <span className="text-sm font-medium">{t('settings.syncLink')}</span>
          </Card>
        </Link>
      </div>

      {/* Region & PWA Install Info */}
      <Card className="p-5 space-y-2 text-xs text-muted-foreground">
        <p className="text-sm font-semibold text-foreground">{t('settings.region')}</p>
        <p>Currency: <strong className="text-foreground">LKR (Sri Lankan Rupees)</strong></p>
        <p>Locale: <strong className="text-foreground">en-LK / si-LK</strong> • Timezone: <strong className="text-foreground">Asia/Colombo</strong></p>
        <div className="pt-3 border-t border-border flex items-start gap-2">
          <Smartphone size={16} className="text-primary shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-foreground">{t('settings.installPwa')}</p>
            <p>{t('settings.installPwaDesc')}</p>
          </div>
        </div>
      </Card>
    </div>
  );
}

export function BackupRestorePage() {
  const { t } = useTranslation();
  const userId = useAuthStore((s) => s.userId);
  const dataset = useFinanceStore((s) => s.dataset);
  const restoreDataset = useFinanceStore((s) => s.restoreDataset);

  const [exportPass, setExportPass] = useState('');
  const [importPass, setImportPass] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pendingPayload, setPendingPayload] = useState<BackupPayload | null>(null);
  const [error, setError] = useState('');

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const json = await createEncryptedBackup(userId, dataset, exportPass);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `my-finance-${new Date().toISOString().slice(0, 10)}.backup.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(t('backup.exportSuccess'));
      setExportPass('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup failed.');
    }
  };

  const handleVerifyImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedFile) return;
    try {
      const raw = await selectedFile.text();
      const verified = await parseAndVerifyEncryptedBackup(raw, importPass);
      setPendingPayload(verified);
    } catch {
      setError(t('backup.restoreError'));
    }
  };

  return (
    <div className="space-y-4 max-w-2xl">
      <h1 className="text-xl font-bold">{t('backup.title')}</h1>
      <div className="rounded-xl border border-warning/30 bg-warning/10 p-4 text-xs text-foreground">
        {t('backup.distinction')}
      </div>

      <Card className="p-5 space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <Download size={16} className="text-primary" />
          {t('backup.exportBtn')}
        </h2>
        <form onSubmit={handleExport} className="space-y-3">
          <div>
            <Label htmlFor="bk-exp">{t('backup.passphrase')}</Label>
            <Input
              id="bk-exp"
              type="password"
              minLength={8}
              required
              value={exportPass}
              onChange={(e) => setExportPass(e.target.value)}
            />
          </div>
          <Button type="submit">{t('backup.exportBtn')}</Button>
        </form>
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <Upload size={16} className="text-primary" />
          {t('backup.importBtn')}
        </h2>
        <form onSubmit={handleVerifyImport} className="space-y-3">
          <div>
            <Label htmlFor="bk-file">{t('backup.selectFile')}</Label>
            <Input
              id="bk-file"
              type="file"
              accept=".json"
              required
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
            />
          </div>
          <div>
            <Label htmlFor="bk-imp">{t('backup.passphrase')}</Label>
            <Input
              id="bk-imp"
              type="password"
              minLength={8}
              required
              value={importPass}
              onChange={(e) => setImportPass(e.target.value)}
            />
          </div>
          <Button type="submit" variant="secondary">{t('backup.importBtn')}</Button>
        </form>
      </Card>

      {error && <p className="text-xs text-expense">{error}</p>}

      <ConfirmDialog
        open={Boolean(pendingPayload)}
        title={t('backup.importBtn')}
        message={t('backup.confirmRestore')}
        confirmLabel={t('common.confirm')}
        cancelLabel={t('common.cancel')}
        danger={false}
        onCancel={() => setPendingPayload(null)}
        onConfirm={async () => {
          if (pendingPayload) {
            await restoreDataset(pendingPayload.data);
            toast.success(t('backup.restoreSuccess'));
          }
          setPendingPayload(null);
          setImportPass('');
          setSelectedFile(null);
        }}
      />
    </div>
  );
}

export function SyncStatusPage() {
  const { t } = useTranslation();
  const syncStatus = useFinanceStore((s) => s.syncStatus);
  const syncQueue = useFinanceStore((s) => s.syncQueue);
  const lastSyncMessage = useFinanceStore((s) => s.lastSyncMessage);
  const syncNow = useFinanceStore((s) => s.syncNow);
  const resolveConflict = useFinanceStore((s) => s.resolveConflict);
  const clearSyncedQueue = useFinanceStore((s) => s.clearSyncedQueue);

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">{t('nav.sync')}</h1>
        <Button onClick={syncNow} disabled={syncStatus === 'syncing'}>
          <RefreshCw size={16} className={syncStatus === 'syncing' ? 'animate-spin' : ''} />
          {t('sync.syncNow')}
        </Button>
      </div>

      <Card className="p-5 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          {isSupabaseConfigured ? (
            <RefreshCw size={20} className="text-primary shrink-0 mt-0.5" />
          ) : (
            <CloudOff size={20} className="text-muted-foreground shrink-0 mt-0.5" />
          )}
          <div>
            <p className="text-sm font-semibold">
              {isSupabaseConfigured ? t(`sync.${syncStatus}` as never) : t('sync.localMode')}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {isSupabaseConfigured ? lastSyncMessage : t('sync.localModeDesc')}
            </p>
          </div>
        </div>
        <Badge tone={syncStatus === 'synced' ? 'income' : syncStatus === 'conflict' || syncStatus === 'failed' ? 'warning' : 'neutral'}>
          {syncStatus}
        </Badge>
      </Card>

      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">{t('sync.queueTitle')} ({syncQueue.length})</h2>
          {syncQueue.some((q) => q.status === 'synced') && (
            <Button variant="ghost" size="sm" onClick={clearSyncedQueue}>
              Clear synced
            </Button>
          )}
        </div>
        {syncQueue.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t('sync.emptyQueue')}</p>
        ) : (
          <div className="divide-y divide-border max-h-96 overflow-y-auto">
            {syncQueue.slice(0, 50).map((op) => (
              <div key={op.operationId} className="py-2.5 flex flex-col gap-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium truncate">
                    {op.entityType} • {op.action} • v{op.baseVersion}
                  </span>
                  <Badge tone={op.status === 'synced' ? 'income' : op.status === 'conflict' || op.status === 'failed' ? 'warning' : 'neutral'}>
                    {op.status}
                  </Badge>
                </div>
                {op.lastError && <p className="text-expense">{op.lastError}</p>}
                {op.status === 'conflict' && (
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => resolveConflict(op.operationId, 'local')}>
                      {t('sync.keepLocal')}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => resolveConflict(op.operationId, 'remote')}>
                      {t('sync.useRemote')}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function MoreMenuPage() {
  const { t } = useTranslation();
  const items = [
    { to: '/wallets', label: t('nav.wallets'), icon: Wallet },
    { to: '/credit-cards', label: t('nav.creditCards'), icon: CreditCard },
    { to: '/loans', label: t('nav.loans'), icon: HandCoins },
    { to: '/budgets', label: t('nav.budgets'), icon: PiggyBank },
    { to: '/savings', label: t('nav.savings'), icon: Target },
    { to: '/reminders', label: t('nav.reminders'), icon: Clock },
    { to: '/notifications', label: t('nav.notifications'), icon: Bell },
    { to: '/backup', label: t('nav.backup'), icon: DatabaseBackup },
    { to: '/sync', label: t('nav.sync'), icon: RefreshCw },
    { to: '/settings', label: t('nav.settings'), icon: SettingsIcon },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t('nav.more')}</h1>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {items.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to}>
            <Card className="p-4 flex flex-col items-center justify-center gap-2 text-center min-h-[104px] hover:border-primary/40 transition-colors">
              <span className="h-10 w-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
                <Icon size={20} />
              </span>
              <span className="text-xs font-semibold">{label}</span>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
