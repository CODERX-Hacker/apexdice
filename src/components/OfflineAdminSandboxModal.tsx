import React, { useMemo, useState } from 'react';
import {
  Check,
  Coins,
  Dices,
  Flame,
  Heart,
  Play,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {
  adminAdjustCredits,
  adminAdjustHp,
  adminGrantAndEquipSkill,
  adminSetCharm,
  adminSetFinalKo,
  adminSetRoundModifier,
  adminSetWins,
  adminSkipToPhase,
  adminUnequipSkill,
  adminUnlockAllSkills,
  OfflineAdminCheats,
} from '../game/adminSandbox';
import { ATTACK_CATALOG, ROUND_MODIFIERS, STARTER_ATTACK } from '../game/catalog';
import { CHARM_CATALOG, FINAL_KO_CATALOG, FinalKoId } from '../game/profileStats';
import { AttackClass, AttackLevel, GameState, SeatId } from '../game/types';

interface OfflineAdminSandboxModalProps {
  open: boolean;
  canAccess?: boolean;
  defaultSeat?: SeatId;
  gameState: GameState;
  cheats: OfflineAdminCheats;
  onClose: () => void;
  onUpdateState: (next: GameState) => void;
  onUpdateCheats: (next: OfflineAdminCheats) => void;
  onTriggerFinalKo: (killerSeat: SeatId, koId: FinalKoId) => void;
  onRestartMatch: () => void;
}

type SandboxTab = 'powers' | 'skills' | 'cosmetics';
type SkillClassFilter = 'All' | AttackClass;

const CLASS_FILTERS: SkillClassFilter[] = ['All', 'Strike', 'Overwhelm', 'Crit', 'Counter', 'Vital'];
const DICE_FACE_OPTIONS: Array<{ value: number | null; label: string }> = [
  { value: null, label: 'Auto' },
  { value: 1, label: '1' },
  { value: 2, label: '2' },
  { value: 3, label: '3' },
  { value: 4, label: '4' },
  { value: 5, label: '5' },
  { value: 6, label: '6' },
];

export const OfflineAdminSandboxModal: React.FC<OfflineAdminSandboxModalProps> = ({
  open,
  canAccess = true,
  defaultSeat = 'p1',
  gameState,
  cheats,
  onClose,
  onUpdateState,
  onUpdateCheats,
  onTriggerFinalKo,
  onRestartMatch,
}) => {
  const [tab, setTab] = useState<SandboxTab>('powers');
  const [seat, setSeat] = useState<SeatId>(defaultSeat);
  const [skillLevel, setSkillLevel] = useState<AttackLevel>(2);
  const [skillQuery, setSkillQuery] = useState('');
  const [classFilter, setClassFilter] = useState<SkillClassFilter>('All');

  // Sync seat with defaultSeat when modal opens or online seat changes
  React.useEffect(() => {
    if (open && defaultSeat) {
      setSeat(defaultSeat);
    }
  }, [open, defaultSeat]);

  const allSkills = useMemo(() => [STARTER_ATTACK, ...ATTACK_CATALOG], []);

  const filteredSkills = useMemo(() => {
    const q = skillQuery.trim().toLowerCase();
    return allSkills.filter((spec) => {
      if (classFilter !== 'All' && spec.attackClass !== classFilter) return false;
      if (!q) return true;
      return (
        spec.name.toLowerCase().includes(q) ||
        spec.code.toLowerCase().includes(q) ||
        spec.role.toLowerCase().includes(q) ||
        spec.attackClass.toLowerCase().includes(q)
      );
    });
  }, [allSkills, classFilter, skillQuery]);

  if (!open || !canAccess) return null;

  const targetPlayer = gameState.players[seat];
  const equippedCharmId = gameState.activeCharms?.[seat] ?? null;
  const equippedKoId = gameState.activeFinalKos?.[seat] ?? null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Admin Sandbox"
      data-testid="offline-admin-sandbox-modal"
      className="fixed inset-0 z-[58] bg-slate-950/60 backdrop-blur-[2px] flex justify-end"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg h-full bg-slate-950 border-l border-slate-800 text-slate-100 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-800 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-white tracking-tight truncate">
              Admin Sandbox
            </h2>
            <p className="text-xs text-amber-400 font-medium mt-0.5 truncate">
              {gameState.mode === 'online'
                ? 'Online PvP Match · Realtime Arena Sync'
                : gameState.mode === 'ai'
                ? 'Vs Robot AI Match'
                : gameState.mode === 'local'
                ? 'Local 2P Match'
                : 'Demo Tutor Match'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Admin Sandbox"
            data-testid="close-offline-admin-sandbox-btn"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Target Seat Selector + Live Readout */}
        <div className="px-5 py-3 border-b border-slate-800/80 bg-slate-900/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-900 border border-slate-800">
            <button
              type="button"
              data-testid="sandbox-target-p1"
              onClick={() => setSeat('p1')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                seat === 'p1' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              {gameState.players.p1.name}
            </button>
            <button
              type="button"
              data-testid="sandbox-target-p2"
              onClick={() => setSeat('p2')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                seat === 'p2' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              {gameState.players.p2.name}
            </button>
          </div>

          <div
            data-testid="sandbox-target-stats"
            className="flex items-center gap-2 text-xs font-mono text-slate-300 tabular-nums"
          >
            <span>HP {targetPlayer.hp}/{targetPlayer.maxHp}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>{targetPlayer.credits} CR</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>{targetPlayer.wins}/{gameState.config.targetWins} KOs</span>
          </div>
        </div>

        {/* Segmented Navigation Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-800 shrink-0">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
            <button
              type="button"
              data-testid="sandbox-tab-powers"
              onClick={() => setTab('powers')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'powers' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              Powers
            </button>
            <button
              type="button"
              data-testid="sandbox-tab-skills"
              onClick={() => setTab('skills')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'skills' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Swords className="w-3.5 h-3.5" aria-hidden="true" />
              Skills ({targetPlayer.activeSkills.length}/3)
            </button>
            <button
              type="button"
              data-testid="sandbox-tab-cosmetics"
              onClick={() => setTab('cosmetics')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'cosmetics' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Charms & KOs
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {tab === 'powers' && (
            <>
              {/* HP Controls */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
                    Health ({targetPlayer.name})
                  </span>
                  <span className="font-mono text-slate-400 tabular-nums">
                    {targetPlayer.hp} / {targetPlayer.maxHp} HP
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    data-testid="sandbox-hp-full"
                    onClick={() => onUpdateState(adminAdjustHp(gameState, seat, 0, 'full'))}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-emerald-300 whitespace-nowrap cursor-pointer"
                  >
                    Full Heal
                  </button>
                  <button
                    type="button"
                    data-testid="sandbox-hp-plus10"
                    onClick={() => onUpdateState(adminAdjustHp(gameState, seat, 10, 'delta'))}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
                  >
                    +10 HP
                  </button>
                  <button
                    type="button"
                    data-testid="sandbox-hp-1"
                    onClick={() => onUpdateState(adminAdjustHp(gameState, seat, 1, 'set'))}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-rose-300 whitespace-nowrap cursor-pointer"
                  >
                    Set 1 HP
                  </button>
                  <button
                    type="button"
                    data-testid="sandbox-hp-99"
                    onClick={() => onUpdateState(adminAdjustHp(gameState, seat, 99, 'set'))}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-amber-300 whitespace-nowrap cursor-pointer"
                  >
                    Set 99 HP
                  </button>
                </div>
              </section>

              {/* Credits Controls */}
              <section className="space-y-2.5 pt-4 border-t border-slate-800/80">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <Coins className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    Credits ({targetPlayer.name})
                  </span>
                  <span className="font-mono text-slate-400 tabular-nums">{targetPlayer.credits} CR</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    data-testid="sandbox-cr-plus10"
                    onClick={() => onUpdateState(adminAdjustCredits(gameState, seat, 10, 'add'))}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-amber-300 whitespace-nowrap cursor-pointer"
                  >
                    +10 CR
                  </button>
                  <button
                    type="button"
                    data-testid="sandbox-cr-plus50"
                    onClick={() => onUpdateState(adminAdjustCredits(gameState, seat, 50, 'add'))}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-amber-300 whitespace-nowrap cursor-pointer"
                  >
                    +50 CR
                  </button>
                  <button
                    type="button"
                    data-testid="sandbox-cr-plus500"
                    onClick={() => onUpdateState(adminAdjustCredits(gameState, seat, 500, 'add'))}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-amber-200 whitespace-nowrap cursor-pointer"
                  >
                    +500 CR
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateState(adminAdjustCredits(gameState, seat, 0, 'set'))}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-400 whitespace-nowrap cursor-pointer"
                  >
                    Reset 0
                  </button>
                </div>
              </section>

              {/* KO Round Score */}
              <section className="space-y-2.5 pt-4 border-t border-slate-800/80">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    KO Wins ({targetPlayer.name})
                  </span>
                  <span className="font-mono text-slate-400 tabular-nums">
                    {targetPlayer.wins} / {gameState.config.targetWins}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateState(adminSetWins(gameState, seat, targetPlayer.wins - 1))}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 whitespace-nowrap cursor-pointer"
                  >
                    -1 Win
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateState(adminSetWins(gameState, seat, targetPlayer.wins + 1))}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
                  >
                    +1 Win
                  </button>
                  <button
                    type="button"
                    data-testid="sandbox-match-point"
                    onClick={() =>
                      onUpdateState(adminSetWins(gameState, seat, Math.max(0, gameState.config.targetWins - 1)))
                    }
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-amber-300 whitespace-nowrap cursor-pointer"
                  >
                    Set Match Point
                  </button>
                </div>
              </section>

              {/* Combat Toggles (God Mode & One-Hit KO) */}
              <section className="space-y-2.5 pt-4 border-t border-slate-800/80">
                <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  Combat Overrides ({targetPlayer.name})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(() => {
                    const godActive = seat === 'p1' ? cheats.godModeP1 : Boolean(cheats.godModeP2);
                    const ohkoActive = seat === 'p1' ? cheats.oneHitKoP1 : Boolean(cheats.oneHitKoP2);
                    return (
                      <>
                        <button
                          type="button"
                          data-testid="sandbox-toggle-godmode"
                          onClick={() =>
                            onUpdateCheats(
                              seat === 'p1'
                                ? { ...cheats, godModeP1: !cheats.godModeP1 }
                                : { ...cheats, godModeP2: !cheats.godModeP2 },
                            )
                          }
                          className={`flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                            godActive
                              ? 'bg-emerald-950/60 border-emerald-500/70 text-emerald-200'
                              : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-semibold">God Mode</div>
                            <div className="text-[11px] text-slate-400">Zero HP loss</div>
                          </div>
                          <span className="font-mono text-[11px] font-bold">
                            {godActive ? 'ON' : 'OFF'}
                          </span>
                        </button>

                        <button
                          type="button"
                          data-testid="sandbox-toggle-ohko"
                          onClick={() =>
                            onUpdateCheats(
                              seat === 'p1'
                                ? { ...cheats, oneHitKoP1: !cheats.oneHitKoP1 }
                                : { ...cheats, oneHitKoP2: !cheats.oneHitKoP2 },
                            )
                          }
                          className={`flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                            ohkoActive
                              ? 'bg-rose-950/60 border-rose-500/70 text-rose-200'
                              : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-semibold">One-Hit KO</div>
                            <div className="text-[11px] text-slate-400">Win clash = instant KO</div>
                          </div>
                          <span className="font-mono text-[11px] font-bold">
                            {ohkoActive ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      </>
                    );
                  })()}
                </div>
              </section>

              {/* Force Next Dice Roll */}
              <section className="space-y-2.5 pt-4 border-t border-slate-800/80">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <Dices className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    Force Dice Roll ({targetPlayer.name})
                  </span>
                  <span className="font-mono text-slate-400">
                    {(seat === 'p1' ? cheats.forcedRollP1 : cheats.forcedRollP2) ?? 'Random'}
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {DICE_FACE_OPTIONS.map((opt) => {
                    const current = seat === 'p1' ? cheats.forcedRollP1 : cheats.forcedRollP2;
                    const active = current === opt.value;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        data-testid={`sandbox-dice-${opt.label.toLowerCase()}`}
                        onClick={() =>
                          onUpdateCheats(
                            seat === 'p1'
                              ? { ...cheats, forcedRollP1: opt.value }
                              : { ...cheats, forcedRollP2: opt.value },
                          )
                        }
                        className={`py-2 rounded-lg text-xs font-mono font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Round Modifier */}
              <section className="space-y-2.5 pt-4 border-t border-slate-800/80">
                <div className="text-xs font-semibold text-slate-200">Arena Round Modifier</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ROUND_MODIFIERS.map((mod) => {
                    const active = gameState.roundModifier === mod.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => onUpdateState(adminSetRoundModifier(gameState, mod.id))}
                        className={`px-3 py-2 rounded-lg border text-left text-xs font-semibold transition-colors cursor-pointer truncate ${
                          active
                            ? 'bg-amber-500/15 border-amber-500 text-amber-200'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {mod.name}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Match Flow Shortcuts */}
              <section className="space-y-2.5 pt-4 border-t border-slate-800/80">
                <div className="text-xs font-semibold text-slate-200">Match Flow</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="sandbox-skip-battle"
                    onClick={() => {
                      onUpdateState(adminSkipToPhase(gameState, 'battle'));
                      onClose();
                    }}
                    className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    Jump to Battle
                  </button>
                  <button
                    type="button"
                    data-testid="sandbox-open-shop"
                    onClick={() => {
                      onUpdateState(adminSkipToPhase(gameState, 'shop'));
                      onClose();
                    }}
                    className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
                  >
                    Open Shop
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onRestartMatch();
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Restart Match
                  </button>
                </div>
              </section>
            </>
          )}

          {tab === 'skills' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center p-1 rounded-lg bg-slate-900 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSkillLevel(1)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      skillLevel === 1 ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Equip Lv.1
                  </button>
                  <button
                    type="button"
                    onClick={() => setSkillLevel(2)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      skillLevel === 2 ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Equip Lv.2 Max
                  </button>
                </div>
                <button
                  type="button"
                  data-testid="sandbox-unlock-all-skills"
                  onClick={() => onUpdateState(adminUnlockAllSkills(gameState, seat))}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-amber-300 whitespace-nowrap cursor-pointer"
                >
                  Unlock All {ATTACK_CATALOG.length} (Lv.2)
                </button>
              </div>

              {/* Search & Class Filter */}
              <div className="space-y-2">
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={skillQuery}
                    onChange={(e) => setSkillQuery(e.target.value)}
                    placeholder="Search favorite skill by name, code, or class..."
                    aria-label="Search skills"
                    className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {CLASS_FILTERS.map((cls) => (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => setClassFilter(cls)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        classFilter === cls
                          ? 'bg-slate-800 text-white border border-slate-600'
                          : 'text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      {cls}
                    </button>
                  ))}
                </div>
              </div>

              {/* Skills List */}
              <div className="divide-y divide-slate-800/80 border-t border-b border-slate-800">
                {filteredSkills.map((spec) => {
                  const isActive = targetPlayer.activeSkills.includes(spec.code);
                  const owned = targetPlayer.attacks.find((a) => a.code === spec.code);
                  const levelSpec = spec.levels[skillLevel - 1];
                  return (
                    <div
                      key={spec.code}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {spec.name}{' '}
                          <span className="font-mono text-slate-400 font-normal">
                            · {spec.code} · {spec.attackClass} · {levelSpec.formulaLabel}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {levelSpec.effectSummary}
                          {owned ? ` · Owned Lv.${owned.level}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid={`sandbox-equip-skill-${spec.code}`}
                        onClick={() =>
                          onUpdateState(
                            isActive
                              ? adminUnequipSkill(gameState, seat, spec.code)
                              : adminGrantAndEquipSkill(gameState, seat, spec.code, skillLevel),
                          )
                        }
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isActive
                            ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                            : 'bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200'
                        }`}
                      >
                        {isActive && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                        {isActive ? 'Equipped' : `Equip Lv.${skillLevel}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'cosmetics' && (
            <>
              {/* Charms */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-200">
                    Equip Match Charm ({targetPlayer.name})
                  </h3>
                  {equippedCharmId && (
                    <button
                      type="button"
                      onClick={() => onUpdateState(adminSetCharm(gameState, seat, null))}
                      className="text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      Clear Charm
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CHARM_CATALOG.map((charm) => {
                    const active = equippedCharmId === charm.id;
                    return (
                      <button
                        key={charm.id}
                        type="button"
                        data-testid={`sandbox-charm-${charm.id}`}
                        onClick={() =>
                          onUpdateState(adminSetCharm(gameState, seat, active ? null : charm.id))
                        }
                        className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500/15 border-amber-500 text-white'
                            : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-xs font-semibold truncate">{charm.name}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                          {charm.shortPerk}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Final KO Finishers — Equip OR Trigger Live Instantly! */}
              <section className="space-y-2.5 pt-4 border-t border-slate-800/80">
                <div>
                  <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    Final KO Finishers ({targetPlayer.name})
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Equip any finisher for this match or trigger it live right now.
                  </p>
                </div>

                <div className="divide-y divide-slate-800/80 border-t border-b border-slate-800">
                  {FINAL_KO_CATALOG.map((ko) => {
                    const isEquipped = equippedKoId === ko.id;
                    return (
                      <div key={ko.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {ko.name}{' '}
                            <span className="font-normal text-slate-400">· {ko.subtitle}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            data-testid={`sandbox-equip-ko-${ko.id}`}
                            onClick={() => onUpdateState(adminSetFinalKo(gameState, seat, ko.id))}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                              isEquipped
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200'
                            }`}
                          >
                            {isEquipped ? 'Armed' : 'Equip'}
                          </button>
                          <button
                            type="button"
                            data-testid={`sandbox-play-ko-${ko.id}`}
                            onClick={() => {
                              onClose();
                              onTriggerFinalKo(seat, ko.id);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap cursor-pointer"
                          >
                            <Play className="w-3 h-3" aria-hidden="true" />
                            Play Now
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
