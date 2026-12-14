import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialMatch, rollPlayerClashDice } from './engine';
import { DEFAULT_MATCH_CONFIG } from './catalog';
import {
  adminAdjustCredits,
  adminAdjustHp,
  adminBuildInstantFinisherState,
  adminGrantAndEquipSkill,
  adminSetCharm,
  adminSetFinalKo,
  adminSetRoundModifier,
  adminSetWins,
  adminSkipToPhase,
  adminUnequipSkill,
  adminUnlockAllSkills,
  applyOfflineAdminCombatCheats,
  buildForcedDiceRng,
  DEFAULT_OFFLINE_ADMIN_CHEATS,
} from './adminSandbox';

test('admin sandbox empowers admin mutations across all match modes including online PvP', () => {
  const online = createInitialMatch(DEFAULT_MATCH_CONFIG, 'online', 'HostAdmin', 'GuestP2');

  // Test admin can adjust credits in online match
  const withCredits = adminAdjustCredits(online, 'p1', 50, 'add');
  assert.equal(withCredits.players.p1.credits, online.players.p1.credits + 50);

  // Test admin can adjust HP in online match
  const withHp = adminAdjustHp(online, 'p1', 99, 'set');
  assert.equal(withHp.players.p1.hp, 99);

  // Test admin can grant & equip skills in online match
  const withSkill = adminGrantAndEquipSkill(online, 'p1', '4.1', 2);
  assert.ok(withSkill.players.p1.activeSkills.includes('4.1'));

  // Test admin can unlock all 20 skills in online match
  const withAllSkills = adminUnlockAllSkills(online, 'p1');
  assert.ok(withAllSkills.players.p1.attacks.length >= 21);

  // Test admin can set wins in online match
  const withWins = adminSetWins(online, 'p1', 2);
  assert.equal(withWins.players.p1.wins, 2);

  // Test admin can set charms & KOs in online match
  const withCharm = adminSetCharm(online, 'p1', 'crimson_edge');
  assert.equal(withCharm.activeCharms?.p1, 'crimson_edge');

  const withFinalKo = adminSetFinalKo(online, 'p1', 'the_nuke');
  assert.equal(withFinalKo.activeFinalKos?.p1, 'the_nuke');

  // Test admin can skip phases and trigger instant finisher
  const withPhase = adminSkipToPhase(online, 'battle');
  assert.equal(withPhase.phase, 'attack_select');

  const finisher = adminBuildInstantFinisherState(online, 'p1', 'the_nuke');
  assert.ok(finisher);
  assert.equal(finisher.nextState.phase, 'match_over');
  assert.equal(finisher.nextState.matchWinner, 'p1');
});

test('admin can grant and equip favorite Lv.2 skills, adjust HP/CR/wins, charms, KOs, and phase in AI match', () => {
  let state = createInitialMatch(DEFAULT_MATCH_CONFIG, 'ai', 'AdminHero', 'Robot AI');

  state = adminSkipToPhase(state, 'battle');
  assert.equal(state.phase, 'attack_select');

  state = adminGrantAndEquipSkill(state, 'p1', '4.1', 2);
  state = adminGrantAndEquipSkill(state, 'p1', '4.2', 2);
  state = adminGrantAndEquipSkill(state, 'p1', '4.3', 2);
  assert.deepEqual(state.players.p1.activeSkills, ['4.1', '4.2', '4.3']);
  assert.equal(state.players.p1.attacks.find((a) => a.code === '4.1')?.level, 2);

  state = adminUnequipSkill(state, 'p1', '4.2');
  assert.deepEqual(state.players.p1.activeSkills, ['4.1', '4.3']);

  state = adminUnlockAllSkills(state, 'p1');
  assert.ok(state.players.p1.attacks.length >= 21);

  state = adminAdjustHp(state, 'p1', 50, 'set');
  assert.equal(state.players.p1.hp, 50);
  assert.equal(state.players.p1.maxHp, 50);

  state = adminAdjustCredits(state, 'p1', 100, 'add');
  assert.equal(state.players.p1.credits, DEFAULT_MATCH_CONFIG.startingCredits + 100);

  state = adminSetWins(state, 'p1', 2);
  assert.equal(state.players.p1.wins, 2);

  state = adminSetCharm(state, 'p1', 'crimson_edge');
  assert.equal(state.activeCharms?.p1, 'crimson_edge');

  state = adminSetFinalKo(state, 'p1', 'the_nuke');
  assert.equal(state.activeFinalKos?.p1, 'the_nuke');

  state = adminSetRoundModifier(state, 'power_surge');
  assert.equal(state.roundModifier, 'power_surge');
});

