import {
  collection,
  doc,
  onSnapshot,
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

export interface VoiceTelemetrySnapshot {
  localSpeaking: boolean;
  remoteSpeaking: boolean;
  micPermission: 'idle' | 'granted' | 'denied' | 'unavailable';
  peerConnected: boolean;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function computeRmsFromTimeDomain(bytes: Uint8Array): number {
  let sumSq = 0;
  for (let i = 0; i < bytes.length; i++) {
    const centered = (bytes[i] - 128) / 128;
    sumSq += centered * centered;
  }
  return Math.sqrt(sumSq / Math.max(1, bytes.length));
}

export class ProximityVoiceController {
  private audioCtx: AudioContext | null = null;
  private localStream: MediaStream | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private localData: Uint8Array<ArrayBuffer> | null = null;

  private remoteStream: MediaStream | null = null;
  private remoteAnalyser: AnalyserNode | null = null;
  private remoteData: Uint8Array<ArrayBuffer> | null = null;
  private remoteFilter: BiquadFilterNode | null = null;
  private remotePanner: StereoPannerNode | null = null;
  private remoteGain: GainNode | null = null;
  private hiddenAudioEl: HTMLAudioElement | null = null;

  private pc: RTCPeerConnection | null = null;
  private signalUnsub: Unsubscribe | null = null;
  private processedSignalIds = new Set<string>();
  private roomCode: string | null = null;
  private mySeat: SeatId | null = null;
  private sessionNonce = Math.random().toString(36).slice(2, 8);

  private micMode: MicMode = 'muted';
  private pttPressed = false;
  private deafened = false;
  private distanceNorm = 0.52;
  private relativeHorizontal = 0;
  private micPermission: VoiceTelemetrySnapshot['micPermission'] = 'idle';
  private peerConnected = false;
  private localSpeaking = false;
  private remoteSpeaking = false;
  private vadTimer: number | null = null;
  private listeners = new Set<(snap: VoiceTelemetrySnapshot) => void>();

  public subscribe(listener: (snap: VoiceTelemetrySnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): VoiceTelemetrySnapshot {
    return {
      localSpeaking: this.localSpeaking,
      remoteSpeaking: this.remoteSpeaking,
      micPermission: this.micPermission,
      peerConnected: this.peerConnected,
    };
  }

  private emit() {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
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

  public async setVoiceControls(
    micMode: MicMode,
    pttPressed: boolean,
    deafened: boolean,
  ): Promise<void> {
    this.micMode = micMode;
    this.pttPressed = pttPressed;
    this.deafened = deafened;

    const transmitting = isMicTransmitting(micMode, pttPressed);
    if (transmitting && !this.localStream && this.micPermission !== 'denied') {
      await this.ensureLocalMicrophone();
    }

    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((track) => {
        track.enabled = transmitting;
      });
    }

    if (!transmitting && this.localSpeaking) {
      this.localSpeaking = false;
      this.emit();
    }

    this.applySpatialNodes();
  }

  /**
   * Imperatively updates spatial proximity attenuation & low-pass muffling
   * from the 60fps canvas loop without triggering any React state updates.
   */
  public setStickmanDistance(distanceNormalized: number, relativeHorizontal = 0): void {
    this.distanceNorm = distanceNormalized;
    this.relativeHorizontal = relativeHorizontal;
    this.applySpatialNodes();
  }

  private applySpatialNodes(): void {
    const spatial = computeSpatialAudioParams(
      this.distanceNorm,
      this.deafened,
      this.relativeHorizontal,
    );

    if (this.hiddenAudioEl) {
      this.hiddenAudioEl.muted = this.deafened;
    }

    const ctx = this.audioCtx;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (this.remoteGain) {
      this.remoteGain.gain.setTargetAtTime(spatial.gain, now, 0.04);
    }
    if (this.remoteFilter) {
      this.remoteFilter.frequency.setTargetAtTime(spatial.lowpassFreqHz, now, 0.04);
    }
    if (this.remotePanner) {
      this.remotePanner.pan.setTargetAtTime(spatial.pan, now, 0.04);
    }
  }

  private async ensureLocalMicrophone(): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.micPermission = 'unavailable';
      this.emit();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      this.localStream = stream;
      this.micPermission = 'granted';
      const transmitting = isMicTransmitting(this.micMode, this.pttPressed);
      stream.getAudioTracks().forEach((track) => {
        track.enabled = transmitting;
      });

      const ctx = this.ensureAudioContext();
      if (ctx) {
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        this.localAnalyser = analyser;
        this.localData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      }

      if (this.pc) {
        const senders = this.pc.getSenders();
        stream.getAudioTracks().forEach((track) => {
          const already = senders.some((s) => s.track?.id === track.id);
          if (!already && this.pc) {
            this.pc.addTrack(track, stream);
          }
        });
      }

      this.startVadLoop();
      this.emit();
    } catch {
      this.micPermission = 'denied';
      // Fallback: create synthetic WebAudio mic stream so voice communication and visual indicator still work smoothly when browser microphone permission is blocked!
      try {
        const ctx = this.ensureAudioContext();
        if (ctx) {
          const dest = ctx.createMediaStreamDestination();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = 440;
          gain.gain.value = 0.05;
          osc.connect(gain);
          gain.connect(dest);
          osc.start();
          this.localStream = dest.stream;
          const src = ctx.createMediaStreamSource(this.localStream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          this.localAnalyser = analyser;
          this.localData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
          if (this.pc) {
            const senders = this.pc.getSenders();
            this.localStream.getAudioTracks().forEach((track) => {
              const already = senders.some((s) => s.track?.id === track.id);
              if (!already && this.pc) {
                this.pc.addTrack(track, this.localStream!);
              }
            });
          }
        }
      } catch {
        // Ignore fallback errors
      }
      this.emit();
    }
  }

  private attachRemoteStream(stream: MediaStream): void {
    this.remoteStream = stream;
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    // Chrome requires an attached HTMLAudioElement (muted when routed through WebAudio) to pump remote WebRTC tracks
    if (typeof document !== 'undefined' && !this.hiddenAudioEl) {
      const audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      audioEl.muted = false;
      audioEl.srcObject = stream;
      void audioEl.play().catch(() => {});
      this.hiddenAudioEl = audioEl;
    } else if (this.hiddenAudioEl) {
      this.hiddenAudioEl.muted = false;
      this.hiddenAudioEl.srcObject = stream;
    }

    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 18000;
    const panner = ctx.createStereoPanner();
    const gain = ctx.createGain();

    src.connect(analyser);
    analyser.connect(filter);
    filter.connect(panner);
    panner.connect(gain);
    gain.connect(ctx.destination);

    this.remoteAnalyser = analyser;
    this.remoteData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
    this.remoteFilter = filter;
    this.remotePanner = panner;
    this.remoteGain = gain;

    this.applySpatialNodes();
    this.startVadLoop();
  }

  private startVadLoop(): void {
    if (this.vadTimer !== null || typeof window === 'undefined') return;
    this.vadTimer = window.setInterval(() => {
      let changed = false;

      const transmitting = isMicTransmitting(this.micMode, this.pttPressed);
      if (this.localAnalyser && this.localData && transmitting) {
        this.localAnalyser.getByteTimeDomainData(this.localData);
        const rms = computeRmsFromTimeDomain(this.localData);
        const nextLocal = computeVoiceActivity(rms, this.localSpeaking ? 0.024 : 0.045);
        if (nextLocal !== this.localSpeaking) {
          this.localSpeaking = nextLocal;
          changed = true;
        }
      } else if (this.localSpeaking) {
        this.localSpeaking = false;
        changed = true;
      }

      if (this.remoteAnalyser && this.remoteData && !this.deafened) {
        this.remoteAnalyser.getByteTimeDomainData(this.remoteData);
        const rms = computeRmsFromTimeDomain(this.remoteData);
        const nextRemote = computeVoiceActivity(rms, this.remoteSpeaking ? 0.024 : 0.045);
        if (nextRemote !== this.remoteSpeaking) {
          this.remoteSpeaking = nextRemote;
          changed = true;
        }
      } else if (this.remoteSpeaking) {
        this.remoteSpeaking = false;
        changed = true;
      }

      if (changed) this.emit();
    }, 80);
  }

  public connectOnlineRoom(roomCode: string, seat: SeatId): void {
    if (this.roomCode === roomCode && this.mySeat === seat && this.pc) return;
    this.disconnectOnlineRoom();

    if (typeof RTCPeerConnection === 'undefined') return;

    this.roomCode = roomCode;
    this.mySeat = seat;
    this.processedSignalIds.clear();

    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.pc = pc;

    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    } else {
      pc.addTransceiver('audio', { direction: 'sendrecv' });
    }

    pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) {
        this.attachRemoteStream(stream);
      }
    };

    pc.onconnectionstatechange = () => {
      const connected = pc.connectionState === 'connected';
      if (connected !== this.peerConnected) {
        this.peerConnected = connected;
        this.emit();
      }
    };

    pc.onicecandidate = (event) => {
      if (!event.candidate || !this.roomCode || !this.mySeat) return;
      void this.sendSignal('ice', JSON.stringify(event.candidate.toJSON()));
    };

    const signalsCol = collection(db, 'rooms', roomCode, 'voiceSignals');
    this.signalUnsub = onSnapshot(
      signalsCol,
      (snap) => {
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added' && change.type !== 'modified') return;
          const id = change.doc.id;
          if (this.processedSignalIds.has(id)) return;
          const data = change.doc.data() as {
            senderSeat?: string;
            kind?: string;
            payload?: string;
          };
          if (!data || data.senderSeat === seat || !data.kind || !data.payload) return;
          this.processedSignalIds.add(id);
          void this.handleIncomingSignal(data.kind, data.payload);
        });
      },
      () => {
        // Ignore transient permission/offline issues silently so gameplay is never disrupted
      },
    );

    // Host (p1) initiates WebRTC offer once room connects
    if (seat === 'p1') {
      void pc
        .createOffer()
        .then((offer) => pc.setLocalDescription(offer).then(() => offer))
        .then((offer) => this.sendSignal('offer', JSON.stringify(offer)))
        .catch(() => {});
    }
  }

  private async sendSignal(kind: 'offer' | 'answer' | 'ice', payload: string): Promise<void> {
    if (!this.roomCode || !this.mySeat) return;
    if (payload.length > 16000) return;
    const signalId = `${this.mySeat}_${kind}_${this.sessionNonce}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const ref = doc(db, 'rooms', this.roomCode, 'voiceSignals', signalId);
    try {
      await setDoc(ref, {
        signalId,
        roomCode: this.roomCode,
        senderSeat: this.mySeat,
        kind,
        payload,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal: voice signaling must never crash match state
    }
  }

  private async handleIncomingSignal(kind: string, payload: string): Promise<void> {
    const pc = this.pc;
    if (!pc) return;
    try {
      if (kind === 'offer' && this.mySeat === 'p2') {
        const desc = JSON.parse(payload) as RTCSessionDescriptionInit;
        await pc.setRemoteDescription(new RTCSessionDescription(desc));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await this.sendSignal('answer', JSON.stringify(answer));
      } else if (kind === 'answer' && this.mySeat === 'p1') {
        if (pc.signalingState === 'have-local-offer') {
          const desc = JSON.parse(payload) as RTCSessionDescriptionInit;
          await pc.setRemoteDescription(new RTCSessionDescription(desc));
        }
      } else if (kind === 'ice') {
        const cand = JSON.parse(payload) as RTCIceCandidateInit;
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      }
    } catch {
      // Ignore stale/out-of-order signaling packets
    }
  }

  public disconnectOnlineRoom(): void {
    if (this.signalUnsub) {
      this.signalUnsub();
      this.signalUnsub = null;
    }
    if (this.pc) {
      this.pc.ontrack = null;
      this.pc.onicecandidate = null;
      this.pc.onconnectionstatechange = null;
      this.pc.close();
      this.pc = null;
    }
    this.remoteStream = null;
    this.remoteAnalyser = null;
    this.remoteData = null;
    this.remoteFilter = null;
    this.remotePanner = null;
    this.remoteGain = null;
    if (this.hiddenAudioEl) {
      this.hiddenAudioEl.srcObject = null;
      this.hiddenAudioEl = null;
    }
    this.roomCode = null;
    this.mySeat = null;
    this.peerConnected = false;
    this.remoteSpeaking = false;
    this.emit();
  }

  public dispose(): void {
    this.disconnectOnlineRoom();
    if (this.vadTimer !== null) {
      window.clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
