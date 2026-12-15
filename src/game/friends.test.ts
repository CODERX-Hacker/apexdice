import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_MATCH_CONFIG } from './catalog';
import {
  buildFriendList,
  buildFriendshipPairId,
  canSendFriendRequest,
  filterDuelistSearchResults,
  formatChallengeCountdown,
  formatRulesetSummary,
  FriendshipRecord,
  DuelChallengeRecord,
  getFriendshipPeer,
  getRelationshipWithUser,
  getSortedPairActors,
  isChallengeActionable,
  resolveFriendPresence,
} from './friends';
import { createDefaultProfile } from './profileStats';

describe('friends & 1v1 challenge pure helpers', () => {
  it('builds deterministic canonical pair IDs independent of argument order', () => {
    const ab = buildFriendshipPairId('guest_alpha', 'guest_zeta');
    const ba = buildFriendshipPairId('guest_zeta', 'guest_alpha');
    assert.equal(ab, 'guest_alpha__guest_zeta');
    assert.equal(ba, ab);
  });

  it('rejects self-friending and local_guest_duelist', () => {
    assert.throws(() => buildFriendshipPairId('guest_alpha', 'guest_alpha'));
    assert.throws(() => buildFriendshipPairId('local_guest_duelist', 'guest_beta'));
  });

  it('sorts pair actors accurately into A and B slots', () => {
    const sorted = getSortedPairActors(
      { uid: 'guest_zoro', displayName: 'Zoro', avatarId: 'sword' },
      { uid: 'guest_ace', displayName: 'Ace', avatarId: 'crown' },
    );
    assert.equal(sorted.pairId, 'guest_ace__guest_zoro');
    assert.equal(sorted.uidA, 'guest_ace');
    assert.equal(sorted.nameA, 'Ace');
    assert.equal(sorted.uidB, 'guest_zoro');
    assert.equal(sorted.nameB, 'Zoro');
  });

  it('resolves peer summary, relationship state, and request eligibility', () => {
    const friendships: FriendshipRecord[] = [
      {
        pairId: 'guest_a__guest_b',
        uidA: 'guest_a',
        uidB: 'guest_b',
        uids: ['guest_a', 'guest_b'],
        nameA: 'Alpha',
        nameB: 'Bravo',
        avatarA: 'dice',
        avatarB: 'crown',
        requesterUid: 'guest_a',
        recipientUid: 'guest_b',
        status: 'pending',
        createdAtMs: 1000,
        updatedAtMs: 1000,
      },
      {
        pairId: 'guest_a__guest_c',
        uidA: 'guest_a',
        uidB: 'guest_c',
        uids: ['guest_a', 'guest_c'],
        nameA: 'Alpha',
        nameB: 'Charlie',
        avatarA: 'dice',
        avatarB: 'flame',
        requesterUid: 'guest_c',
        recipientUid: 'guest_a',
        status: 'accepted',
        createdAtMs: 2000,
        updatedAtMs: 2500,
      },
    ];

    assert.equal(getFriendshipPeer(friendships[0], 'guest_a').displayName, 'Bravo');
    assert.equal(getFriendshipPeer(friendships[0], 'guest_b').displayName, 'Alpha');

    assert.equal(getRelationshipWithUser('guest_a', 'guest_b', friendships).status, 'outgoing_pending');
    assert.equal(getRelationshipWithUser('guest_b', 'guest_a', friendships).status, 'incoming_pending');
    assert.equal(getRelationshipWithUser('guest_a', 'guest_c', friendships).status, 'friends');
    assert.equal(getRelationshipWithUser('guest_a', 'guest_d', friendships).status, 'none');

    assert.equal(canSendFriendRequest('guest_a', 'guest_d', friendships).ok, true);
    assert.equal(canSendFriendRequest('guest_a', 'guest_b', friendships).ok, false);
    assert.equal(canSendFriendRequest('guest_a', 'guest_c', friendships).ok, false);
  });

  it('classifies friend presence and sorts friend list with online friends first', () => {
    const now = 1_000_000;
    assert.equal(resolveFriendPresence(now - 10_000, 'lobby', now).state, 'online');
    assert.equal(resolveFriendPresence(now - 20_000, 'online', now).state, 'in_match');
    assert.equal(resolveFriendPresence(now - 180_000, 'lobby', now).state, 'away');
    assert.equal(resolveFriendPresence(now - 900_000, 'lobby', now).state, 'offline');

    const pBravo = {
      ...createDefaultProfile({ uid: 'guest_b', displayName: 'Bravo', accountType: 'guest' }),
      rating: 1100,
      lastSeenMs: now - 5_000,
      lastMode: 'lobby',
    };
    const pCharlie = {
      ...createDefaultProfile({ uid: 'guest_c', displayName: 'Charlie', accountType: 'guest' }),
      rating: 1450,
      lastSeenMs: now - 900_000,
      lastMode: 'lobby',
    };
    const friendships: FriendshipRecord[] = [
      {
        pairId: 'guest_a__guest_c',
        uidA: 'guest_a',
        uidB: 'guest_c',
        uids: ['guest_a', 'guest_c'],
        nameA: 'Alpha',
        nameB: 'Charlie',
        avatarA: 'dice',
        avatarB: 'flame',
        requesterUid: 'guest_a',
        recipientUid: 'guest_c',
        status: 'accepted',
        createdAtMs: 1,
        updatedAtMs: 1,
      },
      {
        pairId: 'guest_a__guest_b',
        uidA: 'guest_a',
        uidB: 'guest_b',
        uids: ['guest_a', 'guest_b'],
        nameA: 'Alpha',
        nameB: 'Bravo',
        avatarA: 'dice',
        avatarB: 'crown',
        requesterUid: 'guest_a',
        recipientUid: 'guest_b',
        status: 'accepted',
        createdAtMs: 2,
        updatedAtMs: 2,
      },
    ];

    const list = buildFriendList('guest_a', friendships, [pCharlie, pBravo], now);
    assert.equal(list.length, 2);
    assert.equal(list[0].uid, 'guest_b');
    assert.equal(list[0].presence.state, 'online');
    assert.equal(list[1].uid, 'guest_c');
  });

  it('filters duelist search queries and ignores banned or self profiles', () => {
    const now = 500_000;
    const me = createDefaultProfile({ uid: 'guest_me', displayName: 'Me', accountType: 'guest' });
    const banned = {
      ...createDefaultProfile({ uid: 'guest_bad', displayName: 'BadPlayer', accountType: 'guest' }),
      isBanned: true,
    };
    const rival = {
      ...createDefaultProfile({ uid: 'guest_rival', displayName: 'ShadowWolf', accountType: 'guest' }),
      lastSeenMs: now - 5_000,
      lastMode: 'lobby',
    };

    const all = filterDuelistSearchResults([me, banned, rival], 'guest_me', 'shadow', [], now);
    assert.equal(all.length, 1);
    assert.equal(all[0].profile.uid, 'guest_rival');
    assert.equal(all[0].relationship, 'none');
  });

  it('validates 1v1 challenge expiration, countdown, and ruleset summary', () => {
    const now = 100_000;
    const challenge: DuelChallengeRecord = {
      challengeId: 'ch_123456',
      fromUid: 'guest_a',
      fromName: 'Alpha',
      fromAvatarId: 'dice',
      toUid: 'guest_b',
      toName: 'Bravo',
      toAvatarId: 'crown',
      participantUids: ['guest_a', 'guest_b'],
      roomCode: 'K7M9XP',
      status: 'pending',
      rulesetSummary: formatRulesetSummary(DEFAULT_MATCH_CONFIG),
      voiceEnabled: false,
      expiresAtMs: now + 90_000,
      createdAtMs: now,
      updatedAtMs: now,
    };

    assert.equal(isChallengeActionable(challenge, now), true);
    assert.equal(isChallengeActionable(challenge, now + 95_000), false);
    assert.equal(isChallengeActionable({ ...challenge, status: 'declined' }, now), false);
    assert.equal(formatChallengeCountdown(now + 90_000, now), '1:30');
    assert.match(challenge.rulesetSummary, /First to 3 KOs/);
  });
});
