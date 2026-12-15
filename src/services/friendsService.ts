import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  buildFriendshipPairId,
  DUEL_CHALLENGE_TTL_MS,
  DuelChallengeRecord,
  DuelChallengeStatus,
  formatRulesetSummary,
  FriendshipRecord,
  FriendshipStatus,
  getSortedPairActors,
  isValidFriendUid,
} from '../game/friends';
import { AvatarId, PlayerProfile, sanitizeAvatarId, sanitizeDisplayName } from '../game/profileStats';
import { MatchConfig, SeatId } from '../game/types';
import {
  fetchPublicFirebaseProfiles,
  getActiveActorIdentity,
  getActiveGuestSession,
} from './profileService';
import {
  cancelWaitingRoom,
  createOnlineRoom,
  joinOnlineRoom,
} from './roomService';

function toMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

function docToFriendship(raw: Record<string, unknown>, id: string): FriendshipRecord {
  const uidA = String(raw.uidA ?? '');
  const uidB = String(raw.uidB ?? '');
  return {
    pairId: String(raw.pairId ?? id),
    uidA,
    uidB,
    uids: [uidA, uidB],
    nameA: sanitizeDisplayName(String(raw.nameA ?? ''), 'Duelist'),
    nameB: sanitizeDisplayName(String(raw.nameB ?? ''), 'Duelist'),
    avatarA: sanitizeAvatarId(String(raw.avatarA ?? 'dice'), true),
    avatarB: sanitizeAvatarId(String(raw.avatarB ?? 'dice'), true),
    requesterUid: String(raw.requesterUid ?? uidA),
    recipientUid: String(raw.recipientUid ?? uidB),
    status: (raw.status as FriendshipStatus) || 'pending',
    createdAtMs: toMs(raw.createdAt),
    updatedAtMs: toMs(raw.updatedAt),
  };
}

function docToDuelChallenge(raw: Record<string, unknown>, id: string): DuelChallengeRecord {
  const fromUid = String(raw.fromUid ?? '');
  const toUid = String(raw.toUid ?? '');
  return {
    challengeId: String(raw.challengeId ?? id),
    fromUid,
    fromName: sanitizeDisplayName(String(raw.fromName ?? ''), 'Challenger'),
    fromAvatarId: sanitizeAvatarId(String(raw.fromAvatarId ?? 'dice'), true),
    toUid,
    toName: sanitizeDisplayName(String(raw.toName ?? ''), 'Friend'),
    toAvatarId: sanitizeAvatarId(String(raw.toAvatarId ?? 'dice'), true),
    participantUids: [fromUid, toUid],
    roomCode: String(raw.roomCode ?? ''),
    status: (raw.status as DuelChallengeStatus) || 'pending',
    rulesetSummary: String(raw.rulesetSummary ?? 'Standard Arena'),
    voiceEnabled: Boolean(raw.voiceEnabled),
    expiresAtMs: Number(raw.expiresAtMs ?? 0),
    createdAtMs: toMs(raw.createdAt),
    updatedAtMs: toMs(raw.updatedAt),
  };
}

function requireCloudActor(myProfile?: PlayerProfile | null): {
  uid: string;
  displayName: string;
  avatarId: AvatarId;
  guestSecret: string | null;
} {
  const actor = getActiveActorIdentity(auth.currentUser);
  if (!actor || !isValidFriendUid(actor.uid)) {
    throw new Error('Sign in with Quick Guest, Guest Username, or Google to use Friends & 1v1.');
  }
  return {
    uid: actor.uid,
    displayName: sanitizeDisplayName(myProfile?.displayName || actor.displayName, 'Duelist'),
    avatarId: sanitizeAvatarId(myProfile?.avatarId ?? 'dice', false),
    guestSecret: actor.guestSecret,
  };
}

