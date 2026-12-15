import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Ban,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Link2,
  LogIn,
  LogOut,
  Mic,
  PlusCircle,
  RefreshCcw,
  Swords,
  UserCheck,
  Wifi,
  Wrench,
  X,
} from 'lucide-react';
import { GuestSessionState } from '../game/guestAuth';
import { getNameStyleSpec, getRoleSpec, PlayerProfile } from '../game/profileStats';
import { MatchConfig, SeatId } from '../game/types';
import {
  formatGoogleAuthError,
  getFirebaseAuthConsoleUrl,
  isRedirectInitiatedError,
} from '../services/profileService';
import {
  createOnlineRoom,
  fetchActiveRooms,
  forceEndRoomAdmin,
  formatRoomServiceError,
  joinOnlineRoom,
  normalizeRoomCode,
  OnlineRoomData,
} from '../services/roomService';

interface OnlineRoomModalProps {
  open: boolean;
  user: User | null;
  guestSession: GuestSessionState | null;
  profile: PlayerProfile | null;
  authLoading: boolean;
  config: MatchConfig;
  initialJoinCode?: string;
  isBanned?: boolean;
  banReason?: string;
  maintenanceMode?: boolean;
  isAdmin?: boolean;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onQuickGuestSignIn: () => Promise<void>;
  onOpenGuestAuth: (mode?: 'register' | 'login') => void;
  onSignOut: () => Promise<void>;
  onRoomEntered: (code: string, seat: SeatId, enableVoice?: boolean) => void;
  onOpenCustomSetup: () => void;
  onOpenFriends?: () => void;
}

