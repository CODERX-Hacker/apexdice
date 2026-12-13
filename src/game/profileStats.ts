import { AiDifficulty, GameMode, SeatMatchTelemetry } from './types';

export type AvatarId =
  | 'crown'
  | 'sword'
  | 'shield'
  | 'flame'
  | 'dice'
  | 'phoenix'
  | 'titan'
  | 'wolf';

export type AccountType = 'google' | 'guest';

export interface AvatarOption {
  id: AvatarId;
  label: string;
  accentHex: string;
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  { id: 'crown', label: 'Apex Crown', accentHex: '#D97706' },
  { id: 'sword', label: 'Crimson Blade', accentHex: '#DC2626' },
  { id: 'shield', label: 'Iron Aegis', accentHex: '#2563EB' },
  { id: 'flame', label: 'Pyre Spark', accentHex: '#EA580C' },
  { id: 'dice', label: 'Ivory Six', accentHex: '#0F172A' },
  { id: 'phoenix', label: 'Solar Crest', accentHex: '#B45309' },
  { id: 'titan', label: 'Emerald Sentinel', accentHex: '#059669' },
  { id: 'wolf', label: 'Shadow Fang', accentHex: '#475569' },
];

export const TITLE_TAGS = [
  'Arena Challenger',
  'Brass Tactician',
  'D6 Duelist',
  'Blade Tactician',
  'Triple Crown',
  'Crimson Striker',
  'Shadow Roller',
  'Grand Tactician',
] as const;

export const ADMIN_EMAIL = 'minecraft132985@gmail.com';

export function isAdminEmail(email?: string | null, emailVerified?: boolean): boolean {
  if (!email || !emailVerified) return false;
  return email.trim().toLowerCase() === ADMIN_EMAIL;
}

export function isFirebaseAdminUser(user?: {
  email?: string | null;
  emailVerified?: boolean;
  isAnonymous?: boolean;
  providerData?: Array<{ providerId?: string | null; email?: string | null }>;
} | null): boolean {
  if (!user || user.isAnonymous) return false;
  if (isAdminEmail(user.email, user.emailVerified)) return true;
  const googleProvider = user.providerData?.find((p) => p.providerId === 'google.com');
  if (googleProvider?.email && googleProvider.email.trim().toLowerCase() === ADMIN_EMAIL) {
    return Boolean(user.emailVerified ?? true);
  }
  return false;
}

export interface PlayerProfile {
  uid: string;
  displayName: string;
  titleTag: string;
  avatarId: AvatarId;
  accountType: AccountType;
  isPublic: boolean;
  rating: number;
  matchesPlayed: number;
  matchesWon: number;
  matchesLost: number;
  kills: number;
  deaths: number;
  clashesPlayed: number;
  clashesWon: number;
  clashesParried: number;
  totalDamageDealt: number;
  totalDamageBlocked: number;
  totalHealed: number;
  biggestRoll: number;
  bestWinStreak: number;
  currentWinStreak: number;
  coinTossWins: number;
  coinTossTotal: number;
  favoriteSkill: string;
  unlockedBadges: string[];
  isBanned?: boolean;
  banReason?: string;
  adminNote?: string;
  lastSeenMs?: number;
  lastMode?: string;
}

export interface ArenaGlobalConfig {
  announcementBanner: string;
  maintenanceMode: boolean;
  allowGuestCloudSync: boolean;
  defaultMaxHealth: number;
  defaultStartingCredits: number;
  defaultCreditsPerTurn: number;
  defaultTargetWins: number;
  updatedBy: string;
  updatedAtMs: number;
}

export const DEFAULT_ARENA_GLOBAL_CONFIG: ArenaGlobalConfig = {
  announcementBanner: '',
  maintenanceMode: false,
  allowGuestCloudSync: true,
  defaultMaxHealth: 30,
  defaultStartingCredits: 3,
  defaultCreditsPerTurn: 3,
  defaultTargetWins: 3,
  updatedBy: '',
  updatedAtMs: 0,
};

