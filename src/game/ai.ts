import { getAttackSpec, getRoundModifier, MAX_ATTACK_LEVEL } from './catalog';
import {
  canAffordAction,
  finishPlayerShop,
  isStarterCode,
  performShopRoll,
  purchaseOrUpgradeOffer,
  upgradeOwnedAttack,
} from './engine';
import { AttackLevel, CoachAdvice, GameState, OwnedAttack, PlayerState, SeatId } from './types';

export function estimateAttackPower(
  code: string,
  level: AttackLevel,
  selfHpRatio = 0.7,
): number {
  const spec = getAttackSpec(code);
  const safeLv = Math.max(1, Math.min(MAX_ATTACK_LEVEL, level)) as AttackLevel;
  const lv = spec.levels[safeLv - 1];
  const sides = 6;
  let avgPerDie = (sides + 1) / 2;
  if (lv.respinOnLow === 1) avgPerDie += 0.42;
  if (lv.respinOnLow === 2) avgPerDie += 0.78;
  if (lv.respinLowest) avgPerDie += 0.7 / Math.max(1, lv.diceCount);

  let expectedDamage = lv.diceCount * avgPerDie + lv.flatBonus;
  if (spec.attackClass === 'Crit') {
    expectedDamage += 1.0;
  } else if (lv.respinOnMax) {
    const triggerChance = 1 - Math.pow((lv.respinOnMax - 1) / sides, lv.diceCount);
    expectedDamage += triggerChance * avgPerDie;
  }
  if (lv.pairBonus) expectedDamage += lv.pairBonus * 0.17;

  const urgency = selfHpRatio < 0.45 ? 1.5 : selfHpRatio < 0.75 ? 1.1 : 0.45;
  const healValue = ((lv.healFlat ?? 0) + (lv.lifestealHalf ? expectedDamage * 0.45 : 0)) * urgency;
  const defenseAdjust = spec.handKind === 'shield' ? 0.92 : spec.handKind === 'heal' ? 0.88 : 1.0;
  const econValue = lv.creditOnHigh ? 1.1 : 0;

  return expectedDamage * defenseAdjust + healValue + econValue;
}

export function chooseAiShopMove(
  state: GameState,
): { type: 'buy_offer' | 'upgrade_owned' | 'done'; code?: string } {
  const ai = state.players[state.turnSeat];
  const hpRatio = ai.hp / Math.max(1, ai.maxHp);

  if (state.aiDifficulty === 'apprentice') {
    for (const code of state.shopOffers) {
      if (state.purchasedOffersThisTurn.includes(code)) continue;
      if (canAffordAction(ai, code).allowed) {
        return { type: 'buy_offer', code };
      }
    }
    return { type: 'done' };
  }

  let bestChoice: { type: 'buy_offer' | 'upgrade_owned'; code: string; score: number } | null = null;
  const currentBestPower = Math.max(
    ...ai.attacks.map((a) => estimateAttackPower(a.code, a.level, hpRatio)),
  );

  for (const code of state.shopOffers) {
    if (state.purchasedOffersThisTurn.includes(code)) continue;
    const check = canAffordAction(ai, code);
    if (!check.allowed) continue;

    const spec = getAttackSpec(code);
    const owned = ai.attacks.find((a) => a.code === code);
    const nextLevel = owned ? (Math.min(MAX_ATTACK_LEVEL, owned.level + 1) as AttackLevel) : 1;
    const newPower = estimateAttackPower(code, nextLevel, hpRatio);
    const delta = newPower - currentBestPower;
    const score = (delta > 0 ? delta * 2.2 : newPower * 0.4) / Math.max(1, spec.cost * 0.65);

    if (!bestChoice || score > bestChoice.score) {
      bestChoice = { type: 'buy_offer', code, score };
    }
  }

  for (const owned of ai.attacks) {
    if (isStarterCode(owned.code) || owned.level >= MAX_ATTACK_LEVEL) continue;
    const check = canAffordAction(ai, owned.code);
    if (!check.allowed) continue;

    const spec = getAttackSpec(owned.code);
    const curPower = estimateAttackPower(owned.code, owned.level, hpRatio);
    const nextPower = estimateAttackPower(owned.code, (owned.level + 1) as AttackLevel, hpRatio);
    const gain = nextPower - curPower;
    const score = (gain * 2.4) / Math.max(1, spec.cost * 0.7);

    if (!bestChoice || score > bestChoice.score) {
      bestChoice = { type: 'upgrade_owned', code: owned.code, score };
    }
  }

  if (bestChoice) {
    return { type: bestChoice.type, code: bestChoice.code };
  }

  return { type: 'done' };
}

