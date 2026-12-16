import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Activity,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  ExternalLink,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shield,
  Sliders,
  Trash2,
  UserCheck,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { verifyAdminGateCredentials } from '../game/adminGate';
import { ROUND_MODIFIERS } from '../game/catalog';
import {
  ADMIN_EMAIL,
  ANNOUNCEMENT_STYLE_SPECS,
  AnnouncementStyle,
  ARENA_THEME_PRESETS,
  ArenaGlobalConfig,
  AVATAR_OPTIONS,
  AvatarId,
  buildMaxedProfileStats,
  CHARM_CATALOG,
  DEFAULT_ARENA_GLOBAL_CONFIG,
  FINAL_KO_CATALOG,
  formatKdRatio,
  GAME_ROLES,
  GameRole,
  getNameStyleSpec,
  getRoleSpec,
  isFirebaseAdminUser,
  isOwnerChampProfile,
  NAME_STYLE_OPTIONS,
  NameStyleId,
  PlayerProfile,
  sanitizeArenaGlobalConfig,
  TITLE_TAGS,
} from '../game/profileStats';
import { RoundModifierId } from '../game/types';
import {
  deletePlayerProfileAdmin,
  fetchAllFirebaseProfilesAdmin,
  fetchPublicFirebaseProfiles,
  getFirebaseAuthConsoleUrl,
  saveArenaGlobalConfig,
  updatePlayerProfileAdmin,
} from '../services/profileService';
import {
  deleteRoomAdmin,
  fetchAllRoomsAdmin,
  forceEndRoomAdmin,
  OnlineRoomData,
} from '../services/roomService';
import { AvatarEmblem } from './AvatarEmblem';

interface AdminPanelModalProps {
  open: boolean;
  user: User | null;
  isSupremeAdmin?: boolean;
  authBusy?: boolean;
  authError?: string;
  globalConfig: ArenaGlobalConfig;
  onClose: () => void;
  onAdminGoogleSignIn?: () => Promise<void>;
  onSignOut?: () => Promise<void>;
  onDismissAuthError?: () => void;
  onGlobalConfigUpdated: (cfg: ArenaGlobalConfig) => void;
  onRefreshMyProfile?: () => void;
  onGateUnlockedChange?: (unlocked: boolean) => void;
}

type AdminTab = 'players' | 'rooms' | 'settings';
type AccountFilter = 'all' | 'google' | 'guest' | 'staff' | 'banned';

