import test from 'node:test';
import assert from 'node:assert/strict';
import * as catalog from './catalog';
import {
  ATTACK_CATALOG,
  DEFAULT_MATCH_CONFIG,
  getAttackSpec,
  MAX_ACTIVE_SKILLS,
  MAX_ATTACK_LEVEL,
} from './catalog';
import {
  canAffordAction,
  claimTossReward,
  continueToNextClash,
  createInitialMatch,
  drawRandomActiveSkills,
  finishPlayerShop,
  formatDicePoolLabel,
  getDiceMaxCaps,
  getDieMaxForSlot,
  getSkillRollInfo,
  lockPlayerReady,
  performShopRoll,
  performSingleShopSpin,
  purchaseOrUpgradeOffer,
  rerollShopOffers,
  resolveAttackRoll,
  resolveCoinToss,
  resolveSimultaneousClash,
  rollPlayerClashDice,
  rollTriangularShop,
  selectPlayerAttack,
  shuffleActiveSkills,
  startNextRound,
  toggleActiveSkill,
  upgradeOwnedAttack,
} from './engine';
import { chooseAiAttack, getCoachAdvice, runAiShopTurn } from './ai';

function sequenceRng(values: number[]): () => number {
  let idx = 0;
  return () => {
    const val = values[idx % values.length];
    idx++;
    return val;
  };
}

function skipCoinToss(state: ReturnType<typeof createInitialMatch>) {
  const tossed = resolveCoinToss(state, 'heads', sequenceRng([0.1])); // heads -> p1 wins
  return claimTossReward(tossed, 'shop_first_credit');
}

function enterBattleReady(maxHealth = 40) {
  let s = skipCoinToss(createInitialMatch({ ...DEFAULT_MATCH_CONFIG, maxHealth }, 'local'));
  s = performShopRoll(s, sequenceRng([0.0, 0.1, 0.2]));
  s = finishPlayerShop(s);
  s = performShopRoll(s, sequenceRng([0.3, 0.4, 0.5]));
  s = finishPlayerShop(s);
  assert.equal(s.phase, 'attack_select');
  return s;
}

test('unwanted 4 shop boosters are completely removed and all 20 skills use fair standard D6 capped at Lv.2', () => {
  assert.equal('SHOP_ITEMS' in catalog, false, 'SHOP_ITEMS booster list must not exist');
  assert.equal(ATTACK_CATALOG.length, 20);
  assert.equal(MAX_ATTACK_LEVEL, 2);

  for (let tier = 1; tier <= 4; tier++) {
    for (let variant = 1; variant <= 5; variant++) {
      const code = `${tier}.${variant}`;
      const spec = getAttackSpec(code);
      assert.equal(spec.code, code);
      assert.equal(spec.tier, tier);
      assert.equal(spec.cost, tier);
      assert.equal(spec.levels.length, 2, `${code} must be capped at Lv.2`);
      for (const lv of spec.levels) {
        assert.equal(lv.dieSides, 6, `${code} Lv.${lv.level} must use fair standard D6 dice`);
      }
    }
  }

  const fresh = createInitialMatch(DEFAULT_MATCH_CONFIG, 'ai');
  assert.equal('octaInfused' in fresh.players.p1, false);
  assert.equal('rerollTokens' in fresh.players.p1, false);
  assert.equal('shield' in fresh.players.p1, false);
  assert.deepEqual(fresh.players.p1.activeSkills, ['0.0']);
});

test('live coin toss produces balanced Heads and Tails results (never stuck on only tails)', () => {
  let headsCount = 0;
  let tailsCount = 0;
  for (let i = 0; i < 8; i++) {
    const fresh = createInitialMatch(DEFAULT_MATCH_CONFIG, 'ai');
    const tossed = resolveCoinToss(fresh, 'heads');
    if (tossed.coinToss.result === 'heads') headsCount++;
    if (tossed.coinToss.result === 'tails') tailsCount++;
  }
  assert.equal(headsCount, 4);
  assert.equal(tailsCount, 4);
});

