import { FinisherCameraState, FinisherViewerRole } from './cinematicFinishers';
import { FinalKoId } from './profileStats';

export type Pack2FinisherId =
  | 'frag_out'
  | 'black_flash'
  | 'crimson_chain'
  | 'orbital_laser'
  | 'soul_reaper'
  | 'magma_eruption'
  | 'gravity_crush'
  | 'gatling_barrage';

export interface Pack2RenderContext {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  groundY: number;
  koId: Pack2FinisherId;
  attackerSide: 'left' | 'right';
  viewerRole: FinisherViewerRole;
  camera: FinisherCameraState;
}

export function isPack2SignatureFinisher(koId: FinalKoId): koId is Pack2FinisherId {
  return (
    koId === 'frag_out' ||
    koId === 'black_flash' ||
    koId === 'crimson_chain' ||
    koId === 'orbital_laser' ||
    koId === 'soul_reaper' ||
    koId === 'magma_eruption' ||
    koId === 'gravity_crush' ||
    koId === 'gatling_barrage'
  );
}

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

function smoothPulse(p: number, start: number, peak: number, end: number): number {
  if (p <= start || p >= end) return 0;
  if (p <= peak) return easeOutCubic((p - start) / Math.max(0.0001, peak - start));
  return 1 - easeInOutCubic((p - peak) / Math.max(0.0001, end - peak));
}

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

interface StickOpts {
  crouch?: number;
  offArmAngle?: number;
  kneeling?: boolean;
  clutchChest?: boolean;
  handsUp?: boolean;
  headTiltUp?: boolean;
  crossedArms?: boolean;
  walkPhase?: number;
  horizontalSuspend?: boolean;
  highKick?: number;
  alpha?: number;
  outlineColor?: string;
}