test('forced dice RNG, God Mode, and One-Hit KO cheats work cleanly in clashes', () => {
  const rng6 = buildForcedDiceRng(6);
  const rng1 = buildForcedDiceRng(1);
  assert.equal(Math.floor(rng6() * 6) + 1, 6);
  assert.equal(Math.floor(rng1() * 6) + 1, 1);

  let state = createInitialMatch(DEFAULT_MATCH_CONFIG, 'ai', 'AdminHero', 'Robot AI');
  state = adminSkipToPhase(state, 'battle');
  state = {
    ...state,
    phase: 'clash_roll',
    clashRollSeat: 'p1',
    clashRolls: { p1: null, p2: null },
  };

  // Test God Mode protects P1 when P2 wins clash
  const afterP1Low = rollPlayerClashDice(state, 'p1', rng1);
  const afterP2High = rollPlayerClashDice(afterP1Low, 'p2', rng6);
  assert.ok(afterP2High.players.p1.hp < state.players.p1.hp);

  const godProtected = applyOfflineAdminCombatCheats(afterP1Low, afterP2High, {
    ...DEFAULT_OFFLINE_ADMIN_CHEATS,
    godModeP1: true,
  });
  assert.equal(godProtected.players.p1.hp, afterP1Low.players.p1.hp);

  // Test One-Hit KO immediately drops P2 to 0 HP when P1 wins clash
  const afterP1High = rollPlayerClashDice(state, 'p1', rng6);
  const afterP2Low = rollPlayerClashDice(afterP1High, 'p2', rng1);
  const ohko = applyOfflineAdminCombatCheats(afterP1High, afterP2Low, {
    ...DEFAULT_OFFLINE_ADMIN_CHEATS,
    oneHitKoP1: true,
  });
  assert.equal(ohko.players.p2.hp, 0);
  assert.equal(ohko.phase, 'round_over');
  assert.equal(ohko.players.p1.wins, 1);
});

test('adminBuildInstantFinisherState creates valid match_over finisher state for both P1 and P2', () => {
  const base = createInitialMatch(DEFAULT_MATCH_CONFIG, 'ai', 'AdminHero', 'Robot AI');
  const p1Trigger = adminBuildInstantFinisherState(base, 'p1', 'the_nuke');
  assert.ok(p1Trigger);
  assert.equal(p1Trigger.nextState.phase, 'match_over');
  assert.equal(p1Trigger.nextState.matchWinner, 'p1');
  assert.equal(p1Trigger.nextState.players.p2.hp, 0);
  assert.equal(p1Trigger.clash.finalKoId, 'the_nuke');

  const p2Trigger = adminBuildInstantFinisherState(base, 'p2', 'hollow_purple');
  assert.ok(p2Trigger);
  assert.equal(p2Trigger.nextState.matchWinner, 'p2');
  assert.equal(p2Trigger.nextState.players.p1.hp, 0);
  assert.equal(p2Trigger.clash.finalKoId, 'hollow_purple');
});

test('God Mode P2 and One-Hit KO P2 protect and empower Admin playing in P2 seat', () => {
  const rng6 = buildForcedDiceRng(6);
  const rng1 = buildForcedDiceRng(1);

  let state = createInitialMatch(DEFAULT_MATCH_CONFIG, 'online', 'P1Player', 'AdminGuest');
  state = adminSkipToPhase(state, 'battle');
  state = {
    ...state,
    phase: 'clash_roll',
    clashRollSeat: 'p1',
    clashRolls: { p1: null, p2: null },
  };

  // God Mode P2 protects P2 when P1 wins clash
  const afterP1High = rollPlayerClashDice(state, 'p1', rng6);
  const afterP2Low = rollPlayerClashDice(afterP1High, 'p2', rng1);
  assert.ok(afterP2Low.players.p2.hp < state.players.p2.hp);

  const godProtectedP2 = applyOfflineAdminCombatCheats(afterP1High, afterP2Low, {
    ...DEFAULT_OFFLINE_ADMIN_CHEATS,
    godModeP2: true,
  });
  assert.equal(godProtectedP2.players.p2.hp, afterP1High.players.p2.hp);

  // One-Hit KO P2 immediately drops P1 to 0 HP when P2 wins clash
  const afterP1Low = rollPlayerClashDice(state, 'p1', rng1);
  const afterP2High = rollPlayerClashDice(afterP1Low, 'p2', rng6);
  const ohkoP2 = applyOfflineAdminCombatCheats(afterP1Low, afterP2High, {
    ...DEFAULT_OFFLINE_ADMIN_CHEATS,
    oneHitKoP2: true,
  });
  assert.equal(ohkoP2.players.p1.hp, 0);
  assert.equal(ohkoP2.phase, 'round_over');
  assert.equal(ohkoP2.players.p2.wins, 1);
});