export function subscribeToFriendships(
  myUid: string,
  onUpdate: (records: FriendshipRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  if (!isValidFriendUid(myUid)) {
    onUpdate([]);
    return () => {};
  }
  const mapA = new Map<string, FriendshipRecord>();
  const mapB = new Map<string, FriendshipRecord>();

  const emitMerged = () => {
    const merged = new Map<string, FriendshipRecord>();
    mapA.forEach((v, k) => merged.set(k, v));
    mapB.forEach((v, k) => merged.set(k, v));
    onUpdate(Array.from(merged.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs));
  };

  const unsubA = onSnapshot(
    query(collection(db, 'friendships'), where('uidA', '==', myUid), limit(40)),
    (snap) => {
      mapA.clear();
      for (const d of snap.docs) {
        mapA.set(d.id, docToFriendship(d.data() as Record<string, unknown>, d.id));
      }
      emitMerged();
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    },
  );

  const unsubB = onSnapshot(
    query(collection(db, 'friendships'), where('uidB', '==', myUid), limit(40)),
    (snap) => {
      mapB.clear();
      for (const d of snap.docs) {
        mapB.set(d.id, docToFriendship(d.data() as Record<string, unknown>, d.id));
      }
      emitMerged();
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    },
  );

  return () => {
    unsubA();
    unsubB();
  };
}

export function subscribeToIncomingChallenges(
  myUid: string,
  onUpdate: (challenges: DuelChallengeRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  if (!isValidFriendUid(myUid)) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'duelChallenges'),
    where('toUid', '==', myUid),
    limit(25),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => docToDuelChallenge(d.data() as Record<string, unknown>, d.id))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onUpdate(list);
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    },
  );
}

export function subscribeToOutgoingChallenges(
  myUid: string,
  onUpdate: (challenges: DuelChallengeRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  if (!isValidFriendUid(myUid)) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'duelChallenges'),
    where('fromUid', '==', myUid),
    limit(25),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => docToDuelChallenge(d.data() as Record<string, unknown>, d.id))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onUpdate(list);
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    },
  );
}

export async function fetchFriendProfilesByUids(uids: string[]): Promise<PlayerProfile[]> {
  const unique = Array.from(new Set(uids.filter((u) => isValidFriendUid(u)))).slice(0, 30);
  if (unique.length === 0) return [];
  const basePublic = await fetchPublicFirebaseProfiles().catch(() => [] as PlayerProfile[]);
  const foundMap = new Map<string, PlayerProfile>();
  for (const p of basePublic) {
    foundMap.set(p.uid, p);
  }
  const missing = unique.filter((u) => !foundMap.has(u));
  await Promise.all(
    missing.map(async (uid) => {
      try {
        const snap = await getDoc(doc(db, 'profiles', uid));
        if (snap.exists()) {
          const data = snap.data() as Record<string, unknown>;
          foundMap.set(uid, {
            uid,
            displayName: sanitizeDisplayName(String(data.displayName ?? ''), 'Duelist'),
            titleTag: String(data.titleTag ?? 'Arena Challenger'),
            nameStyle: 'default',
            role: 'player',
            avatarId: sanitizeAvatarId(String(data.avatarId ?? 'dice'), true),
            accountType: data.accountType === 'google' ? 'google' : 'guest',
            isPublic: data.isPublic !== false,
            rating: Number(data.rating ?? 1000),
            matchesPlayed: Number(data.matchesPlayed ?? 0),
            matchesWon: Number(data.matchesWon ?? 0),
            matchesLost: Number(data.matchesLost ?? 0),
            kills: Number(data.kills ?? 0),
            deaths: Number(data.deaths ?? 0),
            clashesPlayed: Number(data.clashesPlayed ?? 0),
            clashesWon: Number(data.clashesWon ?? 0),
            clashesParried: Number(data.clashesParried ?? 0),
            totalDamageDealt: Number(data.totalDamageDealt ?? 0),
            totalDamageBlocked: Number(data.totalDamageBlocked ?? 0),
            totalHealed: Number(data.totalHealed ?? 0),
            biggestRoll: Number(data.biggestRoll ?? 0),
            bestWinStreak: Number(data.bestWinStreak ?? 0),
            currentWinStreak: Number(data.currentWinStreak ?? 0),
            coinTossWins: Number(data.coinTossWins ?? 0),
            coinTossTotal: Number(data.coinTossTotal ?? 0),
            favoriteSkill: String(data.favoriteSkill ?? '0.0'),
            unlockedBadges: Array.isArray(data.unlockedBadges) ? (data.unlockedBadges as string[]) : [],
            unlockedCharms: [],
            equippedCharmId: null,
            unlockedFinalKos: [],
            equippedFinalKoId: null,
            lastSeenMs: Number(data.lastSeenMs ?? 0),
            lastMode: String(data.lastMode ?? 'lobby'),
          });
        }
      } catch {
        // Ignore single fetch failure
      }
    }),
  );
  return Array.from(foundMap.values());
}

