import { FinisherCameraState, FinisherViewerRole } from './cinematicFinishers';
import { FinalKoId } from './profileStats';

export type Pack3FinisherId =
  | 'domain_collapse'
  | 'railgun_coin'
  | 'time_stop'
  | 'dragon_fang'
  | 'mirror_dimension'
  | 'black_hole'
  | 'judgement_cut'
  | 'hellfire_slam';

export interface Pack3RenderContext {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  groundY: number;
  koId: Pack3FinisherId;
  attackerSide: 'left' | 'right';
  viewerRole: FinisherViewerRole;
  camera: FinisherCameraState;
}

export function isPack3SignatureFinisher(koId: FinalKoId): koId is Pack3FinisherId {
  return (
    koId === 'domain_collapse' ||
    koId === 'railgun_coin' ||
    koId === 'time_stop' ||
    koId === 'dragon_fang' ||
    koId === 'mirror_dimension' ||
    koId === 'black_hole' ||
    koId === 'judgement_cut' ||
    koId === 'hellfire_slam'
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

interface StickOpts {
  crouch?: number;
  offArmAngle?: number;
  kneeling?: boolean;
  clutchChest?: boolean;
  handsUp?: boolean;
  handsClasp?: boolean;
  handsCup?: boolean;
  headTiltUp?: boolean;
  walkPhase?: number;
  upsideDown?: boolean;
  alpha?: number;
  outlineColor?: string;
  eyeColor?: string;
  katanaLength?: number;
  katanaSheathed?: boolean;
  katanaDrawInches?: number;
  katanaColor?: string;
  katanaGlow?: string;
}

function drawPack3Stickman(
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
  if (opts?.upsideDown) {
    ctx.rotate(Math.PI);
  } else if (ko > 0) {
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

  let handX = shX + f * 18 * s;
  let handY = shY + 6 * s;

  const renderLimbs = (stroke: string, lw: number) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    if (opts?.kneeling) {
      ctx.moveTo(0, hipY);
      ctx.lineTo(f * 13 * s, -4 * s);
      ctx.lineTo(-f * 8 * s, 0);
      ctx.moveTo(0, hipY);
      ctx.lineTo(-f * 12 * s, -6 * s);
      ctx.lineTo(-f * 22 * s, 0);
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

    ctx.beginPath();
    ctx.moveTo(0, hipY);
    ctx.lineTo(shX, shY);
    ctx.stroke();

    if (opts?.handsClasp) {
      const claspX = shX + f * 12 * s;
      const claspY = shY + 8 * s;
      ctx.beginPath();
      ctx.moveTo(shX, shY + 2 * s);
      ctx.lineTo(shX + f * 10 * s, shY + 13 * s);
      ctx.lineTo(claspX, claspY);
      ctx.moveTo(shX, shY + 2 * s);
      ctx.lineTo(shX - f * 4 * s, shY + 13 * s);
      ctx.lineTo(claspX, claspY);
      ctx.stroke();
      handX = claspX;
      handY = claspY;
    } else if (opts?.handsCup) {
      const cupX = shX + f * 16 * s;
      const cupY = shY + 4 * s;
      ctx.beginPath();
      ctx.moveTo(shX, shY + 2 * s);
      ctx.lineTo(shX + f * 9 * s, shY + 11 * s);
      ctx.lineTo(cupX, cupY - 4 * s);
      ctx.moveTo(shX, shY + 2 * s);
      ctx.lineTo(shX + f * 7 * s, shY + 14 * s);
      ctx.lineTo(cupX, cupY + 5 * s);
      ctx.stroke();
      handX = cupX;
      handY = cupY;
    } else if (opts?.handsUp) {
      ctx.beginPath();
      ctx.moveTo(shX, shY + 2 * s);
      ctx.lineTo(shX + f * 16 * s, shY - 14 * s);
      ctx.lineTo(shX + f * 10 * s, shY - 29 * s);
      ctx.moveTo(shX, shY + 2 * s);
      ctx.lineTo(shX - f * 16 * s, shY - 12 * s);
      ctx.lineTo(shX - f * 10 * s, shY - 27 * s);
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
    } else {
      const offAng = opts?.offArmAngle ?? 0.9;
      const oeX = shX + Math.cos(offAng) * 14 * s * -f;
      const oeY = shY + Math.sin(offAng) * 14 * s;
      const ohX = oeX + Math.cos(offAng - 0.25) * 14 * s * -f;
      const ohY = oeY + Math.sin(offAng - 0.25) * 14 * s;
      const eX = shX + Math.cos(armAngle) * 15 * s * f;
      const eY = shY + Math.sin(armAngle) * 15 * s;
      handX = eX + Math.cos(armAngle + 0.1) * 15 * s * f;
      handY = eY + Math.sin(armAngle + 0.1) * 15 * s;

      ctx.beginPath();
      ctx.moveTo(shX, shY + 2 * s);
      ctx.lineTo(oeX, oeY);
      ctx.lineTo(ohX, ohY);
      ctx.moveTo(shX, shY + 2 * s);
      ctx.lineTo(eX, eY);
      ctx.lineTo(handX, handY);
      ctx.stroke();
    }
  };

  if (opts?.outlineColor) {
    renderLimbs(opts.outlineColor, 7.2 * s);
  }
  renderLimbs(color, 4.4 * s);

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

  if (opts?.eyeColor) {
    ctx.save();
    ctx.fillStyle = opts.eyeColor;
    ctx.shadowColor = opts.eyeColor;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.ellipse(headX + f * 4.5 * s, headY - 1 * s, 3.2 * s, 1.5 * s, -f * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (opts?.katanaLength) {
    const kLen = opts.katanaLength * s;
    const scabbardX = -f * 6 * s;
    const scabbardY = hipY + 3 * s;
    const ang = opts.katanaSheathed ? 0.14 : -0.45;
    const drawOffset = (opts.katanaDrawInches ?? 0) * s;

    ctx.save();
    if (opts.katanaSheathed) {
      // Scabbard at waist
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 4.4 * s;
      ctx.beginPath();
      ctx.moveTo(scabbardX - f * kLen * 0.72, scabbardY + Math.sin(ang) * kLen * 0.72);
      ctx.lineTo(scabbardX + f * kLen * 0.28, scabbardY - Math.sin(ang) * kLen * 0.28);
      ctx.stroke();

      // 1-inch exposed steel glint between scabbard mouth & guard
      if (drawOffset > 0.5) {
        const mx = scabbardX + f * kLen * 0.28;
        const my = scabbardY - Math.sin(ang) * kLen * 0.28;
        ctx.strokeStyle = '#E0F2FE';
        ctx.shadowColor = '#38BDF8';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 2.8 * s;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + f * drawOffset, my - Math.sin(ang) * drawOffset);
        ctx.stroke();
      }
      // Crossguard & hilt
      const gx = scabbardX + f * (kLen * 0.28 + drawOffset);
      const gy = scabbardY - Math.sin(ang) * (kLen * 0.28 + drawOffset);
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.moveTo(gx, gy - 5 * s);
      ctx.lineTo(gx, gy + 5 * s);
      ctx.stroke();
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 3.8 * s;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + f * 15 * s, gy - Math.sin(ang) * 15 * s);
      ctx.stroke();
    } else {
      ctx.strokeStyle = opts.katanaColor ?? '#E0F2FE';
      ctx.shadowColor = opts.katanaGlow ?? '#38BDF8';
      ctx.shadowBlur = 16;
      ctx.lineWidth = 3.4 * s;
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.lineTo(handX + f * kLen * Math.cos(ang), handY + Math.sin(ang) * kLen);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawGroundCracks(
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
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.15;
    const len = radius * (0.65 + (i % 3) * 0.18);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * len * 0.5, cy + Math.sin(a) * len * 0.16);
    ctx.lineTo(cx + Math.cos(a + 0.1) * len, cy + Math.sin(a + 0.1) * len * 0.28);
    ctx.stroke();
  }
  ctx.strokeStyle = coreColor;
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(cx, cy, radius * 0.65, radius * 0.17, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawJaggedLightning(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  segs: number,
  jitter: number,
  seed: number,
  coreColor: string,
  glowColor: string,
  lw = 2.4,
) {
  ctx.save();
  const pts: Array<{ x: number; y: number }> = [{ x: x1, y: y1 }];
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    pts.push({
      x: lerp(x1, x2, t) + (pseudoRand(seed + i * 7.1) - 0.5) * 2 * jitter,
      y: lerp(y1, y2, t) + (pseudoRand(seed + i * 11.9) - 0.5) * 2 * jitter,
    });
  }
  pts.push({ x: x2, y: y2 });

  ctx.strokeStyle = glowColor;
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 12;
  ctx.lineWidth = lw * 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.stroke();

  ctx.strokeStyle = coreColor;
  ctx.shadowBlur = 0;
  ctx.lineWidth = lw;
  ctx.beginPath();
  pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.stroke();
  ctx.restore();
}

/**
 * 1. DOMAIN COLLAPSE · Malevolent Shrine
 * Setup: Tight zoom on winner's hands clasped in two-handed ritual seal, silhouette pitch black w/ glowing crimson eyes.
 * Expansion: Dark-red & black ink dome washes outward turning background into high-contrast red/black manga panel.
 * Climax: Dozens of crisp white & crimson slash arcs from every angle shredding the floor into floating cubes + dust-clearing wave.
 */
function renderDomainCollapseFinisher(rc: Pack3RenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const t = camera.shotProgress;

  if (camera.shot === 'attacker_ots') {
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.45, Math.max(w, h) * 0.75);
    bg.addColorStop(0, '#450A0A');
    bg.addColorStop(0.65, '#1A0406');
    bg.addColorStop(1, '#09090B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Pitch-black silhouette with glowing crimson eyes & clasped ritual hands zoomed in
    const cx = w * 0.5;
    drawPack3Stickman(ctx, cx, h * 1.12, dir, '#050507', 2.45, 0.04, 0, 0, {
      handsClasp: true,
      outlineColor: '#DC2626',
      eyeColor: '#EF4444',
    });

    // Dark crimson ritual aura & seal lines converging on clasped fingers
    const pulse = 0.65 + Math.sin(t * 20) * 0.35;
    ctx.save();
    ctx.strokeStyle = `rgba(239, 68, 68, ${0.75 * pulse})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx + dir * 24, h * 0.57, 28 + t * 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + dir * 24, h * 0.57, 52 - t * 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const startX = attackerSide === 'left' ? w * 0.25 : w * 0.75;
  const targetX = attackerSide === 'left' ? w * 0.72 : w * 0.28;

  if (camera.shot === 'low_angle_track') {
    // High-contrast red-and-black manga panel wash + expanding ink dome
    ctx.fillStyle = '#09090B';
    ctx.fillRect(0, 0, w, h);

    const domeR = easeOutCubic(t) * Math.max(w, h) * 0.95;
    ctx.save();
    const domeGrad = ctx.createRadialGradient(startX, groundY - 40, domeR * 0.1, startX, groundY - 40, Math.max(10, domeR));
    domeGrad.addColorStop(0, '#7F1D1D');
    domeGrad.addColorStop(0.75, '#450A0A');
    domeGrad.addColorStop(1, '#09090B');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(startX, groundY - 40, domeR, 0, Math.PI * 2);
    ctx.fill();

    // Manga ink horizon & shrine silhouette behind winner
    ctx.fillStyle = '#09090B';
    ctx.fillRect(0, groundY, w, h - groundY);
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(w, groundY);
    ctx.stroke();

    // Ink splash streaks along dome rim
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 3;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(startX + Math.cos(a) * domeR * 0.85, groundY - 40 + Math.sin(a) * domeR * 0.85);
      ctx.lineTo(startX + Math.cos(a) * domeR * 1.03, groundY - 40 + Math.sin(a) * domeR * 1.03);
      ctx.stroke();
    }
    ctx.restore();

    drawPack3Stickman(ctx, startX, groundY, dir, '#050507', 1.15, 0, 0, 0, {
      handsClasp: true,
      outlineColor: '#EF4444',
      eyeColor: '#EF4444',
    });
    drawPack3Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#FCA5A5', 1.15, -0.15, 0.25, 0, {
      crouch: 0.25,
      clutchChest: true,
    });
    return;
  }

  // CLIMAX_WIDE: Rapid-fire white & crimson slash arcs shredding floor into floating cubes + final horizontal wave!
  const waveT = clamp01((t - 0.72) / 0.28);
  const slashPhase = clamp01(t / 0.78);
  const sx = t < 0.75 ? Math.sin(t * 210) * 6 : 0;
  const sy = t < 0.75 ? Math.cos(t * 250) * 5 : 0;

  ctx.save();
  ctx.translate(sx, sy);
  ctx.fillStyle = '#2B0608';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, groundY, w, h - groundY);

  // Shredded floor floating black-and-red cubes rising around opponent
  for (let c = 0; c < 14; c++) {
    const cx = targetX + (pseudoRand(c * 5.7) - 0.5) * 190 + waveT * dir * 160;
    const cy = groundY - 12 - easeOutCubic(slashPhase) * (18 + pseudoRand(c * 9.3) * 95);
    const size = 8 + (c % 4) * 4;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(slashPhase * (c % 2 === 0 ? 1.8 : -1.8) + c);
    ctx.fillStyle = '#09090B';
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-size / 2, -size / 2, size, size);
    ctx.strokeRect(-size / 2, -size / 2, size, size);
    ctx.restore();
  }

  // Winner calmly standing holding ritual seal
  drawPack3Stickman(ctx, startX, groundY, dir, '#050507', 1.16, 0, 0, 0, {
    handsClasp: true,
    outlineColor: '#EF4444',
    eyeColor: '#EF4444',
  });

  // Victim shredded & swept away by final wave
  const defX = targetX + dir * easeOutCubic(waveT) * 140;
  drawPack3Stickman(
    ctx,
    defX,
    groundY - Math.sin(slashPhase * Math.PI) * 14,
    (dir === 1 ? -1 : 1) as 1 | -1,
    '#FCA5A5',
    1.15,
    -0.3,
    0.3,
    easeOutCubic(clamp01((t - 0.35) / 0.5)),
    { alpha: Math.max(0.15, 1 - waveT * 0.85) },
  );

  // Rapid crisp white & crimson slash arcs across opponent from every angle
  const visibleSlashes = Math.floor(slashPhase * 26);
  ctx.shadowColor = '#EF4444';
  ctx.shadowBlur = 10;
  for (let i = Math.max(0, visibleSlashes - 11); i <= visibleSlashes; i++) {
    const ang = pseudoRand(i * 17.3) * Math.PI * 2;
    const offX = (pseudoRand(i * 7.7) - 0.5) * 110;
    const offY = (pseudoRand(i * 11.1) - 0.5) * 84;
    const len = 75 + pseudoRand(i * 3.9) * 70;
    const sx1 = targetX + offX - Math.cos(ang) * len;
    const sy1 = groundY - 46 + offY - Math.sin(ang) * len;
    const sx2 = targetX + offX + Math.cos(ang) * len;
    const sy2 = groundY - 46 + offY + Math.sin(ang) * len;
    ctx.strokeStyle = i % 2 === 0 ? '#FFFFFF' : '#EF4444';
    ctx.lineWidth = i % 3 === 0 ? 3.4 : 2;
    ctx.beginPath();
    ctx.moveTo(sx1, sy1);
    ctx.quadraticCurveTo(targetX + offX + 12, groundY - 58 + offY, sx2, sy2);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  // Final horizontal crimson-white wave clearing the dust
  if (waveT > 0) {
    const wx = lerp(startX, w + 80, waveT);
    const waveX = dir === 1 ? wx : w - wx;
    ctx.fillStyle = `rgba(254, 202, 202, ${0.42 * (1 - waveT)})`;
    ctx.fillRect(0, groundY - 120, w, 120);
    ctx.strokeStyle = '#FFFFFF';
    ctx.shadowColor = '#DC2626';
    ctx.shadowBlur = 24;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(waveX, 0);
    ctx.lineTo(waveX, groundY + 12);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 2. RAILGUN COIN · Hyper-Velocity Flick
 * Setup: Sideways balanced stance thumb-flicking spinning copper coin high in air while pistol-aiming other hand.
 * Charge: Concentric orange electricity & blue static spirals down outstretched arm until coin hits apex in line of fire.
 * Climax: Thumb snaps down -> razor-sharp orange-white laser beam blasts through coin w/ sonic cone, camera shake & smoke.
 */
function renderRailgunCoinFinisher(rc: Pack3RenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const t = camera.shotProgress;
  const startX = attackerSide === 'left' ? w * 0.22 : w * 0.78;
  const targetX = attackerSide === 'left' ? w * 0.78 : w * 0.22;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0C1222');
  bg.addColorStop(0.68, '#1A1320');
  bg.addColorStop(1, '#09090B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#141720';
  ctx.fillRect(0, groundY, w, h - groundY);

  if (camera.shot === 'attacker_ots') {
    const coinX = startX + dir * 74;
    const coinY = lerp(groundY - 58, groundY - 135, Math.sin(clamp01(t) * Math.PI * 0.65));
    // Winner sideways finger-gun stance
    drawPack3Stickman(ctx, startX, groundY, dir, '#F8FAFC', 1.35, 0.05, -0.06, 0, {
      crouch: 0.12,
      offArmAngle: 0.7,
      outlineColor: '#F97316',
    });

    // Glowing spinning copper coin rising
    const spinScale = Math.max(0.22, Math.abs(Math.cos(t * 28)));
    ctx.save();
    ctx.translate(coinX, coinY);
    ctx.scale(spinScale, 1);
    ctx.fillStyle = '#FB923C';
    ctx.shadowColor = '#F97316';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (camera.shot === 'defender_fpv') {
    // Charge phase: orange electricity & blue static spiraling outstretched arm into coin apex!
    const barrelX = startX + dir * 56;
    const barrelY = groundY - 76;
    const coinX = startX + dir * 105;
    const coinY = lerp(groundY - 130, barrelY, easeOutCubic(t));

    drawPack3Stickman(ctx, startX, groundY, dir, '#F8FAFC', 1.18, 0.08, -0.04, 0, {
      outlineColor: '#F97316',
    });
    drawPack3Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#CBD5E1', 1.14, -0.1, 0.4, 0);

    // Concentric rings spiraling down arm
    for (let r = 0; r < 5; r++) {
      const prog = (t * 2.2 + r * 0.2) % 1;
      const rx = lerp(startX + dir * 16, barrelX, prog);
      ctx.strokeStyle = r % 2 === 0 ? '#FB923C' : '#38BDF8';
      ctx.shadowColor = r % 2 === 0 ? '#F97316' : '#0EA5E9';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(rx, barrelY, 6, 16 - prog * 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;

    drawJaggedLightning(ctx, startX + dir * 18, barrelY, coinX, coinY, 7, 10, t * 40, '#FEF08A', '#38BDF8', 2);

    // Coin landing in line of fire
    ctx.fillStyle = '#FDBA74';
    ctx.shadowColor = '#F97316';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(coinX, coinY, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    return;
  }

  // CLIMAX_WIDE: Hammer snap -> hyper-velocity orange-white railgun beam + sonic cone + shake + smoke!
  const beamT = clamp01((t - 0.12) / 0.22);
  const fadeT = clamp01((t - 0.34) / 0.66);
  const sx = t >= 0.12 && t < 0.6 ? Math.sin(t * 260) * 10 * (1 - fadeT) : 0;
  const sy = t >= 0.12 && t < 0.6 ? Math.cos(t * 290) * 7 * (1 - fadeT) : 0;
  const barrelX = startX + dir * 56;
  const barrelY = groundY - 76;
  const coinX = startX + dir * 105;

  ctx.save();
  ctx.translate(sx, sy);
  drawPack3Stickman(ctx, startX, groundY, dir, '#F8FAFC', 1.18, -0.08, -0.05, 0, {
    outlineColor: '#F97316',
  });

  const defHitT = clamp01((t - 0.18) / 0.38);
  drawPack3Stickman(
    ctx,
    targetX + dir * easeOutCubic(defHitT) * 115,
    groundY - Math.sin(defHitT * Math.PI) * 32,
    (dir === 1 ? -1 : 1) as 1 | -1,
    '#FCA5A5',
    1.16,
    -0.4,
    0.4,
    defHitT,
  );

  // Coin vaporizing on contact
  if (t < 0.22) {
    ctx.fillStyle = '#FDBA74';
    ctx.beginPath();
    ctx.arc(coinX, barrelY, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  if (t >= 0.12) {
    const beamEndX = dir === 1 ? lerp(barrelX, w + 40, easeOutCubic(beamT)) : lerp(barrelX, -40, easeOutCubic(beamT));
    const alpha = Math.max(0, 1 - fadeT * 0.92);
    const beamH = lerp(30, 5, fadeT);

    // Outer plasma glow
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#F97316';
    ctx.shadowColor = '#EA580C';
    ctx.shadowBlur = 28;
    ctx.fillRect(Math.min(barrelX, beamEndX), barrelY - beamH * 0.6, Math.abs(beamEndX - barrelX), beamH * 1.2);

    // Razor white core
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(Math.min(barrelX, beamEndX), barrelY - beamH * 0.24, Math.abs(beamEndX - barrelX), beamH * 0.48);

    // Booming sonic cones along path
    [0.18, 0.48, 0.78].forEach((frac) => {
      const coneX = lerp(barrelX, dir === 1 ? w : 0, frac);
      ctx.strokeStyle = frac < 0.35 ? '#38BDF8' : '#FDBA74';
      ctx.lineWidth = 3 * alpha;
      ctx.beginPath();
      ctx.ellipse(coneX, barrelY, 10, 44 * (0.7 + fadeT * 0.6), 0, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Lingering orange smoke wisps
    if (fadeT > 0.15) {
      for (let s = 0; s < 10; s++) {
        const smx = lerp(barrelX, targetX, s / 9);
        const smy = barrelY + Math.sin(s * 2.4 + t * 5) * 14 - fadeT * 28;
        ctx.fillStyle = `rgba(251, 146, 60, ${0.26 * (1 - fadeT)})`;
        ctx.beginPath();
        ctx.arc(smx, smy, 16 + fadeT * 18, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

/**
 * 3. TIME STOP · Crimson Knife Barrage
 * Setup: Snaps fingers -> inverted grayscale color wave ripples outward + ticking clock-gear silhouette in sky.
 * Placement: Teleports around frozen opponent in 4 crisp poses, flicking dozens of hovering crimson knives in tight circle.
 * Climax: Walks back, turns, snaps fingers again -> color restores, all knives rocket inward for simultaneous puncture!
 */
function renderTimeStopFinisher(rc: Pack3RenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const t = camera.shotProgress;
  const startX = attackerSide === 'left' ? w * 0.24 : w * 0.76;
  const targetX = attackerSide === 'left' ? w * 0.7 : w * 0.3;

  const isGrayscale = camera.shot === 'low_angle_track' || (camera.shot === 'attacker_ots' && t > 0.35) || (camera.shot === 'climax_wide' && t < 0.32);

  ctx.fillStyle = isGrayscale ? '#18181B' : '#1E0B14';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = isGrayscale ? '#27272A' : '#140910';
  ctx.fillRect(0, groundY, w, h - groundY);

  // Ticking clock-gear silhouette in background during time stop
  if (isGrayscale) {
    ctx.save();
    ctx.translate(w * 0.5, groundY * 0.48);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 92, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 82, Math.sin(a) * 82);
      ctx.lineTo(Math.cos(a) * 102, Math.sin(a) * 102);
      ctx.stroke();
    }
    const handAng = -Math.PI / 2 + Math.floor(t * 4) * 0.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(handAng) * 68, Math.sin(handAng) * 68);
    ctx.stroke();
    ctx.restore();
  }

  if (camera.shot === 'attacker_ots') {
    // Finger snap + inverted color ripple expanding
    drawPack3Stickman(ctx, startX, groundY, dir, isGrayscale ? '#E4E4E7' : '#F8FAFC', 1.24, -0.05, -1.15, 0);
    drawPack3Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, isGrayscale ? '#A1A1AA' : '#94A3B8', 1.15, 0, 0.3, 0);

    if (t > 0.25) {
      const ripR = easeOutCubic((t - 0.25) / 0.75) * Math.max(w, h) * 1.1;
      ctx.save();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 6 * (1 - t);
      ctx.beginPath();
      ctx.arc(startX + dir * 24, groundY - 76, ripR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  const knifeCount = 16;
  const drawKnifeRing = (inwardT: number, visibleCount: number) => {
    for (let i = 0; i < visibleCount; i++) {
      const a = (i / knifeCount) * Math.PI * 2;
      const dist = lerp(96, 6, easeInQuad(inwardT));
      const kx = targetX + Math.cos(a) * dist;
      const ky = groundY - 46 + Math.sin(a) * dist * 0.72;
      const aim = Math.atan2(groundY - 46 - ky, targetX - kx);
      ctx.save();
      ctx.translate(kx, ky);
      ctx.rotate(aim);
      ctx.fillStyle = '#FB7185';
      ctx.strokeStyle = '#FFFFFF';
      ctx.shadowColor = '#E11D48';
      ctx.shadowBlur = 10;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-9, -3);
      ctx.lineTo(-9, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  };

  if (camera.shot === 'low_angle_track') {
    // 4 crisp teleport poses placing crimson knives in tight circle around frozen victim
    drawPack3Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#A1A1AA', 1.18, 0.05, 0.25, 0);
    const poseIdx = Math.min(3, Math.floor(t * 4));
    const poses = [
      { x: targetX - dir * 120, y: groundY, f: dir },
      { x: targetX + dir * 120, y: groundY, f: (dir === 1 ? -1 : 1) as 1 | -1 },
      { x: targetX - dir * 75, y: groundY - 74, f: dir },
      { x: targetX + dir * 75, y: groundY - 74, f: (dir === 1 ? -1 : 1) as 1 | -1 },
    ];
    for (let p = 0; p <= poseIdx; p++) {
      const pos = poses[p];
      drawPack3Stickman(ctx, pos.x, pos.y, pos.f, '#E4E4E7', 1.1, 0.2, -0.25, 0, {
        alpha: p === poseIdx ? 0.98 : 0.28,
        outlineColor: p === poseIdx ? '#E11D48' : undefined,
      });
    }
    drawKnifeRing(0, Math.min(knifeCount, Math.floor(t * knifeCount) + 4));
    return;
  }

  // CLIMAX_WIDE: Walks back, turns & snaps -> knives rocket inward simultaneously!
  const snapT = clamp01((t - 0.34) / 0.2);
  const hitT = clamp01((t - 0.52) / 0.48);

  if (t < 0.25) {
    const walkX = lerp(targetX - dir * 95, startX, t / 0.25);
    drawPack3Stickman(ctx, walkX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#E4E4E7', 1.15, 0, 0.4, 0, {
      walkPhase: t * 40,
    });
  } else {
    drawPack3Stickman(ctx, startX, groundY, dir, isGrayscale ? '#E4E4E7' : '#F8FAFC', 1.16, 0, -1.15, 0, {
      outlineColor: '#E11D48',
    });
  }

  drawPack3Stickman(
    ctx,
    targetX + dir * easeOutCubic(hitT) * 110,
    groundY - Math.sin(hitT * Math.PI) * 38,
    (dir === 1 ? -1 : 1) as 1 | -1,
    hitT > 0 ? '#FDA4AF' : '#A1A1AA',
    1.16,
    -0.25,
    0.3,
    hitT,
  );

  if (t < 0.56) {
    drawKnifeRing(snapT, knifeCount);
  }

  if (hitT > 0 && hitT < 0.75) {
    const r = 24 + easeOutCubic(hitT) * 95;
    ctx.save();
    ctx.strokeStyle = '#FB7185';
    ctx.shadowColor = '#E11D48';
    ctx.shadowBlur = 20;
    ctx.lineWidth = 4 * (1 - hitT);
    ctx.beginPath();
    ctx.arc(targetX, groundY - 46, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * 4. DRAGON FANG · Martial Ascension
 * Setup: Low kung-fu coiled stance; swirling emerald-gold wind whips pebbles & forms translucent Eastern dragon jaws.
 * Launch: Spinning corkscrew uppercut launching upward with glowing dragon coiled tightly around rising body.
 * Climax: Black-and-gold impact frame on chin as winner + dragon + opponent rocket vertically off top of screen leaving towering wind funnel!
 */
function renderDragonFangFinisher(rc: Pack3RenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const t = camera.shotProgress;
  const startX = attackerSide === 'left' ? w * 0.3 : w * 0.7;
  const targetX = attackerSide === 'left' ? w * 0.68 : w * 0.32;

  const isBlackGoldImpact = camera.shot === 'climax_wide' && t >= 0.14 && t < 0.32;
  ctx.fillStyle = isBlackGoldImpact ? '#050507' : '#051A14';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = isBlackGoldImpact ? '#09090B' : '#08221B';
  ctx.fillRect(0, groundY, w, h - groundY);

  const drawDragonCoil = (cx: number, cy: number, height: number, phase: number, alpha = 0.9) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#10B981';
    ctx.shadowColor = '#34D399';
    ctx.shadowBlur = 18;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 18; i++) {
      const f = i / 18;
      const sx = cx + Math.sin(f * Math.PI * 4 + phase) * 28;
      const sy = cy - f * height;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    // Inner gold spine
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Glowing Eastern dragon head & jaws at apex
    const hx = cx + Math.sin(Math.PI * 4 + phase) * 28;
    const hy = cy - height;
    ctx.fillStyle = '#34D399';
    ctx.beginPath();
    ctx.moveTo(hx - 14 * dir, hy + 8);
    ctx.lineTo(hx + 18 * dir, hy - 14);
    ctx.lineTo(hx + 4 * dir, hy - 22);
    ctx.lineTo(hx - 16 * dir, hy - 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(hx + 4 * dir, hy - 12, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  if (camera.shot === 'attacker_ots') {
    // Low kung-fu coiled stance + swirling emerald/gold wind & rising pebbles
    drawPack3Stickman(ctx, startX, groundY, dir, '#F8FAFC', 1.28, 0.35, 1.9, 0, {
      crouch: 0.72,
      offArmAngle: -0.2,
      outlineColor: '#10B981',
    });

    for (let p = 0; p < 12; p++) {
      const ang = t * 12 + p * 0.55;
      const rad = 22 + (p % 4) * 14;
      ctx.fillStyle = p % 2 === 0 ? '#FBBF24' : '#6EE7B7';
      ctx.beginPath();
      ctx.arc(startX + Math.cos(ang) * rad, groundY - 10 - (t * 60 + p * 6) % 55, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    drawDragonCoil(startX, groundY - 12, 75 + t * 40, t * 10, 0.75);
    return;
  }

  if (camera.shot === 'midair_merge') {
    // Corkscrew uppercut rising rapidly toward opponent
    const rx = lerp(startX, targetX - dir * 18, easeOutCubic(t));
    const ry = lerp(groundY, groundY - 68, easeOutCubic(t));
    drawDragonCoil(rx, ry, 95, t * 18, 0.92);
    drawPack3Stickman(ctx, rx, ry, dir, '#F8FAFC', 1.18, 0.25, -1.45, 0, {
      outlineColor: '#FBBF24',
    });
    drawPack3Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#94A3B8', 1.16, 0, 0.2, 0);
    return;
  }

  // CLIMAX_WIDE: Black-gold impact frame on chin + both & dragon rocket vertically off top of screen!
  const skyT = clamp01((t - 0.2) / 0.55);
  const riseY = lerp(groundY - 24, -140, easeInQuad(skyT));
  const funnelAlpha = 1 - clamp01((t - 0.65) / 0.35);

  // Towering emerald-gold wind funnel left behind
  ctx.save();
  ctx.globalAlpha = funnelAlpha * 0.85;
  for (let i = 0; i < 8; i++) {
    const fy = lerp(groundY - 10, 20, i / 7);
    const rw = 26 + i * 10;
    ctx.strokeStyle = isBlackGoldImpact || i % 2 === 0 ? '#FBBF24' : '#10B981';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(targetX, fy, rw, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  if (skyT < 0.98) {
    drawDragonCoil(targetX, riseY + 35, 130, t * 24, 0.95);
    drawPack3Stickman(ctx, targetX - dir * 14, riseY + 14, dir, isBlackGoldImpact ? '#FBBF24' : '#F8FAFC', 1.16, 0.15, -1.55, 0, {
      outlineColor: isBlackGoldImpact ? '#09090B' : '#10B981',
    });
    drawPack3Stickman(ctx, targetX + dir * 10, riseY - 38, (dir === 1 ? -1 : 1) as 1 | -1, isBlackGoldImpact ? '#FFFFFF' : '#A7F3D0', 1.14, -0.35, -0.8, 0.65);
  }
}

/**
 * 5. MIRROR DIMENSION · Glass Shatter
 * Setup: Sharp forward palm thrust cracking air into 8 glowing cyan mirror panels forming octagonal prism.
 * Mid: Spinning octagonal prism flickering multiple fractured reflections of stunned opponent.
 * Climax: Steps back & crushes fist closed -> octagonal prism implodes inward into glittering diamond shards across floor.
 */
function renderMirrorDimensionFinisher(rc: Pack3RenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const t = camera.shotProgress;
  const startX = attackerSide === 'left' ? w * 0.25 : w * 0.75;
  const targetX = attackerSide === 'left' ? w * 0.7 : w * 0.3;

  ctx.fillStyle = '#061523';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#0B1E30';
  ctx.fillRect(0, groundY, w, h - groundY);

  const drawOctagonPrism = (cx: number, cy: number, rad: number, spin: number, alpha = 0.85) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#22D3EE';
    ctx.fillStyle = 'rgba(6, 182, 212, 0.14)';
    ctx.shadowColor = '#06B6D4';
    ctx.shadowBlur = 16;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + spin;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Internal prism facet seams
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + spin;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rad * 0.38, cy + Math.sin(a) * rad * 0.38);
      ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
      ctx.stroke();
    }
    ctx.restore();
  };

  if (camera.shot === 'attacker_ots') {
    const thrustX = lerp(startX, startX + dir * 70, easeOutCubic(t));
    drawPack3Stickman(ctx, thrustX, groundY, dir, '#F8FAFC', 1.24, 0.38, -0.05, 0, {
      outlineColor: '#06B6D4',
    });
    drawPack3Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#94A3B8', 1.14, 0, 0.25, 0);
    if (t > 0.3) {
      drawOctagonPrism(targetX, groundY - 52, lerp(115, 76, t), t * 0.8, (t - 0.3) / 0.7);
    }
    return;
  }

  if (camera.shot === 'defender_fpv') {
    // Spinning octagonal mirror prism flickering multiple fractured opponent reflections
    const cx = w * 0.5;
    const cy = groundY - 58;
    for (let k = -1; k <= 1; k++) {
      drawPack3Stickman(
        ctx,
        cx + k * 42 + Math.sin(t * 24 + k) * 4,
        groundY - 4,
        (dir === 1 ? -1 : 1) as 1 | -1,
        '#A5F3FC',
        1.35,
        0,
        0.3,
        0,
        { alpha: k === 0 ? 0.96 : 0.28, handsUp: true },
      );
    }
    drawOctagonPrism(cx, cy, 108, t * 2.8, 0.92);
    return;
  }

  // CLIMAX_WIDE: Winner crushes fist -> prism implodes inward then scatters glittering diamond shards!
  const crushT = clamp01(t / 0.38);
  const shatterT = clamp01((t - 0.38) / 0.62);

  drawPack3Stickman(ctx, startX, groundY, dir, '#F8FAFC', 1.16, -0.05, t < 0.38 ? -0.15 : 0.45, 0, {
    outlineColor: '#06B6D4',
  });

  if (t < 0.38) {
    drawPack3Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#CBD5E1', 1.15, 0, 0.2, 0, {
      handsUp: true,
    });
    drawOctagonPrism(targetX, groundY - 52, lerp(78, 22, easeInQuad(crushT)), crushT * 2.2, 0.95);
  } else {
    if (shatterT < 0.22) {
      ctx.fillStyle = `rgba(224, 242, 254, ${0.62 * (1 - shatterT / 0.22)})`;
      ctx.fillRect(0, 0, w, h);
    }
    drawPack3Stickman(
      ctx,
      targetX + dir * easeOutCubic(shatterT) * 70,
      groundY,
      (dir === 1 ? -1 : 1) as 1 | -1,
      '#67E8F9',
      1.12,
      0,
      0,
      shatterT,
    );
    // Glittering diamond glass shards scattering onto floor
    for (let s = 0; s < 28; s++) {
      const a = pseudoRand(s * 5.9) * Math.PI * 2;
      const spd = 40 + pseudoRand(s * 9.1) * 140;
      const sx = targetX + Math.cos(a) * spd * shatterT;
      const sy = Math.min(groundY, groundY - 52 + Math.sin(a) * spd * shatterT * 0.55 + shatterT * shatterT * 95);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(s + shatterT * 8);
      ctx.fillStyle = s % 2 === 0 ? '#FFFFFF' : '#22D3EE';
      ctx.globalAlpha = Math.max(0.15, 1 - shatterT * 0.65);
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(4, 0);
      ctx.lineTo(0, 6);
      ctx.lineTo(-4, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

/**
 * 6. BLACK HOLE · Event Horizon
 * Setup: Cups hands tightly compressing blinding white speck inside pitch-black halo, drops orb onto floor.
 * Accretion: Leaps back as swirling black-and-violet ring bends light speed-lines and drags rocks & opponent inward.
 * Climax: Shrinks to tiny pinpoint dot (silent pause), then detonates massive screen-shaking white-and-violet supernova!
 */
function renderBlackHoleFinisher(rc: Pack3RenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const t = camera.shotProgress;
  const startX = attackerSide === 'left' ? w * 0.24 : w * 0.76;
  const orbX = attackerSide === 'left' ? w * 0.6 : w * 0.4;
  const targetX = attackerSide === 'left' ? w * 0.8 : w * 0.2;

  ctx.fillStyle = '#07030F';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#110822';
  ctx.fillRect(0, groundY, w, h - groundY);

  const drawSingularity = (cx: number, cy: number, radius: number, rot: number) => {
    ctx.save();
    // Swirling violet accretion disk
    ctx.strokeStyle = '#A855F7';
    ctx.shadowColor = '#7C3AED';
    ctx.shadowBlur = 22;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, radius * 2.2, radius * 0.65, rot * 0.25, 0, Math.PI * 2);
    ctx.stroke();

    // Pitch black core + white pinpoint / event-horizon halo
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  };

  if (camera.shot === 'attacker_ots') {
    const cupX = startX + dir * 24;
    const cupY = t < 0.6 ? groundY - 56 : lerp(groundY - 56, groundY - 12, (t - 0.6) / 0.4);
    drawPack3Stickman(ctx, startX, groundY, dir, '#F8FAFC', 1.24, 0.14, 0, 0, {
      handsCup: true,
      outlineColor: '#8B5CF6',
    });
    drawSingularity(cupX, cupY, 8 + t * 5, t * 8);
    return;
  }

  if (camera.shot === 'low_angle_track') {
    // Winner leaps back while swirling singularity bends light & pulls victim + debris inward!
    const ax = lerp(startX + dir * 35, startX - dir * 35, easeOutCubic(t));
    const vx = lerp(targetX, orbX + dir * 18, easeInQuad(t));
    const holeY = groundY - 46;

    // Light-bending speed streaks curving toward singularity
    ctx.save();
    ctx.strokeStyle = 'rgba(196, 181, 253, 0.5)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + t * 4;
      const r1 = 160 - ((t * 140 + i * 11) % 120);
      const r2 = Math.max(18, r1 - 36);
      ctx.beginPath();
      ctx.moveTo(orbX + Math.cos(a) * r1, holeY + Math.sin(a) * r1 * 0.7);
      ctx.lineTo(orbX + Math.cos(a + 0.25) * r2, holeY + Math.sin(a + 0.25) * r2 * 0.7);
      ctx.stroke();
    }
    ctx.restore();

    drawSingularity(orbX, holeY, 16 + t * 18, t * 14);
    drawPack3Stickman(ctx, ax, groundY - Math.sin(t * Math.PI) * 28, dir, '#F8FAFC', 1.12, -0.15, 0.4, 0);
    drawPack3Stickman(ctx, vx, groundY - t * 24, (dir === 1 ? -1 : 1) as 1 | -1, '#DDD6FE', 1.12 * (1 - t * 0.25), -0.4, 0.6, 0, {
      handsUp: true,
    });
    return;
  }

  // CLIMAX_WIDE: Shrinks to pinpoint silence -> massive screen-shaking white & violet supernova!
  const holeY = groundY - 46;
  const collapseT = clamp01(t / 0.24);
  const supernovaT = clamp01((t - 0.28) / 0.72);
  const sx = t >= 0.28 && t < 0.72 ? Math.sin(t * 250) * 12 * (1 - supernovaT) : 0;
  const sy = t >= 0.28 && t < 0.72 ? Math.cos(t * 280) * 9 * (1 - supernovaT) : 0;

  ctx.save();
  ctx.translate(sx, sy);
  drawPack3Stickman(ctx, startX, groundY, dir, '#F8FAFC', 1.15, -0.05, 0.4, 0, {
    outlineColor: '#8B5CF6',
  });

  if (t < 0.28) {
    drawPack3Stickman(ctx, orbX, holeY, (dir === 1 ? -1 : 1) as 1 | -1, '#DDD6FE', lerp(0.9, 0.2, collapseT), 0, 0, 0);
    drawSingularity(orbX, holeY, lerp(34, 3, collapseT), t * 18);
  } else {
    const r = 28 + easeOutCubic(supernovaT) * 260;
    const grad = ctx.createRadialGradient(orbX, holeY, r * 0.1, orbX, holeY, r);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.45, 'rgba(168, 85, 247, 0.85)');
    grad.addColorStop(1, 'rgba(124, 58, 237, 0)');
    ctx.fillStyle = grad;
    ctx.globalAlpha = Math.max(0, 1 - supernovaT * 0.85);
    ctx.beginPath();
    ctx.arc(orbX, holeY, r, 0, Math.PI * 2);
    ctx.fill();

    drawPack3Stickman(
      ctx,
      orbX + dir * easeOutCubic(supernovaT) * 145,
      groundY - Math.sin(supernovaT * Math.PI) * 52,
      (dir === 1 ? -1 : 1) as 1 | -1,
      '#FFFFFF',
      1.1,
      0,
      0,
      supernovaT,
      { alpha: Math.max(0.1, 1 - supernovaT * 0.9) },
    );
  }
  ctx.restore();
}

/**
 * 7. JUDGEMENT CUT · Sheathed Symphony
 * Setup: Motionless iaido side stance thumb-pushing sheathed katana guard 1 inch out with cold steel glint.
 * Dash: Vanishes into blinking blue blur afterimages around translucent blue sphere crisscrossed by dozens of white-blue arcs.
 * Climax: Reappears in starting pose & clicks guard shut -> brief freeze -> blue sphere shatters outward in spark spray.
 */
function renderJudgementCutFinisher(rc: Pack3RenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const t = camera.shotProgress;
  const startX = attackerSide === 'left' ? w * 0.25 : w * 0.75;
  const targetX = attackerSide === 'left' ? w * 0.72 : w * 0.28;

  ctx.fillStyle = '#040B16';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#081426';
  ctx.fillRect(0, groundY, w, h - groundY);

  if (camera.shot === 'attacker_ots') {
    const drawIn = easeOutCubic(clamp01((t - 0.22) / 0.55)) * 13;
    drawPack3Stickman(ctx, startX, groundY, dir, '#F8FAFC', 1.32, 0.06, 0.65, 0, {
      crouch: 0.28,
      katanaLength: 62,
      katanaSheathed: true,
      katanaDrawInches: drawIn,
      outlineColor: '#38BDF8',
    });

    if (t > 0.35 && t < 0.88) {
      // Cold steel spark glint
      const gx = startX + dir * 24;
      const gy = groundY - 46;
      const pulse = Math.sin(((t - 0.35) / 0.53) * Math.PI);
      ctx.strokeStyle = '#FFFFFF';
      ctx.shadowColor = '#38BDF8';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(gx - 22 * pulse, gy);
      ctx.lineTo(gx + 22 * pulse, gy);
      ctx.moveTo(gx, gy - 14 * pulse);
      ctx.lineTo(gx, gy + 14 * pulse);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    return;
  }

  const drawBlueSlashSphere = (alpha: number, radius: number, crackSpread: number) => {
    const cy = groundY - 48;
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    const sg = ctx.createRadialGradient(targetX, cy, radius * 0.1, targetX, cy, radius);
    sg.addColorStop(0, 'rgba(56, 189, 248, 0.12)');
    sg.addColorStop(0.7, 'rgba(14, 165, 233, 0.28)');
    sg.addColorStop(1, 'rgba(186, 230, 253, 0.72)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(targetX, cy, radius + crackSpread, 0, Math.PI * 2);
    ctx.fill();

    // Crisscrossed white-and-blue razor slash arcs inside sphere
    for (let i = 0; i < 18; i++) {
      const a = pseudoRand(i * 6.3) * Math.PI * 2;
      const r = radius * 0.92;
      ctx.strokeStyle = i % 2 === 0 ? '#FFFFFF' : '#38BDF8';
      ctx.lineWidth = i % 3 === 0 ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(targetX + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.lineTo(targetX - Math.cos(a + 0.4) * r, cy - Math.sin(a + 0.4) * r);
      ctx.stroke();
    }
    ctx.restore();
  };

  if (camera.shot === 'low_angle_track') {
    // Blue blur afterimages flashing around translucent blue slash sphere
    drawPack3Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#94A3B8', 1.15, 0, 0.2, 0);
    for (let a = 0; a < 4; a++) {
      const ang = t * 14 + a * 1.57;
      const ax = targetX + Math.cos(ang) * 95;
      const ay = groundY - 12 + Math.sin(ang) * 28;
      drawPack3Stickman(ctx, ax, ay, Math.cos(ang) > 0 ? -1 : 1, '#38BDF8', 1.08, 0.35, -0.3, 0, {
        alpha: 0.45,
        katanaLength: 56,
        katanaColor: '#E0F2FE',
      });
    }
    drawBlueSlashSphere(0.95, 76, 0);
    return;
  }

  // CLIMAX_WIDE: Reappears in starting stance, clicks guard shut -> sphere shatters outward in spark spray!
  const clickPhase = clamp01(t / 0.25);
  const shatterT = clamp01((t - 0.32) / 0.68);

  drawPack3Stickman(ctx, startX, groundY, dir, '#F8FAFC', 1.16, 0.04, 0.65, 0, {
    crouch: 0.2,
    katanaLength: 60,
    katanaSheathed: true,
    katanaDrawInches: (1 - clickPhase) * 8,
    outlineColor: '#38BDF8',
  });

  if (t < 0.34) {
    drawPack3Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#BAE6FD', 1.15, 0, 0.2, 0);
    drawBlueSlashSphere(0.96, 78, 0);
  } else {
    drawBlueSlashSphere(Math.max(0, 1 - shatterT * 2.2), 78, shatterT * 95);
    drawPack3Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#CBD5E1', 1.14, 0, 0, easeOutCubic(shatterT));

    // Electric-blue & white spark spray
    for (let s = 0; s < 24; s++) {
      const a = (s / 24) * Math.PI * 2 + 0.1;
      const dist = 25 + easeOutCubic(shatterT) * 145;
      ctx.strokeStyle = s % 2 === 0 ? '#FFFFFF' : '#38BDF8';
      ctx.globalAlpha = Math.max(0, 1 - shatterT);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(targetX + Math.cos(a) * dist * 0.7, groundY - 48 + Math.sin(a) * dist * 0.7);
      ctx.lineTo(targetX + Math.cos(a) * dist, groundY - 48 + Math.sin(a) * dist);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

/**
 * 8. HELLFIRE SLAM · Infernal Pile-Driver
 * Setup: Low dash clamping opponent's face crouching deep as floor cracks beneath downward force.
 * Ascent & Dive: Rockets vertically off top of screen into fiery sky, then plummets upside-down as roaring orange-yellow comet.
 * Climax: Drives opponent headfirst into floor -> 10-frame inverted black-red impact frame, towering fire pillar & molten boulders!
 */
function renderHellfireSlamFinisher(rc: Pack3RenderContext): void {
  const { ctx, w, h, groundY, attackerSide, camera } = rc;
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const t = camera.shotProgress;
  const startX = attackerSide === 'left' ? w * 0.26 : w * 0.74;
  const targetX = attackerSide === 'left' ? w * 0.7 : w * 0.3;

  const isInvertFrame = camera.shot === 'climax_wide' && t >= 0.16 && t < 0.34;
  ctx.fillStyle = isInvertFrame ? '#050507' : '#1E0804';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = isInvertFrame ? '#09090B' : '#260F08';
  ctx.fillRect(0, groundY, w, h - groundY);

  if (camera.shot === 'attacker_ots') {
    const ax = lerp(startX, targetX - dir * 24, easeOutCubic(clamp01(t / 0.55)));
    drawGroundCracks(ctx, ax, groundY, 20 + t * 50, '#EA580C', '#FED7AA', 0.9);
    drawPack3Stickman(ctx, ax, groundY, dir, '#F8FAFC', 1.2, 0.35, -0.1, 0, {
      crouch: 0.4 + clamp01((t - 0.5) * 2) * 0.45,
      outlineColor: '#EA580C',
    });
    drawPack3Stickman(ctx, targetX, groundY, (dir === 1 ? -1 : 1) as 1 | -1, '#CBD5E1', 1.15, -0.1, 0.3, 0);
    return;
  }

  if (camera.shot === 'sky_panic') {
    // Rocket straight up then plummet upside-down wrapped in roaring orange-yellow comet flames!
    const up = t < 0.45;
    const py = up ? lerp(groundY, -70, easeOutCubic(t / 0.45)) : lerp(-70, groundY - 70, easeInQuad((t - 0.45) / 0.55));
    const cx = targetX;

    // Blazing comet aura
    const fg = ctx.createRadialGradient(cx, py, 8, cx, py, 68);
    fg.addColorStop(0, '#FEF08A');
    fg.addColorStop(0.5, 'rgba(234, 88, 12, 0.75)');
    fg.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(cx, py, 68, 0, Math.PI * 2);
    ctx.fill();

    drawPack3Stickman(ctx, cx, py, dir, '#F8FAFC', 1.14, 0.1, -0.4, 0, {
      upsideDown: !up,
      outlineColor: '#F97316',
    });
    drawPack3Stickman(ctx, cx + dir * 16, py - (up ? 14 : -18), (dir === 1 ? -1 : 1) as 1 | -1, '#FDBA74', 1.1, 0, 0.3, 0, {
      upsideDown: !up,
    });
    return;
  }

  // CLIMAX_WIDE: Slams headfirst into floor -> black-red impact frame -> towering fire pillar & molten boulders!
  const diveT = clamp01(t / 0.18);
  const boomT = clamp01((t - 0.18) / 0.82);
  const sx = t >= 0.18 && t < 0.72 ? Math.sin(t * 250) * 12 * (1 - boomT) : 0;
  const sy = t >= 0.18 && t < 0.72 ? Math.cos(t * 290) * 9 * (1 - boomT) : 0;

  ctx.save();
  ctx.translate(sx, sy);

  if (t < 0.18) {
    const dy = lerp(groundY - 120, groundY, easeInQuad(diveT));
    drawPack3Stickman(ctx, targetX, dy, dir, '#F8FAFC', 1.16, 0.1, 0, 0, { upsideDown: true });
    drawPack3Stickman(ctx, targetX + dir * 12, dy + 16, (dir === 1 ? -1 : 1) as 1 | -1, '#FDBA74', 1.1, 0, 0, 0, { upsideDown: true });
  } else {
    drawGroundCracks(ctx, targetX, groundY, 135, '#DC2626', '#FEF08A', 0.95);

    // Towering pillar of fire erupting skyward
    const pillarW = lerp(110, 48, boomT);
    const pillarAlpha = Math.max(0, 1 - boomT * 0.78);
    const pg = ctx.createLinearGradient(targetX - pillarW, groundY, targetX + pillarW, 0);
    pg.addColorStop(0, isInvertFrame ? '#DC2626' : '#EA580C');
    pg.addColorStop(0.5, isInvertFrame ? '#EF4444' : '#FEF08A');
    pg.addColorStop(1, isInvertFrame ? '#DC2626' : '#EA580C');
    ctx.globalAlpha = pillarAlpha;
    ctx.fillStyle = pg;
    ctx.fillRect(targetX - pillarW * 0.5, 0, pillarW, groundY);
    ctx.globalAlpha = 1;

    // Molten boulders flying upward
    for (let b = 0; b < 10; b++) {
      const side = b % 2 === 0 ? 1 : -1;
      const bx = targetX + side * (25 + b * 14 + boomT * 110);
      const by = groundY - Math.sin(boomT * Math.PI) * (50 + (b % 4) * 32);
      ctx.fillStyle = b % 2 === 0 ? '#7C2D12' : '#F97316';
      ctx.beginPath();
      ctx.arc(bx, by, 5 + (b % 3) * 3, 0, Math.PI * 2);
      ctx.fill();
    }

    drawPack3Stickman(ctx, startX, groundY, dir, isInvertFrame ? '#EF4444' : '#F8FAFC', 1.15, -0.05, 0.4, 0);
    drawPack3Stickman(
      ctx,
      targetX,
      groundY + 4,
      (dir === 1 ? -1 : 1) as 1 | -1,
      isInvertFrame ? '#FFFFFF' : '#FDBA74',
      1.12,
      0,
      0,
      1,
    );
  }
  ctx.restore();
}

export function renderPack3SignatureFinisher(rc: Pack3RenderContext): void {
  switch (rc.koId) {
    case 'domain_collapse':
      renderDomainCollapseFinisher(rc);
      break;
    case 'railgun_coin':
      renderRailgunCoinFinisher(rc);
      break;
    case 'time_stop':
      renderTimeStopFinisher(rc);
      break;
    case 'dragon_fang':
      renderDragonFangFinisher(rc);
      break;
    case 'mirror_dimension':
      renderMirrorDimensionFinisher(rc);
      break;
    case 'black_hole':
      renderBlackHoleFinisher(rc);
      break;
    case 'judgement_cut':
      renderJudgementCutFinisher(rc);
      break;
    case 'hellfire_slam':
      renderHellfireSlamFinisher(rc);
      break;
  }
}
