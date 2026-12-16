import React, { useEffect, useRef, useState } from 'react';
import { Dices, ShieldAlert, Sparkles } from 'lucide-react';
import { FinisherViewerRole } from '../game/cinematicFinishers';
import { getDieMaxForSlot, getSkillRollInfo } from '../game/engine';
import { FINAL_KO_DURATION_MS, renderFinalKoScene, resolveFinalKoDirection } from '../game/finalKoRenderer';
import { FinalKoId } from '../game/profileStats';
import { computeStickmanDistanceNormalized } from '../game/proximityAudio';
import { isPack3SignatureFinisher } from '../game/signatureFinishersPack3';
import { ClashOutcome, DiceRollOutcome, GameState, HandClashSnapshot, HandItemKind, SeatId } from '../game/types';
import { soundFx } from '../utils/sound';

interface StickFigureClashCanvasProps {
  gameState: GameState;
  myOnlineSeat: SeatId | null;
  p1DisplayName?: string;
  clashOutcome: ClashOutcome | null;
  isKoBlow?: boolean;
  finalKoId?: FinalKoId | null;
  immediateFinalKo?: boolean;
  soundEnabled: boolean;
  p1Speaking?: boolean;
  p2Speaking?: boolean;
  onStickmanDistanceChange?: (distanceNorm: number, relativeHorizontal: number) => void;
  onFinalKoActiveChange?: (active: boolean) => void;
  onRollDice: (seat: SeatId) => void;
  onComplete: () => void;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  shape: 'line' | 'dot' | 'plus' | 'dust';
}

interface ShockwaveRing {
  x: number;
  y: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  createdAt: number;
  duration: number;
}

interface FloatingLabel {
  x: number;
  y: number;
  text: string;
  subText?: string;
  color: string;
  createdAt: number;
  duration: number;
}

// Stage 2 timing after BOTH players have locked in their dice rolls:
const DIE_REVEAL_STEP_MS = 220; // Stagger multi-dice lock-in (1st -> 2nd -> 3rd)
const POST_ROLL_HOLD_MS = 1000; // Wait 1 full second after both rolled so both see final numbers
const WINDUP_START_MS = 500; // Fun pre-action choreography before throwing/blocking/healing
const THROW_START_MS = 1480;
const CENTER_MEET_MS = 2000;
const IMPACT_MS = 2460;
const FADE_OUT_START_MS = 3700;
const TOTAL_ATTACK_MS = 4050;

// 6 Fun Pre-Action choreographies played before hitting, blocking, or healing
const PREP_ANIM_NAMES = [
  'Blade Flourish',
  'Boxer Shuffle',
  'Acrobatic Flip',
  'Battle Salute',
  'Power Stomp',
  'Gear Clank & Shake',
] as const;

// 6 Normal Hit / Finish Move styles (non-KO hits where sword embeds & defender kneels)
const NORMAL_HIT_ANIM_NAMES = [
  'Vaulting Knee Strike',
  'Cyclone Spin Cut',
  'Sky Uppercut Slam',
  'Anime Dash Cross',
  'Meteor Overhead Crush',
  'Twin-Jab Flurry',
] as const;

// 10 Kill/KO, 10 Defense/Block, and 5 Heal animation style catalogs
const KILL_ANIM_NAMES = [
  'Meteor Cleave',
  'Cyclone Guillotine',
  'Thunder Guillotine',
  'Crimson Cross X',
  'Ground Shatter',
  'Nova Finisher',
  'Shadow Execution',
  'Skyward Uppercut',
  'Piercing Vortex',
  'Solar Judgment',
] as const;

const BLOCK_ANIM_NAMES = [
  'Steel Aegis',
  'Spinning Ward',
  'Mirror Reflect',
  'Bastion Pulse',
  'Ember Parry',
  'Frost Bulwark',
  'Titan Brace',
  'Whirlwind Guard',
  'Prism Fortress',
  'Golden Sanctuary',
] as const;

