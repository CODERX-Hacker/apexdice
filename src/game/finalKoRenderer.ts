import { FINAL_KO_CATALOG, FinalKoId, getFinalKoSpec } from './profileStats';
import {
  CINEMATIC_FINAL_KO_DURATION_MS,
  drawMangaHitStopFrame,
  FinisherViewerRole,
  HIT_STOP_DURATION_MS,
  HIT_STOP_PROGRESS_END,
  isNewSignatureFinisher,
  renderNewSignatureFinisher,
  resolveFinisherCameraShot,
} from './cinematicFinishers';
import {
  isPack2SignatureFinisher,
  renderPack2SignatureFinisher,
} from './signatureFinishersPack2';
import {
  isPack3SignatureFinisher,
  renderPack3SignatureFinisher,
} from './signatureFinishersPack3';

export {
  CINEMATIC_FINAL_KO_DURATION_MS,
  HIT_STOP_DURATION_MS,
  HIT_STOP_PROGRESS_END,
  resolveFinisherCameraShot,
};
export type { FinisherViewerRole };

export interface FinalKoRenderParams {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  groundY: number;
  progress: number; // 0..1 across full finisher duration
  koId: FinalKoId;
  attackerName: string;
  defenderName: string;
  attackerColor: string;
  defenderColor: string;
  attackerSide: 'left' | 'right';
  viewerRole?: FinisherViewerRole;
}

export interface FinalKoDirection {
  killerSeat: 'p1' | 'p2';
  victimSeat: 'p1' | 'p2';
  attackerSide: 'left' | 'right';
}

/**
 * Resolves which side performs the Final KO animation and which side gets killed:
 * - If the right-side player (p2) gets killed -> left-side player (p1) performs ('left').
 * - If the left-side player (p1) gets killed -> right-side player (p2) performs ('right').
 */
export function resolveFinalKoDirection(params: {
  p1Hp: number;
  p2Hp: number;
  matchWinner?: 'p1' | 'p2' | null;
  clashWinner?: 'p1' | 'p2' | 'tie' | null;
}): FinalKoDirection | null {
  const { p1Hp, p2Hp, matchWinner, clashWinner } = params;
  if (p2Hp <= 0 && p1Hp > 0) {
    return { killerSeat: 'p1', victimSeat: 'p2', attackerSide: 'left' };
  }
  if (p1Hp <= 0 && p2Hp > 0) {
    return { killerSeat: 'p2', victimSeat: 'p1', attackerSide: 'right' };
  }
  if (matchWinner === 'p1') {
    return { killerSeat: 'p1', victimSeat: 'p2', attackerSide: 'left' };
  }
  if (matchWinner === 'p2') {
    return { killerSeat: 'p2', victimSeat: 'p1', attackerSide: 'right' };
  }
  if (clashWinner === 'p1') {
    return { killerSeat: 'p1', victimSeat: 'p2', attackerSide: 'left' };
  }
  if (clashWinner === 'p2') {
    return { killerSeat: 'p2', victimSeat: 'p1', attackerSide: 'right' };
  }
  return null;
}

/**
 * Resolves the exact Final KO finisher to play for the winning killer so BOTH players
 * always witness a full Final KO animation on the match-winning blow (even if the winner
 * is Robot AI, Player 2, or an unequipped guest).
 */
export function resolveFinalKoMoveId(params: {
  killerSeat: 'p1' | 'p2';
  activeFinalKos?: { p1: string | null; p2: string | null } | null;
  fallbackP1KoId?: string | null;
  clashFinalKoId?: string | null;
  seed?: number;
}): FinalKoId {
  const { killerSeat, activeFinalKos, fallbackP1KoId, clashFinalKoId, seed = 0 } = params;
  const fromClash = getFinalKoSpec(clashFinalKoId);
  if (fromClash) return fromClash.id;
  const fromSeat = getFinalKoSpec(activeFinalKos?.[killerSeat] ?? null);
  if (fromSeat) return fromSeat.id;
  if (killerSeat === 'p1') {
    const fromFallback = getFinalKoSpec(fallbackP1KoId ?? null);
    if (fromFallback) return fromFallback.id;
  }
  const idx = Math.abs(Math.floor(seed)) % FINAL_KO_CATALOG.length;
  return FINAL_KO_CATALOG[idx].id;
}

export const FINAL_KO_DURATION_MS = CINEMATIC_FINAL_KO_DURATION_MS;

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