export function sanitizeArenaGlobalConfig(input: Partial<ArenaGlobalConfig>): ArenaGlobalConfig {
  return {
    announcementBanner: String(input.announcementBanner ?? '').trim().slice(0, 180),
    maintenanceMode: Boolean(input.maintenanceMode),
    allowGuestCloudSync: input.allowGuestCloudSync !== false,
    defaultMaxHealth: Math.max(20, Math.min(200, Math.round(Number(input.defaultMaxHealth ?? 30)))),
    defaultStartingCredits: Math.max(0, Math.min(20, Math.round(Number(input.defaultStartingCredits ?? 3)))),
    defaultCreditsPerTurn: Math.max(1, Math.min(10, Math.round(Number(input.defaultCreditsPerTurn ?? 3)))),
    defaultTargetWins: Math.max(1, Math.min(10, Math.round(Number(input.defaultTargetWins ?? 3)))),
    updatedBy: String(input.updatedBy ?? '').trim().slice(0, 80),
    updatedAtMs: Math.max(0, Math.round(Number(input.updatedAtMs ?? Date.now()))),
  };
}

export interface MatchHistoryEntry {
  matchId: string;
  ownerUid: string;
  mode: GameMode;
  opponentName: string;
  won: boolean;
  kills: number;
  deaths: number;
  damageDealt: number;
  damageBlocked: number;
  biggestRoll: number;
  ratingAfter: number;
  ratingDelta: number;
  createdAtMs: number;
}

export interface BadgeSpec {
  id: string;
  name: string;
  description: string;
  check: (p: PlayerProfile) => boolean;
}

export const CAREER_BADGES: BadgeSpec[] = [
  {
    id: 'first_blood',
    name: 'First Blood',
    description: 'Score your first KO in any arena mode.',
    check: (p) => p.kills >= 1,
  },
  {
    id: 'victor_spark',
    name: 'Arena Victor',
    description: 'Win your first full match.',
    check: (p) => p.matchesWon >= 1,
  },
  {
    id: 'triple_streak',
    name: 'Hot Hand',
    description: 'Achieve a 3-match win streak.',
    check: (p) => p.bestWinStreak >= 3,
  },
  {
    id: 'iron_bastion',
    name: 'Parry Master',
    description: 'Parry 10+ clashes (Diff 0 or Diff 1) across matches.',
    check: (p) => p.clashesParried >= 10,
  },
  {
    id: 'heavy_roller',
    name: 'High Roller',
    description: 'Roll 10+ total power in a single clash.',
    check: (p) => p.biggestRoll >= 10,
  },
  {
    id: 'century_striker',
    name: 'Century Striker',
    description: 'Deal 100+ cumulative damage across matches.',
    check: (p) => p.totalDamageDealt >= 100,
  },
  {
    id: 'kd_predator',
    name: 'Apex Ratio',
    description: 'Hold a 1.50+ K/D ratio with at least 5 KOs.',
    check: (p) => p.kills >= 5 && computeKdRatio(p.kills, p.deaths) >= 1.5,
  },
  {
    id: 'coin_prophet',
    name: 'Toss Whisperer',
    description: 'Win 3 or more opening cricket coin tosses.',
    check: (p) => p.coinTossWins >= 3,
  },
];

export interface RankTier {
  name: string;
  minRating: number;
  nextRating: number;
  textClass: string;
  bgClass: string;
  borderClass: string;
}

