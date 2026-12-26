import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { getSyncQueue, updateSyncOperation } from '@/services/vaultDb';
import type { SyncEntityType, SyncOperation, SyncStatus } from '@/types/finance';

export interface SyncRunResult {
  status: SyncStatus;
  syncedCount: number;
  failedCount: number;
  conflictCount: number;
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
 * Processes the persistent Dexie sync queue idempotently using Supabase RPC `apply_sync_operation`.
 * Never silently overwrites conflicting records (version > baseVersion).
 */
export async function runSyncQueue(userId: string): Promise<SyncRunResult> {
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

  if (pending.length === 0) {
    const conflicts = queue.filter((op) => op.status === 'conflict').length;
    return {
      status: conflicts > 0 ? 'conflict' : 'synced',
      syncedCount: 0,
      failedCount: 0,
      conflictCount: conflicts,
      message: conflicts > 0 ? `${conflicts} conflict(s) require review.` : 'All changes synced.',
    };
  }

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

  const finalStatus: SyncStatus =
    conflictCount > 0 ? 'conflict' : failedCount > 0 ? 'failed' : 'synced';

  return {
    status: finalStatus,
    syncedCount,
    failedCount,
    conflictCount,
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
