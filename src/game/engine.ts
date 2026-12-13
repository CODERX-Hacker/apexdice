import {
  ALL_SHOP_CODES,
  getAttackSpec,
  getRoundModifier,
  MAX_ACTIVE_SKILLS,
  MAX_ATTACK_LEVEL,
  ROUND_MODIFIERS,
  STARTER_CODES,
} from './catalog';
import {
  AiDifficulty,
  AttackLevel,
  ClashOutcome,
  CoinSide,
  CombatLogEntry,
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
  if (rightKind === 'heal' || leftKind === 'heal') return 'Attack + Heal';
  return 'Sword Clash';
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

export function sanitizeMatchConfig(input: Partial<MatchConfig>): MatchConfig {
  const maxHealth = Math.max(20, Math.min(200, Math.round(input.maxHealth ?? 30)));
  const startingCredits = Math.max(0, Math.min(20, Math.round(input.startingCredits ?? 3)));
  const creditsPerTurn = Math.max(1, Math.min(10, Math.round(input.creditsPerTurn ?? 3)));
  const targetWins = Math.max(1, Math.min(10, Math.round(input.targetWins ?? 3)));

  const rawCodes = Array.isArray(input.enabledCodes) ? input.enabledCodes : ALL_SHOP_CODES;
  const validCodes = Array.from(new Set(rawCodes.filter((c) => ALL_SHOP_CODES.includes(c))));
  const enabledCodes = validCodes.length >= 3 ? validCodes : [...ALL_SHOP_CODES];

  return {
    maxHealth,
    startingCredits,
    creditsPerTurn,
    targetWins,
    enabledCodes,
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
): GameState {
  const config = sanitizeMatchConfig(rawConfig);
  const p1 = createFreshPlayer('p1', p1Name, config, 0);
  const p2 = createFreshPlayer('p2', p2Name, config, 0);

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
    roundModifier: 'standard',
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
        text: `Match started · First to ${config.targetWins} KOs · ${config.maxHealth} HP · Coin Toss decides first advantage!`,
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

export function rollTriangularShop(enabledCodes: string[], rng: Rng = Math.random): TriangularShopRoll {
  const pool = enabledCodes.length >= 3 ? [...enabledCodes] : [...ALL_SHOP_CODES];
  const offers: string[] = [];
  const spins: number[] = [];

  for (let i = 0; i < 3; i++) {
    const remaining = pool.filter((code) => !offers.includes(code));
    const candidates = remaining.length > 0 ? remaining : pool;
    const chosenCode = candidates[Math.floor(rng() * candidates.length)];
    const [tierStr, variantStr] = chosenCode.split('.');
    spins.push(Number(tierStr), Number(variantStr));
    offers.push(chosenCode);
  }

  return { spins, offers };
}

export function performSingleShopSpin(state: GameState, rng: Rng = Math.random): GameState {
  if (state.phase !== 'shop_roll' || state.shopSpins.length >= 6) return state;

  const pool = state.config.enabledCodes.length >= 3 ? [...state.config.enabledCodes] : [...ALL_SHOP_CODES];
  const remaining = pool.filter((code) => !state.shopOffers.includes(code));
  const candidates = remaining.length > 0 ? remaining : pool;
  const activePlayer = state.players[state.turnSeat];

  const isTierSpin = state.shopSpins.length % 2 === 0;

  if (isTierSpin) {
    const availableTiers = Array.from(new Set(candidates.map((c) => Number(c.split('.')[0]))));
    const tierDigit = availableTiers[Math.floor(rng() * availableTiers.length)];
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

export function performShopRoll(state: GameState, rng: Rng = Math.random): GameState {
  if (state.phase !== 'shop_roll') return state;
  let cur = state;
  while (cur.phase === 'shop_roll' && cur.shopSpins.length < 6) {
    cur = performSingleShopSpin(cur, rng);
  }
  return cur;
}

export function rerollShopOffers(state: GameState, rng: Rng = Math.random): GameState {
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

  const rolled = performShopRoll(resetForRoll, rng);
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
  if (lvSpec.respinOnMax) {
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
  if (bonusDice.length > 0) parts.push(`+ Re-spin [${bonusDice.join('+')}]`);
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

  const diff = Math.abs(p1Roll.rawDamage - p2Roll.rawDamage);
  let winnerSeat: SeatId | 'tie' = 'tie';
  let isSwordTie = false;
  let damageDealt = 0;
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

  const goldenBonus = state.roundModifier === 'golden_clash' ? 1 : 0;
  const p1Credits = Math.min(200, p1.credits + p1Roll.creditsGained + goldenBonus);
  const p2Credits = Math.min(200, p2.credits + p2Roll.creditsGained + goldenBonus);

  let summary = '';

  if (diff <= 1) {
    winnerSeat = 'tie';
    isSwordTie = true;
    damageDealt = 0;
    summary = `Clash Parried! ${p1.name} rolled ${p1Roll.rawDamage} vs ${p2.name} rolled ${p2Roll.rawDamage} (diff ${diff} < 2) → No damage!`;
  } else if (p1Roll.rawDamage > p2Roll.rawDamage) {
    winnerSeat = 'p1';
    p1Streak = p1.streak + 1;
    p2Streak = 0;
    streakBonusApplied = p1Streak >= 3 ? 2 : p1Streak === 2 ? 1 : 0;
    modifierBonusApplied = state.roundModifier === 'power_surge' ? 2 : 0;

    damageDealt = Math.max(0, p1Roll.rawDamage + streakBonusApplied + modifierBonusApplied);
    p2Hp = Math.max(0, p2Hp - damageDealt);
    p2HpLost = damageDealt;

    const p1Lv = p1Spec.levels[Math.min(MAX_ATTACK_LEVEL, p1Owned.level) - 1];
    const vampHeal = state.roundModifier === 'vampiric' ? 2 : 0;
    const rawHeal = (p1Lv.healFlat ?? 0) + (p1Lv.lifestealHalf ? Math.floor(damageDealt / 2) : 0) + vampHeal;
    const beforeHeal = p1Hp;
    p1Hp = Math.min(p1.maxHp, p1Hp + rawHeal);
    p1Healed = p1Hp - beforeHeal;

    const extras: string[] = [];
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

    damageDealt = Math.max(0, p2Roll.rawDamage + streakBonusApplied + modifierBonusApplied);
    p1Hp = Math.max(0, p1Hp - damageDealt);
    p1HpLost = damageDealt;

    const p2Lv = p2Spec.levels[Math.min(MAX_ATTACK_LEVEL, p2Owned.level) - 1];
    const vampHeal = state.roundModifier === 'vampiric' ? 2 : 0;
    const rawHeal = (p2Lv.healFlat ?? 0) + (p2Lv.lifestealHalf ? Math.floor(damageDealt / 2) : 0) + vampHeal;
    const beforeHeal = p2Hp;
    p2Hp = Math.min(p2.maxHp, p2Hp + rawHeal);
    p2Healed = p2Hp - beforeHeal;

    const extras: string[] = [];
    if (streakBonusApplied > 0) extras.push(`+${streakBonusApplied} Streak`);
    if (modifierBonusApplied > 0) extras.push(`+${modifierBonusApplied} Surge`);
    if (p2Healed > 0) extras.push(`+${p2Healed} HP healed`);
    summary = `${p2.name} wins clash (${p2Roll.rawDamage} vs ${p1Roll.rawDamage}) → Deals ${damageDealt} DMG to ${p1.name}${extras.length ? ` (${extras.join(', ')})` : ''}!`;
  }

  // Visual hand snapshot for the Stick-Figure Clash Arena (single chosen action -> Sword + optional Heal off-hand)
  const makeSnapshot = (
    code: string,
    specName: string,
    formulaLabel: string,
    handKind: HandItemKind,
    diceValue: number,
    healedAmount: number,
    hpLost: number,
  ): HandClashSnapshot => {
    const offHand: HandItemKind = handKind === 'heal' || healedAmount > 0 ? 'heal' : 'sword';
    return {
      leftCode: code,
      rightCode: code,
      leftKind: 'sword',
      rightKind: offHand,
      swordCount: 1,
      healCount: offHand === 'heal' ? 1 : 0,
      stanceLabel: `${code} ${specName} (${formulaLabel})`,
      diceValue,
      healedAmount,
      damageTakenTotal: hpLost,
      hpLost,
    };
  };

  const p1LvSpec = p1Spec.levels[Math.min(MAX_ATTACK_LEVEL, p1Owned.level) - 1];
  const p2LvSpec = p2Spec.levels[Math.min(MAX_ATTACK_LEVEL, p2Owned.level) - 1];

  const p1Hands = makeSnapshot(
    p1Owned.code,
    p1Spec.name,
    p1LvSpec.formulaLabel,
    p1Spec.handKind,
    p1Roll.rawDamage,
    p1Healed,
    p1HpLost,
  );
  const p2Hands = makeSnapshot(
    p2Owned.code,
    p2Spec.name,
    p2LvSpec.formulaLabel,
    p2Spec.handKind,
    p2Roll.rawDamage,
    p2Healed,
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
    damageDealt: prevSeatP1.damageDealt + (winnerSeat === 'p1' ? damageDealt : 0),
    damageBlocked: 0,
    healed: prevSeatP1.healed + p1Healed,
    biggestRoll: Math.max(prevSeatP1.biggestRoll, p1Roll.rawDamage),
    skillCounts: nextP1SkillCounts,
  };
  const baseSeatP2: SeatMatchTelemetry = {
    ...prevSeatP2,
    clashesWon: prevSeatP2.clashesWon + (winnerSeat === 'p2' ? 1 : 0),
    clashesParried: prevSeatP2.clashesParried + (winnerSeat === 'tie' ? 1 : 0),
    damageDealt: prevSeatP2.damageDealt + (winnerSeat === 'p2' ? damageDealt : 0),
    damageBlocked: 0,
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
    damageDealt,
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

  const overchargeBonus = state.roundModifier === 'overcharge' ? 1 : 0;
  const p1Roll = resolveAttackRoll('p1', p1Owned.code, p1Owned.level, rng, overchargeBonus);
  const p2Roll = resolveAttackRoll('p2', p2Owned.code, p2Owned.level, rng, overchargeBonus);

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
  const roll = resolveAttackRoll(seat, info.code, info.level, rng, overchargeBonus);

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
  const loserSeat: SeatId | null =
    state.roundWinner === 'p1' ? 'p2' : state.roundWinner === 'p2' ? 'p1' : null;

  const specialMods = ROUND_MODIFIERS.filter((m) => m.id !== 'standard' && m.id !== state.roundModifier);
  const chosenMod: RoundModifierId =
    specialMods[Math.floor(rng() * specialMods.length)]?.id ?? 'power_surge';
  const modSpec = getRoundModifier(chosenMod);
  const roundMaxHp = state.config.maxHealth + (chosenMod === 'fortified' ? 5 : 0);

  const p1Bonus = state.config.creditsPerTurn + (loserSeat === 'p1' ? 1 : 0);
  const p2Bonus = state.config.creditsPerTurn + (loserSeat === 'p2' ? 1 : 0);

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
