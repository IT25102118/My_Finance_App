import { describe, expect, it } from 'vitest';
import { hashPin, verifyPin } from '@/lib/crypto';
import { createEncryptedBackup, mergeDatasetsForRestore, parseAndVerifyEncryptedBackup } from '@/services/backupService';
import { createEmptyDataset, LOCAL_USER_ID, newEntityMeta } from '@/lib/defaults';
import { formatLKR, sanitizeSpreadsheetCell, toMinorUnits } from '@/utils/money';
import { createId } from '@/utils/id';

describe('Money, Security & Backup Utilities', () => {
  it('converts decimal strings to exact minor units with zero floating point drift', () => {
    expect(toMinorUnits('1250.50')).toBe(125050);
    expect(toMinorUnits('0.10') + toMinorUnits('0.20')).toBe(30);
    expect(toMinorUnits('1,000,000.99')).toBe(100000099);
    expect(() => toMinorUnits('12.345')).toThrow();
    expect(formatLKR(125050, 'en')).toContain('1,250.50');
  });

  it('sanitizes Excel formula injection prefixes', () => {
    expect(sanitizeSpreadsheetCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(sanitizeSpreadsheetCell('+1234')).toBe("'+1234");
    expect(sanitizeSpreadsheetCell('-100')).toBe("'-100");
    expect(sanitizeSpreadsheetCell('@cmd')).toBe("'@cmd");
    expect(sanitizeSpreadsheetCell('Groceries')).toBe('Groceries');
  });

  it('hashes and verifies 6-digit PINs securely with PBKDF2 + random salt', async () => {
    const hashed = await hashPin('482910');
    expect(hashed.hash).not.toContain('482910');
    expect(await verifyPin('482910', hashed.hash, hashed.salt, hashed.iterations)).toBe(true);
    expect(await verifyPin('482911', hashed.hash, hashed.salt, hashed.iterations)).toBe(false);
  });

  it('creates, decrypts, verifies, and rejects tampered encrypted backups', async () => {
    const ds = createEmptyDataset(LOCAL_USER_ID);
    ds.transactions.push({
      ...newEntityMeta(LOCAL_USER_ID),
      type: 'expense',
      amountMinor: 55000,
      categoryId: null,
      walletId: ds.wallets[0].id,
      toWalletId: null,
      creditCardId: null,
      loanId: null,
      transactionDate: '2026-12-26',
      description: 'සිංහල විස්තරය — Grocery test',
      operationId: createId(),
    });

    const raw = await createEncryptedBackup(LOCAL_USER_ID, ds, 'StrongPassphrase#2026');
    expect(raw).not.toContain('Grocery test');
    expect(raw).not.toContain('55000');

    const verified = await parseAndVerifyEncryptedBackup(raw, 'StrongPassphrase#2026');
    expect(verified.data.transactions).toHaveLength(1);
    expect(verified.data.transactions[0].description).toContain('සිංහල විස්තරය');

    await expect(parseAndVerifyEncryptedBackup(raw, 'WrongPassphrase!')).rejects.toThrow();

    const merged = mergeDatasetsForRestore(ds, verified.data);
    expect(merged.transactions).toHaveLength(1); // deduplicated by ID
  });
});
