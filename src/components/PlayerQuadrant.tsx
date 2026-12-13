import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Flame,
  FlaskConical,
  Lock,
  Shield,
  Sword,
  Trophy,
} from 'lucide-react';
import { ATTACK_CLASS_META, getAttackSpec, MAX_ACTIVE_SKILLS } from '../game/catalog';
import {
  formatKdRatio,
  getArenaRankFromRating,
  getNameStyleSpec,
  getRoleSpec,
  PlayerProfile,
} from '../game/profileStats';
import { HandItemKind, OwnedAttack, PlayerState, SeatId, TurnPhase } from '../game/types';
import { AvatarEmblem } from './AvatarEmblem';

interface QuadrantBoardProps {
  p1: PlayerState;
  p2: PlayerState;
  p1Profile?: PlayerProfile | null;
  targetWins: number;
  phase: TurnPhase;
  selectedAttacks: Record<SeatId, string>;
  readyForClash: Record<SeatId, boolean>;
  canInteractP1: boolean;
  canInteractP2: boolean;
  hideP1Choice?: boolean;
  hideP2Choice?: boolean;
  coachHighlightCode?: string;
  hitSeat: SeatId | null;
  p1Speaking?: boolean;
  p2Speaking?: boolean;
  onSelectAttack: (seat: SeatId, code: string) => void;
  onLockReady?: (seat: SeatId) => void;
}

