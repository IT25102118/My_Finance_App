import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { getSyncQueue, updateSyncOperation } from '@/services/vaultDb';
import type {
  AppNotification,
  Budget,
  Category,
  CreditCard,
  FinanceDataset,
  Loan,
  LoanPayment,
  Reminder,
  ReminderOffset,
  SavingsAllocation,
  SavingsGoal,
  SyncEntityType,
  SyncOperation,
  SyncStatus,
  Transaction,
  Wallet,
} from '@/types/finance';

export interface SyncRunResult {
  status: SyncStatus;
  syncedCount: number;
  failedCount: number;
  conflictCount: number;
  mergedDataset?: FinanceDataset;
  message: string;
}

const TABLE_MAP: Record<SyncEntityType, string> = {
  wallets: 'wallets',
  categories: 'categories',
  transactions: 'transactions',
  credit_cards: 'credit_cards',
  loans: 'loans',
  loan_payments: 'loan_payments',
  budgets: 'budgets',
  savings_goals: 'savings_goals',
  savings_allocations: 'savings_allocations',
  reminders: 'reminders',
  notifications: 'notifications',
};

/**
 * Deduplicates default wallets by kind ('cash' | 'savings'), preferring the newer/remote record
 * so multi-device initialization never creates duplicate default wallets.
 */
export function deduplicateDefaultWallets(wallets: Wallet[]): Wallet[] {
  const seenDefault = new Map<string, Wallet>();
  const others: Wallet[] = [];

  for (const w of wallets) {
    if (w.isDefault && w.deletedAt === null) {
      const prev = seenDefault.get(w.kind);
      if (!prev || w.version > prev.version || (w.version === prev.version && w.updatedAt > prev.updatedAt)) {
        seenDefault.set(w.kind, w);
      }
    } else {
      others.push(w);
    }
  }
  return [...Array.from(seenDefault.values()), ...others];
}

function mergeById<T extends { id: string; version: number; updatedAt: string }>(
  local: T[],
  remote: T[],
  protectedIds: Set<string>,
): T[] {
  const map = new Map<string, T>();
  for (const item of local) map.set(item.id, item);
  for (const r of remote) {
    if (protectedIds.has(r.id)) continue; // Never silently overwrite pending/conflict local edits
    const prev = map.get(r.id);
    if (!prev || r.version > prev.version || (r.version === prev.version && r.updatedAt >= prev.updatedAt)) {
      map.set(r.id, r);
    }
  }
  return Array.from(map.values());
}

/**
 * Pulls authoritative remote rows for all user tables (protected by RLS auth.uid())
 * and safely merges them with the local encrypted dataset.
 */
