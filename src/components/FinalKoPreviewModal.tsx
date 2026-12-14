import React, { useEffect, useRef, useState } from 'react';
import { Check, Eye, RotateCcw, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import { FinisherViewerRole } from '../game/cinematicFinishers';
import { FINAL_KO_DURATION_MS, renderFinalKoScene } from '../game/finalKoRenderer';
import { FinalKoId, getFinalKoSpec } from '../game/profileStats';
import { isPack3SignatureFinisher } from '../game/signatureFinishersPack3';
import { soundFx } from '../utils/sound';

interface FinalKoPreviewModalProps {
  koId: FinalKoId | null;
  playerName: string;
  unlocked: boolean;
  equipped: boolean;
  busy?: boolean;
  onClose: () => void;
  onEquip?: (koId: FinalKoId) => Promise<void>;
}

const VIEWER_ROLES: Array<{ id: FinisherViewerRole; label: string }> = [
  { id: 'dual', label: 'Dual-Cam' },
  { id: 'attacker', label: 'Attacker POV' },
  { id: 'defender', label: 'Defender POV' },
];

export const FinalKoPreviewModal: React.FC<FinalKoPreviewModalProps> = ({
  koId,
  playerName,
  unlocked,
  equipped,
  busy = false,
  onClose,
  onEquip,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [replayNonce, setReplayNonce] = useState(0);
  const [previewSide, setPreviewSide] = useState<'left' | 'right'>('left');
  const [viewerRole, setViewerRole] = useState<FinisherViewerRole>('dual');
  const [previewSfx, setPreviewSfx] = useState(true);

  useEffect(() => {
    if (!koId) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const startMs = performance.now();
    const sfxFlags = { hitStop: false, windup: false, impact: false };

    const tick = (now: number) => {
      const elapsed = now - startMs;
      const progress = Math.min(1, elapsed / FINAL_KO_DURATION_MS);
      const w = canvas.width;
      const h = canvas.height;

      if (previewSfx) {
        if (!sfxFlags.windup && progress >= 0.08) {
          sfxFlags.windup = true;
          if (koId === 'snipe') soundFx.playSniperBolt();
          else if (koId === 'icebreaker') soundFx.playCryoEffect(false);
          else if (koId === 'the_nuke') soundFx.playNukeEffect(false);
          else if (koId === 'hollow_purple') soundFx.playHollowPurpleEffect(false);
          else if (isPack3SignatureFinisher(koId)) soundFx.playPack3FinisherEffect(koId, false);
          else soundFx.playPack2FinisherEffect(koId, false);
        }
        if (!sfxFlags.impact && progress >= 0.62) {
          sfxFlags.impact = true;
          if (koId === 'snipe') soundFx.playSniperShot();
          else if (koId === 'icebreaker') soundFx.playCryoEffect(true);
          else if (koId === 'the_nuke') soundFx.playNukeEffect(true);
          else if (koId === 'hollow_purple') soundFx.playHollowPurpleEffect(true);
          else if (isPack3SignatureFinisher(koId)) soundFx.playPack3FinisherEffect(koId, true);
          else soundFx.playPack2FinisherEffect(koId, true);
        }
      }

      ctx.clearRect(0, 0, w, h);
      renderFinalKoScene({
        ctx,
        w,
        h,
        groundY: h - 48,
        progress,
        koId,
        attackerName: playerName || 'Duelist',
        defenderName: 'Arena Dummy',
        attackerColor: '#F8FAFC',
        defenderColor: '#94A3B8',
        attackerSide: previewSide,
        viewerRole,
      });

      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [koId, playerName, previewSide, previewSfx, replayNonce, viewerRole]);

  if (!koId) return null;
  const spec = getFinalKoSpec(koId);
  if (!spec) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview Final KO ${spec.name}`}
      data-testid="final-ko-preview-modal"
      className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 transition-opacity duration-200"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-700/90 shadow-2xl overflow-hidden text-white">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="font-display text-sm sm:text-base font-extrabold truncate">
                {spec.name}{' '}
                <span className="text-xs font-mono text-amber-300 font-semibold">
                  · {spec.subtitle}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 truncate">{spec.description}</div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewSfx((s) => !s)}
              aria-label={previewSfx ? 'Mute preview SFX' : 'Unmute preview SFX'}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              {previewSfx ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Final KO preview"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 bg-[#09090B]">
          <canvas
            ref={canvasRef}
            width={640}
            height={320}
            data-testid="final-ko-preview-canvas"
            className="w-full h-auto rounded-xl border border-slate-800 bg-[#09090B] block"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-900 border-t border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setReplayNonce((n) => n + 1)}
              data-testid="final-ko-replay-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-100 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Replay
            </button>
            <button
              type="button"
              onClick={() => {
                setPreviewSide((s) => (s === 'left' ? 'right' : 'left'));
                setReplayNonce((n) => n + 1);
              }}
              data-testid="final-ko-side-toggle-btn"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-mono font-bold text-amber-300 cursor-pointer"
            >
              {previewSide === 'left' ? 'Left → Right' : 'Right → Left'}
            </button>
            <button
              type="button"
              onClick={() => {
                const idx = VIEWER_ROLES.findIndex((r) => r.id === viewerRole);
                const next = VIEWER_ROLES[(idx + 1) % VIEWER_ROLES.length];
                setViewerRole(next.id);
                setReplayNonce((n) => n + 1);
              }}
              data-testid="final-ko-pov-toggle-btn"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-mono font-bold text-sky-300 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              {VIEWER_ROLES.find((r) => r.id === viewerRole)?.label}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {unlocked && onEquip ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onEquip(spec.id)}
                data-testid="final-ko-preview-equip-btn"
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  equipped
                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                }`}
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                {equipped ? 'Equipped (Unequip)' : 'Equip Final KO'}
              </button>
            ) : (
              <span className="text-xs font-mono text-slate-400">Unlock: {spec.unlockHint}</span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
