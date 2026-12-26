import type {
  ComputedBudgetSummary,
  ComputedCardSummary,
  ComputedGoalSummary,
  ComputedLoanSummary,
  FinanceDataset,
  FinancialSummary,
  LoanStatus,
  MonthKey,
  Transaction,
  UUID,
} from '@/types/finance';
import { diffDays, monthKeyOf, todayColombo } from '@/utils/date';
import { percentOf } from '@/utils/money';

/**
 * Deduplicates transactions by operationId (keeping the latest version) and excludes tombstones.
 * Rule 14: Duplicate synchronization must never create duplicate transactions.
 */
export function getActiveTransactions(transactions: Transaction[]): Transaction[] {
  const byOp = new Map<string, Transaction>();
  for (const tx of transactions) {
    const key = tx.operationId || tx.id;
    const prev = byOp.get(key);
    if (!prev || tx.version > prev.version || (tx.version === prev.version && tx.updatedAt > prev.updatedAt)) {
      byOp.set(key, tx);
    }
  }
  return Array.from(byOp.values()).filter((tx) => tx.deletedAt === null);
}

/**
 * Returns true if the transaction counts toward current-period Income totals.
 * Rules 1, 7, 10, 11
 */
export function countsAsIncome(tx: Transaction): boolean {
  return tx.type === 'income' || tx.type === 'loan_interest_received';
}

/**
 * Returns true if the transaction counts toward current-period Expense totals and Budgets.
 * Rules 2, 3, 4, 5, 6, 8, 9, 11
 */
export function countsAsExpense(tx: Transaction): boolean {
  return (
    tx.type === 'expense' ||
    tx.type === 'card_fee_interest' ||
    tx.type === 'loan_interest_paid'
  );
}

/**
 * Pure ledger engine computing every wallet, credit card, loan, budget, savings goal,
 * monthly cash flow, and net worth figure in exact integer minor units (LKR cents).
 */
