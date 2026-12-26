import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CreditCard,
  HandCoins,
  PiggyBank,
  Plus,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFinanceStore } from '@/stores/financeStore';
import { useUIStore } from '@/stores/uiStore';
import {
  computeCategoryBreakdown,
  computeFinancialSummary,
  computeMonthlyTrend,
  countsAsExpense,
  countsAsIncome,
  getActiveTransactions,
} from '@/lib/financeEngine';
import { getUpcomingReminders } from '@/services/reminderService';
import { formatLKR, fromMinorUnits } from '@/utils/money';
import { formatDisplayDate, formatMonthLabel, monthKeyOf, shiftMonthKey, todayColombo } from '@/utils/date';
import { Badge, Button, Card, EmptyState } from '@/components/ui/primitives';
import { CategoryIcon } from '@/components/shared/CategoryIcon';
import { txTypeLabel } from '@/utils/txLabels';

export function DashboardPage() {
  const { t } = useTranslation();
  const language = useUIStore((s) => s.language);
  const dataset = useFinanceStore((s) => s.dataset);

  const today = todayColombo();
  const currentMonth = monthKeyOf(today);

  const summary = useMemo(() => computeFinancialSummary(dataset, currentMonth, today), [dataset, currentMonth, today]);

  const recentTx = useMemo(
    () =>
      getActiveTransactions(dataset.transactions)
        .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6),
    [dataset.transactions],
  );

  const months = useMemo(
    () => [-5, -4, -3, -2, -1, 0].map((d) => shiftMonthKey(currentMonth, d)),
    [currentMonth],
  );

  const trendData = useMemo(
    () =>
      computeMonthlyTrend(dataset.transactions, months).map((m) => ({
        name: formatMonthLabel(m.monthKey, language).split(' ')[0].slice(0, 3),
        income: fromMinorUnits(m.incomeMinor),
        expense: fromMinorUnits(m.expenseMinor),
      })),
    [dataset.transactions, months, language],
  );

  const categoryBreakdown = useMemo(
    () => computeCategoryBreakdown(dataset, `${currentMonth}-01`, `${currentMonth}-31`),
    [dataset, currentMonth],
  );

  const upcoming = useMemo(() => getUpcomingReminders(dataset.reminders, today), [dataset.reminders, today]);
  const catMap = useMemo(() => new Map(dataset.categories.map((c) => [c.id, c])), [dataset.categories]);

  const hasTrendData = trendData.some((d) => d.income > 0 || d.expense > 0);
  const overallBudget = summary.budgetSummaries.find((b) => b.budget.categoryId === null);

  return (
    <div className="space-y-5">
      {/* Hero Net Worth & Liquid Assets Card */}
      <Card className="p-5 sm:p-6 bg-card border-primary/25">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              {t('dashboard.netWorth')}
            </p>
            <p className="mt-1 text-3xl sm:text-4xl font-bold tabular-nums text-foreground">
              {formatLKR(summary.netWorthMinor, language)}
            </p>
            <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
              {t('dashboard.totalLiquidAssets')}:{' '}
              <span className="text-primary font-semibold">
                {formatLKR(summary.totalLiquidAssetsMinor, language)}
              </span>
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 w-full sm:w-auto">
            <Link
              to="/transactions/new?type=income"
              className="flex flex-col sm:flex-row items-center justify-center gap-1.5 min-h-[48px] px-3 rounded-xl bg-income/15 border border-income/30 text-income text-xs font-semibold hover:bg-income/20 transition-colors"
            >
              <ArrowDownLeft size={16} />
              <span className="text-center leading-tight">{t('dashboard.addIncome')}</span>
            </Link>
            <Link
              to="/transactions/new?type=expense"
              className="flex flex-col sm:flex-row items-center justify-center gap-1.5 min-h-[48px] px-3 rounded-xl bg-expense/15 border border-expense/30 text-expense text-xs font-semibold hover:bg-expense/20 transition-colors"
            >
              <ArrowUpRight size={16} />
              <span className="text-center leading-tight">{t('dashboard.addExpense')}</span>
            </Link>
            <Link
              to="/wallets?tab=transfer"
              className="flex flex-col sm:flex-row items-center justify-center gap-1.5 min-h-[48px] px-3 rounded-xl bg-primary/15 border border-primary/30 text-primary text-xs font-semibold hover:bg-primary/20 transition-colors"
            >
              <ArrowLeftRight size={16} />
              <span className="text-center leading-tight">{t('dashboard.transferMoney')}</span>
            </Link>
          </div>
        </div>
      </Card>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          label={t('dashboard.cashInHand')}
          value={formatLKR(summary.cashBalanceMinor, language)}
          icon={<Wallet size={18} className="text-primary" />}
          to="/wallets"
        />
        <MetricCard
          label={t('dashboard.savingsBalance')}
          value={formatLKR(summary.savingsBalanceMinor, language)}
          icon={<PiggyBank size={18} className="text-primary" />}
          to="/savings"
        />
        <MetricCard
          label={t('dashboard.monthlyIncome')}
          value={formatLKR(summary.monthlyIncomeMinor, language)}
          valueClass="text-income"
          icon={<ArrowDownLeft size={18} className="text-income" />}
          to="/transactions"
        />
        <MetricCard
          label={t('dashboard.monthlyExpense')}
          value={formatLKR(summary.monthlyExpenseMinor, language)}
          valueClass="text-expense"
          icon={<ArrowUpRight size={18} className="text-expense" />}
          to="/transactions"
        />
      </div>

      {/* Secondary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          label={t('dashboard.netCashFlow')}
          value={formatLKR(summary.netMonthlyCashFlowMinor, language, { showSign: true })}
          valueClass={summary.netMonthlyCashFlowMinor >= 0 ? 'text-income' : 'text-expense'}
          icon={<TrendingUp size={18} className="text-info" />}
          to="/reports"
        />
        <MetricCard
          label={t('dashboard.creditCardDue')}
          value={formatLKR(summary.totalCardOutstandingMinor, language)}
          valueClass={summary.totalCardOutstandingMinor > 0 ? 'text-warning' : ''}
          icon={<CreditCard size={18} className="text-warning" />}
          to="/credit-cards"
        />
        <MetricCard
          label={t('dashboard.moneyOwed')}
          value={formatLKR(summary.totalMoneyOwedMinor, language)}
          valueClass={summary.totalMoneyOwedMinor > 0 ? 'text-expense' : ''}
          icon={<HandCoins size={18} className="text-expense" />}
          to="/loans"
        />
        <MetricCard
          label={t('dashboard.moneyReceivable')}
          value={formatLKR(summary.totalMoneyReceivableMinor, language)}
          valueClass={summary.totalMoneyReceivableMinor > 0 ? 'text-info' : ''}
          icon={<HandCoins size={18} className="text-info" />}
          to="/loans"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-4 sm:p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">{t('dashboard.incomeVsExpense')}</h2>
            <Badge tone="neutral">{formatMonthLabel(currentMonth, language)}</Badge>
          </div>
          {hasTrendData ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--text-secondary)" fontSize={12} />
                  <YAxis stroke="var(--text-secondary)" fontSize={11} width={52} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '10px',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <Bar dataKey="income" name={t('transactions.income')} fill="var(--color-income)" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="expense" name={t('transactions.expense')} fill="var(--color-expense)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              icon={<TrendingUp size={20} />}
              title={t('dashboard.noTransactions')}
              action={
                <Link to="/transactions/new">
                  <Button size="sm">
                    <Plus size={16} />
                    {t('transactions.addTitle')}
                  </Button>
                </Link>
              }
            />
          )}
        </Card>

        <Card className="p-4 sm:p-5">
          <h2 className="text-sm font-semibold mb-4">{t('dashboard.expenseBreakdown')}</h2>
          {categoryBreakdown.length > 0 ? (
            <div>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="totalMinor"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={72}
                      paddingAngle={2}
                    >
                      {categoryBreakdown.map((entry, idx) => (
                        <Cell key={`${entry.name}-${idx}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) => formatLKR(Number(val), language)}
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '10px',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 space-y-2 max-h-36 overflow-y-auto">
                {categoryBreakdown.slice(0, 5).map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-xs gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="truncate">{item.name}</span>
                    </div>
                    <span className="tabular-nums font-medium shrink-0">
                      {item.percent}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState icon={<PiggyBank size={20} />} title={t('dashboard.noExpensesThisMonth')} />
          )}
        </Card>
      </div>

      {/* Budgets, Savings Goals, Upcoming Payments */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">{t('dashboard.budgetUtilization')}</h2>
            <Link to="/budgets" className="text-xs text-primary font-medium hover:underline">
              {t('dashboard.viewAll')}
            </Link>
          </div>
          {overallBudget ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">{t('budgets.overall')}</span>
                <span className="font-semibold tabular-nums">{overallBudget.utilizationPercent}%</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-surface overflow-hidden border border-border">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, overallBudget.utilizationPercent)}%`,
                    backgroundColor:
                      overallBudget.warningLevel === 'exceeded'
                        ? 'var(--color-expense)'
                        : overallBudget.warningLevel === 'warning'
                          ? 'var(--color-warning)'
                          : 'var(--emerald-primary)',
                  }}
                />
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                {formatLKR(overallBudget.spentMinor, language)} / {formatLKR(overallBudget.budget.limitMinor, language)}
              </p>
            </div>
          ) : summary.budgetSummaries.length > 0 ? (
            <div className="space-y-3">
              {summary.budgetSummaries.slice(0, 3).map((b) => (
                <div key={b.budget.id} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="truncate">{(b.budget.categoryId && catMap.get(b.budget.categoryId)?.name) || t('budgets.overall')}</span>
                    <span className="tabular-nums font-medium">{b.utilizationPercent}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-surface overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, b.utilizationPercent)}%`,
                        backgroundColor: b.warningLevel === 'exceeded' ? 'var(--color-expense)' : b.warningLevel === 'warning' ? 'var(--color-warning)' : 'var(--emerald-primary)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground py-4">{t('dashboard.noBudgets')}</p>
          )}
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">{t('dashboard.savingsProgress')}</h2>
            <Link to="/savings" className="text-xs text-primary font-medium hover:underline">
              {t('dashboard.viewAll')}
            </Link>
          </div>
          {summary.goalSummaries.length > 0 ? (
            <div className="space-y-3">
              {summary.goalSummaries.slice(0, 3).map((g) => (
                <div key={g.goal.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="truncate font-medium">{g.goal.name}</span>
                    <span className="tabular-nums text-primary font-semibold">{g.progressPercent}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-surface overflow-hidden border border-border">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.min(100, g.progressPercent)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-muted-foreground py-4">
              <Target size={16} className="text-primary shrink-0" />
              <span>{t('dashboard.noGoals')}</span>
            </div>
          )}
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">{t('dashboard.upcomingPayments')}</h2>
            <Link to="/reminders" className="text-xs text-primary font-medium hover:underline">
              {t('dashboard.viewAll')}
            </Link>
          </div>
          {upcoming.length > 0 ? (
            <div className="space-y-2.5">
              {upcoming.slice(0, 3).map((r) => (
                <div key={r.id} className="flex items-center justify-between text-xs gap-2">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{r.title}</p>
                    <p className="text-muted-foreground">{formatDisplayDate(r.dueDate, language)}</p>
                  </div>
                  <span className="tabular-nums font-semibold text-warning shrink-0">
                    {formatLKR(r.amountMinor, language)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground py-4">{t('dashboard.noUpcoming')}</p>
          )}
        </Card>
      </div>

      {/* Recent Transactions */}
      <Card className="p-4 sm:p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold">{t('dashboard.recentTransactions')}</h2>
          <Link to="/transactions" className="text-xs text-primary font-medium hover:underline">
            {t('dashboard.viewAll')}
          </Link>
        </div>

        {recentTx.length === 0 ? (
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
            {recentTx.map((tx) => {
              const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
              const isIn = countsAsIncome(tx);
              const isOut = countsAsExpense(tx);
              return (
                <Link
                  key={tx.id}
                  to={`/transactions/${tx.id}/edit`}
                  className="flex items-center justify-between gap-3 py-3 hover:bg-surface/50 px-2 -mx-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryIcon name={cat?.icon} color={cat?.color} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {tx.description || (language === 'si' && cat?.nameSi ? cat.nameSi : cat?.name) || txTypeLabel(tx.type, t)}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {formatDisplayDate(tx.transactionDate, language)} • {(language === 'si' && cat?.nameSi ? cat.nameSi : cat?.name) ?? txTypeLabel(tx.type, t)}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-sm font-semibold tabular-nums shrink-0 ${
                      isIn ? 'text-income' : isOut ? 'text-expense' : 'text-muted-foreground'
                    }`}
                  >
                    {isIn ? '+' : isOut ? '-' : ''}
                    {formatLKR(tx.amountMinor, language)}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

function MetricCard({
  label,
  value,
  icon,
  valueClass = '',
  to,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  valueClass?: string;
  to: string;
}) {
  return (
    <Link to={to} className="block group">
      <Card className="p-4 h-full transition-colors group-hover:border-primary/40">
        <div className="flex items-center justify-between gap-1 mb-2">
          <span className="text-[11px] sm:text-xs text-muted-foreground leading-tight">{label}</span>
          <span className="shrink-0">{icon}</span>
        </div>
        <p className={`text-base sm:text-xl font-bold tabular-nums truncate ${valueClass}`}>{value}</p>
      </Card>
    </Link>
  );
}
