import { AiDifficulty, GameMode, SeatMatchTelemetry } from './types';

export type AvatarId =
  | 'crown'
  | 'sword'
  | 'shield'
  | 'flame'
  | 'dice'
  | 'phoenix'
  | 'titan'
  | 'wolf'
  | 'cyber'
  | 'sovereign';

export type GameRole = 'player' | 'kid' | 'vip' | 'moderator' | 'operator' | 'admin';

export type NameStyleId =
  | 'default'
  | 'gold'
  | 'emerald'
  | 'crimson'
  | 'violet'
  | 'cyber'
  | 'royal';

export type AccountType = 'google' | 'guest';

export interface AvatarOption {
  id: AvatarId;
  label: string;
  accentHex: string;
  adminOnly?: boolean;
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
  { id: 'cyber', label: 'Neon Visor', accentHex: '#0891B2' },
  { id: 'sovereign', label: 'Supreme Trident (Admin)', accentHex: '#991B1B', adminOnly: true },
];

export interface GameRoleSpec {
  id: GameRole;
  label: string;
  shortTag: string;
  powerSummary: string;
  badgeLightClass: string;
  badgeDarkClass: string;
  bonusMaxHp: number;
  bonusStartingCredits: number;
  attackPowerBonus: number;
  shieldPowerBonus: number;
  healPowerBonus: number;
  canModerateRooms: boolean;
  isAdminPanelAccess: boolean;
}

export const GAME_ROLES: GameRoleSpec[] = [
  {
    id: 'player',
    label: 'Player',
    shortTag: 'Player',
    powerSummary: 'Standard arena rules · Balanced start',
    badgeLightClass: 'bg-slate-100 text-slate-700 border-slate-300',
    badgeDarkClass: 'bg-slate-800 text-slate-200 border-slate-600',
    bonusMaxHp: 0,
    bonusStartingCredits: 0,
    attackPowerBonus: 0,
    shieldPowerBonus: 0,
    healPowerBonus: 0,
    canModerateRooms: false,
    isAdminPanelAccess: false,
  },
  {
    id: 'kid',
    label: 'Kid',
    shortTag: 'Kid',
    powerSummary: 'Equal HP & CR · +1 Potion Heal perk',
    badgeLightClass: 'bg-sky-100 text-sky-800 border-sky-300',
    badgeDarkClass: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
    bonusMaxHp: 0,
    bonusStartingCredits: 0,
    attackPowerBonus: 0,
    shieldPowerBonus: 0,
    healPowerBonus: 1,
    canModerateRooms: false,
    isAdminPanelAccess: false,
  },
  {
    id: 'vip',
    label: 'VIP',
    shortTag: 'VIP',
    powerSummary: 'Equal HP & CR · Golden VIP badge',
    badgeLightClass: 'bg-amber-100 text-amber-900 border-amber-300',
    badgeDarkClass: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    bonusMaxHp: 0,
    bonusStartingCredits: 0,
    attackPowerBonus: 0,
    shieldPowerBonus: 0,
    healPowerBonus: 0,
    canModerateRooms: false,
    isAdminPanelAccess: false,
  },
  {
    id: 'moderator',
    label: 'Moderator',
    shortTag: 'Mod',
    powerSummary: 'Equal HP & CR · +1 Shield Power · Room Moderation',
    badgeLightClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    badgeDarkClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
    bonusMaxHp: 0,
    bonusStartingCredits: 0,
    attackPowerBonus: 0,
    shieldPowerBonus: 1,
    healPowerBonus: 0,
    canModerateRooms: true,
    isAdminPanelAccess: false,
  },
  {
    id: 'operator',
    label: 'Operator',
    shortTag: 'OP',
    powerSummary: 'Equal HP & CR · +1 Sword · +1 Shield · Room Operator',
    badgeLightClass: 'bg-violet-100 text-violet-800 border-violet-300',
    badgeDarkClass: 'bg-violet-500/20 text-violet-200 border-violet-400/40',
    bonusMaxHp: 0,
    bonusStartingCredits: 0,
    attackPowerBonus: 1,
    shieldPowerBonus: 1,
    healPowerBonus: 0,
    canModerateRooms: true,
    isAdminPanelAccess: false,
  },
  {
    id: 'admin',
    label: 'Supreme Admin',
    shortTag: 'Admin',
    powerSummary: 'Equal HP & CR · +2 Sword · +2 Shield · Exclusive Avatar',
    badgeLightClass: 'bg-rose-100 text-rose-900 border-rose-300',
    badgeDarkClass: 'bg-rose-500/25 text-amber-200 border-amber-400/60',
    bonusMaxHp: 0,
    bonusStartingCredits: 0,
    attackPowerBonus: 2,
    shieldPowerBonus: 2,
    healPowerBonus: 1,
    canModerateRooms: true,
    isAdminPanelAccess: true,
  },
];

export function sanitizeRole(raw?: string | null): GameRole {
  const valid = GAME_ROLES.some((r) => r.id === raw);
  return (valid ? raw : 'player') as GameRole;
}

export function getRoleSpec(role?: string | null): GameRoleSpec {
  const safe = sanitizeRole(role);
  return GAME_ROLES.find((r) => r.id === safe) ?? GAME_ROLES[0];
}

export interface NameStyleOption {
  id: NameStyleId;
  label: string;
  lightClass: string;
  darkClass: string;
  swatchClass: string;
  adminOnly?: boolean;
}

export const NAME_STYLE_OPTIONS: NameStyleOption[] = [
  {
    id: 'default',
    label: 'Classic',
    lightClass: 'text-slate-900',
    darkClass: 'text-[#F6F1E5]',
    swatchClass: 'bg-slate-700',
  },
  {
    id: 'gold',
    label: 'Solar Gold',
    lightClass: 'text-amber-700',
    darkClass: 'text-amber-300',
    swatchClass: 'bg-amber-500',
  },
  {
    id: 'emerald',
    label: 'Jade Emerald',
    lightClass: 'text-emerald-700',
    darkClass: 'text-emerald-300',
    swatchClass: 'bg-emerald-500',
  },
  {
    id: 'crimson',
    label: 'Crimson Blade',
    lightClass: 'text-rose-700',
    darkClass: 'text-rose-300',
    swatchClass: 'bg-rose-600',
  },
  {
    id: 'violet',
    label: 'Arcane Violet',
    lightClass: 'text-violet-700',
    darkClass: 'text-violet-300',
    swatchClass: 'bg-violet-600',
  },
  {
    id: 'cyber',
    label: 'Cyber Cyan',
    lightClass: 'text-cyan-700',
    darkClass: 'text-cyan-300',
    swatchClass: 'bg-cyan-500',
  },
  {
    id: 'royal',
    label: 'Royal Imperial',
    lightClass: 'bg-gradient-to-r from-amber-600 via-rose-600 to-amber-700 bg-clip-text text-transparent',
    darkClass: 'bg-gradient-to-r from-amber-300 via-rose-300 to-amber-200 bg-clip-text text-transparent',
    swatchClass: 'bg-gradient-to-r from-amber-500 to-rose-600',
    adminOnly: true,
  },
];

export function sanitizeNameStyle(raw?: string | null): NameStyleId {
  const valid = NAME_STYLE_OPTIONS.some((s) => s.id === raw);
  return (valid ? raw : 'default') as NameStyleId;
}

