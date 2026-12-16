import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Dices,
  Lock,
  ShoppingBag,
  Swords,
} from 'lucide-react';
import { getAttackSpec, getRoundModifier, MAX_ATTACK_LEVEL } from '../game/catalog';
import { getDieMaxForSlot } from '../game/engine';
import { GameState, SeatId } from '../game/types';
import { CubeDieSvg } from './DiceVisuals';

interface BattleBarProps {
  state: GameState;
  myOnlineSeat: SeatId | null;
  isRollingClash: boolean;
  onLockReady: (seat: SeatId) => void;
  onNextClash: () => void;
  onNextRoundShop: () => void;
}

export const BattleBar: React.FC<BattleBarProps> = ({
  state,
  myOnlineSeat,
  isRollingClash,
  onLockReady,
  onNextClash,
  onNextRoundShop,
}) => {
  const p1 = state.players.p1;
  const p2 = state.players.p2;
  const clash = state.lastClash;
  const modSpec = getRoundModifier(state.roundModifier);

  const p1SelectedCode = p1.activeSkills.includes(state.selectedAttacks.p1)
    ? state.selectedAttacks.p1
    : p1.activeSkills[0] ?? '0.0';
  const p2SelectedCode = p2.activeSkills.includes(state.selectedAttacks.p2)
    ? state.selectedAttacks.p2
    : p2.activeSkills[0] ?? '0.0';

  const p1Owned = p1.attacks.find((a) => a.code === p1SelectedCode) ?? p1.attacks[0];
  const p2Owned = p2.attacks.find((a) => a.code === p2SelectedCode) ?? p2.attacks[0];
  const p1Spec = getAttackSpec(p1Owned.code);
  const p2Spec = getAttackSpec(p2Owned.code);
  const p1Formula = p1Spec.levels[Math.min(MAX_ATTACK_LEVEL, p1Owned.level) - 1].formulaLabel;
  const p2Formula = p2Spec.levels[Math.min(MAX_ATTACK_LEVEL, p2Owned.level) - 1].formulaLabel;

  const isVsAi = state.mode === 'ai' || state.mode === 'demo';
  const isLocal = state.mode === 'local';
  const isOnline = state.mode === 'online';

  return (
    <section
      aria-label="Simultaneous Clash Control Bar"
      data-testid="battle-dice-bar"
      className="bg-white border-2 border-slate-300 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3"
    >
      {/* CLASH RESULT OR ROUND-OVER (KO) DISPLAY */}
      {(state.phase === 'clash_result' || state.phase === 'round_over') && clash ? (
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Side-by-Side Fair D6 Clash Summary */}
          <div className="flex flex-wrap items-center gap-3 sm:gap-5 flex-1">
            {/* P1 Roll */}
            <div
              className={`rounded-xl border-2 px-3.5 py-2.5 flex items-center gap-3 ${
                clash.winnerSeat === 'p1'
                  ? 'bg-amber-50 border-amber-500'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex items-center gap-1.5">
                {clash.p1Roll.baseDice.map((v, i) => (
                  <div key={`p1-b-${i}`} className="flex flex-col items-center">
                    <CubeDieSvg value={v} rolling={isRollingClash} size="sm" />
                    {clash.p1Roll.baseDice.length > 1 && (
                      <span className="font-mono text-[9px] font-bold text-slate-500 mt-0.5 tabular-nums">
                        1–{getDieMaxForSlot(i)}
                      </span>
                    )}
                  </div>
                ))}
                {clash.p1Roll.bonusDice.map((v, i) => (
                  <div key={`p1-x-${i}`} className="flex flex-col items-center">
                    <CubeDieSvg value={v} bonus rolling={isRollingClash} size="sm" />
                    <span className="font-mono text-[9px] font-bold text-amber-700 mt-0.5 tabular-nums">
                      {clash.p1Roll.critHit
                        ? 'CRIT +6'
                        : clash.p1Roll.baseDice.length > 1
                        ? `1–${getDieMaxForSlot(clash.p1Roll.baseDice.length)}`
                        : '1–6'}
                    </span>
                  </div>
                ))}
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 font-medium truncate">
                  {p1.name} · {clash.p1Roll.attackCode} {clash.p1Roll.attackName}
                </div>
                <div
                  data-testid="p1-clash-total"
                  className="font-mono text-base font-extrabold text-slate-900 tabular-nums"
                >
                  Total: {clash.p1Roll.rawDamage}
                  {clash.p1Hands.healedAmount > 0 && (
                    <span className="ml-2 text-xs text-emerald-700">+{clash.p1Hands.healedAmount} HP</span>
                  )}
                </div>
                {typeof clash.p1Roll.critSpinRoll === 'number' && (
                  <div
                    className={`font-mono text-[10px] font-bold tabular-nums ${
                      clash.p1Roll.critHit ? 'text-amber-700' : 'text-slate-500'
                    }`}
                  >
                    {clash.p1Roll.critHit
                      ? 'Crit Spin [6] → Joined +6 DMG'
                      : `Crit Spin [${clash.p1Roll.critSpinRoll}] → Ignored`}
                  </div>
                )}
              </div>
            </div>

            {/* Center Outcome Indicator */}
            <div className="text-center px-2">
              <div className="font-mono text-xs font-bold text-slate-500 uppercase">
                Diff: {clash.difference}
              </div>
              <div
                data-testid="clash-verdict"
                className={`font-display text-sm font-extrabold ${
                  clash.shieldOutcome === 'blocked'
                    ? 'text-sky-700'
                    : clash.winnerSeat === 'tie'
                    ? 'text-amber-700'
                    : clash.winnerSeat === 'p1'
                    ? 'text-amber-700'
                    : 'text-rose-700'
                }`}
              >
                {clash.shieldOutcome === 'blocked'
                  ? `Shield Blocked (${clash.damageBlocked ?? 0} Deflected${
                      clash.counterDamageDealt && clash.counterDamageDealt > 0
                        ? ` · Counter ${clash.counterDamageDealt} DMG`
                        : ''
                    }${clash.damageDealt > 0 ? ` · Overwhelm ${clash.damageDealt} Chip` : ''})`
                  : clash.shieldOutcome === 'penetrated'
                  ? `Shield Penetrated! ${clash.winnerSeat === 'p1' ? p1.name : p2.name} deals ${clash.damageDealt} DMG`
                  : clash.isSwordTie
                  ? clash.classTriggered === 'Overwhelm' && clash.damageDealt > 0
                    ? `Parry Draw · Overwhelm ${clash.damageDealt} DMG`
                    : 'Clash Parried (Diff < 2)'
                  : clash.winnerSeat === 'tie'
                  ? 'Defensive Standoff (0 DMG)'
                  : clash.winnerSeat === 'p1'
                  ? `${p1.name} deals ${clash.damageDealt} DMG`
                  : `${p2.name} deals ${clash.damageDealt} DMG`}
              </div>
            </div>

            {/* P2 Roll */}
            <div
              className={`rounded-xl border-2 px-3.5 py-2.5 flex items-center gap-3 ${
                clash.winnerSeat === 'p2'
                  ? 'bg-rose-50 border-rose-500'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex items-center gap-1.5">
                {clash.p2Roll.baseDice.map((v, i) => (
                  <div key={`p2-b-${i}`} className="flex flex-col items-center">
                    <CubeDieSvg value={v} rolling={isRollingClash} size="sm" />
                    {clash.p2Roll.baseDice.length > 1 && (
                      <span className="font-mono text-[9px] font-bold text-slate-500 mt-0.5 tabular-nums">
                        1–{getDieMaxForSlot(i)}
                      </span>
                    )}
                  </div>
                ))}
                {clash.p2Roll.bonusDice.map((v, i) => (
                  <div key={`p2-x-${i}`} className="flex flex-col items-center">
                    <CubeDieSvg value={v} bonus rolling={isRollingClash} size="sm" />
                    <span className="font-mono text-[9px] font-bold text-amber-700 mt-0.5 tabular-nums">
                      {clash.p2Roll.critHit
                        ? 'CRIT +6'
                        : clash.p2Roll.baseDice.length > 1
                        ? `1–${getDieMaxForSlot(clash.p2Roll.baseDice.length)}`
                        : '1–6'}
                    </span>
                  </div>
                ))}
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 font-medium truncate">
                  {p2.name} · {clash.p2Roll.attackCode} {clash.p2Roll.attackName}
                </div>
                <div
                  data-testid="p2-clash-total"
                  className="font-mono text-base font-extrabold text-slate-900 tabular-nums"
                >
                  Total: {clash.p2Roll.rawDamage}
                  {clash.p2Hands.healedAmount > 0 && (
                    <span className="ml-2 text-xs text-emerald-700">+{clash.p2Hands.healedAmount} HP</span>
                  )}
                </div>
                {typeof clash.p2Roll.critSpinRoll === 'number' && (
                  <div
                    className={`font-mono text-[10px] font-bold tabular-nums ${
                      clash.p2Roll.critHit ? 'text-amber-700' : 'text-slate-500'
                    }`}
                  >
                    {clash.p2Roll.critHit
                      ? 'Crit Spin [6] → Joined +6 DMG'
                      : `Crit Spin [${clash.p2Roll.critSpinRoll}] → Ignored`}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Primary Next Step CTA */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {state.phase === 'round_over' ? (
              <button
                type="button"
                onClick={onNextRoundShop}
                data-testid="open-next-round-shop-btn"
                className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer whitespace-nowrap shadow-sm"
              >
                <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                KO! Open Round {state.roundNumber + 1} Shop (+{state.config.creditsPerTurn} CR)
              </button>
            ) : (
              <button
                type="button"
                onClick={onNextClash}
                data-testid="next-clash-btn"
                className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition-colors cursor-pointer whitespace-nowrap shadow-sm"
              >
                Next Clash (Fight to 0 HP)
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      ) : state.phase === 'attack_select' ? (
        /* CHOOSE 1 SKILL & CLASH */
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-600">
              <Swords className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
              <span className="font-bold text-slate-900">Clash Rule:</span>
              <span>
                <strong>Sword vs Sword:</strong> Diff 2+ hits · <strong>Shield / Heal:</strong>{' '}
                Blocks Attack ≤ Roll (Attack &gt; Shield penetrates!)
              </span>
              {state.roundModifier !== 'standard' && (
                <span className="text-indigo-700 font-bold">· {modSpec.name}</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs pt-0.5">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                {state.readyForClash.p1 ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                )}
                <strong>{p1.name}:</strong>{' '}
                {state.readyForClash.p1
                  ? 'Ready ✓'
                  : isOnline && myOnlineSeat === 'p2'
                  ? 'Choosing...'
                  : `${p1Owned.code} ${p1Spec.name} (${p1Formula})`}
              </span>
              <span className="text-slate-300" aria-hidden="true">
                |
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                {state.readyForClash.p2 ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                )}
                <strong>{p2.name}:</strong>{' '}
                {state.readyForClash.p2
                  ? 'Ready ✓'
                  : isVsAi
                  ? 'Ready to clash with you'
                  : isOnline && myOnlineSeat === 'p1'
                  ? 'Choosing...'
                  : `${p2Owned.code} ${p2Spec.name} (${p2Formula})`}
              </span>
            </div>
          </div>

          {/* Clash / Ready Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isVsAi && (
              <button
                type="button"
                disabled={isRollingClash}
                onClick={() => onLockReady('p1')}
                data-testid="clash-attack-btn"
                className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:bg-slate-200 disabled:text-slate-500 text-white font-bold text-sm transition-colors cursor-pointer whitespace-nowrap shadow-sm"
              >
                <Dices className="w-4 h-4" aria-hidden="true" />
                {isRollingClash ? 'Launching Clash...' : 'Clash!'}
              </button>
            )}

            {isLocal && (
              <>
                <button
                  type="button"
                  disabled={state.readyForClash.p1 || isRollingClash}
                  onClick={() => onLockReady('p1')}
                  data-testid="lock-p1-btn"
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-emerald-100 disabled:text-emerald-800 text-slate-950 font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  {state.readyForClash.p1 ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      P1 Ready
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" aria-hidden="true" />
                      {state.readyForClash.p2 ? 'Lock P1 & Clash!' : 'Lock P1 Ready'}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={state.readyForClash.p2 || isRollingClash}
                  onClick={() => onLockReady('p2')}
                  data-testid="lock-p2-btn"
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:bg-emerald-100 disabled:text-emerald-800 text-white font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  {state.readyForClash.p2 ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      P2 Ready
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" aria-hidden="true" />
                      {state.readyForClash.p1 ? 'Lock P2 & Clash!' : 'Lock P2 Ready'}
                    </>
                  )}
                </button>
              </>
            )}

            {isOnline && myOnlineSeat && (
              <button
                type="button"
                disabled={state.readyForClash[myOnlineSeat] || isRollingClash}
                onClick={() => onLockReady(myOnlineSeat)}
                data-testid="lock-online-btn"
                className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:bg-emerald-100 disabled:text-emerald-800 text-white font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                {state.readyForClash[myOnlineSeat] ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    Ready — Waiting for Opponent
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" aria-hidden="true" />
                    Lock My Choice &amp; Clash
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      ) : state.phase === 'clash_roll' ? (
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm font-medium text-slate-700" data-testid="action-summary">
            {state.lastActionSummary}
          </div>
          <span className="font-mono text-xs font-bold text-amber-700 whitespace-nowrap">
            Stickman Arena Rolling...
          </span>
        </div>
      ) : (
        /* WAITING FOR OPPONENT TO FINISH SHOPPING */
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm font-medium text-slate-700" data-testid="action-summary">
            {state.lastActionSummary}
          </div>
          <span className="font-mono text-xs font-semibold text-slate-500 whitespace-nowrap">
            {state.players[state.turnSeat].name} is shopping...
          </span>
        </div>
      )}

      {/* Compact Result Summary Line */}
      {(state.phase === 'clash_result' || state.phase === 'round_over') && (
        <div
          data-testid="action-summary"
          className={`text-xs font-mono rounded-lg px-3 py-2 border ${
            state.phase === 'round_over'
              ? 'bg-amber-50 border-amber-300 text-amber-950 font-semibold'
              : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          {state.lastActionSummary}
        </div>
      )}
    </section>
  );
};
