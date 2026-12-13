import React, { useEffect, useRef, useState } from 'react';
import { ClashOutcome, HandClashSnapshot, HandItemKind } from '../game/types';
import { soundFx } from '../utils/sound';

interface StickFigureClashCanvasProps {
  clash: ClashOutcome;
  p1Name: string;
  p2Name: string;
  isKoBlow?: boolean;
  soundEnabled: boolean;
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

const TOTAL_DURATION_MS = 3900;
const DICE_LOCK_MS = 1200;
const WINDUP_START_MS = 1040;
const THROW_START_MS = 1300;
const CENTER_MEET_MS = 1840;
const IMPACT_MS = 2320;
const FADE_OUT_START_MS = 3500;

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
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

  // Sharp tapered steel blade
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

  // Metallic glint edge + fuller line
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

  // Bold crossguard
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(0, 13);
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#000000';
  ctx.stroke();

  // Grip + pommel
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

function drawHealShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pulsing = false,
) {
  ctx.save();
  ctx.translate(x, y);

  if (pulsing) {
    ctx.shadowColor = '#10B981';
    ctx.shadowBlur = 18;
  }

  // Potion flask
  ctx.beginPath();
  ctx.arc(0, 4, 14, 0, Math.PI * 2);
  ctx.fillStyle = '#D1FAE5';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#047857';
  ctx.stroke();

  // Flask neck
  ctx.beginPath();
  ctx.rect(-4.5, -15, 9, 6);
  ctx.fillStyle = '#047857';
  ctx.fill();

  // Emerald cross
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#059669';
  ctx.fillRect(-2.6, -2.5, 5.2, 13);
  ctx.fillRect(-6.5, 1.4, 13, 5.2);

  ctx.restore();
}

function drawHandItem(
  ctx: CanvasRenderingContext2D,
  kind: HandItemKind,
  x: number,
  y: number,
  facing: 1 | -1,
  options: { healPulse?: boolean; swordAngle?: number },
) {
  if (kind === 'sword') {
    const baseAngle = facing === 1 ? -0.35 : Math.PI + 0.35;
    drawSwordShape(ctx, x, y, options.swordAngle ?? baseAngle, 1.0);
  } else {
    drawHealShape(ctx, x, y, options.healPulse);
  }
}