test('match starts with cricket coin toss: call heads/tails, determine winner, and claim reward into Shop', () => {
  let state = createInitialMatch(DEFAULT_MATCH_CONFIG, 'ai');
  assert.equal(state.phase, 'coin_toss');

  state = resolveCoinToss(state, 'heads', sequenceRng([0.8]));
  assert.equal(state.coinToss.result, 'tails');
  assert.equal(state.coinToss.winnerSeat, 'p2');

  state = claimTossReward(state, 'counter_shop_credits');
  assert.equal(state.phase, 'shop_roll');
  assert.equal(state.players.p2.credits, DEFAULT_MATCH_CONFIG.startingCredits + 2);
  assert.equal(state.turnSeat, 'p1');
});

test('classic simultaneous clash rules: 2 vs 2 = no dmg, 2 vs 3 = no dmg, 2 vs 4 = higher deals damage', () => {
  // Case 1: 2 vs 2 (Diff 0 -> No damage)
  let sEqual = enterBattleReady(40);
  sEqual = resolveSimultaneousClash(sEqual, sequenceRng([0.2, 0.2])); // both roll 2
  assert.equal(sEqual.lastClash?.p1Roll.rawDamage, 2);
  assert.equal(sEqual.lastClash?.p2Roll.rawDamage, 2);
  assert.equal(sEqual.lastClash?.difference, 0);
  assert.equal(sEqual.lastClash?.isSwordTie, true);
  assert.equal(sEqual.lastClash?.winnerSeat, 'tie');
  assert.equal(sEqual.lastClash?.damageDealt, 0);
  assert.equal(sEqual.players.p1.hp, 40);
  assert.equal(sEqual.players.p2.hp, 40);

  // Case 2: 2 vs 3 (Diff 1 -> No damage)
  let sDiff1 = enterBattleReady(40);
  sDiff1 = resolveSimultaneousClash(sDiff1, sequenceRng([0.2, 0.4])); // P1=2, P2=3
  assert.equal(sDiff1.lastClash?.p1Roll.rawDamage, 2);
  assert.equal(sDiff1.lastClash?.p2Roll.rawDamage, 3);
  assert.equal(sDiff1.lastClash?.difference, 1);
  assert.equal(sDiff1.lastClash?.isSwordTie, true);
  assert.equal(sDiff1.lastClash?.winnerSeat, 'tie');
  assert.equal(sDiff1.lastClash?.damageDealt, 0);
  assert.equal(sDiff1.players.p1.hp, 40);
  assert.equal(sDiff1.players.p2.hp, 40);

  // Case 3: 2 vs 4 (Diff 2 -> Higher attacker P2 deals 4 damage to P1)
  let sDiff2 = enterBattleReady(40);
  sDiff2 = resolveSimultaneousClash(sDiff2, sequenceRng([0.2, 0.55])); // P1=2, P2=4
  assert.equal(sDiff2.lastClash?.p1Roll.rawDamage, 2);
  assert.equal(sDiff2.lastClash?.p2Roll.rawDamage, 4);
  assert.equal(sDiff2.lastClash?.difference, 2);
  assert.equal(sDiff2.lastClash?.isSwordTie, false);
  assert.equal(sDiff2.lastClash?.winnerSeat, 'p2');
  assert.equal(sDiff2.lastClash?.damageDealt, 4);
  assert.equal(sDiff2.players.p1.hp, 36);
  assert.equal(sDiff2.players.p2.hp, 40);
});

test('Direct HP damage applies immediately, Heal caps at Max HP, and HP never drops below 0', () => {
  let sDirect = enterBattleReady(40);
  // P1 rolls 6 (0.99), P2 rolls 1 (0.0) -> 6 direct HP damage (40 -> 34)
  sDirect = resolveSimultaneousClash(sDirect, sequenceRng([0.99, 0.0]));
  assert.equal(sDirect.lastClash?.damageDealt, 6);
  assert.equal(sDirect.players.p2.hp, 34);

  // Healing skill (1.4 Leech Tap) caps strictly at Max HP
  let sHeal = enterBattleReady(30);
  sHeal.players.p1.attacks.push({ code: '1.4', level: 1 });
  sHeal.players.p1.activeSkills = ['0.0', '1.4'];
  sHeal.players.p1.hp = 29; // Only 1 HP missing
  sHeal = selectPlayerAttack(sHeal, 'p1', '1.4');
  // P1 rolls 6 (0.99), P2 rolls 1 (0.0) -> P1 deals 6 dmg & heals -> capped at +1 HP (30/30)
  sHeal = resolveSimultaneousClash(sHeal, sequenceRng([0.99, 0.0]));
  assert.equal(sHeal.players.p1.hp, 30, 'HP must be capped strictly at Max HP');
  assert.equal(sHeal.lastClash?.p1Hands.healedAmount, 1);

  // Overkill never drops HP below 0
  let sOverkill = enterBattleReady(40);
  sOverkill.players.p2.hp = 2;
  sOverkill = resolveSimultaneousClash(sOverkill, sequenceRng([0.99, 0.0]));
  assert.equal(sOverkill.players.p2.hp, 0);
  assert.equal(sOverkill.phase, 'round_over');
});

