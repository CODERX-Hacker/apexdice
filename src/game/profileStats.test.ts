import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_MATCH_CONFIG } from './catalog';
import {
  claimTossReward,
  createInitialMatch,
  finishPlayerShop,
  lockPlayerReady,
  performShopRoll,
  resolveCoinToss,
  rollPlayerClashDice,
} from './engine';
import {
  ADMIN_EMAIL,
  applyMatchToProfile,
  computeClashWinRate,
  computeKdRatio,
  computeWinRate,
  createDefaultProfile,
  formatKdRatio,
  getArenaRankFromRating,
  getCareerMilestones,
  isAdminEmail,
  isFirebaseAdminUser,
  mergeLeaderboardEntries,
  sanitizeArenaGlobalConfig,
} from './profileStats';

function sequenceRng(values: number[]): () => number {
  let idx = 0;
  return () => {
    const val = values[idx % values.length];
    idx++;
    return val;
  };
}

test('computeKdRatio, formatKdRatio, win rates, and rank tier progression calculate accurately', () => {
  assert.equal(computeKdRatio(0, 0), 0);
  assert.equal(formatKdRatio(0, 0), '0.00');
  assert.equal(computeKdRatio(3, 0), 3);
  assert.equal(formatKdRatio(3, 0), '3.00');
  assert.equal(computeKdRatio(5, 2), 2.5);
  assert.equal(formatKdRatio(5, 2), '2.50');

  assert.equal(computeWinRate(3, 4), 75);
  assert.equal(computeClashWinRate(7, 10), 70);

  assert.equal(getArenaRankFromRating(1000).name, 'Bronze Challenger');
  assert.equal(getArenaRankFromRating(1150).name, 'Iron Duelist');
  assert.equal(getArenaRankFromRating(1420).name, 'Gold Tactician');
  assert.equal(getArenaRankFromRating(1750).name, 'Emerald Sovereign');
  assert.equal(getArenaRankFromRating(2050).name, 'Apex Legend');
});

test('applyMatchToProfile increments K/D, MMR, damage stats, coin toss wins, badges, and milestones', () => {
  const guest = createDefaultProfile({
    uid: 'guest_test_1',
    displayName: 'GuestBlade',
    accountType: 'guest',
  });

  const result = applyMatchToProfile(guest, {
    matchId: 'match_101',
    mode: 'ai',
    aiDifficulty: 'tactician',
    opponentName: 'Robot AI',
    won: true,
    totalClashes: 7,
    seatTelemetry: {
      kills: 3,
      deaths: 1,
      clashesWon: 4,
      clashesParried: 12,
      damageDealt: 112,
      damageBlocked: 0,
      healed: 10,
      biggestRoll: 11,
      coinTossWon: true,
      skillCounts: { '0.0': 1, '3.2': 6 },
    },
    nowMs: 1700000000000,
  });

  const p = result.nextProfile;
  assert.equal(p.matchesPlayed, 1);
  assert.equal(p.matchesWon, 1);
  assert.equal(p.kills, 3);
  assert.equal(p.deaths, 1);
  assert.equal(formatKdRatio(p.kills, p.deaths), '3.00');
  assert.equal(p.totalDamageDealt, 112);
  assert.equal(p.clashesParried, 12);
  assert.equal(p.biggestRoll, 11);
  assert.equal(p.coinTossWins, 1);
  assert.equal(p.favoriteSkill, '3.2');
  assert.ok(result.ratingDelta > 0);
  assert.equal(p.rating, 1000 + result.ratingDelta);

  const badgeIds = result.newlyUnlockedBadges.map((b) => b.id);
  assert.ok(badgeIds.includes('first_blood'));
  assert.ok(badgeIds.includes('victor_spark'));
  assert.ok(badgeIds.includes('iron_bastion'));
  assert.ok(badgeIds.includes('heavy_roller'));
  assert.ok(badgeIds.includes('century_striker'));

  const milestones = getCareerMilestones(p);
  assert.equal(milestones.length, 3);
  assert.equal(milestones[0].current, 3);
});

