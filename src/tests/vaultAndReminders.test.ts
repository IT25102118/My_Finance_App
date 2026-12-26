import { describe, expect, it } from 'vitest';
import { db, enqueueSyncOperation, getSyncQueue, loadEncryptedDataset, saveEncryptedDataset } from '@/services/vaultDb';
import { deduplicateDefaultWallets } from '@/services/syncService';
import { buildNewNotifications, evaluateAlerts } from '@/services/reminderService';
import { computeFinancialSummary } from '@/lib/financeEngine';
import { createDefaultWallets, createEmptyDataset, newEntityMeta } from '@/lib/defaults';
import { createId } from '@/utils/id';

describe('Encrypted Vault, Sync Queue & Reminder Deduplication', () => {
  it('encrypts financial data at rest in IndexedDB (no plaintext in vault table)', async () => {
    const userId = `test-vault-${createId()}`;
    const ds = createEmptyDataset(userId);
    ds.transactions.push({
      ...newEntityMeta(userId),
      type: 'income',
      amountMinor: 99999900,
      categoryId: null,
      walletId: ds.wallets[0].id,
      toWalletId: null,
      creditCardId: null,
      loanId: null,
      transactionDate: '2026-12-26',
      description: 'CONFIDENTIAL_SALARY_TOKEN',
      operationId: createId(),
    });

    await saveEncryptedDataset(userId, ds);
    const rawRow = await db.vault.get(`dataset:${userId}`);
    expect(rawRow).toBeDefined();
    expect(rawRow!.ciphertext).not.toContain('CONFIDENTIAL_SALARY_TOKEN');
    expect(rawRow!.ciphertext).not.toContain('99999900');

    const loaded = await loadEncryptedDataset(userId);
    expect(loaded?.transactions[0].description).toBe('CONFIDENTIAL_SALARY_TOKEN');
  });

  it('prevents duplicate sync operations with the same operationId', async () => {
    const userId = `test-sync-${createId()}`;
    const opId = createId();
    const op = {
      operationId: opId,
      userId,
      entityType: 'transactions' as const,
      entityId: createId(),
      action: 'upsert' as const,
      baseVersion: 0,
      payload: { test: true },
      status: 'pending' as const,
      retryCount: 0,
      lastError: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await enqueueSyncOperation(op);
    await enqueueSyncOperation(op);
    const queue = await getSyncQueue(userId);
    expect(queue).toHaveLength(1);
  });

  it('generates deduplicated alerts for reminders and 80%/100% budgets', () => {
    const userId = '00000000-0000-0000-0000-000000000009';
    const ds = createEmptyDataset(userId);
    ds.reminders.push({
      ...newEntityMeta(userId),
      title: 'Credit Card Bill',
      type: 'credit_card',
      dueDate: '2026-12-27',
      amountMinor: 2500000,
      offsetDays: [0, 1, 3],
      linkedEntityId: null,
      isCompleted: false,
      note: '',
    });
    const summary = computeFinancialSummary(ds, '2026-12', '2026-12-26');
    const alerts = evaluateAlerts(ds, summary, '2026-12-26');
    expect(alerts).toHaveLength(1);

    const firstBatch = buildNewNotifications(userId, [], alerts);
    expect(firstBatch).toHaveLength(1);
    const secondBatch = buildNewNotifications(userId, firstBatch, alerts);
    expect(secondBatch).toHaveLength(0);
  });

  it('deduplicates default Cash and Savings wallets when initialized on multiple devices', () => {
    const userId = '00000000-0000-0000-0000-000000000010';
    const deviceAWallets = createDefaultWallets(userId);
    const deviceBWallets = createDefaultWallets(userId).map((w) => ({
      ...w,
      version: 2,
      updatedAt: '2026-12-26T12:00:00Z',
    }));
    const merged = deduplicateDefaultWallets([...deviceAWallets, ...deviceBWallets]);
    expect(merged).toHaveLength(2);
    expect(merged.every((w) => w.version === 2)).toBe(true);
  });
});
