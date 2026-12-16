import {
  ALL_SHOP_CODES,
  getAttackSpec,
  getRoundModifier,
  MAX_ACTIVE_SKILLS,
  MAX_ATTACK_LEVEL,
  ROUND_MODIFIERS,
  STARTER_CODES,
} from './catalog';
import { getCharmSpec, getRoleSpec, sanitizeRole } from './profileStats';
import {
  AiDifficulty,
  AttackClass,
  AttackLevel,
  ClashOutcome,
  CoinSide,
  CombatLogEntry,
  CombatRulesConfig,
  DiceRollOutcome,
  GameMode,
  GameState,
  HandClashSnapshot,
  HandItemKind,
  HandLoadout,
  MatchConfig,
  OwnedAttack,
  PlayerState,
  RoundModifierId,
  SeatId,
  SeatMatchTelemetry,
  TossReward,
  TriangularShopRoll,
} from './types';

export type Rng = () => number;

function rollDie(sides: number, rng: Rng): number {
  return Math.floor(rng() * sides) + 1;
}

function secureRandomFloat(): number {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.crypto &&
    typeof globalThis.crypto.getRandomValues === 'function'
  ) {
    const arr = new Uint32Array(1);
    globalThis.crypto.getRandomValues(arr);
    return arr[0] / 4294967296;
  }
  return Math.random();
}

// Balanced anti-streak shuffle bag for live coin tosses (2 Heads + 2 Tails reshuffled via crypto RNG)
let liveCoinBag: CoinSide[] = [];

function drawFairCoinSide(): CoinSide {
  if (liveCoinBag.length === 0) {
    liveCoinBag = ['heads', 'tails', 'heads', 'tails'];
    for (let i = liveCoinBag.length - 1; i > 0; i--) {
      const j = Math.floor(secureRandomFloat() * (i + 1));
      [liveCoinBag[i], liveCoinBag[j]] = [liveCoinBag[j], liveCoinBag[i]];
    }
  }
  return liveCoinBag.pop()!;
}

export function isStarterCode(code: string): boolean {
  return (STARTER_CODES as readonly string[]).includes(code);
}

export function getHandStanceLabel(leftKind: HandItemKind, rightKind: HandItemKind): string {
  if (leftKind === 'heal' || rightKind === 'heal') return 'Potion + Shield';
  if (leftKind === 'shield' || rightKind === 'shield') return 'Shield Block';
  return 'Sword Attack';
}

/**
 * Draws up to MAX_ACTIVE_SKILLS (3) active skills from a player's owned skills.
 * - 0 purchased skills: ['0.0']
 * - 1–2 purchased skills: ['0.0', ...purchased]
 * - 3 purchased skills: [...purchased]
 * - 4+ purchased skills: Random 3 from purchased skills (guaranteeing mustIncludeCode if provided)
 */
export function drawRandomActiveSkills(
  attacks: OwnedAttack[],
  rng: Rng = Math.random,
  mustIncludeCode?: string,
): string[] {
  const purchased = attacks.filter((a) => !isStarterCode(a.code)).map((a) => a.code);
  if (purchased.length === 0) return ['0.0'];
  if (purchased.length < MAX_ACTIVE_SKILLS) {
    return ['0.0', ...purchased].slice(0, MAX_ACTIVE_SKILLS);
  }
  if (purchased.length === MAX_ACTIVE_SKILLS) {
    return [...purchased];
  }

  const pool = [...purchased];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  if (mustIncludeCode && pool.includes(mustIncludeCode)) {
    const rest = pool.filter((c) => c !== mustIncludeCode);
    return [mustIncludeCode, ...rest.slice(0, MAX_ACTIVE_SKILLS - 1)];
  }

  return pool.slice(0, MAX_ACTIVE_SKILLS);
}

export function sanitizeHandLoadout(activeSkills: string[], current?: HandLoadout): HandLoadout {
  const pool = activeSkills.length > 0 ? activeSkills : ['0.0'];
  const code = current && pool.includes(current.left) ? current.left : pool[0];
  return { left: code, right: code };
}

export const DEFAULT_COMBAT_RULES: CombatRulesConfig = {
  overwhelmChipDamage: 2,
  counterMinDamage: 2,
  counterMaxDamage: 4,
};

export function sanitizeCombatRules(input?: Partial<CombatRulesConfig> | null): CombatRulesConfig {
  const overwhelmChipDamage = Math.max(1, Math.min(4, Math.round(input?.overwhelmChipDamage ?? 2)));
  const counterMinDamage = Math.max(1, Math.min(4, Math.round(input?.counterMinDamage ?? 2)));
  const counterMaxDamage = Math.max(counterMinDamage, Math.min(6, Math.round(input?.counterMaxDamage ?? 4)));
  return {
    overwhelmChipDamage,
    counterMinDamage,
    counterMaxDamage,
  };
}

export function sanitizeMatchConfig(input: Partial<MatchConfig>): MatchConfig {
  const maxHealth = Math.max(20, Math.min(200, Math.round(input.maxHealth ?? 30)));
  const startingCredits = Math.max(0, Math.min(20, Math.round(input.startingCredits ?? 3)));
  const creditsPerTurn = Math.max(1, Math.min(10, Math.round(input.creditsPerTurn ?? 3)));
  const targetWins = Math.max(1, Math.min(10, Math.round(input.targetWins ?? 3)));

  const rawCodes = Array.isArray(input.enabledCodes) ? input.enabledCodes : ALL_SHOP_CODES;
  const validCodes = Array.from(new Set(rawCodes.filter((c) => ALL_SHOP_CODES.includes(c))));
  const enabledCodes = validCodes.length >= 3 ? validCodes : [...ALL_SHOP_CODES];

  const validModifiers = new Set<RoundModifierId>(ROUND_MODIFIERS.map((m) => m.id));
  const initialModifier: RoundModifierId =
    input.initialModifier && validModifiers.has(input.initialModifier) ? input.initialModifier : 'standard';

  return {
    maxHealth,
    startingCredits,
    creditsPerTurn,
    targetWins,
    enabledCodes,
    ...(input.combatRules ? { combatRules: sanitizeCombatRules(input.combatRules) } : {}),
    ...(initialModifier !== 'standard' ? { initialModifier } : {}),
  };
}

function createFreshPlayer(id: SeatId, name: string, config: MatchConfig, wins = 0): PlayerState {
  return {
    id,
    name: name.trim().slice(0, 40) || (id === 'p1' ? 'Player 1' : 'Player 2'),
    hp: config.maxHealth,
    maxHp: config.maxHealth,
    credits: config.startingCredits,
    poison: 0,
    wins,
    streak: 0,
    attacks: [{ code: '0.0', level: 1 }],
    activeSkills: ['0.0'],
  };
}

export function createFreshSeatTelemetry(): SeatMatchTelemetry {
  return {
    kills: 0,
    deaths: 0,
    clashesWon: 0,
    clashesParried: 0,
    damageDealt: 0,
    damageBlocked: 0,
    healed: 0,
    biggestRoll: 0,
    coinTossWon: false,
    skillCounts: {},
  };
}

export function createInitialMatch(
  rawConfig: Partial<MatchConfig>,
  mode: GameMode,
  p1Name = 'Player 1',
  p2Name = mode === 'ai' ? 'Robot AI' : mode === 'demo' ? 'Sparring Bot' : 'Player 2',
  aiDifficulty: AiDifficulty = 'tactician',
  p1CharmId: string | null = null,
  p1RoleId: string | null = null,
  p1FinalKoId: string | null = null,
): GameState {
  const config = sanitizeMatchConfig(rawConfig);
  const startModifier: RoundModifierId = config.initialModifier ?? 'standard';
  const effectiveConfig: MatchConfig =
    startModifier === 'fortified'
      ? { ...config, maxHealth: Math.min(250, config.maxHealth + 5) }
      : config;
  const p1Charm = getCharmSpec(p1CharmId);
  const p1Role = p1RoleId ? getRoleSpec(p1RoleId) : null;
  const p1 = createFreshPlayer('p1', p1Name, effectiveConfig, 0);
  const p2 = createFreshPlayer('p2', p2Name, effectiveConfig, 0);

  const bonusSummary: string[] = [];
  if (startModifier !== 'standard') {
    bonusSummary.push(getRoundModifier(startModifier).name);
  }
  if (p1Role && p1Role.id !== 'player') bonusSummary.push(`${p1Role.label} (${p1Role.powerSummary})`);
  if (p1Charm) bonusSummary.push(`${p1Charm.name} (${p1Charm.shortPerk})`);

  return {
    mode,
    aiDifficulty,
    config,
    roundNumber: 1,
    turnNumber: 1,
    turnSeat: 'p1',
    phase: 'coin_toss',
    coinToss: {
      callerSeat: 'p1',
      call: null,
      result: null,
      winnerSeat: null,
      reward: null,
    },
    roundModifier: startModifier,
    players: { p1, p2 },
    shopCompleted: { p1: false, p2: false },
    shopSpins: [],
    shopOffers: [],
    purchasedOffersThisTurn: [],
    selectedAttacks: { p1: '0.0', p2: '0.0' },
    selectedHands: {
      p1: { left: '0.0', right: '0.0' },
      p2: { left: '0.0', right: '0.0' },
    },
    readyForClash: { p1: false, p2: false },
    clashRollSeat: 'p1',
    clashRolls: { p1: null, p2: null },
    activeCharms: { p1: p1Charm ? p1Charm.id : null, p2: null },
    activeRoles: { p1: p1Role ? sanitizeRole(p1Role.id) : null, p2: null },
    activeFinalKos: { p1: p1FinalKoId, p2: null },
    lastClash: null,
    lastActionSummary: `Match Coin Toss — ${p1.name} calls Heads or Tails and clicks Toss Coin!`,
    roundWinner: null,
    matchWinner: null,
    stats: {
      totalClashes: 0,
      tiesCount: 0,
      biggestRoll: 0,
      highestStreak: 0,
    },
    seatStats: {
      p1: createFreshSeatTelemetry(),
      p2: createFreshSeatTelemetry(),
    },
    log: [
      {
        id: 'init-1',
        round: 1,
        turn: 1,
        actor: 'p1',
        kind: 'system',
        text: `Match started · First to ${config.targetWins} KOs · ${config.maxHealth} HP${
          bonusSummary.length ? ` · ${bonusSummary.join(' · ')}` : ''
        } · Coin Toss decides first advantage!`,
      },
    ],
  };
}

