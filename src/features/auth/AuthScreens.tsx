import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuthStore } from '@/stores/authStore';
import { isSupabaseConfigured } from '@/lib/supabase';
import { isEmailNotConfirmedError, localizeAuthError } from '@/features/auth/authErrors';
import { Button, Card, Input, Label } from '@/components/ui/primitives';

export function SplashScreen() {
  const { t } = useTranslation();
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center bg-background text-foreground p-6">
      <img src="/icons/icon.svg" alt="My Finance" className="h-20 w-20 rounded-2xl shadow-lg mb-4" />
      <h1 className="text-2xl font-bold tracking-tight">{t('app.name')}</h1>
      <p className="text-sm text-muted-foreground mt-1">{t('app.tagline')}</p>
      <div className="mt-6 h-1.5 w-36 overflow-hidden rounded-full bg-surface border border-border">
        <div className="h-full w-1/2 rounded-full bg-primary animate-pulse" />
      </div>
      <p className="text-xs text-muted-foreground mt-3">{t('app.loading')}</p>
    </div>
  );
}

function AuthFrame({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md p-6">
        <div className="flex flex-col items-center text-center mb-6">
          <img src="/icons/icon.svg" alt="My Finance" className="h-14 w-14 rounded-2xl mb-3" />
          <h1 className="text-xl font-bold">{title}</h1>
          {subtitle && <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>}
        </div>
        {children}
      </Card>
    </div>
  );
}

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const signIn = useAuthStore((s) => s.signIn);
  const resendConfirmationEmail = useAuthStore((s) => s.resendConfirmationEmail);
  const continueLocalMode = useAuthStore((s) => s.continueLocalMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [resendInfo, setResendInfo] = useState('');
  const [resending, setResending] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResendInfo('');
    setNeedsConfirm(false);
    setLoading(true);
    const res = await signIn(email, password);
    setLoading(false);
    if (res.error) {
      setNeedsConfirm(isEmailNotConfirmedError(res.error));
      setError(localizeAuthError(res.error, t));
    } else {
      navigate('/');
    }
  };

  const handleResend = async () => {
    setError('');
    setResendInfo('');
    if (!email.trim()) {
      setError(t('auth.resendEnterEmail'));
      return;
    }
    setResending(true);
    const res = await resendConfirmationEmail(email);
    setResending(false);
    if (res.error) {
      setError(localizeAuthError(res.error, t));
    } else {
      setResendInfo(t('auth.resendSuccess'));
      toast.success(t('auth.resendSuccess'));
    }
  };

  return (
    <AuthFrame title={t('auth.login')} subtitle={t('app.tagline')}>
      {!isSupabaseConfigured && (
        <div className="mb-4 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
          {t('auth.supabaseMissing')}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label htmlFor="login-email">{t('auth.email')}</Label>
          <Input id="login-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </div>
        <div>
          <Label htmlFor="login-password">{t('auth.password')}</Label>
          <Input id="login-password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </div>
        {error && <p className="text-xs text-expense">{error}</p>}
        {resendInfo && <p className="text-xs text-income">{resendInfo}</p>}
        <Button type="submit" className="w-full" disabled={loading || !isSupabaseConfigured}>
          {t('auth.login')}
        </Button>
        {isSupabaseConfigured && (
          <Button
            type="button"
            variant={needsConfirm ? 'secondary' : 'ghost'}
            size="sm"
            className="w-full"
            disabled={resending}
            onClick={() => void handleResend()}
          >
            {t('auth.resendConfirmation')}
          </Button>
        )}
      </form>

      <div className="mt-4 flex flex-col gap-2 text-center text-xs">
        <Link to="/forgot-password" className="text-primary hover:underline">
          {t('auth.forgotPassword')}
        </Link>
        <p className="text-muted-foreground">
          {t('auth.noAccount')}{' '}
          <Link to="/register" className="text-primary font-semibold hover:underline">
            {t('auth.register')}
          </Link>
        </p>
        <div className="pt-3 border-t border-border">
          <Button
            variant="secondary"
            className="w-full"
            onClick={async () => {
              await continueLocalMode();
              navigate('/');
            }}
          >
            <ShieldCheck size={16} className="text-primary" />
            {t('auth.continueOffline')}
          </Button>
        </div>
      </div>
    </AuthFrame>
  );
}

export function RegisterPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const signUp = useAuthStore((s) => s.signUp);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    const res = await signUp(email, password, displayName);
    if (res.error) setError(localizeAuthError(res.error, t));
    else if (res.needsConfirmation) setDone(true);
    else navigate('/pin-setup');
  };

  return (
    <AuthFrame title={t('auth.register')} subtitle={t('app.tagline')}>
      {done ? (
        <div className="text-center space-y-4">
          <p className="text-sm text-income">{t('auth.emailSent')}</p>
          <Link to="/login" className="inline-block text-primary text-sm font-semibold hover:underline">
            {t('auth.backToLogin')}
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="reg-name">{t('auth.displayName')}</Label>
            <Input id="reg-name" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="reg-email">{t('auth.email')}</Label>
            <Input id="reg-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="reg-pw">{t('auth.password')}</Label>
            <Input id="reg-pw" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="reg-confirm">{t('auth.confirmPassword')}</Label>
            <Input id="reg-confirm" type="password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          {error && <p className="text-xs text-expense">{error}</p>}
          <Button type="submit" className="w-full" disabled={!isSupabaseConfigured}>
            {t('auth.register')}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            {t('auth.haveAccount')}{' '}
            <Link to="/login" className="text-primary font-semibold hover:underline">
              {t('auth.login')}
            </Link>
          </p>
        </form>
      )}
    </AuthFrame>
  );
}

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const sendPasswordReset = useAuthStore((s) => s.sendPasswordReset);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = await sendPasswordReset(email);
    if (res.error) setError(localizeAuthError(res.error, t));
    else setSent(true);
  };

  return (
    <AuthFrame title={t('auth.forgotPassword')}>
      {sent ? (
        <div className="text-center space-y-4">
          <p className="text-sm text-income">{t('auth.emailSent')}</p>
          <Link to="/login" className="text-primary text-sm hover:underline">{t('auth.backToLogin')}</Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="fp-email">{t('auth.email')}</Label>
            <Input id="fp-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {error && <p className="text-xs text-expense">{error}</p>}
          <Button type="submit" className="w-full" disabled={!isSupabaseConfigured}>{t('auth.sendResetLink')}</Button>
          <div className="text-center">
            <Link to="/login" className="text-xs text-primary hover:underline">{t('auth.backToLogin')}</Link>
          </div>
        </form>
      )}
    </AuthFrame>
  );
}

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const updatePassword = useAuthStore((s) => s.updatePassword);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    const res = await updatePassword(password);
    if (res.error) setError(localizeAuthError(res.error, t));
    else {
      toast.success(t('auth.updatePassword'));
      navigate('/login');
    }
  };

  return (
    <AuthFrame title={t('auth.resetPassword')}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label htmlFor="rp-pw">{t('auth.password')}</Label>
          <Input id="rp-pw" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="rp-confirm">{t('auth.confirmPassword')}</Label>
          <Input id="rp-confirm" type="password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {error && <p className="text-xs text-expense">{error}</p>}
        <Button type="submit" className="w-full" disabled={!isSupabaseConfigured}>{t('auth.updatePassword')}</Button>
      </form>
    </AuthFrame>
  );
}