function easeOutBack(t: number): number {
  const c = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

function smoothPulse(p: number, start: number, peak: number, end: number): number {
  if (p <= start || p >= end) return 0;
  if (p <= peak) return easeOutCubic((p - start) / Math.max(0.0001, peak - start));
  return 1 - easeInOutCubic((p - peak) / Math.max(0.0001, end - peak));
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lerpHexColor(hexA: string, hexB: string, t: number): string {
  const c = clamp01(t);
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const r = Math.round(lerp(r1, r2, c));
  const g = Math.round(lerp(g1, g2, c));
  const b = Math.round(lerp(b1, b2, c));
  return `rgb(${r}, ${g}, ${b})`;
}

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

interface PoseConfig {
  x: number;
  y: number;
  facing: 1 | -1;
  color: string;
  alpha?: number;
  scale?: number;
  crouch?: number; // 0..1
  lean?: number; // radians
  bodyRotation?: number; // full-body tilt/invert
  armAngle?: number; // weapon arm angle relative to facing
  offArmAngle?: number;
  legSpread?: number;
  swordLength?: number;
  swordColor?: string;
  swordGlow?: string;
  swordWidth?: number;
  eyeGlint?: number; // 0..1
  capeFlutter?: number; // 0..1
  capeColor?: string;
  knockedOut?: number; // 0..1 collapse
}

function drawArticulatedStickman(ctx: CanvasRenderingContext2D, p: PoseConfig) {
  const s = p.scale ?? 1;
  const alpha = p.alpha ?? 1;
  const crouch = p.crouch ?? 0;
  const lean = p.lean ?? 0;
  const f = p.facing;
  const ko = clamp01(p.knockedOut ?? 0);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.x, p.y);
  if (p.bodyRotation) {
    ctx.translate(0, -44 * s);
    ctx.rotate(p.bodyRotation);
    ctx.translate(0, 44 * s);
  }
  if (ko > 0) {
    ctx.rotate(-f * ko * 1.45);
    ctx.translate(0, ko * 14 * s);
  }

  // Ground shadow
  if (alpha > 0.35 && !p.bodyRotation) {
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 4 * s, (22 + crouch * 8) * s, 5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const hipY = (-36 + crouch * 16) * s;
  const legSpan = (p.legSpread ?? (14 + crouch * 10)) * s;
  const torsoLen = 30 * s;
  const shoulderX = Math.sin(lean) * torsoLen * f;
  const shoulderY = hipY - Math.cos(lean) * torsoLen;
  const headX = shoulderX + Math.sin(lean) * 13 * s * f;
  const headY = shoulderY - Math.cos(lean) * 13 * s;

  // Flowing scarf/cape behind body
  if (p.capeFlutter && p.capeFlutter > 0.02) {
    ctx.save();
    ctx.strokeStyle = p.capeColor ?? '#F59E0B';
    ctx.lineWidth = 4.5 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY + 3 * s);
    const wave1 = Math.sin(p.capeFlutter * 16) * 8 * s;
    const wave2 = Math.cos(p.capeFlutter * 20) * 11 * s;
    ctx.bezierCurveTo(
      shoulderX - f * 22 * s,
      shoulderY - 2 * s + wave1,
      shoulderX - f * 44 * s,
      shoulderY + 6 * s - wave2,
      shoulderX - f * 64 * s,
      shoulderY + 2 * s + wave1,
    );
    ctx.stroke();
    ctx.restore();
  }

  ctx.strokeStyle = p.color;
  ctx.fillStyle = p.color;
  ctx.lineWidth = 4.2 * s;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Legs (articulated knees)
  const frontKneeX = f * (legSpan * 0.6 + crouch * 10 * s);
  const frontKneeY = hipY + (18 - crouch * 6) * s;
  const backKneeX = -f * (legSpan * 0.45 - crouch * 5 * s);
  const backKneeY = hipY + (19 - crouch * 5) * s;

  ctx.beginPath();
  ctx.moveTo(0, hipY);
  ctx.lineTo(backKneeX, backKneeY);
  ctx.lineTo(-f * legSpan, 0);
  ctx.moveTo(0, hipY);
  ctx.lineTo(frontKneeX, frontKneeY);
  ctx.lineTo(f * legSpan, 0);
  ctx.stroke();

  // Torso
  ctx.beginPath();
  ctx.moveTo(0, hipY);
  ctx.lineTo(shoulderX, shoulderY);
  ctx.stroke();

  // Off-hand arm
  const offAng = p.offArmAngle ?? 0.85;
  const offElbowX = shoulderX + Math.cos(offAng) * 14 * s * -f;
  const offElbowY = shoulderY + Math.sin(offAng) * 14 * s;
  const offHandX = offElbowX + Math.cos(offAng - 0.3) * 13 * s * -f;
  const offHandY = offElbowY + Math.sin(offAng - 0.3) * 13 * s;
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY + 2 * s);
  ctx.lineTo(offElbowX, offElbowY);
  ctx.lineTo(offHandX, offHandY);
  ctx.stroke();

  // Weapon arm
  const armAng = p.armAngle ?? -0.35;
  const elbowX = shoulderX + Math.cos(armAng) * 15 * s * f;
  const elbowY = shoulderY + Math.sin(armAng) * 15 * s;
  const handX = elbowX + Math.cos(armAng + 0.12) * 15 * s * f;
  const handY = elbowY + Math.sin(armAng + 0.12) * 15 * s;
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY + 2 * s);
  ctx.lineTo(elbowX, elbowY);
  ctx.lineTo(handX, handY);
  ctx.stroke();

  // Head
  ctx.beginPath();
  ctx.arc(headX, headY, 9.5 * s, 0, Math.PI * 2);
  ctx.fill();

  // Eye glint
  if (p.eyeGlint && p.eyeGlint > 0.05) {
    ctx.save();
    const gx = headX + f * 4.5 * s;
    const gy = headY - 1 * s;
    const r = 16 * p.eyeGlint * s;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.2 * s;
    ctx.shadowColor = p.swordGlow ?? '#A78BFA';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(gx - r, gy);
    ctx.lineTo(gx + r, gy);
    ctx.moveTo(gx, gy - r * 0.55);
    ctx.lineTo(gx, gy + r * 0.55);
    ctx.stroke();
    ctx.restore();
  }

  // Weapon blade
  if (p.swordLength && p.swordLength > 0) {
    const bladeAng = armAng + 0.15;
    const tipX = handX + Math.cos(bladeAng) * p.swordLength * s * f;
    const tipY = handY + Math.sin(bladeAng) * p.swordLength * s;
    ctx.save();
    if (p.swordGlow) {
      ctx.shadowColor = p.swordGlow;
      ctx.shadowBlur = 18;
    }
    ctx.strokeStyle = p.swordColor ?? '#F8FAFC';
    ctx.lineWidth = (p.swordWidth ?? 4.5) * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Crossguard
    const perpX = -Math.sin(bladeAng) * 7 * s;
    const perpY = Math.cos(bladeAng) * 7 * s * f;
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(handX - perpX, handY - perpY);
    ctx.lineTo(handX + perpX, handY + perpY);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawGroundFissures(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  spread: number,
  color: string,
  alpha: number,
) {
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const dir = Math.sign(i);
    const len = spread * (0.45 + Math.abs(i) * 0.22);
    ctx.beginPath();
    ctx.moveTo(cx + i * 5, groundY);
    ctx.lineTo(cx + dir * len * 0.45, groundY + 6 + Math.abs(i) * 3);
    ctx.lineTo(cx + dir * len, groundY + 2 + (i % 2) * 7);
    ctx.stroke();
  }
  ctx.restore();
}