export function computeFinancialSummary(
  dataset: FinanceDataset,
  activeMonth: MonthKey = monthKeyOf(),
  today = todayColombo(),
): FinancialSummary {
  const activeWallets = dataset.wallets.filter((w) => w.deletedAt === null);
  const activeCards = dataset.creditCards.filter((c) => c.deletedAt === null);
  const activeLoans = dataset.loans.filter((l) => l.deletedAt === null);
  const activeLoanPayments = dataset.loanPayments.filter((p) => p.deletedAt === null);
  const activeBudgets = dataset.budgets.filter((b) => b.deletedAt === null && b.monthKey === activeMonth);
  const activeGoals = dataset.savingsGoals.filter((g) => g.deletedAt === null);
  const activeAllocations = dataset.savingsAllocations.filter((a) => a.deletedAt === null);
  const activeTx = getActiveTransactions(dataset.transactions);

  const walletBalances: Record<UUID, number> = {};
  for (const w of activeWallets) {
    walletBalances[w.id] = w.openingBalanceMinor;
  }

  const cardOutstanding: Record<UUID, number> = {};
  for (const c of activeCards) {
    cardOutstanding[c.id] = c.openingBalanceMinor;
  }

  const loanPaidPrincipal: Record<UUID, number> = {};
  const loanPaidInterest: Record<UUID, number> = {};
  for (const l of activeLoans) {
    loanPaidPrincipal[l.id] = 0;
    loanPaidInterest[l.id] = 0;
  }

  let monthlyIncomeMinor = 0;
  let monthlyExpenseMinor = 0;

  const monthlyCategoryExpense: Record<UUID, number> = {};

  for (const tx of activeTx) {
    const isCurrentMonth = tx.transactionDate.slice(0, 7) === activeMonth;

    switch (tx.type) {
      case 'opening_balance':
        // Rule 11: opening balance does not count as current-period income/expense.
        if (tx.walletId && tx.walletId in walletBalances) {
          walletBalances[tx.walletId] += tx.amountMinor;
        }
        break;

      case 'income':
        // Rule 1
        if (tx.walletId && tx.walletId in walletBalances) {
          walletBalances[tx.walletId] += tx.amountMinor;
        }
        if (isCurrentMonth) monthlyIncomeMinor += tx.amountMinor;
        break;

      case 'expense':
        // Rule 2 & Rule 5
        if (tx.creditCardId && tx.creditCardId in cardOutstanding) {
          cardOutstanding[tx.creditCardId] += tx.amountMinor;
        } else if (tx.walletId && tx.walletId in walletBalances) {
          walletBalances[tx.walletId] -= tx.amountMinor;
        }
        if (isCurrentMonth) {
          monthlyExpenseMinor += tx.amountMinor;
          if (tx.categoryId) {
            monthlyCategoryExpense[tx.categoryId] = (monthlyCategoryExpense[tx.categoryId] ?? 0) + tx.amountMinor;
          }
        }
        break;

      case 'transfer':
        // Rules 3 & 4: atomic transfer, no income/expense/budget impact
        if (tx.walletId && tx.toWalletId && tx.walletId !== tx.toWalletId) {
          if (tx.walletId in walletBalances) walletBalances[tx.walletId] -= tx.amountMinor;
          if (tx.toWalletId in walletBalances) walletBalances[tx.toWalletId] += tx.amountMinor;
        }
        break;

      case 'card_payment':
        // Rule 6: principal repayment reduces wallet and liability; NOT an expense again
        if (tx.walletId && tx.walletId in walletBalances) {
          walletBalances[tx.walletId] -= tx.amountMinor;
        }
        if (tx.creditCardId && tx.creditCardId in cardOutstanding) {
          cardOutstanding[tx.creditCardId] -= tx.amountMinor;
        }
        break;

      case 'card_fee_interest':
        // Rule 6: interest and fees count as expenses separately
        if (tx.creditCardId && tx.creditCardId in cardOutstanding) {
          cardOutstanding[tx.creditCardId] += tx.amountMinor;
        } else if (tx.walletId && tx.walletId in walletBalances) {
          walletBalances[tx.walletId] -= tx.amountMinor;
        }
        if (isCurrentMonth) {
          monthlyExpenseMinor += tx.amountMinor;
          if (tx.categoryId) {
            monthlyCategoryExpense[tx.categoryId] = (monthlyCategoryExpense[tx.categoryId] ?? 0) + tx.amountMinor;
          }
        }
        break;

      case 'loan_received':
        // Rule 7: loan principal received is NOT income
        if (tx.walletId && tx.walletId in walletBalances) {
          walletBalances[tx.walletId] += tx.amountMinor;
        }
        break;

      case 'loan_lent':
        // Money lent creates receivable, NOT expense
        if (tx.walletId && tx.walletId in walletBalances) {
          walletBalances[tx.walletId] -= tx.amountMinor;
        }
        break;

      case 'loan_repayment_paid':
        // Rule 8: principal repaid is NOT expense
        if (tx.walletId && tx.walletId in walletBalances) {
          walletBalances[tx.walletId] -= tx.amountMinor;
        }
        if (tx.loanId && tx.loanId in loanPaidPrincipal) {
          loanPaidPrincipal[tx.loanId] += tx.amountMinor;
        }
        break;

      case 'loan_repayment_received':
        // Principal recovered is NOT income
        if (tx.walletId && tx.walletId in walletBalances) {
          walletBalances[tx.walletId] += tx.amountMinor;
        }
        if (tx.loanId && tx.loanId in loanPaidPrincipal) {
          loanPaidPrincipal[tx.loanId] += tx.amountMinor;
        }
        break;

      case 'loan_interest_paid':
        // Rule 9: interest paid IS an expense
        if (tx.walletId && tx.walletId in walletBalances) {
          walletBalances[tx.walletId] -= tx.amountMinor;
        }
        if (tx.loanId && tx.loanId in loanPaidInterest) {
          loanPaidInterest[tx.loanId] += tx.amountMinor;
        }
        if (isCurrentMonth) {
          monthlyExpenseMinor += tx.amountMinor;
          if (tx.categoryId) {
            monthlyCategoryExpense[tx.categoryId] = (monthlyCategoryExpense[tx.categoryId] ?? 0) + tx.amountMinor;
          }
        }
        break;

      case 'loan_interest_received':
        // Rule 10: interest received IS income
        if (tx.walletId && tx.walletId in walletBalances) {
          walletBalances[tx.walletId] += tx.amountMinor;
        }
        if (tx.loanId && tx.loanId in loanPaidInterest) {
          loanPaidInterest[tx.loanId] += tx.amountMinor;
        }
        if (isCurrentMonth) monthlyIncomeMinor += tx.amountMinor;
        break;
    }
  }

  // Fallback: include loan payments only if they aren't backed by transaction rows
  const txIdSet = new Set(activeTx.map((t) => t.id));
  for (const p of activeLoanPayments) {
    if (!p.principalTransactionId || !txIdSet.has(p.principalTransactionId)) {
      if (p.loanId in loanPaidPrincipal) loanPaidPrincipal[p.loanId] += p.principalMinor;
    }
    if (!p.interestTransactionId || !txIdSet.has(p.interestTransactionId)) {
      if (p.loanId in loanPaidInterest) loanPaidInterest[p.loanId] += p.interestMinor;
    }
  }

  let cashBalanceMinor = 0;
  let savingsBalanceMinor = 0;
  for (const w of activeWallets) {
    const bal = walletBalances[w.id] ?? 0;
    if (w.kind === 'cash') cashBalanceMinor += bal;
    if (w.kind === 'savings') savingsBalanceMinor += bal;
  }

  const cardSummaries: ComputedCardSummary[] = activeCards.map((card) => {
    const outstandingMinor = Math.max(0, cardOutstanding[card.id] ?? 0);
    const availableCreditMinor = Math.max(0, card.creditLimitMinor - outstandingMinor);
    return {
      card,
      outstandingMinor,
      availableCreditMinor,
      utilizationPercent: percentOf(outstandingMinor, card.creditLimitMinor),
    };
  });

  const totalCardOutstandingMinor = cardSummaries.reduce((acc, s) => acc + s.outstandingMinor, 0);

  const loanSummaries: ComputedLoanSummary[] = activeLoans.map((loan) => {
    const paidPrincipalMinor = loanPaidPrincipal[loan.id] ?? 0;
    const paidInterestMinor = loanPaidInterest[loan.id] ?? 0;
    const remainingPrincipalMinor = Math.max(0, loan.principalMinor - paidPrincipalMinor);
    const progressPercent = percentOf(paidPrincipalMinor, loan.principalMinor);
    let status: LoanStatus = 'active';
    if (remainingPrincipalMinor === 0) {
      status = 'completed';
    } else if (loan.dueDate && diffDays(today, loan.dueDate) < 0) {
      status = 'overdue';
    } else if (paidPrincipalMinor > 0) {
      status = 'partially_paid';
    }
    return {
      loan,
      paidPrincipalMinor,
      paidInterestMinor,
      remainingPrincipalMinor,
      status,
      progressPercent,
    };
  });

  const totalMoneyOwedMinor = loanSummaries
    .filter((s) => s.loan.direction === 'borrowed')
    .reduce((acc, s) => acc + s.remainingPrincipalMinor, 0);

  const totalMoneyReceivableMinor = loanSummaries
    .filter((s) => s.loan.direction === 'lent')
    .reduce((acc, s) => acc + s.remainingPrincipalMinor, 0);

  const budgetSummaries: ComputedBudgetSummary[] = activeBudgets.map((budget) => {
    const spentMinor = budget.categoryId
      ? (monthlyCategoryExpense[budget.categoryId] ?? 0)
      : monthlyExpenseMinor;
    const remainingMinor = budget.limitMinor - spentMinor;
    const utilizationPercent = percentOf(spentMinor, budget.limitMinor);
    const warningLevel =
      utilizationPercent >= 100 ? 'exceeded' : utilizationPercent >= 80 ? 'warning' : 'ok';
    return { budget, spentMinor, remainingMinor, utilizationPercent, warningLevel };
  });

  // Rule 12: Savings goal allocations are inside the Savings wallet — no double counting
  const allocatedByGoal: Record<UUID, number> = {};
  for (const a of activeAllocations) {
    allocatedByGoal[a.goalId] = (allocatedByGoal[a.goalId] ?? 0) + a.amountMinor;
  }

  const goalSummaries: ComputedGoalSummary[] = activeGoals.map((goal) => {
    const allocatedMinor = Math.max(0, allocatedByGoal[goal.id] ?? 0);
    const remainingMinor = Math.max(0, goal.targetMinor - allocatedMinor);
    const progressPercent = Math.min(100, percentOf(allocatedMinor, goal.targetMinor));
    return { goal, allocatedMinor, remainingMinor, progressPercent };
  });

  const totalAllocatedSavingsMinor = goalSummaries.reduce((acc, g) => acc + g.allocatedMinor, 0);
  const unallocatedSavingsMinor = savingsBalanceMinor - totalAllocatedSavingsMinor;

  const totalLiquidAssetsMinor = cashBalanceMinor + savingsBalanceMinor;
  const totalLiabilitiesMinor = totalCardOutstandingMinor + totalMoneyOwedMinor;

  // Rule 15: Net Worth = (total assets + receivables) - liabilities
  const netWorthMinor = totalLiquidAssetsMinor + totalMoneyReceivableMinor - totalLiabilitiesMinor;

  return {
    cashBalanceMinor,
    savingsBalanceMinor,
    totalLiquidAssetsMinor,
    monthlyIncomeMinor,
    monthlyExpenseMinor,
    netMonthlyCashFlowMinor: monthlyIncomeMinor - monthlyExpenseMinor,
    totalCardOutstandingMinor,
    totalMoneyOwedMinor,
    totalMoneyReceivableMinor,
    totalLiabilitiesMinor,
    netWorthMinor,
    totalAllocatedSavingsMinor,
    unallocatedSavingsMinor,
    walletBalances,
    cardSummaries,
    loanSummaries,
    budgetSummaries,
    goalSummaries,
  };
}