export async function fetchSearchableDuelists(): Promise<PlayerProfile[]> {
  try {
    const ranked = await fetchPublicFirebaseProfiles();
    if (ranked.length > 0) return ranked;
  } catch {
    // Fallback below
  }
  try {
    const q = query(collection(db, 'profiles'), where('isPublic', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        uid: d.id,
        displayName: sanitizeDisplayName(String(data.displayName ?? ''), 'Duelist'),
        titleTag: String(data.titleTag ?? 'Arena Challenger'),
        nameStyle: 'default',
        role: 'player',
        avatarId: sanitizeAvatarId(String(data.avatarId ?? 'dice'), true),
        accountType: data.accountType === 'google' ? 'google' : 'guest',
        isPublic: data.isPublic !== false,
        rating: Number(data.rating ?? 1000),
        matchesPlayed: Number(data.matchesPlayed ?? 0),
        matchesWon: Number(data.matchesWon ?? 0),
        matchesLost: Number(data.matchesLost ?? 0),
        kills: Number(data.kills ?? 0),
        deaths: Number(data.deaths ?? 0),
        clashesPlayed: Number(data.clashesPlayed ?? 0),
        clashesWon: Number(data.clashesWon ?? 0),
        clashesParried: Number(data.clashesParried ?? 0),
        totalDamageDealt: Number(data.totalDamageDealt ?? 0),
        totalDamageBlocked: Number(data.totalDamageBlocked ?? 0),
        totalHealed: Number(data.totalHealed ?? 0),
        biggestRoll: Number(data.biggestRoll ?? 0),
        bestWinStreak: Number(data.bestWinStreak ?? 0),
        currentWinStreak: Number(data.currentWinStreak ?? 0),
        coinTossWins: Number(data.coinTossWins ?? 0),
        coinTossTotal: Number(data.coinTossTotal ?? 0),
        favoriteSkill: String(data.favoriteSkill ?? '0.0'),
        unlockedBadges: [],
        unlockedCharms: [],
        equippedCharmId: null,
        unlockedFinalKos: [],
        equippedFinalKoId: null,
        lastSeenMs: Number(data.lastSeenMs ?? 0),
        lastMode: String(data.lastMode ?? 'lobby'),
      } as PlayerProfile;
    });
  } catch {
    return [];
  }
}