function drawVictimKoImpactBurst(
  ctx: CanvasRenderingContext2D,
  vx: number,
  vy: number,
  hitT: number,
  accent: string,
) {
  if (hitT <= 0 || hitT >= 0.85) return;
  const burstAlpha = Math.max(0, 1 - hitT / 0.85);
  const r = 18 + easeOutCubic(hitT) * 62;
  ctx.save();
  ctx.globalAlpha = burstAlpha;
  ctx.strokeStyle = '#FFFFFF';
  ctx.shadowColor = accent;
  ctx.shadowBlur = 16;
  ctx.lineWidth = 3.2 * burstAlpha;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    ctx.beginPath();
    ctx.moveTo(vx + Math.cos(a) * (r * 0.25), vy + Math.sin(a) * (r * 0.25));
    ctx.lineTo(vx + Math.cos(a) * r, vy + Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3 * burstAlpha;
  ctx.beginPath();
  ctx.arc(vx, vy, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Smoothly transitions the environment skybox, horizon bloom, and floor from the bright
 * Stickman Arena into each Final KO finisher's signature atmosphere, then smoothly intensifies
 * during the climax final shot and settles gracefully at the end.
 */
function drawSmoothEnvironmentBackdrop(params: {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  groundY: number;
  envBlend: number; // 0 = bright arena, 1 = full finisher environment
  climaxBloom: number; // 0..1 smooth surge on the final shot
  topHex: string;
  midHex: string;
  botHex: string;
  floorHex: string;
  lineHex: string;
  bloomRgb: string;
  bloomX: number;
  bloomY: number;
  invertBlend?: number; // 0..1 smooth high-contrast hit-stop blend
}) {
  const {
    ctx,
    w,
    h,
    groundY,
    envBlend,
    climaxBloom,
    topHex,
    midHex,
    botHex,
    floorHex,
    lineHex,
    bloomRgb,
    bloomX,
    bloomY,
    invertBlend = 0,
  } = params;

  const t = easeInOutCubic(envBlend);
  const inv = clamp01(invertBlend);

  const skyTop = lerpHexColor('#FFFFFF', topHex, t);
  const skyMid = lerpHexColor('#F8FAFC', midHex, t);
  const skyBot = lerpHexColor('#F1F5F9', botHex, t);

  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0, inv > 0.01 ? lerpHexColor(topHex, '#09090B', inv) : skyTop);
  skyGrad.addColorStop(0.62, inv > 0.01 ? lerpHexColor(midHex, '#09090B', inv) : skyMid);
  skyGrad.addColorStop(1, inv > 0.01 ? lerpHexColor(botHex, '#09090B', inv) : skyBot);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Smooth horizon atmospheric glow & climax final-shot sky bloom
  const baseGlowAlpha = t * (0.2 + climaxBloom * 0.48) * (1 - inv * 0.7);
  if (baseGlowAlpha > 0.005) {
    const rad = Math.max(w, h) * (0.42 + climaxBloom * 0.34);
    const bloomGrad = ctx.createRadialGradient(bloomX, bloomY, 12, bloomX, bloomY, rad);
    bloomGrad.addColorStop(0, `rgba(${bloomRgb}, ${Math.min(0.85, baseGlowAlpha * 1.45)})`);
    bloomGrad.addColorStop(0.5, `rgba(${bloomRgb}, ${baseGlowAlpha * 0.55})`);
    bloomGrad.addColorStop(1, `rgba(${bloomRgb}, 0)`);
    ctx.fillStyle = bloomGrad;
    ctx.fillRect(0, 0, w, h);
  }

  // Smooth ground floor & horizon line transition
  const floorColor = inv > 0.01
    ? lerpHexColor(floorHex, '#FAFAFA', inv)
    : lerpHexColor('#F8FAFC', floorHex, t);
  const lineColor = inv > 0.01
    ? lerpHexColor(lineHex, '#09090B', inv)
    : lerpHexColor('#0F172A', lineHex, t);

  ctx.fillStyle = floorColor;
  ctx.fillRect(-24, groundY, w + 48, h - groundY + 28);
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = lerp(2.2, 2.8 + climaxBloom * 1.4, t);
  ctx.beginPath();
  ctx.moveTo(-24, groundY);
  ctx.lineTo(w + 24, groundY);
  ctx.stroke();

  // Soft ground reflection shimmer synced to climax final shot
  if (climaxBloom > 0.02 && inv < 0.5) {
    const refGrad = ctx.createLinearGradient(0, groundY, 0, Math.min(h, groundY + 46));
    refGrad.addColorStop(0, `rgba(${bloomRgb}, ${climaxBloom * 0.34 * t})`);
    refGrad.addColorStop(1, `rgba(${bloomRgb}, 0)`);
    ctx.fillStyle = refGrad;
    ctx.fillRect(-24, groundY, w + 48, 46);
  }
}

export function renderFinalKoScene(params: FinalKoRenderParams): void {
  const { ctx, w, h, groundY, koId, attackerSide, attackerColor, defenderColor } = params;
  const rawP = clamp01(params.progress);
  const viewerRole: FinisherViewerRole = params.viewerRole ?? 'dual';
  const camera = resolveFinisherCameraShot(koId, rawP, viewerRole);
  const spec = getFinalKoSpec(koId);
  const dir: 1 | -1 = attackerSide === 'left' ? 1 : -1;
  const startX = attackerSide === 'left' ? w * 0.24 : w * 0.76;
  const targetX = attackerSide === 'left' ? w * 0.76 : w * 0.24;
  const clampScreenX = (x: number) => Math.max(w * 0.09, Math.min(w * 0.91, x));
  const knockDist = Math.min(72, w * 0.11);

  ctx.save();

  // Action progress normalized 0..1 from the very first frame (no abrupt popup freeze screen)
  const p = camera.actionProgress;

  // Smooth environment transition curve
  const envBlend = easeInOutCubic(clamp01(p / 0.14));
  const stickmanColorBlend = envBlend;
  const resolvedAttackerColor = lerpHexColor('#0F172A', attackerColor, stickmanColorBlend);
  const resolvedDefenderColor = lerpHexColor('#0F172A', defenderColor, stickmanColorBlend);

  // Dispatch the 4 Dual-POV signature finishers (Snipe, Icebreaker, The Nuke, Hollow Purple)
  if (isNewSignatureFinisher(koId)) {
    renderNewSignatureFinisher({
      ctx,
      w,
      h,
      groundY,
      koId,
      attackerSide,
      viewerRole,
      camera,
    });
    // Smooth dark fade-in at animation start (0..7%) and silky micro cross-dissolve on shot cuts
    if (p < 0.07) {
      const introFade = 1 - easeOutCubic(p / 0.07);
      ctx.fillStyle = `rgba(9, 9, 11, ${introFade * 0.92})`;
      ctx.fillRect(0, 0, w, h);
    } else if (camera.shotProgress < 0.08 && camera.shot !== 'climax_wide') {
      const cutFade = 1 - easeOutCubic(camera.shotProgress / 0.08);
      ctx.fillStyle = `rgba(9, 9, 11, ${cutFade * 0.55})`;
      ctx.fillRect(0, 0, w, h);
    }
  }
  // Dispatch Pack 2 signature finishers (Frag Out, Black Flash, Crimson Chain, Orbital Laser, Soul Reaper, Magma Eruption, Gravity Crush, Gatling Barrage)
  else if (isPack2SignatureFinisher(koId)) {
    renderPack2SignatureFinisher({
      ctx,
      w,
      h,
      groundY,
      koId,
      attackerSide,
      viewerRole,
      camera,
    });
    if (p < 0.07) {
      const introFade = 1 - easeOutCubic(p / 0.07);
      ctx.fillStyle = `rgba(9, 9, 11, ${introFade * 0.92})`;
      ctx.fillRect(0, 0, w, h);
    } else if (camera.shotProgress < 0.08 && camera.shot !== 'climax_wide') {
      const cutFade = 1 - easeOutCubic(camera.shotProgress / 0.08);
      ctx.fillStyle = `rgba(9, 9, 11, ${cutFade * 0.5})`;
      ctx.fillRect(0, 0, w, h);
    }
  }
  // Dispatch Pack 3 signature finishers (Domain Collapse, Railgun Coin, Time Stop, Dragon Fang, Mirror Dimension, Black Hole, Judgement Cut, Hellfire Slam)
  else if (isPack3SignatureFinisher(koId)) {
    renderPack3SignatureFinisher({
      ctx,
      w,
      h,
      groundY,
      koId,
      attackerSide,
      viewerRole,
      camera,
    });
    if (p < 0.07) {
      const introFade = 1 - easeOutCubic(p / 0.07);
      ctx.fillStyle = `rgba(9, 9, 11, ${introFade * 0.92})`;
      ctx.fillRect(0, 0, w, h);
    } else if (camera.shotProgress < 0.08 && camera.shot !== 'climax_wide') {
      const cutFade = 1 - easeOutCubic(camera.shotProgress / 0.08);
      ctx.fillStyle = `rgba(9, 9, 11, ${cutFade * 0.5})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  // 5. METEOR SUNDER (Crimson Meteor)
  else if (koId === 'meteor_sunder') {
    const invertBlend = smoothPulse(p, 0.545, 0.58, 0.635);
    const climaxBloom = smoothPulse(p, 0.44, 0.6, 0.94);
    const shakeDecay = p >= 0.56 && p < 0.86 ? Math.pow(1 - (p - 0.56) / 0.3, 1.6) : 0;
    const shakeAmt = shakeDecay * 13;
    const sx = shakeAmt ? Math.sin(p * 260) * shakeAmt : 0;
    const sy = shakeAmt ? Math.cos(p * 310) * shakeAmt * 0.75 : 0;

    ctx.translate(sx, sy);

    drawSmoothEnvironmentBackdrop({
      ctx,
      w,
      h,
      groundY,
      envBlend,
      climaxBloom,
      topHex: '#1C0A0E',
      midHex: '#3B0F18',
      botHex: '#12070A',
      floorHex: '#1E1418',
      lineHex: '#EF4444',
      bloomRgb: '239, 68, 68',
      bloomX: targetX - dir * 14,
      bloomY: groundY - 24,
      invertBlend,
    });

    // Subtle drifting volcanic embers synced with environment fade-in
    if (envBlend > 0.1) {
      ctx.save();
      for (let i = 0; i < 16; i++) {
        const ex = ((pseudoRand(i * 5.3) * w + p * 60 * dir) % w + w) % w;
        const ey = ((pseudoRand(i * 9.1) * groundY - p * 90) % groundY + groundY) % groundY;
        ctx.fillStyle = i % 2 === 0 ? '#FCA5A5' : '#FBBF24';
        ctx.globalAlpha = envBlend * (0.28 + climaxBloom * 0.45) * (1 - invertBlend * 0.8);
        ctx.beginPath();
        ctx.arc(ex, ey, 1.6 + (i % 3) * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Defender state (always clamped cleanly inside screen so victim KO is fully visible on both sides)
    const defHitT = clamp01((p - 0.58) / 0.3);
    const defX = clampScreenX(targetX + dir * easeOutCubic(defHitT) * knockDist);
    const defY = groundY - Math.sin(defHitT * Math.PI) * 34 * (1 - defHitT * 0.5);
    const defTint = defHitT > 0 && defHitT < 0.35 ? '#FCA5A5' : resolvedDefenderColor;
    drawArticulatedStickman(ctx, {
      x: defX,
      y: defY,
      facing: (dir === 1 ? -1 : 1) as 1 | -1,
      color: invertBlend > 0.45 ? '#FFFFFF' : defTint,
      knockedOut: defHitT,
      crouch: p > 0.35 && p < 0.57 ? 0.35 : 0,
    });
    if (defHitT > 0) {
      drawVictimKoImpactBurst(ctx, defX, defY - 36, defHitT, '#EF4444');
    }

    // Phase A: Deep Coiled Crouch & Ground Cracks (0..0.18)
    if (p < 0.18) {
      const t = p / 0.18;
      drawGroundFissures(ctx, startX, groundY, 22 + t * 28, '#EF4444', envBlend * (0.4 + t * 0.5));
      for (let i = 0; i < 14; i++) {
        const ang = i * 0.9 + t * 6;
        const rad = (1 - t) * 75 + 14;
        ctx.fillStyle = i % 2 === 0 ? '#F87171' : '#FBBF24';
        ctx.globalAlpha = envBlend;
        ctx.beginPath();
        ctx.arc(startX + Math.cos(ang) * rad, groundY - 22 + Math.sin(ang) * rad * 0.4, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      drawArticulatedStickman(ctx, {
        x: startX,
        y: groundY,
        facing: dir,
        color: resolvedAttackerColor,
        crouch: 0.45 + t * 0.5,
        lean: 0.38,
        armAngle: 2.35,
        swordLength: 56,
        swordColor: '#FCA5A5',
        swordGlow: '#EF4444',
      });
    } else if (p < 0.46) {
      // Phase B: Skyward Rocket Spiral & Apex Hang-Time (0.18..0.46)
      const ascentT = clamp01((p - 0.18) / 0.2);
      const hangT = clamp01((p - 0.38) / 0.08);
      const ax = lerp(startX, lerp(startX, targetX, 0.52), easeOutCubic(ascentT));
      const ay = lerp(groundY, h * 0.19, easeOutCubic(ascentT)) - Math.sin(hangT * Math.PI) * 10;

      ctx.save();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const st = i / 24;
        const tx = lerp(startX, ax, st) + Math.sin(st * 16 + p * 30) * (18 * (1 - st));
        const ty = lerp(groundY, ay, st);
        if (i === 0) ctx.moveTo(tx, ty);
        else ctx.lineTo(tx, ty);
      }
      ctx.stroke();
      ctx.restore();

      if (p >= 0.35) {
        const flashR = 55 + hangT * 55;
        const grad = ctx.createRadialGradient(ax, ay - 30, 4, ax, ay - 30, flashR);
        grad.addColorStop(0, 'rgba(254, 202, 202, 0.95)');
        grad.addColorStop(0.45, 'rgba(239, 68, 68, 0.72)');
        grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ax, ay - 30, flashR, 0, Math.PI * 2);
        ctx.fill();
      }

      drawArticulatedStickman(ctx, {
        x: ax,
        y: ay,
        facing: dir,
        color: p >= 0.38 ? '#09090B' : resolvedAttackerColor,
        bodyRotation: lerp(-0.35 * dir, Math.PI * 0.78 * dir, easeOutCubic(ascentT)),
        armAngle: -1.1,
        swordLength: 64,
        swordColor: '#FEF2F2',
        swordGlow: '#EF4444',
        swordWidth: 5.5,
      });
    } else if (p < 0.58) {
      // Phase C: Falling-Star Plummet onto Target (0.46..0.58)
      const slamT = easeInQuad((p - 0.46) / 0.12);
      const apexX = lerp(startX, targetX, 0.52);
      const ax = lerp(apexX, targetX - dir * 18, slamT);
      const ay = lerp(h * 0.19, groundY, slamT);

      ctx.save();
      const grad = ctx.createLinearGradient(apexX, h * 0.18, ax, ay);
      grad.addColorStop(0, 'rgba(239, 68, 68, 0)');
      grad.addColorStop(0.6, 'rgba(239, 68, 68, 0.75)');
      grad.addColorStop(1, 'rgba(254, 240, 138, 0.95)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 26;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(apexX, h * 0.18);
      ctx.lineTo(ax, ay - 20);
      ctx.stroke();
      ctx.restore();

      drawArticulatedStickman(ctx, {
        x: ax,
        y: ay,
        facing: dir,
        color: invertBlend > 0.45 ? '#FFFFFF' : resolvedAttackerColor,
        bodyRotation: 0.7 * dir,
        armAngle: 0.45,
        swordLength: 74,
        swordColor: '#FFFFFF',
        swordGlow: '#EF4444',
        swordWidth: 6.5,
      });
    } else {
      // Phase D: Smooth Impact Flash, Energy Dome, Debris & Ground Fissures (0.58..1.0)
      const postT = clamp01((p - 0.58) / 0.42);
      const impactX = targetX - dir * 14;

      if (invertBlend > 0.15) {
        ctx.save();
        ctx.globalAlpha = invertBlend;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 4.5;
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(impactX + Math.cos(a) * 18, groundY - 22 + Math.sin(a) * 18);
          ctx.lineTo(impactX + Math.cos(a) * 185, groundY - 22 + Math.sin(a) * 185);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Jagged red energy dome erupting outward smoothly
      const domeR = 35 + easeOutCubic(postT) * 190;
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - postT * 1.1) * (1 - invertBlend * 0.65));
      const domeGrad = ctx.createRadialGradient(impactX, groundY, 10, impactX, groundY, domeR);
      domeGrad.addColorStop(0, 'rgba(254, 202, 202, 0.85)');
      domeGrad.addColorStop(0.5, 'rgba(239, 68, 68, 0.55)');
      domeGrad.addColorStop(1, 'rgba(127, 29, 29, 0)');
      ctx.fillStyle = domeGrad;
      ctx.beginPath();
      ctx.arc(impactX, groundY, domeR, Math.PI, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#FCA5A5';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      const segs = 16;
      for (let i = 0; i <= segs; i++) {
        const ang = Math.PI + (i / segs) * Math.PI;
        const jag = i % 2 === 0 ? 1.08 : 0.92;
        const rx = impactX + Math.cos(ang) * domeR * jag;
        const ry = groundY + Math.sin(ang) * domeR * jag;
        if (i === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.stroke();
      ctx.restore();

      for (let i = 0; i < 16; i++) {
        const r1 = pseudoRand(i * 3.1);
        const r2 = pseudoRand(i * 7.7);
        const vx = (r1 - 0.5) * 320;
        const vy = -(120 + r2 * 180);
        const dt = postT * 0.9;
        const dx = impactX + vx * dt;
        const dy = groundY - 6 + vy * dt + 260 * dt * dt;
        if (dy <= groundY + 12) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - postT * 0.65);
          ctx.translate(dx, dy);
          ctx.rotate(dt * (4 + i));
          ctx.fillStyle = i % 3 === 0 ? '#7F1D1D' : '#18181B';
          ctx.fillRect(-5, -4, 9 + (i % 4) * 2, 7);
          ctx.restore();
        }
      }

      for (let i = 0; i < 7; i++) {
        const smX = impactX + (i - 3) * 32;
        const smY = groundY - 12 - postT * (38 + (i % 3) * 16);
        ctx.fillStyle = `rgba(39, 39, 42, ${Math.max(0, 0.42 - postT * 0.35)})`;
        ctx.beginPath();
        ctx.arc(smX, smY, 18 + postT * 26, 0, Math.PI * 2);
        ctx.fill();
      }

      drawGroundFissures(ctx, impactX, groundY, 95, invertBlend > 0.5 ? '#09090B' : '#EF4444', 0.9);

      drawArticulatedStickman(ctx, {
        x: impactX - dir * 16,
        y: groundY,
        facing: dir,
        color: invertBlend > 0.45 ? '#FFFFFF' : resolvedAttackerColor,
        crouch: lerp(0.85, 0.32, easeOutCubic(postT)),
        lean: 0.25,
        armAngle: 0.72,
        swordLength: 62,
        swordColor: invertBlend > 0.45 ? '#FFFFFF' : '#FCA5A5',
        swordGlow: '#EF4444',
      });
    }
  }

  // 2. PHANTOM BLITZ (Shadow Dash)
  else if (koId === 'phantom_blitz') {
    const climaxBloom = smoothPulse(p, 0.52, 0.69, 0.96);

    drawSmoothEnvironmentBackdrop({
      ctx,
      w,
      h,
      groundY,
      envBlend,
      climaxBloom,
      topHex: '#090614',
      midHex: '#1B1033',
      botHex: '#090612',
      floorHex: '#140E24',
      lineHex: '#8B5CF6',
      bloomRgb: '168, 85, 247',
      bloomX: targetX,
      bloomY: groundY - 48,
    });

    // Smooth lunar eclipse halo rising in the skybox during blinks & climax
    const eclipseAlpha = envBlend * (0.28 + climaxBloom * 0.55);
    if (eclipseAlpha > 0.02) {
      ctx.save();
      const moonX = lerp(w * 0.5, targetX, 0.35);
      const moonY = h * 0.24;
      const moonR = 46 + climaxBloom * 18;
      const halo = ctx.createRadialGradient(moonX, moonY, moonR * 0.65, moonX, moonY, moonR * 2.2);
      halo.addColorStop(0, `rgba(192, 132, 252, ${eclipseAlpha * 0.6})`);
      halo.addColorStop(0.55, `rgba(124, 58, 237, ${eclipseAlpha * 0.28})`);
      halo.addColorStop(1, 'rgba(124, 58, 237, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(moonX, moonY, moonR * 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(15, 10, 30, ${eclipseAlpha * 0.9})`;
      ctx.beginPath();
      ctx.arc(moonX, moonY, moonR * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const launchT = clamp01((p - 0.74) / 0.24);
    const suspendY = p >= 0.6 && p < 0.74 ? -12 * easeOutCubic((p - 0.6) / 0.14) : 0;
    const defX = clampScreenX(targetX + dir * easeOutCubic(launchT) * knockDist);
    const defY = groundY + suspendY - Math.sin(launchT * Math.PI) * 28;
    drawArticulatedStickman(ctx, {
      x: defX,
      y: defY,
      facing: (dir === 1 ? -1 : 1) as 1 | -1,
      color: launchT > 0 && launchT < 0.35 ? '#E9D5FF' : resolvedDefenderColor,
      knockedOut: launchT,
    });
    if (launchT > 0) {
      drawVictimKoImpactBurst(ctx, defX, defY - 38, launchT, '#A855F7');
    }

    const blink1 = {
      x: clampScreenX(targetX - dir * Math.min(145, w * 0.22)),
      y: groundY - 4,
      crouch: 0.65,
      lean: 0.55,
      armAngle: -0.7,
    };
    const blink2 = {
      x: clampScreenX(targetX + dir * Math.min(82, w * 0.11)),
      y: groundY - 12,
      crouch: 0.45,
      lean: -0.4,
      armAngle: 0.5,
    };
    const blink3 = {
      x: clampScreenX(targetX - dir * Math.min(24, w * 0.04)),
      y: groundY - 115,
      crouch: 0.25,
      lean: 0.65,
      armAngle: 1.1,
    };
    const climaxPos = { x: clampScreenX(targetX - dir * 32), y: groundY };

    if (p < 0.18) {
      const t = p / 0.18;
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = `rgba(76, 29, 149, ${0.32 * t * envBlend})`;
        ctx.beginPath();
        ctx.arc(startX - dir * i * 7, groundY - 22 - (i % 3) * 10, 12 + t * 14, 0, Math.PI * 2);
        ctx.fill();
      }
      drawArticulatedStickman(ctx, {
        x: startX,
        y: groundY,
        facing: dir,
        color: resolvedAttackerColor,
        crouch: 0.75,
        lean: 0.52,
        armAngle: 2.2,
        eyeGlint: Math.sin(t * Math.PI),
        swordLength: 52,
        swordColor: '#DDD6FE',
        swordGlow: '#8B5CF6',
      });
    } else if (p < 0.58) {
      const step = p < 0.31 ? 1 : p < 0.44 ? 2 : 3;
      const pts = [
        { x: startX, y: groundY - 26 },
        { x: blink1.x, y: blink1.y - 26 },
        { x: blink2.x, y: blink2.y - 26 },
        { x: blink3.x, y: blink3.y - 26 },
      ];

      ctx.save();
      for (let i = 0; i < step; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        ctx.strokeStyle = 'rgba(139, 92, 246, 0.78)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();

      if (step >= 1) {
        drawArticulatedStickman(ctx, {
          x: blink1.x,
          y: blink1.y,
          facing: dir,
          color: '#7C3AED',
          alpha: step === 1 ? 0.98 : 0.36,
          crouch: blink1.crouch,
          lean: blink1.lean,
          armAngle: blink1.armAngle,
          swordLength: 56,
          swordColor: '#EDE9FE',
          swordGlow: '#8B5CF6',
        });
      }
      if (step >= 2) {
        drawArticulatedStickman(ctx, {
          x: blink2.x,
          y: blink2.y,
          facing: (dir === 1 ? -1 : 1) as 1 | -1,
          color: '#6D28D9',
          alpha: step === 2 ? 0.98 : 0.44,
          crouch: blink2.crouch,
          lean: blink2.lean,
          armAngle: blink2.armAngle,
          swordLength: 58,
          swordColor: '#FFFFFF',
          swordGlow: '#A78BFA',
        });
      }
      if (step >= 3) {
        drawArticulatedStickman(ctx, {
          x: blink3.x,
          y: blink3.y,
          facing: dir,
          color: resolvedAttackerColor,
          alpha: 0.98,
          crouch: blink3.crouch,
          lean: blink3.lean,
          bodyRotation: 0.45 * dir,
          armAngle: blink3.armAngle,
          swordLength: 64,
          swordColor: '#FFFFFF',
          swordGlow: '#C4B5FD',
        });
      }
    } else {
      const xT = clamp01((p - 0.58) / 0.16);
      const shatterT = clamp01((p - 0.74) / 0.26);

      drawArticulatedStickman(ctx, {
        x: blink3.x,
        y: blink3.y,
        facing: dir,
        color: '#6D28D9',
        alpha: Math.max(0, 0.28 - shatterT * 0.28),
        armAngle: blink3.armAngle,
      });

      if (shatterT < 0.72) {
        const slashLen = 155 * easeOutCubic(xT);
        const slashAlpha = shatterT > 0 ? Math.max(0, 1 - shatterT * 1.55) : 1;
        ctx.save();
        ctx.globalAlpha = slashAlpha;
        ctx.translate(targetX, groundY - 46);
        ctx.shadowColor = '#A855F7';
        ctx.shadowBlur = 24;

        for (const ang of [-Math.PI * 0.23, Math.PI * 0.23]) {
          ctx.save();
          ctx.rotate(ang);
          ctx.strokeStyle = '#C084FC';
          ctx.lineWidth = 11;
          ctx.beginPath();
          ctx.moveTo(-slashLen, 0);
          ctx.lineTo(slashLen, 0);
          ctx.stroke();

          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(-slashLen * 1.06, 0);
          ctx.lineTo(slashLen * 1.06, 0);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }

      if (shatterT > 0) {
        for (let i = 0; i < 20; i++) {
          const ang = (i / 20) * Math.PI * 2 + 0.3;
          const dist = easeOutCubic(shatterT) * (60 + pseudoRand(i * 4.2) * 130);
          const sx = targetX + Math.cos(ang) * dist;
          const sy = groundY - 46 + Math.sin(ang) * dist + shatterT * shatterT * 45;
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - shatterT);
          ctx.translate(sx, sy);
          ctx.rotate(shatterT * 7 + i);
          ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#C4B5FD';
          ctx.beginPath();
          ctx.moveTo(0, -6);
          ctx.lineTo(5, 3);
          ctx.lineTo(-4, 5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      const landX = lerp(climaxPos.x, targetX - dir * 82, easeOutCubic(shatterT));
      drawArticulatedStickman(ctx, {
        x: landX,
        y: groundY,
        facing: dir,
        color: resolvedAttackerColor,
        crouch: lerp(0.25, 0.55, shatterT),
        lean: lerp(0.35, 0.15, shatterT),
        armAngle: lerp(-0.1, 2.35, easeOutCubic(shatterT)),
        offArmAngle: lerp(-0.2, 0.7, shatterT),
        swordLength: 56,
        swordColor: '#F5F3FF',
        swordGlow: '#8B5CF6',
      });
    }
  }

  // 3. SOLAR GUILLOTINE (Golden Arc)
  else if (koId === 'solar_guillotine') {
    const cleaveT = clamp01((p - 0.3) / 0.28);
    const riftT = clamp01((p - 0.56) / 0.44);
    const climaxBloom = smoothPulse(p, 0.38, 0.62, 0.96);

    drawSmoothEnvironmentBackdrop({
      ctx,
      w,
      h,
      groundY,
      envBlend,
      climaxBloom,
      topHex: '#0F172A',
      midHex: '#451A03',
      botHex: '#1C1917',
      floorHex: '#1C1410',
      lineHex: '#F59E0B',
      bloomRgb: '251, 191, 36',
      bloomX: lerp(startX, targetX, 0.55),
      bloomY: groundY * 0.55,
    });

    // Smoothly parting horizon skyline clouds during the golden cleave
    const cloudDrift = easeOutCubic(riftT) * 58;
    ctx.save();
    ctx.fillStyle = `rgba(251, 191, 36, ${0.14 * envBlend})`;
    ctx.beginPath();
    ctx.ellipse(w * 0.3 - cloudDrift, h * 0.28, 120, 26, 0, 0, Math.PI * 2);
    ctx.ellipse(w * 0.72 + cloudDrift, h * 0.22, 140, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Skyline Split Rift (0.56..1.0)
    if (riftT > 0) {
      const riftFade = Math.max(0, 1 - Math.max(0, riftT - 0.45) / 0.55);
      const wallReach = easeOutCubic(clamp01(riftT * 2.2));
      const riftSpan = Math.min(240, w * 0.36);
      ctx.save();
      ctx.globalAlpha = riftFade;
      ctx.shadowColor = '#F59E0B';
      ctx.shadowBlur = 28;
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 22 * (1 - riftT * 0.45);
      ctx.beginPath();
      ctx.moveTo(lerp(startX, targetX, 0.25), h * 0.02);
      ctx.lineTo(lerp(startX, targetX, 0.25) + dir * riftSpan * wallReach, groundY);
      ctx.stroke();

      ctx.strokeStyle = '#FFFBEB';
      ctx.lineWidth = 7 * (1 - riftT * 0.4);
      ctx.beginPath();
      ctx.moveTo(lerp(startX, targetX, 0.25), h * 0.02);
      ctx.lineTo(lerp(startX, targetX, 0.25) + dir * riftSpan * wallReach, groundY);
      ctx.stroke();

      const plasmaX = clampScreenX(lerp(startX + dir * 40, targetX + dir * knockDist, wallReach));
      const pGrad = ctx.createLinearGradient(plasmaX - 65, 0, plasmaX + 65, 0);
      pGrad.addColorStop(0, 'rgba(245, 158, 11, 0)');
      pGrad.addColorStop(0.5, `rgba(254, 243, 199, ${0.88 * riftFade})`);
      pGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = pGrad;
      ctx.fillRect(plasmaX - 65, 0, 130, groundY);
      ctx.restore();
    }

    const defHitT = clamp01((p - 0.58) / 0.26);
    const defX = clampScreenX(targetX + dir * easeOutCubic(defHitT) * knockDist);
    drawArticulatedStickman(ctx, {
      x: defX,
      y: groundY,
      facing: (dir === 1 ? -1 : 1) as 1 | -1,
      color: defHitT > 0 && defHitT < 0.35 ? '#FDE68A' : resolvedDefenderColor,
      knockedOut: defHitT,
    });
    if (defHitT > 0) {
      drawVictimKoImpactBurst(ctx, defX, groundY - 38, defHitT, '#F59E0B');
    }

    const chargeT = clamp01(p / 0.3);
    const fighterX = lerp(startX, startX + dir * 72, easeOutCubic(cleaveT));

    if (p < 0.35) {
      ctx.save();
      ctx.globalAlpha = envBlend;
      for (let i = 0; i < 18; i++) {
        const ang = i * 1.1 + chargeT * 4;
        const rad = (1 - chargeT) * 120 + 18;
        ctx.fillStyle = i % 2 === 0 ? '#FDE68A' : '#F59E0B';
        ctx.beginPath();
        ctx.arc(fighterX + Math.cos(ang) * rad, groundY - 56 + Math.sin(ang) * rad * 0.6, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      const colGrad = ctx.createLinearGradient(fighterX - 35, 0, fighterX + 35, 0);
      colGrad.addColorStop(0, 'rgba(245, 158, 11, 0)');
      colGrad.addColorStop(0.5, `rgba(253, 224, 71, ${0.34 * chargeT})`);
      colGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = colGrad;
      ctx.fillRect(fighterX - 35, 0, 70, groundY);
      ctx.restore();
    }

    if (p >= 0.3 && p < 0.72) {
      const arcAlpha = p < 0.58 ? 0.92 : Math.max(0, 1 - (p - 0.58) / 0.14);
      ctx.save();
      ctx.globalAlpha = arcAlpha;
      ctx.strokeStyle = '#F59E0B';
      ctx.shadowColor = '#FBBF24';
      ctx.shadowBlur = 24;
      ctx.lineWidth = 26;
      ctx.lineCap = 'round';
      const startAng = dir === 1 ? -Math.PI * 0.85 : -Math.PI * 0.15;
      const curAng =
        dir === 1
          ? lerp(startAng, Math.PI * 0.08, easeOutCubic(cleaveT))
          : lerp(startAng, -Math.PI * 1.08, easeOutCubic(cleaveT));
      ctx.beginPath();
      ctx.arc(fighterX, groundY - 46, 138, Math.min(startAng, curAng), Math.max(startAng, curAng));
      ctx.stroke();

      ctx.strokeStyle = '#FFFBEB';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(fighterX, groundY - 46, 146, Math.min(startAng, curAng), Math.max(startAng, curAng));
      ctx.stroke();
      ctx.restore();
    }

    const armAng =
      p < 0.3
        ? lerp(-2.0, -2.35, chargeT)
        : p < 0.58
        ? lerp(-2.35, 0.35, easeInQuad(cleaveT))
        : 0.42;
    const bodyLean = p < 0.3 ? -0.18 : lerp(-0.18, 0.46, easeOutCubic(cleaveT));
    const swordLen = p < 0.3 ? lerp(60, 148, chargeT) : 148;

    drawArticulatedStickman(ctx, {
      x: fighterX,
      y: groundY,
      facing: dir,
      color: resolvedAttackerColor,
      crouch: p >= 0.56 ? 0.32 : 0.18,
      lean: bodyLean,
      legSpread: 22 + cleaveT * 12,
      armAngle: armAng,
      offArmAngle: armAng - 0.15,
      swordLength: swordLen,
      swordColor: '#FEF3C7',
      swordGlow: '#F59E0B',
      swordWidth: 9.5,
      capeFlutter: p >= 0.55 ? p : 0.15,
      capeColor: '#F59E0B',
    });
  }

  // 4. VOID TEMPEST (Abyssal Slash)
  else if (koId === 'void_tempest') {
    const climaxBloom = smoothPulse(p, 0.48, 0.64, 0.96);

    drawSmoothEnvironmentBackdrop({
      ctx,
      w,
      h,
      groundY,
      envBlend,
      climaxBloom,
      topHex: '#070614',
      midHex: '#1E1B4B',
      botHex: '#09071A',
      floorHex: '#110F29',
      lineHex: '#6366F1',
      bloomRgb: '129, 140, 248',
      bloomX: targetX - dir * 24,
      bloomY: groundY - 48,
    });

    // Smooth starfield & swirling void motes in the background
    if (envBlend > 0.1) {
      ctx.save();
      for (let i = 0; i < 20; i++) {
        const sx = pseudoRand(i * 11.7) * w;
        const sy = pseudoRand(i * 6.9) * (groundY - 24);
        const tw = 0.45 + Math.sin(p * 18 + i) * 0.45;
        ctx.fillStyle = i % 2 === 0 ? '#C7D2FE' : '#A78BFA';
        ctx.globalAlpha = envBlend * tw * (0.45 + climaxBloom * 0.45);
        ctx.beginPath();
        ctx.arc(sx, sy, 1.4 + (i % 2) * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    const ringT = clamp01((p - 0.56) / 0.38);
    const defHitT = clamp01((p - 0.54) / 0.28);
    const defX = clampScreenX(targetX + dir * easeOutCubic(defHitT) * knockDist);
    const defY = groundY - Math.sin(defHitT * Math.PI) * 26;
    drawArticulatedStickman(ctx, {
      x: defX,
      y: defY,
      facing: (dir === 1 ? -1 : 1) as 1 | -1,
      color: defHitT > 0 && defHitT < 0.35 ? '#C7D2FE' : resolvedDefenderColor,
      knockedOut: defHitT,
    });
    if (defHitT > 0) {
      drawVictimKoImpactBurst(ctx, defX, defY - 38, defHitT, '#818CF8');
    }

    if (p < 0.2) {
      const t = p / 0.2;
      ctx.save();
      ctx.globalAlpha = envBlend;
      for (let i = 0; i < 16; i++) {
        const ang = i * 0.8 + t * 4;
        const rad = (1 - t) * 95 + 10;
        ctx.fillStyle = i % 2 === 0 ? '#A5B4FC' : '#4338CA';
        ctx.beginPath();
        ctx.arc(startX + Math.cos(ang) * rad, groundY - 12 - Math.abs(Math.sin(ang)) * 32, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      drawArticulatedStickman(ctx, {
        x: startX,
        y: groundY,
        facing: dir,
        color: resolvedAttackerColor,
        crouch: 0.4 + t * 0.35,
        lean: 0.22,
        armAngle: 1.55,
        swordLength: 52,
        swordColor: '#C7D2FE',
        swordGlow: '#6366F1',
      });
    } else if (p < 0.58) {
      const spinT = (p - 0.2) / 0.38;
      const vx = lerp(startX, targetX - dir * 18, easeOutCubic(spinT));

      ctx.save();
      ctx.translate(vx, groundY - 42);
      ctx.rotate(dir * 0.26);
      for (let i = 0; i < 10; i++) {
        const yOff = (i - 4.5) * 11;
        const radiusX = 24 + (9 - i) * 7.5 + Math.sin(p * 42 + i) * 6;
        ctx.strokeStyle = i % 3 === 0 ? '#0F0A1E' : i % 2 === 0 ? '#818CF8' : '#7C3AED';
        ctx.lineWidth = i % 3 === 0 ? 7 : 4;
        ctx.beginPath();
        ctx.ellipse(0, yOff, radiusX, 11, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      drawArticulatedStickman(ctx, {
        x: vx,
        y: groundY,
        facing: dir,
        color: '#E0E7FF',
        alpha: 0.65,
        lean: 0.32,
        armAngle: Math.sin(p * 70) * 1.4,
        swordLength: 62,
        swordColor: '#E0E7FF',
        swordGlow: '#818CF8',
      });
    } else {
      const cx = targetX - dir * 24;
      for (const ringIdx of [0, 1]) {
        const localT = clamp01(ringT * 1.15 - ringIdx * 0.14);
        if (localT <= 0) continue;
        const rx = 28 + easeOutCubic(localT) * (175 + ringIdx * 45);
        const ry = rx * 0.28;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - localT * 1.05);
        ctx.strokeStyle = ringIdx === 0 ? '#A78BFA' : '#6366F1';
        ctx.shadowColor = '#818CF8';
        ctx.shadowBlur = 18;
        ctx.lineWidth = 6 * (1 - localT * 0.5);
        const pieces = 14;
        for (let k = 0; k < pieces; k++) {
          const a0 = (k / pieces) * Math.PI * 2 + localT * 0.4;
          const a1 = a0 + ((Math.PI * 2) / pieces) * (1 - localT * 0.55);
          ctx.beginPath();
          ctx.ellipse(cx, groundY - 42, rx, ry, 0, a0, a1);
          ctx.stroke();
        }
        ctx.restore();
      }

      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const dist = easeOutCubic(ringT) * (80 + pseudoRand(i * 6.3) * 95);
        ctx.fillStyle = i % 2 === 0 ? '#C4B5FD' : '#312E81';
        ctx.globalAlpha = Math.max(0, 1 - ringT);
        ctx.fillRect(cx + Math.cos(ang) * dist, groundY - 42 + Math.sin(ang) * dist * 0.4, 5, 5);
      }
      ctx.globalAlpha = 1;

      const skidX = lerp(cx, cx - dir * 48, easeOutBack(ringT));
      drawArticulatedStickman(ctx, {
        x: skidX,
        y: groundY,
        facing: dir,
        color: resolvedAttackerColor,
        crouch: 0.25,
        lean: -0.14,
        armAngle: lerp(-0.8, 0.25, easeOutCubic(ringT)),
        swordLength: 58,
        swordColor: '#E0E7FF',
        swordGlow: '#6366F1',
      });
    }
  }

  // 5. THUNDER SOVEREIGN (Storm Judgment)
  else {
    const boltT = clamp01((p - 0.54) / 0.34);
    const climaxBloom = smoothPulse(p, 0.46, 0.6, 0.94);
    const smoothFlash = smoothPulse(p, 0.52, 0.57, 0.67) * 0.38;

    drawSmoothEnvironmentBackdrop({
      ctx,
      w,
      h,
      groundY,
      envBlend,
      climaxBloom,
      topHex: '#04121D',
      midHex: '#0E2A3F',
      botHex: '#081421',
      floorHex: '#0D1E2E',
      lineHex: '#06B6D4',
      bloomRgb: '34, 211, 238',
      bloomX: targetX,
      bloomY: groundY * 0.45,
    });

    // Smooth storm cloud bands gliding across upper sky
    if (envBlend > 0.08) {
      ctx.save();
      ctx.fillStyle = `rgba(14, 116, 144, ${0.16 * envBlend * (1 + climaxBloom)})`;
      const drift = p * 44 * dir;
      ctx.beginPath();
      ctx.ellipse(w * 0.28 + drift, h * 0.16, 150, 28, 0, 0, Math.PI * 2);
      ctx.ellipse(w * 0.72 - drift, h * 0.19, 170, 32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (smoothFlash > 0.005) {
      ctx.fillStyle = `rgba(224, 242, 254, ${smoothFlash})`;
      ctx.fillRect(0, 0, w, h);
    }

    const defHitT = clamp01((p - 0.56) / 0.26);
    const defX = clampScreenX(targetX + dir * easeOutCubic(defHitT) * knockDist);
    drawArticulatedStickman(ctx, {
      x: defX,
      y: groundY,
      facing: (dir === 1 ? -1 : 1) as 1 | -1,
      color: defHitT > 0 && defHitT < 0.35 ? '#A5F3FC' : resolvedDefenderColor,
      knockedOut: defHitT,
    });
    if (defHitT > 0) {
      drawVictimKoImpactBurst(ctx, defX, groundY - 38, defHitT, '#22D3EE');
    }

    const dashT = clamp01((p - 0.22) / 0.32);
    const fx = lerp(startX, targetX - dir * 40, easeOutCubic(dashT));

    if (p >= 0.22 && p < 0.72) {
      ctx.save();
      ctx.strokeStyle = '#22D3EE';
      ctx.shadowColor = '#06B6D4';
      ctx.shadowBlur = 18;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(startX, groundY - 36);
      for (let i = 1; i <= 7; i++) {
        const t = i / 7;
        ctx.lineTo(
          lerp(startX, fx, t),
          groundY - 36 + (i % 2 === 0 ? -18 : 16) * (1 - t * 0.4),
        );
      }
      ctx.stroke();
      ctx.restore();
    }

    if (boltT > 0) {
      const boltFade = Math.max(0, 1 - boltT);
      ctx.save();
      ctx.globalAlpha = boltFade;
      ctx.shadowColor = '#22D3EE';
      ctx.shadowBlur = 28;
      ctx.fillStyle = 'rgba(34, 211, 238, 0.35)';
      ctx.fillRect(targetX - 38, 0, 76, groundY);

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(targetX, 0);
      for (let i = 1; i <= 9; i++) {
        const yy = (i / 9) * groundY;
        const jx = targetX + (i % 2 === 0 ? -14 : 14) * (1 - i / 10);
        ctx.lineTo(jx, yy);
      }
      ctx.stroke();
      ctx.restore();

      drawGroundFissures(ctx, targetX, groundY, 85, '#22D3EE', boltFade);
    }

    drawArticulatedStickman(ctx, {
      x: fx,
      y: groundY,
      facing: dir,
      color: resolvedAttackerColor,
      crouch: p < 0.22 ? 0.35 : p >= 0.56 ? 0.2 : 0.45,
      lean: p < 0.56 ? 0.4 : 0.08,
      armAngle: p < 0.22 ? -1.45 : p < 0.56 ? -0.15 : 0.65,
      swordLength: 62,
      swordColor: '#ECFEFF',
      swordGlow: '#06B6D4',
      eyeGlint: p < 0.3 ? 0.9 : 0.3,
    });
  }

  // Cinematic widescreen letterbox bars synced simultaneously for both players (zero bottom player names)
  const barH = Math.round(Math.min(34, h * 0.068) * camera.letterbox);
  if (barH > 0) {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.94)';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);
  }

  // Ultra-clean brief move callout only during opening windup (fades out completely before final shots!)
  const introTitleAlpha = smoothPulse(p, 0.02, 0.12, 0.28);
  if (introTitleAlpha > 0.01) {
    const accent = spec?.accentColor ?? '#F59E0B';
    ctx.save();
    ctx.globalAlpha = clamp01(introTitleAlpha);
    const badgeTop = barH + 10;
    const badgeW = Math.min(w - 28, 250);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(14, badgeTop, badgeW, 40);
    ctx.fillStyle = accent;
    ctx.fillRect(14, badgeTop, 4, 40);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = '#CBD5E1';
    ctx.fillText(`FINAL KO · ${spec?.subtitle.toUpperCase() ?? 'FINISHER'}`, 26, badgeTop + 15);
    ctx.font = '800 14px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(spec?.name ?? 'Final Finisher', 26, badgeTop + 32);
    ctx.restore();
  }

  ctx.restore();
}
