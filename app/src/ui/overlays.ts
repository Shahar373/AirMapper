// Static analysis layers: classes, colours, legends and numeric summaries. Drawing is in map.ts and view3d.ts.
import { projectFrame } from '../core/planner.ts';
import type { Analysis } from '../core/analysis.ts';
import type { Cell } from '../core/coverage.ts';
import { checkHeights } from '../core/elevation.ts';
import { polyArea, union, intersection, type Poly } from '../core/geo.ts';
import { toPoly } from '../core/avoid.ts';
import { prisms } from '../core/visibility.ts';
import { fromLocal, shadowOf, sunPosition } from '../core/sun.ts';
import { fmt, ltr, t, val } from '../i18n.ts';
import { state } from './store.ts';

/** One hue from light to dark for quantities; the bad colour is only for "nothing" or "too little". */
const RAMP = ['#d3e6fb', '#93c1f1', '#4f98e3', '#1f6bbd', '#0b3f80'], BAD = '#e5484d', POOR = '#f2b134', NONE = '#7c8896';
export type Klass = { color: string; label: string };
export type CellLayer = { id: string; unit: string; classes: () => Klass[]; of: (c: Cell) => number };
const n = (s: string) => ltr(s);
export const CELL_LAYERS: CellLayer[] = [
  { id: 'ground', unit: '', classes: () => [{ color: BAD, label: t('lg-unseen') }, { color: RAMP[2]!, label: t('lg-seen') }], of: c => c.views ? 1 : 0 },
  { id: 'count', unit: 'lg-photos', classes: () => [{ color: BAD, label: n('0') }, ...['1–4', '5–9', '10–19', '20–39', '40+'].map((l, i) => ({ color: RAMP[i]!, label: n(l) }))], of: c => c.views === 0 ? 0 : c.views < 5 ? 1 : c.views < 10 ? 2 : c.views < 20 ? 3 : c.views < 40 ? 4 : 5 },
  { id: 'overlap', unit: 'lg-positions', classes: () => [{ color: BAD, label: n('0–1') }, { color: POOR, label: n('2') }, { color: RAMP[1]!, label: n('3–4') }, { color: RAMP[3]!, label: n('5+') }], of: c => c.views < 2 ? 0 : c.views < 3 ? 1 : c.views < 5 ? 2 : 3 },
  { id: 'gsd', unit: 'cm/px', classes: () => [{ color: NONE, label: t('lg-unseen') }, ...['< 1', '1–1.5', '1.5–2', '2–3', '> 3'].map((l, i) => ({ color: RAMP[4 - i]!, label: n(l) }))], of: c => c.gsdCm === null ? 0 : c.gsdCm < 1 ? 1 : c.gsdCm < 1.5 ? 2 : c.gsdCm < 2 ? 3 : c.gsdCm < 3 ? 4 : 5 },
  { id: 'angle', unit: '°', classes: () => [{ color: BAD, label: n('< 10') }, ...['10–30', '30–60', '60–90', '> 90'].map((l, i) => ({ color: RAMP[i + 1]!, label: n(l) }))], of: c => c.angleDeg < 10 ? 0 : c.angleDeg < 30 ? 1 : c.angleDeg < 60 ? 2 : c.angleDeg < 90 ? 3 : 4 },
  { id: 'oblique', unit: 'lg-photos', classes: () => [{ color: NONE, label: n('0') }, ...['1–2', '3–5', '6–11', '12+'].map((l, i) => ({ color: RAMP[i + 1]!, label: n(l) }))], of: c => c.oblique === 0 ? 0 : c.oblique < 3 ? 1 : c.oblique < 6 ? 2 : c.oblique < 12 ? 3 : 4 },
  { id: 'hidden', unit: 'lg-hidden-unit', classes: () => [{ color: RAMP[0]!, label: n('0%') }, { color: POOR, label: n('1–50%') }, { color: BAD, label: n('> 50%') }], of: c => { const all = c.views + c.hiddenViews; return !c.hiddenViews ? 0 : c.hiddenViews * 2 <= all ? 1 : 2; } },
];
export const FACADE = { classes: () => [{ color: BAD, label: n('< 25%') }, { color: POOR, label: n('25–75%') }, { color: RAMP[2]!, label: n('75–95%') }, { color: RAMP[4]!, label: n('> 95%') }] as Klass[], of: (good: number) => good < 0.25 ? 0 : good < 0.75 ? 1 : good < 0.95 ? 2 : 3 };
export const CLEARANCE = { classes: () => [{ color: BAD, label: n('< 10') }, { color: POOR, label: n('10–20') }, { color: RAMP[1]!, label: n('20–35') }, { color: RAMP[3]!, label: n('35+') }, { color: NONE, label: t('unknown') }] as Klass[], of: (m: number | null) => m === null ? 4 : m < 10 ? 0 : m < 20 ? 1 : m < 35 ? 2 : 3 };
export const SHADOW: Klass = { color: '#3b2f73', label: '' };
export const LAYER_IDS = [...CELL_LAYERS.map(l => l.id), 'facade', 'clearance', 'shadow'];
/** Lowest clearance of every flown leg: above the surface model where there is one, otherwise above the ground, and beside nothing else. */
export function legClearance(a: Analysis): (number | null)[] { return a.legs.map(l => { let m: number | null = null; for (const s of l.samples) { const z = s.surfaceM ?? (s.ground.known ? s.ground.zM : null); if (z === null) return null; m = Math.min(m ?? Infinity, s.altM - z); } return m; }); }