function SkillIcon({ kind, className = 'w-3.5 h-3.5' }: { kind: HandItemKind; className?: string }) {
  if (kind === 'shield') {
    return (
      <span className="inline-flex items-center gap-0.5 text-sky-600 shrink-0" title="Shield Block">
        <Shield className={className} aria-hidden="true" />
      </span>
    );
  }
  if (kind === 'heal') {
    return (
      <span className="inline-flex items-center gap-0.5 text-emerald-600 shrink-0" title="Potion + Shield">
        <FlaskConical className={className} aria-hidden="true" />
        <Shield className={className} aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 text-rose-600 shrink-0" title="Sword Attack">
      <Sword className={className} aria-hidden="true" />
    </span>
  );
}

interface UpperVitalQuadrantProps {
  player: PlayerState;
  profile?: PlayerProfile | null;
  quadLabel: 'Q1' | 'Q2';
  side: 'left' | 'right';
  targetWins: number;
  isReady: boolean;
  phase: TurnPhase;
  justHit: boolean;
  isSpeaking?: boolean;
}

const UpperVitalQuadrant: React.FC<UpperVitalQuadrantProps> = ({
  player,
  profile,
  quadLabel,
  side,
  targetWins,
  isReady,
  phase,
  justHit,
  isSpeaking = false,
}) => {
  const [ghostHp, setGhostHp] = useState(player.hp);

  useEffect(() => {
    const timer = setTimeout(() => setGhostHp(player.hp), 340);
    return () => clearTimeout(timer);
  }, [player.hp]);

  const hpPct = Math.max(0, Math.min(100, (player.hp / Math.max(1, player.maxHp)) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (ghostHp / Math.max(1, player.maxHp)) * 100));
  const isLeft = side === 'left';
  const barColor = isLeft ? 'bg-amber-500' : 'bg-rose-600';
  const streakBonus = player.streak >= 3 ? 2 : player.streak === 2 ? 1 : 0;
  const profileRank = profile ? getArenaRankFromRating(profile.rating) : null;
  const roleSpec = profile ? getRoleSpec(profile.role) : null;
  const nameStyleSpec = profile ? getNameStyleSpec(profile.nameStyle) : null;

  return (
    <section
      aria-label={`${player.name} Vitals (${quadLabel})`}
      data-testid={`quadrant-${quadLabel.toLowerCase()}`}
      className={`p-4 sm:p-5 bg-white transition-colors ${justHit ? 'animate-hit-shake bg-rose-50/70' : ''}`}
    >
      {/* LEFT = Credits & Player Identity | TOP-RIGHT = Health Left & Max Health */}
      <div className="flex items-start justify-between gap-4">
        {/* LEFT SIDE: Player Name, Wins, Credits */}
        <div className="space-y-2.5 min-w-0">
          <div>
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-xs font-bold text-slate-400">{quadLabel}</span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              {profile && <AvatarEmblem avatarId={profile.avatarId} size="xs" />}
              <h2
                className={`font-display text-lg sm:text-xl font-extrabold truncate ${
                  nameStyleSpec ? nameStyleSpec.lightClass : 'text-slate-900'
                }`}
              >
                {player.name}
              </h2>
              {roleSpec && roleSpec.id !== 'player' && (
                <span
                  title={roleSpec.powerSummary}
                  className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold shrink-0 ${roleSpec.badgeLightClass}`}
                >
                  {roleSpec.shortTag}
                </span>
              )}
              {isSpeaking && (
                <span
                  data-testid={`${player.id}-speaking-indicator`}
                  title={`${player.name} is speaking`}
                  aria-label={`${player.name} is speaking`}
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-400 shrink-0"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                  <span className="text-[9px] font-mono font-extrabold text-emerald-700">MIC</span>
                </span>
              )}
            </div>
            {profile && profileRank && (
              <div className="text-[11px] font-mono text-slate-500 mt-0.5 truncate tabular-nums">
                <span className={`font-bold ${profileRank.textClass}`}>{profileRank.name}</span> ·{' '}
                {formatKdRatio(profile.kills, profile.deaths)} K/D · {profile.rating} MMR
              </div>
            )}
            <div className="text-xs mt-0.5 flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1 font-mono font-semibold text-slate-700 tabular-nums"
                aria-label={`Winning points: ${player.wins} of ${targetWins}`}
              >
                <Trophy className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                {player.wins}/{targetWins} KOs
              </span>
              {phase === 'attack_select' && (
                <>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span
                    className={`font-semibold ${
                      isReady ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {isReady ? 'Ready ✓' : 'Choosing skill'}
                  </span>
                </>
              )}
              {streakBonus > 0 && (
                <>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono font-bold text-orange-600">
                    <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                    Streak {player.streak} (+{streakBonus})
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Credits clearly positioned on the LEFT */}
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-300 px-3 py-1.5">
            <Coins className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold text-amber-900/80">Credits</span>
            <span
              data-testid={`${player.id}-credits`}
              className="font-mono text-base font-extrabold text-slate-900 tabular-nums"
            >
              {player.credits} CR
            </span>
          </div>
        </div>

        {/* TOP-RIGHT SIDE: Health Left & Max Health */}
        <div className="text-right shrink-0 space-y-1.5 min-w-[155px] sm:min-w-[190px]">
          <div className="text-xs font-semibold text-slate-500">Health Left / Max Health</div>
          <div className="font-mono tabular-nums leading-none">
            <span
              data-testid={`${player.id}-hp`}
              className="text-2xl sm:text-3xl font-extrabold text-slate-900"
            >
              {player.hp}
            </span>
            <span className="text-sm font-semibold text-slate-500"> / {player.maxHp} HP</span>
          </div>

          {/* Crisp Health Bar */}
          <div className="relative h-3 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-rose-300 transition-all duration-300"
              style={{ width: `${ghostPct}%` }}
            />
            <div
              className={`absolute inset-y-0 left-0 ${barColor} transition-all duration-150`}
              style={{ width: `${hpPct}%` }}
            />
          </div>
        </div>
      </div>
    </section>
  );
};

interface LowerActionQuadrantProps {
  player: PlayerState;
  seat: SeatId;
  quadLabel: 'Q3' | 'Q4';
  side: 'left' | 'right';
  phase: TurnPhase;
  canInteract: boolean;
  isReady: boolean;
  hideChoice: boolean;
  selectedCode: string;
  coachHighlightCode?: string;
  onSelectAttack: (seat: SeatId, code: string) => void;
  onLockReady?: (seat: SeatId) => void;
}

const LowerActionQuadrant: React.FC<LowerActionQuadrantProps> = ({
  player,
  seat,
  quadLabel,
  side,
  phase,
  canInteract,
  isReady,
  hideChoice,
  selectedCode,
  coachHighlightCode,
  onSelectAttack,
  onLockReady,
}) => {
  const isLeft = side === 'left';
  const selectable = canInteract && phase === 'attack_select' && !isReady;

  const activeOwned: OwnedAttack[] = player.activeSkills
    .slice(0, MAX_ACTIVE_SKILLS)
    .map((code) => player.attacks.find((a) => a.code === code))
    .filter((a): a is OwnedAttack => Boolean(a));
  const displayedSkills = activeOwned.length > 0 ? activeOwned : player.attacks.slice(0, MAX_ACTIVE_SKILLS);
  const reserveCount = Math.max(0, player.attacks.length - displayedSkills.length);

  return (
    <section
      aria-label={`${player.name} Active Action List (${quadLabel})`}
      data-testid={`quadrant-${quadLabel.toLowerCase()}`}
      className="p-4 sm:p-5 bg-white flex flex-col min-h-[250px]"
    >
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-xs font-bold text-slate-400">{quadLabel}</span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
            {player.name} Action List (Pick 1)
          </h3>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {phase === 'attack_select' && isReady ? (
            <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Locked Ready
            </span>
          ) : selectable && onLockReady ? (
            <button
              type="button"
              onClick={() => onLockReady(seat)}
              data-testid={`ready-btn-${seat}`}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                isLeft
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  : 'bg-rose-600 hover:bg-rose-500 text-white'
              }`}
            >
              <Lock className="w-3 h-3" aria-hidden="true" />
              Ready
            </button>
          ) : (
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {displayedSkills.length}/{MAX_ACTIVE_SKILLS} Active
              {reserveCount > 0 ? ` · +${reserveCount} Vault` : ''}
            </span>
          )}
        </div>
      </div>

      {hideChoice && isReady && phase === 'attack_select' ? (
        <div className="mt-3 flex-1 rounded-xl bg-slate-50 border-2 border-dashed border-emerald-400 p-5 flex flex-col items-center justify-center text-center gap-1.5">
          <CheckCircle2 className="w-6 h-6 text-emerald-600" aria-hidden="true" />
          <div className="font-display font-bold text-slate-900 text-sm">
            {player.name} Locked In!
          </div>
          <p className="text-xs text-slate-600">
            Selected action hidden until both players are Ready to Clash.
          </p>
        </div>
      ) : (
        <div className="mt-3 space-y-2 overflow-y-auto max-h-[245px] pr-1">
          {displayedSkills.map((owned) => {
            const spec = getAttackSpec(owned.code);
            const lvSpec = spec.levels[owned.level - 1];
            const isSelected = !hideChoice && selectedCode === owned.code;
            const isCoachTarget = seat === 'p1' && coachHighlightCode === owned.code;

            return (
              <button
                key={owned.code}
                type="button"
                disabled={!selectable}
                onClick={() => onSelectAttack(seat, owned.code)}
                data-testid={`active-skill-${seat}-${owned.code}`}
                className={`w-full text-left rounded-xl px-3.5 py-2.5 border-2 transition-colors flex items-center justify-between gap-3 ${
                  isSelected
                    ? isLeft
                      ? 'bg-amber-50 border-amber-500 shadow-xs'
                      : 'bg-rose-50 border-rose-500 shadow-xs'
                    : isCoachTarget
                    ? 'bg-emerald-50 border-emerald-500'
                    : 'bg-slate-50 border-slate-200'
                } ${
                  selectable
                    ? 'hover:border-slate-400 cursor-pointer'
                    : 'cursor-default'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <SkillIcon kind={spec.handKind} />
                    <span className="font-mono text-xs font-extrabold text-amber-700 tabular-nums shrink-0">
                      {owned.code}
                    </span>
                    <span className="font-display font-bold text-sm text-slate-900 truncate">
                      {spec.name}
                    </span>
                    <span
                      title={ATTACK_CLASS_META[spec.attackClass].shortRule}
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold uppercase tracking-wide shrink-0 ${ATTACK_CLASS_META[spec.attackClass].badgeClass}`}
                    >
                      {ATTACK_CLASS_META[spec.attackClass].label}
                    </span>
                    <span className="font-mono text-xs font-semibold text-emerald-700 shrink-0">
                      Lv.{owned.level}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5 truncate">
                    {lvSpec.effectSummary}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono text-xs sm:text-sm font-extrabold text-slate-900 tabular-nums">
                    {lvSpec.formulaLabel}
                  </div>
                  {isSelected && (
                    <div
                      className={`font-mono text-[10px] font-extrabold uppercase mt-0.5 ${
                        isLeft ? 'text-amber-700' : 'text-rose-700'
                      }`}
                    >
                      Selected
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};

export const QuadrantBoard: React.FC<QuadrantBoardProps> = ({
  p1,
  p2,
  p1Profile,
  targetWins,
  phase,
  selectedAttacks,
  readyForClash,
  canInteractP1,
  canInteractP2,
  hideP1Choice = false,
  hideP2Choice = false,
  coachHighlightCode,
  hitSeat,
  p1Speaking = false,
  p2Speaking = false,
  onSelectAttack,
  onLockReady,
}) => {
  return (
    <main
      aria-label="Four Quadrant Battle Arena"
      data-testid="four-quadrant-board"
      className="bg-white border-2 border-slate-300 rounded-2xl overflow-hidden shadow-sm"
    >
      {/* UPPER ROW: Q1 (Top-Left Player 1 Vitals) | Q2 (Top-Right Player 2 Vitals) */}
      <div className="grid grid-cols-1 md:grid-cols-2 divide-y-2 md:divide-y-0 md:divide-x-2 divide-slate-300 border-b-2 border-slate-300">
        <UpperVitalQuadrant
          player={p1}
          profile={p1Profile}
          quadLabel="Q1"
          side="left"
          targetWins={targetWins}
          isReady={readyForClash.p1}
          phase={phase}
          justHit={hitSeat === 'p1'}
          isSpeaking={p1Speaking}
        />
        <UpperVitalQuadrant
          player={p2}
          quadLabel="Q2"
          side="right"
          targetWins={targetWins}
          isReady={readyForClash.p2}
          phase={phase}
          justHit={hitSeat === 'p2'}
          isSpeaking={p2Speaking}
        />
      </div>

      {/* LOWER ROW: Q3 (Bottom-Left Player 1 Action List) | Q4 (Bottom-Right Player 2 Action List) */}
      <div className="grid grid-cols-1 md:grid-cols-2 divide-y-2 md:divide-y-0 md:divide-x-2 divide-slate-300">
        <LowerActionQuadrant
          player={p1}
          seat="p1"
          quadLabel="Q3"
          side="left"
          phase={phase}
          canInteract={canInteractP1}
          isReady={readyForClash.p1}
          hideChoice={hideP1Choice}
          selectedCode={selectedAttacks.p1}
          coachHighlightCode={coachHighlightCode}
          onSelectAttack={onSelectAttack}
          onLockReady={onLockReady}
        />
        <LowerActionQuadrant
          player={p2}
          seat="p2"
          quadLabel="Q4"
          side="right"
          phase={phase}
          canInteract={canInteractP2}
          isReady={readyForClash.p2}
          hideChoice={hideP2Choice}
          selectedCode={selectedAttacks.p2}
          onSelectAttack={onSelectAttack}
          onLockReady={onLockReady}
        />
      </div>
    </main>
  );
};
