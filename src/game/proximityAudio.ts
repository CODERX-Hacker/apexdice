export type MicMode = 'active' | 'ptt' | 'muted';

export interface SpatialAudioParams {
  /** Normalized 0..1 linear gain applied to incoming opponent voice. */
  gain: number;
  /** Low-pass cutoff frequency in Hz (crisp ~18000Hz close up, muffled ~900Hz when far). */
  lowpassFreqHz: number;
  /** Stereo pan in [-0.75, +0.75] based on opponent position relative to listener. */
  pan: number;
  /** Human-readable proximity band for accessibility labels. */
  proximityZone: 'close' | 'mid' | 'far' | 'deafened';
}

export interface VoiceHudState {
  micMode: MicMode;
  deafened: boolean;
  pttHeld: boolean;
  localSpeaking: boolean;
  remoteSpeaking: boolean;
  localLevel: number;
  remoteLevel: number;
  distanceNormalized: number;
}

const MIN_GAIN = 0.16;
const MAX_GAIN = 1.0;
const MIN_LOWPASS_HZ = 900;
const MAX_LOWPASS_HZ = 18000;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Cycles outgoing microphone mode:
 * Active (Green) -> Push-to-Talk (Yellow) -> Muted (Red slash) -> Active
 */
export function cycleMicMode(current: MicMode): MicMode {
  if (current === 'active') return 'ptt';
  if (current === 'ptt') return 'muted';
  return 'active';
}

/**
 * Determines whether the local player's microphone should currently transmit audio.
 */
export function isMicTransmitting(mode: MicMode, pttHeld: boolean): boolean {
  if (mode === 'active') return true;
  if (mode === 'ptt') return pttHeld;
  return false;
}

/**
 * Computes Web Audio spatial falloff (volume, low-pass muffling, and stereo pan)
 * dynamically from the in-game horizontal distance between the two stickmen.
 *
 * @param distanceNormalized Distance between stickmen normalized to [0, 1] of arena width.
 *   0.0 = point-blank clash/combo, 0.5 = standard arena spacing, 1.0 = knocked across arena.
 * @param isDeafened When true, blocks incoming opponent voice without affecting outgoing mic.
 * @param relativeHorizontal Offset (remoteX - localX) normalized in [-1, 1] for stereo panning.
 */
export function computeSpatialAudioParams(
  distanceNormalized: number,
  isDeafened: boolean,
  relativeHorizontal = 0,
): SpatialAudioParams {
  if (isDeafened) {
    return {
      gain: 0,
      lowpassFreqHz: MIN_LOWPASS_HZ,
      pan: 0,
      proximityZone: 'deafened',
    };
  }

  const d = clamp(Number.isFinite(distanceNormalized) ? distanceNormalized : 0.5, 0, 1);
  // Smooth falloff curve: close quarters (<= 0.22) stays crystal-clear & loud; far knockback drops sharply
  const effectiveT = clamp((d - 0.14) / 0.86, 0, 1);
  const curved = Math.pow(effectiveT, 1.35);

  const gain = Number((MAX_GAIN - curved * (MAX_GAIN - MIN_GAIN)).toFixed(3));
  // Exponential frequency sweep for perceptually linear low-pass muffling
  const logMin = Math.log(MIN_LOWPASS_HZ);
  const logMax = Math.log(MAX_LOWPASS_HZ);
  const lowpassFreqHz = Math.round(Math.exp(logMax - curved * (logMax - logMin)));

  const pan = Number(clamp(relativeHorizontal * 0.75, -0.75, 0.75).toFixed(3));
  const proximityZone: SpatialAudioParams['proximityZone'] =
    d <= 0.32 ? 'close' : d <= 0.68 ? 'mid' : 'far';

  return {
    gain,
    lowpassFreqHz,
    pan,
    proximityZone,
  };
}

/**
 * Detects real-time speaking state from an AnalyserNode RMS level (0..1).
 */
export function computeVoiceActivity(rmsLevel: number, threshold = 0.045): boolean {
  return Number.isFinite(rmsLevel) && rmsLevel >= threshold;
}

/**
 * Computes normalized stickman separation [0..1] from pixel X coordinates.
 */
export function computeStickmanDistanceNormalized(
  p1X: number,
  p2X: number,
  arenaWidth: number,
): number {
  if (!Number.isFinite(arenaWidth) || arenaWidth <= 0) return 0.5;
  return clamp(Math.abs(p2X - p1X) / arenaWidth, 0, 1);
}