export function getNameStyleSpec(styleId?: string | null): NameStyleOption {
  const safe = sanitizeNameStyle(styleId);
  return NAME_STYLE_OPTIONS.find((s) => s.id === safe) ?? NAME_STYLE_OPTIONS[0];
}

export const TITLE_TAGS = [
  'Arena Challenger',
  'Brass Tactician',
  'D6 Duelist',
  'Blade Tactician',
  'Triple Crown',
  'Crimson Striker',
  'Shadow Roller',
  'Grand Tactician',
  'Supreme Admin',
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

/**
 * Strictly grants Supreme Admin privileges ONLY to accounts holding the `admin` role
 * or authenticated with the owner's verified Firebase admin email.
 * Common players (`player`, `kid`, `vip`, `moderator`, `operator`, and unauthenticated guests)
 * are strictly denied admin access everywhere (offline and online).
 */
export function hasSupremeAdminAccess(
  user?: {
    email?: string | null;
    emailVerified?: boolean;
    isAnonymous?: boolean;
    providerData?: Array<{ providerId?: string | null; email?: string | null }>;
  } | null,
  profile?: Pick<PlayerProfile, 'role'> | null,
): boolean {
  return Boolean(isFirebaseAdminUser(user) || profile?.role === 'admin');
}

export interface CharmSpec {
  id: string;
  name: string;
  shortPerk: string;
  description: string;
  unlockHint: string;
  tierLuckBoost: number;
  bonusStartingCredits: number;
  swordPowerBonus: number;
  shieldPowerBonus: number;
  healPowerBonus: number;
  milestoneCheck: (p: PlayerProfile) => boolean;
}

export const CHARM_CATALOG: CharmSpec[] = [
  {
    id: 'lucky_clover',
    name: 'Lucky Clover',
    shortPerk: '+55% Shop Tier Luck',
    description: 'Increases the odds of spinning Tier 3–4 moves in the Triangular Die Shop.',
    unlockHint: 'Win 1 match or Charm Drop',
    tierLuckBoost: 0.55,
    bonusStartingCredits: 0,
    swordPowerBonus: 0,
    shieldPowerBonus: 0,
    healPowerBonus: 0,
    milestoneCheck: (p) => p.matchesWon >= 1,
  },
  {
    id: 'gilded_coin',
    name: 'Gilded Coin',
    shortPerk: '+35% Shop Tier Luck',
    description: 'Boosts your odds of spinning rarer Tier 3–4 moves in the Triangular Die Shop (equal starting Credits for all players).',
    unlockHint: 'Win 3 matches or Charm Drop',
    tierLuckBoost: 0.35,
    bonusStartingCredits: 0,
    swordPowerBonus: 0,
    shieldPowerBonus: 0,
    healPowerBonus: 0,
    milestoneCheck: (p) => p.matchesWon >= 3,
  },
  {
    id: 'iron_aegis',
    name: 'Iron Aegis',
    shortPerk: '+1 Shield Power',
    description: 'Adds +1 roll power whenever you guard with a Block or Heal skill.',
    unlockHint: 'Block 40+ damage or Charm Drop',
    tierLuckBoost: 0,
    bonusStartingCredits: 0,
    swordPowerBonus: 0,
    shieldPowerBonus: 1,
    healPowerBonus: 0,
    milestoneCheck: (p) => p.totalDamageBlocked >= 40,
  },
  {
    id: 'emerald_vial',
    name: 'Emerald Vial',
    shortPerk: '+1 Clean-Block Heal',
    description: 'Adds +1 extra HP on Clean Block heals with Potion + Shield skills (still capped below full HP).',
    unlockHint: 'Heal 25+ HP or Charm Drop',
    tierLuckBoost: 0,
    bonusStartingCredits: 0,
    swordPowerBonus: 0,
    shieldPowerBonus: 0,
    healPowerBonus: 1,
    milestoneCheck: (p) => p.totalHealed >= 25,
  },
  {
    id: 'crimson_edge',
    name: 'Crimson Edge',
    shortPerk: '+1 Sword Power',
    description: 'Adds +1 roll power to every Sword Attack skill.',
    unlockHint: 'Reach 10 Career KOs or Charm Drop',
    tierLuckBoost: 0,
    bonusStartingCredits: 0,
    swordPowerBonus: 1,
    shieldPowerBonus: 0,
    healPowerBonus: 0,
    milestoneCheck: (p) => p.kills >= 10,
  },
  {
    id: 'apex_crown',
    name: 'Apex Crown',
    shortPerk: '+45% Luck · +1 Sword',
    description: 'Royal charm blending Shop Tier Luck and +1 Sword Power (equal starting Credits for all players).',
    unlockHint: 'Reach 1600 MMR or 5-Win Streak',
    tierLuckBoost: 0.45,
    bonusStartingCredits: 0,
    swordPowerBonus: 1,
    shieldPowerBonus: 0,
    healPowerBonus: 0,
    milestoneCheck: (p) => p.rating >= 1600 || p.bestWinStreak >= 5,
  },
  {
    id: 'copper_pendulum',
    name: 'Copper Pendulum',
    shortPerk: '+25% Shop Tier Luck',
    description: 'Balances coin toss momentum to tilt the Triangular Die Shop slightly toward Tier 3–4 moves.',
    unlockHint: 'Win 2 Coin Tosses or Charm Drop',
    tierLuckBoost: 0.25,
    bonusStartingCredits: 0,
    swordPowerBonus: 0,
    shieldPowerBonus: 0,
    healPowerBonus: 0,
    milestoneCheck: (p) => p.coinTossWins >= 2,
  },
  {
    id: 'duelist_band',
    name: 'Duelist Band',
    shortPerk: '+1 Sword Power',
    description: 'Stitches a weighted silk grip around your weapon wrist for +1 Sword roll power.',
    unlockHint: 'Win 5 Clashes or Charm Drop',
    tierLuckBoost: 0,
    bonusStartingCredits: 0,
    swordPowerBonus: 1,
    shieldPowerBonus: 0,
    healPowerBonus: 0,
    milestoneCheck: (p) => p.clashesWon >= 5,
  },
  {
    id: 'parry_buckle',
    name: 'Parry Buckle',
    shortPerk: '+1 Shield Power',
    description: 'Reinforces your guard brace for +1 roll power on Block and Heal defensive turns.',
    unlockHint: 'Parry 5 Clashes or Charm Drop',
    tierLuckBoost: 0,
    bonusStartingCredits: 0,
    swordPowerBonus: 0,
    shieldPowerBonus: 1,
    healPowerBonus: 0,
    milestoneCheck: (p) => p.clashesParried >= 5,
  },
  {
    id: 'tactician_lens',
    name: 'Tactician Lens',
    shortPerk: '+40% Shop Tier Luck',
    description: 'Reads high-tier trajectories in the Triangular Shop for +40% Tier 3–4 spin odds.',
    unlockHint: 'Roll 10+ in a Clash or Charm Drop',
    tierLuckBoost: 0.4,
    bonusStartingCredits: 0,
    swordPowerBonus: 0,
    shieldPowerBonus: 0,
    healPowerBonus: 0,
    milestoneCheck: (p) => p.biggestRoll >= 10,
  },
  {
    id: 'vital_herbs',
    name: 'Vital Herbs',
    shortPerk: '+1 Clean-Block Heal',
    description: 'Infuses defensive tonics with +1 bonus HP on qualifying Clean Blocks (capped below max HP).',
    unlockHint: 'Play 5 Matches or Charm Drop',
    tierLuckBoost: 0,
    bonusStartingCredits: 0,
    swordPowerBonus: 0,
    shieldPowerBonus: 0,
    healPowerBonus: 1,
    milestoneCheck: (p) => p.matchesPlayed >= 5,
  },
  {
    id: 'bastion_crest',
    name: 'Bastion Crest',
    shortPerk: '+2 Shield Power',
    description: 'Forged bulwark insignia granting +2 roll power whenever guarding with Shield or Potion.',
    unlockHint: 'Block 100+ Damage or Charm Drop',
    tierLuckBoost: 0,
    bonusStartingCredits: 0,
    swordPowerBonus: 0,
    shieldPowerBonus: 2,
    healPowerBonus: 0,
    milestoneCheck: (p) => p.totalDamageBlocked >= 100,
  },
  {
    id: 'obsidian_edge',
    name: 'Obsidian Edge',
    shortPerk: '+2 Sword Power',
    description: 'Razor volcanic shard adding +2 roll power to every Sword Attack roll.',
    unlockHint: 'Reach 25 Career KOs or Charm Drop',
    tierLuckBoost: 0,
    bonusStartingCredits: 0,
    swordPowerBonus: 2,
    shieldPowerBonus: 0,
    healPowerBonus: 0,
    milestoneCheck: (p) => p.kills >= 25,
  },
  {
    id: 'grand_prism',
    name: 'Grand Prism',
    shortPerk: '+50% Luck · +1 Shield · +1 Heal',
    description: 'Masterwork crystal prism uniting Shop Tier Luck with defensive ward and recovery.',
    unlockHint: 'Win 30 Clashes or 3-Win Streak',
    tierLuckBoost: 0.5,
    bonusStartingCredits: 0,
    swordPowerBonus: 0,
    shieldPowerBonus: 1,
    healPowerBonus: 1,
    milestoneCheck: (p) => p.clashesWon >= 30 || p.bestWinStreak >= 3,
  },
];

export function getCharmSpec(charmId?: string | null): CharmSpec | null {
  if (!charmId) return null;
  return CHARM_CATALOG.find((c) => c.id === charmId) ?? null;
}

export type FinalKoId =
  | 'snipe'
  | 'icebreaker'
  | 'the_nuke'
  | 'hollow_purple'
  | 'frag_out'
  | 'black_flash'
  | 'crimson_chain'
  | 'orbital_laser'
  | 'soul_reaper'
  | 'magma_eruption'
  | 'gravity_crush'
  | 'gatling_barrage'
  | 'meteor_sunder'
  | 'phantom_blitz'
  | 'solar_guillotine'
  | 'void_tempest'
  | 'thunder_sovereign'
  | 'domain_collapse'
  | 'railgun_coin'
  | 'time_stop'
  | 'dragon_fang'
  | 'mirror_dimension'
  | 'black_hole'
  | 'judgement_cut'
  | 'hellfire_slam';

export interface FinalKoMilestoneProgress {
  current: number;
  target: number;
  unitLabel: string;
  pct: number;
}

export interface FinalKoSpec {
  id: FinalKoId;
  name: string;
  subtitle: string;
  accentColor: string;
  description: string;
  unlockHint: string;
  milestoneCheck: (p: PlayerProfile) => boolean;
  milestoneProgress?: (p: PlayerProfile) => FinalKoMilestoneProgress;
}

function makeProgress(current: number, target: number, unitLabel: string): FinalKoMilestoneProgress {
  const safeTarget = Math.max(1, target);
  const clamped = Math.max(0, Math.min(safeTarget, Math.round(current)));
  return {
    current: clamped,
    target: safeTarget,
    unitLabel,
    pct: Math.min(100, Math.round((clamped / safeTarget) * 100)),
  };
}

function bestOfTwoProgress(
  a: FinalKoMilestoneProgress,
  b: FinalKoMilestoneProgress,
): FinalKoMilestoneProgress {
  return b.pct > a.pct ? b : a;
}

export const FINAL_KO_CATALOG: FinalKoSpec[] = [
  {
    id: 'snipe',
    name: 'Snipe',
    subtitle: 'Long-Range Execution',
    accentColor: '#DC2626',
    description:
      'Desaturates into a monochrome ash wasteland, cycles an anti-materiel sniper bolt, snaps into a first-person scope lock, and fires a crimson-splatter supersonic shot.',
    unlockHint: 'Play 1 clash or match',
    milestoneCheck: (p) => p.clashesPlayed >= 1 || p.matchesPlayed >= 1 || p.matchesWon >= 1,
    milestoneProgress: (p) =>
      bestOfTwoProgress(
        makeProgress(p.clashesPlayed, 1, 'Clashes'),
        makeProgress(p.matchesPlayed, 1, 'Matches'),
      ),
  },
  {
    id: 'icebreaker',
    name: 'Icebreaker',
    subtitle: 'Cryo-Shatter Finisher',
    accentColor: '#38BDF8',
    description:
      'Creeps blizzard frost across the floor, hurls a spinning blue chakra kunai that encases the opponent in solid ice, then sprints in to shatter them into frozen shards.',
    unlockHint: 'Win 1 match',
    milestoneCheck: (p) => p.matchesWon >= 1,
    milestoneProgress: (p) => makeProgress(p.matchesWon, 1, 'Wins'),
  },
  {
    id: 'the_nuke',
    name: 'The Nuke',
    subtitle: 'Tactical Airstrike',
    accentColor: '#F97316',
    description:
      'Flashes red sirens and a tactical radar lock, casually flips a detonator cover while a stealth bomber drops a warhead into a towering mushroom cloud.',
    unlockHint: 'Score 3 Career KOs',
    milestoneCheck: (p) => p.kills >= 3,
    milestoneProgress: (p) => makeProgress(p.kills, 3, 'KOs'),
  },
  {
    id: 'hollow_purple',
    name: 'Hollow Purple',
    subtitle: 'Jujutsu Singularity',
    accentColor: '#A855F7',
    description:
      'Fractures reality into a crackling void, merges levitating Blue and Red spheres into a warped singularity, and flicks an erasing inverted-color beam.',
    unlockHint: 'Deal 50+ Total Damage',
    milestoneCheck: (p) => p.totalDamageDealt >= 50,
    milestoneProgress: (p) => makeProgress(p.totalDamageDealt, 50, 'DMG'),
  },
  {
    id: 'frag_out',
    name: 'Frag Out',
    subtitle: 'Casual Demolition',
    accentColor: '#F97316',
    description:
      "Pulls a pin with their teeth, casually underhand-tosses a live grenade at the opponent's feet, and turns their back to walk away in slow motion as a fiery shrapnel blast erupts behind them.",
    unlockHint: 'Win 2 matches',
    milestoneCheck: (p) => p.matchesWon >= 2,
    milestoneProgress: (p) => makeProgress(p.matchesWon, 2, 'Wins'),
  },
  {
    id: 'black_flash',
    name: 'Black Flash',
    subtitle: 'Spatial Distortion',
    accentColor: '#DC2626',
    description:
      'Drops into a low martial arts stance as dark crimson-and-black lightning crackles around their fist, delivering a point-blank strike that warps space in an inverted monochrome impact frame.',
    unlockHint: 'Hit a 12+ Roll or Win 15 Clashes',
    milestoneCheck: (p) => p.biggestRoll >= 12 || p.clashesWon >= 15,
    milestoneProgress: (p) =>
      bestOfTwoProgress(
        makeProgress(p.biggestRoll, 12, 'Best Roll'),
        makeProgress(p.clashesWon, 15, 'Clashes Won'),
      ),
  },
  {
    id: 'crimson_chain',
    name: 'Crimson Chain',
    subtitle: 'Abyssal Hook',
    accentColor: '#E11D48',
    description:
      "Slams a palm onto the floor to summon glowing crimson chains that snare the opponent's limbs, yanks them airborne, and spikes them down into a cracked crater.",
    unlockHint: 'Score 5 Career KOs',
    milestoneCheck: (p) => p.kills >= 5,
    milestoneProgress: (p) => makeProgress(p.kills, 5, 'KOs'),
  },
  {
    id: 'orbital_laser',
    name: 'Orbital Laser',
    subtitle: 'Satellite Purge',
    accentColor: '#22D3EE',
    description:
      'Tosses a glowing targeting beacon that projects a vertical holographic grid over the opponent before a blinding cyan-white ion beam vaporizes the spot from orbit.',
    unlockHint: 'Deal 100+ Total Damage',
    milestoneCheck: (p) => p.totalDamageDealt >= 100,
    milestoneProgress: (p) => makeProgress(p.totalDamageDealt, 100, 'DMG'),
  },
  {
    id: 'soul_reaper',
    name: 'Soul Reaper',
    subtitle: 'Astral Severance',
    accentColor: '#10B981',
    description:
      'Materializes a towering spectral scythe in a swirl of emerald mist, dashes past the opponent in a single silent blur, and snaps the blade shut as their spirit silhouette splits in two.',
    unlockHint: 'Parry 8+ Clashes',
    milestoneCheck: (p) => p.clashesParried >= 8,
    milestoneProgress: (p) => makeProgress(p.clashesParried, 8, 'Parries'),
  },
  {
    id: 'magma_eruption',
    name: 'Magma Eruption',
    subtitle: 'Tectonic Rupture',
    accentColor: '#EA580C',
    description:
      'Stomps the ground to fracture the floor into glowing molten plates, launching the opponent upward on a geyser of liquid magma that cools into jagged obsidian spikes.',
    unlockHint: 'Win 20 Clashes',
    milestoneCheck: (p) => p.clashesWon >= 20,
    milestoneProgress: (p) => makeProgress(p.clashesWon, 20, 'Clashes Won'),
  },
  {
    id: 'gravity_crush',
    name: 'Gravity Crush',
    subtitle: 'Singularity Drop',
    accentColor: '#9333EA',
    description:
      'Raises one open palm to reverse local gravity—lifting debris and the helpless opponent into the air—before clenching a fist to slam everything down under crushing purple G-force waves.',
    unlockHint: 'Block 60+ Total Damage',
    milestoneCheck: (p) => p.totalDamageBlocked >= 60,
    milestoneProgress: (p) => makeProgress(p.totalDamageBlocked, 60, 'Blocked'),
  },
  {
    id: 'gatling_barrage',
    name: 'Gatling Barrage',
    subtitle: 'Lead Storm',
    accentColor: '#F59E0B',
    description:
      'Summons a floating halo of six spectral rotary cannons behind their back that spin up with orange muzzle flashes, unleashing a relentless hail of tracers that ends in a massive concussive blast.',
    unlockHint: 'Score 15 KOs or 4-Win Streak',
    milestoneCheck: (p) => p.kills >= 15 || p.bestWinStreak >= 4,
    milestoneProgress: (p) =>
      bestOfTwoProgress(
        makeProgress(p.kills, 15, 'KOs'),
        makeProgress(p.bestWinStreak, 4, 'Win Streak'),
      ),
  },
  {
    id: 'meteor_sunder',
    name: 'Meteor Sunder',
    subtitle: 'Crimson Meteor',
    accentColor: '#EF4444',
    description:
      'Coiled crouch launch skyward into an inverted impact-frame slam, jagged red dome shockwave, and ground fissures.',
    unlockHint: 'Win 1 match',
    milestoneCheck: (p) => p.matchesWon >= 1,
    milestoneProgress: (p) => makeProgress(p.matchesWon, 1, 'Wins'),
  },
  {
    id: 'phantom_blitz',
    name: 'Phantom Blitz',
    subtitle: 'Shadow Dash',
    accentColor: '#8B5CF6',
    description:
      'Blinks through 3 angular zig-zag shadow afterimages with violet speed lines into a shattering X-cross twin slash.',
    unlockHint: 'Win 3 matches',
    milestoneCheck: (p) => p.matchesWon >= 3,
    milestoneProgress: (p) => makeProgress(p.matchesWon, 3, 'Wins'),
  },
  {
    id: 'solar_guillotine',
    name: 'Solar Guillotine',
    subtitle: 'Golden Arc',
    accentColor: '#F59E0B',
    description:
      'Condenses light motes into an oversized golden greatsword construct and cleaves a glowing plasma rift across the skyline.',
    unlockHint: 'Reach 10 Career KOs',
    milestoneCheck: (p) => p.kills >= 10,
    milestoneProgress: (p) => makeProgress(p.kills, 10, 'KOs'),
  },
  {
    id: 'void_tempest',
    name: 'Void Tempest',
    subtitle: 'Abyssal Slash',
    accentColor: '#6366F1',
    description:
      'Draws pebbles inward, erupts into a tilted violet-indigo vortex spin, and shatters twin concentric crystalline rings.',
    unlockHint: 'Deal 150+ Total Damage',
    milestoneCheck: (p) => p.totalDamageDealt >= 150,
    milestoneProgress: (p) => makeProgress(p.totalDamageDealt, 150, 'DMG'),
  },
  {
    id: 'thunder_sovereign',
    name: 'Thunder Sovereign',
    subtitle: 'Storm Judgment',
    accentColor: '#06B6D4',
    description:
      'Calls storm clouds and crackling voltaic pillars before a blinding lightning-arc dash and orbital thunderbolt crater.',
    unlockHint: 'Reach 1500 MMR or 5-Win Streak',
    milestoneCheck: (p) => p.rating >= 1500 || p.bestWinStreak >= 5,
    milestoneProgress: (p) =>
      bestOfTwoProgress(
        makeProgress(p.rating, 1500, 'MMR'),
        makeProgress(p.bestWinStreak, 5, 'Win Streak'),
      ),
  },
  {
    id: 'domain_collapse',
    name: 'Domain Collapse',
    subtitle: 'Malevolent Shrine',
    accentColor: '#DC2626',
    description:
      'Forms a two-handed ritual seal that darkens the sky into blood-red ink, unleashing thousands of invisible slashing arcs that shred the arena into dust.',
    unlockHint: 'Score 20 KOs or Reach 1650 MMR',
    milestoneCheck: (p) => p.kills >= 20 || p.rating >= 1650,
    milestoneProgress: (p) =>
      bestOfTwoProgress(
        makeProgress(p.kills, 20, 'KOs'),
        makeProgress(p.rating, 1650, 'MMR'),
      ),
  },
  {
    id: 'railgun_coin',
    name: 'Railgun Coin',
    subtitle: 'Hyper-Velocity Flick',
    accentColor: '#F97316',
    description:
      'Flips a glowing copper coin into the air, lines up an electromagnetic finger-gun stance, and fires a blinding orange-blue plasma beam straight through the coin into the opponent.',
    unlockHint: 'Win 3 Coin Tosses or Roll 14+',
    milestoneCheck: (p) => p.coinTossWins >= 3 || p.biggestRoll >= 14,
    milestoneProgress: (p) =>
      bestOfTwoProgress(
        makeProgress(p.coinTossWins, 3, 'Coin Tosses'),
        makeProgress(p.biggestRoll, 14, 'Best Roll'),
      ),
  },
  {
    id: 'time_stop',
    name: 'Time Stop',
    subtitle: 'Crimson Knife Barrage',
    accentColor: '#E11D48',
    description:
      'Snaps their fingers to invert the screen colors and freeze time, surrounds the helpless opponent with floating throwing knives, and resumes time for a simultaneous puncture.',
    unlockHint: 'Parry 12 Clashes or 4-Win Streak',
    milestoneCheck: (p) => p.clashesParried >= 12 || p.bestWinStreak >= 4,
    milestoneProgress: (p) =>
      bestOfTwoProgress(
        makeProgress(p.clashesParried, 12, 'Parries'),
        makeProgress(p.bestWinStreak, 4, 'Win Streak'),
      ),
  },
  {
    id: 'dragon_fang',
    name: 'Dragon Fang',
    subtitle: 'Martial Ascension',
    accentColor: '#10B981',
    description:
      'Coils into a low kung-fu stance that ignites a roaring jade-and-gold spirit dragon around their body, launching an uppercut that carries the opponent straight into the clouds.',
    unlockHint: 'Win 25 Clashes or 5 Matches',
    milestoneCheck: (p) => p.clashesWon >= 25 || p.matchesWon >= 5,
    milestoneProgress: (p) =>
      bestOfTwoProgress(
        makeProgress(p.clashesWon, 25, 'Clashes Won'),
        makeProgress(p.matchesWon, 5, 'Wins'),
      ),
  },
  {
    id: 'mirror_dimension',
    name: 'Mirror Dimension',
    subtitle: 'Glass Shatter',
    accentColor: '#06B6D4',
    description:
      'Strikes the air to trap the opponent inside a floating octagonal prism of glowing mirror shards, then crushes their fist to collapse the glass inward.',
    unlockHint: 'Block 90+ Total Damage',
    milestoneCheck: (p) => p.totalDamageBlocked >= 90,
    milestoneProgress: (p) => makeProgress(p.totalDamageBlocked, 90, 'Blocked'),
  },
  {
    id: 'black_hole',
    name: 'Black Hole',
    subtitle: 'Event Horizon',
    accentColor: '#7C3AED',
    description:
      'Slams a condensing orb of pitch-black gravity onto the floor that warps light inward, dragging the opponent into a crushing implosion before detonating in a white supernova.',
    unlockHint: 'Deal 250+ Total Damage',
    milestoneCheck: (p) => p.totalDamageDealt >= 250,
    milestoneProgress: (p) => makeProgress(p.totalDamageDealt, 250, 'DMG'),
  },
  {
    id: 'judgement_cut',
    name: 'Judgement Cut',
    subtitle: 'Sheathed Symphony',
    accentColor: '#38BDF8',
    description:
      'Draws their katana a single inch and snaps it shut, freezing the screen as a sphere of razor-thin blue slash lines dices the air around the opponent before shattering reality.',
    unlockHint: 'Reach 1700 MMR or 30 Career KOs',
    milestoneCheck: (p) => p.rating >= 1700 || p.kills >= 30,
    milestoneProgress: (p) =>
      bestOfTwoProgress(
        makeProgress(p.rating, 1700, 'MMR'),
        makeProgress(p.kills, 30, 'KOs'),
      ),
  },
  {
    id: 'hellfire_slam',
    name: 'Hellfire Slam',
    subtitle: 'Infernal Pile-Driver',
    accentColor: '#EA580C',
    description:
      'Grabs the opponent by the face, leaps straight into the upper atmosphere until friction ignites them in roaring flames, and slams them headfirst into a volcanic crater.',
    unlockHint: 'Win 7 Matches or Deal 350+ Damage',
    milestoneCheck: (p) => p.matchesWon >= 7 || p.totalDamageDealt >= 350,
    milestoneProgress: (p) =>
      bestOfTwoProgress(
        makeProgress(p.matchesWon, 7, 'Wins'),
        makeProgress(p.totalDamageDealt, 350, 'DMG'),
      ),
  },
];

export function getFinalKoMilestoneProgress(
  ko: FinalKoSpec,
  profile: PlayerProfile,
): FinalKoMilestoneProgress {
  if (ko.milestoneProgress) {
    return ko.milestoneProgress(profile);
  }
  const done = ko.milestoneCheck(profile);
  return { current: done ? 1 : 0, target: 1, unitLabel: 'Goal', pct: done ? 100 : 0 };
}

const LEGACY_FINAL_KO_ALIASES: Record<string, FinalKoId> = {
  twin_phantom_rush: 'phantom_blitz',
  sovereign_verdict: 'thunder_sovereign',
};

export function normalizeFinalKoId(finalKoId?: string | null): FinalKoId | null {
  if (!finalKoId) return null;
  const mapped = LEGACY_FINAL_KO_ALIASES[finalKoId] ?? finalKoId;
  const found = FINAL_KO_CATALOG.find((k) => k.id === mapped);
  return found ? found.id : null;
}

export function normalizeFinalKoList(ids?: unknown): FinalKoId[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<FinalKoId>();
  for (const item of ids) {
    if (typeof item !== 'string') continue;
    const norm = normalizeFinalKoId(item);
    if (norm) seen.add(norm);
  }
  return Array.from(seen).slice(0, 32);
}

export function getFinalKoSpec(finalKoId?: string | null): FinalKoSpec | null {
  const norm = normalizeFinalKoId(finalKoId);
  if (!norm) return null;
  return FINAL_KO_CATALOG.find((k) => k.id === norm) ?? null;
}

export interface PlayerProfile {
  uid: string;
  displayName: string;
  titleTag: string;
  nameStyle?: NameStyleId;
  role?: GameRole;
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
  unlockedCharms: string[];
  equippedCharmId: string | null;
  unlockedFinalKos?: string[];
  equippedFinalKoId?: string | null;
  isBanned?: boolean;
  banReason?: string;
  adminNote?: string;
  lastSeenMs?: number;
  lastMode?: string;
}

export type ArenaThemePreset =
  | 'emerald_gold'
  | 'crimson_obsidian'
  | 'cyber_cobalt'
  | 'royal_violet'
  | 'solar_amber';

export type AnnouncementStyle = 'amber' | 'emerald' | 'crimson' | 'cyber' | 'royal';

export interface ArenaThemeSpec {
  id: ArenaThemePreset;
  label: string;
  description: string;
  swatchHex: string;
  accentHex: string;
  bgClass: string;
  overlayGradient: string;
  subtitleClass: string;
  primaryBtnClass: string;
}

export const ARENA_THEME_PRESETS: ArenaThemeSpec[] = [
  {
    id: 'emerald_gold',
    label: 'Emerald & Gold',
    description: 'Signature luxury emerald tabletop with warm brass accents',
    swatchHex: '#065F46',
    accentHex: '#F59E0B',
    bgClass: 'bg-[#0A1513]',
    overlayGradient:
      'linear-gradient(90deg, rgba(9,20,18,0.96) 0%, rgba(9,20,18,0.88) 44%, rgba(9,20,18,0.34) 76%, rgba(9,20,18,0.22) 100%)',
    subtitleClass: 'text-amber-400/95',
    primaryBtnClass: 'bg-amber-500 hover:bg-amber-400 text-[#13110C]',
  },
  {
    id: 'crimson_obsidian',
    label: 'Crimson Obsidian',
    description: 'High-stakes nocturnal crimson arena with ember highlights',
    swatchHex: '#7F1D1D',
    accentHex: '#FB7185',
    bgClass: 'bg-[#140A0D]',
    overlayGradient:
      'linear-gradient(90deg, rgba(20,10,13,0.96) 0%, rgba(28,11,16,0.88) 44%, rgba(20,10,13,0.36) 76%, rgba(20,10,13,0.22) 100%)',
    subtitleClass: 'text-rose-400/95',
    primaryBtnClass: 'bg-rose-500 hover:bg-rose-400 text-white',
  },
  {
    id: 'cyber_cobalt',
    label: 'Cyber Cobalt',
    description: 'Deep navy sapphire slate with crisp cyan telemetry edge',
    swatchHex: '#0C4A6E',
    accentHex: '#38BDF8',
    bgClass: 'bg-[#08121E]',
    overlayGradient:
      'linear-gradient(90deg, rgba(8,18,30,0.96) 0%, rgba(10,24,42,0.88) 44%, rgba(8,18,30,0.36) 76%, rgba(8,18,30,0.22) 100%)',
    subtitleClass: 'text-sky-400/95',
    primaryBtnClass: 'bg-sky-400 hover:bg-sky-300 text-slate-950',
  },
  {
    id: 'royal_violet',
    label: 'Royal Amethyst',
    description: 'Regal obsidian indigo stage with sovereign gold & violet rim',
    swatchHex: '#4C1D95',
    accentHex: '#C084FC',
    bgClass: 'bg-[#110C1D]',
    overlayGradient:
      'linear-gradient(90deg, rgba(17,12,29,0.96) 0%, rgba(23,15,40,0.88) 44%, rgba(17,12,29,0.36) 76%, rgba(17,12,29,0.22) 100%)',
    subtitleClass: 'text-violet-300/95',
    primaryBtnClass: 'bg-violet-500 hover:bg-violet-400 text-white',
  },
  {
    id: 'solar_amber',
    label: 'Solar Foundry',
    description: 'Warm charcoal bronze backdrop with molten amber gold CTAs',
    swatchHex: '#78350F',
    accentHex: '#FBBF24',
    bgClass: 'bg-[#16110A]',
    overlayGradient:
      'linear-gradient(90deg, rgba(22,17,10,0.96) 0%, rgba(30,21,11,0.88) 44%, rgba(22,17,10,0.36) 76%, rgba(22,17,10,0.22) 100%)',
    subtitleClass: 'text-amber-300/95',
    primaryBtnClass: 'bg-amber-400 hover:bg-amber-300 text-slate-950',
  },
];

export const ANNOUNCEMENT_STYLE_SPECS: Array<{
  id: AnnouncementStyle;
  label: string;
  boxClass: string;
  badgeClass: string;
  iconClass: string;
}> = [
  {
    id: 'amber',
    label: 'Amber Alert',
    boxClass: 'bg-amber-500/15 border-amber-400/40 text-amber-100',
    badgeClass: 'bg-amber-400 text-slate-950',
    iconClass: 'text-amber-400',
  },
  {
    id: 'emerald',
    label: 'Emerald Event',
    boxClass: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-100',
    badgeClass: 'bg-emerald-400 text-slate-950',
    iconClass: 'text-emerald-400',
  },
  {
    id: 'crimson',
    label: 'Crimson Urgent',
    boxClass: 'bg-rose-500/20 border-rose-400/45 text-rose-100',
    badgeClass: 'bg-rose-500 text-white',
    iconClass: 'text-rose-400',
  },
  {
    id: 'cyber',
    label: 'Cyber Patch',
    boxClass: 'bg-sky-500/15 border-sky-400/40 text-sky-100',
    badgeClass: 'bg-sky-400 text-slate-950',
    iconClass: 'text-sky-400',
  },
  {
    id: 'royal',
    label: 'Royal Decree',
    boxClass: 'bg-violet-500/20 border-violet-400/45 text-violet-100',
    badgeClass: 'bg-violet-400 text-slate-950',
    iconClass: 'text-violet-300',
  },
];

export function getArenaThemeSpec(preset?: string | null): ArenaThemeSpec {
  return ARENA_THEME_PRESETS.find((p) => p.id === preset) ?? ARENA_THEME_PRESETS[0];
}

export function getAnnouncementStyleSpec(style?: string | null) {
  return ANNOUNCEMENT_STYLE_SPECS.find((s) => s.id === style) ?? ANNOUNCEMENT_STYLE_SPECS[0];
}

const VALID_ROUND_MODIFIERS = new Set([
  'standard',
  'power_surge',
  'fortified',
  'vampiric',
  'golden_clash',
  'overcharge',
]);

export interface ArenaGlobalConfig {
  appTitle: string;
  appSubtitle: string;
  heroDescription: string;
  themePreset: ArenaThemePreset;
  announcementBanner: string;
  announcementBadge: string;
  announcementStyle: AnnouncementStyle;
  maintenanceMode: boolean;
  allowGuestCloudSync: boolean;
  voiceChatEnabled: boolean;
  friendsEnabled: boolean;
  leaderboardEnabled: boolean;
  defaultMaxHealth: number;
  defaultStartingCredits: number;
  defaultCreditsPerTurn: number;
  defaultTargetWins: number;
  defaultRoundModifier: 'standard' | 'power_surge' | 'fortified' | 'vampiric' | 'golden_clash' | 'overcharge';
  overwhelmChipDamage: number;
  counterMinDamage: number;
  counterMaxDamage: number;
  charmsEnabled: boolean;
  charmDropRatePct: number;
  strongMoveRarityBias: number;
  updatedBy: string;
  updatedAtMs: number;
}

export const DEFAULT_ARENA_GLOBAL_CONFIG: ArenaGlobalConfig = {
  appTitle: 'DiceFight',
  appSubtitle: 'Tactical Dice Combat Arena · Actions 1.1 to 4.5',
  heroDescription:
    'Roll the triangular shop die six times to unlock three decimal attacks, spend credits to upgrade stepped multi-dice skills, and duel against AI, locally, or online by room code.',
  themePreset: 'emerald_gold',
  announcementBanner: '',
  announcementBadge: 'ARENA LIVE',
  announcementStyle: 'amber',
  maintenanceMode: false,
  allowGuestCloudSync: true,
  voiceChatEnabled: true,
  friendsEnabled: true,
  leaderboardEnabled: true,
  defaultMaxHealth: 30,
  defaultStartingCredits: 3,
  defaultCreditsPerTurn: 3,
  defaultTargetWins: 3,
  defaultRoundModifier: 'standard',
  overwhelmChipDamage: 2,
  counterMinDamage: 2,
  counterMaxDamage: 4,
  charmsEnabled: true,
  charmDropRatePct: 35,
  strongMoveRarityBias: 70,
  updatedBy: '',
  updatedAtMs: 0,
};

export function sanitizeArenaGlobalConfig(input: Partial<ArenaGlobalConfig>): ArenaGlobalConfig {
  const rawTitle = String(input.appTitle ?? DEFAULT_ARENA_GLOBAL_CONFIG.appTitle).trim().slice(0, 40);
  const rawSubtitle = String(input.appSubtitle ?? DEFAULT_ARENA_GLOBAL_CONFIG.appSubtitle).trim().slice(0, 80);
  const rawHero = String(input.heroDescription ?? DEFAULT_ARENA_GLOBAL_CONFIG.heroDescription).trim().slice(0, 240);
  const rawBadge = String(input.announcementBadge ?? DEFAULT_ARENA_GLOBAL_CONFIG.announcementBadge).trim().slice(0, 28);
  const themePreset = ARENA_THEME_PRESETS.some((p) => p.id === input.themePreset)
    ? (input.themePreset as ArenaThemePreset)
    : DEFAULT_ARENA_GLOBAL_CONFIG.themePreset;
  const announcementStyle = ANNOUNCEMENT_STYLE_SPECS.some((s) => s.id === input.announcementStyle)
    ? (input.announcementStyle as AnnouncementStyle)
    : DEFAULT_ARENA_GLOBAL_CONFIG.announcementStyle;
  const defaultRoundModifier =
    typeof input.defaultRoundModifier === 'string' && VALID_ROUND_MODIFIERS.has(input.defaultRoundModifier)
      ? (input.defaultRoundModifier as ArenaGlobalConfig['defaultRoundModifier'])
      : DEFAULT_ARENA_GLOBAL_CONFIG.defaultRoundModifier;

  const counterMinDamage = Math.max(1, Math.min(4, Math.round(Number(input.counterMinDamage ?? 2))));
  const counterMaxDamage = Math.max(
    counterMinDamage,
    Math.min(6, Math.round(Number(input.counterMaxDamage ?? 4))),
  );

  return {
    appTitle: rawTitle || DEFAULT_ARENA_GLOBAL_CONFIG.appTitle,
    appSubtitle: rawSubtitle || DEFAULT_ARENA_GLOBAL_CONFIG.appSubtitle,
    heroDescription: rawHero || DEFAULT_ARENA_GLOBAL_CONFIG.heroDescription,
    themePreset,
    announcementBanner: String(input.announcementBanner ?? '').trim().slice(0, 180),
    announcementBadge: rawBadge || DEFAULT_ARENA_GLOBAL_CONFIG.announcementBadge,
    announcementStyle,
    maintenanceMode: Boolean(input.maintenanceMode),
    allowGuestCloudSync: input.allowGuestCloudSync !== false,
    voiceChatEnabled: input.voiceChatEnabled !== false,
    friendsEnabled: input.friendsEnabled !== false,
    leaderboardEnabled: input.leaderboardEnabled !== false,
    defaultMaxHealth: Math.max(20, Math.min(200, Math.round(Number(input.defaultMaxHealth ?? 30)))),
    defaultStartingCredits: Math.max(0, Math.min(20, Math.round(Number(input.defaultStartingCredits ?? 3)))),
    defaultCreditsPerTurn: Math.max(1, Math.min(10, Math.round(Number(input.defaultCreditsPerTurn ?? 3)))),
    defaultTargetWins: Math.max(1, Math.min(10, Math.round(Number(input.defaultTargetWins ?? 3)))),
    defaultRoundModifier,
    overwhelmChipDamage: Math.max(1, Math.min(4, Math.round(Number(input.overwhelmChipDamage ?? 2)))),
    counterMinDamage,
    counterMaxDamage,
    charmsEnabled: input.charmsEnabled !== false,
    charmDropRatePct: Math.max(0, Math.min(100, Math.round(Number(input.charmDropRatePct ?? 35)))),
    strongMoveRarityBias: Math.max(0, Math.min(100, Math.round(Number(input.strongMoveRarityBias ?? 70)))),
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
    description: 'Win 3 or more opening coin tosses.',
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

export function sanitizeAvatarId(raw: string, allowAdminExclusive = true): AvatarId {
  const opt = AVATAR_OPTIONS.find((a) => a.id === raw);
  if (!opt) return 'dice';
  if (opt.adminOnly && !allowAdminExclusive) return 'crown';
  return opt.id;
}

export function createDefaultProfile(params: {
  uid: string;
  displayName?: string;
  accountType: AccountType;
  avatarId?: AvatarId;
  role?: GameRole;
  nameStyle?: NameStyleId;
}): PlayerProfile {
  const fallback = params.accountType === 'guest' ? 'Guest Duelist' : 'Arena Duelist';
  const role = sanitizeRole(params.role);
  return {
    uid: params.uid,
    displayName: sanitizeDisplayName(params.displayName ?? '', fallback),
    titleTag: params.accountType === 'guest' ? 'Arena Challenger' : 'Brass Tactician',
    nameStyle: sanitizeNameStyle(params.nameStyle),
    role,
    avatarId: sanitizeAvatarId(
      params.avatarId ?? (params.accountType === 'guest' ? 'dice' : 'crown'),
      role === 'admin',
    ),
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
    unlockedCharms: [],
    equippedCharmId: null,
    unlockedFinalKos: [],
    equippedFinalKoId: null,
    isBanned: false,
    banReason: '',
    adminNote: '',
    lastSeenMs: Date.now(),
    lastMode: 'lobby',
  };
}

export function buildMaxedProfileStats(
  base: PlayerProfile,
  displayNameOverride?: string,
  options?: { asAdminOwner?: boolean; preserveEquipped?: boolean },
): PlayerProfile {
  const asAdminOwner = options?.asAdminOwner ?? base.role === 'admin';
  const preserve = options?.preserveEquipped === true;
  const resolvedCharm = preserve
    ? (base.equippedCharmId ?? null)
    : (base.equippedCharmId ?? 'apex_crown');
  const resolvedFinalKo = preserve
    ? (base.equippedFinalKoId ?? null)
    : (base.equippedFinalKoId ?? 'solar_guillotine');

  return {
    ...base,
    displayName: displayNameOverride ? sanitizeDisplayName(displayNameOverride, base.displayName) : base.displayName,
    titleTag:
      preserve && base.titleTag && base.titleTag !== 'Arena Challenger'
        ? base.titleTag
        : asAdminOwner
        ? 'Supreme Admin'
        : 'Grand Tactician',
    nameStyle:
      preserve && base.nameStyle && base.nameStyle !== 'default'
        ? sanitizeNameStyle(base.nameStyle)
        : asAdminOwner
        ? 'royal'
        : sanitizeNameStyle(base.nameStyle ?? 'gold'),
    role: asAdminOwner ? 'admin' : sanitizeRole(base.role),
    avatarId:
      preserve && base.avatarId && base.avatarId !== 'dice'
        ? sanitizeAvatarId(base.avatarId, asAdminOwner)
        : asAdminOwner
        ? 'sovereign'
        : sanitizeAvatarId(base.avatarId, false),
    isPublic: true,
    rating: Math.max(base.rating, 2950),
    matchesPlayed: Math.max(base.matchesPlayed, 128),
    matchesWon: Math.max(base.matchesWon, 118),
    matchesLost: Math.max(base.matchesLost, 10),
    kills: Math.max(base.kills, 354),
    deaths: Math.max(base.deaths, 32),
    clashesPlayed: Math.max(base.clashesPlayed, 712),
    clashesWon: Math.max(base.clashesWon, 540),
    clashesParried: Math.max(base.clashesParried, 96),
    totalDamageDealt: Math.max(base.totalDamageDealt, 4920),
    totalDamageBlocked: Math.max(base.totalDamageBlocked, 1340),
    totalHealed: Math.max(base.totalHealed, 640),
    biggestRoll: Math.max(base.biggestRoll, 24),
    bestWinStreak: Math.max(base.bestWinStreak, 24),
    currentWinStreak: Math.max(base.currentWinStreak, 12),
    coinTossWins: Math.max(base.coinTossWins, 92),
    coinTossTotal: Math.max(base.coinTossTotal, 128),
    favoriteSkill: base.favoriteSkill && base.favoriteSkill !== '0.0' ? base.favoriteSkill : '4.1',
    unlockedBadges: CAREER_BADGES.map((b) => b.id),
    unlockedCharms: CHARM_CATALOG.map((c) => c.id),
    equippedCharmId: resolvedCharm,
    unlockedFinalKos: FINAL_KO_CATALOG.map((k) => k.id),
    equippedFinalKoId: resolvedFinalKo,
    isBanned: false,
  };
}

export const OWNER_DISPLAY_NAME = 'Krishna';

export function isOwnerChampProfile(profile: PlayerProfile): boolean {
  const lower = profile.displayName.trim().toLowerCase();
  return (
    profile.uid === 'owner_minecraft132985' ||
    profile.role === 'admin' ||
    lower === 'krishna' ||
    lower.startsWith('minecraft132985')
  );
}

export const OWNER_LEADERBOARD_SEED: PlayerProfile = buildMaxedProfileStats(
  createDefaultProfile({
    uid: 'owner_minecraft132985',
    displayName: OWNER_DISPLAY_NAME,
    accountType: 'google',
    avatarId: 'sovereign',
    role: 'admin',
    nameStyle: 'royal',
  }),
  OWNER_DISPLAY_NAME,
  { asAdminOwner: true },
);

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

export function evaluateUnlockedCharms(
  profile: PlayerProfile,
  options: {
    won?: boolean;
    charmsEnabled?: boolean;
    charmDropRatePct?: number;
    rng?: () => number;
  } = {},
): string[] {
  const existing = new Set(profile.unlockedCharms ?? []);
  if (options.charmsEnabled === false) {
    return Array.from(existing).slice(0, 24);
  }

  for (const charm of CHARM_CATALOG) {
    if (charm.milestoneCheck(profile)) {
      existing.add(charm.id);
    }
  }

  // Periodic Charm Drop when winning a match
  const dropRate = Math.max(0, Math.min(100, options.charmDropRatePct ?? 35)) / 100;
  if (options.won && dropRate > 0) {
    const locked = CHARM_CATALOG.filter((c) => !existing.has(c.id));
    if (locked.length > 0) {
      const rng = options.rng ?? Math.random;
      if (rng() < dropRate) {
        const picked = locked[Math.floor(rng() * locked.length)];
        if (picked) existing.add(picked.id);
      }
    }
  }

  return Array.from(existing).slice(0, 24);
}

export function evaluateUnlockedFinalKos(profile: PlayerProfile): string[] {
  const existing = new Set(profile.unlockedFinalKos ?? []);
  for (const ko of FINAL_KO_CATALOG) {
    if (ko.milestoneCheck(profile)) {
      existing.add(ko.id);
    }
  }
  return Array.from(existing).slice(0, 32);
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
  charmsEnabled?: boolean;
  charmDropRatePct?: number;
  rng?: () => number;
}

export interface AppliedMatchResult {
  nextProfile: PlayerProfile;
  historyEntry: MatchHistoryEntry;
  ratingDelta: number;
  newlyUnlockedBadges: BadgeSpec[];
  newlyUnlockedCharms: CharmSpec[];
  newlyUnlockedFinalKos: FinalKoSpec[];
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
    unlockedCharms: [...(profile.unlockedCharms ?? [])],
    equippedCharmId: profile.equippedCharmId ?? null,
    unlockedFinalKos: [...(profile.unlockedFinalKos ?? [])],
    equippedFinalKoId: profile.equippedFinalKoId ?? null,
  };

  const prevSet = new Set(profile.unlockedBadges);
  const nextBadges = evaluateUnlockedBadges(candidate);
  candidate.unlockedBadges = nextBadges;

  const prevCharmSet = new Set(profile.unlockedCharms ?? []);
  const nextCharms = evaluateUnlockedCharms(candidate, {
    won: payload.won,
    charmsEnabled: payload.charmsEnabled,
    charmDropRatePct: payload.charmDropRatePct,
    rng: payload.rng,
  });
  candidate.unlockedCharms = nextCharms;
  if (!candidate.equippedCharmId && prevCharmSet.size === 0 && nextCharms.length > 0) {
    candidate.equippedCharmId = nextCharms[0];
  }

  const prevKoSet = new Set(profile.unlockedFinalKos ?? []);
  const nextKos = evaluateUnlockedFinalKos(candidate);
  candidate.unlockedFinalKos = nextKos;
  if (!candidate.equippedFinalKoId && prevKoSet.size === 0 && nextKos.length > 0) {
    candidate.equippedFinalKoId = nextKos[0];
  }

  const newlyUnlockedBadges = CAREER_BADGES.filter(
    (b) => nextBadges.includes(b.id) && !prevSet.has(b.id),
  );
  const newlyUnlockedCharms = CHARM_CATALOG.filter(
    (c) => nextCharms.includes(c.id) && !prevCharmSet.has(c.id),
  );
  const newlyUnlockedFinalKos = FINAL_KO_CATALOG.filter(
    (k) => nextKos.includes(k.id) && !prevKoSet.has(k.id),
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
    newlyUnlockedCharms,
    newlyUnlockedFinalKos,
  };
}

export const RIVAL_LEADERBOARD_NPCS: PlayerProfile[] = [
  {
    uid: 'npc_kael',
    displayName: 'Ironclad Kael',
    titleTag: 'Apex Champion',
    nameStyle: 'gold',
    role: 'vip',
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
    unlockedCharms: ['lucky_clover', 'gilded_coin', 'crimson_edge'],
    equippedCharmId: 'crimson_edge',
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
    unlockedCharms: ['lucky_clover', 'emerald_vial'],
    equippedCharmId: 'emerald_vial',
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
    unlockedCharms: ['iron_aegis'],
    equippedCharmId: 'iron_aegis',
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
    unlockedCharms: ['lucky_clover'],
    equippedCharmId: 'lucky_clover',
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

  // Ensure minecraft132985@gmail.com maxed champion is present at #1 unless already represented by live cloud/active doc
  const hasLiveOwner = Array.from(byUid.values()).some((p) => isOwnerChampProfile(p));
  if (!hasLiveOwner) {
    byUid.set(OWNER_LEADERBOARD_SEED.uid, OWNER_LEADERBOARD_SEED);
  }

  return Array.from(byUid.values()).sort((a, b) => {
    if (b.rating !== a.rating) return b.rating - a.rating;
    const kdDiff = computeKdRatio(b.kills, b.deaths) - computeKdRatio(a.kills, a.deaths);
    if (Math.abs(kdDiff) > 0.001) return kdDiff;
    return b.kills - a.kills;
  });
}
