import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createLogoTapState,
  LOGO_ADMIN_REQUIRED_TAPS,
  LOGO_ADMIN_TAP_WINDOW_MS,
  registerLogoTap,
  verifyAdminGateCredentials,
} from './adminGate';

test('registerLogoTap requires exactly 10 consecutive taps within the window and resets cleanly', () => {
  let state = createLogoTapState();
  let t = 1000;

  for (let i = 1; i < LOGO_ADMIN_REQUIRED_TAPS; i++) {
    const res = registerLogoTap(state, t);
    assert.equal(res.triggered, false, `tap ${i} must not trigger yet`);
    assert.equal(res.next.count, i);
    state = res.next;
    t += 300;
  }

  const tenth = registerLogoTap(state, t);
  assert.equal(tenth.triggered, true, '10th tap must trigger admin gate');
  assert.equal(tenth.next.count, 0, 'counter resets after triggering');
});

test('registerLogoTap resets streak if inactivity exceeds window', () => {
  let state = createLogoTapState();
  for (let i = 0; i < 6; i++) {
    state = registerLogoTap(state, 1000 + i * 200).next;
  }
  assert.equal(state.count, 6);

  // Wait longer than window -> resets back to 1
  const afterPause = registerLogoTap(state, 1000 + 5 * 200 + LOGO_ADMIN_TAP_WINDOW_MS + 100);
  assert.equal(afterPause.triggered, false);
  assert.equal(afterPause.next.count, 1);
});

test('verifyAdminGateCredentials accepts valid admin ID and password and rejects invalid inputs', async () => {
  assert.equal(await verifyAdminGateCredentials('admin', '12345'), true);
  assert.equal(await verifyAdminGateCredentials('  ADMIN ', '12345'), true);
  assert.equal(await verifyAdminGateCredentials('admin', '1234'), false);
  assert.equal(await verifyAdminGateCredentials('admin', '123456'), false);
  assert.equal(await verifyAdminGateCredentials('user', '12345'), false);
  assert.equal(await verifyAdminGateCredentials('', ''), false);
});
