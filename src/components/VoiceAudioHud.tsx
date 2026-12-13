import React from 'react';
import { HeadphoneOff, Headphones, Mic, MicOff } from 'lucide-react';
import { MicMode } from '../game/proximityAudio';

interface VoiceAudioHudProps {
  micMode: MicMode;
  pttPressed: boolean;
  deafened: boolean;
  localSpeaking: boolean;
  micPermission?: 'idle' | 'granted' | 'denied' | 'unavailable';
  onCycleMic: () => void;
  onToggleDeafen: () => void;
  onPttChange?: (pressed: boolean) => void;
}

export const VoiceAudioHud: React.FC<VoiceAudioHudProps> = ({
  micMode,
  pttPressed,
  deafened,
  localSpeaking,
  micPermission = 'idle',
  onCycleMic,
  onToggleDeafen,
  onPttChange,
}) => {
  const micStateTitle =
    micMode === 'active'
      ? 'Mic Active (Open Mic) — Click for Push-to-Talk'
      : micMode === 'ptt'
      ? 'Push-to-Talk (Hold V) — Click to Mute'
      : 'Mic Muted — Click to Activate';

  const micColors =
    micMode === 'active'
      ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-300 text-white'
      : micMode === 'ptt'
      ? pttPressed
        ? 'bg-amber-400 hover:bg-amber-300 border-amber-200 text-slate-950'
        : 'bg-amber-500/90 hover:bg-amber-400 border-amber-300 text-slate-950'
      : 'bg-slate-900/90 hover:bg-slate-800 border-rose-500/80 text-rose-400';

  const headphoneColors = deafened
    ? 'bg-slate-900/90 hover:bg-slate-800 border-rose-500/80 text-rose-400'
    : 'bg-slate-900/90 hover:bg-slate-800 border-slate-300/80 text-white';

  return (
    <div
      data-testid="voice-audio-hud"
      role="group"
      aria-label="Proximity Voice Audio Controls"
      className="fixed top-3 right-3 z-[55] flex items-center gap-1.5 rounded-xl bg-slate-950/85 backdrop-blur-md border border-slate-700/80 p-1.5 shadow-lg"
    >
      {/* Outgoing Mic Button: Active (Green) -> Push-to-Talk (Yellow) -> Muted (Red slash) */}
      <button
        type="button"
        data-testid="hud-mic-btn"
        data-mic-mode={micMode}
        title={
          micPermission === 'denied'
            ? `${micStateTitle} (Microphone access blocked by browser)`
            : micStateTitle
        }
        aria-label={micStateTitle}
        onClick={onCycleMic}
        onPointerDown={(e) => {
          if (micMode === 'ptt' && e.button === 2) {
            onPttChange?.(true);
          }
        }}
        onPointerUp={() => {
          if (micMode === 'ptt') onPttChange?.(false);
        }}
        className={`relative inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-all cursor-pointer ${micColors}`}
      >
        {localSpeaking && (
          <span
            aria-hidden="true"
            className="absolute -inset-1 rounded-xl border-2 border-emerald-400/80 animate-ping pointer-events-none"
          />
        )}
        {micMode === 'muted' ? (
          <MicOff className="w-4 h-4" aria-hidden="true" />
        ) : (
          <Mic className="w-4 h-4" aria-hidden="true" />
        )}
        {micMode === 'ptt' && (
          <span
            aria-hidden="true"
            className="absolute -bottom-1 -right-1 px-1 rounded bg-slate-950 text-[8px] font-mono font-extrabold text-amber-300 border border-amber-400/70 leading-tight"
          >
            V
          </span>
        )}
      </button>

      {/* Incoming Headphone Button: Audio On (White) <-> Deafened/Muted (Red slash) */}
      <button
        type="button"
        data-testid="hud-headphone-btn"
        data-deafened={deafened ? 'true' : 'false'}
        title={
          deafened
            ? 'Incoming Audio Deafened — Click to Unmute'
            : 'Incoming Audio On — Click to Deafen'
        }
        aria-label={
          deafened
            ? 'Incoming Audio Deafened — Click to Unmute'
            : 'Incoming Audio On — Click to Deafen'
        }
        onClick={onToggleDeafen}
        className={`inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-all cursor-pointer ${headphoneColors}`}
      >
        {deafened ? (
          <HeadphoneOff className="w-4 h-4" aria-hidden="true" />
        ) : (
          <Headphones className="w-4 h-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
};
