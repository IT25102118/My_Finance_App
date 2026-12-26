import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, PiggyBank, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useFinanceStore } from '@/stores/financeStore';
import { useUIStore } from '@/stores/uiStore';
import { computeFinancialSummary } from '@/lib/financeEngine';
import { formatLKR, toMinorUnits } from '@/utils/money';
import { formatMonthLabel, monthKeyOf, shiftMonthKey } from '@/utils/date';
import { Badge, Button, Card, EmptyState, Input, Label, Modal, Select } from '@/components/ui/primitives';

export function BudgetsPage() {
  const { t } = useTranslation();
  const language = useUIStore((s) => s.language);
  const dataset = useFinanceStore((s) => s.dataset);
  const upsertBudget = useFinanceStore((s) => s.upsertBudget);
  const deleteBudget = useFinanceStore((s) => s.deleteBudget);

  const [monthKey, setMonthKey] = useState(monthKeyOf());
  const [open, setOpen] = useState(false);
  const [categoryId, setCategoryId] = useState('__overall__');
  const [limit, setLimit] = useState('');

  const summary = useMemo(() => computeFinancialSummary(dataset, monthKey), [dataset, monthKey]);
  const expenseCategories = useMemo(
    () => dataset.categories.filter((c) => !c.deletedAt && c.kind === 'expense'),
    [dataset.categories],
  );
  const catMap = useMemo(() => new Map(dataset.categories.map((c) => [c.id, c])), [dataset.categories]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await upsertBudget({
        monthKey,
        categoryId: categoryId === '__overall__' ? null : categoryId,
        limitMinor: toMinorUnits(limit),
      });
      toast.success(t('common.save'));
      setOpen(false);
      setLimit('');
    } catch {
      toast.error(t('common.invalidAmount'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{t('budgets.title')}</h1>
          <p className="text-xs text-muted-foreground">{t('budgets.ruleNote')}</p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Plus size={18} />
          {t('budgets.addBudget')}
        </Button>
      </div>

      {/* Month Navigator */}
      <div className="flex items-center justify-between max-w-xs bg-surface border border-border rounded-xl p-1">
        <Button variant="ghost" size="icon" onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))} aria-label="Previous month">
          <ChevronLeft size={18} />
        </Button>
        <span className="text-sm font-semibold">{formatMonthLabel(monthKey, language)}</span>
        <Button variant="ghost" size="icon" onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))} aria-label="Next month">
          <ChevronRight size={18} />
        </Button>
      </div>

      {summary.budgetSummaries.length === 0 ? (
        <EmptyState
          icon={<PiggyBank size={22} />}
          title={t('budgets.empty')}
          action={<Button onClick={() => setOpen(true)}>{t('budgets.addBudget')}</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {summary.budgetSummaries.map((b) => {
            const cat = b.budget.categoryId ? catMap.get(b.budget.categoryId) : undefined;
            const label = cat ? (language === 'si' && cat.nameSi ? cat.nameSi : cat.name) : t('budgets.overall');
            return (
              <Card key={b.budget.id} className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-sm">{label}</p>
                  <div className="flex items-center gap-2">
                    <Badge
                      tone={
                        b.warningLevel === 'exceeded' ? 'expense' : b.warningLevel === 'warning' ? 'warning' : 'emerald'
                      }
                    >
                      {b.utilizationPercent}%
                    </Badge>
                    <Button variant="ghost" size="icon" onClick={() => deleteBudget(b.budget.id)} aria-label={t('common.delete')}>
                      <Trash2 size={15} className="text-expense" />
                    </Button>
                  </div>
                </div>

                <div className="h-2.5 rounded-full bg-surface border border-border overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, b.utilizationPercent)}%`,
                      backgroundColor:
                        b.warningLevel === 'exceeded'
                          ? 'var(--color-expense)'
                          : b.warningLevel === 'warning'
                            ? 'var(--color-warning)'
                            : 'var(--emerald-primary)',
                    }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-muted-foreground">
                    {t('budgets.spent')}: <strong className="text-foreground">{formatLKR(b.spentMinor, language)}</strong>
                  </span>
                  <span className={b.remainingMinor < 0 ? 'text-expense font-semibold' : 'text-income font-semibold'}>
                    {t('budgets.remaining')}: {formatLKR(b.remainingMinor, language)}
                  </span>
                </div>

                {b.warningLevel === 'warning' && (
                  <p className="text-xs text-warning font-medium">{t('budgets.warning80')}</p>
                )}
                {b.warningLevel === 'exceeded' && (
                  <p className="text-xs text-expense font-medium">{t('budgets.warning100')}</p>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={t('budgets.addBudget')}>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <Label htmlFor="bg-cat">{t('transactions.category')}</Label>
            <Select id="bg-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="__overall__">{t('budgets.overall')}</option>
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {language === 'si' && c.nameSi ? c.nameSi : c.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="bg-lim">{t('budgets.limit')}</Label>
            <Input id="bg-lim" type="number" step="0.01" min="1" required value={limit} onChange={(e) => setLimit(e.target.value)} />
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