export const ARENA_RANKS: RankTier[] = [
  {
    name: 'Bronze Challenger',
    minRating: 100,
    nextRating: 1050,
    textClass: 'text-amber-800',
    bgClass: 'bg-amber-50',
    borderClass: 'border-amber-300',
  },
  {
    name: 'Iron Duelist',
    minRating: 1050,
    nextRating: 1300,
    textClass: 'text-slate-700',
    bgClass: 'bg-slate-100',
    borderClass: 'border-slate-300',
  },
  {
    name: 'Gold Tactician',
    minRating: 1300,
    nextRating: 1600,
    textClass: 'text-amber-700',
    bgClass: 'bg-amber-50',
    borderClass: 'border-amber-400',
  },
  {
    name: 'Emerald Sovereign',
    minRating: 1600,
    nextRating: 1900,
    textClass: 'text-emerald-700',
    bgClass: 'bg-emerald-50',
    borderClass: 'border-emerald-400',
  },
  {
    name: 'Apex Legend',
    minRating: 1900,
    nextRating: 2400,
    textClass: 'text-rose-700',
    bgClass: 'bg-rose-50',
    borderClass: 'border-rose-400',
  },
];

export function sanitizeDisplayName(raw: string, fallback = 'Guest Duelist'): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 40);
  return cleaned.length >= 1 ? cleaned : fallback;
}

export function sanitizeAvatarId(raw: string): AvatarId {
  const valid = AVATAR_OPTIONS.some((a) => a.id === raw);
  return (valid ? raw : 'dice') as AvatarId;
}

export function createDefaultProfile(params: {
  uid: string;
  displayName?: string;
  accountType: AccountType;
  avatarId?: AvatarId;
}): PlayerProfile {
  const fallback = params.accountType === 'guest' ? 'Guest Duelist' : 'Arena Duelist';
  return {
    uid: params.uid,
    displayName: sanitizeDisplayName(params.displayName ?? '', fallback),
    titleTag: params.accountType === 'guest' ? 'Arena Challenger' : 'Brass Tactician',
    avatarId: params.avatarId ?? (params.accountType === 'guest' ? 'dice' : 'crown'),
    accountType: params.accountType,
    isPublic: true,
    rating: 1000,
    matchesPlayed: 0,
    matchesWon: 0,
    matchesLost: 0,
    kills: 0,
    deaths: 0,
    clashesPlayed: 0,
    clashesWon: 0,
    clashesParried: 0,
    totalDamageDealt: 0,
    totalDamageBlocked: 0,
    totalHealed: 0,
    biggestRoll: 0,
    bestWinStreak: 0,
    currentWinStreak: 0,
    coinTossWins: 0,
    coinTossTotal: 0,
    favoriteSkill: '0.0',
    unlockedBadges: [],
    isBanned: false,
    banReason: '',
    adminNote: '',
    lastSeenMs: Date.now(),
    lastMode: 'lobby',
  };
}

export function computeKdRatio(kills: number, deaths: number): number {
  if (kills <= 0) return 0;
  const divisor = Math.max(1, deaths);
  return Number((kills / divisor).toFixed(2));
}

export function formatKdRatio(kills: number, deaths: number): string {
  return computeKdRatio(kills, deaths).toFixed(2);
}

export function computeWinRate(won: number, played: number): number {
  if (played <= 0) return 0;
  return Math.round((won / played) * 100);
}

export function computeClashWinRate(won: number, played: number): number {
  if (played <= 0) return 0;
  return Math.round((won / played) * 100);
}

export function getArenaRankFromRating(rating: number): RankTier {
  for (let i = ARENA_RANKS.length - 1; i >= 0; i--) {
    if (rating >= ARENA_RANKS[i].minRating) {
      return ARENA_RANKS[i];
    }
  }
  return ARENA_RANKS[0];
}

export function calculateRatingDelta(params: {
  won: boolean;
  kills: number;
  deaths: number;
  mode: GameMode;
  aiDifficulty?: AiDifficulty;
}): number {
  const { won, kills, deaths, mode, aiDifficulty } = params;
  let base = 18;
  if (mode === 'online') {
    base = won ? 32 : -18;
  } else if (mode === 'ai') {
    if (aiDifficulty === 'grandmaster') base = won ? 34 : -14;
    else if (aiDifficulty === 'apprentice') base = won ? 18 : -12;
    else base = won ? 26 : -16;
  } else {
    base = won ? 14 : -8;
  }

  const kdBonus = Math.max(-4, Math.min(10, (kills - deaths) * 2));
  return Math.max(-50, Math.min(60, base + kdBonus));
}

