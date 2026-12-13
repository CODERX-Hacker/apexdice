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
import { resolveFinalKoDirection, resolveFinalKoMoveId } from './finalKoRenderer';
import {
  canAffordAction,
  claimTossReward,
  computeConditionalBlockHeal,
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

  // Healing skill (1.4 Vital Potion: Potion + Shield) NEVER full-heals at 29/30 HP (leaves >= 1 HP below max)
  let sHealNearFull = enterBattleReady(30);
  sHealNearFull.players.p1.attacks.push({ code: '1.4', level: 1 });
  sHealNearFull.players.p1.activeSkills = ['0.0', '1.4'];
  sHealNearFull.players.p1.hp = 29; // Only 1 HP missing -> must NOT full-heal to 30/30
  sHealNearFull = selectPlayerAttack(sHealNearFull, 'p1', '1.4');
  sHealNearFull = resolveSimultaneousClash(sHealNearFull, sequenceRng([0.99, 0.0]));
  assert.equal(sHealNearFull.players.p1.hp, 29, 'Heal must never full-heal to 100% Max HP');
  assert.equal(sHealNearFull.lastClash?.p1Hands.healedAmount, 0);
  assert.equal(sHealNearFull.lastClash?.shieldOutcome, 'blocked');

  // Clean block (margin >= 2) while wounded heals partially and never full-heals
  let sHealPartial = enterBattleReady(30);
  sHealPartial.players.p1.attacks.push({ code: '1.4', level: 1 });
  sHealPartial.players.p1.activeSkills = ['0.0', '1.4'];
  sHealPartial.players.p1.hp = 20;
  sHealPartial = selectPlayerAttack(sHealPartial, 'p1', '1.4');
  // P1 rolls 6 Shield, P2 rolls 1 Sword -> margin 5 (>= 2) -> Clean Block heals +3 (20 -> 23)
  sHealPartial = resolveSimultaneousClash(sHealPartial, sequenceRng([0.99, 0.0]));
  assert.equal(sHealPartial.players.p1.hp, 23);
  assert.equal(sHealPartial.lastClash?.p1Hands.healedAmount, 3);
  assert.equal(sHealPartial.lastClash?.p1Hands.healCount, 1);
  assert.equal(sHealPartial.lastClash?.p1Hands.shieldCount, 1);
  assert.equal(sHealPartial.lastClash?.p1Hands.swordCount, 0);
  assert.equal(sHealPartial.lastClash?.shieldOutcome, 'blocked');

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
  assert.equal(state.players.p2.credits, p2CrBefore + 3);
  assert.equal(state.players.p1.maxHp, state.players.p2.maxHp);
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

test('all 20 skills are balanced across Attack (sword), Block (shield), and Heal (potion + shield) with block/penetration mechanics', () => {
  const swords = ATTACK_CATALOG.filter((a) => a.handKind === 'sword');
  const shields = ATTACK_CATALOG.filter((a) => a.handKind === 'shield');
  const heals = ATTACK_CATALOG.filter((a) => a.handKind === 'heal');

  assert.equal(ATTACK_CATALOG.length, 20);
  assert.ok(swords.length >= 8, 'At least 8 attack sword skills');
  assert.ok(shields.length >= 5, 'At least 5 block shield skills');
  assert.ok(heals.length >= 4, 'At least 4 heal potion + shield skills');
  assert.equal(swords.length + shields.length + heals.length, 20);

  // Case 1: Attack <= Shield (margin 2) with Counter shield (2.3 Tower Shield) -> Blocked + Counter riposte!
  let sBlock = enterBattleReady(40);
  sBlock.players.p2.attacks.push({ code: '2.3', level: 1 }); // 2.3 Tower Shield: Counter, 1D6 + 2 Block
  sBlock.players.p2.activeSkills = ['0.0', '2.3'];
  sBlock = selectPlayerAttack(sBlock, 'p1', '0.0'); // 1D6 Sword
  sBlock = selectPlayerAttack(sBlock, 'p2', '2.3');
  // P1 rolls 4 (0.55 -> 4), P2 rolls 4 (0.55 -> 4+2=6 Shield) -> 4 <= 6 (margin 2) -> BLOCKED + Counter 2 DMG to P1!
  sBlock = resolveSimultaneousClash(sBlock, sequenceRng([0.55, 0.55]));
  assert.equal(sBlock.lastClash?.shieldOutcome, 'blocked');
  assert.equal(sBlock.lastClash?.shieldDefenderSeat, 'p2');
  assert.equal(sBlock.lastClash?.damageDealt, 0);
  assert.equal(sBlock.lastClash?.damageBlocked, 4);
  assert.equal(sBlock.lastClash?.counterDamageDealt, 2);
  assert.equal(sBlock.lastClash?.classTriggered, 'Counter');
  assert.equal(sBlock.players.p2.hp, 40);
  assert.equal(sBlock.players.p1.hp, 38);
  assert.equal(sBlock.lastClash?.p2Hands.shieldCount, 1);
  assert.equal(sBlock.lastClash?.p2Hands.swordCount, 0);
  assert.equal(sBlock.lastClash?.p2Hands.healCount, 0);

  // Case 2: Overwhelm Sword (4.1 Titan Hammer) > Shield -> Penetrated + +2 Overwhelm breach bonus!
  let sPierce = enterBattleReady(40);
  sPierce.players.p1.attacks.push({ code: '4.1', level: 1 }); // 4.1 Titan Hammer: Overwhelm, 2D (6·5) + 4
  sPierce.players.p1.activeSkills = ['0.0', '4.1'];
  sPierce.players.p2.attacks.push({ code: '1.2', level: 1 }); // 1.2 Iron Buckler: 1D6 Block (re-spin 1)
  sPierce.players.p2.activeSkills = ['0.0', '1.2'];
  sPierce = selectPlayerAttack(sPierce, 'p1', '4.1');
  sPierce = selectPlayerAttack(sPierce, 'p2', '1.2');
  // P1 rolls max [6, 5] + 4 = 15 Attack; P2 rolls [3] -> 15 - 3 = 12 + 2 (Overwhelm) = 14 DMG!
  sPierce = resolveSimultaneousClash(sPierce, sequenceRng([0.99, 0.99, 0.4]));
  assert.equal(sPierce.lastClash?.p1Roll.rawDamage, 15);
  assert.equal(sPierce.lastClash?.p2Roll.rawDamage, 3);
  assert.equal(sPierce.lastClash?.shieldOutcome, 'penetrated');
  assert.equal(sPierce.lastClash?.shieldDefenderSeat, 'p2');
  assert.equal(sPierce.lastClash?.damageBlocked, 3);
  assert.equal(sPierce.lastClash?.damageDealt, 14);
  assert.equal(sPierce.lastClash?.classTriggered, 'Overwhelm');
  assert.equal(sPierce.players.p2.hp, 26);

  // Case 3: Heavy hit (>5 DMG) piercing a Heal skill (1.4 Vital Potion) MUST cancel healing completely (0 HP healed!)
  let sHealPierce = enterBattleReady(30);
  sHealPierce.players.p2.hp = 15;
  sHealPierce.players.p1.attacks.push({ code: '4.1', level: 1 }); // Overwhelm, 15 Attack on max
  sHealPierce.players.p1.activeSkills = ['0.0', '4.1'];
  sHealPierce.players.p2.attacks.push({ code: '1.4', level: 1 }); // Vital Potion: 1D6 Shield + Clean Block Heal +3
  sHealPierce.players.p2.activeSkills = ['0.0', '1.4'];
  sHealPierce = selectPlayerAttack(sHealPierce, 'p1', '4.1');
  sHealPierce = selectPlayerAttack(sHealPierce, 'p2', '1.4');
  // P1 = 15, P2 Shield = 5 -> 15 - 5 + 2 (Overwhelm) = 12 DMG (>5 DMG) -> 0 HP healed -> P2 ends at 3 HP
  sHealPierce = resolveSimultaneousClash(sHealPierce, sequenceRng([0.99, 0.99, 0.7]));
  assert.equal(sHealPierce.lastClash?.p2Hands.healCount, 1);
  assert.equal(sHealPierce.lastClash?.p2Hands.shieldCount, 1);
  assert.equal(sHealPierce.lastClash?.p2Hands.healedAmount, 0, 'Taking >5 DMG must cancel healing');
  assert.equal(sHealPierce.lastClash?.shieldOutcome, 'penetrated');
  assert.equal(sHealPierce.lastClash?.damageDealt, 12);
  assert.equal(sHealPierce.players.p2.hp, 3);
  assert.ok(sHealPierce.lastClash?.summary.includes('>5 DMG'));
});

test('conditional Heal rules: impossible on >5 DMG or penetration, 0 on tight block/standoff, partial non-full on clean block; plus Crit & Overwhelm chip', () => {
  // Unit assertions on computeConditionalBlockHeal
  assert.equal(
    computeConditionalBlockHeal({
      rawHeal: 5,
      currentHp: 12,
      maxHp: 30,
      shieldOutcome: 'penetrated',
      atkPower: 12,
      defShield: 4,
      damageTaken: 8,
    }).reason,
    'heavy_damage',
  );
  assert.equal(
    computeConditionalBlockHeal({
      rawHeal: 5,
      currentHp: 12,
      maxHp: 30,
      shieldOutcome: 'blocked',
      atkPower: 5,
      defShield: 6,
      damageTaken: 0,
    }).reason,
    'tight_block',
  );
  assert.equal(
    computeConditionalBlockHeal({
      rawHeal: 8,
      currentHp: 28,
      maxHp: 30,
      shieldOutcome: 'blocked',
      atkPower: 2,
      defShield: 6,
      damageTaken: 0,
    }).healed,
    1,
    'Must never restore to 100% Max HP (28 -> 29, not 30)',
  );

  // Tight block (4 vs 5, margin 1) with 1.4 Vital Potion blocks 0 DMG but does NOT trigger heal
  let sTight = enterBattleReady(30);
  sTight.players.p2.hp = 18;
  sTight.players.p2.attacks.push({ code: '1.4', level: 1 });
  sTight.players.p2.activeSkills = ['0.0', '1.4'];
  sTight = selectPlayerAttack(sTight, 'p1', '0.0');
  sTight = selectPlayerAttack(sTight, 'p2', '1.4');
  // P1 rolls 4 (0.55), P2 rolls 5 (0.7) -> margin 1 -> blocked, 0 HP healed
  sTight = resolveSimultaneousClash(sTight, sequenceRng([0.55, 0.7]));
  assert.equal(sTight.lastClash?.shieldOutcome, 'blocked');
  assert.equal(sTight.lastClash?.damageDealt, 0);
  assert.equal(sTight.lastClash?.p2Hands.healedAmount, 0);
  assert.equal(sTight.players.p2.hp, 18);

  // Defensive Standoff (Heal vs Shield) -> 0 HP healed
  let sStandoff = enterBattleReady(30);
  sStandoff.players.p1.hp = 15;
  sStandoff.players.p1.attacks.push({ code: '1.4', level: 1 });
  sStandoff.players.p1.activeSkills = ['0.0', '1.4'];
  sStandoff.players.p2.attacks.push({ code: '1.2', level: 1 });
  sStandoff.players.p2.activeSkills = ['0.0', '1.2'];
  sStandoff = selectPlayerAttack(sStandoff, 'p1', '1.4');
  sStandoff = selectPlayerAttack(sStandoff, 'p2', '1.2');
  sStandoff = resolveSimultaneousClash(sStandoff, sequenceRng([0.9, 0.4]));
  assert.equal(sStandoff.lastClash?.p1Hands.healedAmount, 0);
  assert.equal(sStandoff.players.p1.hp, 15);

  // Crit class (1.3 Precision Strike) rolling natural 6 triggers +3 Crit bonus DMG
  let sCrit = enterBattleReady(40);
  sCrit.players.p1.attacks.push({ code: '1.3', level: 1 });
  sCrit.players.p1.activeSkills = ['0.0', '1.3'];
  sCrit = selectPlayerAttack(sCrit, 'p1', '1.3');
  sCrit = selectPlayerAttack(sCrit, 'p2', '0.0');
  // P1 base 6 (0.99) + bonus die 2 (0.2) = 8 rawDamage; P2 rolls 1 (0.0) -> +3 Crit = 11 DMG!
  sCrit = resolveSimultaneousClash(sCrit, sequenceRng([0.99, 0.2, 0.0]));
  assert.equal(sCrit.lastClash?.classTriggered, 'Crit');
  assert.equal(sCrit.lastClash?.damageDealt, 11);
  assert.equal(sCrit.players.p2.hp, 29);

  // Overwhelm tight block chip (2.1 Heavy Cross vs 2.3 Tower Shield: 4 vs 5, margin 1 -> 2 chip DMG)
  let sChip = enterBattleReady(40);
  sChip.players.p1.attacks.push({ code: '2.1', level: 1 }); // Overwhelm, 1D6 + 2
  sChip.players.p1.activeSkills = ['0.0', '2.1'];
  sChip.players.p2.attacks.push({ code: '2.3', level: 1 }); // Counter, 1D6 + 2 Block
  sChip.players.p2.activeSkills = ['0.0', '2.3'];
  sChip = selectPlayerAttack(sChip, 'p1', '2.1');
  sChip = selectPlayerAttack(sChip, 'p2', '2.3');
  // P1 rolls 2 + 2 = 4; P2 rolls 3 + 2 = 5 -> tight block (margin 1) -> Overwhelm chips 2 DMG!
  sChip = resolveSimultaneousClash(sChip, sequenceRng([0.2, 0.4]));
  assert.equal(sChip.lastClash?.shieldOutcome, 'blocked');
  assert.equal(sChip.lastClash?.classTriggered, 'Overwhelm');
  assert.equal(sChip.lastClash?.damageDealt, 2);
  assert.equal(sChip.players.p2.hp, 38);
});

test('weighted shop spins make Tier 3-4 strong moves rare while Lucky Clover boosts luck', () => {
  const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const luckCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let seed = 1337;
  const deterministicRng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 400; i++) {
    const roll = rollTriangularShop(catalog.ALL_SHOP_CODES, deterministicRng, {
      strongMoveRarityBias: 80,
      tierLuckBoost: 0,
    });
    for (const code of roll.offers) {
      counts[Number(code.split('.')[0])]++;
    }
  }

  assert.ok(counts[1] > counts[2], `Expected T1 (${counts[1]}) > T2 (${counts[2]})`);
  assert.ok(counts[2] > counts[3], `Expected T2 (${counts[2]}) > T3 (${counts[3]})`);
  assert.ok(counts[1] > counts[4] * 4, `Expected T1 (${counts[1]}) >> T4 (${counts[4]})`);

  let luckSeed = 1337;
  const luckRng = () => {
    luckSeed = (luckSeed * 1664525 + 1013904223) >>> 0;
    return luckSeed / 4294967296;
  };

  for (let i = 0; i < 400; i++) {
    const roll = rollTriangularShop(catalog.ALL_SHOP_CODES, luckRng, {
      strongMoveRarityBias: 80,
      tierLuckBoost: 0.55,
    });
    for (const code of roll.offers) {
      luckCounts[Number(code.split('.')[0])]++;
    }
  }

  const baseStrong = counts[3] + counts[4];
  const luckStrong = luckCounts[3] + luckCounts[4];
  assert.ok(luckStrong > baseStrong, `Expected Lucky Clover strong moves (${luckStrong}) > base (${baseStrong})`);
});

