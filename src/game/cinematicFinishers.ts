import { FinalKoId } from './profileStats';

export type FinisherViewerRole = 'dual' | 'attacker' | 'defender';

export type FinisherCameraShot =
  | 'hitstop'
  | 'attacker_ots'
  | 'defender_fpv'
  | 'scope_lock'
  | 'sky_panic'
  | 'midair_merge'
  | 'low_angle_track'
  | 'climax_wide';

export interface FinisherCameraState {
  shot: FinisherCameraShot;
  shotProgress: number;
  isHitStop: boolean;
  /** Progress normalized to 0..1 strictly after the 0.3s hit-stop freeze frame. */
  actionProgress: number;
  /** Letterbox cinema bar ratio 0..1 (full widescreen cinema bars during finisher). */
  letterbox: number;
}

export const HIT_STOP_DURATION_MS = 300;
export const CINEMATIC_FINAL_KO_DURATION_MS = 4400;
export const HIT_STOP_PROGRESS_END = HIT_STOP_DURATION_MS / CINEMATIC_FINAL_KO_DURATION_MS;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutCubic(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function easeInQuad(t: number): number {
  const c = clamp01(t);
  return c * c;
}

function smoothPulse(p: number, start: number, peak: number, end: number): number {
  if (p <= start || p >= end) return 0;
  if (p <= peak) return easeOutCubic((p - start) / Math.max(0.0001, peak - start));
  return 1 - easeInOutCubic((p - peak) / Math.max(0.0001, end - peak));
}

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Resolves the synchronized Dual-POV cinematic camera shot for any finisher.
 * Every finisher begins with a 0.3s manga hit-stop freeze frame and cuts dynamically
 * between Attacker over-the-shoulder action views and Defender reaction / first-person views.
 */
export function resolveFinisherCameraShot(
  koId: FinalKoId,
  rawProgress: number,
  viewerRole: FinisherViewerRole = 'dual',
): FinisherCameraState {
  const p = clamp01(rawProgress);
  const letterbox =
    p < 0.06 ? easeOutCubic(p / 0.06) : p > 0.93 ? easeInOutCubic((1 - p) / 0.07) : 1;

  if (p < HIT_STOP_PROGRESS_END) {
    return {
      shot: 'hitstop',
      shotProgress: clamp01(p / HIT_STOP_PROGRESS_END),
      isHitStop: true,
      actionProgress: 0,
      letterbox,
    };
  }

  const ap = clamp01((p - HIT_STOP_PROGRESS_END) / (1 - HIT_STOP_PROGRESS_END));

  if (koId === 'snipe') {
    if (ap < 0.3) {
      // Attacker steps back, materializes sniper, pulls bolt (Defender POV adds brief helpless lock-on dread)
      const shot: FinisherCameraShot = viewerRole === 'defender' && ap > 0.2 ? 'defender_fpv' : 'attacker_ots';
      return { shot, shotProgress: ap / 0.3, isHitStop: false, actionProgress: ap, letterbox };
    }
    if (ap < 0.65) {
      // Both players lock into the synced first-person sniper scope view!
      return {
        shot: 'scope_lock',
        shotProgress: (ap - 0.3) / 0.35,
        isHitStop: false,
        actionProgress: ap,
        letterbox,
      };
    }
    return {
      shot: 'climax_wide',
      shotProgress: (ap - 0.65) / 0.35,
      isHitStop: false,
      actionProgress: ap,
      letterbox,
    };
  }

  if (koId === 'icebreaker') {
    if (ap < 0.28) {
      return {
        shot: 'attacker_ots',
        shotProgress: ap / 0.28,
        isHitStop: false,
        actionProgress: ap,
        letterbox,
      };
    }
    if (ap < 0.6) {
      return {
        shot: 'defender_fpv',
        shotProgress: (ap - 0.28) / 0.32,
        isHitStop: false,
        actionProgress: ap,
        letterbox,
      };
    }
    return {
      shot: 'low_angle_track',
      shotProgress: (ap - 0.6) / 0.4,
      isHitStop: false,
      actionProgress: ap,
      letterbox,
    };
  }

  if (koId === 'the_nuke') {
    if (ap < 0.32) {
      return {
        shot: 'attacker_ots',
        shotProgress: ap / 0.32,
        isHitStop: false,
        actionProgress: ap,
        letterbox,
      };
    }
    if (ap < 0.62) {
      return {
        shot: 'sky_panic',
        shotProgress: (ap - 0.32) / 0.3,
        isHitStop: false,
        actionProgress: ap,
        letterbox,
      };
    }
    return {
      shot: 'climax_wide',
      shotProgress: (ap - 0.62) / 0.38,
      isHitStop: false,
      actionProgress: ap,
      letterbox,
    };
  }

  if (koId === 'hollow_purple') {
    if (ap < 0.34) {
      return {
        shot: 'attacker_ots',
        shotProgress: ap / 0.34,
        isHitStop: false,
        actionProgress: ap,
        letterbox,
      };
    }
    if (ap < 0.62) {
      return {
        shot: 'midair_merge',
        shotProgress: (ap - 0.34) / 0.28,
        isHitStop: false,
        actionProgress: ap,
        letterbox,
      };
    }
    return {
      shot: 'climax_wide',
      shotProgress: (ap - 0.62) / 0.38,
      isHitStop: false,
      actionProgress: ap,
      letterbox,
    };
  }

  if (koId === 'frag_out') {
    if (ap < 0.3) {
      return { shot: 'attacker_ots', shotProgress: ap / 0.3, isHitStop: false, actionProgress: ap, letterbox };
    }
    if (ap < 0.6) {
      return {
        shot: 'low_angle_track',
        shotProgress: (ap - 0.3) / 0.3,
        isHitStop: false,
        actionProgress: ap,
        letterbox,
      };
    }
    return { shot: 'climax_wide', shotProgress: (ap - 0.6) / 0.4, isHitStop: false, actionProgress: ap, letterbox };
  }

  if (koId === 'black_flash') {
    if (ap < 0.32) {
      return { shot: 'attacker_ots', shotProgress: ap / 0.32, isHitStop: false, actionProgress: ap, letterbox };
    }
    if (ap < 0.52) {
      return {
        shot: 'low_angle_track',
        shotProgress: (ap - 0.32) / 0.2,
        isHitStop: false,
        actionProgress: ap,
        letterbox,
      };
    }
    return { shot: 'climax_wide', shotProgress: (ap - 0.52) / 0.48, isHitStop: false, actionProgress: ap, letterbox };
  }

  if (koId === 'crimson_chain') {
    if (ap < 0.34) {
      return { shot: 'attacker_ots', shotProgress: ap / 0.34, isHitStop: false, actionProgress: ap, letterbox };
    }
    if (ap < 0.62) {
      return {
        shot: 'midair_merge',
        shotProgress: (ap - 0.34) / 0.28,
        isHitStop: false,
        actionProgress: ap,
        letterbox,
      };
    }
    return { shot: 'climax_wide', shotProgress: (ap - 0.62) / 0.38, isHitStop: false, actionProgress: ap, letterbox };
  }

  if (koId === 'orbital_laser') {
    if (ap < 0.28) {
      return { shot: 'attacker_ots', shotProgress: ap / 0.28, isHitStop: false, actionProgress: ap, letterbox };
    }
    if (ap < 0.6) {
      return {
        shot: 'defender_fpv',
        shotProgress: (ap - 0.28) / 0.32,
        isHitStop: false,
        actionProgress: ap,
        letterbox,
      };
    }
    return { shot: 'climax_wide', shotProgress: (ap - 0.6) / 0.4, isHitStop: false, actionProgress: ap, letterbox };
  }

  if (koId === 'soul_reaper') {
    if (ap < 0.34) {
      return { shot: 'attacker_ots', shotProgress: ap / 0.34, isHitStop: false, actionProgress: ap, letterbox };
    }
    if (ap < 0.56) {
      return {
        shot: 'low_angle_track',
        shotProgress: (ap - 0.34) / 0.22,
        isHitStop: false,
        actionProgress: ap,
        letterbox,
      };
    }
    return { shot: 'climax_wide', shotProgress: (ap - 0.56) / 0.44, isHitStop: false, actionProgress: ap, letterbox };
  }

  if (koId === 'magma_eruption') {
    if (ap < 0.28) {
      return { shot: 'attacker_ots', shotProgress: ap / 0.28, isHitStop: false, actionProgress: ap, letterbox };
    }
    if (ap < 0.58) {
      return {
        shot: 'low_angle_track',
        shotProgress: (ap - 0.28) / 0.3,
        isHitStop: false,
        actionProgress: ap,
        letterbox,
      };
    }
    return { shot: 'climax_wide', shotProgress: (ap - 0.58) / 0.42, isHitStop: false, actionProgress: ap, letterbox };
  }

  if (koId === 'gravity_crush') {
    if (ap < 0.3) {
      return { shot: 'attacker_ots', shotProgress: ap / 0.3, isHitStop: false, actionProgress: ap, letterbox };
    }
    if (ap < 0.62) {
      return {
        shot: 'midair_merge',
        shotProgress: (ap - 0.3) / 0.32,
        isHitStop: false,
        actionProgress: ap,
        letterbox,
      };
    }
    return { shot: 'climax_wide', shotProgress: (ap - 0.62) / 0.38, isHitStop: false, actionProgress: ap, letterbox };
  }

  if (koId === 'gatling_barrage') {
    if (ap < 0.28) {
      return { shot: 'attacker_ots', shotProgress: ap / 0.28, isHitStop: false, actionProgress: ap, letterbox };
    }
    if (ap < 0.66) {
      return {
        shot: 'low_angle_track',
        shotProgress: (ap - 0.28) / 0.38,
        isHitStop: false,
        actionProgress: ap,
        letterbox,
      };
    }
    return { shot: 'climax_wide', shotProgress: (ap - 0.66) / 0.34, isHitStop: false, actionProgress: ap, letterbox };
  }

  if (koId === 'domain_collapse') {
    if (ap < 0.3) {
      return { shot: 'attacker_ots', shotProgress: ap / 0.3, isHitStop: false, actionProgress: ap, letterbox };
    }
    if (ap < 0.62) {
      return { shot: 'low_angle_track', shotProgress: (ap - 0.3) / 0.32, isHitStop: false, actionProgress: ap, letterbox };
    }
    return { shot: 'climax_wide', shotProgress: (ap - 0.62) / 0.38, isHitStop: false, actionProgress: ap, letterbox };
  }

  if (koId === 'railgun_coin') {
    if (ap < 0.32) {
      return { shot: 'attacker_ots', shotProgress: ap / 0.32, isHitStop: false, actionProgress: ap, letterbox };
    }
    if (ap < 0.62) {
      return { shot: 'defender_fpv', shotProgress: (ap - 0.32) / 0.3, isHitStop: false, actionProgress: ap, letterbox };
    }
    return { shot: 'climax_wide', shotProgress: (ap - 0.62) / 0.38, isHitStop: false, actionProgress: ap, letterbox };
  }

  if (koId === 'time_stop') {
    if (ap < 0.3) {
      return { shot: 'attacker_ots', shotProgress: ap / 0.3, isHitStop: false, actionProgress: ap, letterbox };
    }
    if (ap < 0.65) {
      return { shot: 'low_angle_track', shotProgress: (ap - 0.3) / 0.35, isHitStop: false, actionProgress: ap, letterbox };
    }
    return { shot: 'climax_wide', shotProgress: (ap - 0.65) / 0.35, isHitStop: false, actionProgress: ap, letterbox };
  }

  if (koId === 'dragon_fang') {
    if (ap < 0.3) {
      return { shot: 'attacker_ots', shotProgress: ap / 0.3, isHitStop: false, actionProgress: ap, letterbox };
    }
    if (ap < 0.62) {
      return { shot: 'midair_merge', shotProgress: (ap - 0.3) / 0.32, isHitStop: false, actionProgress: ap, letterbox };
    }
    return { shot: 'climax_wide', shotProgress: (ap - 0.62) / 0.38, isHitStop: false, actionProgress: ap, letterbox };
  }

  if (koId === 'mirror_dimension') {
    if (ap < 0.3) {
      return { shot: 'attacker_ots', shotProgress: ap / 0.3, isHitStop: false, actionProgress: ap, letterbox };
    }
    if (ap < 0.62) {
      return { shot: 'defender_fpv', shotProgress: (ap - 0.3) / 0.32, isHitStop: false, actionProgress: ap, letterbox };
    }
    return { shot: 'climax_wide', shotProgress: (ap - 0.62) / 0.38, isHitStop: false, actionProgress: ap, letterbox };
  }

  if (koId === 'black_hole') {
    if (ap < 0.3) {
      return { shot: 'attacker_ots', shotProgress: ap / 0.3, isHitStop: false, actionProgress: ap, letterbox };
    }
    if (ap < 0.65) {
      return { shot: 'low_angle_track', shotProgress: (ap - 0.3) / 0.35, isHitStop: false, actionProgress: ap, letterbox };
    }
    return { shot: 'climax_wide', shotProgress: (ap - 0.65) / 0.35, isHitStop: false, actionProgress: ap, letterbox };
  }

  if (koId === 'judgement_cut') {
    if (ap < 0.3) {
      return { shot: 'attacker_ots', shotProgress: ap / 0.3, isHitStop: false, actionProgress: ap, letterbox };
    }
    if (ap < 0.64) {
      return { shot: 'low_angle_track', shotProgress: (ap - 0.3) / 0.34, isHitStop: false, actionProgress: ap, letterbox };
    }
    return { shot: 'climax_wide', shotProgress: (ap - 0.64) / 0.36, isHitStop: false, actionProgress: ap, letterbox };
  }

  if (koId === 'hellfire_slam') {
    if (ap < 0.28) {
      return { shot: 'attacker_ots', shotProgress: ap / 0.28, isHitStop: false, actionProgress: ap, letterbox };
    }
    if (ap < 0.6) {
      return { shot: 'sky_panic', shotProgress: (ap - 0.28) / 0.32, isHitStop: false, actionProgress: ap, letterbox };
    }
    return { shot: 'climax_wide', shotProgress: (ap - 0.6) / 0.4, isHitStop: false, actionProgress: ap, letterbox };
  }

  // Legacy 5 finishers still get hit-stop + Dual-POV cinematic framing
  return {
    shot: ap < 0.3 ? 'attacker_ots' : ap < 0.56 ? (viewerRole === 'defender' ? 'defender_fpv' : 'climax_wide') : 'climax_wide',
    shotProgress: ap,
    isHitStop: false,
    actionProgress: ap,
    letterbox,
  };
}

/**
 * Draws the global 0.3-second B&W manga-style impact freeze frame shared by EVERY finisher.
 */
export function drawMangaHitStopFrame(params: {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  groundY: number;
  attackerSide: 'left' | 'right';
  shotProgress: number; // 0..1 over the freeze window
}): void {
  const { ctx, w, h, groundY, shotProgress } = params;
  const fadeIn = easeOutCubic(clamp01(shotProgress / 0.35));

  ctx.save();
  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, 0, w, h);

  // Soft atmospheric gradient backdrop (no harsh white speedline pop)
  const bgGrad = ctx.createRadialGradient(w * 0.5, groundY * 0.5, 20, w * 0.5, groundY * 0.5, Math.max(w, h) * 0.75);
  bgGrad.addColorStop(0, `rgba(24, 24, 27, ${0.9 * fadeIn})`);
  bgGrad.addColorStop(1, '#09090B');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Ground horizon line
  ctx.strokeStyle = '#27272A';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(w, groundY);
  ctx.stroke();

  ctx.restore();
}

