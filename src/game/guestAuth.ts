export interface NormalizedGuestIdentity {
  username: string;
  usernameKey: string;
  uid: string;
  syntheticEmail: string;
}

export interface GuestSessionState {
  uid: string;
  username: string;
  usernameKey: string;
  authSecret: string;
  authMode: 'firestore_guest' | 'firebase_password';
}

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,24}$/;

export function normalizeGuestUsername(raw: string): NormalizedGuestIdentity | null {
  const trimmed = raw.trim().replace(/\s+/g, '_');
  if (!USERNAME_REGEX.test(trimmed)) return null;
  const usernameKey = trimmed.toLowerCase();
  return {
    username: trimmed,
    usernameKey,
    uid: `guest_${usernameKey}`,
    syntheticEmail: `${usernameKey}@guest.apexdice.app`,
  };
}

export function validateGuestUsernameInput(raw: string): string | null {
  const trimmed = raw.trim().replace(/\s+/g, '_');
  if (trimmed.length < 3 || trimmed.length > 24) {
    return 'Username must be 3 to 24 characters.';
  }
  if (!USERNAME_REGEX.test(trimmed)) {
    return 'Username can only contain letters, numbers, and underscores (_).';
  }
  return null;
}

export function validateGuestPassword(password: string): string | null {
  if (password.length < 4) {
    return 'Password must be at least 4 characters.';
  }
  if (password.length > 64) {
    return 'Password must be 64 characters or fewer.';
  }
  return null;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().toLowerCase();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

export function generateHexSalt(byteLength = 16): string {
  const buf = new Uint8Array(byteLength);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < buf.length; i++) {
      buf[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(buf);
}

// Pure JS SHA-256 fallback for non-HTTPS local LAN contexts where crypto.subtle is unavailable
function sha256FallbackBytes(input: Uint8Array): Uint8Array {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const bitLen = input.length * 8;
  const paddedLen = Math.ceil((input.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(input);
  padded[input.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);

  const W = new Uint32Array(64);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, W[i - 15]) ^ rotr(18, W[i - 15]) ^ (W[i - 15] >>> 3);
      const s1 = rotr(17, W[i - 2]) ^ rotr(19, W[i - 2]) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) outView.setUint32(i * 4, H[i], false);
  return out;
}

export async function deriveGuestCredentials(
  password: string,
  saltHex: string,
): Promise<{ passwordHash: string; authSecret: string }> {
  const enc = new TextEncoder();
  const subtle = typeof globalThis !== 'undefined' ? globalThis.crypto?.subtle : undefined;
  if (subtle) {
    try {
      const baseKey = await subtle.importKey(
        'raw',
        enc.encode(password),
        'PBKDF2',
        false,
        ['deriveBits'],
      );
      const saltBytes = hexToBytes(saltHex);
      const bits = await subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: saltBytes.buffer as ArrayBuffer,
          iterations: 100000,
          hash: 'SHA-256',
        },
        baseKey,
        512,
      );
      const bytes = new Uint8Array(bits);
      return {
        passwordHash: bytesToHex(bytes.slice(0, 32)),
        authSecret: bytesToHex(bytes.slice(32, 64)),
      };
    } catch {
      // Fall through to deterministic iterated SHA-256 fallback
    }
  }

  let acc1 = sha256FallbackBytes(enc.encode(`verify:${saltHex}:${password}`));
  let acc2 = sha256FallbackBytes(enc.encode(`secret:${saltHex}:${password}`));
  for (let i = 0; i < 1200; i++) {
    acc1 = sha256FallbackBytes(acc1);
    acc2 = sha256FallbackBytes(acc2);
  }
  return {
    passwordHash: bytesToHex(acc1),
    authSecret: bytesToHex(acc2),
  };
}

export function generateQuickGuestCredentials(): { username: string; password: string } {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return {
    username: `Guest_${suffix}`,
    password: generateHexSalt(8),
  };
}
