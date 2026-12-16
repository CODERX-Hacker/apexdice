/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Award,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  History,
  Home,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  UserCheck,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { auth } from './firebase';
import { createLogoTapState, registerLogoTap } from './game/adminGate';
import {
  adminBuildInstantFinisherState,
  applyOfflineAdminCombatCheats,
  buildForcedDiceRng,
  DEFAULT_OFFLINE_ADMIN_CHEATS,
  OfflineAdminCheats,
} from './game/adminSandbox';
import { DEFAULT_MATCH_CONFIG, getRoundModifier } from './game/catalog';
import { GuestSessionState } from './game/guestAuth';
import {
  AppliedMatchResult,
  ArenaGlobalConfig,
  AvatarId,
  DEFAULT_ARENA_GLOBAL_CONFIG,
  FinalKoId,
  formatKdRatio,
  getCharmSpec,
  getFinalKoSpec,
  hasSupremeAdminAccess,
  MatchHistoryEntry,
  NameStyleId,
  PlayerProfile,
} from './game/profileStats';
import {
  fetchArenaGlobalConfig,
  fetchArenaLeaderboard,
  fetchRecentMatches,
  formatGoogleAuthError,
  getActiveGuestSession,
  getOrCreateLocalGuestProfile,
  isLocalGuestSessionActive,
  isRedirectInitiatedError,
  loadCloudGuestProfile,
  loadOrCreateCloudProfile,
  loginGuestWithPassword,
  recordMatchOutcomeToProfile,
  registerGuestWithPassword,
  resolveGoogleRedirectResult,
  signInAsGuest,
  signInWithGoogleAccount,
  signOutAccount,
  subscribeToArenaGlobalConfig,
  updateEquippedCharm,
  updateEquippedFinalKo,
  updateProfileIdentity,
  updateProfilePresence,
  upgradeGuestToGoogle,
} from './services/profileService';
import {
  claimTossReward,
  continueToNextClash,
  createInitialMatch,
  finishPlayerShop,
  lockPlayerReady,
  performShopRoll,
  performSingleShopSpin,
  purchaseOrUpgradeOffer,
  rerollShopOffers,
  resolveCoinToss,
  rollPlayerClashDice,
  selectPlayerAttack,
  shuffleActiveSkills,
  startNextRound,
  toggleActiveSkill,
  upgradeOwnedAttack,
} from './game/engine';
import { resolveFinalKoDirection, resolveFinalKoMoveId } from './game/finalKoRenderer';
import { chooseAiAttack, getCoachAdvice, runAiShopTurn } from './game/ai';
import {
  AiDifficulty,
  ClashOutcome,
  CoinSide,
  GameState,
  MatchConfig,
  ScreenMode,
  SeatId,
  TossReward,
} from './game/types';
import { cycleMicMode, MicMode } from './game/proximityAudio';
import {
  cancelWaitingRoom,
  commitOnlineLockReady,
  forfeitOnlineRoom,
  formatRoomServiceError,
  normalizeRoomCode,
  OnlineRoomData,
  pushRoomGameState,
  roomToGameState,
  subscribeToRoom,
} from './services/roomService';
import {
  ProximityVoiceController,
  VoiceTelemetrySnapshot,
} from './services/proximityVoiceService';
import { soundFx } from './utils/sound';
import {
  DuelChallengeRecord,
  FriendshipRecord,
  getFriendshipPeer,
  isChallengeActionable,
  isValidFriendUid,
} from './game/friends';
import {
  acceptDuelChallenge,
  cancelDuelChallenge,
  declineDuelChallenge,
  fetchFriendProfilesByUids,
  fetchSearchableDuelists,
  removeFriendship,
  respondToFriendRequest,
  sendDuelChallenge,
  sendFriendRequest,
  subscribeToFriendships,
  subscribeToIncomingChallenges,
  subscribeToOutgoingChallenges,
} from './services/friendsService';
import { TitleScreen } from './components/TitleScreen';
import { CoinToss3D } from './components/CoinToss3D';
import { ShopScreen } from './components/ShopScreen';
import { QuadrantBoard } from './components/PlayerQuadrant';
import { BattleBar } from './components/ShopAndDiceDock';
import { StickFigureClashCanvas } from './components/StickFigureClashCanvas';
import { GuidebookModal } from './components/GuidebookModal';
import { CustomMatchModal } from './components/CustomMatchModal';
import { OnlineRoomModal, WaitingLobbyBanner } from './components/OnlineRoomModal';
import { ProfileModal } from './components/ProfileModal';
import { FriendsModal } from './components/FriendsModal';
import { IncomingChallengeBanner } from './components/IncomingChallengeBanner';
import { AdminPanelModal } from './components/AdminPanelModal';
import { OfflineAdminSandboxModal } from './components/OfflineAdminSandboxModal';
import { GuestAuthModal } from './components/GuestAuthModal';
import { LoadingScreen } from './components/LoadingScreen';
import { VoiceAudioHud } from './components/VoiceAudioHud';
import { ErrorBoundary } from './components/ErrorBoundary';

