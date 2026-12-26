import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useFinanceStore } from '@/stores/financeStore';
import { Badge, Button, Card, EmptyState } from '@/components/ui/primitives';

export function NotificationsPage() {
  const { t } = useTranslation();
  const notifications = useFinanceStore((s) => s.dataset.notifications);
  const markNotificationRead = useFinanceStore((s) => s.markNotificationRead);
  const markAllNotificationsRead = useFinanceStore((s) => s.markAllNotificationsRead);
  const clearReadNotifications = useFinanceStore((s) => s.clearReadNotifications);

  const visible = notifications.filter((n) => !n.deletedAt);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">{t('notifications.title')}</h1>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={markAllNotificationsRead}>
            <CheckCheck size={15} />
            {t('notifications.markAllRead')}
          </Button>
          <Button variant="ghost" size="sm" onClick={clearReadNotifications}>
            <Trash2 size={15} />
            {t('notifications.clearAll')}
          </Button>
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState icon={<Bell size={22} />} title={t('notifications.empty')} />
      ) : (
        <div className="space-y-2.5">
          {visible.map((n) => (
            <Card
              key={n.id}
              className={`p-4 flex items-start justify-between gap-3 ${!n.isRead ? 'border-primary/40' : ''}`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold">{n.title}</p>
                  {!n.isRead && <Badge tone="emerald">New</Badge>}
                </div>
                <p className="text-xs text-muted-foreground mt-1">{n.body}</p>
                {n.relatedPath && (
                  <Link
                    to={n.relatedPath}
                    onClick={() => markNotificationRead(n.id)}
                    className="inline-block text-xs text-primary font-medium mt-2 hover:underline"
                  >
                    Open →
                  </Link>
                )}
              </div>
              {!n.isRead && (
                <Button variant="ghost" size="sm" onClick={() => markNotificationRead(n.id)}>
                  Mark read
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