export function resolveCoinToss(
  state: GameState,
  call: CoinSide,
  rng?: Rng,
): GameState {
  if (state.phase !== 'coin_toss' || state.coinToss.result !== null) return state;

  const result: CoinSide = rng ? (rng() < 0.5 ? 'heads' : 'tails') : drawFairCoinSide();
  const caller = state.coinToss.callerSeat;
  const other: SeatId = caller === 'p1' ? 'p2' : 'p1';
  const winnerSeat: SeatId = call === result ? caller : other;
  const winnerName = state.players[winnerSeat].name;

  const summary = `Coin landed ${result.toUpperCase()}! ${winnerName} won the toss.`;

  return {
    ...state,
    coinToss: {
      callerSeat: caller,
      call,
      result,
      winnerSeat,
      reward: null,
    },
    seatStats: {
      p1: { ...state.seatStats.p1, coinTossWon: winnerSeat === 'p1' },
      p2: { ...state.seatStats.p2, coinTossWon: winnerSeat === 'p2' },
    },
    lastActionSummary: summary,
    log: [
      {
        id: `toss-${state.log.length}`,
        round: 1,
        turn: 1,
        actor: winnerSeat,
        kind: 'system' as const,
        text: `${state.players[caller].name} called ${call.toUpperCase()} · ${summary}`,
      },
      ...state.log,
    ].slice(0, 40),
  };
}

export function claimTossReward(state: GameState, reward: TossReward): GameState {
  if (state.phase !== 'coin_toss' || !state.coinToss.winnerSeat) return state;

  const winnerSeat = state.coinToss.winnerSeat;
  const otherSeat: SeatId = winnerSeat === 'p1' ? 'p2' : 'p1';
  const winner = state.players[winnerSeat];

  const bonusCr = reward === 'shop_first_credit' ? 1 : 2;
  const updatedWinner: PlayerState = {
    ...winner,
    credits: Math.min(200, winner.credits + bonusCr),
  };

  const firstShopper: SeatId = reward === 'shop_first_credit' ? winnerSeat : otherSeat;
  const rewardLabel =
    reward === 'shop_first_credit'
      ? 'Shop First (+1 Bonus CR)'
      : 'Counter-Shop (+2 Bonus CR)';

  const summary = `${winner.name} chose ${rewardLabel}! ${state.players[firstShopper].name} spins the Triangular Shop Die 6 times.`;

  return {
    ...state,
    phase: 'shop_roll',
    turnSeat: firstShopper,
    coinToss: {
      ...state.coinToss,
      reward,
    },
    players: {
      ...state.players,
      [winnerSeat]: updatedWinner,
    },
    lastActionSummary: summary,
    log: [
      {
        id: `toss-reward-${state.log.length}`,
        round: 1,
        turn: 1,
        actor: winnerSeat,
        kind: 'system' as const,
        text: summary,
      },
      ...state.log,
    ].slice(0, 40),
  };
}

export interface ShopSpinOptions {
  strongMoveRarityBias?: number;
  tierLuckBoost?: number;
}

export function pickWeightedTier(
  availableTiers: number[],
  options: ShopSpinOptions = {},
  rng: Rng = Math.random,
): number {
  const unique = Array.from(new Set(availableTiers)).sort((a, b) => a - b);
  if (unique.length === 0) return 1;
  if (unique.length === 1) return unique[0];

  const bias = Math.max(0, Math.min(100, options.strongMoveRarityBias ?? 70));
  const t = bias / 100;
  const luck = Math.max(0, Math.min(1.5, options.tierLuckBoost ?? 0));

  // Interpolate between Uniform (bias 0) and Strongly Tiered (bias 100: T1 60 / T2 28 / T3 9 / T4 3)
  const baseWeightByTier: Record<number, number> = {
    1: 25 + 35 * t,
    2: 25 + 3 * t,
    3: (25 - 16 * t) * (1 + luck),
    4: (25 - 22 * t) * (1 + luck),
  };

  const weights = unique.map((tier) => Math.max(0.5, baseWeightByTier[tier] ?? 10));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  let cursor = rng() * totalWeight;
  for (let i = 0; i < unique.length; i++) {
    cursor -= weights[i];
    if (cursor <= 0) return unique[i];
  }
  return unique[unique.length - 1];
}

export function rollTriangularShop(
  enabledCodes: string[],
  rng: Rng = Math.random,
  options: ShopSpinOptions = {},
): TriangularShopRoll {
  const pool = enabledCodes.length >= 3 ? [...enabledCodes] : [...ALL_SHOP_CODES];
  const offers: string[] = [];
  const spins: number[] = [];

  for (let i = 0; i < 3; i++) {
    const remaining = pool.filter((code) => !offers.includes(code));
    const candidates = remaining.length > 0 ? remaining : pool;
    const availableTiers = Array.from(new Set(candidates.map((c) => Number(c.split('.')[0]))));
    const chosenTier = pickWeightedTier(availableTiers, options, rng);
    const tierPool = candidates.filter((c) => Number(c.split('.')[0]) === chosenTier);
    const finalPool = tierPool.length > 0 ? tierPool : candidates;
    const chosenCode = finalPool[Math.floor(rng() * finalPool.length)];
    const [tierStr, variantStr] = chosenCode.split('.');
    spins.push(Number(tierStr), Number(variantStr));
    offers.push(chosenCode);
  }

  return { spins, offers };
}

export function performSingleShopSpin(
  state: GameState,
  rng: Rng = Math.random,
  options: ShopSpinOptions = {},
): GameState {
  if (state.phase !== 'shop_roll' || state.shopSpins.length >= 6) return state;

  const pool = state.config.enabledCodes.length >= 3 ? [...state.config.enabledCodes] : [...ALL_SHOP_CODES];
  const remaining = pool.filter((code) => !state.shopOffers.includes(code));
  const candidates = remaining.length > 0 ? remaining : pool;
  const activePlayer = state.players[state.turnSeat];

  const isTierSpin = state.shopSpins.length % 2 === 0;

  if (isTierSpin) {
    const availableTiers = Array.from(new Set(candidates.map((c) => Number(c.split('.')[0]))));
    const seatCharm = getCharmSpec(state.activeCharms?.[state.turnSeat]);
    const effectiveOptions: ShopSpinOptions = {
      strongMoveRarityBias: options.strongMoveRarityBias,
      tierLuckBoost: options.tierLuckBoost ?? seatCharm?.tierLuckBoost ?? 0,
    };
    const tierDigit = pickWeightedTier(availableTiers, effectiveOptions, rng);
    const nextSpins = [...state.shopSpins, tierDigit];
    const offerIdx = Math.floor(state.shopSpins.length / 2) + 1;
    return {
      ...state,
      shopSpins: nextSpins,
      lastActionSummary: `${activePlayer.name} spun ${nextSpins.length}/6 → Option ${offerIdx} tier: ${tierDigit}._`,
    };
  }

  const pendingTier = state.shopSpins[state.shopSpins.length - 1];
  const tierCandidates = candidates.filter((c) => Number(c.split('.')[0]) === pendingTier);
  const pickPool = tierCandidates.length > 0 ? tierCandidates : candidates;
  const chosenCode = pickPool[Math.floor(rng() * pickPool.length)];
  const variantDigit = Number(chosenCode.split('.')[1]);

  const nextSpins = [...state.shopSpins, variantDigit];
  const nextOffers = [...state.shopOffers, chosenCode];
  const doneSpinning = nextSpins.length >= 6;
  const spec = getAttackSpec(chosenCode);

  const summary = doneSpinning
    ? `${activePlayer.name} finished 6 spins → Options: ${nextOffers.join(', ')}`
    : `${activePlayer.name} spun ${nextSpins.length}/6 → Unlocked ${chosenCode} ${spec.name}`;

  if (!doneSpinning) {
    return {
      ...state,
      shopSpins: nextSpins,
      shopOffers: nextOffers,
      lastActionSummary: summary,
    };
  }

  const entry: CombatLogEntry = {
    id: `shop-${state.roundNumber}-${state.turnNumber}-${state.log.length}`,
    round: state.roundNumber,
    turn: state.turnNumber,
    actor: state.turnSeat,
    kind: 'shop',
    text: summary,
  };

  return {
    ...state,
    phase: 'shop_buy',
    shopSpins: nextSpins,
    shopOffers: nextOffers,
    purchasedOffersThisTurn: [],
    lastActionSummary: summary,
    log: [entry, ...state.log].slice(0, 40),
  };
}

