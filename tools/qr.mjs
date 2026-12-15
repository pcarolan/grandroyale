// A small QR code encoder (byte mode, versions 1-6, no dependencies), for the table cards at the
// friends-and-family dinner: `node tools/qr.mjs` writes feedback/qr.svg and feedback/qr.png pointing at FEEDBACK_URL.
// Follows ISO/IEC 18004 the way Nayuki's reference generator lays it out. Scan the PNG with a phone before printing.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { fileURLToPath } from 'node:url';

export const FEEDBACK_URL = 'https://grandroyalepizza.com/feedback/?src=qr';

// error correction level: [format bits, index into the tables]
const ECL = { L: [1, 0], M: [0, 1], Q: [3, 2], H: [2, 3] };
// versions 1-6 only: no version-info blocks and at most one alignment pattern
const ECC_PER_BLOCK = [[7, 10, 15, 20, 26, 18], [10, 16, 26, 18, 24, 16], [13, 22, 18, 26, 18, 24], [17, 28, 22, 16, 22, 28]];
const NUM_BLOCKS = [[1, 1, 1, 1, 1, 2], [1, 1, 1, 2, 2, 4], [1, 1, 2, 2, 4, 4], [1, 1, 2, 4, 4, 4]];

const rawModules = (ver) => {
  let r = (16 * ver + 128) * ver + 64;
  if (ver >= 2) { const n = Math.floor(ver / 7) + 2; r -= (25 * n - 10) * n - 55; }
  return r;
};
const dataCodewords = (ver, ecl) => Math.floor(rawModules(ver) / 8) - ECC_PER_BLOCK[ECL[ecl][1]][ver - 1] * NUM_BLOCKS[ECL[ecl][1]][ver - 1];

// ---- Reed-Solomon over GF(256), polynomial 0x11D ----
export function gfMul(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; }
  return z & 0xff;
}
function rsDivisor(degree) {
  const r = new Array(degree).fill(0); r[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < r.length; j++) { r[j] = gfMul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; }
    root = gfMul(root, 0x02);
  }
  return r;
}
export function rsRemainder(data, degree) {
  const div = rsDivisor(degree), r = new Array(degree).fill(0);
  for (const b of data) {
    const f = b ^ r.shift(); r.push(0);
    div.forEach((d, i) => { r[i] ^= gfMul(d, f); });
  }
  return r;
}

