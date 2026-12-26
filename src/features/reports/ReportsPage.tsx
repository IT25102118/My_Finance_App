import { useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useFinanceStore } from '@/stores/financeStore';
import { useUIStore } from '@/stores/uiStore';
import {
  computeCategoryBreakdown,
  computeFinancialSummary,
  countsAsExpense,
  countsAsIncome,
} from '@/lib/financeEngine';
import {
  exportReportElementToPdf,
  exportReportToExcel,
  filterTransactionsByDateRange,
  formatReportLineAmount,
} from '@/services/exportService';
import { formatLKR, fromMinorUnits } from '@/utils/money';
import { addDays, formatDisplayDate, monthKeyOf, todayColombo } from '@/utils/date';
import { Button, Card, Input, Label } from '@/components/ui/primitives';
import { txTypeLabel } from '@/utils/txLabels';

type Preset = 'daily' | 'weekly' | 'monthly' | 'annual';

export function ReportsPage() {
  const { t } = useTranslation();
  const language = useUIStore((s) => s.language);
  const dataset = useFinanceStore((s) => s.dataset);
  const reportRef = useRef<HTMLDivElement>(null);

  const today = todayColombo();
  const [preset, setPreset] = useState<Preset>('monthly');
  const [fromDate, setFromDate] = useState(`${monthKeyOf(today)}-01`);
  const [toDate, setToDate] = useState(today);
  const [exporting, setExporting] = useState(false);

  const applyPreset = (p: Preset) => {
    setPreset(p);
    if (p === 'daily') {
      setFromDate(today);
      setToDate(today);
    } else if (p === 'weekly') {
      setFromDate(addDays(today, -6));
      setToDate(today);
    } else if (p === 'monthly') {
      setFromDate(`${monthKeyOf(today)}-01`);
      setToDate(today);
    } else {
      setFromDate(`${today.slice(0, 4)}-01-01`);
      setToDate(today);
    }
  };

  const summary = useMemo(() => computeFinancialSummary(dataset, monthKeyOf(toDate), today), [dataset, toDate, today]);
  const filteredTx = useMemo(() => filterTransactionsByDateRange(dataset.transactions, fromDate, toDate), [dataset.transactions, fromDate, toDate]);
  const categoryBreakdown = useMemo(() => computeCategoryBreakdown(dataset, fromDate, toDate), [dataset, fromDate, toDate]);

  const periodTotals = useMemo(() => {
    let incomeMinor = 0;
    let expenseMinor = 0;
    for (const tx of filteredTx) {
      if (countsAsIncome(tx)) incomeMinor += tx.amountMinor;
      if (countsAsExpense(tx)) expenseMinor += tx.amountMinor;
    }
    return { incomeMinor, expenseMinor, netMinor: incomeMinor - expenseMinor };
  }, [filteredTx]);

  const catChartData = categoryBreakdown.slice(0, 8).map((c) => ({
    name: c.name.length > 14 ? `${c.name.slice(0, 12)}…` : c.name,
    amount: fromMinorUnits(c.totalMinor),
  }));

  const catMap = useMemo(() => new Map(dataset.categories.map((c) => [c.id, c])), [dataset.categories]);

  const handleExcel = async () => {
    setExporting(true);
    try {
      await exportReportToExcel(dataset, summary, { fromDate, toDate, label: preset }, language);
      toast.success(t('reports.exportSuccess'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Excel export failed.');
    } finally {
      setExporting(false);
    }
  };

  const handlePdf = async () => {
    if (!reportRef.current) return;
    setExporting(true);
    try {
      await exportReportElementToPdf(reportRef.current, `my-finance-report-${fromDate}-to-${toDate}.pdf`);
      toast.success(t('reports.exportSuccess'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{t('reports.title')}</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={handleExcel} disabled={exporting}>
            <FileSpreadsheet size={16} className="text-income" />
            {t('reports.exportExcel')}
          </Button>
          <Button variant="secondary" size="sm" onClick={handlePdf} disabled={exporting}>
            <FileText size={16} className="text-expense" />
            {t('reports.exportPdf')}
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer size={16} />
            {t('reports.printReport')}
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="no-print p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          {(['daily', 'weekly', 'monthly', 'annual'] as Preset[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => applyPreset(p)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-medium border ${
                preset === p
                  ? 'bg-primary/15 border-primary text-primary'
                  : 'bg-surface border-border text-muted-foreground'
              }`}
            >
              {t(`reports.${p}` as never)}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label htmlFor="rep-from">{t('reports.fromDate')}</Label>
            <Input id="rep-from" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="rep-to">{t('reports.toDate')}</Label>
            <Input id="rep-to" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
        </div>
      </Card>

      {/* Printable / PDF-exportable Report Surface */}
      <div
        ref={reportRef}
        className="space-y-4 rounded-card border border-border bg-surface p-5 sm:p-6 print:border-0 print:bg-white print:text-black"
      >
        <div className="flex items-start justify-between border-b border-border pb-4">
          <div>
            <h2 className="text-lg font-bold">{t('app.name')} — {t('reports.summary')}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {formatDisplayDate(fromDate, language)} – {formatDisplayDate(toDate, language)}
            </p>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {t('reports.generatedOn')}: {formatDisplayDate(today, language)}
          </p>
        </div>

        {/* Period & Net Worth KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">{t('transactions.income')}</p>
            <p className="text-lg font-bold text-income tabular-nums">{formatLKR(periodTotals.incomeMinor, language)}</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">{t('transactions.expense')}</p>
            <p className="text-lg font-bold text-expense tabular-nums">{formatLKR(periodTotals.expenseMinor, language)}</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">{t('reports.cashFlow')}</p>
            <p className={`text-lg font-bold tabular-nums ${periodTotals.netMinor >= 0 ? 'text-income' : 'text-expense'}`}>
              {formatLKR(periodTotals.netMinor, language, { showSign: true })}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">{t('dashboard.netWorth')}</p>
            <p className="text-lg font-bold tabular-nums text-primary">{formatLKR(summary.netWorthMinor, language)}</p>
          </div>
        </div>

        {/* Category Breakdown Chart */}
        {catChartData.length > 0 && (
          <div className="no-print h-56 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={catChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
                <XAxis dataKey="name" fontSize={11} stroke="var(--text-secondary)" />
                <YAxis fontSize={11} stroke="var(--text-secondary)" width={52} />
                <Tooltip />
                <Bar dataKey="amount" fill="var(--emerald-primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Balance Statement */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="space-y-2 text-xs">
            <h3 className="text-sm font-semibold">{t('reports.netWorth')}</h3>
            <Row label={t('dashboard.cashInHand')} value={formatLKR(summary.cashBalanceMinor, language)} />
            <Row label={t('dashboard.savingsBalance')} value={formatLKR(summary.savingsBalanceMinor, language)} />
            <Row label={t('dashboard.moneyReceivable')} value={formatLKR(summary.totalMoneyReceivableMinor, language)} />
            <Row label={t('dashboard.creditCardDue')} value={`-${formatLKR(summary.totalCardOutstandingMinor, language)}`} />
            <Row label={t('dashboard.moneyOwed')} value={`-${formatLKR(summary.totalMoneyOwedMinor, language)}`} />
            <div className="border-t border-border pt-2 flex justify-between font-bold text-sm">
              <span>{t('dashboard.netWorth')}</span>
              <span className="tabular-nums">{formatLKR(summary.netWorthMinor, language)}</span>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <h3 className="text-sm font-semibold">{t('reports.categories')}</h3>
            {categoryBreakdown.length === 0 ? (
              <p className="text-muted-foreground">{t('dashboard.noExpensesThisMonth')}</p>
            ) : (
              categoryBreakdown.map((c) => (
                <Row
                  key={c.name}
                  label={`${c.name} (${c.percent}%)`}
                  value={formatLKR(c.totalMinor, language)}
                />
              ))
            )}
          </div>
        </div>

        {/* Filtered Transactions Table */}
        <div className="pt-4 border-t border-border">
          <h3 className="text-sm font-semibold mb-2">{t('nav.transactions')} ({filteredTx.length})</h3>
          {filteredTx.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t('dashboard.noTransactions')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">Description</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredTx.slice(0, 50).map((tx) => {
                    const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
                    return (
                      <tr key={tx.id}>
                        <td className="py-2 pr-3 whitespace-nowrap">{tx.transactionDate}</td>
                        <td className="py-2 pr-3">{(language === 'si' && cat?.nameSi ? cat.nameSi : cat?.name) ?? txTypeLabel(tx.type, t)}</td>
                        <td className="py-2 pr-3">{tx.description || '—'}</td>
                        <td className="py-2 text-right tabular-nums whitespace-nowrap font-medium">
                          {formatReportLineAmount(tx, language)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <p className="no-print text-[11px] text-muted-foreground flex items-center gap-1.5">
        <Download size={13} />
        Sinhala Unicode text renders cleanly in PDF exports via bundled Noto Sans Sinhala font shaping. Excel exports sanitize formula prefixes automatically.
      </p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted-foreground truncate">{label}</span>
      <span className="tabular-nums font-medium shrink-0">{value}</span>
    </div>
  );
}
