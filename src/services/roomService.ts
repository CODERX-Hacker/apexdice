import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { getActiveActorIdentity, getActiveGuestSession } from './profileService';
import { getAttackSpec } from '../game/catalog';
import {
  createFreshSeatTelemetry,
  createInitialMatch,
  getHandStanceLabel,
  sanitizeHandLoadout,
  sanitizeMatchConfig,
} from '../game/engine';
import {
  AttackLevel,
  ClashOutcome,
  CoinSide,
  CoinTossState,
  DiceRollOutcome,
  GameState,
  HandClashSnapshot,
  HandItemKind,
  HandLoadout,
  MatchConfig,
  OwnedAttack,
  PlayerState,
  RoundModifierId,
  SeatId,
  TossReward,
  TurnPhase,
} from '../game/types';

export interface OnlineCoinTossPayload {
  callerSeat: SeatId;
  call: 'none' | CoinSide;
  result: 'none' | CoinSide;
  winnerSeat: 'none' | SeatId;
  reward: 'none' | TossReward;
}

export interface OnlineRoomPlayerPayload {
  hp: number;
  maxHp: number;
  credits: number;
  shield: number;
  poison: number;
  wins: number;
  streak: number;
  attacks: OwnedAttack[];
  activeSkills: string[];
  finalKoId?: string | null;
  charmId?: string | null;
}

export interface OnlineRoomData {
  code: string;
  hostUid: string;
  hostName: string;
  guestUid: string;
  guestName: string;
  status: 'waiting' | 'playing' | 'finished';
  winnerSeat: 'none' | 'p1' | 'p2';
  turnSeat: SeatId;
  phase: TurnPhase;
  coinToss: OnlineCoinTossPayload;
  roundModifier: RoundModifierId;
  roundNumber: number;
  turnNumber: number;
  config: MatchConfig;
  p1State: OnlineRoomPlayerPayload;
  p2State: OnlineRoomPlayerPayload;
  shopCompleted: { p1: boolean; p2: boolean };
  shopSpins: number[];
  shopOffers: string[];
  selectedAttacks: { p1: string; p2: string };
  selectedHands: { p1: HandLoadout; p2: HandLoadout };
  readyForClash: { p1: boolean; p2: boolean };
  clashRollSeat?: SeatId;
  clashRolls?: {
    p1: Record<string, unknown>;
    p2: Record<string, unknown>;
  };
  lastActionSummary: string;
  lastClash: Record<string, unknown>;
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_REGEX = /^[A-Z0-9]{6}$/;

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function isValidRoomCode(code: string): boolean {
  return ROOM_CODE_REGEX.test(code);
}

export function formatRoomServiceError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  let inner = raw;
  let detail = '';
  try {
    const parsed = JSON.parse(raw) as {
      error?: string;
      operationType?: string;
      path?: string | null;
      authInfo?: {
        userId?: string | null;
        isAnonymous?: boolean | null;
        emailVerified?: boolean | null;
        providerInfo?: Array<{ providerId?: string | null }>;
      };
    };
    if (parsed && typeof parsed.error === 'string') {
      inner = parsed.error;
      const op = parsed.operationType ?? 'write';
      const path = parsed.path ?? 'rooms';
      const guestSession = getActiveGuestSession();
      const uid = parsed.authInfo?.userId ?? guestSession?.uid ?? 'none';
      const provider = parsed.authInfo?.userId
        ? parsed.authInfo?.isAnonymous
          ? 'anonymous'
          : parsed.authInfo?.providerInfo?.[0]?.providerId ?? 'none'
        : guestSession
        ? 'firestore_guest'
        : 'none';
      const verified = parsed.authInfo?.userId
        ? parsed.authInfo?.emailVerified
          ? 'verified'
          : 'unverified'
        : guestSession
        ? 'verified'
        : 'none';
      detail = ` (${op} ${path} · uid=${uid} · ${provider}/${verified} · ${inner})`;
    }
  } catch {
    // Plain error string
  }
  const lower = inner.toLowerCase();
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return `Room access was denied by Firebase rules. Please check that you are entering a valid open 6-character room code and try again.${detail}`;
  }
  if (lower.includes('offline') || lower.includes('unavailable')) {
    return 'Unable to reach Firebase right now. Please check your internet connection and try again.';
  }
  if (inner.trim().length > 0 && !inner.trim().startsWith('{')) {
    return inner;
  }
  return 'Unable to connect to the online room right now. Please try again.';
}

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

function toCoinTossPayload(ct: CoinTossState): OnlineCoinTossPayload {
  return {
    callerSeat: ct.callerSeat,
    call: ct.call ?? 'none',
    result: ct.result ?? 'none',
    winnerSeat: ct.winnerSeat ?? 'none',
    reward: ct.reward ?? 'none',
  };
}

