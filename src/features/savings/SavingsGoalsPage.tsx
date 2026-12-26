import React, { useMemo, useState } from 'react';
import { CheckCircle2, Plus, Target, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useFinanceStore } from '@/stores/financeStore';
import { useUIStore } from '@/stores/uiStore';
import { computeFinancialSummary } from '@/lib/financeEngine';
import { formatLKR, toMinorUnits } from '@/utils/money';
import { formatDisplayDate, todayColombo } from '@/utils/date';
import { Badge, Button, Card, EmptyState, Input, Label, Modal } from '@/components/ui/primitives';

export function SavingsGoalsPage() {
  const { t } = useTranslation();
  const language = useUIStore((s) => s.language);
  const dataset = useFinanceStore((s) => s.dataset);
  const addSavingsGoal = useFinanceStore((s) => s.addSavingsGoal);
  const allocateToGoal = useFinanceStore((s) => s.allocateToGoal);
  const toggleGoalCompleted = useFinanceStore((s) => s.toggleGoalCompleted);
  const deleteSavingsGoal = useFinanceStore((s) => s.deleteSavingsGoal);

  const summary = useMemo(() => computeFinancialSummary(dataset), [dataset]);

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [targetDate, setTargetDate] = useState('');

  const [allocGoalId, setAllocGoalId] = useState<string | null>(null);
  const [allocMode, setAllocMode] = useState<'add' | 'withdraw'>('add');
  const [allocAmt, setAllocAmt] = useState('');
  const [allocNote, setAllocNote] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addSavingsGoal({
        name,
        targetMinor: toMinorUnits(target),
        targetDate: targetDate || null,
      });
      toast.success(t('common.save'));
      setAddOpen(false);
      setName('');
      setTarget('');
      setTargetDate('');
    } catch {
      toast.error(t('common.invalidAmount'));
    }
  };

  const handleAlloc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocGoalId) return;
    try {
      const minor = toMinorUnits(allocAmt);
      await allocateToGoal({
        goalId: allocGoalId,
        amountMinor: allocMode === 'withdraw' ? -minor : minor,
        date: todayColombo(),
        note: allocNote,
      });
      toast.success(t('common.save'));
      setAllocGoalId(null);
      setAllocAmt('');
      setAllocNote('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('savings.exceedsBalance'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{t('savings.title')}</h1>
          <p className="text-xs text-muted-foreground">{t('savings.ruleNote')}</p>
        </div>
        <Button onClick={() => setAddOpen(true)}>
          <Plus size={18} />
          {t('savings.addGoal')}
        </Button>
      </div>

      {/* Savings wallet pool summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">{t('dashboard.savingsBalance')}</p>
          <p className="text-lg font-bold tabular-nums">{formatLKR(summary.savingsBalanceMinor, language)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">{t('savings.allocated')}</p>
          <p className="text-lg font-bold tabular-nums text-primary">{formatLKR(summary.totalAllocatedSavingsMinor, language)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">{t('savings.availableToAllocate')}</p>
          <p className="text-lg font-bold tabular-nums text-income">{formatLKR(summary.unallocatedSavingsMinor, language)}</p>
        </Card>
      </div>

      {summary.goalSummaries.length === 0 ? (
        <EmptyState
          icon={<Target size={22} />}
          title={t('savings.empty')}
          action={<Button onClick={() => setAddOpen(true)}>{t('savings.addGoal')}</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {summary.goalSummaries.map(({ goal, allocatedMinor, progressPercent }) => (
            <Card key={goal.id} className="p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-sm">{goal.name}</p>
                  {goal.targetDate && (
                    <p className="text-xs text-muted-foreground">{formatDisplayDate(goal.targetDate, language)}</p>
                  )}
                </div>
                <Badge tone={goal.isCompleted ? 'income' : 'emerald'}>
                  {goal.isCompleted ? t('savings.completed') : `${progressPercent}%`}
                </Badge>
              </div>

              <div className="h-2.5 rounded-full bg-surface border border-border overflow-hidden">
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(100, progressPercent)}%` }} />
              </div>

              <p className="text-xs tabular-nums text-muted-foreground">
                <strong className="text-foreground">{formatLKR(allocatedMinor, language)}</strong> / {formatLKR(goal.targetMinor, language)}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      setAllocGoalId(goal.id);
                      setAllocMode('add');
                    }}
                  >
                    {t('savings.allocate')}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setAllocGoalId(goal.id);
                      setAllocMode('withdraw');
                    }}
                  >
                    {t('savings.withdraw')}
                  </Button>
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => toggleGoalCompleted(goal.id)}
                    aria-label={t('savings.markComplete')}
                  >
                    <CheckCircle2 size={16} className={goal.isCompleted ? 'text-income' : 'text-muted-foreground'} />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => deleteSavingsGoal(goal.id)} aria-label={t('common.delete')}>
                    <Trash2 size={16} className="text-expense" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title={t('savings.addGoal')}>
        <form onSubmit={handleAdd} className="space-y-4">
          <div>
            <Label htmlFor="sg-name">{t('savings.name')}</Label>
            <Input id="sg-name" required placeholder="Emergency Fund" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="sg-target">{t('savings.target')}</Label>
            <Input id="sg-target" type="number" step="0.01" min="1" required value={target} onChange={(e) => setTarget(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="sg-date">{t('savings.targetDate')}</Label>
            <Input id="sg-date" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAddOpen(false)}>{t('common.cancel')}</Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(allocGoalId)} onClose={() => setAllocGoalId(null)} title={allocMode === 'add' ? t('savings.allocate') : t('savings.withdraw')}>
        <form onSubmit={handleAlloc} className="space-y-4">
          <div>
            <Label htmlFor="sa-amt">{t('transactions.amount')}</Label>
            <Input id="sa-amt" type="number" step="0.01" min="0.01" required value={allocAmt} onChange={(e) => setAllocAmt(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="sa-note">{t('transactions.description')}</Label>
            <Input id="sa-note" value={allocNote} onChange={(e) => setAllocNote(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAllocGoalId(null)}>{t('common.cancel')}</Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
