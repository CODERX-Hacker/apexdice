export type SeatId = 'p1' | 'p2';

export type GameMode = 'ai' | 'local' | 'demo' | 'online';

export type AiDifficulty = 'apprentice' | 'tactician' | 'grandmaster';

export type ScreenMode = 'title' | 'playing' | 'paused' | 'gameover';

export type CoinSide = 'heads' | 'tails';

export type TossReward = 'shop_first_credit' | 'counter_shop_credits';

export interface CoinTossState {
  callerSeat: SeatId;
  call: CoinSide | null;
  result: CoinSide | null;
  winnerSeat: SeatId | null;
  reward: TossReward | null;
}

export type TurnPhase =
  | 'coin_toss'
  | 'shop_roll'
  | 'shop_buy'
  | 'attack_select'
  | 'clash_roll'
  | 'clash_result'
  | 'round_over'
  | 'match_over';

export type AttackRole = 'Strike' | 'Burst' | 'Block' | 'Heal' | 'Sustain' | 'Combo' | 'Economy';

export type AttackClass = 'Overwhelm' | 'Crit' | 'Counter' | 'Vital' | 'Strike';

export type HandItemKind = 'sword' | 'shield' | 'heal';

export type AttackLevel = 1 | 2;

export interface HandLoadout {
  left: string;
  right: string;
}

export interface TriangularShopRoll {
  spins: number[];
  offers: string[];
}

export type RoundModifierId =
  | 'standard'
  | 'power_surge'
  | 'fortified'
  | 'vampiric'
  | 'golden_clash'
  | 'overcharge';

export interface RoundModifierSpec {
  id: RoundModifierId;
  name: string;
  description: string;
}

export interface AttackLevelSpec {
  level: AttackLevel;
  formulaLabel: string;
  diceCount: number;
  dieSides: 6;
  flatBonus: number;
  respinOnMax?: number;
  respinOnLow?: number;
  respinLowest?: boolean;
  pairBonus?: number;
  healFlat?: number;
  lifestealHalf?: boolean;
  poisonApply?: number;
  creditOnHigh?: { minRoll: number; credits: number };
  effectSummary: string;
}

export interface AttackSpec {
  code: string;
  tier: number;
  variant: number;
  cost: number;
  name: string;
  role: AttackRole;
  attackClass: AttackClass;
  handKind: HandItemKind;
  description: string;
  levels: [AttackLevelSpec, AttackLevelSpec];
}

export interface OwnedAttack {
  code: string;
  level: AttackLevel;
}

export interface PlayerState {
  id: SeatId;
  name: string;
  hp: number;
  maxHp: number;
  credits: number;
  poison: number;
  wins: number;
  streak: number;
  attacks: OwnedAttack[];
  /** Strict max 3 active skills drawn/equipped for this round */
  activeSkills: string[];
}

export interface CombatRulesConfig {
  overwhelmChipDamage: number;
  counterMinDamage: number;
  counterMaxDamage: number;
}

export interface MatchConfig {
  maxHealth: number;
  startingCredits: number;
  creditsPerTurn: number;
  targetWins: number;
  enabledCodes: string[];
  combatRules?: CombatRulesConfig;
  initialModifier?: RoundModifierId;
}

export interface DiceRollOutcome {
  actorSeat: SeatId;
  attackCode: string;
  attackName: string;
  level: AttackLevel;
  dieSides: 6;
  baseDice: number[];
  bonusDice: number[];
  critSpinRoll?: number | null;
  critHit?: boolean;
  rerolledDice: Array<{ from: number; to: number }>;
  pairDoubled: boolean;
  flatBonus: number;
  rawDamage: number;
  totalDamage: number;
  healed: number;
  poisonApplied: number;
  creditsGained: number;
  breakdown: string;
}

export interface HandClashSnapshot {
  leftCode: string;
  rightCode: string;
  leftKind: HandItemKind;
  rightKind: HandItemKind;
  swordCount: number;
  shieldCount?: number;
  healCount: number;
  stanceLabel: string;
  diceValue: number;
  healedAmount: number;
  shieldBlockedAmount?: number;
  damageTakenTotal: number;
  hpLost: number;
}

export interface ClashOutcome {
  p1Roll: DiceRollOutcome;
  p2Roll: DiceRollOutcome;
  p1Hands: HandClashSnapshot;
  p2Hands: HandClashSnapshot;
  difference: number;
  winnerSeat: SeatId | 'tie';
  isSwordTie: boolean;
  shieldOutcome?: 'none' | 'blocked' | 'penetrated';
  shieldDefenderSeat?: SeatId | null;
  damageDealt: number;
  damageBlocked?: number;
  counterDamageDealt?: number;
  classTriggered?: AttackClass | null;
  finalKoId?: string | null;
  streakBonusApplied: number;
  modifierBonusApplied: number;
  summary: string;
}

export interface MatchStats {
  totalClashes: number;
  tiesCount: number;
  biggestRoll: number;
  highestStreak: number;
}

export interface SeatMatchTelemetry {
  kills: number;
  deaths: number;
  clashesWon: number;
  clashesParried: number;
  damageDealt: number;
  damageBlocked: number;
  healed: number;
  biggestRoll: number;
  coinTossWon: boolean;
  skillCounts: Record<string, number>;
}

export interface CombatLogEntry {
  id: string;
  round: number;
  turn: number;
  actor: SeatId | 'system';
  kind: 'shop' | 'attack' | 'system' | 'round';
  text: string;
}

export type BattleLogEntry = CombatLogEntry;

export interface GameState {
  mode: GameMode;
  aiDifficulty: AiDifficulty;
  config: MatchConfig;
  roundNumber: number;
  turnNumber: number;
  turnSeat: SeatId;
  phase: TurnPhase;
  coinToss: CoinTossState;
  roundModifier: RoundModifierId;
  players: Record<SeatId, PlayerState>;
  shopCompleted: Record<SeatId, boolean>;
  shopSpins: number[];
  shopOffers: string[];
  purchasedOffersThisTurn: string[];
  selectedAttacks: Record<SeatId, string>;
  selectedHands: Record<SeatId, HandLoadout>;
  readyForClash: Record<SeatId, boolean>;
  clashRollSeat: SeatId;
  clashRolls: Record<SeatId, DiceRollOutcome | null>;
  lastClash: ClashOutcome | null;
  lastActionSummary: string;
  roundWinner: SeatId | null;
  matchWinner: SeatId | null;
  stats: MatchStats;
  seatStats: Record<SeatId, SeatMatchTelemetry>;
  activeCharms?: Record<SeatId, string | null>;
  activeRoles?: Record<SeatId, string | null>;
  activeFinalKos?: Record<SeatId, string | null>;
  log: CombatLogEntry[];
}

export interface CoachAdvice {
  phaseTitle: string;
  doTip: string;
  dontTip: string;
  highlightCode?: string;
}
