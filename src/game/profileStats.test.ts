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
  startNextRound,
} from './engine';
import {
  ADMIN_EMAIL,
  applyMatchToProfile,
  buildMaxedProfileStats,
  CHARM_CATALOG,
  computeClashWinRate,
  computeKdRatio,
  computeWinRate,
  createDefaultProfile,
  evaluateUnlockedCharms,
  evaluateUnlockedFinalKos,
  FINAL_KO_CATALOG,
  formatKdRatio,
  GAME_ROLES,
  getArenaRankFromRating,
  getCareerMilestones,
  getFinalKoMilestoneProgress,
  getFinalKoSpec,
  getNameStyleSpec,
  getRoleSpec,
  hasSupremeAdminAccess,
  isAdminEmail,
  isFirebaseAdminUser,
  mergeLeaderboardEntries,
  NAME_STYLE_OPTIONS,
  OWNER_DISPLAY_NAME,
  OWNER_LEADERBOARD_SEED,
  sanitizeArenaGlobalConfig,
  sanitizeAvatarId,
  sanitizeNameStyle,
  sanitizeRole,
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

test('mergeLeaderboardEntries ranks maxed owner Krishna #1 with Sovereign avatar and deduplicates live owner doc', () => {
  const highProfile = createDefaultProfile({
    uid: 'top_user',
    displayName: 'ChampionX',
    accountType: 'google',
  });
  highProfile.rating = 2100;
  highProfile.kills = 12;
  highProfile.deaths = 2;

  const board = mergeLeaderboardEntries([], highProfile);
  assert.equal(board[0].uid, OWNER_LEADERBOARD_SEED.uid);
  assert.equal(board[0].displayName, OWNER_DISPLAY_NAME);
  assert.equal(board[0].avatarId, 'sovereign');
  assert.equal(board[0].role, 'admin');
  assert.equal(board[0].nameStyle, 'royal');
  assert.equal(board[1].uid, 'top_user');
  assert.ok(board.length >= 6);

  // Deduplicates seed if live Firestore profile for Krishna (owner) exists
  const liveOwner = buildMaxedProfileStats(
    createDefaultProfile({
      uid: 'google_uid_owner',
      displayName: OWNER_DISPLAY_NAME,
      accountType: 'google',
      role: 'admin',
      nameStyle: 'royal',
      avatarId: 'sovereign',
    }),
    OWNER_DISPLAY_NAME,
    { asAdminOwner: true },
  );
  const dedupedBoard = mergeLeaderboardEntries([liveOwner], highProfile);
  const ownerEntries = dedupedBoard.filter(
    (entry) =>
      entry.displayName.toLowerCase() === OWNER_DISPLAY_NAME.toLowerCase() ||
      entry.displayName.toLowerCase() === ADMIN_EMAIL,
  );
  assert.equal(ownerEntries.length, 1);
  assert.equal(dedupedBoard[0].uid, 'google_uid_owner');
  assert.equal(dedupedBoard[0].avatarId, 'sovereign');
});

test('evaluateUnlockedCharms grants milestone charms and random post-win charm drops', () => {
  const starter = createDefaultProfile({
    uid: 'charm_tester',
    displayName: 'CharmTester',
    accountType: 'guest',
  });

  // 1 match won unlocks lucky_clover via milestoneCheck, and high RNG prevents extra drop
  const afterMilestone = evaluateUnlockedCharms(
    { ...starter, matchesWon: 1 },
    { won: true, charmsEnabled: true, charmDropRatePct: 35, rng: () => 0.99 },
  );
  assert.ok(afterMilestone.includes('lucky_clover'));
  assert.equal(afterMilestone.length, 1);

  // Win with low RNG triggers a random Charm drop from remaining pool
  const afterDrop = evaluateUnlockedCharms(
    { ...starter, unlockedCharms: ['lucky_clover'] },
    { won: true, charmsEnabled: true, charmDropRatePct: 50, rng: () => 0.1 },
  );
  assert.equal(afterDrop.length, 2);

  // Disabled charms return existing list unchanged
  const disabled = evaluateUnlockedCharms(
    { ...starter, matchesWon: 5, kills: 20 },
    { won: true, charmsEnabled: false, charmDropRatePct: 100, rng: () => 0.0 },
  );
  assert.deepEqual(disabled, []);

  // Maxed profile owns all charms & all badges
  const maxed = buildMaxedProfileStats(starter, ADMIN_EMAIL);
  assert.equal(maxed.unlockedCharms.length, CHARM_CATALOG.length);
  assert.equal(maxed.rating, 2950);
  assert.equal(maxed.equippedCharmId, 'apex_crown');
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
    appTitle: '  DiceFight Pro  ',
    appSubtitle: 'Season 2 Championship',
    themePreset: 'crimson_obsidian',
    announcementBanner: '  Weekend Tournament Live!  ',
    announcementBadge: '  MAJOR  ',
    announcementStyle: 'crimson',
    maintenanceMode: true,
    voiceChatEnabled: false,
    friendsEnabled: false,
    leaderboardEnabled: true,
    defaultMaxHealth: 999,
    defaultStartingCredits: -5,
    defaultCreditsPerTurn: 99,
    defaultTargetWins: 0,
    defaultRoundModifier: 'power_surge',
    overwhelmChipDamage: 9,
    counterMinDamage: 3,
    counterMaxDamage: 1,
  });
  assert.equal(sanitized.appTitle, 'DiceFight Pro');
  assert.equal(sanitized.appSubtitle, 'Season 2 Championship');
  assert.equal(sanitized.themePreset, 'crimson_obsidian');
  assert.equal(sanitized.announcementBanner, 'Weekend Tournament Live!');
  assert.equal(sanitized.announcementBadge, 'MAJOR');
  assert.equal(sanitized.announcementStyle, 'crimson');
  assert.equal(sanitized.maintenanceMode, true);
  assert.equal(sanitized.voiceChatEnabled, false);
  assert.equal(sanitized.friendsEnabled, false);
  assert.equal(sanitized.leaderboardEnabled, true);
  assert.equal(sanitized.defaultMaxHealth, 200);
  assert.equal(sanitized.defaultStartingCredits, 0);
  assert.equal(sanitized.defaultCreditsPerTurn, 10);
  assert.equal(sanitized.defaultTargetWins, 1);
  assert.equal(sanitized.defaultRoundModifier, 'power_surge');
  assert.equal(sanitized.overwhelmChipDamage, 4);
  assert.equal(sanitized.counterMinDamage, 3);
  assert.equal(sanitized.counterMaxDamage, 3);
});