function drawStickFigure(
  ctx: CanvasRenderingContext2D,
  params: {
    baseX: number;
    groundY: number;
    facing: 1 | -1;
    name: string;
    hands: HandClashSnapshot;
    elapsed: number;
    hasThrownSword: boolean;
    windupProgress: number;
    throwProgress: number;
    isHit: boolean;
    hitProgress: number;
    isHealing: boolean;
  },
) {
  const {
    baseX,
    groundY,
    facing,
    name,
    hands,
    elapsed,
    hasThrownSword,
    windupProgress,
    throwProgress,
    isHit,
    hitProgress,
    isHealing,
  } = params;

  const breath = Math.sin(elapsed * 0.0065) * 2.4;
  const hitRecoil = isHit ? Math.sin(Math.min(1, hitProgress) * Math.PI) * 28 * -facing : 0;
  const windupPull = windupProgress > 0 && throwProgress === 0 ? -10 * windupProgress * facing : 0;
  const lunge =
    throwProgress > 0 && throwProgress < 1
      ? Math.sin(throwProgress * Math.PI) * 24 * facing
      : 0;

  const x = baseX + hitRecoil + windupPull + lunge;
  const stanceDrop = throwProgress > 0 && throwProgress < 0.75 ? 6 : 0;
  const hipY = groundY - 72 + breath * 0.4 + stanceDrop;
  const shoulderY = groundY - 142 + breath + stanceDrop;
  const headY = groundY - 172 + breath + stanceDrop;

  const torsoLean = isHit
    ? -15 * facing
    : throwProgress > 0 && throwProgress < 0.75
    ? 16 * facing
    : windupProgress > 0 && throwProgress === 0
    ? -8 * windupProgress * facing
    : 3 * facing;

  // Healing emerald aura behind stick figure
  if (isHealing && elapsed >= DICE_LOCK_MS && elapsed <= 2850) {
    const healT = (elapsed - DICE_LOCK_MS) / 1650;
    const pulse = 0.72 + 0.28 * Math.sin(elapsed * 0.016);
    const alpha = Math.max(0, (1 - healT * 0.75) * 0.42);

    ctx.save();
    const grad = ctx.createRadialGradient(x, groundY - 102, 12, x, groundY - 102, 96 * pulse);
    grad.addColorStop(0, `rgba(16, 185, 129, ${alpha * 1.15})`);
    grad.addColorStop(0.6, `rgba(52, 211, 153, ${alpha * 0.5})`);
    grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, groundY - 102, 96 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(16, 185, 129, ${Math.max(0, 0.65 - healT * 0.65)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, groundY - 3, 36 + healT * 46, 8 + healT * 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Crisp grounded shadow oval on the black line
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.13)';
  ctx.beginPath();
  ctx.ellipse(x, groundY + 1, 34, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Stick figure body — bold, solid black martial silhouette
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#FFFFFF';
  ctx.lineWidth = 5.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const shX = x + torsoLean;
  const hdX = x + torsoLean * 1.25;

  // Dynamic martial bent-knee legs
  const frontFootX = x + (28 + (throwProgress > 0 && throwProgress < 0.8 ? 10 : 0)) * facing;
  const backFootX = x - 28 * facing;
  const frontKneeX = x + 22 * facing;
  const backKneeX = x - 18 * facing;
  const kneeY = groundY - 36 + stanceDrop * 0.5;

  ctx.beginPath();
  ctx.moveTo(x, hipY);
  ctx.lineTo(backKneeX, kneeY);
  ctx.lineTo(backFootX, groundY);
  ctx.moveTo(x, hipY);
  ctx.lineTo(frontKneeX, kneeY);
  ctx.lineTo(frontFootX, groundY);
  ctx.stroke();

  // Torso
  ctx.beginPath();
  ctx.moveTo(x, hipY);
  ctx.lineTo(shX, shoulderY);
  ctx.stroke();

  // Head (clean crisp white fill + bold black outline)
  ctx.beginPath();
  ctx.arc(hdX, headY, 20.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Expressive arm geometry (windup -> explosive throw follow-through)
  let frontExtend = 34 * facing;
  let frontLift = 4;
  if (windupProgress > 0 && throwProgress === 0) {
    frontExtend = (34 - 52 * windupProgress) * facing;
    frontLift = -22 * windupProgress;
  } else if (throwProgress > 0 && throwProgress < 0.9) {
    frontExtend = 56 * facing;
    frontLift = -10;
  } else if (isHit) {
    frontExtend = 18 * facing;
    frontLift = -18;
  }

  const backExtend = -28 * facing;
  const backLift =
    isHealing && elapsed >= DICE_LOCK_MS
      ? -28
      : throwProgress > 0 && throwProgress < 0.85
      ? 16
      : 10;

  const frontHandX = shX + frontExtend;
  const frontHandY = shoulderY + frontLift;
  const backHandX = shX + backExtend;
  const backHandY = shoulderY + backLift;

  // Arms with natural elbow bend
  ctx.beginPath();
  ctx.moveTo(shX, shoulderY + 5);
  ctx.lineTo(shX + frontExtend * 0.52, shoulderY + 18 + frontLift * 0.35);
  ctx.lineTo(frontHandX, frontHandY);

  ctx.moveTo(shX, shoulderY + 5);
  ctx.lineTo(shX + backExtend * 0.52, shoulderY + 18 + backLift * 0.35);
  ctx.lineTo(backHandX, backHandY);
  ctx.stroke();
  ctx.restore();

  // Draw main throwing Sword + optional off-hand Healing Potion
  const hasOffhandUtility = hands.rightKind === 'heal';
  if (!hasThrownSword) {
    const swordAngle =
      windupProgress > 0 && throwProgress === 0
        ? facing === 1
          ? -1.25 * windupProgress - 0.25
          : Math.PI + 1.25 * windupProgress + 0.25
        : facing === 1
        ? -0.24
        : Math.PI + 0.24;
    drawHandItem(ctx, 'sword', frontHandX, frontHandY, facing, { swordAngle });
  }
  if (hasOffhandUtility) {
    drawHandItem(ctx, hands.rightKind, backHandX, backHandY, facing, {
      healPulse: isHealing && hands.rightKind === 'heal' && elapsed >= DICE_LOCK_MS,
    });
  }

  // Player Gamertag directly above head
  ctx.save();
  ctx.font = '900 19px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#000000';
  ctx.fillText(name, hdX, headY - 30);

  // Single chosen skill name + formula neatly below ground line
  ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.fillStyle = '#334155';
  ctx.textBaseline = 'top';
  ctx.fillText(hands.stanceLabel, baseX, groundY + 14);
  ctx.restore();

  return {
    headX: hdX,
    headY,
    frontHandX,
    frontHandY,
    torsoY: groundY - 115,
  };
}

function drawOverheadDiceBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  displayNumber: number,
  locked: boolean,
  highlight: 'win' | 'lose' | 'tie' | 'neutral',
  elapsed: number,
) {
  ctx.save();

  let scale = 1;
  let rot = 0;
  if (!locked) {
    rot = Math.sin(elapsed * 0.06) * 0.1;
    scale = 1 + Math.sin(elapsed * 0.045) * 0.05;
  } else {
    const sinceLock = elapsed - DICE_LOCK_MS;
    if (sinceLock < 260) {
      scale = 1 + Math.sin((sinceLock / 260) * Math.PI) * 0.28;
    }
  }

  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);

  const boxW = 66;
  const boxH = 66;
  const r = 14;

  // Lock pulse ring right when dice lock
  if (locked) {
    const sinceLock = elapsed - DICE_LOCK_MS;
    if (sinceLock >= 0 && sinceLock < 360) {
      const t = sinceLock / 360;
      ctx.strokeStyle =
        highlight === 'win'
          ? `rgba(217, 119, 6, ${1 - t})`
          : highlight === 'tie'
          ? `rgba(234, 179, 8, ${1 - t})`
          : `rgba(15, 23, 42, ${(1 - t) * 0.5})`;
      ctx.lineWidth = 3 * (1 - t);
      ctx.beginPath();
      ctx.roundRect(-boxW / 2 - t * 14, -boxH / 2 - t * 14, boxW + t * 28, boxH + t * 28, r + 6);
      ctx.stroke();
    }
  }

  ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;

  ctx.beginPath();
  ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, r);
  ctx.fillStyle =
    !locked
      ? '#FFFFFF'
      : highlight === 'win'
      ? '#FEF3C7'
      : highlight === 'tie'
      ? '#FEF9C3'
      : '#FFFFFF';
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.lineWidth = locked ? 3.8 : 2.8;
  ctx.strokeStyle =
    !locked
      ? '#000000'
      : highlight === 'win'
      ? '#D97706'
      : highlight === 'tie'
      ? '#CA8A04'
      : highlight === 'lose'
      ? '#94A3B8'
      : '#000000';
  ctx.stroke();

  ctx.font = '900 32px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle =
    !locked
      ? '#000000'
      : highlight === 'win'
      ? '#B45309'
      : highlight === 'tie'
      ? '#A16207'
      : highlight === 'lose'
      ? '#64748B'
      : '#000000';
  ctx.fillText(String(displayNumber), 0, 2);

  ctx.font = '800 10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText(locked ? 'ROLL' : 'ROLLING', 0, -boxH / 2 - 11);

  ctx.restore();
}

export const StickFigureClashCanvas: React.FC<StickFigureClashCanvasProps> = ({
  clash,
  p1Name,
  p2Name,
  isKoBlow = false,
  soundEnabled,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [fadeOpacity, setFadeOpacity] = useState(0);

  const triggerComplete = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const fadeInRaf = requestAnimationFrame(() => setFadeOpacity(1));

    const startTime = performance.now();
    let lastFrameTime = startTime;
    let rafId = 0;

    const sparks: Spark[] = [];
    const rings: ShockwaveRing[] = [];
    const floatLabels: FloatingLabel[] = [];

    const flags = {
      diceStartSfx: false,
      diceLocked: false,
      throwDust: false,
      centerBurst: false,
      impactBurst: false,
      fadeOutStarted: false,
    };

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
        sparks.push({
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
        sparks.push({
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
        sparks.push({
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

    const p1WinsClash = clash.winnerSeat === 'p1';
    const p2WinsClash = clash.winnerSeat === 'p2';
    const isParryTie = clash.isSwordTie || clash.winnerSeat === 'tie';
    const p1Healed = clash.p1Hands.healedAmount;
    const p2Healed = clash.p2Hands.healedAmount;

    const render = (now: number) => {
      const elapsed = now - startTime;
      const dt = Math.min(50, now - lastFrameTime) / 1000;
      lastFrameTime = now;

      const width = window.innerWidth;
      const height = window.innerHeight;
      const groundY = Math.round(height * 0.74);
      const p1X = Math.round(width * 0.24);
      const p2X = Math.round(width * 0.76);
      const centerX = Math.round(width * 0.5);
      const flightY = groundY - 126;

      // 1. Start dice roll SFX once
      if (!flags.diceStartSfx) {
        flags.diceStartSfx = true;
        if (soundEnabled) soundFx.playDiceRoll(4);
      }

      // 2. Dice lock event at 1.2s
      if (!flags.diceLocked && elapsed >= DICE_LOCK_MS) {
        flags.diceLocked = true;
        if (p1Healed > 0) {
          spawnHealParticles(p1X, groundY);
          floatLabels.push({
            x: p1X,
            y: groundY - 210,
            text: `+${p1Healed} HP`,
            color: '#059669',
            createdAt: elapsed,
            duration: 1450,
          });
        }
        if (p2Healed > 0) {
          spawnHealParticles(p2X, groundY);
          floatLabels.push({
            x: p2X,
            y: groundY - 210,
            text: `+${p2Healed} HP`,
            color: '#059669',
            createdAt: elapsed,
            duration: 1450,
          });
        }
        if ((p1Healed > 0 || p2Healed > 0) && soundEnabled) {
          soundFx.playCoinBuy();
        }
      }

      // 3. Throw lunge ground dust puffs
      if (!flags.throwDust && elapsed >= THROW_START_MS) {
        flags.throwDust = true;
        spawnDust(p1X - 18, groundY, -1, 7);
        spawnDust(p2X + 18, groundY, 1, 7);
      }

      // 4. Center mid-air sword clash burst (Parry Draw OR Higher Sword Slicing Through!)
      if (!flags.centerBurst && elapsed >= CENTER_MEET_MS) {
        flags.centerBurst = true;
        if (isParryTie) {
          spawnBurst(
            centerX,
            flightY,
            34,
            ['#FACC15', '#F59E0B', '#FEF08A', '#000000'],
            130,
            400,
            'line',
          );
          rings.push({
            x: centerX,
            y: flightY,
            maxRadius: 96,
            color: '#EAB308',
            lineWidth: 6,
            createdAt: elapsed,
            duration: 420,
          });
          floatLabels.push({
            x: centerX,
            y: flightY - 72,
            text: clash.difference === 0 ? 'CLASH DRAW!' : 'CLASH PARRIED!',
            subText:
              clash.difference === 0
                ? `Exact Tie (${clash.p1Hands.diceValue} vs ${clash.p2Hands.diceValue}) · No Damage`
                : `Diff 1 (${clash.p1Hands.diceValue} vs ${clash.p2Hands.diceValue}) · No Damage`,
            color: '#B45309',
            createdAt: elapsed,
            duration: 1750,
          });
          if (soundEnabled) soundFx.playHit(false);
        } else {
          // Higher sword physically slices right through the weaker sword!
          spawnBurst(
            centerX,
            flightY,
            26,
            ['#F59E0B', '#FBBF24', '#FEF08A', '#000000'],
            120,
            350,
            'line',
          );
          rings.push({
            x: centerX,
            y: flightY,
            maxRadius: 74,
            color: '#D97706',
            lineWidth: 5,
            createdAt: elapsed,
            duration: 340,
          });
          if (soundEnabled) soundFx.playHit(false);
        }
      }

      // 5. Target impact burst (Winner's sword strikes opponent!)
      if (!flags.impactBurst && !isParryTie && (p1WinsClash || p2WinsClash) && elapsed >= IMPACT_MS) {
        flags.impactBurst = true;
        const targetX = p1WinsClash ? p2X : p1X;
        const targetHands = p1WinsClash ? clash.p2Hands : clash.p1Hands;
        const hpLost = targetHands.hpLost;

        spawnDust(targetX, groundY, p1WinsClash ? 1 : -1, 10);
        spawnBurst(
          targetX,
          flightY,
          36,
          ['#EF4444', '#DC2626', '#F87171', '#000000'],
          145,
          420,
          'line',
        );
        rings.push({
          x: targetX,
          y: flightY,
          maxRadius: 94,
          color: '#DC2626',
          lineWidth: 6,
          createdAt: elapsed,
          duration: 420,
        });
        const subParts: string[] = [];
        if (isKoBlow) subParts.push('KNOCKOUT!');
        else if (clash.difference >= 4 || Math.max(clash.p1Hands.diceValue, clash.p2Hands.diceValue) >= 10) {
          subParts.push('CRITICAL SLASH!');
        }
        if (clash.streakBonusApplied > 0) subParts.push(`+${clash.streakBonusApplied} Streak`);
        if (clash.modifierBonusApplied > 0) subParts.push(`+${clash.modifierBonusApplied} Surge`);

        if (isKoBlow || clash.difference >= 4) {
          rings.push({
            x: targetX,
            y: flightY,
            maxRadius: 138,
            color: isKoBlow ? '#F59E0B' : '#EA580C',
            lineWidth: 5,
            createdAt: elapsed,
            duration: 540,
          });
        }

        floatLabels.push({
          x: targetX,
          y: groundY - 210,
          text: isKoBlow ? `KO! -${hpLost} DMG` : `-${hpLost} DMG`,
          subText: subParts.length > 0 ? subParts.join(' · ') : undefined,
          color: '#DC2626',
          createdAt: elapsed,
          duration: 1450,
        });
        if (soundEnabled) soundFx.playHit(hpLost >= 6 || isKoBlow);
      }

      // 6. Smooth fade-out before returning to main 4-Quadrant screen
      if (!flags.fadeOutStarted && elapsed >= FADE_OUT_START_MS) {
        flags.fadeOutStarted = true;
        setFadeOpacity(0);
      }

      // Camera shake on impact / center parry
      let shakeX = 0;
      let shakeY = 0;
      if (flags.impactBurst && !isParryTie && (p1WinsClash || p2WinsClash)) {
        const sinceHit = elapsed - IMPACT_MS;
        if (sinceHit >= 0 && sinceHit < 300) {
          const amp = 13.5 * (1 - sinceHit / 300);
          shakeX = (Math.random() - 0.5) * 2 * amp;
          shakeY = (Math.random() - 0.5) * 2 * amp;
        }
      } else if (flags.centerBurst) {
        const sinceCenter = elapsed - CENTER_MEET_MS;
        if (sinceCenter >= 0 && sinceCenter < 220) {
          const amp = (isParryTie ? 8 : 5) * (1 - sinceCenter / 220);
          shakeX = (Math.random() - 0.5) * 2 * amp;
          shakeY = (Math.random() - 0.5) * 2 * amp;
        }
      }

      // === DRAW FRAME ===
      ctx.save();
      // PURE WHITE BACKGROUND
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      ctx.translate(shakeX, shakeY);

      // SINGLE SOLID BLACK HORIZONTAL GROUND LINE across the lower third
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.lineTo(width, groundY);
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#000000';
      ctx.stroke();

      // Stick figure animation timing
      const windupT =
        elapsed >= WINDUP_START_MS && elapsed < THROW_START_MS
          ? easeOutCubic((elapsed - WINDUP_START_MS) / (THROW_START_MS - WINDUP_START_MS))
          : 0;
      const throwT = elapsed >= THROW_START_MS ? Math.min(1, (elapsed - THROW_START_MS) / 420) : 0;
      const p1IsHit = p2WinsClash && elapsed >= IMPACT_MS;
      const p2IsHit = p1WinsClash && elapsed >= IMPACT_MS;
      const hitProg = elapsed >= IMPACT_MS ? Math.min(1, (elapsed - IMPACT_MS) / 480) : 0;

      // DRAW BOTH BOLD BLACK STICK FIGURES + GAMERTAGS + HAND GEAR
      const p1Geom = drawStickFigure(ctx, {
        baseX: p1X,
        groundY,
        facing: 1,
        name: p1Name,
        hands: clash.p1Hands,
        elapsed,
        hasThrownSword: elapsed >= THROW_START_MS,
        windupProgress: windupT,
        throwProgress: throwT,
        isHit: p1IsHit,
        hitProgress: hitProg,
        isHealing: p1Healed > 0,
      });

      const p2Geom = drawStickFigure(ctx, {
        baseX: p2X,
        groundY,
        facing: -1,
        name: p2Name,
        hands: clash.p2Hands,
        elapsed,
        hasThrownSword: elapsed >= THROW_START_MS,
        windupProgress: windupT,
        throwProgress: throwT,
        isHit: p2IsHit,
        hitProgress: hitProg,
        isHealing: p2Healed > 0,
      });

      // OVERHEAD DICE BOXES (rapid cycling for ~1.2s, then lock onto actual rolled numbers)
      const diceLocked = elapsed >= DICE_LOCK_MS;
      const cycleTick = Math.floor(elapsed / 60);
      const p1DisplayRoll = diceLocked ? clash.p1Hands.diceValue : ((cycleTick * 7 + 2) % 12) + 1;
      const p2DisplayRoll = diceLocked ? clash.p2Hands.diceValue : ((cycleTick * 5 + 9) % 12) + 1;

      const p1Highlight = !diceLocked
        ? 'neutral'
        : isParryTie
        ? 'tie'
        : p1WinsClash
        ? 'win'
        : 'lose';
      const p2Highlight = !diceLocked
        ? 'neutral'
        : isParryTie
        ? 'tie'
        : p2WinsClash
        ? 'win'
        : 'lose';

      drawOverheadDiceBox(ctx, p1Geom.headX, p1Geom.headY - 102, p1DisplayRoll, diceLocked, p1Highlight, elapsed);
      drawOverheadDiceBox(ctx, p2Geom.headX, p2Geom.headY - 102, p2DisplayRoll, diceLocked, p2Highlight, elapsed);

      // FLYING SWORDS, SLICE-THROUGH FLASH, & PARRY RECOIL DROP
      if (elapsed >= THROW_START_MS) {
        const drawFallingSword = (
          startX: number,
          startY: number,
          dir: -1 | 1,
          sinceCollisionMs: number,
        ) => {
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

        const drawSpeedStreaks = (tipX: number, dir: 1 | -1, color: string, length: number) => {
          ctx.save();
          ctx.lineCap = 'round';
          for (let i = -1; i <= 1; i++) {
            const offY = i * 9;
            const len = i === 0 ? length : length * 0.65;
            ctx.strokeStyle = color;
            ctx.lineWidth = i === 0 ? 4.5 : 2.2;
            ctx.beginPath();
            ctx.moveTo(tipX - dir * len, flightY + offY);
            ctx.lineTo(tipX - dir * 10, flightY + offY);
            ctx.stroke();
          }
          ctx.restore();
        };

        if (isParryTie) {
          if (elapsed < CENTER_MEET_MS) {
            const t = easeInOutQuad((elapsed - THROW_START_MS) / (CENTER_MEET_MS - THROW_START_MS));
            const s1x = p1X + 54 + (centerX - 32 - (p1X + 54)) * t;
            const s2x = p2X - 54 + (centerX + 32 - (p2X - 54)) * t;
            drawSpeedStreaks(s1x, 1, 'rgba(245, 158, 11, 0.35)', 54);
            drawSpeedStreaks(s2x, -1, 'rgba(245, 158, 11, 0.35)', 54);
            drawSwordShape(ctx, s1x, flightY, 0, 1.12, '#F59E0B');
            drawSwordShape(ctx, s2x, flightY, Math.PI, 1.12, '#F59E0B');
          } else {
            const sinceMeet = elapsed - CENTER_MEET_MS;
            drawFallingSword(centerX - 24, flightY, -1, sinceMeet);
            drawFallingSword(centerX + 24, flightY, 1, sinceMeet);
          }
        } else {
          const winnerIsP1 = p1WinsClash;
          const winStartX = winnerIsP1 ? p1X + 54 : p2X - 54;
          const winEndX = winnerIsP1 ? p2X - 28 : p1X + 28;
          const winAngle = winnerIsP1 ? 0 : Math.PI;
          const winDir: 1 | -1 = winnerIsP1 ? 1 : -1;

          const loseStartX = winnerIsP1 ? p2X - 54 : p1X + 54;
          const loseAngle = winnerIsP1 ? Math.PI : 0;

          // Lower sword flies to center, then gets sliced & knocked spinning down to ground
          if (elapsed < CENTER_MEET_MS) {
            const t = easeInOutQuad((elapsed - THROW_START_MS) / (CENTER_MEET_MS - THROW_START_MS));
            const lx = loseStartX + (centerX - loseStartX) * t;
            drawSpeedStreaks(lx, winnerIsP1 ? -1 : 1, 'rgba(100, 116, 139, 0.28)', 38);
            drawSwordShape(ctx, lx, flightY, loseAngle, 1.0);
          } else {
            drawFallingSword(centerX, flightY, winDir, elapsed - CENTER_MEET_MS);
          }

          // Higher sword slices straight through center and slams into the opponent
          if (elapsed <= IMPACT_MS + 110) {
            const t = Math.min(1, (elapsed - THROW_START_MS) / (IMPACT_MS - THROW_START_MS));
            const wx = winStartX + (winEndX - winStartX) * easeInOutQuad(t);
            drawSpeedStreaks(wx, winDir, 'rgba(217, 119, 6, 0.45)', 78);
            drawSwordShape(ctx, wx, flightY, winAngle, 1.24, '#D97706');
          } else {
            drawFallingSword(winEndX, flightY, winnerIsP1 ? -1 : 1, elapsed - (IMPACT_MS + 110));
          }
        }

        // Dramatic slice-through flash star at center right on collision
        const sinceCenter = elapsed - CENTER_MEET_MS;
        if (sinceCenter >= 0 && sinceCenter < 240) {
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

      // SHOCKWAVE RINGS
      for (let i = rings.length - 1; i >= 0; i--) {
        const ring = rings[i];
        const age = elapsed - ring.createdAt;
        if (age > ring.duration) {
          rings.splice(i, 1);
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

      // IMPACT SLASH X
      if (flags.impactBurst && !isParryTie && (p1WinsClash || p2WinsClash)) {
        const sinceHit = elapsed - IMPACT_MS;
        if (sinceHit >= 0 && sinceHit < 450) {
          const t = sinceHit / 450;
          const alpha = 1 - t;
          const targetX = p1WinsClash ? p2X : p1X;

          ctx.save();
          ctx.strokeStyle = `rgba(220, 38, 38, ${alpha})`;
          ctx.lineWidth = 8.5 * (1 - t * 0.45);
          ctx.lineCap = 'round';
          const r = 42 + t * 22;
          ctx.beginPath();
          ctx.moveTo(targetX - r, flightY - r * 0.85);
          ctx.lineTo(targetX + r, flightY + r * 0.85);
          ctx.moveTo(targetX + r * 0.72, flightY - r * 0.72);
          ctx.lineTo(targetX - r * 0.72, flightY + r * 0.72);
          ctx.stroke();
          ctx.restore();
        }
      }

      // UPDATE & RENDER SPARKS, HEALING PLUSES, & GROUND DUST
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life += dt * 1000;
        if (sp.life >= sp.maxLife) {
          sparks.splice(i, 1);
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

      // FLOATING DAMAGE / HEAL / CLASH PARRIED TEXT
      for (let i = floatLabels.length - 1; i >= 0; i--) {
        const fl = floatLabels[i];
        const age = elapsed - fl.createdAt;
        if (age > fl.duration) {
          floatLabels.splice(i, 1);
          continue;
        }
        const t = age / fl.duration;
        const yOff = easeOutCubic(t) * 48;
        const alpha = t > 0.72 ? (1 - t) / 0.28 : 1;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.font = '900 34px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#FFFFFF';
        ctx.strokeText(fl.text, fl.x, fl.y - yOff);
        ctx.fillStyle = fl.color;
        ctx.fillText(fl.text, fl.x, fl.y - yOff);

        if (fl.subText) {
          ctx.font = '800 14px system-ui, -apple-system, sans-serif';
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#FFFFFF';
          ctx.strokeText(fl.subText, fl.x, fl.y - yOff + 28);
          ctx.fillStyle = '#334155';
          ctx.fillText(fl.subText, fl.x, fl.y - yOff + 28);
        }
        ctx.restore();
      }

      ctx.restore();

      if (elapsed >= TOTAL_DURATION_MS) {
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
  }, [clash, isKoBlow, p1Name, p2Name, soundEnabled]);

  return (
    <div
      data-testid="stick-figure-clash-overlay"
      className="fixed inset-0 z-50 bg-white transition-opacity duration-300"
      style={{ opacity: fadeOpacity }}
    >
      <canvas
        ref={canvasRef}
        data-testid="stick-figure-clash-canvas"
        className="block h-full w-full"
      />
      <button
        type="button"
        onClick={triggerComplete}
        className="fixed right-5 top-5 rounded-lg border border-slate-300 bg-white/90 px-3 py-1.5 text-xs font-bold text-slate-600 shadow-sm transition hover:border-slate-900 hover:text-slate-900 cursor-pointer"
      >
        Skip →
      </button>
    </div>
  );
};