test('strict max 3 active skills limit, max Lv.2 upgrade cap, and 1 CR shop re-roll', () => {
  let state = skipCoinToss(
    createInitialMatch(
      { ...DEFAULT_MATCH_CONFIG, startingCredits: 15, enabledCodes: ['1.1', '1.2', '1.3', '1.4', '1.5'] },
      'local',
    ),
  );
  const startCr = state.players.p1.credits;
  state = performShopRoll(state, sequenceRng([0.0, 0.25, 0.5]));
  const firstOffer = state.shopOffers[0];
  const cost = getAttackSpec(firstOffer).cost;

  state = purchaseOrUpgradeOffer(state, firstOffer);
  assert.equal(state.players.p1.credits, startCr - cost);
  assert.equal(state.players.p1.attacks.find((a) => a.code === firstOffer)?.level, 1);

  state = upgradeOwnedAttack(state, firstOffer);
  assert.equal(state.players.p1.attacks.find((a) => a.code === firstOffer)?.level, 2);

  // Blocked from upgrading past Lv.2
  assert.equal(canAffordAction(state.players.p1, firstOffer).allowed, false);

  // Re-roll shop costs strictly 1 CR
  const crBeforeReroll = state.players.p1.credits;
  state = rerollShopOffers(state, sequenceRng([0.9, 0.8, 0.7]));
  assert.equal(state.players.p1.credits, crBeforeReroll - 1);
  assert.equal(state.shopOffers.length, 3);

  // Max 3 active skills drawn when owning 4+ purchased skills
  const drawn = drawRandomActiveSkills(
    [
      { code: '0.0', level: 1 },
      { code: '1.1', level: 1 },
      { code: '1.2', level: 1 },
      { code: '1.3', level: 1 },
      { code: '1.4', level: 1 },
    ],
    sequenceRng([0.1, 0.8, 0.3, 0.6]),
  );
  assert.equal(drawn.length, MAX_ACTIVE_SKILLS);
  assert.equal(new Set(drawn).size, MAX_ACTIVE_SKILLS);
  assert.equal(drawn.includes('0.0'), false);

  const shuffled = shuffleActiveSkills(state, 'p1', sequenceRng([0.5, 0.2]));
  assert.ok(shuffled.players.p1.activeSkills.length <= MAX_ACTIVE_SKILLS);

  const toggled = toggleActiveSkill(state, 'p1', firstOffer);
  assert.ok(toggled.players.p1.activeSkills.length <= MAX_ACTIVE_SKILLS);
});