export async function pullRemoteDataset(
  local: FinanceDataset,
  protectedEntityIds: Set<string>,
): Promise<FinanceDataset | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const [wRes, cRes, txRes, ccRes, lRes, lpRes, bRes, sgRes, saRes, rRes, nRes] = await Promise.all([
    supabase.from('wallets').select('*'),
    supabase.from('categories').select('*'),
    supabase.from('transactions').select('*'),
    supabase.from('credit_cards').select('*'),
    supabase.from('loans').select('*'),
    supabase.from('loan_payments').select('*'),
    supabase.from('budgets').select('*'),
    supabase.from('savings_goals').select('*'),
    supabase.from('savings_allocations').select('*'),
    supabase.from('reminders').select('*'),
    supabase.from('notifications').select('*'),
  ]);

  const firstErr = [wRes, cRes, txRes, ccRes, lRes, lpRes, bRes, sgRes, saRes, rRes, nRes].find((r) => r.error)?.error;
  if (firstErr) {
    throw new Error(firstErr.message);
  }

  const base = (row: Record<string, unknown>) => ({
    id: String(row.id),
    userId: String(row.user_id),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    version: Number(row.version ?? 1),
    deletedAt: row.deleted_at ? String(row.deleted_at) : null,
    syncStatus: 'synced' as const,
  });

  const remoteWallets: Wallet[] = (wRes.data ?? []).map((r) => ({
    ...base(r),
    name: String(r.name),
    kind: r.kind as Wallet['kind'],
    openingBalanceMinor: Number(r.opening_balance_minor ?? 0),
    currency: 'LKR',
    isDefault: Boolean(r.is_default),
  }));

  const remoteCategories: Category[] = (cRes.data ?? []).map((r) => ({
    ...base(r),
    name: String(r.name),
    nameSi: r.name_si ? String(r.name_si) : undefined,
    kind: r.kind as Category['kind'],
    icon: String(r.icon ?? 'Tag'),
    color: String(r.color ?? '#45B88C'),
    isSystem: Boolean(r.is_system),
  }));

  const remoteTx: Transaction[] = (txRes.data ?? []).map((r) => ({
    ...base(r),
    type: r.type as Transaction['type'],
    amountMinor: Number(r.amount_minor),
    categoryId: r.category_id ? String(r.category_id) : null,
    walletId: r.wallet_id ? String(r.wallet_id) : null,
    toWalletId: r.to_wallet_id ? String(r.to_wallet_id) : null,
    creditCardId: r.credit_card_id ? String(r.credit_card_id) : null,
    loanId: r.loan_id ? String(r.loan_id) : null,
    transactionDate: String(r.transaction_date),
    description: String(r.description ?? ''),
    operationId: String(r.operation_id),
  }));

  const remoteCards: CreditCard[] = (ccRes.data ?? []).map((r) => ({
    ...base(r),
    nickname: String(r.nickname),
    lastFourDigits: String(r.last_four_digits ?? ''),
    creditLimitMinor: Number(r.credit_limit_minor),
    openingBalanceMinor: Number(r.opening_balance_minor ?? 0),
    statementDay: Number(r.statement_day),
    dueDay: Number(r.due_day),
    minimumPaymentMinor: Number(r.minimum_payment_minor ?? 0),
    color: String(r.color ?? '#247F66'),
  }));

  const remoteLoans: Loan[] = (lRes.data ?? []).map((r) => ({
    ...base(r),
    title: String(r.title),
    counterparty: String(r.counterparty),
    direction: r.direction as Loan['direction'],
    isPersonalLoan: Boolean(r.is_personal_loan),
    principalMinor: Number(r.principal_minor),
    interestRatePercent: Number(r.interest_rate_percent ?? 0),
    startDate: String(r.start_date),
    dueDate: r.due_date ? String(r.due_date) : null,
    walletId: String(r.wallet_id),
    notes: String(r.notes ?? ''),
  }));

  const remoteLoanPayments: LoanPayment[] = (lpRes.data ?? []).map((r) => ({
    ...base(r),
    loanId: String(r.loan_id),
    walletId: String(r.wallet_id),
    principalMinor: Number(r.principal_minor ?? 0),
    interestMinor: Number(r.interest_minor ?? 0),
    paymentDate: String(r.payment_date),
    note: String(r.note ?? ''),
    principalTransactionId: r.principal_transaction_id ? String(r.principal_transaction_id) : null,
    interestTransactionId: r.interest_transaction_id ? String(r.interest_transaction_id) : null,
  }));

  const remoteBudgets: Budget[] = (bRes.data ?? []).map((r) => ({
    ...base(r),
    monthKey: String(r.month_key),
    categoryId: r.category_id ? String(r.category_id) : null,
    limitMinor: Number(r.limit_minor),
  }));

  const remoteGoals: SavingsGoal[] = (sgRes.data ?? []).map((r) => ({
    ...base(r),
    name: String(r.name),
    targetMinor: Number(r.target_minor),
    targetDate: r.target_date ? String(r.target_date) : null,
    icon: String(r.icon ?? 'Target'),
    color: String(r.color ?? '#45B88C'),
    isCompleted: Boolean(r.is_completed),
  }));

  const remoteAllocations: SavingsAllocation[] = (saRes.data ?? []).map((r) => ({
    ...base(r),
    goalId: String(r.goal_id),
    amountMinor: Number(r.amount_minor),
    allocationDate: String(r.allocation_date),
    note: String(r.note ?? ''),
  }));

  const remoteReminders: Reminder[] = (rRes.data ?? []).map((r) => ({
    ...base(r),
    title: String(r.title),
    type: r.type as Reminder['type'],
    dueDate: String(r.due_date),
    amountMinor: Number(r.amount_minor ?? 0),
    offsetDays: (Array.isArray(r.offset_days) ? r.offset_days : [0]) as ReminderOffset[],
    linkedEntityId: r.linked_entity_id ? String(r.linked_entity_id) : null,
    isCompleted: Boolean(r.is_completed),
    note: String(r.note ?? ''),
  }));

  const remoteNotifications: AppNotification[] = (nRes.data ?? []).map((r) => ({
    ...base(r),
    title: String(r.title),
    body: String(r.body),
    category: r.category as AppNotification['category'],
    dedupeKey: String(r.dedupe_key),
    isRead: Boolean(r.is_read),
    relatedPath: r.related_path ? String(r.related_path) : null,
  }));

  return {
    wallets: deduplicateDefaultWallets(mergeById(local.wallets, remoteWallets, protectedEntityIds)),
    categories: mergeById(local.categories, remoteCategories, protectedEntityIds),
    transactions: mergeById(local.transactions, remoteTx, protectedEntityIds),
    creditCards: mergeById(local.creditCards, remoteCards, protectedEntityIds),
    loans: mergeById(local.loans, remoteLoans, protectedEntityIds),
    loanPayments: mergeById(local.loanPayments, remoteLoanPayments, protectedEntityIds),
    budgets: mergeById(local.budgets, remoteBudgets, protectedEntityIds),
    savingsGoals: mergeById(local.savingsGoals, remoteGoals, protectedEntityIds),
    savingsAllocations: mergeById(local.savingsAllocations, remoteAllocations, protectedEntityIds),
    reminders: mergeById(local.reminders, remoteReminders, protectedEntityIds),
    notifications: mergeById(local.notifications, remoteNotifications, protectedEntityIds),
  };
}