export function performShopRoll(
  state: GameState,
  rng: Rng = Math.random,
  options: ShopSpinOptions = {},
): GameState {
  if (state.phase !== 'shop_roll') return state;
  let cur = state;
  while (cur.phase === 'shop_roll' && cur.shopSpins.length < 6) {
    cur = performSingleShopSpin(cur, rng, options);
  }
  return cur;
}

export function rerollShopOffers(
  state: GameState,
  rng: Rng = Math.random,
  options: ShopSpinOptions = {},
): GameState {
  if (state.phase !== 'shop_buy') return state;
  const seat = state.turnSeat;
  const player = state.players[seat];

  if (player.credits < 1) return state;

  const updatedPlayer: PlayerState = {
    ...player,
    credits: player.credits - 1,
  };

  const resetForRoll: GameState = {
    ...state,
    phase: 'shop_roll',
    players: { ...state.players, [seat]: updatedPlayer },
    shopSpins: [],
    shopOffers: [],
    purchasedOffersThisTurn: [],
  };

  const rolled = performShopRoll(resetForRoll, rng, options);
  return {
    ...rolled,
    lastActionSummary: `${player.name} re-rolled the Shop (1 CR) → Fresh options: ${rolled.shopOffers.join(', ')}`,
  };
}

export function getAttackCost(code: string): number {
  return getAttackSpec(code).cost;
}

export function canAffordAction(
  player: PlayerState,
  code: string,
): { allowed: boolean; reason?: string; isUpgrade: boolean } {
  const spec = getAttackSpec(code);
  if (spec.tier === 0) {
    return { allowed: false, reason: 'Basic Toss cannot be bought or upgraded.', isUpgrade: false };
  }

  const owned = player.attacks.find((a) => a.code === code);
  if (owned && owned.level >= MAX_ATTACK_LEVEL) {
    return { allowed: false, reason: `${code} ${spec.name} is already Max Lv.${MAX_ATTACK_LEVEL}.`, isUpgrade: true };
  }

  if (player.credits < spec.cost) {
    return {
      allowed: false,
      reason: `Needs ${spec.cost} CR (you have ${player.credits} CR).`,
      isUpgrade: Boolean(owned),
    };
  }

  return { allowed: true, isUpgrade: Boolean(owned) };
}

export function purchaseOrUpgradeOffer(
  state: GameState,
  code: string,
  rng: Rng = Math.random,
): GameState {
  if (state.phase !== 'shop_buy') return state;
  if (!state.shopOffers.includes(code)) return state;
  if (state.purchasedOffersThisTurn.includes(code)) return state;

  const seat = state.turnSeat;
  const player = state.players[seat];
  const check = canAffordAction(player, code);
  if (!check.allowed) return state;

  const spec = getAttackSpec(code);
  const existingIndex = player.attacks.findIndex((a) => a.code === code);
  let nextAttacks: OwnedAttack[];
  let newLevel: AttackLevel = 1;

  if (existingIndex >= 0) {
    newLevel = Math.min(MAX_ATTACK_LEVEL, player.attacks[existingIndex].level + 1) as AttackLevel;
    nextAttacks = player.attacks.map((a, idx) =>
      idx === existingIndex ? { ...a, level: newLevel } : a,
    );
  } else {
    nextAttacks = [...player.attacks, { code, level: 1 }];
  }

  const purchasedCount = nextAttacks.filter((a) => !isStarterCode(a.code)).length;
  let nextActive: string[];
  if (existingIndex >= 0) {
    nextActive = player.activeSkills.slice(0, MAX_ACTIVE_SKILLS);
    if (!nextActive.includes(code) && nextActive.length < MAX_ACTIVE_SKILLS) {
      nextActive = [...nextActive, code];
    }
  } else if (purchasedCount <= MAX_ACTIVE_SKILLS) {
    nextActive = drawRandomActiveSkills(nextAttacks, rng);
  } else {
    nextActive = drawRandomActiveSkills(nextAttacks, rng, code);
  }

  const updatedPlayer: PlayerState = {
    ...player,
    credits: player.credits - spec.cost,
    attacks: nextAttacks,
    activeSkills: nextActive,
  };

  const nextSelectedCode = nextActive.includes(code) ? code : nextActive[0] ?? '0.0';
  const verb = existingIndex >= 0 ? `upgraded ${code} ${spec.name} to Lv.${newLevel}` : `bought ${code} ${spec.name}`;
  const randomNote =
    existingIndex < 0 && purchasedCount > MAX_ACTIVE_SKILLS
      ? ` · Random 3 Active drawn: ${nextActive.join(', ')}`
      : '';
  const summary = `${player.name} ${verb} (${spec.cost} CR)${randomNote}.`;

  const entry: CombatLogEntry = {
    id: `buy-${state.roundNumber}-${state.turnNumber}-${state.log.length}`,
    round: state.roundNumber,
    turn: state.turnNumber,
    actor: seat,
    kind: 'shop',
    text: summary,
  };

  return {
    ...state,
    players: {
      ...state.players,
      [seat]: updatedPlayer,
    },
    purchasedOffersThisTurn: [...state.purchasedOffersThisTurn, code],
    selectedAttacks: {
      ...state.selectedAttacks,
      [seat]: nextSelectedCode,
    },
    selectedHands: {
      ...state.selectedHands,
      [seat]: { left: nextSelectedCode, right: nextSelectedCode },
    },
    lastActionSummary: summary,
    log: [entry, ...state.log].slice(0, 40),
  };
}

export function upgradeOwnedAttack(state: GameState, code: string): GameState {
  if (state.phase !== 'shop_buy') return state;
  const seat = state.turnSeat;
  const player = state.players[seat];
  const existingIndex = player.attacks.findIndex((a) => a.code === code);
  if (existingIndex < 0) return state;

  const check = canAffordAction(player, code);
  if (!check.allowed) return state;

  const spec = getAttackSpec(code);
  const newLevel = Math.min(MAX_ATTACK_LEVEL, player.attacks[existingIndex].level + 1) as AttackLevel;
  const nextAttacks = player.attacks.map((a, idx) =>
    idx === existingIndex ? { ...a, level: newLevel } : a,
  );

  const updatedPlayer: PlayerState = {
    ...player,
    credits: player.credits - spec.cost,
    attacks: nextAttacks,
  };

  const nextSelected = player.activeSkills.includes(code) ? code : state.selectedAttacks[seat];
  const summary = `${player.name} upgraded ${code} ${spec.name} to Lv.${newLevel} (${spec.cost} CR).`;

  return {
    ...state,
    players: {
      ...state.players,
      [seat]: updatedPlayer,
    },
    selectedAttacks: {
      ...state.selectedAttacks,
      [seat]: nextSelected,
    },
    selectedHands: {
      ...state.selectedHands,
      [seat]: { left: nextSelected, right: nextSelected },
    },
    lastActionSummary: summary,
    log: [
      {
        id: `upg-${state.roundNumber}-${state.turnNumber}-${state.log.length}`,
        round: state.roundNumber,
        turn: state.turnNumber,
        actor: seat,
        kind: 'shop' as const,
        text: summary,
      },
      ...state.log,
    ].slice(0, 40),
  };
}

export function toggleActiveSkill(state: GameState, seat: SeatId, code: string): GameState {
  if (state.phase !== 'shop_buy' || state.turnSeat !== seat) return state;
  const player = state.players[seat];
  if (!player.attacks.some((a) => a.code === code)) return state;

  const isCurrentlyActive = player.activeSkills.includes(code);
  let nextActive: string[];

  if (isCurrentlyActive) {
    if (player.activeSkills.length <= 1) return state;
    nextActive = player.activeSkills.filter((c) => c !== code);
  } else {
    if (player.activeSkills.length >= MAX_ACTIVE_SKILLS) return state;
    nextActive = [...player.activeSkills, code];
  }

  const nextSelected = nextActive.includes(state.selectedAttacks[seat])
    ? state.selectedAttacks[seat]
    : nextActive[0];

  return {
    ...state,
    players: {
      ...state.players,
      [seat]: {
        ...player,
        activeSkills: nextActive,
      },
    },
    selectedAttacks: {
      ...state.selectedAttacks,
      [seat]: nextSelected,
    },
    selectedHands: {
      ...state.selectedHands,
      [seat]: { left: nextSelected, right: nextSelected },
    },
  };
}

export function shuffleActiveSkills(
  state: GameState,
  seat: SeatId,
  rng: Rng = Math.random,
): GameState {
  if (state.phase !== 'shop_buy' || state.turnSeat !== seat) return state;
  const player = state.players[seat];
  const nextActive = drawRandomActiveSkills(player.attacks, rng);
  const nextSelected = nextActive.includes(state.selectedAttacks[seat])
    ? state.selectedAttacks[seat]
    : nextActive[0];

  return {
    ...state,
    players: {
      ...state.players,
      [seat]: {
        ...player,
        activeSkills: nextActive,
      },
    },
    selectedAttacks: {
      ...state.selectedAttacks,
      [seat]: nextSelected,
    },
    selectedHands: {
      ...state.selectedHands,
      [seat]: { left: nextSelected, right: nextSelected },
    },
    lastActionSummary: `${player.name} drew Random 3 Active Skills: ${nextActive.join(', ')}.`,
  };
}