test('equipped Profile Charms enforce equal starting credits while applying sword/shield roll bonus and heal bonus', () => {
  // 1. Gilded Coin: equal starting credits (shop tier luck instead of extra credits)
  const gildedMatch = createInitialMatch(DEFAULT_MATCH_CONFIG, 'ai', 'P1', 'AI', 'tactician', 'gilded_coin');
  assert.equal(gildedMatch.players.p1.credits, DEFAULT_MATCH_CONFIG.startingCredits);
  assert.equal(gildedMatch.players.p1.credits, gildedMatch.players.p2.credits);
  assert.equal(gildedMatch.players.p1.maxHp, gildedMatch.players.p2.maxHp);
  assert.equal(gildedMatch.activeCharms?.p1, 'gilded_coin');

  // 2. Crimson Edge: +1 Sword power on Sword Attack
  let sSword = skipCoinToss(createInitialMatch(DEFAULT_MATCH_CONFIG, 'local', 'P1', 'P2', 'tactician', 'crimson_edge'));
  sSword = performShopRoll(sSword, sequenceRng([0.0, 0.1, 0.2]));
  sSword = finishPlayerShop(sSword);
  sSword = performShopRoll(sSword, sequenceRng([0.3, 0.4, 0.5]));
  sSword = finishPlayerShop(sSword);
  // Both select 0.0 Sword; RNG rolls [3, 1] -> P1 gets 3 + 1 (Crimson Edge) = 4
  sSword = resolveSimultaneousClash(sSword, sequenceRng([0.4, 0.0]));
  assert.equal(sSword.lastClash?.p1Roll.rawDamage, 4);
  assert.equal(sSword.lastClash?.p1Roll.flatBonus, 1);

  // 3. Iron Aegis: +1 Shield power + Emerald Vial: +1 Potion Heal
  let sShield = skipCoinToss(createInitialMatch(DEFAULT_MATCH_CONFIG, 'local', 'P1', 'P2', 'tactician', 'iron_aegis'));
  sShield = performShopRoll(sShield, sequenceRng([0.0, 0.1, 0.2]));
  sShield = finishPlayerShop(sShield);
  sShield = performShopRoll(sShield, sequenceRng([0.3, 0.4, 0.5]));
  sShield = finishPlayerShop(sShield);
  sShield.players.p1.attacks.push({ code: '1.2', level: 1 });
  sShield.players.p1.activeSkills = ['0.0', '1.2'];
  sShield = selectPlayerAttack(sShield, 'p1', '1.2');
  sShield = resolveSimultaneousClash(sShield, sequenceRng([0.4, 0.0]));
  assert.equal(sShield.lastClash?.p1Roll.rawDamage, 4);
  assert.equal(sShield.lastClash?.p1Roll.flatBonus, 1);

  let sHeal = skipCoinToss(createInitialMatch(DEFAULT_MATCH_CONFIG, 'local', 'P1', 'P2', 'tactician', 'emerald_vial'));
  sHeal = performShopRoll(sHeal, sequenceRng([0.0, 0.1, 0.2]));
  sHeal = finishPlayerShop(sHeal);
  sHeal = performShopRoll(sHeal, sequenceRng([0.3, 0.4, 0.5]));
  sHeal = finishPlayerShop(sHeal);
  sHeal.players.p1.attacks.push({ code: '1.4', level: 1 });
  sHeal.players.p1.activeSkills = ['0.0', '1.4'];
  sHeal.players.p1.hp = 20;
  sHeal = selectPlayerAttack(sHeal, 'p1', '1.4');
  // 1.4 heals 3 + 1 (Emerald Vial) = 4 -> 20 + 4 = 24
  sHeal = resolveSimultaneousClash(sHeal, sequenceRng([0.9, 0.0]));
  assert.equal(sHeal.lastClash?.p1Hands.healedAmount, 4);
  assert.equal(sHeal.players.p1.hp, 24);
});