export function runAiShopTurn(state: GameState, rng = Math.random): GameState {
  if (state.turnSeat !== 'p2' || (state.phase !== 'shop_roll' && state.phase !== 'shop_buy')) {
    return state;
  }
  let cur = state.phase === 'shop_roll' ? performShopRoll(state, rng) : state;
  for (let steps = 0; steps < 3; steps++) {
    const move = chooseAiShopMove(cur);
    if (move.type === 'buy_offer' && move.code) {
      cur = purchaseOrUpgradeOffer(cur, move.code, rng);
    } else if (move.type === 'upgrade_owned' && move.code) {
      cur = upgradeOwnedAttack(cur, move.code);
    } else {
      break;
    }
  }
  return finishPlayerShop(cur);
}

export function chooseAiAttack(state: GameState, seat: SeatId = 'p2'): string {
  const ai = state.players[seat];
  const opp = state.players[seat === 'p1' ? 'p2' : 'p1'];
  const hpRatio = ai.hp / Math.max(1, ai.maxHp);

  const activeOwned: OwnedAttack[] = ai.activeSkills
    .map((code) => ai.attacks.find((a) => a.code === code))
    .filter((a): a is OwnedAttack => Boolean(a));
  const pool = activeOwned.length > 0 ? activeOwned : ai.attacks;

  if (state.aiDifficulty === 'apprentice' && pool.length > 1) {
    const nonStarter = pool.filter((a) => !isStarterCode(a.code));
    if (nonStarter.length > 0) {
      return nonStarter[nonStarter.length - 1].code;
    }
  }

  let best: OwnedAttack = pool[0];
  let bestScore = -Infinity;

  for (const atk of pool) {
    const spec = getAttackSpec(atk.code);
    const lv = spec.levels[atk.level - 1];
    let score = estimateAttackPower(atk.code, atk.level, hpRatio);

    if (spec.handKind === 'sword') {
      const guaranteedDmg = lv.diceCount + lv.flatBonus;
      if (guaranteedDmg >= opp.hp) {
        score += 100;
      }
      if (opp.hp <= 10) {
        score += 2.5;
      }
    } else if (spec.handKind === 'heal' && ai.hp >= ai.maxHp) {
      // Avoid wasting pure heal bonus if already at 100% HP
      score -= 3.5;
    }

    if (score > bestScore) {
      bestScore = score;
      best = atk;
    }
  }

  return best.code;
}

