import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, UserCheck, UserPlus, X } from 'lucide-react';
import { validateGuestPassword, validateGuestUsernameInput } from '../game/guestAuth';

interface GuestAuthModalProps {
  open: boolean;
  initialMode?: 'register' | 'login';
  busy?: boolean;
  onClose: () => void;
  onRegisterGuest: (username: string, password: string) => Promise<void>;
  onLoginGuest: (username: string, password: string) => Promise<void>;
  onQuickGuest: () => Promise<void>;
}

export const GuestAuthModal: React.FC<GuestAuthModalProps> = ({
  open,
  initialMode = 'register',
  busy = false,
  onClose,
  onRegisterGuest,
  onLoginGuest,
  onQuickGuest,
}) => {
  const [mode, setMode] = useState<'register' | 'login'>(initialMode);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError('');
      setPassword('');
    }
  }, [initialMode, open]);

  if (!open) return null;

  const isBusy = busy || submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const uErr = validateGuestUsernameInput(username);
    if (uErr) {
      setError(uErr);
      return;
    }
    const pErr = validateGuestPassword(password);
    if (pErr) {
      setError(pErr);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        await onRegisterGuest(username.trim(), password);
      } else {
        await onLoginGuest(username.trim(), password);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete guest sign-in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickGuestClick = async () => {
    setError('');
    setSubmitting(true);
    try {
      await onQuickGuest();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Quick Guest.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Guest Username and Password Sign-In"
      data-testid="guest-auth-modal"
      className="fixed inset-0 z-[60] bg-slate-900/65 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border-2 border-slate-300 shadow-2xl overflow-hidden text-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-amber-600" aria-hidden="true" />
            <h2 className="font-display text-lg font-extrabold text-slate-900">
              Guest Account (Firebase Sync)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guest sign-in modal"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Create or sign in with a <strong>Guest Username &amp; Password</strong>. Your K/D,
            MMR, match history, and online rooms save directly in <strong>Firebase</strong>.
          </p>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-100 border border-slate-200">
            <button
              type="button"
              data-testid="guest-tab-register"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`py-2 px-3 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Create Guest
            </button>
            <button
              type="button"
              data-testid="guest-tab-login"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 px-3 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Guest Username</span>
              <input
                type="text"
                data-testid="guest-username-input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. Krishna_99"
                maxLength={24}
                autoComplete="username"
                required
                className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-amber-500"
              />
              <span className="block text-[11px] text-slate-500">
                3–24 characters using letters, numbers, or underscores.
              </span>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Password</span>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  data-testid="guest-password-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 4 characters"
                  maxLength={64}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  required
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>

            {error && (
              <div
                role="alert"
                data-testid="guest-auth-error"
                className="rounded-lg bg-rose-50 border border-rose-300 px-3 py-2 text-xs text-rose-700 font-medium"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              data-testid="guest-auth-submit-btn"
              disabled={isBusy}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-200 disabled:text-slate-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              {isBusy
                ? 'Connecting to Firebase...'
                : mode === 'register'
                ? 'Create Guest Account'
                : 'Sign In as Guest'}
            </button>
          </form>

          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-[11px] uppercase">
              <span className="bg-white px-2.5 text-slate-400 font-semibold">Or</span>
            </div>
          </div>

          <button
            type="button"
            data-testid="guest-quick-play-btn"
            disabled={isBusy}
            onClick={() => void handleQuickGuestClick()}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            <UserCheck className="w-4 h-4" aria-hidden="true" />
            {isBusy ? 'Starting Quick Guest...' : '1-Click Quick Guest (Auto-Saved to Firebase)'}
          </button>
        </div>
      </div>
    </div>
  );
};
