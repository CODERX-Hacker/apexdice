import React from 'react';
import {
  ArrowRight,
  ArrowUpCircle,
  Check,
  Coins,
  Dices,
  FastForward,
  FlaskConical,
  RefreshCw,
  Shield,
  ShoppingBag,
  Shuffle,
  Sparkles,
  Sword,
} from 'lucide-react';
import { ATTACK_CLASS_META, getAttackSpec, getRoundModifier, MAX_ACTIVE_SKILLS, MAX_ATTACK_LEVEL } from '../game/catalog';
import { canAffordAction, isStarterCode } from '../game/engine';
import { GameState, HandItemKind } from '../game/types';
import { TriangularDieSvg } from './DiceVisuals';

interface ShopScreenProps {
  state: GameState;
  isRollingShop: boolean;
  coachHighlightCode?: string;
  onSpinOne: () => void;
  onSpinAll: () => void;
  onRerollShop: () => void;
  onBuyOffer: (code: string) => void;
  onUpgradeOwned: (code: string) => void;
  onToggleActiveSkill: (code: string) => void;
  onShuffleActiveSkills: () => void;
  onFinishShop: () => void;
}

function HandKindTag({ kind }: { kind: HandItemKind }) {
  if (kind === 'sword') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-rose-700 shrink-0">
        <Sword className="w-3.5 h-3.5" aria-hidden="true" />
        ATTACK
      </span>
    );
  }
  if (kind === 'shield') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-sky-700 shrink-0">
        <Shield className="w-3.5 h-3.5" aria-hidden="true" />
        BLOCK
      </span>
    );
  }
  if (kind === 'heal') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-emerald-700 shrink-0">
        <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
        <Shield className="w-3.5 h-3.5" aria-hidden="true" />
        HEAL
      </span>
    );
  }
  return null;
}