test('all game roles (including Supreme Admin) and charms enforce equal starting HP and Credits while keeping non-HP/CR perks', () => {
  assert.ok(GAME_ROLES.length >= 6);
  assert.equal(sanitizeRole('invalid_role'), 'player');
  assert.equal(sanitizeRole('operator'), 'operator');

  for (const role of GAME_ROLES) {
    assert.equal(role.bonusMaxHp, 0, `${role.id} must have 0 bonusMaxHp`);
    assert.equal(role.bonusStartingCredits, 0, `${role.id} must have 0 bonusStartingCredits`);
    const m = createInitialMatch(DEFAULT_MATCH_CONFIG, 'ai', 'Tester', 'Bot', 'tactician', 'apex_crown', role.id);
    assert.equal(m.players.p1.maxHp, DEFAULT_MATCH_CONFIG.maxHealth, `${role.id} p1 maxHp matches config`);
    assert.equal(m.players.p1.hp, DEFAULT_MATCH_CONFIG.maxHealth, `${role.id} p1 hp matches config`);
    assert.equal(m.players.p1.credits, DEFAULT_MATCH_CONFIG.startingCredits, `${role.id} p1 credits matches config`);
    assert.equal(m.players.p1.maxHp, m.players.p2.maxHp, `${role.id} p1 and p2 have identical maxHp`);
    assert.equal(m.players.p1.credits, m.players.p2.credits, `${role.id} p1 and p2 have identical credits`);
  }

  assert.equal(CHARM_CATALOG.length, 14);
  for (const charm of CHARM_CATALOG) {
    assert.equal(charm.bonusStartingCredits, 0, `${charm.id} charm must not grant extra starting credits`);
  }

  // Strict Supreme Admin role gate: only 'admin' role or verified Firebase Admin email passes
  const adminUser = {
    email: ADMIN_EMAIL,
    emailVerified: true,
    isAnonymous: false,
    providerData: [{ providerId: 'google.com', email: ADMIN_EMAIL }],
  };
  const regularUser = {
    email: 'player@example.com',
    emailVerified: true,
    isAnonymous: false,
    providerData: [{ providerId: 'google.com', email: 'player@example.com' }],
  };
  assert.equal(hasSupremeAdminAccess(null, null), false);
  for (const nonAdminRole of ['player', 'kid', 'vip', 'moderator', 'operator'] as const) {
    const p = createDefaultProfile({ uid: `u_${nonAdminRole}`, displayName: 'Common', accountType: 'guest', role: nonAdminRole });
    assert.equal(hasSupremeAdminAccess(null, p), false, `guest ${nonAdminRole} must never get admin access`);
    assert.equal(hasSupremeAdminAccess(regularUser, p), false, `regular ${nonAdminRole} must never get admin access`);
  }
  const promotedAdmin = createDefaultProfile({ uid: 'u_admin', displayName: 'Boss', accountType: 'google', role: 'admin' });
  assert.equal(hasSupremeAdminAccess(regularUser, promotedAdmin), true);
  assert.equal(hasSupremeAdminAccess(adminUser, null), true);

  const kidSpec = getRoleSpec('kid');
  assert.equal(kidSpec.healPowerBonus, 1);
  assert.equal(kidSpec.canModerateRooms, false);

  const modSpec = getRoleSpec('moderator');
  assert.equal(modSpec.shieldPowerBonus, 1);
  assert.equal(modSpec.canModerateRooms, true);

  const opSpec = getRoleSpec('operator');
  assert.equal(opSpec.attackPowerBonus, 1);
  assert.equal(opSpec.shieldPowerBonus, 1);
  assert.equal(opSpec.canModerateRooms, true);

  // Operator keeps +1 Sword flat bonus on roll while starting with exact equal HP & Credits
  let opMatch = createInitialMatch(DEFAULT_MATCH_CONFIG, 'local', 'OpHero', 'P2', 'tactician', null, 'operator');
  assert.equal(opMatch.players.p1.credits, DEFAULT_MATCH_CONFIG.startingCredits);
  opMatch = resolveCoinToss(opMatch, 'heads', sequenceRng([0.1]));
  opMatch = claimTossReward(opMatch, 'shop_first_credit');
  opMatch = performShopRoll(opMatch, sequenceRng([0.0, 0.1, 0.2]));
  opMatch = finishPlayerShop(opMatch);
  opMatch = performShopRoll(opMatch, sequenceRng([0.0, 0.1, 0.2]));
  opMatch = finishPlayerShop(opMatch);
  opMatch = lockPlayerReady(opMatch, 'p1', '0.0');
  opMatch = lockPlayerReady(opMatch, 'p2', '0.0');
  opMatch = rollPlayerClashDice(opMatch, 'p1', sequenceRng([0.0])); // base roll 1 + operator 1 = 2
  assert.equal(opMatch.clashRolls.p1?.flatBonus, 1);
  assert.equal(opMatch.clashRolls.p1?.rawDamage, 2);

  // Admin gets exact same HP and Credits as everyone else even with Apex Crown equipped
  const adminMatch = createInitialMatch(
    DEFAULT_MATCH_CONFIG,
    'ai',
    OWNER_DISPLAY_NAME,
    'Bot',
    'tactician',
    'apex_crown',
    'admin',
  );
  assert.equal(adminMatch.players.p1.maxHp, DEFAULT_MATCH_CONFIG.maxHealth);
  assert.equal(adminMatch.players.p1.hp, DEFAULT_MATCH_CONFIG.maxHealth);
  assert.equal(adminMatch.players.p1.credits, DEFAULT_MATCH_CONFIG.startingCredits);
  assert.equal(adminMatch.players.p1.maxHp, adminMatch.players.p2.maxHp);
  assert.equal(adminMatch.players.p1.credits, adminMatch.players.p2.credits);

  // Even on next round transition after a KO, Admin and opponent receive identical HP and round Credits
  const roundOverAdmin = {
    ...adminMatch,
    phase: 'round_over' as const,
    roundWinner: 'p1' as const,
  };
  const nextRoundAdmin = startNextRound(roundOverAdmin, sequenceRng([0.2, 0.4, 0.6]));
  assert.equal(nextRoundAdmin.players.p1.maxHp, nextRoundAdmin.players.p2.maxHp);
  assert.equal(nextRoundAdmin.players.p1.hp, nextRoundAdmin.players.p2.hp);
  assert.equal(nextRoundAdmin.players.p1.credits, nextRoundAdmin.players.p2.credits);
});

