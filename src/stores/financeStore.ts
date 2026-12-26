import { create } from 'zustand';
import type {
  Budget,
  Category,
  CreditCard,
  FinanceDataset,
  ISODate,
  Loan,
  LoanPayment,
  MonthKey,
  Reminder,
  ReminderOffset,
  ReminderType,
  SavingsGoal,
  SyncEntityType,
  SyncOperation,
  SyncStatus,
  Transaction,
  TransactionType,
  UUID,
} from '@/types/finance';
import { createEmptyDataset, LOCAL_USER_ID, newEntityMeta } from '@/lib/defaults';
import { computeFinancialSummary } from '@/lib/financeEngine';
import { isSupabaseConfigured } from '@/lib/supabase';
import {
  clearSyncedOperations,
  enqueueSyncOperation,
  getSyncQueue,
  loadEncryptedDataset,
  saveEncryptedDataset,
  updateSyncOperation,
} from '@/services/vaultDb';
import { deriveOverallSyncStatus, runSyncQueue } from '@/services/syncService';
import { buildNewNotifications, evaluateAlerts } from '@/services/reminderService';
import { mergeDatasetsForRestore } from '@/services/backupService';
import { nowISO, todayColombo } from '@/utils/date';
import { createId } from '@/utils/id';

interface FinanceState {
  hydrated: boolean;
  userId: string;
  dataset: FinanceDataset;
  syncQueue: SyncOperation[];
  syncStatus: SyncStatus;
  lastSyncMessage: string;
  hydrate: (userId: string) => Promise<void>;
  resetState: () => void;
  refreshAlerts: () => Promise<void>;
  syncNow: () => Promise<void>;
  resolveConflict: (operationId: string, choice: 'local' | 'remote') => Promise<void>;
  clearSyncedQueue: () => Promise<void>;

  // Transactions
  addTransaction: (input: {
    type: TransactionType;
    amountMinor: number;
    categoryId?: UUID | null;
    walletId?: UUID | null;
    toWalletId?: UUID | null;
    creditCardId?: UUID | null;
    loanId?: UUID | null;
    transactionDate: ISODate;
    description?: string;
  }) => Promise<Transaction>;
  updateTransaction: (id: UUID, patch: Partial<Pick<Transaction, 'type' | 'amountMinor' | 'categoryId' | 'walletId' | 'toWalletId' | 'creditCardId' | 'transactionDate' | 'description'>>) => Promise<void>;
  deleteTransaction: (id: UUID) => Promise<void>;

  // Categories
  addCategory: (input: { name: string; nameSi?: string; kind: 'income' | 'expense'; icon?: string; color?: string }) => Promise<Category>;

  // Wallets
  updateWalletOpeningBalance: (walletId: UUID, openingBalanceMinor: number) => Promise<void>;
  transferBetweenWallets: (input: { fromWalletId: UUID; toWalletId: UUID; amountMinor: number; date: ISODate; note?: string }) => Promise<void>;

  // Credit Cards
  addCreditCard: (input: { nickname: string; lastFourDigits: string; creditLimitMinor: number; openingBalanceMinor: number; statementDay: number; dueDay: number; minimumPaymentMinor: number; color: string }) => Promise<CreditCard>;
  deleteCreditCard: (id: UUID) => Promise<void>;
  recordCardPayment: (input: { creditCardId: UUID; walletId: UUID; amountMinor: number; feeMinor?: number; date: ISODate; note?: string }) => Promise<void>;

  // Loans
  addLoan: (input: { title: string; counterparty: string; direction: 'borrowed' | 'lent'; isPersonalLoan: boolean; principalMinor: number; interestRatePercent: number; startDate: ISODate; dueDate: ISODate | null; walletId: UUID; notes?: string }) => Promise<Loan>;
  recordLoanPayment: (input: { loanId: UUID; walletId: UUID; principalMinor: number; interestMinor: number; date: ISODate; note?: string }) => Promise<void>;
  deleteLoan: (id: UUID) => Promise<void>;

