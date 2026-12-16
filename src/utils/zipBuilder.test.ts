import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { computeCrc32, createZipArchive, normalizeZipPath } from './zipBuilder';

test('computeCrc32 matches standard IEEE 802.3 CRC-32 for ASCII input', () => {
  const bytes = new TextEncoder().encode('123456789');
  assert.equal(computeCrc32(bytes), 0xcbf43926);
});

test('normalizeZipPath converts backslashes and trims leading slashes', () => {
  assert.equal(normalizeZipPath('/assets\\images//logo.svg'), 'assets/images/logo.svg');
});

test('createZipArchive produces valid PKZIP headers and passes Node/EOCD structure checks', () => {
  const hello = new TextEncoder().encode('Hello Netlify from DiceFight!');
  const compressed = zlib.deflateRawSync(hello);
  const zipBytes = createZipArchive([
    { path: 'index.html', data: new TextEncoder().encode('<html><body>DiceFight</body></html>') },
    { path: 'assets/hello.txt', data: hello, method: 8, compressedData: compressed },
  ]);

  // Local file header magic PK\x03\x04
  assert.equal(zipBytes[0], 0x50);
  assert.equal(zipBytes[1], 0x4b);
  assert.equal(zipBytes[2], 0x03);
  assert.equal(zipBytes[3], 0x04);

  // End of Central Directory magic PK\x05\x06 at the last 22 bytes
  const eocdOffset = zipBytes.length - 22;
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  assert.equal(view.getUint16(eocdOffset + 8, true), 2);
  assert.equal(view.getUint16(eocdOffset + 10, true), 2);
});
