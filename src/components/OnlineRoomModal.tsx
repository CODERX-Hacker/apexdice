import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { Check, Copy, Link2, LogIn, LogOut, PlusCircle, Wifi, X } from 'lucide-react';
import { MatchConfig, SeatId } from '../game/types';
import { createOnlineRoom, joinOnlineRoom, normalizeRoomCode } from '../services/roomService';

interface OnlineRoomModalProps {
  open: boolean;
  user: User | null;
  authLoading: boolean;
  config: MatchConfig;
  initialJoinCode?: string;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onRoomEntered: (code: string, seat: SeatId) => void;
  onOpenCustomSetup: () => void;
}

export const OnlineRoomModal: React.FC<OnlineRoomModalProps> = ({
  open,
  user,
  authLoading,
  config,
  initialJoinCode = '',
  onClose,
  onSignIn,
  onSignOut,
  onRoomEntered,
  onOpenCustomSetup,
}) => {
  const [tab, setTab] = useState<'create' | 'join'>(initialJoinCode ? 'join' : 'create');
  const [displayName, setDisplayName] = useState(user?.displayName?.split(' ')[0] ?? '');
  const [joinCode, setJoinCode] = useState(normalizeRoomCode(initialJoinCode));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedHelp, setCopiedHelp] = useState(false);

  if (!open) return null;

  const effectiveName = (displayName.trim() || user?.displayName?.split(' ')[0] || 'Duelist').slice(0, 40);

  const handleCreate = async () => {
    setError('');
    setBusy(true);
    try {
      const res = await createOnlineRoom(config, effectiveName);
      onRoomEntered(res.code, res.seat);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create room right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await joinOnlineRoom(joinCode, effectiveName);
      onRoomEntered(res.code, res.seat);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join room.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignInClick = async () => {
    setError('');
    try {
      await onSignIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in was canceled or blocked.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Online Multiplayer Rooms"
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white border-2 border-slate-300 shadow-2xl overflow-hidden text-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <Wifi className="w-5 h-5 text-emerald-600" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-slate-900">
              Online Multiplayer Rooms
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close online rooms modal"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {authLoading ? (
            <p className="text-sm text-slate-600">Checking connection...</p>
          ) : !user || user.isAnonymous ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
              <p className="text-sm text-slate-700 leading-relaxed">
                {user?.isAnonymous
                  ? 'You are currently signed in as a Guest. Upgrade your Guest session to a Google account to host or join live online rooms (all your Guest K/D & MMR stats carry over automatically!).'
                  : 'Sign in with Google to host or join live real-time rooms via a 6-character code. Matches sync directly through Firebase Firestore.'}
              </p>
              <button
                type="button"
                onClick={handleSignInClick}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                {user?.isAnonymous ? 'Upgrade Guest to Google' : 'Sign in with Google'}
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
                <span className="text-slate-700 truncate">
                  Signed in as <strong className="text-slate-900">{user.displayName || 'Player'}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-600 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  Sign out
                </button>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-600">Table Nickname</span>
                <input
                  type="text"
                  maxLength={32}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={user.displayName?.split(' ')[0] || 'Duelist'}
                  className="w-full px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                />
              </label>

              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setTab('create');
                    setError('');
                  }}
                  className={`py-2 px-3 rounded-md text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    tab === 'create'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Create Room
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('join');
                    setError('');
                  }}
                  className={`py-2 px-3 rounded-md text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    tab === 'join'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Join by Code
                </button>
              </div>

              {tab === 'create' ? (
                <div className="space-y-4">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5 text-xs text-slate-700">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Active Room Ruleset</span>
                      <button
                        type="button"
                        onClick={onOpenCustomSetup}
                        className="text-amber-700 hover:text-amber-600 font-semibold cursor-pointer"
                      >
                        Customize Rules
                      </button>
                    </div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums">
                      First to {config.targetWins} Wins · {config.maxHealth} HP ·{' '}
                      {config.startingCredits} CR start (+{config.creditsPerTurn}/turn) ·{' '}
                      {config.enabledCodes.length} Attacks
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCreate()}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-200 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
                  >
                    <PlusCircle className="w-4 h-4" aria-hidden="true" />
                    {busy ? 'Creating Live Room...' : 'Generate 6-Character Room Code'}
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleJoin(e)} className="space-y-3">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-slate-600">
                      Enter 6-Character Room Code
                    </span>
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                      placeholder="e.g. K7M9XP"
                      maxLength={6}
                      required
                      className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-300 font-mono text-xl tracking-[0.28em] text-center uppercase text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy || joinCode.length < 6}
                    className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    {busy ? 'Connecting to Room...' : 'Join Online Match'}
                  </button>
                </form>
              )}
            </>
          )}

          {error && (
            <div className="rounded-lg bg-rose-50 border border-rose-300 px-3.5 py-2.5 text-xs text-rose-700 font-medium">
              {error}
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
            <span>Tip: Share your room link to invite any friend.</span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(window.location.href).catch(() => {});
                setCopiedHelp(true);
                setTimeout(() => setCopiedHelp(false), 1600);
              }}
              className="inline-flex items-center gap-1 text-slate-700 hover:text-amber-700 font-semibold cursor-pointer"
            >
              {copiedHelp ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
              {copiedHelp ? 'Copied URL' : 'Copy Game Link'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface WaitingLobbyBannerProps {
  code: string;
  onCancel: () => void;
}

export const WaitingLobbyBanner: React.FC<WaitingLobbyBannerProps> = ({ code, onCancel }) => {
  const [copied, setCopied] = useState(false);

  const copyInvite = () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${code}`;
    void navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const copyCodeOnly = () => {
    void navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="rounded-xl bg-emerald-50 border-2 border-emerald-400 p-4 flex flex-wrap items-center justify-between gap-4">
      <div className="space-y-1">
        <div className="text-xs font-bold text-emerald-800">
          Live Room Ready · Waiting for Player 2 to join
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-2xl font-extrabold tracking-[0.2em] text-slate-900">
            {code}
          </span>
          <button
            type="button"
            onClick={copyCodeOnly}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-900 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Code'}
          </button>
          <button
            type="button"
            onClick={copyInvite}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-emerald-300 text-xs font-semibold text-emerald-800 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            Copy Invite Link
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={onCancel}
        className="px-3.5 py-2 rounded-lg bg-white hover:bg-rose-50 border border-rose-300 text-xs font-semibold text-rose-700 cursor-pointer"
      >
        Cancel Room
      </button>
    </div>
  );
};