test('custom name styles and exclusive Admin sovereign avatar gate non-admin users', () => {
  assert.equal(sanitizeAvatarId('sovereign', false), 'crown');
  assert.equal(sanitizeAvatarId('sovereign', true), 'sovereign');
  assert.equal(sanitizeAvatarId('cyber', false), 'cyber');
  assert.equal(sanitizeAvatarId('nonexistent', true), 'dice');

  assert.ok(NAME_STYLE_OPTIONS.length >= 6);
  assert.equal(sanitizeNameStyle('royal'), 'royal');
  assert.equal(sanitizeNameStyle('unknown_style'), 'default');
  assert.equal(getNameStyleSpec('cyber').id, 'cyber');
  assert.ok(getNameStyleSpec('royal').adminOnly);
});

test('FINAL_KO_CATALOG exposes 25 finishers (including Pack 3), unlocks via milestones, and tracks live progress', () => {
  assert.equal(FINAL_KO_CATALOG.length, 25);
  assert.equal(getFinalKoSpec('snipe')?.name, 'Snipe');
  assert.equal(getFinalKoSpec('icebreaker')?.name, 'Icebreaker');
  assert.equal(getFinalKoSpec('the_nuke')?.name, 'The Nuke');
  assert.equal(getFinalKoSpec('hollow_purple')?.name, 'Hollow Purple');
  assert.equal(getFinalKoSpec('frag_out')?.name, 'Frag Out');
  assert.equal(getFinalKoSpec('black_flash')?.name, 'Black Flash');
  assert.equal(getFinalKoSpec('crimson_chain')?.name, 'Crimson Chain');
  assert.equal(getFinalKoSpec('orbital_laser')?.name, 'Orbital Laser');
  assert.equal(getFinalKoSpec('soul_reaper')?.name, 'Soul Reaper');
  assert.equal(getFinalKoSpec('magma_eruption')?.name, 'Magma Eruption');
  assert.equal(getFinalKoSpec('gravity_crush')?.name, 'Gravity Crush');
  assert.equal(getFinalKoSpec('gatling_barrage')?.name, 'Gatling Barrage');
  assert.equal(getFinalKoSpec('domain_collapse')?.name, 'Domain Collapse');
  assert.equal(getFinalKoSpec('railgun_coin')?.name, 'Railgun Coin');
  assert.equal(getFinalKoSpec('time_stop')?.name, 'Time Stop');
  assert.equal(getFinalKoSpec('dragon_fang')?.name, 'Dragon Fang');
  assert.equal(getFinalKoSpec('mirror_dimension')?.name, 'Mirror Dimension');
  assert.equal(getFinalKoSpec('black_hole')?.name, 'Black Hole');
  assert.equal(getFinalKoSpec('judgement_cut')?.name, 'Judgement Cut');
  assert.equal(getFinalKoSpec('hellfire_slam')?.name, 'Hellfire Slam');
  assert.equal(getFinalKoSpec('solar_guillotine')?.name, 'Solar Guillotine');
  assert.equal(getFinalKoSpec('twin_phantom_rush')?.id, 'phantom_blitz');
  assert.equal(getFinalKoSpec('sovereign_verdict')?.id, 'thunder_sovereign');
  assert.equal(getFinalKoSpec('nonexistent'), null);

  const rookie = createDefaultProfile({
    uid: 'ko_tester',
    displayName: 'KoTester',
    accountType: 'guest',
  });
  assert.deepEqual(evaluateUnlockedFinalKos(rookie), []);

  const midTier = {
    ...rookie,
    matchesWon: 2,
    kills: 5,
    totalDamageDealt: 100,
    totalDamageBlocked: 60,
    clashesParried: 8,
    clashesWon: 20,
    biggestRoll: 12,
  };
  const midUnlocks = evaluateUnlockedFinalKos(midTier);
  assert.ok(midUnlocks.includes('frag_out'));
  assert.ok(midUnlocks.includes('black_flash'));
  assert.ok(midUnlocks.includes('crimson_chain'));
  assert.ok(midUnlocks.includes('orbital_laser'));
  assert.ok(midUnlocks.includes('soul_reaper'));
  assert.ok(midUnlocks.includes('magma_eruption'));
  assert.ok(midUnlocks.includes('gravity_crush'));
  assert.equal(midUnlocks.includes('gatling_barrage'), false);

  const gatlingSpec = getFinalKoSpec('gatling_barrage')!;
  const gatlingProg = getFinalKoMilestoneProgress(gatlingSpec, { ...rookie, kills: 6, bestWinStreak: 2 });
  assert.equal(gatlingProg.current, 2);
  assert.equal(gatlingProg.target, 4);
  assert.equal(gatlingProg.pct, 50);

  const afterMilestone = evaluateUnlockedFinalKos({
    ...rookie,
    matchesWon: 7,
    kills: 30,
    coinTossWins: 3,
    totalDamageDealt: 350,
    totalDamageBlocked: 100,
    clashesParried: 12,
    clashesWon: 25,
    biggestRoll: 14,
    rating: 1700,
    bestWinStreak: 5,
  });
  assert.equal(afterMilestone.length, 25);

  // Preserves custom equipped charm (including null), equipped Final KO, and avatar on admin reload
  const customAdmin = {
    ...rookie,
    avatarId: 'cyber' as const,
    nameStyle: 'cyber' as const,
    titleTag: 'Arena Tactician',
    equippedCharmId: null,
    equippedFinalKoId: 'hollow_purple',
  };
  const preserved = buildMaxedProfileStats(customAdmin, OWNER_DISPLAY_NAME, {
    asAdminOwner: true,
    preserveEquipped: true,
  });
  assert.equal(preserved.unlockedFinalKos?.length, 25);
  assert.equal(preserved.equippedCharmId, null);
  assert.equal(preserved.equippedFinalKoId, 'hollow_purple');
  assert.equal(preserved.avatarId, 'cyber');
  assert.equal(preserved.nameStyle, 'cyber');
  assert.equal(preserved.titleTag, 'Arena Tactician');

  // Engine stores activeFinalKos for P1 when passed into createInitialMatch
  const matchWithKo = createInitialMatch(
    DEFAULT_MATCH_CONFIG,
    'ai',
    'KoTester',
    'Bot',
    'tactician',
    'lucky_clover',
    'player',
    'snipe',
  );
  assert.equal(matchWithKo.activeFinalKos?.p1, 'snipe');
  assert.equal(matchWithKo.activeFinalKos?.p2, null);
});



