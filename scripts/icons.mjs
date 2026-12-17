// Generates PNG icons with no dependencies: black tile, white ring + dot.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
fs.mkdirSync(out, { recursive: true });

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0;
});
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const t = Buffer.from(type), len = Buffer.alloc(4), sum = Buffer.alloc(4);
  len.writeUInt32BE(data.length); sum.writeUInt32BE(crc(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, sum]);
};

function png(size, { radius, scale }) {
  const SS = 3, raw = Buffer.alloc((size * 4 + 1) * size);
  const c = size / 2;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let tile = 0, ink = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const px = x + (sx + .5) / SS, py = y + (sy + .5) / SS;
        const dx = Math.abs(px - c), dy = Math.abs(py - c), r = radius * size;
        const inTile = radius >= .5 ? 1 : (dx <= c - r || dy <= c - r) ? 1 : Math.hypot(dx - (c - r), dy - (c - r)) <= r ? 1 : 0;
        const d = Math.hypot(px - c, py - c) / (size * scale);
        const ring = d > .27 && d < .37, dot = d < .12;
        tile += inTile; ink += inTile && (ring || dot) ? 1 : 0;
      }
      const n = SS * SS, a = tile / n, k = ink / n;
      const v = Math.round(255 * k + 11 * (1 - k));
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = v; raw[o + 1] = v; raw[o + 2] = v === 255 ? 255 : v + 1; raw[o + 3] = Math.round(255 * a);
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const rounded = { radius: .22, scale: 1 };
fs.writeFileSync(path.join(out, 'icon-192.png'), png(192, rounded));
fs.writeFileSync(path.join(out, 'icon-512.png'), png(512, rounded));
fs.writeFileSync(path.join(out, 'apple-touch-icon.png'), png(180, { radius: .5, scale: 1 })); // iOS rounds it itself
fs.writeFileSync(path.join(out, 'icon-maskable-512.png'), png(512, { radius: .5, scale: .78 })); // full bleed, safe zone
// Windows icon (shortcuts, Start menu): several PNG sizes packed into one .ico
{
  const sizes = [16, 32, 48, 64, 128, 256];
  const pngs = sizes.map((s) => png(s, rounded));
  const head = Buffer.alloc(6); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let offset = 6 + 16 * sizes.length;
  const dir = sizes.map((s, i) => {
    const e = Buffer.alloc(16);
    e[0] = s === 256 ? 0 : s; e[1] = s === 256 ? 0 : s; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
    e.writeUInt32LE(pngs[i].length, 8); e.writeUInt32LE(offset, 12); offset += pngs[i].length; return e;
  });
  fs.writeFileSync(path.join(out, 'drop.ico'), Buffer.concat([head, ...dir, ...pngs]));
}
fs.writeFileSync(path.join(out, 'favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0b0b0c"/><circle cx="32" cy="32" r="20" fill="none" stroke="#fff" stroke-width="5"/><circle cx="32" cy="32" r="8" fill="#fff"/></svg>\n`);
console.log('icons written to', out);
