import React, { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, FlaskConical, Search, Shield, ShieldAlert, Sword, X } from 'lucide-react';
import { ATTACK_CATALOG, ATTACK_CLASS_META, STARTER_ATTACK } from '../game/catalog';

interface GuidebookModalProps {
  open: boolean;
  onClose: () => void;
}

type GuideTab = 'rules' | 'codex' | 'coach';

export const GuidebookModal: React.FC<GuidebookModalProps> = ({ open, onClose }) => {
  const [tab, setTab] = useState<GuideTab>('rules');
  const [tierFilter, setTierFilter] = useState<number>(0);
  const [search, setSearch] = useState('');

  const filteredAttacks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ATTACK_CATALOG.filter((atk) => {
      if (tierFilter > 0 && atk.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        atk.code.includes(q) ||
        atk.name.toLowerCase().includes(q) ||
        atk.role.toLowerCase().includes(q) ||
        atk.attackClass.toLowerCase().includes(q) ||
        atk.description.toLowerCase().includes(q)
      );
    });
  }, [tierFilter, search]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rulebook and Action Codex"
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-4xl max-h-[88vh] rounded-2xl bg-white border-2 border-slate-300 shadow-2xl flex flex-col overflow-hidden text-slate-900">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-amber-600" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-slate-900">
              Rulebook &amp; Skill Codex
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guidebook"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="px-5 pt-3 pb-2.5 border-b border-slate-200 flex items-center gap-2 bg-slate-50">
          {(
            [
              { id: 'rules', label: 'How to Play' },
              { id: 'codex', label: 'Skill Book (1.1–4.5)' },
              { id: 'coach', label: 'Do vs Do Not Guide' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === item.id
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'rules' && (
            <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl bg-amber-50/60 border border-amber-300 p-4 space-y-2">
                  <h3 className="font-display text-base font-bold text-amber-800">
                    1. 3D Coin Flip &amp; Stepped Dice Shop
                  </h3>
                  <p>
                    Every match opens with a <strong>3D Orbit Coin Flip</strong> to decide first
                    advantage. Then spin the <strong>Triangular Die</strong> 6 times in the Shop to
                    reveal 3 decimal skills (<span className="font-mono font-bold">1.1–4.5</span>).
                    Multi-dice skills use stepped max caps:{' '}
                    <strong>1D rolls 1–6</strong>, <strong>2D rolls 1–6 &amp; 1–5</strong>, and{' '}
                    <strong>3D rolls 1–6, 1–5 &amp; 1–4</strong> (skills upgrade up to{' '}
                    <strong>Max Lv.2</strong>).
                  </p>
                </div>

                <div className="rounded-xl bg-sky-50/60 border border-sky-300 p-4 space-y-2">
                  <h3 className="font-display text-base font-bold text-sky-900">
                    2. Pick 1 Action &amp; Max 3 Active Skills
                  </h3>
                  <p>
                    Only <strong>3 Active Skills</strong> enter each battle round (buying a 4th+
                    skill or starting a new round deals a fresh <strong>Random 3</strong>). Each
                    clash, both players pick <strong>1 action</strong> from their Action List and
                    press <strong>Clash!</strong>
                  </p>
                </div>

                <div className="rounded-xl bg-rose-50/60 border border-rose-300 p-4 space-y-2">
                  <h3 className="font-display text-base font-bold text-rose-800">
                    3. Attack Classes (Overwhelm, Crit, Counter &amp; Vital)
                  </h3>
                  <p>
                    • <strong>Overwhelm:</strong> Tying or beating by 1 in Sword clashes deals <strong>2 chip DMG</strong> (both take chip if both use Overwhelm on a tie); piercing shields adds <strong>+2 breach DMG</strong> and tight blocks (margin ≤1) still bleed <strong>2 chip DMG</strong>!
                    <br />• <strong>Crit:</strong> After rolling base dice, spins <strong>1 extra D6</strong>: rolling <strong>6</strong> adds <strong>+6 DMG</strong> to the attack, while 1–5 is ignored!
                    <br />• <strong>Counter:</strong> Blocking any incoming Sword reflects <strong>2–4 Counter DMG</strong> back to the attacker based on block margin!
                    <br />• <strong>Vital (Heal):</strong> Only heals on a <strong>Clean Block (margin 2+)</strong>, strictly partial (max +5 HP, <strong>never a full heal</strong>). Taking <strong>&gt;5 DMG</strong> or getting pierced cancels healing (0 HP)!
                  </p>
                </div>

                <div className="rounded-xl bg-emerald-50/60 border border-emerald-300 p-4 space-y-2">
                  <h3 className="font-display text-base font-bold text-emerald-800">
                    4. Direct HP Duels &amp; Post-KO Shop
                  </h3>
                  <p>
                    Sword vs Sword parries on Diff 0–1 (0 DMG) and hits on Diff 2+. Winning clash
                    damage hits <strong>HP directly</strong> (never below 0). Clashes repeat until a
                    player hits 0 HP, then the Shop re-opens with fresh Credits and Random 3 Skills!
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono font-bold text-amber-700">{STARTER_ATTACK.code}</span>{' '}
                  <strong className="text-slate-900">{STARTER_ATTACK.name}</strong> — Always
                  available starter skill ({STARTER_ATTACK.levels[0].formulaLabel})
                </div>
                <span className="font-mono font-bold text-emerald-700">
                  Stepped Dice · 1D(6) · 2D(6·5) · 3D(6·5·4)
                </span>
              </div>
            </div>
          )}

          {tab === 'codex' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[0, 1, 2, 3, 4].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTierFilter(t)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        tierFilter === t
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200'
                      }`}
                    >
                      {t === 0 ? 'All Tiers (20)' : `Tier ${t} (${t} CR)`}
                    </button>
                  ))}
                </div>

                <label className="relative flex items-center">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search skill or effect..."
                    aria-label="Search skill codex"
                    className="pl-9 pr-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredAttacks.map((atk) => (
                  <div
                    key={atk.code}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {atk.handKind === 'shield' ? (
                          <Shield className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
                        ) : atk.handKind === 'heal' ? (
                          <span className="inline-flex items-center gap-0.5 text-emerald-600">
                            <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                          </span>
                        ) : (
                          <Sword className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                        )}
                        <span className="font-mono text-sm font-extrabold text-amber-700 tabular-nums">
                          {atk.code}
                        </span>
                        <span className="font-display font-bold text-slate-900">{atk.name}</span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          title={ATTACK_CLASS_META[atk.attackClass].shortRule}
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold uppercase tracking-wide ${ATTACK_CLASS_META[atk.attackClass].badgeClass}`}
                        >
                          {ATTACK_CLASS_META[atk.attackClass].label}
                        </span>
                        <span className="text-xs font-mono text-slate-600 tabular-nums">
                          {atk.cost} CR
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600">{atk.description}</p>
                    <p className="text-[11px] font-mono text-slate-500">
                      {ATTACK_CLASS_META[atk.attackClass].shortRule}
                    </p>
                    <div className="pt-2 border-t border-slate-200 space-y-1 text-xs font-mono tabular-nums">
                      {atk.levels.map((lv) => (
                        <div key={lv.level} className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Lv.{lv.level}</span>
                          <span className="font-bold text-emerald-700">{lv.formulaLabel}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'coach' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-3">
                <div className="flex items-center gap-2 text-emerald-800 font-display font-bold text-base">
                  <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                  What To Do (Winning Habits)
                </div>
                <ul className="space-y-2.5 text-slate-700 text-xs sm:text-sm list-disc pl-5">
                  <li>
                    <strong>Beat by 2+ to Break Through:</strong> Because Diff 0 and Diff 1 parry for
                    0 damage, pick skills with flat bonuses or multi-dice rolls to clear the 2-point
                    gap consistently.
                  </li>
                  <li>
                    <strong>Upgrade Core Skills to Max Lv.2:</strong> Upgrading 2–3 strong skills
                    keeps your Random 3 Active Loadout lethal every round.
                  </li>
                  <li>
                    <strong>Mix Attack, Block &amp; Heal into Your Active 3:</strong> Moves like{' '}
                    <span className="font-mono font-bold">1.2 Iron Buckler</span> (Shield Block)
                    deflect swords, while{' '}
                    <span className="font-mono font-bold">1.4 Vital Potion</span> and{' '}
                    <span className="font-mono font-bold">4.4 Solar Elixir</span> restore HP while
                    raising a Shield!
                  </li>
                </ul>
              </div>

              <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 space-y-3">
                <div className="flex items-center gap-2 text-rose-800 font-display font-bold text-base">
                  <ShieldAlert className="w-5 h-5" aria-hidden="true" />
                  What Not To Do (Common Traps)
                </div>
                <ul className="space-y-2.5 text-slate-700 text-xs sm:text-sm list-disc pl-5">
                  <li>
                    <strong>Do not stay on 0.0 Basic Toss:</strong> Spend your Round 1 Credits so
                    your opponent cannot easily out-roll you by 2+.
                  </li>
                  <li>
                    <strong>Do not ignore Streak Bonuses:</strong> Letting the opponent stack 2–3
                    consecutive clash wins adds +1/+2 damage on top of their winning roll.
                  </li>
                  <li>
                    <strong>Do not hoard too many weak Lv.1 skills:</strong> Since only Random 3
                    skills enter each round, upgrading great moves beats buying random filler.
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
