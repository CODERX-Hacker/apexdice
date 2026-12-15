import React, { useEffect, useState } from 'react';
import { Swords, X } from 'lucide-react';
import {
  DuelChallengeRecord,
  formatChallengeCountdown,
  isChallengeActionable,
} from '../game/friends';
import { AvatarEmblem } from './AvatarEmblem';

interface IncomingChallengeBannerProps {
  challenges: DuelChallengeRecord[];
  onAccept: (challenge: DuelChallengeRecord) => Promise<void>;
  onDecline: (challenge: DuelChallengeRecord) => Promise<void>;
}

export const IncomingChallengeBanner: React.FC<IncomingChallengeBannerProps> = ({
  challenges,
  onAccept,
  onDecline,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (challenges.length === 0) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [challenges.length]);

  const active = challenges.find((c) => isChallengeActionable(c, nowMs));
  if (!active) return null;

  const isBusy = busyId === active.challengeId;

  return (
    <div
      role="alert"
      data-testid="incoming-challenge-banner"
      className="fixed top-4 right-4 z-50 w-[min(92vw,390px)] rounded-2xl bg-slate-950 border-2 border-amber-400 shadow-2xl p-4 text-white space-y-3 animate-modal-pop"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <AvatarEmblem avatarId={active.fromAvatarId} size="sm" variant="dark" />
          <div className="min-w-0">
            <div className="text-xs font-mono uppercase tracking-wider text-amber-400 font-bold">
              1v1 Friend Challenge · {formatChallengeCountdown(active.expiresAtMs, nowMs)}
            </div>
            <div className="font-display text-sm font-extrabold text-white truncate">
              {active.fromName} wants to duel you!
            </div>
          </div>
        </div>
        <button
          type="button"
          disabled={isBusy}
          aria-label="Decline 1v1 challenge"
          onClick={() => {
            setBusyId(active.challengeId);
            void onDecline(active).finally(() => setBusyId(null));
          }}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="text-xs font-mono text-slate-300 bg-slate-900 rounded-lg px-3 py-2 border border-slate-800">
        {active.rulesetSummary} · Room {active.roomCode}
        {active.voiceEnabled ? ' · Voice On' : ''}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={isBusy}
          data-testid="banner-accept-1v1-btn"
          onClick={() => {
            setBusyId(active.challengeId);
            void onAccept(active).finally(() => setBusyId(null));
          }}
          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
        >
          <Swords className="w-3.5 h-3.5" aria-hidden="true" />
          {isBusy ? 'Joining 1v1...' : 'Accept 1v1'}
        </button>
        <button
          type="button"
          disabled={isBusy}
          data-testid="banner-decline-1v1-btn"
          onClick={() => {
            setBusyId(active.challengeId);
            void onDecline(active).finally(() => setBusyId(null));
          }}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs transition-colors cursor-pointer"
        >
          Decline
        </button>
      </div>
    </div>
  );
};