function ApexDiceApp() {
  const [showIntroLoader, setShowIntroLoader] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') !== '1' && !params.get('room');
  });
  const [screen, setScreen] = useState<ScreenMode>('title');
  const [matchConfig, setMatchConfig] = useState<MatchConfig>(DEFAULT_MATCH_CONFIG);
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('tactician');
  const [gameState, setGameState] = useState<GameState>(() =>
    createInitialMatch(DEFAULT_MATCH_CONFIG, 'ai'),
  );

  // Modals & UI flags
  const [guideOpen, setGuideOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [onlineOpen, setOnlineOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [friendsTab, setFriendsTab] = useState<'friends' | 'requests' | 'find'>('friends');
  const [profileOpen, setProfileOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [offlineSandboxOpen, setOfflineSandboxOpen] = useState(false);
  const [offlineAdminCheats, setOfflineAdminCheats] = useState<OfflineAdminCheats>(
    DEFAULT_OFFLINE_ADMIN_CHEATS,
  );
  const [guestAuthOpen, setGuestAuthOpen] = useState(false);
  const [guestAuthMode, setGuestAuthMode] = useState<'register' | 'login'>('register');
  const [profileTab, setProfileTab] = useState<'overview' | 'leaderboard'>('overview');
  const [logOpen, setLogOpen] = useState(false);
  const [initialRoomCode, setInitialRoomCode] = useState('');
  const [muted, setMuted] = useState(false);

  // Micro-animation & Stick-Figure Clash Arena transition states
  const [isRollingShop, setIsRollingShop] = useState(false);
  const [activeClashOverlay, setActiveClashOverlay] = useState<{
    key: string;
    clash: ClashOutcome;
    isKoBlow: boolean;
    isMatchOver: boolean;
    immediateFinalKo?: boolean;
  } | null>(null);
  const [hitSeat, setHitSeat] = useState<SeatId | null>(null);

  // Firebase Auth, Guest Session, Career Profile, K/D, Global Config & Admin
  const [user, setUser] = useState<User | null>(null);
  const [guestSession, setGuestSession] = useState<GuestSessionState | null>(() =>
    getActiveGuestSession(),
  );
  const [authLoading, setAuthLoading] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [anonymousAuthNotice, setAnonymousAuthNotice] = useState(false);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [recentMatches, setRecentMatches] = useState<MatchHistoryEntry[]>([]);
  const [leaderboard, setLeaderboard] = useState<PlayerProfile[]>([]);
  const [lastMatchRecap, setLastMatchRecap] = useState<AppliedMatchResult | null>(null);
  const [globalConfig, setGlobalConfig] = useState<ArenaGlobalConfig>(DEFAULT_ARENA_GLOBAL_CONFIG);

  // Real-Time Online Room & Friends / 1v1 Challenge state
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [myOnlineSeat, setMyOnlineSeat] = useState<SeatId | null>(null);
  const [roomStatus, setRoomStatus] = useState<OnlineRoomData['status'] | null>(null);
  const [onlineNotice, setOnlineNotice] = useState('');
  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [friendProfiles, setFriendProfiles] = useState<PlayerProfile[]>([]);
  const [incomingChallenges, setIncomingChallenges] = useState<DuelChallengeRecord[]>([]);
  const [outgoingChallenges, setOutgoingChallenges] = useState<DuelChallengeRecord[]>([]);
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(null);
  const [challengedFriendName, setChallengedFriendName] = useState<string | null>(null);

  // Optional Room Voice Chat state (disabled by default until player opts in)
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [micMode, setMicMode] = useState<MicMode>('muted');
  const [pttPressed, setPttPressed] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [voiceSnap, setVoiceSnap] = useState<VoiceTelemetrySnapshot>({
    enabled: false,
    localSpeaking: false,
    remoteSpeaking: false,
    micPermission: 'idle',
    peerConnected: false,
    proximityZone: 'mid',
  });
  const voiceControllerRef = useRef<ProximityVoiceController | null>(null);

  const [isFinalKoCinemaActive, setIsFinalKoCinemaActive] = useState(false);
  const animTimerRef = useRef<number | null>(null);
  const headerLogoTapRef = useRef(createLogoTapState());
  const lastAnimatedClashKeyRef = useRef<string>('');
  const gameStateRef = useRef<GameState>(gameState);
  gameStateRef.current = gameState;
  const activeClashOverlayRef = useRef(activeClashOverlay);
  activeClashOverlayRef.current = activeClashOverlay;
  const matchSessionIdRef = useRef<string>(`m_${Date.now().toString(36)}`);
  const recordedMatchIdRef = useRef<string>('');

  const isSupremeAdmin = hasSupremeAdminAccess(user, profile);

  useEffect(() => {
    if (!isSupremeAdmin && offlineSandboxOpen) {
      setOfflineSandboxOpen(false);
    }
  }, [isSupremeAdmin, offlineSandboxOpen]);

  useEffect(() => {
    document.body.dataset.state = screen;
  }, [screen]);

  // Subscribe live to global arena config (branding, theme, banner, feature toggles, combat tuning)
  useEffect(() => {
    const applyCfg = (cfg: ArenaGlobalConfig) => {
      setGlobalConfig(cfg);
      setMatchConfig((prev) => ({
        ...prev,
        maxHealth: cfg.defaultMaxHealth,
        startingCredits: cfg.defaultStartingCredits,
        creditsPerTurn: cfg.defaultCreditsPerTurn,
        targetWins: cfg.defaultTargetWins,
        initialModifier: cfg.defaultRoundModifier,
        combatRules: {
          overwhelmChipDamage: cfg.overwhelmChipDamage,
          counterMinDamage: cfg.counterMinDamage,
          counterMaxDamage: cfg.counterMaxDamage,
        },
      }));
    };
    void fetchArenaGlobalConfig().then(applyCfg);
    const unsub = subscribeToArenaGlobalConfig(applyCfg);
    return () => unsub();
  }, []);

  useEffect(() => {
    const title = globalConfig.appTitle?.trim() || 'DiceFight';
    document.title = `${title} · Tactical Dice Combat Arena`;
  }, [globalConfig.appTitle]);

  // Sync live player presence heartbeat for Admin Panel
  useEffect(() => {
    if (!profile || (!user && !guestSession)) return;
    const modeLabel = screen === 'playing' ? gameState.mode : 'lobby';
    void updateProfilePresence(profile, user, modeLabel);
  }, [gameState.mode, guestSession, profile, screen, user]);

  const hydrateCareerData = useCallback(async (nextUser: User | null, loadedProfile: PlayerProfile | null) => {
    if (loadedProfile) {
      const [hist, board] = await Promise.all([
        fetchRecentMatches(loadedProfile, nextUser),
        fetchArenaLeaderboard(nextUser, loadedProfile),
      ]);
      setRecentMatches(hist);
      setLeaderboard(board);
    } else {
      setRecentMatches([]);
      const board = await fetchArenaLeaderboard(null, null);
      setLeaderboard(board);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);

      if (nextUser) {
        setGuestSession(null);
        setAnonymousAuthNotice(false);
        // If Firebase restored or linked a Google user without top-level email hydrated yet, reload cleanly.
        if (!nextUser.isAnonymous && (!nextUser.email || !nextUser.emailVerified)) {
          void nextUser
            .reload()
            .then(() => {
              setUser(auth.currentUser);
            })
            .catch(() => {});
        }
        void loadOrCreateCloudProfile(nextUser)
          .then((p) => {
            setProfile(p);
            return hydrateCareerData(nextUser, p);
          })
          .catch(() => {
            void hydrateCareerData(null, null);
          });
      } else {
        const activeGuest = getActiveGuestSession();
        if (activeGuest) {
          setGuestSession(activeGuest);
          setAnonymousAuthNotice(false);
          void loadCloudGuestProfile(activeGuest)
            .then((cloudGuest) => {
              if (cloudGuest) {
                setProfile(cloudGuest);
                return hydrateCareerData(null, cloudGuest);
              }
              setGuestSession(null);
              setProfile(null);
              return hydrateCareerData(null, null);
            })
            .catch(() => {
              void hydrateCareerData(null, null);
            });
        } else if (isLocalGuestSessionActive()) {
          const localGuest = getOrCreateLocalGuestProfile();
          setGuestSession(null);
          setAnonymousAuthNotice(true);
          setProfile(localGuest);
          void hydrateCareerData(null, localGuest);
        } else {
          setGuestSession(null);
          setProfile(null);
          void hydrateCareerData(null, null);
        }
      }
    });
    return unsub;
  }, [hydrateCareerData]);

  useEffect(() => {
    void resolveGoogleRedirectResult(
      isLocalGuestSessionActive() ? getOrCreateLocalGuestProfile() : null,
    )
      .then((redirectProfile) => {
        if (redirectProfile) {
          setAuthError('');
          setGuestSession(null);
          setAnonymousAuthNotice(false);
          setProfile(redirectProfile);
          return hydrateCareerData(auth.currentUser, redirectProfile);
        }
        return undefined;
      })
      .catch((err) => {
        setAuthError(formatGoogleAuthError(err));
      });
  }, [hydrateCareerData]);

  const handleGuestLogin = useCallback(async () => {
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await signInAsGuest();
      setGuestSession(res.guestSession);
      setAnonymousAuthNotice(res.anonymousAuthDisabled);
      setProfile(res.profile);
      await hydrateCareerData(auth.currentUser, res.profile);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to start Guest session.');
    } finally {
      setAuthBusy(false);
    }
  }, [hydrateCareerData]);

  const handleRegisterGuest = useCallback(
    async (username: string, password: string) => {
      setAuthBusy(true);
      setAuthError('');
      try {
        const res = await registerGuestWithPassword(username, password, profile);
        setGuestSession(res.guestSession);
        setAnonymousAuthNotice(false);
        setProfile(res.profile);
        await hydrateCareerData(auth.currentUser, res.profile);
      } finally {
        setAuthBusy(false);
      }
    },
    [hydrateCareerData, profile],
  );

  const handleLoginGuest = useCallback(
    async (username: string, password: string) => {
      setAuthBusy(true);
      setAuthError('');
      try {
        const res = await loginGuestWithPassword(username, password);
        setGuestSession(res.guestSession);
        setAnonymousAuthNotice(false);
        setProfile(res.profile);
        await hydrateCareerData(auth.currentUser, res.profile);
      } finally {
        setAuthBusy(false);
      }
    },
    [hydrateCareerData],
  );

  const handleGoogleLogin = useCallback(async () => {
    setAuthBusy(true);
    setAuthError('');
    try {
      const loaded = await signInWithGoogleAccount(profile);
      setGuestSession(null);
      setAnonymousAuthNotice(false);
      setProfile(loaded);
      await hydrateCareerData(auth.currentUser, loaded);
    } catch (err) {
      if (!isRedirectInitiatedError(err)) {
        setAuthError(formatGoogleAuthError(err));
      }
    } finally {
      setAuthBusy(false);
    }
  }, [hydrateCareerData, profile]);

  const handleUpgradeGuestToGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError('');
    try {
      const upgraded = await upgradeGuestToGoogle(profile);
      setGuestSession(null);
      setAnonymousAuthNotice(false);
      setProfile(upgraded);
      await hydrateCareerData(auth.currentUser, upgraded);
    } catch (err) {
      if (!isRedirectInitiatedError(err)) {
        setAuthError(formatGoogleAuthError(err));
      }
      throw err;
    } finally {
      setAuthBusy(false);
    }
  }, [hydrateCareerData, profile]);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    setAuthError('');
    try {
      await signOutAccount();
      setGuestSession(null);
      setAnonymousAuthNotice(false);
      setProfile(null);
      await hydrateCareerData(null, null);
    } finally {
      setAuthBusy(false);
    }
  }, [hydrateCareerData]);

  const handleSaveIdentity = useCallback(
    async (updates: {
      displayName: string;
      titleTag: string;
      avatarId: AvatarId;
      nameStyle?: NameStyleId;
    }) => {
      if (!profile) return;
      const updated = await updateProfileIdentity(profile, user, updates);
      setProfile(updated);
      void fetchArenaLeaderboard(user, updated)
        .then((board) => setLeaderboard(board))
        .catch(() => {});
    },
    [profile, user],
  );

  const handleSelectCharm = useCallback(
    async (charmId: string | null) => {
      if (!profile) return;
      const updated = await updateEquippedCharm(profile, user, charmId);
      setProfile(updated);
      void fetchArenaLeaderboard(user, updated)
        .then((board) => setLeaderboard(board))
        .catch(() => {});
    },
    [profile, user],
  );

  const handleSelectFinalKo = useCallback(
    async (finalKoId: string | null) => {
      if (!profile) return;
      const updated = await updateEquippedFinalKo(profile, user, finalKoId);
      setProfile(updated);
      void fetchArenaLeaderboard(user, updated)
        .then((board) => setLeaderboard(board))
        .catch(() => {});
    },
    [profile, user],
  );

  const handleRefreshLeaderboard = useCallback(async () => {
    const board = await fetchArenaLeaderboard(user, profile);
    setLeaderboard(board);
  }, [profile, user]);

  const activeCharmSpec = useMemo(
    () => (globalConfig.charmsEnabled ? getCharmSpec(profile?.equippedCharmId) : null),
    [globalConfig.charmsEnabled, profile?.equippedCharmId],
  );
  const activeFinalKoSpec = useMemo(
    () => getFinalKoSpec(profile?.equippedFinalKoId),
    [profile?.equippedFinalKoId],
  );
  const resolvedProfileName = useMemo(
    () =>
      profile?.displayName?.trim() ||
      guestSession?.username?.trim() ||
      user?.displayName?.split(' ')[0]?.trim() ||
      '',
    [guestSession?.username, profile?.displayName, user?.displayName],
  );

  // Keep local/AI match player 1 name synced to signed-in profile name if it was still generic 'Player 1'
  useEffect(() => {
    if (!resolvedProfileName) return;
    setGameState((prev) => {
      if (prev.mode === 'online') return prev;
      if (prev.players.p1.name !== 'Player 1' && prev.players.p1.name !== 'Player') return prev;
      return {
        ...prev,
        players: {
          ...prev.players,
          p1: { ...prev.players.p1, name: resolvedProfileName },
        },
      };
    });
  }, [resolvedProfileName]);

  // Support ?autostart=1 and ?room=CODE
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      setInitialRoomCode(normalizeRoomCode(roomParam));
      setOnlineOpen(true);
      return;
    }
    if (params.get('autostart') === '1') {
      const fresh = createInitialMatch(
        DEFAULT_MATCH_CONFIG,
        'ai',
        'Player 1',
        'Robot AI',
        'tactician',
      );
      setGameState(fresh);
      setScreen('playing');
    }
  }, []);

  const clearTimers = useCallback(() => {
    if (animTimerRef.current !== null) {
      window.clearTimeout(animTimerRef.current);
      animTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  // Real-time Firestore Room subscription (open to Google, Guest Accounts, and Instant Guests)
  useEffect(() => {
    if (!activeRoomCode) return;
    const unsub = subscribeToRoom(
      activeRoomCode,
      (roomData) => {
        setRoomStatus(roomData.status);
        const next = roomToGameState(roomData, gameStateRef.current);
        gameStateRef.current = next;
        setGameState(next);

        const clashKey = `${next.roundNumber}-${next.turnNumber}-${next.lastClash?.finalKoId ?? ''}-${(next.lastClash?.summary ?? '').slice(0, 64)}`;
        const shouldAnimateClash = Boolean(
          next.lastClash &&
            (next.phase === 'clash_result' || next.phase === 'round_over' || next.phase === 'match_over') &&
            lastAnimatedClashKeyRef.current !== clashKey,
        );

        if (shouldAnimateClash && next.lastClash) {
          lastAnimatedClashKeyRef.current = clashKey;
          const nextOverlay = {
            key: clashKey,
            clash: next.lastClash,
            isKoBlow: next.phase === 'round_over' || next.phase === 'match_over',
            isMatchOver: next.phase === 'match_over',
            immediateFinalKo: next.lastClash.summary.startsWith('ADMIN FINAL KO:'),
          };
          activeClashOverlayRef.current = nextOverlay;
          setActiveClashOverlay(nextOverlay);
          return;
        }

        // Only jump straight to gameover if match ended without an active/pending Final KO animation (e.g. forfeit)
        if (
          (roomData.status === 'finished' || roomData.phase === 'match_over') &&
          !activeClashOverlayRef.current
        ) {
          setScreen('gameover');
        }
      },
      () => {
        setOnlineNotice('The online room was closed by the host or an administrator.');
        setActiveRoomCode(null);
        setMyOnlineSeat(null);
        setRoomStatus(null);
        setActiveChallengeId(null);
        setChallengedFriendName(null);
        setVoiceEnabled(false);
        setMicMode('muted');
        setPttPressed(false);
        setScreen('title');
      },
      (err) => {
        setOnlineNotice(formatRoomServiceError(err));
      },
    );
    return unsub;
  }, [activeRoomCode]);

  const enterOnlineRoomSession = useCallback(
    (code: string, seat: SeatId, enableVoice = false, challengeInfo?: { id: string; friendName: string }) => {
      clearTimers();
      setActiveClashOverlay(null);
      lastAnimatedClashKeyRef.current = '';
      matchSessionIdRef.current = `m_${Date.now().toString(36)}_${code}`;
      recordedMatchIdRef.current = '';
      setLastMatchRecap(null);
      setActiveRoomCode(code);
      setMyOnlineSeat(seat);
      setRoomStatus(seat === 'p1' ? 'waiting' : 'playing');
      setActiveChallengeId(challengeInfo?.id ?? null);
      setChallengedFriendName(challengeInfo?.friendName ?? null);
      setVoiceEnabled(Boolean(enableVoice));
      setMicMode(enableVoice ? 'ptt' : 'muted');
      setPttPressed(false);
      const initialOnline = createInitialMatch(
        matchConfig,
        'online',
        profile?.displayName || guestSession?.username || user?.displayName?.split(' ')[0] || 'Player 1',
        seat === 'p1' ? 'Waiting for P2...' : 'Player 2',
        aiDifficulty,
        seat === 'p1' ? (activeCharmSpec?.id ?? null) : null,
        seat === 'p1' ? (profile?.role ?? null) : null,
        seat === 'p1' ? (activeFinalKoSpec?.id ?? null) : null,
      );
      if (seat === 'p2') {
        if (activeCharmSpec?.id) {
          initialOnline.activeCharms = {
            p1: initialOnline.activeCharms?.p1 ?? null,
            p2: activeCharmSpec.id,
          };
        }
        if (activeFinalKoSpec?.id) {
          initialOnline.activeFinalKos = {
            p1: initialOnline.activeFinalKos?.p1 ?? null,
            p2: activeFinalKoSpec.id,
          };
        }
      }
      gameStateRef.current = initialOnline;
      setGameState(initialOnline);
      setOnlineNotice('');
      setOnlineOpen(false);
      setFriendsOpen(false);
      setProfileOpen(false);
      setScreen('playing');
    },
    [
      activeCharmSpec?.id,
      activeFinalKoSpec?.id,
      aiDifficulty,
      clearTimers,
      guestSession?.username,
      matchConfig,
      profile?.displayName,
      profile?.role,
      user?.displayName,
    ],
  );

  // Real-time Firestore Friends & 1v1 Challenges subscriptions
  const activeCloudUid = profile && isValidFriendUid(profile.uid) ? profile.uid : null;
  useEffect(() => {
    if (!activeCloudUid) {
      setFriendships([]);
      setFriendProfiles([]);
      setIncomingChallenges([]);
      setOutgoingChallenges([]);
      return;
    }
    const unsubFriends = subscribeToFriendships(activeCloudUid, setFriendships);
    const unsubIn = subscribeToIncomingChallenges(activeCloudUid, setIncomingChallenges);
    const unsubOut = subscribeToOutgoingChallenges(activeCloudUid, setOutgoingChallenges);
    return () => {
      unsubFriends();
      unsubIn();
      unsubOut();
    };
  }, [activeCloudUid]);

  useEffect(() => {
    if (!activeCloudUid || friendships.length === 0) {
      setFriendProfiles([]);
      return;
    }
    const peerUids = friendships.map((f) => getFriendshipPeer(f, activeCloudUid).uid);
    void fetchFriendProfilesByUids(peerUids).then(setFriendProfiles);
  }, [activeCloudUid, friendships]);

  // If friend declines an active outgoing 1v1 challenge while waiting, close waiting room cleanly
  useEffect(() => {
    if (!activeChallengeId || roomStatus !== 'waiting') return;
    const matched = outgoingChallenges.find((c) => c.challengeId === activeChallengeId);
    if (matched && matched.status === 'declined') {
      const codeToCancel = matched.roomCode;
      setActiveChallengeId(null);
      setChallengedFriendName(null);
      setActiveRoomCode(null);
      setMyOnlineSeat(null);
      setRoomStatus(null);
      setScreen('title');
      setAuthError(`${matched.toName} declined your 1v1 duel challenge.`);
      void cancelWaitingRoom(codeToCancel).catch(() => {});
    }
  }, [activeChallengeId, outgoingChallenges, roomStatus]);

  const pendingFriendActionsCount = useMemo(() => {
    if (!activeCloudUid) return 0;
    const now = Date.now();
    const pendingReqs = friendships.filter(
      (f) => f.status === 'pending' && f.recipientUid === activeCloudUid,
    ).length;
    const pendingDuels = incomingChallenges.filter((c) => isChallengeActionable(c, now)).length;
    return pendingReqs + pendingDuels;
  }, [activeCloudUid, friendships, incomingChallenges]);

  const handleSendFriendRequest = useCallback(
    async (target: PlayerProfile) => {
      await sendFriendRequest(profile, target);
    },
    [profile],
  );

  const handleChallengeFriend = useCallback(
    async (
      friend: { uid: string; displayName: string; avatarId: AvatarId },
      voiceOn = false,
    ) => {
      const res = await sendDuelChallenge(profile, friend, matchConfig, voiceOn);
      enterOnlineRoomSession(res.roomCode, res.seat, voiceOn, {
        id: res.challengeId,
        friendName: friend.displayName,
      });
    },
    [enterOnlineRoomSession, matchConfig, profile],
  );

  const handleAcceptChallenge = useCallback(
    async (challenge: DuelChallengeRecord) => {
      const res = await acceptDuelChallenge(challenge, profile);
      enterOnlineRoomSession(res.code, res.seat, res.voiceEnabled);
    },
    [enterOnlineRoomSession, profile],
  );

  const handleDeclineChallenge = useCallback(
    async (challenge: DuelChallengeRecord) => {
      await declineDuelChallenge(challenge, profile);
    },
    [profile],
  );

  const handleCancelChallenge = useCallback(
    async (challenge: DuelChallengeRecord) => {
      await cancelDuelChallenge(challenge, profile);
      if (activeChallengeId === challenge.challengeId) {
        setActiveChallengeId(null);
        setChallengedFriendName(null);
      }
    },
    [activeChallengeId, profile],
  );

  // Lifecycle & spatial sync for optional online Voice Chat
  useEffect(() => {
    const controller = new ProximityVoiceController();
    voiceControllerRef.current = controller;
    const unsub = controller.subscribe(setVoiceSnap);
    return () => {
      unsub();
      controller.dispose();
      voiceControllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    void voiceControllerRef.current?.setVoiceControls(
      voiceEnabled && screen === 'playing' && gameState.mode === 'online',
      micMode,
      pttPressed,
      deafened,
    );
  }, [deafened, gameState.mode, micMode, pttPressed, screen, voiceEnabled]);

  useEffect(() => {
    const controller = voiceControllerRef.current;
    if (!controller) return;
    if (
      voiceEnabled &&
      screen === 'playing' &&
      gameState.mode === 'online' &&
      activeRoomCode &&
      myOnlineSeat &&
      roomStatus === 'playing'
    ) {
      controller.connectOnlineRoom(activeRoomCode, myOnlineSeat);
    } else {
      controller.disconnectOnlineRoom();
    }
  }, [activeRoomCode, gameState.mode, myOnlineSeat, roomStatus, screen, voiceEnabled]);

  // Hold V for Push-to-Talk when optional Voice Chat is enabled in PTT mode
  useEffect(() => {
    if (
      screen !== 'playing' ||
      gameState.mode !== 'online' ||
      !voiceEnabled ||
      micMode !== 'ptt'
    ) {
      setPttPressed(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'v' || e.key === 'V') {
        setPttPressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'v' || e.key === 'V') {
        setPttPressed(false);
      }
    };
    const onBlur = () => setPttPressed(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [gameState.mode, micMode, screen, voiceEnabled]);

  const handleStickmanDistanceChange = useCallback(
    (distanceNorm: number, relativeHorizontal: number) => {
      voiceControllerRef.current?.setStickmanDistance(distanceNorm, relativeHorizontal);
    },
    [],
  );

  const handleToggleVoiceEnabled = useCallback(() => {
    voiceControllerRef.current?.unlockAudio();
    setVoiceEnabled((prev) => {
      const next = !prev;
      setMicMode(next ? 'ptt' : 'muted');
      setPttPressed(false);
      return next;
    });
  }, []);

  const handleCycleMicMode = useCallback(() => {
    voiceControllerRef.current?.unlockAudio();
    setMicMode((prev) => cycleMicMode(prev));
    setPttPressed(false);
  }, []);

  const handleToggleDeafen = useCallback(() => {
    voiceControllerRef.current?.unlockAudio();
    setDeafened((prev) => !prev);
  }, []);

  const handlePttHoldChange = useCallback((pressed: boolean) => {
    if (pressed) {
      voiceControllerRef.current?.unlockAudio();
    }
    setPttPressed(pressed);
  }, []);

  const p1Speaking =
    voiceEnabled &&
    gameState.mode === 'online' &&
    (myOnlineSeat === 'p2' ? voiceSnap.remoteSpeaking : voiceSnap.localSpeaking);
  const p2Speaking =
    voiceEnabled &&
    gameState.mode === 'online' &&
    (myOnlineSeat === 'p2' ? voiceSnap.localSpeaking : voiceSnap.remoteSpeaking);

  const commitState = useCallback(
    (next: GameState, deferGameOverForClash = false) => {
      setGameState(next);
      if (next.phase === 'match_over' && !deferGameOverForClash) {
        soundFx.playVictory();
        setScreen('gameover');
      }
      if (next.mode === 'online' && activeRoomCode) {
        void pushRoomGameState(activeRoomCode, next, roomStatus === 'waiting').catch((err) => {
          setOnlineNotice(formatRoomServiceError(err));
        });
      }
    },
    [activeRoomCode, roomStatus],
  );

  const triggerHitFeedback = useCallback((defender: SeatId, heavy: boolean) => {
    soundFx.playHit(heavy);
    setHitSeat(defender);
    window.setTimeout(() => setHitSeat(null), 360);
  }, []);

  const startMatch = useCallback(
    (
      mode: 'ai' | 'local' | 'demo',
      cfg: MatchConfig = matchConfig,
      p1Name?: string,
      p2Name?: string,
      diff: AiDifficulty = aiDifficulty,
    ) => {
      clearTimers();
      setActiveClashOverlay(null);
      lastAnimatedClashKeyRef.current = '';
      matchSessionIdRef.current = `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      recordedMatchIdRef.current = '';
      setLastMatchRecap(null);
      setActiveRoomCode(null);
      setMyOnlineSeat(null);
      setRoomStatus(null);
      setVoiceEnabled(false);
      setMicMode('muted');
      setPttPressed(false);
      setOnlineNotice('');
      setMatchConfig(cfg);
      setAiDifficulty(diff);
      const cleanP1 = p1Name?.trim();
      const resolvedP1 =
        (cleanP1 && cleanP1 !== 'Player 1' && cleanP1 !== 'Player' ? cleanP1 : '') ||
        resolvedProfileName ||
        cleanP1 ||
        'Player 1';
      const fresh = createInitialMatch(
        cfg,
        mode,
        resolvedP1,
        p2Name ?? (mode === 'ai' ? 'Robot AI' : mode === 'demo' ? 'Sparring Bot' : 'Player 2'),
        diff,
        activeCharmSpec?.id ?? null,
        profile?.role ?? null,
        activeFinalKoSpec?.id ?? null,
      );
      setGameState(fresh);
      setScreen('playing');
      setCustomOpen(false);
      setOnlineOpen(false);
      setProfileOpen(false);
      setAdminOpen(false);
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    [activeCharmSpec?.id, activeFinalKoSpec?.id, aiDifficulty, clearTimers, matchConfig, profile?.role, resolvedProfileName],
  );

  // Record finished match outcome into Career Profile (K/D, MMR, Badges, History) once per match
  useEffect(() => {
    if (screen !== 'gameover' || !gameState.matchWinner || !profile) return;
    const matchId = matchSessionIdRef.current;
    if (recordedMatchIdRef.current === matchId) return;
    recordedMatchIdRef.current = matchId;

    const mySeat: SeatId = gameState.mode === 'online' && myOnlineSeat === 'p2' ? 'p2' : 'p1';
    const oppSeat: SeatId = mySeat === 'p1' ? 'p2' : 'p1';
    const won = gameState.matchWinner === mySeat;
    const myTelemetry = gameState.seatStats?.[mySeat] ?? {
      kills: gameState.players[mySeat].wins,
      deaths: gameState.players[oppSeat].wins,
      clashesWon: 0,
      clashesParried: 0,
      damageDealt: 0,
      damageBlocked: 0,
      healed: 0,
      biggestRoll: gameState.stats.biggestRoll,
      coinTossWon: false,
      skillCounts: {},
    };

    void recordMatchOutcomeToProfile(profile, user, {
      matchId,
      mode: gameState.mode,
      aiDifficulty: gameState.aiDifficulty,
      opponentName: gameState.players[oppSeat].name,
      won,
      totalClashes: gameState.stats.totalClashes,
      seatTelemetry: myTelemetry,
      charmsEnabled: globalConfig.charmsEnabled,
      charmDropRatePct: globalConfig.charmDropRatePct,
    })
      .then((res) => {
        setProfile(res.nextProfile);
        setLastMatchRecap(res);
        setRecentMatches((prev) => [res.historyEntry, ...prev].slice(0, 20));
        return fetchArenaLeaderboard(user, res.nextProfile).then(setLeaderboard);
      })
      .catch((err) => {
        console.warn('Unable to record match telemetry:', err);
      });
  }, [gameState, globalConfig.charmDropRatePct, globalConfig.charmsEnabled, myOnlineSeat, profile, screen, user]);

  // STEP 0: 3D Cricket Coin Flip Toss Screen at Match Start
  const showCoinToss = useMemo(() => {
    if (screen !== 'playing') return false;
    if (gameState.phase !== 'coin_toss') return false;
    if (gameState.mode === 'online' && roomStatus !== 'playing') return false;
    return true;
  }, [gameState.mode, gameState.phase, roomStatus, screen]);

  const canInteractCaller = useMemo(() => {
    if (!showCoinToss) return false;
    if (gameState.mode === 'online') return myOnlineSeat === gameState.coinToss.callerSeat;
    return true;
  }, [gameState.coinToss.callerSeat, gameState.mode, myOnlineSeat, showCoinToss]);

  // STEP 1: Dedicated White Shop Screen (After Coin Toss & After Every KO)
  const showDedicatedShop = useMemo(() => {
    if (screen !== 'playing') return false;
    if (gameState.phase !== 'shop_roll' && gameState.phase !== 'shop_buy') return false;
    if (gameState.mode === 'online') {
      if (roomStatus !== 'playing') return false;
      return gameState.turnSeat === myOnlineSeat;
    }
    if (gameState.mode === 'ai' || gameState.mode === 'demo') {
      return gameState.turnSeat === 'p1';
    }
    return true;
  }, [gameState.mode, gameState.phase, gameState.turnSeat, myOnlineSeat, roomStatus, screen]);

  const canInteractShop = showDedicatedShop;

  const showStickmanArena =
    screen === 'playing' && (gameState.phase === 'clash_roll' || activeClashOverlay !== null);

  const canInteractP1 = useMemo(() => {
    if (screen !== 'playing' || gameState.phase !== 'attack_select' || activeClashOverlay) {
      return false;
    }
    if (gameState.mode === 'online') return roomStatus === 'playing' && myOnlineSeat === 'p1';
    return true;
  }, [activeClashOverlay, gameState.mode, gameState.phase, myOnlineSeat, roomStatus, screen]);

  const canInteractP2 = useMemo(() => {
    if (screen !== 'playing' || gameState.phase !== 'attack_select' || activeClashOverlay) {
      return false;
    }
    if (gameState.mode === 'local') return true;
    if (gameState.mode === 'online') return roomStatus === 'playing' && myOnlineSeat === 'p2';
    return false;
  }, [activeClashOverlay, gameState.mode, gameState.phase, myOnlineSeat, roomStatus, screen]);

  // COIN TOSS HANDLERS
  const handleTossCoin = useCallback(
    (call: CoinSide) => {
      if (!canInteractCaller || gameState.phase !== 'coin_toss') return;
      const next = resolveCoinToss(gameState, call);
      commitState(next);
    },
    [canInteractCaller, commitState, gameState],
  );

  const handleClaimTossReward = useCallback(
    (reward: TossReward) => {
      if (gameState.phase !== 'coin_toss' || !gameState.coinToss.winnerSeat) return;
      if (gameState.mode === 'online' && myOnlineSeat !== gameState.coinToss.winnerSeat) return;
      soundFx.playCoinBuy();
      let next = claimTossReward(gameState, reward);
      if ((next.mode === 'ai' || next.mode === 'demo') && next.phase === 'shop_roll' && next.turnSeat === 'p2') {
        next = runAiShopTurn(next);
      }
      commitState(next);
    },
    [commitState, gameState, myOnlineSeat],
  );

  // SHOP HANDLERS
  const shopSpinOptions = useMemo(
    () => ({
      strongMoveRarityBias: globalConfig.strongMoveRarityBias,
      tierLuckBoost:
        gameState.turnSeat === 'p1' ? (activeCharmSpec?.tierLuckBoost ?? 0) : 0,
    }),
    [activeCharmSpec?.tierLuckBoost, gameState.turnSeat, globalConfig.strongMoveRarityBias],
  );

  const handleSpinOne = useCallback(() => {
    if (!canInteractShop || gameState.phase !== 'shop_roll' || isRollingShop) return;
    soundFx.playDiceRoll(1);
    setIsRollingShop(true);
    animTimerRef.current = window.setTimeout(() => {
      setIsRollingShop(false);
      commitState(performSingleShopSpin(gameState, Math.random, shopSpinOptions));
    }, 150);
  }, [canInteractShop, commitState, gameState, isRollingShop, shopSpinOptions]);

  const handleSpinAll = useCallback(() => {
    if (!canInteractShop || gameState.phase !== 'shop_roll' || isRollingShop) return;
    soundFx.playDiceRoll(6);
    setIsRollingShop(true);
    animTimerRef.current = window.setTimeout(() => {
      setIsRollingShop(false);
      commitState(performShopRoll(gameState, Math.random, shopSpinOptions));
    }, 240);
  }, [canInteractShop, commitState, gameState, isRollingShop, shopSpinOptions]);

  const handleRerollShop = useCallback(() => {
    if (!canInteractShop || gameState.phase !== 'shop_buy' || isRollingShop) return;
    soundFx.playDiceRoll(6);
    setIsRollingShop(true);
    animTimerRef.current = window.setTimeout(() => {
      setIsRollingShop(false);
      commitState(rerollShopOffers(gameState, Math.random, shopSpinOptions));
    }, 220);
  }, [canInteractShop, commitState, gameState, isRollingShop, shopSpinOptions]);

  const handleBuyOffer = useCallback(
    (code: string) => {
      if (!canInteractShop || gameState.phase !== 'shop_buy') return;
      const next = purchaseOrUpgradeOffer(gameState, code);
      if (next !== gameState) {
        soundFx.playCoinBuy();
        commitState(next);
      }
    },
    [canInteractShop, commitState, gameState],
  );

  const handleUpgradeOwned = useCallback(
    (code: string) => {
      if (!canInteractShop || gameState.phase !== 'shop_buy') return;
      const next = upgradeOwnedAttack(gameState, code);
      if (next !== gameState) {
        soundFx.playCoinBuy();
        commitState(next);
      }
    },
    [canInteractShop, commitState, gameState],
  );

  const handleToggleActiveSkill = useCallback(
    (code: string) => {
      if (!canInteractShop || gameState.phase !== 'shop_buy') return;
      const next = toggleActiveSkill(gameState, gameState.turnSeat, code);
      if (next !== gameState) {
        commitState(next);
      }
    },
    [canInteractShop, commitState, gameState],
  );

  const handleShuffleActiveSkills = useCallback(() => {
    if (!canInteractShop || gameState.phase !== 'shop_buy') return;
    soundFx.playDiceRoll(3);
    const next = shuffleActiveSkills(gameState, gameState.turnSeat);
    commitState(next);
  }, [canInteractShop, commitState, gameState]);

  const handleFinishShop = useCallback(() => {
    if (!canInteractShop || gameState.phase !== 'shop_buy') return;
    let next = finishPlayerShop(gameState);
    if ((next.mode === 'ai' || next.mode === 'demo') && next.phase === 'shop_roll' && next.turnSeat === 'p2') {
      next = runAiShopTurn(next);
    }
    commitState(next);
  }, [canInteractShop, commitState, gameState]);

  // BATTLE / SINGLE-ACTION SELECTION & ANIMATED STICK-FIGURE CLASH HANDLERS
  const handleSelectAttack = useCallback(
    (seat: SeatId, code: string) => {
      if (seat === 'p1' && !canInteractP1) return;
      if (seat === 'p2' && !canInteractP2) return;
      setGameState((prev) => selectPlayerAttack(prev, seat, code));
    },
    [canInteractP1, canInteractP2],
  );

  const handleClashAnimationComplete = useCallback(() => {
    if (!activeClashOverlay) return;
    const finished = activeClashOverlay;
    setActiveClashOverlay(null);

    if (finished.clash.damageDealt > 0 && finished.clash.winnerSeat !== 'tie') {
      const defender: SeatId = finished.clash.winnerSeat === 'p1' ? 'p2' : 'p1';
      triggerHitFeedback(defender, finished.clash.damageDealt >= 6);
    }
    if (finished.isMatchOver) {
      soundFx.playVictory();
      setScreen('gameover');
    }
  }, [activeClashOverlay, triggerHitFeedback]);

  const handleRollClashDice = useCallback(
    (seat: SeatId) => {
      if (screen !== 'playing' || gameState.phase !== 'clash_roll') return;
      if (gameState.mode === 'online' && myOnlineSeat !== seat) return;

      const forcedFace =
        isSupremeAdmin
          ? seat === 'p1'
            ? offlineAdminCheats.forcedRollP1
            : offlineAdminCheats.forcedRollP2
          : null;
      let next = rollPlayerClashDice(gameState, seat, buildForcedDiceRng(forcedFace));
      if (isSupremeAdmin && next.lastClash) {
        next = applyOfflineAdminCombatCheats(gameState, next, offlineAdminCheats);
      }
      const clashKey = `${next.roundNumber}-${next.turnNumber}`;
      let deferGameOver = false;
      if (next.lastClash && lastAnimatedClashKeyRef.current !== clashKey) {
        let resolvedClash = next.lastClash;
        if (next.phase === 'match_over') {
          const koDir = resolveFinalKoDirection({
            p1Hp: next.players.p1.hp,
            p2Hp: next.players.p2.hp,
            matchWinner: next.matchWinner,
            clashWinner: resolvedClash.winnerSeat,
          });
          if (koDir) {
            const koMoveId = resolveFinalKoMoveId({
              killerSeat: koDir.killerSeat,
              activeFinalKos: next.activeFinalKos,
              fallbackP1KoId:
                next.mode === 'online'
                  ? myOnlineSeat === koDir.killerSeat
                    ? activeFinalKoSpec?.id
                    : null
                  : activeFinalKoSpec?.id,
              clashFinalKoId: resolvedClash.finalKoId,
              seed: next.roundNumber * 7 + next.turnNumber * 3,
            });
            resolvedClash = {
              ...resolvedClash,
              finalKoId: koMoveId,
            };
            next = {
              ...next,
              lastClash: resolvedClash,
            };
          }
        }
        lastAnimatedClashKeyRef.current = clashKey;
        deferGameOver = next.phase === 'match_over';
        const nextOverlay = {
          key: clashKey,
          clash: resolvedClash,
          isKoBlow: next.phase === 'round_over' || next.phase === 'match_over',
          isMatchOver: next.phase === 'match_over',
        };
        activeClashOverlayRef.current = nextOverlay;
        setActiveClashOverlay(nextOverlay);
      }
      commitState(next, deferGameOver);
    },
    [activeFinalKoSpec?.id, commitState, gameState, isSupremeAdmin, myOnlineSeat, offlineAdminCheats, screen],
  );

  const handleAdminTriggerFinalKo = useCallback(
    (killerSeat: SeatId, koId: FinalKoId) => {
      if (!isSupremeAdmin) return;
      const built = adminBuildInstantFinisherState(gameState, killerSeat, koId);
      if (!built) return;
      const clashKey = `admin_ko_${Date.now().toString(36)}`;
      lastAnimatedClashKeyRef.current = clashKey;
      const nextOverlay = {
        key: clashKey,
        clash: built.clash,
        isKoBlow: true,
        isMatchOver: true,
        immediateFinalKo: true,
      };
      activeClashOverlayRef.current = nextOverlay;
      setActiveClashOverlay(nextOverlay);
      commitState(built.nextState, true);
    },
    [commitState, gameState, isSupremeAdmin],
  );

  const handleLockReady = useCallback(
    (seat: SeatId) => {
      if (screen !== 'playing' || gameState.phase !== 'attack_select' || activeClashOverlay) {
        return;
      }
      if (seat === 'p1' && !canInteractP1) return;
      if (seat === 'p2' && !canInteractP2) return;

      const isVsAi = gameState.mode === 'ai' || gameState.mode === 'demo';
      soundFx.playCoinBuy();

      if (gameState.mode === 'online' && activeRoomCode) {
        const next = lockPlayerReady(gameState, seat, gameState.selectedAttacks[seat]);
        setGameState(next);
        void commitOnlineLockReady(
          activeRoomCode,
          seat,
          gameState.selectedAttacks[seat],
          activeFinalKoSpec?.id ?? null,
        ).catch((err) => {
          setOnlineNotice(formatRoomServiceError(err));
        });
        return;
      }

      let next = gameState;
      if (isVsAi) {
        const aiCode = chooseAiAttack(next, 'p2');
        next = lockPlayerReady(next, 'p2', aiCode);
        next = lockPlayerReady(next, 'p1', next.selectedAttacks.p1);
      } else {
        next = lockPlayerReady(next, seat, next.selectedAttacks[seat]);
      }

      commitState(next);
    },
    [activeClashOverlay, activeFinalKoSpec?.id, activeRoomCode, canInteractP1, canInteractP2, commitState, gameState, screen],
  );

  const handleNextClash = useCallback(() => {
    if (screen !== 'playing' || gameState.phase !== 'clash_result') return;
    if (gameState.mode === 'online' && roomStatus !== 'playing') return;
    commitState(continueToNextClash(gameState));
  }, [commitState, gameState, roomStatus, screen]);

  // AFTER ONE DIES (0 HP) -> Open Shop + Draw Random 3 Active Skills!
  const handleNextRoundShop = useCallback(() => {
    if (screen !== 'playing' || gameState.phase !== 'round_over') return;
    if (gameState.mode === 'online' && roomStatus !== 'playing') return;
    commitState(startNextRound(gameState));
  }, [commitState, gameState, roomStatus, screen]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (showStickmanArena) return;

      if (
        screen === 'title' &&
        !guideOpen &&
        !customOpen &&
        !onlineOpen &&
        !friendsOpen &&
        !profileOpen &&
        !adminOpen &&
        !guestAuthOpen
      ) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startMatch('ai');
        }
      }

      if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        setGuideOpen((prev) => !prev);
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setMuted(soundFx.toggleMute());
      } else if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (guestAuthOpen) setGuestAuthOpen(false);
        else if (guideOpen) setGuideOpen(false);
        else if (customOpen) setCustomOpen(false);
        else if (onlineOpen) setOnlineOpen(false);
        else if (friendsOpen) setFriendsOpen(false);
        else if (profileOpen) setProfileOpen(false);
        else if (adminOpen) setAdminOpen(false);
        else if (offlineSandboxOpen) setOfflineSandboxOpen(false);
        else if (logOpen) setLogOpen(false);
        else if (screen === 'playing') setScreen('paused');
        else if (screen === 'paused') setScreen('playing');
      } else if ((e.key === 'r' || e.key === 'R') && screen === 'playing') {
        if (canInteractShop && gameState.phase === 'shop_roll') handleSpinOne();
        else if (canInteractP1 && (gameState.mode === 'ai' || gameState.mode === 'demo')) {
          handleLockReady('p1');
        } else if (gameState.phase === 'clash_result') {
          handleNextClash();
        } else if (gameState.phase === 'round_over') {
          handleNextRoundShop();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    adminOpen,
    canInteractP1,
    canInteractShop,
    customOpen,
    friendsOpen,
    gameState.mode,
    gameState.phase,
    guestAuthOpen,
    guideOpen,
    handleLockReady,
    handleNextClash,
    handleNextRoundShop,
    handleSpinOne,
    logOpen,
    offlineSandboxOpen,
    onlineOpen,
    profileOpen,
    screen,
    showStickmanArena,
    startMatch,
  ]);

  const coachAdvice = useMemo(
    () => (gameState.mode === 'demo' ? getCoachAdvice(gameState) : null),
    [gameState],
  );

  const handleLeaveArenaToTitle = async () => {
    clearTimers();
    setActiveClashOverlay(null);
    if (gameState.mode === 'online' && activeRoomCode) {
      if (roomStatus === 'waiting' && myOnlineSeat === 'p1') {
        if (activeChallengeId) {
          const ch = outgoingChallenges.find((c) => c.challengeId === activeChallengeId);
          if (ch) {
            await cancelDuelChallenge(ch, profile).catch(() => {});
          } else {
            await cancelWaitingRoom(activeRoomCode).catch(() => {});
          }
        } else {
          await cancelWaitingRoom(activeRoomCode).catch(() => {});
        }
      } else if (roomStatus === 'playing' && myOnlineSeat) {
        await forfeitOnlineRoom(activeRoomCode, myOnlineSeat).catch(() => {});
      }
    }
    setActiveRoomCode(null);
    setMyOnlineSeat(null);
    setRoomStatus(null);
    setActiveChallengeId(null);
    setChallengedFriendName(null);
    setVoiceEnabled(false);
    setMicMode('muted');
    setPttPressed(false);
    setScreen('title');
  };

  const handleRestartMatch = () => {
    if (gameState.mode === 'online') {
      setOnlineOpen(true);
      setScreen('playing');
      return;
    }
    startMatch(
      gameState.mode,
      gameState.config,
      gameState.players.p1.name,
      gameState.players.p2.name,
      gameState.aiDifficulty,
    );
  };

  const hideP1Choice =
    gameState.phase === 'attack_select' &&
    ((gameState.mode === 'local' && gameState.readyForClash.p1) ||
      (gameState.mode === 'online' && myOnlineSeat === 'p2'));

  const hideP2Choice =
    gameState.phase === 'attack_select' &&
    ((gameState.mode === 'local' && gameState.readyForClash.p2) ||
      (gameState.mode === 'online' && myOnlineSeat === 'p1') ||
      gameState.mode === 'ai' ||
      gameState.mode === 'demo');

  const modSpec = getRoundModifier(gameState.roundModifier);

  return (
    <div className={screen === 'title' ? 'min-h-screen bg-[#0D1A18] text-[#F1ECE1]' : 'min-h-screen bg-white text-slate-900'}>
      {showIntroLoader && (
        <LoadingScreen
          appTitle={globalConfig.appTitle}
          appSubtitle={globalConfig.appSubtitle}
          themePreset={globalConfig.themePreset}
          onComplete={() => setShowIntroLoader(false)}
        />
      )}

      {/* TURN-WISE STICK-FIGURE CLASH ARENA OVERLAY (Connected to "Clash!" Button) */}
      {showStickmanArena && (
        <StickFigureClashCanvas
          gameState={gameState}
          myOnlineSeat={myOnlineSeat}
          p1DisplayName={gameState.mode === 'online' ? undefined : resolvedProfileName || undefined}
          clashOutcome={activeClashOverlay?.clash ?? null}
          isKoBlow={activeClashOverlay?.isKoBlow ?? false}
          immediateFinalKo={Boolean(activeClashOverlay?.immediateFinalKo)}
          finalKoId={(() => {
            if (!activeClashOverlay?.isMatchOver) return null;
            const koDir = resolveFinalKoDirection({
              p1Hp: gameState.players.p1.hp,
              p2Hp: gameState.players.p2.hp,
              matchWinner: gameState.matchWinner,
              clashWinner: activeClashOverlay.clash.winnerSeat,
            });
            if (!koDir) return null;
            return resolveFinalKoMoveId({
              killerSeat: koDir.killerSeat,
              activeFinalKos: gameState.activeFinalKos,
              fallbackP1KoId:
                gameState.mode === 'online'
                  ? myOnlineSeat === koDir.killerSeat
                    ? activeFinalKoSpec?.id
                    : null
                  : activeFinalKoSpec?.id,
              clashFinalKoId: activeClashOverlay.clash.finalKoId,
              seed: gameState.roundNumber * 7 + gameState.turnNumber * 3,
            });
          })()}
          soundEnabled={!muted}
          p1Speaking={p1Speaking}
          p2Speaking={p2Speaking}
          onStickmanDistanceChange={handleStickmanDistanceChange}
          onFinalKoActiveChange={setIsFinalKoCinemaActive}
          onRollDice={handleRollClashDice}
          onComplete={handleClashAnimationComplete}
        />
      )}

      {screen === 'title' ? (
        <TitleScreen
          aiDifficulty={aiDifficulty}
          profile={profile}
          authBusy={authBusy}
          authError={authError}
          appTitle={globalConfig.appTitle}
          appSubtitle={globalConfig.appSubtitle}
          heroDescription={globalConfig.heroDescription}
          themePreset={globalConfig.themePreset}
          announcementBanner={globalConfig.announcementBanner}
          announcementBadge={globalConfig.announcementBadge}
          announcementStyle={globalConfig.announcementStyle}
          maintenanceMode={globalConfig.maintenanceMode}
          friendsEnabled={globalConfig.friendsEnabled}
          leaderboardEnabled={globalConfig.leaderboardEnabled}
          onDismissAuthError={() => setAuthError('')}
          onChangeAiDifficulty={setAiDifficulty}
          onGuestLogin={handleGuestLogin}
          onOpenGuestAuth={(mode = 'register') => {
            setGuestAuthMode(mode);
            setGuestAuthOpen(true);
          }}
          onGoogleLogin={handleGoogleLogin}
          onOpenProfile={(tab = 'overview') => {
            setProfileTab(tab);
            setProfileOpen(true);
          }}
          onStartAi={() => startMatch('ai')}
          onStartLocal={() => startMatch('local')}
          onStartDemo={() => startMatch('demo')}
          onOpenOnline={() => setOnlineOpen(true)}
          onOpenFriends={() => {
            setFriendsTab(pendingFriendActionsCount > 0 ? 'requests' : 'friends');
            setFriendsOpen(true);
          }}
          pendingFriendActionsCount={pendingFriendActionsCount}
          onOpenCustom={() => setCustomOpen(true)}
          onOpenGuide={() => setGuideOpen(true)}
          onOpenAdmin={() => setAdminOpen(true)}
        />
      ) : (
        <div
          className={`max-w-[1320px] mx-auto px-3 sm:px-6 py-4 space-y-4 ${
            showStickmanArena ? 'pointer-events-none' : ''
          }`}
        >
          {/* Clean Minimal White Header Bar */}
          <header className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <button
                type="button"
                data-testid="hud-logo-trigger"
                onClick={() => {
                  const { next, triggered } = registerLogoTap(headerLogoTapRef.current);
                  headerLogoTapRef.current = next;
                  if (triggered) setAdminOpen(true);
                }}
                className="inline-flex items-center gap-2 font-display text-lg font-extrabold text-slate-900 whitespace-nowrap select-none bg-transparent border-0 p-0 focus:outline-none cursor-pointer"
              >
                <svg width="24" height="24" viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
                  <polygon points="32,2 62,56 2,56" fill="#F59E0B" stroke="#B45309" strokeWidth="3" />
                  <polygon points="32,12 52,50 12,50" fill="#065F46" />
                  <rect x="25" y="25" width="14" height="14" rx="2" fill="#FEF3C7" transform="rotate(45 32 32)" />
                </svg>
                {globalConfig.appTitle || 'DiceFight'}
              </button>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="text-xs sm:text-sm font-medium text-slate-600 truncate">
                {gameState.mode === 'ai'
                  ? `Vs Robot AI (${gameState.aiDifficulty})`
                  : gameState.mode === 'demo'
                  ? 'Guided Demo Tutor'
                  : gameState.mode === 'online'
                  ? `Online Room ${activeRoomCode ?? ''}`
                  : 'Local 2 Players'}
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="hidden sm:inline font-mono text-xs font-bold text-amber-700 tabular-nums whitespace-nowrap">
                {gameState.phase === 'coin_toss'
                  ? `Match Toss · First to ${gameState.config.targetWins} KOs`
                  : `Round ${gameState.roundNumber} · Clash ${gameState.turnNumber} · First to ${gameState.config.targetWins} KOs`}
              </span>
              {gameState.roundModifier !== 'standard' && (
                <span className="hidden md:inline-flex items-center gap-1 font-mono text-xs font-bold text-indigo-700 whitespace-nowrap">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  {modSpec.name}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {gameState.mode === 'online' && globalConfig.voiceChatEnabled && (
                <VoiceAudioHud
                  voiceEnabled={voiceEnabled}
                  micMode={micMode}
                  pttPressed={pttPressed}
                  deafened={deafened}
                  localSpeaking={voiceSnap.localSpeaking}
                  peerConnected={voiceSnap.peerConnected}
                  micPermission={voiceSnap.micPermission}
                  onToggleVoiceEnabled={handleToggleVoiceEnabled}
                  onCycleMicMode={handleCycleMicMode}
                  onToggleDeafen={handleToggleDeafen}
                  onPttHoldChange={handlePttHoldChange}
                />
              )}
              {isSupremeAdmin && (
                <button
                  type="button"
                  data-testid="hud-offline-admin-btn"
                  onClick={() => setOfflineSandboxOpen(true)}
                  aria-label={
                    gameState.mode === 'online'
                      ? 'Open Online Admin Sandbox'
                      : 'Open Offline Admin Sandbox'
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-900 text-xs font-semibold text-amber-300 transition-colors cursor-pointer whitespace-nowrap shadow-sm"
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  Admin
                </button>
              )}
              <button
                type="button"
                data-testid="hud-profile-btn"
                onClick={() => {
                  setProfileTab('overview');
                  setProfileOpen(true);
                }}
                aria-label="Open Duelist Profile and K/D Stats"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-semibold text-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <UserCheck className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                {profile ? `${formatKdRatio(profile.kills, profile.deaths)} K/D` : 'Profile'}
              </button>
              <button
                type="button"
                onClick={() => setLogOpen((prev) => !prev)}
                aria-label="Toggle Battle History Log"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  logOpen
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
                }`}
              >
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                Log
              </button>
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                aria-label="Open Rulebook and Skill Codex"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-semibold text-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                Codex
              </button>
              <button
                type="button"
                onClick={() => setCustomOpen(true)}
                aria-label="Open Custom Match Setup"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-semibold text-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                Rules
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setMuted(soundFx.toggleMute());
                }}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setScreen(screen === 'paused' ? 'playing' : 'paused');
                }}
                aria-label="Pause game"
                className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 transition-colors cursor-pointer"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Collapsible Battle Log Drawer */}
          {logOpen && (
            <section
              aria-label="Battle History Log"
              data-testid="battle-log-drawer"
              className="rounded-xl bg-slate-50 border-2 border-slate-300 p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-bold text-slate-900">
                  Match History ({gameState.log.length} Events)
                </span>
                <button
                  type="button"
                  onClick={() => setLogOpen(false)}
                  aria-label="Close battle log"
                  className="p-1 rounded-md text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1 text-xs font-mono">
                {gameState.log.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-baseline gap-2 py-1 border-b border-slate-200/70 last:border-0 text-slate-700"
                  >
                    <span className="text-slate-400 shrink-0">
                      R{entry.round}·C{entry.turn}
                    </span>
                    <span>{entry.text}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Online Waiting Lobby or Notice */}
          {gameState.mode === 'online' && activeRoomCode && roomStatus === 'waiting' && (
            <WaitingLobbyBanner
              code={activeRoomCode}
              challengedFriendName={challengedFriendName}
              onCancel={() => void handleLeaveArenaToTitle()}
            />
          )}

          {onlineNotice && (
            <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-2.5 text-xs text-amber-900 flex items-center justify-between gap-2">
              <span>{onlineNotice}</span>
              <button
                type="button"
                onClick={() => setOnlineNotice('')}
                className="text-amber-700 font-bold cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Chess.com-style Demo Tutor Strip */}
          {coachAdvice && (
            <section
              aria-label="Demo Tutor Coach"
              data-testid="demo-coach-panel"
              className="rounded-xl bg-slate-50 border-2 border-amber-300 p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-amber-800 font-display font-bold text-xs sm:text-sm min-w-0">
                  <GraduationCap className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">Demo Coach · {coachAdvice.phaseTitle}</span>
                </div>
                <span className="hidden sm:inline text-[11px] font-mono text-slate-500 whitespace-nowrap shrink-0">
                  Live Tactical Guide
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="leading-snug text-slate-800">
                    <span className="font-bold text-emerald-800">Do This: </span>
                    {coachAdvice.doTip}
                  </div>
                </div>
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="leading-snug text-slate-800">
                    <span className="font-bold text-rose-800">Avoid This: </span>
                    {coachAdvice.dontTip}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* STEP 0: 3D ORBIT CRICKET COIN FLIP SCREEN */}
          {showCoinToss ? (
            <div key="view-coin-toss" className="animate-panel-enter">
              <CoinToss3D
                state={gameState}
                canInteractCaller={canInteractCaller}
                myOnlineSeat={myOnlineSeat}
                onTossCoin={handleTossCoin}
                onClaimReward={handleClaimTossReward}
              />
            </div>
          ) : showDedicatedShop ? (
            /* STEP 1: DEDICATED WHITE SHOP SCREEN (After Coin Toss & After Every KO) */
            <div key={`view-shop-${gameState.turnSeat}`} className="animate-panel-enter">
              <ShopScreen
                state={gameState}
                isRollingShop={isRollingShop}
                coachHighlightCode={coachAdvice?.highlightCode}
                onSpinOne={handleSpinOne}
                onSpinAll={handleSpinAll}
                onRerollShop={handleRerollShop}
                onBuyOffer={handleBuyOffer}
                onUpgradeOwned={handleUpgradeOwned}
                onToggleActiveSkill={handleToggleActiveSkill}
                onShuffleActiveSkills={handleShuffleActiveSkills}
                onFinishShop={handleFinishShop}
              />
            </div>
          ) : (
            /* STEP 2: CRISP WHITE 4-QUADRANT BATTLE ARENA (Single-Action Pick + Stick-Figure Clash!) */
            <div key="view-battle" className="space-y-4 animate-panel-enter">
              <QuadrantBoard
                p1={gameState.players.p1}
                p2={gameState.players.p2}
                p1Profile={gameState.mode === 'online' && myOnlineSeat === 'p2' ? null : profile}
                targetWins={gameState.config.targetWins}
                phase={gameState.phase}
                selectedAttacks={gameState.selectedAttacks}
                readyForClash={gameState.readyForClash}
                canInteractP1={canInteractP1}
                canInteractP2={canInteractP2}
                hideP1Choice={hideP1Choice}
                hideP2Choice={hideP2Choice}
                coachHighlightCode={coachAdvice?.highlightCode}
                hitSeat={hitSeat}
                p1Speaking={p1Speaking}
                p2Speaking={p2Speaking}
                onSelectAttack={handleSelectAttack}
                onLockReady={gameState.mode === 'local' ? handleLockReady : undefined}
              />

              <BattleBar
                state={gameState}
                myOnlineSeat={myOnlineSeat}
                isRollingClash={showStickmanArena}
                onLockReady={handleLockReady}
                onNextClash={handleNextClash}
                onNextRoundShop={handleNextRoundShop}
              />
            </div>
          )}
        </div>
      )}

      {/* PAUSE MODAL */}
      {screen === 'paused' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Game Paused"
          className="fixed inset-0 z-40 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white border-2 border-slate-300 p-6 space-y-5 shadow-2xl text-slate-900 animate-modal-pop">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-bold text-slate-900">Match Paused</h2>
              <p className="text-xs font-mono text-slate-600 tabular-nums">
                Round {gameState.roundNumber} · {gameState.players.p1.name} {gameState.players.p1.wins}–
                {gameState.players.p2.wins} {gameState.players.p2.name}
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setScreen('playing')}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                Resume Match
              </button>
              <button
                type="button"
                onClick={handleRestartMatch}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300 font-semibold text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                {gameState.mode === 'online' ? 'Switch Online Room' : 'Restart Match'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setScreen('playing');
                  setGuideOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300 font-semibold text-sm cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-amber-600" aria-hidden="true" />
                Open Rulebook &amp; Codex
              </button>
              <button
                type="button"
                onClick={() => void handleLeaveArenaToTitle()}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-sm cursor-pointer"
              >
                <Home className="w-4 h-4" aria-hidden="true" />
                Return to Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY / GAME OVER MODAL WITH MATCH STATS */}
      {screen === 'gameover' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Match Results"
          className="fixed inset-0 z-40 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border-2 border-amber-400 p-6 space-y-5 shadow-2xl text-slate-900 animate-modal-pop">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0">
                <Trophy className="w-6 h-6 text-amber-600" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-extrabold text-slate-900">
                  {gameState.matchWinner === 'p1'
                    ? `${gameState.players.p1.name} Wins!`
                    : `${gameState.players.p2.name} Wins!`}
                </h2>
                <p className="text-xs text-slate-600">
                  Match completed in {gameState.roundNumber} round
                  {gameState.roundNumber === 1 ? '' : 's'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center font-mono tabular-nums">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <div className="text-[11px] text-slate-500">{gameState.players.p1.name}</div>
                <div className="text-xl font-extrabold text-amber-600 mt-0.5">
                  {gameState.players.p1.wins}
                </div>
                <div className="text-[10px] text-slate-500">KOs</div>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <div className="text-[11px] text-slate-500">Target</div>
                <div className="text-xl font-extrabold text-slate-900 mt-0.5">
                  {gameState.config.targetWins}
                </div>
                <div className="text-[10px] text-slate-500">KOs</div>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <div className="text-[11px] text-slate-500">{gameState.players.p2.name}</div>
                <div className="text-xl font-extrabold text-rose-600 mt-0.5">
                  {gameState.players.p2.wins}
                </div>
                <div className="text-[10px] text-slate-500">KOs</div>
              </div>
            </div>

            {/* Match K/D, Damage & MMR Telemetry */}
            {(() => {
              const seat: SeatId = gameState.mode === 'online' && myOnlineSeat === 'p2' ? 'p2' : 'p1';
              const sStats = gameState.seatStats?.[seat];
              const mKills = sStats?.kills ?? gameState.players[seat].wins;
              const mDeaths = sStats?.deaths ?? gameState.players[seat === 'p1' ? 'p2' : 'p1'].wins;
              const mKd = formatKdRatio(mKills, mDeaths);
              return (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-4 gap-2 text-center font-mono tabular-nums text-xs">
                    <div className="rounded-lg bg-slate-900 text-white p-2">
                      <div className="font-extrabold text-amber-400">{mKd}</div>
                      <div className="text-[10px] text-slate-300">Match K/D</div>
                    </div>
                    <div className="rounded-lg bg-slate-50 border border-slate-200 p-2">
                      <div className="font-extrabold text-rose-600">{sStats?.damageDealt ?? 0}</div>
                      <div className="text-[10px] text-slate-500">DMG Dealt</div>
                    </div>
                    <div className="rounded-lg bg-slate-50 border border-slate-200 p-2">
                      <div className="font-extrabold text-amber-600">{sStats?.clashesParried ?? 0}</div>
                      <div className="text-[10px] text-slate-500">Parries</div>
                    </div>
                    <div className="rounded-lg bg-slate-50 border border-slate-200 p-2">
                      <div className="font-extrabold text-slate-900">{gameState.stats.biggestRoll}</div>
                      <div className="text-[10px] text-slate-500">Top Roll</div>
                    </div>
                  </div>

                  {lastMatchRecap ? (
                    <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                      <div>
                        <span className="font-bold text-slate-900">
                          Career MMR: {lastMatchRecap.nextProfile.rating}{' '}
                        </span>
                        <span
                          className={`font-extrabold ${
                            lastMatchRecap.ratingDelta >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          ({lastMatchRecap.ratingDelta >= 0 ? `+${lastMatchRecap.ratingDelta}` : lastMatchRecap.ratingDelta})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileTab('overview');
                          setProfileOpen(true);
                        }}
                        className="font-sans font-bold text-amber-800 hover:text-amber-700 cursor-pointer"
                      >
                        Career K/D: {formatKdRatio(lastMatchRecap.nextProfile.kills, lastMatchRecap.nextProfile.deaths)} →
                      </button>
                    </div>
                  ) : (
                    !profile && (
                      <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-600">Sign in as Guest to save career K/D &amp; MMR.</span>
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={() => void handleGuestLogin()}
                          className="font-bold text-amber-700 hover:text-amber-600 cursor-pointer whitespace-nowrap"
                        >
                          Save as Guest
                        </button>
                      </div>
                    )
                  )}

                  {lastMatchRecap && lastMatchRecap.newlyUnlockedBadges.length > 0 && (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-3.5 py-2 text-xs text-emerald-900 flex items-center gap-2">
                      <Award className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                      <span>
                        <strong>Badge Unlocked:</strong>{' '}
                        {lastMatchRecap.newlyUnlockedBadges.map((b) => b.name).join(', ')}
                      </span>
                    </div>
                  )}

                  {lastMatchRecap && lastMatchRecap.newlyUnlockedCharms.length > 0 && (
                    <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2 text-xs text-amber-950 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                      <span>
                        <strong>Charm Unlocked:</strong>{' '}
                        {lastMatchRecap.newlyUnlockedCharms
                          .map((c) => `${c.name} (${c.shortPerk})`)
                          .join(', ')}
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}

            <p className="text-xs font-mono text-slate-700 bg-slate-50 rounded-xl p-3 border border-slate-200">
              {gameState.lastActionSummary}
            </p>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={handleRestartMatch}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer whitespace-nowrap"
              >
                {gameState.mode === 'online' ? (
                  <>
                    <Wifi className="w-4 h-4" aria-hidden="true" />
                    New Online Room
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    Play Again
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleLeaveArenaToTitle()}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300 font-semibold text-sm cursor-pointer whitespace-nowrap"
              >
                <Home className="w-4 h-4" aria-hidden="true" />
                Title Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}
      <GuidebookModal open={guideOpen} onClose={() => setGuideOpen(false)} />

      <ProfileModal
        open={profileOpen}
        initialTab={profileTab}
        profile={profile}
        recentMatches={recentMatches}
        leaderboard={leaderboard}
        authBusy={authBusy}
        authError={authError}
        anonymousAuthNotice={anonymousAuthNotice}
        charmsEnabled={globalConfig.charmsEnabled}
        onClose={() => setProfileOpen(false)}
        onDismissAuthError={() => setAuthError('')}
        onGuestLogin={handleGuestLogin}
        onOpenGuestAuth={(mode = 'register') => {
          setGuestAuthMode(mode);
          setGuestAuthOpen(true);
        }}
        onGoogleLogin={() => handleGoogleLogin().catch(() => {})}
        onUpgradeGuestToGoogle={() => handleUpgradeGuestToGoogle().catch(() => {})}
        onSignOut={handleSignOut}
        onSaveIdentity={handleSaveIdentity}
        onSelectCharm={handleSelectCharm}
        onSelectFinalKo={handleSelectFinalKo}
        onRefreshLeaderboard={handleRefreshLeaderboard}
        friendships={friendships}
        onSendFriendRequest={handleSendFriendRequest}
        onChallengeFriend={(friend) => handleChallengeFriend(friend, false)}
      />

      <CustomMatchModal
        open={customOpen}
        initialConfig={matchConfig}
        initialDifficulty={aiDifficulty}
        defaultP1Name={resolvedProfileName || undefined}
        onClose={() => setCustomOpen(false)}
        onLaunchMatch={({ mode, config, p1Name, p2Name, aiDifficulty: diff }) =>
          startMatch(mode, config, p1Name, p2Name, diff)
        }
        onApplyForOnline={(cfg) => {
          setMatchConfig(cfg);
          setCustomOpen(false);
          setOnlineOpen(true);
        }}
      />

      <OnlineRoomModal
        open={onlineOpen}
        user={user}
        guestSession={guestSession}
        profile={profile}
        authLoading={authLoading}
        config={matchConfig}
        initialJoinCode={initialRoomCode}
        isBanned={Boolean(profile?.isBanned)}
        banReason={profile?.banReason}
        maintenanceMode={globalConfig.maintenanceMode}
        isAdmin={isSupremeAdmin}
        onClose={() => setOnlineOpen(false)}
        onSignIn={async () => {
          await handleUpgradeGuestToGoogle();
        }}
        onQuickGuestSignIn={handleGuestLogin}
        onOpenGuestAuth={(mode = 'register') => {
          setGuestAuthMode(mode);
          setGuestAuthOpen(true);
        }}
        onSignOut={handleSignOut}
        onRoomEntered={(code, seat, enableVoice = false) => {
          enterOnlineRoomSession(code, seat, enableVoice);
        }}
        onOpenCustomSetup={() => {
          setOnlineOpen(false);
          setCustomOpen(true);
        }}
        onOpenFriends={() => {
          setOnlineOpen(false);
          setFriendsTab(pendingFriendActionsCount > 0 ? 'requests' : 'friends');
          setFriendsOpen(true);
        }}
      />

      <FriendsModal
        open={friendsOpen}
        initialTab={friendsTab}
        profile={profile}
        friendships={friendships}
        friendProfiles={friendProfiles}
        incomingChallenges={incomingChallenges}
        outgoingChallenges={outgoingChallenges}
        config={matchConfig}
        authBusy={authBusy}
        isBanned={Boolean(profile?.isBanned)}
        maintenanceMode={globalConfig.maintenanceMode}
        isAdmin={isSupremeAdmin}
        onClose={() => setFriendsOpen(false)}
        onQuickGuestSignIn={handleGuestLogin}
        onOpenGuestAuth={(mode = 'register') => {
          setGuestAuthMode(mode);
          setGuestAuthOpen(true);
        }}
        onGoogleLogin={() => handleGoogleLogin().catch(() => {})}
        onSearchDuelists={fetchSearchableDuelists}
        onSendFriendRequest={handleSendFriendRequest}
        onAcceptFriendRequest={(rec) => respondToFriendRequest(rec, 'accepted', profile)}
        onDeclineFriendRequest={(rec) => respondToFriendRequest(rec, 'declined', profile)}
        onRemoveFriendship={(rec) => removeFriendship(rec, profile)}
        onChallengeFriend={handleChallengeFriend}
        onAcceptChallenge={handleAcceptChallenge}
        onDeclineChallenge={handleDeclineChallenge}
        onCancelChallenge={handleCancelChallenge}
        onOpenCustomSetup={() => {
          setFriendsOpen(false);
          setCustomOpen(true);
        }}
      />

      <IncomingChallengeBanner
        challenges={incomingChallenges}
        onAccept={handleAcceptChallenge}
        onDecline={handleDeclineChallenge}
      />

      <GuestAuthModal
        open={guestAuthOpen}
        initialMode={guestAuthMode}
        busy={authBusy}
        onClose={() => setGuestAuthOpen(false)}
        onRegisterGuest={handleRegisterGuest}
        onLoginGuest={handleLoginGuest}
        onQuickGuest={handleGuestLogin}
      />

      <OfflineAdminSandboxModal
        open={offlineSandboxOpen && isSupremeAdmin}
        canAccess={isSupremeAdmin}
        defaultSeat={myOnlineSeat ?? 'p1'}
        gameState={gameState}
        cheats={offlineAdminCheats}
        onClose={() => setOfflineSandboxOpen(false)}
        onUpdateState={(next) => {
          if (!isSupremeAdmin) return;
          commitState(next);
        }}
        onUpdateCheats={setOfflineAdminCheats}
        onTriggerFinalKo={handleAdminTriggerFinalKo}
        onRestartMatch={handleRestartMatch}
      />

      <AdminPanelModal
        open={adminOpen}
        user={user}
        isSupremeAdmin={isSupremeAdmin}
        authBusy={authBusy}
        authError={authError}
        globalConfig={globalConfig}
        onClose={() => setAdminOpen(false)}
        onAdminGoogleSignIn={() => handleGoogleLogin().catch(() => {})}
        onSignOut={handleSignOut}
        onDismissAuthError={() => setAuthError('')}
        onGlobalConfigUpdated={(cfg) => {
          setGlobalConfig(cfg);
          setMatchConfig((prev) => ({
            ...prev,
            maxHealth: cfg.defaultMaxHealth,
            startingCredits: cfg.defaultStartingCredits,
            creditsPerTurn: cfg.defaultCreditsPerTurn,
            targetWins: cfg.defaultTargetWins,
            initialModifier: cfg.defaultRoundModifier,
            combatRules: {
              overwhelmChipDamage: cfg.overwhelmChipDamage,
              counterMinDamage: cfg.counterMinDamage,
              counterMaxDamage: cfg.counterMaxDamage,
            },
          }));
        }}
        onRefreshMyProfile={() => {
          if (user) {
            void loadOrCreateCloudProfile(user).then((p) => {
              setProfile(p);
              return hydrateCareerData(user, p);
            });
          }
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ApexDiceApp />
    </ErrorBoundary>
  );
}