const bit = (x, i) => ((x >>> i) & 1) !== 0;
export function formatBits(ecl, mask) {
  const data = (ECL[ecl][0] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

// ---- the matrix ----
export function encode(text, ecl = 'M') {
  const bytes = [...Buffer.from(text, 'utf8')];
  let ver = 1;
  while (ver <= 6 && 4 + 8 + bytes.length * 8 > dataCodewords(ver, ecl) * 8) ver++;
  if (ver > 6) throw new Error(`too long for a version 1-6 QR code at level ${ecl}: ${bytes.length} bytes`);

  // data bits: byte mode, 8-bit count, the bytes, terminator, pad to a byte, then EC 11 EC 11...
  const bits = [];
  const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  put(4, 4); put(bytes.length, 8); bytes.forEach((b) => put(b, 8));
  const cap = dataCodewords(ver, ecl) * 8;
  put(0, Math.min(4, cap - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));

  // split into blocks, add error correction, interleave
  const nb = NUM_BLOCKS[ECL[ecl][1]][ver - 1], eccLen = ECC_PER_BLOCK[ECL[ecl][1]][ver - 1];
  const raw = Math.floor(rawModules(ver) / 8), nShort = nb - (raw % nb), shortLen = Math.floor(raw / nb);
  const blocks = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const dat = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1)); k += dat.length;
    const block = dat.concat(rsRemainder(dat, eccLen));
    if (i < nShort) block.splice(dat.length, 0, 0);
    blocks.push(block);
  }
  const codewords = [];
  for (let i = 0; i < blocks[0].length; i++) {
    blocks.forEach((b, j) => { if (i !== shortLen - eccLen || j >= nShort) codewords.push(b[i]); });
  }

  const size = ver * 4 + 17;
  const m = Array.from({ length: size }, () => new Array(size).fill(false));
  const fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, dark) => { m[y][x] = dark; fn[y][x] = true; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
      if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
    }
  }
  if (ver >= 2) {
    const c = size - 7;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(c + dx, c + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  const drawFormat = (fb) => {
    for (let i = 0; i <= 5; i++) set(8, i, bit(fb, i));
    set(8, 7, bit(fb, 6)); set(8, 8, bit(fb, 7)); set(7, 8, bit(fb, 8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(fb, i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(fb, i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(fb, i));
    set(8, size - 8, true);
  };
  drawFormat(0); // reserve the areas

  // zigzag the codewords into the free modules
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - v : v;
      if (!fn[y][x] && i < codewords.length * 8) { m[y][x] = bit(codewords[i >>> 3], 7 - (i & 7)); i++; }
    }
  }

  // pick the mask with the lowest penalty
  let best = null;
  for (let mask = 0; mask < 8; mask++) {
    const t = m.map((row) => row.slice());
    applyMask(t, fn, mask);
    const setT = (x, y, d) => { t[y][x] = d; };
    const fb = formatBits(ecl, mask);
    for (let k = 0; k <= 5; k++) setT(8, k, bit(fb, k));
    setT(8, 7, bit(fb, 6)); setT(8, 8, bit(fb, 7)); setT(7, 8, bit(fb, 8));
    for (let k = 9; k < 15; k++) setT(14 - k, 8, bit(fb, k));
    for (let k = 0; k < 8; k++) setT(size - 1 - k, 8, bit(fb, k));
    for (let k = 8; k < 15; k++) setT(8, size - 15 + k, bit(fb, k));
    setT(8, size - 8, true);
    const p = penalty(t);
    if (!best || p < best.p) best = { p, t, mask };
  }
  return { version: ver, ecl, mask: best.mask, size, modules: best.t, isFunction: fn };
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];
export function applyMask(m, fn, mask) {
  for (let y = 0; y < m.length; y++) for (let x = 0; x < m.length; x++) if (!fn[y][x] && MASKS[mask](x, y)) m[y][x] = !m[y][x];
}

function penalty(m) {
  const n = m.length; let p = 0;
  const lines = [];
  for (let y = 0; y < n; y++) lines.push(m[y]);
  for (let x = 0; x < n; x++) lines.push(m.map((row) => row[x]));
  for (const line of lines) {
    let run = 1;
    for (let i = 1; i <= n; i++) {
      if (i < n && line[i] === line[i - 1]) run++;
      else { if (run >= 5) p += 3 + (run - 5); run = 1; }
    }
    const s = line.map((d) => (d ? 1 : 0)).join('');
    for (const pat of ['10111010000', '00001011101']) for (let k = s.indexOf(pat); k !== -1; k = s.indexOf(pat, k + 1)) p += 40;
  }
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
    const c = m[y][x];
    if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3;
  }
  const dark = m.flat().filter(Boolean).length, total = n * n;
  p += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
  return p;
}

// ---- reading it back (for the tests): format bits, unmask, un-zigzag, de-interleave, check, decode ----
export function readBack(qr) {
  const { size, modules, isFunction, version: ver } = qr;
  let fb = 0;
  for (let i = 0; i <= 5; i++) fb |= (modules[i][8] ? 1 : 0) << i;
  fb |= (modules[7][8] ? 1 : 0) << 6; fb |= (modules[8][8] ? 1 : 0) << 7; fb |= (modules[8][7] ? 1 : 0) << 8;
  for (let i = 9; i < 15; i++) fb |= (modules[8][14 - i] ? 1 : 0) << i;
  let fb2 = 0;
  for (let i = 0; i < 8; i++) fb2 |= (modules[8][size - 1 - i] ? 1 : 0) << i;
  for (let i = 8; i < 15; i++) fb2 |= (modules[size - 15 + i][8] ? 1 : 0) << i;
  const found = [];
  for (const e of Object.keys(ECL)) for (let mask = 0; mask < 8; mask++) if (formatBits(e, mask) === fb) found.push([e, mask]);
  if (found.length !== 1 || fb !== fb2) throw new Error('format bits unreadable');
  const [ecl, mask] = found[0];
  const m = modules.map((r) => r.slice());
  applyMask(m, isFunction, mask);
  const bits = [];
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - v : v;
      if (!isFunction[y][x]) bits.push(m[y][x] ? 1 : 0);
    }
  }
  const raw = Math.floor(rawModules(ver) / 8);
  const cw = [];
  for (let i = 0; i < raw; i++) cw.push(parseInt(bits.slice(i * 8, i * 8 + 8).join(''), 2));
  const nb = NUM_BLOCKS[ECL[ecl][1]][ver - 1], eccLen = ECC_PER_BLOCK[ECL[ecl][1]][ver - 1];
  const nShort = nb - (raw % nb), shortLen = Math.floor(raw / nb);
  const blocks = Array.from({ length: nb }, () => []);
  let k = 0;
  // the mirror of the interleave above: short blocks have no codeword at the long blocks' extra data position
  for (let i = 0; i < shortLen + 1; i++) for (let j = 0; j < nb; j++) if (i !== shortLen - eccLen || j >= nShort) blocks[j].push(cw[k++]);
  const data = [];
  blocks.forEach((b) => {
    const dLen = b.length - eccLen;
    const dat = b.slice(0, dLen), ecc = b.slice(dLen);
    if (rsRemainder(dat, eccLen).join() !== ecc.join()) throw new Error('error correction does not check out');
    data.push(...dat);
  });
  const s = data.map((b) => b.toString(2).padStart(8, '0')).join('');
  if (s.slice(0, 4) !== '0100') throw new Error('not byte mode');
  const len = parseInt(s.slice(4, 12), 2);
  const out = [];
  for (let i = 0; i < len; i++) out.push(parseInt(s.slice(12 + i * 8, 20 + i * 8), 2));
  return { text: Buffer.from(out).toString('utf8'), ecl, mask, version: ver };
}

