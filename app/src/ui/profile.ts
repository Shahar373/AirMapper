// Static elevation profile along the flown route. It is a chart of the plan, not a simulation of the flight.
import { checkHeights } from '../core/elevation.ts';
import { inPoly } from '../core/geo.ts';
import { prisms } from '../core/visibility.ts';
import { fmt, lengthText, ltr, t, val } from '../i18n.ts';
import { h, icon, render } from './dom.ts';
import { button } from './fields.ts';
import { redraw } from './map.ts';
import { setPrefs, state } from './store.ts';

export type Column = { d: number; alt: number; altLo: number; ground: number | null; assumed: number; surface: number | null; building: number | null; name: string; waypoint: number | null };
type Columns = { cols: Column[]; length: number; marks: { d: number; i: number; alt: number }[] };
let kept: { of: unknown; n: number; v: Columns } | null = null;
/** The pointer moves over the chart many times for one result, so the columns are kept until the result or the width changes. */
export const columns = (n: number): Columns => { if (!kept || kept.of !== state.analysis || kept.n !== n) kept = { of: state.analysis, n, v: makeColumns(n) }; return kept.v; };
/** One column per pixel. Every sample of the route is used: a column keeps its highest ground, surface and building and its lowest altitude. */
function makeColumns(n: number): Columns {
  const a = state.analysis, legs = a.legs, length = legs.reduce((s, l) => s + l.lengthM, 0), solids = prisms(state.project, a.frame).solids, cols = new Array<Column | undefined>(n), marks: { d: number; i: number; alt: number }[] = [];
  for (const l of legs) { if (l.from >= 0) marks.push({ d: l.samples[0]!.d, i: l.from, alt: l.samples[0]!.altM }); for (const s of l.samples) {
    const k = Math.min(n - 1, Math.max(0, Math.floor(s.d / Math.max(length, 0.01) * n))), b = solids.filter(o => s.q[0] >= o.box[0] && s.q[0] <= o.box[2] && s.q[1] >= o.box[1] && s.q[1] <= o.box[3] && inPoly(s.q, o.poly)).sort((x, y) => y.topM - x.topM)[0], g = s.ground.known ? s.ground.zM : null, c = cols[k];
    if (!c) cols[k] = { d: s.d, alt: s.altM, altLo: s.altM, ground: g, assumed: s.ground.zM, surface: s.surfaceM, building: b?.topM ?? null, name: b?.name ?? '', waypoint: null };
    else { c.altLo = Math.min(c.altLo, s.altM); c.alt = Math.max(c.alt, s.altM); c.ground = g === null || c.ground === null ? null : Math.max(c.ground, g); c.assumed = Math.max(c.assumed, s.ground.zM); if (s.surfaceM !== null) c.surface = Math.max(c.surface ?? -Infinity, s.surfaceM); if (b && b.topM > (c.building ?? -Infinity)) { c.building = b.topM; c.name = b.name; } }
  } }
  const filled: Column[] = []; let last: Column | null = null; for (const c of cols) { if (c) { last = c; filled.push(c); } else if (last) filled.push({ ...last }); } return { cols: filled, length, marks };
}
let table = false, hover: number | null = null;
export function profileDock(el: HTMLElement) {
  el.hidden = !state.prefs.profile; if (el.hidden) { if (state.probe !== null) { state.probe = null; redraw(); } return; }
  const a = state.analysis, ok = !!a.mission && a.legs.length > 0, limit = state.project.settings.maxHeightM;
  render(el, h('header.panel-head', {}, h('h2', {}, t('pf-title')), h('div.legend', {}, [['fly', 'pf-alt'], ['ground', 'pf-ground'], ['surface', 'pf-surface'], ['building', 'kind-building'], ['limit', 'pf-limit'], ['unknown', 'pf-unknown']].map(([c, k]) => h('span', {}, h('i', { class: 'sw ' + c }), t(k!)))), button(t(table ? 'pf-chart' : 'pf-table'), () => { table = !table; profileDock(el); }, { key: 'pf-table' }), h('button.icon', { type: 'button', key: 'pf-close', 'aria-label': t('close'), onClick: () => setPrefs({ profile: false }) }, icon('close', 16))),
    !ok ? h('p.empty', {}, t('need-mission')) : table ? rows() : h('div.chart', { key: 'pf-chart-box' }, h('canvas', { key: 'pf-canvas', id: 'pf-canvas', role: 'img', 'aria-label': summary(limit) }), h('div.readout', { key: 'pf-readout', id: 'pf-readout' }, summary(limit))));
  if (ok && !table) { const cv = document.getElementById('pf-canvas') as HTMLCanvasElement; cv.onpointermove = e => { const r = cv.getBoundingClientRect(); hover = (e.clientX - r.left - L) / (r.width - L - R); paint(cv, limit); }; cv.onpointerleave = () => { hover = null; state.probe = null; redraw(); paint(cv, limit); }; requestAnimationFrame(() => paint(cv, limit)); }
}
const summary = (limit: number) => { const a = state.analysis, c = checkHeights(state.project, a.mission!, a.frame, a.legs), u = c.lengthM ? c.unknownM / c.lengthM : 0; return u > 0.999 ? t('pf-all-unknown') : [`${t('pf-min-agl')}: ${c.minAglM === null ? t('unknown') : val(c.minAglM, 'm', 1)}`, `${t('pf-max-agl')}: ${c.maxAglM === null ? t('unknown') : val(c.maxAglM, 'm', 1)} (${t('pf-limit')} ${val(limit, 'm')})`, `${t('pf-min-surface')}: ${c.minClearanceM === null ? t('unknown') : val(c.minClearanceM, 'm', 1)}`, `${t('pf-unknown')}: ${val(u * 100, '%')}`].join(' · '); };
function rows() {
  const a = state.analysis, legs = a.legs, w = a.mission!.waypoints; return h('div.tab-body.pf-rows', { key: 'pf-rows' }, h('table.data', {}, h('thead', {}, h('tr', {}, ['col-n', 'col-distance', 'pf-alt', 'pf-ground', 'pf-agl', 'pf-min-leg'].map(k => h('th', {}, t(k))))), h('tbody', {}, legs.filter(l => l.from >= 0).slice(0, 1500).map(l => { const s = l.samples[0]!, m = l.samples.reduce<number | null>((v, x) => x.ground.known ? Math.min(v ?? Infinity, x.altM - Math.max(x.ground.zM, x.surfaceM ?? -Infinity)) : v, null); return h('tr', {}, h('td', {}, String(l.from + 1)), h('td', {}, lengthText(s.d)), h('td', {}, val(w[l.from]!.heightM, 'm', 1)), h('td', {}, s.ground.known ? val(s.ground.zM, 'm', 1) : t('unknown')), h('td', {}, s.ground.known ? val(s.altM - s.ground.zM, 'm', 1) : t('unknown')), h('td', {}, m === null ? t('unknown') : val(m, 'm', 1))); }))));
}
const L = 44, R = 12, T = 10, B = 20;
function paint(cv: HTMLCanvasElement, limit: number) {
  const W = cv.clientWidth, H = cv.clientHeight, r = devicePixelRatio; if (!W || !H) return; cv.width = W * r; cv.height = H * r; const g = cv.getContext('2d')!, css = getComputedStyle(document.documentElement), ink = css.getPropertyValue('--muted').trim(), line = css.getPropertyValue('--line').trim(), text = css.getPropertyValue('--text').trim(), dark = document.documentElement.dataset.theme !== 'light'; g.scale(r, r); g.clearRect(0, 0, W, H);
  const n = Math.max(50, Math.floor(W - L - R)), { cols, length, marks } = columns(n); if (!cols.length) return; const all = cols.flatMap(c => [c.alt, c.assumed, c.surface ?? c.assumed, c.building ?? c.assumed, c.assumed + limit]), lo = Math.min(...all) - 5, hi = Math.max(...all) + 5, X = (i: number) => L + i / n * (W - L - R), Y = (z: number) => T + (hi - z) / (hi - lo) * (H - T - B), y0 = H - B;
  const nice = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(s => (hi - lo) / s <= 5) ?? 1000; g.font = '11px system-ui'; g.textBaseline = 'middle'; for (let z = Math.ceil(lo / nice) * nice; z <= hi; z += nice) { g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); g.moveTo(L, Y(z)); g.lineTo(W - R, Y(z)); g.stroke(); g.fillStyle = ink; g.textAlign = 'right'; g.fillText(fmt(z, 0) + ' m', L - 5, Y(z)); }
  g.textAlign = 'center'; const step = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find(s => length / s <= 8) ?? 10000; for (let d = 0; d <= length; d += step) { g.fillStyle = ink; g.fillText(d >= 1000 ? `${fmt(d / 1000, 1)} km` : `${d} m`, Math.min(W - R - 18, Math.max(L + 10, L + d / length * (W - L - R))), H - 8); }
  const area = (get: (c: Column) => number | null, fill: string) => { g.fillStyle = fill; g.beginPath(); cols.forEach((c, i) => { const z = get(c); if (z !== null) g.rect(X(i), Y(z), (W - L - R) / n + 0.6, y0 - Y(z)); }); g.fill(); }, curve = (get: (c: Column) => number | null, col: string, w: number, dash: number[] = []) => { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash); g.beginPath(); let on = false; cols.forEach((c, i) => { const z = get(c); if (z === null) { on = false; return; } on ? g.lineTo(X(i), Y(z)) : g.moveTo(X(i), Y(z)); on = true; }); g.stroke(); g.setLineDash([]); };
  area(c => c.building, dark ? '#a3713a' : '#d9a066'); area(c => c.ground, dark ? '#4a5b49' : '#a9bda4');
  // Unknown ground is hatched, so that it cannot be read as measured flat ground.
  const u = document.createElement('canvas'); u.width = u.height = 8; const q = u.getContext('2d')!; q.strokeStyle = '#8b96a5'; q.lineWidth = 1.5; q.beginPath(); q.moveTo(-1, 9); q.lineTo(9, -1); q.stroke(); g.fillStyle = g.createPattern(u, 'repeat')!; g.beginPath(); cols.forEach((c, i) => { if (c.ground === null) g.rect(X(i), Y(c.assumed), (W - L - R) / n + 0.6, y0 - Y(c.assumed)); }); g.fill();
  curve(c => c.surface, dark ? '#7fc08a' : '#3c7d49', 1.5); curve(c => c.assumed + limit, '#e5484d', 1.2, [5, 4]); curve(c => c.altLo, dark ? '#4aa8ff' : '#0f6fc4', 2);
  if (marks.length <= 160) for (const m of marks) { const x = L + m.d / length * (W - L - R); g.beginPath(); g.arc(x, Y(m.alt), 2.6, 0, 7); g.fillStyle = dark ? '#fff' : '#0f3d6b'; g.fill(); }
  const out = document.getElementById('pf-readout'); if (hover === null || hover < 0 || hover > 1) { if (out) out.textContent = summary(limit); return; }
  const c = cols[Math.min(cols.length - 1, Math.floor(hover * n))]!, x = L + hover * (W - L - R); g.strokeStyle = text; g.lineWidth = 1; g.beginPath(); g.moveTo(x, T); g.lineTo(x, y0); g.stroke(); const near = marks.reduce<{ d: number; i: number } | null>((b, m) => !b || Math.abs(m.d - c.d) < Math.abs(b.d - c.d) ? m : b, null); state.probe = c.d; redraw();
  if (out) out.textContent = [lengthText(c.d), near ? `${t('tool-waypoint-name')} ${ltr(near.i + 1)}` : '', `${t('pf-alt')}: ${val(c.altLo, 'm', 1)}`, `${t('pf-ground')}: ${c.ground === null ? t('unknown') : val(c.ground, 'm', 1)}`, `${t('pf-agl')}: ${c.ground === null ? t('unknown') : val(c.altLo - c.ground, 'm', 1)}`, c.surface !== null ? `${t('pf-clear')}: ${val(c.altLo - c.surface, 'm', 1)}` : '', c.building !== null ? `${c.name}: ${val(c.altLo - c.building, 'm', 1)}` : ''].filter(Boolean).join(' · ');
}
