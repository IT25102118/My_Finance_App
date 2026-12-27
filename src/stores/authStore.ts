import { create } from 'zustand';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { hashPin, verifyPin } from '@/lib/crypto';
import { deletePinRecord, loadPinRecord, savePinRecord } from '@/services/vaultDb';
import { LOCAL_USER_ID } from '@/lib/defaults';
import { useFinanceStore } from '@/stores/financeStore';
import { nowISO } from '@/utils/date';

export type AuthMode = 'local' | 'authenticated' | 'unauthenticated';

interface AuthState {
  initialized: boolean;
  mode: AuthMode;
  userId: string;
  email: string | null;
  displayName: string;
  hasPin: boolean;
  isLocked: boolean;
  pinLockedUntil: number;
  pinFailedAttempts: number;
  autoLockMinutes: number;
  lastActivityAt: number;
  init: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signUp: (email: string, password: string, displayName: string) => Promise<{ error?: string; needsConfirmation?: boolean }>;
  resendConfirmationEmail: (email: string) => Promise<{ error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ error?: string }>;
  updatePassword: (newPassword: string) => Promise<{ error?: string }>;
  continueLocalMode: () => Promise<void>;
  signOut: () => Promise<void>;
  setupPin: (pin: string) => Promise<void>;
  unlockWithPin: (pin: string) => Promise<boolean>;
  removePin: () => Promise<void>;
  lockApp: () => void;
  setAutoLockMinutes: (mins: number) => Promise<void>;
  touchActivity: () => void;
  checkAutoLock: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  initialized: false,
  mode: 'local',
  userId: LOCAL_USER_ID,
  email: null,
  displayName: 'Personal User',
  hasPin: false,
  isLocked: false,
  pinLockedUntil: 0,
  pinFailedAttempts: 0,
  autoLockMinutes: 5,
  lastActivityAt: Date.now(),

  init: async () => {
    let userId = LOCAL_USER_ID;
    let mode: AuthMode = 'local';
    let email: string | null = null;
    let displayName = 'Personal User';

    if (isSupabaseConfigured && supabase) {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) {
        userId = data.session.user.id;
        email = data.session.user.email ?? null;
        displayName = (data.session.user.user_metadata?.display_name as string | undefined) ?? email ?? 'User';
        mode = 'authenticated';
      } else {
        // Stay accessible in local mode if the user previously opted in, else show login screen
        const optedLocal = localStorage.getItem('mf_local_mode') === 'true';
        mode = optedLocal ? 'local' : 'unauthenticated';
      }

      supabase.auth.onAuthStateChange((_event, session) => {
        if (session?.user) {
          set({
            mode: 'authenticated',
            userId: session.user.id,
            email: session.user.email ?? null,
            displayName: (session.user.user_metadata?.display_name as string | undefined) ?? session.user.email ?? 'User',
          });
        }
      });
    }

