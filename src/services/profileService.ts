import {
  getRedirectResult,
  linkWithPopup,
  linkWithRedirect,
  signInAnonymously,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  AccountType,
  applyMatchToProfile,
  AppliedMatchResult,
  ArenaGlobalConfig,
  AvatarId,
  createDefaultProfile,
  DEFAULT_ARENA_GLOBAL_CONFIG,
  MatchHistoryEntry,
  MatchOutcomePayload,
  mergeLeaderboardEntries,
  PlayerProfile,
  sanitizeArenaGlobalConfig,
  sanitizeAvatarId,
  sanitizeDisplayName,
  TITLE_TAGS,
} from '../game/profileStats';

const LOCAL_PROFILE_KEY = 'apex_dice_local_guest_profile_v1';
const LOCAL_HISTORY_KEY = 'apex_dice_local_guest_history_v1';
const LOCAL_SESSION_FLAG = 'apex_dice_local_guest_active_v1';
const LOCAL_GUEST_UID = 'local_guest_duelist';

function readLocalProfile(): PlayerProfile | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    if (!parsed || typeof parsed.uid !== 'string') return null;
    const base = createDefaultProfile({
      uid: parsed.uid,
      displayName: parsed.displayName,
      accountType: parsed.accountType === 'google' ? 'google' : 'guest',
      avatarId: sanitizeAvatarId(parsed.avatarId ?? 'dice'),
    });
    return {
      ...base,
      ...parsed,
      isPublic: true,
      avatarId: sanitizeAvatarId(parsed.avatarId ?? base.avatarId),
      displayName: sanitizeDisplayName(parsed.displayName ?? '', base.displayName),
      titleTag: sanitizeDisplayName(parsed.titleTag ?? '', base.titleTag),
      unlockedBadges: Array.isArray(parsed.unlockedBadges) ? parsed.unlockedBadges.slice(0, 20) : [],
    };
  } catch {
    return null;
  }
}

function writeLocalProfile(profile: PlayerProfile): void {
  try {
    window.localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota issues
  }
}

function readLocalHistory(): MatchHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MatchHistoryEntry[];
    return Array.isArray(parsed) ? parsed.slice(0, 30) : [];
  } catch {
    return [];
  }
}

function writeLocalHistory(entries: MatchHistoryEntry[]): void {
  try {
    window.localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(entries.slice(0, 30)));
  } catch {
    // Ignore storage quota issues
  }
}

export function isLocalGuestSessionActive(): boolean {
  try {
    return window.localStorage.getItem(LOCAL_SESSION_FLAG) === '1';
  } catch {
    return false;
  }
}

function setLocalGuestSessionFlag(active: boolean): void {
  try {
    if (active) window.localStorage.setItem(LOCAL_SESSION_FLAG, '1');
    else window.localStorage.removeItem(LOCAL_SESSION_FLAG);
  } catch {
    // Ignore storage issues
  }
}

export function getOrCreateLocalGuestProfile(customName?: string): PlayerProfile {
  const existing = readLocalProfile();
  if (existing && existing.uid === LOCAL_GUEST_UID) {
    return existing;
  }
  const fresh = createDefaultProfile({
    uid: LOCAL_GUEST_UID,
    displayName: customName || 'Guest Duelist',
    accountType: 'guest',
    avatarId: 'dice',
  });
  writeLocalProfile(fresh);
  return fresh;
}

function sanitizeTitleTag(raw: string): string {
  const trimmed = raw.trim().slice(0, 40);
  return trimmed.length >= 1 ? trimmed : TITLE_TAGS[0];
}