test('triangular shop roll 6 spins, post-KO shop loop, and single-action AI selection', () => {
  const customPool = ['1.2', '2.4', '3.1', '4.5'];
  const rolled = rollTriangularShop(customPool, sequenceRng([0.0, 0.5, 0.99]));
  assert.equal(rolled.spins.length, 6);
  assert.equal(rolled.offers.length, 3);

  let state = skipCoinToss(
    createInitialMatch(
      { maxHealth: 20, startingCredits: 5, creditsPerTurn: 3, targetWins: 3, enabledCodes: ['1.1', '2.1', '3.1'] },
      'ai',
    ),
  );
  const rng = sequenceRng([0.1, 0.2, 0.5, 0.3, 0.8, 0.4]);
  for (let i = 1; i <= 6; i++) {
    state = performSingleShopSpin(state, rng);
    assert.equal(state.shopSpins.length, i);
  }
  assert.equal(state.phase, 'shop_buy');
  state = finishPlayerShop(state);
  state = runAiShopTurn(state, sequenceRng([0.2, 0.5, 0.8]));
  assert.equal(state.phase, 'attack_select');

  // KO P2 via Turn-Wise Stickman Rolling -> Round Over -> Shop returns with +credits & Round Modifier
  state.players.p2.hp = 3;
  state = lockPlayerReady(state, 'p1', state.players.p1.activeSkills[0]);
  state = lockPlayerReady(state, 'p2', state.players.p2.activeSkills[0]);
  assert.equal(state.phase, 'clash_roll');
  assert.equal(state.clashRollSeat, 'p1');
  state = rollPlayerClashDice(state, 'p1', sequenceRng([0.99])); // P1 high roll
  assert.equal(state.phase, 'clash_roll');
  assert.equal(state.clashRollSeat, 'p2');
  assert.ok(state.clashRolls.p1);
  assert.equal(state.clashRolls.p2, null);
  state = rollPlayerClashDice(state, 'p2', sequenceRng([0.0])); // P2 low roll -> KO!
  assert.equal(state.phase, 'round_over');
  assert.equal(state.players.p1.wins, 1);

  const p1CrBefore = state.players.p1.credits;
  const p2CrBefore = state.players.p2.credits;
  state = startNextRound(state, sequenceRng([0.0, 0.4, 0.8]));
  assert.equal(state.phase, 'shop_roll');
  assert.equal(state.roundNumber, 2);
  assert.equal(state.players.p1.credits, p1CrBefore + 3);
  assert.equal(state.players.p2.credits, p2CrBefore + 4);
  assert.notEqual(state.roundModifier, 'standard');

  // Verify continueToNextClash, resolveAttackRoll, AI attack pick, and Coach advice
  const nextB = continueToNextClash(resolveSimultaneousClash(enterBattleReady(40), sequenceRng([0.9, 0.1])));
  assert.equal(nextB.phase, 'attack_select');
  assert.equal(nextB.turnNumber, 2);

  const rollCheck = resolveAttackRoll('p1', '3.1', 1, sequenceRng([0.5]));
  assert.equal(rollCheck.dieSides, 6);
  assert.equal(rollCheck.rawDamage, 8);

  const demo = createInitialMatch(DEFAULT_MATCH_CONFIG, 'demo');
  assert.ok(getCoachAdvice(demo).doTip.includes('Toss Coin'));
  const aiPick = chooseAiAttack(demo, 'p2');
  assert.ok(demo.players.p2.activeSkills.includes(aiPick));
});

test('turn-wise clash_roll rolls 1, 2, or 3 dice matching chosen action and ignores out-of-turn rolls', () => {
  let state = enterBattleReady(40);
  // Equip P1 with 4.2 Triple Tempest (3D6) and P2 with 2.2 Double Dice (2D6)
  state.players.p1.attacks.push({ code: '4.2', level: 1 });
  state.players.p1.activeSkills = ['0.0', '4.2'];
  state.players.p2.attacks.push({ code: '2.2', level: 1 });
  state.players.p2.activeSkills = ['0.0', '2.2'];

  state = lockPlayerReady(state, 'p1', '4.2');
  assert.equal(state.phase, 'attack_select');
  state = lockPlayerReady(state, 'p2', '2.2');
  assert.equal(state.phase, 'clash_roll');
  assert.equal(state.clashRollSeat, 'p1');

  assert.equal(getSkillRollInfo(state, 'p1').diceCount, 3);
  assert.deepEqual(getSkillRollInfo(state, 'p1').dieMaxes, [6, 5, 4]);
  assert.equal(getSkillRollInfo(state, 'p1').dicePoolLabel, '3D (6·5·4)');
  assert.equal(getSkillRollInfo(state, 'p2').diceCount, 2);
  assert.deepEqual(getSkillRollInfo(state, 'p2').dieMaxes, [6, 5]);
  assert.equal(getSkillRollInfo(state, 'p2').dicePoolLabel, '2D (6·5)');

  // Out-of-turn roll by P2 before P1 must be ignored
  const ignored = rollPlayerClashDice(state, 'p2', sequenceRng([0.5]));
  assert.equal(ignored, state);

  // P1 rolls 3 stepped dice (caps 6, 5, 4): [0.75, 0.75, 0.99] -> [5, 4, 4] = 13
  state = rollPlayerClashDice(state, 'p1', sequenceRng([0.75, 0.75, 0.99]));
  assert.equal(state.phase, 'clash_roll');
  assert.equal(state.clashRollSeat, 'p2');
  assert.deepEqual(state.clashRolls.p1?.baseDice, [5, 4, 4]);
  assert.equal(state.clashRolls.p1?.rawDamage, 13);
  assert.equal(state.clashRolls.p2, null);

  // P2 rolls 2 stepped dice (caps 6, 5): [0.2, 0.2] -> [2, 2] = 4
  state = rollPlayerClashDice(state, 'p2', sequenceRng([0.2, 0.2]));
  assert.equal(state.phase, 'clash_result');
  assert.deepEqual(state.clashRolls.p2?.baseDice, [2, 2]);
  assert.equal(state.clashRolls.p2?.rawDamage, 4);
  assert.equal(state.lastClash?.winnerSeat, 'p1');
  assert.equal(state.lastClash?.damageDealt, 13);
  assert.equal(state.players.p2.hp, 27);
});

