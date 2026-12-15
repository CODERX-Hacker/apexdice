import React from 'react';
import { HeadphoneOff, Headphones, Mic, MicOff, PhoneOff } from 'lucide-react';
import { MicMode } from '../game/proximityAudio';
import { MicPermissionState } from '../services/proximityVoiceService';

interface VoiceAudioHudProps {
  voiceEnabled: boolean;
  micMode: MicMode;
  pttPressed: boolean;
  deafened: boolean;
  localSpeaking: boolean;
  peerConnected: boolean;
  micPermission: MicPermissionState;
  onToggleVoiceEnabled: () => void;
  onCycleMicMode: () => void;
  onToggleDeafen: () => void;
  onPttHoldChange?: (pressed: boolean) => void;
}

export const VoiceAudioHud: React.FC<VoiceAudioHudProps> = ({
  voiceEnabled,
  micMode,
  pttPressed,
  deafened,
  localSpeaking,
  peerConnected,
  micPermission,
  onToggleVoiceEnabled,
  onCycleMicMode,
  onToggleDeafen,
  onPttHoldChange,
}) => {
  if (!voiceEnabled) {
    return (
      <button
        type="button"
        data-testid="voice-chat-enable-btn"
        onClick={onToggleVoiceEnabled}
        aria-label="Enable Voice Chat"
        title="Join optional room voice chat (microphone starts only when unmuted)"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 border border-slate-300 hover:border-emerald-400 text-xs font-semibold text-slate-800 hover:text-emerald-800 transition-colors cursor-pointer whitespace-nowrap"
      >
        <Mic className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
        Voice Chat
      </button>
    );
  }

  const isTransmitting = micMode === 'active' || (micMode === 'ptt' && pttPressed);
  const micDenied = micPermission === 'denied' || micPermission === 'unavailable';

  const micLabel = micDenied
    ? micPermission === 'unavailable'
      ? 'No Mic'
      : 'Mic Blocked'
    : micMode === 'active'
    ? 'Mic Live'
    : micMode === 'ptt'
    ? pttPressed
      ? 'Talking (V)'
      : 'PTT (V)'
    : 'Mic Muted';

  const micClasses = micDenied
    ? 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100'
    : micMode === 'active'
    ? 'bg-emerald-50 border-emerald-400 text-emerald-800 hover:bg-emerald-100'
    : micMode === 'ptt'
    ? pttPressed
      ? 'bg-amber-100 border-amber-500 text-amber-900'
      : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
    : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200';

  return (
    <div
      role="group"
      aria-label="Voice Chat Controls"
      data-testid="voice-audio-hud"
      className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-50 border border-slate-300 shadow-xs"
    >
      <button
        type="button"
        data-testid="voice-mic-btn"
        data-mic-mode={micMode}
        data-transmitting={isTransmitting ? 'true' : 'false'}
        onClick={onCycleMicMode}
        aria-label={`Cycle microphone mode (currently ${micLabel})`}
        title={
          micDenied
            ? 'Microphone permission blocked or unavailable in browser'
            : 'Click to cycle Mic: Push-to-Talk (Hold V) -> Muted -> Mic Live'
        }
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${micClasses}`}
      >
        {micMode === 'muted' || micDenied ? (
          <MicOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Mic
            className={`w-3.5 h-3.5 shrink-0 ${localSpeaking ? 'animate-pulse' : ''}`}
            aria-hidden="true"
          />
        )}
        <span>{micLabel}</span>
      </button>

      {micMode === 'ptt' && !micDenied && onPttHoldChange && (
        <button
          type="button"
          data-testid="voice-ptt-hold-btn"
          aria-label="Hold to talk"
          title="Press and hold to talk (or hold V on keyboard)"
          onPointerDown={() => onPttHoldChange(true)}
          onPointerUp={() => onPttHoldChange(false)}
          onPointerLeave={() => onPttHoldChange(false)}
          onPointerCancel={() => onPttHoldChange(false)}
          className={`px-2 py-1 rounded-md border text-xs font-bold transition-colors cursor-pointer select-none whitespace-nowrap ${
            pttPressed
              ? 'bg-emerald-600 border-emerald-700 text-white'
              : 'bg-amber-400 hover:bg-amber-300 border-amber-500 text-slate-950'
          }`}
        >
          Hold
        </button>
      )}

      <button
        type="button"
        data-testid="voice-deafen-btn"
        data-deafened={deafened ? 'true' : 'false'}
        onClick={onToggleDeafen}
        aria-label={deafened ? 'Undeafen incoming voice chat' : 'Deafen incoming voice chat'}
        title={
          deafened
            ? 'Incoming voice muted (click to hear opponent)'
            : peerConnected
            ? 'Voice connected (click to mute incoming audio)'
            : 'Listening for opponent voice (click to deafen)'
        }
        className={`p-1.5 rounded-md border text-xs transition-colors cursor-pointer ${
          deafened
            ? 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100'
            : peerConnected
            ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
        }`}
      >
        {deafened ? (
          <HeadphoneOff className="w-3.5 h-3.5" aria-hidden="true" />
        ) : (
          <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
        )}
      </button>

      <button
        type="button"
        data-testid="voice-chat-disable-btn"
        onClick={onToggleVoiceEnabled}
        aria-label="Leave Voice Chat"
        title="Turn off voice chat and disconnect microphone"
        className="p-1.5 rounded-md bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-300 text-slate-500 hover:text-rose-700 transition-colors cursor-pointer"
      >
        <PhoneOff className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );
};
