# Financial Business Rules (Mandatory)

Every rule below is enforced in `src/lib/financeEngine.ts` and covered by automated unit tests in `src/tests/financeEngine.test.ts`:

1. **Income** increases wallet liquid assets and income totals.
2. **Expenses** decrease wallet liquid assets (when paid by Cash/Savings) OR increase credit card liability (when paid by Credit Card), and increase expense totals.
3. **Cash → Savings transfers** move funds atomically without changing total liquid assets, income, expenses, or budget totals.
4. **Savings → Cash transfers** move funds atomically without changing total liquid assets, income, expenses, or budget totals.
5. **Credit card purchases** count as expenses exactly once (at purchase time) and increase card outstanding balance.
6. **Credit card principal repayments** reduce wallet balance and card outstanding balance, and **do NOT** count as expenses again. Card interest & fees are recorded separately (`card_fee_interest`) and **do** count as expenses.
7. **Loan principal received** (borrowing) increases wallet cash and loan liability, and **does NOT** count as income.
8. **Loan principal repaid** decreases wallet cash and loan liability, and **does NOT** count as an expense.
9. **Loan interest paid** decreases wallet cash and **counts as an expense** (and counts toward budgets).
10. **Loan interest received** increases wallet cash and **counts as income**.
11. **Opening balances** initialize wallet/card balances without counting as current-period income or expense.
12. **Savings goal allocations** partition existing money inside the Savings wallet — they **do NOT** create additional assets or inflate net worth. Total allocated savings must never exceed available Savings balance.
13. **Editing or deleting transactions** immediately recalculates every derived balance, budget, chart, and net worth figure from the ledger.
14. **Duplicate synchronization** (`operation_id` idempotency) never creates duplicate transactions or double-applies balances.
15. **Net Worth** = `(Cash Balance + Savings Balance + Total Receivables) - (Total Credit Card Outstanding + Total Loans Payable)`.
