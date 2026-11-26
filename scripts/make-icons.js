// Draws the buddy icon as PNGs (no dependencies). Run: node scripts/make-icons.js
const zlib = require('zlib'); const fs = require('fs'); const path = require('path');
function crc(buf) { let c, t = crc.t || (crc.t = [...Array(256)].map((_, n) => { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; })); c = ~0; for (const b of buf) c = t[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); }
function png(n, px) { const raw = Buffer.alloc((n * 4 + 1) * n); for (let y = 0; y < n; y++) { raw[y * (n * 4 + 1)] = 0; px.copy(raw, y * (n * 4 + 1) + 1, y * n * 4, (y + 1) * n * 4); } const ih = Buffer.alloc(13); ih.writeUInt32BE(n, 0); ih.writeUInt32BE(n, 4); ih[8] = 8; ih[9] = 6; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]); }
const rr = (x, y, x0, y0, w, h, r) => { const dx = Math.max(x0 + r - x, 0, x - (x0 + w - r)); const dy = Math.max(y0 + r - y, 0, y - (y0 + h - r)); return x >= x0 && x <= x0 + w && y >= y0 && y <= y0 + h && dx * dx + dy * dy <= r * r; };
function draw(n, bg) {
  const px = Buffer.alloc(n * n * 4); const S = 4;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const u = ((x + (sx + .5) / S) / n) * 40, v = ((y + (sy + .5) / S) / n) * 40; // 40x40 design grid
      let c = null;
      if (bg && rr(u, v, 0, 0, 40, 40, 9)) c = [21, 22, 26];
      const o = bg ? 0 : -1.5, k = bg ? 1 : 1.12; const U = (u - 20) / k + 20, V = (v - 20) / k + 20 + o;
      if (rr(U, V, 12, 27, 5, 8, 1.6) || rr(U, V, 23, 27, 5, 8, 1.6) || rr(U, V, 8, 6, 24, 25, 6)) c = [201, 255, 63];
      if (rr(U, V, 13.5, 13.5, 4.2, 5.2, 1.2) || rr(U, V, 22.3, 13.5, 4.2, 5.2, 1.2) || rr(U, V, 14, 23, 7.5, 2.2, 1.1)) c = [21, 22, 26];
      if (c) { r += c[0]; g += c[1]; b += c[2]; a += 255; }
    }
    const i = (y * n + x) * 4, m = a / 255 || 1; px[i] = r / m; px[i + 1] = g / m; px[i + 2] = b / m; px[i + 3] = a / (S * S);
  }
  return png(n, px);
}
const out = path.join(__dirname, '..', 'assets');
fs.writeFileSync(path.join(out, 'tray.png'), draw(32, false));
fs.writeFileSync(path.join(out, 'tray@2x.png'), draw(64, false));
fs.writeFileSync(path.join(out, 'icon.png'), draw(512, true));
console.log('icons written');
