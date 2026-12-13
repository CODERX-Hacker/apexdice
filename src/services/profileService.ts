import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  linkWithPopup,
  linkWithRedirect,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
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
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  deriveGuestCredentials,
  generateHexSalt,
  generateQuickGuestCredentials,
  GuestSessionState,
  normalizeGuestUsername,
  validateGuestPassword,
  validateGuestUsernameInput,
} from '../game/guestAuth';
import {
  AccountType,
  applyMatchToProfile,
  AppliedMatchResult,
  ArenaGlobalConfig,
  AvatarId,
  buildMaxedProfileStats,
  createDefaultProfile,
  DEFAULT_ARENA_GLOBAL_CONFIG,
  FINAL_KO_CATALOG,
  getCharmSpec,
  getFinalKoSpec,
  isFirebaseAdminUser,
  MatchHistoryEntry,
  MatchOutcomePayload,
  mergeLeaderboardEntries,
  NameStyleId,
  normalizeFinalKoId,
  normalizeFinalKoList,
  OWNER_DISPLAY_NAME,
  PlayerProfile,
  sanitizeArenaGlobalConfig,
  sanitizeAvatarId,
  sanitizeDisplayName,
  sanitizeNameStyle,
  sanitizeRole,
  TITLE_TAGS,
} from '../game/profileStats';

const LOCAL_PROFILE_KEY = 'apex_dice_local_guest_profile_v1';
const LOCAL_HISTORY_KEY = 'apex_dice_local_guest_history_v1';
const LOCAL_SESSION_FLAG = 'apex_dice_local_guest_active_v1';
const CLOUD_GUEST_SESSION_KEY = 'apex_dice_cloud_guest_session_v1';
const QUICK_GUEST_CREDS_KEY = 'apex_dice_quick_guest_creds_v1';
const LOCAL_GUEST_UID = 'local_guest_duelist';

export interface CloudActorIdentity {
  uid: string;
  displayName: string;
  accountType: AccountType;
  guestSecret: string | null;
}

