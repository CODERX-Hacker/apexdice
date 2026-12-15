import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  KeyRound,
  LogIn,
  Mic,
  RefreshCcw,
  Search,
  Swords,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  buildFriendList,
  DuelChallengeRecord,
  filterDuelistSearchResults,
  formatChallengeCountdown,
  FriendshipRecord,
  getFriendshipPeer,
  isChallengeActionable,
  isValidFriendUid,
} from '../game/friends';
import { formatKdRatio, PlayerProfile } from '../game/profileStats';
import { MatchConfig } from '../game/types';
import { AvatarEmblem } from './AvatarEmblem';

type FriendsTab = 'friends' | 'requests' | 'find';

interface FriendsModalProps {
  open: boolean;
  initialTab?: FriendsTab;
  profile: PlayerProfile | null;
  friendships: FriendshipRecord[];
  friendProfiles: PlayerProfile[];
  incomingChallenges: DuelChallengeRecord[];
  outgoingChallenges: DuelChallengeRecord[];
  config: MatchConfig;
  authBusy: boolean;
  isBanned?: boolean;
  maintenanceMode?: boolean;
  isAdmin?: boolean;
  onClose: () => void;
  onQuickGuestSignIn: () => Promise<void>;
  onOpenGuestAuth: (mode?: 'register' | 'login') => void;
  onGoogleLogin: () => Promise<void>;
  onSearchDuelists: () => Promise<PlayerProfile[]>;
  onSendFriendRequest: (target: PlayerProfile) => Promise<void>;
  onAcceptFriendRequest: (record: FriendshipRecord) => Promise<void>;
  onDeclineFriendRequest: (record: FriendshipRecord) => Promise<void>;
  onRemoveFriendship: (record: FriendshipRecord) => Promise<void>;
  onChallengeFriend: (
    friend: { uid: string; displayName: string; avatarId: PlayerProfile['avatarId'] },
    voiceEnabled: boolean,
  ) => Promise<void>;
  onAcceptChallenge: (challenge: DuelChallengeRecord) => Promise<void>;
  onDeclineChallenge: (challenge: DuelChallengeRecord) => Promise<void>;
  onCancelChallenge: (challenge: DuelChallengeRecord) => Promise<void>;
  onOpenCustomSetup: () => void;
}

