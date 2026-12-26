import React, { useMemo, useState } from 'react';
import { BellRing, CheckCircle2, Clock, Info, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useFinanceStore } from '@/stores/financeStore';
import { useAuthStore } from '@/stores/authStore';
import { useUIStore } from '@/stores/uiStore';
import { isPushSupported, subscribeToWebPush } from '@/services/reminderService';
import { formatLKR, toMinorUnits } from '@/utils/money';
import { diffDays, formatDisplayDate, todayColombo } from '@/utils/date';
import type { ReminderOffset, ReminderType } from '@/types/finance';
import { Badge, Button, Card, EmptyState, Input, Label, Modal, Select } from '@/components/ui/primitives';

export function RemindersPage() {
  const { t } = useTranslation();
  const language = useUIStore((s) => s.language);
  const userId = useAuthStore((s) => s.userId);
  const dataset = useFinanceStore((s) => s.dataset);
  const addReminder = useFinanceStore((s) => s.addReminder);
  const toggleReminderCompleted = useFinanceStore((s) => s.toggleReminderCompleted);
  const deleteReminder = useFinanceStore((s) => s.deleteReminder);

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [type, setType] = useState<ReminderType>('custom');
  const [dueDate, setDueDate] = useState(todayColombo());
  const [amount, setAmount] = useState('0');
  const [offsets, setOffsets] = useState<ReminderOffset[]>([0, 1, 3]);
  const [pushStatus, setPushStatus] = useState<string>('');

  const reminders = useMemo(
    () =>
      dataset.reminders
        .filter((r) => !r.deletedAt)
        .sort((a, b) => Number(a.isCompleted) - Number(b.isCompleted) || a.dueDate.localeCompare(b.dueDate)),
    [dataset.reminders],
  );

  const today = todayColombo();

  const toggleOffset = (val: ReminderOffset) => {
    setOffsets((prev) => (prev.includes(val) ? prev.filter((o) => o !== val) : [...prev, val]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addReminder({
        title,
        type,
        dueDate,
        amountMinor: toMinorUnits(amount || '0'),
        offsetDays: offsets,
      });
      toast.success(t('common.save'));
      setOpen(false);
      setTitle('');
      setAmount('0');
    } catch {
      toast.error(t('common.invalidAmount'));
    }
  };

  const handleEnablePush = async () => {
    if (!isPushSupported()) {
      setPushStatus(t('reminders.pushUnsupported'));
      return;
    }
    const res = await subscribeToWebPush(userId);
    if (res.ok) {
      setPushStatus(
        res.reason === 'local_only'
          ? 'Browser notification permission granted. Add VITE_WEB_PUSH_VAPID_PUBLIC_KEY for server-triggered background push.'
          : t('reminders.pushEnabled'),
      );
      toast.success(t('reminders.pushEnabled'));
    } else if (res.reason === 'denied') {
      setPushStatus(t('reminders.pushDenied'));
    } else {
      setPushStatus(t('reminders.pushUnsupported'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{t('reminders.title')}</h1>
        <Button onClick={() => setOpen(true)}>
          <Plus size={18} />
          {t('reminders.addReminder')}
        </Button>
      </div>

      {/* Push Notifications Card */}
      <Card className="p-4 sm:p-5 space-y-3 border-primary/25">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <BellRing size={20} className="text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">{t('reminders.pushTitle')}</p>
              <p className="text-xs text-muted-foreground mt-0.5 flex items-start gap-1">
                <Info size={13} className="shrink-0 mt-0.5" />
                <span>{t('reminders.pushLimitNote')}</span>
              </p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={handleEnablePush} className="shrink-0">
            {t('reminders.enablePush')}
          </Button>
        </div>
        {pushStatus && <p className="text-xs text-primary font-medium">{pushStatus}</p>}
      </Card>

      {reminders.length === 0 ? (
        <EmptyState
          icon={<Clock size={22} />}
          title={t('reminders.empty')}
          action={<Button onClick={() => setOpen(true)}>{t('reminders.addReminder')}</Button>}
        />
      ) : (
        <div className="space-y-3">
          {reminders.map((r) => {
            const daysLeft = diffDays(today, r.dueDate);
            const tone = r.isCompleted
              ? 'income'
              : daysLeft < 0
                ? 'expense'
                : daysLeft <= 3
                  ? 'warning'
                  : 'neutral';
            return (
              <Card key={r.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => toggleReminderCompleted(r.id)}
                    aria-label="Toggle completed"
                    className={`min-h-[40px] min-w-[40px] rounded-full inline-flex items-center justify-center border ${
                      r.isCompleted ? 'border-income text-income bg-income/10' : 'border-border text-muted-foreground'
                    }`}
                  >
                    <CheckCircle2 size={18} />
                  </button>
                  <div className="min-w-0">
                    <p className={`text-sm font-semibold truncate ${r.isCompleted ? 'line-through text-muted-foreground' : ''}`}>
                      {r.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDisplayDate(r.dueDate, language)} • {r.type.replace('_', ' ')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <p className="text-sm font-bold tabular-nums">{formatLKR(r.amountMinor, language)}</p>
                    <Badge tone={tone}>
                      {r.isCompleted
                        ? t('common.completed')
                        : daysLeft < 0
                          ? t('common.overdue')
                          : daysLeft === 0
                            ? 'Today'
                            : `${daysLeft}d`}
                    </Badge>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => deleteReminder(r.id)} aria-label={t('common.delete')}>
                    <Trash2 size={15} className="text-expense" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={t('reminders.addReminder')}>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <Label htmlFor="rm-title">{t('reminders.reminderTitle')}</Label>
            <Input id="rm-title" required value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="rm-type">{t('reminders.type')}</Label>
              <Select id="rm-type" value={type} onChange={(e) => setType(e.target.value as ReminderType)}>
                <option value="credit_card">{t('nav.creditCards')}</option>
                <option value="loan">{t('nav.loans')}</option>
                <option value="personal_debt">Personal Debt</option>
                <option value="savings_goal">{t('nav.savings')}</option>
                <option value="custom">Custom</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="rm-due">{t('reminders.dueDate')}</Label>
              <Input id="rm-due" type="date" required value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>
          <div>
            <Label htmlFor="rm-amt">{t('reminders.amount')}</Label>
            <Input id="rm-amt" type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div>
            <Label>{t('reminders.notifyBefore')}</Label>
            <div className="flex flex-wrap gap-2">
              {([0, 1, 3, 7] as ReminderOffset[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggleOffset(d)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs border font-medium ${
                    offsets.includes(d)
                      ? 'bg-primary/15 border-primary text-primary'
                      : 'bg-surface border-border text-muted-foreground'
                  }`}
                >
                  {d === 0 ? t('reminders.onDueDate') : t('reminders.daysBefore', { count: d })}
                </button>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