export function getActiveGuestSession(): GuestSessionState | null {
  try {
    const raw = window.localStorage.getItem(CLOUD_GUEST_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GuestSessionState>;
    if (
      typeof parsed.uid === 'string' &&
      /^guest_[a-z0-9_]{3,24}$/.test(parsed.uid) &&
      typeof parsed.authSecret === 'string' &&
      /^[a-f0-9]{64}$/.test(parsed.authSecret) &&
      typeof parsed.username === 'string' &&
      typeof parsed.usernameKey === 'string'
    ) {
      return {
        uid: parsed.uid,
        username: parsed.username,
        usernameKey: parsed.usernameKey,
        authSecret: parsed.authSecret,
        authMode: 'firestore_guest',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveActiveGuestSession(session: GuestSessionState | null): void {
  try {
    if (session) {
      window.localStorage.setItem(CLOUD_GUEST_SESSION_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(CLOUD_GUEST_SESSION_KEY);
    }
  } catch {
    // Ignore storage issues
  }
}

export function getActiveActorIdentity(user: User | null): CloudActorIdentity | null {
  if (user) {
    return {
      uid: user.uid,
      displayName:
        user.displayName?.split(' ')[0] ||
        user.displayName ||
        (user.isAnonymous ? `Guest_${user.uid.slice(0, 4).toUpperCase()}` : 'Duelist'),
      accountType: user.isAnonymous || user.email?.endsWith('@guest.apexdice.app') ? 'guest' : 'google',
      guestSecret: null,
    };
  }
  const guest = getActiveGuestSession();
  if (guest) {
    return {
      uid: guest.uid,
      displayName: guest.username,
      accountType: 'guest',
      guestSecret: guest.authSecret,
    };
  }
  return null;
}

function readLocalProfile(): PlayerProfile | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    if (!parsed || typeof parsed.uid !== 'string') return null;
    const role = sanitizeRole(parsed.role);
    const base = createDefaultProfile({
      uid: parsed.uid,
      displayName: parsed.displayName,
      accountType: parsed.accountType === 'google' ? 'google' : 'guest',
      avatarId: sanitizeAvatarId(parsed.avatarId ?? 'dice', role === 'admin'),
      role,
      nameStyle: sanitizeNameStyle(parsed.nameStyle),
    });
    return {
      ...base,
      ...parsed,
      isPublic: true,
      role,
      nameStyle: sanitizeNameStyle(parsed.nameStyle),
      avatarId: sanitizeAvatarId(parsed.avatarId ?? base.avatarId, role === 'admin'),
      displayName: sanitizeDisplayName(parsed.displayName ?? '', base.displayName),
      titleTag: sanitizeDisplayName(parsed.titleTag ?? '', base.titleTag),
      unlockedBadges: Array.isArray(parsed.unlockedBadges) ? parsed.unlockedBadges.slice(0, 20) : [],
      unlockedCharms: Array.isArray(parsed.unlockedCharms) ? parsed.unlockedCharms.slice(0, 12) : [],
      equippedCharmId:
        typeof parsed.equippedCharmId === 'string' && getCharmSpec(parsed.equippedCharmId)
          ? parsed.equippedCharmId
          : null,
      unlockedFinalKos: normalizeFinalKoList(parsed.unlockedFinalKos),
      equippedFinalKoId: normalizeFinalKoId(parsed.equippedFinalKoId),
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
  const role = sanitizeRole(p.role);
  return {
    uid: p.uid,
    displayName: sanitizeDisplayName(p.displayName, 'Arena Duelist'),
    titleTag: sanitizeTitleTag(p.titleTag),
    nameStyle: sanitizeNameStyle(p.nameStyle),
    role,
    avatarId: sanitizeAvatarId(p.avatarId, role === 'admin'),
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
    unlockedCharms: (p.unlockedCharms ?? []).slice(0, 12),
    equippedCharmId: getCharmSpec(p.equippedCharmId)?.id ?? null,
    unlockedFinalKos: normalizeFinalKoList(p.unlockedFinalKos),
    equippedFinalKoId: normalizeFinalKoId(p.equippedFinalKoId),
    isBanned: Boolean(p.isBanned),
    banReason: String(p.banReason ?? '').slice(0, 200),
    adminNote: String(p.adminNote ?? '').slice(0, 240),
    lastSeenMs: Math.max(0, Math.round(Number(p.lastSeenMs ?? Date.now()))),
    lastMode: String(p.lastMode ?? 'lobby').slice(0, 32) || 'lobby',
  };
}

function docToProfile(raw: Record<string, unknown>, fallbackUid: string): PlayerProfile {
  const accountType: AccountType = raw.accountType === 'google' ? 'google' : 'guest';
  const role = sanitizeRole(typeof raw.role === 'string' ? raw.role : 'player');
  const def = createDefaultProfile({ uid: fallbackUid, accountType, role });
  return {
    uid: typeof raw.uid === 'string' ? raw.uid : fallbackUid,
    displayName: sanitizeDisplayName(String(raw.displayName ?? ''), def.displayName),
    titleTag: sanitizeTitleTag(String(raw.titleTag ?? def.titleTag)),
    nameStyle: sanitizeNameStyle(typeof raw.nameStyle === 'string' ? raw.nameStyle : 'default'),
    role,
    avatarId: sanitizeAvatarId(String(raw.avatarId ?? def.avatarId), role === 'admin'),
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
    unlockedCharms: Array.isArray(raw.unlockedCharms) ? (raw.unlockedCharms as string[]).slice(0, 12) : [],
    equippedCharmId:
      typeof raw.equippedCharmId === 'string' && getCharmSpec(raw.equippedCharmId)
        ? raw.equippedCharmId
        : null,
    unlockedFinalKos: normalizeFinalKoList(raw.unlockedFinalKos),
    equippedFinalKoId: normalizeFinalKoId(
      typeof raw.equippedFinalKoId === 'string' ? raw.equippedFinalKoId : null,
    ),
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
  const isPasswordGuest = Boolean(user.email?.endsWith('@guest.apexdice.app'));
  const accountType: AccountType = user.isAnonymous || isPasswordGuest ? 'guest' : 'google';

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const isOwnerAdmin = isFirebaseAdminUser(user);

  if (snap.exists()) {
    const loaded = docToProfile(snap.data() as Record<string, unknown>, user.uid);
    if (isOwnerAdmin) {
      const ownerLabel =
        loaded.displayName && !loaded.displayName.toLowerCase().includes('@') && loaded.displayName !== 'Arena Duelist'
          ? loaded.displayName
          : OWNER_DISPLAY_NAME;
      const maxed = buildMaxedProfileStats(
        { ...loaded, accountType: 'google', role: 'admin' },
        ownerLabel,
        { asAdminOwner: true, preserveEquipped: true },
      );
      const needsSync =
        loaded.rating < 2950 ||
        loaded.role !== 'admin' ||
        loaded.unlockedCharms.length < maxed.unlockedCharms.length ||
        (loaded.unlockedFinalKos?.length ?? 0) < (maxed.unlockedFinalKos?.length ?? FINAL_KO_CATALOG.length) ||
        loaded.unlockedBadges.length < maxed.unlockedBadges.length ||
        loaded.displayName !== maxed.displayName;
      if (needsSync) {
        const safe = toFirestoreProfileFields(maxed);
        try {
          await updateDoc(ref, {
            displayName: safe.displayName,
            titleTag: safe.titleTag,
            nameStyle: safe.nameStyle,
            role: safe.role,
            avatarId: safe.avatarId,
            accountType: safe.accountType,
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
            unlockedCharms: safe.unlockedCharms,
            equippedCharmId: safe.equippedCharmId,
            unlockedFinalKos: safe.unlockedFinalKos,
            equippedFinalKoId: safe.equippedFinalKoId,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
      return maxed;
    }

    if (loaded.accountType !== accountType && accountType === 'google') {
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

  const baseName = isOwnerAdmin
    ? OWNER_DISPLAY_NAME
    : seedFromGuest && seedFromGuest.displayName !== 'Guest Duelist'
    ? seedFromGuest.displayName
    : user.isAnonymous
    ? `Guest_${user.uid.slice(0, 4).toUpperCase()}`
    : isPasswordGuest
    ? user.displayName || user.email?.split('@')[0] || 'Guest Duelist'
    : user.displayName?.split(' ')[0] || user.displayName || 'Arena Duelist';

  const baseProfile: PlayerProfile = seedFromGuest
    ? {
        ...seedFromGuest,
        uid: user.uid,
        accountType,
        role: isOwnerAdmin ? 'admin' : 'player',
        displayName: sanitizeDisplayName(baseName, 'Arena Duelist'),
      }
    : createDefaultProfile({
        uid: user.uid,
        displayName: baseName,
        accountType,
        role: isOwnerAdmin ? 'admin' : 'player',
      });

  const fresh: PlayerProfile = isOwnerAdmin
    ? buildMaxedProfileStats(baseProfile, OWNER_DISPLAY_NAME, { asAdminOwner: true })
    : baseProfile;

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

export async function loadCloudGuestProfile(session: GuestSessionState): Promise<PlayerProfile | null> {
  const ref = doc(db, 'profiles', session.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return docToProfile(snap.data() as Record<string, unknown>, session.uid);
    }
  } catch {
    return null;
  }
  return null;
}

export interface GuestPasswordAuthResult {
  profile: PlayerProfile;
  guestSession: GuestSessionState | null;
  mode: 'firebase_password' | 'firestore_guest';
}

export async function registerGuestWithPassword(
  rawUsername: string,
  password: string,
  seedFromLocal?: PlayerProfile | null,
): Promise<GuestPasswordAuthResult> {
  const userErr = validateGuestUsernameInput(rawUsername);
  if (userErr) throw new Error(userErr);
  const passErr = validateGuestPassword(password);
  if (passErr) throw new Error(passErr);

  const norm = normalizeGuestUsername(rawUsername);
  if (!norm) {
    throw new Error('Username must be 3 to 24 letters, numbers, or underscores.');
  }

  // Check if username is already registered in Firestore guestAccounts
  const guestAccountRef = doc(db, 'guestAccounts', norm.usernameKey);
  const existingAccountSnap = await getDoc(guestAccountRef).catch(() => null);
  if (existingAccountSnap?.exists()) {
    throw new Error(
      `Guest username "${norm.username}" already exists. Switch to Sign In or choose another username.`,
    );
  }

  // Try Firebase Email/Password Auth first if enabled in Firebase Console
  try {
    const cred = await createUserWithEmailAndPassword(auth, norm.syntheticEmail, password);
    await updateProfile(cred.user, { displayName: norm.username }).catch(() => {});
    saveActiveGuestSession(null);
    setLocalGuestSessionFlag(false);
    const loaded = await loadOrCreateCloudProfile(cred.user, {
      ...(seedFromLocal ?? createDefaultProfile({ uid: cred.user.uid, displayName: norm.username, accountType: 'guest' })),
      displayName: norm.username,
      accountType: 'guest',
    });
    return { profile: loaded, guestSession: null, mode: 'firebase_password' };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/email-already-in-use') {
      throw new Error(
        `Guest username "${norm.username}" already exists. Switch to Sign In or choose another username.`,
      );
    }
    if (
      code !== 'auth/operation-not-allowed' &&
      code !== 'auth/admin-restricted-operation' &&
      code !== 'auth/unauthorized-domain'
    ) {
      throw err;
    }
  }

  // Fallback: Create PBKDF2-protected Guest Account + Profile directly in Firebase Firestore
  if (auth.currentUser) {
    await signOut(auth).catch(() => {});
  }
  const salt = generateHexSalt(16);
  const { passwordHash, authSecret } = await deriveGuestCredentials(password, salt);

  const seed = seedFromLocal && seedFromLocal.matchesPlayed > 0 ? seedFromLocal : null;
  const fresh: PlayerProfile = seed
    ? {
        ...seed,
        uid: norm.uid,
        accountType: 'guest',
        isPublic: true,
        displayName: norm.username,
      }
    : createDefaultProfile({
        uid: norm.uid,
        displayName: norm.username,
        accountType: 'guest',
        avatarId: 'dice',
      });

  const safeFields = toFirestoreProfileFields(fresh);
  const { isBanned: _b, banReason: _br, adminNote: _an, ...createFields } = safeFields;

  try {
    const batch = writeBatch(db);
    batch.set(guestAccountRef, {
      usernameKey: norm.usernameKey,
      username: norm.username,
      uid: norm.uid,
      salt,
      passwordHash,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'guestSecrets', norm.uid), {
      uid: norm.uid,
      secret: authSecret,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'guestProofs', norm.uid), {
      uid: norm.uid,
      secret: authSecret,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'profiles', norm.uid), {
      ...createFields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `guestAccounts/${norm.usernameKey}`);
  }

  const session: GuestSessionState = {
    uid: norm.uid,
    username: norm.username,
    usernameKey: norm.usernameKey,
    authSecret,
    authMode: 'firestore_guest',
  };
  saveActiveGuestSession(session);
  setLocalGuestSessionFlag(false);
  return { profile: fresh, guestSession: session, mode: 'firestore_guest' };
}

export async function loginGuestWithPassword(
  rawUsername: string,
  password: string,
): Promise<GuestPasswordAuthResult> {
  const userErr = validateGuestUsernameInput(rawUsername);
  if (userErr) throw new Error(userErr);
  const passErr = validateGuestPassword(password);
  if (passErr) throw new Error(passErr);

  const norm = normalizeGuestUsername(rawUsername);
  if (!norm) {
    throw new Error('Username must be 3 to 24 letters, numbers, or underscores.');
  }

  // 1. Check Firestore guestAccounts first
  const guestAccountRef = doc(db, 'guestAccounts', norm.usernameKey);
  const accountSnap = await getDoc(guestAccountRef).catch(() => null);
  if (accountSnap && accountSnap.exists()) {
    const data = accountSnap.data() as {
      username: string;
      usernameKey: string;
      uid: string;
      salt: string;
      passwordHash: string;
    };
    const { passwordHash, authSecret } = await deriveGuestCredentials(password, data.salt);
    if (passwordHash !== data.passwordHash) {
      throw new Error(`Incorrect password for guest "${data.username}".`);
    }

    if (auth.currentUser) {
      await signOut(auth).catch(() => {});
    }
    const session: GuestSessionState = {
      uid: data.uid,
      username: data.username,
      usernameKey: data.usernameKey,
      authSecret,
      authMode: 'firestore_guest',
    };
    saveActiveGuestSession(session);
    setLocalGuestSessionFlag(false);

    const profileRef = doc(db, 'profiles', data.uid);
    const profSnap = await getDoc(profileRef).catch(() => null);
    if (profSnap && profSnap.exists()) {
      const loaded = docToProfile(profSnap.data() as Record<string, unknown>, data.uid);
      return { profile: loaded, guestSession: session, mode: 'firestore_guest' };
    }

    // Re-create missing profile atomically if admin wiped profile only
    const fresh = createDefaultProfile({
      uid: data.uid,
      displayName: data.username,
      accountType: 'guest',
      avatarId: 'dice',
    });
    const safeFields = toFirestoreProfileFields(fresh);
    const { isBanned: _b, banReason: _br, adminNote: _an, ...createFields } = safeFields;
    const batch = writeBatch(db);
    batch.set(doc(db, 'guestProofs', data.uid), {
      uid: data.uid,
      secret: authSecret,
      updatedAt: serverTimestamp(),
    });
    batch.set(profileRef, {
      ...createFields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { profile: fresh, guestSession: session, mode: 'firestore_guest' };
  }

  // 2. Otherwise try Firebase Auth Email/Password
  try {
    const cred = await signInWithEmailAndPassword(auth, norm.syntheticEmail, password);
    saveActiveGuestSession(null);
    setLocalGuestSessionFlag(false);
    const loaded = await loadOrCreateCloudProfile(cred.user);
    return { profile: loaded, guestSession: null, mode: 'firebase_password' };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      throw new Error(`Incorrect password or unknown guest username "${norm.username}".`);
    }
    if (
      code === 'auth/user-not-found' ||
      code === 'auth/operation-not-allowed' ||
      code === 'auth/admin-restricted-operation'
    ) {
      throw new Error(
        `Guest account "${norm.username}" was not found. Use "Create Guest" to register it.`,
      );
    }
    throw err;
  }
}

export interface GuestSignInResult {
  mode: 'cloud_guest' | 'local_guest';
  anonymousAuthDisabled: boolean;
  profile: PlayerProfile;
  guestSession: GuestSessionState | null;
}

export async function signInAsGuest(): Promise<GuestSignInResult> {
  // 1. Reuse existing Firestore guest session if already saved
  const existingSession = getActiveGuestSession();
  if (existingSession) {
    const existingProfile = await loadCloudGuestProfile(existingSession);
    if (existingProfile) {
      return {
        mode: 'cloud_guest',
        anonymousAuthDisabled: false,
        profile: existingProfile,
        guestSession: existingSession,
      };
    }
  }

  // 2. Try Firebase Anonymous Auth if enabled in Console
  try {
    const cloudGuest = await tryCloudAnonymousSync();
    return {
      mode: 'cloud_guest',
      anonymousAuthDisabled: false,
      profile: cloudGuest,
      guestSession: null,
    };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code !== 'auth/admin-restricted-operation' &&
      code !== 'auth/operation-not-allowed' &&
      code !== 'auth/unauthorized-domain'
    ) {
      throw err;
    }
  }

  // 3. Auto-provision or resume a persistent Firebase Guest account in Firestore
  try {
    let savedCreds: { username: string; password: string } | null = null;
    try {
      const raw = window.localStorage.getItem(QUICK_GUEST_CREDS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { username?: string; password?: string };
        if (parsed.username && parsed.password) {
          savedCreds = { username: parsed.username, password: parsed.password };
        }
      }
    } catch {
      savedCreds = null;
    }

    if (savedCreds) {
      try {
        const res = await loginGuestWithPassword(savedCreds.username, savedCreds.password);
        return {
          mode: 'cloud_guest',
          anonymousAuthDisabled: false,
          profile: res.profile,
          guestSession: res.guestSession,
        };
      } catch {
        // Account removed by admin; generate a fresh one below
      }
    }

    const freshCreds = generateQuickGuestCredentials();
    const localSeed = readLocalProfile();
    const res = await registerGuestWithPassword(
      freshCreds.username,
      freshCreds.password,
      localSeed && localSeed.matchesPlayed > 0 ? localSeed : null,
    );
    try {
      window.localStorage.setItem(QUICK_GUEST_CREDS_KEY, JSON.stringify(freshCreds));
    } catch {
      // Ignore storage errors
    }
    return {
      mode: 'cloud_guest',
      anonymousAuthDisabled: false,
      profile: res.profile,
      guestSession: res.guestSession,
    };
  } catch {
    setLocalGuestSessionFlag(true);
    const localProfile = getOrCreateLocalGuestProfile();
    return {
      mode: 'local_guest',
      anonymousAuthDisabled: true,
      profile: localProfile,
      guestSession: null,
    };
  }
}

export async function tryCloudAnonymousSync(): Promise<PlayerProfile> {
  const cred = await signInAnonymously(auth);
  saveActiveGuestSession(null);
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
    return `Domain "${host}" is not authorized for Google Sign-In yet. Add "${host}" in Firebase Console → Project "${firebaseConfig.projectId}" → Authentication → Settings → Authorized domains, or sign in with a Guest Username & Password.`;
  }
  if (code === 'auth/operation-not-allowed') {
    return `Google Sign-In is disabled in Firebase Console. Enable Google under Authentication → Sign-in method for project "${firebaseConfig.projectId}".`;
  }
  if (code === 'auth/popup-blocked') {
    return 'Sign-in popup was blocked by your browser. Please allow popups for this site or use Guest Username & Password.';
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
  return 'Unable to complete Google Sign-In right now. You can use Guest Username & Password anytime.';
}

export async function resolveGoogleRedirectResult(
  seedFromLocalGuest?: PlayerProfile | null,
): Promise<PlayerProfile | null> {
  const res = await getRedirectResult(auth);
  if (!res?.user) return null;
  saveActiveGuestSession(null);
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
    saveActiveGuestSession(null);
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
      saveActiveGuestSession(null);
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
  saveActiveGuestSession(null);
  setLocalGuestSessionFlag(false);
  if (auth.currentUser) {
    await signOut(auth);
  }
}

export async function updateProfileIdentity(
  profile: PlayerProfile,
  user: User | null,
  updates: {
    displayName: string;
    titleTag: string;
    avatarId: AvatarId;
    nameStyle?: NameStyleId;
  },
): Promise<PlayerProfile> {
  const effectiveUser = user ?? auth.currentUser;
  const isOwnerAdmin = sanitizeRole(profile.role) === 'admin' || isFirebaseAdminUser(effectiveUser);
  const nextAvatar = sanitizeAvatarId(updates.avatarId, isOwnerAdmin);
  const requestedStyle = sanitizeNameStyle(updates.nameStyle ?? profile.nameStyle);
  const nextStyle: NameStyleId =
    requestedStyle === 'royal' && !isOwnerAdmin ? 'gold' : requestedStyle;

  const next: PlayerProfile = {
    ...profile,
    displayName: sanitizeDisplayName(updates.displayName, profile.displayName),
    titleTag: sanitizeTitleTag(updates.titleTag),
    nameStyle: nextStyle,
    avatarId: nextAvatar,
  };

  const guestSession = getActiveGuestSession();
  const isGuestCloud = !effectiveUser && guestSession && guestSession.uid === profile.uid;

  if (profile.uid === LOCAL_GUEST_UID || (!effectiveUser && !isGuestCloud)) {
    writeLocalProfile(next);
    return next;
  }

  const path = `profiles/${profile.uid}`;
  const payload = {
    displayName: next.displayName,
    titleTag: next.titleTag,
    nameStyle: next.nameStyle ?? 'default',
    avatarId: next.avatarId,
    updatedAt: serverTimestamp(),
  };
  try {
    if (isGuestCloud && guestSession) {
      const batch = writeBatch(db);
      batch.set(doc(db, 'guestProofs', guestSession.uid), {
        uid: guestSession.uid,
        secret: guestSession.authSecret,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'profiles', profile.uid), payload);
      await batch.commit();
    } else {
      await updateDoc(doc(db, 'profiles', profile.uid), payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, payload);
  }
  return next;
}

export async function updateEquippedCharm(
  profile: PlayerProfile,
  user: User | null,
  charmId: string | null,
): Promise<PlayerProfile> {
  const effectiveUser = user ?? auth.currentUser;
  const isOwnerAdmin = sanitizeRole(profile.role) === 'admin' || isFirebaseAdminUser(effectiveUser);
  const currentUnlocked = profile.unlockedCharms ?? [];
  const canUseCharm = Boolean(
    charmId && getCharmSpec(charmId) && (currentUnlocked.includes(charmId) || isOwnerAdmin),
  );
  const validCharmId = canUseCharm ? charmId : null;
  const nextUnlocked =
    validCharmId && !currentUnlocked.includes(validCharmId)
      ? [...currentUnlocked, validCharmId].slice(0, 12)
      : currentUnlocked;

  const next: PlayerProfile = {
    ...profile,
    unlockedCharms: nextUnlocked,
    equippedCharmId: validCharmId,
  };

  const guestSession = getActiveGuestSession();
  const isGuestCloud = !effectiveUser && guestSession && guestSession.uid === profile.uid;

  if (profile.uid === LOCAL_GUEST_UID || (!effectiveUser && !isGuestCloud)) {
    writeLocalProfile(next);
    return next;
  }

  const path = `profiles/${profile.uid}`;
  const payload: Record<string, unknown> = {
    equippedCharmId: validCharmId,
    updatedAt: serverTimestamp(),
  };
  if (nextUnlocked.length !== currentUnlocked.length) {
    payload.unlockedCharms = nextUnlocked;
  }

  try {
    if (isGuestCloud && guestSession) {
      const batch = writeBatch(db);
      batch.set(doc(db, 'guestProofs', guestSession.uid), {
        uid: guestSession.uid,
        secret: guestSession.authSecret,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'profiles', profile.uid), payload);
      await batch.commit();
    } else {
      await updateDoc(doc(db, 'profiles', profile.uid), payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, payload);
  }
  return next;
}

export async function updateEquippedFinalKo(
  profile: PlayerProfile,
  user: User | null,
  finalKoId: string | null,
): Promise<PlayerProfile> {
  const effectiveUser = user ?? auth.currentUser;
  const isOwnerAdmin = sanitizeRole(profile.role) === 'admin' || isFirebaseAdminUser(effectiveUser);
  const currentUnlocked = normalizeFinalKoList(profile.unlockedFinalKos);
  const normalizedTarget = normalizeFinalKoId(finalKoId);
  const canUseKo = Boolean(
    normalizedTarget && (currentUnlocked.includes(normalizedTarget) || isOwnerAdmin),
  );
  const validKoId = canUseKo ? normalizedTarget : null;
  const nextUnlocked =
    validKoId && !currentUnlocked.includes(validKoId)
      ? [...currentUnlocked, validKoId].slice(0, 12)
      : currentUnlocked;

  const next: PlayerProfile = {
    ...profile,
    unlockedFinalKos: nextUnlocked,
    equippedFinalKoId: validKoId,
  };

  const guestSession = getActiveGuestSession();
  const isGuestCloud = !effectiveUser && guestSession && guestSession.uid === profile.uid;

  if (profile.uid === LOCAL_GUEST_UID || (!effectiveUser && !isGuestCloud)) {
    writeLocalProfile(next);
    return next;
  }

  const path = `profiles/${profile.uid}`;
  const payload: Record<string, unknown> = {
    equippedFinalKoId: validKoId,
    updatedAt: serverTimestamp(),
  };
  if (nextUnlocked.length !== currentUnlocked.length) {
    payload.unlockedFinalKos = nextUnlocked;
  }

  try {
    if (isGuestCloud && guestSession) {
      const batch = writeBatch(db);
      batch.set(doc(db, 'guestProofs', guestSession.uid), {
        uid: guestSession.uid,
        secret: guestSession.authSecret,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'profiles', profile.uid), payload);
      await batch.commit();
    } else {
      await updateDoc(doc(db, 'profiles', profile.uid), payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, payload);
  }
  return next;
}

export async function recordMatchOutcomeToProfile(
  profile: PlayerProfile,
  user: User | null,
  payload: MatchOutcomePayload,
): Promise<AppliedMatchResult> {
  const applied = applyMatchToProfile(profile, payload);

  const guestSession = getActiveGuestSession();
  const isGuestCloud = !user && guestSession && guestSession.uid === profile.uid;

  if (profile.uid === LOCAL_GUEST_UID || (!user && !isGuestCloud)) {
    writeLocalProfile(applied.nextProfile);
    const prevHist = readLocalHistory();
    writeLocalHistory([applied.historyEntry, ...prevHist]);
    return applied;
  }

  const profilePath = `profiles/${profile.uid}`;
  const matchPath = `profiles/${profile.uid}/matches/${applied.historyEntry.matchId}`;
  const fields = toFirestoreProfileFields(applied.nextProfile);

  const profileUpdates = {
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
    unlockedCharms: fields.unlockedCharms,
    equippedCharmId: fields.equippedCharmId,
    unlockedFinalKos: fields.unlockedFinalKos,
    equippedFinalKoId: fields.equippedFinalKoId,
    updatedAt: serverTimestamp(),
  };

  const matchPayload = {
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
  };

  try {
    if (isGuestCloud && guestSession) {
      const batch = writeBatch(db);
      batch.set(doc(db, 'guestProofs', guestSession.uid), {
        uid: guestSession.uid,
        secret: guestSession.authSecret,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'profiles', profile.uid), profileUpdates);
      batch.set(
        doc(db, 'profiles', profile.uid, 'matches', applied.historyEntry.matchId),
        matchPayload,
      );
      await batch.commit();
      return applied;
    }

    await updateDoc(doc(db, 'profiles', profile.uid), profileUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, profilePath);
  }

  try {
    await setDoc(
      doc(db, 'profiles', profile.uid, 'matches', applied.historyEntry.matchId),
      matchPayload,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, matchPath);
  }

  return applied;
}

export async function fetchRecentMatches(
  profile: PlayerProfile,
  user: User | null,
): Promise<MatchHistoryEntry[]> {
  const guestSession = getActiveGuestSession();
  const isGuestCloud = !user && guestSession && guestSession.uid === profile.uid;

  if (profile.uid === LOCAL_GUEST_UID || (!user && !isGuestCloud)) {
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
  _user: User | null,
  activeProfile: PlayerProfile | null,
): Promise<PlayerProfile[]> {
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
  if (!profile || profile.uid === LOCAL_GUEST_UID || profile.isBanned) return;
  const guestSession = getActiveGuestSession();
  const isGuestCloud = !user && guestSession && guestSession.uid === profile.uid;
  if (!user && !isGuestCloud) return;

  try {
    if (isGuestCloud && guestSession) {
      const batch = writeBatch(db);
      batch.set(doc(db, 'guestProofs', guestSession.uid), {
        uid: guestSession.uid,
        secret: guestSession.authSecret,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'profiles', profile.uid), {
        lastSeenMs: Date.now(),
        lastMode: mode.slice(0, 32) || 'lobby',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await updateDoc(doc(db, 'profiles', profile.uid), {
        lastSeenMs: Date.now(),
        lastMode: mode.slice(0, 32) || 'lobby',
        updatedAt: serverTimestamp(),
      });
    }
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

export async function fetchPublicFirebaseProfiles(): Promise<PlayerProfile[]> {
  try {
    const q = query(
      collection(db, 'profiles'),
      where('isPublic', '==', true),
      orderBy('rating', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToProfile(d.data() as Record<string, unknown>, d.id));
  } catch {
    return [];
  }
}

export async function updatePlayerProfileAdmin(
  targetUid: string,
  nextProfile: PlayerProfile,
): Promise<PlayerProfile> {
  const path = `profiles/${targetUid}`;
  const safe = toFirestoreProfileFields({ ...nextProfile, uid: targetUid });
  const payload = {
    displayName: safe.displayName,
    titleTag: safe.titleTag,
    nameStyle: safe.nameStyle,
    role: safe.role,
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
    unlockedCharms: safe.unlockedCharms,
    equippedCharmId: safe.equippedCharmId,
    unlockedFinalKos: safe.unlockedFinalKos,
    equippedFinalKoId: safe.equippedFinalKoId,
    isBanned: safe.isBanned,
    banReason: safe.banReason,
    adminNote: safe.adminNote,
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, 'profiles', targetUid), payload);
    return { ...nextProfile, ...safe };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, payload);
  }
}

export async function deletePlayerProfileAdmin(targetUid: string): Promise<void> {
  const path = `profiles/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'profiles', targetUid));
    if (targetUid.startsWith('guest_')) {
      const usernameKey = targetUid.slice('guest_'.length);
      await Promise.all([
        deleteDoc(doc(db, 'guestAccounts', usernameKey)).catch(() => {}),
        deleteDoc(doc(db, 'guestSecrets', targetUid)).catch(() => {}),
        deleteDoc(doc(db, 'guestProofs', targetUid)).catch(() => {}),
      ]);
    }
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
      charmsEnabled: safe.charmsEnabled,
      charmDropRatePct: safe.charmDropRatePct,
      strongMoveRarityBias: safe.strongMoveRarityBias,
      updatedBy: safe.updatedBy,
      updatedAtMs: safe.updatedAtMs,
      updatedAt: serverTimestamp(),
    });
    return safe;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
