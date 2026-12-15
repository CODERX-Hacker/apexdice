import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  Check,
  Coins,
  Crown,
  ExternalLink,
  Flame,
  History,
  KeyRound,
  LogIn,
  LogOut,
  Pencil,
  Play,
  Sparkles,
  Sword,
  Target,
  Trophy,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  FriendshipRecord,
  getRelationshipWithUser,
  isValidFriendUid,
} from '../game/friends';
import { getAttackSpec } from '../game/catalog';
import {
  AVATAR_OPTIONS,
  AvatarId,
  CAREER_BADGES,
  CHARM_CATALOG,
  computeClashWinRate,
  computeWinRate,
  FINAL_KO_CATALOG,
  FinalKoId,
  formatKdRatio,
  getArenaRankFromRating,
  getCareerMilestones,
  getCharmSpec,
  getFinalKoMilestoneProgress,
  getFinalKoSpec,
  getNameStyleSpec,
  getRoleSpec,
  MatchHistoryEntry,
  NAME_STYLE_OPTIONS,
  NameStyleId,
  PlayerProfile,
  sanitizeNameStyle,
  TITLE_TAGS,
} from '../game/profileStats';
import { getFirebaseAuthConsoleUrl } from '../services/profileService';
import { AvatarEmblem } from './AvatarEmblem';
import { FinalKoPreviewModal } from './FinalKoPreviewModal';

type ProfileTab = 'overview' | 'history' | 'badges' | 'leaderboard';

