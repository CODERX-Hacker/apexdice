import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  computeSpatialAudioParams,
  computeVoiceActivity,
  isMicTransmitting,
  MicMode,
} from '../game/proximityAudio';
import { SeatId } from '../game/types';

export type MicPermissionState = 'idle' | 'granted' | 'denied' | 'unavailable';

export interface VoiceTelemetrySnapshot {
  enabled: boolean;
  localSpeaking: boolean;
  remoteSpeaking: boolean;
  micPermission: MicPermissionState;
  peerConnected: boolean;
  proximityZone: 'close' | 'mid' | 'far' | 'deafened';
}

interface VoiceSignalDoc {
  signalId: string;
  roomCode: string;
  senderSeat: SeatId;
  kind: 'offer' | 'answer' | 'ice';
  payload: string;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export class ProximityVoiceController {
  private listeners = new Set<(snap: VoiceTelemetrySnapshot) => void>();
  private snapshot: VoiceTelemetrySnapshot = {
    enabled: false,
    localSpeaking: false,
    remoteSpeaking: false,
    micPermission: 'idle',
    peerConnected: false,
    proximityZone: 'mid',
  };

  private enabled = false;
  private micMode: MicMode = 'muted';
  private pttPressed = false;
  private deafened = false;

  private roomCode: string | null = null;
  private mySeat: SeatId | null = null;

  private pc: RTCPeerConnection | null = null;
  private unsubSignals: Unsubscribe | null = null;
  private seenSignals = new Set<string>();
  private pendingIce: RTCIceCandidateInit[] = [];
  private makingOffer = false;

  private localStream: MediaStream | null = null;
  private audioSender: RTCRtpSender | null = null;
  private micRequestPromise: Promise<MediaStream | null> | null = null;

  private audioCtx: AudioContext | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private localData: Uint8Array<ArrayBuffer> | null = null;
  private remoteSource: MediaStreamAudioSourceNode | null = null;
  private remoteFilter: BiquadFilterNode | null = null;
  private remotePanner: StereoPannerNode | null = null;
  private remoteGain: GainNode | null = null;
  private remoteAnalyser: AnalyserNode | null = null;
  private remoteData: Uint8Array<ArrayBuffer> | null = null;
  private fallbackAudioEl: HTMLAudioElement | null = null;

  private vadTimer: number | null = null;
  private distanceNorm = 0.5;
  private relativeHorizontal = 0;

  subscribe(listener: (snap: VoiceTelemetrySnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(partial: Partial<VoiceTelemetrySnapshot>): void {
    const next = { ...this.snapshot, ...partial };
    if (
      next.enabled === this.snapshot.enabled &&
      next.localSpeaking === this.snapshot.localSpeaking &&
      next.remoteSpeaking === this.snapshot.remoteSpeaking &&
      next.micPermission === this.snapshot.micPermission &&
      next.peerConnected === this.snapshot.peerConnected &&
      next.proximityZone === this.snapshot.proximityZone
    ) {
      return;
    }
    this.snapshot = next;
    for (const cb of this.listeners) {
      cb(next);
    }
  }

  async setVoiceControls(
    enabled: boolean,
    micMode: MicMode,
    pttPressed: boolean,
    deafened: boolean,
  ): Promise<void> {
    const wasEnabled = this.enabled;
    this.enabled = enabled;
    this.micMode = micMode;
    this.pttPressed = pttPressed;
    this.deafened = deafened;

    if (!enabled) {
      this.stopLocalMic();
      this.teardownPeerAndSignals();
      this.emit({
        enabled: false,
        localSpeaking: false,
        remoteSpeaking: false,
        peerConnected: false,
      });
      return;
    }

    this.emit({ enabled: true });

    if (!wasEnabled && this.roomCode && this.mySeat && !this.pc) {
      this.startPeerAndSignals(this.roomCode, this.mySeat);
    }

    const wantsMic = micMode === 'active' || micMode === 'ptt';
    if (wantsMic && !this.localStream) {
      await this.ensureLocalMic();
    } else if (!wantsMic && this.localStream) {
      // Muted explicitly stops live capture tracks until unmuted
      this.stopLocalMic();
    }

    this.applyMicTransmissionGate();
    this.applySpatialParams();
    this.ensureVadLoop();
  }

  connectOnlineRoom(roomCode: string, mySeat: SeatId): void {
    if (this.roomCode === roomCode && this.mySeat === mySeat && (!this.enabled || this.pc)) {
      return;
    }
    this.roomCode = roomCode;
    this.mySeat = mySeat;
    if (this.enabled) {
      this.startPeerAndSignals(roomCode, mySeat);
    }
  }

  disconnectOnlineRoom(): void {
    this.roomCode = null;
    this.mySeat = null;
    this.teardownPeerAndSignals();
  }

  setStickmanDistance(distanceNorm: number, relativeHorizontal: number): void {
    this.distanceNorm = distanceNorm;
    this.relativeHorizontal = relativeHorizontal;
    this.applySpatialParams();
  }

  dispose(): void {
    this.stopLocalMic();
    this.teardownPeerAndSignals();
    if (this.vadTimer !== null) {
      window.clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.listeners.clear();
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private async ensureLocalMic(): Promise<MediaStream | null> {
    if (this.localStream) return this.localStream;
    if (this.micRequestPromise) return this.micRequestPromise;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      this.emit({ micPermission: 'unavailable' });
      return null;
    }

    this.micRequestPromise = (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        if (!this.enabled || this.micMode === 'muted') {
          stream.getTracks().forEach((t) => t.stop());
          return null;
        }
        this.localStream = stream;
        this.emit({ micPermission: 'granted' });
        this.attachLocalAnalyser(stream);
        this.attachLocalTrackToPeer(stream);
        this.applyMicTransmissionGate();
        return stream;
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        this.emit({
          micPermission: name === 'NotFoundError' ? 'unavailable' : 'denied',
          localSpeaking: false,
        });
        return null;
      } finally {
        this.micRequestPromise = null;
      }
    })();

    return this.micRequestPromise;
  }

  private stopLocalMic(): void {
    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => track.stop());
      this.localStream = null;
    }
    if (this.audioSender && this.pc) {
      void this.audioSender.replaceTrack(null).catch(() => {});
    }
    this.localAnalyser = null;
    this.localData = null;
    this.emit({ localSpeaking: false });
  }