    const pinRecord = await loadPinRecord(userId);
    const hasPin = Boolean(pinRecord);
    set({
      initialized: true,
      mode,
      userId,
      email,
      displayName,
      hasPin,
      isLocked: hasPin,
      pinLockedUntil: pinRecord?.lockedUntil ?? 0,
      pinFailedAttempts: pinRecord?.failedAttempts ?? 0,
      autoLockMinutes: pinRecord?.autoLockMinutes ?? 5,
      lastActivityAt: Date.now(),
    });
  },

  signIn: async (email, password) => {
    if (!supabase) return { error: 'Supabase is not configured.' };
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    const userId = data.user.id;
    const pinRecord = await loadPinRecord(userId);
    localStorage.removeItem('mf_local_mode');
    set({
      mode: 'authenticated',
      userId,
      email: data.user.email ?? null,
      displayName: (data.user.user_metadata?.display_name as string | undefined) ?? data.user.email ?? 'User',
      hasPin: Boolean(pinRecord),
      isLocked: Boolean(pinRecord),
      autoLockMinutes: pinRecord?.autoLockMinutes ?? 5,
    });
    return {};
  },

  signUp: async (email, password, displayName) => {
    if (!supabase) return { error: 'Supabase is not configured.' };
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName } },
    });
    if (error) return { error: error.message };
    if (data.session?.user) {
      set({
        mode: 'authenticated',
        userId: data.session.user.id,
        email: data.session.user.email ?? null,
        displayName,
      });
      return {};
    }
    return { needsConfirmation: true };
  },

  resendConfirmationEmail: async (email) => {
    if (!supabase) return { error: 'Supabase is not configured.' };
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/login` },
    });
    return error ? { error: error.message } : {};
  },

  sendPasswordReset: async (email) => {
    if (!supabase) return { error: 'Supabase is not configured.' };
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    return error ? { error: error.message } : {};
  },

  updatePassword: async (newPassword) => {
    if (!supabase) return { error: 'Supabase is not configured.' };
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    return error ? { error: error.message } : {};
  },

  continueLocalMode: async () => {
    localStorage.setItem('mf_local_mode', 'true');
    const pinRecord = await loadPinRecord(LOCAL_USER_ID);
    set({
      mode: 'local',
      userId: LOCAL_USER_ID,
      email: null,
      displayName: 'Personal User',
      hasPin: Boolean(pinRecord),
      isLocked: Boolean(pinRecord),
      autoLockMinutes: pinRecord?.autoLockMinutes ?? 5,
    });
  },

  signOut: async () => {
    if (supabase) await supabase.auth.signOut();
    localStorage.removeItem('mf_local_mode');
    useFinanceStore.getState().resetState();
    set({
      mode: isSupabaseConfigured ? 'unauthenticated' : 'local',
      userId: LOCAL_USER_ID,
      email: null,
      displayName: 'Personal User',
      isLocked: false,
    });
  },

  setupPin: async (pin) => {
    if (!/^\d{6}$/.test(pin)) throw new Error('PIN must be 6 digits');
    const { hash, salt, iterations } = await hashPin(pin);
    const { userId, autoLockMinutes } = get();
    await savePinRecord({
      userId,
      hash,
      salt,
      iterations,
      autoLockMinutes,
      updatedAt: nowISO(),
    });
    set({ hasPin: true, isLocked: false, lastActivityAt: Date.now() });
  },

  unlockWithPin: async (pin) => {
    const { userId } = get();
    const record = await loadPinRecord(userId);
    if (!record) return true;

    const now = Date.now();
    if (record.lockedUntil && record.lockedUntil > now) {
      set({ pinLockedUntil: record.lockedUntil, pinFailedAttempts: record.failedAttempts ?? 0 });
      return false;
    }

    const ok = await verifyPin(pin, record.hash, record.salt, record.iterations);
    if (ok) {
      await savePinRecord({ ...record, failedAttempts: 0, lockedUntil: 0, updatedAt: nowISO() });
      set({ isLocked: false, pinFailedAttempts: 0, pinLockedUntil: 0, lastActivityAt: now });
      return true;
    }

    const attempts = (record.failedAttempts ?? 0) + 1;
    const lockDurationMs = attempts >= 10 ? 5 * 60_000 : attempts >= 5 ? 30_000 : 0;
    const lockedUntil = lockDurationMs > 0 ? now + lockDurationMs : 0;
    await savePinRecord({ ...record, failedAttempts: attempts, lockedUntil, updatedAt: nowISO() });
    set({ pinFailedAttempts: attempts, pinLockedUntil: lockedUntil });
    return false;
  },

  removePin: async () => {
    await deletePinRecord(get().userId);
    set({ hasPin: false, isLocked: false });
  },

  lockApp: () => {
    if (get().hasPin) set({ isLocked: true });
  },

  setAutoLockMinutes: async (mins) => {
    const { userId } = get();
    const record = await loadPinRecord(userId);
    if (record) {
      await savePinRecord({ ...record, autoLockMinutes: mins, updatedAt: nowISO() });
    }
    set({ autoLockMinutes: mins });
  },

  touchActivity: () => {
    set({ lastActivityAt: Date.now() });
  },

  checkAutoLock: () => {
    const { hasPin, isLocked, autoLockMinutes, lastActivityAt } = get();
    if (!hasPin || isLocked || autoLockMinutes <= 0) return;
    if (Date.now() - lastActivityAt >= autoLockMinutes * 60_000) {
      set({ isLocked: true });
    }
  },
}));