export function evaluateUnlockedBadges(profile: PlayerProfile): string[] {
  const existing = new Set(profile.unlockedBadges);
  for (const badge of CAREER_BADGES) {
    if (badge.check(profile)) {
      existing.add(badge.id);
    }
  }
  return Array.from(existing).slice(0, 20);
}

export interface MilestoneSpec {
  id: string;
  title: string;
  current: number;
  target: number;
  unitLabel: string;
  pct: number;
  completed: boolean;
}

export function getCareerMilestones(profile: PlayerProfile): MilestoneSpec[] {
  const koTarget = profile.kills >= 25 ? 50 : profile.kills >= 10 ? 25 : 10;
  const dmgTarget = profile.totalDamageDealt >= 400 ? 1000 : profile.totalDamageDealt >= 150 ? 400 : 150;
  const ratingGoal = profile.rating >= 1600 ? 1900 : profile.rating >= 1300 ? 1600 : 1300;
  const ratingFloor = profile.rating >= 1600 ? 1600 : profile.rating >= 1300 ? 1300 : 1000;
  const ratingCurr = Math.max(0, profile.rating - ratingFloor);
  const ratingSpan = Math.max(1, ratingGoal - ratingFloor);

  return [
    {
      id: 'ms-ko',
      title: `Reach ${koTarget} Career KOs`,
      current: Math.min(koTarget, profile.kills),
      target: koTarget,
      unitLabel: 'KOs',
      pct: Math.min(100, Math.round((profile.kills / koTarget) * 100)),
      completed: profile.kills >= koTarget,
    },
    {
      id: 'ms-dmg',
      title: `Deal ${dmgTarget} Total Arena Damage`,
      current: Math.min(dmgTarget, profile.totalDamageDealt),
      target: dmgTarget,
      unitLabel: 'DMG',
      pct: Math.min(100, Math.round((profile.totalDamageDealt / dmgTarget) * 100)),
      completed: profile.totalDamageDealt >= dmgTarget,
    },
    {
      id: 'ms-rank',
      title: `Climb to ${ratingGoal} MMR (${getArenaRankFromRating(ratingGoal).name})`,
      current: Math.min(ratingSpan, ratingCurr),
      target: ratingSpan,
      unitLabel: 'MMR pts',
      pct: Math.min(100, Math.round((ratingCurr / ratingSpan) * 100)),
      completed: profile.rating >= ratingGoal,
    },
  ];
}