function fromCoinTossPayload(ct?: OnlineCoinTossPayload): CoinTossState {
  if (!ct) {
    return { callerSeat: 'p1', call: null, result: null, winnerSeat: null, reward: null };
  }
  return {
    callerSeat: ct.callerSeat ?? 'p1',
    call: ct.call === 'none' ? null : ct.call,
    result: ct.result === 'none' ? null : ct.result,
    winnerSeat: ct.winnerSeat === 'none' ? null : ct.winnerSeat,
    reward: ct.reward === 'none' ? null : ct.reward,
  };
}

function toPlayerPayload(
  p: PlayerState,
  finalKoId?: string | null,
  charmId?: string | null,
): OnlineRoomPlayerPayload {
  const safeActive = (p.activeSkills && p.activeSkills.length > 0 ? p.activeSkills : ['0.0']).slice(0, 3);
  return {
    hp: Math.max(0, Math.min(999, Math.round(p.hp))),
    maxHp: Math.max(20, Math.min(999, Math.round(p.maxHp))),
    credits: Math.max(0, Math.min(9999, Math.round(p.credits))),
    shield: 0,
    poison: Math.max(0, Math.min(50, Math.round(p.poison))),
    wins: Math.max(0, Math.min(15, Math.round(p.wins))),
    streak: Math.max(0, Math.min(99, Math.round(p.streak))),
    attacks: p.attacks.slice(0, 25).map((a) => ({ code: a.code, level: Math.min(2, a.level) as AttackLevel })),
    activeSkills: safeActive,
    finalKoId: typeof finalKoId === 'string' && finalKoId.length <= 40 ? finalKoId : null,
    charmId: typeof charmId === 'string' && charmId.length <= 40 ? charmId : null,
  };
}

function toClashRollPayload(roll: DiceRollOutcome | null): Record<string, unknown> {
  if (!roll) return {};
  return {
    attackCode: roll.attackCode.slice(0, 10),
    attackName: roll.attackName.slice(0, 60),
    level: Math.min(2, Math.max(1, roll.level)),
    baseDice: roll.baseDice.slice(0, 10),
    bonusDice: roll.bonusDice.slice(0, 10),
    critSpinRoll: typeof roll.critSpinRoll === 'number' ? roll.critSpinRoll : null,
    critHit: Boolean(roll.critHit),
    flatBonus: Math.max(0, Math.min(50, Math.round(roll.flatBonus))),
    rawDamage: Math.max(0, Math.min(500, Math.round(roll.rawDamage))),
    healed: Math.max(0, Math.min(250, Math.round(roll.healed))),
    creditsGained: Math.max(0, Math.min(50, Math.round(roll.creditsGained))),
    breakdown: roll.breakdown.slice(0, 240),
  };
}

function fromClashRollPayload(
  seat: SeatId,
  raw?: Record<string, unknown> | null,
): DiceRollOutcome | null {
  if (!raw || typeof raw.attackCode !== 'string' || !raw.attackCode) return null;
  const rawDamage = Number(raw.rawDamage ?? 0);
  return {
    actorSeat: seat,
    attackCode: String(raw.attackCode),
    attackName: String(raw.attackName ?? ''),
    level: Math.min(2, Math.max(1, Number(raw.level) || 1)) as AttackLevel,
    dieSides: 6,
    baseDice: Array.isArray(raw.baseDice) ? (raw.baseDice as number[]) : [],
    bonusDice: Array.isArray(raw.bonusDice) ? (raw.bonusDice as number[]) : [],
    critSpinRoll: typeof raw.critSpinRoll === 'number' ? raw.critSpinRoll : null,
    critHit: Boolean(raw.critHit),
    rerolledDice: [],
    pairDoubled: false,
    flatBonus: Number(raw.flatBonus ?? 0),
    rawDamage,
    totalDamage: rawDamage,
    healed: Number(raw.healed ?? 0),
    poisonApplied: 0,
    creditsGained: Number(raw.creditsGained ?? 0),
    breakdown: String(raw.breakdown ?? ''),
  };
}