  private applyMicTransmissionGate(): void {
    if (!this.localStream) return;
    const transmitting =
      this.enabled && isMicTransmitting(this.micMode, this.pttPressed);
    for (const track of this.localStream.getAudioTracks()) {
      track.enabled = transmitting;
    }
    if (!transmitting) {
      this.emit({ localSpeaking: false });
    }
  }

  private attachLocalAnalyser(stream: MediaStream): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      this.localAnalyser = analyser;
      this.localData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    } catch {
      this.localAnalyser = null;
      this.localData = null;
    }
  }

  private attachLocalTrackToPeer(stream: MediaStream): void {
    if (!this.pc) return;
    const audioTrack = stream.getAudioTracks()[0];
    if (!audioTrack) return;
    if (this.audioSender) {
      void this.audioSender.replaceTrack(audioTrack).catch(() => {});
    } else {
      this.audioSender = this.pc.addTrack(audioTrack, stream);
      void this.maybeSendOffer();
    }
  }

  private startPeerAndSignals(roomCode: string, mySeat: SeatId): void {
    this.teardownPeerAndSignals();
    if (typeof RTCPeerConnection === 'undefined') return;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.pc = pc;
    this.seenSignals.clear();
    this.pendingIce = [];

    // Ensure receive capability even when mic is muted
    const transceiver = pc.addTransceiver('audio', { direction: 'sendrecv' });
    this.audioSender = transceiver.sender;

    if (this.localStream) {
      const track = this.localStream.getAudioTracks()[0];
      if (track) {
        void this.audioSender.replaceTrack(track).catch(() => {});
      }
    }

    pc.onicecandidate = (event) => {
      if (event.candidate && this.roomCode === roomCode && this.mySeat === mySeat) {
        void this.publishSignal(roomCode, mySeat, 'ice', JSON.stringify(event.candidate.toJSON()));
      }
    };

    pc.onconnectionstatechange = () => {
      const connected =
        pc.connectionState === 'connected' || pc.iceConnectionState === 'connected';
      this.emit({ peerConnected: connected });
    };

    pc.oniceconnectionstatechange = () => {
      const connected =
        pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed';
      this.emit({ peerConnected: connected });
    };

    pc.ontrack = (event) => {
      const remoteStream = event.streams[0] ?? new MediaStream([event.track]);
      this.attachRemoteAudio(remoteStream);
    };

    pc.onnegotiationneeded = () => {
      if (mySeat === 'p1') {
        void this.maybeSendOffer();
      }
    };

    const signalsRef = collection(db, 'rooms', roomCode, 'voiceSignals');
    const q = query(signalsRef, orderBy('createdAt', 'asc'));

    this.unsubSignals = onSnapshot(
      q,
      (snap) => {
        for (const change of snap.docChanges()) {
          if (change.type !== 'added') continue;
          const data = change.doc.data() as VoiceSignalDoc;
          if (!data || !data.signalId || this.seenSignals.has(data.signalId)) continue;
          this.seenSignals.add(data.signalId);
          if (data.senderSeat === mySeat) continue;
          void this.handleRemoteSignal(data);
        }
      },
      () => {
        // Non-fatal: voice chat signaling failures never interrupt gameplay
      },
    );

    if (mySeat === 'p1') {
      void this.maybeSendOffer();
    }
    this.ensureVadLoop();
  }

  private teardownPeerAndSignals(): void {
    if (this.unsubSignals) {
      this.unsubSignals();
      this.unsubSignals = null;
    }
    if (this.pc) {
      this.pc.ontrack = null;
      this.pc.onicecandidate = null;
      this.pc.onconnectionstatechange = null;
      this.pc.oniceconnectionstatechange = null;
      this.pc.onnegotiationneeded = null;
      this.pc.close();
      this.pc = null;
    }
    this.audioSender = null;
    this.pendingIce = [];
    this.seenSignals.clear();

    if (this.remoteSource) {
      this.remoteSource.disconnect();
      this.remoteSource = null;
    }
    this.remoteFilter = null;
    this.remotePanner = null;
    this.remoteGain = null;
    this.remoteAnalyser = null;
    this.remoteData = null;

    if (this.fallbackAudioEl) {
      this.fallbackAudioEl.srcObject = null;
      this.fallbackAudioEl.remove();
      this.fallbackAudioEl = null;
    }

    this.emit({ peerConnected: false, remoteSpeaking: false });
  }

  private async maybeSendOffer(): Promise<void> {
    if (!this.pc || !this.roomCode || !this.mySeat || this.makingOffer) return;
    if (this.mySeat !== 'p1') return;
    try {
      this.makingOffer = true;
      const offer = await this.pc.createOffer();
      if (this.pc.signalingState !== 'stable') return;
      await this.pc.setLocalDescription(offer);
      if (this.pc.localDescription) {
        await this.publishSignal(
          this.roomCode,
          this.mySeat,
          'offer',
          JSON.stringify(this.pc.localDescription.toJSON()),
        );
      }
    } catch {
      // Ignore transient signaling errors
    } finally {
      this.makingOffer = false;
    }
  }

  private async handleRemoteSignal(signal: VoiceSignalDoc): Promise<void> {
    if (!this.pc || !this.roomCode || !this.mySeat) return;
    try {
      if (signal.kind === 'offer') {
        const desc = JSON.parse(signal.payload) as RTCSessionDescriptionInit;
        if (this.pc.signalingState !== 'stable') {
          await Promise.all([
            this.pc.setLocalDescription({ type: 'rollback' }),
            this.pc.setRemoteDescription(new RTCSessionDescription(desc)),
          ]);
        } else {
          await this.pc.setRemoteDescription(new RTCSessionDescription(desc));
        }
        await this.flushPendingIce();
        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);
        if (this.pc.localDescription) {
          await this.publishSignal(
            this.roomCode,
            this.mySeat,
            'answer',
            JSON.stringify(this.pc.localDescription.toJSON()),
          );
        }
      } else if (signal.kind === 'answer') {
        if (this.pc.signalingState === 'have-local-offer') {
          const desc = JSON.parse(signal.payload) as RTCSessionDescriptionInit;
          await this.pc.setRemoteDescription(new RTCSessionDescription(desc));
          await this.flushPendingIce();
        }
      } else if (signal.kind === 'ice') {
        const cand = JSON.parse(signal.payload) as RTCIceCandidateInit;
        if (this.pc.remoteDescription) {
          await this.pc.addIceCandidate(new RTCIceCandidate(cand));
        } else {
          this.pendingIce.push(cand);
        }
      }
    } catch {
      // Non-fatal signaling guard
    }
  }

  private async flushPendingIce(): Promise<void> {
    if (!this.pc || !this.pc.remoteDescription) return;
    const queue = this.pendingIce.splice(0, this.pendingIce.length);
    for (const cand of queue) {
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // Ignore stale candidate
      }
    }
  }

  private async publishSignal(
    roomCode: string,
    senderSeat: SeatId,
    kind: VoiceSignalDoc['kind'],
    payload: string,
  ): Promise<void> {
    if (payload.length < 2 || payload.length > 16000) return;
    const signalId = `sig_${senderSeat}_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 7)}`;
    const ref = doc(db, 'rooms', roomCode, 'voiceSignals', signalId);
    try {
      await setDoc(ref, {
        signalId,
        roomCode,
        senderSeat,
        kind,
        payload,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Voice signaling never blocks match gameplay
    }
  }

  private attachRemoteAudio(stream: MediaStream): void {
    const ctx = this.ensureAudioContext();
    if (!this.fallbackAudioEl && typeof document !== 'undefined') {
      const audio = document.createElement('audio');
      audio.autoplay = true;
      audio.setAttribute('playsinline', 'true');
      audio.muted = Boolean(ctx); // WebAudio handles spatial output when AudioContext is active
      audio.style.display = 'none';
      audio.srcObject = stream;
      document.body.appendChild(audio);
      void audio.play().catch(() => {});
      this.fallbackAudioEl = audio;
    } else if (this.fallbackAudioEl) {
      this.fallbackAudioEl.srcObject = stream;
    }

    if (!ctx) return;
    try {
      if (this.remoteSource) {
        this.remoteSource.disconnect();
      }
      const source = ctx.createMediaStreamSource(stream);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      const panner = ctx.createStereoPanner();
      const gain = ctx.createGain();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;

      source.connect(filter);
      filter.connect(panner);
      panner.connect(gain);
      gain.connect(analyser);
      gain.connect(ctx.destination);

      this.remoteSource = source;
      this.remoteFilter = filter;
      this.remotePanner = panner;
      this.remoteGain = gain;
      this.remoteAnalyser = analyser;
      this.remoteData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.applySpatialParams();
    } catch {
      if (this.fallbackAudioEl) {
        this.fallbackAudioEl.muted = this.deafened;
      }
    }
  }

  private applySpatialParams(): void {
    const params = computeSpatialAudioParams(
      this.distanceNorm,
      this.deafened,
      this.relativeHorizontal,
    );
    this.emit({ proximityZone: params.proximityZone });
    const ctx = this.audioCtx;
    if (ctx && this.remoteFilter && this.remotePanner && this.remoteGain) {
      const t = ctx.currentTime;
      this.remoteFilter.frequency.setTargetAtTime(params.lowpassFreqHz, t, 0.06);
      this.remotePanner.pan.setTargetAtTime(params.pan, t, 0.06);
      this.remoteGain.gain.setTargetAtTime(params.gain, t, 0.05);
    }
    if (this.fallbackAudioEl) {
      this.fallbackAudioEl.muted = Boolean(this.remoteGain) || this.deafened;
      this.fallbackAudioEl.volume = params.gain;
    }
  }

  private ensureVadLoop(): void {
    if (this.vadTimer !== null || typeof window === 'undefined') return;
    this.vadTimer = window.setInterval(() => {
      if (!this.enabled) return;

      let localSpeaking = false;
      const transmitting = isMicTransmitting(this.micMode, this.pttPressed);
      if (transmitting && this.localAnalyser && this.localData) {
        localSpeaking = computeVoiceActivity(this.computeRms(this.localAnalyser, this.localData));
      }

      let remoteSpeaking = false;
      if (!this.deafened && this.remoteAnalyser && this.remoteData) {
        remoteSpeaking = computeVoiceActivity(this.computeRms(this.remoteAnalyser, this.remoteData));
      }

      this.emit({ localSpeaking, remoteSpeaking });
    }, 110);
  }

  private computeRms(analyser: AnalyserNode, buf: Uint8Array<ArrayBuffer>): number {
    analyser.getByteTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) {
      const centered = (buf[i] - 128) / 128;
      sum += centered * centered;
    }
    return Math.sqrt(sum / buf.length);
  }
}
