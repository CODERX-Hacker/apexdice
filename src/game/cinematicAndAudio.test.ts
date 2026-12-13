import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HIT_STOP_DURATION_MS,
  HIT_STOP_PROGRESS_END,
  isNewSignatureFinisher,
  resolveFinisherCameraShot,
} from './cinematicFinishers';
import { resolveFinalKoDirection } from './finalKoRenderer';
import {
  computeSpatialAudioParams,
  computeStickmanDistanceNormalized,
  computeVoiceActivity,
  cycleMicMode,
  isMicTransmitting,
} from './proximityAudio';

test('Global hit-stop and Dual-POV camera routing cover all 4 signature finishers', () => {
  assert.equal(HIT_STOP_DURATION_MS, 300);
  assert.ok(HIT_STOP_PROGRESS_END > 0.05 && HIT_STOP_PROGRESS_END < 0.1);

  assert.equal(isNewSignatureFinisher('snipe'), true);
  assert.equal(isNewSignatureFinisher('icebreaker'), true);
  assert.equal(isNewSignatureFinisher('the_nuke'), true);
  assert.equal(isNewSignatureFinisher('hollow_purple'), true);
  assert.equal(isNewSignatureFinisher('meteor_sunder'), false);

  // Every finisher starts in the 0.3s B&W hit-stop freeze frame with widescreen letterbox
  for (const id of ['snipe', 'icebreaker', 'the_nuke', 'hollow_purple', 'meteor_sunder'] as const) {
    const dualHit = resolveFinisherCameraShot(id, 0.02, 'dual');
    assert.equal(dualHit.shot, 'hitstop');
    assert.equal(dualHit.isHitStop, true);
    assert.ok(dualHit.letterbox > 0);
    assert.equal(resolveFinisherCameraShot(id, 0.02, 'attacker').shot, 'hitstop');
    assert.equal(resolveFinisherCameraShot(id, 0.02, 'defender').shot, 'hitstop');
  }

  // Snipe enters synced sniper scope POV for both Attacker and Defender, then climax_wide
  assert.equal(resolveFinisherCameraShot('snipe', 0.45, 'attacker').shot, 'scope_lock');
  assert.equal(resolveFinisherCameraShot('snipe', 0.45, 'defender').shot, 'scope_lock');
  assert.equal(resolveFinisherCameraShot('snipe', 0.78, 'dual').shot, 'climax_wide');

  // Icebreaker cuts to Defender freeze reaction then low-angle tracking shatter
  assert.equal(resolveFinisherCameraShot('icebreaker', 0.45, 'dual').shot, 'defender_fpv');
  assert.equal(resolveFinisherCameraShot('icebreaker', 0.75, 'dual').shot, 'low_angle_track');

  // The Nuke cuts to sky-to-ground panic POV before detonation climax
  assert.equal(resolveFinisherCameraShot('the_nuke', 0.2, 'attacker').shot, 'attacker_ots');
  assert.equal(resolveFinisherCameraShot('the_nuke', 0.48, 'defender').shot, 'sky_panic');
  assert.equal(resolveFinisherCameraShot('the_nuke', 0.78, 'dual').shot, 'climax_wide');

  // Hollow Purple cuts to dramatic mid-air merge before vaporization climax
  assert.equal(resolveFinisherCameraShot('hollow_purple', 0.48, 'dual').shot, 'midair_merge');
  assert.equal(resolveFinisherCameraShot('hollow_purple', 0.78, 'dual').shot, 'climax_wide');
});

test('Role swapping dynamically assigns Attacker and Defender for both P1 and P2 wins', () => {
  const leftKillsRight = resolveFinalKoDirection({
    p1Hp: 12,
    p2Hp: 0,
    matchWinner: 'p1',
    clashWinner: 'p1',
  });
  assert.deepEqual(leftKillsRight, {
    killerSeat: 'p1',
    victimSeat: 'p2',
    attackerSide: 'left',
  });

  const rightKillsLeft = resolveFinalKoDirection({
    p1Hp: 0,
    p2Hp: 18,
    matchWinner: 'p2',
    clashWinner: 'p2',
  });
  assert.deepEqual(rightKillsLeft, {
    killerSeat: 'p2',
    victimSeat: 'p1',
    attackerSide: 'right',
  });
});

test('Proximity Audio HUD mic cycling, PTT gating, spatial falloff, and VAD hysteresis', () => {
  assert.equal(cycleMicMode('active'), 'ptt');
  assert.equal(cycleMicMode('ptt'), 'muted');
  assert.equal(cycleMicMode('muted'), 'active');

  assert.equal(isMicTransmitting('active', false), true);
  assert.equal(isMicTransmitting('ptt', false), false);
  assert.equal(isMicTransmitting('ptt', true), true);
  assert.equal(isMicTransmitting('muted', true), false);

  // Spatial falloff: close quarters is loud & crisp; far knockback is quiet & muffled
  const close = computeSpatialAudioParams(0.05, false, 0.1);
  const mid = computeSpatialAudioParams(0.5, false, 0.5);
  const far = computeSpatialAudioParams(0.95, false, 0.9);
  const deaf = computeSpatialAudioParams(0.05, true, 0.1);

  assert.ok(close.gain > mid.gain && mid.gain > far.gain);
  assert.ok(close.lowpassFreqHz > mid.lowpassFreqHz && mid.lowpassFreqHz > far.lowpassFreqHz);
  assert.ok(close.lowpassFreqHz > 14000);
  assert.ok(far.lowpassFreqHz < 1600);
  assert.equal(close.proximityZone, 'close');
  assert.equal(mid.proximityZone, 'mid');
  assert.equal(far.proximityZone, 'far');
  assert.equal(deaf.gain, 0);
  assert.equal(deaf.proximityZone, 'deafened');

  // Voice Activity Detection threshold
  assert.equal(computeVoiceActivity(0.06), true);
  assert.equal(computeVoiceActivity(0.03, 0.024), true);
  assert.equal(computeVoiceActivity(0.01, 0.024), false);
  assert.equal(computeVoiceActivity(0.03), false);

  // Stickman arena distance normalization
  const meleeDist = computeStickmanDistanceNormalized(500, 560, 1280);
  const crossArenaDist = computeStickmanDistanceNormalized(180, 1100, 1280);
  assert.ok(meleeDist < 0.15);
  assert.ok(crossArenaDist > 0.7);
});
