import type { BackupPayload, EncryptedEnvelope, FinanceDataset } from '@/types/finance';
import { decryptWithPassphrase, encryptWithPassphrase, sha256Hex } from '@/lib/crypto';
import { nowISO } from '@/utils/date';

const REQUIRED_DATASET_KEYS: Array<keyof FinanceDataset> = [
  'wallets',
  'categories',
  'transactions',
  'creditCards',
  'loans',
  'loanPayments',
  'budgets',
  'savingsGoals',
  'savingsAllocations',
  'reminders',
  'notifications',
];

export async function createEncryptedBackup(
  userId: string,
  dataset: FinanceDataset,
  passphrase: string,
): Promise<string> {
  if (passphrase.length < 8) {
    throw new Error('Passphrase must be at least 8 characters');
  }
  const dataJson = JSON.stringify(dataset);
  const checksum = await sha256Hex(dataJson);
  const payload: BackupPayload = {
    format: 'my-finance-backup',
    schemaVersion: 1,
    exportedAt: nowISO(),
    currency: 'LKR',
    userId,
    checksum,
    data: dataset,
  };
  const envelope = await encryptWithPassphrase(JSON.stringify(payload), passphrase);
  return JSON.stringify(envelope, null, 2);
}

export async function parseAndVerifyEncryptedBackup(
  rawFileText: string,
  passphrase: string,
): Promise<BackupPayload> {
  const envelope = JSON.parse(rawFileText) as EncryptedEnvelope;
  if (envelope?.v !== 1 || envelope?.alg !== 'AES-GCM' || !envelope.ciphertext || !envelope.salt || !envelope.iv) {
    throw new Error('Invalid backup envelope format');
  }
  const plaintext = await decryptWithPassphrase(envelope, passphrase);
  const payload = JSON.parse(plaintext) as BackupPayload;

  if (payload?.format !== 'my-finance-backup' || payload?.schemaVersion !== 1 || !payload.data) {
    throw new Error('Unsupported backup format or schema version');
  }
  for (const key of REQUIRED_DATASET_KEYS) {
    if (!Array.isArray(payload.data[key])) {
      throw new Error(`Backup missing section: ${key}`);
    }
  }
  const checksum = await sha256Hex(JSON.stringify(payload.data));
  if (checksum !== payload.checksum) {
    throw new Error('Backup integrity checksum mismatch');
  }
  return payload;
}

/**
 * Merges incoming backup entities by ID (deduplicating duplicates) and prefers the newer version.
 */
export function mergeDatasetsForRestore(
  current: FinanceDataset,
  incoming: FinanceDataset,
): FinanceDataset {
  const mergeList = <T extends { id: string; version: number; updatedAt: string }>(
    base: T[],
    added: T[],
  ): T[] => {
    const map = new Map<string, T>();
    for (const item of base) map.set(item.id, item);
    for (const item of added) {
      const existing = map.get(item.id);
      if (
        !existing ||
        item.version > existing.version ||
        (item.version === existing.version && item.updatedAt > existing.updatedAt)
      ) {
        map.set(item.id, item);
      }
    }
    return Array.from(map.values());
  };

  return {
    wallets: mergeList(current.wallets, incoming.wallets),
    categories: mergeList(current.categories, incoming.categories),
    transactions: mergeList(current.transactions, incoming.transactions),
    creditCards: mergeList(current.creditCards, incoming.creditCards),
    loans: mergeList(current.loans, incoming.loans),
    loanPayments: mergeList(current.loanPayments, incoming.loanPayments),
    budgets: mergeList(current.budgets, incoming.budgets),
    savingsGoals: mergeList(current.savingsGoals, incoming.savingsGoals),
    savingsAllocations: mergeList(current.savingsAllocations, incoming.savingsAllocations),
    reminders: mergeList(current.reminders, incoming.reminders),
    notifications: mergeList(current.notifications, incoming.notifications),
  };
}
