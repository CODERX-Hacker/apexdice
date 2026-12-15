import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeSignalPayload,
  encodeIceSignalPayload,
  encodeSdpSignalPayload,
  evaluateIncomingOffer,
  isPolitePeer,
  selectInitialRemoteSignals,
  VoiceSignalRecord,
} from './voiceSignaling';

test('voiceSignaling pure Perfect Negotiation & session isolation', async (t) => {
  await t.test('encodes and decodes v2 SDP and ICE payloads while keeping legacy compatibility', () => {
    const offerRaw = encodeSdpSignalPayload(
      { type: 'offer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111' },
      'p1_s1',
      1700000001000,
    );
    const decodedOffer = decodeSignalPayload('offer', offerRaw);
    assert.equal(decodedOffer?.sessionId, 'p1_s1');
    assert.equal(decodedOffer?.sdp?.type, 'offer');
    assert.ok(decodedOffer?.sdp?.sdp?.includes('m=audio'));

    const iceRaw = encodeIceSignalPayload(
      { candidate: 'candidate:1 1 UDP 2122252543 127.0.0.1 54321 typ host', sdpMid: '0' },
      'p2_s2',
      1700000002000,
    );
    const decodedIce = decodeSignalPayload('ice', iceRaw);
    assert.equal(decodedIce?.sessionId, 'p2_s2');
    assert.equal(decodedIce?.candidate?.sdpMid, '0');

    // Legacy v1 raw JSON support
    const legacyIce = decodeSignalPayload(
      'ice',
      JSON.stringify({ candidate: 'candidate:2 1 UDP 1 10.0.0.1 1234 typ host', sdpMid: '0' }),
    );
    assert.equal(legacyIce?.sessionId, null);
    assert.equal(legacyIce?.candidate?.sdpMid, '0');
  });

  await t.test('assigns p2 as polite peer and resolves offer glare vs stale offers', () => {
    assert.equal(isPolitePeer('p1'), false);
    assert.equal(isPolitePeer('p2'), true);

    const handled = new Set<string>(['sig_old_offer']);
    assert.equal(
      evaluateIncomingOffer({
        polite: true,
        makingOffer: false,
        signalingState: 'stable',
        signalId: 'sig_old_offer',
        handledOfferIds: handled,
      }),
      'ignore_stale',
    );

    // Impolite p1 ignores colliding offer during glare
    assert.equal(
      evaluateIncomingOffer({
        polite: false,
        makingOffer: true,
        signalingState: 'have-local-offer',
        signalId: 'sig_p2_offer',
        handledOfferIds: handled,
      }),
      'ignore_glare',
    );

    // Polite p2 accepts colliding offer and rolls back
    assert.equal(
      evaluateIncomingOffer({
        polite: true,
        makingOffer: true,
        signalingState: 'have-local-offer',
        signalId: 'sig_p1_offer',
        handledOfferIds: handled,
      }),
      'accept',
    );

    // Impolite p1 DOES accept p2 offer when stable (e.g., p2 reconnected)
    assert.equal(
      evaluateIncomingOffer({
        polite: false,
        makingOffer: false,
        signalingState: 'stable',
        signalId: 'sig_p2_reconnect_offer',
        handledOfferIds: handled,
      }),
      'accept',
    );
  });

  await t.test('selectInitialRemoteSignals picks only latest unhandled offer and matching ICE', () => {
    const offer1 = encodeSdpSignalPayload({ type: 'offer', sdp: 'sdp-old' }, 'p1_old', 100);
    const ice1 = encodeIceSignalPayload({ candidate: 'cand-old', sdpMid: '0' }, 'p1_old', 101);
    const offer2 = encodeSdpSignalPayload({ type: 'offer', sdp: 'sdp-new' }, 'p1_new', 200);
    const ice2 = encodeIceSignalPayload({ candidate: 'cand-new', sdpMid: '0' }, 'p1_new', 201);
    const selfOffer = encodeSdpSignalPayload({ type: 'offer', sdp: 'sdp-self' }, 'p2_self', 150);

    const docs: VoiceSignalRecord[] = [
      { signalId: 'o1', roomCode: 'ABCDEF', senderSeat: 'p1', kind: 'offer', payload: offer1 },
      { signalId: 'i1', roomCode: 'ABCDEF', senderSeat: 'p1', kind: 'ice', payload: ice1 },
      { signalId: 'so', roomCode: 'ABCDEF', senderSeat: 'p2', kind: 'offer', payload: selfOffer },
      { signalId: 'o2', roomCode: 'ABCDEF', senderSeat: 'p1', kind: 'offer', payload: offer2 },
      { signalId: 'i2', roomCode: 'ABCDEF', senderSeat: 'p1', kind: 'ice', payload: ice2 },
    ];

    const selected = selectInitialRemoteSignals(docs, 'p2', new Set(), 'p2_cur');
    assert.deepEqual(
      selected.map((s) => s.signalId),
      ['o2', 'i2'],
    );

    // If latest offer was already handled in a prior session before reconnect, return []
    // so reconnecting peer initiates a fresh offer cleanly
    const reconnected = selectInitialRemoteSignals(docs, 'p2', new Set(['o2']), 'p2_new');
    assert.deepEqual(reconnected, []);
  });
});
