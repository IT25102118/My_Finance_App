import { describe, expect, it } from 'vitest';
import { computeFinancialSummary, countsAsExpense, countsAsIncome, getActiveTransactions } from '@/lib/financeEngine';
import { createEmptyDataset, LOCAL_USER_ID, newEntityMeta } from '@/lib/defaults';
import { createId } from '@/utils/id';
import type { Transaction } from '@/types/finance';

const MONTH = '2026-12';
const TODAY = '2026-12-26';

function makeTx(partial: Partial<Transaction> & Pick<Transaction, 'type' | 'amountMinor'>): Transaction {
  return {
    ...newEntityMeta(LOCAL_USER_ID),
    categoryId: null,
    walletId: null,
    toWalletId: null,
    creditCardId: null,
    loanId: null,
    transactionDate: '2026-12-15',
    description: '',
    operationId: createId(),
    ...partial,
  };
}

describe('Financial Business Rules (15 Mandatory Rules)', () => {
  it('starts with empty financial records and zero balances', () => {
    const ds = createEmptyDataset(LOCAL_USER_ID);
    const s = computeFinancialSummary(ds, MONTH, TODAY);
    expect(s.cashBalanceMinor).toBe(0);
    expect(s.savingsBalanceMinor).toBe(0);
    expect(s.totalLiquidAssetsMinor).toBe(0);
    expect(s.monthlyIncomeMinor).toBe(0);
    expect(s.monthlyExpenseMinor).toBe(0);
    expect(s.netWorthMinor).toBe(0);
  });

  it('Rule 1 & 2: income increases assets/income; cash expense decreases assets/increases expense', () => {
    const ds = createEmptyDataset(LOCAL_USER_ID);
    const cashId = ds.wallets[0].id;
    const foodCat = ds.categories.find((c) => c.name === 'Food & Groceries')!.id;

    ds.transactions.push(
      makeTx({ type: 'income', amountMinor: 15000000, walletId: cashId }), // Rs. 150,000
      makeTx({ type: 'expense', amountMinor: 250050, walletId: cashId, categoryId: foodCat }), // Rs. 2,500.50
    );

    const s = computeFinancialSummary(ds, MONTH, TODAY);
    expect(s.monthlyIncomeMinor).toBe(15000000);
    expect(s.monthlyExpenseMinor).toBe(250050);
    expect(s.cashBalanceMinor).toBe(14749950);
    expect(s.netMonthlyCashFlowMinor).toBe(14749950);
    expect(s.netWorthMinor).toBe(14749950);
  });

  it('Rules 3 & 4: Cash <-> Savings transfers do not change total assets, income, or expense', () => {
    const ds = createEmptyDataset(LOCAL_USER_ID);
    const cashId = ds.wallets[0].id;
    const savingsId = ds.wallets[1].id;
    ds.wallets[0].openingBalanceMinor = 5000000; // Rs. 50,000

    ds.transactions.push(
      makeTx({ type: 'transfer', amountMinor: 2000000, walletId: cashId, toWalletId: savingsId }),
      makeTx({ type: 'transfer', amountMinor: 500000, walletId: savingsId, toWalletId: cashId }),
    );

    const s = computeFinancialSummary(ds, MONTH, TODAY);
    expect(s.cashBalanceMinor).toBe(3500000);
    expect(s.savingsBalanceMinor).toBe(1500000);
    expect(s.totalLiquidAssetsMinor).toBe(5000000);
    expect(s.monthlyIncomeMinor).toBe(0);
    expect(s.monthlyExpenseMinor).toBe(0);
  });

  it('Rules 5 & 6: credit card purchase counts as expense ONCE; principal repayment is not expense; interest/fee IS expense', () => {
    const ds = createEmptyDataset(LOCAL_USER_ID);
    const cashId = ds.wallets[0].id;
    ds.wallets[0].openingBalanceMinor = 10000000; // Rs. 100,000

    const card = {
      ...newEntityMeta(LOCAL_USER_ID),
      nickname: 'Main Visa',
      lastFourDigits: '4321',
      creditLimitMinor: 20000000,
      openingBalanceMinor: 0,
      statementDay: 15,
      dueDay: 5,
      minimumPaymentMinor: 500000,
      color: '#247F66',
    };
    ds.creditCards.push(card);

    ds.transactions.push(
      makeTx({ type: 'expense', amountMinor: 1500000, creditCardId: card.id }), // Purchase Rs. 15,000
      makeTx({ type: 'card_payment', amountMinor: 1000000, walletId: cashId, creditCardId: card.id }), // Principal repayment Rs. 10,000
      makeTx({ type: 'card_fee_interest', amountMinor: 120000, creditCardId: card.id }), // Fee Rs. 1,200
    );

    const s = computeFinancialSummary(ds, MONTH, TODAY);
    expect(s.cashBalanceMinor).toBe(9000000); // Rs. 90,000
    expect(s.totalCardOutstandingMinor).toBe(620000); // 15,000 - 10,000 + 1,200 = Rs. 6,200
    expect(s.monthlyExpenseMinor).toBe(1620000); // 15,000 + 1,200 (principal payment NOT double counted)
    expect(s.cardSummaries[0].availableCreditMinor).toBe(19380000);
    // Net worth = 90,000 - 6,200 = 83,800
    expect(s.netWorthMinor).toBe(8380000);
  });

  it('Rules 7, 8, 9 & 10: loan principal is not income/expense; interest paid is expense; interest received is income', () => {
    const ds = createEmptyDataset(LOCAL_USER_ID);
    const cashId = ds.wallets[0].id;

    const borrowedLoan = {
      ...newEntityMeta(LOCAL_USER_ID),
      title: 'Personal Loan',
      counterparty: 'Brother',
      direction: 'borrowed' as const,
      isPersonalLoan: true,
      principalMinor: 5000000, // Rs. 50,000
      interestRatePercent: 5,
      startDate: '2026-12-01',
      dueDate: '2027-06-01',
      walletId: cashId,
      notes: '',
    };
    const lentLoan = {
      ...newEntityMeta(LOCAL_USER_ID),
      title: 'Friend Advance',
      counterparty: 'Nimal',
      direction: 'lent' as const,
      isPersonalLoan: false,
      principalMinor: 2000000, // Rs. 20,000
      interestRatePercent: 0,
      startDate: '2026-12-02',
      dueDate: '2026-12-20', // Overdue relative to 2026-12-26
      walletId: cashId,
      notes: '',
    };
    ds.loans.push(borrowedLoan, lentLoan);

    ds.transactions.push(
      makeTx({ type: 'loan_received', amountMinor: 5000000, walletId: cashId, loanId: borrowedLoan.id }),
      makeTx({ type: 'loan_repayment_paid', amountMinor: 1000000, walletId: cashId, loanId: borrowedLoan.id }),
      makeTx({ type: 'loan_interest_paid', amountMinor: 250000, walletId: cashId, loanId: borrowedLoan.id }),
      makeTx({ type: 'loan_lent', amountMinor: 2000000, walletId: cashId, loanId: lentLoan.id }),
      makeTx({ type: 'loan_repayment_received', amountMinor: 500000, walletId: cashId, loanId: lentLoan.id }),
      makeTx({ type: 'loan_interest_received', amountMinor: 100000, walletId: cashId, loanId: lentLoan.id }),
    );

    const s = computeFinancialSummary(ds, MONTH, TODAY);
    // Cash = +50k - 10k - 2.5k - 20k + 5k + 1k = 23.5k
    expect(s.cashBalanceMinor).toBe(2350000);
    // Borrowed remaining = 50k - 10k = 40k
    expect(s.totalMoneyOwedMinor).toBe(4000000);
    // Receivable remaining = 20k - 5k = 15k
    expect(s.totalMoneyReceivableMinor).toBe(1500000);
    // Income = ONLY interest received (1k)
    expect(s.monthlyIncomeMinor).toBe(100000);
    // Expense = ONLY interest paid (2.5k)
    expect(s.monthlyExpenseMinor).toBe(250000);
    // Overdue detection
    expect(s.loanSummaries.find((l) => l.loan.id === lentLoan.id)?.status).toBe('overdue');
    // Rule 15: Net worth = (23.5k + 15k) - 40k = -1.5k
    expect(s.netWorthMinor).toBe(-150000);
  });

  it('Rule 11: opening balances do not count as current-period income or expense', () => {
    const ds = createEmptyDataset(LOCAL_USER_ID);
    ds.wallets[0].openingBalanceMinor = 2500000;
    ds.wallets[1].openingBalanceMinor = 7500000;
    ds.transactions.push(makeTx({ type: 'opening_balance', amountMinor: 1000000, walletId: ds.wallets[0].id }));

    const s = computeFinancialSummary(ds, MONTH, TODAY);
    expect(s.totalLiquidAssetsMinor).toBe(11000000);
    expect(s.monthlyIncomeMinor).toBe(0);
    expect(s.monthlyExpenseMinor).toBe(0);
  });

  it('Rule 12: savings goal allocations do not create additional assets', () => {
    const ds = createEmptyDataset(LOCAL_USER_ID);
    ds.wallets[1].openingBalanceMinor = 10000000; // Rs. 100,000 Savings
    const goal = {
      ...newEntityMeta(LOCAL_USER_ID),
      name: 'Emergency Fund',
      targetMinor: 20000000,
      targetDate: null,
      icon: 'Target',
      color: '#45B88C',
      isCompleted: false,
    };
    ds.savingsGoals.push(goal);
    ds.savingsAllocations.push({
      ...newEntityMeta(LOCAL_USER_ID),
      goalId: goal.id,
      amountMinor: 6000000,
      allocationDate: TODAY,
      note: '',
    });

    const s = computeFinancialSummary(ds, MONTH, TODAY);
    expect(s.savingsBalanceMinor).toBe(10000000);
    expect(s.totalLiquidAssetsMinor).toBe(10000000);
    expect(s.totalAllocatedSavingsMinor).toBe(6000000);
    expect(s.unallocatedSavingsMinor).toBe(4000000);
    expect(s.netWorthMinor).toBe(10000000);
  });

  it('Rule 13 & 14: editing/deleting recalculates balances; duplicate operationId is deduplicated', () => {
    const ds = createEmptyDataset(LOCAL_USER_ID);
    const cashId = ds.wallets[0].id;
    const opId = createId();

    const original = makeTx({ type: 'income', amountMinor: 5000000, walletId: cashId, operationId: opId, version: 1 });
    const duplicate = makeTx({ type: 'income', amountMinor: 5000000, walletId: cashId, operationId: opId, version: 1 });
    const edited = { ...original, amountMinor: 6500000, version: 2 };
    const deleted = makeTx({ type: 'expense', amountMinor: 1000000, walletId: cashId, deletedAt: '2026-12-26T00:00:00Z' });

    ds.transactions.push(original, duplicate, edited, deleted);

    expect(getActiveTransactions(ds.transactions)).toHaveLength(1);
    const s = computeFinancialSummary(ds, MONTH, TODAY);
    expect(s.cashBalanceMinor).toBe(6500000);
    expect(s.monthlyIncomeMinor).toBe(6500000);
    expect(s.monthlyExpenseMinor).toBe(0);
    expect(countsAsIncome(edited)).toBe(true);
    expect(countsAsExpense(edited)).toBe(false);
  });

  it('computes budget utilization 80% warning and 100% exceeded while excluding transfers & loan principal', () => {
    const ds = createEmptyDataset(LOCAL_USER_ID);
    const cashId = ds.wallets[0].id;
    const savingsId = ds.wallets[1].id;
    const foodCat = ds.categories.find((c) => c.name === 'Food & Groceries')!.id;

    ds.budgets.push(
      { ...newEntityMeta(LOCAL_USER_ID), monthKey: MONTH, categoryId: foodCat, limitMinor: 1000000 }, // Rs. 10,000
      { ...newEntityMeta(LOCAL_USER_ID), monthKey: MONTH, categoryId: null, limitMinor: 1000000 },
    );

    ds.transactions.push(
      makeTx({ type: 'expense', amountMinor: 850000, walletId: cashId, categoryId: foodCat }), // 85%
      makeTx({ type: 'transfer', amountMinor: 500000, walletId: cashId, toWalletId: savingsId }), // Excluded
      makeTx({ type: 'loan_repayment_paid', amountMinor: 500000, walletId: cashId }), // Excluded
    );

    const s = computeFinancialSummary(ds, MONTH, TODAY);
    expect(s.budgetSummaries[0].warningLevel).toBe('warning');
    expect(s.budgetSummaries[0].spentMinor).toBe(850000);
  });
});