  // Budgets
  upsertBudget: (input: { monthKey: MonthKey; categoryId: UUID | null; limitMinor: number }) => Promise<Budget>;
  deleteBudget: (id: UUID) => Promise<void>;

  // Savings Goals
  addSavingsGoal: (input: { name: string; targetMinor: number; targetDate: ISODate | null; icon?: string; color?: string }) => Promise<SavingsGoal>;
  allocateToGoal: (input: { goalId: UUID; amountMinor: number; date: ISODate; note?: string }) => Promise<void>;
  toggleGoalCompleted: (goalId: UUID) => Promise<void>;
  deleteSavingsGoal: (id: UUID) => Promise<void>;

  // Reminders & Notifications
  addReminder: (input: { title: string; type: ReminderType; dueDate: ISODate; amountMinor: number; offsetDays: ReminderOffset[]; linkedEntityId?: UUID | null; note?: string }) => Promise<Reminder>;
  toggleReminderCompleted: (id: UUID) => Promise<void>;
  deleteReminder: (id: UUID) => Promise<void>;
  markNotificationRead: (id: UUID) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  clearReadNotifications: () => Promise<void>;

  // Backup restore
  restoreDataset: (incoming: FinanceDataset) => Promise<void>;
}

async function persistAndQueue(
  userId: string,
  dataset: FinanceDataset,
  ops: Array<{ entityType: SyncEntityType; entityId: UUID; action: 'upsert' | 'delete'; baseVersion: number; payload: Record<string, unknown> | null }>,
  set: (partial: Partial<FinanceState>) => void,
) {
  await saveEncryptedDataset(userId, dataset);
  const ts = nowISO();
  for (const op of ops) {
    await enqueueSyncOperation({
      operationId: createId(),
      userId,
      entityType: op.entityType,
      entityId: op.entityId,
      action: op.action,
      baseVersion: op.baseVersion,
      payload: op.payload,
      status: 'pending',
      retryCount: 0,
      lastError: null,
      createdAt: ts,
      updatedAt: ts,
    });
  }
  const syncQueue = await getSyncQueue(userId);
  const online = typeof navigator === 'undefined' ? true : navigator.onLine;
  set({
    dataset,
    syncQueue,
    syncStatus: deriveOverallSyncStatus(syncQueue, online, isSupabaseConfigured),
  });
}