function clampInt(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function pickFavoriteSkillFromCounts(
  counts: Record<string, number>,
  fallback: string,
): string {
  let bestCode = fallback || '0.0';
  let bestCount = -1;
  for (const [code, count] of Object.entries(counts)) {
    if (code === '0.0' && Object.keys(counts).length > 1) continue;
    if (count > bestCount) {
      bestCount = count;
      bestCode = code;
    }
  }
  return bestCode.slice(0, 10) || '0.0';
}

export interface MatchOutcomePayload {
  matchId: string;
  mode: GameMode;
  aiDifficulty?: AiDifficulty;
  opponentName: string;
  won: boolean;
  totalClashes: number;
  seatTelemetry: SeatMatchTelemetry;
  nowMs?: number;
}

export interface AppliedMatchResult {
  nextProfile: PlayerProfile;
  historyEntry: MatchHistoryEntry;
  ratingDelta: number;
  newlyUnlockedBadges: BadgeSpec[];
}

export function applyMatchToProfile(
  profile: PlayerProfile,
  payload: MatchOutcomePayload,
): AppliedMatchResult {
  const { seatTelemetry } = payload;
  const ratingDelta = calculateRatingDelta({
    won: payload.won,
    kills: seatTelemetry.kills,
    deaths: seatTelemetry.deaths,
    mode: payload.mode,
    aiDifficulty: payload.aiDifficulty,
  });

  const nextRating = clampInt(profile.rating + ratingDelta, 100, 5000);
  const actualDelta = clampInt(nextRating - profile.rating, -200, 200);
  const nextStreak = payload.won ? profile.currentWinStreak + 1 : 0;

  const candidate: PlayerProfile = {
    ...profile,
    isPublic: true,
    rating: nextRating,
    matchesPlayed: clampInt(profile.matchesPlayed + 1, 0, 100000),
    matchesWon: clampInt(profile.matchesWon + (payload.won ? 1 : 0), 0, 100000),
    matchesLost: clampInt(profile.matchesLost + (payload.won ? 0 : 1), 0, 100000),
    kills: clampInt(profile.kills + seatTelemetry.kills, 0, 500000),
    deaths: clampInt(profile.deaths + seatTelemetry.deaths, 0, 500000),
    clashesPlayed: clampInt(profile.clashesPlayed + payload.totalClashes, 0, 1000000),
    clashesWon: clampInt(profile.clashesWon + seatTelemetry.clashesWon, 0, 1000000),
    clashesParried: clampInt(profile.clashesParried + seatTelemetry.clashesParried, 0, 1000000),
    totalDamageDealt: clampInt(profile.totalDamageDealt + seatTelemetry.damageDealt, 0, 10000000),
    totalDamageBlocked: clampInt(profile.totalDamageBlocked + seatTelemetry.damageBlocked, 0, 10000000),
    totalHealed: clampInt(profile.totalHealed + seatTelemetry.healed, 0, 10000000),
    biggestRoll: clampInt(Math.max(profile.biggestRoll, seatTelemetry.biggestRoll), 0, 500),
    currentWinStreak: clampInt(nextStreak, 0, 500),
    bestWinStreak: clampInt(Math.max(profile.bestWinStreak, nextStreak), 0, 500),
    coinTossWins: clampInt(profile.coinTossWins + (seatTelemetry.coinTossWon ? 1 : 0), 0, 100000),
    coinTossTotal: clampInt(profile.coinTossTotal + 1, 0, 100000),
    favoriteSkill: pickFavoriteSkillFromCounts(seatTelemetry.skillCounts, profile.favoriteSkill),
  };

  const prevSet = new Set(profile.unlockedBadges);
  const nextBadges = evaluateUnlockedBadges(candidate);
  candidate.unlockedBadges = nextBadges;

  const newlyUnlockedBadges = CAREER_BADGES.filter(
    (b) => nextBadges.includes(b.id) && !prevSet.has(b.id),
  );

  const historyEntry: MatchHistoryEntry = {
    matchId: payload.matchId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || `m_${Date.now()}`,
    ownerUid: profile.uid,
    mode: payload.mode,
    opponentName: sanitizeDisplayName(payload.opponentName, 'Arena Rival'),
    won: payload.won,
    kills: clampInt(seatTelemetry.kills, 0, 50),
    deaths: clampInt(seatTelemetry.deaths, 0, 50),
    damageDealt: clampInt(seatTelemetry.damageDealt, 0, 5000),
    damageBlocked: clampInt(seatTelemetry.damageBlocked, 0, 5000),
    biggestRoll: clampInt(seatTelemetry.biggestRoll, 0, 500),
    ratingAfter: nextRating,
    ratingDelta: actualDelta,
    createdAtMs: payload.nowMs ?? Date.now(),
  };

  return {
    nextProfile: candidate,
    historyEntry,
    ratingDelta: actualDelta,
    newlyUnlockedBadges,
  };
}

export const RIVAL_LEADERBOARD_NPCS: PlayerProfile[] = [
  {
    uid: 'npc_kael',
    displayName: 'Ironclad Kael',
    titleTag: 'Apex Champion',
    avatarId: 'crown',
    accountType: 'google',
    isPublic: true,
    rating: 1685,
    matchesPlayed: 42,
    matchesWon: 31,
    matchesLost: 11,
    kills: 89,
    deaths: 44,
    clashesPlayed: 245,
    clashesWon: 148,
    clashesParried: 42,
    totalDamageDealt: 1210,
    totalDamageBlocked: 340,
    totalHealed: 195,
    biggestRoll: 21,
    bestWinStreak: 7,
    currentWinStreak: 3,
    coinTossWins: 24,
    coinTossTotal: 42,
    favoriteSkill: '4.1',
    unlockedBadges: ['first_blood', 'victor_spark', 'triple_streak', 'iron_bastion', 'heavy_roller', 'century_striker', 'kd_predator', 'coin_prophet'],
  },
  {
    uid: 'npc_mira',
    displayName: 'Brass Mira',
    titleTag: 'Brass Tactician',
    avatarId: 'phoenix',
    accountType: 'google',
    isPublic: true,
    rating: 1410,
    matchesPlayed: 28,
    matchesWon: 18,
    matchesLost: 10,
    kills: 54,
    deaths: 36,
    clashesPlayed: 168,
    clashesWon: 94,
    clashesParried: 31,
    totalDamageDealt: 780,
    totalDamageBlocked: 210,
    totalHealed: 140,
    biggestRoll: 18,
    bestWinStreak: 4,
    currentWinStreak: 2,
    coinTossWins: 16,
    coinTossTotal: 28,
    favoriteSkill: '3.4',
    unlockedBadges: ['first_blood', 'victor_spark', 'triple_streak', 'iron_bastion', 'heavy_roller', 'century_striker', 'kd_predator'],
  },
  {
    uid: 'npc_rook',
    displayName: 'Cobalt Rook',
    titleTag: 'Iron Sentinel',
    avatarId: 'shield',
    accountType: 'google',
    isPublic: true,
    rating: 1185,
    matchesPlayed: 19,
    matchesWon: 10,
    matchesLost: 9,
    kills: 29,
    deaths: 26,
    clashesPlayed: 112,
    clashesWon: 55,
    clashesParried: 24,
    totalDamageDealt: 412,
    totalDamageBlocked: 188,
    totalHealed: 84,
    biggestRoll: 14,
    bestWinStreak: 2,
    currentWinStreak: 1,
    coinTossWins: 10,
    coinTossTotal: 19,
    favoriteSkill: '2.3',
    unlockedBadges: ['first_blood', 'victor_spark', 'iron_bastion', 'heavy_roller', 'century_striker'],
  },
  {
    uid: 'npc_vex',
    displayName: 'Spark Vex',
    titleTag: 'D6 Duelist',
    avatarId: 'wolf',
    accountType: 'guest',
    isPublic: true,
    rating: 960,
    matchesPlayed: 9,
    matchesWon: 4,
    matchesLost: 5,
    kills: 11,
    deaths: 14,
    clashesPlayed: 52,
    clashesWon: 22,
    clashesParried: 9,
    totalDamageDealt: 164,
    totalDamageBlocked: 42,
    totalHealed: 28,
    biggestRoll: 12,
    bestWinStreak: 2,
    currentWinStreak: 0,
    coinTossWins: 4,
    coinTossTotal: 9,
    favoriteSkill: '1.2',
    unlockedBadges: ['first_blood', 'victor_spark', 'heavy_roller', 'century_striker'],
  },
];

export function mergeLeaderboardEntries(
  cloudProfiles: PlayerProfile[],
  activeProfile?: PlayerProfile | null,
): PlayerProfile[] {
  const byUid = new Map<string, PlayerProfile>();
  for (const npc of RIVAL_LEADERBOARD_NPCS) {
    byUid.set(npc.uid, npc);
  }
  for (const p of cloudProfiles) {
    byUid.set(p.uid, p);
  }
  if (activeProfile) {
    byUid.set(activeProfile.uid, activeProfile);
  }
  return Array.from(byUid.values()).sort((a, b) => {
    if (b.rating !== a.rating) return b.rating - a.rating;
    const kdDiff = computeKdRatio(b.kills, b.deaths) - computeKdRatio(a.kills, a.deaths);
    if (Math.abs(kdDiff) > 0.001) return kdDiff;
    return b.kills - a.kills;
  });
}