export function finishPlayerShop(state: GameState): GameState {
  if (state.phase !== 'shop_buy') return state;
  const seat = state.turnSeat;
  const otherSeat: SeatId = seat === 'p1' ? 'p2' : 'p1';
  const nextShopCompleted = { ...state.shopCompleted, [seat]: true };

  if (!nextShopCompleted[otherSeat]) {
    const otherPlayer = state.players[otherSeat];
    return {
      ...state,
      turnSeat: otherSeat,
      phase: 'shop_roll',
      shopCompleted: nextShopCompleted,
      shopSpins: [],
      shopOffers: [],
      purchasedOffersThisTurn: [],
      lastActionSummary: `${otherPlayer.name}'s Shop — Spin the triangular die 6 times.`,
    };
  }

  const p1Active = state.players.p1.activeSkills.length > 0 ? state.players.p1.activeSkills : ['0.0'];
  const p2Active = state.players.p2.activeSkills.length > 0 ? state.players.p2.activeSkills : ['0.0'];

  const p1Default = p1Active.includes(state.selectedAttacks.p1)
    ? state.selectedAttacks.p1
    : p1Active[p1Active.length - 1] ?? '0.0';
  const p2Default = p2Active.includes(state.selectedAttacks.p2)
    ? state.selectedAttacks.p2
    : p2Active[p2Active.length - 1] ?? '0.0';

  return {
    ...state,
    turnSeat: 'p1',
    phase: 'attack_select',
    shopCompleted: nextShopCompleted,
    shopSpins: [],
    shopOffers: [],
    purchasedOffersThisTurn: [],
    selectedAttacks: { p1: p1Default, p2: p2Default },
    selectedHands: {
      p1: { left: p1Default, right: p1Default },
      p2: { left: p2Default, right: p2Default },
    },
    readyForClash: { p1: false, p2: false },
    clashRollSeat: 'p1',
    clashRolls: { p1: null, p2: null },
    lastActionSummary: 'Battle until KO! Pick 1 skill from your Active Skills & click Clash!',
  };
}

export function selectPlayerAttack(state: GameState, seat: SeatId, code: string): GameState {
  if (state.phase !== 'attack_select') return state;
  if (state.readyForClash[seat]) return state;
  const player = state.players[seat];
  if (!player.activeSkills.includes(code)) return state;
  return {
    ...state,
    selectedAttacks: {
      ...state.selectedAttacks,
      [seat]: code,
    },
    selectedHands: {
      ...state.selectedHands,
      [seat]: { left: code, right: code },
    },
  };
}

/**
 * Stepped multi-dice max cap per roll slot:
 * - 1st die (index 0): max 6 (1–6)
 * - 2nd die (index 1): max 5 (1–5)
 * - 3rd die (index 2): max 4 (1–4)
 * - Further slots step down by 1 (minimum 2).
 */
export function getDieMaxForSlot(dieIndex: number): number {
  const safeIndex = Math.max(0, Math.floor(dieIndex));
  return Math.max(2, 6 - safeIndex);
}

export function getDiceMaxCaps(diceCount: number): number[] {
  const count = Math.max(1, Math.floor(diceCount));
  return Array.from({ length: count }, (_, idx) => getDieMaxForSlot(idx));
}

export function formatDicePoolLabel(diceCount: number): string {
  const caps = getDiceMaxCaps(diceCount);
  if (caps.length === 1) return `1D${caps[0]}`;
  return `${caps.length}D (${caps.join('·')})`;
}

/**
 * Stepped fair combat dice resolver (1D: 1–6, 2D: 1–6 & 1–5, 3D: 1–6, 1–5 & 1–4).
 */
export function resolveAttackRoll(
  actorSeat: SeatId,
  attackCode: string,
  level: AttackLevel,
  rng: Rng = Math.random,
  extraFlatBonus = 0,
): DiceRollOutcome {
  const spec = getAttackSpec(attackCode);
  const safeLevel = Math.max(1, Math.min(MAX_ATTACK_LEVEL, level)) as AttackLevel;
  const lvSpec = spec.levels[safeLevel - 1];
  const dieSides = 6 as const;
  const dieMaxes = getDiceMaxCaps(lvSpec.diceCount);

  const baseDice: number[] = [];
  for (let i = 0; i < lvSpec.diceCount; i++) {
    baseDice.push(rollDie(dieMaxes[i], rng));
  }

  const rerolledDice: Array<{ from: number; to: number }> = [];

  if (lvSpec.respinOnLow) {
    for (let i = 0; i < baseDice.length; i++) {
      if (baseDice[i] <= lvSpec.respinOnLow) {
        const prev = baseDice[i];
        const next = rollDie(dieMaxes[i], rng);
        const kept = Math.max(prev, next);
        rerolledDice.push({ from: prev, to: kept });
        baseDice[i] = kept;
      }
    }
  }

  if (lvSpec.respinLowest && baseDice.length > 0) {
    let minIdx = 0;
    for (let i = 1; i < baseDice.length; i++) {
      if (baseDice[i] < baseDice[minIdx]) minIdx = i;
    }
    const prev = baseDice[minIdx];
    const next = rollDie(dieMaxes[minIdx], rng);
    const kept = Math.max(prev, next);
    rerolledDice.push({ from: prev, to: kept });
    baseDice[minIdx] = kept;
  }

  const bonusDice: number[] = [];
  let critSpinRoll: number | null = null;
  let critHit = false;

  if (spec.attackClass === 'Crit') {
    critSpinRoll = rollDie(6, rng);
    if (critSpinRoll === 6) {
      critHit = true;
      bonusDice.push(6);
    }
  } else if (lvSpec.respinOnMax) {
    const triggered = baseDice.some((v) => v >= lvSpec.respinOnMax!);
    if (triggered) {
      const bonusSides = lvSpec.diceCount === 1 ? 6 : getDieMaxForSlot(lvSpec.diceCount);
      bonusDice.push(rollDie(bonusSides, rng));
    }
  }

  const baseSum = baseDice.reduce((acc, n) => acc + n, 0);
  const bonusSum = bonusDice.reduce((acc, n) => acc + n, 0);

  let pairDoubled = false;
  let pairBonusDamage = 0;
  if (lvSpec.pairBonus && baseDice.length >= 2) {
    const seen = new Set<number>();
    for (const d of baseDice) {
      if (seen.has(d)) {
        pairDoubled = true;
        pairBonusDamage = lvSpec.pairBonus;
        break;
      }
      seen.add(d);
    }
  }

  const totalFlat = lvSpec.flatBonus + extraFlatBonus;
  const rawDamage = baseSum + bonusSum + pairBonusDamage + totalFlat;
  const totalDamage = Math.max(0, rawDamage);

  let healed = lvSpec.healFlat ?? 0;
  if (lvSpec.lifestealHalf) {
    healed += Math.floor(totalDamage / 2);
  }
  const poisonApplied = lvSpec.poisonApply ?? 0;

  let creditsGained = 0;
  if (lvSpec.creditOnHigh) {
    for (const d of baseDice) {
      if (d >= lvSpec.creditOnHigh.minRoll) {
        creditsGained += lvSpec.creditOnHigh.credits;
      }
    }
  }

  const poolTag = dieMaxes.length === 1 ? 'D6' : `D(${dieMaxes.join(',')})`;
  const parts: string[] = [`${poolTag}[${baseDice.join('+')}]`];
  if (pairDoubled) parts.push(`+${pairBonusDamage} Pair`);
  if (critSpinRoll !== null) {
    parts.push(critHit ? '+ Crit Spin [6] (+6!)' : `(Crit [${critSpinRoll}] miss)`);
  } else if (bonusDice.length > 0) {
    parts.push(`+ Bonus [${bonusDice.join('+')}]`);
  }
  if (totalFlat > 0) parts.push(`+ ${totalFlat}`);
  const breakdown = `${parts.join(' ')} = ${rawDamage}`;

  return {
    actorSeat,
    attackCode,
    attackName: spec.name,
    level: safeLevel,
    dieSides,
    baseDice,
    bonusDice,
    critSpinRoll,
    critHit,
    rerolledDice,
    pairDoubled,
    flatBonus: totalFlat,
    rawDamage,
    totalDamage,
    healed,
    poisonApplied,
    creditsGained,
    breakdown,
  };
}

export interface SkillRollInfo {
  code: string;
  name: string;
  level: AttackLevel;
  diceCount: number;
  dieSides: 6;
  dieMaxes: number[];
  dicePoolLabel: string;
  flatBonus: number;
  formulaLabel: string;
  handKind: HandItemKind;
  respinOnMax: number;
  pairBonus: number;
}

export function getSkillRollInfo(state: GameState, seat: SeatId): SkillRollInfo {
  const player = state.players[seat];
  const code = player.activeSkills.includes(state.selectedAttacks[seat])
    ? state.selectedAttacks[seat]
    : player.activeSkills[0] ?? '0.0';
  const owned = player.attacks.find((a) => a.code === code) ?? player.attacks[0];
  const spec = getAttackSpec(owned.code);
  const safeLevel = Math.max(1, Math.min(MAX_ATTACK_LEVEL, owned.level)) as AttackLevel;
  const lvSpec = spec.levels[safeLevel - 1];

  return {
    code: owned.code,
    name: spec.name,
    level: safeLevel,
    diceCount: lvSpec.diceCount,
    dieSides: lvSpec.dieSides,
    dieMaxes: getDiceMaxCaps(lvSpec.diceCount),
    dicePoolLabel: formatDicePoolLabel(lvSpec.diceCount),
    flatBonus: lvSpec.flatBonus,
    formulaLabel: lvSpec.formulaLabel,
    handKind: spec.handKind,
    respinOnMax: lvSpec.respinOnMax ?? 0,
    pairBonus: lvSpec.pairBonus ?? 0,
  };
}

