import type { Category, FinanceDataset, UserSettings, Wallet } from '@/types/finance';
import { nowISO } from '@/utils/date';
import { createId } from '@/utils/id';

export const LOCAL_USER_ID = '00000000-0000-0000-0000-000000000001';

export function createDefaultWallets(userId: string): Wallet[] {
  const ts = nowISO();
  return [
    {
      id: `${userId.slice(0, 8)}-0000-4000-8000-000000000001`,
      userId,
      name: 'Cash in Hand',
      kind: 'cash',
      openingBalanceMinor: 0,
      currency: 'LKR',
      isDefault: true,
      createdAt: ts,
      updatedAt: ts,
      version: 1,
      deletedAt: null,
      syncStatus: 'pending',
    },
    {
      id: `${userId.slice(0, 8)}-0000-4000-8000-000000000002`,
      userId,
      name: 'Savings',
      kind: 'savings',
      openingBalanceMinor: 0,
      currency: 'LKR',
      isDefault: true,
      createdAt: ts,
      updatedAt: ts,
      version: 1,
      deletedAt: null,
      syncStatus: 'pending',
    },
  ];
}

const DEFAULT_CATEGORY_SPECS: Array<{
  slug: string;
  name: string;
  nameSi: string;
  kind: 'income' | 'expense';
  icon: string;
  color: string;
}> = [
  { slug: 'salary', name: 'Salary', nameSi: 'වැටුප', kind: 'income', icon: 'Briefcase', color: '#36B37E' },
  { slug: 'business', name: 'Freelance / Business', nameSi: 'ව්‍යාපාර / අමතර ආදායම්', kind: 'income', icon: 'Laptop', color: '#45B88C' },
  { slug: 'interest', name: 'Interest Income', nameSi: 'පොලී ආදායම', kind: 'income', icon: 'TrendingUp', color: '#6398E8' },
  { slug: 'gift-in', name: 'Gifts & Bonus', nameSi: 'තෑගි සහ ප්‍රසාද', kind: 'income', icon: 'Gift', color: '#E5AE55' },
  { slug: 'other-in', name: 'Other Income', nameSi: 'වෙනත් ආදායම්', kind: 'income', icon: 'PlusCircle', color: '#247F66' },
  { slug: 'food', name: 'Food & Groceries', nameSi: 'ආහාර සහ සිල්ලර', kind: 'expense', icon: 'Utensils', color: '#EF7373' },
  { slug: 'transport', name: 'Transport & Fuel', nameSi: 'ප්‍රවාහන සහ ඉන්ධන', kind: 'expense', icon: 'Car', color: '#E5AE55' },
  { slug: 'bills', name: 'Bills & Utilities', nameSi: 'බිල්පත් සහ උපයෝගිතා', kind: 'expense', icon: 'Zap', color: '#6398E8' },
  { slug: 'housing', name: 'Rent & Housing', nameSi: 'කුලී සහ නිවාස', kind: 'expense', icon: 'Home', color: '#9F7AEA' },
  { slug: 'health', name: 'Healthcare', nameSi: 'සෞඛ්‍යය', kind: 'expense', icon: 'HeartPulse', color: '#F56565' },
  { slug: 'education', name: 'Education', nameSi: 'අධ්‍යාපනය', kind: 'expense', icon: 'GraduationCap', color: '#4FD1C5' },
  { slug: 'shopping', name: 'Shopping', nameSi: 'සාප්පු සවාරි', kind: 'expense', icon: 'ShoppingBag', color: '#F687B3' },
  { slug: 'entertainment', name: 'Entertainment', nameSi: 'විනෝදාස්වාදය', kind: 'expense', icon: 'Film', color: '#F6AD55' },
  { slug: 'fees', name: 'Fees & Interest', nameSi: 'ගාස්තු සහ පොලිය', kind: 'expense', icon: 'Percent', color: '#FC8181' },
  { slug: 'other-ex', name: 'Other Expense', nameSi: 'වෙනත් වියදම්', kind: 'expense', icon: 'MoreHorizontal', color: '#A3B8AE' },
];

export function createDefaultCategories(userId: string): Category[] {
  const ts = nowISO();
  return DEFAULT_CATEGORY_SPECS.map((spec, idx) => ({
    id: `${userId.slice(0, 8)}-cat0-4000-8000-${String(idx + 1).padStart(12, '0')}`,
    userId,
    name: spec.name,
    nameSi: spec.nameSi,
    kind: spec.kind,
    icon: spec.icon,
    color: spec.color,
    isSystem: true,
    createdAt: ts,
    updatedAt: ts,
    version: 1,
    deletedAt: null,
    syncStatus: 'pending',
  }));
}

export function createEmptyDataset(userId: string): FinanceDataset {
  return {
    wallets: createDefaultWallets(userId),
    categories: createDefaultCategories(userId),
    transactions: [],
    creditCards: [],
    loans: [],
    loanPayments: [],
    budgets: [],
    savingsGoals: [],
    savingsAllocations: [],
    reminders: [],
    notifications: [],
  };
}

export function createDefaultSettings(userId: string, displayName = 'Personal User'): UserSettings {
  return {
    userId,
    displayName,
    currency: 'LKR',
    language: 'en',
    theme: 'dark',
    timezone: 'Asia/Colombo',
    autoLockMinutes: 5,
    pushEnabled: false,
    updatedAt: nowISO(),
  };
}

export function newEntityMeta(userId: string) {
  const ts = nowISO();
  return {
    id: createId(),
    userId,
    createdAt: ts,
    updatedAt: ts,
    version: 1,
    deletedAt: null as string | null,
    syncStatus: 'pending' as const,
  };
}
