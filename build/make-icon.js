// Gera build/icon.ico e build/icon.png (ícone do Alterna.ai) sem dependências: node build/make-icon.js
// Desenho (coordenadas 1024x1024, igual a ui/logo.svg): quadrado aqua e um "A" de duas pernas,
// uma branca e outra translúcida — os dois modos que se alternam.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const BG = [18, 196, 201], WHITE = [255, 255, 255], SOFT = [137, 226, 228];

function square(x, y) {               // 960x960 a partir de (32,32), cantos de raio 224
  const dx = Math.max(Math.abs(x - 512) - 256, 0), dy = Math.max(Math.abs(y - 512) - 256, 0);
  return dx * dx + dy * dy <= 224 * 224;
}
function leg(x, y, x0, y0, x1, y1) {  // traço de 112 com pontas redondas
  const vx = x1 - x0, vy = y1 - y0;
  const k = Math.max(0, Math.min(1, ((x - x0) * vx + (y - y0) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(x - x0 - k * vx, y - y0 - k * vy) <= 56;
}

function render(n, bare = false) {   // bare: só o "A" aqua, sem fundo (para o README)
  const ss = 4, raw = Buffer.alloc(n * (n * 4 + 1));
  for (let py = 0; py < n; py++) {
    raw[py * (n * 4 + 1)] = 0;
    for (let px = 0; px < n; px++) {
      const acc = [0, 0, 0, 0];
      for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
        const side = bare ? 572 : 1024, off = (1024 - side) / 2;
        const x = off + (px + (sx + 0.5) / ss) * side / n, y = off + (py + (sy + 0.5) / ss) * side / n;
        if (bare) {
          const a = leg(x, y, 300, 742, 512, 282) ? 1 : leg(x, y, 724, 742, 512, 282) ? 0.45 : 0;
          if (a) { acc[0] += BG[0] * a; acc[1] += BG[1] * a; acc[2] += BG[2] * a; acc[3] += 255 * a; }
          continue;
        }
        if (!square(x, y)) continue;
        const c = leg(x, y, 300, 742, 512, 282) ? WHITE : leg(x, y, 724, 742, 512, 282) ? SOFT : BG;
        acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; acc[3] += 255;
      }
      const k = ss * ss, o = py * (n * 4 + 1) + 1 + px * 4, a = acc[3] / k;
      if (a > 0) for (let i = 0; i < 3; i++) raw[o + i] = Math.round(acc[i] / (acc[3] / 255));
      raw[o + 3] = Math.round(a);
    }
  }
  const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

const sizes = [16, 24, 32, 48, 64, 128, 256];
const pngs = sizes.map((s) => render(s));   // (map passaria o índice como "bare")
const head = Buffer.alloc(6); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const dirs = sizes.map((s, i) => {
  const d = Buffer.alloc(16);
  d[0] = s % 256; d[1] = s % 256; d.writeUInt16LE(1, 4); d.writeUInt16LE(32, 6);
  d.writeUInt32LE(pngs[i].length, 8); d.writeUInt32LE(offset, 12); offset += pngs[i].length;
  return d;
});
fs.writeFileSync(path.join(__dirname, "icon.ico"), Buffer.concat([head, ...dirs, ...pngs]));
fs.writeFileSync(path.join(__dirname, "icon.png"), pngs.at(-1));
fs.writeFileSync(path.join(__dirname, "..", "docs", "icon.png"), render(256, true));
console.log("ok");