const HEAL_ANIM_NAMES = [
  'Alchemist Spiral',
  'Verdant Fountain',
  'Elixir Halo',
  'Botanical Bloom',
  'Sacred Tonic',
] as const;

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function drawShieldVariantVfx(
  ctx: CanvasRenderingContext2D,
  shieldX: number,
  shieldY: number,
  facing: 1 | -1,
  variant: number,
  globalTime: number,
  sinceImpactMs: number | null,
) {
  const pulse = 0.8 + 0.2 * Math.sin(globalTime * 0.02);
  const v = ((variant % 10) + 10) % 10;
  const hitT = sinceImpactMs !== null && sinceImpactMs >= 0 ? Math.min(1, sinceImpactMs / 460) : 0;

  ctx.save();
  if (v === 0) {
    // 0: Steel Aegis - cyan dome
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(shieldX, shieldY, 42 * pulse, -Math.PI * 0.45, Math.PI * 0.45, facing === -1);
    ctx.stroke();
  } else if (v === 1) {
    // 1: Spinning Ward - rotating hex ring
    ctx.translate(shieldX, shieldY);
    ctx.rotate(globalTime * 0.008);
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const rx = Math.cos(a) * 38;
      const ry = Math.sin(a) * 38;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.stroke();
  } else if (v === 2) {
    // 2: Mirror Reflect - gold & cyan reflector arc
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(shieldX, shieldY, 44 + hitT * 18, -Math.PI * 0.38, Math.PI * 0.38, facing === -1);
    ctx.stroke();
  } else if (v === 3) {
    // 3: Bastion Pulse - triple concentric wave
    for (let k = 0; k < 3; k++) {
      ctx.strokeStyle = `rgba(37, 99, 235, ${0.7 - k * 0.2})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(shieldX + facing * k * 8, shieldY, (30 + k * 11) * pulse, -Math.PI * 0.42, Math.PI * 0.42, facing === -1);
      ctx.stroke();
    }
  } else if (v === 4) {
    // 4: Ember Parry - fiery gold/blue spark arcs
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.82)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(shieldX, shieldY, 40 * pulse, -Math.PI * 0.5, Math.PI * 0.5, facing === -1);
    ctx.stroke();
  } else if (v === 5) {
    // 5: Frost Bulwark - diamond crystal points
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.9)';
    ctx.lineWidth = 3;
    for (let k = -1; k <= 1; k++) {
      const dy = shieldY + k * 24;
      ctx.beginPath();
      ctx.moveTo(shieldX + facing * 22, dy);
      ctx.lineTo(shieldX + facing * 34, dy - 7);
      ctx.lineTo(shieldX + facing * 46, dy);
      ctx.lineTo(shieldX + facing * 34, dy + 7);
      ctx.closePath();
      ctx.stroke();
    }
  } else if (v === 6) {
    // 6: Titan Brace - heavy vertical rune wall
    ctx.strokeStyle = 'rgba(29, 78, 216, 0.85)';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(shieldX + facing * 22, shieldY - 52);
    ctx.lineTo(shieldX + facing * 22, shieldY + 52);
    ctx.stroke();
  } else if (v === 7) {
    // 7: Whirlwind Guard - dual swirling wind arcs
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.85)';
    ctx.lineWidth = 3.5;
    const spin = (globalTime * 0.01) % (Math.PI * 2);
    ctx.beginPath();
    ctx.arc(shieldX, shieldY, 44, spin, spin + Math.PI * 0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(shieldX, shieldY, 34, spin + Math.PI, spin + Math.PI * 1.7);
    ctx.stroke();
  } else if (v === 8) {
    // 8: Prism Fortress - faceted triangular shield field
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.82)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(shieldX + facing * 42, shieldY);
    ctx.lineTo(shieldX - facing * 12, shieldY - 46);
    ctx.lineTo(shieldX - facing * 12, shieldY + 46);
    ctx.closePath();
    ctx.stroke();
  } else {
    // 9: Golden Sanctuary - royal gold + blue halo shield
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.85)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(shieldX, shieldY, 45 * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHealVariantVfx(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  variant: number,
  healT: number,
  globalTime: number,
) {
  const v = ((variant % 5) + 5) % 5;
  const alpha = Math.max(0, 1 - healT * 0.72);
  const pulse = 0.76 + 0.24 * Math.sin(globalTime * 0.016);

  ctx.save();
  if (v === 0) {
    // 0: Alchemist Spiral - rising emerald rings + aura
    const grad = ctx.createRadialGradient(x, groundY - 102, 12, x, groundY - 102, 92 * pulse);
    grad.addColorStop(0, `rgba(16, 185, 129, ${alpha * 0.45})`);
    grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, groundY - 102, 92 * pulse, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const yRing = groundY - 20 - ((healT * 140 + i * 48) % 140);
      ctx.strokeStyle = `rgba(16, 185, 129, ${alpha * 0.75})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(x, yRing, 38, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (v === 1) {
    // 1: Verdant Fountain - rising vertical stream streaks
    ctx.strokeStyle = `rgba(52, 211, 153, ${alpha * 0.78})`;
    ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      const lx = x + i * 18;
      const topY = groundY - 165 - Math.sin(globalTime * 0.01 + i) * 18;
      ctx.beginPath();
      ctx.moveTo(lx, groundY - 6);
      ctx.lineTo(lx, topY);
      ctx.stroke();
    }
  } else if (v === 2) {
    // 2: Elixir Halo - bright pulsing halo crown & floor ring
    ctx.strokeStyle = `rgba(16, 185, 129, ${alpha * 0.85})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(x, groundY - 196, 30 * pulse, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, groundY - 3, 40 + healT * 42, 8 + healT * 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (v === 3) {
    // 3: Botanical Bloom - 6-petal radiant emerald mandala behind stickman
    ctx.translate(x, groundY - 105);
    ctx.rotate(globalTime * 0.002);
    ctx.fillStyle = `rgba(52, 211, 153, ${alpha * 0.25})`;
    for (let p = 0; p < 6; p++) {
      ctx.save();
      ctx.rotate((p * Math.PI) / 3);
      ctx.beginPath();
      ctx.ellipse(0, -34 * pulse, 12, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    // 4: Sacred Tonic - twin radiant emerald-gold beams
    const grad = ctx.createLinearGradient(0, groundY, 0, groundY - 210);
    grad.addColorStop(0, `rgba(16, 185, 129, ${alpha * 0.38})`);
    grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - 42, groundY - 210, 26, 210);
    ctx.fillRect(x + 16, groundY - 210, 26, 210);
  }
  ctx.restore();
}

function drawKillVariantVfx(
  ctx: CanvasRenderingContext2D,
  targetX: number,
  groundY: number,
  facing: 1 | -1,
  variant: number,
  sinceHitMs: number,
) {
  if (sinceHitMs < 0 || sinceHitMs > 780) return;
  const v = ((variant % 10) + 10) % 10;
  const t = Math.min(1, sinceHitMs / 520);
  const alpha = 1 - t;
  const slashY = groundY - 164;

  ctx.save();
  ctx.lineCap = 'round';
  if (v === 0) {
    // 0: Meteor Cleave - giant downward crimson arc
    ctx.strokeStyle = `rgba(220, 38, 38, ${alpha})`;
    ctx.lineWidth = 9 * (1 - t * 0.4);
    ctx.beginPath();
    ctx.arc(targetX, slashY + 12, 58 + t * 24, -Math.PI * 0.85, Math.PI * 0.1);
    ctx.stroke();
  } else if (v === 1) {
    // 1: Cyclone Guillotine - twin tilted spinning blades
    ctx.translate(targetX, slashY);
    ctx.rotate(t * Math.PI * 1.6);
    ctx.strokeStyle = `rgba(234, 88, 12, ${alpha})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 68, 22, 0.35, 0, Math.PI * 2);
    ctx.stroke();
  } else if (v === 2) {
    // 2: Thunder Guillotine - jagged lightning strike from sky to neck
    ctx.strokeStyle = `rgba(245, 158, 11, ${alpha})`;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(targetX - 24, slashY - 140);
    ctx.lineTo(targetX + 14, slashY - 78);
    ctx.lineTo(targetX - 12, slashY - 38);
    ctx.lineTo(targetX + 6, slashY + 10);
    ctx.stroke();
  } else if (v === 3) {
    // 3: Crimson Cross X - twin bold X blades
    ctx.strokeStyle = `rgba(220, 38, 38, ${alpha})`;
    ctx.lineWidth = 9;
    const r = 52 + t * 28;
    ctx.beginPath();
    ctx.moveTo(targetX - r, slashY - r);
    ctx.lineTo(targetX + r, slashY + r);
    ctx.moveTo(targetX + r, slashY - r);
    ctx.lineTo(targetX - r, slashY + r);
    ctx.stroke();
  } else if (v === 4) {
    // 4: Ground Shatter - jagged crimson earth fissures
    ctx.strokeStyle = `rgba(185, 28, 28, ${alpha})`;
    ctx.lineWidth = 5;
    for (let s = -2; s <= 2; s++) {
      ctx.beginPath();
      ctx.moveTo(targetX + s * 18, groundY);
      ctx.lineTo(targetX + s * 28, groundY - 46 - Math.abs(s) * 14);
      ctx.stroke();
    }
  } else if (v === 5) {
    // 5: Nova Finisher - radial starburst beams
    ctx.strokeStyle = `rgba(245, 158, 11, ${alpha})`;
    ctx.lineWidth = 4.5;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + t * 0.3;
      ctx.beginPath();
      ctx.moveTo(targetX + Math.cos(a) * 18, slashY + Math.sin(a) * 18);
      ctx.lineTo(targetX + Math.cos(a) * (66 + t * 34), slashY + Math.sin(a) * (66 + t * 34));
      ctx.stroke();
    }
  } else if (v === 6) {
    // 6: Shadow Execution - deep indigo + crimson horizontal slash
    ctx.strokeStyle = `rgba(79, 70, 229, ${alpha})`;
    ctx.lineWidth = 10 * (1 - t * 0.4);
    ctx.beginPath();
    ctx.moveTo(targetX - 95, slashY + 8);
    ctx.lineTo(targetX + 95, slashY - 10);
    ctx.stroke();
  } else if (v === 7) {
    // 7: Skyward Uppercut - rising amber-crimson pillar
    ctx.strokeStyle = `rgba(239, 68, 68, ${alpha * 0.9})`;
    ctx.lineWidth = 14 * (1 - t * 0.5);
    ctx.beginPath();
    ctx.moveTo(targetX, groundY - 12);
    ctx.lineTo(targetX - facing * 14, slashY - 110 - t * 40);
    ctx.stroke();
  } else if (v === 8) {
    // 8: Piercing Vortex - triple horizontal spiral ellipses
    ctx.strokeStyle = `rgba(220, 38, 38, ${alpha})`;
    ctx.lineWidth = 4;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.ellipse(targetX + facing * (k - 1) * 16, slashY, 22 + k * 14, 48 - k * 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    // 9: Solar Judgment - twin gold-crimson cross-halos
    ctx.strokeStyle = `rgba(217, 119, 6, ${alpha})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(targetX, slashY, 54 + t * 36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(220, 38, 38, ${alpha})`;
    ctx.beginPath();
    ctx.moveTo(targetX, slashY - 82);
    ctx.lineTo(targetX, slashY + 82);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPrepVfx(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  facing: 1 | -1,
  prepVariant: number,
  prepT: number,
  handKind: HandItemKind,
) {
  if (prepT <= 0 || prepT >= 1) return;
  const v = ((prepVariant % PREP_ANIM_NAMES.length) + PREP_ANIM_NAMES.length) % PREP_ANIM_NAMES.length;
  const alpha = Math.sin(prepT * Math.PI);

  ctx.save();
  ctx.lineCap = 'round';
  if (v === 0) {
    // Blade Flourish / Item Spin glint arc
    const spinX = x + facing * 34;
    const spinY = groundY - 134;
    ctx.strokeStyle =
      handKind === 'heal'
        ? `rgba(16, 185, 129, ${alpha * 0.78})`
        : handKind === 'shield'
        ? `rgba(56, 189, 248, ${alpha * 0.78})`
        : `rgba(245, 158, 11, ${alpha * 0.85})`;
    ctx.lineWidth = 3.5;
    const aStart = prepT * Math.PI * 4;
    ctx.beginPath();
    ctx.arc(spinX, spinY, 26, aStart, aStart + Math.PI * 1.15);
    ctx.stroke();
  } else if (v === 1) {
    // Boxer Shuffle floor speed ticks
    ctx.strokeStyle = `rgba(100, 116, 139, ${alpha * 0.65})`;
    ctx.lineWidth = 2.5;
    for (let i = -1; i <= 1; i += 2) {
      const tickX = x + i * (36 + Math.sin(prepT * Math.PI * 6) * 8);
      ctx.beginPath();
      ctx.moveTo(tickX, groundY - 8);
      ctx.lineTo(tickX + i * 12, groundY - 14);
      ctx.stroke();
    }
  } else if (v === 2) {
    // Acrobatic Flip motion swoosh ring
    const arcY = groundY - 108 - Math.sin(prepT * Math.PI) * 58;
    ctx.strokeStyle = `rgba(245, 158, 11, ${alpha * 0.68})`;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(x, arcY, 52, prepT * Math.PI * 2, prepT * Math.PI * 2 + Math.PI * 1.2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (v === 3) {
    // Battle Salute / Taunt wave arcs near raised hand
    const waveX = x + facing * 42;
    const waveY = groundY - 178;
    ctx.strokeStyle = `rgba(217, 119, 6, ${alpha * 0.85})`;
    ctx.lineWidth = 3;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      ctx.arc(waveX, waveY, 12 + k * 9, -Math.PI * 0.45, Math.PI * 0.25);
      ctx.stroke();
    }
  } else if (v === 4) {
    // Power Stomp ground kinetic wave after mid-stomp
    if (prepT > 0.45) {
      const st = (prepT - 0.45) / 0.55;
      ctx.strokeStyle = `rgba(234, 88, 12, ${(1 - st) * 0.85})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(x, groundY - 1, 20 + st * 48, 5 + st * 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    // Gear Clank & Shake sparks / bubbles
    const cx = x + facing * (handKind === 'heal' ? -24 : 38);
    const cy = groundY - 144;
    ctx.fillStyle =
      handKind === 'heal'
        ? `rgba(16, 185, 129, ${alpha * 0.9})`
        : `rgba(56, 189, 248, ${alpha * 0.9})`;
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + prepT * Math.PI * 2;
      const rad = 14 + Math.sin(prepT * Math.PI * 3) * 8;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawNormalHitVariantVfx(
  ctx: CanvasRenderingContext2D,
  targetX: number,
  groundY: number,
  facing: 1 | -1,
  variant: number,
  sinceHitMs: number,
) {
  if (sinceHitMs < 0 || sinceHitMs > 560) return;
  const v = ((variant % NORMAL_HIT_ANIM_NAMES.length) + NORMAL_HIT_ANIM_NAMES.length) % NORMAL_HIT_ANIM_NAMES.length;
  const t = Math.min(1, sinceHitMs / 480);
  const alpha = 1 - t;
  const slashY = groundY - 126;

  ctx.save();
  ctx.lineCap = 'round';
  if (v === 0) {
    // 0: Vaulting Knee Strike - diagonal crimson arc + amber knee burst
    ctx.strokeStyle = `rgba(220, 38, 38, ${alpha})`;
    ctx.lineWidth = 8.5 * (1 - t * 0.4);
    ctx.beginPath();
    ctx.arc(targetX, slashY + 6, 46 + t * 24, -Math.PI * 0.78, Math.PI * 0.12);
    ctx.stroke();
    ctx.strokeStyle = `rgba(245, 158, 11, ${alpha * 0.9})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(targetX - facing * 48, slashY + 34);
    ctx.lineTo(targetX + facing * 34, slashY - 38);
    ctx.stroke();
  } else if (v === 1) {
    // 1: Cyclone Spin Cut - double rotating vortex rings around torso
    ctx.translate(targetX, slashY);
    ctx.rotate(facing * t * Math.PI * 1.9);
    ctx.strokeStyle = `rgba(234, 88, 12, ${alpha})`;
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 58, 18, 0.32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(220, 38, 38, ${alpha * 0.85})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 44, 15, -0.45, 0, Math.PI * 2);
    ctx.stroke();
  } else if (v === 2) {
    // 2: Sky Uppercut Slam - rising crimson-gold strike pillar
    const grad = ctx.createLinearGradient(0, groundY - 12, 0, slashY - 110);
    grad.addColorStop(0, `rgba(220, 38, 38, ${alpha * 0.9})`);
    grad.addColorStop(1, `rgba(245, 158, 11, ${alpha * 0.1})`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 12 * (1 - t * 0.45);
    ctx.beginPath();
    ctx.moveTo(targetX + facing * 8, groundY - 18);
    ctx.lineTo(targetX - facing * 16, slashY - 96 - t * 32);
    ctx.stroke();
  } else if (v === 3) {
    // 3: Anime Dash Cross - bold twin X slash + horizontal sonic streaks
    ctx.strokeStyle = `rgba(220, 38, 38, ${alpha})`;
    ctx.lineWidth = 8.5 * (1 - t * 0.4);
    const r = 44 + t * 26;
    ctx.beginPath();
    ctx.moveTo(targetX - r, slashY - r * 0.85);
    ctx.lineTo(targetX + r, slashY + r * 0.85);
    ctx.moveTo(targetX + r * 0.8, slashY - r * 0.78);
    ctx.lineTo(targetX - r * 0.8, slashY + r * 0.78);
    ctx.stroke();
    ctx.strokeStyle = `rgba(15, 23, 42, ${alpha * 0.72})`;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(targetX - 88, slashY);
    ctx.lineTo(targetX + 88, slashY);
    ctx.stroke();
  } else if (v === 4) {
    // 4: Meteor Overhead Crush - heavy overhead crescent + ground impact cracks
    ctx.strokeStyle = `rgba(185, 28, 28, ${alpha})`;
    ctx.lineWidth = 9 * (1 - t * 0.4);
    ctx.beginPath();
    ctx.arc(targetX, slashY - 10, 52 + t * 18, -Math.PI * 0.9, -Math.PI * 0.05);
    ctx.stroke();
    ctx.lineWidth = 4;
    for (let s = -2; s <= 2; s++) {
      if (s === 0) continue;
      ctx.beginPath();
      ctx.moveTo(targetX + s * 14, groundY);
      ctx.lineTo(targetX + s * (22 + t * 10), groundY - 26 - Math.abs(s) * 8);
      ctx.stroke();
    }
  } else {
    // 5: Twin-Jab Flurry - three parallel piercing crimson thrust streaks + sparks
    ctx.strokeStyle = `rgba(220, 38, 38, ${alpha})`;
    for (let k = -1; k <= 1; k++) {
      ctx.lineWidth = k === 0 ? 7 : 4.5;
      const yOff = slashY + k * 20;
      const len = 46 + (1 - Math.abs(k)) * 22 + t * 22;
      ctx.beginPath();
      ctx.moveTo(targetX - len, yOff + k * 5);
      ctx.lineTo(targetX + len, yOff - k * 5);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawSwordShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  scale = 1,
  highlightColor?: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  if (highlightColor) {
    ctx.shadowColor = highlightColor;
    ctx.shadowBlur = 14;
  }

  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.lineTo(48, -3.2);
  ctx.lineTo(62, 0);
  ctx.lineTo(48, 3.2);
  ctx.lineTo(0, 4);
  ctx.closePath();
  ctx.fillStyle = '#F1F5F9';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#000000';
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.moveTo(4, -1.4);
  ctx.lineTo(47, -1);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(5, 1.1);
  ctx.lineTo(45, 0.9);
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = '#64748B';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(0, 13);
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#000000';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-16, 0);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#1E293B';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(-18, 0, 3.8, 0, Math.PI * 2);
  ctx.fillStyle = '#000000';
  ctx.fill();

  ctx.restore();
}

function drawPotionShape(ctx: CanvasRenderingContext2D, x: number, y: number, pulsing = false) {
  ctx.save();
  ctx.translate(x, y);

  if (pulsing) {
    ctx.shadowColor = '#10B981';
    ctx.shadowBlur = 18;
  }

  // Flask neck
  ctx.fillStyle = '#E2E8F0';
  ctx.strokeStyle = '#047857';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.rect(-4.5, -16, 9, 8);
  ctx.fill();
  ctx.stroke();

  // Cork stopper
  ctx.fillStyle = '#B45309';
  ctx.beginPath();
  ctx.roundRect(-5.5, -20, 11, 5, 2);
  ctx.fill();

  // Glass bulb
  ctx.beginPath();
  ctx.arc(0, 3, 13.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ECFDF5';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#047857';
  ctx.stroke();

  // Emerald potion liquid inside lower half of flask
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 3, 11, 0.08 * Math.PI, 0.92 * Math.PI);
  ctx.closePath();
  ctx.fillStyle = '#10B981';
  ctx.fill();
  ctx.restore();

  // Specular highlight & heal cross
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(-1.8, 0.5, 3.6, 9);
  ctx.fillRect(-4.5, 3.2, 9, 3.6);

  ctx.restore();
}

function drawShieldShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: 1 | -1,
  options: { glowing?: boolean; cracked?: boolean; crackProgress?: number } = {},
) {
  const { glowing = false, cracked = false, crackProgress = 0 } = options;
  ctx.save();
  ctx.translate(x, y);

  if (glowing) {
    ctx.shadowColor = '#38BDF8';
    ctx.shadowBlur = 18;
  }

  const drawHalf = (sideOffsetY: number, tilt: number, clipSide: 'full' | 'top' | 'bottom') => {
    ctx.save();
    ctx.translate(cracked ? facing * crackProgress * -6 : 0, sideOffsetY);
    ctx.rotate(tilt);

    if (clipSide !== 'full') {
      ctx.beginPath();
      if (clipSide === 'top') {
        ctx.rect(-32, -40, 64, 40);
      } else {
        ctx.rect(-32, 0, 64, 42);
      }
      ctx.clip();
    }

    // Kite shield body
    ctx.beginPath();
    ctx.moveTo(-14, -22);
    ctx.lineTo(14, -22);
    ctx.lineTo(14, 4);
    ctx.quadraticCurveTo(12, 20, 0, 28);
    ctx.quadraticCurveTo(-12, 20, -14, 4);
    ctx.closePath();

    ctx.fillStyle = cracked ? '#93C5FD' : glowing ? '#BFDBFE' : '#3B82F6';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0F172A';
    ctx.stroke();

    // Inner metallic rim + boss
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(-8.5, -16);
    ctx.lineTo(8.5, -16);
    ctx.lineTo(8.5, 2);
    ctx.quadraticCurveTo(7, 13, 0, 19);
    ctx.quadraticCurveTo(-7, 13, -8.5, 2);
    ctx.closePath();
    ctx.fillStyle = '#DBEAFE';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#1D4ED8';
    ctx.stroke();

    // Center shield boss emblem
    ctx.beginPath();
    ctx.arc(0, -2, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#1E40AF';
    ctx.fill();

    if (cracked) {
      // Jagged breach crack line
      ctx.beginPath();
      ctx.moveTo(-14, -4);
      ctx.lineTo(-4, 2);
      ctx.lineTo(5, -5);
      ctx.lineTo(14, 3);
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = '#DC2626';
      ctx.stroke();
    }

    ctx.restore();
  };

  if (cracked && crackProgress > 0) {
    const spread = Math.min(1, crackProgress) * 10;
    drawHalf(-spread, -facing * 0.28 * Math.min(1, crackProgress), 'top');
    drawHalf(spread, facing * 0.34 * Math.min(1, crackProgress), 'bottom');
  } else {
    drawHalf(0, 0, 'full');
  }

  ctx.restore();
}

function drawHandItem(
  ctx: CanvasRenderingContext2D,
  kind: HandItemKind,
  x: number,
  y: number,
  facing: 1 | -1,
  options: {
    healPulse?: boolean;
    swordAngle?: number;
    shieldGlow?: boolean;
    shieldCracked?: boolean;
    shieldCrackProgress?: number;
  },
) {
  if (kind === 'sword') {
    const baseAngle = facing === 1 ? -0.35 : Math.PI + 0.35;
    drawSwordShape(ctx, x, y, options.swordAngle ?? baseAngle, 1.0);
  } else if (kind === 'shield') {
    drawShieldShape(ctx, x, y, facing, {
      glowing: options.shieldGlow,
      cracked: options.shieldCracked,
      crackProgress: options.shieldCrackProgress,
    });
  } else {
    drawPotionShape(ctx, x, y, options.healPulse);
  }
}

function drawStickFigure(
  ctx: CanvasRenderingContext2D,
  params: {
    baseX: number;
    groundY: number;
    facing: 1 | -1;
    name: string;
    stanceLabel: string;
    handKind: HandItemKind;
    globalTime: number;
    attackElapsed: number | null;
    hasThrownSword: boolean;
    windupProgress: number;
    throwProgress: number;
    isHit: boolean;
    hitProgress: number;
    isShieldBlocking: boolean;
    isShieldBroken: boolean;
    shieldCrackProgress: number;
    isHealing: boolean;
    isActiveTurnHighlight: boolean;
    isKilled: boolean;
    isSpeaking?: boolean;
    killVariant?: number;
    normalHitVariant?: number;
    prepVariant?: number;
    blockVariant?: number;
    healVariant?: number;
  },
) {
  const {
    baseX,
    groundY,
    facing,
    name,
    stanceLabel,
    handKind,
    globalTime,
    attackElapsed,
    hasThrownSword,
    windupProgress,
    throwProgress,
    isHit,
    hitProgress,
    isShieldBlocking,
    isShieldBroken,
    shieldCrackProgress,
    isHealing,
    isActiveTurnHighlight,
    isKilled,
    isSpeaking = false,
    killVariant = 0,
    normalHitVariant = 0,
    prepVariant = 0,
    blockVariant = 0,
    healVariant = 0,
  } = params;

  const isSword = handKind === 'sword';
  const hasShield = handKind === 'shield' || handKind === 'heal';
  const hasPotion = handKind === 'heal';

  const isPrepping = windupProgress > 0 && throwProgress === 0 && !isHit;
  const pv = ((prepVariant % PREP_ANIM_NAMES.length) + PREP_ANIM_NAMES.length) % PREP_ANIM_NAMES.length;
  const nv = ((normalHitVariant % NORMAL_HIT_ANIM_NAMES.length) + NORMAL_HIT_ANIM_NAMES.length) % NORMAL_HIT_ANIM_NAMES.length;

  // Fun pre-action offsets before throwing, blocking, or healing
  let prepX = 0;
  let prepJumpY = 0;
  let prepCrouch = 0;
  let prepFlipAngle = 0;
  let prepLean = 0;
  let prepHandSpinAngle: number | null = null;
  let prepTauntArmLift = 0;

  if (isPrepping) {
    const wave = Math.sin(windupProgress * Math.PI);
    if (pv === 0) {
      // 0: Blade Flourish / Item Spin
      prepJumpY = -wave * 10;
      prepLean = -6 * wave * facing;
      prepHandSpinAngle = windupProgress * Math.PI * 4 * facing;
    } else if (pv === 1) {
      // 1: Boxer Shuffle - rhythmic footwork bounce & bob
      prepX = Math.sin(windupProgress * Math.PI * 4) * 14 * facing;
      prepJumpY = -Math.abs(Math.sin(windupProgress * Math.PI * 4)) * 11;
      prepLean = Math.sin(windupProgress * Math.PI * 4) * 9 * facing;
    } else if (pv === 2) {
      // 2: Acrobatic Flip - tucked mid-air somersault
      prepJumpY = -wave * 58;
      prepFlipAngle = windupProgress * Math.PI * 2 * facing;
    } else if (pv === 3) {
      // 3: Battle Salute / Taunt Wave
      prepLean = -12 * wave * facing;
      prepTauntArmLift = wave * 42;
    } else if (pv === 4) {
      // 4: Power Stomp - crouch deep then slam down at midpoint
      prepCrouch = windupProgress < 0.5 ? windupProgress * 36 : (1 - windupProgress) * 28;
      prepJumpY = windupProgress > 0.35 && windupProgress < 0.58 ? -16 * Math.sin(((windupProgress - 0.35) / 0.23) * Math.PI) : 0;
    } else {
      // 5: Gear Clank & Shake - double rhythmic shield pump / potion shake
      const shake = Math.sin(windupProgress * Math.PI * 6);
      prepJumpY = -Math.abs(shake) * 6;
      prepLean = shake * 5 * facing;
      prepTauntArmLift = Math.abs(shake) * 14;
    }
  }

  // Idle turn-wise anticipation bounce while waiting to roll
  const turnBounce =
    isActiveTurnHighlight && attackElapsed === null
      ? Math.abs(Math.sin(globalTime * 0.009)) * -5
      : 0;

  const breath = Math.sin(globalTime * 0.0065) * 2.4;
  const hitRecoil = isHit ? Math.sin(Math.min(1, hitProgress) * Math.PI) * 28 * -facing : 0;
  // Subtle lift bounce on uppercut / vault normal finishers before kneeling
  const normalHitLift =
    isHit && !isKilled && (nv === 0 || nv === 2) && hitProgress < 0.45
      ? -Math.sin((hitProgress / 0.45) * Math.PI) * (nv === 2 ? 24 : 14)
      : 0;
  const windupPull =
    isSword && windupProgress > 0 && throwProgress === 0 && pv !== 2
      ? -8 * windupProgress * facing
      : 0;
  const lunge =
    isSword && throwProgress > 0 && throwProgress < 1
      ? Math.sin(throwProgress * Math.PI) * 26 * facing
      : isShieldBlocking
      ? -8 * facing
      : 0;

  const x = baseX + hitRecoil + windupPull + lunge + prepX;
  const stanceDrop = (isSword && throwProgress > 0 && throwProgress < 0.75 ? 6 : 0) + prepCrouch;
  const kneelDrop = isHit ? Math.min(1, hitProgress) * 28 : 0;

  const hipY = groundY - 72 + breath * 0.4 + stanceDrop + kneelDrop * 0.42 + prepJumpY + turnBounce + normalHitLift;
  const shoulderY = groundY - 142 + breath + stanceDrop + kneelDrop * 0.72 + prepJumpY + turnBounce + normalHitLift;
  const headY = groundY - 172 + breath + stanceDrop + (isKilled ? 0 : kneelDrop) + prepJumpY + turnBounce + normalHitLift;

  const torsoLean = isHit
    ? -22 * facing
    : isSword && throwProgress > 0 && throwProgress < 0.75
    ? 16 * facing
    : isPrepping
    ? prepLean
    : hasShield
    ? -4 * facing
    : 3 * facing;

  // Turn highlight glow on floor during turn-wise rolling
  if (isActiveTurnHighlight) {
    ctx.save();
    const pulse = 0.7 + 0.3 * Math.sin(globalTime * 0.008);
    ctx.strokeStyle = `rgba(217, 119, 6, ${0.55 * pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, groundY + 1, 44, 7.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Playful pre-action VFX behind stick figure
  if (isPrepping) {
    drawPrepVfx(ctx, x, groundY, facing, pv, windupProgress, handKind);
  }

  // 10 distinct Shield Block defensive aura variants
  if (isShieldBlocking) {
    const sinceBlockMs = attackElapsed !== null ? attackElapsed - IMPACT_MS : null;
    drawShieldVariantVfx(ctx, x + 28 * facing, groundY - 118, facing, blockVariant, globalTime, sinceBlockMs);
  }

  // 5 distinct Heal aura variants behind stick figure
  if (isHealing && attackElapsed !== null && attackElapsed >= POST_ROLL_HOLD_MS && attackElapsed <= 3100) {
    const healT = (attackElapsed - POST_ROLL_HOLD_MS) / 1800;
    drawHealVariantVfx(ctx, x, groundY, healVariant, healT, globalTime);
  }

  // Ground shadow oval (shrinks slightly when jumping/flipping)
  const airScale = Math.max(0.55, 1 + prepJumpY / 120);
  ctx.save();
  ctx.fillStyle = `rgba(0, 0, 0, ${0.13 * airScale})`;
  ctx.beginPath();
  ctx.ellipse(x, groundY + 1, 34 * airScale, 5.5 * airScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const shX = x + torsoLean;
  const hdX = x + torsoLean * 1.25;

  // Optional full-body flip transform for Acrobatic Flip prep
  const flipPivotX = x;
  const flipPivotY = (hipY + shoulderY) * 0.5;
  ctx.save();
  if (prepFlipAngle !== 0) {
    ctx.translate(flipPivotX, flipPivotY);
    ctx.rotate(prepFlipAngle);
    ctx.translate(-flipPivotX, -flipPivotY);
  }

  // Bold solid black stick figure
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#FFFFFF';
  ctx.lineWidth = 5.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const shuffleFeetOffset = isPrepping && pv === 1 ? Math.sin(windupProgress * Math.PI * 4) * 10 * facing : 0;
  const stompLegLift =
    isPrepping && pv === 4 && windupProgress < 0.55
      ? Math.sin((windupProgress / 0.55) * Math.PI) * 18
      : 0;

  const frontFootX =
    x +
    (28 + (isSword && throwProgress > 0 && throwProgress < 0.8 ? 10 : 0) + (isHit ? 14 : 0)) * facing +
    shuffleFeetOffset;
  const backFootX = x - (28 + (isHit ? 10 : 0)) * facing - shuffleFeetOffset * 0.8;
  const frontKneeX = x + (22 + (isHit ? 12 : 0)) * facing + shuffleFeetOffset * 0.6;
  const backKneeX = x - (18 + (isHit ? 12 : 0)) * facing - shuffleFeetOffset * 0.5;
  const kneeY = groundY - (isHit ? 20 : 36) + stanceDrop * 0.5 + prepJumpY + turnBounce + normalHitLift;
  const footBaseY = groundY + prepJumpY + turnBounce + normalHitLift;

  ctx.beginPath();
  ctx.moveTo(x, hipY);
  ctx.lineTo(backKneeX, kneeY);
  ctx.lineTo(backFootX, footBaseY);
  ctx.moveTo(x, hipY);
  ctx.lineTo(frontKneeX, kneeY - stompLegLift * 0.5);
  ctx.lineTo(frontFootX, footBaseY - stompLegLift);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x, hipY);
  ctx.lineTo(shX, shoulderY);
  ctx.stroke();

  if (isHit && isKilled && hitProgress > 0) {
    // KO blow cuts the head clean off with 10 distinct finisher arcs!
    const hT = Math.min(1, hitProgress * 1.35);
    const arcBoost = (killVariant % 3) * 14;
    const spinBoost = 1.8 + (killVariant % 4) * 0.45;
    const fallX = hdX - facing * hT * (40 + (killVariant % 3) * 12);
    const fallY = headY - Math.sin(hT * Math.PI) * (42 + arcBoost) + hT * hT * (126 + arcBoost * 0.4);
    const rot = -facing * hT * Math.PI * spinBoost;

    ctx.save();
    ctx.translate(fallX, fallY);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.arc(0, 0, 20.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 5.2;
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(shX, shoulderY - 4, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = '#EF4444';
    ctx.fill();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.stroke();
  } else {
    if (isSpeaking) {
      // Subtle animated concentric soundwave rings pulsing around the speaking stickman's head
      ctx.save();
      for (let r = 0; r < 2; r++) {
        const wavePhase = ((globalTime * 0.0022 + r * 0.5) % 1);
        const radius = 24 + wavePhase * 22;
        const alpha = (1 - wavePhase) * 0.65;
        ctx.strokeStyle = `rgba(16, 185, 129, ${alpha})`;
        ctx.lineWidth = 2.6 - wavePhase * 1.1;
        ctx.beginPath();
        ctx.arc(hdX, headY, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(hdX, headY, 20.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Enemy sword stuck deep into torso (or neck/head line on KO blow!)
  if (isHit && hitProgress > 0) {
    const swordStuckAngle = facing === 1 ? Math.PI - 0.32 : 0.32;
    const swordStuckX = shX + facing * 34;
    const swordStuckY = shoulderY + (isKilled ? -18 : 14);
    drawSwordShape(ctx, swordStuckX, swordStuckY, swordStuckAngle, 1.08, '#EF4444');
  }

  let frontExtend = 34 * facing;
  let frontLift = 4;
  if (isPrepping && pv === 3) {
    // Battle Salute / Taunt Wave raises front arm high & beckons
    frontExtend = (32 + Math.sin(windupProgress * Math.PI * 4) * 8) * facing;
    frontLift = -prepTauntArmLift;
  } else if (isPrepping && pv === 5) {
    // Gear Clank pumps front shield/sword twice
    frontExtend = (38 + Math.sin(windupProgress * Math.PI * 6) * 8) * facing;
    frontLift = -8 - prepTauntArmLift;
  } else if (isSword && windupProgress > 0 && throwProgress === 0) {
    frontExtend = (34 - 24 * Math.sin(windupProgress * Math.PI)) * facing;
    frontLift = -16 * Math.sin(windupProgress * Math.PI);
  } else if (isSword && throwProgress > 0 && throwProgress < 0.9) {
    frontExtend = 56 * facing;
    frontLift = -10;
  } else if (hasShield && !isHit) {
    frontExtend = 40 * facing;
    frontLift = isShieldBlocking ? -14 : -6;
  } else if (isHit) {
    frontExtend = 18 * facing;
    frontLift = -18;
  }

  const backExtend = -28 * facing;
  const backLift = hasPotion
    ? isPrepping && pv === 5
      ? -28 - Math.abs(Math.sin(windupProgress * Math.PI * 6)) * 12
      : attackElapsed !== null && attackElapsed >= POST_ROLL_HOLD_MS
      ? -30
      : -12
    : isSword && throwProgress > 0 && throwProgress < 0.85
    ? 16
    : 10;

  const frontHandX = shX + frontExtend;
  const frontHandY = shoulderY + frontLift;
  const backHandX = shX + backExtend;
  const backHandY = shoulderY + backLift;

  ctx.beginPath();
  ctx.moveTo(shX, shoulderY + 5);
  ctx.lineTo(shX + frontExtend * 0.52, shoulderY + 18 + frontLift * 0.35);
  ctx.lineTo(frontHandX, frontHandY);

  ctx.moveTo(shX, shoulderY + 5);
  ctx.lineTo(shX + backExtend * 0.52, shoulderY + 18 + backLift * 0.35);
  ctx.lineTo(backHandX, backHandY);
  ctx.stroke();
  ctx.restore();

  // Hand equipment:
  // - Attack ('sword'): holds Sword until thrown
  // - Block ('shield'): holds Shield in front hand (glowing on block, cracked if penetrated)
  // - Heal ('heal'): holds BOTH Shield in front hand AND Potion flask in other hand!
  if (isSword && !hasThrownSword) {
    const baseSwordAngle = facing === 1 ? -0.24 : Math.PI + 0.24;
    const swordAngle =
      prepHandSpinAngle !== null
        ? baseSwordAngle + prepHandSpinAngle
        : windupProgress > 0 && throwProgress === 0
        ? facing === 1
          ? -1.1 * windupProgress - 0.25
          : Math.PI + 1.1 * windupProgress + 0.25
        : baseSwordAngle;
    drawHandItem(ctx, 'sword', frontHandX, frontHandY, facing, { swordAngle });
  }
  if (hasShield && (!isShieldBroken || shieldCrackProgress < 1)) {
    const shieldShakeY = isPrepping && pv === 0 ? -Math.sin(windupProgress * Math.PI * 2) * 10 : 0;
    drawHandItem(ctx, 'shield', frontHandX, frontHandY - 2 + shieldShakeY, facing, {
      shieldGlow: isShieldBlocking,
      shieldCracked: isShieldBroken,
      shieldCrackProgress,
    });
  }
  if (hasPotion) {
    const potionBobY = isPrepping && (pv === 0 || pv === 5) ? -Math.abs(Math.sin(windupProgress * Math.PI * 4)) * 12 : 0;
    drawHandItem(ctx, 'heal', backHandX, backHandY + potionBobY, facing, {
      healPulse: isHealing && attackElapsed !== null && attackElapsed >= POST_ROLL_HOLD_MS,
    });
  }

  ctx.restore();

  const standingHeadY = groundY - 172 + breath + stanceDrop;

  // Player Gamertag above head (upright & steady even during flip!)
  ctx.save();
  ctx.font = '900 19px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#000000';
  ctx.fillText(name, hdX, Math.min(headY, standingHeadY) - 30);

  // Chosen skill + formula neatly below ground line
  ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.fillStyle = '#334155';
  ctx.textBaseline = 'top';
  ctx.fillText(stanceLabel, baseX, groundY + 14);
  ctx.restore();

  return {
    headX: hdX,
    headY: standingHeadY,
    frontHandX,
    frontHandY,
    torsoY: groundY - 115,
  };
}

function drawSingleDieSlot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  label: string,
  state: 'waiting' | 'spinning' | 'locked' | 'bonus',
  highlight: 'win' | 'lose' | 'tie' | 'neutral',
  globalTime: number,
) {
  ctx.save();
  ctx.translate(x, y);
  if (state === 'spinning') {
    ctx.rotate(Math.sin(globalTime * 0.055) * 0.14);
    ctx.scale(1.06, 1.06);
  }

  const r = 10;
  ctx.shadowColor = 'rgba(15, 23, 42, 0.12)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;

  ctx.beginPath();
  ctx.roundRect(-size / 2, -size / 2, size, size, r);
  if (state === 'waiting') {
    ctx.fillStyle = '#F8FAFC';
  } else if (state === 'bonus') {
    ctx.fillStyle = '#FFFBEB';
  } else if (state === 'locked' && highlight === 'win') {
    ctx.fillStyle = '#FEF3C7';
  } else if (state === 'locked' && highlight === 'tie') {
    ctx.fillStyle = '#FEF9C3';
  } else {
    ctx.fillStyle = '#FFFFFF';
  }
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.lineWidth = state === 'waiting' ? 2 : 3;
  if (state === 'waiting') {
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = '#94A3B8';
  } else if (state === 'bonus') {
    ctx.strokeStyle = '#F59E0B';
  } else if (state === 'spinning') {
    ctx.strokeStyle = '#D97706';
  } else if (highlight === 'win') {
    ctx.strokeStyle = '#D97706';
  } else if (highlight === 'tie') {
    ctx.strokeStyle = '#CA8A04';
  } else if (highlight === 'lose') {
    ctx.strokeStyle = '#94A3B8';
  } else {
    ctx.strokeStyle = '#0F172A';
  }
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = `900 ${Math.round(size * 0.5)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle =
    state === 'waiting'
      ? '#94A3B8'
      : highlight === 'win' || state === 'bonus'
      ? '#B45309'
      : highlight === 'tie'
      ? '#A16207'
      : highlight === 'lose'
      ? '#475569'
      : '#0F172A';
  ctx.fillText(label, 0, 1);
  ctx.restore();
}

function drawMultiDiceTray(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  dieMaxes: number[],
  dicePoolLabel: string,
  roll: DiceRollOutcome | null,
  isSpinning: boolean,
  isActiveSeat: boolean,
  highlight: 'win' | 'lose' | 'tie' | 'neutral',
  globalTime: number,
  revealElapsedMs: number | null,
) {
  const safeMaxes = dieMaxes.length > 0 ? dieMaxes : [6];
  const tick = Math.floor(globalTime / 55);
  const diceValues: Array<{
    label: string;
    capTag: string;
    isBonus: boolean;
    slotState: 'waiting' | 'spinning' | 'locked' | 'bonus';
  }> = [];

  let allSlotsRevealed = Boolean(roll);

  if (roll) {
    roll.baseDice.forEach((d, idx) => {
      const slotMax = safeMaxes[idx] ?? getDieMaxForSlot(idx);
      const revealed = revealElapsedMs === null || revealElapsedMs >= idx * DIE_REVEAL_STEP_MS;
      if (!revealed) allSlotsRevealed = false;
      diceValues.push({
        label: revealed ? String(d) : String(((tick + idx * 2) % slotMax) + 1),
        capTag: `1–${slotMax}`,
        isBonus: false,
        slotState: revealed ? 'locked' : 'spinning',
      });
    });
    const baseLen = roll.baseDice.length;
    const bonusMax = baseLen === 1 ? 6 : getDieMaxForSlot(baseLen);
    roll.bonusDice.forEach((b, bIdx) => {
      const slotIdx = baseLen + bIdx;
      const revealed = revealElapsedMs === null || revealElapsedMs >= slotIdx * DIE_REVEAL_STEP_MS;
      if (!revealed) allSlotsRevealed = false;
      diceValues.push({
        label: revealed ? `+${b}` : `+${((tick + slotIdx * 2) % bonusMax) + 1}`,
        capTag: `1–${bonusMax}`,
        isBonus: true,
        slotState: revealed ? 'bonus' : 'spinning',
      });
    });
  } else {
    allSlotsRevealed = false;
    safeMaxes.forEach((slotMax, idx) => {
      diceValues.push({
        label: isSpinning ? String(((tick + idx * 2) % slotMax) + 1) : '?',
        capTag: `1–${slotMax}`,
        isBonus: false,
        slotState: isSpinning ? 'spinning' : 'waiting',
      });
    });
  }

  const slotSize = diceValues.length >= 4 ? 42 : 48;
  const gap = 8;
  const totalW = diceValues.length * slotSize + (diceValues.length - 1) * gap;
  const startX = centerX - totalW / 2 + slotSize / 2;

  diceValues.forEach((d, idx) => {
    const sx = startX + idx * (slotSize + gap);
    drawSingleDieSlot(ctx, sx, centerY, slotSize, d.label, d.slotState, highlight, globalTime);

    // Compact stepped range label directly beneath each die (e.g. 1–6, 1–5, 1–4)
    ctx.save();
    ctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = d.isBonus ? '#B45309' : d.slotState === 'waiting' ? '#64748B' : '#334155';
    ctx.fillText(d.capTag, sx, centerY + slotSize / 2 + 5);
    ctx.restore();
  });

  // Total badge right above the individual dice slots
  ctx.save();
  ctx.font = '900 13px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  if (roll && allSlotsRevealed) {
    ctx.fillStyle =
      highlight === 'win'
        ? '#B45309'
        : highlight === 'tie'
        ? '#A16207'
        : '#0F172A';
    const extras: string[] = [];
    if (roll.flatBonus > 0) extras.push(`+${roll.flatBonus}`);
    if (roll.pairDoubled) extras.push('Pair!');
    const extraTxt = extras.length > 0 ? ` (${extras.join(' ')})` : '';
    ctx.fillText(`TOTAL: ${roll.rawDamage}${extraTxt}`, centerX, centerY - slotSize / 2 - 8);
  } else if (isSpinning || (roll && !allSlotsRevealed)) {
    ctx.fillStyle = '#D97706';
    ctx.fillText(`ROLLING ${dicePoolLabel}...`, centerX, centerY - slotSize / 2 - 8);
  } else {
    ctx.fillStyle = isActiveSeat ? '#B45309' : '#64748B';
    ctx.fillText(
      isActiveSeat ? `YOUR ROLL (${dicePoolLabel})` : `WAITING (${dicePoolLabel})`,
      centerX,
      centerY - slotSize / 2 - 8,
    );
  }
  ctx.restore();
}

export const StickFigureClashCanvas: React.FC<StickFigureClashCanvasProps> = ({
  gameState,
  myOnlineSeat,
  p1DisplayName,
  clashOutcome,
  isKoBlow = false,
  finalKoId = null,
  immediateFinalKo = false,
  soundEnabled,
  p1Speaking = false,
  p2Speaking = false,
  onStickmanDistanceChange,
  onFinalKoActiveChange,
  onRollDice,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onRollDiceRef = useRef(onRollDice);
  onRollDiceRef.current = onRollDice;
  const onDistanceRef = useRef(onStickmanDistanceChange);
  onDistanceRef.current = onStickmanDistanceChange;
  const onFinalKoActiveRef = useRef(onFinalKoActiveChange);
  onFinalKoActiveRef.current = onFinalKoActiveChange;

  const [fadeOpacity, setFadeOpacity] = useState(0);
  const [spinningSeat, setSpinningSeat] = useState<SeatId | null>(null);
  const [countdownText, setCountdownText] = useState<string>('');
  const [isFinalKoActive, setIsFinalKoActive] = useState(Boolean(immediateFinalKo && finalKoId));

  useEffect(() => {
    if (immediateFinalKo && finalKoId) {
      onFinalKoActiveRef.current?.(true);
    }
    return () => {
      onFinalKoActiveRef.current?.(false);
    };
  }, [finalKoId, immediateFinalKo]);

  const p1Info = getSkillRollInfo(gameState, 'p1');
  const p2Info = getSkillRollInfo(gameState, 'p2');
  const p1Roll = gameState.clashRolls.p1 ?? clashOutcome?.p1Roll ?? null;
  const p2Roll = gameState.clashRolls.p2 ?? clashOutcome?.p2Roll ?? null;
  const bothRolled = Boolean(p1Roll && p2Roll && clashOutcome);

  const rawP1Name = gameState.players.p1.name?.trim() || '';
  const resolvedP1Name =
    rawP1Name && rawP1Name !== 'Player 1' && rawP1Name !== 'Player'
      ? rawP1Name
      : p1DisplayName?.trim() || rawP1Name || 'Player 1';
  const resolvedP2Name = gameState.players.p2.name?.trim() || 'Player 2';

  const liveRef = useRef({
    gameState,
    myOnlineSeat,
    p1Name: resolvedP1Name,
    p2Name: resolvedP2Name,
    clashOutcome,
    p1Info,
    p2Info,
    p1Roll,
    p2Roll,
    isKoBlow,
    finalKoId,
    immediateFinalKo,
    soundEnabled,
    p1Speaking,
    p2Speaking,
    spinningSeat,
  });
  liveRef.current = {
    gameState,
    myOnlineSeat,
    p1Name: resolvedP1Name,
    p2Name: resolvedP2Name,
    clashOutcome,
    p1Info,
    p2Info,
    p1Roll,
    p2Roll,
    isKoBlow,
    finalKoId,
    immediateFinalKo,
    soundEnabled,
    p1Speaking,
    p2Speaking,
    spinningSeat,
  };

  const attackStartedAtRef = useRef<number | null>(null);
  const p1RevealStartedAtRef = useRef<number | null>(null);
  const p2RevealStartedAtRef = useRef<number | null>(null);
  const sparksRef = useRef<Spark[]>([]);
  const ringsRef = useRef<ShockwaveRing[]>([]);
  const floatLabelsRef = useRef<FloatingLabel[]>([]);
  const flagsRef = useRef({
    diceLocked: false,
    throwDust: false,
    centerBurst: false,
    impactBurst: false,
    finalKoEntered: false,
    finalKoWindupSfx: false,
    fadeOutStarted: false,
  });

  const triggerComplete = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  };

  const triggerSeatRoll = (seat: SeatId) => {
    if (spinningSeat) return;
    const count = seat === 'p1' ? p1Info.diceCount : p2Info.diceCount;
    if (soundEnabled) soundFx.playDiceRoll(count);
    setSpinningSeat(seat);
    window.setTimeout(() => {
      setSpinningSeat(null);
      onRollDiceRef.current(seat);
    }, 380);
  };

  // Auto-roll P2 after P1 rolls in Robot AI / Demo Tutor modes
  useEffect(() => {
    if (
      gameState.phase !== 'clash_roll' ||
      gameState.clashRollSeat !== 'p2' ||
      gameState.clashRolls.p2 !== null ||
      (gameState.mode !== 'ai' && gameState.mode !== 'demo') ||
      spinningSeat !== null
    ) {
      return;
    }
    const waitTimer = window.setTimeout(() => {
      if (liveRef.current.soundEnabled) {
        soundFx.playDiceRoll(liveRef.current.p2Info.diceCount);
      }
      setSpinningSeat('p2');
      window.setTimeout(() => {
        setSpinningSeat(null);
        onRollDiceRef.current('p2');
      }, 420);
    }, 520);

    return () => window.clearTimeout(waitTimer);
  }, [gameState.clashRollSeat, gameState.clashRolls.p2, gameState.mode, gameState.phase, spinningSeat]);

  // Brief 1-second countdown label when both players finish rolling before attack launches
  useEffect(() => {
    if (!bothRolled || !clashOutcome) {
      setCountdownText('');
      return;
    }
    setCountdownText(
      `Both Rolled: ${clashOutcome.p1Roll.rawDamage} vs ${clashOutcome.p2Roll.rawDamage} — Attacking in 1s...`,
    );
    const t = window.setTimeout(() => {
      setCountdownText('');
    }, POST_ROLL_HOLD_MS);
    return () => window.clearTimeout(t);
  }, [bothRolled, clashOutcome]);

  // Continuous 60fps canvas loop covering Stage 1 (turn-wise rolls) + Stage 2 (1s hold + attack)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const fadeInRaf = requestAnimationFrame(() => setFadeOpacity(1));
    let lastFrameTime = performance.now();
    let rafId = 0;

    const spawnBurst = (
      x: number,
      y: number,
      count: number,
      colors: string[],
      speedMin: number,
      speedMax: number,
      shape: 'line' | 'dot' | 'plus' = 'line',
    ) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = speedMin + Math.random() * (speedMax - speedMin);
        sparksRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (shape === 'plus' ? 40 : 0),
          size: shape === 'line' ? 10 + Math.random() * 12 : 4 + Math.random() * 4,
          color: colors[i % colors.length],
          life: 0,
          maxLife: 420 + Math.random() * 340,
          shape,
        });
      }
    };

    const spawnDust = (x: number, groundY: number, dir: -1 | 1, count = 8) => {
      for (let i = 0; i < count; i++) {
        sparksRef.current.push({
          x: x + (Math.random() - 0.5) * 20,
          y: groundY - 3 - Math.random() * 6,
          vx: dir * (40 + Math.random() * 95),
          vy: -20 - Math.random() * 55,
          size: 4 + Math.random() * 6,
          color: '#94A3B8',
          life: 0,
          maxLife: 340 + Math.random() * 240,
          shape: 'dust',
        });
      }
    };

    const spawnHealParticles = (x: number, groundY: number) => {
      for (let i = 0; i < 18; i++) {
        sparksRef.current.push({
          x: x + (Math.random() - 0.5) * 86,
          y: groundY - 18 - Math.random() * 115,
          vx: (Math.random() - 0.5) * 20,
          vy: -55 - Math.random() * 65,
          size: 8 + Math.random() * 6,
          color: i % 2 === 0 ? '#10B981' : '#34D399',
          life: 0,
          maxLife: 900 + Math.random() * 420,
          shape: 'plus',
        });
      }
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = window.innerWidth;
      const height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const render = (now: number) => {
      const dt = Math.min(50, now - lastFrameTime) / 1000;
      lastFrameTime = now;

      const {
        gameState: gs,
        myOnlineSeat: seatOnline,
        p1Name: liveP1Name,
        p2Name: liveP2Name,
        clashOutcome: clash,
        p1Info: info1,
        p2Info: info2,
        p1Roll: roll1,
        p2Roll: roll2,
        isKoBlow: koFlag,
        finalKoId: activeFinalKoId,
        immediateFinalKo: instantFinalKo,
        soundEnabled: sfxEnabled,
        p1Speaking: p1VoiceActive,
        p2Speaking: p2VoiceActive,
        spinningSeat: activeSpinSeat,
      } = liveRef.current;

      const width = window.innerWidth;
      const height = window.innerHeight;
      const groundY = Math.round(height * 0.74);
      const p1X = Math.round(width * 0.24);
      const p2X = Math.round(width * 0.76);
      const centerX = Math.round(width * 0.5);
      const flightY = groundY - 126;

      // Track per-seat stepped die reveal timestamps when rolls lock in
      if (roll1 && p1RevealStartedAtRef.current === null) {
        p1RevealStartedAtRef.current = now;
      } else if (!roll1) {
        p1RevealStartedAtRef.current = null;
      }
      if (roll2 && p2RevealStartedAtRef.current === null) {
        p2RevealStartedAtRef.current = now;
      } else if (!roll2) {
        p2RevealStartedAtRef.current = null;
      }

      const p1RevealElapsed =
        p1RevealStartedAtRef.current !== null ? now - p1RevealStartedAtRef.current : null;
      const p2RevealElapsed =
        p2RevealStartedAtRef.current !== null ? now - p2RevealStartedAtRef.current : null;

      const p1RevealDuration = roll1
        ? Math.max(0, (roll1.baseDice.length + roll1.bonusDice.length - 1) * DIE_REVEAL_STEP_MS)
        : 0;
      const p2RevealDuration = roll2
        ? Math.max(0, (roll2.baseDice.length + roll2.bonusDice.length - 1) * DIE_REVEAL_STEP_MS)
        : 0;

      const p1Revealed = Boolean(roll1 && p1RevealElapsed !== null && p1RevealElapsed >= p1RevealDuration);
      const p2Revealed = Boolean(roll2 && p2RevealElapsed !== null && p2RevealElapsed >= p2RevealDuration);

      // Latch attack timeline once BOTH rolls exist and finish their stepped die lock-in (or immediately for instant KO triggers)
      if (clash && (instantFinalKo || (p1Revealed && p2Revealed)) && attackStartedAtRef.current === null) {
        attackStartedAtRef.current = now;
      }

      const attackElapsed =
        attackStartedAtRef.current !== null ? now - attackStartedAtRef.current : null;

      // If this is a match-winning Final KO blow, smoothly transition environment right after dice reveal!
      // Direction rule: if right player (p2) gets killed -> left (p1) performs; if left (p1) gets killed -> right (p2) performs.
      const finalKoDir =
        activeFinalKoId && clash
          ? resolveFinalKoDirection({
              p1Hp: gs.players.p1.hp,
              p2Hp: gs.players.p2.hp,
              matchWinner: gs.matchWinner,
              clashWinner: clash.winnerSeat,
            })
          : null;

      const koHoldMs = instantFinalKo ? 0 : POST_ROLL_HOLD_MS;

      // Hide top dice HUD 320ms BEFORE Final KO starts so it never pops or lingers over the cinema intro!
      if (
        activeFinalKoId &&
        clash &&
        finalKoDir &&
        !instantFinalKo &&
        attackElapsed !== null &&
        attackElapsed >= Math.max(0, koHoldMs - 320) &&
        !flagsRef.current.finalKoEntered
      ) {
        setIsFinalKoActive(true);
        onFinalKoActiveRef.current?.(true);
      }

      if (
        activeFinalKoId &&
        clash &&
        finalKoDir &&
        attackElapsed !== null &&
        attackElapsed >= koHoldMs
      ) {
        const koElapsed = attackElapsed - koHoldMs;
        const koProgress = Math.min(1, koElapsed / FINAL_KO_DURATION_MS);
        if (!flagsRef.current.finalKoEntered) {
          flagsRef.current.finalKoEntered = true;
          setIsFinalKoActive(true);
          onFinalKoActiveRef.current?.(true);
        }
        if (!flagsRef.current.finalKoWindupSfx && koProgress >= 0.08) {
          flagsRef.current.finalKoWindupSfx = true;
          if (sfxEnabled) {
            if (activeFinalKoId === 'snipe') soundFx.playSniperBolt();
            else if (activeFinalKoId === 'icebreaker') soundFx.playCryoEffect(false);
            else if (activeFinalKoId === 'the_nuke') soundFx.playNukeEffect(false);
            else if (activeFinalKoId === 'hollow_purple') soundFx.playHollowPurpleEffect(false);
            else if (isPack3SignatureFinisher(activeFinalKoId)) soundFx.playPack3FinisherEffect(activeFinalKoId, false);
            else soundFx.playPack2FinisherEffect(activeFinalKoId, false);
          }
        }
        if (!flagsRef.current.impactBurst && koProgress >= 0.62) {
          flagsRef.current.impactBurst = true;
          if (sfxEnabled) {
            if (activeFinalKoId === 'snipe') soundFx.playSniperShot();
            else if (activeFinalKoId === 'icebreaker') soundFx.playCryoEffect(true);
            else if (activeFinalKoId === 'the_nuke') soundFx.playNukeEffect(true);
            else if (activeFinalKoId === 'hollow_purple') soundFx.playHollowPurpleEffect(true);
            else if (isPack3SignatureFinisher(activeFinalKoId)) soundFx.playPack3FinisherEffect(activeFinalKoId, true);
            else soundFx.playPack2FinisherEffect(activeFinalKoId, true);
          }
        }
        ctx.clearRect(0, 0, width, height);
        const winnerIsLeft = finalKoDir.attackerSide === 'left';
        const viewerRole: FinisherViewerRole = seatOnline
          ? seatOnline === finalKoDir.killerSeat
            ? 'attacker'
            : 'defender'
          : 'dual';
        renderFinalKoScene({
          ctx,
          w: width,
          h: height,
          groundY,
          progress: koProgress,
          koId: activeFinalKoId,
          attackerName: winnerIsLeft ? liveP1Name : liveP2Name,
          defenderName: winnerIsLeft ? liveP2Name : liveP1Name,
          attackerColor: '#F8FAFC',
          defenderColor: '#94A3B8',
          attackerSide: finalKoDir.attackerSide,
          viewerRole,
        });

        // Smooth cinema curtain fade-to-black at the very end (never reveals white battle page underneath!)
        const outroRemain = FINAL_KO_DURATION_MS - koElapsed;
        if (outroRemain <= 340) {
          const curtainAlpha = Math.max(0, Math.min(1, 1 - outroRemain / 340));
          ctx.fillStyle = `rgba(2, 6, 23, ${curtainAlpha})`;
          ctx.fillRect(0, 0, width, height);
        }

        if (koElapsed >= FINAL_KO_DURATION_MS) {
          triggerComplete();
          return;
        }
        rafId = requestAnimationFrame(render);
        return;
      }

      const p1IsSword = info1.handKind === 'sword';
      const p2IsSword = info2.handKind === 'sword';
      const shieldOutcome = clash?.shieldOutcome ?? 'none';
      const shieldDefSeat = clash?.shieldDefenderSeat ?? null;
      const p1WinsClash = clash?.winnerSeat === 'p1';
      const p2WinsClash = clash?.winnerSeat === 'p2';
      const isSwordVsSword = p1IsSword && p2IsSword;
      const isBothDefensive = !p1IsSword && !p2IsSword;
      const isSwordVsShield = p1IsSword !== p2IsSword;
      const isParryTie = Boolean(clash && isSwordVsSword && (clash.isSwordTie || clash.winnerSeat === 'tie'));
      const p1Healed = clash?.p1Hands.healedAmount ?? 0;
      const p2Healed = clash?.p2Hands.healedAmount ?? 0;

      // Deterministic animation variant indices (6 Prep, 6 Normal Finish, 10 Kill, 10 Block, 5 Heal)
      const seedSum =
        gs.roundNumber * 7 +
        gs.turnNumber * 3 +
        (roll1?.rawDamage ?? 0) +
        (roll2?.rawDamage ?? 0);
      const killVariant = seedSum % KILL_ANIM_NAMES.length;
      const normalHitVariant = (seedSum + gs.turnNumber * 2) % NORMAL_HIT_ANIM_NAMES.length;
      const p1PrepVariant = (seedSum + gs.roundNumber) % PREP_ANIM_NAMES.length;
      const p2PrepVariant = (seedSum + gs.turnNumber + 2) % PREP_ANIM_NAMES.length;
      const blockVariant = (seedSum + gs.roundNumber * 2) % BLOCK_ANIM_NAMES.length;
      const healVariant = (seedSum + gs.turnNumber) % HEAL_ANIM_NAMES.length;

      // Timing constants for sword-vs-shield breach
      const SHIELD_BREACH_MS = 2220;
      // Non-overlapping floating label Y band: comfortably BELOW dice trays (groundY-294) & CLEAR of impact VFX
      const labelFloatY = groundY - 194;

      if (attackElapsed !== null && clash) {
        if (!flagsRef.current.diceLocked && attackElapsed >= POST_ROLL_HOLD_MS) {
          flagsRef.current.diceLocked = true;
        }

        if (!flagsRef.current.throwDust && attackElapsed >= THROW_START_MS) {
          flagsRef.current.throwDust = true;
          if (p1IsSword) spawnDust(p1X - 18, groundY, -1, 7);
          if (p2IsSword) spawnDust(p2X + 18, groundY, 1, 7);
        }

        if (!flagsRef.current.centerBurst && attackElapsed >= CENTER_MEET_MS) {
          flagsRef.current.centerBurst = true;
          if (isBothDefensive) {
            ringsRef.current.push({
              x: centerX,
              y: flightY,
              maxRadius: 84,
              color: '#3B82F6',
              lineWidth: 4,
              createdAt: attackElapsed,
              duration: 420,
            });
            floatLabelsRef.current.push({
              x: centerX,
              y: labelFloatY,
              text: 'DEFENSIVE STANDOFF!',
              subText: 'Both guarded — No swords thrown',
              color: '#1D4ED8',
              createdAt: attackElapsed,
              duration: 1650,
            });
          } else if (isSwordVsSword) {
            if (isParryTie) {
              const p1OvLost = clash.p1Hands.hpLost ?? 0;
              const p2OvLost = clash.p2Hands.hpLost ?? 0;
              const hasOverwhelmHit = p1OvLost > 0 || p2OvLost > 0;
              spawnBurst(
                centerX,
                flightY,
                34,
                hasOverwhelmHit
                  ? ['#EF4444', '#F97316', '#FACC15', '#000000']
                  : ['#FACC15', '#F59E0B', '#FEF08A', '#000000'],
                130,
                400,
                'line',
              );
              ringsRef.current.push({
                x: centerX,
                y: flightY,
                maxRadius: 96,
                color: hasOverwhelmHit ? '#EA580C' : '#EAB308',
                lineWidth: 6,
                createdAt: attackElapsed,
                duration: 420,
              });
              floatLabelsRef.current.push({
                x: centerX,
                y: labelFloatY,
                text: hasOverwhelmHit
                  ? clash.difference === 0
                    ? 'OVERWHELM TIE!'
                    : 'OVERWHELM CLASH!'
                  : clash.difference === 0
                  ? 'CLASH DRAW!'
                  : 'CLASH PARRIED!',
                subText: hasOverwhelmHit
                  ? `${clash.difference === 0 ? 'Exact Tie' : 'Diff 1'} (${clash.p1Hands.diceValue} vs ${clash.p2Hands.diceValue}) · Overwhelm Chip`
                  : clash.difference === 0
                  ? `Exact Tie (${clash.p1Hands.diceValue} vs ${clash.p2Hands.diceValue}) · No Damage`
                  : `Diff 1 (${clash.p1Hands.diceValue} vs ${clash.p2Hands.diceValue}) · No Damage`,
                color: hasOverwhelmHit ? '#C2410C' : '#B45309',
                createdAt: attackElapsed,
                duration: 1750,
              });
              if (p1OvLost > 0) {
                spawnBurst(p1X, flightY, 18, ['#EF4444', '#F97316', '#FACC15'], 95, 280, 'line');
                floatLabelsRef.current.push({
                  x: p1X + 90,
                  y: labelFloatY + 38,
                  text: `OVERWHELM -${p1OvLost}`,
                  subText: 'Clash momentum chip',
                  color: '#DC2626',
                  createdAt: attackElapsed,
                  duration: 1450,
                });
              }
              if (p2OvLost > 0) {
                spawnBurst(p2X, flightY, 18, ['#EF4444', '#F97316', '#FACC15'], 95, 280, 'line');
                floatLabelsRef.current.push({
                  x: p2X - 90,
                  y: labelFloatY + 38,
                  text: `OVERWHELM -${p2OvLost}`,
                  subText: 'Clash momentum chip',
                  color: '#DC2626',
                  createdAt: attackElapsed,
                  duration: 1450,
                });
              }
              if (sfxEnabled) soundFx.playHit(hasOverwhelmHit);
            } else {
              spawnBurst(centerX, flightY, 26, ['#F59E0B', '#FBBF24', '#FEF08A', '#000000'], 120, 350, 'line');
              ringsRef.current.push({
                x: centerX,
                y: flightY,
                maxRadius: 74,
                color: '#D97706',
                lineWidth: 5,
                createdAt: attackElapsed,
                duration: 340,
              });
              if (sfxEnabled) soundFx.playHit(false);
            }
          }
        }

        // Shield impact / penetration at IMPACT_MS
        if (!flagsRef.current.impactBurst && !isBothDefensive && !isParryTie && attackElapsed >= IMPACT_MS) {
          flagsRef.current.impactBurst = true;

          if (isSwordVsShield && shieldOutcome === 'blocked' && shieldDefSeat) {
            const defX = shieldDefSeat === 'p1' ? p1X : p2X;
            const atkX = shieldDefSeat === 'p1' ? p2X : p1X;
            const defFacing: 1 | -1 = shieldDefSeat === 'p1' ? 1 : -1;
            const shieldX = defX + defFacing * 44;
            const blockStyleName = BLOCK_ANIM_NAMES[blockVariant];
            const defHealed = shieldDefSeat === 'p1' ? p1Healed : p2Healed;
            const healStyleName = HEAL_ANIM_NAMES[healVariant];
            const hasCounter = Boolean(clash.counterDamageDealt && clash.counterDamageDealt > 0);
            const hasOverwhelmChip = clash.damageDealt > 0;

            spawnBurst(shieldX, flightY, 28, ['#38BDF8', '#60A5FA', '#FACC15', '#FFFFFF'], 110, 340, 'line');
            ringsRef.current.push({
              x: shieldX,
              y: flightY,
              maxRadius: 88,
              color: '#2563EB',
              lineWidth: 6,
              createdAt: attackElapsed,
              duration: 420,
            });
            floatLabelsRef.current.push({
              x: defX + defFacing * 136,
              y: labelFloatY,
              text: defHealed > 0 ? `BLOCKED! +${defHealed} HP` : 'BLOCKED!',
              subText:
                defHealed > 0
                  ? `${healStyleName} · Clean block heal`
                  : hasCounter && hasOverwhelmChip
                  ? `${blockStyleName} · Counter -${clash.counterDamageDealt} · Overwhelm -${clash.damageDealt}`
                  : hasCounter
                  ? `${blockStyleName} · Counter -${clash.counterDamageDealt} DMG!`
                  : hasOverwhelmChip
                  ? `${blockStyleName} · Overwhelm -${clash.damageDealt} chip`
                  : `${blockStyleName} · ${clash.damageBlocked ?? 0} DMG deflected`,
              color: defHealed > 0 ? '#059669' : '#1D4ED8',
              createdAt: attackElapsed,
              duration: 1550,
            });
            if (defHealed > 0) {
              spawnHealParticles(defX, groundY);
              if (sfxEnabled) soundFx.playCoinBuy();
            }
            if (hasCounter) {
              spawnBurst(atkX, flightY, 22, ['#38BDF8', '#F59E0B', '#EF4444'], 100, 300, 'line');
              floatLabelsRef.current.push({
                x: atkX - defFacing * 120,
                y: labelFloatY + 34,
                text: `COUNTER -${clash.counterDamageDealt}`,
                subText: 'Clean block riposte',
                color: '#0284C7',
                createdAt: attackElapsed,
                duration: 1450,
              });
            }
            if (hasOverwhelmChip) {
              spawnBurst(defX, flightY + 12, 16, ['#EF4444', '#F97316', '#FACC15'], 85, 260, 'line');
              floatLabelsRef.current.push({
                x: defX + defFacing * 136,
                y: labelFloatY + 38,
                text: `OVERWHELM -${clash.damageDealt}`,
                subText: 'Tight block chip',
                color: '#DC2626',
                createdAt: attackElapsed,
                duration: 1450,
              });
            }
            if (sfxEnabled) soundFx.playHit(false);
          } else {
            const hitSeat: SeatId | null =
              isSwordVsShield && shieldOutcome === 'penetrated' && shieldDefSeat
                ? shieldDefSeat
                : p1WinsClash
                ? 'p2'
                : p2WinsClash
                ? 'p1'
                : null;

            if (hitSeat) {
              const targetX = hitSeat === 'p2' ? p2X : p1X;
              const targetFacing: 1 | -1 = hitSeat === 'p2' ? -1 : 1;
              const targetHands: HandClashSnapshot = hitSeat === 'p2' ? clash.p2Hands : clash.p1Hands;
              const hpLost = targetHands.hpLost;
              const killStyleName = KILL_ANIM_NAMES[killVariant];

              spawnDust(targetX, groundY, hitSeat === 'p2' ? 1 : -1, 10);
              if (isSwordVsShield && shieldOutcome === 'penetrated') {
                const shieldX = targetX + targetFacing * 44;
                spawnBurst(shieldX, flightY, 22, ['#38BDF8', '#93C5FD', '#EF4444'], 120, 360, 'line');
              }
              spawnBurst(
                targetX,
                koFlag ? groundY - 166 : flightY,
                38,
                ['#EF4444', '#DC2626', '#F87171', '#000000'],
                145,
                420,
                'line',
              );
              ringsRef.current.push({
                x: targetX,
                y: koFlag ? groundY - 166 : flightY,
                maxRadius: 96,
                color: '#DC2626',
                lineWidth: 6,
                createdAt: attackElapsed,
                duration: 420,
              });

              const subParts: string[] = [];
              if (shieldOutcome === 'penetrated') {
                subParts.push(`SHIELD PIERCED! (${clash.damageBlocked ?? 0} blocked)`);
              }
              if (koFlag) {
                subParts.push(`KO · ${killStyleName}`);
              } else {
                const normalStyleName = NORMAL_HIT_ANIM_NAMES[normalHitVariant];
                if (clash.difference >= 4 || Math.max(clash.p1Hands.diceValue, clash.p2Hands.diceValue) >= 10) {
                  subParts.push(`CRIT · ${normalStyleName}`);
                } else {
                  subParts.push(normalStyleName);
                }
              }
              if (clash.streakBonusApplied > 0) subParts.push(`+${clash.streakBonusApplied} Streak`);
              if (clash.modifierBonusApplied > 0) subParts.push(`+${clash.modifierBonusApplied} Surge`);

              if (koFlag || clash.difference >= 4 || shieldOutcome === 'penetrated') {
                ringsRef.current.push({
                  x: targetX,
                  y: koFlag ? groundY - 166 : flightY,
                  maxRadius: 138,
                  color: koFlag ? '#F59E0B' : '#EA580C',
                  lineWidth: 5,
                  createdAt: attackElapsed,
                  duration: 540,
                });
              }

              floatLabelsRef.current.push({
                x: targetX + targetFacing * 136,
                y: labelFloatY,
                text: koFlag ? `KO! -${hpLost} DMG` : `-${hpLost} DMG`,
                subText: subParts.length > 0 ? subParts.join(' · ') : undefined,
                color: '#DC2626',
                createdAt: attackElapsed,
                duration: 1450,
              });
              if (sfxEnabled) soundFx.playHit(hpLost >= 6 || koFlag);
            }
          }
        }

        if (!flagsRef.current.fadeOutStarted && attackElapsed >= FADE_OUT_START_MS) {
          flagsRef.current.fadeOutStarted = true;
          setFadeOpacity(0);
        }
      }

      // Camera shake
      let shakeX = 0;
      let shakeY = 0;
      if (attackElapsed !== null) {
        const hitHappened =
          flagsRef.current.impactBurst &&
          !isBothDefensive &&
          !isParryTie &&
          shieldOutcome !== 'blocked' &&
          (p1WinsClash || p2WinsClash);

        if (hitHappened) {
          const sinceHit = attackElapsed - IMPACT_MS;
          if (sinceHit >= 0 && sinceHit < 300) {
            const amp = 13.5 * (1 - sinceHit / 300);
            shakeX = (Math.random() - 0.5) * 2 * amp;
            shakeY = (Math.random() - 0.5) * 2 * amp;
          }
        } else if (flagsRef.current.impactBurst && shieldOutcome === 'blocked') {
          const sinceBlock = attackElapsed - IMPACT_MS;
          if (sinceBlock >= 0 && sinceBlock < 200) {
            const amp = 6.5 * (1 - sinceBlock / 200);
            shakeX = (Math.random() - 0.5) * 2 * amp;
            shakeY = (Math.random() - 0.5) * 2 * amp;
          }
        } else if (flagsRef.current.centerBurst && isSwordVsSword) {
          const sinceCenter = attackElapsed - CENTER_MEET_MS;
          if (sinceCenter >= 0 && sinceCenter < 220) {
            const amp = (isParryTie ? 8 : 5) * (1 - sinceCenter / 220);
            shakeX = (Math.random() - 0.5) * 2 * amp;
            shakeY = (Math.random() - 0.5) * 2 * amp;
          }
        }
      }

      // === DRAW FRAME ===
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.translate(shakeX, shakeY);

      // Single solid black horizontal ground line
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.lineTo(width, groundY);
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#000000';
      ctx.stroke();

      const windupT =
        attackElapsed !== null && attackElapsed >= WINDUP_START_MS && attackElapsed < THROW_START_MS
          ? Math.min(1, (attackElapsed - WINDUP_START_MS) / (THROW_START_MS - WINDUP_START_MS))
          : 0;
      const throwT =
        attackElapsed !== null && attackElapsed >= THROW_START_MS
          ? Math.min(1, (attackElapsed - THROW_START_MS) / 420)
          : 0;

      const p1TookHit = Boolean(
        clash &&
          p2IsSword &&
          p2WinsClash &&
          !isParryTie &&
          shieldOutcome !== 'blocked' &&
          attackElapsed !== null &&
          attackElapsed >= IMPACT_MS,
      );
      const p2TookHit = Boolean(
        clash &&
          p1IsSword &&
          p1WinsClash &&
          !isParryTie &&
          shieldOutcome !== 'blocked' &&
          attackElapsed !== null &&
          attackElapsed >= IMPACT_MS,
      );
      const hitProg =
        attackElapsed !== null && attackElapsed >= IMPACT_MS
          ? Math.min(1, (attackElapsed - IMPACT_MS) / 480)
          : 0;

      const p1IsKilled = Boolean(koFlag && clash && clash.p1Hands.hpLost > 0 && gs.players.p1.hp <= 0);
      const p2IsKilled = Boolean(koFlag && clash && clash.p2Hands.hpLost > 0 && gs.players.p2.hp <= 0);

      const p1ShieldBlocking = Boolean(
        shieldOutcome === 'blocked' &&
          shieldDefSeat === 'p1' &&
          attackElapsed !== null &&
          attackElapsed >= IMPACT_MS - 140 &&
          attackElapsed <= IMPACT_MS + 420,
      );
      const p2ShieldBlocking = Boolean(
        shieldOutcome === 'blocked' &&
          shieldDefSeat === 'p2' &&
          attackElapsed !== null &&
          attackElapsed >= IMPACT_MS - 140 &&
          attackElapsed <= IMPACT_MS + 420,
      );

      const p1ShieldBroken = Boolean(
        shieldOutcome === 'penetrated' &&
          shieldDefSeat === 'p1' &&
          attackElapsed !== null &&
          attackElapsed >= SHIELD_BREACH_MS,
      );
      const p2ShieldBroken = Boolean(
        shieldOutcome === 'penetrated' &&
          shieldDefSeat === 'p2' &&
          attackElapsed !== null &&
          attackElapsed >= SHIELD_BREACH_MS,
      );
      const crackProgress =
        attackElapsed !== null && attackElapsed >= SHIELD_BREACH_MS
          ? Math.min(1, (attackElapsed - SHIELD_BREACH_MS) / 360)
          : 0;

      const p1Geom = drawStickFigure(ctx, {
        baseX: p1X,
        groundY,
        facing: 1,
        name: liveP1Name,
        stanceLabel: `${info1.code} ${info1.name} (${info1.formulaLabel})`,
        handKind: info1.handKind,
        globalTime: now,
        attackElapsed,
        hasThrownSword: p1IsSword && attackElapsed !== null && attackElapsed >= THROW_START_MS,
        windupProgress: windupT,
        throwProgress: throwT,
        isHit: p1TookHit,
        hitProgress: hitProg,
        isShieldBlocking: p1ShieldBlocking,
        isShieldBroken: p1ShieldBroken,
        shieldCrackProgress: p1ShieldBroken ? crackProgress : 0,
        isHealing: p1Healed > 0 && attackElapsed !== null && attackElapsed >= IMPACT_MS,
        isActiveTurnHighlight: gs.phase === 'clash_roll' && gs.clashRollSeat === 'p1',
        isKilled: p1IsKilled,
        isSpeaking: p1VoiceActive,
        killVariant,
        normalHitVariant,
        prepVariant: p1PrepVariant,
        blockVariant,
        healVariant,
      });

      const p2Geom = drawStickFigure(ctx, {
        baseX: p2X,
        groundY,
        facing: -1,
        name: liveP2Name,
        stanceLabel: `${info2.code} ${info2.name} (${info2.formulaLabel})`,
        handKind: info2.handKind,
        globalTime: now,
        attackElapsed,
        hasThrownSword: p2IsSword && attackElapsed !== null && attackElapsed >= THROW_START_MS,
        windupProgress: windupT,
        throwProgress: throwT,
        isHit: p2TookHit,
        hitProgress: hitProg,
        isShieldBlocking: p2ShieldBlocking,
        isShieldBroken: p2ShieldBroken,
        shieldCrackProgress: p2ShieldBroken ? crackProgress : 0,
        isHealing: p2Healed > 0 && attackElapsed !== null && attackElapsed >= IMPACT_MS,
        isActiveTurnHighlight: gs.phase === 'clash_roll' && gs.clashRollSeat === 'p2',
        isKilled: p2IsKilled,
        isSpeaking: p2VoiceActive,
        killVariant,
        normalHitVariant,
        prepVariant: p2PrepVariant,
        blockVariant,
        healVariant,
      });

      // Imperatively report live stickman separation to Web Audio proximity filter (zero React state churn)
      if (onDistanceRef.current) {
        const distNorm = computeStickmanDistanceNormalized(p1Geom.headX, p2Geom.headX, width);
        const relHoriz = seatOnline === 'p2' ? -distNorm : distNorm;
        onDistanceRef.current(distNorm, relHoriz);
      }

      // Overhead individual dice boxes (raised cleanly above stickman name & combat labels)
      const trayY = Math.max(206, Math.min(p1Geom.headY, p2Geom.headY) - 118);
      const p1Highlight = !clash
        ? 'neutral'
        : isParryTie || isBothDefensive
        ? 'tie'
        : p1WinsClash
        ? 'win'
        : 'lose';
      const p2Highlight = !clash
        ? 'neutral'
        : isParryTie || isBothDefensive
        ? 'tie'
        : p2WinsClash
        ? 'win'
        : 'lose';

      drawMultiDiceTray(
        ctx,
        p1Geom.headX,
        trayY,
        info1.dieMaxes,
        info1.dicePoolLabel,
        roll1,
        activeSpinSeat === 'p1',
        gs.phase === 'clash_roll' && gs.clashRollSeat === 'p1',
        p1Highlight,
        now,
        p1RevealElapsed,
      );

      drawMultiDiceTray(
        ctx,
        p2Geom.headX,
        trayY,
        info2.dieMaxes,
        info2.dicePoolLabel,
        roll2,
        activeSpinSeat === 'p2',
        gs.phase === 'clash_roll' && gs.clashRollSeat === 'p2',
        p2Highlight,
        now,
        p2RevealElapsed,
      );

      // Flying Swords & Impact Physics (Stage 2)
      // Strictly at most 1 sword per sword-wielder; winning sword sticks into opponent on hit (NO duplicate falling sword!).
      if (attackElapsed !== null && clash && attackElapsed >= THROW_START_MS && !isBothDefensive) {
        const drawFallingSword = (startX: number, startY: number, dir: -1 | 1, sinceCollisionMs: number) => {
          const sec = Math.max(0, sinceCollisionMs / 1000);
          const vx = dir * 155;
          const vy0 = -175;
          const gravity = 860;
          let sx = startX + vx * sec;
          let sy = startY + vy0 * sec + 0.5 * gravity * sec * sec;
          let rot = dir * sec * 13;

          const restingY = groundY - 6;
          if (sy >= restingY) {
            const tHit = (-vy0 + Math.sqrt(vy0 * vy0 + 2 * gravity * (restingY - startY))) / gravity;
            const afterLand = Math.max(0, sec - tHit);
            sx = startX + vx * Math.min(sec, tHit + 0.18);
            const bounce = afterLand < 0.18 ? Math.sin((afterLand / 0.18) * Math.PI) * 16 : 0;
            sy = restingY - bounce;
            rot = dir > 0 ? 0.04 : Math.PI - 0.04;
          }
          drawSwordShape(ctx, sx, sy, rot, 1.0);
        };

        const drawSpeedStreaks = (tipX: number, tipY: number, dir: 1 | -1, color: string, length: number) => {
          ctx.save();
          ctx.lineCap = 'round';
          for (let i = -1; i <= 1; i++) {
            const offY = i * 9;
            const len = i === 0 ? length : length * 0.65;
            ctx.strokeStyle = color;
            ctx.lineWidth = i === 0 ? 4.5 : 2.2;
            ctx.beginPath();
            ctx.moveTo(tipX - dir * len, tipY + offY);
            ctx.lineTo(tipX - dir * 10, tipY + offY);
            ctx.stroke();
          }
          ctx.restore();
        };

        if (isSwordVsSword) {
          if (isParryTie) {
            if (attackElapsed < CENTER_MEET_MS) {
              const t = easeInOutQuad((attackElapsed - THROW_START_MS) / (CENTER_MEET_MS - THROW_START_MS));
              const s1x = p1X + 54 + (centerX - 32 - (p1X + 54)) * t;
              const s2x = p2X - 54 + (centerX + 32 - (p2X - 54)) * t;
              drawSpeedStreaks(s1x, flightY, 1, 'rgba(245, 158, 11, 0.35)', 54);
              drawSpeedStreaks(s2x, flightY, -1, 'rgba(245, 158, 11, 0.35)', 54);
              drawSwordShape(ctx, s1x, flightY, 0, 1.12, '#F59E0B');
              drawSwordShape(ctx, s2x, flightY, Math.PI, 1.12, '#F59E0B');
            } else {
              const sinceMeet = attackElapsed - CENTER_MEET_MS;
              drawFallingSword(centerX - 24, flightY, -1, sinceMeet);
              drawFallingSword(centerX + 24, flightY, 1, sinceMeet);
            }
          } else {
            const winnerIsP1 = p1WinsClash;
            const winStartX = winnerIsP1 ? p1X + 54 : p2X - 54;
            const winEndX = winnerIsP1 ? p2X - 28 : p1X + 28;
            const winTargetY = koFlag ? groundY - 166 : flightY;
            const winAngle = winnerIsP1 ? (koFlag ? -0.06 : 0) : Math.PI + (koFlag ? 0.06 : 0);
            const winDir: 1 | -1 = winnerIsP1 ? 1 : -1;

            const loseStartX = winnerIsP1 ? p2X - 54 : p1X + 54;
            const loseAngle = winnerIsP1 ? Math.PI : 0;

            // Loser's 1 sword: flies to center, deflected and falls to ground
            if (attackElapsed < CENTER_MEET_MS) {
              const t = easeInOutQuad((attackElapsed - THROW_START_MS) / (CENTER_MEET_MS - THROW_START_MS));
              const lx = loseStartX + (centerX - loseStartX) * t;
              drawSpeedStreaks(lx, flightY, winnerIsP1 ? -1 : 1, 'rgba(100, 116, 139, 0.28)', 38);
              drawSwordShape(ctx, lx, flightY, loseAngle, 1.0);
            } else {
              drawFallingSword(centerX, flightY, winDir, attackElapsed - CENTER_MEET_MS);
            }

            // Winner's 1 sword: flies to opponent; after IMPACT_MS it is stuck in the stickman (no duplicate falling sword!)
            if (attackElapsed < IMPACT_MS) {
              const t = Math.min(1, (attackElapsed - THROW_START_MS) / (IMPACT_MS - THROW_START_MS));
              const easedT = easeInOutQuad(t);
              const wx = winStartX + (winEndX - winStartX) * easedT;
              const wy = flightY + (winTargetY - flightY) * easedT;
              drawSpeedStreaks(wx, wy, winDir, 'rgba(217, 119, 6, 0.45)', 78);
              drawSwordShape(ctx, wx, wy, winAngle, 1.24, '#D97706');
            }
          }
        } else if (isSwordVsShield) {
          // Only ONE sword exists (thrown by the Attack player toward the Shield/Heal defender)
          const atkIsP1 = p1IsSword;
          const atkDir: 1 | -1 = atkIsP1 ? 1 : -1;
          const atkStartX = atkIsP1 ? p1X + 54 : p2X - 54;
          const defX = atkIsP1 ? p2X : p1X;
          const shieldHitX = atkIsP1 ? p2X - 46 : p1X + 46;
          const penEndX = atkIsP1 ? p2X - 24 : p1X + 24;
          const atkAngle = atkIsP1 ? 0 : Math.PI;

          if (shieldOutcome === 'blocked') {
            if (attackElapsed < IMPACT_MS) {
              const t = Math.min(1, (attackElapsed - THROW_START_MS) / (IMPACT_MS - THROW_START_MS));
              const sx = atkStartX + (shieldHitX - atkStartX) * easeInOutQuad(t);
              drawSpeedStreaks(sx, flightY, atkDir, 'rgba(217, 119, 6, 0.4)', 64);
              drawSwordShape(ctx, sx, flightY, atkAngle, 1.18, '#D97706');
            } else {
              // Sword hits the shield and bounces/falls cleanly to ground
              drawFallingSword(shieldHitX, flightY, -atkDir as -1 | 1, attackElapsed - IMPACT_MS);
            }
          } else {
            // Penetrated: sword smashes through shield and sticks into the stickman at IMPACT_MS
            const penTargetY = koFlag ? groundY - 166 : flightY;
            if (attackElapsed < IMPACT_MS) {
              const t = Math.min(1, (attackElapsed - THROW_START_MS) / (IMPACT_MS - THROW_START_MS));
              const easedT = easeInOutQuad(t);
              const sx = atkStartX + (penEndX - atkStartX) * easedT;
              const sy = flightY + (penTargetY - flightY) * easedT;
              drawSpeedStreaks(sx, sy, atkDir, 'rgba(220, 38, 38, 0.45)', 78);
              drawSwordShape(ctx, sx, sy, atkAngle, 1.24, '#DC2626');
            }
            // Note: no drawFallingSword after IMPACT_MS because the sword is stuck in the stickman!
          }
          void defX;
        }

        const sinceCenter = attackElapsed - CENTER_MEET_MS;
        if (isSwordVsSword && sinceCenter >= 0 && sinceCenter < 240) {
          const t = sinceCenter / 240;
          const alpha = 1 - t;
          ctx.save();
          ctx.translate(centerX, flightY);
          ctx.strokeStyle = isParryTie
            ? `rgba(234, 179, 8, ${alpha})`
            : `rgba(217, 119, 6, ${alpha})`;
          ctx.lineWidth = 6 * (1 - t * 0.5);
          ctx.lineCap = 'round';
          const ray = 28 + t * 44;
          ctx.beginPath();
          ctx.moveTo(-ray, -ray * 0.7);
          ctx.lineTo(ray, ray * 0.7);
          ctx.moveTo(ray, -ray * 0.7);
          ctx.lineTo(-ray, ray * 0.7);
          ctx.stroke();

          ctx.fillStyle = `rgba(254, 240, 138, ${alpha * 0.85})`;
          ctx.beginPath();
          ctx.arc(0, 0, 18 * (1 - t * 0.4), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Shockwave rings
      if (attackElapsed !== null) {
        for (let i = ringsRef.current.length - 1; i >= 0; i--) {
          const ring = ringsRef.current[i];
          const age = attackElapsed - ring.createdAt;
          if (age > ring.duration) {
            ringsRef.current.splice(i, 1);
            continue;
          }
          const t = easeOutCubic(age / ring.duration);
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - t);
          ctx.strokeStyle = ring.color;
          ctx.lineWidth = Math.max(1, ring.lineWidth * (1 - t));
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, 12 + ring.maxRadius * t, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        if (
          flagsRef.current.impactBurst &&
          !isBothDefensive &&
          !isParryTie &&
          shieldOutcome !== 'blocked' &&
          (p1WinsClash || p2WinsClash)
        ) {
          const sinceHit = attackElapsed - IMPACT_MS;
          const targetX = p1WinsClash ? p2X : p1X;
          const targetFacing: 1 | -1 = p1WinsClash ? -1 : 1;
          if (koFlag) {
            drawKillVariantVfx(ctx, targetX, groundY, targetFacing, killVariant, sinceHit);
          } else {
            drawNormalHitVariantVfx(ctx, targetX, groundY, targetFacing, normalHitVariant, sinceHit);
          }
        }
      }

      // Sparks, heal particles & ground dust
      for (let i = sparksRef.current.length - 1; i >= 0; i--) {
        const sp = sparksRef.current[i];
        sp.life += dt * 1000;
        if (sp.life >= sp.maxLife) {
          sparksRef.current.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        if (sp.shape === 'line' || sp.shape === 'dot') {
          sp.vy += 450 * dt;
        } else if (sp.shape === 'dust') {
          sp.vx *= 0.96;
          sp.vy *= 0.94;
        }
        const alpha = 1 - sp.life / sp.maxLife;
        ctx.save();
        ctx.globalAlpha = sp.shape === 'dust' ? alpha * 0.42 : alpha;
        if (sp.shape === 'line') {
          ctx.strokeStyle = sp.color;
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y);
          ctx.lineTo(sp.x - sp.vx * 0.036, sp.y - sp.vy * 0.036);
          ctx.stroke();
        } else if (sp.shape === 'plus') {
          ctx.fillStyle = sp.color;
          const s = sp.size;
          ctx.fillRect(sp.x - s * 0.16, sp.y - s * 0.5, s * 0.32, s);
          ctx.fillRect(sp.x - s * 0.5, sp.y - s * 0.16, s, s * 0.32);
        } else if (sp.shape === 'dust') {
          ctx.fillStyle = sp.color;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size * (1 + (sp.life / sp.maxLife) * 0.8), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = sp.color;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Floating labels
      if (attackElapsed !== null) {
        for (let i = floatLabelsRef.current.length - 1; i >= 0; i--) {
          const fl = floatLabelsRef.current[i];
          const age = attackElapsed - fl.createdAt;
          if (age > fl.duration) {
            floatLabelsRef.current.splice(i, 1);
            continue;
          }
          const t = age / fl.duration;
          const yOff = easeOutCubic(t) * 18;
          const alpha = t > 0.72 ? (1 - t) / 0.28 : 1;

          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          ctx.font = '900 30px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = 6;
          ctx.strokeStyle = '#FFFFFF';
          ctx.strokeText(fl.text, fl.x, fl.y - yOff);
          ctx.fillStyle = fl.color;
          ctx.fillText(fl.text, fl.x, fl.y - yOff);

          if (fl.subText) {
            ctx.font = '800 12px system-ui, -apple-system, sans-serif';
            ctx.lineWidth = 4;
            ctx.strokeStyle = '#FFFFFF';
            ctx.strokeText(fl.subText, fl.x, fl.y - yOff + 24);
            ctx.fillStyle = '#334155';
            ctx.fillText(fl.subText, fl.x, fl.y - yOff + 24);
          }
          ctx.restore();
        }
      }

      ctx.restore();

      // Pre-KO smooth dark cinema transition during the final 320ms of POST_ROLL_HOLD_MS so the white arena seamlessly darkens into the finisher!
      if (
        activeFinalKoId &&
        clash &&
        finalKoDir &&
        !instantFinalKo &&
        attackElapsed !== null &&
        attackElapsed >= Math.max(0, koHoldMs - 320) &&
        attackElapsed < koHoldMs
      ) {
        const preT = Math.max(0, Math.min(1, (attackElapsed - (koHoldMs - 320)) / 320));
        ctx.save();
        ctx.fillStyle = `rgba(9, 9, 11, ${preT * 0.94})`;
        ctx.fillRect(0, 0, width, height);
        const preBarH = Math.round(Math.min(34, height * 0.068) * preT);
        if (preBarH > 0) {
          ctx.fillStyle = '#020617';
          ctx.fillRect(0, 0, width, preBarH);
          ctx.fillRect(0, height - preBarH, width, preBarH);
        }
        ctx.restore();
      }

      if (attackElapsed !== null && attackElapsed >= TOTAL_ATTACK_MS) {
        triggerComplete();
        return;
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(fadeInRaf);
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  // Determine who can roll in the current turn-wise step
  const activeSeat = gameState.clashRollSeat;
  const activeInfo = activeSeat === 'p1' ? p1Info : p2Info;
  const activePlayerName = activeSeat === 'p1' ? resolvedP1Name : resolvedP2Name;
  const isAiWaitingP2 =
    (gameState.mode === 'ai' || gameState.mode === 'demo') && activeSeat === 'p2';
  const canLocalUserRoll =
    gameState.phase === 'clash_roll' &&
    !bothRolled &&
    !isAiWaitingP2 &&
    (gameState.mode === 'local' ||
      ((gameState.mode === 'ai' || gameState.mode === 'demo') && activeSeat === 'p1') ||
      (gameState.mode === 'online' && myOnlineSeat === activeSeat));

  return (
    <div
      data-testid="stick-figure-clash-overlay"
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        isFinalKoActive || immediateFinalKo ? 'bg-[#09090B]' : 'bg-white'
      }`}
      style={{ opacity: fadeOpacity }}
    >
      <canvas
        ref={canvasRef}
        data-testid="stick-figure-clash-canvas"
        className="block h-full w-full"
      />

      {/* Top Centered Header + Turn-Wise Roll Status / Controls (smoothly fades out during Final KO cinematic) */}
      <div
        data-testid="stickman-roll-stage"
        className={`fixed inset-x-0 top-4 z-10 flex flex-col items-center gap-2.5 px-4 pointer-events-none transition-opacity duration-300 ${
          isFinalKoActive ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="rounded-xl border-2 border-slate-900 bg-white/95 px-4 py-2 shadow-sm text-center pointer-events-auto">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 font-bold">
            Round {gameState.roundNumber} · Clash {gameState.turnNumber} · Stickman Arena
          </div>
          {countdownText ? (
            <div className="font-display text-sm sm:text-base font-extrabold text-amber-700 flex items-center justify-center gap-1.5 mt-0.5">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              {countdownText}
            </div>
          ) : clashOutcome ? (
            <div className="font-display text-sm sm:text-base font-extrabold text-rose-700 mt-0.5">
              {clashOutcome.shieldOutcome === 'blocked'
                ? `Shield Blocked! (${clashOutcome.shieldDefenderSeat === 'p1' ? resolvedP1Name : resolvedP2Name} deflected ${clashOutcome.damageBlocked ?? 0} DMG)`
                : clashOutcome.shieldOutcome === 'penetrated'
                ? `Shield Penetrated! ${clashOutcome.winnerSeat === 'p1' ? resolvedP1Name : resolvedP2Name} breaks through (${clashOutcome.damageDealt} DMG)!`
                : clashOutcome.isSwordTie
                ? 'Clash Draw / Parried!'
                : clashOutcome.winnerSeat === 'tie'
                ? 'Defensive Standoff!'
                : `${clashOutcome.winnerSeat === 'p1' ? resolvedP1Name : resolvedP2Name} Wins the Clash!`}
            </div>
          ) : (
            <div className="font-display text-sm sm:text-base font-extrabold text-slate-900 mt-0.5">
              {activeSeat === 'p1' ? 'Turn 1/2: ' : 'Turn 2/2: '}
              {activePlayerName} rolls {activeInfo.dicePoolLabel} ({activeInfo.code} {activeInfo.name})
            </div>
          )}
        </div>

        {/* Live Roll Breakdown Strip so both players see each player's rolled numbers */}
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-mono pointer-events-auto">
          <div
            data-testid="p1-rolled-dice"
            className="rounded-lg border border-slate-300 bg-white/95 px-3 py-1.5 text-slate-800 shadow-xs"
          >
            <strong>{resolvedP1Name}:</strong>{' '}
            {p1Roll ? p1Roll.breakdown : `Pending (${p1Info.dicePoolLabel})`}
          </div>
          <div
            data-testid="p2-rolled-dice"
            className="rounded-lg border border-slate-300 bg-white/95 px-3 py-1.5 text-slate-800 shadow-xs"
          >
            <strong>{resolvedP2Name}:</strong>{' '}
            {p2Roll ? p2Roll.breakdown : `Pending (${p2Info.dicePoolLabel})`}
          </div>
        </div>

        {/* Turn-Wise Roll Button OR Waiting Indicator */}
        {gameState.phase === 'clash_roll' && !bothRolled && (
          <div className="pointer-events-auto pt-1">
            {canLocalUserRoll ? (
              <button
                type="button"
                data-testid="clash-roll-btn"
                disabled={spinningSeat !== null}
                onClick={() => triggerSeatRoll(activeSeat)}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-amber-300 border-2 border-slate-950 px-6 py-3 text-sm sm:text-base font-extrabold text-slate-950 shadow-lg transition-transform active:scale-95 cursor-pointer"
              >
                <Dices className="w-5 h-5" aria-hidden="true" />
                {spinningSeat === activeSeat
                  ? `Rolling ${activeInfo.dicePoolLabel}...`
                  : `Roll ${activePlayerName}'s ${activeInfo.dicePoolLabel}!`}
              </button>
            ) : (
              <div
                data-testid="clash-roll-wait"
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 text-white px-5 py-2.5 text-xs sm:text-sm font-bold shadow-md"
              >
                <ShieldAlert className="w-4 h-4 text-amber-400" aria-hidden="true" />
                {isAiWaitingP2
                  ? `${resolvedP2Name} is rolling ${p2Info.dicePoolLabel}...`
                  : `Waiting for ${activePlayerName} to roll (${activeInfo.dicePoolLabel})...`}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Skip button only once both players have rolled and attack sequence is playing */}
      {bothRolled && (
        <button
          type="button"
          onClick={triggerComplete}
          className={`fixed top-4 z-20 rounded-lg border px-3 py-1.5 text-xs font-bold shadow-sm transition cursor-pointer ${
            isFinalKoActive
              ? 'right-5 border-slate-600 bg-slate-900/80 text-slate-100 hover:border-amber-400 hover:text-amber-300'
              : 'right-28 border-slate-300 bg-white/90 text-slate-600 hover:border-slate-900 hover:text-slate-900'
          }`}
        >
          Skip →
        </button>
      )}
    </div>
  );
};