function drawSilhouetteStickman(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: 1 | -1,
  color: string,
  scale = 1,
  lean = 0,
  armAngle = -0.3,
  knockedOut = 0,
  opts?: {
    crouch?: number;
    offArmAngle?: number;
    kneeling?: boolean;
    clutchChest?: boolean;
    handsUp?: boolean;
    headTiltUp?: boolean;
    alpha?: number;
    outlineColor?: string;
  },
) {
  const s = scale;
  const crouch = opts?.crouch ?? 0;
  const ko = clamp01(knockedOut);
  const f = facing;

  ctx.save();
  if (opts?.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  ctx.translate(x, y);
  if (ko > 0) {
    ctx.rotate(-f * ko * 1.48);
    ctx.translate(0, ko * 16 * s);
  }

  const hipY = opts?.kneeling ? -24 * s : (-38 + crouch * 16) * s;
  const legSpan = (15 + crouch * 9) * s;
  const torsoLen = 32 * s;
  const shX = Math.sin(lean) * torsoLen * f;
  const shY = hipY - Math.cos(lean) * torsoLen;
  const headX = shX + Math.sin(lean) * 14 * s * f + (opts?.headTiltUp ? -f * 2 * s : 0);
  const headY = shY - Math.cos(lean) * 14 * s - (opts?.headTiltUp ? 2 * s : 0);

  const renderLimbs = (stroke: string, lw: number) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Legs
    ctx.beginPath();
    if (opts?.kneeling) {
      ctx.moveTo(0, hipY);
      ctx.lineTo(f * 13 * s, -4 * s);
      ctx.lineTo(-f * 8 * s, 0);
      ctx.moveTo(0, hipY);
      ctx.lineTo(-f * 12 * s, -6 * s);
      ctx.lineTo(-f * 22 * s, 0);
    } else {
      ctx.moveTo(0, hipY);
      ctx.lineTo(-f * legSpan * 0.55, hipY + 18 * s);
      ctx.lineTo(-f * legSpan, 0);
      ctx.moveTo(0, hipY);
      ctx.lineTo(f * legSpan * 0.65, hipY + (18 - crouch * 6) * s);
      ctx.lineTo(f * legSpan, 0);
    }
    ctx.stroke();

    // Torso
    ctx.beginPath();
    ctx.moveTo(0, hipY);
    ctx.lineTo(shX, shY);
    ctx.stroke();

    // Arms
    if (opts?.clutchChest) {
      const chestX = shX + f * 4 * s;
      const chestY = shY + 13 * s;
      ctx.beginPath();
      ctx.moveTo(shX, shY + 2 * s);
      ctx.lineTo(shX + f * 15 * s, shY + 14 * s);
      ctx.lineTo(chestX, chestY);
      ctx.moveTo(shX, shY + 2 * s);
      ctx.lineTo(shX - f * 12 * s, shY + 16 * s);
      ctx.lineTo(chestX, chestY + 2 * s);
      ctx.stroke();
    } else if (opts?.handsUp) {
      ctx.beginPath();
      ctx.moveTo(shX, shY + 2 * s);
      ctx.lineTo(shX + f * 16 * s, shY - 14 * s);
      ctx.lineTo(shX + f * 10 * s, shY - 30 * s);
      ctx.moveTo(shX, shY + 2 * s);
      ctx.lineTo(shX - f * 16 * s, shY - 12 * s);
      ctx.lineTo(shX - f * 10 * s, shY - 28 * s);
      ctx.stroke();
    } else {
      const offAng = opts?.offArmAngle ?? 0.9;
      const oeX = shX + Math.cos(offAng) * 14 * s * -f;
      const oeY = shY + Math.sin(offAng) * 14 * s;
      const ohX = oeX + Math.cos(offAng - 0.25) * 14 * s * -f;
      const ohY = oeY + Math.sin(offAng - 0.25) * 14 * s;
      const eX = shX + Math.cos(armAngle) * 15 * s * f;
      const eY = shY + Math.sin(armAngle) * 15 * s;
      const hX = eX + Math.cos(armAngle + 0.1) * 15 * s * f;
      const hY = eY + Math.sin(armAngle + 0.1) * 15 * s;

      ctx.beginPath();
      ctx.moveTo(shX, shY + 2 * s);
      ctx.lineTo(oeX, oeY);
      ctx.lineTo(ohX, ohY);
      ctx.moveTo(shX, shY + 2 * s);
      ctx.lineTo(eX, eY);
      ctx.lineTo(hX, hY);
      ctx.stroke();
    }
  };

  if (opts?.outlineColor) {
    renderLimbs(opts.outlineColor, 7.2 * s);
  }
  renderLimbs(color, 4.4 * s);

  // Head
  if (opts?.outlineColor) {
    ctx.fillStyle = opts.outlineColor;
    ctx.beginPath();
    ctx.arc(headX, headY, 11.4 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(headX, headY, 9.6 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export interface NewFinisherRenderContext {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  groundY: number;
  koId: 'snipe' | 'icebreaker' | 'the_nuke' | 'hollow_purple';
  attackerSide: 'left' | 'right';
  viewerRole: FinisherViewerRole;
  camera: FinisherCameraState;
}

/**
 * 1. SNIPE (Long-Range Execution)
 * - Monochrome wasteland with drifting ash & howling wind
 * - Shadow step-back, anti-materiel sniper rifle materialization, one-knee drop, bolt pull
 * - Synced First-Person Sniper Scope POV with swaying crosshair locking onto Defender's head with red glint
 * - Muzzle flash, supersonic bullet trail with shockwave rings, crimson ink/blood lens splatters & Defender collapse
 */
function renderSnipeFinisher(rc: NewFinisherRenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const ap = camera.actionProgress;
  const startX = attackerSide === 'left' ? w * 0.24 : w * 0.76;
  const targetX = attackerSide === 'left' ? w * 0.77 : w * 0.23;

  // Gritty high-contrast monochrome wasteland sky & cracked ground
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0, '#0F1115');
  skyGrad.addColorStop(0.55, '#272A30');
  skyGrad.addColorStop(1, '#121316');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Howling diagonal wind streaks & drifting pale ash
  ctx.save();
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.14)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 14; i++) {
    const wy = (pseudoRand(i * 4.7) * groundY);
    const wx = ((pseudoRand(i * 9.3) * w - ap * w * 2.4 * dir) % (w + 180) + (w + 180)) % (w + 180) - 90;
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.lineTo(wx + 95 * dir, wy + 12);
    ctx.stroke();
  }
  for (let i = 0; i < 36; i++) {
    const ax = ((pseudoRand(i * 3.1) * w - ap * 240 * dir) % w + w) % w;
    const ay = ((pseudoRand(i * 8.4) * h + ap * 70 + Math.sin(ap * 18 + i) * 14) % h + h) % h;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(241, 245, 249, 0.55)' : 'rgba(148, 163, 184, 0.35)';
    ctx.fillRect(ax, ay, 2.2 + (i % 3), 1.6);
  }
  ctx.restore();

  // SHOT 1: Attacker steps into shadow, materializes heavy anti-materiel sniper rifle & cycles bolt
  if (camera.shot === 'attacker_ots' || camera.shot === 'defender_fpv') {
    const t = camera.shotProgress;
    // Wasteland floor
    ctx.fillStyle = '#18181B';
    ctx.fillRect(0, groundY, w, h - groundY);
    ctx.strokeStyle = '#71717A';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(w, groundY);
    ctx.stroke();

    // Jagged horizon wasteland silhouettes
    ctx.fillStyle = '#1E2026';
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    for (let i = 0; i <= 10; i++) {
      const rx = (i / 10) * w;
      const ry = groundY - 22 - pseudoRand(i * 7.1) * 44;
      ctx.lineTo(rx, ry);
    }
    ctx.lineTo(w, groundY);
    ctx.closePath();
    ctx.fill();

    // Defender in distance looking around tensely
    drawSilhouetteStickman(
      ctx,
      targetX,
      groundY,
      (dir === 1 ? -1 : 1) as 1 | -1,
      '#A1A1AA',
      0.95,
      Math.sin(t * 14) * 0.08,
      0.55,
      0,
    );

    // Shadow aura behind Attacker stepping back & dropping to one knee
    const kneelT = easeOutCubic(clamp01((t - 0.18) / 0.35));
    const ax = startX - dir * easeOutCubic(clamp01(t / 0.3)) * 28;
    const shadowGrad = ctx.createRadialGradient(ax, groundY - 40, 10, ax, groundY - 40, 125);
    shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
    shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.arc(ax, groundY - 40, 125, 0, Math.PI * 2);
    ctx.fill();

    drawSilhouetteStickman(ctx, ax, groundY, dir, '#F8FAFC', 1.28, 0.22 * kneelT, -0.05, 0, {
      kneeling: kneelT > 0.45,
      crouch: kneelT * 0.65,
      outlineColor: '#09090B',
    });

    // Materializing heavy anti-materiel sniper rifle
    const rifleAlpha = easeOutCubic(clamp01((t - 0.12) / 0.28));
    if (rifleAlpha > 0.02) {
      const rx = ax + dir * 8;
      const ry = groundY - lerp(62, 46, kneelT);
      ctx.save();
      ctx.globalAlpha = rifleAlpha;
      ctx.translate(rx, ry);
      ctx.scale(dir, 1);

      // Rifle stock & receiver
      ctx.fillStyle = '#09090B';
      ctx.strokeStyle = '#E4E4E7';
      ctx.lineWidth = 2;
      ctx.fillRect(-30, -5, 58, 11);
      ctx.strokeRect(-30, -5, 58, 11);
      // Heavy long barrel + anti-materiel muzzle brake
      ctx.fillStyle = '#27272A';
      ctx.fillRect(28, -3, 86, 6);
      ctx.strokeRect(28, -3, 86, 6);
      ctx.fillStyle = '#52525B';
      ctx.fillRect(110, -6, 16, 12);
      // Bipod deployed on knee
      ctx.strokeStyle = '#A1A1AA';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(64, 4);
      ctx.lineTo(74, 24);
      ctx.moveTo(64, 4);
      ctx.lineTo(54, 24);
      ctx.stroke();
      // Tactical Scope
      ctx.fillStyle = '#18181B';
      ctx.fillRect(4, -15, 36, 8);
      ctx.strokeStyle = '#F4F4F5';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(4, -15, 36, 8);

      // Bolt-action metallic clack pull spark (t = 0.58..0.92)
      const boltPulse = smoothPulse(t, 0.55, 0.72, 0.94);
      if (boltPulse > 0.02) {
        const boltX = 8 - boltPulse * 14;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(boltX, -4);
        ctx.lineTo(boltX - 6, -13);
        ctx.stroke();

        // Metallic glint star at bolt chamber
        const r = 18 * boltPulse;
        ctx.strokeStyle = '#FFFFFF';
        ctx.shadowColor = '#FFFFFF';
        ctx.shadowBlur = 12;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(boltX - r, -6);
        ctx.lineTo(boltX + r, -6);
        ctx.moveTo(boltX, -6 - r * 0.7);
        ctx.lineTo(boltX, -6 + r * 0.7);
        ctx.stroke();
      }
      ctx.restore();
    }
    return;
  }

  // SHOT 2: First-Person Sniper Scope POV (Synced for both players!)
  if (camera.shot === 'scope_lock') {
    const t = camera.shotProgress;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const scopeR = Math.min(w, h) * 0.38;

    // Crosshair sway decaying smoothly into dead-center headlock
    const lockFactor = easeInOutCubic(clamp01((t - 0.1) / 0.62));
    const swayAmt = (1 - lockFactor) * 44;
    const swayX = Math.sin(t * 15) * swayAmt + Math.cos(t * 9) * swayAmt * 0.45;
    const swayY = Math.cos(t * 13) * swayAmt * 0.65;

    // Magnified target view inside circular lens
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, scopeR, 0, Math.PI * 2);
    ctx.clip();

    const lensBg = ctx.createRadialGradient(cx, cy, scopeR * 0.2, cx, cy, scopeR);
    lensBg.addColorStop(0, '#3F3F46');
    lensBg.addColorStop(0.75, '#1F2024');
    lensBg.addColorStop(1, '#09090B');
    ctx.fillStyle = lensBg;
    ctx.fillRect(cx - scopeR, cy - scopeR, scopeR * 2, scopeR * 2);

    // Magnified Defender silhouette centered on head as crosshair locks in
    const defScreenX = cx + swayX;
    const defScreenY = cy + 162 + swayY;
    const tremble = Math.sin(t * 48) * 1.8;
    drawSilhouetteStickman(
      ctx,
      defScreenX + tremble,
      defScreenY,
      (dir === 1 ? -1 : 1) as 1 | -1,
      '#E4E4E7',
      2.7,
      -0.06,
      -0.9,
      0,
      { handsUp: t > 0.45, outlineColor: '#09090B' },
    );

    // Drifting ash inside scope glass
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let i = 0; i < 16; i++) {
      const sx = cx - scopeR + ((pseudoRand(i * 6.1) * scopeR * 2 - t * 140 * dir) % (scopeR * 2) + scopeR * 2) % (scopeR * 2);
      const sy = cy - scopeR + pseudoRand(i * 11.2) * scopeR * 2;
      ctx.fillRect(sx, sy, 3, 2);
    }

    // Precision Mil-Dot Sniper Reticle
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - scopeR, cy);
    ctx.lineTo(cx + scopeR, cy);
    ctx.moveTo(cx, cy - scopeR);
    ctx.lineTo(cx, cy + scopeR);
    ctx.stroke();

    // Thick outer duplex posts
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx - scopeR, cy);
    ctx.lineTo(cx - scopeR * 0.42, cy);
    ctx.moveTo(cx + scopeR * 0.42, cy);
    ctx.lineTo(cx + scopeR, cy);
    ctx.moveTo(cx, cy + scopeR * 0.42);
    ctx.lineTo(cx, cy + scopeR);
    ctx.stroke();

    // Mil-dot stadia ticks
    ctx.lineWidth = 2;
    for (let k = -4; k <= 4; k++) {
      if (k === 0) continue;
      const off = k * (scopeR * 0.085);
      ctx.beginPath();
      ctx.moveTo(cx + off, cy - 6);
      ctx.lineTo(cx + off, cy + 6);
      ctx.moveTo(cx - 6, cy + off);
      ctx.lineTo(cx + 6, cy + off);
      ctx.stroke();
    }

    // Piercing Red Glint Head-Lock Flash!
    const lockFlash = clamp01((t - 0.68) / 0.25);
    if (lockFlash > 0.02) {
      const glintR = 14 + lockFlash * 36;
      const rGrad = ctx.createRadialGradient(cx, cy, 1, cx, cy, glintR);
      rGrad.addColorStop(0, `rgba(255, 255, 255, ${0.95 * lockFlash})`);
      rGrad.addColorStop(0.35, `rgba(220, 38, 38, ${0.9 * lockFlash})`);
      rGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = rGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, glintR, 0, Math.PI * 2);
      ctx.fill();

      // Red crosshair glint star
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - glintR * 1.15, cy);
      ctx.lineTo(cx + glintR * 1.15, cy);
      ctx.moveTo(cx, cy - glintR * 0.75);
      ctx.lineTo(cx, cy + glintR * 0.75);
      ctx.stroke();
    }
    ctx.restore();

    // Heavy matte-black sniper scope housing vignette outside the lens
    ctx.save();
    ctx.fillStyle = '#040507';
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.arc(cx, cy, scopeR, 0, Math.PI * 2, true);
    ctx.fill('evenodd');

    // Metallic scope ring bevel + subtle chromatic glass rim
    ctx.strokeStyle = '#3F3F46';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, scopeR + 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, scopeR - 2, 0, Math.PI * 2);
    ctx.stroke();

    // Minimal tactical rangefinder readout inside bezel
    ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = lockFlash > 0.2 ? '#EF4444' : '#A1A1AA';
    ctx.textAlign = 'center';
    ctx.fillText(lockFlash > 0.2 ? 'TARGET LOCKED · 840M' : 'TRACKING · WIND 4.2M/S', cx, cy + scopeR - 18);
    ctx.restore();
    return;
  }

  // SHOT 3: Muzzle Flash, Supersonic Bullet Shockwave Rings, Crimson Lens Splatter & Collapse
  const t = camera.shotProgress;
  const shakeAmt = t < 0.45 ? (1 - t / 0.45) * 14 : 0;
  ctx.save();
  ctx.translate(
    shakeAmt ? Math.sin(t * 240) * shakeAmt : 0,
    shakeAmt ? Math.cos(t * 290) * shakeAmt * 0.7 : 0,
  );

  // Wasteland floor
  ctx.fillStyle = '#18181B';
  ctx.fillRect(-20, groundY, w + 40, h - groundY + 20);
  ctx.strokeStyle = '#71717A';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-20, groundY);
  ctx.lineTo(w + 20, groundY);
  ctx.stroke();

  const muzzleX = startX + dir * 74;
  const shotY = groundY - 62;
  const bulletHitT = clamp01((t - 0.14) / 0.55);

  // Attacker recoiling on one knee with smoking sniper barrel
  const recoil = smoothPulse(t, 0, 0.08, 0.35) * 16;
  drawSilhouetteStickman(ctx, startX - dir * recoil, groundY, dir, '#F8FAFC', 1.18, -0.1 * recoil / 16, -0.05, 0, {
    kneeling: true,
    outlineColor: '#09090B',
  });
  ctx.save();
  ctx.translate(startX - dir * recoil + dir * 6, shotY + 6);
  ctx.scale(dir, 1);
  ctx.fillStyle = '#09090B';
  ctx.strokeStyle = '#E4E4E7';
  ctx.lineWidth = 1.8;
  ctx.fillRect(-24, -4, 92, 7);
  ctx.strokeRect(-24, -4, 92, 7);
  ctx.restore();

  // Erupting Muzzle Flash (t = 0..0.24)
  const flashA = smoothPulse(t, 0, 0.05, 0.24);
  if (flashA > 0.02) {
    ctx.save();
    ctx.globalAlpha = flashA;
    const mGrad = ctx.createRadialGradient(muzzleX, shotY, 4, muzzleX, shotY, 92);
    mGrad.addColorStop(0, '#FFFFFF');
    mGrad.addColorStop(0.35, 'rgba(254, 240, 138, 0.92)');
    mGrad.addColorStop(0.7, 'rgba(249, 115, 22, 0.5)');
    mGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = mGrad;
    ctx.beginPath();
    ctx.arc(muzzleX, shotY, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Supersonic Bullet Trail & Expanding Mach Shockwave Rings
  const bulletReach = easeOutCubic(clamp01(t / 0.18));
  const trailEndX = lerp(muzzleX, targetX + dir * 48, bulletReach);
  const trailAlpha = Math.max(0, 1 - t * 1.15);
  if (trailAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = trailAlpha;
    ctx.strokeStyle = '#FFFFFF';
    ctx.shadowColor = '#EF4444';
    ctx.shadowBlur = 18;
    ctx.lineWidth = 6 * trailAlpha;
    ctx.beginPath();
    ctx.moveTo(muzzleX, shotY);
    ctx.lineTo(trailEndX, shotY);
    ctx.stroke();

    // 4 supersonic Mach shockwave cones/rings along the trajectory
    for (let k = 1; k <= 4; k++) {
      const frac = k / 4.6;
      if (bulletReach < frac) continue;
      const rx = lerp(muzzleX, targetX, frac);
      const ringR = 14 + (t * 85) * (0.6 + k * 0.12);
      ctx.strokeStyle = k === 4 ? '#FCA5A5' : '#E4E4E7';
      ctx.lineWidth = 2.6 * trailAlpha;
      ctx.beginPath();
      ctx.ellipse(rx, shotY, ringR * 0.24, ringR, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Collapsing Defender silhouette
  const defX = Math.max(w * 0.1, Math.min(w * 0.9, targetX + dir * easeOutCubic(bulletHitT) * 58));
  drawSilhouetteStickman(
    ctx,
    defX,
    groundY,
    (dir === 1 ? -1 : 1) as 1 | -1,
    '#D4D4D8',
    1.15,
    -0.25 * bulletHitT,
    -0.8,
    bulletHitT,
    { outlineColor: '#09090B' },
  );

  // Stylized Crimson Ink / Blood Burst + Camera Lens Splatters on impact!
  if (t >= 0.14) {
    const splatT = easeOutCubic(clamp01((t - 0.14) / 0.25));
    // Exit spray behind Defender
    ctx.save();
    ctx.fillStyle = '#B91C1C';
    for (let i = 0; i < 18; i++) {
      const ang = (pseudoRand(i * 4.1) - 0.5) * 1.15;
      const dist = splatT * (24 + pseudoRand(i * 8.9) * 125);
      const bx = targetX + dir * Math.cos(ang) * dist;
      const by = shotY + Math.sin(ang) * dist + splatT * 18;
      ctx.globalAlpha = Math.max(0.15, 1 - t * 0.55);
      ctx.beginPath();
      ctx.arc(bx, by, 3 + pseudoRand(i * 2.3) * 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stylized Crimson Ink Splatter directly across the camera lens!
    const lensAlpha = splatT * 0.86;
    ctx.globalAlpha = lensAlpha;
    for (let i = 0; i < 11; i++) {
      const lx = w * (0.14 + pseudoRand(i * 13.7) * 0.72);
      const ly = h * (0.16 + pseudoRand(i * 17.3) * 0.64);
      const lr = (10 + pseudoRand(i * 5.9) * 24) * splatT;
      ctx.fillStyle = i % 2 === 0 ? '#991B1B' : '#DC2626';
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fill();
      // Drip streak down the lens glass
      const dripLen = Math.max(0, (t - 0.22) * (35 + pseudoRand(i * 9.1) * 55));
      ctx.fillRect(lx - lr * 0.2, ly, lr * 0.4, dripLen);
    }
    ctx.restore();
  }

  ctx.restore();
}

/**
 * 2. ICEBREAKER (Cryo-Shatter Finisher)
 * - Frost creeps across floor into blizzard twilight
 * - Attacker spins glowing blue chakra kunai & hurls it
 * - Defender chest pierce, dark crimson bleed, kneel, jagged ice block encasement
 * - Low-angle tracking shot: Attacker sprints, leaps with glowing fist & shatters ice statue into hundreds of sparkling shards
 */
function renderIcebreakerFinisher(rc: NewFinisherRenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const ap = camera.actionProgress;
  const startX = attackerSide === 'left' ? w * 0.22 : w * 0.78;
  const targetX = attackerSide === 'left' ? w * 0.76 : w * 0.24;

  // Freezing Blizzard Twilight Sky
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0, '#041225');
  skyGrad.addColorStop(0.55, '#0C2D48');
  skyGrad.addColorStop(1, '#102A43');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Howling Blizzard Snowflakes & Frost Wind
  ctx.save();
  for (let i = 0; i < 42; i++) {
    const sx = ((pseudoRand(i * 4.1) * w + ap * 340 * dir) % w + w) % w;
    const sy = ((pseudoRand(i * 7.3) * h + ap * 180) % h + h) % h;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(224, 242, 254, 0.85)' : 'rgba(125, 211, 252, 0.48)';
    ctx.beginPath();
    ctx.arc(sx, sy, 1.5 + (i % 3) * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Creeping Floor Frost spreading outward from arena center
  const frostSpread = easeOutCubic(clamp01(ap * 2.1));
  ctx.fillStyle = '#0F1E30';
  ctx.fillRect(0, groundY, w, h - groundY);
  const frostW = w * frostSpread;
  const frostGrad = ctx.createLinearGradient(w * 0.5 - frostW * 0.5, groundY, w * 0.5 + frostW * 0.5, groundY);
  frostGrad.addColorStop(0, 'rgba(56, 189, 248, 0.05)');
  frostGrad.addColorStop(0.5, 'rgba(186, 230, 253, 0.82)');
  frostGrad.addColorStop(1, 'rgba(56, 189, 248, 0.05)');
  ctx.fillStyle = frostGrad;
  ctx.fillRect(w * 0.5 - frostW * 0.5, groundY, frostW, 18);

  ctx.strokeStyle = '#7DD3FC';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - frostW * 0.5, groundY);
  ctx.lineTo(w * 0.5 + frostW * 0.5, groundY);
  ctx.stroke();

  // Branching frost crystal lines on floor
  ctx.save();
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
  ctx.lineWidth = 1.6;
  for (let i = -5; i <= 5; i++) {
    const fx = w * 0.5 + i * (frostW * 0.085);
    ctx.beginPath();
    ctx.moveTo(fx, groundY + 2);
    ctx.lineTo(fx + i * 6, groundY + 14 + (Math.abs(i) % 3) * 7);
    ctx.stroke();
  }
  ctx.restore();

  // SHOT 1: Attacker spins glowing jutsu kunai & hurls with blue chakra streak
  if (camera.shot === 'attacker_ots') {
    const t = camera.shotProgress;
    drawSilhouetteStickman(
      ctx,
      targetX,
      groundY,
      (dir === 1 ? -1 : 1) as 1 | -1,
      '#CBD5E1',
      1.05,
      0,
      0.4,
      0,
    );

    const throwT = clamp01((t - 0.52) / 0.48);
    drawSilhouetteStickman(
      ctx,
      startX + dir * throwT * 28,
      groundY,
      dir,
      '#F8FAFC',
      1.22,
      lerp(-0.12, 0.36, throwT),
      lerp(-1.2, 0.15, throwT),
      0,
      { outlineColor: '#0284C7' },
    );

    // Spinning kunai in hand -> blazing chakra flight across screen
    if (t < 0.55) {
      const kx = startX + dir * 24;
      const ky = groundY - 72;
      ctx.save();
      ctx.translate(kx, ky);
      ctx.rotate(t * 28 * dir);
      ctx.strokeStyle = '#38BDF8';
      ctx.shadowColor = '#38BDF8';
      ctx.shadowBlur = 18;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 1.45);
      ctx.stroke();
      drawKunaiShape(ctx, 0, 0, 0, 1.15);
      ctx.restore();
    } else {
      const kx = lerp(startX + dir * 32, targetX - dir * 18, easeOutCubic(throwT));
      const ky = groundY - 62;
      ctx.save();
      const streak = ctx.createLinearGradient(startX, ky, kx, ky);
      streak.addColorStop(0, 'rgba(56, 189, 248, 0)');
      streak.addColorStop(0.6, 'rgba(56, 189, 248, 0.78)');
      streak.addColorStop(1, '#E0F2FE');
      ctx.strokeStyle = streak;
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(startX + dir * 24, ky);
      ctx.lineTo(kx, ky);
      ctx.stroke();
      drawKunaiShape(ctx, kx, ky, dir === 1 ? 0 : Math.PI, 1.35);
      ctx.restore();
    }
    return;
  }

  // SHOT 2: Defender Close Reaction POV -> Kunai pierces chest, dark crimson bleed, kneel, ice block encasement
  if (camera.shot === 'defender_fpv') {
    const t = camera.shotProgress;
    const cx = w * 0.52;
    const defGround = groundY + 12;
    const kneelT = easeOutCubic(clamp01((t - 0.12) / 0.34));
    const freezeT = easeOutCubic(clamp01((t - 0.42) / 0.52));

    // Defender clutching chest wound & dropping to knees
    drawSilhouetteStickman(
      ctx,
      cx,
      defGround,
      (dir === 1 ? -1 : 1) as 1 | -1,
      freezeT > 0.45 ? '#BAE6FD' : '#E2E8F0',
      1.65,
      -0.18 * (1 - kneelT * 0.4),
      0.2,
      0,
      { kneeling: kneelT > 0.35, clutchChest: true, outlineColor: '#0F172A' },
    );

    const woundX = cx - dir * 6;
    const woundY = defGround - lerp(96, 68, kneelT);

    // Embedded Glowing Kunai in chest
    drawKunaiShape(ctx, woundX, woundY, dir === 1 ? 0.14 : Math.PI - 0.14, 1.45);

    // Dark crimson wound bleed droplets before solid freeze locks them
    ctx.save();
    ctx.fillStyle = '#991B1B';
    for (let i = 0; i < 12; i++) {
      const bt = clamp01(t * 2.2 - i * 0.04);
      const bx = woundX + (pseudoRand(i * 4.4) - 0.5) * 34;
      const by = woundY + bt * (26 + pseudoRand(i * 9.1) * 48);
      ctx.globalAlpha = Math.max(0.25, 1 - freezeT * 0.65);
      ctx.beginPath();
      ctx.arc(bx, by, 2.8 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Jagged erupting ice crystals -> Translucent Faceted Ice Block!
    if (freezeT > 0.02) {
      ctx.save();
      const bh = 165 * freezeT;
      const bw = 96 * (0.45 + freezeT * 0.55);
      const topY = defGround - bh;

      // Translucent crystal block polygon
      ctx.fillStyle = `rgba(125, 211, 252, ${0.34 + freezeT * 0.24})`;
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 3;
      ctx.shadowColor = '#38BDF8';
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.moveTo(cx - bw * 0.55, defGround);
      ctx.lineTo(cx - bw * 0.48, topY + 24);
      ctx.lineTo(cx - bw * 0.12, topY);
      ctx.lineTo(cx + bw * 0.38, topY + 14);
      ctx.lineTo(cx + bw * 0.56, defGround);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner refraction facets
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - bw * 0.12, topY);
      ctx.lineTo(cx + bw * 0.08, defGround - bh * 0.42);
      ctx.lineTo(cx - bw * 0.42, defGround - bh * 0.22);
      ctx.moveTo(cx + bw * 0.08, defGround - bh * 0.42);
      ctx.lineTo(cx + bw * 0.46, defGround - bh * 0.32);
      ctx.stroke();

      // Jagged radiating ice spikes from the kunai center
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const len = (24 + (i % 3) * 18) * freezeT;
        ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
        ctx.beginPath();
        ctx.moveTo(woundX, woundY);
        ctx.lineTo(woundX + Math.cos(ang - 0.18) * len * 0.5, woundY + Math.sin(ang - 0.18) * len * 0.5);
        ctx.lineTo(woundX + Math.cos(ang) * len, woundY + Math.sin(ang) * len);
        ctx.lineTo(woundX + Math.cos(ang + 0.18) * len * 0.5, woundY + Math.sin(ang + 0.18) * len * 0.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    return;
  }

  // SHOT 3: Low-Angle Tracking Sprint, Glowing Cryo Fist Leap & 120-Shard Ice Shatter!
  const t = camera.shotProgress;
  const impactPoint = 0.42;
  const shattered = t >= impactPoint;
  const shatterT = shattered ? clamp01((t - impactPoint) / (1 - impactPoint)) : 0;

  ctx.save();
  // Low-angle cinematic tilt during tracking sprint, snapping level with impact shake on shatter
  const tilt = shattered ? 0 : -dir * 0.055 * (1 - t / impactPoint);
  const shake = shattered && shatterT < 0.45 ? (1 - shatterT / 0.45) * 15 : 0;
  ctx.translate(w * 0.5 + (shake ? Math.sin(t * 250) * shake : 0), h * 0.5 + (shake ? Math.cos(t * 290) * shake : 0));
  ctx.rotate(tilt);
  ctx.translate(-w * 0.5, -h * 0.5);

  const statueX = targetX;

  if (!shattered) {
    // Frozen ice statue waiting for the shattering blow
    drawSilhouetteStickman(ctx, statueX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#BAE6FD', 1.15, -0.1, 0, 0, {
      kneeling: true,
      clutchChest: true,
    });
    ctx.save();
    ctx.fillStyle = 'rgba(125, 211, 252, 0.45)';
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#38BDF8';
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.moveTo(statueX - 42, groundY);
    ctx.lineTo(statueX - 36, groundY - 98);
    ctx.lineTo(statueX - 4, groundY - 122);
    ctx.lineTo(statueX + 34, groundY - 102);
    ctx.lineTo(statueX + 42, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Attacker sprinting at full speed & leaping with blazing glowing fist!
    const runT = easeInQuad(t / impactPoint);
    const ax = lerp(startX - dir * 30, statueX - dir * 48, runT);
    const leapArc = Math.sin(clamp01((t - 0.16) / (impactPoint - 0.16)) * Math.PI) * 58;
    const ay = groundY - leapArc;

    // Rushing frost speed lines
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.5)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 8; i++) {
      const ly = groundY - 24 - i * 16;
      ctx.beginPath();
      ctx.moveTo(ax - dir * (35 + i * 16), ly);
      ctx.lineTo(ax - dir * (110 + i * 24), ly);
      ctx.stroke();
    }

    drawSilhouetteStickman(ctx, ax, ay, dir, '#FFFFFF', 1.24, 0.48, -0.12, 0, {
      crouch: 0.25,
      outlineColor: '#0284C7',
    });

    // Blazing glowing cryo fist
    const fistX = ax + dir * 34;
    const fistY = ay - 62;
    const fGrad = ctx.createRadialGradient(fistX, fistY, 3, fistX, fistY, 44);
    fGrad.addColorStop(0, '#FFFFFF');
    fGrad.addColorStop(0.4, 'rgba(56, 189, 248, 0.92)');
    fGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = fGrad;
    ctx.beginPath();
    ctx.arc(fistX, fistY, 44, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // SHATTER! Flash + Defender collapsing + 110 sparkling frozen shards scattering across arena!
    const flashA = smoothPulse(shatterT, 0, 0.06, 0.24);
    if (flashA > 0.01) {
      ctx.fillStyle = `rgba(224, 242, 254, ${flashA * 0.72})`;
      ctx.fillRect(-40, -40, w + 80, h + 80);
    }

    // Expanding cryo shockwave ring
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - shatterT * 1.4);
    ctx.strokeStyle = '#7DD3FC';
    ctx.lineWidth = 6 * (1 - shatterT);
    ctx.beginPath();
    ctx.arc(statueX, groundY - 56, 28 + easeOutCubic(shatterT) * 195, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Defender blasted backward out of shattered ice
    const defX = Math.max(w * 0.1, Math.min(w * 0.9, statueX + dir * easeOutCubic(shatterT) * 68));
    drawSilhouetteStickman(ctx, defX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#94A3B8', 1.15, -0.3, -1.0, shatterT, {
      outlineColor: '#0F172A',
    });

    // Attacker punch follow-through landing
    drawSilhouetteStickman(ctx, statueX - dir * 24, groundY, dir, '#FFFFFF', 1.24, 0.32, 0.12, 0, {
      crouch: 0.4,
      outlineColor: '#0284C7',
    });

    // 110 Sparkling Frozen Crystal Shards tumbling outward!
    for (let i = 0; i < 110; i++) {
      const r1 = pseudoRand(i * 3.7);
      const r2 = pseudoRand(i * 8.3);
      const r3 = pseudoRand(i * 12.1);
      const vx = (dir * (70 + r1 * 340)) + (r3 - 0.5) * 260;
      const vy = -(90 + r2 * 260);
      const dt = shatterT * 1.05;
      const sx = statueX + vx * dt;
      const sy = Math.min(groundY + 6, groundY - 56 + vy * dt + 360 * dt * dt);
      const sz = 4 + (i % 5) * 2.4;
      const sparkle = 0.55 + 0.45 * Math.sin(shatterT * 30 + i * 2);

      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - shatterT * 0.45) * sparkle);
      ctx.translate(sx, sy);
      ctx.rotate(dt * (6 + (i % 7)) * dir);
      ctx.fillStyle = i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? '#BAE6FD' : '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(0, -sz);
      ctx.lineTo(sz * 0.65, 0);
      ctx.lineTo(0, sz * 0.85);
      ctx.lineTo(-sz * 0.55, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawKunaiShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  scale = 1,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.shadowColor = '#38BDF8';
  ctx.shadowBlur = 14;
  // Blade diamond
  ctx.fillStyle = '#E0F2FE';
  ctx.strokeStyle = '#0284C7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.lineTo(4, -6.5);
  ctx.lineTo(-4, 0);
  ctx.lineTo(4, 6.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Handle & ring
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.lineTo(-15, 0);
  ctx.stroke();
  ctx.strokeStyle = '#7DD3FC';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(-19, 0, 4.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * 3. THE NUKE (Tactical Airstrike)
 * - Red emergency sirens + tactical radar grid beneath Defender
 * - Attacker casually turns back, flips open detonator safety cover & presses red trigger button
 * - Sky-to-ground Defender panic POV as stealth bomber screams overhead dropping warhead
 * - Blinding white flash, towering mushroom cloud blasting Defender off-screen, cratered smoky ruins
 */
function renderNukeFinisher(rc: NewFinisherRenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const ap = camera.actionProgress;
  const startX = attackerSide === 'left' ? w * 0.22 : w * 0.78;
  const targetX = attackerSide === 'left' ? w * 0.74 : w * 0.26;
  const sirenPulse = 0.5 + 0.5 * Math.sin(ap * Math.PI * 16);
  const safeTop = h * 0.13;

  // Dark high-contrast military emergency sky
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0, '#090305');
  skyGrad.addColorStop(0.55, `rgba(${Math.round(34 + sirenPulse * 68)}, 8, 12, 1)`);
  skyGrad.addColorStop(1, '#1A0A0B');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle tactical scanline grid in background sky
  ctx.save();
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.08)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < w; gx += 44) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, groundY);
    ctx.stroke();
  }
  for (let gy = 24; gy < groundY; gy += 36) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }
  ctx.restore();

  // Sweeping emergency warning siren searchlights (hidden after nuclear detonation brightens sky)
  if (camera.shot !== 'climax_wide') {
    ctx.save();
    ctx.globalAlpha = 0.18 + sirenPulse * 0.24;
    for (let i = 0; i < 2; i++) {
      const bx = i === 0 ? w * 0.16 : w * 0.84;
      const beamAng = Math.sin(ap * 15 + i * 2.1) * 0.52;
      ctx.save();
      ctx.translate(bx, 0);
      ctx.rotate(beamAng);
      const bGrad = ctx.createLinearGradient(0, 0, 0, h);
      bGrad.addColorStop(0, 'rgba(239, 68, 68, 0.92)');
      bGrad.addColorStop(0.65, 'rgba(220, 38, 38, 0.22)');
      bGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(14, 0);
      ctx.lineTo(125, h);
      ctx.lineTo(-125, h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // SHOT 1: Attacker turns back casually, flips hazard-striped detonator cover & presses red trigger + Orbital Radar Lock
  if (camera.shot === 'attacker_ots') {
    const t = camera.shotProgress;
    const flipT = easeOutCubic(clamp01((t - 0.14) / 0.32));
    const pressT = clamp01((t - 0.56) / 0.3);

    // Asphalt arena ground + glowing crimson horizon
    const floorGrad = ctx.createLinearGradient(0, groundY, 0, h);
    floorGrad.addColorStop(0, '#1C1717');
    floorGrad.addColorStop(1, '#0C0A0A');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, groundY, w, h - groundY);
    ctx.strokeStyle = pressT > 0.2 ? '#FF3B3B' : '#DC2626';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(w, groundY);
    ctx.stroke();

    // Vertical orbital laser targeting shaft tightening onto Defender
    ctx.save();
    const lockWidth = lerp(74, 16, easeOutCubic(t));
    const laserGrad = ctx.createLinearGradient(targetX - lockWidth, 0, targetX + lockWidth, 0);
    laserGrad.addColorStop(0, 'rgba(239, 68, 68, 0)');
    laserGrad.addColorStop(0.5, `rgba(239, 68, 68, ${pressT > 0.2 ? 0.6 : 0.25 + sirenPulse * 0.16})`);
    laserGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = laserGrad;
    ctx.fillRect(targetX - lockWidth, 0, lockWidth * 2, groundY + 6);

    // Tactical Radar Lock Grid + rotating sweep wedge beneath Defender
    ctx.strokeStyle = `rgba(248, 113, 113, ${0.55 + sirenPulse * 0.4})`;
    ctx.lineWidth = 2;
    for (let r = 1; r <= 3; r++) {
      ctx.beginPath();
      ctx.ellipse(targetX, groundY + 5, r * 38, r * 10, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    const sweepAng = t * Math.PI * 5;
    ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
    ctx.beginPath();
    ctx.moveTo(targetX, groundY + 5);
    ctx.ellipse(targetX, groundY + 5, 114, 30, 0, sweepAng, sweepAng + 0.72);
    ctx.closePath();
    ctx.fill();

    // Ground reticle ticks
    ctx.beginPath();
    ctx.moveTo(targetX - 130, groundY + 5);
    ctx.lineTo(targetX + 130, groundY + 5);
    ctx.moveTo(targetX, groundY - 24);
    ctx.lineTo(targetX, groundY + 34);
    ctx.stroke();

    // Target lock diamond around Defender torso
    const lockR = lerp(34, 20, easeOutCubic(t));
    const lockY = groundY - 56;
    ctx.strokeStyle = pressT > 0.2 ? '#FEF08A' : '#EF4444';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(targetX, lockY - lockR);
    ctx.lineTo(targetX + lockR, lockY);
    ctx.lineTo(targetX, lockY + lockR);
    ctx.lineTo(targetX - lockR, lockY);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Defender looking up & around in panic inside radar lock
    drawSilhouetteStickman(
      ctx,
      targetX,
      groundY,
      (dir === 1 ? -1 : 1) as 1 | -1,
      '#E4E4E7',
      1.05,
      Math.sin(t * 22) * 0.1,
      -0.9,
      0,
      { handsUp: t > 0.35, headTiltUp: t > 0.5, outlineColor: '#DC2626' },
    );

    // Attacker standing coolly with back turned away from opponent + subtle scarf tail
    const turnFacing: 1 | -1 = (dir === 1 ? -1 : 1) as 1 | -1;
    drawSilhouetteStickman(ctx, startX, groundY, turnFacing, '#F8FAFC', 1.24, -0.04, 0.38, 0, {
      outlineColor: '#09090B',
    });

    // High-contrast Tactical Detonator Close-Up Inset (clean non-overlapping layout)
    const boxW = 176;
    const boxH = 132;
    const boxX = attackerSide === 'left' ? startX + 70 : startX - 70 - boxW;
    const boxY = Math.max(safeTop + 12, groundY - 208);

    ctx.save();
    ctx.fillStyle = 'rgba(10, 14, 24, 0.95)';
    ctx.strokeStyle = pressT > 0.2 ? '#EF4444' : '#64748B';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 10);
    ctx.fill();
    ctx.stroke();

    // Hazard yellow-black caution strip along top of detonator card
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(boxX + 2, boxY + 2, boxW - 4, 14, [8, 8, 0, 0]);
    ctx.clip();
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(boxX, boxY, boxW, 16);
    ctx.fillStyle = '#18181B';
    for (let sx = boxX - 16; sx < boxX + boxW + 16; sx += 18) {
      ctx.beginPath();
      ctx.moveTo(sx, boxY);
      ctx.lineTo(sx + 8, boxY);
      ctx.lineTo(sx + 2, boxY + 16);
      ctx.lineTo(sx - 6, boxY + 16);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    const rx = boxX + boxW * 0.5;
    const ry = boxY + 72;

    // Detonator antenna + blinking beacon
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rx + 28, ry - 26);
    ctx.lineTo(rx + 28, ry - 48);
    ctx.stroke();
    ctx.fillStyle = pressT > 0.2 ? '#EF4444' : '#FACC15';
    ctx.shadowColor = pressT > 0.2 ? '#EF4444' : '#FACC15';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(rx + 28, ry - 49, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Armored metal casing with corner rivets
    const metalGrad = ctx.createLinearGradient(rx - 40, ry - 28, rx + 40, ry + 26);
    metalGrad.addColorStop(0, '#475569');
    metalGrad.addColorStop(0.5, '#1E293B');
    metalGrad.addColorStop(1, '#0F172A');
    ctx.fillStyle = metalGrad;
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(rx - 40, ry - 28, 80, 56, 7);
    ctx.fill();
    ctx.stroke();

    // Armed LED dots
    for (let led = 0; led < 3; led++) {
      const lit = pressT > 0.2 || (led === 0) || (led === 1 && flipT > 0.5);
      ctx.fillStyle = lit ? '#EF4444' : '#334155';
      ctx.beginPath();
      ctx.arc(rx - 26 + led * 10, ry - 20, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Recessed button collar + glowing red 3D dome button
    ctx.fillStyle = '#09090B';
    ctx.beginPath();
    ctx.ellipse(rx, ry + 2, 23, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    const btnY = ry - 2 + pressT * 6;
    const btnGrad = ctx.createRadialGradient(rx - 4, btnY - 4, 2, rx, btnY, 19);
    btnGrad.addColorStop(0, '#FCA5A5');
    btnGrad.addColorStop(0.35, pressT > 0.2 ? '#FF2E2E' : '#EF4444');
    btnGrad.addColorStop(1, '#991B1B');
    ctx.fillStyle = btnGrad;
    if (pressT > 0.15) {
      ctx.shadowColor = '#EF4444';
      ctx.shadowBlur = 22;
    }
    ctx.beginPath();
    ctx.ellipse(rx, btnY, 18, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Specular highlight on button dome
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.ellipse(rx - 5, btnY - 3.5, 6.5, 3, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Flipping translucent amber safety guard (hinged left, swings cleanly upward-left clear of bottom readout)
    ctx.save();
    ctx.translate(rx - 24, ry - 12);
    ctx.rotate(-flipT * Math.PI * 0.72);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.26)';
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(0, 0, 48, 24, 3);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Pressing thumb + click shock ring
    if (pressT > 0.01) {
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(rx + 11, btnY - 9 + pressT * 6, 12.5, 8.5, -0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (pressT > 0.35) {
        const ringT = (pressT - 0.35) / 0.65;
        ctx.strokeStyle = `rgba(254, 202, 202, ${1 - ringT})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(rx, btnY, 15 + ringT * 34, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Crisp bottom status bar (zero overlap with flipping cover!)
    ctx.fillStyle = pressT > 0.2 ? 'rgba(127, 29, 29, 0.82)' : 'rgba(15, 23, 42, 0.9)';
    ctx.beginPath();
    ctx.roundRect(boxX + 10, boxY + boxH - 22, boxW - 20, 15, 4);
    ctx.fill();
    ctx.font = '800 9px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = pressT > 0.2 ? '#FEF08A' : '#E2E8F0';
    ctx.textAlign = 'center';
    ctx.fillText(pressT > 0.2 ? 'LAUNCH AUTHORIZED' : 'GUARD OPEN · ARMED', rx, boxY + boxH - 11.5);
    ctx.restore();
    return;
  }

  // SHOT 2: Sky-to-Ground Panic POV — B-2 Stealth Bomber screams overhead, drops gleaming Nuclear Warhead onto Defender
  if (camera.shot === 'sky_panic') {
    const t = camera.shotProgress;
    const cx = w * 0.5;
    const lowGround = h * 0.84;
    const dropT = t >= 0.18 ? easeInQuad((t - 0.18) / 0.82) : 0;

    // Stormy crimson-underlit high-altitude cloud bank across upper sky
    ctx.save();
    for (let c = 0; c < 7; c++) {
      const clx = ((c * w * 0.18 + t * 35 * dir) % (w + 180)) - 90;
      const cly = safeTop + 26 + (c % 3) * 18;
      const cr = 75 + (c % 2) * 32;
      const cGrad = ctx.createRadialGradient(clx, cly + 14, 8, clx, cly, cr);
      cGrad.addColorStop(0, 'rgba(153, 27, 27, 0.42)');
      cGrad.addColorStop(0.55, 'rgba(39, 14, 18, 0.52)');
      cGrad.addColorStop(1, 'rgba(9, 3, 5, 0)');
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.ellipse(clx, cly, cr * 1.4, cr * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Falling vertical speed lines intensifying as warhead accelerates
    for (let i = 0; i < 18; i++) {
      const lx = ((pseudoRand(i * 11.3) * w + t * 24 * dir) % w + w) % w;
      const ly = pseudoRand(i * 5.7) * lowGround;
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.14 + dropT * 0.28})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx, ly + 28 + dropT * 58);
      ctx.stroke();
    }
    ctx.restore();

    // Ground + expanding dark bomb shadow engulfing Defender as warhead closes in
    ctx.fillStyle = '#181313';
    ctx.fillRect(0, lowGround, w, h - lowGround);
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, lowGround);
    ctx.lineTo(w, lowGround);
    ctx.stroke();

    // Pulsing target radar rings + growing ominous bomb shadow
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${0.34 + dropT * 0.56})`;
    ctx.beginPath();
    ctx.ellipse(cx, lowGround + 4, 24 + dropT * 124, 6 + dropT * 24, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(239, 68, 68, ${0.65 + sirenPulse * 0.35})`;
    ctx.lineWidth = 2.5;
    for (let r = 0; r < 2; r++) {
      ctx.beginPath();
      ctx.ellipse(cx, lowGround + 4, (58 + r * 52) * (1 - dropT * 0.28), (11 + r * 9) * (1 - dropT * 0.28), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Defender looking straight up in helpless terror
    const panicShake = dropT > 0.35 ? Math.sin(t * 95) * 4.5 * dropT : 0;
    drawSilhouetteStickman(ctx, cx + panicShake, lowGround, dir, '#E2E8F0', 1.42, -0.18, -1.25, 0, {
      handsUp: true,
      headTiltUp: true,
      outlineColor: '#09090B',
    });

    // Sleek B-2 Spirit Stealth Bomber screaming overhead with twin afterburner glow, panel lines & contrails
    const bomberX = lerp(
      attackerSide === 'left' ? -150 : w + 150,
      attackerSide === 'left' ? w + 170 : -170,
      easeOutCubic(t),
    );
    const bomberY = safeTop + h * 0.1;
    ctx.save();
    ctx.translate(bomberX, bomberY);
    ctx.scale(dir, 1);

    // Crisp wingtip vapor contrails
    const trailGrad = ctx.createLinearGradient(-20, 0, -320, 0);
    trailGrad.addColorStop(0, 'rgba(248, 250, 252, 0.65)');
    trailGrad.addColorStop(1, 'rgba(248, 250, 252, 0)');
    ctx.strokeStyle = trailGrad;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-22, -42);
    ctx.lineTo(-320, -42);
    ctx.moveTo(-22, 42);
    ctx.lineTo(-320, 42);
    ctx.stroke();

    // Twin hot afterburner exhaust cones
    const exhaustLen = 58 + sirenPulse * 18;
    const exGrad = ctx.createLinearGradient(-18, 0, -18 - exhaustLen, 0);
    exGrad.addColorStop(0, 'rgba(255, 251, 235, 0.95)');
    exGrad.addColorStop(0.4, 'rgba(251, 146, 60, 0.85)');
    exGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = exGrad;
    ctx.beginPath();
    ctx.moveTo(-18, -15);
    ctx.lineTo(-18 - exhaustLen, -10);
    ctx.lineTo(-18, -5);
    ctx.moveTo(-18, 5);
    ctx.lineTo(-18 - exhaustLen, 10);
    ctx.lineTo(-18, 15);
    ctx.fill();

    // Multi-faceted B-2 Stealth Flying-Wing silhouette with metallic gradient
    const wingGrad = ctx.createLinearGradient(74, -44, -44, 44);
    wingGrad.addColorStop(0, '#334155');
    wingGrad.addColorStop(0.5, '#0F172A');
    wingGrad.addColorStop(1, '#020617');
    ctx.fillStyle = wingGrad;
    ctx.strokeStyle = '#F87171';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(76, 0);
    ctx.lineTo(-12, -48);
    ctx.lineTo(-42, -32);
    ctx.lineTo(-18, -14);
    ctx.lineTo(-36, 0);
    ctx.lineTo(-18, 14);
    ctx.lineTo(-42, 32);
    ctx.lineTo(-12, 48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle stealth panel ribs + glowing open bomb-bay slit
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(42, 0);
    ctx.lineTo(-18, -32);
    ctx.moveTo(42, 0);
    ctx.lineTo(-18, 32);
    ctx.stroke();

    if (t >= 0.14 && t <= 0.42) {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.78)';
      ctx.fillRect(-6, -4, 22, 8);
    }

    // Cockpit canopy highlight
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(42, 0);
    ctx.lineTo(18, -6.5);
    ctx.lineTo(23, 0);
    ctx.lineTo(18, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Massive Nuclear Warhead plummeting nose-first onto Defender!
    if (t >= 0.18) {
      const bombY = lerp(bomberY + 14, lowGround - 34, dropT);
      const bombScale = lerp(0.88, 1.44, dropT);
      ctx.save();
      ctx.translate(cx, bombY);
      ctx.scale(bombScale, bombScale);

      // Whistling turbulent smoke & vapor trail streaming upward
      const vGrad = ctx.createLinearGradient(0, -28, 0, -165);
      vGrad.addColorStop(0, 'rgba(255, 247, 237, 0.72)');
      vGrad.addColorStop(0.4, 'rgba(251, 146, 60, 0.32)');
      vGrad.addColorStop(1, 'rgba(254, 226, 226, 0)');
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.moveTo(-12, -28);
      ctx.lineTo(12, -28);
      ctx.lineTo(3, -165);
      ctx.lineTo(-3, -165);
      ctx.closePath();
      ctx.fill();

      // Glowing supersonic atmospheric compression cone around nose
      ctx.strokeStyle = `rgba(255, 251, 235, ${0.42 + dropT * 0.5})`;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-34, -22);
      ctx.quadraticCurveTo(-16, 12, 0, 34);
      ctx.quadraticCurveTo(16, 12, 34, -22);
      ctx.stroke();

      // Tail stabilizer fins + box shroud
      ctx.fillStyle = '#3F3F46';
      ctx.strokeStyle = '#E4E4E7';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-20, -34, 40, 12);
      ctx.strokeRect(-20, -34, 40, 12);
      ctx.beginPath();
      ctx.moveTo(-8, -34);
      ctx.lineTo(-8, -22);
      ctx.moveTo(8, -34);
      ctx.lineTo(8, -22);
      ctx.stroke();

      // Metallic warhead body with 3D cylindrical specular shading
      const bodyGrad = ctx.createLinearGradient(-15, 0, 15, 0);
      bodyGrad.addColorStop(0, '#18181B');
      bodyGrad.addColorStop(0.38, '#71717A');
      bodyGrad.addColorStop(0.65, '#3F3F46');
      bodyGrad.addColorStop(1, '#09090B');
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#F4F4F5';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, 32);
      ctx.quadraticCurveTo(16, 12, 14, -24);
      ctx.lineTo(-14, -24);
      ctx.quadraticCurveTo(-16, 12, 0, 32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Yellow nuclear band + hazard micro-trefoil dot + crimson nose cone
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-13, -10, 26, 9);
      ctx.fillStyle = '#18181B';
      ctx.beginPath();
      ctx.arc(0, -5.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
      for (let a = 0; a < 3; a++) {
        const ang = (a * Math.PI * 2) / 3 - Math.PI / 2;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * 3.8, -5.5 + Math.sin(ang) * 3.8, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.moveTo(0, 32);
      ctx.lineTo(9.5, 13);
      ctx.lineTo(-9.5, 13);
      ctx.closePath();
      ctx.fill();

      // Blinking armed beacon on nose
      ctx.fillStyle = '#FFFBEB';
      ctx.shadowColor = '#EF4444';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(0, 20, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
    }
    return;
  }

  // SHOT 3: Blinding Nuclear Flash -> Painterly Multi-Pass Volumetric Mushroom Cloud -> Shockwave & Scorched Crater Ruins!
  const t = camera.shotProgress;
  const shake = t < 0.78 ? Math.pow(1 - t / 0.78, 1.35) * 20 : 0;
  ctx.save();
  ctx.translate(
    shake ? Math.sin(t * 240) * shake : 0,
    shake ? Math.cos(t * 300) * shake * 0.8 : 0,
  );

  // 1) Fiery apocalyptic aftermath sky with warm solar blast bloom
  const aftermathSky = ctx.createRadialGradient(targetX, groundY - 30, 24, targetX, groundY - 50, Math.max(w, h) * 0.98);
  aftermathSky.addColorStop(0, '#FFFBEB');
  aftermathSky.addColorStop(0.2, '#FDBA74');
  aftermathSky.addColorStop(0.46, '#C2410C');
  aftermathSky.addColorStop(0.76, '#3B110B');
  aftermathSky.addColorStop(1, '#0C0607');
  ctx.fillStyle = aftermathSky;
  ctx.fillRect(-40, -40, w + 80, h + 80);

  // Subtle crepuscular blast rays radiating from ground zero
  ctx.save();
  ctx.globalAlpha = 0.16 * (1 - t * 0.4);
  ctx.fillStyle = '#FEF08A';
  for (let r = 0; r < 9; r++) {
    const a0 = -Math.PI + (r / 8) * Math.PI - 0.04;
    ctx.beginPath();
    ctx.moveTo(targetX, groundY - 12);
    ctx.lineTo(targetX + Math.cos(a0) * w * 1.2, groundY - 12 + Math.sin(a0) * w * 1.2);
    ctx.lineTo(targetX + Math.cos(a0 + 0.08) * w * 1.2, groundY - 12 + Math.sin(a0 + 0.08) * w * 1.2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 2) Scorched cratered ruins ground with glowing magma fissures
  const ruinGrad = ctx.createLinearGradient(0, groundY, 0, h + 30);
  ruinGrad.addColorStop(0, '#1D1311');
  ruinGrad.addColorStop(1, '#080505');
  ctx.fillStyle = ruinGrad;
  ctx.fillRect(-40, groundY, w + 80, h - groundY + 40);

  // Glowing molten fissures radiating across the scorched ground
  ctx.save();
  ctx.lineCap = 'round';
  for (let f = -3; f <= 3; f++) {
    const fx = targetX + f * 48;
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.85)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(targetX + f * 18, groundY + 7);
    ctx.lineTo(fx, groundY + 18 + Math.abs(f) * 4);
    ctx.lineTo(fx + f * 16, groundY + 32);
    ctx.stroke();
  }

  // Deep charred impact crater rim
  ctx.fillStyle = '#090505';
  ctx.beginPath();
  ctx.ellipse(targetX, groundY + 6, 152, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FB923C';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.ellipse(targetX, groundY + 6, 152, 22, 0, 0, Math.PI);
  ctx.stroke();
  ctx.restore();

  // 3) Perfectly Framed Painterly Multi-Pass Volumetric Mushroom Cloud (never cropped by top letterbox!)
  const cloudRise = easeOutCubic(clamp01((t - 0.04) / 0.56));
  const cloudExpand = Math.max(0, t - 0.56) * 0.16;
  const availableH = Math.max(120, groundY - safeTop - 22);
  const stemH = lerp(availableH * 0.24, availableH * 0.62, cloudRise);
  const capY = groundY - stemH;
  const capW = Math.min(w * 0.24, 68 + cloudRise * 92) * (1 + cloudExpand);
  const capH = Math.min(availableH * 0.31, 30 + cloudRise * 42) * (1 + cloudExpand * 0.5);

  // 3a) Radiant atmospheric back-glow behind the entire cloud
  const haloGrad = ctx.createRadialGradient(targetX, capY + 6, 14, targetX, capY + 12, capW * 1.9);
  haloGrad.addColorStop(0, 'rgba(255, 251, 235, 0.72)');
  haloGrad.addColorStop(0.4, 'rgba(251, 146, 60, 0.35)');
  haloGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(targetX, capY + 12, capW * 1.9, 0, Math.PI * 2);
  ctx.fill();

  // 3b) Continuous Fire-Lit Base-Surge Dust Skirt (soft-feathered puffs with zero hard ball seams!)
  const surgeSpan = 88 + easeOutCubic(t) * 196;
  ctx.save();
  // Outer turbulent smoke veil
  for (let i = -6; i <= 6; i++) {
    const frac = i / 6;
    const sx = targetX + frac * surgeSpan;
    const puffR = (34 + (1 - Math.abs(frac)) * 28) * (0.72 + cloudRise * 0.38);
    const sy = groundY - puffR * 0.22 - Math.abs(Math.sin(i * 2.1 + t * 5)) * 6;
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, puffR);
    if (Math.abs(frac) < 0.45) {
      g.addColorStop(0, 'rgba(253, 186, 116, 0.78)');
      g.addColorStop(0.45, 'rgba(154, 52, 18, 0.62)');
      g.addColorStop(0.78, 'rgba(68, 64, 60, 0.38)');
      g.addColorStop(1, 'rgba(28, 25, 23, 0)');
    } else {
      g.addColorStop(0, 'rgba(120, 113, 108, 0.68)');
      g.addColorStop(0.55, 'rgba(68, 64, 60, 0.44)');
      g.addColorStop(1, 'rgba(28, 25, 23, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(sx, sy, puffR * 1.45, puffR * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 3c) Incandescent Flaring Thermal Stem + Convective Smoke Curls
  const stemBaseW = 62 + cloudRise * 22;
  const stemWaistW = 20 + cloudRise * 12;
  const stemTopW = 40 + cloudRise * 16;
  const stemGrad = ctx.createLinearGradient(targetX - stemBaseW, capY, targetX + stemBaseW, capY);
  stemGrad.addColorStop(0, 'rgba(41, 37, 36, 0.92)');
  stemGrad.addColorStop(0.24, '#9A3412');
  stemGrad.addColorStop(0.46, '#FDE047');
  stemGrad.addColorStop(0.54, '#FFFBEB');
  stemGrad.addColorStop(0.76, '#9A3412');
  stemGrad.addColorStop(1, 'rgba(41, 37, 36, 0.92)');
  ctx.fillStyle = stemGrad;
  ctx.beginPath();
  ctx.moveTo(targetX - stemBaseW, groundY + 8);
  ctx.bezierCurveTo(
    targetX - stemWaistW * 1.1,
    groundY - stemH * 0.32,
    targetX - stemWaistW,
    capY + stemH * 0.25,
    targetX - stemTopW,
    capY + 14,
  );
  ctx.lineTo(targetX + stemTopW, capY + 14);
  ctx.bezierCurveTo(
    targetX + stemWaistW,
    capY + stemH * 0.25,
    targetX + stemWaistW * 1.1,
    groundY - stemH * 0.32,
    targetX + stemBaseW,
    groundY + 8,
  );
  ctx.closePath();
  ctx.fill();

  // Seamless glowing crater fireball fusing stem base into the ground!
  const baseGlow = ctx.createRadialGradient(targetX, groundY + 2, 6, targetX, groundY - 8, stemBaseW * 1.35);
  baseGlow.addColorStop(0, 'rgba(255, 251, 235, 0.92)');
  baseGlow.addColorStop(0.35, 'rgba(251, 146, 60, 0.65)');
  baseGlow.addColorStop(0.72, 'rgba(154, 52, 18, 0.28)');
  baseGlow.addColorStop(1, 'rgba(28, 25, 23, 0)');
  ctx.fillStyle = baseGlow;
  ctx.beginPath();
  ctx.ellipse(targetX, groundY - 4, stemBaseW * 1.45, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rising luminous thermal veins inside the stem
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 251, 235, 0.62)';
  ctx.lineWidth = 2.2;
  for (let v = -2; v <= 2; v++) {
    ctx.beginPath();
    ctx.moveTo(targetX + v * 10, groundY - 6);
    ctx.quadraticCurveTo(targetX + v * 4, groundY - stemH * 0.5, targetX + v * 9, capY + 14);
    ctx.stroke();
  }
  ctx.restore();

  // 3d) Delicate Translucent Lower Wilson Condensation Disc (Mach vapor ring around stem)
  ctx.save();
  const wilsonAlpha = Math.max(0.14, 0.78 - t * 0.52);
  const wilsonY = capY + stemH * 0.44;
  ctx.strokeStyle = `rgba(255, 251, 235, ${wilsonAlpha})`;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(targetX, wilsonY, capW * 0.88, 10, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = `rgba(254, 243, 199, ${wilsonAlpha * 0.22})`;
  ctx.fill();
  ctx.restore();

  // 3e) PAINTERLY MULTI-PASS MUSHROOM CAP (NO dark oval seams!)
  // Define organic cauliflower billow clusters (used across unified silhouette + soft feathered fire passes)
  const capPuffs: Array<{ dx: number; dy: number; rx: number; ry: number; heat: number }> = [
    { dx: -0.82, dy: 0.14, rx: 0.36, ry: 0.42, heat: 0.45 },
    { dx: 0.82, dy: 0.14, rx: 0.36, ry: 0.42, heat: 0.45 },
    { dx: -0.62, dy: -0.22, rx: 0.44, ry: 0.48, heat: 0.7 },
    { dx: 0.62, dy: -0.22, rx: 0.44, ry: 0.48, heat: 0.7 },
    { dx: -0.3, dy: -0.44, rx: 0.46, ry: 0.5, heat: 0.88 },
    { dx: 0.3, dy: -0.44, rx: 0.46, ry: 0.5, heat: 0.88 },
    { dx: 0, dy: -0.52, rx: 0.52, ry: 0.52, heat: 0.95 },
    { dx: -0.42, dy: 0.24, rx: 0.42, ry: 0.34, heat: 0.82 },
    { dx: 0.42, dy: 0.24, rx: 0.42, ry: 0.34, heat: 0.82 },
    { dx: 0, dy: 0.14, rx: 0.58, ry: 0.44, heat: 1.0 },
  ];

  // Pass 1: Unified dark smoky volcanic outer cauliflower silhouette (single cohesive tone — ZERO interior seams!)
  ctx.save();
  const baseCapGrad = ctx.createLinearGradient(targetX, capY - capH * 1.05, targetX, capY + capH * 0.7);
  baseCapGrad.addColorStop(0, '#431407');
  baseCapGrad.addColorStop(0.55, '#7C2D12');
  baseCapGrad.addColorStop(1, '#292524');
  ctx.fillStyle = baseCapGrad;
  ctx.beginPath();
  for (const p of capPuffs) {
    const lx = targetX + p.dx * capW;
    const ly = capY + p.dy * capH;
    ctx.moveTo(lx + p.rx * capW, ly);
    ctx.ellipse(lx, ly, p.rx * capW, p.ry * capH, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  // Pass 2: Soft-feathered convective magma fire plumes blending organically inside the smoke mass (edge alpha = 0!)
  for (const p of capPuffs) {
    const lx = targetX + p.dx * capW;
    const ly = capY + p.dy * capH;
    const rx = p.rx * capW * 0.96;
    const ry = p.ry * capH * 0.96;
    const rMax = Math.max(rx, ry);
    const fireGrad = ctx.createRadialGradient(lx, ly + ry * 0.18, 2, lx, ly, rMax);
    if (p.heat >= 0.85) {
      fireGrad.addColorStop(0, 'rgba(255, 251, 235, 0.94)');
      fireGrad.addColorStop(0.38, 'rgba(253, 224, 71, 0.82)');
      fireGrad.addColorStop(0.72, 'rgba(234, 88, 12, 0.48)');
      fireGrad.addColorStop(1, 'rgba(124, 45, 18, 0)');
    } else if (p.heat >= 0.65) {
      fireGrad.addColorStop(0, 'rgba(253, 224, 71, 0.82)');
      fireGrad.addColorStop(0.45, 'rgba(249, 115, 22, 0.65)');
      fireGrad.addColorStop(0.8, 'rgba(154, 52, 18, 0.25)');
      fireGrad.addColorStop(1, 'rgba(67, 20, 7, 0)');
    } else {
      fireGrad.addColorStop(0, 'rgba(251, 146, 60, 0.72)');
      fireGrad.addColorStop(0.5, 'rgba(194, 65, 12, 0.48)');
      fireGrad.addColorStop(1, 'rgba(41, 37, 36, 0)');
    }
    ctx.fillStyle = fireGrad;
    ctx.beginPath();
    ctx.ellipse(lx, ly, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pass 3: Blazing incandescent core & fiery underbelly where the thermal stem blasts up into the dome
  const underbellyGrad = ctx.createRadialGradient(targetX, capY + capH * 0.22, 6, targetX, capY + capH * 0.08, capW * 0.76);
  underbellyGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
  underbellyGrad.addColorStop(0.32, 'rgba(254, 240, 138, 0.86)');
  underbellyGrad.addColorStop(0.68, 'rgba(251, 146, 60, 0.36)');
  underbellyGrad.addColorStop(1, 'rgba(234, 88, 12, 0)');
  ctx.fillStyle = underbellyGrad;
  ctx.beginPath();
  ctx.ellipse(targetX, capY + capH * 0.14, capW * 0.76, capH * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pass 4: Crisp warm rim-light curl along the very top crest of the mushroom dome
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.52)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(targetX, capY - capH * 0.38, capW * 0.48, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.restore();

  // 4) Upper Atmospheric Halo Shock Ring encircling the mushroom crown
  ctx.save();
  ctx.strokeStyle = `rgba(255, 247, 237, ${Math.max(0.12, 0.72 - t * 0.52)})`;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.ellipse(targetX, capY + capH * 0.16, capW * 1.18, capH * 0.26, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 5) Expanding Ground Shockwave Wall sweeping across the entire arena!
  const blastR = 48 + easeOutCubic(t) * Math.max(w, h) * 0.95;
  ctx.save();
  ctx.strokeStyle = `rgba(255, 237, 213, ${Math.max(0, 0.92 - t * 1.1)})`;
  ctx.lineWidth = 9 * Math.max(0.12, 1 - t);
  ctx.beginPath();
  ctx.ellipse(targetX, groundY + 2, blastR, blastR * 0.15, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = `rgba(249, 115, 22, ${Math.max(0, 0.82 - t)})`;
  ctx.lineWidth = 4.5 * Math.max(0.1, 1 - t);
  ctx.beginPath();
  ctx.ellipse(targetX, groundY + 2, blastR * 0.82, blastR * 0.12, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 6) Defender silhouette blasted violently off-screen through tumbling scorched rock shards!
  if (t < 0.72) {
    const flyT = easeOutCubic(t / 0.72);
    const fx = targetX + dir * flyT * (w * 0.52);
    const fy = groundY - 44 - Math.sin(flyT * Math.PI * 0.78) * 185;
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(dir * flyT * 9.5);
    const victimCol = t < 0.18 ? '#FFFFFF' : '#09090B';
    drawSilhouetteStickman(ctx, 0, 36, (dir === 1 ? -1 : 1) as 1 | -1, victimCol, 1.06, 0.32, -1.25, 0.65, {
      outlineColor: t < 0.18 ? '#000000' : '#F97316',
    });
    ctx.restore();
  }

  // 7) Flying crater rocks, glowing sparks & wind-whipped heat streaks across the arena
  ctx.save();
  for (let i = 0; i < 28; i++) {
    const ang = -Math.PI * 0.12 - pseudoRand(i * 6.3) * Math.PI * 0.76;
    const speed = 130 + pseudoRand(i * 3.7) * 320;
    const px = targetX + Math.cos(ang) * speed * t * 1.25;
    const py = groundY - 12 + Math.sin(ang) * speed * t + 140 * t * t;
    if (py > groundY + 12) continue;
    ctx.fillStyle = i % 3 === 0 ? '#FEF08A' : i % 3 === 1 ? '#FB923C' : '#292524';
    ctx.beginPath();
    ctx.arc(px, py, i % 3 === 2 ? 3.8 : 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Horizontal blast-wind embers rushing past Attacker
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.42)';
  ctx.lineWidth = 1.6;
  for (let s = 0; s < 8; s++) {
    const sy = safeTop + 30 + pseudoRand(s * 9.1) * (groundY - safeTop - 40);
    const sx = ((targetX - dir * (t * 680 + s * 95)) % w + w) % w;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - dir * (28 + (s % 3) * 16), sy + 2);
    ctx.stroke();
  }
  ctx.restore();

  // 8) Iconic Attacker standing calmly with back turned in molten orange nuclear rim-light + billowing cloth scarf!
  const turnFacing: 1 | -1 = (dir === 1 ? -1 : 1) as 1 | -1;
  ctx.save();
  // Long dramatic shadow cast away from the nuclear fireball
  ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
  ctx.beginPath();
  ctx.moveTo(startX - 10, groundY);
  ctx.lineTo(startX + 10, groundY);
  ctx.lineTo(startX - dir * 135, groundY + 26);
  ctx.lineTo(startX - dir * 165, groundY + 26);
  ctx.closePath();
  ctx.fill();

  // Multi-ribbon tapered fluttering tactical scarf whipping violently in the blast wind!
  const neckY = groundY - 82;
  const w1 = Math.sin(t * 28) * 7;
  const w2 = Math.cos(t * 34 + 1.1) * 9;
  const w3 = Math.sin(t * 42 + 2.3) * 11;

  // Secondary lower fluttering tail (darker crimson)
  ctx.fillStyle = '#B91C1C';
  ctx.beginPath();
  ctx.moveTo(startX, neckY + 2);
  ctx.bezierCurveTo(
    startX - dir * 20,
    neckY + 5 + w1 * 0.6,
    startX - dir * 42,
    neckY + 12 + w2 * 0.7,
    startX - dir * 60,
    neckY + 9 + w3 * 0.8,
  );
  ctx.bezierCurveTo(
    startX - dir * 40,
    neckY + 17 + w2 * 0.7,
    startX - dir * 18,
    neckY + 10 + w1 * 0.6,
    startX,
    neckY + 7,
  );
  ctx.closePath();
  ctx.fill();

  // Primary upper billowing ribbon tail (vibrant crimson with warm backlit edge)
  ctx.fillStyle = '#EF4444';
  ctx.strokeStyle = '#FCA5A5';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(startX, neckY - 3);
  ctx.bezierCurveTo(
    startX - dir * 24,
    neckY - 12 + w1,
    startX - dir * 50,
    neckY - 2 + w2,
    startX - dir * 78,
    neckY - 7 + w3,
  );
  ctx.bezierCurveTo(
    startX - dir * 52,
    neckY + 6 + w2,
    startX - dir * 24,
    neckY - 2 + w1,
    startX,
    neckY + 4,
  );
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Collar wrap around neck
  ctx.fillStyle = '#DC2626';
  ctx.beginPath();
  ctx.ellipse(startX, neckY + 1, 7.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawSilhouetteStickman(ctx, startX, groundY, turnFacing, '#0F0B0A', 1.2, 0.04 * turnFacing, 0.35, 0, {
    outlineColor: '#FDBA74',
  });

  // 9) Blinding White Nuclear Detonation Flash filling both screens (t = 0..0.30)
  const whiteout = smoothPulse(t, 0, 0.05, 0.3);
  if (whiteout > 0.01) {
    ctx.fillStyle = `rgba(255, 253, 245, ${Math.min(1, whiteout * 1.18)})`;
    ctx.fillRect(-40, -40, w + 80, h + 80);
  }

  ctx.restore();
}

/**
 * 4. HOLLOW PURPLE (Jujutsu Kaisen Finisher)
 * - Reality fractures into dark void dimension with floating debris, inverted colors & crackling purple lightning
 * - Attacker floats off ground extending left hand (spinning Blue orb) & right hand (glowing Red orb)
 * - Dramatic mid-air angle colliding Blue + Red into a volatile crimson-violet singularity warping space
 * - Finger flick launching massive Hollow Purple beam erasing Defender in silent inverted-color shockwave before arena shatters back
 */
function renderHollowPurpleFinisher(rc: NewFinisherRenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const ap = camera.actionProgress;
  const startX = attackerSide === 'left' ? w * 0.26 : w * 0.74;
  const targetX = attackerSide === 'left' ? w * 0.78 : w * 0.22;

  const isEraseInvert =
    camera.shot === 'climax_wide' && camera.shotProgress >= 0.22 && camera.shotProgress <= 0.58;
  const shatterBackT =
    camera.shot === 'climax_wide' ? clamp01((camera.shotProgress - 0.74) / 0.26) : 0;

  // Fractured Dark Void Dimension (or stark inverted shockwave during erasure!)
  if (isEraseInvert) {
    ctx.fillStyle = '#F5F3FF';
    ctx.fillRect(0, 0, w, h);
  } else {
    const voidGrad = ctx.createRadialGradient(w * 0.5, h * 0.44, 18, w * 0.5, h * 0.44, Math.max(w, h) * 0.8);
    voidGrad.addColorStop(0, shatterBackT > 0.4 ? '#312E81' : '#1E0A3C');
    voidGrad.addColorStop(0.55, '#090314');
    voidGrad.addColorStop(1, '#020105');
    ctx.fillStyle = voidGrad;
    ctx.fillRect(0, 0, w, h);
  }

  // Floating fractured reality debris chunks & crackling purple lightning arcs
  ctx.save();
  for (let i = 0; i < 22; i++) {
    const dx = pseudoRand(i * 6.3) * w;
    const dy = pseudoRand(i * 11.7) * groundY - Math.sin(ap * 6 + i) * 14;
    const sz = 7 + (i % 4) * 5;
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(ap * 2.5 + i);
    ctx.fillStyle = isEraseInvert ? '#1E1B4B' : i % 2 === 0 ? '#2E1065' : '#18181B';
    ctx.strokeStyle = isEraseInvert ? '#7C3AED' : '#A855F7';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-sz * 0.5, -sz * 0.4, sz, sz * 0.8);
    ctx.strokeRect(-sz * 0.5, -sz * 0.4, sz, sz * 0.8);
    ctx.restore();
  }

  // Crackling purple dimensional lightning bolts
  ctx.strokeStyle = isEraseInvert ? '#581C87' : '#C084FC';
  ctx.shadowColor = '#A855F7';
  ctx.shadowBlur = 14;
  ctx.lineWidth = 2.2;
  for (let b = 0; b < 4; b++) {
    const bx = w * (0.14 + b * 0.24);
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    for (let s = 1; s <= 6; s++) {
      const jy = (s / 6) * h;
      const jx = bx + Math.sin(ap * 40 + b * 7 + s * 3) * 28;
      ctx.lineTo(jx, jy);
    }
    ctx.stroke();
  }
  ctx.restore();

  // SHOT 1: Attacker levitates off ground conjuring spinning Blue orb (left hand) & Red orb (right hand)
  if (camera.shot === 'attacker_ots') {
    const t = camera.shotProgress;
    const hoverY = groundY - 38 - easeOutCubic(t) * 34 - Math.sin(t * 10) * 6;
    const ax = w * 0.5;

    // Ground void horizon
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(w, groundY);
    ctx.stroke();

    // Levitating Attacker centered with outstretched arms
    drawSilhouetteStickman(ctx, ax, hoverY, dir, '#FFFFFF', 1.32, 0, -0.1, 0, {
      offArmAngle: 0.1,
      outlineColor: '#A855F7',
    });

    const orbDist = lerp(95, 118, easeOutCubic(t));
    const orbY = hoverY - 76;
    const blueX = ax - orbDist;
    const redX = ax + orbDist;
    const orbR = 12 + easeOutCubic(t) * 22;

    // Lapse: Blue (left hand) — pulling swirling cyan/blue rings inward
    drawEnergyOrb(ctx, blueX, orbY, orbR, '#38BDF8', '#1D4ED8', t * 14, true);
    // Reversal: Red (right hand) — radiating crimson/red shock rings outward
    drawEnergyOrb(ctx, redX, orbY, orbR, '#FCA5A5', '#DC2626', -t * 14, false);
    return;
  }

  // SHOT 2: Dramatic Mid-Air Angle — Blue & Red collide into Crimson-Violet Singularity warping space!
  if (camera.shot === 'midair_merge') {
    const t = camera.shotProgress;
    const cx = w * 0.5;
    const cy = h * 0.46;

    ctx.save();
    // Dramatic tilted mid-air camera dutch angle
    ctx.translate(cx, cy);
    ctx.rotate(-dir * 0.08 * (1 - t * 0.5));
    ctx.translate(-cx, -cy);

    // Attacker floating behind singularity bringing hands together
    drawSilhouetteStickman(ctx, cx - dir * 70, cy + 72, dir, '#F8FAFC', 1.25, 0.14, -0.05, 0, {
      offArmAngle: -0.05,
      outlineColor: '#9333EA',
    });

    const mergeT = easeInOutCubic(clamp01(t / 0.62));
    const sep = (1 - mergeT) * 145;

    if (mergeT < 0.92) {
      const orbitAng = mergeT * Math.PI * 2.4;
      const bx = cx + Math.cos(orbitAng) * sep;
      const by = cy + Math.sin(orbitAng) * sep * 0.45;
      const rx = cx - Math.cos(orbitAng) * sep;
      const ry = cy - Math.sin(orbitAng) * sep * 0.45;
      drawEnergyOrb(ctx, bx, by, 28, '#38BDF8', '#2563EB', t * 20, true);
      drawEnergyOrb(ctx, rx, ry, 28, '#FCA5A5', '#DC2626', -t * 20, false);
    }

    // Volatile Crimson-Violet Singularity warping surrounding space!
    const singT = easeOutCubic(clamp01((t - 0.48) / 0.52));
    if (singT > 0.01) {
      const singR = 22 + singT * 58;
      // Spatial warp lensing rings bending inward
      for (let k = 1; k <= 4; k++) {
        ctx.strokeStyle = k % 2 === 0 ? 'rgba(216, 180, 254, 0.7)' : 'rgba(244, 63, 94, 0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(cx, cy, singR * (1.2 + k * 0.35), singR * (0.42 + k * 0.18), t * 4 + k, 0, Math.PI * 2);
        ctx.stroke();
      }
      drawEnergyOrb(ctx, cx, cy, singR, '#F5D0FE', '#9333EA', t * 26, true, '#DC2626');
    }

    ctx.restore();
    return;
  }

  // SHOT 3: Finger Flick -> Massive Erasing Hollow Purple Beam -> Silent Inverted Shockwave -> Reality Shatters Back!
  const t = camera.shotProgress;
  const beamY = groundY - 62;
  const launchT = easeOutCubic(clamp01((t - 0.1) / 0.32));

  // Ground line
  ctx.strokeStyle = isEraseInvert ? '#1E1B4B' : '#9333EA';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(w, groundY);
  ctx.stroke();

  // Attacker floating with iconic finger-flick pose!
  drawSilhouetteStickman(
    ctx,
    startX,
    groundY - 26,
    dir,
    isEraseInvert ? '#09090B' : '#FFFFFF',
    1.22,
    0.1,
    -0.05,
    0,
    { outlineColor: '#A855F7' },
  );

  // Crisp finger-flick snap spark at fingertip (t = 0..0.18)
  const flickPulse = smoothPulse(t, 0, 0.08, 0.22);
  if (flickPulse > 0.02) {
    const fx = startX + dir * 42;
    ctx.save();
    ctx.strokeStyle = '#F5D0FE';
    ctx.shadowColor = '#A855F7';
    ctx.shadowBlur = 20;
    ctx.lineWidth = 3;
    const sr = 32 * flickPulse;
    ctx.beginPath();
    ctx.moveTo(fx - sr, beamY);
    ctx.lineTo(fx + sr, beamY);
    ctx.moveTo(fx, beamY - sr);
    ctx.lineTo(fx, beamY + sr);
    ctx.stroke();
    ctx.restore();
  }

  // Defender being vaporized into dissolving violet ash particles
  const vaporizeT = clamp01((t - 0.22) / 0.42);
  if (vaporizeT < 0.85) {
    drawSilhouetteStickman(
      ctx,
      targetX,
      groundY,
      (dir === 1 ? -1 : 1) as 1 | -1,
      isEraseInvert ? '#09090B' : '#E2E8F0',
      1.18,
      -0.28 * vaporizeT,
      -1.1,
      vaporizeT * 0.65,
      { alpha: Math.max(0, 1 - vaporizeT * 1.2), handsUp: true },
    );
  }
  if (vaporizeT > 0.05) {
    ctx.save();
    for (let i = 0; i < 36; i++) {
      const px = targetX + (pseudoRand(i * 5.1) - 0.5) * 44 + dir * vaporizeT * (60 + pseudoRand(i * 9.3) * 140);
      const py = groundY - 20 - pseudoRand(i * 7.7) * 78 + (pseudoRand(i * 2.9) - 0.5) * 40 * vaporizeT;
      ctx.fillStyle = i % 2 === 0 ? '#D8B4FE' : '#7C3AED';
      ctx.globalAlpha = Math.max(0, 1 - vaporizeT * 1.1);
      ctx.beginPath();
      ctx.arc(px, py, 2.5 + (i % 3) * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Massive Hollow Purple Erasing Beam & Leading Singularity Sphere!
  if (t >= 0.1 && t < 0.86) {
    const beamFade = Math.max(0, 1 - Math.max(0, t - 0.56) / 0.3);
    const beamStartX = startX + dir * 36;
    const beamHeadX = lerp(beamStartX, attackerSide === 'left' ? w + 90 : -90, launchT);
    const beamRadius = (58 + smoothPulse(t, 0.1, 0.32, 0.72) * 34) * beamFade;

    ctx.save();
    ctx.globalAlpha = beamFade;
    // Outer erasing aura corridor
    const bGrad = ctx.createLinearGradient(0, beamY - beamRadius, 0, beamY + beamRadius);
    bGrad.addColorStop(0, 'rgba(147, 51, 234, 0)');
    bGrad.addColorStop(0.22, isEraseInvert ? 'rgba(88, 28, 135, 0.92)' : 'rgba(168, 85, 247, 0.88)');
    bGrad.addColorStop(0.5, isEraseInvert ? '#09090B' : '#FAF5FF');
    bGrad.addColorStop(0.78, isEraseInvert ? 'rgba(88, 28, 135, 0.92)' : 'rgba(168, 85, 247, 0.88)');
    bGrad.addColorStop(1, 'rgba(147, 51, 234, 0)');
    ctx.fillStyle = bGrad;
    ctx.fillRect(
      Math.min(beamStartX, beamHeadX),
      beamY - beamRadius,
      Math.abs(beamHeadX - beamStartX),
      beamRadius * 2,
    );

    // Leading Hollow Purple sphere
    drawEnergyOrb(
      ctx,
      beamHeadX,
      beamY,
      beamRadius * 0.95,
      isEraseInvert ? '#09090B' : '#FAF5FF',
      '#9333EA',
      t * 32,
      true,
      '#EC4899',
    );
    ctx.restore();
  }

  // Reality Shattering Back to Normal like Cracked Glass (t = 0.74..1.0)
  if (shatterBackT > 0.02) {
    ctx.save();
    ctx.strokeStyle = `rgba(248, 250, 252, ${1 - shatterBackT * 0.7})`;
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.5);
      ctx.lineTo(w * 0.5 + Math.cos(ang) * w * 0.65, h * 0.5 + Math.sin(ang) * h * 0.65);
      ctx.stroke();
    }
    ctx.fillStyle = `rgba(255, 255, 255, ${shatterBackT * 0.65})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

function drawEnergyOrb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  coreColor: string,
  outerColor: string,
  spin: number,
  pullInward: boolean,
  ringAccent?: string,
) {
  ctx.save();
  const grad = ctx.createRadialGradient(x, y, radius * 0.12, x, y, radius * 1.9);
  grad.addColorStop(0, coreColor);
  grad.addColorStop(0.42, outerColor);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius * 1.9, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = ringAccent ?? coreColor;
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 3; i++) {
    const r = radius * (0.7 + i * 0.32);
    const a0 = spin + i * 2.1;
    ctx.beginPath();
    ctx.arc(x, y, r, a0, a0 + Math.PI * (pullInward ? 1.15 : 0.8));
    ctx.stroke();
  }
  ctx.restore();
}

export function isNewSignatureFinisher(
  koId: FinalKoId,
): koId is 'snipe' | 'icebreaker' | 'the_nuke' | 'hollow_purple' {
  return (
    koId === 'snipe' ||
    koId === 'icebreaker' ||
    koId === 'the_nuke' ||
    koId === 'hollow_purple'
  );
}

export function renderNewSignatureFinisher(rc: NewFinisherRenderContext): void {
  if (rc.koId === 'snipe') {
    renderSnipeFinisher(rc);
  } else if (rc.koId === 'icebreaker') {
    renderIcebreakerFinisher(rc);
  } else if (rc.koId === 'the_nuke') {
    renderNukeFinisher(rc);
  } else {
    renderHollowPurpleFinisher(rc);
  }
}
