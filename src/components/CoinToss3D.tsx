import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ArrowRight, Coins, Crown, Sparkles } from 'lucide-react';
import { CoinSide, GameState, SeatId, TossReward } from '../game/types';
import { soundFx } from '../utils/sound';

interface CoinToss3DProps {
  state: GameState;
  canInteractCaller: boolean;
  myOnlineSeat: SeatId | null;
  onTossCoin: (call: CoinSide) => void;
  onClaimReward: (reward: TossReward) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return true;
  }
}

function createCoinFaceTexture(side: CoinSide, maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Radial brushed metallic disc
  const grad = ctx.createRadialGradient(cx - 60, cy - 60, 20, cx, cy, 250);
  if (side === 'heads') {
    grad.addColorStop(0, '#FFF5C0');
    grad.addColorStop(0.45, '#F5C443');
    grad.addColorStop(0.85, '#C88A16');
    grad.addColorStop(1, '#8C5B0A');
  } else {
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.45, '#E2E8F0');
    grad.addColorStop(0.82, '#94A3B8');
    grad.addColorStop(1, '#475569');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Fine concentric lathe rings
  ctx.strokeStyle = side === 'heads' ? 'rgba(120, 65, 5, 0.22)' : 'rgba(30, 41, 59, 0.18)';
  ctx.lineWidth = 2;
  for (let r = 36; r < 236; r += 16) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Outer engraved bead ring
  const beadColor = side === 'heads' ? '#78350F' : '#1E293B';
  ctx.fillStyle = beadColor;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const bx = cx + Math.cos(a) * 226;
    const by = cy + Math.sin(a) * 226;
    ctx.beginPath();
    ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Inner circle border
  ctx.strokeStyle = beadColor;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy, 206, 0, Math.PI * 2);
  ctx.stroke();

  if (side === 'heads') {
    // Bold Royal Cricket Crown Emblem
    ctx.save();
    ctx.translate(cx, cy - 34);
    ctx.fillStyle = '#78350F';
    ctx.strokeStyle = '#FEF3C7';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-78, 38);
    ctx.lineTo(-92, -32);
    ctx.lineTo(-40, 4);
    ctx.lineTo(0, -64);
    ctx.lineTo(40, 4);
    ctx.lineTo(92, -32);
    ctx.lineTo(78, 38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crown jewels
    ctx.fillStyle = '#FEF3C7';
    [
      [-48, 18],
      [0, 12],
      [48, 18],
    ].forEach(([jx, jy]) => {
      ctx.beginPath();
      ctx.arc(jx, jy, 9, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

    // Crisp HEADS label
    ctx.fillStyle = '#451A03';
    ctx.font = '900 66px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HEADS', cx, cy + 90);

    ctx.font = '700 22px ui-monospace, monospace';
    ctx.fillStyle = '#78350F';
    ctx.fillText('★ TRIAD MATCH TOSS ★', cx, cy - 150);
  } else {
    // Bold Octa D8 Diamond Crest for TAILS
    ctx.save();
    ctx.translate(cx, cy - 30);
    ctx.fillStyle = '#1E3A8A';
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, -76);
    ctx.lineTo(76, 0);
    ctx.lineTo(0, 76);
    ctx.lineTo(-76, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner octa facet lines
    ctx.strokeStyle = '#93C5FD';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, -76);
    ctx.lineTo(-34, 10);
    ctx.lineTo(34, 10);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 76);
    ctx.lineTo(-34, 10);
    ctx.moveTo(0, 76);
    ctx.lineTo(34, 10);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 48px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('8', 0, -4);
    ctx.restore();

    // Crisp TAILS label
    ctx.fillStyle = '#0F172A';
    ctx.font = '900 66px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TAILS', cx, cy + 94);

    ctx.font = '700 22px ui-monospace, monospace';
    ctx.fillStyle = '#334155';
    ctx.fillText('◆ OCTA ARENA CREST ◆', cx, cy - 150);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

function createReededEdgeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  for (let x = 0; x < 512; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? '#F5C443' : '#925B0E';
    ctx.fillRect(x, 0, 4, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function createPitchTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Stadium pitch grass with crisp mowed bands
  const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 256);
  grad.addColorStop(0, '#D1FAE5');
  grad.addColorStop(0.55, '#A7F3D0');
  grad.addColorStop(1, '#6EE7B7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle mowed stadium stripes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  for (let y = 0; y < size; y += 48) {
    ctx.fillRect(0, y, size, 24);
  }

  // Central cricket pitch strip (clean warm cream clay)
  ctx.fillStyle = '#FEF3C7';
  ctx.fillRect(cx - 54, 48, 108, size - 96);

  // Crisp white popping crease markings
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 6;
  ctx.strokeRect(cx - 54, 48, 108, size - 96);
  ctx.beginPath();
  ctx.moveTo(cx - 72, 118);
  ctx.lineTo(cx + 72, 118);
  ctx.moveTo(cx - 72, size - 118);
  ctx.lineTo(cx + 72, size - 118);
  ctx.stroke();

  // Outer 30-yard cricket circle dashed white boundary
  ctx.setLineDash([12, 10]);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
  grad.addColorStop(0.6, 'rgba(15, 23, 42, 0.16)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export const CoinToss3D: React.FC<CoinToss3DProps> = ({
  state,
  canInteractCaller,
  myOnlineSeat,
  onTossCoin,
  onClaimReward,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [selectedCall, setSelectedCall] = useState<CoinSide>('heads');
  const [animState, setAnimState] = useState<'idle' | 'flipping' | 'settled'>(
    state.coinToss.result ? 'settled' : 'idle',
  );

  // Refs read by the stable Three.js render loop
  const targetSideRef = useRef<CoinSide>(state.coinToss.result ?? 'heads');
  const flipStartMsRef = useRef<number | null>(null);
  const animPhaseRef = useRef<'idle' | 'flipping' | 'settled'>(
    state.coinToss.result ? 'settled' : 'idle',
  );
  const landSoundPlayedRef = useRef<boolean>(false);
  const dragAngleRef = useRef<number>(0);
  const dragPitchRef = useRef<number>(0.42);
  const isDraggingRef = useRef<boolean>(false);
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookTargetRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0.8, 0));

  // Update idle preview side ONLY while waiting for toss
  useEffect(() => {
    if (!state.coinToss.result && animPhaseRef.current === 'idle') {
      targetSideRef.current = selectedCall;
    }
  }, [selectedCall, state.coinToss.result]);

  // Launch the 3D orbit flip the exact instant authoritative result is set!
  useEffect(() => {
    if (state.coinToss.result) {
      targetSideRef.current = state.coinToss.result;
      if (animPhaseRef.current === 'idle') {
        flipStartMsRef.current = performance.now();
        animPhaseRef.current = 'flipping';
        landSoundPlayedRef.current = false;
        setAnimState('flipping');
        soundFx.playCoinFlip();
      }
    } else {
      targetSideRef.current = selectedCall;
      animPhaseRef.current = 'idle';
      flipStartMsRef.current = null;
      setAnimState('idle');
    }
    // Intentionally keyed strictly on state.coinToss.result so changing selectedCall never resets a live toss
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.coinToss.result]);

  // Mount Three.js scene once cleanly
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(300, container.clientWidth || 640);
    const height = Math.max(260, container.clientHeight || 340);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#F8FAFC');

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    camera.position.set(0, 3.1, 5.4);
    camera.lookAt(0, 0.8, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    if (!isSoftwareGl) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.cursor = 'grab';
    container.appendChild(renderer.domElement);

    // Studio IBL reflections via RoomEnvironment (essential for gleaming metallic gold/silver!)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Crisp stadium lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xd1fae5, 0.75);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.8);
    keyLight.position.set(4, 9, 5);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 25;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.85);
    rimLight.position.set(-5, 4, -4);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Grounded Cricket Pitch Medallion Stage
    const pitchTex = createPitchTexture(maxAniso);
    const pitchGeo = new THREE.CylinderGeometry(3.4, 3.6, 0.18, 48);
    const pitchSideMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.55,
      metalness: 0.05,
    });
    const pitchTopMat = new THREE.MeshStandardMaterial({
      map: pitchTex,
      roughness: 0.72,
      metalness: 0.02,
    });
    const pitchPlinth = new THREE.Mesh(pitchGeo, [pitchSideMat, pitchTopMat, pitchSideMat]);
    pitchPlinth.position.y = -0.09;
    pitchPlinth.receiveShadow = !isSoftwareGl;
    scene.add(pitchPlinth);

    // Metallic brass trim ring around the pitch plinth
    const plinthRingGeo = new THREE.TorusGeometry(3.42, 0.045, 12, 64);
    const plinthRingMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.3,
      metalness: 0.8,
    });
    const plinthRing = new THREE.Mesh(plinthRingGeo, plinthRingMat);
    plinthRing.rotation.x = Math.PI / 2;
    plinthRing.position.y = 0.01;
    scene.add(plinthRing);

    // Dynamic contact shadow disc on pitch surface
    const shadowTex = createShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(2.6, 2.6);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.015;
    scene.add(contactShadow);

    // COMPOSITE 7-PART CEREMONIAL CRICKET COIN (THREE.Group)
    const coinGroup = new THREE.Group();
    const headsTex = createCoinFaceTexture('heads', maxAniso);
    const tailsTex = createCoinFaceTexture('tails', maxAniso);
    const edgeTex = createReededEdgeTexture();

    const coinRadius = 1.12;
    const coinThick = 0.16;

    // 1. Milled reeded edge cylinder (open-ended so crisp faces sit recessed inside beveled rims)
    const edgeGeo = new THREE.CylinderGeometry(coinRadius, coinRadius, coinThick, 48, 1, true);
    const edgeMat = new THREE.MeshStandardMaterial({
      map: edgeTex,
      color: 0xf59e0b,
      roughness: 0.28,
      metalness: 0.88,
    });
    const edgeMesh = new THREE.Mesh(edgeGeo, edgeMat);
    edgeMesh.castShadow = !isSoftwareGl;
    coinGroup.add(edgeMesh);

    // 2 & 3. Upper & lower beveled gold rims
    const rimGeo = new THREE.TorusGeometry(coinRadius - 0.02, 0.055, 14, 48);
    const goldRimMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.22,
      metalness: 0.92,
    });
    const topRim = new THREE.Mesh(rimGeo, goldRimMat);
    topRim.rotation.x = Math.PI / 2;
    topRim.position.y = coinThick / 2 - 0.01;
    coinGroup.add(topRim);

    const botRim = new THREE.Mesh(rimGeo, goldRimMat);
    botRim.rotation.x = Math.PI / 2;
    botRim.position.y = -coinThick / 2 + 0.01;
    coinGroup.add(botRim);

    // 4. Front HEADS face (+Y normal — upward when rotation.x = 0)
    const faceGeo = new THREE.CircleGeometry(coinRadius - 0.03, 48);
    const headsMat = new THREE.MeshStandardMaterial({
      map: headsTex,
      roughness: 0.26,
      metalness: 0.82,
    });
    const headsMesh = new THREE.Mesh(faceGeo, headsMat);
    headsMesh.rotation.x = -Math.PI / 2;
    headsMesh.position.y = coinThick / 2 + 0.002;
    coinGroup.add(headsMesh);

    // 5. Back TAILS face (-Y normal — upward when rotation.x = PI)
    const tailsMat = new THREE.MeshStandardMaterial({
      map: tailsTex,
      roughness: 0.26,
      metalness: 0.84,
    });
    const tailsMesh = new THREE.Mesh(faceGeo, tailsMat);
    tailsMesh.rotation.x = Math.PI / 2;
    tailsMesh.position.y = -coinThick / 2 - 0.002;
    coinGroup.add(tailsMesh);

    // 6 & 7. Engraved inner metallic rings on both faces
    const innerRingGeo = new THREE.TorusGeometry(0.92, 0.02, 10, 48);
    const innerRingTop = new THREE.Mesh(innerRingGeo, goldRimMat);
    innerRingTop.rotation.x = Math.PI / 2;
    innerRingTop.position.y = coinThick / 2 + 0.012;
    coinGroup.add(innerRingTop);

    const silverRingMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.2,
      metalness: 0.92,
    });
    const innerRingBot = new THREE.Mesh(innerRingGeo, silverRingMat);
    innerRingBot.rotation.x = Math.PI / 2;
    innerRingBot.position.y = -coinThick / 2 - 0.012;
    coinGroup.add(innerRingBot);

    coinGroup.position.set(0, 1.15, 0);
    scene.add(coinGroup);

    // Pointer drag orbit controls on the 3D viewport
    const canvasEl = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      isDraggingRef.current = true;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      canvasEl.style.cursor = 'grabbing';
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDraggingRef.current) return;
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      dragAngleRef.current -= dx * 0.01;
      dragPitchRef.current = THREE.MathUtils.clamp(dragPitchRef.current + dy * 0.005, 0.2, 1.15);
    };
    const onPointerUp = () => {
      isDraggingRef.current = false;
      canvasEl.style.cursor = 'grab';
    };
    canvasEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // ResizeObserver for crisp responsive framing
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(280, Math.floor(entry.contentRect.width));
        const h = Math.max(240, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    // Animation loop with mandatory Software WebGL pacing (`afterDraw`)
    let disposed = false;
    let rafId: number | null = null;
    let timerId: number | null = null;
    const startClockMs = performance.now();
    const FLIP_DURATION_MS = 1850;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          if (!sync || gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED) {
            if (sync) gl.deleteSync(sync);
            timerId = window.setTimeout(cb, 80);
          } else {
            timerId = window.setTimeout(poll, 16);
          }
        };
        poll();
      } else {
        timerId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const tSec = (now - startClockMs) * 0.001;
      const phase = animPhaseRef.current;

      if (phase === 'idle') {
        // Gentle ceremonial hover + smooth 3D orbit showcasing the coin
        if (!isDraggingRef.current) {
          dragAngleRef.current += isSoftwareGl ? 0.06 : 0.009;
        }
        const hoverY = 1.12 + Math.sin(tSec * 2.2) * 0.1;
        coinGroup.position.set(0, hoverY, 0);

        const desiredX = targetSideRef.current === 'heads' ? 0.35 : Math.PI - 0.35;
        coinGroup.rotation.x = THREE.MathUtils.lerp(coinGroup.rotation.x, desiredX, 0.14);
        coinGroup.rotation.z = Math.sin(tSec * 1.4) * 0.09;
        coinGroup.rotation.y = tSec * 0.45;

        const orbitDist = 5.1;
        const camX = Math.sin(dragAngleRef.current) * orbitDist * Math.cos(dragPitchRef.current);
        const camZ = Math.cos(dragAngleRef.current) * orbitDist * Math.cos(dragPitchRef.current);
        const camY = 1.1 + Math.sin(dragPitchRef.current) * orbitDist;
        camera.position.set(camX, camY, camZ);
        camera.lookAt(0, 0.95, 0);

        const s = THREE.MathUtils.clamp(1.12 - hoverY * 0.18, 0.45, 1.0);
        contactShadow.scale.set(s, s, 1);
        shadowMat.opacity = 0.55;
      } else if (phase === 'flipping' && flipStartMsRef.current !== null) {
        const elapsed = now - flipStartMsRef.current;
        const p = Math.min(1, elapsed / FLIP_DURATION_MS);

        // Parabolic cricket-match toss arc (0..0.76) + two crisp pitch bounces (0.76..1.0)
        let coinY = 0.11;
        if (p < 0.76) {
          const arcT = p / 0.76;
          coinY = 0.11 + 4.25 * 4 * arcT * (1 - arcT);
        } else if (p < 0.9) {
          if (!landSoundPlayedRef.current) {
            landSoundPlayedRef.current = true;
            soundFx.playCoinLand();
          }
          const b1 = (p - 0.76) / 0.14;
          coinY = 0.11 + 0.62 * 4 * b1 * (1 - b1);
        } else {
          const b2 = (p - 0.9) / 0.1;
          coinY = 0.11 + 0.16 * 4 * b2 * (1 - b2);
        }

        coinGroup.position.set(0, coinY, 0);

        // Multi-axis rapid spin landing cleanly on exact winning face (0 for HEADS, PI for TAILS)
        const baseTurns = 6 * Math.PI * 2; // 6 full crisp flips
        const finalAngleX = targetSideRef.current === 'heads' ? baseTurns : baseTurns + Math.PI;
        const easeSpin = 1 - Math.pow(1 - Math.min(1, p / 0.84), 2.35);
        coinGroup.rotation.x = finalAngleX * easeSpin;
        coinGroup.rotation.z = Math.sin(p * Math.PI * 5) * (1 - p) * 0.42;
        coinGroup.rotation.y = p * Math.PI * 2;

        // Dramatic 360° cricket-broadcast 3D ORBIT CAMERA tracking the tossed coin!
        const orbitAngle = dragAngleRef.current + p * Math.PI * 1.85;
        const radius = THREE.MathUtils.lerp(5.2, 4.35, p);
        const camY = 1.65 + coinY * 0.72 + Math.sin(p * Math.PI) * 1.4;
        camera.position.set(Math.sin(orbitAngle) * radius, camY, Math.cos(orbitAngle) * radius);
        camera.lookAt(0, Math.max(0.35, coinY * 0.78), 0);

        // Contact shadow shrinks & softens when coin climbs high
        const shadowScale = THREE.MathUtils.clamp(1.0 - coinY * 0.15, 0.25, 1.0);
        contactShadow.scale.set(shadowScale, shadowScale, 1);
        shadowMat.opacity = THREE.MathUtils.clamp(0.75 - coinY * 0.13, 0.15, 0.78);

        if (p >= 1) {
          animPhaseRef.current = 'settled';
          dragAngleRef.current = orbitAngle;
          setAnimState('settled');
        }
      } else {
        // Settled showcase: coin rests crisply flat on the arena stage showing winning face + smooth camera settle
        if (!isDraggingRef.current) {
          dragAngleRef.current += isSoftwareGl ? 0.042 : 0.0055;
        }
        coinGroup.position.set(0, 0.11, 0);
        coinGroup.rotation.x = targetSideRef.current === 'heads' ? 0 : Math.PI;
        coinGroup.rotation.z = THREE.MathUtils.lerp(coinGroup.rotation.z, 0, 0.18);

        const orbitDist = 3.9;
        const desiredCam = new THREE.Vector3(
          Math.sin(dragAngleRef.current) * orbitDist,
          2.95,
          Math.cos(dragAngleRef.current) * orbitDist,
        );
        camera.position.lerp(desiredCam, isSoftwareGl ? 0.34 : 0.12);
        lookTargetRef.current.lerp(new THREE.Vector3(0, 0.1, 0), isSoftwareGl ? 0.38 : 0.14);
        camera.lookAt(lookTargetRef.current);

        contactShadow.scale.set(1.02, 1.02, 1);
        shadowMat.opacity = 0.75;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (timerId !== null) window.clearTimeout(timerId);
      resizeObserver.disconnect();
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      headsTex.dispose();
      tailsTex.dispose();
      edgeTex.dispose();
      pitchTex.dispose();
      shadowTex.dispose();
      envRT.dispose();
      renderer.dispose();
      if (canvasEl.parentNode === container) {
        container.removeChild(canvasEl);
      }
    };
  }, []);

  const toss = state.coinToss;
  const callerName = state.players[toss.callerSeat].name;
  const winnerName = toss.winnerSeat ? state.players[toss.winnerSeat].name : null;

  const isAiWinner =
    (state.mode === 'ai' || state.mode === 'demo') && toss.winnerSeat === 'p2';
  const canChooseReward =
    animState === 'settled' &&
    toss.winnerSeat !== null &&
    (state.mode === 'local' ||
      ((state.mode === 'ai' || state.mode === 'demo') && toss.winnerSeat === 'p1') ||
      (state.mode === 'online' && myOnlineSeat === toss.winnerSeat));

  const handleLaunchToss = () => {
    if (!canInteractCaller || toss.result !== null || animState === 'flipping') return;
    onTossCoin(selectedCall);
  };

  return (
    <section
      aria-label="Match 3D Coin Flip"
      data-testid="coin-toss-screen"
      className="bg-white border-2 border-slate-300 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono font-semibold text-amber-700">
            <Crown className="w-4 h-4" aria-hidden="true" />
            <span>Match Opening · Coin Toss</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            {toss.result && animState === 'settled'
              ? `${toss.result.toUpperCase()}! ${winnerName} Won the Toss`
              : animState === 'flipping'
              ? 'Coin in the Air…'
              : `${callerName}, Call Heads or Tails`}
          </h2>
          <p className="text-sm text-slate-600">
            {toss.result && animState === 'settled'
              ? `${callerName} called ${toss.call?.toUpperCase()} · Coin landed ${toss.result.toUpperCase()}. Toss winner picks their Round 1 advantage!`
              : 'Pick your call below, drag the 3D coin to inspect it, and click Toss Coin for the live 3D orbit flip.'}
          </p>
        </div>

        <div className="text-right font-mono text-xs text-slate-500">
          <div className="font-bold text-slate-800">
            {state.players.p1.name} vs {state.players.p2.name}
          </div>
          <div>
            First to {state.config.targetWins} KOs · Max 3 Active Skills/Round
          </div>
        </div>
      </div>

      {/* 3D Orbit Coin Canvas */}
      <div className="relative rounded-2xl border-2 border-slate-200 overflow-hidden bg-slate-50">
        <div
          ref={mountRef}
          data-testid="coin-toss-3d-canvas"
          className="w-full h-[300px] sm:h-[360px]"
          aria-label="Interactive 3D orbiting coin flip"
        />
        <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-white/90 border border-slate-200 font-mono text-[11px] font-bold text-slate-700 pointer-events-none">
          {animState === 'flipping'
            ? '3D ORBIT CAM · TRACKING TOSS'
            : animState === 'settled'
            ? `LANDED: ${toss.result?.toUpperCase()}`
            : `DRAG TO ORBIT · CALL: ${selectedCall.toUpperCase()}`}
        </div>
      </div>

      {/* Controls: Call Heads/Tails + Toss Coin OR Claim Captain Advantage */}
      {!toss.result ? (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-1">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={!canInteractCaller}
              onClick={() => setSelectedCall('heads')}
              data-testid="call-heads-btn"
              className={`flex-1 sm:flex-none px-5 py-3 rounded-xl border-2 font-display font-extrabold text-sm transition-colors cursor-pointer whitespace-nowrap ${
                selectedCall === 'heads'
                  ? 'bg-amber-50 border-amber-500 text-amber-950'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              ★ Call HEADS (Crown)
            </button>
            <button
              type="button"
              disabled={!canInteractCaller}
              onClick={() => setSelectedCall('tails')}
              data-testid="call-tails-btn"
              className={`flex-1 sm:flex-none px-5 py-3 rounded-xl border-2 font-display font-extrabold text-sm transition-colors cursor-pointer whitespace-nowrap ${
                selectedCall === 'tails'
                  ? 'bg-indigo-50 border-indigo-500 text-indigo-950'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              ◆ Call TAILS (Diamond)
            </button>
          </div>

          <button
            type="button"
            disabled={!canInteractCaller || animState === 'flipping'}
            onClick={handleLaunchToss}
            data-testid="toss-coin-btn"
            className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-200 disabled:text-slate-500 text-slate-950 font-extrabold text-base transition-colors cursor-pointer whitespace-nowrap shadow-sm"
          >
            <Sparkles className="w-5 h-5" aria-hidden="true" />
            {canInteractCaller ? `Toss Coin (${selectedCall.toUpperCase()})` : `Waiting for ${callerName} to Toss...`}
          </button>
        </div>
      ) : animState === 'flipping' ? (
        <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-center font-mono text-sm font-bold text-amber-900">
          {callerName} called {toss.call?.toUpperCase()} — Watching 3D orbit flip…
        </div>
      ) : (
        /* Settled Toss Result & Captain Advantage Selection */
        <div
          data-testid="toss-result-panel"
          className="rounded-xl bg-slate-50 border-2 border-emerald-400 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-display font-bold text-slate-900 text-base">
              {winnerName} won the Coin Toss ({toss.result.toUpperCase()})!
            </div>
            <span className="font-mono text-xs font-semibold text-emerald-700">
              {canChooseReward
                ? 'Choose your Match Opening Advantage:'
                : isAiWinner
                ? `${winnerName} elects Shop First (+1 Bonus CR)`
                : `Waiting for ${winnerName} to choose advantage...`}
            </span>
          </div>

          {canChooseReward ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onClaimReward('shop_first_credit')}
                data-testid="toss-reward-credit-btn"
                className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer text-left shadow-sm"
              >
                <div className="flex items-center gap-2.5">
                  <Coins className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <div>
                    <div className="font-display font-extrabold">Elect to Shop First</div>
                    <div className="text-xs font-normal text-slate-900/80">
                      +1 Bonus Credit &amp; spin Round 1 Shop first
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onClaimReward('counter_shop_credits')}
                data-testid="toss-reward-counter-btn"
                className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm transition-colors cursor-pointer text-left shadow-sm"
              >
                <div className="flex items-center gap-2.5">
                  <Coins className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
                  <div>
                    <div className="font-display font-extrabold">Elect to Counter-Shop</div>
                    <div className="text-xs font-normal text-slate-300">
                      Opponent shops first · You earn +2 Bonus Credits
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          ) : isAiWinner ? (
            <button
              type="button"
              onClick={() => onClaimReward('shop_first_credit')}
              data-testid="toss-continue-shop-btn"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition-colors cursor-pointer shadow-sm"
            >
              Proceed to Round 1 Shop
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      )}
    </section>
  );
};