export const useFinanceStore = create<FinanceState>((set, get) => ({
  hydrated: false,
  userId: LOCAL_USER_ID,
  dataset: createEmptyDataset(LOCAL_USER_ID),
  syncQueue: [],
  syncStatus: isSupabaseConfigured ? 'synced' : 'offline',
  lastSyncMessage: isSupabaseConfigured ? 'Ready' : 'Local Encrypted Mode',

  hydrate: async (userId) => {
    let dataset = await loadEncryptedDataset(userId);
    if (!dataset) {
      dataset = createEmptyDataset(userId);
      await saveEncryptedDataset(userId, dataset);
    }
    const syncQueue = await getSyncQueue(userId);
    const online = typeof navigator === 'undefined' ? true : navigator.onLine;
    set({
      hydrated: true,
      userId,
      dataset,
      syncQueue,
      syncStatus: deriveOverallSyncStatus(syncQueue, online, isSupabaseConfigured),
    });
    await get().refreshAlerts();
  },

  resetState: () => {
    set({
      hydrated: false,
      userId: LOCAL_USER_ID,
      dataset: createEmptyDataset(LOCAL_USER_ID),
      syncQueue: [],
      syncStatus: isSupabaseConfigured ? 'synced' : 'offline',
      lastSyncMessage: isSupabaseConfigured ? 'Ready' : 'Local Encrypted Mode',
    });
  },

  refreshAlerts: async () => {
    const { userId, dataset } = get();
    const summary = computeFinancialSummary(dataset);
    const candidates = evaluateAlerts(dataset, summary, todayColombo());
    const created = buildNewNotifications(userId, dataset.notifications, candidates);
    if (created.length === 0) return;
    const nextDataset: FinanceDataset = {
      ...dataset,
      notifications: [...created, ...dataset.notifications],
    };
    await saveEncryptedDataset(userId, nextDataset);
    set({ dataset: nextDataset });
  },

  syncNow: async () => {
    const { userId, dataset } = get();
    set({ syncStatus: 'syncing' });
    const res = await runSyncQueue(userId, dataset);
    const syncQueue = await getSyncQueue(userId);
    if (res.mergedDataset) {
      await saveEncryptedDataset(userId, res.mergedDataset);
      set({
        dataset: res.mergedDataset,
        syncQueue,
        syncStatus: res.status,
        lastSyncMessage: res.message,
      });
    } else {
      set({
        syncQueue,
        syncStatus: res.status,
        lastSyncMessage: res.message,
      });
    }
  },

  resolveConflict: async (operationId, choice) => {
    const { userId } = get();
    if (choice === 'local') {
      await updateSyncOperation(operationId, { status: 'pending', forceOverwrite: true, lastError: null });
    } else {
      await updateSyncOperation(operationId, { status: 'synced', forceOverwrite: false, lastError: 'Accepted remote version.' });
    }
    const syncQueue = await getSyncQueue(userId);
    const online = typeof navigator === 'undefined' ? true : navigator.onLine;
    set({
      syncQueue,
      syncStatus: deriveOverallSyncStatus(syncQueue, online, isSupabaseConfigured),
    });
  },

  clearSyncedQueue: async () => {
    const { userId } = get();
    await clearSyncedOperations(userId);
    const syncQueue = await getSyncQueue(userId);
    set({ syncQueue });
  },

  addTransaction: async (input) => {
    if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
      throw new Error('Amount must be a positive integer in minor units.');
    }
    const { userId, dataset } = get();
    const tx: Transaction = {
      ...newEntityMeta(userId),
      type: input.type,
      amountMinor: input.amountMinor,
      categoryId: input.categoryId ?? null,
      walletId: input.walletId ?? null,
      toWalletId: input.toWalletId ?? null,
      creditCardId: input.creditCardId ?? null,
      loanId: input.loanId ?? null,
      transactionDate: input.transactionDate,
      description: (input.description ?? '').trim(),
      operationId: createId(),
    };
    const nextDataset: FinanceDataset = {
      ...dataset,
      transactions: [tx, ...dataset.transactions],
    };
    await persistAndQueue(
      userId,
      nextDataset,
      [{ entityType: 'transactions', entityId: tx.id, action: 'upsert', baseVersion: 0, payload: { ...tx } }],
      set,
    );
    await get().refreshAlerts();
    return tx;
  },

  updateTransaction: async (id, patch) => {
    const { userId, dataset } = get();
    const existing = dataset.transactions.find((t) => t.id === id && !t.deletedAt);
    if (!existing) throw new Error('Transaction not found.');
    const updated: Transaction = {
      ...existing,
      ...patch,
      updatedAt: nowISO(),
      version: existing.version + 1,
      syncStatus: 'pending',
    };
    const nextDataset: FinanceDataset = {
      ...dataset,
      transactions: dataset.transactions.map((t) => (t.id === id ? updated : t)),
    };
    await persistAndQueue(
      userId,
      nextDataset,
      [{ entityType: 'transactions', entityId: id, action: 'upsert', baseVersion: existing.version, payload: { ...updated } }],
      set,
    );
    await get().refreshAlerts();
  },

  deleteTransaction: async (id) => {
    const { userId, dataset } = get();
    const existing = dataset.transactions.find((t) => t.id === id && !t.deletedAt);
    if (!existing) return;
    const ts = nowISO();
    const deleted: Transaction = { ...existing, deletedAt: ts, updatedAt: ts, version: existing.version + 1, syncStatus: 'pending' };
    const nextDataset: FinanceDataset = {
      ...dataset,
      transactions: dataset.transactions.map((t) => (t.id === id ? deleted : t)),
    };
    await persistAndQueue(
      userId,
      nextDataset,
      [{ entityType: 'transactions', entityId: id, action: 'delete', baseVersion: existing.version, payload: { id, deletedAt: ts } }],
      set,
    );
  },

  addCategory: async (input) => {
    const { userId, dataset } = get();
    const cat: Category = {
      ...newEntityMeta(userId),
      name: input.name.trim(),
      nameSi: input.nameSi?.trim(),
      kind: input.kind,
      icon: input.icon ?? 'Tag',
      color: input.color ?? '#45B88C',
      isSystem: false,
    };
    const nextDataset: FinanceDataset = { ...dataset, categories: [...dataset.categories, cat] };
    await persistAndQueue(
      userId,
      nextDataset,
      [{ entityType: 'categories', entityId: cat.id, action: 'upsert', baseVersion: 0, payload: { ...cat } }],
      set,
    );
    return cat;
  },

  updateWalletOpeningBalance: async (walletId, openingBalanceMinor) => {
    const { userId, dataset } = get();
    const existing = dataset.wallets.find((w) => w.id === walletId);
    if (!existing) throw new Error('Wallet not found.');
    const updated = {
      ...existing,
      openingBalanceMinor,
      updatedAt: nowISO(),
      version: existing.version + 1,
      syncStatus: 'pending' as const,
    };
    const nextDataset: FinanceDataset = {
      ...dataset,
      wallets: dataset.wallets.map((w) => (w.id === walletId ? updated : w)),
    };
    await persistAndQueue(
      userId,
      nextDataset,
      [{ entityType: 'wallets', entityId: walletId, action: 'upsert', baseVersion: existing.version, payload: { ...updated } }],
      set,
    );
  },

  transferBetweenWallets: async ({ fromWalletId, toWalletId, amountMinor, date, note }) => {
    if (fromWalletId === toWalletId) throw new Error('Cannot transfer to the same wallet.');
    if (amountMinor <= 0) throw new Error('Transfer amount must be positive.');
    const summary = computeFinancialSummary(get().dataset);
    const available = summary.walletBalances[fromWalletId] ?? 0;
    if (amountMinor > available) throw new Error('Insufficient balance in source wallet.');
    await get().addTransaction({
      type: 'transfer',
      amountMinor,
      walletId: fromWalletId,
      toWalletId,
      transactionDate: date,
      description: note?.trim() || 'Wallet transfer',
    });
  },

  addCreditCard: async (input) => {
    if (input.lastFourDigits && !/^\d{4}$/.test(input.lastFourDigits)) {
      throw new Error('Only last 4 digits are allowed.');
    }
    const { userId, dataset } = get();
    const card: CreditCard = {
      ...newEntityMeta(userId),
      ...input,
      nickname: input.nickname.trim(),
    };
    const nextDataset: FinanceDataset = { ...dataset, creditCards: [...dataset.creditCards, card] };
    await persistAndQueue(
      userId,
      nextDataset,
      [{ entityType: 'credit_cards', entityId: card.id, action: 'upsert', baseVersion: 0, payload: { ...card } }],
      set,
    );
    return card;
  },

  deleteCreditCard: async (id) => {
    const { userId, dataset } = get();
    const existing = dataset.creditCards.find((c) => c.id === id);
    if (!existing) return;
    const ts = nowISO();
    const nextDataset: FinanceDataset = {
      ...dataset,
      creditCards: dataset.creditCards.map((c) => (c.id === id ? { ...c, deletedAt: ts, updatedAt: ts, version: c.version + 1 } : c)),
    };
    await persistAndQueue(
      userId,
      nextDataset,
      [{ entityType: 'credit_cards', entityId: id, action: 'delete', baseVersion: existing.version, payload: { id, deletedAt: ts } }],
      set,
    );
  },

  recordCardPayment: async ({ creditCardId, walletId, amountMinor, feeMinor = 0, date, note }) => {
    if (amountMinor <= 0 && feeMinor <= 0) throw new Error('Enter a payment or fee amount.');
    const summary = computeFinancialSummary(get().dataset);
    const available = summary.walletBalances[walletId] ?? 0;
    if (amountMinor > available) throw new Error('Insufficient balance in selected wallet.');

    if (amountMinor > 0) {
      await get().addTransaction({
        type: 'card_payment',
        amountMinor,
        walletId,
        creditCardId,
        transactionDate: date,
        description: note?.trim() || 'Credit card principal repayment',
      });
    }
    if (feeMinor > 0) {
      const feeCat = get().dataset.categories.find((c) => c.kind === 'expense' && c.name.toLowerCase().includes('fee'));
      await get().addTransaction({
        type: 'card_fee_interest',
        amountMinor: feeMinor,
        creditCardId,
        categoryId: feeCat?.id ?? null,
        transactionDate: date,
        description: note?.trim() ? `${note.trim()} (interest/fee)` : 'Credit card interest / fee',
      });
    }
  },

  addLoan: async (input) => {
    const { userId, dataset } = get();
    const loan: Loan = {
      ...newEntityMeta(userId),
      title: input.title.trim(),
      counterparty: input.counterparty.trim(),
      direction: input.direction,
      isPersonalLoan: input.isPersonalLoan,
      principalMinor: input.principalMinor,
      interestRatePercent: input.interestRatePercent,
      startDate: input.startDate,
      dueDate: input.dueDate,
      walletId: input.walletId,
      notes: (input.notes ?? '').trim(),
    };
    const tx: Transaction = {
      ...newEntityMeta(userId),
      type: input.direction === 'borrowed' ? 'loan_received' : 'loan_lent',
      amountMinor: input.principalMinor,
      categoryId: null,
      walletId: input.walletId,
      toWalletId: null,
      creditCardId: null,
      loanId: loan.id,
      transactionDate: input.startDate,
      description: `${input.direction === 'borrowed' ? 'Loan received' : 'Money lent'}: ${loan.title}`,
      operationId: createId(),
    };
    const nextDataset: FinanceDataset = {
      ...dataset,
      loans: [loan, ...dataset.loans],
      transactions: [tx, ...dataset.transactions],
    };
    await persistAndQueue(
      userId,
      nextDataset,
      [
        { entityType: 'loans', entityId: loan.id, action: 'upsert', baseVersion: 0, payload: { ...loan } },
        { entityType: 'transactions', entityId: tx.id, action: 'upsert', baseVersion: 0, payload: { ...tx } },
      ],
      set,
    );
    return loan;
  },

  recordLoanPayment: async ({ loanId, walletId, principalMinor, interestMinor, date, note }) => {
    const { userId, dataset } = get();
    const loan = dataset.loans.find((l) => l.id === loanId && !l.deletedAt);
    if (!loan) throw new Error('Loan not found.');
    if (principalMinor <= 0 && interestMinor <= 0) throw new Error('Enter a valid repayment amount.');

    const feeCat = dataset.categories.find((c) => c.kind === 'expense' && c.name.toLowerCase().includes('fee'));
    const intCat = dataset.categories.find((c) => c.kind === 'income' && c.name.toLowerCase().includes('interest'));

    const newTxs: Transaction[] = [];
    let principalTxId: string | null = null;
    let interestTxId: string | null = null;

    if (principalMinor > 0) {
      const pTx: Transaction = {
        ...newEntityMeta(userId),
        type: loan.direction === 'borrowed' ? 'loan_repayment_paid' : 'loan_repayment_received',
        amountMinor: principalMinor,
        categoryId: null,
        walletId,
        toWalletId: null,
        creditCardId: null,
        loanId,
        transactionDate: date,
        description: note?.trim() || `${loan.title} — principal`,
        operationId: createId(),
      };
      principalTxId = pTx.id;
      newTxs.push(pTx);
    }

    if (interestMinor > 0) {
      const iTx: Transaction = {
        ...newEntityMeta(userId),
        type: loan.direction === 'borrowed' ? 'loan_interest_paid' : 'loan_interest_received',
        amountMinor: interestMinor,
        categoryId: loan.direction === 'borrowed' ? (feeCat?.id ?? null) : (intCat?.id ?? null),
        walletId,
        toWalletId: null,
        creditCardId: null,
        loanId,
        transactionDate: date,
        description: note?.trim() || `${loan.title} — interest`,
        operationId: createId(),
      };
      interestTxId = iTx.id;
      newTxs.push(iTx);
    }

    const payment: LoanPayment = {
      ...newEntityMeta(userId),
      loanId,
      walletId,
      principalMinor,
      interestMinor,
      paymentDate: date,
      note: (note ?? '').trim(),
      principalTransactionId: principalTxId,
      interestTransactionId: interestTxId,
    };

    const nextDataset: FinanceDataset = {
      ...dataset,
      loanPayments: [payment, ...dataset.loanPayments],
      transactions: [...newTxs, ...dataset.transactions],
    };

    await persistAndQueue(
      userId,
      nextDataset,
      [
        { entityType: 'loan_payments', entityId: payment.id, action: 'upsert', baseVersion: 0, payload: { ...payment } },
        ...newTxs.map((t) => ({ entityType: 'transactions' as const, entityId: t.id, action: 'upsert' as const, baseVersion: 0, payload: { ...t } })),
      ],
      set,
    );
    await get().refreshAlerts();
  },

  deleteLoan: async (id) => {
    const { userId, dataset } = get();
    const existing = dataset.loans.find((l) => l.id === id);
    if (!existing) return;
    const ts = nowISO();
    const linkedTxs = dataset.transactions.filter((t) => t.loanId === id && !t.deletedAt);
    const nextDataset: FinanceDataset = {
      ...dataset,
      loans: dataset.loans.map((l) => (l.id === id ? { ...l, deletedAt: ts, updatedAt: ts, version: l.version + 1 } : l)),
      transactions: dataset.transactions.map((t) =>
        t.loanId === id && !t.deletedAt
          ? { ...t, deletedAt: ts, updatedAt: ts, version: t.version + 1, syncStatus: 'pending' as const }
          : t,
      ),
    };
    await persistAndQueue(
      userId,
      nextDataset,
      [
        { entityType: 'loans', entityId: id, action: 'delete', baseVersion: existing.version, payload: { id, deletedAt: ts } },
        ...linkedTxs.map((t) => ({
          entityType: 'transactions' as const,
          entityId: t.id,
          action: 'delete' as const,
          baseVersion: t.version,
          payload: { id: t.id, deletedAt: ts },
        })),
      ],
      set,
    );
  },

  upsertBudget: async ({ monthKey, categoryId, limitMinor }) => {
    const { userId, dataset } = get();
    const existing = dataset.budgets.find(
      (b) => !b.deletedAt && b.monthKey === monthKey && b.categoryId === categoryId,
    );
    if (existing) {
      const updated: Budget = { ...existing, limitMinor, updatedAt: nowISO(), version: existing.version + 1, syncStatus: 'pending' };
      const nextDataset: FinanceDataset = {
        ...dataset,
        budgets: dataset.budgets.map((b) => (b.id === existing.id ? updated : b)),
      };
      await persistAndQueue(
        userId,
        nextDataset,
        [{ entityType: 'budgets', entityId: updated.id, action: 'upsert', baseVersion: existing.version, payload: { ...updated } }],
        set,
      );
      await get().refreshAlerts();
      return updated;
    }
    const created: Budget = { ...newEntityMeta(userId), monthKey, categoryId, limitMinor };
    const nextDataset: FinanceDataset = { ...dataset, budgets: [...dataset.budgets, created] };
    await persistAndQueue(
      userId,
      nextDataset,
      [{ entityType: 'budgets', entityId: created.id, action: 'upsert', baseVersion: 0, payload: { ...created } }],
      set,
    );
    await get().refreshAlerts();
    return created;
  },

  deleteBudget: async (id) => {
    const { userId, dataset } = get();
    const existing = dataset.budgets.find((b) => b.id === id);
    if (!existing) return;
    const ts = nowISO();
    const nextDataset: FinanceDataset = {
      ...dataset,
      budgets: dataset.budgets.map((b) => (b.id === id ? { ...b, deletedAt: ts, updatedAt: ts, version: b.version + 1 } : b)),
    };
    await persistAndQueue(
      userId,
      nextDataset,
      [{ entityType: 'budgets', entityId: id, action: 'delete', baseVersion: existing.version, payload: { id, deletedAt: ts } }],
      set,
    );
  },

  addSavingsGoal: async (input) => {
    const { userId, dataset } = get();
    const goal: SavingsGoal = {
      ...newEntityMeta(userId),
      name: input.name.trim(),
      targetMinor: input.targetMinor,
      targetDate: input.targetDate,
      icon: input.icon ?? 'Target',
      color: input.color ?? '#45B88C',
      isCompleted: false,
    };
    const nextDataset: FinanceDataset = { ...dataset, savingsGoals: [...dataset.savingsGoals, goal] };
    await persistAndQueue(
      userId,
      nextDataset,
      [{ entityType: 'savings_goals', entityId: goal.id, action: 'upsert', baseVersion: 0, payload: { ...goal } }],
      set,
    );
    return goal;
  },

  allocateToGoal: async ({ goalId, amountMinor, date, note }) => {
    const { userId, dataset } = get();
    const summary = computeFinancialSummary(dataset);
    // Rule 12: total allocated savings cannot exceed Savings wallet balance
    if (amountMinor > 0 && amountMinor > summary.unallocatedSavingsMinor) {
      throw new Error('Total allocated savings cannot exceed your Savings wallet balance.');
    }
    const goalSummary = summary.goalSummaries.find((g) => g.goal.id === goalId);
    if (!goalSummary) throw new Error('Savings goal not found.');
    if (amountMinor < 0 && Math.abs(amountMinor) > goalSummary.allocatedMinor) {
      throw new Error('Cannot withdraw more than allocated to this goal.');
    }
    const allocation = {
      ...newEntityMeta(userId),
      goalId,
      amountMinor,
      allocationDate: date,
      note: (note ?? '').trim(),
    };
    const nextDataset: FinanceDataset = {
      ...dataset,
      savingsAllocations: [allocation, ...dataset.savingsAllocations],
    };
    await persistAndQueue(
      userId,
      nextDataset,
      [{ entityType: 'savings_allocations', entityId: allocation.id, action: 'upsert', baseVersion: 0, payload: { ...allocation } }],
      set,
    );
  },

  toggleGoalCompleted: async (goalId) => {
    const { userId, dataset } = get();
    const existing = dataset.savingsGoals.find((g) => g.id === goalId);
    if (!existing) return;
    const updated = { ...existing, isCompleted: !existing.isCompleted, updatedAt: nowISO(), version: existing.version + 1 };
    const nextDataset: FinanceDataset = {
      ...dataset,
      savingsGoals: dataset.savingsGoals.map((g) => (g.id === goalId ? updated : g)),
    };
    await persistAndQueue(
      userId,
      nextDataset,
      [{ entityType: 'savings_goals', entityId: goalId, action: 'upsert', baseVersion: existing.version, payload: { ...updated } }],
      set,
    );
  },

  deleteSavingsGoal: async (id) => {
    const { userId, dataset } = get();
    const existing = dataset.savingsGoals.find((g) => g.id === id);
    if (!existing) return;
    const ts = nowISO();
    const nextDataset: FinanceDataset = {
      ...dataset,
      savingsGoals: dataset.savingsGoals.map((g) => (g.id === id ? { ...g, deletedAt: ts, updatedAt: ts, version: g.version + 1 } : g)),
    };
    await persistAndQueue(
      userId,
      nextDataset,
      [{ entityType: 'savings_goals', entityId: id, action: 'delete', baseVersion: existing.version, payload: { id, deletedAt: ts } }],
      set,
    );
  },

  addReminder: async (input) => {
    const { userId, dataset } = get();
    const reminder: Reminder = {
      ...newEntityMeta(userId),
      title: input.title.trim(),
      type: input.type,
      dueDate: input.dueDate,
      amountMinor: input.amountMinor,
      offsetDays: input.offsetDays.length ? input.offsetDays : [0],
      linkedEntityId: input.linkedEntityId ?? null,
      isCompleted: false,
      note: (input.note ?? '').trim(),
    };
    const nextDataset: FinanceDataset = { ...dataset, reminders: [reminder, ...dataset.reminders] };
    await persistAndQueue(
      userId,
      nextDataset,
      [{ entityType: 'reminders', entityId: reminder.id, action: 'upsert', baseVersion: 0, payload: { ...reminder } }],
      set,
    );
    await get().refreshAlerts();
    return reminder;
  },

  toggleReminderCompleted: async (id) => {
    const { userId, dataset } = get();
    const existing = dataset.reminders.find((r) => r.id === id);
    if (!existing) return;
    const updated = { ...existing, isCompleted: !existing.isCompleted, updatedAt: nowISO(), version: existing.version + 1 };
    const nextDataset: FinanceDataset = {
      ...dataset,
      reminders: dataset.reminders.map((r) => (r.id === id ? updated : r)),
    };
    await persistAndQueue(
      userId,
      nextDataset,
      [{ entityType: 'reminders', entityId: id, action: 'upsert', baseVersion: existing.version, payload: { ...updated } }],
      set,
    );
  },

  deleteReminder: async (id) => {
    const { userId, dataset } = get();
    const existing = dataset.reminders.find((r) => r.id === id);
    if (!existing) return;
    const ts = nowISO();
    const nextDataset: FinanceDataset = {
      ...dataset,
      reminders: dataset.reminders.map((r) => (r.id === id ? { ...r, deletedAt: ts, updatedAt: ts, version: r.version + 1 } : r)),
    };
    await persistAndQueue(
      userId,
      nextDataset,
      [{ entityType: 'reminders', entityId: id, action: 'delete', baseVersion: existing.version, payload: { id, deletedAt: ts } }],
      set,
    );
  },

  markNotificationRead: async (id) => {
    const { userId, dataset } = get();
    const nextDataset: FinanceDataset = {
      ...dataset,
      notifications: dataset.notifications.map((n) => (n.id === id ? { ...n, isRead: true, updatedAt: nowISO() } : n)),
    };
    await saveEncryptedDataset(userId, nextDataset);
    set({ dataset: nextDataset });
  },

  markAllNotificationsRead: async () => {
    const { userId, dataset } = get();
    const ts = nowISO();
    const nextDataset: FinanceDataset = {
      ...dataset,
      notifications: dataset.notifications.map((n) => ({ ...n, isRead: true, updatedAt: ts })),
    };
    await saveEncryptedDataset(userId, nextDataset);
    set({ dataset: nextDataset });
  },

  clearReadNotifications: async () => {
    const { userId, dataset } = get();
    const nextDataset: FinanceDataset = {
      ...dataset,
      notifications: dataset.notifications.filter((n) => !n.isRead),
    };
    await saveEncryptedDataset(userId, nextDataset);
    set({ dataset: nextDataset });
  },

  restoreDataset: async (incoming) => {
    const { userId, dataset } = get();
    const snapshot = JSON.parse(JSON.stringify(dataset)) as FinanceDataset;
    try {
      const merged = mergeDatasetsForRestore(dataset, incoming);
      // Validate engine calculation before committing
      computeFinancialSummary(merged);
      await saveEncryptedDataset(userId, merged);
      set({ dataset: merged });
      await get().refreshAlerts();
    } catch (err) {
      // Safe rollback
      await saveEncryptedDataset(userId, snapshot);
      set({ dataset: snapshot });
      throw err;
    }
  },
}));