function toLastClashPayload(clash: ClashOutcome | null): Record<string, unknown> {
  if (!clash) return {};
  return {
    p1Code: clash.p1Roll.attackCode.slice(0, 10),
    p1Name: clash.p1Roll.attackName.slice(0, 60),
    p1Level: clash.p1Roll.level,
    p1BaseDice: clash.p1Roll.baseDice.slice(0, 10),
    p1BonusDice: clash.p1Roll.bonusDice.slice(0, 10),
    p1CritSpinRoll: typeof clash.p1Roll.critSpinRoll === 'number' ? clash.p1Roll.critSpinRoll : null,
    p1CritHit: Boolean(clash.p1Roll.critHit),
    p1RawDamage: Math.max(0, Math.min(500, Math.round(clash.p1Roll.rawDamage))),
    p1Breakdown: clash.p1Roll.breakdown.slice(0, 240),
    p1LeftCode: clash.p1Hands.leftCode.slice(0, 10),
    p1RightCode: clash.p1Hands.rightCode.slice(0, 10),
    p1DiceValue: Math.max(0, Math.min(500, Math.round(clash.p1Hands.diceValue))),
    p1Healed: Math.max(0, Math.min(250, Math.round(clash.p1Hands.healedAmount))),
    p1ShieldGained: 0,
    p1MitigationPct: 0,
    p1HpLost: Math.max(0, Math.min(250, Math.round(clash.p1Hands.hpLost))),
    p1ShieldBlocked: Math.max(0, Math.min(250, Math.round(clash.p1Hands.shieldBlockedAmount ?? 0))),
    p2Code: clash.p2Roll.attackCode.slice(0, 10),
    p2Name: clash.p2Roll.attackName.slice(0, 60),
    p2Level: clash.p2Roll.level,
    p2BaseDice: clash.p2Roll.baseDice.slice(0, 10),
    p2BonusDice: clash.p2Roll.bonusDice.slice(0, 10),
    p2CritSpinRoll: typeof clash.p2Roll.critSpinRoll === 'number' ? clash.p2Roll.critSpinRoll : null,
    p2CritHit: Boolean(clash.p2Roll.critHit),
    p2RawDamage: Math.max(0, Math.min(500, Math.round(clash.p2Roll.rawDamage))),
    p2Breakdown: clash.p2Roll.breakdown.slice(0, 240),
    p2LeftCode: clash.p2Hands.leftCode.slice(0, 10),
    p2RightCode: clash.p2Hands.rightCode.slice(0, 10),
    p2DiceValue: Math.max(0, Math.min(500, Math.round(clash.p2Hands.diceValue))),
    p2Healed: Math.max(0, Math.min(250, Math.round(clash.p2Hands.healedAmount))),
    p2ShieldGained: 0,
    p2MitigationPct: 0,
    p2HpLost: Math.max(0, Math.min(250, Math.round(clash.p2Hands.hpLost))),
    p2ShieldBlocked: Math.max(0, Math.min(250, Math.round(clash.p2Hands.shieldBlockedAmount ?? 0))),
    difference: Math.max(0, Math.min(500, Math.round(clash.difference))),
    winnerSeat: clash.winnerSeat,
    isSwordTie: Boolean(clash.isSwordTie),
    shieldOutcome: clash.shieldOutcome ?? 'none',
    shieldDefenderSeat: clash.shieldDefenderSeat ?? 'none',
    damageDealt: Math.max(0, Math.min(500, Math.round(clash.damageDealt))),
    shieldBlocked: Math.max(0, Math.min(500, Math.round(clash.damageBlocked ?? 0))),
    counterDamageDealt: Math.max(0, Math.min(500, Math.round(clash.counterDamageDealt ?? 0))),
    finalKoId: typeof clash.finalKoId === 'string' && clash.finalKoId.length <= 40 ? clash.finalKoId : null,
    summary: clash.summary.slice(0, 300),
  };
}

function reconstructHandSnapshot(
  leftCode: string,
  rightCode: string,
  diceValue: number,
  healedAmount: number,
  shieldBlockedAmount: number,
  hpLost: number,
): HandClashSnapshot {
  const kind = getAttackSpec(leftCode).handKind;
  const leftKind: HandItemKind = kind === 'heal' ? 'heal' : kind === 'shield' ? 'shield' : 'sword';
  const rightKind: HandItemKind = kind === 'sword' ? 'sword' : 'shield';
  return {
    leftCode,
    rightCode,
    leftKind,
    rightKind,
    swordCount: kind === 'sword' ? 1 : 0,
    shieldCount: kind === 'shield' || kind === 'heal' ? 1 : 0,
    healCount: kind === 'heal' ? 1 : 0,
    stanceLabel: getHandStanceLabel(leftKind, rightKind),
    diceValue,
    healedAmount,
    shieldBlockedAmount,
    damageTakenTotal: hpLost,
    hpLost,
  };
}

