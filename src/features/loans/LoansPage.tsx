import React, { useMemo, useState } from 'react';
import { HandCoins, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useFinanceStore } from '@/stores/financeStore';
import { useUIStore } from '@/stores/uiStore';
import { computeFinancialSummary } from '@/lib/financeEngine';
import { formatLKR, toMinorUnits } from '@/utils/money';
import { formatDisplayDate, todayColombo } from '@/utils/date';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Input, Label, Modal, Select } from '@/components/ui/primitives';

export function LoansPage() {
  const { t } = useTranslation();
  const language = useUIStore((s) => s.language);
  const dataset = useFinanceStore((s) => s.dataset);
  const addLoan = useFinanceStore((s) => s.addLoan);
  const recordLoanPayment = useFinanceStore((s) => s.recordLoanPayment);
  const deleteLoan = useFinanceStore((s) => s.deleteLoan);

  const summary = useMemo(() => computeFinancialSummary(dataset), [dataset]);
  const wallets = useMemo(() => dataset.wallets.filter((w) => !w.deletedAt), [dataset.wallets]);

  const [addOpen, setAddOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [counterparty, setCounterparty] = useState('');
  const [direction, setDirection] = useState<'borrowed' | 'lent'>('borrowed');
  const [isPersonal, setIsPersonal] = useState(true);
  const [principal, setPrincipal] = useState('');
  const [rate, setRate] = useState('0');
  const [startDate, setStartDate] = useState(todayColombo());
  const [dueDate, setDueDate] = useState('');
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? '');

  const [payLoanId, setPayLoanId] = useState<string | null>(null);
  const [payWalletId, setPayWalletId] = useState(wallets[0]?.id ?? '');
  const [payPrincipal, setPayPrincipal] = useState('');
  const [payInterest, setPayInterest] = useState('0');
  const [payDate, setPayDate] = useState(todayColombo());
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const handleAddLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addLoan({
        title,
        counterparty,
        direction,
        isPersonalLoan: isPersonal,
        principalMinor: toMinorUnits(principal),
        interestRatePercent: Number(rate) || 0,
        startDate,
        dueDate: dueDate || null,
        walletId: walletId || wallets[0]?.id || '',
      });
      toast.success(t('common.save'));
      setAddOpen(false);
      setTitle('');
      setCounterparty('');
      setPrincipal('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.invalidAmount'));
    }
  };

  const handleRepay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payLoanId) return;
    try {
      await recordLoanPayment({
        loanId: payLoanId,
        walletId: payWalletId || wallets[0]?.id || '',
        principalMinor: toMinorUnits(payPrincipal || '0'),
        interestMinor: toMinorUnits(payInterest || '0'),
        date: payDate,
      });
      toast.success(t('loans.recordRepayment'));
      setPayLoanId(null);
      setPayPrincipal('');
      setPayInterest('0');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Repayment failed.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{t('loans.title')}</h1>
          <p className="text-xs text-muted-foreground">{t('loans.ruleNote')}</p>
        </div>
        <Button onClick={() => setAddOpen(true)}>
          <Plus size={18} />
          {t('loans.addLoan')}
        </Button>
      </div>

      {/* Summary totals */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">{t('dashboard.moneyOwed')}</p>
          <p className="text-xl font-bold tabular-nums text-expense mt-0.5">
            {formatLKR(summary.totalMoneyOwedMinor, language)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">{t('dashboard.moneyReceivable')}</p>
          <p className="text-xl font-bold tabular-nums text-info mt-0.5">
            {formatLKR(summary.totalMoneyReceivableMinor, language)}
          </p>
        </Card>
      </div>

      {summary.loanSummaries.length === 0 ? (
        <EmptyState
          icon={<HandCoins size={22} />}
          title={t('loans.empty')}
          action={<Button onClick={() => setAddOpen(true)}>{t('loans.addLoan')}</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {summary.loanSummaries.map((s) => {
            const tone =
              s.status === 'completed'
                ? 'income'
                : s.status === 'overdue'
                  ? 'expense'
                  : s.status === 'partially_paid'
                    ? 'warning'
                    : 'info';
            return (
              <Card key={s.loan.id} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm">{s.loan.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {s.loan.direction === 'borrowed' ? t('loans.borrowed') : t('loans.lent')} • {s.loan.counterparty}
                    </p>
                  </div>
                  <Badge tone={tone}>{t(`loans.status.${s.status}` as never)}</Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="text-muted-foreground">{t('loans.remaining')}</p>
                    <p className="text-lg font-bold tabular-nums">{formatLKR(s.remainingPrincipalMinor, language)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">{t('loans.paidPrincipal')}</p>
                    <p className="text-sm font-semibold tabular-nums mt-1">{formatLKR(s.paidPrincipalMinor, language)}</p>
                  </div>
                </div>

                <div className="h-2 rounded-full bg-surface border border-border overflow-hidden">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, s.progressPercent)}%` }} />
                </div>

                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{t('loans.paidInterest')}: {formatLKR(s.paidInterestMinor, language)}</span>
                  <span>{s.loan.dueDate ? formatDisplayDate(s.loan.dueDate, language) : 'No due date'}</span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-border">
                  {s.status !== 'completed' ? (
                    <Button
                      size="sm"
                      onClick={() => {
                        setPayLoanId(s.loan.id);
                        setPayWalletId(wallets[0]?.id ?? '');
                      }}
                    >
                      {t('loans.recordRepayment')}
                    </Button>
                  ) : (
                    <Badge tone="income">{t('common.completed')}</Badge>
                  )}
                  <Button variant="ghost" size="icon" onClick={() => setDeleteId(s.loan.id)} aria-label={t('common.delete')}>
                    <Trash2 size={16} className="text-expense" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add Loan Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title={t('loans.addLoan')}>
        <form onSubmit={handleAddLoan} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant={direction === 'borrowed' ? 'primary' : 'secondary'} onClick={() => setDirection('borrowed')}>
              {t('loans.borrowed')}
            </Button>
            <Button type="button" variant={direction === 'lent' ? 'primary' : 'secondary'} onClick={() => setDirection('lent')}>
              {t('loans.lent')}
            </Button>
          </div>
          <div>
            <Label htmlFor="ln-title">{t('loans.loanTitle')}</Label>
            <Input id="ln-title" required value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="ln-cp">{t('loans.counterparty')}</Label>
            <Input id="ln-cp" required value={counterparty} onChange={(e) => setCounterparty(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ln-p">{t('loans.principal')}</Label>
              <Input id="ln-p" type="number" step="0.01" min="1" required value={principal} onChange={(e) => setPrincipal(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="ln-rate">{t('loans.interestRate')}</Label>
              <Input id="ln-rate" type="number" step="0.01" min="0" value={rate} onChange={(e) => setRate(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ln-start">{t('loans.startDate')}</Label>
              <Input id="ln-start" type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="ln-due">{t('loans.dueDate')}</Label>
              <Input id="ln-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>
          <div>
            <Label htmlFor="ln-wallet">{t('transactions.wallet')}</Label>
            <Select id="ln-wallet" value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </Select>
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={isPersonal} onChange={(e) => setIsPersonal(e.target.checked)} />
            {t('loans.personal')}
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setAddOpen(false)}>{t('common.cancel')}</Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>

      {/* Repayment Modal */}
      <Modal open={Boolean(payLoanId)} onClose={() => setPayLoanId(null)} title={t('loans.recordRepayment')}>
        <form onSubmit={handleRepay} className="space-y-3">
          <div>
            <Label htmlFor="lr-wallet">{t('transactions.wallet')}</Label>
            <Select id="lr-wallet" value={payWalletId} onChange={(e) => setPayWalletId(e.target.value)}>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="lr-p">Principal (LKR)</Label>
              <Input id="lr-p" type="number" step="0.01" min="0" value={payPrincipal} onChange={(e) => setPayPrincipal(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="lr-i">{t('loans.interestAmount')}</Label>
              <Input id="lr-i" type="number" step="0.01" min="0" value={payInterest} onChange={(e) => setPayInterest(e.target.value)} />
            </div>
          </div>
          <div>
            <Label htmlFor="lr-date">{t('transactions.date')}</Label>
            <Input id="lr-date" type="date" required value={payDate} onChange={(e) => setPayDate(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setPayLoanId(null)}>{t('common.cancel')}</Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title={t('common.delete')}
        message="Delete this loan record?"
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setDeleteId(null)}
        onConfirm={async () => {
          if (deleteId) await deleteLoan(deleteId);
          setDeleteId(null);
        }}
      />
    </div>
  );
}