export async function sendFriendRequest(
  myProfile: PlayerProfile | null,
  target: { uid: string; displayName: string; avatarId: AvatarId },
): Promise<void> {
  const actor = requireCloudActor(myProfile);
  const pairId = buildFriendshipPairId(actor.uid, target.uid);
  const sorted = getSortedPairActors(
    { uid: actor.uid, displayName: actor.displayName, avatarId: actor.avatarId },
    { uid: target.uid, displayName: target.displayName, avatarId: target.avatarId },
  );

  const pairRef = doc(db, 'friendships', pairId);
  const existing = await getDoc(pairRef).catch(() => null);
  const guestSession = getActiveGuestSession();
  const isGuestCloud = !auth.currentUser && Boolean(guestSession && guestSession.uid === actor.uid);

  const batch = writeBatch(db);
  if (isGuestCloud && guestSession) {
    batch.set(doc(db, 'guestProofs', guestSession.uid), {
      uid: guestSession.uid,
      secret: guestSession.authSecret,
      updatedAt: serverTimestamp(),
    });
  }

  if (existing && existing.exists()) {
    const prev = existing.data() as Record<string, unknown>;
    if (prev.status === 'accepted') {
      throw new Error(`You and ${target.displayName} are already friends.`);
    }
    if (prev.status === 'pending') {
      if (prev.requesterUid === actor.uid) {
        throw new Error(`Friend request to ${target.displayName} is already pending.`);
      }
      // Target already requested us! Accept directly
      batch.update(pairRef, {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return;
    }
    // Re-send after previous decline
    batch.update(pairRef, {
      nameA: sorted.nameA,
      nameB: sorted.nameB,
      avatarA: sorted.avatarA,
      avatarB: sorted.avatarB,
      requesterUid: actor.uid,
      recipientUid: target.uid,
      status: 'pending',
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(pairRef, {
      pairId: sorted.pairId,
      uidA: sorted.uidA,
      uidB: sorted.uidB,
      uids: [sorted.uidA, sorted.uidB],
      nameA: sorted.nameA,
      nameB: sorted.nameB,
      avatarA: sorted.avatarA,
      avatarB: sorted.avatarB,
      requesterUid: actor.uid,
      recipientUid: target.uid,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `friendships/${pairId}`);
  }
}

export async function respondToFriendRequest(
  record: FriendshipRecord,
  decision: 'accepted' | 'declined',
  myProfile: PlayerProfile | null,
): Promise<void> {
  const actor = requireCloudActor(myProfile);
  if (record.recipientUid !== actor.uid) {
    throw new Error('Only the recipient can respond to this friend request.');
  }
  const guestSession = getActiveGuestSession();
  const isGuestCloud = !auth.currentUser && Boolean(guestSession && guestSession.uid === actor.uid);

  const batch = writeBatch(db);
  if (isGuestCloud && guestSession) {
    batch.set(doc(db, 'guestProofs', guestSession.uid), {
      uid: guestSession.uid,
      secret: guestSession.authSecret,
      updatedAt: serverTimestamp(),
    });
  }
  batch.update(doc(db, 'friendships', record.pairId), {
    status: decision,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `friendships/${record.pairId}`);
  }
}

export async function removeFriendship(
  record: FriendshipRecord,
  myProfile: PlayerProfile | null,
): Promise<void> {
  const actor = requireCloudActor(myProfile);
  if (record.uidA !== actor.uid && record.uidB !== actor.uid) {
    throw new Error('You are not a member of this friendship.');
  }
  const guestSession = getActiveGuestSession();
  const isGuestCloud = !auth.currentUser && Boolean(guestSession && guestSession.uid === actor.uid);

  const batch = writeBatch(db);
  if (isGuestCloud && guestSession) {
    batch.set(doc(db, 'guestProofs', guestSession.uid), {
      uid: guestSession.uid,
      secret: guestSession.authSecret,
      updatedAt: serverTimestamp(),
    });
  }
  batch.delete(doc(db, 'friendships', record.pairId));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `friendships/${record.pairId}`);
  }
}

export async function sendDuelChallenge(
  myProfile: PlayerProfile | null,
  friend: { uid: string; displayName: string; avatarId: AvatarId },
  config: MatchConfig,
  voiceEnabled = false,
): Promise<{ challengeId: string; roomCode: string; seat: SeatId }> {
  const actor = requireCloudActor(myProfile);
  if (actor.uid === friend.uid) {
    throw new Error('You cannot challenge yourself 1v1.');
  }

  // 1. Provision real live room as P1 host
  const room = await createOnlineRoom(
    config,
    actor.displayName,
    myProfile?.equippedFinalKoId ?? null,
    myProfile?.equippedCharmId ?? null,
  );

  // 2. Write real-time 1v1 challenge invitation pointing to that roomCode
  const challengeId = `ch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const guestSession = getActiveGuestSession();
  const isGuestCloud = !auth.currentUser && Boolean(guestSession && guestSession.uid === actor.uid);

  const batch = writeBatch(db);
  if (isGuestCloud && guestSession) {
    batch.set(doc(db, 'guestProofs', guestSession.uid), {
      uid: guestSession.uid,
      secret: guestSession.authSecret,
      updatedAt: serverTimestamp(),
    });
  }
  batch.set(doc(db, 'duelChallenges', challengeId), {
    challengeId,
    fromUid: actor.uid,
    fromName: actor.displayName,
    fromAvatarId: actor.avatarId,
    toUid: friend.uid,
    toName: sanitizeDisplayName(friend.displayName, 'Friend'),
    toAvatarId: sanitizeAvatarId(friend.avatarId, false),
    participantUids: [actor.uid, friend.uid],
    roomCode: room.code,
    status: 'pending',
    rulesetSummary: formatRulesetSummary(config),
    voiceEnabled: Boolean(voiceEnabled),
    expiresAtMs: Date.now() + DUEL_CHALLENGE_TTL_MS,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    await cancelWaitingRoom(room.code).catch(() => {});
    handleFirestoreError(error, OperationType.CREATE, `duelChallenges/${challengeId}`);
  }

  return { challengeId, roomCode: room.code, seat: room.seat };
}

export async function acceptDuelChallenge(
  challenge: DuelChallengeRecord,
  myProfile: PlayerProfile | null,
): Promise<{ code: string; seat: SeatId; voiceEnabled: boolean }> {
  const actor = requireCloudActor(myProfile);
  if (challenge.toUid !== actor.uid) {
    throw new Error('This 1v1 challenge is addressed to another player.');
  }
  if (challenge.status !== 'pending') {
    throw new Error('This 1v1 challenge is no longer active.');
  }
  if (challenge.expiresAtMs <= Date.now()) {
    throw new Error('This 1v1 challenge has expired.');
  }

  // 1. Join the host's live waiting room as P2
  const joined = await joinOnlineRoom(
    challenge.roomCode,
    actor.displayName,
    myProfile?.equippedFinalKoId ?? null,
    myProfile?.equippedCharmId ?? null,
  );

  // 2. Mark the challenge accepted
  const guestSession = getActiveGuestSession();
  const isGuestCloud = !auth.currentUser && Boolean(guestSession && guestSession.uid === actor.uid);
  const batch = writeBatch(db);
  if (isGuestCloud && guestSession) {
    batch.set(doc(db, 'guestProofs', guestSession.uid), {
      uid: guestSession.uid,
      secret: guestSession.authSecret,
      updatedAt: serverTimestamp(),
    });
  }
  batch.update(doc(db, 'duelChallenges', challenge.challengeId), {
    status: 'accepted',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch {
    // Even if updating challenge status races, P2 has already joined the live room
  }

  return {
    code: joined.code,
    seat: joined.seat,
    voiceEnabled: challenge.voiceEnabled,
  };
}

export async function declineDuelChallenge(
  challenge: DuelChallengeRecord,
  myProfile: PlayerProfile | null,
): Promise<void> {
  const actor = requireCloudActor(myProfile);
  if (challenge.toUid !== actor.uid) return;
  const guestSession = getActiveGuestSession();
  const isGuestCloud = !auth.currentUser && Boolean(guestSession && guestSession.uid === actor.uid);

  const batch = writeBatch(db);
  if (isGuestCloud && guestSession) {
    batch.set(doc(db, 'guestProofs', guestSession.uid), {
      uid: guestSession.uid,
      secret: guestSession.authSecret,
      updatedAt: serverTimestamp(),
    });
  }
  batch.update(doc(db, 'duelChallenges', challenge.challengeId), {
    status: 'declined',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `duelChallenges/${challenge.challengeId}`);
  }
}

export async function cancelDuelChallenge(
  challenge: DuelChallengeRecord,
  myProfile: PlayerProfile | null,
): Promise<void> {
  const actor = requireCloudActor(myProfile);
  if (challenge.fromUid !== actor.uid) return;
  const guestSession = getActiveGuestSession();
  const isGuestCloud = !auth.currentUser && Boolean(guestSession && guestSession.uid === actor.uid);

  const batch = writeBatch(db);
  if (isGuestCloud && guestSession) {
    batch.set(doc(db, 'guestProofs', guestSession.uid), {
      uid: guestSession.uid,
      secret: guestSession.authSecret,
      updatedAt: serverTimestamp(),
    });
  }
  batch.update(doc(db, 'duelChallenges', challenge.challengeId), {
    status: 'cancelled',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch {
    // Non-fatal if already closed
  }
  await cancelWaitingRoom(challenge.roomCode).catch(() => {});
}