test('Final KO direction & finisher resolver: right killed -> left performs, left killed -> right performs, and always resolves a finisher for both sides', () => {
  const rightKilled = resolveFinalKoDirection({ p1Hp: 14, p2Hp: 0, matchWinner: 'p1', clashWinner: 'p1' });
  assert.deepEqual(rightKilled, { killerSeat: 'p1', victimSeat: 'p2', attackerSide: 'left' });

  const leftKilled = resolveFinalKoDirection({ p1Hp: 0, p2Hp: 19, matchWinner: 'p2', clashWinner: 'p2' });
  assert.deepEqual(leftKilled, { killerSeat: 'p2', victimSeat: 'p1', attackerSide: 'right' });

  const counterKillLeft = resolveFinalKoDirection({ p1Hp: 0, p2Hp: 8, matchWinner: 'p2', clashWinner: 'tie' });
  assert.deepEqual(counterKillLeft, { killerSeat: 'p2', victimSeat: 'p1', attackerSide: 'right' });

  assert.equal(
    resolveFinalKoMoveId({
      killerSeat: 'p2',
      activeFinalKos: { p1: 'meteor_sunder', p2: 'void_tempest' },
      clashFinalKoId: 'solar_guillotine',
    }),
    'solar_guillotine',
  );

  assert.equal(
    resolveFinalKoMoveId({
      killerSeat: 'p2',
      activeFinalKos: { p1: 'meteor_sunder', p2: 'thunder_sovereign' },
    }),
    'thunder_sovereign',
  );

  const fallbackKo = resolveFinalKoMoveId({
    killerSeat: 'p2',
    activeFinalKos: { p1: 'meteor_sunder', p2: null },
    seed: 12,
  });
  assert.ok(typeof fallbackKo === 'string' && fallbackKo.length > 0);
});



