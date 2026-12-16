import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ArenaThemePreset, getArenaThemeSpec } from '../game/profileStats';

interface LoadingScreenProps {
  appTitle?: string;
  appSubtitle?: string;
  themePreset?: ArenaThemePreset;
  onComplete: () => void;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  appTitle = 'DiceFight',
  appSubtitle = 'Tactical Dice Combat Arena',
  themePreset = 'emerald_gold',
  onComplete,
}) => {
  const [progress, setProgress] = useState(12);
  const [exiting, setExiting] = useState(false);

  const themeSpec = getArenaThemeSpec(themePreset);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setProgress(100);
      const t = window.setTimeout(() => {
        onComplete();
      }, 250);
      return () => window.clearTimeout(t);
    }

    const start = performance.now();
    const durationMs = 1750;
    let rafId = 0;
    let exitTimer = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / durationMs);
      // Smooth ease-out curve
      const eased = 1 - Math.pow(1 - ratio, 3);
      const nextPct = Math.min(100, Math.round(12 + eased * 88));
      setProgress(nextPct);

      if (ratio < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setExiting(true);
        exitTimer = window.setTimeout(() => {
          onComplete();
        }, 260);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (exitTimer) window.clearTimeout(exitTimer);
    };
  }, [onComplete]);

  const handleSkip = () => {
    if (exiting) return;
    setProgress(100);
    setExiting(true);
    window.setTimeout(() => {
      onComplete();
    }, 150);
  };

  return (
    <div
      data-testid="loading-screen"
      aria-label="Loading DiceFight Arena"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between px-6 py-10 ${themeSpec.bgClass} text-[#F6F1E5] transition-opacity duration-250 ease-out ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle radial tabletop vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(245, 158, 11, 0.12) 0%, rgba(15, 31, 28, 0.4) 45%, rgba(6, 13, 12, 0.94) 100%)',
        }}
      />

      {/* Top balance spacer */}
      <div className="relative z-10 h-6" aria-hidden="true" />

      {/* Center focal brand emblem, progress bar, and creator credit */}
      <div className="relative z-10 w-full max-w-md flex flex-col items-center text-center space-y-6 animate-panel-enter">
        <div className="relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="w-24 h-24 rounded-full border border-amber-400/20 flex items-center justify-center bg-[#0F1F1C]/80"
          >
            <svg
              width="62"
              height="62"
              viewBox="0 0 64 64"
              aria-hidden="true"
              className="animate-float-slow drop-shadow-[0_6px_18px_rgba(245,158,11,0.28)]"
            >
              <polygon points="32,2 62,56 2,56" fill="#F59E0B" stroke="#B45309" strokeWidth="3" />
              <polygon points="32,12 52,50 12,50" fill="#065F46" />
              <rect
                x="24"
                y="24"
                width="16"
                height="16"
                rx="3"
                fill="#FEF3C7"
                transform="rotate(45 32 32)"
              />
              <circle cx="32" cy="32" r="3" fill="#D97706" />
            </svg>
          </div>
        </div>

        <div className="space-y-1.5">
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-[#F6F1E5]">
            {appTitle}
          </h1>
          <p className="text-xs sm:text-sm font-medium text-amber-300/90 tracking-wide">
            {appSubtitle}
          </p>
        </div>

        {/* Clean single progress bar */}
        <div className="w-full max-w-xs space-y-2">
          <div
            role="progressbar"
            aria-label="Arena initialization progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            className="w-full h-2 rounded-full bg-[#162C27] border border-[#F1ECE1]/10 overflow-hidden"
          >
            <div
              className="h-full w-full origin-left bg-gradient-to-r from-amber-500 via-amber-400 to-emerald-400 transition-transform duration-150 ease-out"
              style={{ transform: `scaleX(${progress / 100})` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-[#A3B6AF] font-mono tabular-nums">
            <span>{progress >= 100 ? 'Arena Ready' : 'Preparing Arena...'}</span>
            <span>{progress}%</span>
          </div>
        </div>

        {/* Prominent Creator Signature */}
        <div className="pt-2 space-y-1">
          <p className="text-xs text-[#9BB0A8]">Crafted &amp; Engineered for Tactical Duels</p>
          <p
            data-testid="loading-made-by"
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-amber-300"
          >
            Made by Krishna
          </p>
        </div>
      </div>

      {/* Bottom skip action */}
      <div className="relative z-10 flex items-center justify-center">
        <button
          type="button"
          data-testid="loading-skip-btn"
          onClick={handleSkip}
          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg text-xs font-medium text-[#B8C7C1] hover:text-[#F6F1E5] hover:bg-[#162C27]/70 transition-colors cursor-pointer whitespace-nowrap"
        >
          Enter Arena
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