export const FriendsModal: React.FC<FriendsModalProps> = ({
  open,
  initialTab = 'friends',
  profile,
  friendships,
  friendProfiles,
  incomingChallenges,
  outgoingChallenges,
  config,
  authBusy,
  isBanned = false,
  maintenanceMode = false,
  isAdmin = false,
  onClose,
  onQuickGuestSignIn,
  onOpenGuestAuth,
  onGoogleLogin,
  onSearchDuelists,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onDeclineFriendRequest,
  onRemoveFriendship,
  onChallengeFriend,
  onAcceptChallenge,
  onDeclineChallenge,
  onCancelChallenge,
  onOpenCustomSetup,
}) => {
  const [tab, setTab] = useState<FriendsTab>(initialTab);
  const [searchText, setSearchText] = useState('');
  const [directoryProfiles, setDirectoryProfiles] = useState<PlayerProfile[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [voiceOnChallenge, setVoiceOnChallenge] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackIsError, setFeedbackIsError] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const isCloudAccount = Boolean(profile && isValidFriendUid(profile.uid));
  const blockedByMaintenance = maintenanceMode && !isAdmin;
  const blockedFromOnline = isBanned || blockedByMaintenance;

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setFeedback('');
      setFeedbackIsError(false);
      setNowMs(Date.now());
    }
  }, [initialTab, open]);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [open]);

  const loadDirectory = async () => {
    setLoadingDirectory(true);
    try {
      const list = await onSearchDuelists();
      setDirectoryProfiles(list);
    } catch (err) {
      setFeedbackIsError(true);
      setFeedback(err instanceof Error ? err.message : 'Unable to load public duelists.');
    } finally {
      setLoadingDirectory(false);
    }
  };

  useEffect(() => {
    if (open && isCloudAccount && tab === 'find') {
      void loadDirectory();
    }
  }, [open, isCloudAccount, tab]);

  const myUid = profile?.uid ?? '';

  const friendsList = useMemo(
    () => (isCloudAccount ? buildFriendList(myUid, friendships, friendProfiles, nowMs) : []),
    [friendProfiles, friendships, isCloudAccount, myUid, nowMs],
  );

  const incomingRequests = useMemo(
    () =>
      friendships.filter((f) => f.status === 'pending' && f.recipientUid === myUid),
    [friendships, myUid],
  );

  const outgoingRequests = useMemo(
    () =>
      friendships.filter((f) => f.status === 'pending' && f.requesterUid === myUid),
    [friendships, myUid],
  );

  const actionableIncomingChallenges = useMemo(
    () => incomingChallenges.filter((c) => isChallengeActionable(c, nowMs)),
    [incomingChallenges, nowMs],
  );

  const activeOutgoingChallenges = useMemo(
    () => outgoingChallenges.filter((c) => isChallengeActionable(c, nowMs)),
    [outgoingChallenges, nowMs],
  );

  const searchResults = useMemo(
    () =>
      isCloudAccount
        ? filterDuelistSearchResults(directoryProfiles, myUid, searchText, friendships, nowMs)
        : [],
    [directoryProfiles, friendships, isCloudAccount, myUid, nowMs, searchText],
  );

  if (!open) return null;

  const runAction = async (key: string, fn: () => Promise<void>, successMessage?: string) => {
    setBusyKey(key);
    setFeedback('');
    setFeedbackIsError(false);
    try {
      await fn();
      if (successMessage) {
        setFeedback(successMessage);
      }
    } catch (err) {
      setFeedbackIsError(true);
      setFeedback(err instanceof Error ? err.message : 'Action failed. Please try again.');
    } finally {
      setBusyKey(null);
    }
  };

  const pendingBadgeCount = incomingRequests.length + actionableIncomingChallenges.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Friends and 1v1 Duel Challenges"
      data-testid="friends-modal"
      className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-2xl max-h-[90vh] rounded-2xl bg-white border-2 border-slate-300 shadow-2xl flex flex-col overflow-hidden text-slate-900 animate-modal-pop">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-center gap-2.5 min-w-0">
            <Users className="w-5 h-5 text-amber-600 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 truncate">
                Friends &amp; 1v1 Challenges
              </h2>
              <p className="text-xs text-slate-500 font-mono truncate">
                {isCloudAccount
                  ? `${profile?.displayName} · ${friendsList.length} Friend${friendsList.length === 1 ? '' : 's'}`
                  : 'Connect with a Cloud Guest or Google account'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close friends modal"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {!isCloudAccount ? (
            <div className="rounded-xl bg-slate-50 border-2 border-slate-200 p-6 text-center space-y-4 max-w-md mx-auto">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 border border-amber-300 mx-auto flex items-center justify-center">
                <UserPlus className="w-6 h-6 text-amber-600" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-extrabold text-slate-900">
                  Sign In to Add Friends &amp; Duel 1v1
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Create a persistent <strong>Guest Username &amp; Password</strong>, start a{' '}
                  <strong>Quick Guest</strong>, or sign in with <strong>Google</strong> so friends can
                  find you and send real-time 1v1 challenges.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  disabled={authBusy}
                  data-testid="friends-guest-auth-btn"
                  onClick={() => onOpenGuestAuth('register')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                  Guest User &amp; Pass
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  data-testid="friends-quick-guest-btn"
                  onClick={() => void onQuickGuestSignIn()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-900 font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Quick Guest
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  data-testid="friends-google-signin-btn"
                  onClick={() => void onGoogleLogin()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  Google
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Live Incoming 1v1 Challenges */}
              {actionableIncomingChallenges.length > 0 && (
                <div className="space-y-2" data-testid="friends-incoming-challenges">
                  {actionableIncomingChallenges.map((ch) => (
                    <div
                      key={ch.challengeId}
                      className="rounded-xl bg-amber-50 border-2 border-amber-400 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarEmblem avatarId={ch.fromAvatarId} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-slate-900 truncate">
                            {ch.fromName} challenges you 1v1!
                          </div>
                          <div className="text-xs font-mono text-slate-600">
                            {ch.rulesetSummary} · Code {ch.roomCode} ·{' '}
                            {formatChallengeCountdown(ch.expiresAtMs, nowMs)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyKey !== null || blockedFromOnline}
                          data-testid={`accept-challenge-${ch.challengeId}`}
                          onClick={() =>
                            void runAction(`accept-ch-${ch.challengeId}`, () => onAcceptChallenge(ch))
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-200 text-white font-bold text-xs transition-colors cursor-pointer"
                        >
                          <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                          Accept 1v1
                        </button>
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() =>
                            void runAction(`decline-ch-${ch.challengeId}`, () => onDeclineChallenge(ch))
                          }
                          className="px-3 py-2 rounded-lg bg-white hover:bg-rose-50 border border-slate-300 text-slate-700 hover:text-rose-700 font-semibold text-xs transition-colors cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Navigation Tabs */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  data-testid="friends-tab-friends"
                  onClick={() => {
                    setTab('friends');
                    setFeedback('');
                  }}
                  className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer truncate ${
                    tab === 'friends'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Friends ({friendsList.length})
                </button>
                <button
                  type="button"
                  data-testid="friends-tab-requests"
                  onClick={() => {
                    setTab('requests');
                    setFeedback('');
                  }}
                  className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer truncate ${
                    tab === 'requests'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Requests {pendingBadgeCount > 0 ? `(${pendingBadgeCount})` : ''}
                </button>
                <button
                  type="button"
                  data-testid="friends-tab-find"
                  onClick={() => {
                    setTab('find');
                    setFeedback('');
                  }}
                  className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer truncate ${
                    tab === 'find'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Find Players
                </button>
              </div>

              {feedback && (
                <div
                  role={feedbackIsError ? 'alert' : 'status'}
                  data-testid="friends-feedback"
                  className={`rounded-lg border px-3.5 py-2 text-xs font-semibold ${
                    feedbackIsError
                      ? 'bg-rose-50 border-rose-300 text-rose-800'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  }`}
                >
                  {feedback}
                </div>
              )}

              {/* TAB 1: FRIENDS LIST */}
              {tab === 'friends' && (
                <div className="space-y-3.5">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="font-mono text-slate-700">
                      1v1 Rules: First to {config.targetWins} KOs · {config.maxHealth} HP ·{' '}
                      {config.startingCredits} CR
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer font-medium">
                        <input
                          type="checkbox"
                          checked={voiceOnChallenge}
                          onChange={(e) => setVoiceOnChallenge(e.target.checked)}
                          className="w-3.5 h-3.5 accent-emerald-600 rounded cursor-pointer"
                        />
                        <Mic className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        Voice Chat
                      </label>
                      <button
                        type="button"
                        onClick={onOpenCustomSetup}
                        className="text-amber-700 hover:text-amber-600 font-bold cursor-pointer"
                      >
                        Customize
                      </button>
                    </div>
                  </div>

                  {friendsList.length === 0 ? (
                    <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-7 text-center space-y-3">
                      <p className="text-sm font-semibold text-slate-700">
                        You have not added any friends yet.
                      </p>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        Search for duelists in Find Players or click Add Friend next to anyone on
                        the Arena Leaderboard to challenge them 1v1!
                      </p>
                      <button
                        type="button"
                        onClick={() => setTab('find')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5" aria-hidden="true" />
                        Find Players
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {friendsList.map((friend) => {
                        const relRecord = friendships.find((f) => f.pairId === friend.pairId);
                        const pendingToFriend = activeOutgoingChallenges.find(
                          (c) => c.toUid === friend.uid,
                        );
                        const dotColor =
                          friend.presence.state === 'online'
                            ? 'bg-emerald-500'
                            : friend.presence.state === 'in_match'
                            ? 'bg-amber-500'
                            : friend.presence.state === 'away'
                            ? 'bg-sky-400'
                            : 'bg-slate-300';
                        return (
                          <div
                            key={friend.uid}
                            data-testid={`friend-row-${friend.uid}`}
                            className="p-3 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <AvatarEmblem avatarId={friend.avatarId} size="sm" />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="font-bold text-sm text-slate-900 truncate max-w-full">
                                    {friend.displayName}
                                  </span>
                                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500">
                                    <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                                    {friend.presence.label}
                                  </span>
                                </div>
                                <div className="text-xs font-mono text-slate-500 tabular-nums truncate">
                                  {friend.profile
                                    ? `${friend.profile.rating} MMR · ${formatKdRatio(
                                        friend.profile.kills,
                                        friend.profile.deaths,
                                      )} K/D · ${friend.profile.matchesWon}W`
                                    : 'Arena Duelist'}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-end gap-1.5 shrink-0">
                              {pendingToFriend ? (
                                <button
                                  type="button"
                                  disabled={busyKey !== null}
                                  onClick={() =>
                                    void runAction(
                                      `cancel-ch-${pendingToFriend.challengeId}`,
                                      () => onCancelChallenge(pendingToFriend),
                                      `Cancelled 1v1 challenge to ${friend.displayName}.`,
                                    )
                                  }
                                  className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-rose-50 border border-slate-300 text-slate-700 hover:text-rose-700 font-bold text-xs transition-colors cursor-pointer"
                                >
                                  Cancel ({pendingToFriend.roomCode})
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busyKey !== null || blockedFromOnline}
                                  data-testid={`challenge-friend-${friend.uid}`}
                                  onClick={() =>
                                    void runAction(`challenge-${friend.uid}`, () =>
                                      onChallengeFriend(
                                        {
                                          uid: friend.uid,
                                          displayName: friend.displayName,
                                          avatarId: friend.avatarId,
                                        },
                                        voiceOnChallenge,
                                      ),
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-200 disabled:text-slate-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                                  {busyKey === `challenge-${friend.uid}` ? 'Sending...' : 'Challenge 1v1'}
                                </button>
                              )}

                              {relRecord && (
                                <button
                                  type="button"
                                  disabled={busyKey !== null}
                                  aria-label={`Remove ${friend.displayName} from friends`}
                                  title="Remove Friend"
                                  onClick={() =>
                                    void runAction(
                                      `remove-${friend.uid}`,
                                      () => onRemoveFriendship(relRecord),
                                      `Removed ${friend.displayName} from friends.`,
                                    )
                                  }
                                  className="p-2 rounded-lg bg-slate-50 hover:bg-rose-50 border border-slate-200 text-slate-500 hover:text-rose-600 transition-colors cursor-pointer"
                                >
                                  <UserMinus className="w-4 h-4" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: REQUESTS (FRIEND REQUESTS + PENDING CHALLENGES) */}
              {tab === 'requests' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Incoming Friend Requests ({incomingRequests.length})
                    </h3>
                    {incomingRequests.length === 0 ? (
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-500">
                        No incoming friend requests right now.
                      </div>
                    ) : (
                      incomingRequests.map((req) => {
                        const peer = getFriendshipPeer(req, myUid);
                        return (
                          <div
                            key={req.pairId}
                            data-testid={`incoming-friend-req-${peer.uid}`}
                            className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-300 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <AvatarEmblem avatarId={peer.avatarId} size="sm" />
                              <div className="min-w-0 flex-1">
                                <div className="font-bold text-sm text-slate-900 truncate">
                                  {peer.displayName}
                                </div>
                                <div className="text-xs text-slate-600">
                                  Wants to add you as an Arena friend
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center justify-end gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                data-testid={`accept-friend-req-${peer.uid}`}
                                onClick={() =>
                                  void runAction(
                                    `accept-req-${req.pairId}`,
                                    () => onAcceptFriendRequest(req),
                                    `You and ${peer.displayName} are now friends!`,
                                  )
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                Accept
                              </button>
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  void runAction(
                                    `decline-req-${req.pairId}`,
                                    () => onDeclineFriendRequest(req),
                                    `Declined request from ${peer.displayName}.`,
                                  )
                                }
                                className="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-300 text-slate-700 hover:text-rose-700 font-semibold text-xs transition-colors cursor-pointer"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Sent Friend Requests ({outgoingRequests.length})
                    </h3>
                    {outgoingRequests.length === 0 ? (
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-500">
                        No outgoing pending requests.
                      </div>
                    ) : (
                      outgoingRequests.map((req) => {
                        const peer = getFriendshipPeer(req, myUid);
                        return (
                          <div
                            key={req.pairId}
                            className="p-3 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <AvatarEmblem avatarId={peer.avatarId} size="sm" />
                              <div className="min-w-0 flex-1">
                                <div className="font-bold text-sm text-slate-900 truncate">
                                  {peer.displayName}
                                </div>
                                <div className="text-xs font-mono text-slate-500">
                                  Request pending...
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busyKey !== null}
                              onClick={() =>
                                void runAction(
                                  `cancel-req-${req.pairId}`,
                                  () => onRemoveFriendship(req),
                                  `Cancelled request to ${peer.displayName}.`,
                                )
                              }
                              className="self-end sm:self-auto shrink-0 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 border border-slate-300 text-xs font-semibold text-slate-700 hover:text-rose-700 transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: FIND PLAYERS */}
              {tab === 'find' && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search
                        className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        data-testid="friends-search-input"
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        placeholder="Search player gamertag or title..."
                        aria-label="Search player gamertag or title"
                        className="w-full pl-9 pr-3.5 py-2 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={loadingDirectory}
                      onClick={() => void loadDirectory()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold text-slate-800 cursor-pointer shrink-0"
                    >
                      <RefreshCcw className={`w-3.5 h-3.5 ${loadingDirectory ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                  </div>

                  <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                    {loadingDirectory ? (
                      <div className="py-8 text-center text-xs text-slate-500">
                        Loading public duelists...
                      </div>
                    ) : searchResults.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200 p-4">
                        No matching duelists found. Try clearing your search or ask your friend to
                        sign in with Quick Guest / Guest Login / Google.
                      </div>
                    ) : (
                      searchResults.map(({ profile: target, relationship, friendship, presence }) => (
                        <div
                          key={target.uid}
                          data-testid={`search-duelist-${target.uid}`}
                          className="p-3 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <AvatarEmblem avatarId={target.avatarId} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className="font-bold text-sm text-slate-900 truncate max-w-full">
                                  {target.displayName}
                                </span>
                                <span className="text-[11px] font-mono text-slate-500">
                                  {presence.label}
                                </span>
                              </div>
                              <div className="text-xs font-mono text-slate-500 tabular-nums truncate">
                                {target.rating} MMR ·{' '}
                                {formatKdRatio(target.kills, target.deaths)} K/D · {target.titleTag}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-end shrink-0">
                            {relationship === 'friends' ? (
                              <button
                                type="button"
                                disabled={busyKey !== null || blockedFromOnline}
                                onClick={() =>
                                  void runAction(`ch-${target.uid}`, () =>
                                    onChallengeFriend(
                                      {
                                        uid: target.uid,
                                        displayName: target.displayName,
                                        avatarId: target.avatarId,
                                      },
                                      voiceOnChallenge,
                                    ),
                                  )
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
                              >
                                <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                                Challenge 1v1
                              </button>
                            ) : relationship === 'outgoing_pending' ? (
                              <span className="inline-block px-3 py-1.5 text-xs font-mono font-bold text-amber-700">
                                Request Sent
                              </span>
                            ) : relationship === 'incoming_pending' && friendship ? (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  void runAction(
                                    `acc-${friendship.pairId}`,
                                    () => onAcceptFriendRequest(friendship),
                                    `Added ${target.displayName} as a friend!`,
                                  )
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                Accept Request
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                data-testid={`add-friend-${target.uid}`}
                                onClick={() =>
                                  void runAction(
                                    `add-${target.uid}`,
                                    () => onSendFriendRequest(target),
                                    `Friend request sent to ${target.displayName}!`,
                                  )
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-colors cursor-pointer"
                              >
                                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                                {busyKey === `add-${target.uid}` ? 'Sending...' : 'Add Friend'}
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