export const OnlineRoomModal: React.FC<OnlineRoomModalProps> = ({
  open,
  user,
  guestSession,
  profile,
  authLoading,
  config,
  initialJoinCode = '',
  isBanned = false,
  banReason = '',
  maintenanceMode = false,
  isAdmin = false,
  onClose,
  onSignIn,
  onQuickGuestSignIn,
  onOpenGuestAuth,
  onSignOut,
  onRoomEntered,
  onOpenCustomSetup,
  onOpenFriends,
}) => {
  const [tab, setTab] = useState<'create' | 'join' | 'active'>(initialJoinCode ? 'join' : 'create');
  const [displayName, setDisplayName] = useState(
    profile?.displayName ?? guestSession?.username ?? user?.displayName?.split(' ')[0] ?? '',
  );
  const [joinCode, setJoinCode] = useState(normalizeRoomCode(initialJoinCode));
  const [busy, setBusy] = useState(false);
  const [guestBusy, setGuestBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedHelp, setCopiedHelp] = useState(false);
  const [activeRoomsList, setActiveRoomsList] = useState<OnlineRoomData[]>([]);
  const [loadingActive, setLoadingActive] = useState(false);
  const [enableVoiceOnJoin, setEnableVoiceOnJoin] = useState(false);

  useEffect(() => {
    const normalized = normalizeRoomCode(initialJoinCode);
    if (normalized) {
      setJoinCode(normalized);
      setTab('join');
    }
  }, [initialJoinCode, open]);

  useEffect(() => {
    const candidate =
      profile?.displayName ||
      guestSession?.username ||
      user?.displayName?.split(' ')[0] ||
      '';
    if (candidate && !displayName.trim()) {
      setDisplayName(candidate);
    }
  }, [displayName, guestSession?.username, profile?.displayName, user?.displayName]);

  const loadActiveRooms = async () => {
    setLoadingActive(true);
    setError('');
    try {
      const list = await fetchActiveRooms();
      setActiveRoomsList(list);
    } catch (err) {
      setError(formatRoomServiceError(err));
    } finally {
      setLoadingActive(false);
    }
  };

  useEffect(() => {
    if (tab === 'active' && open) {
      void loadActiveRooms();
    }
  }, [tab, open]);

  if (!open) return null;

  const isAuthenticated = Boolean(user || guestSession);
  const isGuestAccount = Boolean(
    user?.isAnonymous || user?.email?.endsWith('@guest.apexdice.app') || (!user && guestSession),
  );

  const effectiveName = (
    displayName.trim() ||
    profile?.displayName ||
    guestSession?.username ||
    user?.displayName?.split(' ')[0] ||
    (user?.isAnonymous ? `Guest_${user.uid.slice(0, 4).toUpperCase()}` : 'Duelist')
  ).slice(0, 40);

  const roleSpec = getRoleSpec(profile?.role);
  const nameStyleSpec = getNameStyleSpec(profile?.nameStyle);
  const canModerateRooms = isAdmin || roleSpec.canModerateRooms;
  const blockedByMaintenance = maintenanceMode && !isAdmin;
  const blockedFromPlaying = isBanned || blockedByMaintenance;

  const handleCloseRoomAsStaff = async (code: string) => {
    if (!canModerateRooms) return;
    setError('');
    setBusy(true);
    try {
      await forceEndRoomAdmin(
        code,
        'none',
        `Room closed by ${roleSpec.label} ${effectiveName}.`,
      );
      setActiveRoomsList((prev) => prev.filter((r) => r.code !== code));
    } catch (err) {
      setError(formatRoomServiceError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async () => {
    if (blockedFromPlaying) return;
    setError('');
    setBusy(true);
    try {
      const res = await createOnlineRoom(
        config,
        effectiveName,
        profile?.equippedFinalKoId ?? null,
        profile?.equippedCharmId ?? null,
      );
      onRoomEntered(res.code, res.seat, enableVoiceOnJoin);
    } catch (err) {
      setError(formatRoomServiceError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (blockedFromPlaying) return;
    setError('');
    setBusy(true);
    try {
      const res = await joinOnlineRoom(
        joinCode,
        effectiveName,
        profile?.equippedFinalKoId ?? null,
        profile?.equippedCharmId ?? null,
      );
      onRoomEntered(res.code, res.seat, enableVoiceOnJoin);
    } catch (err) {
      setError(formatRoomServiceError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleJoinSpecific = async (code: string) => {
    if (blockedFromPlaying) return;
    setError('');
    setBusy(true);
    try {
      const res = await joinOnlineRoom(
        code,
        effectiveName,
        profile?.equippedFinalKoId ?? null,
        profile?.equippedCharmId ?? null,
      );
      onRoomEntered(res.code, res.seat, enableVoiceOnJoin);
    } catch (err) {
      setError(formatRoomServiceError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSignInClick = async () => {
    setError('');
    try {
      await onSignIn();
    } catch (err) {
      if (isRedirectInitiatedError(err)) return;
      setError(formatGoogleAuthError(err));
    }
  };

  const handleQuickGuestClick = async () => {
    setError('');
    setGuestBusy(true);
    try {
      await onQuickGuestSignIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Online Guest session.');
    } finally {
      setGuestBusy(false);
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
          ) : (
            <>
              {!isAuthenticated ? (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-700">
                    <span>
                      Playing as <strong className="text-slate-900">Instant Guest</strong> · Sign in optionally to save career stats on Firebase:
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="online-google-signin-btn"
                      onClick={handleSignInClick}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                      Google
                    </button>
                    <button
                      type="button"
                      data-testid="online-guest-auth-btn"
                      onClick={() => onOpenGuestAuth('register')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-colors cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                      Guest User &amp; Pass
                    </button>
                    <button
                      type="button"
                      data-testid="online-guest-signin-btn"
                      disabled={guestBusy}
                      onClick={() => void handleQuickGuestClick()}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      {guestBusy ? 'Creating...' : '1-Click Guest'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
                  <span className="flex items-center gap-1.5 text-slate-700 truncate">
                    <span className="truncate">
                      Signed in as{' '}
                      <strong className={nameStyleSpec.lightClass}>
                        {isGuestAccount ? effectiveName : user?.displayName || effectiveName}
                      </strong>
                    </span>
                    {roleSpec.id !== 'player' && (
                      <span
                        title={roleSpec.powerSummary}
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold shrink-0 ${roleSpec.badgeLightClass}`}
                      >
                        {roleSpec.shortTag}
                      </span>
                    )}
                    <span className="font-mono text-[11px] text-slate-500 shrink-0">
                      ({isGuestAccount ? 'Guest · Firebase' : 'Google'})
                    </span>
                  </span>
                  <div className="flex items-center gap-3 shrink-0">
                    {isGuestAccount && (
                      <button
                        type="button"
                        onClick={() => void handleSignInClick()}
                        className="text-amber-700 hover:text-amber-600 font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Link Google
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void onSignOut()}
                      className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-600 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      Sign out
                    </button>
                  </div>
                </div>
              )}

              {isBanned && (
                <div className="rounded-xl bg-rose-50 border-2 border-rose-300 px-3.5 py-3 text-xs text-rose-800 flex items-start gap-2">
                  <Ban className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
                  <div>
                    <div className="font-bold">Account Suspended</div>
                    <p className="mt-0.5">
                      {banReason || 'Online room access has been restricted by an Arena Administrator.'}
                    </p>
                  </div>
                </div>
              )}

              {blockedByMaintenance && !isBanned && (
                <div className="rounded-xl bg-amber-50 border-2 border-amber-300 px-3.5 py-3 text-xs text-amber-900 flex items-start gap-2">
                  <Wrench className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                  <div>
                    <div className="font-bold">Online Arena Maintenance</div>
                    <p className="mt-0.5">
                      Online rooms are temporarily paused by the administrator. Offline modes remain playable.
                    </p>
                  </div>
                </div>
              )}

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-600">Table Nickname</span>
                <input
                  type="text"
                  maxLength={32}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={effectiveName}
                  className="w-full px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                />
              </label>

              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setTab('create');
                    setError('');
                  }}
                  className={`py-2 px-2 rounded-md text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer truncate ${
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
                  className={`py-2 px-2 rounded-md text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer truncate ${
                    tab === 'join'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Join Code
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('active');
                    setError('');
                  }}
                  className={`py-2 px-2 rounded-md text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer truncate ${
                    tab === 'active'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Active Rooms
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
                    data-testid="create-room-submit-btn"
                    disabled={busy || blockedFromPlaying}
                    onClick={() => void handleCreate()}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-200 disabled:text-slate-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <PlusCircle className="w-4 h-4" aria-hidden="true" />
                    {busy ? 'Creating Live Room...' : 'Generate 6-Character Room Code'}
                  </button>
                </div>
              ) : tab === 'join' ? (
                <form onSubmit={(e) => void handleJoin(e)} className="space-y-3">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-slate-600">
                      Enter 6-Character Room Code
                    </span>
                    <input
                      type="text"
                      data-testid="join-room-code-input"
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
                    data-testid="join-room-submit-btn"
                    disabled={busy || joinCode.length < 6 || blockedFromPlaying}
                    className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    {busy ? 'Connecting to Room...' : 'Join Online Match'}
                  </button>
                </form>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="font-semibold">Public &amp; Active Rooms</span>
                    <button
                      type="button"
                      onClick={() => void loadActiveRooms()}
                      disabled={loadingActive}
                      className="inline-flex items-center gap-1 text-amber-700 hover:text-amber-800 font-semibold cursor-pointer"
                    >
                      <RefreshCcw className={`w-3.5 h-3.5 ${loadingActive ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                  </div>

                  <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                    {loadingActive ? (
                      <div className="py-8 text-center text-xs text-slate-500">Loading active rooms...</div>
                    ) : activeRoomsList.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200 p-4">
                        No active or waiting rooms found. Create a room to start hosting!
                      </div>
                    ) : (
                      activeRoomsList.map((room) => {
                        const isWaiting = room.status === 'waiting';
                        const isFull = !isWaiting && Boolean(room.guestUid);
                        return (
                          <div
                            key={room.code}
                            className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="space-y-1 truncate">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-slate-900 tracking-wider">
                                  {room.code}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    isWaiting
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {isWaiting ? 'Waiting for P2' : 'In Progress'}
                                </span>
                              </div>
                              <div className="text-slate-600 truncate">
                                Host: <strong className="text-slate-900">{room.hostName || 'Player 1'}</strong>
                                {room.guestName ? ` vs ${room.guestName}` : ''}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {canModerateRooms && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleCloseRoomAsStaff(room.code)}
                                  title="Close stuck room as Moderator/Operator"
                                  className="px-2.5 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold transition-colors cursor-pointer"
                                >
                                  Close
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busy || blockedFromPlaying || isFull}
                                onClick={() => void handleJoinSpecific(room.code)}
                                className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
                              >
                                {isFull ? 'Full' : 'Join'}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* Optional Room Voice Chat Opt-in */}
              <label className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 cursor-pointer hover:border-emerald-300 transition-colors">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Mic
                    className={`w-4 h-4 shrink-0 ${
                      enableVoiceOnJoin ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">
                      Optional Room Voice Chat
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Off by default · Starts in Push-to-Talk (Hold V) when enabled
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  data-testid="online-voice-opt-in"
                  checked={enableVoiceOnJoin}
                  onChange={(e) => setEnableVoiceOnJoin(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 rounded cursor-pointer shrink-0"
                />
              </label>
            </>
          )}

          {error && (
            <div
              role="alert"
              data-testid="online-room-error"
              className="rounded-lg bg-rose-50 border border-rose-300 px-3.5 py-2.5 text-xs text-rose-700 font-medium space-y-1.5"
            >
              <div>{error}</div>
              {(error.includes('Authorized domains') || error.includes('Anonymous Sign-In')) && (
                <a
                  href={getFirebaseAuthConsoleUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-amber-800 hover:text-amber-950 font-bold underline underline-offset-2"
                >
                  Open Firebase Authentication Settings
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>Tip: Share your room link or challenge a friend directly.</span>
            <div className="flex items-center gap-3 shrink-0">
              {onOpenFriends && (
                <button
                  type="button"
                  data-testid="online-open-friends-btn"
                  onClick={onOpenFriends}
                  className="inline-flex items-center gap-1 text-amber-700 hover:text-amber-600 font-bold cursor-pointer"
                >
                  <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                  Friends &amp; 1v1
                </button>
              )}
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
    </div>
  );
};

interface WaitingLobbyBannerProps {
  code: string;
  challengedFriendName?: string | null;
  onCancel: () => void;
}

export const WaitingLobbyBanner: React.FC<WaitingLobbyBannerProps> = ({
  code,
  challengedFriendName = null,
  onCancel,
}) => {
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
          {challengedFriendName
            ? `1v1 Challenge Sent to ${challengedFriendName} · Waiting for accept`
            : 'Live Room Ready · Waiting for Player 2 to join'}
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
