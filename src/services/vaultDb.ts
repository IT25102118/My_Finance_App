import Dexie, { type Table } from 'dexie';
import type { FinanceDataset, SyncOperation, UserSettings } from '@/types/finance';
import { decryptWithKey, encryptWithKey, generateVaultKey } from '@/lib/crypto';
import { nowISO } from '@/utils/date';

interface VaultRecord {
  key: string; // e.g. `dataset:<userId>`
  iv: string;
  ciphertext: string;
  updatedAt: string;
}

interface CryptoKeyRecord {
  id: string; // `vault_key:<userId>`
  key: CryptoKey; // non-extractable Web Crypto AES-GCM key stored natively in IndexedDB
}

export interface PinRecord {
  userId: string;
  hash: string;
  salt: string;
  iterations: number;
  autoLockMinutes: number;
  failedAttempts?: number;
  lockedUntil?: number; // Unix ms cooldown for brute-force resistance
  updatedAt: string;
}

class MyFinanceDB extends Dexie {
  vault!: Table<VaultRecord, string>;
  keys!: Table<CryptoKeyRecord, string>;
  pins!: Table<PinRecord, string>;
  syncQueue!: Table<SyncOperation, string>;
  settings!: Table<UserSettings, string>;

  constructor() {
    super('my_finance_encrypted_db');
    this.version(1).stores({
      vault: 'key, updatedAt',
      keys: 'id',
      pins: 'userId',
      syncQueue: 'operationId, userId, status, entityType, createdAt',
      settings: 'userId',
    });
  }
}

export const db = new MyFinanceDB();

/**
 * Retrieves or creates a non-extractable AES-GCM 256-bit key in IndexedDB.
 * Financial records written to `vault` are always AES-GCM encrypted with a fresh random IV.
 */
async function getOrCreateVaultKey(userId: string): Promise<CryptoKey> {
  const id = `vault_key:${userId}`;
  const existing = await db.keys.get(id);
  if (existing) return existing.key;
  const key = await generateVaultKey();
  await db.keys.put({ id, key });
  return key;
}

export async function saveEncryptedDataset(userId: string, dataset: FinanceDataset): Promise<void> {
  const key = await getOrCreateVaultKey(userId);
  const { iv, ciphertext } = await encryptWithKey(JSON.stringify(dataset), key);
  await db.vault.put({
    key: `dataset:${userId}`,
    iv,
    ciphertext,
    updatedAt: nowISO(),
  });
}

export async function loadEncryptedDataset(userId: string): Promise<FinanceDataset | null> {
  const record = await db.vault.get(`dataset:${userId}`);
  if (!record) return null;
  const key = await getOrCreateVaultKey(userId);
  const json = await decryptWithKey(record.iv, record.ciphertext, key);
  return JSON.parse(json) as FinanceDataset;
}

export async function saveUserSettings(settings: UserSettings): Promise<void> {
  await db.settings.put(settings);
}

export async function loadUserSettings(userId: string): Promise<UserSettings | null> {
  return (await db.settings.get(userId)) ?? null;
}

export async function savePinRecord(record: PinRecord): Promise<void> {
  await db.pins.put(record);
}

export async function loadPinRecord(userId: string): Promise<PinRecord | null> {
  return (await db.pins.get(userId)) ?? null;
}

export async function deletePinRecord(userId: string): Promise<void> {
  await db.pins.delete(userId);
}

export async function enqueueSyncOperation(op: SyncOperation): Promise<void> {
  // Idempotent by operationId
  await db.syncQueue.put(op);
}

export async function getSyncQueue(userId: string): Promise<SyncOperation[]> {
  return db.syncQueue.where('userId').equals(userId).sortBy('createdAt');
}

export async function updateSyncOperation(
  operationId: string,
  patch: Partial<SyncOperation>,
): Promise<void> {
  await db.syncQueue.update(operationId, { ...patch, updatedAt: nowISO() });
}

export async function clearSyncedOperations(userId: string): Promise<void> {
  const ops = await db.syncQueue
    .where('userId')
    .equals(userId)
    .filter((o) => o.status === 'synced')
    .toArray();
  await db.syncQueue.bulkDelete(ops.map((o) => o.operationId));
}
