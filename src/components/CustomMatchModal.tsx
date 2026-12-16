import React, { useEffect, useState } from 'react';
import { Check, SlidersHorizontal, X } from 'lucide-react';
import { ALL_SHOP_CODES, ATTACK_CATALOG, ATTACK_PRESETS } from '../game/catalog';
import { sanitizeMatchConfig } from '../game/engine';
import { AiDifficulty, MatchConfig } from '../game/types';

interface CustomMatchModalProps {
  open: boolean;
  initialConfig: MatchConfig;
  initialDifficulty: AiDifficulty;
  defaultP1Name?: string;
  onClose: () => void;
  onLaunchMatch: (options: {
    mode: 'ai' | 'local' | 'demo';
    config: MatchConfig;
    p1Name: string;
    p2Name: string;
    aiDifficulty: AiDifficulty;
  }) => void;
  onApplyForOnline: (config: MatchConfig) => void;
}

export const CustomMatchModal: React.FC<CustomMatchModalProps> = ({
  open,
  initialConfig,
  initialDifficulty,
  defaultP1Name,
  onClose,
  onLaunchMatch,
  onApplyForOnline,
}) => {
  const [mode, setMode] = useState<'ai' | 'local' | 'demo'>('ai');
  const [p1Name, setP1Name] = useState(defaultP1Name?.trim() || 'Player 1');
  const [p2Name, setP2Name] = useState('Player 2');
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>(initialDifficulty);
  const [maxHealth, setMaxHealth] = useState(initialConfig.maxHealth);
  const [startingCredits, setStartingCredits] = useState(initialConfig.startingCredits);
  const [creditsPerTurn, setCreditsPerTurn] = useState(initialConfig.creditsPerTurn);
  const [targetWins, setTargetWins] = useState(initialConfig.targetWins);
  const [enabledCodes, setEnabledCodes] = useState<string[]>(initialConfig.enabledCodes);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setAiDifficulty(initialDifficulty);
    setMaxHealth(initialConfig.maxHealth);
    setStartingCredits(initialConfig.startingCredits);
    setCreditsPerTurn(initialConfig.creditsPerTurn);
    setTargetWins(initialConfig.targetWins);
    setEnabledCodes(initialConfig.enabledCodes);
    setErrorMsg('');
  }, [
    open,
    initialDifficulty,
    initialConfig.maxHealth,
    initialConfig.startingCredits,
    initialConfig.creditsPerTurn,
    initialConfig.targetWins,
    initialConfig.enabledCodes,
  ]);

  useEffect(() => {
    const clean = defaultP1Name?.trim();
    if (clean && (!p1Name.trim() || p1Name === 'Player 1')) {
      setP1Name(clean);
    }
  }, [defaultP1Name, open, p1Name]);

  if (!open) return null;

  const toggleCode = (code: string) => {
    setErrorMsg('');
    if (enabledCodes.includes(code)) {
      if (enabledCodes.length <= 3) {
        setErrorMsg('Keep at least 3 attacks enabled so the 3-offer shop always rolls.');
        return;
      }
      setEnabledCodes(enabledCodes.filter((c) => c !== code));
    } else {
      setEnabledCodes([...enabledCodes, code]);
    }
  };

  const applyPreset = (presetId: string) => {
    setErrorMsg('');
    const preset = ATTACK_PRESETS[presetId];
    if (preset) {
      setEnabledCodes([...preset.codes]);
    }
  };

  const buildConfig = (): MatchConfig =>
    sanitizeMatchConfig({
      maxHealth,
      startingCredits,
      creditsPerTurn,
      targetWins,
      enabledCodes,
    });

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    const cfg = buildConfig();
    onLaunchMatch({
      mode,
      config: cfg,
      p1Name: p1Name.trim() || 'Player 1',
      p2Name: mode === 'ai' ? 'Robot AI' : mode === 'demo' ? 'Sparring Bot' : p2Name.trim() || 'Player 2',
      aiDifficulty,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Custom Match Setup"
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleStart}
        className="w-full max-w-4xl max-h-[90vh] rounded-2xl bg-white border-2 border-slate-300 shadow-2xl flex flex-col overflow-hidden text-slate-900"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-amber-600" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-slate-900">
              Custom Match Setup
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close custom match setup"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Row 1: Mode & Players */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-600">Opponent Mode</span>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200">
                {(
                  [
                    { id: 'ai', label: 'Vs AI' },
                    { id: 'local', label: '2P Local' },
                    { id: 'demo', label: 'Tutor' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMode(item.id)}
                    className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      mode === item.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="space-y-1.5 block">
              <span className="text-xs font-semibold text-slate-600">Player 1 Name</span>
              <input
                type="text"
                maxLength={32}
                value={p1Name}
                onChange={(e) => setP1Name(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-amber-500"
              />
            </label>

            {mode === 'local' ? (
              <label className="space-y-1.5 block">
                <span className="text-xs font-semibold text-slate-600">Player 2 Name</span>
                <input
                  type="text"
                  maxLength={32}
                  value={p2Name}
                  onChange={(e) => setP2Name(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                />
              </label>
            ) : (
              <label className="space-y-1.5 block">
                <span className="text-xs font-semibold text-slate-600">Robot AI Difficulty</span>
                <select
                  value={aiDifficulty}
                  onChange={(e) => setAiDifficulty(e.target.value as AiDifficulty)}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                >
                  <option value="apprentice">Apprentice (Beginner)</option>
                  <option value="tactician">Tactician (Balanced)</option>
                  <option value="grandmaster">Grandmaster (Optimal)</option>
                </select>
              </label>
            )}
          </div>

          {/* Row 2: Match Rules */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 block">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">Winning Points</span>
                <span className="font-mono font-bold text-amber-700 tabular-nums">
                  First to {targetWins}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={targetWins}
                onChange={(e) => setTargetWins(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
              <div className="text-[11px] text-slate-500">
                {targetWins === 1 ? 'Single Round' : `Best of ${targetWins * 2 - 1}`}
              </div>
            </label>

            <label className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 block">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">Max Health</span>
                <span className="font-mono font-bold text-amber-700 tabular-nums">
                  {maxHealth} HP
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={150}
                step={5}
                value={maxHealth}
                onChange={(e) => setMaxHealth(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
              <div className="text-[11px] text-slate-500">Range: 20 – 150 HP</div>
            </label>

            <label className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 block">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">Starting Credits</span>
                <span className="font-mono font-bold text-amber-700 tabular-nums">
                  {startingCredits} CR
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={15}
                value={startingCredits}
                onChange={(e) => setStartingCredits(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
              <div className="text-[11px] text-slate-500">Turn 1 shopping budget</div>
            </label>

            <label className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 block">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">Credits / Turn</span>
                <span className="font-mono font-bold text-amber-700 tabular-nums">
                  +{creditsPerTurn} CR
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={6}
                value={creditsPerTurn}
                onChange={(e) => setCreditsPerTurn(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
              <div className="text-[11px] text-slate-500">Earned each new turn</div>
            </label>
          </div>

          {/* Row 3: Custom Attack Pool */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Custom Attack Pool ({enabledCodes.length} / {ALL_SHOP_CODES.length} Active)
                </h3>
                <p className="text-xs text-slate-600">
                  Choose a preset or toggle individual attacks (1.1–4.5) on or off for the shop dice.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {Object.values(ATTACK_PRESETS).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-semibold text-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {errorMsg && <p className="text-xs text-rose-600 font-semibold">{errorMsg}</p>}

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
              {ATTACK_CATALOG.map((atk) => {
                const active = enabledCodes.includes(atk.code);
                return (
                  <button
                    key={atk.code}
                    type="button"
                    onClick={() => toggleCode(atk.code)}
                    aria-pressed={active}
                    className={`rounded-xl p-2.5 border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-50 border-emerald-500 text-slate-900'
                        : 'bg-slate-50 border-slate-200 text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-xs font-extrabold text-amber-700 tabular-nums">
                        {atk.code}
                      </span>
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center border ${
                          active
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {active && <Check className="w-3 h-3" aria-hidden="true" />}
                      </span>
                    </div>
                    <div className="text-xs font-bold truncate mt-1">{atk.name}</div>
                    <div className="font-mono text-[10px] text-slate-600 truncate">
                      {atk.levels[0].formulaLabel}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <button
            type="button"
            onClick={() => onApplyForOnline(buildConfig())}
            className="px-4 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs sm:text-sm font-semibold text-emerald-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            Save Rules for Online Room
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Start Custom Match
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