/**
 * Resolves the clash outcome from two already-rolled DiceRollOutcome objects (used by both
 * turn-wise Stickman Arena rolling and instant clash resolution).
 * - Difference 0 or 1 (e.g., 2 vs 2, 2 vs 3) -> NO DAMAGE! (Parried / Clash Draw)
 * - Difference 2 or more (e.g., 2 vs 4) -> Higher attacker deals damage (+ streak & round modifier)
 *   directly to the defender's HP (never below 0)!
 */
export const MAX_HEAL_PER_CLASH = 5;
export const CLEAN_BLOCK_HEAL_MARGIN = 2;
export const HEAVY_DAMAGE_NO_HEAL_THRESHOLD = 5;

export type BlockHealReason =
  | 'healed'
  | 'heavy_damage'
  | 'penetrated'
  | 'tight_block'
  | 'no_attack'
  | 'at_cap';

/**
 * Conditional Heal rule for Potion + Shield (`handKind === 'heal'`) skills:
 * 1. Taking > 5 damage (or any shield penetration) completely cancels healing (0 HP).
 * 2. Requires actually blocking an incoming Sword attack (`shieldOutcome === 'blocked'`).
 * 3. Not every block heals: requires a Clean Block (`defShield - atkPower >= 2`).
 * 4. Never a full heal: strictly capped below Max HP (leaves >= 1 HP below maxHp),
 *    capped at <= 60% of missing HP, and capped at MAX_HEAL_PER_CLASH (5 HP).
 */
export function computeConditionalBlockHeal(params: {
  rawHeal: number;
  currentHp: number;
  maxHp: number;
  shieldOutcome: 'none' | 'blocked' | 'penetrated';
  atkPower: number;
  defShield: number;
  damageTaken: number;
}): { healed: number; reason: BlockHealReason } {
  const { rawHeal, currentHp, maxHp, shieldOutcome, atkPower, defShield, damageTaken } = params;

  if (damageTaken > HEAVY_DAMAGE_NO_HEAL_THRESHOLD) {
    return { healed: 0, reason: 'heavy_damage' };
  }
  if (shieldOutcome === 'penetrated' || damageTaken > 0) {
    return { healed: 0, reason: 'penetrated' };
  }
  if (shieldOutcome !== 'blocked') {
    return { healed: 0, reason: 'no_attack' };
  }
  if (defShield - atkPower < CLEAN_BLOCK_HEAL_MARGIN) {
    return { healed: 0, reason: 'tight_block' };
  }

  const missingHp = Math.max(0, maxHp - currentHp);
  const maxBelowFull = Math.max(0, missingHp - 1);
  if (rawHeal <= 0 || maxBelowFull <= 0) {
    return { healed: 0, reason: 'at_cap' };
  }

  const partialMissingCap = Math.max(1, Math.floor(missingHp * 0.6));
  const healed = Math.min(rawHeal, MAX_HEAL_PER_CLASH, maxBelowFull, partialMissingCap);
  return { healed, reason: healed > 0 ? 'healed' : 'at_cap' };
}