export function PinSetupPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setupPin = useAuthStore((s) => s.setupPin);
  const removePin = useAuthStore((s) => s.removePin);
  const hasPin = useAuthStore((s) => s.hasPin);
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(pin)) {
      setError('Enter exactly 6 digits.');
      return;
    }
    if (pin !== confirm) {
      setError(t('auth.pinMismatch'));
      return;
    }
    await setupPin(pin);
    toast.success(t('auth.pinSaved'));
    navigate('/settings');
  };

  return (
    <AuthFrame title={t('auth.pinSetupTitle')} subtitle={t('auth.pinSetupDesc')}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label htmlFor="pin-1">6-Digit PIN</Label>
          <Input
            id="pin-1"
            type="password"
            inputMode="numeric"
            maxLength={6}
            placeholder="••••••"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="text-center text-xl tracking-[0.5em]"
          />
        </div>
        <div>
          <Label htmlFor="pin-2">{t('auth.pinConfirm')}</Label>
          <Input
            id="pin-2"
            type="password"
            inputMode="numeric"
            maxLength={6}
            placeholder="••••••"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="text-center text-xl tracking-[0.5em]"
          />
        </div>
        {error && <p className="text-xs text-expense">{error}</p>}
        <Button type="submit" className="w-full">
          <KeyRound size={16} />
          {t('common.save')}
        </Button>
        <div className="flex items-center justify-between pt-2">
          <Button variant="ghost" size="sm" onClick={() => navigate('/settings')}>
            {t('auth.pinSkip')}
          </Button>
          {hasPin && (
            <Button
              variant="outline"
              size="sm"
              className="text-expense border-expense/40"
              onClick={async () => {
                await removePin();
                toast.success(t('auth.pinRemove'));
                navigate('/settings');
              }}
            >
              {t('auth.pinRemove')}
            </Button>
          )}
        </div>
      </form>
    </AuthFrame>
  );
}

export function PinUnlockScreen() {
  const { t } = useTranslation();
  const unlockWithPin = useAuthStore((s) => s.unlockWithPin);
  const pinLockedUntil = useAuthStore((s) => s.pinLockedUntil);
  const pinFailedAttempts = useAuthStore((s) => s.pinFailedAttempts);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const remainingSec = Math.max(0, Math.ceil((pinLockedUntil - Date.now()) / 1000));
  const isCooldown = remainingSec > 0;

  const tryUnlock = async (value: string) => {
    if (isCooldown) return;
    setBusy(true);
    setError('');
    const ok = await unlockWithPin(value);
    setBusy(false);
    if (!ok) {
      const updatedLock = useAuthStore.getState().pinLockedUntil;
      const secs = Math.max(0, Math.ceil((updatedLock - Date.now()) / 1000));
      setError(
        secs > 0
          ? `Too many failed attempts. Locked for ${secs}s.`
          : t('auth.pinIncorrect'),
      );
      setPin('');
    }
  };

  return (
    <AuthFrame title={t('auth.pinUnlockTitle')} subtitle={t('auth.pinUnlockDesc')}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void tryUnlock(pin);
        }}
        className="space-y-4"
      >
        <div className="flex justify-center mb-2">
          <span className="h-12 w-12 rounded-full bg-primary/15 text-primary inline-flex items-center justify-center">
            <Lock size={22} />
          </span>
        </div>
        <Input
          type="password"
          inputMode="numeric"
          maxLength={6}
          autoFocus
          disabled={isCooldown}
          aria-label="6-digit PIN"
          placeholder="••••••"
          value={pin}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, 6);
            setPin(v);
            if (v.length === 6) void tryUnlock(v);
          }}
          className="text-center text-2xl tracking-[0.55em]"
        />
        {isCooldown && (
          <p className="text-xs text-warning text-center">
            PIN locked after {pinFailedAttempts} failed attempts. Try again in {remainingSec}s.
          </p>
        )}
        {error && !isCooldown && <p className="text-xs text-expense text-center">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy || isCooldown || pin.length !== 6}>
          {t('auth.pinUnlockTitle')}
        </Button>
      </form>
    </AuthFrame>
  );
}