function toFirestoreProfileFields(p: PlayerProfile) {
  return {
    uid: p.uid,
    displayName: sanitizeDisplayName(p.displayName, 'Arena Duelist'),
    titleTag: sanitizeTitleTag(p.titleTag),
    avatarId: sanitizeAvatarId(p.avatarId),
    accountType: (p.accountType === 'google' ? 'google' : 'guest') as AccountType,
    isPublic: p.isPublic !== false,
    rating: Math.max(100, Math.min(5000, Math.round(p.rating))),
    matchesPlayed: Math.max(0, Math.min(100000, Math.round(p.matchesPlayed))),
    matchesWon: Math.max(0, Math.min(100000, Math.round(p.matchesWon))),
    matchesLost: Math.max(0, Math.min(100000, Math.round(p.matchesLost))),
    kills: Math.max(0, Math.min(500000, Math.round(p.kills))),
    deaths: Math.max(0, Math.min(500000, Math.round(p.deaths))),
    clashesPlayed: Math.max(0, Math.min(1000000, Math.round(p.clashesPlayed))),
    clashesWon: Math.max(0, Math.min(1000000, Math.round(p.clashesWon))),
    clashesParried: Math.max(0, Math.min(1000000, Math.round(p.clashesParried))),
    totalDamageDealt: Math.max(0, Math.min(10000000, Math.round(p.totalDamageDealt))),
    totalDamageBlocked: Math.max(0, Math.min(10000000, Math.round(p.totalDamageBlocked))),
    totalHealed: Math.max(0, Math.min(10000000, Math.round(p.totalHealed))),
    biggestRoll: Math.max(0, Math.min(500, Math.round(p.biggestRoll))),
    bestWinStreak: Math.max(0, Math.min(500, Math.round(p.bestWinStreak))),
    currentWinStreak: Math.max(0, Math.min(500, Math.round(p.currentWinStreak))),
    coinTossWins: Math.max(0, Math.min(100000, Math.round(p.coinTossWins))),
    coinTossTotal: Math.max(0, Math.min(100000, Math.round(p.coinTossTotal))),
    favoriteSkill: (p.favoriteSkill || '0.0').slice(0, 10),
    unlockedBadges: p.unlockedBadges.slice(0, 20),
    isBanned: Boolean(p.isBanned),
    banReason: String(p.banReason ?? '').slice(0, 200),
    adminNote: String(p.adminNote ?? '').slice(0, 240),
    lastSeenMs: Math.max(0, Math.round(Number(p.lastSeenMs ?? Date.now()))),
    lastMode: String(p.lastMode ?? 'lobby').slice(0, 32) || 'lobby',
  };
}

function docToProfile(raw: Record<string, unknown>, fallbackUid: string): PlayerProfile {
  const accountType: AccountType = raw.accountType === 'google' ? 'google' : 'guest';
  const def = createDefaultProfile({ uid: fallbackUid, accountType });
  return {
    uid: typeof raw.uid === 'string' ? raw.uid : fallbackUid,
    displayName: sanitizeDisplayName(String(raw.displayName ?? ''), def.displayName),
    titleTag: sanitizeTitleTag(String(raw.titleTag ?? def.titleTag)),
    avatarId: sanitizeAvatarId(String(raw.avatarId ?? def.avatarId)),
    accountType,
    isPublic: raw.isPublic !== false,
    rating: Number(raw.rating ?? def.rating),
    matchesPlayed: Number(raw.matchesPlayed ?? 0),
    matchesWon: Number(raw.matchesWon ?? 0),
    matchesLost: Number(raw.matchesLost ?? 0),
    kills: Number(raw.kills ?? 0),
    deaths: Number(raw.deaths ?? 0),
    clashesPlayed: Number(raw.clashesPlayed ?? 0),
    clashesWon: Number(raw.clashesWon ?? 0),
    clashesParried: Number(raw.clashesParried ?? 0),
    totalDamageDealt: Number(raw.totalDamageDealt ?? 0),
    totalDamageBlocked: Number(raw.totalDamageBlocked ?? 0),
    totalHealed: Number(raw.totalHealed ?? 0),
    biggestRoll: Number(raw.biggestRoll ?? 0),
    bestWinStreak: Number(raw.bestWinStreak ?? 0),
    currentWinStreak: Number(raw.currentWinStreak ?? 0),
    coinTossWins: Number(raw.coinTossWins ?? 0),
    coinTossTotal: Number(raw.coinTossTotal ?? 0),
    favoriteSkill: String(raw.favoriteSkill ?? '0.0'),
    unlockedBadges: Array.isArray(raw.unlockedBadges) ? (raw.unlockedBadges as string[]) : [],
    isBanned: Boolean(raw.isBanned),
    banReason: String(raw.banReason ?? ''),
    adminNote: String(raw.adminNote ?? ''),
    lastSeenMs: Number(raw.lastSeenMs ?? 0),
    lastMode: String(raw.lastMode ?? 'lobby'),
  };
}

const pendingProfileLoads = new Map<string, Promise<PlayerProfile>>();