export function finalizeClashFromRolls(
  state: GameState,
  p1Roll: DiceRollOutcome,
  p2Roll: DiceRollOutcome,
): GameState {
  const p1 = state.players.p1;
  const p2 = state.players.p2;

  const p1Owned = p1.attacks.find((a) => a.code === p1Roll.attackCode) ?? p1.attacks[0];
  const p2Owned = p2.attacks.find((a) => a.code === p2Roll.attackCode) ?? p2.attacks[0];
  const p1Spec = getAttackSpec(p1Owned.code);
  const p2Spec = getAttackSpec(p2Owned.code);
  const p1LvSpec = p1Spec.levels[Math.min(MAX_ATTACK_LEVEL, p1Owned.level) - 1];
  const p2LvSpec = p2Spec.levels[Math.min(MAX_ATTACK_LEVEL, p2Owned.level) - 1];

  const p1IsSword = p1Spec.handKind === 'sword';
  const p2IsSword = p2Spec.handKind === 'sword';
  const p1IsDefend = p1Spec.handKind === 'shield' || p1Spec.handKind === 'heal';
  const p2IsDefend = p2Spec.handKind === 'shield' || p2Spec.handKind === 'heal';

  const diff = Math.abs(p1Roll.rawDamage - p2Roll.rawDamage);
  let winnerSeat: SeatId | 'tie' = 'tie';
  let isSwordTie = false;
  let shieldOutcome: 'none' | 'blocked' | 'penetrated' = 'none';
  let shieldDefenderSeat: SeatId | null = null;
  let damageDealt = 0;
  let damageBlocked = 0;
  let counterDamageDealt = 0;
  let classTriggered: AttackClass | null = null;
  let streakBonusApplied = 0;
  let modifierBonusApplied = 0;

  let p1Hp = p1.hp;
  let p2Hp = p2.hp;
  let p1Streak = p1.streak;
  let p2Streak = p2.streak;

  let p1Healed = 0;
  let p2Healed = 0;
  let p1HpLost = 0;
  let p2HpLost = 0;

  const p1Charm = getCharmSpec(state.activeCharms?.p1);
  const p2Charm = getCharmSpec(state.activeCharms?.p2);
  const p1Role = state.activeRoles?.p1 ? getRoleSpec(state.activeRoles.p1) : null;
  const p2Role = state.activeRoles?.p2 ? getRoleSpec(state.activeRoles.p2) : null;

  const goldenBonus = state.roundModifier === 'golden_clash' ? 1 : 0;
  const p1Credits = Math.min(200, p1.credits + p1Roll.creditsGained + goldenBonus);
  const p2Credits = Math.min(200, p2.credits + p2Roll.creditsGained + goldenBonus);

  const combatRules = sanitizeCombatRules(state.config.combatRules);
  const overwhelmChipDmg = combatRules.overwhelmChipDamage;
  const counterMinDmg = combatRules.counterMinDamage;
  const counterMaxDmg = combatRules.counterMaxDamage;
  const counterMidDmg = Math.max(
    counterMinDmg,
    Math.min(counterMaxDmg, Math.round((counterMinDmg + counterMaxDmg) / 2)),
  );

  let summary = '';

  if (p1IsSword && p2IsSword) {
    // Classic Sword vs Sword: diff <= 1 = Parry Tie, diff >= 2 = Higher Sword Hits
    if (diff <= 1) {
      winnerSeat = 'tie';
      isSwordTie = true;
      const p1Overwhelm = p1Spec.attackClass === 'Overwhelm';
      const p2Overwhelm = p2Spec.attackClass === 'Overwhelm';

      if (diff === 0 && p1Overwhelm && p2Overwhelm) {
        damageDealt = overwhelmChipDmg;
        p1Hp = Math.max(0, p1Hp - overwhelmChipDmg);
        p2Hp = Math.max(0, p2Hp - overwhelmChipDmg);
        p1HpLost = overwhelmChipDmg;
        p2HpLost = overwhelmChipDmg;
        classTriggered = 'Overwhelm';
        summary = `Double Overwhelm Clash Tie (${p1Roll.rawDamage} vs ${p2Roll.rawDamage})! Both fighters take ${overwhelmChipDmg} Overwhelm chip DMG!`;
      } else if (p1Overwhelm && p1Roll.rawDamage >= p2Roll.rawDamage) {
        damageDealt = overwhelmChipDmg;
        p2Hp = Math.max(0, p2Hp - overwhelmChipDmg);
        p2HpLost = overwhelmChipDmg;
        classTriggered = 'Overwhelm';
        summary = `Clash Parried Draw! ${p1.name}'s Overwhelm cuts through for ${overwhelmChipDmg} chip DMG to ${p2.name} (${p1Roll.rawDamage} vs ${p2Roll.rawDamage})!`;
      } else if (p2Overwhelm && p2Roll.rawDamage >= p1Roll.rawDamage) {
        damageDealt = overwhelmChipDmg;
        p1Hp = Math.max(0, p1Hp - overwhelmChipDmg);
        p1HpLost = overwhelmChipDmg;
        classTriggered = 'Overwhelm';
        summary = `Clash Parried Draw! ${p2.name}'s Overwhelm cuts through for ${overwhelmChipDmg} chip DMG to ${p1.name} (${p2Roll.rawDamage} vs ${p1Roll.rawDamage})!`;
      } else {
        damageDealt = 0;
        summary = `Clash Parried! ${p1.name} rolled ${p1Roll.rawDamage} vs ${p2.name} rolled ${p2Roll.rawDamage} (diff ${diff} < 2) → No damage!`;
      }
    } else if (p1Roll.rawDamage > p2Roll.rawDamage) {
      winnerSeat = 'p1';
      p1Streak = p1.streak + 1;
      p2Streak = 0;
      streakBonusApplied = p1Streak >= 3 ? 2 : p1Streak === 2 ? 1 : 0;
      modifierBonusApplied = state.roundModifier === 'power_surge' ? 2 : 0;
      if (p1Roll.critHit) classTriggered = 'Crit';

      damageDealt = Math.max(0, p1Roll.rawDamage + streakBonusApplied + modifierBonusApplied);
      p2Hp = Math.max(0, p2Hp - damageDealt);
      p2HpLost = damageDealt;

      const vampHeal = state.roundModifier === 'vampiric' ? 2 : 0;
      const rawExtraHeal = (p1LvSpec.healFlat ?? 0) + (p1LvSpec.lifestealHalf ? Math.floor(damageDealt / 2) : 0) + vampHeal;
      const beforeHeal = p1Hp;
      p1Hp = Math.min(p1.maxHp, p1Hp + rawExtraHeal);
      p1Healed += p1Hp - beforeHeal;

      const extras: string[] = [];
      if (p1Roll.critHit) extras.push('+6 Crit Spin');
      if (streakBonusApplied > 0) extras.push(`+${streakBonusApplied} Streak`);
      if (modifierBonusApplied > 0) extras.push(`+${modifierBonusApplied} Surge`);
      if (p1Healed > 0) extras.push(`+${p1Healed} HP healed`);
      summary = `${p1.name} wins clash (${p1Roll.rawDamage} vs ${p2Roll.rawDamage}) → Deals ${damageDealt} DMG to ${p2.name}${extras.length ? ` (${extras.join(', ')})` : ''}!`;
    } else {
      winnerSeat = 'p2';
      p2Streak = p2.streak + 1;
      p1Streak = 0;
      streakBonusApplied = p2Streak >= 3 ? 2 : p2Streak === 2 ? 1 : 0;
      modifierBonusApplied = state.roundModifier === 'power_surge' ? 2 : 0;
      if (p2Roll.critHit) classTriggered = 'Crit';

      damageDealt = Math.max(0, p2Roll.rawDamage + streakBonusApplied + modifierBonusApplied);
      p1Hp = Math.max(0, p1Hp - damageDealt);
      p1HpLost = damageDealt;

      const vampHeal = state.roundModifier === 'vampiric' ? 2 : 0;
      const rawExtraHeal = (p2LvSpec.healFlat ?? 0) + (p2LvSpec.lifestealHalf ? Math.floor(damageDealt / 2) : 0) + vampHeal;
      const beforeHeal = p2Hp;
      p2Hp = Math.min(p2.maxHp, p2Hp + rawExtraHeal);
      p2Healed += p2Hp - beforeHeal;

      const extras: string[] = [];
      if (p2Roll.critHit) extras.push('+6 Crit Spin');
      if (streakBonusApplied > 0) extras.push(`+${streakBonusApplied} Streak`);
      if (modifierBonusApplied > 0) extras.push(`+${modifierBonusApplied} Surge`);
      if (p2Healed > 0) extras.push(`+${p2Healed} HP healed`);
      summary = `${p2.name} wins clash (${p2Roll.rawDamage} vs ${p1Roll.rawDamage}) → Deals ${damageDealt} DMG to ${p1.name}${extras.length ? ` (${extras.join(', ')})` : ''}!`;
    }
  } else if ((p1IsSword && p2IsDefend) || (p2IsSword && p1IsDefend)) {
    // Sword Attack vs Shield Block or Potion + Shield
    const atkSeat: SeatId = p1IsSword ? 'p1' : 'p2';
    const defSeat: SeatId = atkSeat === 'p1' ? 'p2' : 'p1';
    const atkPlayer = atkSeat === 'p1' ? p1 : p2;
    const defPlayer = defSeat === 'p1' ? p1 : p2;
    const atkRoll = atkSeat === 'p1' ? p1Roll : p2Roll;
    const defRoll = defSeat === 'p1' ? p1Roll : p2Roll;
    const atkSpec = atkSeat === 'p1' ? p1Spec : p2Spec;
    const atkLvSpec = atkSeat === 'p1' ? p1LvSpec : p2LvSpec;
    const defSpec = defSeat === 'p1' ? p1Spec : p2Spec;
    const defLvSpec = defSeat === 'p1' ? p1LvSpec : p2LvSpec;
    const defCharm = defSeat === 'p1' ? p1Charm : p2Charm;
    const defRole = defSeat === 'p1' ? p1Role : p2Role;

    const atkPower = atkRoll.rawDamage;
    const defShield = defRoll.rawDamage;
    shieldDefenderSeat = defSeat;

    if (atkPower <= defShield) {
      // Shield Blocks completely! Sword hits shield and falls cleanly
      shieldOutcome = 'blocked';
      winnerSeat = defSeat;
      damageDealt = 0;
      damageBlocked = atkPower;
      const blockMargin = defShield - atkPower;

      // Overwhelm class: bleeds chip damage through a tight block (margin <= 1)
      let overwhelmChip = 0;
      if (atkSpec.attackClass === 'Overwhelm' && blockMargin <= 1) {
        overwhelmChip = overwhelmChipDmg;
        damageDealt = overwhelmChip;
        classTriggered = 'Overwhelm';
        if (defSeat === 'p1') {
          p1Hp = Math.max(0, p1Hp - overwhelmChip);
          p1HpLost += overwhelmChip;
        } else {
          p2Hp = Math.max(0, p2Hp - overwhelmChip);
          p2HpLost += overwhelmChip;
        }
      }

      // Counter class: Any successful block (atkPower > 0 && atkPower <= defShield) reflects 2–4 Counter riposte DMG based on block margin
      if (defSpec.attackClass === 'Counter' && atkPower > 0) {
        counterDamageDealt =
          blockMargin <= 1 ? counterMinDmg : blockMargin <= 3 ? counterMidDmg : counterMaxDmg;
        if (!classTriggered) classTriggered = 'Counter';
        if (atkSeat === 'p1') {
          p1Hp = Math.max(0, p1Hp - counterDamageDealt);
          p1HpLost += counterDamageDealt;
        } else {
          p2Hp = Math.max(0, p2Hp - counterDamageDealt);
          p2HpLost += counterDamageDealt;
        }
      }

      // Vital (Heal) class: Conditional Clean Block partial heal (never full heal, 0 if damaged)
      let blockHealReason: BlockHealReason | null = null;
      if (defSpec.handKind === 'heal') {
        const rawHeal =
          (defLvSpec.healFlat ?? 0) + (defCharm?.healPowerBonus ?? 0) + (defRole?.healPowerBonus ?? 0);
        const curDefHp = defSeat === 'p1' ? p1Hp : p2Hp;
        const result = computeConditionalBlockHeal({
          rawHeal,
          currentHp: curDefHp,
          maxHp: defPlayer.maxHp,
          shieldOutcome: 'blocked',
          atkPower,
          defShield,
          damageTaken: overwhelmChip,
        });
        blockHealReason = result.reason;
        if (result.healed > 0) {
          classTriggered = 'Vital';
          if (defSeat === 'p1') {
            p1Hp += result.healed;
            p1Healed += result.healed;
          } else {
            p2Hp += result.healed;
            p2Healed += result.healed;
          }
        }
      }

      if (defSeat === 'p1') {
        p1Streak = p1.streak + 1;
        p2Streak = 0;
        if (state.roundModifier === 'vampiric') {
          const before = p1Hp;
          p1Hp = Math.min(p1.maxHp, p1Hp + 2);
          p1Healed += p1Hp - before;
        }
      } else {
        p2Streak = p2.streak + 1;
        p1Streak = 0;
        if (state.roundModifier === 'vampiric') {
          const before = p2Hp;
          p2Hp = Math.min(p2.maxHp, p2Hp + 2);
          p2Healed += p2Hp - before;
        }
      }

      const totalDefHealed = defSeat === 'p1' ? p1Healed : p2Healed;
      const notes: string[] = [];
      if (overwhelmChip > 0) notes.push(`Overwhelm bleeds ${overwhelmChip} chip DMG`);
      if (counterDamageDealt > 0) notes.push(`Counter ripostes ${counterDamageDealt} DMG to ${atkPlayer.name}`);
      if (totalDefHealed > 0) {
        notes.push(`Clean block · +${totalDefHealed} HP healed`);
      } else if (blockHealReason === 'tight_block') {
        notes.push('Tight block — need margin 2+ to heal');
      } else if (blockHealReason === 'at_cap') {
        notes.push('No full heal at near-max HP');
      }
      summary = `${defPlayer.name}'s Shield blocked ${atkPlayer.name}'s Sword (${atkPower} ≤ ${defShield}) → ${overwhelmChip} DMG!${notes.length ? ` (${notes.join(' · ')})` : ''}`;
    } else {
      // Attack > Shield -> Shield Penetrated! Sword breaks through and hits defender (0 HP healed!)
      shieldOutcome = 'penetrated';
      winnerSeat = atkSeat;
      damageBlocked = defShield;

      if (atkSeat === 'p1') {
        p1Streak = p1.streak + 1;
        p2Streak = 0;
        streakBonusApplied = p1Streak >= 3 ? 2 : p1Streak === 2 ? 1 : 0;
      } else {
        p2Streak = p2.streak + 1;
        p1Streak = 0;
        streakBonusApplied = p2Streak >= 3 ? 2 : p2Streak === 2 ? 1 : 0;
      }
      modifierBonusApplied = state.roundModifier === 'power_surge' ? 2 : 0;
      const overwhelmBonus = atkSpec.attackClass === 'Overwhelm' ? overwhelmChipDmg : 0;
      if (overwhelmBonus > 0) classTriggered = 'Overwhelm';
      else if (atkRoll.critHit) classTriggered = 'Crit';

      damageDealt = Math.max(
        1,
        atkPower - defShield + streakBonusApplied + modifierBonusApplied + overwhelmBonus,
      );
      if (defSeat === 'p1') {
        p1Hp = Math.max(0, p1Hp - damageDealt);
        p1HpLost = damageDealt;
      } else {
        p2Hp = Math.max(0, p2Hp - damageDealt);
        p2HpLost = damageDealt;
      }

      const vampHeal = state.roundModifier === 'vampiric' ? 2 : 0;
      const atkExtraHeal = (atkLvSpec.lifestealHalf ? Math.floor(damageDealt / 2) : 0) + vampHeal;
      if (atkExtraHeal > 0) {
        if (atkSeat === 'p1') {
          const before = p1Hp;
          p1Hp = Math.min(p1.maxHp, p1Hp + atkExtraHeal);
          p1Healed += p1Hp - before;
        } else {
          const before = p2Hp;
          p2Hp = Math.min(p2.maxHp, p2Hp + atkExtraHeal);
          p2Healed += p2Hp - before;
        }
      }

      const extras: string[] = [`${defShield} blocked`];
      if (overwhelmBonus > 0) extras.push(`+${overwhelmBonus} Overwhelm`);
      if (atkRoll.critHit) extras.push('+6 Crit Spin');
      if (streakBonusApplied > 0) extras.push(`+${streakBonusApplied} Streak`);
      if (modifierBonusApplied > 0) extras.push(`+${modifierBonusApplied} Surge`);
      if (defSpec.handKind === 'heal') {
        extras.push(
          damageDealt > HEAVY_DAMAGE_NO_HEAL_THRESHOLD
            ? 'Heavy hit (>5 DMG) — Heal impossible'
            : 'Shield pierced — Heal disrupted',
        );
      }
      summary = `${atkPlayer.name} pierced ${defPlayer.name}'s Shield (${atkPower} vs ${defShield}) → ${damageDealt} DMG (${extras.join(', ')})!`;
    }
  } else {
    // Both players used Shield Block or Heal Potion + Shield (no swords thrown -> no block -> 0 HP healed)
    winnerSeat = 'tie';
    isSwordTie = false;
    shieldOutcome = 'none';
    shieldDefenderSeat = null;
    damageDealt = 0;
    damageBlocked = 0;
    const anyHeal = p1Spec.handKind === 'heal' || p2Spec.handKind === 'heal';
    summary = `Defensive Standoff (${p1.name} ${p1Spec.name} vs ${p2.name} ${p2Spec.name}) → No swords thrown${anyHeal ? ' (No attack blocked — 0 HP healed)' : ''}!`;
  }

  const makeSnapshot = (
    code: string,
    specName: string,
    formulaLabel: string,
    handKind: HandItemKind,
    diceValue: number,
    healedAmount: number,
    shieldBlockedAmount: number,
    hpLost: number,
  ): HandClashSnapshot => {
    const leftKind: HandItemKind =
      handKind === 'heal' ? 'heal' : handKind === 'shield' ? 'shield' : 'sword';
    const rightKind: HandItemKind = handKind === 'sword' ? 'sword' : 'shield';
    return {
      leftCode: code,
      rightCode: code,
      leftKind,
      rightKind,
      swordCount: handKind === 'sword' ? 1 : 0,
      shieldCount: handKind === 'shield' || handKind === 'heal' ? 1 : 0,
      healCount: handKind === 'heal' ? 1 : 0,
      stanceLabel: `${code} ${specName} (${formulaLabel})`,
      diceValue,
      healedAmount,
      shieldBlockedAmount,
      damageTakenTotal: hpLost,
      hpLost,
    };
  };

  const p1Hands = makeSnapshot(
    p1Owned.code,
    p1Spec.name,
    p1LvSpec.formulaLabel,
    p1Spec.handKind,
    p1Roll.rawDamage,
    p1Healed,
    shieldDefenderSeat === 'p1' ? damageBlocked : 0,
    p1HpLost,
  );
  const p2Hands = makeSnapshot(
    p2Owned.code,
    p2Spec.name,
    p2LvSpec.formulaLabel,
    p2Spec.handKind,
    p2Roll.rawDamage,
    p2Healed,
    shieldDefenderSeat === 'p2' ? damageBlocked : 0,
    p2HpLost,
  );

  const nextP1: PlayerState = {
    ...p1,
    hp: Math.max(0, p1Hp),
    poison: 0,
    credits: p1Credits,
    streak: p1Streak,
  };
  const nextP2: PlayerState = {
    ...p2,
    hp: Math.max(0, p2Hp),
    poison: 0,
    credits: p2Credits,
    streak: p2Streak,
  };

  const nextStats = {
    totalClashes: state.stats.totalClashes + 1,
    tiesCount: state.stats.tiesCount + (winnerSeat === 'tie' ? 1 : 0),
    biggestRoll: Math.max(state.stats.biggestRoll, p1Roll.rawDamage, p2Roll.rawDamage),
    highestStreak: Math.max(state.stats.highestStreak, p1Streak, p2Streak),
  };

  const prevSeatP1 = state.seatStats?.p1 ?? createFreshSeatTelemetry();
  const prevSeatP2 = state.seatStats?.p2 ?? createFreshSeatTelemetry();
  const nextP1SkillCounts = {
    ...prevSeatP1.skillCounts,
    [p1Owned.code]: (prevSeatP1.skillCounts[p1Owned.code] ?? 0) + 1,
  };
  const nextP2SkillCounts = {
    ...prevSeatP2.skillCounts,
    [p2Owned.code]: (prevSeatP2.skillCounts[p2Owned.code] ?? 0) + 1,
  };

  const baseSeatP1: SeatMatchTelemetry = {
    ...prevSeatP1,
    clashesWon: prevSeatP1.clashesWon + (winnerSeat === 'p1' ? 1 : 0),
    clashesParried: prevSeatP1.clashesParried + (winnerSeat === 'tie' ? 1 : 0),
    damageDealt: prevSeatP1.damageDealt + p2HpLost,
    damageBlocked: prevSeatP1.damageBlocked + (shieldDefenderSeat === 'p1' ? damageBlocked : 0),
    healed: prevSeatP1.healed + p1Healed,
    biggestRoll: Math.max(prevSeatP1.biggestRoll, p1Roll.rawDamage),
    skillCounts: nextP1SkillCounts,
  };
  const baseSeatP2: SeatMatchTelemetry = {
    ...prevSeatP2,
    clashesWon: prevSeatP2.clashesWon + (winnerSeat === 'p2' ? 1 : 0),
    clashesParried: prevSeatP2.clashesParried + (winnerSeat === 'tie' ? 1 : 0),
    damageDealt: prevSeatP2.damageDealt + p1HpLost,
    damageBlocked: prevSeatP2.damageBlocked + (shieldDefenderSeat === 'p2' ? damageBlocked : 0),
    healed: prevSeatP2.healed + p2Healed,
    biggestRoll: Math.max(prevSeatP2.biggestRoll, p2Roll.rawDamage),
    skillCounts: nextP2SkillCounts,
  };

  const clash: ClashOutcome = {
    p1Roll,
    p2Roll,
    p1Hands,
    p2Hands,
    difference: diff,
    winnerSeat,
    isSwordTie,
    shieldOutcome,
    shieldDefenderSeat,
    damageDealt,
    damageBlocked,
    counterDamageDealt,
    classTriggered,
    streakBonusApplied,
    modifierBonusApplied,
    summary,
  };

  const clashLog: CombatLogEntry = {
    id: `clash-${state.roundNumber}-${state.turnNumber}-${state.log.length}`,
    round: state.roundNumber,
    turn: state.turnNumber,
    actor: winnerSeat === 'p2' ? 'p2' : 'p1',
    kind: 'attack',
    text: summary,
  };

  // CHECK IF ONE PLAYER DIED (0 HP) → Round Over -> Shop comes next!
  if (nextP2.hp <= 0 || nextP1.hp <= 0) {
    const roundWinner: SeatId =
      nextP2.hp <= 0 && nextP1.hp > 0
        ? 'p1'
        : nextP1.hp <= 0 && nextP2.hp > 0
        ? 'p2'
        : p1.hp > p2.hp
        ? 'p1'
        : p2.hp > p1.hp
        ? 'p2'
        : winnerSeat === 'p2'
        ? 'p2'
        : 'p1';
    const winnerObj =
      roundWinner === 'p1' ? { ...nextP1, wins: nextP1.wins + 1 } : { ...nextP2, wins: nextP2.wins + 1 };
    const loserObj = roundWinner === 'p1' ? nextP2 : nextP1;
    const isMatchWon = winnerObj.wins >= state.config.targetWins;
    const roundMsg = isMatchWon
      ? `${loserObj.name} fell! ${winnerObj.name} claims the Match (${winnerObj.wins}/${state.config.targetWins})!`
      : `${loserObj.name} fell! ${winnerObj.name} earns +1 Win (${winnerObj.wins}–${loserObj.wins}) → Shop unlocks next!`;

    const nextSeatStats = {
      p1: {
        ...baseSeatP1,
        kills: baseSeatP1.kills + (roundWinner === 'p1' ? 1 : 0),
        deaths: baseSeatP1.deaths + (roundWinner === 'p2' ? 1 : 0),
      },
      p2: {
        ...baseSeatP2,
        kills: baseSeatP2.kills + (roundWinner === 'p2' ? 1 : 0),
        deaths: baseSeatP2.deaths + (roundWinner === 'p1' ? 1 : 0),
      },
    };

    return {
      ...state,
      phase: isMatchWon ? 'match_over' : 'round_over',
      players: {
        p1: roundWinner === 'p1' ? winnerObj : loserObj,
        p2: roundWinner === 'p2' ? winnerObj : loserObj,
      },
      readyForClash: { p1: true, p2: true },
      clashRolls: { p1: p1Roll, p2: p2Roll },
      lastClash: clash,
      lastActionSummary: `${summary} · ${roundMsg}`,
      roundWinner,
      matchWinner: isMatchWon ? roundWinner : null,
      stats: nextStats,
      seatStats: nextSeatStats,
      log: [
        {
          id: `rnd-${state.roundNumber}-${state.log.length}`,
          round: state.roundNumber,
          turn: state.turnNumber,
          actor: roundWinner,
          kind: 'round' as const,
          text: roundMsg,
        },
        clashLog,
        ...state.log,
      ].slice(0, 40),
    };
  }

  return {
    ...state,
    phase: 'clash_result',
    players: { p1: nextP1, p2: nextP2 },
    readyForClash: { p1: true, p2: true },
    clashRolls: { p1: p1Roll, p2: p2Roll },
    lastClash: clash,
    lastActionSummary: summary,
    stats: nextStats,
    seatStats: { p1: baseSeatP1, p2: baseSeatP2 },
    log: [clashLog, ...state.log].slice(0, 40),
  };
}

