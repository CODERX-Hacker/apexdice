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
import {
  encodeIceSignalPayload,
  encodeSdpSignalPayload,
  evaluateIncomingOffer,
  isPolitePeer,
  selectInitialRemoteSignals,
  decodeSignalPayload,
  VoiceSignalRecord,
} from '../game/voiceSignaling';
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

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function makeSessionId(seat: SeatId): string {
  return `${seat}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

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
  private handledOfferIdsByRoom = new Map<string, Set<string>>();
  private localSessionId: string | null = null;
  private activeRemoteSessionId: string | null = null;
  private pendingIce: RTCIceCandidateInit[] = [];
  private makingOffer = false;
  private ignoreOffer = false;
  private signalQueue: Promise<void> = Promise.resolve();

  private localStream: MediaStream | null = null;
  private audioSender: RTCRtpSender | null = null;
  private micRequestPromise: Promise<MediaStream | null> | null = null;

  private audioCtx: AudioContext | null = null;
  private localSource: MediaStreamAudioSourceNode | null = null;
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
  private gestureUnlockBound = false;
  private distanceNorm = 0.5;
  private relativeHorizontal = 0;

  private readonly handleUserGestureUnlock = () => {
    if (!this.enabled) return;
    this.unlockAudio();
  };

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

  public unlockAudio(): void {
    const ctx = this.ensureAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          this.syncRemotePlaybackRouting();
        })
        .catch(() => {});
    }
    if (this.fallbackAudioEl && this.fallbackAudioEl.paused) {
      void this.fallbackAudioEl.play().catch(() => {});
    }
    this.syncRemotePlaybackRouting();
  }

  private attachGestureListeners(): void {
    if (this.gestureUnlockBound || typeof window === 'undefined') return;
    window.addEventListener('pointerdown', this.handleUserGestureUnlock, { passive: true });
    window.addEventListener('keydown', this.handleUserGestureUnlock, { passive: true });
    this.gestureUnlockBound = true;
  }

  private detachGestureListeners(): void {
    if (!this.gestureUnlockBound || typeof window === 'undefined') return;
    window.removeEventListener('pointerdown', this.handleUserGestureUnlock);
    window.removeEventListener('keydown', this.handleUserGestureUnlock);
    this.gestureUnlockBound = false;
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
      this.detachGestureListeners();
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

    this.attachGestureListeners();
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
    if (this.roomCode && this.roomCode !== roomCode) {
      this.handledOfferIdsByRoom.delete(this.roomCode);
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
    this.detachGestureListeners();
    this.stopLocalMic();
    this.teardownPeerAndSignals();
    if (this.vadTimer !== null) {
      window.clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    if (this.audioCtx) {
      this.audioCtx.onstatechange = null;
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.handledOfferIdsByRoom.clear();
    this.listeners.clear();
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      const ctx = new Ctx();
      ctx.onstatechange = () => {
        this.syncRemotePlaybackRouting();
      };
      this.audioCtx = ctx;
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx
        .resume()
        .then(() => {
          this.syncRemotePlaybackRouting();
        })
        .catch(() => {});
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
    if (this.localSource) {
      try {
        this.localSource.disconnect();
      } catch {
        // Ignore already-disconnected source
      }
      this.localSource = null;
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
      if (this.localSource) {
        this.localSource.disconnect();
        this.localSource = null;
      }
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      this.localSource = source;
      this.localAnalyser = analyser;
      this.localData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    } catch {
      this.localSource = null;
      this.localAnalyser = null;
      this.localData = null;
    }
  }

  private attachLocalTrackToPeer(stream: MediaStream): void {
    if (!this.pc) return;
    const audioTrack = stream.getAudioTracks()[0];
    if (!audioTrack) return;
    if (this.audioSender) {
      const transceiver = this.pc
        .getTransceivers()
        .find((t) => t.sender === this.audioSender);
      if (transceiver && transceiver.direction !== 'sendrecv') {
        transceiver.direction = 'sendrecv';
      }
      void this.audioSender.replaceTrack(audioTrack).catch(() => {});
    }
  }

  private getHandledOffersSet(roomCode: string): Set<string> {
    let set = this.handledOfferIdsByRoom.get(roomCode);
    if (!set) {
      set = new Set<string>();
      this.handledOfferIdsByRoom.set(roomCode, set);
    }
    return set;
  }

  private ensureOffererTransceiver(pc: RTCPeerConnection): RTCRtpSender {
    if (this.audioSender) {
      const existing = pc.getTransceivers().find((t) => t.sender === this.audioSender);
      if (existing) {
        existing.direction = 'sendrecv';
        return this.audioSender;
      }
    }

    const associated = pc
      .getTransceivers()
      .find((t) => t.receiver.track?.kind === 'audio' || t.sender.track?.kind === 'audio');
    if (associated) {
      associated.direction = 'sendrecv';
      this.audioSender = associated.sender;
    } else {
      const transceiver = pc.addTransceiver('audio', { direction: 'sendrecv' });
      this.audioSender = transceiver.sender;
    }

    if (this.localStream) {
      const track = this.localStream.getAudioTracks()[0];
      if (track) {
        void this.audioSender.replaceTrack(track).catch(() => {});
      }
    }
    return this.audioSender;
  }

  private bindNegotiatedAudioTransceiver(pc: RTCPeerConnection): void {
    const transceivers = pc.getTransceivers();
    const negotiated =
      transceivers.find(
        (t) =>
          t.mid !== null &&
          (t.receiver.track?.kind === 'audio' || t.sender.track?.kind === 'audio'),
      ) ??
      transceivers.find((t) => t.mid !== null) ??
      transceivers[0];

    if (!negotiated) return;

    negotiated.direction = 'sendrecv';
    this.audioSender = negotiated.sender;

    // Stop any orphaned unassociated local transceivers so Unified Plan never splits send vs recv
    for (const t of transceivers) {
      if (t !== negotiated && t.mid === null) {
        try {
          t.stop();
        } catch {
          // Ignore stop errors if already stopped
        }
      }
    }

    if (this.localStream) {
      const track = this.localStream.getAudioTracks()[0];
      if (track) {
        void this.audioSender.replaceTrack(track).catch(() => {});
      }
    }
  }

  private startPeerAndSignals(roomCode: string, mySeat: SeatId): void {
    this.teardownPeerAndSignals();
    if (typeof RTCPeerConnection === 'undefined') return;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const sessionId = makeSessionId(mySeat);
    this.pc = pc;
    this.localSessionId = sessionId;
    this.activeRemoteSessionId = null;
    this.seenSignals.clear();
    this.pendingIce = [];
    this.makingOffer = false;
    this.ignoreOffer = false;
    this.signalQueue = Promise.resolve();

    pc.onicecandidate = (event) => {
      if (event.candidate && this.roomCode === roomCode && this.mySeat === mySeat && this.pc === pc) {
        void this.publishSignal(
          roomCode,
          mySeat,
          'ice',
          encodeIceSignalPayload(event.candidate.toJSON(), sessionId),
        );
      }
    };

    const updateConnected = () => {
      if (this.pc !== pc) return;
      const connected =
        pc.connectionState === 'connected' ||
        pc.iceConnectionState === 'connected' ||
        pc.iceConnectionState === 'completed';
      this.emit({ peerConnected: connected });
    };

    pc.onconnectionstatechange = updateConnected;
    pc.oniceconnectionstatechange = updateConnected;

    pc.ontrack = (event) => {
      if (this.pc !== pc) return;
      const remoteStream = event.streams[0] ?? new MediaStream([event.track]);
      this.attachRemoteAudio(remoteStream);
    };

    pc.onnegotiationneeded = () => {
      if (this.pc !== pc) return;
      if (this.audioSender) {
        void this.maybeSendOffer(pc, roomCode, mySeat, sessionId);
      }
    };

    const signalsRef = collection(db, 'rooms', roomCode, 'voiceSignals');
    const q = query(signalsRef, orderBy('createdAt', 'asc'));
    let isInitialSnapshot = true;

    this.unsubSignals = onSnapshot(
      q,
      (snap) => {
        if (this.pc !== pc) return;
        const handledOffers = this.getHandledOffersSet(roomCode);

        if (isInitialSnapshot) {
          isInitialSnapshot = false;
          const allDocs: VoiceSignalRecord[] = [];
          for (const docSnap of snap.docs) {
            const data = docSnap.data() as VoiceSignalRecord;
            if (!data || !data.signalId) continue;
            this.seenSignals.add(data.signalId);
            allDocs.push(data);
          }

          const initialSignals = selectInitialRemoteSignals(
            allDocs,
            mySeat,
            handledOffers,
            sessionId,
          );

          this.enqueueSignalWork(async () => {
            if (this.pc !== pc) return;
            for (const sig of initialSignals) {
              await this.processRemoteSignal(pc, roomCode, mySeat, sessionId, sig);
            }
            // Only initiate an offer if no remote offer was already answered on startup
            if (this.pc === pc && !this.audioSender) {
              this.ensureOffererTransceiver(pc);
              await this.maybeSendOffer(pc, roomCode, mySeat, sessionId);
            }
          });
          return;
        }

        for (const change of snap.docChanges()) {
          if (change.type !== 'added') continue;
          const data = change.doc.data() as VoiceSignalRecord;
          if (!data || !data.signalId || this.seenSignals.has(data.signalId)) continue;
          this.seenSignals.add(data.signalId);
          if (data.senderSeat === mySeat) continue;
          this.enqueueSignalWork(() =>
            this.processRemoteSignal(pc, roomCode, mySeat, sessionId, data),
          );
        }
      },
      () => {
        // Non-fatal: voice chat signaling failures never interrupt gameplay
      },
    );

    this.ensureVadLoop();
  }

  private enqueueSignalWork(task: () => Promise<void>): void {
    this.signalQueue = this.signalQueue.then(task).catch(() => {});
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
    this.localSessionId = null;
    this.activeRemoteSessionId = null;
    this.audioSender = null;
    this.pendingIce = [];
    this.seenSignals.clear();
    this.makingOffer = false;
    this.ignoreOffer = false;

    if (this.remoteSource) {
      try {
        this.remoteSource.disconnect();
      } catch {
        // Ignore disconnect error
      }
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

  private async maybeSendOffer(
    pc: RTCPeerConnection,
    roomCode: string,
    mySeat: SeatId,
    sessionId: string,
  ): Promise<void> {
    if (this.pc !== pc || this.roomCode !== roomCode || this.mySeat !== mySeat) return;
    if (this.makingOffer || pc.signalingState !== 'stable') return;
    try {
      this.makingOffer = true;
      this.ensureOffererTransceiver(pc);
      const offer = await pc.createOffer();
      if (this.pc !== pc || pc.signalingState !== 'stable') return;
      await pc.setLocalDescription(offer);
      if (pc.localDescription) {
        await this.publishSignal(
          roomCode,
          mySeat,
          'offer',
          encodeSdpSignalPayload(pc.localDescription.toJSON(), sessionId),
        );
      }
    } catch {
      // Ignore transient signaling errors
    } finally {
      this.makingOffer = false;
    }
  }

  private async processRemoteSignal(
    pc: RTCPeerConnection,
    roomCode: string,
    mySeat: SeatId,
    localSessionId: string,
    signal: VoiceSignalRecord,
  ): Promise<void> {
    if (this.pc !== pc || this.roomCode !== roomCode || this.mySeat !== mySeat) return;
    const decoded = decodeSignalPayload(signal.kind, signal.payload);
    if (!decoded) return;

    const polite = isPolitePeer(mySeat);
    const handledOffers = this.getHandledOffersSet(roomCode);

    try {
      if (signal.kind === 'offer' && decoded.sdp) {
        const decision = evaluateIncomingOffer({
          polite,
          makingOffer: this.makingOffer,
          signalingState: pc.signalingState,
          signalId: signal.signalId,
          handledOfferIds: handledOffers,
        });

        if (decision === 'ignore_stale') {
          return;
        }
        if (decision === 'ignore_glare') {
          this.ignoreOffer = true;
          return;
        }

        this.ignoreOffer = false;
        handledOffers.add(signal.signalId);

        if (decoded.sessionId && decoded.sessionId !== this.activeRemoteSessionId) {
          this.pendingIce = [];
          this.activeRemoteSessionId = decoded.sessionId;
        }

        if (pc.signalingState !== 'stable') {
          await pc.setLocalDescription({ type: 'rollback' });
        }
        await pc.setRemoteDescription(new RTCSessionDescription(decoded.sdp));
        this.bindNegotiatedAudioTransceiver(pc);
        await this.flushPendingIce(pc);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (pc.localDescription) {
          await this.publishSignal(
            roomCode,
            mySeat,
            'answer',
            encodeSdpSignalPayload(
              pc.localDescription.toJSON(),
              localSessionId,
              Date.now(),
              decoded.sessionId,
            ),
          );
        }
      } else if (signal.kind === 'answer' && decoded.sdp) {
        if (decoded.targetSessionId && decoded.targetSessionId !== localSessionId) {
          return;
        }
        if (pc.signalingState === 'have-local-offer') {
          this.ignoreOffer = false;
          if (decoded.sessionId) {
            this.activeRemoteSessionId = decoded.sessionId;
          }
          await pc.setRemoteDescription(new RTCSessionDescription(decoded.sdp));
          this.bindNegotiatedAudioTransceiver(pc);
          await this.flushPendingIce(pc);
        }
      } else if (signal.kind === 'ice' && decoded.candidate) {
        if (
          this.activeRemoteSessionId &&
          decoded.sessionId &&
          decoded.sessionId !== this.activeRemoteSessionId
        ) {
          return;
        }
        if (pc.remoteDescription && !this.ignoreOffer) {
          await pc.addIceCandidate(new RTCIceCandidate(decoded.candidate));
        } else if (!this.ignoreOffer) {
          this.pendingIce.push(decoded.candidate);
        }
      }
    } catch {
      // Non-fatal signaling guard
    }
  }

  private async flushPendingIce(pc: RTCPeerConnection): Promise<void> {
    if (this.pc !== pc || !pc.remoteDescription) return;
    const queue = this.pendingIce.splice(0, this.pendingIce.length);
    for (const cand of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // Ignore stale candidate
      }
    }
  }

  private async publishSignal(
    roomCode: string,
    senderSeat: SeatId,
    kind: VoiceSignalRecord['kind'],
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
      audio.muted = this.deafened;
      audio.style.display = 'none';
      audio.srcObject = stream;
      document.body.appendChild(audio);
      void audio.play().catch(() => {});
      this.fallbackAudioEl = audio;
    } else if (this.fallbackAudioEl) {
      this.fallbackAudioEl.srcObject = stream;
      if (this.fallbackAudioEl.paused) {
        void this.fallbackAudioEl.play().catch(() => {});
      }
    }

    if (!ctx) {
      this.syncRemotePlaybackRouting();
      return;
    }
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
      this.remoteGain = null;
      this.syncRemotePlaybackRouting();
    }
  }

  private syncRemotePlaybackRouting(): void {
    const params = computeSpatialAudioParams(
      this.distanceNorm,
      this.deafened,
      this.relativeHorizontal,
    );
    const ctxRunning = Boolean(
      this.audioCtx && this.audioCtx.state === 'running' && this.remoteGain,
    );
    if (this.fallbackAudioEl) {
      // Keep fallback <audio> active if AudioContext is suspended due to autoplay rules
      this.fallbackAudioEl.muted = ctxRunning || this.deafened;
      this.fallbackAudioEl.volume = params.gain;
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
    this.syncRemotePlaybackRouting();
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
