import type { AppLanguage, ISODate, MonthKey } from '@/types/finance';

export const APP_TIMEZONE = 'Asia/Colombo';

/** Returns YYYY-MM-DD in Asia/Colombo timezone */
export function todayColombo(): ISODate {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Returns YYYY-MM for a date or today in Asia/Colombo */
export function monthKeyOf(date?: ISODate): MonthKey {
  const target = date ?? todayColombo();
  return target.slice(0, 7);
}

/** Shifts YYYY-MM by delta months */
export function shiftMonthKey(monthKey: MonthKey, delta: number): MonthKey {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Adds days to an ISODate string safely using UTC calendar math */
export function addDays(dateStr: ISODate, days: number): ISODate {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** Whole-day difference (target - base) */
export function diffDays(base: ISODate, target: ISODate): number {
  const [y1, m1, d1] = base.split('-').map(Number);
  const [y2, m2, d2] = target.split('-').map(Number);
  const ms1 = Date.UTC(y1, m1 - 1, d1);
  const ms2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((ms2 - ms1) / 86_400_000);
}

export function formatDisplayDate(dateStr: ISODate, language: AppLanguage = 'en'): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat(language === 'si' ? 'si-LK' : 'en-LK', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(dt);
}

export function formatMonthLabel(monthKey: MonthKey, language: AppLanguage = 'en'): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return new Intl.DateTimeFormat(language === 'si' ? 'si-LK' : 'en-LK', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'long',
  }).format(dt);
}

export function nowISO(): string {
  return new Date().toISOString();
}
