// Synthetic demonstration site: an invented aerial picture, elevation model and buildings that fit each other.
// Everything is drawn by formulas. It shows no real place, and it lies in open sea so that nobody can mistake it for a plan to fly.
import { deflateSync, crc32 } from 'node:zlib';
import type { XY } from '../src/core/types.ts';

/** The picture covers SPAN metres from ORIGIN, in the local frame of the examples. */
export const ORIGIN: XY = [-80, -80], SPAN = 380, PX = 950;
const smooth = (t: number) => t * t * (3 - 2 * t), hash = (x: number, y: number, k: number) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(k, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 2 ** 32; };
const noise = (x: number, y: number, k: number) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j), a = hash(i, j, k), b = hash(i + 1, j, k), c = hash(i, j + 1, k), d = hash(i + 1, j + 1, k); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const near = (x: number, y: number, l: XY[]) => Math.min(...l.slice(1).map((b, i) => { const a = l[i]!, L = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / L)); return Math.hypot(x - a[0] - t * (b[0] - a[0]), y - a[1] - t * (b[1] - a[1])); }));
const inside = (x: number, y: number, r: XY[]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i]!, b = r[j]!; if (a[1] > y !== b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

export const ROAD: XY[] = [[-80, 20], [10, 8], [90, -12], [170, -8], [300, 34]], TRACK: XY[] = [[96, -12], [100, 24], [84, 60], [90, 128]];
export const SHELL: XY[] = [[24, 46], [66, 46], [66, 64], [44, 64], [44, 92], [24, 92]], OFFICE: XY[] = [[104, 30], [124, 30], [124, 40], [104, 40]], STORE: XY[] = [[112, 96], [142, 96], [142, 116], [112, 116]], HOUSES: XY[][] = [[[186, 40], [200, 40], [200, 52], [186, 52]], [[212, 60], [226, 60], [226, 72], [212, 72]], [[190, 84], [204, 84], [204, 98], [190, 98]]];
export const PIT: XY[] = [[54, 100], [94, 104], [90, 140], [50, 136]], SITE: XY[] = [[8, 28], [150, 28], [150, 146], [8, 146]], PILES: [number, number, number, number][] = [[112, 66, 11, 6], [132, 74, 8, 4]];
/** Ground height in metres. A gentle slope, a hill in the north-east, a pit and two stockpiles. */
export function ground(x: number, y: number): number {
  let z = 24 + x * 0.035 + y * 0.02 + 15 * Math.exp(-(((x - 235) / 55) ** 2) - ((y - 190) / 60) ** 2) + 1.2 * noise(x / 60, y / 60, 1); if (inside(x, y, PIT)) z -= Math.min(5, near(x, y, [...PIT, PIT[0]!]) * 0.8);
  for (const [a, b, r, h] of PILES) z += h * Math.max(0, 1 - Math.hypot(x - a, y - b) / r); return z;
}
const TREES = Array.from({ length: 170 }, (_, i): [number, number, number] => [hash(i, 1, 9) * SPAN + ORIGIN[0], hash(i, 2, 9) * SPAN + ORIGIN[1], 2 + hash(i, 3, 9) * 2.4]).filter(([x, y]) => near(x, y, ROAD) > 9 && near(x, y, TRACK) > 6 && !inside(x, y, [[0, 20], [158, 20], [158, 154], [0, 154]]) && HOUSES.every(h => near(x, y, [...h, h[0]!]) > 4 && !inside(x, y, h)));
const shadeOf = new Map<string, typeof TREES>(), key = (x: number, y: number) => `${Math.floor(x / 10)},${Math.floor(y / 10)}`; for (const q of TREES) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = key(q[0] + i * 10, q[1] + j * 10); shadeOf.set(k, [...shadeOf.get(k) ?? [], q]); }
const FONT: Record<string, string> = { S: '01110100000111000001100010111000000', Y: '10001100010101000100001000010000100', N: '10001110011010110011100011000110001', T: '11111001000010000100001000010000100', H: '10001100011111110001100011000110001', E: '11111100001111010000100001000011111', I: '01110001000010000100001000010001110', C: '01110100011000010000100001000101110', D: '11110100011000110001100011000111110', M: '10001110111010110001100011000110001', O: '01110100011000110001100011000101110' };
const WORDS = 'SYNTHETIC DEMO', letter = (x: number, y: number) => { const s = 1.3, w = WORDS.length * 6 * s, u = ((x + y * 0.3) % 190 + 190) % 190, v = (y % 95 + 95) % 95; if (u > w || v > 7 * s) return false; const c = Math.floor(u / s), r = 6 - Math.floor(v / s), g = FONT[WORDS[Math.floor(c / 6)]!]; return !!g && c % 6 < 5 && g[r * 5 + c % 6] === '1'; };
type RGB = [number, number, number];
function colour(x: number, y: number): RGB {
  const roof = (r: XY[], c: RGB, h: number): RGB | null => inside(x, y, r) ? c.map(v => v * (0.94 + 0.1 * (near(x, y, [...r, r[0]!]) < 0.8 ? 1 : 0))) as RGB : inside(x - h * 0.55, y + h * 0.4, r) ? [62, 64, 60] : null;
  const list: [XY[], RGB, number][] = [[SHELL, [176, 172, 164], 14], [OFFICE, [206, 212, 214], 4], [STORE, [122, 138, 156], 7], ...HOUSES.map((h, i): [XY[], RGB, number] => [h, i % 2 ? [168, 92, 70] : [186, 108, 78], 6])];
  for (const [r, c] of list) if (inside(x, y, r)) { const k = roof(r, c, 0)!; if (r === SHELL && (Math.abs(x % 6) < 0.5 || Math.abs(y % 6) < 0.5)) return [142, 138, 130]; return k; }
  for (const [a, b, r] of shadeOf.get(key(x, y)) ?? []) { const d = Math.hypot(x - a, y - b); if (d < r) { const k = 0.72 + 0.4 * noise(x, y, 4) + 0.06 * (a - x + y - b); return [58 * k, 92 * k, 46 * k]; } if (Math.hypot(x - a - 2, y - b + 1.6) < r) return [60, 70, 44]; }
  let c: RGB; const dr = near(x, y, ROAD), dt = near(x, y, TRACK), n = noise(x / 7, y / 7, 2), m = noise(x / 1.6, y / 1.6, 3);
  if (dr < 4) c = dr < 0.18 && (x % 9 + 9) % 9 < 4.5 ? [226, 224, 208] : [92 + 8 * m, 93 + 8 * m, 96 + 8 * m]; else if (dr < 5.6) c = [168, 158, 136]; else if (dt < 2.6) c = [184, 166, 132];
  else if (inside(x, y, SITE)) { c = [180 + 18 * n, 156 + 16 * n, 118 + 14 * n]; if (inside(x, y, PIT)) c = c.map(v => v * 0.86) as RGB; if (PILES.some(([a, b, r]) => Math.hypot(x - a, y - b) < r)) c = [196, 184, 160]; }
  else { const field = Math.floor((x + 90 + 0.2 * y) / 74) + 3 * Math.floor((y + 90) / 88), row = Math.sin((field % 2 ? x : y) * 2.1) * 5; c = ([[128, 138, 82], [150, 140, 92], [108, 128, 74], [160, 148, 106]] as RGB[])[((field % 4) + 4) % 4]!.map(v => v + row + 14 * (n - 0.5)) as RGB; }
  // Light from the north-west, from the slope of the invented ground.
  const sun = 1 + Math.max(-0.3, Math.min(0.3, (ground(x - 1, y + 1) - ground(x + 1, y - 1)) * -0.22)); let k = sun * (0.97 + 0.06 * m); for (const [r, , h] of list) if (inside(x - h * 0.55, y + h * 0.4, r) || inside(x - h * 0.28, y + h * 0.2, r)) { k *= 0.55; break; }
  return c.map(v => v * k) as RGB;
}
/** The picture as a PNG with a palette. */
export function picture(): Uint8Array {
  const step = SPAN / PX, raw = Buffer.alloc((PX * 3 + 1) * PX); for (let r = 0; r < PX; r++) for (let q = 0; q < PX; q++) { const x = ORIGIN[0] + (q + 0.5) * step, y = ORIGIN[1] + SPAN - (r + 0.5) * step, c = colour(x, y), mark = letter(x, y), o = r * (PX * 3 + 1) + 1 + q * 3; for (let k = 0; k < 3; k++) raw[o + k] = Math.max(0, Math.min(255, Math.round((mark ? c[k]! * 0.72 + 70 : c[k]!) / 6) * 6)); }
  const chunk = (t: string, d: Uint8Array) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); b.set(d, 8); b.writeUInt32BE(crc32(b.subarray(4, d.length + 8)), d.length + 8); return b; }, head = Buffer.alloc(13); head.writeUInt32BE(PX, 0); head.writeUInt32BE(PX, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', new Uint8Array())]);
}