test('engine seatStats tracks live match kills, deaths, damage dealt, and coin toss win', () => {
  let state = createInitialMatch({ ...DEFAULT_MATCH_CONFIG, maxHealth: 20, targetWins: 1 }, 'local');
  state = resolveCoinToss(state, 'heads', sequenceRng([0.1])); // heads -> p1 wins toss
  assert.equal(state.seatStats.p1.coinTossWon, true);
  assert.equal(state.seatStats.p2.coinTossWon, false);

  state = claimTossReward(state, 'shop_first_credit');
  state = performShopRoll(state, sequenceRng([0.0, 0.1, 0.2]));
  state = finishPlayerShop(state);
  state = performShopRoll(state, sequenceRng([0.3, 0.4, 0.5]));
  state = finishPlayerShop(state);

  // Deal 6 dmg per hit until P2 falls (4 hits of 6 -> 24 dmg vs 20 HP)
  for (let i = 0; i < 4 && state.phase === 'attack_select'; i++) {
    state = lockPlayerReady(state, 'p1', '0.0');
    state = lockPlayerReady(state, 'p2', '0.0');
    state = rollPlayerClashDice(state, 'p1', sequenceRng([0.99]));
    state = rollPlayerClashDice(state, 'p2', sequenceRng([0.0]));
    if (state.phase === 'clash_result') {
      state = {
        ...state,
        phase: 'attack_select',
        readyForClash: { p1: false, p2: false },
        clashRollSeat: 'p1',
        clashRolls: { p1: null, p2: null },
      };
    }
  }

  assert.equal(state.phase, 'match_over');
  assert.equal(state.matchWinner, 'p1');
  assert.equal(state.seatStats.p1.kills, 1);
  assert.equal(state.seatStats.p1.deaths, 0);
  assert.equal(state.seatStats.p2.kills, 0);
  assert.equal(state.seatStats.p2.deaths, 1);
  assert.ok(state.seatStats.p1.damageDealt >= 20);
});

test('mergeLeaderboardEntries ranks active profile cleanly alongside arena rivals', () => {
  const highProfile = createDefaultProfile({
    uid: 'top_user',
    displayName: 'ChampionX',
    accountType: 'google',
  });
  highProfile.rating = 2100;
  highProfile.kills = 12;
  highProfile.deaths = 2;

  const board = mergeLeaderboardEntries([], highProfile);
  assert.equal(board[0].uid, 'top_user');
  assert.ok(board.length >= 5);
});

test('isAdminEmail and isFirebaseAdminUser require verified admin email and sanitizeArenaGlobalConfig clamps ruleset', () => {
  assert.equal(isAdminEmail(ADMIN_EMAIL, true), true);
  assert.equal(isAdminEmail('MINECRAFT132985@GMAIL.COM', true), true);
  assert.equal(isAdminEmail(ADMIN_EMAIL, false), false);
  assert.equal(isAdminEmail('other@example.com', true), false);

  assert.equal(
    isFirebaseAdminUser({
      email: null,
      emailVerified: true,
      isAnonymous: false,
      providerData: [{ providerId: 'google.com', email: ADMIN_EMAIL }],
    }),
    true,
  );
  assert.equal(
    isFirebaseAdminUser({
      email: ADMIN_EMAIL,
      emailVerified: true,
      isAnonymous: true,
      providerData: [],
    }),
    false,
  );
  assert.equal(
    isFirebaseAdminUser({
      email: 'player@example.com',
      emailVerified: true,
      isAnonymous: false,
      providerData: [{ providerId: 'google.com', email: 'player@example.com' }],
    }),
    false,
  );

  const sanitized = sanitizeArenaGlobalConfig({
    announcementBanner: '  Weekend Tournament Live!  ',
    maintenanceMode: true,
    defaultMaxHealth: 999,
    defaultStartingCredits: -5,
    defaultCreditsPerTurn: 99,
    defaultTargetWins: 0,
  });
  assert.equal(sanitized.announcementBanner, 'Weekend Tournament Live!');
  assert.equal(sanitized.maintenanceMode, true);
  assert.equal(sanitized.defaultMaxHealth, 200);
  assert.equal(sanitized.defaultStartingCredits, 0);
  assert.equal(sanitized.defaultCreditsPerTurn, 10);
  assert.equal(sanitized.defaultTargetWins, 1);
});
