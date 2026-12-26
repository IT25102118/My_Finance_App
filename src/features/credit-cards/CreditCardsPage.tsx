import React, { useMemo, useState } from 'react';
import { CreditCard as CardIcon, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useFinanceStore } from '@/stores/financeStore';
import { useUIStore } from '@/stores/uiStore';
import { computeFinancialSummary } from '@/lib/financeEngine';
import { formatLKR, toMinorUnits } from '@/utils/money';
import { todayColombo } from '@/utils/date';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Input, Label, Modal, Select } from '@/components/ui/primitives';

export function CreditCardsPage() {
  const { t } = useTranslation();
  const language = useUIStore((s) => s.language);
  const dataset = useFinanceStore((s) => s.dataset);
  const addCreditCard = useFinanceStore((s) => s.addCreditCard);
  const deleteCreditCard = useFinanceStore((s) => s.deleteCreditCard);
  const recordCardPayment = useFinanceStore((s) => s.recordCardPayment);

  const summary = useMemo(() => computeFinancialSummary(dataset), [dataset]);
  const wallets = useMemo(() => dataset.wallets.filter((w) => !w.deletedAt), [dataset.wallets]);

  const [addOpen, setAddOpen] = useState(false);
  const [nickname, setNickname] = useState('');
  const [lastFour, setLastFour] = useState('');
  const [limit, setLimit] = useState('');
  const [opening, setOpening] = useState('0');
  const [stmtDay, setStmtDay] = useState('15');
  const [dueDay, setDueDay] = useState('5');
  const [minPay, setMinPay] = useState('0');

  const [payCardId, setPayCardId] = useState<string | null>(null);
  const [payWalletId, setPayWalletId] = useState(wallets[0]?.id ?? '');
  const [payAmount, setPayAmount] = useState('');
  const [feeAmount, setFeeAmount] = useState('0');
  const [payDate, setPayDate] = useState(todayColombo());
  const [payNote, setPayNote] = useState('');

  const [deleteId, setDeleteId] = useState<string | null>(null);

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addCreditCard({
        nickname,
        lastFourDigits: lastFour.replace(/\D/g, '').slice(0, 4),
        creditLimitMinor: toMinorUnits(limit),
        openingBalanceMinor: toMinorUnits(opening || '0'),
        statementDay: Math.min(28, Math.max(1, Number(stmtDay) || 15)),
        dueDay: Math.min(28, Math.max(1, Number(dueDay) || 5)),
        minimumPaymentMinor: toMinorUnits(minPay || '0'),
        color: '#247F66',
      });
      toast.success(language === 'si' ? 'කාඩ්පත සුරකින ලදී.' : 'Credit card saved.');
      setAddOpen(false);
      setNickname('');
      setLastFour('');
      setLimit('');
      setOpening('0');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.invalidAmount'));
    }
  };

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payCardId) return;
    try {
      await recordCardPayment({
        creditCardId: payCardId,
        walletId: payWalletId || wallets[0]?.id || '',
        amountMinor: toMinorUnits(payAmount || '0'),
        feeMinor: toMinorUnits(feeAmount || '0'),
        date: payDate,
        note: payNote,
      });
      toast.success(language === 'si' ? 'කාඩ් ගෙවීම සටහන් කෙරිණි.' : 'Card payment recorded.');
      setPayCardId(null);
      setPayAmount('');
      setFeeAmount('0');
      setPayNote('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment failed.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{t('cards.title')}</h1>
          <p className="text-xs text-muted-foreground">{t('cards.paymentRule')}</p>
        </div>
        <Button onClick={() => setAddOpen(true)}>
          <Plus size={18} />
          {t('cards.addCard')}
        </Button>
      </div>

      <div className="rounded-xl border border-primary/25 bg-primary/10 px-4 py-3 text-xs flex items-center gap-2">
        <ShieldAlert size={16} className="text-primary shrink-0" />
        <span>{t('cards.securityNotice')}</span>
      </div>

      {summary.cardSummaries.length === 0 ? (
        <EmptyState
          icon={<CardIcon size={22} />}
          title={t('cards.empty')}
          action={<Button onClick={() => setAddOpen(true)}>{t('cards.addCard')}</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {summary.cardSummaries.map(({ card, outstandingMinor, availableCreditMinor, utilizationPercent }) => (
            <Card key={card.id} className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="h-10 w-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
                    <CardIcon size={20} />
                  </span>
                  <div>
                    <p className="font-semibold text-sm">{card.nickname}</p>
                    <p className="text-xs text-muted-foreground">
                      {card.lastFourDigits ? `•••• ${card.lastFourDigits}` : 'Credit Card'} • Due day {card.dueDay}
                    </p>
                  </div>
                </div>
                <Badge tone={utilizationPercent >= 80 ? 'expense' : utilizationPercent >= 50 ? 'warning' : 'emerald'}>
                  {utilizationPercent}%
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-muted-foreground">{t('cards.outstanding')}</p>
                  <p className="text-lg font-bold tabular-nums text-warning">{formatLKR(outstandingMinor, language)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">{t('cards.available')}</p>
                  <p className="text-lg font-bold tabular-nums text-income">{formatLKR(availableCreditMinor, language)}</p>
                </div>
              </div>

              <div className="h-2 rounded-full bg-surface border border-border overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, utilizationPercent)}%`,
                    backgroundColor:
                      utilizationPercent >= 80
                        ? 'var(--color-expense)'
                        : utilizationPercent >= 50
                          ? 'var(--color-warning)'
                          : 'var(--emerald-primary)',
                  }}
                />
              </div>

              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{t('cards.limit')}: {formatLKR(card.creditLimitMinor, language)}</span>
                <span>Min: {formatLKR(card.minimumPaymentMinor, language)}</span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    setPayCardId(card.id);
                    setPayWalletId(wallets[0]?.id ?? '');
                  }}
                >
                  {t('cards.recordPayment')}
                </Button>
                <Button variant="ghost" size="icon" onClick={() => setDeleteId(card.id)} aria-label={t('common.delete')}>
                  <Trash2 size={16} className="text-expense" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Add Card Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title={t('cards.addCard')}>
        <form onSubmit={handleAddCard} className="space-y-3">
          <div>
            <Label htmlFor="cc-nick">{t('cards.nickname')}</Label>
            <Input id="cc-nick" required value={nickname} onChange={(e) => setNickname(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="cc-last4">{t('cards.lastFour')}</Label>
              <Input
                id="cc-last4"
                inputMode="numeric"
                maxLength={4}
                placeholder="1234"
                value={lastFour}
                onChange={(e) => setLastFour(e.target.value.replace(/\D/g, '').slice(0, 4))}
              />
            </div>
            <div>
              <Label htmlFor="cc-limit">{t('cards.limit')}</Label>
              <Input id="cc-limit" type="number" step="0.01" min="1" required value={limit} onChange={(e) => setLimit(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="cc-open">{t('cards.openingOutstanding')}</Label>
              <Input id="cc-open" type="number" step="0.01" min="0" value={opening} onChange={(e) => setOpening(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="cc-min">{t('cards.minPayment')}</Label>
              <Input id="cc-min" type="number" step="0.01" min="0" value={minPay} onChange={(e) => setMinPay(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="cc-stmt">{t('cards.statementDay')}</Label>
              <Input id="cc-stmt" type="number" min="1" max="28" required value={stmtDay} onChange={(e) => setStmtDay(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="cc-due">{t('cards.dueDay')}</Label>
              <Input id="cc-due" type="number" min="1" max="28" required value={dueDay} onChange={(e) => setDueDay(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setAddOpen(false)}>{t('common.cancel')}</Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>

      {/* Card Repayment Modal */}
      <Modal open={Boolean(payCardId)} onClose={() => setPayCardId(null)} title={t('cards.recordPayment')}>
        <form onSubmit={handlePayment} className="space-y-3">
          <p className="text-xs text-muted-foreground">{t('cards.paymentRule')}</p>
          <div>
            <Label htmlFor="cp-wallet">{t('transactions.wallet')}</Label>
            <Select id="cp-wallet" value={payWalletId} onChange={(e) => setPayWalletId(e.target.value)}>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({formatLKR(summary.walletBalances[w.id] ?? 0, language)})
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="cp-amt">Principal (LKR)</Label>
              <Input id="cp-amt" type="number" step="0.01" min="0" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="cp-fee">Interest / Fee (LKR)</Label>
              <Input id="cp-fee" type="number" step="0.01" min="0" value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} />
            </div>
          </div>
          <div>
            <Label htmlFor="cp-date">{t('transactions.date')}</Label>
            <Input id="cp-date" type="date" required value={payDate} onChange={(e) => setPayDate(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="cp-note">{t('transactions.description')}</Label>
            <Input id="cp-note" value={payNote} onChange={(e) => setPayNote(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setPayCardId(null)}>{t('common.cancel')}</Button>
            <Button type="submit">{t('cards.recordPayment')}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title={t('common.delete')}
        message="Delete this credit card? Transaction history remains preserved."
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setDeleteId(null)}
        onConfirm={async () => {
          if (deleteId) await deleteCreditCard(deleteId);
          setDeleteId(null);
        }}
      />
    </div>
  );
}
