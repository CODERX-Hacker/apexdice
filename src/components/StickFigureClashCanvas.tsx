import React, { useEffect, useRef, useState } from 'react';
import { Dices, ShieldAlert, Sparkles } from 'lucide-react';
import { getDieMaxForSlot, getSkillRollInfo } from '../game/engine';
import { ClashOutcome, DiceRollOutcome, GameState, HandClashSnapshot, HandItemKind, SeatId } from '../game/types';
import { soundFx } from '../utils/sound';

interface StickFigureClashCanvasProps {
  gameState: GameState;
  myOnlineSeat: SeatId | null;
  clashOutcome: ClashOutcome | null;
  isKoBlow?: boolean;
  soundEnabled: boolean;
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
const WINDUP_START_MS = 1000;
const THROW_START_MS = 1220;
const CENTER_MEET_MS = 1760;
const IMPACT_MS = 2240;
const FADE_OUT_START_MS = 3400;
const TOTAL_ATTACK_MS = 3750;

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

function drawHealShape(ctx: CanvasRenderingContext2D, x: number, y: number, pulsing = false) {
  ctx.save();
  ctx.translate(x, y);

  if (pulsing) {
    ctx.shadowColor = '#10B981';
    ctx.shadowBlur = 18;
  }

  ctx.beginPath();
  ctx.arc(0, 4, 14, 0, Math.PI * 2);
  ctx.fillStyle = '#D1FAE5';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#047857';
  ctx.stroke();

  ctx.beginPath();
  ctx.rect(-4.5, -15, 9, 6);
  ctx.fillStyle = '#047857';
  ctx.fill();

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
    stanceLabel: string;
    hasHealOffhand: boolean;
    globalTime: number;
    attackElapsed: number | null;
    hasThrownSword: boolean;
    windupProgress: number;
    throwProgress: number;
    isHit: boolean;
    hitProgress: number;
    isHealing: boolean;
    isActiveTurnHighlight: boolean;
  },
) {
  const {
    baseX,
    groundY,
    facing,
    name,
    stanceLabel,
    hasHealOffhand,
    globalTime,
    attackElapsed,
    hasThrownSword,
    windupProgress,
    throwProgress,
    isHit,
    hitProgress,
    isHealing,
    isActiveTurnHighlight,
  } = params;

  const breath = Math.sin(globalTime * 0.0065) * 2.4;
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

  // Healing emerald aura behind stick figure during attack phase
  if (isHealing && attackElapsed !== null && attackElapsed >= POST_ROLL_HOLD_MS && attackElapsed <= 2750) {
    const healT = (attackElapsed - POST_ROLL_HOLD_MS) / 1650;
    const pulse = 0.72 + 0.28 * Math.sin(globalTime * 0.016);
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

  // Ground shadow oval
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.13)';
  ctx.beginPath();
  ctx.ellipse(x, groundY + 1, 34, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Bold solid black stick figure
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#FFFFFF';
  ctx.lineWidth = 5.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const shX = x + torsoLean;
  const hdX = x + torsoLean * 1.25;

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

  ctx.beginPath();
  ctx.moveTo(x, hipY);
  ctx.lineTo(shX, shoulderY);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(hdX, headY, 20.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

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
    isHealing && attackElapsed !== null && attackElapsed >= POST_ROLL_HOLD_MS
      ? -28
      : throwProgress > 0 && throwProgress < 0.85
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
  if (hasHealOffhand) {
    drawHandItem(ctx, 'heal', backHandX, backHandY, facing, {
      healPulse: isHealing && attackElapsed !== null && attackElapsed >= POST_ROLL_HOLD_MS,
    });
  }

  // Player Gamertag above head
  ctx.save();
  ctx.font = '900 19px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#000000';
  ctx.fillText(name, hdX, headY - 30);

  // Chosen skill + formula neatly below ground line
  ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.fillStyle = '#334155';
  ctx.textBaseline = 'top';
  ctx.fillText(stanceLabel, baseX, groundY + 14);
  ctx.restore();

  return {
    headX: hdX,
    headY,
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
  clashOutcome,
  isKoBlow = false,
  soundEnabled,
  onRollDice,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onRollDiceRef = useRef(onRollDice);
  onRollDiceRef.current = onRollDice;

  const [fadeOpacity, setFadeOpacity] = useState(0);
  const [spinningSeat, setSpinningSeat] = useState<SeatId | null>(null);
  const [countdownText, setCountdownText] = useState<string>('');

  const p1Info = getSkillRollInfo(gameState, 'p1');
  const p2Info = getSkillRollInfo(gameState, 'p2');
  const p1Roll = gameState.clashRolls.p1 ?? clashOutcome?.p1Roll ?? null;
  const p2Roll = gameState.clashRolls.p2 ?? clashOutcome?.p2Roll ?? null;
  const bothRolled = Boolean(p1Roll && p2Roll && clashOutcome);

  const liveRef = useRef({
    gameState,
    clashOutcome,
    p1Info,
    p2Info,
    p1Roll,
    p2Roll,
    isKoBlow,
    soundEnabled,
    spinningSeat,
  });
  liveRef.current = {
    gameState,
    clashOutcome,
    p1Info,
    p2Info,
    p1Roll,
    p2Roll,
    isKoBlow,
    soundEnabled,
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
        clashOutcome: clash,
        p1Info: info1,
        p2Info: info2,
        p1Roll: roll1,
        p2Roll: roll2,
        isKoBlow: koFlag,
        soundEnabled: sfxEnabled,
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

      // Latch attack timeline once BOTH rolls exist and finish their stepped die lock-in
      if (clash && p1Revealed && p2Revealed && attackStartedAtRef.current === null) {
        attackStartedAtRef.current = now;
      }

      const attackElapsed =
        attackStartedAtRef.current !== null ? now - attackStartedAtRef.current : null;

      const p1WinsClash = clash?.winnerSeat === 'p1';
      const p2WinsClash = clash?.winnerSeat === 'p2';
      const isParryTie = Boolean(clash && (clash.isSwordTie || clash.winnerSeat === 'tie'));
      const p1Healed = clash?.p1Hands.healedAmount ?? 0;
      const p2Healed = clash?.p2Hands.healedAmount ?? 0;

      if (attackElapsed !== null && clash) {
        if (!flagsRef.current.diceLocked && attackElapsed >= POST_ROLL_HOLD_MS) {
          flagsRef.current.diceLocked = true;
          if (p1Healed > 0) {
            spawnHealParticles(p1X, groundY);
            floatLabelsRef.current.push({
              x: p1X,
              y: groundY - 210,
              text: `+${p1Healed} HP`,
              color: '#059669',
              createdAt: attackElapsed,
              duration: 1450,
            });
          }
          if (p2Healed > 0) {
            spawnHealParticles(p2X, groundY);
            floatLabelsRef.current.push({
              x: p2X,
              y: groundY - 210,
              text: `+${p2Healed} HP`,
              color: '#059669',
              createdAt: attackElapsed,
              duration: 1450,
            });
          }
          if ((p1Healed > 0 || p2Healed > 0) && sfxEnabled) {
            soundFx.playCoinBuy();
          }
        }

        if (!flagsRef.current.throwDust && attackElapsed >= THROW_START_MS) {
          flagsRef.current.throwDust = true;
          spawnDust(p1X - 18, groundY, -1, 7);
          spawnDust(p2X + 18, groundY, 1, 7);
        }

        if (!flagsRef.current.centerBurst && attackElapsed >= CENTER_MEET_MS) {
          flagsRef.current.centerBurst = true;
          if (isParryTie) {
            spawnBurst(centerX, flightY, 34, ['#FACC15', '#F59E0B', '#FEF08A', '#000000'], 130, 400, 'line');
            ringsRef.current.push({
              x: centerX,
              y: flightY,
              maxRadius: 96,
              color: '#EAB308',
              lineWidth: 6,
              createdAt: attackElapsed,
              duration: 420,
            });
            floatLabelsRef.current.push({
              x: centerX,
              y: flightY - 72,
              text: clash.difference === 0 ? 'CLASH DRAW!' : 'CLASH PARRIED!',
              subText:
                clash.difference === 0
                  ? `Exact Tie (${clash.p1Hands.diceValue} vs ${clash.p2Hands.diceValue}) · No Damage`
                  : `Diff 1 (${clash.p1Hands.diceValue} vs ${clash.p2Hands.diceValue}) · No Damage`,
              color: '#B45309',
              createdAt: attackElapsed,
              duration: 1750,
            });
            if (sfxEnabled) soundFx.playHit(false);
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

        if (
          !flagsRef.current.impactBurst &&
          !isParryTie &&
          (p1WinsClash || p2WinsClash) &&
          attackElapsed >= IMPACT_MS
        ) {
          flagsRef.current.impactBurst = true;
          const targetX = p1WinsClash ? p2X : p1X;
          const targetHands: HandClashSnapshot = p1WinsClash ? clash.p2Hands : clash.p1Hands;
          const hpLost = targetHands.hpLost;

          spawnDust(targetX, groundY, p1WinsClash ? 1 : -1, 10);
          spawnBurst(targetX, flightY, 36, ['#EF4444', '#DC2626', '#F87171', '#000000'], 145, 420, 'line');
          ringsRef.current.push({
            x: targetX,
            y: flightY,
            maxRadius: 94,
            color: '#DC2626',
            lineWidth: 6,
            createdAt: attackElapsed,
            duration: 420,
          });
          const subParts: string[] = [];
          if (koFlag) subParts.push('KNOCKOUT!');
          else if (clash.difference >= 4 || Math.max(clash.p1Hands.diceValue, clash.p2Hands.diceValue) >= 10) {
            subParts.push('CRITICAL SLASH!');
          }
          if (clash.streakBonusApplied > 0) subParts.push(`+${clash.streakBonusApplied} Streak`);
          if (clash.modifierBonusApplied > 0) subParts.push(`+${clash.modifierBonusApplied} Surge`);

          if (koFlag || clash.difference >= 4) {
            ringsRef.current.push({
              x: targetX,
              y: flightY,
              maxRadius: 138,
              color: koFlag ? '#F59E0B' : '#EA580C',
              lineWidth: 5,
              createdAt: attackElapsed,
              duration: 540,
            });
          }

          floatLabelsRef.current.push({
            x: targetX,
            y: groundY - 210,
            text: koFlag ? `KO! -${hpLost} DMG` : `-${hpLost} DMG`,
            subText: subParts.length > 0 ? subParts.join(' · ') : undefined,
            color: '#DC2626',
            createdAt: attackElapsed,
            duration: 1450,
          });
          if (sfxEnabled) soundFx.playHit(hpLost >= 6 || koFlag);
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
        if (flagsRef.current.impactBurst && !isParryTie && (p1WinsClash || p2WinsClash)) {
          const sinceHit = attackElapsed - IMPACT_MS;
          if (sinceHit >= 0 && sinceHit < 300) {
            const amp = 13.5 * (1 - sinceHit / 300);
            shakeX = (Math.random() - 0.5) * 2 * amp;
            shakeY = (Math.random() - 0.5) * 2 * amp;
          }
        } else if (flagsRef.current.centerBurst) {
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
          ? easeOutCubic((attackElapsed - WINDUP_START_MS) / (THROW_START_MS - WINDUP_START_MS))
          : 0;
      const throwT =
        attackElapsed !== null && attackElapsed >= THROW_START_MS
          ? Math.min(1, (attackElapsed - THROW_START_MS) / 420)
          : 0;
      const p1IsHit = Boolean(p2WinsClash && attackElapsed !== null && attackElapsed >= IMPACT_MS);
      const p2IsHit = Boolean(p1WinsClash && attackElapsed !== null && attackElapsed >= IMPACT_MS);
      const hitProg =
        attackElapsed !== null && attackElapsed >= IMPACT_MS
          ? Math.min(1, (attackElapsed - IMPACT_MS) / 480)
          : 0;

      const p1Geom = drawStickFigure(ctx, {
        baseX: p1X,
        groundY,
        facing: 1,
        name: gs.players.p1.name,
        stanceLabel: `${info1.code} ${info1.name} (${info1.formulaLabel})`,
        hasHealOffhand: info1.handKind === 'heal' || p1Healed > 0,
        globalTime: now,
        attackElapsed,
        hasThrownSword: attackElapsed !== null && attackElapsed >= THROW_START_MS,
        windupProgress: windupT,
        throwProgress: throwT,
        isHit: p1IsHit,
        hitProgress: hitProg,
        isHealing: p1Healed > 0,
        isActiveTurnHighlight: gs.phase === 'clash_roll' && gs.clashRollSeat === 'p1',
      });

      const p2Geom = drawStickFigure(ctx, {
        baseX: p2X,
        groundY,
        facing: -1,
        name: gs.players.p2.name,
        stanceLabel: `${info2.code} ${info2.name} (${info2.formulaLabel})`,
        hasHealOffhand: info2.handKind === 'heal' || p2Healed > 0,
        globalTime: now,
        attackElapsed,
        hasThrownSword: attackElapsed !== null && attackElapsed >= THROW_START_MS,
        windupProgress: windupT,
        throwProgress: throwT,
        isHit: p2IsHit,
        hitProgress: hitProg,
        isHealing: p2Healed > 0,
        isActiveTurnHighlight: gs.phase === 'clash_roll' && gs.clashRollSeat === 'p2',
      });

      // Overhead individual dice boxes (1, 2, or 3+ dice based on player's chosen skill)
      const p1Highlight = !clash
        ? 'neutral'
        : isParryTie
        ? 'tie'
        : p1WinsClash
        ? 'win'
        : 'lose';
      const p2Highlight = !clash
        ? 'neutral'
        : isParryTie
        ? 'tie'
        : p2WinsClash
        ? 'win'
        : 'lose';

      drawMultiDiceTray(
        ctx,
        p1Geom.headX,
        p1Geom.headY - 102,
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
        p2Geom.headY - 102,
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
      if (attackElapsed !== null && clash && attackElapsed >= THROW_START_MS) {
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
          if (attackElapsed < CENTER_MEET_MS) {
            const t = easeInOutQuad((attackElapsed - THROW_START_MS) / (CENTER_MEET_MS - THROW_START_MS));
            const s1x = p1X + 54 + (centerX - 32 - (p1X + 54)) * t;
            const s2x = p2X - 54 + (centerX + 32 - (p2X - 54)) * t;
            drawSpeedStreaks(s1x, 1, 'rgba(245, 158, 11, 0.35)', 54);
            drawSpeedStreaks(s2x, -1, 'rgba(245, 158, 11, 0.35)', 54);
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
          const winAngle = winnerIsP1 ? 0 : Math.PI;
          const winDir: 1 | -1 = winnerIsP1 ? 1 : -1;

          const loseStartX = winnerIsP1 ? p2X - 54 : p1X + 54;
          const loseAngle = winnerIsP1 ? Math.PI : 0;

          if (attackElapsed < CENTER_MEET_MS) {
            const t = easeInOutQuad((attackElapsed - THROW_START_MS) / (CENTER_MEET_MS - THROW_START_MS));
            const lx = loseStartX + (centerX - loseStartX) * t;
            drawSpeedStreaks(lx, winnerIsP1 ? -1 : 1, 'rgba(100, 116, 139, 0.28)', 38);
            drawSwordShape(ctx, lx, flightY, loseAngle, 1.0);
          } else {
            drawFallingSword(centerX, flightY, winDir, attackElapsed - CENTER_MEET_MS);
          }

          if (attackElapsed <= IMPACT_MS + 110) {
            const t = Math.min(1, (attackElapsed - THROW_START_MS) / (IMPACT_MS - THROW_START_MS));
            const wx = winStartX + (winEndX - winStartX) * easeInOutQuad(t);
            drawSpeedStreaks(wx, winDir, 'rgba(217, 119, 6, 0.45)', 78);
            drawSwordShape(ctx, wx, flightY, winAngle, 1.24, '#D97706');
          } else {
            drawFallingSword(winEndX, flightY, winnerIsP1 ? -1 : 1, attackElapsed - (IMPACT_MS + 110));
          }
        }

        const sinceCenter = attackElapsed - CENTER_MEET_MS;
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

        if (flagsRef.current.impactBurst && !isParryTie && (p1WinsClash || p2WinsClash)) {
          const sinceHit = attackElapsed - IMPACT_MS;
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
      }

      ctx.restore();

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
  const activePlayerName = gameState.players[activeSeat].name;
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
      className="fixed inset-0 z-50 bg-white transition-opacity duration-300"
      style={{ opacity: fadeOpacity }}
    >
      <canvas
        ref={canvasRef}
        data-testid="stick-figure-clash-canvas"
        className="block h-full w-full"
      />

      {/* Top Centered Header + Turn-Wise Roll Status / Controls */}
      <div
        data-testid="stickman-roll-stage"
        className="fixed inset-x-0 top-4 z-10 flex flex-col items-center gap-2.5 px-4 pointer-events-none"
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
              {clashOutcome.isSwordTie
                ? 'Clash Draw / Parried!'
                : `${clashOutcome.winnerSeat === 'p1' ? gameState.players.p1.name : gameState.players.p2.name} Wins the Clash!`}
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
            <strong>{gameState.players.p1.name}:</strong>{' '}
            {p1Roll ? p1Roll.breakdown : `Pending (${p1Info.dicePoolLabel})`}
          </div>
          <div
            data-testid="p2-rolled-dice"
            className="rounded-lg border border-slate-300 bg-white/95 px-3 py-1.5 text-slate-800 shadow-xs"
          >
            <strong>{gameState.players.p2.name}:</strong>{' '}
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
                  ? `${gameState.players.p2.name} is rolling ${p2Info.dicePoolLabel}...`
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
          className="fixed right-5 top-5 z-20 rounded-lg border border-slate-300 bg-white/90 px-3 py-1.5 text-xs font-bold text-slate-600 shadow-sm transition hover:border-slate-900 hover:text-slate-900 cursor-pointer"
        >
          Skip →
        </button>
      )}
    </div>
  );
};
