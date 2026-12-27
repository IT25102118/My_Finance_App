import type { TFunction } from 'i18next';

/**
 * Maps raw Supabase Auth error messages to localized, user-friendly EN/SI messages.
 */
export function localizeAuthError(rawMessage: string, t: TFunction): string {
  const msg = rawMessage.toLowerCase();
  if (msg.includes('email not confirmed')) {
    return t('auth.errors.emailNotConfirmed');
  }
  if (msg.includes('invalid login credentials') || msg.includes('invalid credentials')) {
    return t('auth.errors.invalidCredentials');
  }
  if (msg.includes('already registered') || msg.includes('already exists')) {
    return t('auth.errors.alreadyRegistered');
  }
  if (msg.includes('rate limit') || msg.includes('too many requests') || msg.includes('security purposes')) {
    return t('auth.errors.rateLimited');
  }
  if (msg.includes('signup') && msg.includes('disabled')) {
    return t('auth.errors.signupDisabled');
  }
  if (msg.includes('password should be at least') || msg.includes('weak password')) {
    return t('auth.errors.weakPassword');
  }
  return rawMessage || t('auth.errors.generic');
}

export function isEmailNotConfirmedError(rawMessage: string): boolean {
  return rawMessage.toLowerCase().includes('email not confirmed');
}