function drawPack2Stickman(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: 1 | -1,
  color: string,
  scale = 1,
  lean = 0,
  armAngle = -0.3,
  knockedOut = 0,
  opts?: StickOpts,
) {
  const s = scale;
  const crouch = opts?.crouch ?? 0;
  const ko = clamp01(knockedOut);
  const f = facing;

  ctx.save();
  if (opts?.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  ctx.translate(x, y);
  if (opts?.horizontalSuspend) {
    ctx.rotate(-f * 1.38);
  } else if (ko > 0) {
    ctx.rotate(-f * ko * 1.48);
    ctx.translate(0, ko * 16 * s);
  }

  const hipY = opts?.kneeling ? -24 * s : (-38 + crouch * 16) * s;
  const legSpan = (15 + crouch * 9) * s;
  const torsoLen = 32 * s;
  const shX = Math.sin(lean) * torsoLen * f;
  const shY = hipY - Math.cos(lean) * torsoLen;
  const headX = shX + Math.sin(lean) * 14 * s * f + (opts?.headTiltUp ? -f * 2.5 * s : 0);
  const headY = shY - Math.cos(lean) * 14 * s - (opts?.headTiltUp ? 3 * s : 0);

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
    } else if (opts?.highKick && opts.highKick > 0.05) {
      const k = opts.highKick;
      ctx.moveTo(0, hipY);
      ctx.lineTo(-f * 8 * s, hipY + 19 * s);
      ctx.lineTo(-f * 10 * s, 0);
      const kickAng = lerp(0.5, -1.85, k);
      const kx = Math.cos(kickAng) * 20 * s * f;
      const ky = hipY + Math.sin(kickAng) * 20 * s;
      const fx = kx + Math.cos(kickAng - 0.12) * 18 * s * f;
      const fy = ky + Math.sin(kickAng - 0.12) * 18 * s;
      ctx.moveTo(0, hipY);
      ctx.lineTo(kx, ky);
      ctx.lineTo(fx, fy);
    } else if (opts?.walkPhase !== undefined) {
      const swing = Math.sin(opts.walkPhase) * 14 * s;
      ctx.moveTo(0, hipY);
      ctx.lineTo(swing * 0.55, hipY + 19 * s);
      ctx.lineTo(swing, 0);
      ctx.moveTo(0, hipY);
      ctx.lineTo(-swing * 0.55, hipY + 19 * s);
      ctx.lineTo(-swing, 0);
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
    if (opts?.crossedArms) {
      ctx.beginPath();
      ctx.moveTo(shX, shY + 3 * s);
      ctx.lineTo(shX + f * 12 * s, shY + 12 * s);
      ctx.lineTo(shX - f * 8 * s, shY + 16 * s);
      ctx.moveTo(shX, shY + 3 * s);
      ctx.lineTo(shX - f * 12 * s, shY + 11 * s);
      ctx.lineTo(shX + f * 9 * s, shY + 15 * s);
      ctx.stroke();
    } else if (opts?.clutchChest) {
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

function drawJaggedLightning(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  segments: number,
  jitter: number,
  seed: number,
  coreColor: string,
  glowColor: string,
  width = 2.6,
) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const pts: Array<{ x: number; y: number }> = [{ x: x1, y: y1 }];
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const nx = (pseudoRand(seed + i * 7.3) - 0.5) * 2 * jitter;
    const ny = (pseudoRand(seed + i * 13.7) - 0.5) * 2 * jitter;
    pts.push({ x: lerp(x1, x2, t) + nx, y: lerp(y1, y2, t) + ny });
  }
  pts.push({ x: x2, y: y2 });

  ctx.strokeStyle = glowColor;
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 12;
  ctx.lineWidth = width * 2.1;
  ctx.beginPath();
  pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();

  ctx.strokeStyle = coreColor;
  ctx.shadowBlur = 0;
  ctx.lineWidth = width;
  ctx.beginPath();
  pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();
  ctx.restore();
}

function drawSpiderwebCracks(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  glowColor: string,
  coreColor: string,
  alpha: number,
) {
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.strokeStyle = glowColor;
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 10;
  ctx.lineWidth = 3.2;

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.2;
    const len = radius * (0.65 + (i % 3) * 0.18);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * len * 0.5, cy + Math.sin(ang) * len * 0.16);
    ctx.lineTo(cx + Math.cos(ang + 0.12) * len, cy + Math.sin(ang + 0.12) * len * 0.28);
    ctx.stroke();
  }

  ctx.strokeStyle = coreColor;
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(cx, cy, radius * 0.65, radius * 0.18, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, cy, radius * 0.34, radius * 0.09, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawGrenadeSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  scale = 1,
  withPin = true,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  // Olive body
  ctx.fillStyle = '#4D5D38';
  ctx.strokeStyle = '#1E2918';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 2, 7.5, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Pineapple segmentation lines
  ctx.strokeStyle = '#2E3B1F';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-6.5, 2);
  ctx.lineTo(6.5, 2);
  ctx.moveTo(0, -7);
  ctx.lineTo(0, 11);
  ctx.stroke();
  // Fuse neck
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(-3, -10.5, 6, 4.5);
  // Spoon lever (only if still attached)
  if (withPin) {
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(2, -10);
    ctx.lineTo(7, -8);
    ctx.lineTo(8, 3);
    ctx.stroke();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(-5.5, -8.5, 3.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 1. FRAG OUT · Casual Demolition
 * Setup: tight close-up of winner's head & torso pulling pin with teeth & flicking spoon.
 * Mid (Toss): slouched underhand lob; low-angle slow-mo tracks grenade bouncing once between stunned opponent's feet.
 * Climax: winner turns completely around walking toward camera; 3 steps later, blinding white-orange blast,
 * billowing fireball, jagged shrapnel streaks, and black dust shockwave launching opponent off-screen.
 */
function renderFragOutFinisher(rc: Pack2RenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const t = camera.shotProgress;

  // Warm sunset / dusty demolition atmosphere
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#18181B');
  bg.addColorStop(0.6, '#272220');
  bg.addColorStop(1, '#09090B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  if (camera.shot === 'attacker_ots') {
    // Tight close-up of winner's head & torso
    const cx = w * 0.48;
    const torsoBaseY = h * 0.96;
    ctx.fillStyle = '#18181B';
    ctx.fillRect(0, groundY + 40, w, h);

    // Winner torso + head zoomed 2.2x
    drawPack2Stickman(ctx, cx, torsoBaseY + 75, dir, '#F8FAFC', 2.25, -0.08, -0.45, 0, {
      headTiltUp: t > 0.15 && t < 0.7,
      offArmAngle: 1.15,
      outlineColor: '#F97316',
    });

    // Grenade held near teeth, pin pulled sideways with bright white glint!
    const pullT = easeOutCubic(clamp01((t - 0.18) / 0.45));
    const gx = cx + dir * (28 + pullT * 10);
    const gy = h * 0.48 + pullT * 14;
    drawGrenadeSprite(ctx, gx, gy, dir * 0.25, 1.55, false);

    // Pin ring pulled from teeth
    const pinX = cx + dir * lerp(18, -28, pullT);
    const pinY = h * 0.41 + pullT * 6;
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(pinX, pinY, 5.5, 0, Math.PI * 2);
    ctx.stroke();

    // Bright white metallic glint star on pin
    const glint = smoothPulse(t, 0.2, 0.45, 0.72);
    if (glint > 0.02) {
      ctx.save();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      const r = 18 * glint;
      ctx.beginPath();
      ctx.moveTo(pinX - r, pinY);
      ctx.lineTo(pinX + r, pinY);
      ctx.moveTo(pinX, pinY - r);
      ctx.lineTo(pinX, pinY + r);
      ctx.stroke();
      ctx.restore();
    }

    // Flicked spoon spinning off in upper arc
    if (t > 0.45) {
      const spT = clamp01((t - 0.45) / 0.55);
      const sx = gx + dir * spT * 95;
      const sy = gy - Math.sin(spT * Math.PI) * 55 + spT * 30;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(spT * 14);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-6, -3);
      ctx.lineTo(6, -3);
      ctx.lineTo(8, 5);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  if (camera.shot === 'low_angle_track') {
    // Low-angle ground floor tracking slow-mo underhand lob & single bounce
    const lowGroundY = groundY + 14;
    ctx.fillStyle = '#181412';
    ctx.fillRect(0, lowGroundY, w, h - lowGroundY);
    ctx.strokeStyle = '#78716C';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, lowGroundY);
    ctx.lineTo(w, lowGroundY);
    ctx.stroke();

    const startX = attackerSide === 'left' ? w * 0.2 : w * 0.8;
    const targetX = attackerSide === 'left' ? w * 0.78 : w * 0.22;

    // Slouched casual winner on one side (hand tucked in hip/pocket)
    const releaseArm = lerp(0.9, -0.2, easeOutCubic(clamp01(t / 0.35)));
    drawPack2Stickman(ctx, startX, lowGroundY, dir, '#F8FAFC', 1.12, -0.1, releaseArm, 0, {
      offArmAngle: 1.35,
      outlineColor: '#FDBA74',
    });

    // Stunned opponent looking down at feet
    drawPack2Stickman(ctx, targetX, lowGroundY, (dir === 1 ? -1 : 1) as 1 | -1, '#CBD5E1', 1.18, 0.14, 0.55, 0, {
      offArmAngle: 0.65,
    });
    // Shock lines above stunned opponent
    if (t > 0.58) {
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(targetX + i * 10, lowGroundY - 106);
        ctx.lineTo(targetX + i * 14, lowGroundY - 118);
        ctx.stroke();
      }
    }

    // Grenade trajectory: underhand arc -> bounce once at t=0.58 -> roll right between opponent's feet
    const flightT = easeInOutCubic(t);
    const gx = lerp(startX + dir * 24, targetX, flightT);
    let gy = lowGroundY - 8;
    if (flightT < 0.58) {
      const arc = flightT / 0.58;
      gy = lerp(lowGroundY - 34, lowGroundY - 8, arc) - Math.sin(arc * Math.PI) * 76;
    } else if (flightT < 0.84) {
      const bnc = (flightT - 0.58) / 0.26;
      gy = lowGroundY - 8 - Math.sin(bnc * Math.PI) * 24;
    }
    drawGrenadeSprite(ctx, gx, gy, flightT * dir * 16, 1.15, false);
    if (flightT >= 0.56 && flightT <= 0.72) {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(lerp(startX + dir * 24, targetX, 0.58), lowGroundY, 18, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    return;
  }

  // CLIMAX_WIDE: Winner walks toward camera in confident strides -> blinding white-orange blast behind!
  const targetX = attackerSide === 'left' ? w * 0.76 : w * 0.24;
  const startX = attackerSide === 'left' ? w * 0.42 : w * 0.58;
  const blastT = clamp01((t - 0.34) / 0.66);
  const shakeAmt = blastT > 0 && blastT < 0.72 ? Math.pow(1 - blastT / 0.72, 1.4) * 14 : 0;

  ctx.save();
  ctx.translate(
    shakeAmt ? Math.sin(t * 260) * shakeAmt : 0,
    shakeAmt ? Math.cos(t * 310) * shakeAmt * 0.75 : 0,
  );

  // Ground
  ctx.fillStyle = '#181412';
  ctx.fillRect(-30, groundY, w + 60, h - groundY + 30);
  ctx.strokeStyle = blastT > 0.1 ? '#F97316' : '#57534E';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-30, groundY);
  ctx.lineTo(w + 30, groundY);
  ctx.stroke();

  // Opponent silhouette before & launched off-screen after detonation
  if (blastT < 0.05) {
    drawPack2Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#94A3B8', 1.12, 0.1, 0.6, 0);
  } else if (blastT < 0.68) {
    const fly = easeOutCubic(blastT / 0.68);
    const vx = targetX + dir * fly * (w * 0.48);
    const vy = groundY - fly * 170;
    drawPack2Stickman(ctx, vx, vy, (dir === 1 ? -1 : 1) as 1 | -1, '#09090B', 1.05, 0, 0.3, fly * 2.2, {
      handsUp: true,
      alpha: 1 - fly * 0.75,
    });
  }

  // Fiery Shrapnel Blast, Billowing Fireball & Black Dust Shockwave Ring
  if (blastT > 0.01) {
    const rad = 28 + easeOutCubic(blastT) * 210;
    // Black dust shockwave ring expanding low across ground
    ctx.strokeStyle = `rgba(15, 15, 18, ${Math.max(0, 0.85 - blastT * 0.75)})`;
    ctx.lineWidth = Math.max(3, 16 * (1 - blastT * 0.65));
    ctx.beginPath();
    ctx.ellipse(targetX, groundY - 4, rad * 1.15, rad * 0.28, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Billowing outer smoke clouds + fiery core
    for (let c = 0; c < 6; c++) {
      const ox = targetX + Math.cos(c * 1.1 + 0.5) * rad * 0.42;
      const oy = groundY - 26 - easeOutCubic(blastT) * (55 + c * 18);
      const cr = rad * (0.34 + (c % 3) * 0.11);
      const cGrad = ctx.createRadialGradient(ox, oy, cr * 0.1, ox, oy, cr);
      cGrad.addColorStop(0, blastT < 0.45 ? '#FEF08A' : '#FB923C');
      cGrad.addColorStop(0.55, '#EA580C');
      cGrad.addColorStop(1, 'rgba(28, 25, 23, 0)');
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.arc(ox, oy, cr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Jagged flying shrapnel streaks
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.4;
    for (let s = 0; s < 16; s++) {
      const ang = -Math.PI * 0.08 - pseudoRand(s * 5.7) * Math.PI * 0.84;
      const dist = blastT * (140 + pseudoRand(s * 9.3) * 240);
      const sx1 = targetX + Math.cos(ang) * dist;
      const sy1 = groundY - 12 + Math.sin(ang) * dist;
      const sx2 = sx1 + Math.cos(ang) * 24;
      const sy2 = sy1 + Math.sin(ang) * 24;
      ctx.globalAlpha = Math.max(0, 1 - blastT);
      ctx.beginPath();
      ctx.moveTo(sx1, sy1);
      ctx.lineTo(sx2, sy2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Winner walking calmly away from blast toward camera (turns completely around & grows larger!)
  const walkT = clamp01(t / 0.9);
  const walkX = lerp(startX, w * 0.5 - dir * 85, walkT);
  const walkY = lerp(groundY, groundY + 18, walkT);
  const walkScale = lerp(1.12, 1.56, walkT);
  drawPack2Stickman(ctx, walkX, walkY, (dir === 1 ? -1 : 1) as 1 | -1, '#09090B', walkScale, 0.03, 0.85, 0, {
    walkPhase: t * 14,
    offArmAngle: 1.15,
    outlineColor: blastT > 0.04 ? '#FDBA74' : '#F8FAFC',
  });

  // Blinding white-and-orange impact frame flash right at step 3!
  const flash = smoothPulse(t, 0.34, 0.38, 0.5);
  if (flash > 0.02) {
    ctx.fillStyle = flash > 0.55 ? `rgba(255, 250, 235, ${flash * 0.92})` : `rgba(251, 146, 60, ${flash * 0.72})`;
    ctx.fillRect(-40, -40, w + 80, h + 80);
  }

  ctx.restore();
}

/**
 * 2. BLACK FLASH · Spatial Distortion
 * Setup: wide low martial arts stance, rear arm coiled at ribs, dark crimson-and-black lightning crackling violently off fist.
 * Mid (Dash): leans horizontally forward skating across floor in low blur with heavy black ink speed lines.
 * Climax: on fist-to-torso impact, freeze-frame impact, entire screen inverts stark B&W with sharp red-and-black lightning burst,
 * followed by shattered-glass space distortion ripple blasting opponent backward.
 */
function renderBlackFlashFinisher(rc: Pack2RenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const t = camera.shotProgress;

  if (camera.shot === 'attacker_ots') {
    const bg = ctx.createRadialGradient(w * 0.5, groundY * 0.55, 16, w * 0.5, groundY * 0.55, w * 0.75);
    bg.addColorStop(0, '#270A10');
    bg.addColorStop(0.55, '#110609');
    bg.addColorStop(1, '#050203');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#991B1B';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(w, groundY);
    ctx.stroke();

    const ax = w * 0.45;
    // Low deep martial arts stance: knees bent deep, rear fist coiled at ribs
    drawPack2Stickman(ctx, ax, groundY, dir, '#09090B', 1.48, 0.2, 2.55, 0, {
      crouch: 0.76,
      offArmAngle: 0.12,
      outlineColor: '#EF4444',
    });

    // Coiled rear fist position + thick jagged crimson-and-black lightning crackling off it
    const fistX = ax - dir * 24;
    const fistY = groundY - 54;
    for (let i = 0; i < 6; i++) {
      const ang = pseudoRand(i * 4.1 + Math.floor(t * 20)) * Math.PI * 2;
      const rad = 32 + pseudoRand(i * 9.7) * 58;
      drawJaggedLightning(
        ctx,
        fistX,
        fistY,
        fistX + Math.cos(ang) * rad,
        fistY + Math.sin(ang) * rad,
        5,
        14,
        t * 50 + i * 7,
        '#09090B',
        '#EF4444',
        3.1,
      );
    }
    return;
  }

  if (camera.shot === 'low_angle_track') {
    // Low blur horizontal dash with heavy black ink speed lines
    ctx.fillStyle = '#0B0608';
    ctx.fillRect(0, 0, w, h);

    // Heavy ink speed lines horizontally across frame
    ctx.save();
    for (let i = 0; i < 26; i++) {
      const sy = pseudoRand(i * 6.9) * groundY;
      const sx = ((pseudoRand(i * 3.1) * w - dir * t * 900) % w + w) % w;
      ctx.strokeStyle = i % 3 === 0 ? '#DC2626' : '#18181B';
      ctx.lineWidth = i % 2 === 0 ? 3.5 : 1.8;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - dir * (70 + (i % 4) * 35), sy);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(w, groundY);
    ctx.stroke();

    const startX = attackerSide === 'left' ? w * 0.16 : w * 0.84;
    const targetX = attackerSide === 'left' ? w * 0.78 : w * 0.22;
    const dashX = lerp(startX, targetX - dir * 75, easeInOutCubic(t));

    // Blurred afterimages trailing behind
    for (let g = 3; g >= 1; g--) {
      drawPack2Stickman(ctx, dashX - dir * g * 34, groundY, dir, '#991B1B', 1.15, 0.72, 0.1, 0, {
        crouch: 0.4,
        alpha: 0.25 / g,
      });
    }
    // Horizontal leaning dash skater
    drawPack2Stickman(ctx, dashX, groundY, dir, '#09090B', 1.18, 0.76, -0.05, 0, {
      crouch: 0.45,
      outlineColor: '#EF4444',
    });
    // Braced opponent
    drawPack2Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#E2E8F0', 1.15, -0.15, 0.5, 0, {
      crouch: 0.25,
    });
    return;
  }

  // CLIMAX_WIDE: Freeze-frame inverted B&W impact + Black Flash lightning burst -> shattered-glass spatial ripple!
  const freezeInvert = t < 0.42;
  const rippleT = clamp01((t - 0.42) / 0.58);
  const startX = attackerSide === 'left' ? w * 0.58 : w * 0.42;
  const impactX = startX + dir * 42;
  const impactY = groundY - 56;
  const targetX = attackerSide === 'left' ? w * 0.68 : w * 0.32;

  ctx.save();
  if (freezeInvert) {
    ctx.fillStyle = '#FAFAFA';
    ctx.fillRect(0, 0, w, h);
  } else {
    const bg = ctx.createRadialGradient(impactX, impactY, 16, impactX, impactY, w * 0.85);
    bg.addColorStop(0, '#3B0712');
    bg.addColorStop(0.55, '#0F0508');
    bg.addColorStop(1, '#040203');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }

  // Ground horizon
  ctx.strokeStyle = freezeInvert ? '#09090B' : '#DC2626';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(w, groundY);
  ctx.stroke();

  // Attacker locked in point-blank follow-through punch
  drawPack2Stickman(ctx, startX, groundY, dir, freezeInvert ? '#09090B' : '#F8FAFC', 1.24, 0.46, 0.02, 0, {
    crouch: 0.35,
    outlineColor: freezeInvert ? '#DC2626' : '#EF4444',
  });

  // Defender frozen at impact then blasted backward cleanly onto arena floor by spatial distortion!
  const defX = targetX + dir * easeOutCubic(rippleT) * (w * 0.14);
  const defY = groundY - Math.sin(rippleT * Math.PI) * 38;
  drawPack2Stickman(
    ctx,
    defX,
    defY,
    (dir === 1 ? -1 : 1) as 1 | -1,
    freezeInvert ? '#09090B' : '#E2E8F0',
    1.2,
    -0.3,
    -0.9,
    rippleT * 1.15,
    { handsUp: true, outlineColor: freezeInvert ? '#EF4444' : undefined },
  );

  // Black Flash jagged crimson-and-black lightning starburst from point of impact
  const boltCount = freezeInvert ? 12 : 6;
  const boltScale = freezeInvert ? 1 : Math.max(0.28, 1 - rippleT * 0.85);
  for (let i = 0; i < boltCount; i++) {
    const ang = (i / boltCount) * Math.PI * 2 + 0.17;
    const len = (110 + (i % 3) * 65) * boltScale;
    drawJaggedLightning(
      ctx,
      impactX,
      impactY,
      impactX + Math.cos(ang) * len,
      impactY + Math.sin(ang) * len,
      6,
      16,
      i * 19,
      '#09090B',
      '#EF4444',
      freezeInvert ? 4.2 : 2.6,
    );
  }

  // Shattered-glass space distortion ripple after freeze-frame releases!
  if (rippleT > 0.02) {
    const ripR = 32 + easeOutCubic(rippleT) * 190;
    ctx.save();
    ctx.strokeStyle = `rgba(248, 113, 113, ${Math.max(0.22, 1 - rippleT * 0.78)})`;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(impactX, impactY, ripR, 0, Math.PI * 2);
    ctx.stroke();

    // Shattered polygon space shards expanding outward
    for (let s = 0; s < 14; s++) {
      const ang = (s / 14) * Math.PI * 2;
      const r1 = ripR * 0.45;
      const r2 = ripR * 0.92;
      ctx.strokeStyle = s % 2 === 0 ? '#FFFFFF' : '#F87171';
      ctx.lineWidth = 2;
      ctx.globalAlpha = Math.max(0.2, 1 - rippleT * 0.8);
      ctx.beginPath();
      ctx.moveTo(impactX + Math.cos(ang) * r1, impactY + Math.sin(ang) * r1);
      ctx.lineTo(impactX + Math.cos(ang + 0.14) * r2, impactY + Math.sin(ang + 0.14) * r2);
      ctx.lineTo(impactX + Math.cos(ang - 0.08) * (r2 * 0.85), impactY + Math.sin(ang - 0.08) * (r2 * 0.85));
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawChainSegmentLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  sag = 0,
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const links = Math.max(4, Math.floor(dist / 13));
  const ang = Math.atan2(dy, dx);

  ctx.save();
  ctx.strokeStyle = '#FB7185';
  ctx.shadowColor = '#E11D48';
  ctx.shadowBlur = 10;
  ctx.lineWidth = 2.6;
  for (let i = 0; i <= links; i++) {
    const u = i / links;
    const lx = lerp(x1, x2, u);
    const ly = lerp(y1, y2, u) + Math.sin(u * Math.PI) * sag;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang + (i % 2 === 0 ? 0.15 : -0.15));
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.5, 3.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/**
 * 3. CRIMSON CHAIN · Abyssal Hook
 * Setup: drops to one knee slapping ground; glowing red summoning runes flare beneath opponent;
 * four heavy jagged crimson chains shoot up wrapping opponent's wrists & ankles.
 * Yank: stands upright jerking both arms skyward; opponent violently yanked airborne horizontally like puppet on taut chains.
 * Climax: crosses arms & slams downward; chains spike opponent supersonic into floor triggering white impact frame, spiderweb crater & rising embers.
 */
function renderCrimsonChainFinisher(rc: Pack2RenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const t = camera.shotProgress;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#130509');
  bg.addColorStop(0.65, '#240711');
  bg.addColorStop(1, '#090205');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#14060A';
  ctx.fillRect(0, groundY, w, h - groundY);
  ctx.strokeStyle = '#E11D48';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(w, groundY);
  ctx.stroke();

  const startX = attackerSide === 'left' ? w * 0.24 : w * 0.76;
  const targetX = attackerSide === 'left' ? w * 0.74 : w * 0.26;

  if (camera.shot === 'attacker_ots') {
    // Drops to one knee & slaps palm onto ground
    const slapT = easeOutCubic(clamp01(t / 0.45));
    drawPack2Stickman(ctx, startX, groundY, dir, '#F8FAFC', 1.2, 0.25 * slapT, 1.32, 0, {
      kneeling: true,
      offArmAngle: 0.7,
      outlineColor: '#E11D48',
    });

    // Red summoning runes flare beneath opponent
    const runeAlpha = easeOutCubic(clamp01((t - 0.15) / 0.4));
    ctx.save();
    ctx.globalAlpha = runeAlpha;
    ctx.strokeStyle = '#F43F5E';
    ctx.shadowColor = '#E11D48';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(targetX, groundY + 2, 72, 16, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(targetX, groundY + 2, 46, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Opponent snared by 4 crimson chains shooting upward around wrists & ankles
    drawPack2Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#E2E8F0', 1.16, 0, 0.2, 0);
    const chainT = easeOutCubic(clamp01((t - 0.3) / 0.65));
    const limbAnchors = [
      { ox: -34, ax: -18, ay: -8 },
      { ox: 34, ax: 18, ay: -8 },
      { ox: -52, ax: -20, ay: -56 },
      { ox: 52, ax: 20, ay: -56 },
    ];
    for (const a of limbAnchors) {
      const gx = targetX + a.ox;
      const tx = lerp(gx, targetX + a.ax, chainT);
      const ty = lerp(groundY, groundY + a.ay, chainT);
      drawChainSegmentLine(ctx, gx, groundY, tx, ty, (1 - chainT) * 10);
    }
    return;
  }

  if (camera.shot === 'midair_merge') {
    // Winner jerks both arms skyward; opponent yanked high horizontally like a puppet!
    const yankT = easeOutCubic(t);
    drawPack2Stickman(ctx, startX, groundY, dir, '#F8FAFC', 1.2, -0.08, -1.25, 0, {
      handsUp: true,
      outlineColor: '#E11D48',
    });

    const airY = lerp(groundY - 12, groundY - 148, yankT);
    // 4 taut crimson chains anchoring suspended opponent
    const anchors = [
      { gx: targetX - 75, ax: targetX - 38, ay: airY + 6 },
      { gx: targetX + 75, ax: targetX + 38, ay: airY + 6 },
      { gx: startX + dir * 24, ax: targetX - 18, ay: airY - 14 },
      { gx: targetX + 18, ax: targetX + 20, ay: airY - 16 },
    ];
    for (const an of anchors) {
      drawChainSegmentLine(ctx, an.gx, groundY, an.ax, an.ay, 0);
    }
    drawPack2Stickman(
      ctx,
      targetX,
      airY,
      (dir === 1 ? -1 : 1) as 1 | -1,
      '#E2E8F0',
      1.18,
      0.1,
      -0.8,
      0,
      { horizontalSuspend: true, outlineColor: '#FB7185' },
    );
    return;
  }

  // CLIMAX_WIDE: Winner crosses arms & slams downward -> supersonic floor spike -> white flash + deep crater + embers!
  const spikeT = easeOutCubic(clamp01(t / 0.36));
  const impactHappened = t >= 0.36;
  const afterT = clamp01((t - 0.36) / 0.64);
  const shake = impactHappened && afterT < 0.65 ? Math.pow(1 - afterT / 0.65, 1.5) * 14 : 0;

  ctx.save();
  ctx.translate(shake ? Math.sin(t * 240) * shake : 0, shake ? Math.cos(t * 290) * shake * 0.75 : 0);

  // Attacker: crossed arms -> slammed downward!
  drawPack2Stickman(
    ctx,
    startX,
    groundY,
    dir,
    '#F8FAFC',
    1.22,
    impactHappened ? 0.35 : -0.1,
    impactHappened ? 1.15 : -0.4,
    0,
    {
      crossedArms: t < 0.24,
      crouch: impactHappened ? 0.35 : 0,
      outlineColor: '#E11D48',
    },
  );

  // Supersonic downward spike into crater
  const airY = impactHappened ? groundY + 6 : lerp(groundY - 150, groundY, spikeT);
  if (!impactHappened) {
    // Vertical crimson speed streaks dragging opponent straight down
    ctx.strokeStyle = '#FB7185';
    ctx.lineWidth = 3;
    for (let s = -2; s <= 2; s++) {
      ctx.beginPath();
      ctx.moveTo(targetX + s * 14, airY - 95);
      ctx.lineTo(targetX + s * 14, airY - 10);
      ctx.stroke();
    }
  }

  drawChainSegmentLine(ctx, targetX - 65, groundY, targetX - 18, airY - 8);
  drawChainSegmentLine(ctx, targetX + 65, groundY, targetX + 18, airY - 8);

  drawPack2Stickman(
    ctx,
    targetX,
    airY,
    (dir === 1 ? -1 : 1) as 1 | -1,
    '#E2E8F0',
    1.15,
    0,
    0.2,
    impactHappened ? 1 : 0,
    { horizontalSuspend: !impactHappened },
  );

  if (impactHappened) {
    drawSpiderwebCracks(ctx, targetX, groundY + 2, 110 * easeOutCubic(Math.min(1, afterT * 1.6)), '#E11D48', '#FDA4AF', 0.95);
    // Rising glowing embers
    for (let i = 0; i < 20; i++) {
      const ex = targetX + (pseudoRand(i * 4.3) - 0.5) * 170;
      const ey = groundY - afterT * (90 + pseudoRand(i * 8.1) * 140);
      ctx.fillStyle = i % 2 === 0 ? '#FB7185' : '#FBBF24';
      ctx.globalAlpha = Math.max(0, 1 - afterT);
      ctx.beginPath();
      ctx.arc(ex, ey, 2.2 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const impactFlash = smoothPulse(t, 0.34, 0.38, 0.48);
  if (impactFlash > 0.02) {
    ctx.fillStyle = `rgba(255, 255, 255, ${impactFlash * 0.9})`;
    ctx.fillRect(-30, -30, w + 60, h + 60);
  }
  ctx.restore();
}

/**
 * 4. ORBITAL LASER · Satellite Purge
 * Setup: flicks small cylindrical beacon skidding across floor under opponent & unfolding with 3 mechanical clicks.
 * Lock-On: vertical cylinder of translucent cyan laser grids & spinning targeting rings projects upward with closing chevrons.
 * Climax: winner shields eyes as sky darkens; massive screen-filling cyan-white vertical ion pillar slams down,
 * melting ground into molten rings & disintegrating opponent into rising light particles.
 */
function renderOrbitalLaserFinisher(rc: Pack2RenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const t = camera.shotProgress;

  const startX = attackerSide === 'left' ? w * 0.24 : w * 0.76;
  const targetX = attackerSide === 'left' ? w * 0.76 : w * 0.24;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, camera.shot === 'climax_wide' ? '#020617' : '#081426');
  bg.addColorStop(1, '#030712');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#0B1320';
  ctx.fillRect(0, groundY, w, h - groundY);
  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(w, groundY);
  ctx.stroke();

  if (camera.shot === 'attacker_ots') {
    // Flicks beacon across floor skidding to stop under opponent & unfolding with 3 pulses
    drawPack2Stickman(ctx, startX, groundY, dir, '#F8FAFC', 1.18, 0.08, 0.2, 0, {
      outlineColor: '#22D3EE',
    });
    drawPack2Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#CBD5E1', 1.15, 0, 0.6, 0);

    const skidT = easeOutCubic(clamp01(t / 0.55));
    const bx = lerp(startX + dir * 24, targetX, skidT);
    // Cylindrical beacon + unfolding fins
    const unfold = clamp01((t - 0.55) / 0.42);
    ctx.save();
    ctx.translate(bx, groundY - 4);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(-5, -6, 10, 8);
    ctx.fillStyle = '#22D3EE';
    ctx.fillRect(-3, -8, 6, 3);
    if (unfold > 0.05) {
      ctx.strokeStyle = '#67E8F9';
      ctx.lineWidth = 2;
      const fin = unfold * 12;
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.lineTo(-5 - fin, -4 * unfold);
      ctx.moveTo(5, 0);
      ctx.lineTo(5 + fin, -4 * unfold);
      ctx.stroke();
    }
    ctx.restore();

    // 3 sharp mechanical pulse clicks
    for (let c = 0; c < 3; c++) {
      const clickT = smoothPulse(t, 0.55 + c * 0.13, 0.59 + c * 0.13, 0.68 + c * 0.13);
      if (clickT > 0.02) {
        ctx.strokeStyle = `rgba(34, 211, 238, ${clickT})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(bx, groundY - 2, 16 + c * 14, 5 + c * 3, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    return;
  }

  if (camera.shot === 'defender_fpv') {
    // Vertical cylinder of translucent cyan laser grids, spinning targeting rings & closing lock-on chevrons
    const cx = w * 0.5;
    drawPack2Stickman(ctx, cx, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#E2E8F0', 1.32, 0, -0.35, 0, {
      handsUp: true,
      outlineColor: '#22D3EE',
    });

    const cylHalfW = lerp(115, 76, easeOutCubic(t));
    const gridGrad = ctx.createLinearGradient(cx - cylHalfW, 0, cx + cylHalfW, 0);
    gridGrad.addColorStop(0, 'rgba(34, 211, 238, 0.35)');
    gridGrad.addColorStop(0.5, 'rgba(6, 182, 212, 0.08)');
    gridGrad.addColorStop(1, 'rgba(34, 211, 238, 0.35)');
    ctx.fillStyle = gridGrad;
    ctx.fillRect(cx - cylHalfW, 0, cylHalfW * 2, groundY);

    ctx.strokeStyle = 'rgba(103, 232, 249, 0.65)';
    ctx.lineWidth = 1.6;
    for (let x = -3; x <= 3; x++) {
      const lx = cx + (x / 3) * cylHalfW;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, groundY);
      ctx.stroke();
    }
    // Spinning targeting rings
    for (let r = 0; r < 3; r++) {
      const ry = groundY - 40 - r * 72;
      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(cx, ry, cylHalfW * 1.06, 14, 0, t * 8 + r, t * 8 + r + Math.PI * 1.35);
      ctx.stroke();
    }
    // Closing lock-on chevrons
    const chevDist = lerp(165, 86, easeOutCubic(t));
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    for (const side of [-1, 1]) {
      const chx = cx + side * chevDist;
      const chy = groundY - 75;
      ctx.beginPath();
      ctx.moveTo(chx + side * 14, chy - 18);
      ctx.lineTo(chx, chy);
      ctx.lineTo(chx + side * 14, chy + 18);
      ctx.stroke();
    }
    return;
  }

  // CLIMAX_WIDE: Winner shields eyes; massive cyan-white ion pillar slams down melting ground & disintegrating opponent
  const beamT = easeOutCubic(clamp01((t - 0.14) / 0.25));
  const disintT = clamp01((t - 0.28) / 0.62);
  const shake = t > 0.18 && t < 0.78 ? Math.pow(1 - (t - 0.18) / 0.6, 1.4) * 11 : 0;

  ctx.save();
  ctx.translate(shake ? Math.sin(t * 250) * shake : 0, shake ? Math.cos(t * 290) * shake * 0.6 : 0);

  // Winner shielding eyes
  drawPack2Stickman(ctx, startX, groundY, dir, '#F8FAFC', 1.18, -0.06, -1.35, 0, {
    offArmAngle: 1.05,
    outlineColor: '#22D3EE',
  });

  // Disintegrating opponent into ascending cyan-white light particles
  if (disintT < 0.72) {
    drawPack2Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#FFFFFF', 1.18, 0, -0.8, 0, {
      handsUp: true,
      alpha: Math.max(0, 1 - disintT * 1.4),
    });
  }
  if (disintT > 0.04) {
    for (let i = 0; i < 34; i++) {
      const px = targetX + (pseudoRand(i * 5.9) - 0.5) * 90;
      const py = groundY - 12 - pseudoRand(i * 9.1) * 75 - disintT * (95 + pseudoRand(i * 3.7) * 140);
      ctx.fillStyle = i % 2 === 0 ? '#ECFEFF' : '#22D3EE';
      ctx.globalAlpha = Math.max(0, 1 - disintT * 1.05);
      ctx.beginPath();
      ctx.arc(px, py, 2 + (i % 3) * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Massive cyan-white ion pillar from top of screen + persistent molten scorched rings
  if (t >= 0.14) {
    const beamFade = t > 0.72 ? Math.max(0.16, 1 - ((t - 0.72) / 0.28) * 0.84) : 1;
    const ringFade = t > 0.78 ? Math.max(0.45, 1 - ((t - 0.78) / 0.22) * 0.55) : 1;
    const beamBottom = lerp(0, groundY + 4, beamT);
    const halfW = (62 + Math.sin(t * 45) * 6) * Math.max(0.28, beamFade);
    const bGrad = ctx.createLinearGradient(targetX - halfW, 0, targetX + halfW, 0);
    bGrad.addColorStop(0, 'rgba(34, 211, 238, 0)');
    bGrad.addColorStop(0.25, `rgba(34, 211, 238, ${0.85 * beamFade})`);
    bGrad.addColorStop(0.5, `rgba(255, 255, 255, ${0.98 * beamFade})`);
    bGrad.addColorStop(0.75, `rgba(34, 211, 238, ${0.85 * beamFade})`);
    bGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = bGrad;
    ctx.fillRect(targetX - halfW, 0, halfW * 2, beamBottom);

    // Molten glowing ground rings
    for (let k = 1; k <= 3; k++) {
      ctx.strokeStyle = k === 1 ? '#FFFFFF' : '#22D3EE';
      ctx.globalAlpha = ringFade * (0.9 - k * 0.2);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(targetX, groundY + 2, 34 * k + Math.sin(t * 20) * 5, 8 * k, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawSpectralScythe(
  ctx: CanvasRenderingContext2D,
  handX: number,
  handY: number,
  angle: number,
  scale = 1,
) {
  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  // Long staff shaft (twice stickman height)
  ctx.strokeStyle = '#10B981';
  ctx.shadowColor = '#10B981';
  ctx.shadowBlur = 12;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(0, 62);
  ctx.lineTo(0, -112);
  ctx.stroke();
  // Massive curved emerald crescent blade
  ctx.fillStyle = '#ECFDF5';
  ctx.strokeStyle = '#34D399';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, -110);
  ctx.quadraticCurveTo(56, -118, 72, -62);
  ctx.quadraticCurveTo(42, -92, 0, -92);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * 5. SOUL REAPER · Astral Severance
 * Setup: grips condensing emerald smoke solidifying into towering curved scythe twice height in reverse grip behind back.
 * Dash: background fades pitch black; only glowing white eyes & razor-thin emerald crescent trail flash past opponent into crouched back-turned pose.
 * Climax: twirls scythe once & slams staff butt onto ground; on slam frame, diagonal green slash splits opponent's upper/lower silhouettes before dissolving into mist.
 */
function renderSoulReaperFinisher(rc: Pack2RenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const t = camera.shotProgress;

  const startX = attackerSide === 'left' ? w * 0.25 : w * 0.75;
  const targetX = attackerSide === 'left' ? w * 0.72 : w * 0.28;

  if (camera.shot === 'attacker_ots') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#02120E');
    bg.addColorStop(1, '#010705');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(w, groundY);
    ctx.stroke();

    const ax = w * 0.45;
    drawPack2Stickman(ctx, ax, groundY, dir, '#F8FAFC', 1.28, 0.16, 2.35, 0, {
      offArmAngle: 1.9,
      outlineColor: '#10B981',
    });

    // Swirling emerald mist solidifying into scythe
    const formT = easeOutCubic(t);
    ctx.save();
    for (let i = 0; i < 16; i++) {
      const ang = i * 0.7 + t * 8;
      const rad = (1 - formT) * 75 + 14;
      ctx.fillStyle = i % 2 === 0 ? '#10B981' : '#065F46';
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(ax - dir * 24 + Math.cos(ang) * rad, groundY - 58 + Math.sin(ang) * rad * 0.5, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = formT;
    drawSpectralScythe(ctx, ax - dir * 18, groundY - 58, -dir * 0.95, 1.05 * formT);
    ctx.restore();
    return;
  }

  if (camera.shot === 'low_angle_track') {
    // Pitch black fade; glowing white eyes & razor-thin emerald crescent trail flashing past opponent!
    ctx.fillStyle = '#020203';
    ctx.fillRect(0, 0, w, h);

    // Subtle opponent outline waiting before cut
    drawPack2Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#475569', 1.15, 0, 0.4, 0, {
      alpha: 0.45,
    });

    const dashT = easeOutCubic(clamp01(t / 0.65));
    const endX = targetX + dir * 115;
    const dashX = lerp(startX, endX, dashT);

    // Razor-thin emerald crescent trail slicing straight across screen
    ctx.save();
    ctx.strokeStyle = '#34D399';
    ctx.shadowColor = '#10B981';
    ctx.shadowBlur = 16;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(startX, groundY - 46);
    ctx.quadraticCurveTo((startX + dashX) * 0.5, groundY - 82, dashX, groundY - 44);
    ctx.stroke();
    ctx.restore();

    if (t < 0.65) {
      // Glowing white eyes streaking through darkness
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(dashX + dir * 6, groundY - 64, 7, 2.2, -dir * 0.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Crouched back-turned pose past opponent!
      drawPack2Stickman(ctx, endX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#F8FAFC', 1.15, 0.2, 2.1, 0, {
        crouch: 0.55,
        outlineColor: '#10B981',
      });
      drawSpectralScythe(ctx, endX + dir * 12, groundY - 42, dir * 0.9, 0.92);
    }
    return;
  }

  // CLIMAX_WIDE: Twirls scythe & slams staff butt on ground -> diagonal emerald slash splits opponent silhouettes -> dissolves into mist!
  const winnerX = attackerSide === 'left' ? w * 0.82 : w * 0.18;
  const slamT = clamp01(t / 0.44);
  const slammed = t >= 0.44;
  const splitT = clamp01((t - 0.44) / 0.56);

  ctx.fillStyle = '#030806';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(w, groundY);
  ctx.stroke();

  // Winner twirling scythe then slamming staff butt onto floor
  drawPack2Stickman(ctx, winnerX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#F8FAFC', 1.18, 0.05, -0.15, 0, {
    outlineColor: '#10B981',
  });
  const scytheAng = slammed ? 0 : lerp(-Math.PI * 2, 0, easeOutCubic(slamT));
  const scytheY = slammed ? groundY - 62 : lerp(groundY - 84, groundY - 62, slamT);
  drawSpectralScythe(ctx, winnerX - dir * 18, scytheY, scytheAng, 1.0);

  if (slammed) {
    // Staff ground shock ring
    const ring = smoothPulse(t, 0.44, 0.5, 0.72);
    if (ring > 0.02) {
      ctx.strokeStyle = `rgba(52, 211, 153, ${ring})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(winnerX - dir * 18, groundY, 22 + (1 - ring) * 65, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Opponent spirit silhouette splitting diagonally in two on exact slam frame!
  const oppX = attackerSide === 'left' ? w * 0.34 : w * 0.66;
  const shift = easeOutCubic(splitT) * 34;
  const alpha = slammed ? Math.max(0, 1 - splitT * 1.15) : 1;

  if (!slammed) {
    drawPack2Stickman(ctx, oppX, groundY, dir, '#E2E8F0', 1.2, 0, 0.4, 0);
  } else {
    // Lower half clipped below diagonal slash
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(oppX - 90, groundY + 10);
    ctx.lineTo(oppX + 90, groundY + 10);
    ctx.lineTo(oppX + 90, groundY - 32);
    ctx.lineTo(oppX - 90, groundY - 68);
    ctx.closePath();
    ctx.clip();
    drawPack2Stickman(ctx, oppX - dir * shift * 0.4, groundY, dir, '#6EE7B7', 1.2, 0, 0.4, 0);
    ctx.restore();

    // Upper half clipped above diagonal slash & drifting apart
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(oppX - 90, groundY - 68);
    ctx.lineTo(oppX + 90, groundY - 32);
    ctx.lineTo(oppX + 90, groundY - 160);
    ctx.lineTo(oppX - 90, groundY - 160);
    ctx.closePath();
    ctx.clip();
    drawPack2Stickman(ctx, oppX + dir * shift, groundY - shift * 0.45, dir, '#ECFDF5', 1.2, 0.14, -0.5, 0);
    ctx.restore();

    // Glowing diagonal emerald slash line
    ctx.save();
    ctx.strokeStyle = '#6EE7B7';
    ctx.shadowColor = '#10B981';
    ctx.shadowBlur = 18;
    ctx.lineWidth = Math.max(2, 6 * (1 - splitT * 0.65));
    ctx.globalAlpha = Math.max(0.28, 1 - splitT * 0.72);
    ctx.beginPath();
    ctx.moveTo(oppX - 75, groundY - 66);
    ctx.lineTo(oppX + 75, groundY - 34);
    ctx.stroke();
    ctx.restore();

    // Dissolving emerald spirit mist motes
    for (let i = 0; i < 26; i++) {
      const mx = oppX + (pseudoRand(i * 4.7) - 0.5) * 90 + dir * splitT * 60;
      const my = groundY - 18 - pseudoRand(i * 9.3) * 76 - splitT * 65;
      ctx.fillStyle = i % 2 === 0 ? '#34D399' : '#A7F3D0';
      ctx.globalAlpha = Math.max(0.18, (1 - splitT * 0.8) * 0.8);
      ctx.beginPath();
      ctx.arc(mx, my, 2.6 + (i % 3) * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

/**
 * 6. MAGMA ERUPTION · Tectonic Rupture
 * Setup: raises leg high above head leaning back, brings heel crashing down onto arena floor.
 * Rupture: glowing orange-red cracks spiderweb rapidly directly beneath opponent, floor slabs tilting & rumbling.
 * Climax: towering yellow-orange lava column blasts opponent skyward; at peak hardens into jagged black-and-red obsidian spikes shattering into embers.
 */
function renderMagmaEruptionFinisher(rc: Pack2RenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const t = camera.shotProgress;

  const startX = attackerSide === 'left' ? w * 0.24 : w * 0.76;
  const targetX = attackerSide === 'left' ? w * 0.74 : w * 0.26;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#1A0805');
  bg.addColorStop(0.65, '#311007');
  bg.addColorStop(1, '#090302');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  if (camera.shot === 'attacker_ots') {
    ctx.fillStyle = '#190B07';
    ctx.fillRect(0, groundY, w, h - groundY);
    ctx.strokeStyle = '#EA580C';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(w, groundY);
    ctx.stroke();

    const ax = w * 0.44;
    const raisePhase = t < 0.56 ? easeOutCubic(t / 0.56) : 1 - easeInOutCubic((t - 0.56) / 0.24);
    const kick = clamp01(raisePhase);
    drawPack2Stickman(ctx, ax, groundY, dir, '#F8FAFC', 1.28, -0.28 * kick, -0.6, 0, {
      highKick: kick,
      outlineColor: '#F97316',
    });

    if (t >= 0.76) {
      const stompT = (t - 0.76) / 0.24;
      drawSpiderwebCracks(ctx, ax + dir * 18, groundY + 2, 30 + stompT * 85, '#EA580C', '#FEF08A', 1);
    }
    return;
  }

  if (camera.shot === 'low_angle_track') {
    const rumble = Math.sin(t * 95) * 4;
    ctx.save();
    ctx.translate(0, rumble);
    ctx.fillStyle = '#190B07';
    ctx.fillRect(0, groundY, w, h - groundY + 12);

    // Tilted tectonic stone slabs beneath opponent
    for (let s = -2; s <= 2; s++) {
      const sx = targetX + s * 42;
      ctx.save();
      ctx.translate(sx, groundY);
      ctx.rotate(s * 0.1 * easeOutCubic(t));
      ctx.fillStyle = '#292524';
      ctx.strokeStyle = '#F97316';
      ctx.lineWidth = 2;
      ctx.fillRect(-19, -8, 38, 16);
      ctx.strokeRect(-19, -8, 38, 16);
      ctx.restore();
    }

    // Glowing orange-red cracks racing across floor
    const crackProg = easeOutCubic(t);
    ctx.strokeStyle = '#FEF08A';
    ctx.shadowColor = '#EA580C';
    ctx.shadowBlur = 12;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(startX, groundY + 3);
    const endCrackX = lerp(startX, targetX, crackProg);
    for (let k = 1; k <= 7; k++) {
      const cx = lerp(startX, endCrackX, k / 7);
      const cy = groundY + 3 + (k % 2 === 0 ? -5 : 6);
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();

    drawPack2Stickman(ctx, targetX, groundY - 4, (dir === 1 ? -1 : 1) as 1 | -1, '#E2E8F0', 1.18, 0.12, 0.5, 0, {
      crouch: 0.25,
    });
    ctx.restore();
    return;
  }

  // CLIMAX_WIDE: Towering yellow-orange lava geyser blasts opponent skyward -> cools into jagged obsidian spikes shattering into embers!
  const geyserT = easeOutCubic(clamp01(t / 0.48));
  const coolT = clamp01((t - 0.48) / 0.3);
  const shatterT = clamp01((t - 0.72) / 0.28);
  const shake = t < 0.65 ? (1 - t / 0.65) * 11 : 0;

  ctx.save();
  ctx.translate(shake ? Math.sin(t * 220) * shake : 0, shake ? Math.cos(t * 270) * shake * 0.6 : 0);
  ctx.fillStyle = '#190B07';
  ctx.fillRect(-30, groundY, w + 60, h - groundY + 30);
  ctx.strokeStyle = '#EA580C';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-30, groundY);
  ctx.lineTo(w + 30, groundY);
  ctx.stroke();

  drawPack2Stickman(ctx, startX, groundY, dir, '#F8FAFC', 1.16, -0.05, 0.35, 0, {
    outlineColor: '#EA580C',
  });

  // Opponent blasted skyward atop magma column then falling onto jagged obsidian ruin
  const oppY = groundY - geyserT * 155 + shatterT * 125;
  drawPack2Stickman(ctx, targetX, oppY, (dir === 1 ? -1 : 1) as 1 | -1, '#F8FAFC', 1.14, 0, -0.9, geyserT * 1.1, {
    handsUp: true,
    alpha: Math.max(0.45, 1 - shatterT * 0.45),
  });

  // Lava column -> hardening into jagged black-and-red obsidian spikes (retains smoldering obsidian ruin at end)
  const colH = geyserT * 205;
  const colW = 86;
  ctx.save();
  ctx.globalAlpha = Math.max(0.45, 1 - shatterT * 0.55);
  if (coolT < 0.5) {
    const lGrad = ctx.createLinearGradient(targetX - colW * 0.5, 0, targetX + colW * 0.5, 0);
    lGrad.addColorStop(0, 'rgba(234, 88, 12, 0.7)');
    lGrad.addColorStop(0.5, '#FEF08A');
    lGrad.addColorStop(1, 'rgba(234, 88, 12, 0.7)');
    ctx.fillStyle = lGrad;
    ctx.fillRect(targetX - colW * 0.42, groundY - colH, colW * 0.84, colH);
  }
  // Jagged Obsidian Spikes crystallizing from lava!
  const spikes = 5;
  for (let i = 0; i < spikes; i++) {
    const sx = targetX + (i - 2) * 20;
    const sh = colH * (0.55 + (i % 2) * 0.3) * (1 - shatterT * 0.45);
    ctx.fillStyle = coolT > 0.3 ? '#18181B' : '#EA580C';
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx - 16, groundY);
    ctx.lineTo(sx + (i - 2) * 5, groundY - sh);
    ctx.lineTo(sx + 16, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Shattering obsidian shards & glowing embers
  for (let i = 0; i < 24; i++) {
    const spread = (t > 0.48 ? t - 0.48 : 0) * 240;
    const ang = -Math.PI * 0.1 - pseudoRand(i * 7.1) * Math.PI * 0.8;
    const px = targetX + Math.cos(ang) * spread;
    const py = groundY - 90 + Math.sin(ang) * spread + spread * 0.2;
    ctx.fillStyle = i % 3 === 0 ? '#18181B' : i % 3 === 1 ? '#F97316' : '#FEF08A';
    ctx.globalAlpha = Math.max(0.2, 1 - shatterT * 0.8);
    ctx.beginPath();
    ctx.arc(px, py, i % 3 === 0 ? 4 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/**
 * 7. GRAVITY CRUSH · Singularity Drop
 * Setup: stands upright with one arm raised overhead, fingers spread; deep violet concentric aura rings pulse from palm.
 * Lift: rocks, dust motes & helpless opponent float weightlessly upward as purple static crackles around them.
 * Climax: violently snaps palm into tight fist pulling arm down; heavy vertical purple pressure lines slam entire screen,
 * flattening opponent into crater with booming shockwave dome.
 */
function renderGravityCrushFinisher(rc: Pack2RenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const t = camera.shotProgress;

  const startX = attackerSide === 'left' ? w * 0.24 : w * 0.76;
  const targetX = attackerSide === 'left' ? w * 0.74 : w * 0.26;

  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.45, w * 0.8);
  bg.addColorStop(0, '#2E1065');
  bg.addColorStop(0.55, '#13072A');
  bg.addColorStop(1, '#04010A');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#0F071E';
  ctx.fillRect(0, groundY, w, h - groundY);
  ctx.strokeStyle = '#9333EA';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(w, groundY);
  ctx.stroke();

  if (camera.shot === 'attacker_ots') {
    const ax = w * 0.46;
    drawPack2Stickman(ctx, ax, groundY, dir, '#F8FAFC', 1.24, 0.08, -1.25, 0, {
      offArmAngle: 1.1,
      outlineColor: '#9333EA',
    });
    const palmX = ax + dir * 20;
    const palmY = groundY - 124;
    // Spread fingers clearly above & forward of head + pulsing deep violet aura rings
    for (let f = -2; f <= 2; f++) {
      ctx.strokeStyle = '#F5D0FE';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(palmX, palmY);
      ctx.lineTo(palmX + f * 4.5, palmY - 11);
      ctx.stroke();
    }
    for (let r = 0; r < 4; r++) {
      const ringT = (t * 2.2 + r * 0.25) % 1;
      ctx.strokeStyle = `rgba(192, 132, 252, ${1 - ringT})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(palmX, palmY - 4, 14 + ringT * 85, 0, Math.PI * 2);
      ctx.stroke();
    }
    return;
  }

  if (camera.shot === 'midair_merge') {
    // Reversed gravity lifts rocks, dust motes & helpless opponent slowly upward
    drawPack2Stickman(ctx, startX, groundY, dir, '#F8FAFC', 1.15, 0, -1.5, 0, {
      outlineColor: '#9333EA',
    });

    const liftT = easeInOutCubic(t);
    const oppY = lerp(groundY, groundY - 122, liftT);
    drawPack2Stickman(
      ctx,
      targetX,
      oppY,
      (dir === 1 ? -1 : 1) as 1 | -1,
      '#E2E8F0',
      1.18,
      Math.sin(t * 7) * 0.16,
      0.8,
      0,
      { offArmAngle: 1.2, outlineColor: '#A855F7' },
    );

    // Floating rocks & dust motes
    for (let i = 0; i < 16; i++) {
      const rx = targetX + (pseudoRand(i * 6.3) - 0.5) * 185;
      const ry = groundY - 18 - liftT * (50 + pseudoRand(i * 9.7) * 145);
      const sz = 4 + (i % 4) * 3;
      ctx.fillStyle = i % 2 === 0 ? '#312E81' : '#C084FC';
      ctx.fillRect(rx, ry, sz, sz * 0.75);
    }
    // Purple static crackling around floating opponent
    drawJaggedLightning(
      ctx,
      targetX - 42,
      oppY - 58,
      targetX + 42,
      oppY - 24,
      5,
      12,
      t * 40,
      '#FAF5FF',
      '#9333EA',
      2.2,
    );
    return;
  }

  // CLIMAX_WIDE: Clenches fist & pulls arm down -> vertical purple G-force lines slam screen -> flattens into crater + shockwave dome!
  const dropT = easeOutCubic(clamp01(t / 0.34));
  const slammed = t >= 0.34;
  const afterT = clamp01((t - 0.34) / 0.66);
  const shake = slammed && afterT < 0.6 ? Math.pow(1 - afterT / 0.6, 1.5) * 14 : 0;

  ctx.save();
  ctx.translate(shake ? Math.sin(t * 240) * shake : 0, shake ? Math.cos(t * 280) * shake * 0.7 : 0);

  // Winner snaps fist down to side
  drawPack2Stickman(ctx, startX, groundY, dir, '#F8FAFC', 1.18, 0.14, slammed ? 1.38 : -1.45, 0, {
    outlineColor: '#9333EA',
  });

  // Heavy vertical purple G-force pressure lines across entire screen!
  if (t >= 0.1 && t < 0.72) {
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.68)';
    ctx.lineWidth = 2.8;
    for (let i = 0; i < 20; i++) {
      const px = (i / 19) * w;
      const py = ((t * 950 + pseudoRand(i * 5.3) * h) % groundY);
      ctx.beginPath();
      ctx.moveTo(px, Math.max(0, py - 65));
      ctx.lineTo(px, py);
      ctx.stroke();
    }
  }

  // Opponent slammed flat into crater
  const oppY = slammed ? groundY + 8 : lerp(groundY - 125, groundY, dropT);
  drawPack2Stickman(ctx, targetX, oppY, (dir === 1 ? -1 : 1) as 1 | -1, '#E2E8F0', 1.15, 0, 0.4, slammed ? 1 : 0);

  if (slammed) {
    drawSpiderwebCracks(ctx, targetX, groundY + 2, 118 * easeOutCubic(Math.min(1, afterT * 1.5)), '#9333EA', '#E9D5FF', 0.95);
    // Booming low-frequency purple shockwave dome
    const domeR = 24 + easeOutCubic(afterT) * 190;
    const domeGrad = ctx.createRadialGradient(targetX, groundY, domeR * 0.25, targetX, groundY, domeR);
    domeGrad.addColorStop(0, 'rgba(147, 51, 234, 0)');
    domeGrad.addColorStop(0.75, `rgba(168, 85, 247, ${Math.max(0, 0.65 - afterT * 0.65)})`);
    domeGrad.addColorStop(1, 'rgba(147, 51, 234, 0)');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(targetX, groundY, domeR, Math.PI, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSpectralMinigun(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  spinPhase: number,
  muzzleFlash: boolean,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // Gold spectral body
  ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
  ctx.strokeStyle = '#FBBF24';
  ctx.shadowColor = '#F59E0B';
  ctx.shadowBlur = 10;
  ctx.lineWidth = 2;
  ctx.fillRect(-16, -7, 22, 14);
  ctx.strokeRect(-16, -7, 22, 14);
  // Rotary barrels with spin blur ring
  for (let b = -1; b <= 1; b++) {
    const by = Math.sin(spinPhase + b * 2.1) * 4.5;
    ctx.beginPath();
    ctx.moveTo(6, by);
    ctx.lineTo(30, by);
    ctx.stroke();
  }
  ctx.strokeStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.ellipse(27, 0, 2.5, 6.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  if (muzzleFlash) {
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.moveTo(31, 0);
    ctx.lineTo(48, -9);
    ctx.lineTo(41, 0);
    ctx.lineTo(52, 0);
    ctx.lineTo(41, 4);
    ctx.lineTo(48, 9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * 8. GATLING BARRAGE · Lead Storm
 * Setup: crosses arms over chest leaning back slightly as six golden spectral miniguns materialize in semi-circle behind shoulders.
 * Barrage: barrels spin up with motion-blur rings & orange muzzle flashes; yellow tracer streaks & brass shell casings hit-stun opponent.
 * Climax: all six cannons converge barrels to fire one synchronized oversized explosive shell -> inverted black-and-orange explosion & smoke clouds.
 */
function renderGatlingBarrageFinisher(rc: Pack2RenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const t = camera.shotProgress;

  const startX = attackerSide === 'left' ? w * 0.24 : w * 0.76;
  const targetX = attackerSide === 'left' ? w * 0.76 : w * 0.24;

  const invertBlast = camera.shot === 'climax_wide' && t >= 0.36 && t <= 0.54;

  if (invertBlast) {
    ctx.fillStyle = '#FB923C';
    ctx.fillRect(0, 0, w, h);
  } else {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#140F08');
    bg.addColorStop(1, '#09090B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.fillStyle = invertBlast ? '#09090B' : '#181410';
  ctx.fillRect(0, groundY, w, h - groundY);
  ctx.strokeStyle = invertBlast ? '#09090B' : '#F59E0B';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(w, groundY);
  ctx.stroke();

  const haloOffsets = [
    { x: -dir * 56, y: -96 },
    { x: -dir * 34, y: -124 },
    { x: dir * 6, y: -134 },
    { x: -dir * 62, y: -62 },
    { x: -dir * 42, y: -32 },
    { x: dir * 26, y: -102 },
  ];

  if (camera.shot === 'attacker_ots') {
    const ax = w * 0.45;
    const matT = easeOutCubic(t);
    drawPack2Stickman(ctx, ax, groundY, dir, '#F8FAFC', 1.24, -0.1, 0, 0, {
      crossedArms: true,
      outlineColor: '#F59E0B',
    });
    ctx.save();
    ctx.globalAlpha = matT;
    haloOffsets.forEach((off, idx) => {
      drawSpectralMinigun(
        ctx,
        ax + off.x * 1.15,
        groundY + off.y * 1.05,
        dir === 1 ? 0 : Math.PI,
        t * 16 + idx,
        false,
      );
    });
    ctx.restore();
    return;
  }

  if (camera.shot === 'low_angle_track') {
    // Barrage: rapid orange muzzle flashes, yellow tracer streaks, brass casings & hit-stunned opponent!
    drawPack2Stickman(ctx, startX, groundY, dir, '#F8FAFC', 1.14, -0.08, 0, 0, {
      crossedArms: true,
      outlineColor: '#F59E0B',
    });
    haloOffsets.forEach((off, idx) => {
      const flash = Math.floor(t * 28 + idx) % 2 === 0;
      drawSpectralMinigun(
        ctx,
        startX + off.x,
        groundY + off.y,
        dir === 1 ? 0.04 : Math.PI - 0.04,
        t * 48 + idx,
        flash,
      );
    });

    // Hit-stun jerks on opponent
    const jerk = Math.sin(t * 68) * 6;
    drawPack2Stickman(
      ctx,
      targetX + dir * (t * 26 + jerk),
      groundY,
      (dir === 1 ? -1 : 1) as 1 | -1,
      '#E2E8F0',
      1.15,
      -0.25,
      0.3,
      0.15,
    );

    // Bright yellow tracer streaks & brass shell casings
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 24; i++) {
      const progress = (t * 3.5 + pseudoRand(i * 4.3)) % 1;
      const sx = lerp(startX + dir * 28, targetX + dir * 18, progress);
      const sy = groundY - 95 + (pseudoRand(i * 9.1) - 0.5) * 62 + progress * 40;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - dir * 26, sy - 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#FBBF24';
    for (let c = 0; c < 14; c++) {
      const cx = startX - dir * (20 + ((t * 140 + c * 17) % 70));
      const cy = groundY - 45 + ((t * 260 + c * 31) % 45);
      ctx.fillRect(cx, cy, 4, 2);
    }
    return;
  }

  // CLIMAX_WIDE: All 6 converge barrels on one synchronized explosive shell -> inverted black-orange explosion + heavy smoke!
  const fireT = clamp01((t - 0.14) / 0.24);
  const exploded = t >= 0.36;
  const smokeT = clamp01((t - 0.36) / 0.64);

  drawPack2Stickman(
    ctx,
    startX,
    groundY,
    dir,
    invertBlast ? '#09090B' : '#F8FAFC',
    1.16,
    -0.08,
    0,
    0,
    { crossedArms: true, outlineColor: invertBlast ? '#09090B' : '#F59E0B' },
  );

  haloOffsets.forEach((off, idx) => {
    const gx = startX + off.x;
    const gy = groundY + off.y;
    const aim = Math.atan2(groundY - 46 - gy, targetX - gx);
    drawSpectralMinigun(ctx, gx, gy, aim, t * 40 + idx, t > 0.12 && t < 0.22);
  });

  if (t >= 0.14 && !exploded) {
    // Synchronized oversized explosive shell streaking to target
    const sx = lerp(startX + dir * 34, targetX, easeInOutCubic(fireT));
    const sy = lerp(groundY - 82, groundY - 40, fireT);
    ctx.fillStyle = '#FEF08A';
    ctx.shadowColor = '#F97316';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 14, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  if (!exploded) {
    drawPack2Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#E2E8F0', 1.16, -0.2, 0.2, 0);
  } else {
    // Opponent blasted & heavy black-and-orange smoke clouds
    drawPack2Stickman(
      ctx,
      targetX + dir * smokeT * 110,
      groundY - Math.sin(smokeT * Math.PI) * 58,
      (dir === 1 ? -1 : 1) as 1 | -1,
      invertBlast ? '#09090B' : '#94A3B8',
      1.1,
      0,
      0,
      1.2,
      { alpha: Math.max(0, 1 - smokeT * 0.9) },
    );

    const rad = 36 + easeOutCubic(smokeT) * 185;
    for (let k = 0; k < 7; k++) {
      const cx = targetX + Math.cos(k * 0.9) * rad * 0.48;
      const cy = groundY - 30 - smokeT * (60 + k * 14);
      const r = rad * (0.34 + (k % 3) * 0.12);
      const g = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
      g.addColorStop(0, invertBlast ? '#09090B' : '#FB923C');
      g.addColorStop(0.55, invertBlast ? '#18181B' : '#57534E');
      g.addColorStop(1, 'rgba(24, 24, 27, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function renderPack2SignatureFinisher(rc: Pack2RenderContext): void {
  switch (rc.koId) {
    case 'frag_out':
      renderFragOutFinisher(rc);
      break;
    case 'black_flash':
      renderBlackFlashFinisher(rc);
      break;
    case 'crimson_chain':
      renderCrimsonChainFinisher(rc);
      break;
    case 'orbital_laser':
      renderOrbitalLaserFinisher(rc);
      break;
    case 'soul_reaper':
      renderSoulReaperFinisher(rc);
      break;
    case 'magma_eruption':
      renderMagmaEruptionFinisher(rc);
      break;
    case 'gravity_crush':
      renderGravityCrushFinisher(rc);
      break;
    case 'gatling_barrage':
      renderGatlingBarrageFinisher(rc);
      break;
  }
}
