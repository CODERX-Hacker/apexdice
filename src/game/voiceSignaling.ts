import { SeatId } from './types';

export type VoiceSignalKind = 'offer' | 'answer' | 'ice';

export interface VoiceSignalRecord {
  signalId: string;
  roomCode: string;
  senderSeat: SeatId;
  kind: VoiceSignalKind;
  payload: string;
  createdAtMs?: number;
}

export interface DecodedSignalPayload {
  sessionId: string | null;
  targetSessionId: string | null;
  sentAtMs: number;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

export function isPolitePeer(seat: SeatId): boolean {
  return seat === 'p2';
}

export function encodeSdpSignalPayload(
  desc: RTCSessionDescriptionInit,
  sessionId: string,
  sentAtMs = Date.now(),
  targetSessionId: string | null = null,
): string {
  return JSON.stringify({
    v: 2,
    sessionId,
    targetSessionId,
    sentAtMs,
    type: desc.type,
    sdp: desc.sdp ?? '',
  });
}

export function encodeIceSignalPayload(
  candidate: RTCIceCandidateInit,
  sessionId: string,
  sentAtMs = Date.now(),
): string {
  return JSON.stringify({
    v: 2,
    sessionId,
    sentAtMs,
    candidate,
  });
}

export function decodeSignalPayload(
  kind: VoiceSignalKind,
  rawPayload: string,
): DecodedSignalPayload | null {
  try {
    const parsed = JSON.parse(rawPayload) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;

    const sessionId =
      typeof parsed.sessionId === 'string' && parsed.sessionId.length > 0
        ? parsed.sessionId
        : null;
    const targetSessionId =
      typeof parsed.targetSessionId === 'string' && parsed.targetSessionId.length > 0
        ? parsed.targetSessionId
        : null;
    const sentAtMs =
      typeof parsed.sentAtMs === 'number' && Number.isFinite(parsed.sentAtMs)
        ? parsed.sentAtMs
        : 0;

    if (kind === 'offer' || kind === 'answer') {
      const sdpType =
        parsed.type === 'offer' || parsed.type === 'answer' || parsed.type === 'pranswer'
          ? parsed.type
          : kind;
      if (typeof parsed.sdp !== 'string' || parsed.sdp.length === 0) {
        return null;
      }
      return {
        sessionId,
        targetSessionId,
        sentAtMs,
        sdp: {
          type: sdpType,
          sdp: parsed.sdp,
        },
      };
    }

    // kind === 'ice'
    const rawCandidate =
      parsed.v === 2 && parsed.candidate && typeof parsed.candidate === 'object'
        ? (parsed.candidate as RTCIceCandidateInit)
        : (parsed as unknown as RTCIceCandidateInit);

    if (typeof rawCandidate.candidate !== 'string') {
      return null;
    }

    return {
      sessionId,
      targetSessionId,
      sentAtMs,
      candidate: rawCandidate,
    };
  } catch {
    return null;
  }
}

export type OfferDecision = 'accept' | 'ignore_stale' | 'ignore_glare';

export interface EvaluateOfferParams {
  polite: boolean;
  makingOffer: boolean;
  signalingState: RTCSignalingState;
  signalId: string;
  handledOfferIds: ReadonlySet<string>;
}

/**
 * Evaluates an incoming remote WebRTC offer using Perfect Negotiation rules
 * while rejecting previously handled offers replayed by Firestore snapshots.
 */
export function evaluateIncomingOffer(params: EvaluateOfferParams): OfferDecision {
  if (params.handledOfferIds.has(params.signalId)) {
    return 'ignore_stale';
  }
  const offerCollision = params.makingOffer || params.signalingState !== 'stable';
  if (offerCollision && !params.polite) {
    return 'ignore_glare';
  }
  return 'accept';
}

/**
 * Filters an initial Firestore snapshot batch of signals from the remote peer:
 * - Only keeps at most the single LATEST unhandled `offer` (prevents replaying
 *   superseded offers from earlier reconnects).
 * - Drops answers from earlier sessions (`targetSessionId` mismatch or stale).
 * - Keeps ICE candidates belonging to that latest offer's `sessionId` (or legacy
 *   candidates without a sessionId when no newer offer superseded them).
 */
export function selectInitialRemoteSignals(
  signals: VoiceSignalRecord[],
  mySeat: SeatId,
  handledOfferIds: ReadonlySet<string>,
  localSessionId: string,
): VoiceSignalRecord[] {
  const remoteSignals = signals.filter((s) => s.senderSeat !== mySeat);
  let latestOffer: VoiceSignalRecord | null = null;
  let latestOfferSessionId: string | null = null;

  for (const sig of remoteSignals) {
    if (sig.kind === 'offer') {
      latestOffer = sig;
      const decoded = decodeSignalPayload('offer', sig.payload);
      latestOfferSessionId = decoded?.sessionId ?? null;
    }
  }

  const out: VoiceSignalRecord[] = [];
  if (latestOffer && !handledOfferIds.has(latestOffer.signalId)) {
    out.push(latestOffer);
    for (const sig of remoteSignals) {
      if (sig.kind !== 'ice') continue;
      const decoded = decodeSignalPayload('ice', sig.payload);
      if (!decoded) continue;
      if (latestOfferSessionId) {
        if (decoded.sessionId === latestOfferSessionId) {
          out.push(sig);
        }
      } else {
        out.push(sig);
      }
    }
  }

  // Also include any answer specifically addressed to our active localSessionId
  for (const sig of remoteSignals) {
    if (sig.kind !== 'answer') continue;
    const decoded = decodeSignalPayload('answer', sig.payload);
    if (decoded?.targetSessionId && decoded.targetSessionId === localSessionId) {
      out.push(sig);
    }
  }

  return out;
}
