import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, PiggyBank, Wallet as WalletIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useFinanceStore } from '@/stores/financeStore';
import { useUIStore } from '@/stores/uiStore';
import { computeFinancialSummary, getActiveTransactions } from '@/lib/financeEngine';
import { formatLKR, minorToInputString, toMinorUnits } from '@/utils/money';
import { formatDisplayDate, todayColombo } from '@/utils/date';
import { Button, Card, EmptyState, Input, Label, Modal, Select } from '@/components/ui/primitives';

export function WalletsPage() {
  const { t } = useTranslation();
  const language = useUIStore((s) => s.language);
  const dataset = useFinanceStore((s) => s.dataset);
  const transferBetweenWallets = useFinanceStore((s) => s.transferBetweenWallets);
  const updateWalletOpeningBalance = useFinanceStore((s) => s.updateWalletOpeningBalance);

  const summary = useMemo(() => computeFinancialSummary(dataset), [dataset]);
  const wallets = useMemo(() => dataset.wallets.filter((w) => !w.deletedAt), [dataset.wallets]);
  const cashWallet = wallets.find((w) => w.kind === 'cash');
  const savingsWallet = wallets.find((w) => w.kind === 'savings');

  const [fromId, setFromId] = useState(cashWallet?.id ?? '');
  const [toId, setToId] = useState(savingsWallet?.id ?? '');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayColombo());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const [openingWalletId, setOpeningWalletId] = useState<string | null>(null);
  const [openingValue, setOpeningValue] = useState('0');

  const transfers = useMemo(
    () =>
      getActiveTransactions(dataset.transactions)
        .filter((tx) => tx.type === 'transfer')
        .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate)),
    [dataset.transactions],
  );

  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (fromId === toId) {
      setError(t('wallets.sameWalletError'));
      return;
    }
    let minor = 0;
    try {
      minor = toMinorUnits(amount);
    } catch {
      setError(t('common.invalidAmount'));
      return;
    }
    try {
      await transferBetweenWallets({
        fromWalletId: fromId,
        toWalletId: toId,
        amountMinor: minor,
        date,
        note,
      });
      toast.success(language === 'si' ? 'මුදල් මාරුව සම්පූර්ණයි.' : 'Transfer completed.');
      setAmount('');
      setNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer failed.');
    }
  };

  const handleOpeningSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openingWalletId) return;
    try {
      const minor = toMinorUnits(openingValue || '0');
      await updateWalletOpeningBalance(openingWalletId, minor);
      toast.success(t('common.save'));
      setOpeningWalletId(null);
    } catch {
      toast.error(t('common.invalidAmount'));
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold">{t('wallets.title')}</h1>
        <p className="text-xs text-muted-foreground mt-0.5">{t('wallets.noBankNote')}</p>
      </div>

      {/* Wallet Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {wallets.map((w) => {
          const bal = summary.walletBalances[w.id] ?? 0;
          const isCash = w.kind === 'cash';
          return (
            <Card key={w.id} className="p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <span className="h-11 w-11 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
                    {isCash ? <WalletIcon size={22} /> : <PiggyBank size={22} />}
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{isCash ? t('wallets.cash') : t('wallets.savings')}</p>
                    <p className="text-xs text-muted-foreground">
                      {t('wallets.openingBalance')}: {formatLKR(w.openingBalanceMinor, language)}
                    </p>
                  </div>
                </div>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{t('wallets.currentBalance')}</p>
                <p className="text-2xl sm:text-3xl font-bold tabular-nums mt-0.5">
                  {formatLKR(bal, language)}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                className="w-fit"
                onClick={() => {
                  setOpeningWalletId(w.id);
                  setOpeningValue(minorToInputString(w.openingBalanceMinor));
                }}
              >
                {t('wallets.updateOpening')}
              </Button>
            </Card>
          );
        })}
      </div>

      {/* Atomic Transfer Form */}
      <Card className="p-5">
        <div className="flex items-center gap-2 mb-1">
          <ArrowLeftRight size={18} className="text-primary" />
          <h2 className="text-base font-semibold">{t('wallets.transferTitle')}</h2>
        </div>
        <p className="text-xs text-muted-foreground mb-4">{t('wallets.transferNote')}</p>

        <form onSubmit={handleTransfer} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <Label htmlFor="tr-from">{t('transactions.fromWallet')}</Label>
            <Select id="tr-from" value={fromId} onChange={(e) => setFromId(e.target.value)}>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.kind === 'cash' ? t('wallets.cash') : t('wallets.savings')} ({formatLKR(summary.walletBalances[w.id] ?? 0, language)})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="tr-to">{t('transactions.toWallet')}</Label>
            <Select id="tr-to" value={toId} onChange={(e) => setToId(e.target.value)}>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.kind === 'cash' ? t('wallets.cash') : t('wallets.savings')}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="tr-amount">{t('transactions.amount')}</Label>
            <Input
              id="tr-amount"
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="tr-date">{t('transactions.date')}</Label>
            <Input id="tr-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={language === 'si' ? 'විකල්ප සටහන, උදා: මාසික ඉතිරි කිරීම' : 'Optional note, e.g., Monthly savings deposit'} />
          </div>
          <Button type="submit">{t('wallets.transferNow')}</Button>
        </form>
        {error && <p className="text-xs text-expense mt-2">{error}</p>}
      </Card>

      {/* Reconciliation Summary */}
      <Card className="p-4 sm:p-5">
        <h2 className="text-sm font-semibold mb-3">{t('wallets.reconciliation')}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl bg-surface p-3 border border-border">
            <p className="text-muted-foreground">{t('dashboard.totalLiquidAssets')}</p>
            <p className="text-base font-bold tabular-nums mt-0.5">{formatLKR(summary.totalLiquidAssetsMinor, language)}</p>
          </div>
          <div className="rounded-xl bg-surface p-3 border border-border">
            <p className="text-muted-foreground">{t('savings.allocated')}</p>
            <p className="text-base font-bold tabular-nums mt-0.5 text-primary">{formatLKR(summary.totalAllocatedSavingsMinor, language)}</p>
          </div>
          <div className="rounded-xl bg-surface p-3 border border-border">
            <p className="text-muted-foreground">{t('savings.availableToAllocate')}</p>
            <p className="text-base font-bold tabular-nums mt-0.5">{formatLKR(summary.unallocatedSavingsMinor, language)}</p>
          </div>
        </div>
      </Card>

      {/* Transfer History */}
      <Card className="p-4 sm:p-5">
        <h2 className="text-sm font-semibold mb-3">{t('wallets.transferHistory')}</h2>
        {transfers.length === 0 ? (
          <EmptyState icon={<ArrowLeftRight size={20} />} title={t('wallets.noTransfers')} />
        ) : (
          <div className="divide-y divide-border">
            {transfers.map((tx) => (
              <div key={tx.id} className="py-3 flex items-center justify-between gap-2 text-sm">
                <div className="min-w-0">
                  <p className="font-medium truncate">
                    {walletMap.get(tx.walletId ?? '')?.name ?? 'Wallet'} → {walletMap.get(tx.toWalletId ?? '')?.name ?? 'Wallet'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDisplayDate(tx.transactionDate, language)} {tx.description ? `• ${tx.description}` : ''}
                  </p>
                </div>
                <span className="font-semibold tabular-nums text-primary shrink-0">
                  {formatLKR(tx.amountMinor, language)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal open={Boolean(openingWalletId)} onClose={() => setOpeningWalletId(null)} title={t('wallets.updateOpening')}>
        <form onSubmit={handleOpeningSave} className="space-y-4">
          <div>
            <Label htmlFor="op-val">{t('transactions.amount')}</Label>
            <Input
              id="op-val"
              type="number"
              step="0.01"
              min="0"
              required
              autoFocus
              value={openingValue}
              onChange={(e) => setOpeningValue(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpeningWalletId(null)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
