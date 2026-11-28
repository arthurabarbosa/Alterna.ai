// Gera build/icon.ico e build/icon.png (ícone do Alterna.ai) sem dependências: node build/make-icon.js
// Desenho em coordenadas 24x24: quadrado arredondado branco + dois "plays" (alternar entre modos).
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const BG = [255, 255, 255], BACK = [150, 150, 156], FRONT = [17, 17, 17];

function squircle(x, y) {             // superelipse: cantos suaves estilo ícone de app
  const nx = Math.abs(x - 12) / 11.5, ny = Math.abs(y - 12) / 11.5;
  return nx ** 5 + ny ** 5 <= 1;
}
function tri(x, y, x0, x1) {          // play apontando para a direita, de x0 até x1, centrado em y=12
  if (x < x0 || x > x1) return false;
  return Math.abs(y - 12) <= 5.6 * (x1 - x) / (x1 - x0);
}

function render(n) {
  const ss = 4, raw = Buffer.alloc(n * (n * 4 + 1));
  for (let py = 0; py < n; py++) {
    raw[py * (n * 4 + 1)] = 0;
    for (let px = 0; px < n; px++) {
      const acc = [0, 0, 0, 0];
      for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
        const x = (px + (sx + 0.5) / ss) * 24 / n, y = (py + (sy + 0.5) / ss) * 24 / n;
        if (!squircle(x, y)) continue;
        const c = tri(x, y, 10.2, 18.6) ? FRONT : tri(x, y, 6, 14.4) ? BACK : BG;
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
const pngs = sizes.map(render);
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
console.log("ok");