function getCharmRollFlatBonus(state: GameState, seat: SeatId, handKind: HandItemKind): number {
  const charm = getCharmSpec(state.activeCharms?.[seat]);
  const roleId = state.activeRoles?.[seat];
  const role = roleId ? getRoleSpec(roleId) : null;
  if (handKind === 'sword') {
    return (charm?.swordPowerBonus ?? 0) + (role?.attackPowerBonus ?? 0);
  }
  return (charm?.shieldPowerBonus ?? 0) + (role?.shieldPowerBonus ?? 0);
}

export function resolveSimultaneousClash(
  state: GameState,
  rng: Rng = Math.random,
): GameState {
  const p1 = state.players.p1;
  const p2 = state.players.p2;
  const p1Code = p1.activeSkills.includes(state.selectedAttacks.p1)
    ? state.selectedAttacks.p1
    : p1.activeSkills[0] ?? '0.0';
  const p2Code = p2.activeSkills.includes(state.selectedAttacks.p2)
    ? state.selectedAttacks.p2
    : p2.activeSkills[0] ?? '0.0';
  const p1Owned = p1.attacks.find((a) => a.code === p1Code) ?? p1.attacks[0];
  const p2Owned = p2.attacks.find((a) => a.code === p2Code) ?? p2.attacks[0];
  const p1Spec = getAttackSpec(p1Owned.code);
  const p2Spec = getAttackSpec(p2Owned.code);

  const overchargeBonus = state.roundModifier === 'overcharge' ? 1 : 0;
  const p1Roll = resolveAttackRoll(
    'p1',
    p1Owned.code,
    p1Owned.level,
    rng,
    overchargeBonus + getCharmRollFlatBonus(state, 'p1', p1Spec.handKind),
  );
  const p2Roll = resolveAttackRoll(
    'p2',
    p2Owned.code,
    p2Owned.level,
    rng,
    overchargeBonus + getCharmRollFlatBonus(state, 'p2', p2Spec.handKind),
  );

  return finalizeClashFromRolls(state, p1Roll, p2Roll);
}