export function roomToGameState(room: OnlineRoomData, previous?: GameState | null): GameState {
  const p1: PlayerState = {
    id: 'p1',
    name: room.hostName || 'Player 1',
    hp: room.p1State.hp,
    maxHp: room.p1State.maxHp,
    credits: room.p1State.credits,
    poison: room.p1State.poison,
    wins: room.p1State.wins,
    streak: room.p1State.streak ?? 0,
    attacks: room.p1State.attacks,
    activeSkills:
      Array.isArray(room.p1State.activeSkills) && room.p1State.activeSkills.length > 0
        ? room.p1State.activeSkills.slice(0, 3)
        : ['0.0'],
  };
  const p2: PlayerState = {
    id: 'p2',
    name: room.guestName || 'Waiting for P2...',
    hp: room.p2State.hp,
    maxHp: room.p2State.maxHp,
    credits: room.p2State.credits,
    poison: room.p2State.poison,
    wins: room.p2State.wins,
    streak: room.p2State.streak ?? 0,
    attacks: room.p2State.attacks,
    activeSkills:
      Array.isArray(room.p2State.activeSkills) && room.p2State.activeSkills.length > 0
        ? room.p2State.activeSkills.slice(0, 3)
        : ['0.0'],
  };

  let lastClash: ClashOutcome | null = null;
  if (room.lastClash && typeof room.lastClash.p1Code === 'string') {
    const lc = room.lastClash;
    const p1Left = String(lc.p1LeftCode ?? lc.p1Code ?? '0.0');
    const p1Right = String(lc.p1RightCode ?? lc.p1Code ?? '0.0');
    const p2Left = String(lc.p2LeftCode ?? lc.p2Code ?? '0.0');
    const p2Right = String(lc.p2RightCode ?? lc.p2Code ?? '0.0');

    lastClash = {
      p1Roll: {
        actorSeat: 'p1',
        attackCode: String(lc.p1Code),
        attackName: String(lc.p1Name ?? ''),
        level: Math.min(2, Math.max(1, Number(lc.p1Level) || 1)) as AttackLevel,
        dieSides: 6,
        baseDice: Array.isArray(lc.p1BaseDice) ? (lc.p1BaseDice as number[]) : [],
        bonusDice: Array.isArray(lc.p1BonusDice) ? (lc.p1BonusDice as number[]) : [],
        critSpinRoll: typeof lc.p1CritSpinRoll === 'number' ? lc.p1CritSpinRoll : null,
        critHit: Boolean(lc.p1CritHit),
        rerolledDice: [],
        pairDoubled: false,
        flatBonus: 0,
        rawDamage: Number(lc.p1RawDamage ?? 0),
        totalDamage: Number(lc.p1RawDamage ?? 0),
        healed: Number(lc.p1Healed ?? 0),
        poisonApplied: 0,
        creditsGained: 0,
        breakdown: String(lc.p1Breakdown ?? ''),
      },
      p2Roll: {
        actorSeat: 'p2',
        attackCode: String(lc.p2Code ?? '0.0'),
        attackName: String(lc.p2Name ?? ''),
        level: Math.min(2, Math.max(1, Number(lc.p2Level) || 1)) as AttackLevel,
        dieSides: 6,
        baseDice: Array.isArray(lc.p2BaseDice) ? (lc.p2BaseDice as number[]) : [],
        bonusDice: Array.isArray(lc.p2BonusDice) ? (lc.p2BonusDice as number[]) : [],
        critSpinRoll: typeof lc.p2CritSpinRoll === 'number' ? lc.p2CritSpinRoll : null,
        critHit: Boolean(lc.p2CritHit),
        rerolledDice: [],
        pairDoubled: false,
        flatBonus: 0,
        rawDamage: Number(lc.p2RawDamage ?? 0),
        totalDamage: Number(lc.p2RawDamage ?? 0),
        healed: Number(lc.p2Healed ?? 0),
        poisonApplied: 0,
        creditsGained: 0,
        breakdown: String(lc.p2Breakdown ?? ''),
      },
      p1Hands: reconstructHandSnapshot(
        p1Left,
        p1Right,
        Number(lc.p1DiceValue ?? lc.p1RawDamage ?? 0),
        Number(lc.p1Healed ?? 0),
        Number(lc.p1ShieldBlocked ?? 0),
        Number(lc.p1HpLost ?? 0),
      ),
      p2Hands: reconstructHandSnapshot(
        p2Left,
        p2Right,
        Number(lc.p2DiceValue ?? lc.p2RawDamage ?? 0),
        Number(lc.p2Healed ?? 0),
        Number(lc.p2ShieldBlocked ?? 0),
        Number(lc.p2HpLost ?? 0),
      ),
      difference: Number(lc.difference ?? 0),
      winnerSeat: (lc.winnerSeat as SeatId | 'tie') ?? 'tie',
      isSwordTie: Boolean(lc.isSwordTie),
      shieldOutcome: (lc.shieldOutcome as 'none' | 'blocked' | 'penetrated') ?? 'none',
      shieldDefenderSeat:
        lc.shieldDefenderSeat === 'p1' || lc.shieldDefenderSeat === 'p2'
          ? lc.shieldDefenderSeat
          : null,
      damageDealt: Number(lc.damageDealt ?? 0),
      damageBlocked: Number(lc.shieldBlocked ?? 0),
      counterDamageDealt: Number(lc.counterDamageDealt ?? 0),
      finalKoId: typeof lc.finalKoId === 'string' ? lc.finalKoId : null,
      streakBonusApplied: 0,
      modifierBonusApplied: 0,
      summary: String(lc.summary ?? ''),
    };
  }

  const sameShopSession =
    previous &&
    previous.roundNumber === room.roundNumber &&
    previous.turnSeat === room.turnSeat &&
    (room.phase === 'shop_roll' || room.phase === 'shop_buy');

  const p1Hands = sanitizeHandLoadout(p1.activeSkills, room.selectedHands?.p1);
  const p2Hands = sanitizeHandLoadout(p2.activeSkills, room.selectedHands?.p2);

  const roundWinner: SeatId | null =
    room.phase === 'round_over' || room.phase === 'match_over'
      ? room.winnerSeat === 'none'
        ? room.p1State.hp <= 0
          ? 'p2'
          : 'p1'
        : room.winnerSeat
      : null;

  const prevSeatStats = previous?.seatStats ?? {
    p1: createFreshSeatTelemetry(),
    p2: createFreshSeatTelemetry(),
  };

  let nextStats = previous?.stats ?? {
    totalClashes: 0,
    tiesCount: 0,
    biggestRoll: 0,
    highestStreak: 0,
  };
  let nextSeatStats = prevSeatStats;

  const isNewClashSnapshot =
    lastClash !== null &&
    (room.phase === 'clash_result' || room.phase === 'round_over' || room.phase === 'match_over') &&
    (previous?.lastClash?.summary !== lastClash.summary ||
      previous?.roundNumber !== room.roundNumber ||
      previous?.turnNumber !== room.turnNumber);

  if (isNewClashSnapshot && lastClash) {
    nextStats = {
      totalClashes: nextStats.totalClashes + 1,
      tiesCount: nextStats.tiesCount + (lastClash.winnerSeat === 'tie' ? 1 : 0),
      biggestRoll: Math.max(nextStats.biggestRoll, lastClash.p1Roll.rawDamage, lastClash.p2Roll.rawDamage),
      highestStreak: Math.max(nextStats.highestStreak, p1.streak, p2.streak),
    };
    const isKoPhase = room.phase === 'round_over' || room.phase === 'match_over';
    nextSeatStats = {
      p1: {
        ...prevSeatStats.p1,
        kills: prevSeatStats.p1.kills + (isKoPhase && roundWinner === 'p1' ? 1 : 0),
        deaths: prevSeatStats.p1.deaths + (isKoPhase && roundWinner === 'p2' ? 1 : 0),
        clashesWon: prevSeatStats.p1.clashesWon + (lastClash.winnerSeat === 'p1' ? 1 : 0),
        clashesParried: prevSeatStats.p1.clashesParried + (lastClash.winnerSeat === 'tie' ? 1 : 0),
        damageDealt: prevSeatStats.p1.damageDealt + lastClash.p2Hands.hpLost,
        damageBlocked: prevSeatStats.p1.damageBlocked + (lastClash.p1Hands.shieldBlockedAmount ?? 0),
        healed: prevSeatStats.p1.healed + lastClash.p1Hands.healedAmount,
        biggestRoll: Math.max(prevSeatStats.p1.biggestRoll, lastClash.p1Roll.rawDamage),
        coinTossWon: room.coinToss?.winnerSeat === 'p1' || prevSeatStats.p1.coinTossWon,
        skillCounts: {
          ...prevSeatStats.p1.skillCounts,
          [lastClash.p1Roll.attackCode]: (prevSeatStats.p1.skillCounts[lastClash.p1Roll.attackCode] ?? 0) + 1,
        },
      },
      p2: {
        ...prevSeatStats.p2,
        kills: prevSeatStats.p2.kills + (isKoPhase && roundWinner === 'p2' ? 1 : 0),
        deaths: prevSeatStats.p2.deaths + (isKoPhase && roundWinner === 'p1' ? 1 : 0),
        clashesWon: prevSeatStats.p2.clashesWon + (lastClash.winnerSeat === 'p2' ? 1 : 0),
        clashesParried: prevSeatStats.p2.clashesParried + (lastClash.winnerSeat === 'tie' ? 1 : 0),
        damageDealt: prevSeatStats.p2.damageDealt + lastClash.p1Hands.hpLost,
        damageBlocked: prevSeatStats.p2.damageBlocked + (lastClash.p2Hands.shieldBlockedAmount ?? 0),
        healed: prevSeatStats.p2.healed + lastClash.p2Hands.healedAmount,
        biggestRoll: Math.max(prevSeatStats.p2.biggestRoll, lastClash.p2Roll.rawDamage),
        coinTossWon: room.coinToss?.winnerSeat === 'p2' || prevSeatStats.p2.coinTossWon,
        skillCounts: {
          ...prevSeatStats.p2.skillCounts,
          [lastClash.p2Roll.attackCode]: (prevSeatStats.p2.skillCounts[lastClash.p2Roll.attackCode] ?? 0) + 1,
        },
      },
    };
  }

  return {
    mode: 'online',
    aiDifficulty: 'tactician',
    config: room.config,
    roundNumber: room.roundNumber,
    turnNumber: room.turnNumber,
    turnSeat: room.turnSeat,
    phase: room.phase,
    coinToss: fromCoinTossPayload(room.coinToss),
    roundModifier: room.roundModifier ?? 'standard',
    players: { p1, p2 },
    shopCompleted: room.shopCompleted ?? { p1: false, p2: false },
    shopSpins: room.shopSpins ?? [],
    shopOffers: room.shopOffers ?? [],
    purchasedOffersThisTurn: sameShopSession ? previous.purchasedOffersThisTurn : [],
    selectedAttacks: room.selectedAttacks ?? { p1: p1Hands.left, p2: p2Hands.left },
    selectedHands: { p1: p1Hands, p2: p2Hands },
    readyForClash: room.readyForClash ?? { p1: false, p2: false },
    clashRollSeat: room.clashRollSeat ?? 'p1',
    clashRolls: {
      p1: fromClashRollPayload('p1', room.clashRolls?.p1) ?? lastClash?.p1Roll ?? null,
      p2: fromClashRollPayload('p2', room.clashRolls?.p2) ?? lastClash?.p2Roll ?? null,
    },
    lastClash,
    lastActionSummary: room.lastActionSummary,
    roundWinner,
    matchWinner: room.winnerSeat === 'none' ? null : room.winnerSeat,
    stats: nextStats,
    seatStats: nextSeatStats,
    activeCharms: {
      p1: room.p1State?.charmId ?? previous?.activeCharms?.p1 ?? null,
      p2: room.p2State?.charmId ?? previous?.activeCharms?.p2 ?? null,
    },
    activeFinalKos: {
      p1: room.p1State?.finalKoId ?? previous?.activeFinalKos?.p1 ?? null,
      p2: room.p2State?.finalKoId ?? previous?.activeFinalKos?.p2 ?? null,
    },
    log: previous?.log ?? [],
  };
}

