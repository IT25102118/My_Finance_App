import { AlertTriangle, CheckCircle2, CloudOff, Loader2, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useFinanceStore } from '@/stores/financeStore';
import { isSupabaseConfigured } from '@/lib/supabase';
import { cn } from '@/utils/cn';

export function SyncBadge({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const syncStatus = useFinanceStore((s) => s.syncStatus);
  const syncQueue = useFinanceStore((s) => s.syncQueue);
  const pendingCount = syncQueue.filter((q) => q.status === 'pending' || q.status === 'failed').length;

  const config = {
    synced: { icon: CheckCircle2, label: t('sync.synced'), cls: 'text-income bg-income/12 border-income/25' },
    offline: {
      icon: CloudOff,
      label: isSupabaseConfigured ? t('sync.offline') : t('sync.localMode'),
      cls: 'text-muted-foreground bg-surface border-border',
    },
    pending: {
      icon: RefreshCw,
      label: `${t('sync.pending')} (${pendingCount})`,
      cls: 'text-warning bg-warning/15 border-warning/30',
    },
    syncing: { icon: Loader2, label: t('sync.syncing'), cls: 'text-info bg-info/15 border-info/30' },
    failed: { icon: AlertTriangle, label: t('sync.failed'), cls: 'text-expense bg-expense/15 border-expense/30' },
    conflict: { icon: AlertTriangle, label: t('sync.conflict'), cls: 'text-warning bg-warning/20 border-warning/40' },
  }[syncStatus];

  const Icon = config.icon;

  return (
    <Link
      to="/sync"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-opacity hover:opacity-85 min-h-[32px]',
        config.cls,
      )}
      title={config.label}
    >
      <Icon size={13} className={syncStatus === 'syncing' ? 'animate-spin' : ''} aria-hidden="true" />
      {!compact && <span className="truncate max-w-[140px]">{config.label}</span>}
    </Link>
  );
}
