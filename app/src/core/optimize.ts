// Why a mission does not fit, what would help, and how to divide it into separate flights. Nothing here changes the project.
import type { Area, Project, Settings, XY } from './types.ts';
import { CAMERAS } from './defaults.ts';
import { heightForGsd } from './camera.ts';
import { dist, intersection, polyArea, rad, type Frame, type Poly } from './geo.ts';
import { toPoly } from './avoid.ts';
import { analyse, type Analysis } from './analysis.ts';
import { generate, planHeight, projectFrame, settingsOf } from './planner.ts';
import { limitsOf } from './alternatives.ts';
import { isStructure, structureTargets } from './structures.ts';

export type Suggestion = { code: string; kind: 'geometry' | 'strategy' | 'quality' | 'area'; settings: Partial<Settings>; needWh: number; minutes: number; fits: boolean; from: string | number | null; to: string | number | null };
export type Limits = { factors: { code: string; share: number }[]; needWh: number; haveWh: number; suggestions: Suggestion[]; areaShare: number | null };
/** Largest contributors to the energy, and single changes that were really planned and calculated. Trade-offs against the requested quality are marked `quality`. */
export function limiting(p: Project, a: Analysis): Limits | null {
  if (!a.sim || !a.battery) return null; const s = p.settings, sim = a.sim, by = Object.entries(sim.by).map(([code, v]) => ({ code, share: v.wh / sim.wh })).sort((x, y) => y.share - x.share), lim = limitsOf(p), cam = CAMERAS[s.camera], out: Suggestion[] = [];
  const attempt = (code: string, kind: Suggestion['kind'], settings: Partial<Settings>, key: keyof Settings) => {
    const q: Project = { ...p, settings: { ...s, ...settings } }, g = generate(q); if (!g.mission) return; const r = analyse({ ...q, mission: g.mission }, g.issues, 200); if (!r.battery || !r.sim || r.battery.conservativeWh > a.battery!.conservativeWh * 0.985 || r.issues.some(i => i.severity === 'error' && !i.code.startsWith('battery'))) return;
    out.push({ code, kind, settings, needWh: r.battery.conservativeWh, minutes: r.sim.seconds / 60, fits: r.feasibility.status === 'feasible', from: s[key] as never, to: settings[key] as never });
  };
  if (s.type !== 'manual' && !isStructure(s.type)) {
    const top = Math.floor(Math.min(lim.maxHeightM, s.maxGsdCm === null ? Infinity : heightForGsd(cam, s.maxGsdCm / 100)) * 10) / 10, H = planHeight(s);
    if (s.bearing !== null) attempt('auto-bearing', 'geometry', { bearing: null }, 'bearing'); if (s.speed !== null) attempt('auto-speed', 'geometry', { speed: null }, 'speed'); if (s.execution === 'stop' && s.type !== 'multiangle') attempt('continuous', 'strategy', { execution: 'continuous' }, 'execution');
    if (s.intervalS > 2 && s.camera === '12MP') attempt('interval-2', 'strategy', { intervalS: 2 }, 'intervalS'); if (top > H * 1.03) attempt('higher', 'quality', { planBy: 'height', heightM: top }, 'heightM');
    if (s.type !== 'nadir' && s.type !== 'corridor') attempt('nadir', 'strategy', { type: 'nadir' }, 'type'); if (['double', 'oblique', 'altpitch', 'triple', 'asym', 'multiangle'].includes(s.type)) attempt('sparse', 'strategy', { type: 'sparse' }, 'type');
    if (s.sideOverlap > 0.6) attempt('side', 'quality', { sideOverlap: Math.round((s.sideOverlap - 0.05) * 100) / 100, preset: 'custom' }, 'sideOverlap'); if (s.frontOverlap > 0.7) attempt('front', 'quality', { frontOverlap: Math.round((s.frontOverlap - 0.05) * 100) / 100, preset: 'custom' }, 'frontOverlap');
  } else if (isStructure(s.type)) { attempt('facade-front', 'quality', { facadeFront: Math.max(0.6, s.facadeFront - 0.1) }, 'facadeFront'); attempt('facade-gsd', 'quality', { standoffM: null, facadeGsdCm: Math.round(s.facadeGsdCm * 1.3 * 100) / 100 }, 'facadeGsdCm'); if (s.type === 'structure') attempt('perimeter', 'strategy', { type: 'perimeter' }, 'type'); if (s.type === 'levels') attempt('orbit', 'strategy', { type: 'orbit' }, 'type'); }
  let areaShare: number | null = null;
  if (a.sim.complete && !a.battery.fits && p.areas.some(x => x.kind === 'region') && !isStructure(s.type) && s.type !== 'manual') { const b = a.mission?.gridBearingDeg ?? 0; let lo = 0, hi = 1; for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2, q = strip(p, b, 0, m); const ok = q && run(q)?.feasibility.status === 'feasible'; if (ok) lo = m; else hi = m; } areaShare = lo > 0 ? lo : null; }
  return { factors: by, needWh: a.battery.conservativeWh, haveWh: a.battery.usableWh, suggestions: out.sort((x, y) => x.needWh - y.needWh), areaShare };
}
const run = (q: Project) => { const g = generate(q); return g.mission ? analyse({ ...q, mission: g.mission }, g.issues, 200) : null; };