// ---- output ----
export function toSVG(qr, border = 4) {
  const n = qr.size + border * 2;
  let d = '';
  qr.modules.forEach((row, y) => row.forEach((dark, x) => { if (dark) d += `M${x + border},${y + border}h1v1h-1z`; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${n * 10}" height="${n * 10}" shape-rendering="crispEdges">`
    + `<title>QR code: ${FEEDBACK_URL}</title><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>\n`;
}
export function toPNG(qr, scale = 20, border = 4) {
  const n = (qr.size + border * 2) * scale;
  const rows = [];
  for (let y = 0; y < n; y++) {
    const row = Buffer.alloc(n + 1); // filter byte 0, then 8-bit gray
    for (let x = 0; x < n; x++) {
      const mx = Math.floor(x / scale) - border, my = Math.floor(y / scale) - border;
      const dark = mx >= 0 && my >= 0 && mx < qr.size && my < qr.size && qr.modules[my][mx];
      row[x + 1] = dark ? 0 : 255;
    }
    rows.push(row);
  }
  const chunk = (type, body) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(body.length);
    const tb = Buffer.concat([Buffer.from(type, 'ascii'), body]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(tb) >>> 0);
    return Buffer.concat([len, tb, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr[8] = 8; ihdr[9] = 0; // 8-bit grayscale
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
}

// level Q: a table card gets pizza on it
export const feedbackQR = () => encode(FEEDBACK_URL, 'Q');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('../', import.meta.url);
  const qr = feedbackQR();
  mkdirSync(new URL('feedback/', root), { recursive: true });
  writeFileSync(new URL('feedback/qr.svg', root), toSVG(qr));
  writeFileSync(new URL('feedback/qr.png', root), toPNG(qr));
  console.log(`wrote feedback/qr.svg and feedback/qr.png: version ${qr.version}-${qr.ecl}, mask ${qr.mask}, ${FEEDBACK_URL}`);
}