export const sunNow = () => { const f = projectFrame(state.project), t0 = fromLocal(state.sun.date, state.sun.minutes); return sunPosition(t0, f.origin); };
const shadowCache = new Map<string, Poly[]>(); let shadowAreas: unknown = null;
/** Shadows of the entered buildings and obstacles at the chosen time, on level ground at the foot of each one. */
export function shadows(minutes = state.sun.minutes): Poly[] {
  const f = projectFrame(state.project), sun = sunPosition(fromLocal(state.sun.date, minutes), f.origin), p = state.project, key = `${state.sun.date}|${minutes}|${f.origin.lat}|${p.takeoff?.ground?.valueM}|${p.terrain.map(l => l.id + l.uncertaintyM).join()}`;
  if (shadowAreas !== p.areas || shadowCache.size > 40) { shadowCache.clear(); shadowAreas = p.areas; } const old = shadowCache.get(key); if (old) return old;
  const list = union(prisms(state.project, f).solids.flatMap(o => shadowOf(o, sun))); shadowCache.set(key, list); return list;
}
/** Share of the regions that the entered objects shade, footprints of buildings included. */
export function shadedShare(minutes: number): number | null { const f = projectFrame(state.project), r = state.project.areas.filter(a => a.kind === 'region').map(a => toPoly(f, a)), total = r.reduce((s, q) => s + polyArea(q), 0); if (!total) return null; const s = shadows(minutes); return r.reduce((k, q) => k + s.reduce((m, x) => m + intersection(q, x).reduce((z, y) => z + polyArea(y), 0), 0), 0) / total; }

export type Info = { classes: Klass[]; unit: string; facts: [string, string][]; note: string; noteWarn?: boolean };
/** Legend, numbers and the limits of every layer. null: there is nothing to show. */
export function layerInfo(id: string): Info | null {
  const a = state.analysis, c = a.coverage, solids = c ? c.unknownSolids.length > 0 : false, cell = CELL_LAYERS.find(l => l.id === id), pct = (x: number) => val(x * 100, '%', x > 0.99 && x < 1 ? 1 : 0), med = (v: number[]) => { const s = [...v].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)]! : 0; };
  if (cell) {
    if (!c?.cells.length) return null; const g = c.cells.flatMap(x => x.gsdCm === null ? [] : [x.gsdCm]), ang = c.cells.map(x => x.angleDeg), facts: [string, string][] = id === 'ground' ? [[t('cov-1'), pct(c.share1)]] : id === 'count' ? [[t('cov-mean'), ltr(fmt(c.mean, 1))], [t('lg-min'), ltr(Math.min(...c.cells.map(x => x.views)))]] : id === 'overlap' ? [[t('cov-3'), pct(c.share3)], [t('cov-5'), pct(c.share5)]]
      : id === 'gsd' ? [[t('lg-median'), val(med(g), 'cm/px', 2)], [t('lg-worst'), val(Math.max(0, ...g), 'cm/px', 2)]] : id === 'angle' ? [[t('lg-median'), val(med(ang), '°')], [t('lg-over30'), pct(ang.filter(x => x >= 30).length / ang.length)]] : id === 'oblique' ? [[t('lg-oblique3'), pct(c.cells.filter(x => x.oblique >= 3).length / c.cells.length)]] : [[t('lg-hidden-views'), pct(c.hiddenShare)], [t('lg-never'), pct(c.cells.filter(x => !x.views && x.hiddenViews).length / c.cells.length)]];
    return { classes: cell.classes(), unit: cell.unit ? cell.unit.startsWith('lg-') ? t(cell.unit) : ltr(cell.unit) : '', facts, note: t(solids ? 'conf-solids' : c.terrainOcclusion ? 'conf-terrain' : 'conf-flat', { cell: Math.round(c.cellM * 10) / 10 }), noteWarn: solids };
  }
  if (id === 'facade') { const w = c?.facades; if (!w) return null; const g = w.byWall.flatMap(x => x.gsdCm === null ? [] : [x.gsdCm]); return { classes: FACADE.classes(), unit: t('lg-facade-unit'), facts: [[t('lg-walls1'), pct(w.share1)], [t('lg-walls3'), pct(w.share3)], [t('fs-good'), pct(w.suitability.good)], [t('lg-median'), val(med(g), 'cm/px', 2)]], note: t('conf-facade') }; }
  if (id === 'clearance') { if (!a.mission || !a.legs.length) return null; const h = checkHeights(state.project, a.mission, a.frame, a.legs), u = h.lengthM ? h.unknownM / h.lengthM : 0; return { classes: CLEARANCE.classes(), unit: ltr('m'), facts: [[t('pf-min-agl'), h.minAglM === null ? t('unknown') : val(h.minAglM, 'm', 1)], [t('pf-min-surface'), h.minClearanceM === null ? t('unknown') : val(h.minClearanceM, 'm', 1)], [t('pf-unknown'), pct(u)]], note: t('conf-clearance'), noteWarn: u > 0 }; }
  const s = sunNow(), share = s.elevation > 1 ? shadedShare(state.sun.minutes) : null, known = prisms(state.project, a.frame); return { classes: [{ color: SHADOW.color, label: t('lg-shadow') }], unit: '', facts: [[t('sun-elevation'), val(s.elevation, '°', 1)], [t('lg-shaded'), share === null ? t('unknown') : pct(share)]], note: t('conf-shadow'), noteWarn: known.unknown.length > 0 };
}