test('stepped multi-dice caps: 1D max 6, 2D max 6 then 5, 3D max 6 then 5 then 4 (including re-spins & bonus dice)', () => {
  assert.equal(getDieMaxForSlot(0), 6);
  assert.equal(getDieMaxForSlot(1), 5);
  assert.equal(getDieMaxForSlot(2), 4);
  assert.deepEqual(getDiceMaxCaps(1), [6]);
  assert.deepEqual(getDiceMaxCaps(2), [6, 5]);
  assert.deepEqual(getDiceMaxCaps(3), [6, 5, 4]);
  assert.equal(formatDicePoolLabel(1), '1D6');
  assert.equal(formatDicePoolLabel(2), '2D (6·5)');
  assert.equal(formatDicePoolLabel(3), '3D (6·5·4)');

  // Max RNG (0.9999) produces exact stepped maximums
  const r1 = resolveAttackRoll('p1', '0.0', 1, () => 0.9999);
  assert.deepEqual(r1.baseDice, [6]);

  const r2 = resolveAttackRoll('p1', '2.2', 1, () => 0.9999);
  assert.deepEqual(r2.baseDice, [6, 5]);
  assert.equal(r2.rawDamage, 11);

  const r3 = resolveAttackRoll('p1', '4.2', 1, () => 0.9999);
  assert.deepEqual(r3.baseDice, [6, 5, 4]);
  assert.equal(r3.rawDamage, 15);

  // 2D skill with respinOnMax (4.3 Dragon Smash): bonus die caps at 4
  const rBonus = resolveAttackRoll('p1', '4.3', 1, () => 0.9999);
  assert.deepEqual(rBonus.baseDice, [6, 5]);
  assert.deepEqual(rBonus.bonusDice, [4]);

  // 1D skill with respinOnMax (1.3 Lucky Strike): bonus die caps at 6
  const r1Bonus = resolveAttackRoll('p1', '1.3', 1, () => 0.9999);
  assert.deepEqual(r1Bonus.baseDice, [6]);
  assert.deepEqual(r1Bonus.bonusDice, [6]);

  // 2D skill with respinLowest (3.3 Savage Twin): re-spun die respects its slot cap
  const rRespin = resolveAttackRoll('p1', '3.3', 1, sequenceRng([0.99, 0.0, 0.99]));
  assert.deepEqual(rRespin.baseDice, [6, 5]);
  assert.deepEqual(rRespin.rerolledDice, [{ from: 1, to: 5 }]);

  // Sweep 100 samples across 0..0.999 to verify strict bounds on 2D & 3D
  for (let i = 0; i < 100; i++) {
    const sample = i / 100;
    const roll2d = resolveAttackRoll('p1', '2.4', 1, sequenceRng([sample, (sample + 0.37) % 1, (sample + 0.73) % 1]));
    assert.ok(roll2d.baseDice[0] >= 1 && roll2d.baseDice[0] <= 6);
    assert.ok(roll2d.baseDice[1] >= 1 && roll2d.baseDice[1] <= 5);

    const roll3d = resolveAttackRoll('p1', '4.2', 2, sequenceRng([sample, (sample + 0.29) % 1, (sample + 0.61) % 1]));
    assert.ok(roll3d.baseDice[0] >= 1 && roll3d.baseDice[0] <= 6);
    assert.ok(roll3d.baseDice[1] >= 1 && roll3d.baseDice[1] <= 5);
    assert.ok(roll3d.baseDice[2] >= 1 && roll3d.baseDice[2] <= 4);
  }
});