/** Computes monthly income vs expense series for the last N months */
export function computeMonthlyTrend(
  transactions: Transaction[],
  months: MonthKey[],
): Array<{ monthKey: MonthKey; incomeMinor: number; expenseMinor: number; netMinor: number }> {
  const activeTx = getActiveTransactions(transactions);
  return months.map((monthKey) => {
    let incomeMinor = 0;
    let expenseMinor = 0;
    for (const tx of activeTx) {
      if (tx.transactionDate.slice(0, 7) !== monthKey) continue;
      if (countsAsIncome(tx)) incomeMinor += tx.amountMinor;
      if (countsAsExpense(tx)) expenseMinor += tx.amountMinor;
    }
    return { monthKey, incomeMinor, expenseMinor, netMinor: incomeMinor - expenseMinor };
  });
}

/** Computes category-wise expense breakdown for a date range */
export function computeCategoryBreakdown(
  dataset: FinanceDataset,
  fromDate: string,
  toDate: string,
): Array<{ categoryId: UUID | null; name: string; color: string; totalMinor: number; percent: number }> {
  const activeTx = getActiveTransactions(dataset.transactions);
  const catMap = new Map(dataset.categories.map((c) => [c.id, c]));
  const totals = new Map<string, number>();
  let grandTotal = 0;

  for (const tx of activeTx) {
    if (!countsAsExpense(tx)) continue;
    if (tx.transactionDate < fromDate || tx.transactionDate > toDate) continue;
    const key = tx.categoryId ?? '__uncategorized__';
    totals.set(key, (totals.get(key) ?? 0) + tx.amountMinor);
    grandTotal += tx.amountMinor;
  }

  return Array.from(totals.entries())
    .map(([key, totalMinor]) => {
      const cat = key === '__uncategorized__' ? undefined : catMap.get(key);
      return {
        categoryId: key === '__uncategorized__' ? null : key,
        name: cat?.name ?? 'Fees / Uncategorized',
        color: cat?.color ?? '#A3B8AE',
        totalMinor,
        percent: percentOf(totalMinor, grandTotal),
      };
    })
    .sort((a, b) => b.totalMinor - a.totalMinor);
}
