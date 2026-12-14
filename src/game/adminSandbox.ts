import { ATTACK_CATALOG, getAttackSpec, MAX_ACTIVE_SKILLS, STARTER_ATTACK } from './catalog';
import { FINAL_KO_CATALOG, FinalKoId, getCharmSpec, getFinalKoSpec } from './profileStats';
import {
  AttackLevel,
  ClashOutcome,
  DiceRollOutcome,
  GameState,
  RoundModifierId,
  SeatId,
} from './types';

export interface OfflineAdminCheats {
  godModeP1: boolean;
  godModeP2?: boolean;
  oneHitKoP1: boolean;
  oneHitKoP2?: boolean;
  forcedRollP1: number | null; // null = normal random, 1..6 = force every die face
  forcedRollP2: number | null;
}

export const DEFAULT_OFFLINE_ADMIN_CHEATS: OfflineAdminCheats = {
  godModeP1: false,
  godModeP2: false,
  oneHitKoP1: false,
  oneHitKoP2: false,
  forcedRollP1: null,
  forcedRollP2: null,
};

function appendAdminLog(state: GameState, text: string): GameState['log'] {
  const entry = {
    id: `admin_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    round: state.roundNumber,
    turn: state.turnNumber,
    actor: 'system' as const,
    kind: 'system' as const,
    text: `[Admin] ${text}`,
  };
  return [entry, ...state.log].slice(0, 60);
}

/**
 * Builds a deterministic RNG compatible with `rollPlayerClashDice` when a forced die face (1..6) is active.
 */
export function buildForcedDiceRng(forcedFace: number | null): () => number {
  if (forcedFace === null || !Number.isFinite(forcedFace)) {
    return Math.random;
  }
  const clamped = Math.max(1, Math.min(6, Math.round(forcedFace)));
  // Math.floor(rng() * 6) + 1 => returns `clamped` deterministically
  const fixedVal = (clamped - 0.5) / 6;
  return () => fixedVal;
}

/**
 * Grants any skill from the catalog at Lv.1 or Lv.2 and equips it into the seat's active skills.
 * Works across all match modes (AI, Local, Demo, and Online).
 */
export function adminGrantAndEquipSkill(
  state: GameState,
  seat: SeatId,
  code: string,
  level: AttackLevel = 2,
): GameState {
  const spec = code === STARTER_ATTACK.code ? STARTER_ATTACK : getAttackSpec(code);
  if (!spec) return state;

  const player = state.players[seat];
  const existsIdx = player.attacks.findIndex((a) => a.code === spec.code);
  const nextAttacks =
    existsIdx >= 0
      ? player.attacks.map((a, idx) => (idx === existsIdx ? { ...a, level } : a))
      : [...player.attacks, { code: spec.code, level }];

  let nextActive = [...player.activeSkills];
  if (!nextActive.includes(spec.code)) {
    if (nextActive.length >= MAX_ACTIVE_SKILLS) {
      // Replace the oldest non-starter or first slot so the new favorite is immediately active
      const dropIdx = nextActive.findIndex((c) => c === '0.0');
      nextActive.splice(dropIdx >= 0 ? dropIdx : 0, 1);
    }
    nextActive.push(spec.code);
  }

  return {
    ...state,
    players: {
      ...state.players,
      [seat]: {
        ...player,
        attacks: nextAttacks,
        activeSkills: nextActive,
      },
    },
    selectedAttacks: {
      ...state.selectedAttacks,
      [seat]: spec.code,
    },
    selectedHands: {
      ...state.selectedHands,
      [seat]: { left: spec.code, right: spec.code },
    },
    lastActionSummary: `Admin equipped ${spec.name} (Lv.${level}) for ${player.name}.`,
    log: appendAdminLog(state, `Equipped ${spec.code} ${spec.name} Lv.${level} on ${player.name}.`),
  };
}

/**
 * Removes a skill from the seat's active bar (always keeping Basic Toss fallback if empty).
 */
export function adminUnequipSkill(state: GameState, seat: SeatId, code: string): GameState {
  const player = state.players[seat];
  const filtered = player.activeSkills.filter((c) => c !== code);
  const nextActive = filtered.length > 0 ? filtered : ['0.0'];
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
    log: appendAdminLog(state, `Unequipped ${code} from ${player.name}.`),
  };
}

/**
 * Grants all 20 skills at Lv.2 to a seat's owned arsenal so they can swap freely anytime.
 */
export function adminUnlockAllSkills(state: GameState, seat: SeatId): GameState {
  const player = state.players[seat];
  const allOwned = [
    { code: STARTER_ATTACK.code, level: 2 as AttackLevel },
    ...ATTACK_CATALOG.map((spec) => ({ code: spec.code, level: 2 as AttackLevel })),
  ];
  return {
    ...state,
    players: {
      ...state.players,
      [seat]: {
        ...player,
        attacks: allOwned,
      },
    },
    lastActionSummary: `Admin unlocked all ${ATTACK_CATALOG.length} skills (Lv.2) for ${player.name}.`,
    log: appendAdminLog(state, `Unlocked all ${ATTACK_CATALOG.length} Lv.2 skills for ${player.name}.`),
  };
}

export function adminAdjustHp(
  state: GameState,
  seat: SeatId,
  value: number,
  mode: 'set' | 'delta' | 'full',
): GameState {
  const player = state.players[seat];
  let nextMaxHp = player.maxHp;
  let nextHp = player.hp;

  if (mode === 'full') {
    nextHp = player.maxHp;
  } else if (mode === 'set') {
    nextHp = Math.max(1, Math.min(999, Math.round(value)));
    if (nextHp > nextMaxHp) nextMaxHp = nextHp;
  } else {
    nextHp = Math.max(1, Math.min(999, Math.round(player.hp + value)));
    if (nextHp > nextMaxHp) nextMaxHp = nextHp;
  }

  return {
    ...state,
    players: {
      ...state.players,
      [seat]: {
        ...player,
        hp: nextHp,
        maxHp: nextMaxHp,
      },
    },
    lastActionSummary: `Admin set ${player.name} HP to ${nextHp}/${nextMaxHp}.`,
    log: appendAdminLog(state, `Set ${player.name} HP to ${nextHp}/${nextMaxHp}.`),
  };
}

export function adminAdjustCredits(
  state: GameState,
  seat: SeatId,
  amount: number,
  mode: 'add' | 'set' = 'add',
): GameState {
  const player = state.players[seat];
  const nextCredits =
    mode === 'set'
      ? Math.max(0, Math.min(9999, Math.round(amount)))
      : Math.max(0, Math.min(9999, Math.round(player.credits + amount)));

  return {
    ...state,
    players: {
      ...state.players,
      [seat]: {
        ...player,
        credits: nextCredits,
      },
    },
    lastActionSummary: `Admin set ${player.name} Credits to ${nextCredits} CR.`,
    log: appendAdminLog(state, `Set ${player.name} Credits to ${nextCredits} CR.`),
  };
}

export function adminSetWins(state: GameState, seat: SeatId, wins: number): GameState {
  const player = state.players[seat];
  const clamped = Math.max(0, Math.min(state.config.targetWins, Math.round(wins)));
  return {
    ...state,
    players: {
      ...state.players,
      [seat]: {
        ...player,
        wins: clamped,
      },
    },
    lastActionSummary: `Admin set ${player.name} KO Wins to ${clamped}/${state.config.targetWins}.`,
    log: appendAdminLog(state, `Set ${player.name} KO Wins to ${clamped}/${state.config.targetWins}.`),
  };
}

export function adminSetCharm(state: GameState, seat: SeatId, charmId: string | null): GameState {
  const spec = charmId ? getCharmSpec(charmId) : null;
  const nextCharms = {
    p1: state.activeCharms?.p1 ?? null,
    p2: state.activeCharms?.p2 ?? null,
    [seat]: spec ? spec.id : null,
  };
  const label = spec ? spec.name : 'None';
  return {
    ...state,
    activeCharms: nextCharms,
    lastActionSummary: `Admin equipped Charm "${label}" on ${state.players[seat].name}.`,
    log: appendAdminLog(state, `Equipped Charm "${label}" on ${state.players[seat].name}.`),
  };
}

export function adminSetFinalKo(state: GameState, seat: SeatId, koId: FinalKoId | null): GameState {
  const spec = koId ? getFinalKoSpec(koId) : null;
  const nextKos = {
    p1: state.activeFinalKos?.p1 ?? null,
    p2: state.activeFinalKos?.p2 ?? null,
    [seat]: spec ? spec.id : null,
  };
  const label = spec ? spec.name : 'Auto';
  return {
    ...state,
    activeFinalKos: nextKos,
    lastActionSummary: `Admin equipped Final KO "${label}" on ${state.players[seat].name}.`,
    log: appendAdminLog(state, `Equipped Final KO "${label}" on ${state.players[seat].name}.`),
  };
}

export function adminSetRoundModifier(state: GameState, modifier: RoundModifierId): GameState {
  return {
    ...state,
    roundModifier: modifier,
    lastActionSummary: `Admin switched Round Modifier to ${modifier.replace('_', ' ')}.`,
    log: appendAdminLog(state, `Switched Round Modifier to ${modifier}.`),
  };
}

export function adminSkipToPhase(
  state: GameState,
  target: 'shop' | 'battle',
): GameState {
  if (target === 'shop') {
    return {
      ...state,
      phase: 'shop_roll',
      turnSeat: 'p1',
      shopCompleted: { p1: false, p2: false },
      shopSpins: [],
      shopOffers: [],
      purchasedOffersThisTurn: [],
      readyForClash: { p1: false, p2: false },
      clashRolls: { p1: null, p2: null },
      lastActionSummary: 'Admin jumped straight into the Shop phase.',
      log: appendAdminLog(state, 'Jumped to Shop phase.'),
    };
  }
  return {
    ...state,
    phase: 'attack_select',
    turnSeat: 'p1',
    shopCompleted: { p1: true, p2: true },
    readyForClash: { p1: false, p2: false },
    clashRolls: { p1: null, p2: null },
    lastActionSummary: 'Admin jumped straight into Battle Select.',
    log: appendAdminLog(state, 'Jumped directly to Battle Select.'),
  };
}

/**
 * Applies Admin combat cheats (God Mode for P1, One-Hit KO for P1) right after a clash resolves.
 */
export function applyOfflineAdminCombatCheats(
  prevState: GameState,
  nextState: GameState,
  cheats: OfflineAdminCheats,
): GameState {
  if (!nextState.lastClash) return nextState;

  let patched = nextState;

  // God Mode: protected seat never takes HP loss or dies
  for (const seat of ['p1', 'p2'] as const) {
    const isGod = seat === 'p1' ? cheats.godModeP1 : Boolean(cheats.godModeP2);
    const other: SeatId = seat === 'p1' ? 'p2' : 'p1';
    if (isGod && patched.lastClash && patched.players[seat].hp < prevState.players[seat].hp) {
      const restoredHp = Math.max(1, prevState.players[seat].hp);
      const wasKo = patched.players[seat].hp <= 0;
      const currentClash = patched.lastClash;
      const handKey = seat === 'p1' ? 'p1Hands' : 'p2Hands';
      patched = {
        ...patched,
        players: {
          ...patched.players,
          [seat]: { ...patched.players[seat], hp: restoredHp },
          [other]: wasKo
            ? { ...patched.players[other], wins: Math.max(0, patched.players[other].wins - 1) }
            : patched.players[other],
        },
        phase: wasKo ? 'clash_result' : patched.phase,
        roundWinner: wasKo ? null : patched.roundWinner,
        matchWinner: wasKo ? null : patched.matchWinner,
        lastClash: {
          ...currentClash,
          [handKey]: {
            ...currentClash[handKey],
            damageTakenTotal: 0,
            hpLost: 0,
          },
          summary: `${currentClash.summary} [God Mode protected ${patched.players[seat].name}]`,
        },
      };
    }
  }

  // One-Hit KO: winning clash immediately drops opponent to 0 HP!
  for (const seat of ['p1', 'p2'] as const) {
    const isOhko = seat === 'p1' ? cheats.oneHitKoP1 : Boolean(cheats.oneHitKoP2);
    const other: SeatId = seat === 'p1' ? 'p2' : 'p1';
    const otherHandKey = other === 'p1' ? 'p1Hands' : 'p2Hands';
    if (
      isOhko &&
      patched.lastClash &&
      patched.lastClash.winnerSeat === seat &&
      patched.players[other].hp > 0
    ) {
      const nextWins = Math.min(patched.config.targetWins, prevState.players[seat].wins + 1);
      const isMatchWon = nextWins >= patched.config.targetWins;
      patched = {
        ...patched,
        phase: isMatchWon ? 'match_over' : 'round_over',
        roundWinner: seat,
        matchWinner: isMatchWon ? seat : null,
        players: {
          ...patched.players,
          [seat]: { ...patched.players[seat], wins: nextWins },
          [other]: { ...patched.players[other], hp: 0 },
        },
        lastClash: {
          ...patched.lastClash,
          damageDealt: Math.max(patched.lastClash.damageDealt, prevState.players[other].hp),
          [otherHandKey]: {
            ...patched.lastClash[otherHandKey],
            hpLost: prevState.players[other].hp,
            damageTakenTotal: prevState.players[other].hp,
          },
          summary: `ADMIN ONE-HIT KO! ${patched.players[seat].name} obliterated ${patched.players[other].name}!`,
        },
      };
    }
  }

  return patched;
}

/**
 * Builds an instant match-winning state & ClashOutcome so an Admin can trigger ANY Final KO finisher
 * immediately inside any match from either side (Left->Right or Right->Left).
 */
export function adminBuildInstantFinisherState(
  state: GameState,
  killerSeat: SeatId,
  koId: FinalKoId,
): { nextState: GameState; clash: ClashOutcome } | null {
  const spec = getFinalKoSpec(koId) ?? FINAL_KO_CATALOG[0];
  const victimSeat: SeatId = killerSeat === 'p1' ? 'p2' : 'p1';
  const killer = state.players[killerSeat];
  const victim = state.players[victimSeat];

  const killerCode = state.selectedAttacks[killerSeat] || killer.activeSkills[0] || '0.0';
  const victimCode = state.selectedAttacks[victimSeat] || victim.activeSkills[0] || '0.0';
  const killerSpec = getAttackSpec(killerCode) ?? STARTER_ATTACK;
  const victimSpec = getAttackSpec(victimCode) ?? STARTER_ATTACK;

  const winRoll: DiceRollOutcome = {
    actorSeat: killerSeat,
    attackCode: killerSpec.code,
    attackName: killerSpec.name,
    level: 2,
    dieSides: 6,
    baseDice: [6],
    bonusDice: [],
    rerolledDice: [],
    pairDoubled: false,
    flatBonus: 3,
    rawDamage: 9,
    totalDamage: Math.max(9, victim.hp),
    healed: 0,
    poisonApplied: 0,
    creditsGained: 0,
    breakdown: '6 + 3 = 9 (ADMIN KO)',
  };

  const loseRoll: DiceRollOutcome = {
    actorSeat: victimSeat,
    attackCode: victimSpec.code,
    attackName: victimSpec.name,
    level: 1,
    dieSides: 6,
    baseDice: [1],
    bonusDice: [],
    rerolledDice: [],
    pairDoubled: false,
    flatBonus: 0,
    rawDamage: 1,
    totalDamage: 1,
    healed: 0,
    poisonApplied: 0,
    creditsGained: 0,
    breakdown: '1',
  };

  const p1Roll = killerSeat === 'p1' ? winRoll : loseRoll;
  const p2Roll = killerSeat === 'p2' ? winRoll : loseRoll;

  const clash: ClashOutcome = {
    p1Roll,
    p2Roll,
    p1Hands: {
      leftCode: p1Roll.attackCode,
      rightCode: p1Roll.attackCode,
      leftKind: 'sword',
      rightKind: 'sword',
      swordCount: 2,
      healCount: 0,
      stanceLabel: p1Roll.attackName,
      diceValue: p1Roll.rawDamage,
      healedAmount: 0,
      damageTakenTotal: victimSeat === 'p1' ? victim.hp : 0,
      hpLost: victimSeat === 'p1' ? victim.hp : 0,
    },
    p2Hands: {
      leftCode: p2Roll.attackCode,
      rightCode: p2Roll.attackCode,
      leftKind: 'sword',
      rightKind: 'sword',
      swordCount: 2,
      healCount: 0,
      stanceLabel: p2Roll.attackName,
      diceValue: p2Roll.rawDamage,
      healedAmount: 0,
      damageTakenTotal: victimSeat === 'p2' ? victim.hp : 0,
      hpLost: victimSeat === 'p2' ? victim.hp : 0,
    },
    difference: 8,
    winnerSeat: killerSeat,
    isSwordTie: false,
    shieldOutcome: 'none',
    shieldDefenderSeat: null,
    damageDealt: Math.max(9, victim.hp),
    finalKoId: spec.id,
    streakBonusApplied: 0,
    modifierBonusApplied: 0,
    summary: `ADMIN FINAL KO: ${killer.name} unleashes ${spec.name}!`,
  };

  const nextState: GameState = {
    ...state,
    phase: 'match_over',
    roundWinner: killerSeat,
    matchWinner: killerSeat,
    clashRolls: { p1: p1Roll, p2: p2Roll },
    lastClash: clash,
    activeFinalKos: {
      p1: state.activeFinalKos?.p1 ?? null,
      p2: state.activeFinalKos?.p2 ?? null,
      [killerSeat]: spec.id,
    },
    players: {
      ...state.players,
      [killerSeat]: {
        ...killer,
        hp: Math.max(1, killer.hp),
        wins: state.config.targetWins,
      },
      [victimSeat]: {
        ...victim,
        hp: 0,
      },
    },
    lastActionSummary: clash.summary,
    log: appendAdminLog(state, `Triggered Final KO "${spec.name}" (${killer.name} -> ${victim.name}).`),
  };

  return { nextState, clash };
}