export function buildNewRoomPayload(
  code: string,
  hostUid: string,
  displayName: string,
  rawConfig: Partial<MatchConfig>,
  hostFinalKoId: string | null = null,
  hostCharmId: string | null = null,
): OnlineRoomData {
  const config = sanitizeMatchConfig(rawConfig);
  const hostName = displayName.trim().slice(0, 40) || 'Player 1';
  const initial = createInitialMatch(config, 'online', hostName, '', 'tactician', hostCharmId, null, hostFinalKoId);

  return {
    code,
    hostUid,
    hostName,
    guestUid: '',
    guestName: '',
    status: 'waiting',
    winnerSeat: 'none',
    turnSeat: initial.turnSeat,
    phase: initial.phase,
    coinToss: toCoinTossPayload(initial.coinToss),
    roundModifier: initial.roundModifier,
    roundNumber: initial.roundNumber,
    turnNumber: initial.turnNumber,
    config: initial.config,
    p1State: toPlayerPayload(initial.players.p1, hostFinalKoId, hostCharmId),
    p2State: toPlayerPayload(initial.players.p2, null, null),
    shopCompleted: { p1: false, p2: false },
    shopSpins: [],
    shopOffers: [],
    selectedAttacks: { p1: '0.0', p2: '0.0' },
    selectedHands: initial.selectedHands,
    readyForClash: { p1: false, p2: false },
    clashRollSeat: 'p1',
    clashRolls: { p1: {}, p2: {} },
    lastActionSummary: `Room ${code} created. Share the code for Player 2 to join!`,
    lastClash: {},
  };
}

