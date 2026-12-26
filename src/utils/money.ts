import type { AppLanguage } from '@/types/finance';

/**
 * Converts a user-entered decimal LKR string/number into exact integer minor units (cents).
 * Example: "1250.50" -> 125050, "500" -> 50000
 */
export function toMinorUnits(input: string | number): number {
  const raw = typeof input === 'number' ? input.toFixed(2) : input.replace(/,/g, '').trim();
  if (!raw) return 0;
  if (!/^-?\d+(\.\d{1,2})?$/.test(raw)) {
    throw new Error('Invalid monetary amount');
  }
  const negative = raw.startsWith('-');
  const abs = negative ? raw.slice(1) : raw;
  const [wholePart, fracPart = ''] = abs.split('.');
  const cents = Number(wholePart) * 100 + Number(fracPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) {
    throw new Error('Amount exceeds safe integer range');
  }
  return negative ? -cents : cents;
}

export function fromMinorUnits(minor: number): number {
  return Math.trunc(minor) / 100;
}

export function minorToInputString(minor: number): string {
  const value = fromMinorUnits(minor);
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

export function formatLKR(
  minor: number,
  language: AppLanguage = 'en',
  options?: { showDecimals?: boolean; showSign?: boolean; compact?: boolean },
): string {
  const locale = language === 'si' ? 'si-LK' : 'en-LK';
  const showDecimals = options?.showDecimals ?? Math.abs(minor) % 100 !== 0;
  const amount = fromMinorUnits(Math.abs(minor));

  const formatted = options?.compact && amount >= 1_000_000
    ? `${(amount / 1_000_000).toFixed(2)}M`
    : options?.compact && amount >= 100_000
      ? `${(amount / 1_000).toFixed(1)}K`
      : new Intl.NumberFormat(locale, {
          minimumFractionDigits: showDecimals ? 2 : 0,
          maximumFractionDigits: showDecimals ? 2 : 0,
        }).format(amount);

  const prefix = minor < 0 ? '-' : options?.showSign && minor > 0 ? '+' : '';
  return `${prefix}Rs. ${formatted}`;
}

export function percentOf(partMinor: number, totalMinor: number): number {
  if (totalMinor <= 0) return 0;
  return Math.round((partMinor / totalMinor) * 1000) / 10;
}

/**
 * Prevents Excel/CSV formula injection (CWE-1236) by prefixing dangerous leading chars with `'`.
 */
export function sanitizeSpreadsheetCell(value: string): string {
  if (!value) return '';
  const first = value[0];
  if (first === '=' || first === '+' || first === '-' || first === '@' || first === '\t' || first === '\r') {
    return `'${value}`;
  }
  return value;
}
