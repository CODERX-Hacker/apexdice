import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeCrc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(date) {
  const year = Math.max(1980, Math.min(2107, date.getFullYear()));
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  return {
    dosTime: ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f),
    dosDate: (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f),
  };
}

function buildZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  let count = 0;

  for (const entry of entries) {
    const cleanPath = entry.path.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!cleanPath || cleanPath.endsWith('/')) continue;

    const nameBytes = Buffer.from(cleanPath, 'utf8');
    const uncompressed = entry.data;
    const deflated = zlib.deflateRawSync(uncompressed, { level: 6 });
    const useDeflate = deflated.length < uncompressed.length;
    const method = useDeflate ? 8 : 0;
    const payload = useDeflate ? deflated : uncompressed;
    const crc = computeCrc32(uncompressed);
    const { dosTime, dosDate } = toDosTimeDate(entry.mtime ?? new Date());

    const lfh = Buffer.alloc(30 + nameBytes.length);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(0x0800, 6);
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(dosTime, 10);
    lfh.writeUInt16LE(dosDate, 12);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(payload.length, 18);
    lfh.writeUInt32LE(uncompressed.length, 22);
    lfh.writeUInt16LE(nameBytes.length, 26);
    lfh.writeUInt16LE(0, 28);
    nameBytes.copy(lfh, 30);

    const cdh = Buffer.alloc(46 + nameBytes.length);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(0x0800, 8);
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt16LE(dosTime, 12);
    cdh.writeUInt16LE(dosDate, 14);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(payload.length, 20);
    cdh.writeUInt32LE(uncompressed.length, 24);
    cdh.writeUInt16LE(nameBytes.length, 28);
    cdh.writeUInt16LE(0, 30);
    cdh.writeUInt16LE(0, 32);
    cdh.writeUInt16LE(0, 34);
    cdh.writeUInt16LE(0, 36);
    cdh.writeUInt32LE(0, 38);
    cdh.writeUInt32LE(offset, 42);
    nameBytes.copy(cdh, 46);

    localParts.push(lfh, payload);
    centralParts.push(cdh);
    offset += lfh.length + payload.length;
    count += 1;
  }

  const centralBuffer = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(count, 8);
  eocd.writeUInt16LE(count, 10);
  eocd.writeUInt32LE(centralBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuffer, eocd]);
}

function collectFiles(dir, baseDir, opts = {}) {
  const ignoreDirs = new Set(
    opts.ignoreDirs ?? ['node_modules', 'dist', '.git', '.playwright-cli', '.aistudio', '.firebase'],
  );
  const results = [];
  if (!fs.existsSync(dir)) return results;

  for (const dirent of fs.readdirSync(dir, { withFileTypes: true })) {
    const absPath = path.join(dir, dirent.name);
    const relPath = path.relative(baseDir, absPath).replace(/\\/g, '/');

    if (dirent.isDirectory()) {
      if (ignoreDirs.has(dirent.name)) continue;
      results.push(...collectFiles(absPath, baseDir, opts));
    } else if (dirent.isFile()) {
      if (dirent.name.endsWith('.zip')) continue;
      if (opts.excludeTests && dirent.name.endsWith('.test.ts')) continue;
      const stat = fs.statSync(absPath);
      results.push({
        path: relPath,
        data: fs.readFileSync(absPath),
        mtime: stat.mtime,
      });
    }
  }
  return results;
}

if (!fs.existsSync(DIST_DIR)) {
  console.error('dist/ folder not found. Run vite build first.');
  process.exit(1);
}

fs.mkdirSync(PUBLIC_DIR, { recursive: true });

// 1. Netlify Drop Ready ZIP (built static dist/ + _redirects + instructions)
const distEntries = collectFiles(DIST_DIR, DIST_DIR, { ignoreDirs: [] });
const hasRedirects = distEntries.some((e) => e.path === '_redirects');
if (!hasRedirects) {
  distEntries.push({
    path: '_redirects',
    data: Buffer.from('/* /index.html 200\n', 'utf8'),
    mtime: new Date(),
  });
}
distEntries.push({
  path: 'NETLIFY_DEPLOY_README.txt',
  data: Buffer.from(
    [
      'DiceFight — Netlify Drop Ready Package (Made by Krishna)',
      '======================================================',
      '',
      'How to deploy to Netlify in 10 seconds:',
      '1. Open https://app.netlify.com/drop',
      '2. Drag and drop this ZIP file (or its unzipped contents) onto the page.',
      '3. SPA routing is pre-configured via _redirects.',
      '',
      'Firebase Note: If deploying to a new custom Netlify domain, add your',
      'Netlify hostname under Firebase Authentication -> Settings -> Authorized domains',
      'for Google Sign-In.',
      '',
    ].join('\n'),
    'utf8',
  ),
  mtime: new Date(),
});

const netlifyDropZip = buildZip(distEntries);
fs.writeFileSync(path.join(PUBLIC_DIR, 'dicefight-netlify.zip'), netlifyDropZip);
fs.writeFileSync(path.join(DIST_DIR, 'dicefight-netlify.zip'), netlifyDropZip);

// 2. Full Source Project ZIP (for Netlify Git / Netlify CLI builds)
const sourceEntries = collectFiles(ROOT_DIR, ROOT_DIR, {
  ignoreDirs: ['node_modules', 'dist', '.git', '.playwright-cli', '.aistudio', '.firebase'],
});
const sourceZip = buildZip(sourceEntries);
fs.writeFileSync(path.join(PUBLIC_DIR, 'dicefight-source.zip'), sourceZip);
fs.writeFileSync(path.join(DIST_DIR, 'dicefight-source.zip'), sourceZip);

console.log(
  `Packaged Netlify Drop ZIP (${(netlifyDropZip.length / 1024).toFixed(1)} KB, ${distEntries.length} files) & Source ZIP (${(sourceZip.length / 1024).toFixed(1)} KB, ${sourceEntries.length} files).`,
);
