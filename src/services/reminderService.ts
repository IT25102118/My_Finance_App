import type { AppNotification, FinanceDataset, FinancialSummary, Reminder } from '@/types/finance';
import { diffDays, monthKeyOf, todayColombo } from '@/utils/date';
import { formatLKR } from '@/utils/money';
import { newEntityMeta } from '@/lib/defaults';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export interface EvaluatedNotification {
  dedupeKey: string;
  title: string;
  body: string;
  category: 'reminder' | 'budget';
  relatedPath: string;
}

/**
 * Generates deduplicated in-app alerts for due/upcoming reminders and 80% / 100% budget thresholds.
 */
export function evaluateAlerts(
  dataset: FinanceDataset,
  summary: FinancialSummary,
  today = todayColombo(),
): EvaluatedNotification[] {
  const alerts: EvaluatedNotification[] = [];

  for (const r of dataset.reminders) {
    if (r.deletedAt || r.isCompleted) continue;
    const daysLeft = diffDays(today, r.dueDate);
    if (daysLeft < 0) {
      alerts.push({
        dedupeKey: `rem-overdue:${r.id}:${today}`,
        title: `Overdue: ${r.title}`,
        body: `${formatLKR(r.amountMinor)} was due on ${r.dueDate}.`,
        category: 'reminder',
        relatedPath: '/reminders',
      });
    } else if (r.offsetDays.includes(daysLeft as 0 | 1 | 3 | 7)) {
      alerts.push({
        dedupeKey: `rem-due:${r.id}:${r.dueDate}:${daysLeft}`,
        title: daysLeft === 0 ? `Due Today: ${r.title}` : `Due in ${daysLeft}d: ${r.title}`,
        body: `${formatLKR(r.amountMinor)} scheduled for ${r.dueDate}.`,
        category: 'reminder',
        relatedPath: '/reminders',
      });
    }
  }

  const activeMonth = monthKeyOf(today);
  const catMap = new Map(dataset.categories.map((c) => [c.id, c.name]));

  for (const b of summary.budgetSummaries) {
    if (b.warningLevel === 'ok') continue;
    const label = b.budget.categoryId ? catMap.get(b.budget.categoryId) ?? 'Category' : 'Overall Monthly';
    const level = b.warningLevel === 'exceeded' ? '100' : '80';
    alerts.push({
      dedupeKey: `budget:${b.budget.id}:${activeMonth}:${level}`,
      title:
        b.warningLevel === 'exceeded'
          ? `Budget Exceeded: ${label}`
          : `Budget Warning (80%+): ${label}`,
      body: `${formatLKR(b.spentMinor)} spent of ${formatLKR(b.budget.limitMinor)} (${b.utilizationPercent}%).`,
      category: 'budget',
      relatedPath: '/budgets',
    });
  }

  return alerts;
}

export function buildNewNotifications(
  userId: string,
  existing: AppNotification[],
  candidates: EvaluatedNotification[],
): AppNotification[] {
  const existingKeys = new Set(existing.map((n) => n.dedupeKey));
  const created: AppNotification[] = [];
  for (const c of candidates) {
    if (existingKeys.has(c.dedupeKey)) continue;
    created.push({
      ...newEntityMeta(userId),
      title: c.title,
      body: c.body,
      category: c.category,
      dedupeKey: c.dedupeKey,
      isRead: false,
      relatedPath: c.relatedPath,
    });
  }
  return created;
}

export function getUpcomingReminders(reminders: Reminder[], today = todayColombo()): Reminder[] {
  return reminders
    .filter((r) => !r.deletedAt && !r.isCompleted && diffDays(today, r.dueDate) >= -7)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5);
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function subscribeToWebPush(userId: string): Promise<{ ok: boolean; reason?: string }> {
  if (!isPushSupported()) return { ok: false, reason: 'unsupported' };
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return { ok: false, reason: 'denied' };

  const vapidPublicKey = import.meta.env.VITE_WEB_PUSH_VAPID_PUBLIC_KEY as string | undefined;
  if (!vapidPublicKey || vapidPublicKey.includes('your-vapid')) {
    // Permission granted for local notifications even without VAPID server configured
    return { ok: true, reason: 'local_only' };
  }

  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
  });

  if (isSupabaseConfigured && supabase) {
    const json = sub.toJSON();
    await supabase.from('push_subscriptions').upsert({
      user_id: userId,
      endpoint: json.endpoint,
      p256dh: json.keys?.p256dh ?? '',
      auth_secret: json.keys?.auth ?? '',
      user_agent: navigator.userAgent,
    });
  }

  return { ok: true };
}