const uvOf = (f: Frame, b: number) => { const w: XY = [Math.cos(rad(b)), -Math.sin(rad(b))], u: XY = [Math.sin(rad(b)), Math.cos(rad(b))]; return { v: (q: XY) => q[0] * w[0] + q[1] * w[1], at: (x: number, y: number): XY => [u[0] * x + w[0] * y, u[1] * x + w[1] * y] }; };
/**
 * The part of the project between two shares of its area, counted across the flight lines. Neighbouring parts both fly the line on their
 * common border, so side overlap is kept across it. Barriers and buildings stay in every part.
 */
export function strip(p: Project, bearingDeg: number, from: number, to: number): Project | null {
  const f = projectFrame(p), { v, at } = uvOf(f, bearingDeg), regions = p.areas.filter(a => a.kind === 'region' && !isStructure(settingsOf(p, a).type)), flat = regions.filter(a => settingsOf(p, a).type !== 'corridor' || !a.corridor), polys = flat.map(a => toPoly(f, a)), all = polys.flatMap(q => q.ring.map(v)), lo = Math.min(...all), hi = Math.max(...all);
  const areaBelow = (y: number) => polys.reduce((s, q) => s + intersection(q, box(-1e5, lo - 1, 1e5, y)).reduce((t, x) => t + polyArea(x), 0), 0), box = (x0: number, y0: number, x1: number, y1: number): Poly => ({ ring: [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)], holes: [] }), total = polys.reduce((s, q) => s + polyArea(q), 0);
  const cut = (share: number) => { if (share <= 0) return lo - 1; if (share >= 1) return hi + 1; let a = lo, b = hi; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (areaBelow(m) < total * share) a = m; else b = m; } return (a + b) / 2; };
  const out: Area[] = [], y0 = flat.length ? cut(from) : 0, y1 = flat.length ? cut(to) : 0;
  for (const a of p.areas) {
    if (a.kind !== 'region' || isStructure(settingsOf(p, a).type)) continue;
    if (settingsOf(p, a).type === 'corridor' && a.corridor) { const c = a.corridor, xy = c.line.map(q => f.xy(q)), L = xy.reduce((s, q, i) => i ? s + dist(q, xy[i - 1]!) : 0, 0), part = piece(xy, c.widths ?? xy.map(() => c.widthM), L * from, L * to); if (part.line.length > 1) out.push({ ...a, id: `${a.id}-${Math.round(from * 100)}`, corridor: { ...c, line: part.line.map(f.ll), widths: c.widths ? part.widths : null } }); continue; }
    intersection(toPoly(f, a), box(-1e5, y0, 1e5, y1)).filter(q => polyArea(q) > 1).forEach((q, i) => { const { shape: _s, ...rest } = a; out.push({ ...rest, id: `${a.id}-${Math.round(from * 100)}-${i}`, ring: q.ring.map(f.ll), holes: q.holes.map(h => h.map(f.ll)) }); });
  }
  const targets = new Set(structureTargets(p).map(a => a.id)), mid = (a: Area) => { const r = a.ring.map(q => f.xy(q)); return r.reduce((s, q) => s + v(q), 0) / r.length; }, kept = p.areas.filter(a => a.kind !== 'region').map(a => targets.has(a.id) && flat.length && !(mid(a) >= y0 && mid(a) < y1) ? { ...a, overrides: { ...a.overrides, type: 'manual' as const } } : a);
  if (!out.length) return null; return { ...p, areas: [...out, ...kept], settings: { ...p.settings, bearing: p.settings.type === 'corridor' ? p.settings.bearing : bearingDeg }, mission: null };
}
function piece(xy: XY[], w: number[], a: number, b: number) {
  const line: XY[] = [], widths: number[] = []; let d = 0; const add = (i: number, t: number) => { const p = xy[i]!, q = xy[i + 1] ?? p; line.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); widths.push(w[i]! + ((w[i + 1] ?? w[i]!) - w[i]!) * t); };
  for (let i = 0; i < xy.length - 1; i++) { const L = dist(xy[i]!, xy[i + 1]!); if (a >= d && a < d + L) add(i, (a - d) / L); else if (d > a && d < b) add(i, 0); if (b > d && b <= d + L + 1e-6) { add(i, Math.min(1, (b - d) / L)); break; } d += L; } return { line, widths };
}
export type Sortie = { index: number; project: Project; analysis: Analysis };
export type Split = { sorties: Sortie[]; tried: number } | null;
/** Smallest number of independent flights that each fit the conservative budget. Every flight starts with a charged battery. */
export function split(p: Project, bearingDeg: number, max = 8): Split {
  if (!p.takeoff || p.settings.type === 'manual' || !p.areas.some(a => a.kind === 'region' && !isStructure(settingsOf(p, a).type))) return null;
  for (let n = 2; n <= max; n++) {
    const sorties: Sortie[] = []; for (let i = 0; i < n; i++) { const q = strip(p, bearingDeg, i / n, (i + 1) / n), a = q && generate(q); if (!q || !a?.mission) break; const project = { ...q, name: `${p.name} ${i + 1}-${n}`, mission: a.mission }, analysis = analyse(project, a.issues, 300); if (analysis.feasibility.status !== 'feasible') break; sorties.push({ index: i, project, analysis }); }
    if (sorties.length === n) return { sorties, tried: n - 1 };
  }
  return null;
}
