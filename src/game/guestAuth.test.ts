import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveGuestCredentials,
  generateHexSalt,
  generateQuickGuestCredentials,
  normalizeGuestUsername,
  validateGuestPassword,
  validateGuestUsernameInput,
} from './guestAuth';

test('normalizeGuestUsername builds stable uid and synthetic email', () => {
  const norm = normalizeGuestUsername('  Krishna 99 ');
  assert.ok(norm);
  assert.equal(norm.username, 'Krishna_99');
  assert.equal(norm.usernameKey, 'krishna_99');
  assert.equal(norm.uid, 'guest_krishna_99');
  assert.equal(norm.syntheticEmail, 'krishna_99@guest.apexdice.app');
});

test('validateGuestUsernameInput and validateGuestPassword enforce length and charset bounds', () => {
  assert.ok(validateGuestUsernameInput('ab'));
  assert.ok(validateGuestUsernameInput('bad!name'));
  assert.equal(validateGuestUsernameInput('Apex_Player1'), null);

  assert.ok(validateGuestPassword('123'));
  assert.equal(validateGuestPassword('1234'), null);
});

test('deriveGuestCredentials deterministically derives distinct 64-hex passwordHash and authSecret', async () => {
  const salt = generateHexSalt(16);
  assert.equal(salt.length, 32);
  assert.match(salt, /^[a-f0-9]{32}$/);

  const first = await deriveGuestCredentials('MySecretPass1', salt);
  const second = await deriveGuestCredentials('MySecretPass1', salt);
  const wrong = await deriveGuestCredentials('WrongPass1', salt);

  assert.equal(first.passwordHash.length, 64);
  assert.equal(first.authSecret.length, 64);
  assert.notEqual(first.passwordHash, first.authSecret);
  assert.deepEqual(first, second);
  assert.notEqual(first.passwordHash, wrong.passwordHash);
  assert.notEqual(first.authSecret, wrong.authSecret);
});

test('generateQuickGuestCredentials produces valid username and password', () => {
  const q = generateQuickGuestCredentials();
  assert.equal(validateGuestUsernameInput(q.username), null);
  assert.equal(validateGuestPassword(q.password), null);
});