function resolveRoomParticipant(displayName?: string): { uid: string; displayName: string } {
  const actor = getActiveActorIdentity(auth.currentUser);
  if (actor) {
    return {
      uid: actor.uid,
      displayName: (displayName || actor.displayName).trim().slice(0, 40) || actor.displayName,
    };
  }
  const fallbackKey = 'apex_dice_ephemeral_room_uid_v1';
  let uid = '';
  try {
    uid = window.localStorage.getItem(fallbackKey) ?? '';
  } catch {
    uid = '';
  }
  if (!/^[a-zA-Z0-9_\-]{6,64}$/.test(uid)) {
    uid = `player_${Math.random().toString(36).slice(2, 10)}`;
    try {
      window.localStorage.setItem(fallbackKey, uid);
    } catch {
      // Ignore storage errors
    }
  }
  return {
    uid,
    displayName: (displayName ?? '').trim().slice(0, 40) || 'Guest Duelist',
  };
}

export async function createOnlineRoom(
  rawConfig: Partial<MatchConfig>,
  displayName: string,
  hostFinalKoId: string | null = null,
  hostCharmId: string | null = null,
): Promise<{ code: string; seat: SeatId }> {
  const user = auth.currentUser;
  if (user) {
    await user.getIdToken(true).catch(() => null);
  }
  const actor = resolveRoomParticipant(displayName);

  let code = generateRoomCode();
  for (let attempt = 0; attempt < 5; attempt++) {
    const existingSnap = await getDoc(doc(db, 'rooms', code)).catch(() => null);
    if (!existingSnap || !existingSnap.exists()) break;
    code = generateRoomCode();
  }

  const payload = buildNewRoomPayload(
    code,
    actor.uid,
    actor.displayName,
    rawConfig,
    hostFinalKoId,
    hostCharmId,
  );
  const path = `rooms/${code}`;
  const roomRef = doc(db, 'rooms', code);
  try {
    await setDoc(roomRef, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { code, seat: 'p1' };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinOnlineRoom(
  rawCode: string,
  displayName: string,
  guestFinalKoId: string | null = null,
  guestCharmId: string | null = null,
): Promise<{ code: string; seat: SeatId }> {
  const user = auth.currentUser;
  if (user) {
    await user.getIdToken(true).catch(() => null);
  }
  const actor = resolveRoomParticipant(displayName);

  const code = normalizeRoomCode(rawCode);
  if (!isValidRoomCode(code)) {
    throw new Error('Room code must be 6 letters or numbers (for example: K7M9XP).');
  }

  const path = `rooms/${code}`;
  const roomRef = doc(db, 'rooms', code);

  let snap;
  try {
    snap = await getDoc(roomRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    throw new Error(`Room "${code}" was not found. Double-check the code with the host.`);
  }

  const data = snap.data() as OnlineRoomData;

  if (data.hostUid === actor.uid) return { code, seat: 'p1' };
  if (data.guestUid === actor.uid) return { code, seat: 'p2' };
  if (data.status !== 'waiting' || data.guestUid !== '') {
    throw new Error(`Room "${code}" is already full or finished.`);
  }

  const guestName = actor.displayName.trim().slice(0, 40) || 'Player 2';
  const nextP2State: OnlineRoomPlayerPayload = {
    ...data.p2State,
    finalKoId: typeof guestFinalKoId === 'string' && guestFinalKoId.length <= 40 ? guestFinalKoId : null,
    charmId: typeof guestCharmId === 'string' && guestCharmId.length <= 40 ? guestCharmId : null,
  };
  try {
    await updateDoc(roomRef, {
      guestUid: actor.uid,
      guestName,
      status: 'playing',
      p2State: nextP2State,
      updatedAt: serverTimestamp(),
    });
    return { code, seat: 'p2' };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToRoom(
  code: string,
  onUpdate: (room: OnlineRoomData) => void,
  onMissing: () => void,
  onError: (err: Error) => void,
): () => void {
  const path = `rooms/${code}`;
  return onSnapshot(
    doc(db, 'rooms', code),
    (snap) => {
      if (!snap.exists()) {
        onMissing();
        return;
      }
      onUpdate(snap.data() as OnlineRoomData);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function commitOnlineLockReady(
  code: string,
  seat: SeatId,
  chosenCode: string,
  seatFinalKoId: string | null = null,
): Promise<void> {
  const path = `rooms/${code}`;
  const roomRef = doc(db, 'rooms', code);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const room = snap.data() as OnlineRoomData;
      if (room.status !== 'playing' || room.phase !== 'attack_select') return;

      const player = seat === 'p1' ? room.p1State : room.p2State;
      const active =
        Array.isArray(player.activeSkills) && player.activeSkills.length > 0
          ? player.activeSkills
          : ['0.0'];
      const validCode = active.includes(chosenCode) ? chosenCode : active[0] ?? '0.0';

      const nextSelected = {
        ...(room.selectedAttacks ?? { p1: '0.0', p2: '0.0' }),
        [seat]: validCode,
      };
      const prevHands = room.selectedHands ?? {
        p1: { left: '0.0', right: '0.0' },
        p2: { left: '0.0', right: '0.0' },
      };
      const nextHands = {
        ...prevHands,
        [seat]: { left: validCode, right: validCode },
      };
      const nextReady = {
        ...(room.readyForClash ?? { p1: false, p2: false }),
        [seat]: true,
      };
      const seatStateKey = seat === 'p1' ? 'p1State' : 'p2State';
      const syncedSeatState =
        seatFinalKoId && player.finalKoId !== seatFinalKoId
          ? { ...player, finalKoId: seatFinalKoId }
          : player;

      const actorName = seat === 'p1' ? room.hostName : room.guestName || 'Player 2';
      const otherName = seat === 'p1' ? room.guestName || 'Player 2' : room.hostName;

      if (nextReady.p1 && nextReady.p2) {
        tx.update(roomRef, {
          [seatStateKey]: syncedSeatState,
          selectedAttacks: nextSelected,
          selectedHands: nextHands,
          readyForClash: nextReady,
          phase: 'clash_roll',
          turnSeat: 'p1',
          clashRollSeat: 'p1',
          clashRolls: { p1: {}, p2: {} },
          lastClash: {},
          lastActionSummary: `Stickman Arena! ${room.hostName} rolls first, then ${room.guestName || 'Player 2'}.`,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(roomRef, {
          [seatStateKey]: syncedSeatState,
          selectedAttacks: nextSelected,
          selectedHands: nextHands,
          readyForClash: nextReady,
          lastActionSummary: `${actorName} is Ready! Waiting for ${otherName} to choose.`,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushRoomGameState(
  code: string,
  nextState: GameState,
  preserveWaiting = false,
): Promise<void> {
  const path = `rooms/${code}`;
  const isFinished = nextState.phase === 'match_over' && nextState.matchWinner !== null;
  const roomRef = doc(db, 'rooms', code);
  const updates = {
    status: isFinished ? 'finished' : preserveWaiting ? 'waiting' : 'playing',
    winnerSeat: nextState.matchWinner ?? 'none',
    turnSeat: nextState.turnSeat,
    phase: nextState.phase,
    coinToss: toCoinTossPayload(nextState.coinToss),
    roundModifier: nextState.roundModifier,
    roundNumber: Math.max(1, Math.min(99, nextState.roundNumber)),
    turnNumber: Math.max(1, Math.min(999, nextState.turnNumber)),
    p1State: toPlayerPayload(
      nextState.players.p1,
      nextState.activeFinalKos?.p1 ?? null,
      nextState.activeCharms?.p1 ?? null,
    ),
    p2State: toPlayerPayload(
      nextState.players.p2,
      nextState.activeFinalKos?.p2 ?? null,
      nextState.activeCharms?.p2 ?? null,
    ),
    shopCompleted: nextState.shopCompleted,
    shopSpins: nextState.shopSpins.slice(0, 6),
    shopOffers: nextState.shopOffers.slice(0, 3),
    selectedAttacks: nextState.selectedAttacks,
    selectedHands: nextState.selectedHands,
    readyForClash: nextState.readyForClash,
    clashRollSeat: nextState.clashRollSeat ?? 'p1',
    clashRolls: {
      p1: toClashRollPayload(nextState.clashRolls.p1),
      p2: toClashRollPayload(nextState.clashRolls.p2),
    },
    lastActionSummary: nextState.lastActionSummary.slice(0, 300),
    lastClash: toLastClashPayload(nextState.lastClash),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(roomRef, updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function forfeitOnlineRoom(code: string, forfeitingSeat: SeatId): Promise<void> {
  const path = `rooms/${code}`;
  const winnerSeat: SeatId = forfeitingSeat === 'p1' ? 'p2' : 'p1';
  const roomRef = doc(db, 'rooms', code);
  try {
    await updateDoc(roomRef, {
      status: 'finished',
      winnerSeat,
      phase: 'match_over',
      lastActionSummary: `${forfeitingSeat === 'p1' ? 'Player 1' : 'Player 2'} forfeited the online match.`,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelWaitingRoom(code: string): Promise<void> {
  const path = `rooms/${code}`;
  const roomRef = doc(db, 'rooms', code);
  try {
    await deleteDoc(roomRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAllRoomsAdmin(): Promise<OnlineRoomData[]> {
  const path = 'rooms';
  try {
    const q = query(collection(db, 'rooms'), orderBy('updatedAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as OnlineRoomData);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function forceEndRoomAdmin(
  code: string,
  winnerSeat: 'p1' | 'p2' | 'none',
  reason = 'Match closed by Arena Administrator.',
): Promise<void> {
  const path = `rooms/${code}`;
  try {
    await updateDoc(doc(db, 'rooms', code), {
      status: 'finished',
      winnerSeat,
      phase: 'match_over',
      lastActionSummary: reason.slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRoomAdmin(code: string): Promise<void> {
  const path = `rooms/${code}`;
  try {
    await deleteDoc(doc(db, 'rooms', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchActiveRooms(): Promise<OnlineRoomData[]> {
  const path = 'rooms';
  try {
    const q = query(
      collection(db, 'rooms'),
      where('status', 'in', ['waiting', 'playing']),
      orderBy('updatedAt', 'desc'),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as OnlineRoomData);
  } catch (error) {
    try {
      const fallbackQ = query(collection(db, 'rooms'), limit(30));
      const snap = await getDocs(fallbackQ);
      return snap.docs
        .map((d) => d.data() as OnlineRoomData)
        .filter((r) => r.status === 'waiting' || r.status === 'playing');
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, path);
    }
  }
}

