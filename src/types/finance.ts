export type UUID = string;
export type ISODate = string; // YYYY-MM-DD in Asia/Colombo
export type ISOTimestamp = string; // ISO 8601 UTC
export type MonthKey = string; // YYYY-MM

export type ThemeMode = 'dark' | 'light';
export type AppLanguage = 'en' | 'si';
export type WalletKind = 'cash' | 'savings';

export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'opening_balance'
  | 'card_payment'
  | 'card_fee_interest'
  | 'loan_received'
  | 'loan_lent'
  | 'loan_repayment_paid'
  | 'loan_repayment_received'
  | 'loan_interest_paid'
  | 'loan_interest_received';

export type SyncStatus = 'synced' | 'offline' | 'pending' | 'syncing' | 'failed' | 'conflict';

export interface BaseEntity {
  id: UUID;
  userId: UUID;
  createdAt: ISOTimestamp;
  updatedAt: ISOTimestamp;
  version: number;
  deletedAt: ISOTimestamp | null;
  syncStatus: SyncStatus;
}

export interface Wallet extends BaseEntity {
  name: string;
  kind: WalletKind;
  openingBalanceMinor: number;
  currency: 'LKR';
  isDefault: boolean;
}

export interface Category extends BaseEntity {
  name: string;
  nameSi?: string;
  kind: 'income' | 'expense';
  icon: string;
  color: string;
  isSystem: boolean;
}

export interface Transaction extends BaseEntity {
  type: TransactionType;
  amountMinor: number;
  categoryId: UUID | null;
  walletId: UUID | null;
  toWalletId: UUID | null;
  creditCardId: UUID | null;
  loanId: UUID | null;
  transactionDate: ISODate;
  description: string;
  operationId: UUID; // Idempotency key for sync deduplication
}

export interface CreditCard extends BaseEntity {
  nickname: string;
  lastFourDigits: string; // Optional last 4 digits only — never full card number, CVV, or PIN
  creditLimitMinor: number;
  openingBalanceMinor: number;
  statementDay: number; // 1..28
  dueDay: number; // 1..28
  minimumPaymentMinor: number;
  color: string;
}

export type LoanDirection = 'borrowed' | 'lent';
export type LoanStatus = 'active' | 'partially_paid' | 'completed' | 'overdue';

export interface Loan extends BaseEntity {
  title: string;
  counterparty: string;
  direction: LoanDirection;
  isPersonalLoan: boolean;
  principalMinor: number;
  interestRatePercent: number;
  startDate: ISODate;
  dueDate: ISODate | null;
  walletId: UUID;
  notes: string;
}

export interface LoanPayment extends BaseEntity {
  loanId: UUID;
  walletId: UUID;
  principalMinor: number;
  interestMinor: number;
  paymentDate: ISODate;
  note: string;
  principalTransactionId: UUID | null;
  interestTransactionId: UUID | null;
}

export interface Budget extends BaseEntity {
  monthKey: MonthKey;
  categoryId: UUID | null; // null = overall monthly budget
  limitMinor: number;
}

export interface SavingsGoal extends BaseEntity {
  name: string;
  targetMinor: number;
  targetDate: ISODate | null;
  icon: string;
  color: string;
  isCompleted: boolean;
}

export interface SavingsAllocation extends BaseEntity {
  goalId: UUID;
  amountMinor: number; // positive = allocate, negative = withdraw
  allocationDate: ISODate;
  note: string;
}

export type ReminderType = 'credit_card' | 'loan' | 'personal_debt' | 'custom' | 'savings_goal';
export type ReminderOffset = 0 | 1 | 3 | 7;

export interface Reminder extends BaseEntity {
  title: string;
  type: ReminderType;
  dueDate: ISODate;
  amountMinor: number;
  offsetDays: ReminderOffset[];
  linkedEntityId: UUID | null;
  isCompleted: boolean;
  note: string;
}

export interface AppNotification extends BaseEntity {
  title: string;
  body: string;
  category: 'reminder' | 'budget' | 'sync' | 'system';
  dedupeKey: string;
  isRead: boolean;
  relatedPath: string | null;
}

export interface UserSettings {
  userId: UUID;
  displayName: string;
  currency: 'LKR';
  language: AppLanguage;
  theme: ThemeMode;
  timezone: 'Asia/Colombo';
  autoLockMinutes: number; // 0 = disabled
  pushEnabled: boolean;
  updatedAt: ISOTimestamp;
}

export type SyncEntityType =
  | 'wallets'
  | 'categories'
  | 'transactions'
  | 'credit_cards'
  | 'loans'
  | 'loan_payments'
  | 'budgets'
  | 'savings_goals'
  | 'savings_allocations'
  | 'reminders'
  | 'notifications';

export interface SyncOperation {
  operationId: UUID;
  userId: UUID;
  entityType: SyncEntityType;
  entityId: UUID;
  action: 'upsert' | 'delete';
  baseVersion: number;
  forceOverwrite?: boolean;
  payload: Record<string, unknown> | null;
  status: 'pending' | 'syncing' | 'synced' | 'failed' | 'conflict';
  retryCount: number;
  lastError: string | null;
  createdAt: ISOTimestamp;
  updatedAt: ISOTimestamp;
}

export interface FinanceDataset {
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  creditCards: CreditCard[];
  loans: Loan[];
  loanPayments: LoanPayment[];
  budgets: Budget[];
  savingsGoals: SavingsGoal[];
  savingsAllocations: SavingsAllocation[];
  reminders: Reminder[];
  notifications: AppNotification[];
}

export interface BackupPayload {
  format: 'my-finance-backup';
  schemaVersion: 1;
  exportedAt: ISOTimestamp;
  currency: 'LKR';
  userId: UUID;
  checksum: string;
  data: FinanceDataset;
}

export interface EncryptedEnvelope {
  v: 1;
  alg: 'AES-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string; // base64
  iv: string; // base64
  ciphertext: string; // base64
}

export interface ComputedCardSummary {
  card: CreditCard;
  outstandingMinor: number;
  availableCreditMinor: number;
  utilizationPercent: number;
}

export interface ComputedLoanSummary {
  loan: Loan;
  paidPrincipalMinor: number;
  paidInterestMinor: number;
  remainingPrincipalMinor: number;
  status: LoanStatus;
  progressPercent: number;
}

export interface ComputedBudgetSummary {
  budget: Budget;
  spentMinor: number;
  remainingMinor: number;
  utilizationPercent: number;
  warningLevel: 'ok' | 'warning' | 'exceeded';
}

export interface ComputedGoalSummary {
  goal: SavingsGoal;
  allocatedMinor: number;
  remainingMinor: number;
  progressPercent: number;
}

export interface FinancialSummary {
  cashBalanceMinor: number;
  savingsBalanceMinor: number;
  totalLiquidAssetsMinor: number;
  monthlyIncomeMinor: number;
  monthlyExpenseMinor: number;
  netMonthlyCashFlowMinor: number;
  totalCardOutstandingMinor: number;
  totalMoneyOwedMinor: number;
  totalMoneyReceivableMinor: number;
  totalLiabilitiesMinor: number;
  netWorthMinor: number;
  totalAllocatedSavingsMinor: number;
  unallocatedSavingsMinor: number;
  walletBalances: Record<UUID, number>;
  cardSummaries: ComputedCardSummary[];
  loanSummaries: ComputedLoanSummary[];
  budgetSummaries: ComputedBudgetSummary[];
  goalSummaries: ComputedGoalSummary[];
}