export const ShopScreen: React.FC<ShopScreenProps> = ({
  state,
  isRollingShop,
  coachHighlightCode,
  onSpinOne,
  onSpinAll,
  onRerollShop,
  onBuyOffer,
  onUpgradeOwned,
  onToggleActiveSkill,
  onShuffleActiveSkills,
  onFinishShop,
}) => {
  const player = state.players[state.turnSeat];
  const spinsDone = state.shopSpins.length;
  const allSpun = state.phase === 'shop_buy' || spinsDone >= 6;
  const nextSpinNumber = Math.min(6, spinsDone + 1);
  const modSpec = getRoundModifier(state.roundModifier);

  const pairs: Array<[number | null, number | null, string | null]> = [0, 1, 2].map((i) => [
    state.shopSpins[i * 2] ?? null,
    state.shopSpins[i * 2 + 1] ?? null,
    state.shopOffers[i] ?? null,
  ]);

  const canRerollShop = allSpun && !isRollingShop && player.credits >= 1;
  const ownedPurchasedCount = player.attacks.filter((a) => !isStarterCode(a.code)).length;

  return (
    <section
      aria-label="Triangular Dice Shop"
      data-testid="dedicated-shop-screen"
      className="bg-white border-2 border-slate-300 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5"
    >
      {/* Top Shop Header: Player + Credits */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
            <ShoppingBag className="w-4 h-4 text-amber-600" aria-hidden="true" />
            <span>
              Round {state.roundNumber} Shop · Fair Standard D6 · Max {MAX_ACTIVE_SKILLS} Active Skills · Max Lv.{MAX_ATTACK_LEVEL}
            </span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            {player.name}&apos;s Dice Shop
          </h2>
          <p className="text-sm text-slate-600">
            {allSpun
              ? 'Buy or upgrade balanced D6 skills (up to Max Lv.2). Only 3 Active Skills enter each battle round.'
              : 'Spin the triangular die 6 times to reveal 3 decimal skill options (first digit = Credit cost).'}
          </p>
        </div>

        {/* Credits Display */}
        <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-2.5 flex items-center gap-2.5">
          <Coins className="w-5 h-5 text-amber-600 shrink-0" aria-hidden="true" />
          <div>
            <div className="text-[11px] font-semibold text-amber-900/75">Credits</div>
            <div
              data-testid="shop-credits"
              className="font-mono text-xl font-extrabold text-slate-900 tabular-nums leading-tight"
            >
              {player.credits} CR
            </div>
          </div>
        </div>
      </div>

      {/* Round Modifier Banner (Round 2+ after a KO!) */}
      {state.roundModifier !== 'standard' && (
        <div
          data-testid="shop-modifier-banner"
          className="rounded-xl bg-indigo-50 border border-indigo-300 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
        >
          <div className="flex items-center gap-2 text-indigo-950 font-semibold">
            <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
            <span>
              Round {state.roundNumber} Arena Modifier: <strong>{modSpec.name}</strong>
            </span>
          </div>
          <span className="text-indigo-800">{modSpec.description}</span>
        </div>
      )}

      {/* Spin Action Row */}
      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <TriangularDieSvg
            value={state.shopSpins[state.shopSpins.length - 1] ?? null}
            rolling={isRollingShop}
            size="md"
          />
          <div>
            <div className="font-display font-bold text-slate-900 text-base">
              {allSpun ? '6 / 6 Spins Complete' : `Triangular Die · Spin ${spinsDone} of 6`}
            </div>
            <div className="text-xs text-slate-600 font-mono">
              {state.shopSpins.length > 0
                ? `Rolled digits: ${state.shopSpins.join(', ')}`
                : 'Each pair of 2 spins makes 1 decimal option (e.g. 1 + 3 = 1.3 Guard Strike)'}
            </div>
          </div>
        </div>

        {!allSpun ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isRollingShop}
              onClick={onSpinOne}
              data-testid="spin-one-btn"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-200 disabled:text-slate-500 text-slate-950 font-bold text-sm transition-colors cursor-pointer whitespace-nowrap shadow-sm"
            >
              <Dices className="w-4 h-4" aria-hidden="true" />
              {isRollingShop ? 'Spinning...' : `Spin Triangular Die (${nextSpinNumber} of 6)`}
            </button>
            <button
              type="button"
              disabled={isRollingShop}
              onClick={onSpinAll}
              className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <FastForward className="w-4 h-4" aria-hidden="true" />
              Spin All Remaining
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={!canRerollShop}
              onClick={onRerollShop}
              data-testid="reroll-shop-btn"
              className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl bg-white hover:bg-amber-50 disabled:bg-slate-100 disabled:text-slate-400 border border-slate-300 text-slate-800 font-semibold text-sm transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4 text-amber-600" aria-hidden="true" />
              Re-Spin Shop (1 CR)
            </button>

            <button
              type="button"
              onClick={onFinishShop}
              data-testid="start-battle-btn"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm sm:text-base transition-colors cursor-pointer whitespace-nowrap shadow-sm"
            >
              {state.mode === 'local' && !state.shopCompleted.p2 && state.turnSeat === 'p1'
                ? `Next: ${state.players.p2.name}'s Shop`
                : state.roundNumber === 1
                ? 'Start Battle'
                : `Start Round ${state.roundNumber} Battle`}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* The 3 Rolled Decimal Shop Options */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {pairs.map(([d1, d2, code], idx) => {
          const isCurrentPair = !allSpun && Math.floor(spinsDone / 2) === idx;

          if (!code) {
            return (
              <div
                key={idx}
                data-testid={`shop-option-${idx}`}
                className={`rounded-xl p-5 border-2 flex flex-col items-center justify-center gap-3 min-h-[195px] transition-colors ${
                  isCurrentPair
                    ? 'bg-amber-50/60 border-amber-400 border-dashed'
                    : 'bg-slate-50 border-slate-200 border-dashed'
                }`}
              >
                <div className="text-xs font-mono font-semibold text-slate-500">
                  Option {idx + 1} · Spins {idx * 2 + 1} &amp; {idx * 2 + 2}
                </div>
                <div className="flex items-center gap-2">
                  <TriangularDieSvg value={d1} rolling={isRollingShop && spinsDone === idx * 2} size="md" />
                  <span className="font-mono text-2xl font-extrabold text-amber-600">.</span>
                  <TriangularDieSvg value={d2} rolling={isRollingShop && spinsDone === idx * 2 + 1} size="md" />
                </div>
                <div className="text-xs text-slate-500 text-center">
                  {d1 !== null ? `Tier ${d1} (${d1} CR) locked — spin variant digit!` : 'Spin die to reveal'}
                </div>
              </div>
            );
          }

          const spec = getAttackSpec(code);
          const owned = player.attacks.find((a) => a.code === code);
          const alreadyBoughtThisTurn = state.purchasedOffersThisTurn.includes(code);
          const check = canAffordAction(player, code);
          const displayLv = alreadyBoughtThisTurn
            ? Math.min(MAX_ATTACK_LEVEL, owned?.level ?? 1)
            : owned
            ? Math.min(MAX_ATTACK_LEVEL, owned.level + 1)
            : 1;
          const lvSpec = spec.levels[displayLv - 1];
          const isCoachRecommended = allSpun && coachHighlightCode === code;

          return (
            <div
              key={`${code}-${idx}`}
              data-testid={`shop-option-${idx}`}
              className={`rounded-xl p-4 sm:p-5 border-2 flex flex-col justify-between gap-3.5 transition-colors ${
                isCoachRecommended
                  ? 'bg-emerald-50/70 border-emerald-500'
                  : alreadyBoughtThisTurn
                  ? 'bg-slate-50 border-emerald-400'
                  : 'bg-white border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <TriangularDieSvg value={d1} size="sm" />
                  <span className="font-mono text-xl font-extrabold text-amber-600">.</span>
                  <TriangularDieSvg value={d2} size="sm" />
                </div>
                <div className="text-right">
                  <div className="font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                    {code}
                  </div>
                  <div className="font-mono text-xs font-bold text-amber-700 tabular-nums">
                    {spec.cost} Credit{spec.cost === 1 ? '' : 's'}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-display text-lg font-bold text-slate-900 leading-tight truncate">
                    {spec.name}
                  </div>
                  <HandKindTag kind={spec.handKind} />
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    title={ATTACK_CLASS_META[spec.attackClass].shortRule}
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold uppercase tracking-wide ${ATTACK_CLASS_META[spec.attackClass].badgeClass}`}
                  >
                    Class: {ATTACK_CLASS_META[spec.attackClass].label}
                  </span>
                  <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums">
                    Lv.{displayLv} · {lvSpec.formulaLabel}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{lvSpec.effectSummary}</p>
              </div>

              <button
                type="button"
                disabled={!allSpun || alreadyBoughtThisTurn || !check.allowed}
                onClick={() => onBuyOffer(code)}
                className={`w-full py-2.5 px-4 rounded-lg text-sm font-bold transition-colors whitespace-nowrap ${
                  alreadyBoughtThisTurn
                    ? 'bg-emerald-100 text-emerald-800 cursor-default'
                    : !allSpun
                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    : check.allowed
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                }`}
              >
                {alreadyBoughtThisTurn
                  ? `Purchased (Lv.${displayLv})`
                  : !allSpun
                  ? 'Finish 6 Spins to Buy'
                  : owned
                  ? owned.level >= MAX_ATTACK_LEVEL
                    ? `Max Lv.${MAX_ATTACK_LEVEL}`
                    : `Upgrade to Lv.${displayLv} (${spec.cost} CR)`
                  : `Buy (${spec.cost} CR)`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Active Round Loadout (Max 3 Active Skills) + Owned Vault */}
      <div
        data-testid="active-loadout-panel"
        className="pt-4 border-t border-slate-200 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-600">
            <span className="font-display text-sm font-bold text-slate-900">
              Active Round Loadout ({player.activeSkills.length} / {MAX_ACTIVE_SKILLS} Max Active)
            </span>
            <span className="ml-2">
              {ownedPurchasedCount > MAX_ACTIVE_SKILLS
                ? `Random 3 drawn from your ${ownedPurchasedCount} purchased skills every round`
                : 'Choose up to 3 Active Skills to bring into battle'}
            </span>
          </div>

          {player.attacks.length > MAX_ACTIVE_SKILLS && allSpun && (
            <button
              type="button"
              onClick={onShuffleActiveSkills}
              data-testid="roll-random-3-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
              Roll Random 3
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {player.attacks.map((owned) => {
            const spec = getAttackSpec(owned.code);
            const lvSpec = spec.levels[owned.level - 1];
            const isActive = player.activeSkills.includes(owned.code);
            const isStarter = isStarterCode(owned.code);
            const canToggle =
              allSpun &&
              (isActive
                ? player.activeSkills.length > 1
                : player.activeSkills.length < MAX_ACTIVE_SKILLS);
            const canUpg =
              allSpun &&
              !isStarter &&
              owned.level < MAX_ATTACK_LEVEL &&
              canAffordAction(player, owned.code).allowed;

            return (
              <div
                key={owned.code}
                className={`rounded-xl border-2 px-3 py-2 flex items-center gap-2.5 text-xs transition-colors ${
                  isActive
                    ? 'bg-amber-50 border-amber-400'
                    : 'bg-slate-50 border-slate-200 opacity-80'
                }`}
              >
                <button
                  type="button"
                  disabled={!canToggle}
                  onClick={() => onToggleActiveSkill(owned.code)}
                  title={
                    isActive
                      ? 'Active for this round (click to move to reserve)'
                      : player.activeSkills.length >= MAX_ACTIVE_SKILLS
                      ? 'Max 3 Active Skills reached — unequip one first or click Roll Random 3'
                      : 'Click to equip into Active 3'
                  }
                  className={`inline-flex items-center gap-1 font-mono font-bold px-2 py-0.5 rounded-md ${
                    isActive
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 text-slate-600'
                  } ${canToggle ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  {isActive && <Check className="w-3 h-3" aria-hidden="true" />}
                  {isActive ? 'ACTIVE' : 'VAULT'}
                </button>

                <div className="flex items-center gap-1.5">
                  <HandKindTag kind={spec.handKind} />
                  <span className="font-mono font-bold text-slate-900">{owned.code}</span>
                  <span className="font-semibold text-slate-800">{spec.name}</span>
                  <span className="font-mono font-bold text-emerald-700">
                    Lv.{owned.level} ({lvSpec.formulaLabel})
                  </span>
                </div>

                {!isStarter && owned.level < MAX_ATTACK_LEVEL && (
                  <button
                    type="button"
                    disabled={!canUpg}
                    onClick={() => onUpgradeOwned(owned.code)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                      canUpg
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                        : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <ArrowUpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    Lv.{owned.level + 1} ({spec.cost} CR)
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