/**
 * Turn-wise dice rolling inside the Stickman Clash Arena:
 * P1 rolls their selected skill's dice (1, 2, or 3+ dice), both players see the roll,
 * then P2 rolls their dice. Once both have rolled, finalizeClashFromRolls resolves the clash.
 */
export function rollPlayerClashDice(
  state: GameState,
  seat: SeatId,
  rng: Rng = Math.random,
): GameState {
  if (state.phase !== 'clash_roll') return state;
  if (state.clashRollSeat !== seat) return state;
  if (state.clashRolls[seat] !== null) return state;

  const info = getSkillRollInfo(state, seat);
  const overchargeBonus = state.roundModifier === 'overcharge' ? 1 : 0;
  const charmBonus = getCharmRollFlatBonus(state, seat, info.handKind);
  const roll = resolveAttackRoll(seat, info.code, info.level, rng, overchargeBonus + charmBonus);

  const nextRolls: Record<SeatId, DiceRollOutcome | null> = {
    ...state.clashRolls,
    [seat]: roll,
  };

  const otherSeat: SeatId = seat === 'p1' ? 'p2' : 'p1';
  const actorName = state.players[seat].name;
  const otherName = state.players[otherSeat].name;

  if (nextRolls.p1 && nextRolls.p2) {
    return finalizeClashFromRolls(
      {
        ...state,
        clashRolls: nextRolls,
      },
      nextRolls.p1,
      nextRolls.p2,
    );
  }

  return {
    ...state,
    clashRollSeat: otherSeat,
    turnSeat: otherSeat,
    clashRolls: nextRolls,
    lastActionSummary: `${actorName} rolled ${roll.breakdown}! Now ${otherName} rolls!`,
  };
}

export function lockPlayerReady(
  state: GameState,
  seat: SeatId,
  chosenCode?: string,
  _rng?: Rng,
): GameState {
  if (state.phase !== 'attack_select') return state;
  const player = state.players[seat];
  const validCode =
    chosenCode && player.activeSkills.includes(chosenCode)
      ? chosenCode
      : player.activeSkills.includes(state.selectedAttacks[seat])
      ? state.selectedAttacks[seat]
      : player.activeSkills[0] ?? '0.0';

  const nextSelected = { ...state.selectedAttacks, [seat]: validCode };
  const nextHands = { ...state.selectedHands, [seat]: { left: validCode, right: validCode } };
  const nextReady = { ...state.readyForClash, [seat]: true };

  const updated: GameState = {
    ...state,
    selectedAttacks: nextSelected,
    selectedHands: nextHands,
    readyForClash: nextReady,
    lastActionSummary: `${player.name} is Ready! Waiting for ${seat === 'p1' ? state.players.p2.name : state.players.p1.name} to choose.`,
  };

  if (nextReady.p1 && nextReady.p2) {
    return {
      ...updated,
      phase: 'clash_roll',
      turnSeat: 'p1',
      clashRollSeat: 'p1',
      clashRolls: { p1: null, p2: null },
      lastClash: null,
      lastActionSummary: `Stickman Arena! ${updated.players.p1.name} rolls first, then ${updated.players.p2.name}.`,
    };
  }
  return updated;
}

export function continueToNextClash(state: GameState): GameState {
  if (state.phase !== 'clash_result') return state;

  return {
    ...state,
    turnNumber: state.turnNumber + 1,
    phase: 'attack_select',
    turnSeat: 'p1',
    clashRollSeat: 'p1',
    clashRolls: { p1: null, p2: null },
    readyForClash: { p1: false, p2: false },
    lastActionSummary: `Clash ${state.turnNumber + 1} · Pick 1 skill from your Active Skills & click Clash!`,
  };
}

export function startNextRound(state: GameState, rng: Rng = Math.random): GameState {
  if (state.phase !== 'round_over') return state;
  const nextRound = state.roundNumber + 1;

  const specialMods = ROUND_MODIFIERS.filter((m) => m.id !== 'standard' && m.id !== state.roundModifier);
  const chosenMod: RoundModifierId =
    specialMods[Math.floor(rng() * specialMods.length)]?.id ?? 'power_surge';
  const modSpec = getRoundModifier(chosenMod);
  const roundMaxHp = Math.min(250, state.config.maxHealth + (chosenMod === 'fortified' ? 5 : 0));

  const p1Bonus = state.config.creditsPerTurn;
  const p2Bonus = state.config.creditsPerTurn;

  const p1Active = drawRandomActiveSkills(state.players.p1.attacks, rng);
  const p2Active = drawRandomActiveSkills(state.players.p2.attacks, rng);

  const p1: PlayerState = {
    ...state.players.p1,
    hp: roundMaxHp,
    maxHp: roundMaxHp,
    poison: 0,
    streak: 0,
    credits: Math.min(200, state.players.p1.credits + p1Bonus),
    activeSkills: p1Active,
  };
  const p2: PlayerState = {
    ...state.players.p2,
    hp: roundMaxHp,
    maxHp: roundMaxHp,
    poison: 0,
    streak: 0,
    credits: Math.min(200, state.players.p2.credits + p2Bonus),
    activeSkills: p2Active,
  };

  const p1Code = p1Active[0] ?? '0.0';
  const p2Code = p2Active[0] ?? '0.0';
  const summary = `Round ${nextRound} Shop (${modSpec.name}) — Random 3 Active Skills dealt! ${p1.name} +${p1Bonus} CR, ${p2.name} +${p2Bonus} CR.`;

  return {
    ...state,
    roundNumber: nextRound,
    turnNumber: 1,
    turnSeat: 'p1',
    phase: 'shop_roll',
    roundModifier: chosenMod,
    players: { p1, p2 },
    shopCompleted: { p1: false, p2: false },
    shopSpins: [],
    shopOffers: [],
    purchasedOffersThisTurn: [],
    selectedAttacks: { p1: p1Code, p2: p2Code },
    selectedHands: {
      p1: { left: p1Code, right: p1Code },
      p2: { left: p2Code, right: p2Code },
    },
    readyForClash: { p1: false, p2: false },
    clashRollSeat: 'p1',
    clashRolls: { p1: null, p2: null },
    lastClash: null,
    roundWinner: null,
    lastActionSummary: summary,
    log: [
      {
        id: `round-start-${nextRound}`,
        round: nextRound,
        turn: 1,
        actor: 'p1' as const,
        kind: 'round' as const,
        text: summary,
      },
      ...state.log,
    ].slice(0, 40),
  };
}