/**
 * Bidirectional sync: pushes pending idempotent operations via `apply_sync_operation`,
 * then pulls authoritative remote state without overwriting pending/conflicted local edits.
 */
export async function runSyncQueue(
  userId: string,
  localDataset?: FinanceDataset,
): Promise<SyncRunResult> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      status: 'offline',
      syncedCount: 0,
      failedCount: 0,
      conflictCount: 0,
      message: 'Supabase not configured — running in Local Encrypted Mode.',
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      status: 'offline',
      syncedCount: 0,
      failedCount: 0,
      conflictCount: 0,
      message: 'No internet connection. Changes are safely queued locally.',
    };
  }

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr || !sessionData.session) {
    return {
      status: 'failed',
      syncedCount: 0,
      failedCount: 0,
      conflictCount: 0,
      message: 'Session expired. Sign in again — your pending offline records are preserved.',
    };
  }

  const queue = await getSyncQueue(userId);
  const pending = queue.filter((op) => op.status === 'pending' || op.status === 'failed');

  let syncedCount = 0;
  let failedCount = 0;
  let conflictCount = 0;

  for (const op of pending) {
    await updateSyncOperation(op.operationId, { status: 'syncing', lastError: null });
    try {
      const { data, error } = await supabase.rpc('apply_sync_operation', {
        p_operation_id: op.operationId,
        p_entity_type: TABLE_MAP[op.entityType],
        p_entity_id: op.entityId,
        p_action: op.action,
        p_base_version: op.baseVersion,
        p_payload: op.payload,
        p_force_overwrite: Boolean(op.forceOverwrite),
      });

      if (error) {
        await updateSyncOperation(op.operationId, {
          status: 'failed',
          retryCount: op.retryCount + 1,
          lastError: error.message,
        });
        failedCount++;
        continue;
      }

      const result = data as { status?: string; message?: string } | null;
      if (result?.status === 'conflict') {
        await updateSyncOperation(op.operationId, {
          status: 'conflict',
          lastError: result.message ?? 'Remote record has a newer version.',
        });
        conflictCount++;
      } else {
        await updateSyncOperation(op.operationId, {
          status: 'synced',
          lastError: null,
        });
        syncedCount++;
      }
    } catch (err) {
      await updateSyncOperation(op.operationId, {
        status: 'failed',
        retryCount: op.retryCount + 1,
        lastError: err instanceof Error ? err.message : 'Network error',
      });
      failedCount++;
    }
  }

  // Pull remote updates protecting any entity that still has pending/failed/conflict operations
  let mergedDataset: FinanceDataset | undefined;
  if (localDataset) {
    try {
      const refreshedQueue = await getSyncQueue(userId);
      const protectedIds = new Set(
        refreshedQueue
          .filter((q) => q.status === 'pending' || q.status === 'failed' || q.status === 'conflict')
          .map((q) => q.entityId),
      );
      mergedDataset = (await pullRemoteDataset(localDataset, protectedIds)) ?? undefined;
    } catch {
      // Preserve local data untouched if pull fails
    }
  }

  const finalStatus: SyncStatus =
    conflictCount > 0 ? 'conflict' : failedCount > 0 ? 'failed' : 'synced';

  return {
    status: finalStatus,
    syncedCount,
    failedCount,
    conflictCount,
    mergedDataset,
    message: `Synced ${syncedCount}, failed ${failedCount}, conflicts ${conflictCount}.`,
  };
}

export function deriveOverallSyncStatus(queue: SyncOperation[], online: boolean, cloudEnabled: boolean): SyncStatus {
  if (!cloudEnabled) return 'offline';
  if (!online) return 'offline';
  if (queue.some((q) => q.status === 'conflict')) return 'conflict';
  if (queue.some((q) => q.status === 'syncing')) return 'syncing';
  if (queue.some((q) => q.status === 'failed')) return 'failed';
  if (queue.some((q) => q.status === 'pending')) return 'pending';
  return 'synced';
}