export function loadOrCreateCloudProfile(
  user: User,
  seedFromGuest?: PlayerProfile | null,
): Promise<PlayerProfile> {
  const existingPromise = pendingProfileLoads.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }
  const run = runLoadOrCreateCloudProfile(user, seedFromGuest).finally(() => {
    pendingProfileLoads.delete(user.uid);
  });
  pendingProfileLoads.set(user.uid, run);
  return run;
}

async function runLoadOrCreateCloudProfile(
  user: User,
  seedFromGuest?: PlayerProfile | null,
): Promise<PlayerProfile> {
  const path = `profiles/${user.uid}`;
  const ref = doc(db, 'profiles', user.uid);
  const accountType: AccountType = user.isAnonymous ? 'guest' : 'google';

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (snap.exists()) {
    const loaded = docToProfile(snap.data() as Record<string, unknown>, user.uid);
    // If the user upgraded from anonymous guest -> Google account, update accountType cleanly
    if (loaded.accountType !== accountType && !user.isAnonymous) {
      const upgraded: PlayerProfile = {
        ...loaded,
        accountType: 'google',
        displayName:
          loaded.displayName === 'Guest Duelist' && user.displayName
            ? sanitizeDisplayName(user.displayName.split(' ')[0] || user.displayName, loaded.displayName)
            : loaded.displayName,
      };
      try {
        await updateDoc(ref, {
          accountType: 'google',
          displayName: upgraded.displayName,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      return upgraded;
    }
    return loaded;
  }

  const baseName =
    seedFromGuest && seedFromGuest.displayName !== 'Guest Duelist'
      ? seedFromGuest.displayName
      : user.isAnonymous
      ? `Guest_${user.uid.slice(0, 4).toUpperCase()}`
      : user.displayName?.split(' ')[0] || user.displayName || 'Arena Duelist';

  const fresh: PlayerProfile = seedFromGuest
    ? {
        ...seedFromGuest,
        uid: user.uid,
        accountType,
        displayName: sanitizeDisplayName(baseName, 'Arena Duelist'),
      }
    : createDefaultProfile({
        uid: user.uid,
        displayName: baseName,
        accountType,
      });

  const safeFields = toFirestoreProfileFields(fresh);
  const { isBanned: _isBanned, banReason: _banReason, adminNote: _adminNote, ...createFields } =
    safeFields;

  try {
    await setDoc(ref, {
      ...createFields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    // If another tab or auth callback just created this doc concurrently, read it back cleanly
    try {
      const retrySnap = await getDoc(ref);
      if (retrySnap.exists()) {
        return docToProfile(retrySnap.data() as Record<string, unknown>, user.uid);
      }
    } catch {
      // Fall through to structured error reporting
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return fresh;
}

export interface GuestSignInResult {
  mode: 'cloud_guest' | 'local_guest';
  anonymousAuthDisabled: boolean;
  profile: PlayerProfile;
}

export async function signInAsGuest(): Promise<GuestSignInResult> {
  // Attempt real Firebase Anonymous Auth so Guest accounts register in Firebase & Admin Panel.
  // If Anonymous Auth is disabled in Firebase Console, fall back smoothly to Local Guest Mode.
  try {
    const cloudGuest = await tryCloudAnonymousSync();
    return {
      mode: 'cloud_guest',
      anonymousAuthDisabled: false,
      profile: cloudGuest,
    };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/admin-restricted-operation' ||
      code === 'auth/operation-not-allowed' ||
      code === 'auth/unauthorized-domain'
    ) {
      setLocalGuestSessionFlag(true);
      const localProfile = getOrCreateLocalGuestProfile();
      return {
        mode: 'local_guest',
        anonymousAuthDisabled: true,
        profile: localProfile,
      };
    }
    throw err;
  }
}

export async function tryCloudAnonymousSync(): Promise<PlayerProfile> {
  const cred = await signInAnonymously(auth);
  setLocalGuestSessionFlag(false);
  const localSeed = readLocalProfile();
  return loadOrCreateCloudProfile(
    cred.user,
    localSeed && localSeed.matchesPlayed > 0 ? localSeed : null,
  );
}

function isEmbeddedIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

export function getFirebaseAuthConsoleUrl(): string {
  return `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;
}

export function formatGoogleAuthError(error: unknown, hostnameOverride?: string): string {
  const code = (error as { code?: string })?.code ?? '';
  const host =
    hostnameOverride ??
    (typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'this domain');

  if (code === 'auth/unauthorized-domain') {
    return `Domain "${host}" is not authorized for Google Sign-In yet. Add "${host}" in Firebase Console → Project "${firebaseConfig.projectId}" → Authentication → Settings → Authorized domains, or click "Play as Guest" to play immediately.`;
  }
  if (code === 'auth/operation-not-allowed') {
    return `Google Sign-In is disabled in Firebase Console. Enable Google under Authentication → Sign-in method for project "${firebaseConfig.projectId}".`;
  }
  if (code === 'auth/popup-blocked') {
    return 'Sign-in popup was blocked by your browser. Please allow popups for this site or try again.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google Sign-In was canceled before completing.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while contacting Google Sign-In. Check your connection and try again.';
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed && typeof parsed.error === 'string') {
        return `Cloud profile sync blocked (${parsed.error}). Refresh and try again or sign in with Google.`;
      }
    } catch {
      // Not JSON; return standard message
    }
    return error.message;
  }
  return 'Unable to complete Google Sign-In right now. You can use "Play as Guest" anytime.';
}

export async function resolveGoogleRedirectResult(
  seedFromLocalGuest?: PlayerProfile | null,
): Promise<PlayerProfile | null> {
  const res = await getRedirectResult(auth);
  if (!res?.user) return null;
  setLocalGuestSessionFlag(false);
  return loadOrCreateCloudProfile(
    res.user,
    seedFromLocalGuest && seedFromLocalGuest.matchesPlayed > 0 ? seedFromLocalGuest : null,
  );
}

export function isRedirectInitiatedError(error: unknown): boolean {
  return (error as { code?: string })?.code === 'auth/redirect-initiated';
}

export async function signInWithGoogleAccount(
  seedFromLocalGuest?: PlayerProfile | null,
): Promise<PlayerProfile> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    setLocalGuestSessionFlag(false);
    return loadOrCreateCloudProfile(
      cred.user,
      seedFromLocalGuest && seedFromLocalGuest.matchesPlayed > 0 ? seedFromLocalGuest : null,
    );
  } catch (error) {
    const code = (error as { code?: string })?.code ?? '';
    if (
      (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-environment') &&
      !isEmbeddedIframe()
    ) {
      await signInWithRedirect(auth, googleProvider);
      const sentinel = new Error('Redirecting to Google Sign-In...') as Error & { code?: string };
      sentinel.code = 'auth/redirect-initiated';
      throw sentinel;
    }
    throw error;
  }
}

export async function upgradeGuestToGoogle(
  currentGuestProfile?: PlayerProfile | null,
): Promise<PlayerProfile> {
  const cur = auth.currentUser;
  if (cur && cur.isAnonymous) {
    try {
      const linked = await linkWithPopup(cur, googleProvider);
      setLocalGuestSessionFlag(false);
      return loadOrCreateCloudProfile(linked.user, currentGuestProfile);
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      if (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use') {
        return signInWithGoogleAccount(currentGuestProfile);
      }
      if (
        (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-environment') &&
        !isEmbeddedIframe()
      ) {
        await linkWithRedirect(cur, googleProvider);
        const sentinel = new Error('Redirecting to link your Google account...') as Error & { code?: string };
        sentinel.code = 'auth/redirect-initiated';
        throw sentinel;
      }
      throw error;
    }
  }
  return signInWithGoogleAccount(currentGuestProfile);
}

export async function signOutAccount(): Promise<void> {
  setLocalGuestSessionFlag(false);
  if (auth.currentUser) {
    await signOut(auth);
  }
}

export async function updateProfileIdentity(
  profile: PlayerProfile,
  user: User | null,
  updates: { displayName: string; titleTag: string; avatarId: AvatarId },
): Promise<PlayerProfile> {
  const next: PlayerProfile = {
    ...profile,
    displayName: sanitizeDisplayName(updates.displayName, profile.displayName),
    titleTag: sanitizeTitleTag(updates.titleTag),
    avatarId: sanitizeAvatarId(updates.avatarId),
  };

  if (profile.uid === LOCAL_GUEST_UID || !user) {
    writeLocalProfile(next);
    return next;
  }

  const path = `profiles/${profile.uid}`;
  try {
    await updateDoc(doc(db, 'profiles', profile.uid), {
      displayName: next.displayName,
      titleTag: next.titleTag,
      avatarId: next.avatarId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return next;
}

export async function recordMatchOutcomeToProfile(
  profile: PlayerProfile,
  user: User | null,
  payload: MatchOutcomePayload,
): Promise<AppliedMatchResult> {
  const applied = applyMatchToProfile(profile, payload);

  if (profile.uid === LOCAL_GUEST_UID || !user) {
    writeLocalProfile(applied.nextProfile);
    const prevHist = readLocalHistory();
    writeLocalHistory([applied.historyEntry, ...prevHist]);
    return applied;
  }

  const profilePath = `profiles/${profile.uid}`;
  const fields = toFirestoreProfileFields(applied.nextProfile);
  try {
    await updateDoc(doc(db, 'profiles', profile.uid), {
      rating: fields.rating,
      matchesPlayed: fields.matchesPlayed,
      matchesWon: fields.matchesWon,
      matchesLost: fields.matchesLost,
      kills: fields.kills,
      deaths: fields.deaths,
      clashesPlayed: fields.clashesPlayed,
      clashesWon: fields.clashesWon,
      clashesParried: fields.clashesParried,
      totalDamageDealt: fields.totalDamageDealt,
      totalDamageBlocked: fields.totalDamageBlocked,
      totalHealed: fields.totalHealed,
      biggestRoll: fields.biggestRoll,
      bestWinStreak: fields.bestWinStreak,
      currentWinStreak: fields.currentWinStreak,
      coinTossWins: fields.coinTossWins,
      coinTossTotal: fields.coinTossTotal,
      favoriteSkill: fields.favoriteSkill,
      unlockedBadges: fields.unlockedBadges,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, profilePath);
  }

  const matchPath = `profiles/${profile.uid}/matches/${applied.historyEntry.matchId}`;
  try {
    await setDoc(doc(db, 'profiles', profile.uid, 'matches', applied.historyEntry.matchId), {
      matchId: applied.historyEntry.matchId,
      ownerUid: profile.uid,
      mode: applied.historyEntry.mode,
      opponentName: applied.historyEntry.opponentName,
      won: applied.historyEntry.won,
      kills: applied.historyEntry.kills,
      deaths: applied.historyEntry.deaths,
      damageDealt: applied.historyEntry.damageDealt,
      damageBlocked: applied.historyEntry.damageBlocked,
      biggestRoll: applied.historyEntry.biggestRoll,
      ratingAfter: applied.historyEntry.ratingAfter,
      ratingDelta: applied.historyEntry.ratingDelta,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, matchPath);
  }

  return applied;
}

export async function fetchRecentMatches(
  profile: PlayerProfile,
  user: User | null,
): Promise<MatchHistoryEntry[]> {
  if (profile.uid === LOCAL_GUEST_UID || !user) {
    return readLocalHistory();
  }

  const path = `profiles/${profile.uid}/matches`;
  try {
    const q = query(
      collection(db, 'profiles', profile.uid, 'matches'),
      where('ownerUid', '==', profile.uid),
      orderBy('createdAt', 'desc'),
      limit(20),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const ts = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
      return {
        matchId: String(data.matchId ?? d.id),
        ownerUid: String(data.ownerUid ?? profile.uid),
        mode: (data.mode as MatchHistoryEntry['mode']) ?? 'ai',
        opponentName: String(data.opponentName ?? 'Arena Rival'),
        won: Boolean(data.won),
        kills: Number(data.kills ?? 0),
        deaths: Number(data.deaths ?? 0),
        damageDealt: Number(data.damageDealt ?? 0),
        damageBlocked: Number(data.damageBlocked ?? 0),
        biggestRoll: Number(data.biggestRoll ?? 0),
        ratingAfter: Number(data.ratingAfter ?? 1000),
        ratingDelta: Number(data.ratingDelta ?? 0),
        createdAtMs: ts,
      };
    });
  } catch (error) {
    console.warn(`Unable to load match history from ${path}:`, error);
    return [];
  }
}

export async function fetchArenaLeaderboard(
  user: User | null,
  activeProfile: PlayerProfile | null,
): Promise<PlayerProfile[]> {
  if (!user) {
    return mergeLeaderboardEntries([], activeProfile);
  }
  const path = 'profiles';
  try {
    const q = query(
      collection(db, 'profiles'),
      where('isPublic', '==', true),
      orderBy('rating', 'desc'),
      limit(20),
    );
    const snap = await getDocs(q);
    const cloudProfiles = snap.docs.map((d) =>
      docToProfile(d.data() as Record<string, unknown>, d.id),
    );
    return mergeLeaderboardEntries(cloudProfiles, activeProfile);
  } catch (error) {
    console.warn(`Leaderboard fallback for ${path}:`, error);
    return mergeLeaderboardEntries([], activeProfile);
  }
}

export async function updateProfilePresence(
  profile: PlayerProfile | null,
  user: User | null,
  mode: string,
): Promise<void> {
  if (!profile || !user || profile.uid === LOCAL_GUEST_UID || profile.isBanned) return;
  try {
    await updateDoc(doc(db, 'profiles', profile.uid), {
      lastSeenMs: Date.now(),
      lastMode: mode.slice(0, 32) || 'lobby',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking presence update
  }
}

export async function fetchAllFirebaseProfilesAdmin(): Promise<PlayerProfile[]> {
  const path = 'profiles';
  try {
    const q = query(collection(db, 'profiles'), orderBy('updatedAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToProfile(d.data() as Record<string, unknown>, d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updatePlayerProfileAdmin(
  targetUid: string,
  nextProfile: PlayerProfile,
): Promise<PlayerProfile> {
  const path = `profiles/${targetUid}`;
  const safe = toFirestoreProfileFields({ ...nextProfile, uid: targetUid });
  try {
    await updateDoc(doc(db, 'profiles', targetUid), {
      displayName: safe.displayName,
      titleTag: safe.titleTag,
      avatarId: safe.avatarId,
      isPublic: safe.isPublic,
      rating: safe.rating,
      matchesPlayed: safe.matchesPlayed,
      matchesWon: safe.matchesWon,
      matchesLost: safe.matchesLost,
      kills: safe.kills,
      deaths: safe.deaths,
      clashesPlayed: safe.clashesPlayed,
      clashesWon: safe.clashesWon,
      clashesParried: safe.clashesParried,
      totalDamageDealt: safe.totalDamageDealt,
      totalDamageBlocked: safe.totalDamageBlocked,
      totalHealed: safe.totalHealed,
      biggestRoll: safe.biggestRoll,
      bestWinStreak: safe.bestWinStreak,
      currentWinStreak: safe.currentWinStreak,
      coinTossWins: safe.coinTossWins,
      coinTossTotal: safe.coinTossTotal,
      favoriteSkill: safe.favoriteSkill,
      unlockedBadges: safe.unlockedBadges,
      isBanned: safe.isBanned,
      banReason: safe.banReason,
      adminNote: safe.adminNote,
      updatedAt: serverTimestamp(),
    });
    return { ...nextProfile, ...safe };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePlayerProfileAdmin(targetUid: string): Promise<void> {
  const path = `profiles/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'profiles', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchArenaGlobalConfig(): Promise<ArenaGlobalConfig> {
  const path = 'arenaConfig/global';
  try {
    const snap = await getDoc(doc(db, 'arenaConfig', 'global'));
    if (!snap.exists()) return DEFAULT_ARENA_GLOBAL_CONFIG;
    return sanitizeArenaGlobalConfig(snap.data() as Partial<ArenaGlobalConfig>);
  } catch (error) {
    console.warn(`Unable to load ${path}:`, error);
    return DEFAULT_ARENA_GLOBAL_CONFIG;
  }
}

export async function saveArenaGlobalConfig(
  cfg: Partial<ArenaGlobalConfig>,
  adminEmail: string,
): Promise<ArenaGlobalConfig> {
  const path = 'arenaConfig/global';
  const safe = sanitizeArenaGlobalConfig({
    ...cfg,
    updatedBy: adminEmail.slice(0, 80),
    updatedAtMs: Date.now(),
  });
  try {
    await setDoc(doc(db, 'arenaConfig', 'global'), {
      announcementBanner: safe.announcementBanner,
      maintenanceMode: safe.maintenanceMode,
      allowGuestCloudSync: safe.allowGuestCloudSync,
      defaultMaxHealth: safe.defaultMaxHealth,
      defaultStartingCredits: safe.defaultStartingCredits,
      defaultCreditsPerTurn: safe.defaultCreditsPerTurn,
      defaultTargetWins: safe.defaultTargetWins,
      updatedBy: safe.updatedBy,
      updatedAtMs: safe.updatedAtMs,
      updatedAt: serverTimestamp(),
    });
    return safe;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
