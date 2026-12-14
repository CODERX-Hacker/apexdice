class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public playCoinFlip(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Crisp metallic cricket coin flick "ping!" with harmonic overtone
    const freqs = [2150, 3240, 4420];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.96, now + 0.42);
      gain.gain.setValueAtTime(idx === 0 ? 0.085 : 0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.44);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.46);
    });
  }

  public playCoinLand(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [1380, 1760].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      gain.gain.setValueAtTime(0.06 / (i + 1), now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.15);
    });
  }

  public playDiceRoll(count = 3): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < Math.min(count, 6); i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const baseFreq = 220 + ((i * 53) % 160) + (Math.random() * 40 - 20);
      osc.frequency.setValueAtTime(baseFreq, now + i * 0.055);
      osc.frequency.exponentialRampToValueAtTime(110, now + i * 0.055 + 0.045);

      gain.gain.setValueAtTime(0.08, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.05);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.055);
    }
  }

  public playCoinBuy(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      gain.gain.setValueAtTime(0.09, now + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.17);
    });
  }

  public playHit(heavy = false): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(heavy ? 160 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + (heavy ? 0.22 : 0.14));

    gain.gain.setValueAtTime(heavy ? 0.14 : 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.24 : 0.15));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playVictory(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      gain.gain.setValueAtTime(0.09, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.28);
    });
  }

  /** Sharp 0.3s manga impact freeze-frame crack + sub drop. */
  public playHitStopFlash(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.26);
    subGain.gain.setValueAtTime(0.2, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.29);

    const crack = ctx.createOscillator();
    const crackGain = ctx.createGain();
    crack.type = 'square';
    crack.frequency.setValueAtTime(1680, now);
    crack.frequency.exponentialRampToValueAtTime(210, now + 0.07);
    crackGain.gain.setValueAtTime(0.075, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    crack.connect(crackGain);
    crackGain.connect(ctx.destination);
    crack.start(now);
    crack.stop(now + 0.09);
  }

  /** Metallic sniper bolt clack + scope target-lock ping. */
  public playSniperBolt(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [980, 1420, 740].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.065);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.6, now + i * 0.065 + 0.05);
      gain.gain.setValueAtTime(0.08, now + i * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.07);
    });
  }

  /** Supersonic anti-materiel sniper blast. */
  public playSniperShot(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.34);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  /** Crystalline cryo freeze chime or ice shatter burst. */
  public playCryoEffect(shatter = false): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = shatter ? [2400, 3100, 1850, 2750, 1400] : [1320, 1760, 2640];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = shatter ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.03);
      osc.frequency.exponentialRampToValueAtTime(f * (shatter ? 0.55 : 1.15), now + i * 0.03 + 0.22);
      gain.gain.setValueAtTime(shatter ? 0.075 : 0.06, now + i * 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.03 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.03);
      osc.stop(now + i * 0.03 + 0.26);
    });
  }

  /** Tactical airstrike air-raid klaxon + bomb whistle or heavy layered nuclear detonation rumble. */
  public playNukeEffect(detonate = false): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (detonate) {
      // Sub-bass nuclear thump
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sawtooth';
      sub.frequency.setValueAtTime(118, now);
      sub.frequency.exponentialRampToValueAtTime(22, now + 0.95);
      subGain.gain.setValueAtTime(0.28, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 1.02);

      // Filtered broadband shockwave explosion roar
      const len = Math.floor(ctx.sampleRate * 0.95);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.35);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + 0.9);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.26, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.94);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.95);
    } else {
      // Dual-tone air-raid warning siren
      const siren = ctx.createOscillator();
      const sGain = ctx.createGain();
      siren.type = 'sawtooth';
      siren.frequency.setValueAtTime(480, now);
      siren.frequency.linearRampToValueAtTime(860, now + 0.24);
      siren.frequency.linearRampToValueAtTime(480, now + 0.52);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      sGain.gain.setValueAtTime(0.065, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.54);
      siren.connect(lp);
      lp.connect(sGain);
      sGain.connect(ctx.destination);
      siren.start(now);
      siren.stop(now + 0.56);

      // Falling warhead whistle dive
      const whistle = ctx.createOscillator();
      const wGain = ctx.createGain();
      whistle.type = 'sine';
      whistle.frequency.setValueAtTime(1650, now + 0.42);
      whistle.frequency.exponentialRampToValueAtTime(290, now + 1.08);
      wGain.gain.setValueAtTime(0.001, now + 0.42);
      wGain.gain.linearRampToValueAtTime(0.055, now + 0.6);
      wGain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
      whistle.connect(wGain);
      wGain.connect(ctx.destination);
      whistle.start(now + 0.42);
      whistle.stop(now + 1.12);
    }
  }

  /** Hollow Purple harmonic singularity merge or erasing beam snap. */
  public playHollowPurpleEffect(launch = false): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = launch ? [92, 184, 552] : [220, 330, 440];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = launch ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(launch ? f * 0.45 : f * 1.35, now + (launch ? 0.55 : 0.38));
      gain.gain.setValueAtTime(launch ? 0.11 / (idx + 1) : 0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (launch ? 0.58 : 0.4));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + (launch ? 0.6 : 0.42));
    });
  }

  /** Tailored procedural audio cues for Pack 2 signature finishers. */
  public playPack2FinisherEffect(koId: string, impact = false): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (koId === 'frag_out') {
      if (!impact) {
        // Metallic pin ring clink
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1920, now);
        osc.frequency.exponentialRampToValueAtTime(1240, now + 0.14);
        g.gain.setValueAtTime(0.08, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.17);
      } else {
        this.playNukeEffect(true);
      }
      return;
    }

    if (koId === 'black_flash') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(impact ? 140 : 420, now);
      osc.frequency.exponentialRampToValueAtTime(impact ? 28 : 190, now + (impact ? 0.36 : 0.22));
      g.gain.setValueAtTime(impact ? 0.22 : 0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (impact ? 0.38 : 0.24));
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
      return;
    }

    if (koId === 'orbital_laser') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = impact ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(impact ? 880 : 1200, now);
      osc.frequency.exponentialRampToValueAtTime(impact ? 68 : 1850, now + (impact ? 0.65 : 0.28));
      g.gain.setValueAtTime(impact ? 0.18 : 0.07, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (impact ? 0.68 : 0.3));
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.7);
      return;
    }

    if (koId === 'gatling_barrage') {
      const shots = impact ? 1 : 5;
      for (let i = 0; i < shots; i++) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(impact ? 150 : 280 + i * 35, now + i * 0.07);
        osc.frequency.exponentialRampToValueAtTime(impact ? 32 : 95, now + i * 0.07 + (impact ? 0.42 : 0.055));
        g.gain.setValueAtTime(impact ? 0.22 : 0.065, now + i * 0.07);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + (impact ? 0.45 : 0.06));
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + i * 0.07);
        osc.stop(now + i * 0.07 + (impact ? 0.46 : 0.07));
      }
      return;
    }

    // crimson_chain, soul_reaper, magma_eruption, gravity_crush
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = koId === 'soul_reaper' ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(
      koId === 'soul_reaper' ? (impact ? 1480 : 620) : impact ? 180 : 340,
      now,
    );
    osc.frequency.exponentialRampToValueAtTime(
      koId === 'soul_reaper' ? (impact ? 420 : 940) : impact ? 42 : 120,
      now + (impact ? 0.42 : 0.26),
    );
    g.gain.setValueAtTime(impact ? 0.16 : 0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (impact ? 0.44 : 0.28));
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.46);
  }

  /** Tailored procedural audio cues for Pack 3 signature finishers. */
  public playPack3FinisherEffect(koId: string, impact = false): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (koId === 'domain_collapse' || koId === 'judgement_cut') {
      const slashes = impact ? 5 : 1;
      for (let i = 0; i < slashes; i++) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = koId === 'judgement_cut' ? 'triangle' : 'sawtooth';
        const base = koId === 'judgement_cut' ? (impact ? 1480 + i * 210 : 2100) : impact ? 640 + i * 95 : 220;
        osc.frequency.setValueAtTime(base, now + i * 0.055);
        osc.frequency.exponentialRampToValueAtTime(
          koId === 'judgement_cut' ? base * 0.48 : 95,
          now + i * 0.055 + (impact ? 0.18 : 0.14),
        );
        g.gain.setValueAtTime(impact ? 0.095 : 0.065, now + i * 0.055);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + (impact ? 0.2 : 0.15));
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + i * 0.055);
        osc.stop(now + i * 0.055 + 0.22);
      }
      return;
    }

    if (koId === 'railgun_coin') {
      if (!impact) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1650, now);
        osc.frequency.exponentialRampToValueAtTime(2420, now + 0.22);
        g.gain.setValueAtTime(0.08, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.25);
      } else {
        this.playSniperShot();
      }
      return;
    }

    if (koId === 'time_stop' || koId === 'black_hole') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(impact ? 240 : 480, now);
      osc.frequency.exponentialRampToValueAtTime(impact ? 36 : 95, now + (impact ? 0.62 : 0.34));
      g.gain.setValueAtTime(impact ? 0.22 : 0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (impact ? 0.65 : 0.36));
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.68);
      return;
    }

    if (koId === 'mirror_dimension') {
      this.playCryoEffect(impact);
      return;
    }

    if (koId === 'hellfire_slam') {
      this.playNukeEffect(impact);
      return;
    }

    // dragon_fang
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(impact ? 190 : 320, now);
    osc.frequency.exponentialRampToValueAtTime(impact ? 880 : 640, now + (impact ? 0.38 : 0.26));
    g.gain.setValueAtTime(impact ? 0.16 : 0.075, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.44);
  }
}

export const soundFx = new SoundManager();
