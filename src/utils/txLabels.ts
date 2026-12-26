import type { TFunction } from 'i18next';
import type { TransactionType } from '@/types/finance';

const KEY_MAP: Record<TransactionType, string> = {
  income: 'transactions.income',
  expense: 'transactions.expense',
  transfer: 'transactions.transfer',
  opening_balance: 'transactions.openingBalance',
  card_payment: 'transactions.cardPayment',
  card_fee_interest: 'transactions.cardFeeInterest',
  loan_received: 'transactions.loanReceived',
  loan_lent: 'transactions.loanLent',
  loan_repayment_paid: 'transactions.loanRepaymentPaid',
  loan_repayment_received: 'transactions.loanRepaymentReceived',
  loan_interest_paid: 'transactions.loanInterestPaid',
  loan_interest_received: 'transactions.loanInterestReceived',
};

export function txTypeLabel(type: TransactionType, t: TFunction): string {
  return t(KEY_MAP[type] as never);
}
