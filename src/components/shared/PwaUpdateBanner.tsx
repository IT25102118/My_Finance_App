import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/primitives';

export function PwaUpdateBanner() {
  const { t } = useTranslation();
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.getRegistration().then((reg) => {
      if (reg?.waiting) setWaitingWorker(reg.waiting);
      reg?.addEventListener('updatefound', () => {
        const sw = reg.installing;
        sw?.addEventListener('statechange', () => {
          if (sw.state === 'installed' && navigator.serviceWorker.controller) {
            setWaitingWorker(sw);
          }
        });
      });
    });
  }, []);

  if (!waitingWorker) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-4 left-4 right-4 lg:left-auto lg:right-4 z-40 max-w-sm rounded-xl border border-primary/40 bg-card p-3 shadow-xl flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-xs text-foreground">
        <RefreshCw size={16} className="text-primary shrink-0" />
        <span>{t('common.installUpdate')}</span>
      </div>
      <Button
        size="sm"
        onClick={() => {
          waitingWorker.postMessage({ type: 'SKIP_WAITING' });
          window.location.reload();
        }}
      >
        {t('common.reload')}
      </Button>
    </div>
  );
}
