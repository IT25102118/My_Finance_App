import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit2, Plus, Search, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useFinanceStore } from '@/stores/financeStore';
import { useUIStore } from '@/stores/uiStore';
import { countsAsExpense, countsAsIncome, getActiveTransactions } from '@/lib/financeEngine';
import { formatLKR } from '@/utils/money';
import { addDays, formatDisplayDate, monthKeyOf, todayColombo } from '@/utils/date';
import type { Transaction } from '@/types/finance';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Input, Modal, Select } from '@/components/ui/primitives';
import { CategoryIcon } from '@/components/shared/CategoryIcon';
import { txTypeLabel } from '@/utils/txLabels';

type PeriodFilter = 'all' | 'daily' | 'weekly' | 'monthly' | 'yearly';

export function TransactionsPage() {
  const { t } = useTranslation();
  const language = useUIStore((s) => s.language);
  const dataset = useFinanceStore((s) => s.dataset);
  const deleteTransaction = useFinanceStore((s) => s.deleteTransaction);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [period, setPeriod] = useState<PeriodFilter>('monthly');
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);

  const catMap = useMemo(() => new Map(dataset.categories.map((c) => [c.id, c])), [dataset.categories]);
  const walletMap = useMemo(() => new Map(dataset.wallets.map((w) => [w.id, w])), [dataset.wallets]);
  const cardMap = useMemo(() => new Map(dataset.creditCards.map((c) => [c.id, c])), [dataset.creditCards]);

  const today = todayColombo();

  const filtered = useMemo(() => {
    const active = getActiveTransactions(dataset.transactions);
    const q = search.trim().toLowerCase();
    const minDate =
      period === 'daily'
        ? today
        : period === 'weekly'
          ? addDays(today, -6)
          : period === 'monthly'
            ? `${monthKeyOf(today)}-01`
            : period === 'yearly'
              ? `${today.slice(0, 4)}-01-01`
              : '';

    return active
      .filter((tx) => {
        if (minDate && tx.transactionDate < minDate) return false;
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (catFilter !== 'all' && tx.categoryId !== catFilter) return false;
        if (q) {
          const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
          const hay = `${tx.description} ${cat?.name ?? ''} ${cat?.nameSi ?? ''} ${tx.type}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.createdAt.localeCompare(a.createdAt));
  }, [dataset.transactions, search, typeFilter, catFilter, period, today, catMap]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (countsAsIncome(tx)) income += tx.amountMinor;
      if (countsAsExpense(tx)) expense += tx.amountMinor;
    }
    return { income, expense, net: income - expense };
  }, [filtered]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{t('transactions.title')}</h1>
          <p className="text-xs text-muted-foreground">
            {filtered.length} records
          </p>
        </div>
        <Link to="/transactions/new">
          <Button>
            <Plus size={18} />
            {t('transactions.addTitle')}
          </Button>
        </Link>
      </div>

      {/* Period Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {(['daily', 'weekly', 'monthly', 'yearly', 'all'] as PeriodFilter[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-medium border transition-colors ${
              period === p
                ? 'bg-primary/15 text-primary border-primary/30'
                : 'bg-surface text-muted-foreground border-border hover:text-foreground'
            }`}
          >
            {p === 'all'
              ? t('common.all')
              : p === 'daily'
                ? t('transactions.periodDaily')
                : p === 'weekly'
                  ? t('transactions.periodWeekly')
                  : p === 'monthly'
                    ? t('transactions.periodMonthly')
                    : t('transactions.periodYearly')}
          </button>
        ))}
      </div>

      {/* Search & Filters */}
      <Card className="p-3 sm:p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('transactions.searchPlaceholder')}
              className="pl-9"
            />
          </div>
          <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="all">{t('transactions.allTypes')}</option>
            <option value="income">{t('transactions.income')}</option>
            <option value="expense">{t('transactions.expense')}</option>
            <option value="transfer">{t('transactions.transfer')}</option>
            <option value="card_payment">{t('transactions.cardPayment')}</option>
            <option value="card_fee_interest">{t('transactions.cardFeeInterest')}</option>
            <option value="loan_received">{t('transactions.loanReceived')}</option>
            <option value="loan_lent">{t('transactions.loanLent')}</option>
            <option value="loan_repayment_paid">{t('transactions.loanRepaymentPaid')}</option>
            <option value="loan_repayment_received">{t('transactions.loanRepaymentReceived')}</option>
            <option value="loan_interest_paid">{t('transactions.loanInterestPaid')}</option>
            <option value="loan_interest_received">{t('transactions.loanInterestReceived')}</option>
          </Select>
          <Select value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
            <option value="all">{t('transactions.allCategories')}</option>
            {dataset.categories.filter((c) => !c.deletedAt).map((c) => (
              <option key={c.id} value={c.id}>
                {language === 'si' && c.nameSi ? c.nameSi : c.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="mt-3 pt-3 border-t border-border grid grid-cols-3 gap-2 text-center text-xs">
          <div>
            <p className="text-muted-foreground">{t('transactions.income')}</p>
            <p className="font-bold text-income tabular-nums">{formatLKR(totals.income, language)}</p>
          </div>
          <div>
            <p className="text-muted-foreground">{t('transactions.expense')}</p>
            <p className="font-bold text-expense tabular-nums">{formatLKR(totals.expense, language)}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Net</p>
            <p className={`font-bold tabular-nums ${totals.net >= 0 ? 'text-income' : 'text-expense'}`}>
              {formatLKR(totals.net, language, { showSign: true })}
            </p>
          </div>
        </div>
      </Card>

      {/* Transaction List */}
      <Card className="p-3 sm:p-4">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Plus size={20} />}
            title={t('dashboard.noTransactions')}
            action={
              <Link to="/transactions/new">
                <Button size="sm">{t('transactions.addTitle')}</Button>
              </Link>
            }
          />
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((tx) => {
              const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
              const isIn = countsAsIncome(tx);
              const isOut = countsAsExpense(tx);
              const sourceLabel = tx.creditCardId
                ? cardMap.get(tx.creditCardId)?.nickname ?? 'Card'
                : tx.walletId
                  ? walletMap.get(tx.walletId)?.name ?? 'Wallet'
                  : '';

              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => setSelectedTx(tx)}
                  className="w-full text-left flex items-center justify-between gap-3 py-3 px-2 -mx-2 rounded-lg hover:bg-surface/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryIcon name={cat?.icon} color={cat?.color} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {tx.description || (language === 'si' && cat?.nameSi ? cat.nameSi : cat?.name) || txTypeLabel(tx.type, t)}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {formatDisplayDate(tx.transactionDate, language)} • {sourceLabel}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm font-semibold tabular-nums ${
                        isIn ? 'text-income' : isOut ? 'text-expense' : 'text-foreground'
                      }`}
                    >
                      {isIn ? '+' : isOut ? '-' : ''}
                      {formatLKR(tx.amountMinor, language)}
                    </p>
                    <Badge tone={tx.syncStatus === 'synced' ? 'income' : 'neutral'} className="mt-0.5 text-[10px]">
                      {tx.syncStatus}
                    </Badge>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {/* Detail Modal */}
      <Modal open={Boolean(selectedTx)} onClose={() => setSelectedTx(null)} title={t('transactions.detailTitle')}>
        {selectedTx && (
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t('transactions.type')}</span>
              <span className="font-medium">{txTypeLabel(selectedTx.type, t)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t('transactions.amount')}</span>
              <span className="font-bold tabular-nums">{formatLKR(selectedTx.amountMinor, language)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t('transactions.date')}</span>
              <span>{formatDisplayDate(selectedTx.transactionDate, language)}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">{t('transactions.description')}</span>
              <span className="text-right">{selectedTx.description || '—'}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Version / Sync</span>
              <span>v{selectedTx.version} • {selectedTx.syncStatus}</span>
            </div>
            <div className="pt-4 border-t border-border flex items-center justify-end gap-2">
              <Link to={`/transactions/${selectedTx.id}/edit`}>
                <Button variant="secondary" size="sm">
                  <Edit2 size={14} />
                  {t('common.edit')}
                </Button>
              </Link>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  setDeleteTarget(selectedTx);
                  setSelectedTx(null);
                }}
              >
                <Trash2 size={14} />
                {t('common.delete')}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t('transactions.delete')}
        message={t('transactions.deleteConfirm')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteTransaction(deleteTarget.id);
            toast.success(t('transactions.deletedToast'));
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