function formatLastSeen(lastSeenMs?: number): string {
  if (!lastSeenMs || lastSeenMs <= 0) return 'Offline';
  const diffSec = Math.max(0, Math.floor((Date.now() - lastSeenMs) / 1000));
  if (diffSec < 120) return 'Live now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  open,
  user,
  isSupremeAdmin = false,
  authBusy = false,
  authError = '',
  globalConfig,
  onClose,
  onAdminGoogleSignIn,
  onSignOut,
  onDismissAuthError,
  onGlobalConfigUpdated,
  onRefreshMyProfile,
  onGateUnlockedChange,
}) => {
  const [tab, setTab] = useState<AdminTab>('players');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [copiedHost, setCopiedHost] = useState(false);

  const [players, setPlayers] = useState<PlayerProfile[]>([]);
  const [rooms, setRooms] = useState<OnlineRoomData[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<AccountFilter>('all');

  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [draftProfile, setDraftProfile] = useState<PlayerProfile | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState<string | null>(null);

  const [draftConfig, setDraftConfig] = useState<ArenaGlobalConfig>(globalConfig);

  // In-memory Admin ID & Password gate (never persisted to localStorage/sessionStorage)
  const [gateUnlocked, setGateUnlocked] = useState(false);
  const [adminIdInput, setAdminIdInput] = useState('');
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');

  const hasCloudAdmin = isFirebaseAdminUser(user);
  const effectiveSupremeAdmin = Boolean(isSupremeAdmin || hasCloudAdmin);
  const authorized = gateUnlocked && effectiveSupremeAdmin;
  const resolvedAdminEmail =
    user?.email ||
    user?.providerData?.find((p) => p.providerId === 'google.com')?.email ||
    ADMIN_EMAIL;
  const currentHost =
    typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : '';

  useEffect(() => {
    setDraftConfig(globalConfig);
  }, [globalConfig]);

  useEffect(() => {
    if (!effectiveSupremeAdmin && gateUnlocked) {
      setGateUnlocked(false);
      onGateUnlockedChange?.(false);
    }
  }, [effectiveSupremeAdmin, gateUnlocked, onGateUnlockedChange]);

  const handleAdminGateLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveSupremeAdmin) {
      setLoginError('Supreme Admin role required. Common players cannot unlock admin controls.');
      return;
    }
    setLoginError('');
    setLoginBusy(true);
    try {
      const ok = await verifyAdminGateCredentials(adminIdInput, adminPasswordInput);
      if (!ok) {
        setLoginError('Invalid Admin ID or Password. Please try again.');
        return;
      }
      setGateUnlocked(true);
      onGateUnlockedChange?.(true);
      setAdminPasswordInput('');
      setNotice(
        hasCloudAdmin
          ? 'Admin panel unlocked with full Firebase Cloud Admin access.'
          : 'Admin panel unlocked with Supreme Admin role access.',
      );
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLockPanel = () => {
    setGateUnlocked(false);
    onGateUnlockedChange?.(false);
    setAdminIdInput('');
    setAdminPasswordInput('');
    setLoginError('');
    setNotice('');
    setError('');
    setSelectedUid(null);
    setDraftProfile(null);
  };

  const loadAdminData = useCallback(async () => {
    if (!authorized) return;
    setLoading(true);
    setError('');
    try {
      if (hasCloudAdmin) {
        const [fetchedPlayers, fetchedRooms] = await Promise.all([
          fetchAllFirebaseProfilesAdmin(),
          fetchAllRoomsAdmin(),
        ]);
        setPlayers(fetchedPlayers);
        setRooms(fetchedRooms);
      } else {
        const publicPlayers = await fetchPublicFirebaseProfiles();
        setPlayers(publicPlayers);
        setRooms([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Firebase admin records.');
    } finally {
      setLoading(false);
    }
  }, [authorized, hasCloudAdmin]);

  useEffect(() => {
    if (open && authorized) {
      void loadAdminData();
    }
  }, [authorized, loadAdminData, open]);

  const openEditor = (p: PlayerProfile) => {
    setSelectedUid(p.uid);
    setDraftProfile({ ...p });
    setConfirmDeleteUid(null);
    setNotice('');
    setError('');
  };

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players.filter((p) => {
      const roleSpec = getRoleSpec(p.role);
      if (filter === 'google' && p.accountType !== 'google') return false;
      if (filter === 'guest' && p.accountType !== 'guest') return false;
      if (filter === 'staff' && roleSpec.id === 'player') return false;
      if (filter === 'banned' && !p.isBanned) return false;
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        p.uid.toLowerCase().includes(q) ||
        p.titleTag.toLowerCase().includes(q) ||
        roleSpec.label.toLowerCase().includes(q) ||
        roleSpec.id.toLowerCase().includes(q)
      );
    });
  }, [filter, players, search]);

  const counts = useMemo(() => {
    const total = players.length;
    const google = players.filter((p) => p.accountType === 'google').length;
    const guest = players.filter((p) => p.accountType === 'guest').length;
    const staff = players.filter((p) => getRoleSpec(p.role).id !== 'player').length;
    const banned = players.filter((p) => p.isBanned).length;
    const live = players.filter((p) => p.lastSeenMs && Date.now() - p.lastSeenMs < 180_000).length;
    return { total, google, guest, staff, banned, live };
  }, [players]);

  const handleSavePlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftProfile) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const updated = await updatePlayerProfileAdmin(draftProfile.uid, draftProfile);
      setPlayers((prev) => prev.map((p) => (p.uid === updated.uid ? updated : p)));
      setDraftProfile(updated);
      setNotice(`Saved Firebase changes for ${updated.displayName}.`);
      if (updated.uid === user?.uid) onRefreshMyProfile?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save player update.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPlayerStats = () => {
    if (!draftProfile) return;
    setDraftProfile({
      ...draftProfile,
      rating: 1000,
      matchesPlayed: 0,
      matchesWon: 0,
      matchesLost: 0,
      kills: 0,
      deaths: 0,
      clashesPlayed: 0,
      clashesWon: 0,
      clashesParried: 0,
      totalDamageDealt: 0,
      totalDamageBlocked: 0,
      totalHealed: 0,
      biggestRoll: 0,
      bestWinStreak: 0,
      currentWinStreak: 0,
      coinTossWins: 0,
      coinTossTotal: 0,
      unlockedBadges: [],
      unlockedCharms: [],
      equippedCharmId: null,
      unlockedFinalKos: [],
      equippedFinalKoId: null,
    });
  };

  const handleMaxOutPlayer = () => {
    if (!draftProfile) return;
    setDraftProfile(
      buildMaxedProfileStats(draftProfile, draftProfile.displayName, {
        asAdminOwner: draftProfile.role === 'admin' || isOwnerChampProfile(draftProfile),
      }),
    );
  };

  const toggleDraftCharm = (charmId: string) => {
    if (!draftProfile) return;
    const current = draftProfile.unlockedCharms ?? [];
    const has = current.includes(charmId);
    const nextCharms = has ? current.filter((id) => id !== charmId) : [...current, charmId];
    const nextEquipped =
      draftProfile.equippedCharmId && nextCharms.includes(draftProfile.equippedCharmId)
        ? draftProfile.equippedCharmId
        : nextCharms[0] ?? null;
    setDraftProfile({
      ...draftProfile,
      unlockedCharms: nextCharms,
      equippedCharmId: nextEquipped,
    });
  };

  const toggleDraftFinalKo = (koId: string) => {
    if (!draftProfile) return;
    const current = draftProfile.unlockedFinalKos ?? [];
    const has = current.includes(koId);
    const nextKos = has ? current.filter((id) => id !== koId) : [...current, koId];
    const nextEquipped =
      draftProfile.equippedFinalKoId && nextKos.includes(draftProfile.equippedFinalKoId)
        ? draftProfile.equippedFinalKoId
        : nextKos[0] ?? null;
    setDraftProfile({
      ...draftProfile,
      unlockedFinalKos: nextKos,
      equippedFinalKoId: nextEquipped,
    });
  };

  const handleDeletePlayer = async (uid: string) => {
    setSaving(true);
    setError('');
    try {
      await deletePlayerProfileAdmin(uid);
      setPlayers((prev) => prev.filter((p) => p.uid !== uid));
      if (selectedUid === uid) {
        setSelectedUid(null);
        setDraftProfile(null);
      }
      setConfirmDeleteUid(null);
      setNotice('Player profile removed from Firestore.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete player profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleForceEndRoom = async (code: string, winner: 'p1' | 'p2' | 'none') => {
    setSaving(true);
    setError('');
    try {
      await forceEndRoomAdmin(code, winner);
      setRooms((prev) =>
        prev.map((r) =>
          r.code === code ? { ...r, status: 'finished', winnerSeat: winner, phase: 'match_over' } : r,
        ),
      );
      setNotice(`Room ${code} marked finished (winner: ${winner}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to close room.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRoom = async (code: string) => {
    setSaving(true);
    setError('');
    try {
      await deleteRoomAdmin(code);
      setRooms((prev) => prev.filter((r) => r.code !== code));
      setConfirmDeleteRoom(null);
      setNotice(`Room ${code} deleted from Firestore.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete room.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorized) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const clean = sanitizeArenaGlobalConfig(draftConfig);
      if (hasCloudAdmin) {
        const saved = await saveArenaGlobalConfig(clean, resolvedAdminEmail);
        setDraftConfig(saved);
        onGlobalConfigUpdated(saved);
        setNotice('Global arena settings saved & published to all players.');
      } else {
        setDraftConfig(clean);
        onGlobalConfigUpdated(clean);
        setNotice(
          'Settings applied to this session. Connect Admin Google above to publish changes globally on Firebase.',
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save global settings.');
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Arena Admin Control Panel"
      data-testid="admin-panel-modal"
      className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-5xl rounded-2xl bg-white border-2 border-slate-300 shadow-2xl overflow-hidden text-slate-900 my-auto max-h-[92vh] flex flex-col animate-modal-pop">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 bg-slate-900 text-white border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-amber-400" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold leading-tight">
                Arena Admin Control Panel
              </h2>
              <p className="text-xs font-mono text-slate-400">
                Manage Firebase Google &amp; Guest Players, Live Rooms &amp; Global Rules
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {authorized && (
              <>
                <button
                  type="button"
                  onClick={() => void loadAdminData()}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={handleLockPanel}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/70 text-xs font-semibold text-amber-300 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Lock
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin panel"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {!authorized ? (
          <div className="p-6 sm:p-8 space-y-5 overflow-y-auto">
            {!effectiveSupremeAdmin ? (
              <div
                data-testid="admin-supreme-required"
                className="max-w-md mx-auto rounded-2xl bg-slate-50 border-2 border-rose-200 p-6 text-center space-y-4"
              >
                <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
                  <Lock className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="font-display text-xl font-bold text-slate-900">
                    Supreme Admin Role Required
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Common players and non-admin accounts are not permitted to access Admin controls
                    in offline or online matches. Sign in with the Supreme Admin Google account (
                    <span className="font-mono font-semibold text-slate-800">{ADMIN_EMAIL}</span>)
                    to proceed.
                  </p>
                </div>

                {authError && (
                  <div
                    role="alert"
                    data-testid="admin-auth-error"
                    className="rounded-lg bg-rose-50 border border-rose-300 p-3 text-xs text-rose-900 text-left space-y-1.5"
                  >
                    <p className="font-medium">{authError}</p>
                    {currentHost && (
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="px-2 py-0.5 rounded bg-white border border-rose-200 font-mono text-[11px] text-slate-900">
                          {currentHost}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(currentHost);
                            setCopiedHost(true);
                            window.setTimeout(() => setCopiedHost(false), 1800);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white hover:bg-rose-100 border border-rose-200 text-rose-900 font-semibold cursor-pointer"
                        >
                          {copiedHost ? 'Copied' : 'Copy Hostname'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  {onAdminGoogleSignIn && (
                    <button
                      type="button"
                      disabled={authBusy}
                      data-testid="admin-google-signin-btn"
                      onClick={() => {
                        onDismissAuthError?.();
                        void onAdminGoogleSignIn();
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-sm transition-colors cursor-pointer"
                    >
                      <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                      {authBusy ? 'Signing in...' : 'Sign In as Supreme Admin'}
                    </button>
                  )}
                  {user && onSignOut && (
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => {
                        onDismissAuthError?.();
                        void onSignOut();
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold text-sm cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Sign Out
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="max-w-md mx-auto text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-900 text-amber-400 flex items-center justify-center mx-auto shadow-sm">
                    <KeyRound className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-xl font-bold text-slate-900">
                    Supreme Admin Verification
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Enter your Admin ID and Password to unlock the DiceFight Control Panel.
                  </p>
                </div>

                <form
                  onSubmit={(e) => void handleAdminGateLogin(e)}
                  data-testid="admin-login-form"
                  className="max-w-md mx-auto rounded-xl bg-slate-50 border border-slate-200 p-5 space-y-4"
                >
                  <label className="block space-y-1.5 text-xs">
                    <span className="font-semibold text-slate-700">Admin ID</span>
                    <input
                      type="text"
                      data-testid="admin-id-input"
                      autoComplete="username"
                      maxLength={64}
                      required
                      value={adminIdInput}
                      onChange={(e) => {
                        setAdminIdInput(e.target.value);
                        if (loginError) setLoginError('');
                      }}
                      placeholder="Enter admin ID"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                    />
                  </label>

                  <label className="block space-y-1.5 text-xs">
                    <span className="font-semibold text-slate-700">Password</span>
                    <input
                      type="password"
                      data-testid="admin-password-input"
                      autoComplete="current-password"
                      maxLength={64}
                      required
                      value={adminPasswordInput}
                      onChange={(e) => {
                        setAdminPasswordInput(e.target.value);
                        if (loginError) setLoginError('');
                      }}
                      placeholder="Enter password"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                    />
                  </label>

                  {loginError && (
                    <div
                      role="alert"
                      data-testid="admin-login-error"
                      className="rounded-lg bg-rose-50 border border-rose-300 px-3 py-2 text-xs font-medium text-rose-800"
                    >
                      {loginError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loginBusy}
                    data-testid="admin-login-submit"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-amber-400 font-bold text-sm transition-colors cursor-pointer"
                  >
                    <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {loginBusy ? 'Verifying...' : 'Unlock Admin Panel'}
                  </button>
                </form>
              </>
            )}
          </div>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="px-5 pt-3 pb-2 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTab('players')}
                  data-testid="admin-tab-players"
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    tab === 'players'
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  Firebase Players ({counts.total})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('rooms')}
                  data-testid="admin-tab-rooms"
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    tab === 'rooms'
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <Wifi className="w-4 h-4" />
                  Online Rooms ({rooms.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('settings')}
                  data-testid="admin-tab-settings"
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    tab === 'settings'
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <Settings className="w-4 h-4" />
                  Global Config
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-600">
                <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800 font-bold">
                  {counts.live} Live
                </span>
                <span className="px-2 py-1 rounded bg-amber-100 text-amber-800 font-bold">
                  {counts.google} Google
                </span>
                <span className="px-2 py-1 rounded bg-slate-200 text-slate-800 font-bold">
                  {counts.guest} Guest
                </span>
                {counts.banned > 0 && (
                  <span className="px-2 py-1 rounded bg-rose-100 text-rose-800 font-bold">
                    {counts.banned} Banned
                  </span>
                )}
              </div>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {!hasCloudAdmin && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs text-amber-950 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="font-bold">
                        Session Mode Active · Connect Admin Google for Cloud Writes
                      </div>
                      <p className="text-amber-900/90">
                        You can view public Firebase players and apply Global Config locally right
                        now. Sign in with{' '}
                        <span className="font-mono font-semibold">{ADMIN_EMAIL}</span> to edit or
                        ban players, manage live rooms, and publish settings to all devices.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {onAdminGoogleSignIn && (
                        <button
                          type="button"
                          disabled={authBusy}
                          data-testid="admin-google-signin-btn"
                          onClick={() => {
                            onDismissAuthError?.();
                            void onAdminGoogleSignIn();
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap"
                        >
                          <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                          {authBusy ? 'Signing in...' : 'Connect Admin Google'}
                        </button>
                      )}
                      {user && onSignOut && (
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={() => {
                            onDismissAuthError?.();
                            void onSignOut();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-amber-300 text-slate-700 font-semibold text-xs cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                          Sign Out
                        </button>
                      )}
                    </div>
                  </div>
                  {authError && (
                    <div
                      role="alert"
                      data-testid="admin-auth-error"
                      className="rounded-lg bg-rose-50 border border-rose-300 p-2.5 text-rose-900 space-y-1.5"
                    >
                      <p className="font-medium">{authError}</p>
                      {currentHost && (
                        <div className="flex flex-wrap items-center gap-2">
                          <code className="px-2 py-0.5 rounded bg-white border border-rose-200 font-mono text-[11px] text-slate-900">
                            {currentHost}
                          </code>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(currentHost);
                              setCopiedHost(true);
                              window.setTimeout(() => setCopiedHost(false), 1800);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white hover:bg-rose-100 border border-rose-200 text-rose-900 font-semibold cursor-pointer"
                          >
                            {copiedHost ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                Copy Hostname
                              </>
                            )}
                          </button>
                          <a
                            href={getFirebaseAuthConsoleUrl()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-amber-800 hover:text-amber-700 underline underline-offset-2"
                          >
                            Firebase Authorized Domains
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </a>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {notice && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-300 px-3.5 py-2 text-xs font-medium text-emerald-800 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    {notice}
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotice('')}
                    className="font-bold cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {error && (
                <div className="rounded-lg bg-rose-50 border border-rose-300 px-3.5 py-2 text-xs font-medium text-rose-800">
                  {error}
                </div>
              )}

              {tab === 'players' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Left column: Search + Filter + Player Roster */}
                  <div className="lg:col-span-7 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative flex-1 min-w-[200px]">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder="Search name, title, or UID..."
                          className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm focus:outline-none focus:border-amber-500"
                        />
                      </div>
                      <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs font-semibold">
                        {(['all', 'google', 'guest', 'staff', 'banned'] as AccountFilter[]).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setFilter(f)}
                            className={`px-2.5 py-1 rounded capitalize cursor-pointer ${
                              filter === f
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2 max-h-[54vh] overflow-y-auto pr-1">
                      {loading ? (
                        <p className="text-sm text-slate-500 py-8 text-center">
                          Loading Firebase players...
                        </p>
                      ) : filteredPlayers.length === 0 ? (
                        <p className="text-sm text-slate-500 py-8 text-center">
                          No Firebase players match this filter yet.
                        </p>
                      ) : (
                        filteredPlayers.map((p) => {
                          const isSelected = selectedUid === p.uid;
                          const seenLabel = formatLastSeen(p.lastSeenMs);
                          const roleSpec = getRoleSpec(p.role);
                          const nameStyle = getNameStyleSpec(p.nameStyle);
                          return (
                            <div
                              key={p.uid}
                              className={`rounded-xl border-2 p-3 flex items-center justify-between gap-3 transition-colors ${
                                isSelected
                                  ? 'border-amber-500 bg-amber-50/70'
                                  : p.isBanned
                                  ? 'border-rose-200 bg-rose-50/40'
                                  : 'border-slate-200 bg-white hover:border-slate-300'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <AvatarEmblem avatarId={p.avatarId} size="sm" variant="light" />
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className={`font-display font-bold text-sm truncate ${nameStyle.lightClass}`}>
                                      {p.displayName}
                                    </span>
                                    <span
                                      title={roleSpec.powerSummary}
                                      className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold ${roleSpec.badgeLightClass}`}
                                    >
                                      {roleSpec.shortTag}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                                        p.accountType === 'google'
                                          ? 'bg-amber-100 text-amber-800'
                                          : 'bg-slate-200 text-slate-700'
                                      }`}
                                    >
                                      {p.accountType === 'google' ? 'Google' : 'Guest'}
                                    </span>
                                    {p.isBanned && (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-600 text-white">
                                        BANNED
                                      </span>
                                    )}
                                    <span
                                      className={`inline-flex items-center gap-1 text-[10px] font-mono ${
                                        seenLabel === 'Live now'
                                          ? 'text-emerald-700 font-bold'
                                          : 'text-slate-500'
                                      }`}
                                    >
                                      <Activity className="w-3 h-3" />
                                      {seenLabel}
                                      {p.lastMode ? ` · ${p.lastMode}` : ''}
                                    </span>
                                  </div>
                                  <div className="font-mono text-[11px] text-slate-600 tabular-nums truncate mt-0.5">
                                    {p.rating} MMR · {formatKdRatio(p.kills, p.deaths)} K/D (
                                    {p.kills}/{p.deaths}) · {p.matchesWon}W/{p.matchesLost}L · UID:{' '}
                                    {p.uid.slice(0, 8)}...
                                  </div>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => openEditor(p)}
                                className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                              >
                                <Sliders className="w-3.5 h-3.5" />
                                Control
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Right column: Selected Player Control Form */}
                  <div className="lg:col-span-5">
                    {!draftProfile ? (
                      <div className="rounded-xl border-2 border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 space-y-2">
                        <UserCheck className="w-8 h-8 text-slate-400 mx-auto" />
                        <div className="font-semibold text-slate-700">Select any player to control</div>
                        <p className="text-xs">
                          Inspect Firebase Google and Guest accounts, adjust MMR, kills/deaths, wins,
                          badges, leaderboard visibility, or ban/unban accounts.
                        </p>
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) => void handleSavePlayer(e)}
                        className="rounded-xl border-2 border-slate-300 bg-slate-50 p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <AvatarEmblem avatarId={draftProfile.avatarId} size="sm" variant="light" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`font-display font-bold text-sm truncate ${
                                    getNameStyleSpec(draftProfile.nameStyle).lightClass
                                  }`}
                                >
                                  {draftProfile.displayName}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold ${
                                    getRoleSpec(draftProfile.role).badgeLightClass
                                  }`}
                                >
                                  {getRoleSpec(draftProfile.role).shortTag}
                                </span>
                              </div>
                              <div className="font-mono text-[10px] text-slate-500 truncate">
                                UID: {draftProfile.uid}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedUid(null);
                              setDraftProfile(null);
                            }}
                            className="text-xs text-slate-500 hover:text-slate-900 font-semibold cursor-pointer shrink-0"
                          >
                            Close
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 text-xs">
                          <label className="space-y-1">
                            <span className="font-semibold text-slate-600">Display Name</span>
                            <input
                              type="text"
                              maxLength={40}
                              value={draftProfile.displayName}
                              onChange={(e) =>
                                setDraftProfile({ ...draftProfile, displayName: e.target.value })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                            />
                          </label>

                          <label className="space-y-1">
                            <span className="font-semibold text-slate-600">Custom Title Tag</span>
                            <input
                              type="text"
                              list="admin-title-presets"
                              maxLength={40}
                              value={draftProfile.titleTag}
                              onChange={(e) =>
                                setDraftProfile({ ...draftProfile, titleTag: e.target.value })
                              }
                              placeholder="Custom title..."
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                            />
                            <datalist id="admin-title-presets">
                              {TITLE_TAGS.map((t) => (
                                <option key={t} value={t} />
                              ))}
                            </datalist>
                          </label>

                          <label className="space-y-1">
                            <span className="font-semibold text-slate-600">Game Role</span>
                            <select
                              data-testid="admin-role-select"
                              value={draftProfile.role ?? 'player'}
                              onChange={(e) =>
                                setDraftProfile({
                                  ...draftProfile,
                                  role: e.target.value as GameRole,
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                            >
                              {GAME_ROLES.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.label}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="space-y-1">
                            <span className="font-semibold text-slate-600">Name Style</span>
                            <select
                              data-testid="admin-name-style-select"
                              value={draftProfile.nameStyle ?? 'default'}
                              onChange={(e) =>
                                setDraftProfile({
                                  ...draftProfile,
                                  nameStyle: e.target.value as NameStyleId,
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                            >
                              {NAME_STYLE_OPTIONS.map((ns) => (
                                <option key={ns.id} value={ns.id}>
                                  {ns.label}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="space-y-1">
                            <span className="font-semibold text-slate-600">Emblem</span>
                            <select
                              data-testid="admin-emblem-select"
                              value={draftProfile.avatarId}
                              onChange={(e) =>
                                setDraftProfile({
                                  ...draftProfile,
                                  avatarId: e.target.value as AvatarId,
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                            >
                              {AVATAR_OPTIONS.map((av) => (
                                <option key={av.id} value={av.id}>
                                  {av.label}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="space-y-1">
                            <span className="font-semibold text-slate-600">MMR Rating</span>
                            <input
                              type="number"
                              min={100}
                              max={5000}
                              value={draftProfile.rating}
                              onChange={(e) =>
                                setDraftProfile({
                                  ...draftProfile,
                                  rating: Number(e.target.value) || 1000,
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                            />
                          </label>
                        </div>

                        <div
                          data-testid="admin-role-power-preview"
                          className="rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 text-[11px] font-mono text-slate-700"
                        >
                          <strong className="text-slate-900">Role Power:</strong>{' '}
                          {getRoleSpec(draftProfile.role).powerSummary}
                        </div>

                        <div className="grid grid-cols-4 gap-2 text-xs">
                          <label className="space-y-1">
                            <span className="font-semibold text-slate-600">Kills</span>
                            <input
                              type="number"
                              min={0}
                              value={draftProfile.kills}
                              onChange={(e) =>
                                setDraftProfile({
                                  ...draftProfile,
                                  kills: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="font-semibold text-slate-600">Deaths</span>
                            <input
                              type="number"
                              min={0}
                              value={draftProfile.deaths}
                              onChange={(e) =>
                                setDraftProfile({
                                  ...draftProfile,
                                  deaths: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="font-semibold text-slate-600">Wins</span>
                            <input
                              type="number"
                              min={0}
                              value={draftProfile.matchesWon}
                              onChange={(e) => {
                                const w = Math.max(0, Number(e.target.value) || 0);
                                setDraftProfile({
                                  ...draftProfile,
                                  matchesWon: w,
                                  matchesPlayed: w + draftProfile.matchesLost,
                                });
                              }}
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="font-semibold text-slate-600">Losses</span>
                            <input
                              type="number"
                              min={0}
                              value={draftProfile.matchesLost}
                              onChange={(e) => {
                                const l = Math.max(0, Number(e.target.value) || 0);
                                setDraftProfile({
                                  ...draftProfile,
                                  matchesLost: l,
                                  matchesPlayed: draftProfile.matchesWon + l,
                                });
                              }}
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                            />
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
                          <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draftProfile.isPublic !== false}
                              onChange={(e) =>
                                setDraftProfile({ ...draftProfile, isPublic: e.target.checked })
                              }
                            />
                            Show on Public Leaderboard
                          </label>
                          <label className="inline-flex items-center gap-2 font-bold text-rose-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(draftProfile.isBanned)}
                              onChange={(e) =>
                                setDraftProfile({ ...draftProfile, isBanned: e.target.checked })
                              }
                            />
                            Suspend / Ban Player
                          </label>
                        </div>

                        {draftProfile.isBanned && (
                          <label className="block space-y-1 text-xs">
                            <span className="font-semibold text-rose-700">Ban Reason (Shown to Player)</span>
                            <input
                              type="text"
                              maxLength={200}
                              value={draftProfile.banReason ?? ''}
                              onChange={(e) =>
                                setDraftProfile({ ...draftProfile, banReason: e.target.value })
                              }
                              placeholder="Reason for suspension..."
                              className="w-full px-2.5 py-1.5 rounded-lg border border-rose-300 bg-white"
                            />
                          </label>
                        )}

                        <label className="block space-y-1 text-xs">
                          <span className="font-semibold text-slate-600">Private Admin Note</span>
                          <input
                            type="text"
                            maxLength={240}
                            value={draftProfile.adminNote ?? ''}
                            onChange={(e) =>
                              setDraftProfile({ ...draftProfile, adminNote: e.target.value })
                            }
                            placeholder="Internal note..."
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                          />
                        </label>

                        <div className="space-y-1.5 text-xs">
                          <span className="font-semibold text-slate-600">
                            Unlocked Charms ({draftProfile.unlockedCharms?.length ?? 0}/{CHARM_CATALOG.length})
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {CHARM_CATALOG.map((charm) => {
                              const unlocked = (draftProfile.unlockedCharms ?? []).includes(charm.id);
                              return (
                                <button
                                  key={charm.id}
                                  type="button"
                                  onClick={() => toggleDraftCharm(charm.id)}
                                  className={`px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
                                    unlocked
                                      ? 'bg-amber-100 border-amber-400 text-amber-900'
                                      : 'bg-white border-slate-300 text-slate-500 hover:text-slate-800'
                                  }`}
                                >
                                  {unlocked ? '✓ ' : '+ '}
                                  {charm.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-1.5 text-xs">
                          <span className="font-semibold text-slate-600">
                            Unlocked Final KOs ({draftProfile.unlockedFinalKos?.length ?? 0}/{FINAL_KO_CATALOG.length})
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {FINAL_KO_CATALOG.map((ko) => {
                              const unlocked = (draftProfile.unlockedFinalKos ?? []).includes(ko.id);
                              return (
                                <button
                                  key={ko.id}
                                  type="button"
                                  onClick={() => toggleDraftFinalKo(ko.id)}
                                  className={`px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
                                    unlocked
                                      ? 'bg-rose-100 border-rose-400 text-rose-900'
                                      : 'bg-white border-slate-300 text-slate-500 hover:text-slate-800'
                                  }`}
                                >
                                  {unlocked ? '✓ ' : '+ '}
                                  {ko.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="submit"
                            disabled={saving}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            {saving ? 'Saving...' : 'Save Changes'}
                          </button>
                          <button
                            type="button"
                            data-testid="admin-max-out-btn"
                            onClick={handleMaxOutPlayer}
                            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-xs font-bold text-amber-900 cursor-pointer"
                          >
                            <Crown className="w-3.5 h-3.5" />
                            Max Out
                          </button>
                          <button
                            type="button"
                            onClick={handleResetPlayerStats}
                            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reset Stats
                          </button>
                          {confirmDeleteUid === draftProfile.uid ? (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleDeletePlayer(draftProfile.uid)}
                              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUid(draftProfile.uid)}
                              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          )}
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              )}

              {tab === 'rooms' && (
                <div className="space-y-3">
                  {rooms.length === 0 ? (
                    <p className="text-sm text-slate-500 py-8 text-center">
                      No Firestore online rooms exist right now.
                    </p>
                  ) : (
                    rooms.map((r) => (
                      <div
                        key={r.code}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-extrabold text-base text-slate-900 tracking-wider">
                              {r.code}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold uppercase ${
                                r.status === 'playing'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : r.status === 'waiting'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {r.status}
                            </span>
                            <span className="font-mono text-xs text-slate-600">
                              Round {r.roundNumber} · {r.phase}
                            </span>
                          </div>
                          <div className="text-xs text-slate-700">
                            <strong>{r.hostName}</strong> ({r.p1State.hp}/{r.p1State.maxHp} HP,{' '}
                            {r.p1State.wins}W) vs{' '}
                            <strong>{r.guestName || 'Open Seat'}</strong> ({r.p2State.hp}/
                            {r.p2State.maxHp} HP, {r.p2State.wins}W)
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 truncate max-w-xl">
                            {r.lastActionSummary}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {r.status !== 'finished' && (
                            <>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleForceEndRoom(r.code, 'p1')}
                                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-amber-50 border border-slate-300 text-xs font-semibold cursor-pointer"
                              >
                                Award P1
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleForceEndRoom(r.code, 'p2')}
                                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-amber-50 border border-slate-300 text-xs font-semibold cursor-pointer"
                              >
                                Award P2
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleForceEndRoom(r.code, 'none')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                Force End
                              </button>
                            </>
                          )}
                          {confirmDeleteRoom === r.code ? (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleDeleteRoom(r.code)}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteRoom(r.code)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {tab === 'settings' && (
                <form
                  onSubmit={(e) => void handleSaveConfig(e)}
                  data-testid="admin-global-customization-studio"
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-5 max-w-3xl"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                    <div className="flex items-center gap-2 font-display font-bold text-base text-slate-900">
                      <Crown className="w-4 h-4 text-amber-600" />
                      Global Customization Studio
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftConfig({
                          ...DEFAULT_ARENA_GLOBAL_CONFIG,
                          updatedBy: resolvedAdminEmail,
                          updatedAtMs: Date.now(),
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset to Defaults
                    </button>
                  </div>

                  {/* 1. Arena Identity & Theme Preset */}
                  <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-3">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      1 · Arena Branding &amp; Visual Theme
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700">Arena Title</span>
                        <input
                          type="text"
                          data-testid="admin-app-title-input"
                          maxLength={40}
                          value={draftConfig.appTitle}
                          onChange={(e) =>
                            setDraftConfig({ ...draftConfig, appTitle: e.target.value })
                          }
                          placeholder="DiceFight"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700">Subtitle Tagline</span>
                        <input
                          type="text"
                          maxLength={80}
                          value={draftConfig.appSubtitle}
                          onChange={(e) =>
                            setDraftConfig({ ...draftConfig, appSubtitle: e.target.value })
                          }
                          placeholder="Tactical Dice Combat Arena · Actions 1.1 to 4.5"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                        />
                      </label>
                    </div>
                    <label className="block space-y-1 text-xs">
                      <span className="font-semibold text-slate-700">Hero Intro Description</span>
                      <textarea
                        rows={2}
                        maxLength={240}
                        value={draftConfig.heroDescription}
                        onChange={(e) =>
                          setDraftConfig({ ...draftConfig, heroDescription: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs leading-relaxed"
                      />
                    </label>
                    <div className="space-y-1.5 text-xs">
                      <span className="font-semibold text-slate-700 block">Title Screen Theme Preset</span>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {ARENA_THEME_PRESETS.map((preset) => {
                          const active = draftConfig.themePreset === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() =>
                                setDraftConfig({ ...draftConfig, themePreset: preset.id })
                              }
                              className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                                active
                                  ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-300/60'
                                  : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 mb-1">
                                <span
                                  className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                                  style={{ backgroundColor: preset.swatchHex }}
                                />
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                                  style={{ backgroundColor: preset.accentHex }}
                                />
                              </div>
                              <div className="font-bold text-[11px] text-slate-900 truncate">
                                {preset.label}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* 2. Live Broadcast Announcement */}
                  <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-3">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      2 · Global Announcement &amp; Badge
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700">Announcement Badge</span>
                        <input
                          type="text"
                          maxLength={28}
                          value={draftConfig.announcementBadge}
                          onChange={(e) =>
                            setDraftConfig({ ...draftConfig, announcementBadge: e.target.value })
                          }
                          placeholder="ARENA LIVE"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono font-bold uppercase"
                        />
                      </label>
                      <label className="space-y-1 sm:col-span-2">
                        <span className="font-semibold text-slate-700">Banner Style</span>
                        <div className="grid grid-cols-5 gap-1.5">
                          {ANNOUNCEMENT_STYLE_SPECS.map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() =>
                                setDraftConfig({
                                  ...draftConfig,
                                  announcementStyle: st.id as AnnouncementStyle,
                                })
                              }
                              className={`px-2 py-2 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                                draftConfig.announcementStyle === st.id
                                  ? 'border-slate-900 bg-slate-900 text-white'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {st.label.split(' ')[0]}
                            </button>
                          ))}
                        </div>
                      </label>
                    </div>
                    <label className="block space-y-1 text-xs">
                      <span className="font-semibold text-slate-700">
                        Global Announcement Message (leave blank to hide banner)
                      </span>
                      <input
                        type="text"
                        data-testid="admin-announcement-input"
                        maxLength={180}
                        value={draftConfig.announcementBanner}
                        onChange={(e) =>
                          setDraftConfig({ ...draftConfig, announcementBanner: e.target.value })
                        }
                        placeholder="e.g. Weekend D6 Championship Live Now!"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                      />
                    </label>
                  </div>

                  {/* 3. Platform Feature Toggles */}
                  <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-3">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      3 · Platform Features &amp; Access Controls
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftConfig.voiceChatEnabled}
                          onChange={(e) =>
                            setDraftConfig({ ...draftConfig, voiceChatEnabled: e.target.checked })
                          }
                        />
                        Enable Proximity Voice Chat in Online Rooms
                      </label>
                      <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftConfig.friendsEnabled}
                          onChange={(e) =>
                            setDraftConfig({ ...draftConfig, friendsEnabled: e.target.checked })
                          }
                        />
                        Enable Friends &amp; 1v1 Duel Challenges
                      </label>
                      <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftConfig.leaderboardEnabled}
                          onChange={(e) =>
                            setDraftConfig({ ...draftConfig, leaderboardEnabled: e.target.checked })
                          }
                        />
                        Show Global Leaderboard Shortcut
                      </label>
                      <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftConfig.allowGuestCloudSync}
                          onChange={(e) =>
                            setDraftConfig({
                              ...draftConfig,
                              allowGuestCloudSync: e.target.checked,
                            })
                          }
                        />
                        Allow Firebase Cloud Guest Sign-In
                      </label>
                      <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          data-testid="admin-charms-enabled-checkbox"
                          checked={draftConfig.charmsEnabled}
                          onChange={(e) =>
                            setDraftConfig({
                              ...draftConfig,
                              charmsEnabled: e.target.checked,
                            })
                          }
                        />
                        Enable Profile Charms &amp; Match Drops
                      </label>
                      <label className="inline-flex items-center gap-2 font-bold text-rose-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftConfig.maintenanceMode}
                          onChange={(e) =>
                            setDraftConfig({ ...draftConfig, maintenanceMode: e.target.checked })
                          }
                        />
                        Maintenance Mode (Pause Online for Non-Admins)
                      </label>
                    </div>
                  </div>

                  {/* 4. Economy & Default Combat Ruleset */}
                  <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-3">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      4 · Economy, Drop Rates &amp; Combat Mechanics Tuning
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700">
                          Charm Win Drop % (0–100)
                        </span>
                        <input
                          type="number"
                          data-testid="admin-charm-drop-input"
                          min={0}
                          max={100}
                          value={draftConfig.charmDropRatePct}
                          onChange={(e) =>
                            setDraftConfig({
                              ...draftConfig,
                              charmDropRatePct: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                            })
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700">
                          Tier 3–4 Rarity Bias % (0–100)
                        </span>
                        <input
                          type="number"
                          data-testid="admin-rarity-bias-input"
                          min={0}
                          max={100}
                          value={draftConfig.strongMoveRarityBias}
                          onChange={(e) =>
                            setDraftConfig({
                              ...draftConfig,
                              strongMoveRarityBias: Math.max(
                                0,
                                Math.min(100, Number(e.target.value) || 0),
                              ),
                            })
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700">
                          Opening Round Modifier
                        </span>
                        <select
                          value={draftConfig.defaultRoundModifier}
                          onChange={(e) =>
                            setDraftConfig({
                              ...draftConfig,
                              defaultRoundModifier: e.target.value as RoundModifierId,
                            })
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                        >
                          {ROUND_MODIFIERS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">Default HP</span>
                        <input
                          type="number"
                          min={20}
                          max={200}
                          value={draftConfig.defaultMaxHealth}
                          onChange={(e) =>
                            setDraftConfig({
                              ...draftConfig,
                              defaultMaxHealth: Number(e.target.value) || 30,
                            })
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">Start Credits</span>
                        <input
                          type="number"
                          min={0}
                          max={20}
                          value={draftConfig.defaultStartingCredits}
                          onChange={(e) =>
                            setDraftConfig({
                              ...draftConfig,
                              defaultStartingCredits: Number(e.target.value) || 3,
                            })
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">CR / Round</span>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={draftConfig.defaultCreditsPerTurn}
                          onChange={(e) =>
                            setDraftConfig({
                              ...draftConfig,
                              defaultCreditsPerTurn: Number(e.target.value) || 3,
                            })
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">KOs to Win</span>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={draftConfig.defaultTargetWins}
                          onChange={(e) =>
                            setDraftConfig({
                              ...draftConfig,
                              defaultTargetWins: Number(e.target.value) || 3,
                            })
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1 border-t border-slate-100">
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">
                          Overwhelm Chip/Tie DMG (1–4)
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={4}
                          value={draftConfig.overwhelmChipDamage}
                          onChange={(e) =>
                            setDraftConfig({
                              ...draftConfig,
                              overwhelmChipDamage: Math.max(
                                1,
                                Math.min(4, Number(e.target.value) || 2),
                              ),
                            })
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">
                          Counter Min DMG (1–4)
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={4}
                          value={draftConfig.counterMinDamage}
                          onChange={(e) =>
                            setDraftConfig({
                              ...draftConfig,
                              counterMinDamage: Math.max(
                                1,
                                Math.min(4, Number(e.target.value) || 2),
                              ),
                            })
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">
                          Counter Max DMG (1–6)
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={6}
                          value={draftConfig.counterMaxDamage}
                          onChange={(e) =>
                            setDraftConfig({
                              ...draftConfig,
                              counterMaxDamage: Math.max(
                                draftConfig.counterMinDamage,
                                Math.min(6, Number(e.target.value) || 4),
                              ),
                            })
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono"
                        />
                      </label>
                    </div>
                  </div>

                  {/* SECTION 5: NETLIFY DEPLOYMENT & EXPORT PACKAGES */}
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-900">
                          5. Netlify Deployment &amp; ZIP Export
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Download the ready-to-drop production bundle for{' '}
                          <span className="font-mono font-semibold">app.netlify.com/drop</span> or the clean full source package for Netlify Git / CLI.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <a
                        href="./dicefight-netlify.zip"
                        download="dicefight-netlify.zip"
                        data-testid="admin-download-netlify-zip"
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs transition-colors whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        Download Netlify Drop ZIP
                      </a>
                      <a
                        href="./dicefight-source.zip"
                        download="dicefight-source.zip"
                        data-testid="admin-download-source-zip"
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-semibold text-xs transition-colors whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                        Download Source Project ZIP
                      </a>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    data-testid="admin-save-global-btn"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {saving ? 'Saving...' : 'Publish Global Customization'}
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
