import { AvatarId, PlayerProfile, sanitizeAvatarId, sanitizeDisplayName } from './profileStats';
import { MatchConfig } from './types';

export type FriendshipStatus = 'pending' | 'accepted' | 'declined';

export interface FriendshipRecord {
  pairId: string;
  uidA: string;
  uidB: string;
  uids: [string, string];
  nameA: string;
  nameB: string;
  avatarA: AvatarId;
  avatarB: AvatarId;
  requesterUid: string;
  recipientUid: string;
  status: FriendshipStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export type DuelChallengeStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired';

export interface DuelChallengeRecord {
  challengeId: string;
  fromUid: string;
  fromName: string;
  fromAvatarId: AvatarId;
  toUid: string;
  toName: string;
  toAvatarId: AvatarId;
  participantUids: [string, string];
  roomCode: string;
  status: DuelChallengeStatus;
  rulesetSummary: string;
  voiceEnabled: boolean;
  expiresAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export type FriendRelationship =
  | 'self'
  | 'none'
  | 'friends'
  | 'outgoing_pending'
  | 'incoming_pending';

export interface FriendPresence {
  state: 'online' | 'in_match' | 'away' | 'offline';
  label: string;
  sortWeight: number;
}

export interface FriendPeerSummary {
  pairId: string;
  uid: string;
  displayName: string;
  avatarId: AvatarId;
  profile: PlayerProfile | null;
  presence: FriendPresence;
}

export const DUEL_CHALLENGE_TTL_MS = 5 * 60 * 1000;
export const ONLINE_PRESENCE_WINDOW_MS = 90 * 1000;
export const AWAY_PRESENCE_WINDOW_MS = 10 * 60 * 1000;

const UID_REGEX = /^[a-zA-Z0-9_\-]{1,128}$/;

export function isValidFriendUid(uid: string): boolean {
  return UID_REGEX.test(uid) && uid !== 'local_guest_duelist';
}

export function buildFriendshipPairId(uid1: string, uid2: string): string {
  const clean1 = uid1.trim();
  const clean2 = uid2.trim();
  if (!isValidFriendUid(clean1) || !isValidFriendUid(clean2)) {
    throw new Error('Both players must have a Firebase or Cloud Guest account to connect as friends.');
  }
  if (clean1 === clean2) {
    throw new Error('You cannot add yourself as a friend.');
  }
  const [uidA, uidB] = clean1 < clean2 ? [clean1, clean2] : [clean2, clean1];
  return `${uidA}__${uidB}`;
}

export function getSortedPairActors(
  actorA: { uid: string; displayName: string; avatarId: AvatarId },
  actorB: { uid: string; displayName: string; avatarId: AvatarId },
): {
  pairId: string;
  uidA: string;
  uidB: string;
  nameA: string;
  nameB: string;
  avatarA: AvatarId;
  avatarB: AvatarId;
} {
  const pairId = buildFriendshipPairId(actorA.uid, actorB.uid);
  const firstIsA = actorA.uid < actorB.uid;
  const a = firstIsA ? actorA : actorB;
  const b = firstIsA ? actorB : actorA;
  return {
    pairId,
    uidA: a.uid,
    uidB: b.uid,
    nameA: sanitizeDisplayName(a.displayName, 'Duelist'),
    nameB: sanitizeDisplayName(b.displayName, 'Duelist'),
    avatarA: sanitizeAvatarId(a.avatarId, false),
    avatarB: sanitizeAvatarId(b.avatarId, false),
  };
}

export function getFriendshipPeer(
  record: FriendshipRecord,
  myUid: string,
): { uid: string; displayName: string; avatarId: AvatarId } {
  const isA = record.uidA === myUid;
  return isA
    ? {
        uid: record.uidB,
        displayName: record.nameB || 'Arena Duelist',
        avatarId: sanitizeAvatarId(record.avatarB, true),
      }
    : {
        uid: record.uidA,
        displayName: record.nameA || 'Arena Duelist',
        avatarId: sanitizeAvatarId(record.avatarA, true),
      };
}

export function getRelationshipWithUser(
  myUid: string,
  targetUid: string,
  friendships: FriendshipRecord[],
): { status: FriendRelationship; record: FriendshipRecord | null } {
  if (!myUid || !targetUid || myUid === targetUid) {
    return { status: myUid === targetUid ? 'self' : 'none', record: null };
  }
  const match = friendships.find(
    (f) =>
      f.status !== 'declined' &&
      ((f.uidA === myUid && f.uidB === targetUid) || (f.uidB === myUid && f.uidA === targetUid)),
  );
  if (!match) {
    return { status: 'none', record: null };
  }
  if (match.status === 'accepted') {
    return { status: 'friends', record: match };
  }
  if (match.requesterUid === myUid) {
    return { status: 'outgoing_pending', record: match };
  }
  return { status: 'incoming_pending', record: match };
}

export function canSendFriendRequest(
  myUid: string,
  targetUid: string,
  friendships: FriendshipRecord[],
): { ok: boolean; reason?: string } {
  if (!isValidFriendUid(myUid)) {
    return { ok: false, reason: 'Sign in with Guest or Google to add friends.' };
  }
  if (!isValidFriendUid(targetUid)) {
    return { ok: false, reason: 'That player does not have an online profile yet.' };
  }
  if (myUid === targetUid) {
    return { ok: false, reason: 'You cannot send a friend request to yourself.' };
  }
  const rel = getRelationshipWithUser(myUid, targetUid, friendships);
  if (rel.status === 'friends') {
    return { ok: false, reason: 'You are already friends.' };
  }
  if (rel.status === 'outgoing_pending') {
    return { ok: false, reason: 'Friend request already sent.' };
  }
  if (rel.status === 'incoming_pending') {
    return { ok: false, reason: 'This player already sent you a friend request — accept it in Requests!' };
  }
  return { ok: true };
}

export function resolveFriendPresence(
  lastSeenMs?: number,
  lastMode?: string,
  nowMs: number = Date.now(),
): FriendPresence {
  const seen = Number(lastSeenMs ?? 0);
  if (!Number.isFinite(seen) || seen <= 0) {
    return { state: 'offline', label: 'Offline', sortWeight: 0 };
  }
  const age = Math.max(0, nowMs - seen);
  if (age <= ONLINE_PRESENCE_WINDOW_MS) {
    const mode = (lastMode ?? 'lobby').trim().toLowerCase();
    if (mode && mode !== 'lobby') {
      const modeLabel =
        mode === 'online'
          ? 'In Online Match'
          : mode === 'ai'
          ? 'Vs Robot AI'
          : mode === 'local'
          ? 'In Local Match'
          : 'In Match';
      return { state: 'in_match', label: modeLabel, sortWeight: 3 };
    }
    return { state: 'online', label: 'Online · Lobby', sortWeight: 4 };
  }
  if (age <= AWAY_PRESENCE_WINDOW_MS) {
    return { state: 'away', label: 'Recently Active', sortWeight: 2 };
  }
  return { state: 'offline', label: 'Offline', sortWeight: 1 };
}

export function buildFriendList(
  myUid: string,
  friendships: FriendshipRecord[],
  knownProfiles: PlayerProfile[],
  nowMs: number = Date.now(),
): FriendPeerSummary[] {
  const profileMap = new Map<string, PlayerProfile>();
  for (const p of knownProfiles) {
    profileMap.set(p.uid, p);
  }

  return friendships
    .filter((f) => f.status === 'accepted' && (f.uidA === myUid || f.uidB === myUid))
    .map((f) => {
      const peer = getFriendshipPeer(f, myUid);
      const prof = profileMap.get(peer.uid) ?? null;
      const presence = resolveFriendPresence(prof?.lastSeenMs, prof?.lastMode, nowMs);
      return {
        pairId: f.pairId,
        uid: peer.uid,
        displayName: prof?.displayName || peer.displayName,
        avatarId: prof?.avatarId ?? peer.avatarId,
        profile: prof,
        presence,
      };
    })
    .sort((a, b) => {
      if (b.presence.sortWeight !== a.presence.sortWeight) {
        return b.presence.sortWeight - a.presence.sortWeight;
      }
      const ratingDiff = (b.profile?.rating ?? 1000) - (a.profile?.rating ?? 1000);
      if (ratingDiff !== 0) return ratingDiff;
      return a.displayName.localeCompare(b.displayName);
    });
}

export function filterDuelistSearchResults(
  profiles: PlayerProfile[],
  myUid: string,
  queryText: string,
  friendships: FriendshipRecord[],
  nowMs: number = Date.now(),
): Array<{
  profile: PlayerProfile;
  relationship: FriendRelationship;
  friendship: FriendshipRecord | null;
  presence: FriendPresence;
}> {
  const q = queryText.trim().toLowerCase();
  return profiles
    .filter((p) => p.uid && p.uid !== myUid && p.uid !== 'local_guest_duelist' && !p.isBanned)
    .filter((p) => {
      if (!q) return true;
      const hay = `${p.displayName} ${p.titleTag} ${p.uid}`.toLowerCase();
      return hay.includes(q);
    })
    .map((profile) => {
      const rel = getRelationshipWithUser(myUid, profile.uid, friendships);
      return {
        profile,
        relationship: rel.status,
        friendship: rel.record,
        presence: resolveFriendPresence(profile.lastSeenMs, profile.lastMode, nowMs),
      };
    })
    .sort((a, b) => {
      if (b.presence.sortWeight !== a.presence.sortWeight) {
        return b.presence.sortWeight - a.presence.sortWeight;
      }
      if (b.profile.rating !== a.profile.rating) {
        return b.profile.rating - a.profile.rating;
      }
      return a.profile.displayName.localeCompare(b.profile.displayName);
    });
}

export function isChallengeActionable(
  challenge: DuelChallengeRecord,
  nowMs: number = Date.now(),
): boolean {
  return challenge.status === 'pending' && challenge.expiresAtMs > nowMs && Boolean(challenge.roomCode);
}

export function formatRulesetSummary(config: MatchConfig): string {
  return `First to ${config.targetWins} KOs · ${config.maxHealth} HP · ${config.startingCredits} CR (+${config.creditsPerTurn}/turn)`;
}

export function formatChallengeCountdown(expiresAtMs: number, nowMs: number = Date.now()): string {
  const remainingSec = Math.max(0, Math.ceil((expiresAtMs - nowMs) / 1000));
  const min = Math.floor(remainingSec / 60);
  const sec = remainingSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}