interface ProfileModalProps {
  open: boolean;
  initialTab?: ProfileTab;
  profile: PlayerProfile | null;
  recentMatches: MatchHistoryEntry[];
  leaderboard: PlayerProfile[];
  authBusy: boolean;
  authError?: string;
  anonymousAuthNotice: boolean;
  charmsEnabled?: boolean;
  onClose: () => void;
  onDismissAuthError?: () => void;
  onGuestLogin: () => Promise<void>;
  onOpenGuestAuth: (mode?: 'register' | 'login') => void;
  onGoogleLogin: () => Promise<void>;
  onUpgradeGuestToGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveIdentity: (updates: {
    displayName: string;
    titleTag: string;
    avatarId: AvatarId;
    nameStyle?: NameStyleId;
  }) => Promise<void>;
  onSelectCharm?: (charmId: string | null) => Promise<void>;
  onSelectFinalKo?: (koId: string | null) => Promise<void>;
  onRefreshLeaderboard: () => Promise<void>;
  friendships?: FriendshipRecord[];
  onSendFriendRequest?: (target: PlayerProfile) => Promise<void>;
  onChallengeFriend?: (friend: {
    uid: string;
    displayName: string;
    avatarId: PlayerProfile['avatarId'];
  }) => Promise<void>;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  open,
  initialTab = 'overview',
  profile,
  recentMatches,
  leaderboard,
  authBusy,
  authError = '',
  anonymousAuthNotice,
  charmsEnabled = true,
  onClose,
  onDismissAuthError,
  onGuestLogin,
  onOpenGuestAuth,
  onGoogleLogin,
  onUpgradeGuestToGoogle,
  onSignOut,
  onSaveIdentity,
  onSelectCharm,
  onSelectFinalKo,
  onRefreshLeaderboard,
  friendships = [],
  onSendFriendRequest,
  onChallengeFriend,
}) => {
  const [tab, setTab] = useState<ProfileTab>(initialTab);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editTitle, setEditTitle] = useState<string>(TITLE_TAGS[0]);
  const [editNameStyle, setEditNameStyle] = useState<NameStyleId>('default');
  const [editAvatar, setEditAvatar] = useState<AvatarId>('dice');
  const [saving, setSaving] = useState(false);
  const [charmBusy, setCharmBusy] = useState(false);
  const [koBusy, setKoBusy] = useState(false);
  const [previewKoId, setPreviewKoId] = useState<FinalKoId | null>(null);
  const [socialBusyUid, setSocialBusyUid] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [feedbackIsError, setFeedbackIsError] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setFeedback('');
      setFeedbackIsError(false);
      setEditing(false);
      setPreviewKoId(null);
    }
  }, [initialTab, open]);

  useEffect(() => {
    if (profile) {
      setEditName(profile.displayName);
      setEditTitle(profile.titleTag);
      setEditNameStyle(sanitizeNameStyle(profile.nameStyle));
      setEditAvatar(profile.avatarId);
    }
  }, [profile]);

  if (!open) return null;

  const rank = profile ? getArenaRankFromRating(profile.rating) : getArenaRankFromRating(1000);
  const roleSpec = getRoleSpec(profile?.role);
  const nameStyleSpec = getNameStyleSpec(profile?.nameStyle);
  const isRoleAdmin = roleSpec.id === 'admin';
  const kdText = profile ? formatKdRatio(profile.kills, profile.deaths) : '0.00';
  const winRate = profile ? computeWinRate(profile.matchesWon, profile.matchesPlayed) : 0;
  const clashRate = profile ? computeClashWinRate(profile.clashesWon, profile.clashesPlayed) : 0;
  const tossRate =
    profile && profile.coinTossTotal > 0
      ? Math.round((profile.coinTossWins / profile.coinTossTotal) * 100)
      : 0;
  const favSpec = profile ? getAttackSpec(profile.favoriteSkill || '0.0') : getAttackSpec('0.0');
  const milestones = profile ? getCareerMilestones(profile) : [];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setFeedback('');
    setFeedbackIsError(false);
    try {
      await onSaveIdentity({
        displayName: editName,
        titleTag: editTitle,
        avatarId: editAvatar,
        nameStyle: editNameStyle,
      });
      setEditing(false);
      setFeedback('Profile updated.');
    } catch (err) {
      setFeedbackIsError(true);
      setFeedback(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const equippedCharm = charmsEnabled ? getCharmSpec(profile?.equippedCharmId) : null;
  const equippedFinalKo = getFinalKoSpec(profile?.equippedFinalKoId);

  const handleToggleCharm = async (charmId: string) => {
    if (!profile || !onSelectCharm || charmBusy) return;
    setCharmBusy(true);
    setFeedback('');
    setFeedbackIsError(false);
    try {
      const nextId = profile.equippedCharmId === charmId ? null : charmId;
      await onSelectCharm(nextId);
      const spec = getCharmSpec(nextId);
      setFeedback(spec ? `Equipped ${spec.name} (${spec.shortPerk}).` : 'Charm unequipped.');
    } catch (err) {
      setFeedbackIsError(true);
      setFeedback(err instanceof Error ? err.message : 'Unable to update charm.');
    } finally {
      setCharmBusy(false);
    }
  };

  const handleToggleFinalKo = async (koId: FinalKoId) => {
    if (!profile || !onSelectFinalKo || koBusy) return;
    setKoBusy(true);
    setFeedback('');
    setFeedbackIsError(false);
    try {
      const nextId = profile.equippedFinalKoId === koId ? null : koId;
      await onSelectFinalKo(nextId);
      const spec = getFinalKoSpec(nextId);
      setFeedback(spec ? `Equipped Final KO: ${spec.name} (${spec.subtitle}).` : 'Final KO unequipped.');
    } catch (err) {
      setFeedbackIsError(true);
      setFeedback(err instanceof Error ? err.message : 'Unable to update Final KO.');
    } finally {
      setKoBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Duelist Profile, K/D Stats, and Arena Leaderboard"
      data-testid="profile-modal"
      className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-4xl max-h-[92vh] rounded-2xl bg-white border-2 border-slate-300 shadow-2xl flex flex-col overflow-hidden text-slate-900 animate-modal-pop">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-center gap-3 min-w-0">
            {profile ? (
              <AvatarEmblem avatarId={profile.avatarId} size="md" />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center">
                <Trophy className="w-5 h-5 text-amber-600" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  className={`font-display text-lg sm:text-xl font-extrabold truncate ${
                    profile ? nameStyleSpec.lightClass : 'text-slate-900'
                  }`}
                >
                  {profile ? profile.displayName : 'Arena Duelist Profile'}
                </h2>
                {profile && (
                  <>
                    <span
                      title={roleSpec.powerSummary}
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold ${roleSpec.badgeLightClass}`}
                    >
                      {roleSpec.label}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className={`text-xs font-bold ${rank.textClass}`}>
                      {rank.name}
                    </span>
                  </>
                )}
              </div>
              <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2 font-mono">
                {profile ? (
                  <>
                    <span>{profile.titleTag}</span>
                    <span className="text-slate-300">·</span>
                    <span>
                      {profile.accountType === 'google' ? 'Google Account' : 'Guest Account'}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {profile.rating} MMR
                    </span>
                  </>
                ) : (
                  <span>Sign in as Guest or with Google to track K/D, MMR, and badges</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {profile && profile.accountType === 'guest' && (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void onUpgradeGuestToGoogle()}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                Upgrade to Google
              </button>
            )}
            {profile && (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-300 text-xs font-semibold text-slate-600 hover:text-rose-700 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile modal"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-5 pt-3 border-b border-slate-200 overflow-x-auto">
          {(
            [
              { id: 'overview', label: 'K/D & Combat Stats', icon: Target },
              { id: 'history', label: `Match History (${recentMatches.length})`, icon: History },
              {
                id: 'badges',
                label: `Charms & Final KOs (${profile?.unlockedCharms?.length ?? 0}/${CHARM_CATALOG.length})`,
                icon: Award,
              },
              { id: 'leaderboard', label: 'Leaderboard', icon: Crown },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  if (item.id === 'leaderboard') void onRefreshLeaderboard();
                }}
                data-testid={`profile-tab-${item.id}`}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-amber-500 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {authError && (
            <div
              role="alert"
              data-testid="profile-auth-error"
              className="rounded-xl bg-rose-50 border border-rose-300 px-4 py-3 text-xs text-rose-800 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-medium leading-relaxed">{authError}</span>
                {onDismissAuthError && (
                  <button
                    type="button"
                    onClick={onDismissAuthError}
                    aria-label="Dismiss sign-in notice"
                    className="text-rose-500 hover:text-rose-800 p-0.5 shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
              {authError.includes('Authorized domains') && (
                <a
                  href={getFirebaseAuthConsoleUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-amber-800 hover:text-amber-950 font-bold underline underline-offset-2"
                >
                  Open Firebase Authorized Domains
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          )}

          {!profile && tab !== 'leaderboard' ? (
            <div className="rounded-2xl bg-slate-50 border-2 border-slate-200 p-6 text-center max-w-lg mx-auto space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 border border-amber-300 mx-auto flex items-center justify-center">
                <UserPlus className="w-6 h-6 text-amber-600" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-xl font-extrabold text-slate-900">
                  Start Your Arena Career
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Play instantly as a <strong>Guest</strong> or sign in with <strong>Google</strong>{' '}
                  to record your K/D ratio, MMR rank, combat damage totals, badges, and leaderboard
                  standing.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => onOpenGuestAuth('register')}
                  data-testid="modal-guest-auth-btn"
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  Guest User &amp; Pass
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void onGuestLogin()}
                  data-testid="modal-guest-login-btn"
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-900 font-bold text-sm transition-colors cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" aria-hidden="true" />
                  Quick Guest
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void onGoogleLogin()}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm transition-colors cursor-pointer"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  Google Sign-In
                </button>
              </div>
            </div>
          ) : (
            <>
              {anonymousAuthNotice && profile?.accountType === 'guest' && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <strong>Local Fallback Mode:</strong> Your stats are currently saved on this
                    browser. Create a <em>Guest Username &amp; Password</em> or upgrade to Google to
                    sync directly with Firebase across devices.
                  </div>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void onUpgradeGuestToGoogle()}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
                  >
                    Upgrade to Google
                  </button>
                </div>
              )}

              {feedback && (
                <div
                  role={feedbackIsError ? 'alert' : 'status'}
                  data-testid="profile-feedback-banner"
                  className={`rounded-lg border px-3.5 py-2 text-xs font-semibold ${
                    feedbackIsError
                      ? 'bg-rose-50 border-rose-300 text-rose-800'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  }`}
                >
                  {feedback}
                </div>
              )}

              {/* TAB 1: OVERVIEW & K/D STATS */}
              {tab === 'overview' && profile && (
                <div className="space-y-5 animate-panel-enter">
                  {/* Customize Identity Toggle / Form */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarEmblem avatarId={profile.avatarId} size="sm" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold">
                            <span className={nameStyleSpec.lightClass}>{profile.displayName}</span>
                            <span className="text-slate-400 font-normal">·</span>
                            <span className="text-xs font-semibold text-amber-700">
                              {profile.titleTag}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold ${roleSpec.badgeLightClass}`}
                            >
                              {roleSpec.label}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            Role Power: <span className="font-semibold text-slate-700">{roleSpec.powerSummary}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {profile.accountType === 'guest' && (
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={() => void onUpgradeGuestToGoogle()}
                            className="sm:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer"
                          >
                            Upgrade to Google
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid="profile-customize-toggle"
                          onClick={() => setEditing((v) => !v)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-800 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          {editing ? 'Cancel Edit' : 'Customize Emblem & Name'}
                        </button>
                      </div>
                    </div>

                    {editing && (
                      <form onSubmit={(e) => void handleSave(e)} className="mt-4 pt-4 border-t border-slate-200 space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="block space-y-1">
                            <span className="text-xs font-semibold text-slate-600">
                              Custom Name / Gamertag
                            </span>
                            <input
                              type="text"
                              data-testid="profile-edit-name"
                              maxLength={40}
                              required
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-xs font-semibold text-slate-600">
                              Custom Title Tag (type any or pick preset)
                            </span>
                            <input
                              type="text"
                              list="profile-title-presets"
                              data-testid="profile-edit-title"
                              maxLength={40}
                              required
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              placeholder="e.g. Dice Sovereign"
                              className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                            />
                            <datalist id="profile-title-presets">
                              {TITLE_TAGS.map((tag) => (
                                <option key={tag} value={tag} />
                              ))}
                            </datalist>
                          </label>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-600">Custom Name Style</span>
                            <span className="font-mono text-slate-500">
                              Preview:{' '}
                              <strong className={getNameStyleSpec(editNameStyle).lightClass}>
                                {editName.trim() || profile.displayName}
                              </strong>
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {NAME_STYLE_OPTIONS.map((styleOpt) => {
                              const locked = Boolean(styleOpt.adminOnly && !isRoleAdmin);
                              const selected = editNameStyle === styleOpt.id;
                              return (
                                <button
                                  key={styleOpt.id}
                                  type="button"
                                  disabled={locked}
                                  onClick={() => setEditNameStyle(styleOpt.id)}
                                  data-testid={`name-style-${styleOpt.id}`}
                                  title={locked ? 'Admin exclusive style' : styleOpt.label}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                                    selected
                                      ? 'border-amber-500 bg-amber-50 text-slate-900'
                                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                                  } ${locked ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'}`}
                                >
                                  <span className={`w-2.5 h-2.5 rounded-full ${styleOpt.swatchClass}`} />
                                  {styleOpt.label}
                                  {locked ? ' (Admin)' : ''}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-xs font-semibold text-slate-600">
                            Select Arena Emblem
                          </span>
                          <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
                            {AVATAR_OPTIONS.map((opt) => {
                              const locked = Boolean(opt.adminOnly && !isRoleAdmin);
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  disabled={locked}
                                  onClick={() => setEditAvatar(opt.id)}
                                  data-testid={`avatar-opt-${opt.id}`}
                                  title={locked ? `${opt.label} — Admin Exclusive` : opt.label}
                                  className={`flex flex-col items-center gap-1 p-2 rounded-xl border-2 transition-colors ${
                                    editAvatar === opt.id
                                      ? 'border-amber-500 bg-amber-50'
                                      : 'border-slate-200 bg-white hover:border-slate-300'
                                  } ${locked ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'}`}
                                >
                                  <AvatarEmblem avatarId={opt.id} size="sm" />
                                  <span className="text-[10px] font-semibold text-slate-700 truncate max-w-full">
                                    {locked ? 'Admin' : opt.label.split(' ')[0]}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={saving}
                            data-testid="profile-save-btn"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm cursor-pointer"
                          >
                            <Check className="w-4 h-4" aria-hidden="true" />
                            {saving ? 'Saving...' : 'Save Profile'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  {/* Compact Active Charm & Active Final KO Strip */}
                  <div className="rounded-xl bg-amber-50/70 border border-amber-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Sparkles className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                        <span className="font-bold text-slate-800 shrink-0">Charm:</span>
                        {!charmsEnabled ? (
                          <span className="text-slate-500">Paused by Admin</span>
                        ) : equippedCharm ? (
                          <span className="text-slate-900 truncate">
                            <strong>{equippedCharm.name}</strong>{' '}
                            <span className="font-mono text-amber-800">({equippedCharm.shortPerk})</span>
                          </span>
                        ) : (
                          <span className="text-slate-600">None</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Flame className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
                        <span className="font-bold text-slate-800 shrink-0">Final KO:</span>
                        {equippedFinalKo ? (
                          <span className="text-slate-900 truncate">
                            <strong>{equippedFinalKo.name}</strong>
                          </span>
                        ) : (
                          <span className="text-slate-600">Default</span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('badges')}
                      className="font-bold text-amber-800 hover:text-amber-600 shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      Equip Charms &amp; KOs →
                    </button>
                  </div>

                  {/* Primary K/D, Win Rate, MMR, Clash Rate Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono tabular-nums">
                    <div className="rounded-xl bg-slate-900 text-white p-4 space-y-1">
                      <div className="text-[11px] text-amber-400 font-bold uppercase tracking-wider">
                        K/D Ratio
                      </div>
                      <div className="text-3xl font-extrabold" data-testid="profile-kd-value">
                        {kdText}
                      </div>
                      <div className="text-xs text-slate-300">
                        {profile.kills} KOs / {profile.deaths} Deaths
                      </div>
                    </div>

                    <div className="rounded-xl bg-white border-2 border-slate-200 p-4 space-y-1">
                      <div className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">
                        Match Win Rate
                      </div>
                      <div className="text-3xl font-extrabold text-emerald-600">{winRate}%</div>
                      <div className="text-xs text-slate-600">
                        {profile.matchesWon}W – {profile.matchesLost}L ({profile.matchesPlayed} Total)
                      </div>
                    </div>

                    <div className={`rounded-xl border-2 p-4 space-y-1 ${rank.bgClass} ${rank.borderClass}`}>
                      <div className={`text-[11px] font-bold uppercase tracking-wider ${rank.textClass}`}>
                        Arena MMR
                      </div>
                      <div className="text-3xl font-extrabold text-slate-900">{profile.rating}</div>
                      <div className={`text-xs font-bold ${rank.textClass}`}>{rank.name}</div>
                    </div>

                    <div className="rounded-xl bg-white border-2 border-slate-200 p-4 space-y-1">
                      <div className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">
                        Clash Win %
                      </div>
                      <div className="text-3xl font-extrabold text-slate-900">{clashRate}%</div>
                      <div className="text-xs text-slate-600">
                        {profile.clashesWon} Won · {profile.clashesParried} Parried
                      </div>
                    </div>
                  </div>

                  {/* Secondary Rich Combat Telemetry */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between">
                      <div>
                        <div className="text-slate-500">Total DMG Dealt</div>
                        <div className="text-lg font-extrabold text-rose-600 mt-0.5">
                          {profile.totalDamageDealt}
                        </div>
                      </div>
                      <Sword className="w-5 h-5 text-rose-500" aria-hidden="true" />
                    </div>

                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between">
                      <div>
                        <div className="text-slate-500">Clashes Parried</div>
                        <div className="text-lg font-extrabold text-amber-600 mt-0.5">
                          {profile.clashesParried}
                        </div>
                      </div>
                      <Sparkles className="w-5 h-5 text-amber-500" aria-hidden="true" />
                    </div>

                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between">
                      <div>
                        <div className="text-slate-500">Total HP Healed</div>
                        <div className="text-lg font-extrabold text-emerald-600 mt-0.5">
                          {profile.totalHealed}
                        </div>
                      </div>
                      <Award className="w-5 h-5 text-emerald-500" aria-hidden="true" />
                    </div>

                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between">
                      <div>
                        <div className="text-slate-500">Biggest Single Roll</div>
                        <div className="text-lg font-extrabold text-slate-900 mt-0.5">
                          {profile.biggestRoll}
                        </div>
                      </div>
                      <Crown className="w-5 h-5 text-amber-500" aria-hidden="true" />
                    </div>

                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between">
                      <div>
                        <div className="text-slate-500">Win Streak (Now / Best)</div>
                        <div className="text-lg font-extrabold text-orange-600 mt-0.5">
                          {profile.currentWinStreak} / {profile.bestWinStreak}
                        </div>
                      </div>
                      <Flame className="w-5 h-5 text-orange-500" aria-hidden="true" />
                    </div>

                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between">
                      <div>
                        <div className="text-slate-500">Coin Toss · Signature</div>
                        <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                          {tossRate}% ({profile.coinTossWins}/{profile.coinTossTotal}) · {favSpec.code}
                        </div>
                      </div>
                      <Coins className="w-5 h-5 text-amber-600" aria-hidden="true" />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: MATCH HISTORY */}
              {tab === 'history' && profile && (
                <div className="space-y-3 animate-panel-enter">
                  {recentMatches.length === 0 ? (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-8 text-center text-sm text-slate-600">
                      No completed matches recorded yet. Finish any duel against AI, Local, or Online to log your K/D history here!
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
                      {recentMatches.map((m) => (
                        <div
                          key={m.matchId}
                          className="p-3.5 bg-white flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`px-2.5 py-1 rounded-md font-extrabold ${
                                m.won
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}
                            >
                              {m.won ? 'WIN' : 'LOSS'}
                            </span>
                            <div className="min-w-0">
                              <div className="font-sans font-bold text-sm text-slate-900 truncate">
                                vs {m.opponentName}{' '}
                                <span className="text-xs font-mono uppercase text-slate-400">
                                  ({m.mode})
                                </span>
                              </div>
                              <div className="text-slate-500">
                                {m.kills} KOs / {m.deaths} Deaths · {m.damageDealt} DMG · Top Roll {m.biggestRoll}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div
                              className={`font-extrabold ${
                                m.ratingDelta >= 0 ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {m.ratingDelta >= 0 ? `+${m.ratingDelta}` : m.ratingDelta} MMR
                            </div>
                            <div className="text-slate-500">Rating: {m.ratingAfter}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: CHARMS, BADGES & CAREER MILESTONES */}
              {tab === 'badges' && profile && (
                <div className="space-y-5 animate-panel-enter">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        Profile Charms ({profile.unlockedCharms?.length ?? 0}/{CHARM_CATALOG.length})
                      </h3>
                      <span className="text-[11px] text-slate-500">
                        {charmsEnabled
                          ? 'Equip 1 charm for active match & shop perks'
                          : 'Charms temporarily paused by Admin'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {CHARM_CATALOG.map((charm) => {
                        const unlocked = isRoleAdmin || (profile.unlockedCharms ?? []).includes(charm.id);
                        const equipped = charmsEnabled && profile.equippedCharmId === charm.id;
                        return (
                          <div
                            key={charm.id}
                            data-testid={`charm-card-${charm.id}`}
                            className={`rounded-xl border-2 p-3.5 flex items-center justify-between gap-3 transition-colors ${
                              equipped
                                ? 'bg-amber-50/90 border-amber-500'
                                : unlocked
                                ? 'bg-white border-emerald-300'
                                : 'bg-slate-50 border-slate-200 opacity-65'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-display text-sm font-bold text-slate-900">
                                  {charm.name}
                                </span>
                                <span className="text-[11px] font-mono font-bold text-amber-700">
                                  {charm.shortPerk}
                                </span>
                              </div>
                              <div className="text-xs text-slate-600 mt-0.5">{charm.description}</div>
                              {!unlocked && (
                                <div className="text-[11px] font-mono text-slate-500 mt-1">
                                  Unlock: {charm.unlockHint}
                                </div>
                              )}
                            </div>
                            {unlocked && onSelectCharm && (
                              <button
                                type="button"
                                disabled={charmBusy || !charmsEnabled}
                                data-testid={`equip-charm-${charm.id}`}
                                onClick={() => void handleToggleCharm(charm.id)}
                                className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                                  equipped
                                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                                    : 'bg-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-300'
                                }`}
                              >
                                {equipped ? 'Equipped' : 'Equip'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* FINAL KO FINISHES (17 Milestone Animations with Try, Milestone Progress & Equip) */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        Final KO Finishes ({isRoleAdmin ? FINAL_KO_CATALOG.length : (profile.unlockedFinalKos?.length ?? 0)}/{FINAL_KO_CATALOG.length})
                      </h3>
                      <span className="text-[11px] text-slate-500">
                        Complete milestones to unlock · Try any finisher
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {FINAL_KO_CATALOG.map((ko) => {
                        const unlocked = isRoleAdmin || (profile.unlockedFinalKos ?? []).includes(ko.id);
                        const equipped = profile.equippedFinalKoId === ko.id;
                        const progress = getFinalKoMilestoneProgress(ko, profile);
                        return (
                          <div
                            key={ko.id}
                            data-testid={`final-ko-card-${ko.id}`}
                            className={`rounded-xl border-2 p-3.5 flex flex-col justify-between gap-2.5 transition-colors ${
                              equipped
                                ? 'bg-amber-50/90 border-amber-500'
                                : unlocked
                                ? 'bg-white border-emerald-300'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: ko.accentColor }}
                                />
                                <span className="font-display text-sm font-bold text-slate-900">
                                  {ko.name}
                                </span>
                                <span className="text-[11px] font-mono font-semibold text-slate-500">
                                  · {ko.subtitle}
                                </span>
                              </div>
                              <div className="text-xs text-slate-600 mt-1 leading-relaxed">
                                {ko.description}
                              </div>
                              {!unlocked ? (
                                <div className="mt-2 space-y-1">
                                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-600">
                                    <span className="min-w-0 leading-snug">Milestone: {ko.unlockHint}</span>
                                    <span className="tabular-nums font-bold text-slate-700 whitespace-nowrap shrink-0">
                                      {progress.current}/{progress.target} {progress.unitLabel}
                                    </span>
                                  </div>
                                  <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                                    <div
                                      className="h-full bg-amber-500 transition-all"
                                      style={{ width: `${progress.pct}%` }}
                                    />
                                  </div>
                                </div>
                              ) : (
                                <div className="mt-1.5 text-[11px] font-mono text-emerald-700">
                                  Milestone Completed · {ko.unlockHint}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                data-testid={`try-final-ko-${ko.id}`}
                                onClick={() => setPreviewKoId(ko.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold text-slate-800 cursor-pointer"
                              >
                                <Play className="w-3 h-3" aria-hidden="true" />
                                Try
                              </button>
                              {unlocked && onSelectFinalKo && (
                                <button
                                  type="button"
                                  disabled={koBusy}
                                  data-testid={`equip-final-ko-${ko.id}`}
                                  onClick={() => void handleToggleFinalKo(ko.id)}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                                    equipped
                                      ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                                      : 'bg-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-300'
                                  }`}
                                >
                                  {equipped ? 'Equipped' : 'Equip'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Active Career Milestones
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {milestones.map((ms) => (
                        <div
                          key={ms.id}
                          className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                            <span>{ms.title}</span>
                            <span className="font-mono text-amber-700 tabular-nums">{ms.pct}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className={`h-full transition-all ${
                                ms.completed ? 'bg-emerald-500' : 'bg-amber-500'
                              }`}
                              style={{ width: `${ms.pct}%` }}
                            />
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {ms.current} / {ms.target} {ms.unitLabel}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Achievement Badges ({profile.unlockedBadges.length}/{CAREER_BADGES.length})
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {CAREER_BADGES.map((badge) => {
                        const unlocked = profile.unlockedBadges.includes(badge.id);
                        return (
                          <div
                            key={badge.id}
                            className={`rounded-xl border-2 p-3.5 flex items-start gap-3 ${
                              unlocked
                                ? 'bg-amber-50/70 border-amber-400'
                                : 'bg-slate-50 border-slate-200 opacity-65'
                            }`}
                          >
                            <div
                              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                                unlocked ? 'bg-amber-500 text-slate-950' : 'bg-slate-200 text-slate-500'
                              }`}
                            >
                              {unlocked ? (
                                <Check className="w-5 h-5" aria-hidden="true" />
                              ) : (
                                <Award className="w-4 h-4" aria-hidden="true" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-display text-sm font-bold text-slate-900">
                                {badge.name}
                              </div>
                              <div className="text-xs text-slate-600 mt-0.5">{badge.description}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: ARENA LEADERBOARD */}
              {tab === 'leaderboard' && (
                <div className="space-y-3 animate-panel-enter">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Top Duelists ranked by MMR Rating &amp; Career K/D Ratio</span>
                    <button
                      type="button"
                      onClick={() => void onRefreshLeaderboard()}
                      className="font-bold text-amber-700 hover:text-amber-600 cursor-pointer"
                    >
                      Refresh Rankings
                    </button>
                  </div>

                  <div className="rounded-xl border border-slate-200 overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-mono uppercase text-slate-500">
                          <th className="py-2.5 px-3">#</th>
                          <th className="py-2.5 px-3">Duelist</th>
                          <th className="py-2.5 px-3 text-right">MMR</th>
                          <th className="py-2.5 px-3 text-right">K/D</th>
                          <th className="py-2.5 px-3 text-right">KOs</th>
                          <th className="py-2.5 px-3 text-right">Win %</th>
                          {(onSendFriendRequest || onChallengeFriend) && (
                            <th className="py-2.5 px-3 text-right">Friend</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                        {leaderboard.map((row, idx) => {
                          const isMe = profile?.uid === row.uid;
                          const isTop = idx === 0;
                          const rowRank = getArenaRankFromRating(row.rating);
                          const rowRole = getRoleSpec(row.role);
                          const rowStyle = getNameStyleSpec(row.nameStyle);
                          const rowWin = computeWinRate(row.matchesWon, row.matchesPlayed);
                          const rowCharm = getCharmSpec(row.equippedCharmId);
                          const canSocial =
                            Boolean(profile && isValidFriendUid(profile.uid)) &&
                            isValidFriendUid(row.uid) &&
                            !isMe;
                          const rel =
                            canSocial && profile
                              ? getRelationshipWithUser(profile.uid, row.uid, friendships)
                              : null;
                          return (
                            <tr
                              key={row.uid}
                              className={
                                isMe
                                  ? 'bg-amber-50/90 font-semibold'
                                  : isTop
                                  ? 'bg-amber-50/40'
                                  : 'bg-white'
                              }
                            >
                              <td className="py-2.5 px-3 font-extrabold text-slate-500">
                                <span className="inline-flex items-center gap-1">
                                  {isTop && <Crown className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />}
                                  {idx + 1}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-sans">
                                <div className="flex items-center gap-2.5">
                                  <AvatarEmblem avatarId={row.avatarId} size="xs" />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap font-bold truncate">
                                      <span className={rowStyle.lightClass}>{row.displayName}</span>
                                      {rowRole.id !== 'player' && (
                                        <span
                                          title={rowRole.powerSummary}
                                          className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold ${rowRole.badgeLightClass}`}
                                        >
                                          {rowRole.shortTag}
                                        </span>
                                      )}
                                      {isMe && (
                                        <span className="text-xs font-mono text-amber-700">(You)</span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {rowRank.name} · {row.titleTag}
                                      {rowCharm ? ` · ${rowCharm.name}` : ''}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-extrabold text-slate-900">
                                {row.rating}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                                {formatKdRatio(row.kills, row.deaths)}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-700">{row.kills}</td>
                              <td className="py-2.5 px-3 text-right text-slate-700">{rowWin}%</td>
                              {(onSendFriendRequest || onChallengeFriend) && (
                                <td className="py-2.5 px-3 text-right font-sans">
                                  {!canSocial || !rel ? (
                                    <span className="text-[11px] text-slate-400">—</span>
                                  ) : rel.status === 'friends' && onChallengeFriend ? (
                                    <button
                                      type="button"
                                      disabled={socialBusyUid === row.uid}
                                      onClick={() => {
                                        setSocialBusyUid(row.uid);
                                        setFeedback('');
                                        setFeedbackIsError(false);
                                        void onChallengeFriend({
                                          uid: row.uid,
                                          displayName: row.displayName,
                                          avatarId: row.avatarId,
                                        })
                                          .catch((err) => {
                                            setFeedbackIsError(true);
                                            setFeedback(
                                              err instanceof Error ? err.message : 'Unable to send 1v1 challenge.',
                                            );
                                          })
                                          .finally(() => setSocialBusyUid(null));
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] cursor-pointer whitespace-nowrap"
                                    >
                                      <Sword className="w-3 h-3" aria-hidden="true" />
                                      1v1
                                    </button>
                                  ) : rel.status === 'outgoing_pending' ? (
                                    <span className="text-[11px] font-mono font-bold text-amber-700">
                                      Sent
                                    </span>
                                  ) : rel.status === 'incoming_pending' ? (
                                    <span className="text-[11px] font-mono font-bold text-emerald-700">
                                      Pending
                                    </span>
                                  ) : onSendFriendRequest ? (
                                    <button
                                      type="button"
                                      disabled={socialBusyUid === row.uid}
                                      onClick={() => {
                                        setSocialBusyUid(row.uid);
                                        setFeedback('');
                                        setFeedbackIsError(false);
                                        void onSendFriendRequest(row)
                                          .then(() => {
                                            setFeedback(`Friend request sent to ${row.displayName}!`);
                                          })
                                          .catch((err) => {
                                            setFeedbackIsError(true);
                                            setFeedback(
                                              err instanceof Error ? err.message : 'Unable to send request.',
                                            );
                                          })
                                          .finally(() => setSocialBusyUid(null));
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] cursor-pointer whitespace-nowrap"
                                    >
                                      <UserPlus className="w-3 h-3" aria-hidden="true" />
                                      Add
                                    </button>
                                  ) : null}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <FinalKoPreviewModal
        koId={previewKoId}
        playerName={profile?.displayName ?? 'Duelist'}
        unlocked={Boolean(
          previewKoId &&
            (isRoleAdmin || (profile?.unlockedFinalKos ?? []).includes(previewKoId)),
        )}
        equipped={Boolean(previewKoId && profile?.equippedFinalKoId === previewKoId)}
        busy={koBusy}
        onClose={() => setPreviewKoId(null)}
        onEquip={onSelectFinalKo ? handleToggleFinalKo : undefined}
      />
    </div>
  );
};
