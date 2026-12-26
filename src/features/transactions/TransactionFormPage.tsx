import React, { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useFinanceStore } from '@/stores/financeStore';
import { useUIStore } from '@/stores/uiStore';
import { minorToInputString, toMinorUnits } from '@/utils/money';
import { todayColombo } from '@/utils/date';
import type { TransactionType } from '@/types/finance';
import { Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui/primitives';
import { CategoryIcon } from '@/components/shared/CategoryIcon';

export function TransactionFormPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const [params] = useSearchParams();
  const language = useUIStore((s) => s.language);

  const dataset = useFinanceStore((s) => s.dataset);
  const addTransaction = useFinanceStore((s) => s.addTransaction);
  const updateTransaction = useFinanceStore((s) => s.updateTransaction);
  const addCategory = useFinanceStore((s) => s.addCategory);

  const existing = id ? dataset.transactions.find((tx) => tx.id === id && !tx.deletedAt) : undefined;
  const activeWallets = useMemo(() => dataset.wallets.filter((w) => !w.deletedAt), [dataset.wallets]);
  const activeCards = useMemo(() => dataset.creditCards.filter((c) => !c.deletedAt), [dataset.creditCards]);

  const initialType = (existing?.type ??
    (params.get('type') === 'income' ? 'income' : 'expense')) as TransactionType;

  const [type, setType] = useState<'income' | 'expense'>(initialType === 'income' ? 'income' : 'expense');
  const [amount, setAmount] = useState(existing ? minorToInputString(existing.amountMinor) : '');
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? '');
  const [source, setSource] = useState(
    existing?.creditCardId
      ? `card:${existing.creditCardId}`
      : existing?.walletId
        ? `wallet:${existing.walletId}`
        : `wallet:${activeWallets.find((w) => w.kind === 'cash')?.id ?? activeWallets[0]?.id ?? ''}`,
  );
  const [date, setDate] = useState(existing?.transactionDate ?? todayColombo());
  const [description, setDescription] = useState(existing?.description ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Quick custom category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const categories = useMemo(
    () => dataset.categories.filter((c) => !c.deletedAt && c.kind === type),
    [dataset.categories, type],
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    let amountMinor = 0;
    try {
      amountMinor = toMinorUnits(amount);
    } catch {
      setError(t('common.invalidAmount'));
      return;
    }
    if (amountMinor <= 0) {
      setError(t('common.invalidAmount'));
      return;
    }

    const isCard = source.startsWith('card:');
    const walletId = isCard ? null : source.replace('wallet:', '') || activeWallets[0]?.id || null;
    const creditCardId = isCard ? source.replace('card:', '') : null;

    setSaving(true);
    try {
      if (existing) {
        await updateTransaction(existing.id, {
          type: existing.type === 'income' || existing.type === 'expense' ? type : existing.type,
          amountMinor,
          categoryId: categoryId || null,
          walletId,
          creditCardId,
          transactionDate: date,
          description,
        });
        toast.success(t('transactions.updatedToast'));
      } else {
        await addTransaction({
          type,
          amountMinor,
          categoryId: categoryId || categories[0]?.id || null,
          walletId,
          creditCardId,
          transactionDate: date,
          description,
        });
        toast.success(t('transactions.savedToast'));
      }
      navigate(-1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save transaction.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const created = await addCategory({
      name: newCatName.trim(),
      kind: type,
      icon: 'Tag',
      color: type === 'income' ? '#36B37E' : '#EF7373',
    });
    setCategoryId(created.id);
    setNewCatName('');
    setCatModalOpen(false);
  };

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)} aria-label={t('common.back')}>
          <ArrowLeft size={20} />
        </Button>
        <h1 className="text-lg font-semibold">
          {existing ? t('transactions.editTitle') : t('transactions.addTitle')}
        </h1>
      </div>

      <Card className="p-5 sm:p-6">
        <form onSubmit={handleSave} className="space-y-5">
          {/* Fast Expense / Income segmented toggle (read-only badge for linked ledger entries) */}
          {existing && existing.type !== 'income' && existing.type !== 'expense' ? (
            <div className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-xs font-medium text-foreground">
              {t('transactions.type')}: <strong className="text-primary">{existing.type.replace(/_/g, ' ')}</strong>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface border border-border">
              <button
                type="button"
                onClick={() => {
                  setType('expense');
                  setCategoryId('');
                }}
                className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                  type === 'expense' ? 'bg-expense text-white shadow-sm' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t('transactions.expense')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setType('income');
                  setCategoryId('');
                }}
                className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                  type === 'income' ? 'bg-income text-white shadow-sm' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t('transactions.income')}
              </button>
            </div>
          )}

          {/* Large Amount Input (auto-focused for 5–10s entry) */}
          <div>
            <Label htmlFor="tx-amount">{t('transactions.amount')}</Label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-base font-semibold text-muted-foreground">
                Rs.
              </span>
              <Input
                id="tx-amount"
                type="number"
                step="0.01"
                min="0.01"
                inputMode="decimal"
                autoFocus={!existing}
                required
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="pl-12 text-2xl font-bold tabular-nums min-h-[56px]"
              />
            </div>
          </div>

          {/* 1-Tap Category Chips */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <Label className="mb-0">{t('transactions.category')}</Label>
              <button
                type="button"
                onClick={() => setCatModalOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <Plus size={14} />
                {t('transactions.newCategory')}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {categories.map((cat) => {
                const selected = categoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`flex items-center gap-2 p-2 min-h-[44px] rounded-xl border text-left text-xs font-medium transition-colors ${
                      selected
                        ? 'border-primary bg-primary/15 text-foreground'
                        : 'border-border bg-surface text-muted-foreground hover:text-foreground hover:border-primary/40'
                    }`}
                  >
                    <CategoryIcon name={cat.icon} color={cat.color} size={14} />
                    <span className="truncate">{language === 'si' && cat.nameSi ? cat.nameSi : cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Payment Source & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="tx-source">{t('transactions.paymentSource')}</Label>
              <Select id="tx-source" value={source} onChange={(e) => setSource(e.target.value)}>
                {activeWallets.map((w) => (
                  <option key={w.id} value={`wallet:${w.id}`}>
                    {w.kind === 'cash' ? t('wallets.cash') : t('wallets.savings')}
                  </option>
                ))}
                {type === 'expense' &&
                  activeCards.map((c) => (
                    <option key={c.id} value={`card:${c.id}`}>
                      {c.nickname} {c.lastFourDigits ? `•••• ${c.lastFourDigits}` : ''}
                    </option>
                  ))}
              </Select>
            </div>

            <div>
              <Label htmlFor="tx-date">{t('transactions.date')}</Label>
              <Input id="tx-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>

          <div>
            <Label htmlFor="tx-desc">{t('transactions.description')}</Label>
            <Textarea
              id="tx-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('transactions.descriptionPlaceholder')}
            />
          </div>

          {error && <p className="text-xs text-expense">{error}</p>}

          <Button type="submit" size="lg" className="w-full" disabled={saving}>
            {existing ? t('transactions.update') : t('transactions.save')}
          </Button>
        </form>
      </Card>

      <Modal open={catModalOpen} onClose={() => setCatModalOpen(false)} title={t('transactions.newCategory')}>
        <form onSubmit={handleCreateCategory} className="space-y-4">
          <div>
            <Label htmlFor="new-cat-name">{t('transactions.categoryName')}</Label>
            <Input
              id="new-cat-name"
              required
              autoFocus
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCatModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('transactions.addCategory')}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