export function getCoachAdvice(state: GameState): CoachAdvice {
  const player: PlayerState = state.players.p1;
  const enemy: PlayerState = state.players.p2;
  const mod = getRoundModifier(state.roundModifier);

  if (state.phase === 'coin_toss') {
    return {
      phaseTitle: 'Match Coin Toss',
      doTip: 'Call Heads or Tails and click "Toss Coin" to launch the 3D coin flip. Winning lets you claim +1 Bonus CR (Shop First) or +2 Bonus CR (Counter-Shop)!',
      dontTip: 'You can drag the 3D coin before tossing to inspect both engraved sides.',
    };
  }

  if (state.phase === 'round_over') {
    return {
      phaseTitle: 'Knockout! Shop Unlocks + Random 3 Skills',
      doTip: `Click "Open Round ${state.roundNumber + 1} Shop" to heal up, collect round Credits, draw a fresh Random 3 active skill loadout, and spin 6 triangular dice!`,
      dontTip: 'Both fighters receive the exact same round Credits and Max HP—plan your next upgrade carefully!',
    };
  }

  if (state.phase === 'match_over') {
    return {
      phaseTitle: 'Match Complete',
      doTip: 'Play again or open Custom Match Setup to customize HP, Credits, or target KOs.',
      dontTip: 'Avoid sticking only to 1D6 Basic Toss—upgrading to Max Lv.2 wins clashes by 2+ consistently.',
    };
  }

  if (state.phase === 'shop_roll') {
    const spun = state.shopSpins.length;
    return {
      phaseTitle: `Step 1 · Spin Triangular Die (${spun}/6)`,
      doTip: `Click "Spin Triangular Die (${spun + 1} of 6)" or "Spin All Remaining" to unlock 3 decimal attack options.`,
      dontTip: `The Shop only returns AFTER a player dies (0 HP)—make your ${player.credits} CR count right now!`,
    };
  }

  if (state.phase === 'shop_buy') {
    const affordableOffers = state.shopOffers.filter(
      (code) => !state.purchasedOffersThisTurn.includes(code) && canAffordAction(player, code).allowed,
    );

    if (affordableOffers.length > 0) {
      const sorted = [...affordableOffers].sort((a, b) => {
        const ownedA = player.attacks.find((x) => x.code === a);
        const ownedB = player.attacks.find((x) => x.code === b);
        const pA = estimateAttackPower(a, (ownedA ? Math.min(MAX_ATTACK_LEVEL, ownedA.level + 1) : 1) as AttackLevel);
        const pB = estimateAttackPower(b, (ownedB ? Math.min(MAX_ATTACK_LEVEL, ownedB.level + 1) : 1) as AttackLevel);
        return pB - pA;
      });
      const topCode = sorted[0];
      const spec = getAttackSpec(topCode);
      return {
        phaseTitle: 'Step 2 · Buy Skills (Max 3 Active · Max Lv.2)',
        doTip: `Buy ${topCode} ${spec.name} (${spec.levels[0].formulaLabel}) for ${spec.cost} CR!`,
        dontTip: 'Only 3 skills can be Active per round! Buying a 4th+ deals Random 3 from your vault every round.',
        highlightCode: topCode,
      };
    }

    return {
      phaseTitle: 'Step 2 · Check Your 3 Active Skills & Battle',
      doTip: 'Review your Active 3 loadout then click "Start Battle".',
      dontTip: 'You keep every purchased skill in your Vault across rounds when the Shop re-opens after a KO.',
    };
  }

  if (state.phase === 'clash_result') {
    return {
      phaseTitle: `Clash Resolved · Battle Continues Until KO (${mod.name})`,
      doTip: 'Both players are still standing! Click "Next Clash" to keep fighting until 0 HP.',
      dontTip: 'Winning 2 clashes in a row grants +1 Streak damage (3+ grants +2)!',
    };
  }

  const bestCode = chooseAiAttack(state, 'p1');
  const bestOwned = player.attacks.find((a) => a.code === bestCode) ?? player.attacks[0];
  const spec = getAttackSpec(bestOwned.code);
  const lvSpec = spec.levels[bestOwned.level - 1];

  return {
    phaseTitle: `Choose 1 Active Skill · ${mod.name}`,
    doTip: `Select ${bestOwned.code} ${spec.name} (${lvSpec.formulaLabel}) in Q3 and click "Clash!". Swords need Diff 2+ vs Swords, while Shield & Potion + Shield block attacks up to your roll!`,
    dontTip: 'If an Attack exceeds a Shield roll, the Sword breaks through the Shield and hits for the difference!',
    highlightCode: bestOwned.code,
  };
}
