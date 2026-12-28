// Turns map clicks and typed coordinates into project objects.
import type { Area, LL } from '../core/types.ts';
import { newArea, newId, unknownHeight } from '../core/defaults.ts';
import { emptyMission, insertWaypoint, newWaypoint } from '../core/edit.ts';
import { circleRing, corridor, dist, inRing, localFrame, ringArea, union, type Poly } from '../core/geo.ts';
import { planHeight } from '../core/planner.ts';
import { t } from '../i18n.ts';
import { notify, select, setTool, state, update } from './store.ts';
import { toast } from './toast.ts';
import { redraw } from './map.ts';
import { lineDialog } from './dialogs.ts';

/** Outline of a corridor. With one width per vertex the sides run straight between them. */
export function corridorRing(line: LL[], width: number, widths: number[] | null): LL[] {
  const f = localFrame(line[0]!), xy = line.map(f.xy); if (!widths) return corridor(xy, width).ring.map(f.ll);
  const parts: Poly[] = []; for (let i = 0; i < xy.length - 1; i++) { const a = xy[i]!, b = xy[i + 1]!, L = dist(a, b); if (L < 0.01) continue; const n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L] as const, u = widths[i]! / 2, v = widths[i + 1]! / 2; parts.push({ ring: [[a[0] + n[0] * u, a[1] + n[1] * u], [b[0] + n[0] * v, b[1] + n[1] * v], [b[0] - n[0] * v, b[1] - n[1] * v], [a[0] - n[0] * u, a[1] - n[1] * u]], holes: [] }); if (i) parts.push({ ring: Array.from({ length: 16 }, (_, k) => [a[0] + u * Math.cos(k * Math.PI / 8), a[1] + u * Math.sin(k * Math.PI / 8)]), holes: [] }); }
  return union(parts).sort((a, b) => Math.abs(ringArea(b.ring)) - Math.abs(ringArea(a.ring)))[0]?.ring.map(f.ll) ?? [];
}
export function addCorridor(line: LL[], widthM: number) { addArea(corridorRing(line, widthM, null), 'region', undefined, { line, widthM, widths: null }); }
const nextName = (kind: Area['kind']) => { const n = state.project.areas.filter(a => a.kind === kind).length + 1; return `${t('kind-' + kind)} ${n}`; };
export function addArea(ring: LL[], kind = state.drawKind, shape?: Area['shape'], cor?: Area['corridor']) {
  if (ring.length < 3 || Math.abs(ringArea(ring.map(localFrame(ring[0]!).xy))) < 0.5) { toast(t('too-few-points'), 'warning'); return; }
  if (kind === 'hole') { const host = state.project.areas.find(a => a.kind === 'region' && ring.every(q => inRing([q.lon, q.lat], a.ring.map(z => [z.lon, z.lat])))); if (!host) { toast(t('hole-outside'), 'warning'); return; } update(p => ({ ...p, areas: p.areas.map(a => a.id === host.id ? { ...a, holes: [...a.holes, ring] } : a) })); setTool('select'); select({ kind: 'area', id: host.id }); return; }
  const a: Area = { ...newArea(kind, nextName(kind), ring), ...(shape ? { shape } : {}), ...(cor ? { corridor: cor } : {}) }; update(p => ({ ...p, areas: [...p.areas, a] })); setTool('select'); select({ kind: 'area', id: a.id });
}
export function addWaypoint(at: LL) {
  const s = state.project.settings; update(p => { const m = p.mission ?? emptyMission(), n = m.waypoints.length, last = m.waypoints[n - 1]; return { ...p, settings: p.mission ? p.settings : { ...p.settings, type: 'manual' }, mission: last ? insertWaypoint(m, n, at, last) : { ...m, waypoints: [newWaypoint(at, Math.round(planHeight(s) * 10) / 10, s.speed ?? 5)] } }; });
  const w = state.project.mission!.waypoints; state.wps = new Set([w[w.length - 1]!.id]); state.anchor = w.length - 1; select({ kind: 'waypoints' });
}
export function addPoi(at: LL, name = '') { const id = newId('poi'); update(p => ({ ...p, pois: [...p.pois, { id, name: name || `POI ${p.pois.length + 1}`, at, heightM: 0, heightRef: 'takeoff' }] })); return id; }
export const setTakeoff = (at: LL) => update(p => ({ ...p, takeoff: { at, ground: p.takeoff?.ground ?? unknownHeight('orthometric') } }));
export function mapClick(at: LL, closes = false) {
  const k = state.tool, d = state.draft;
  if (k === 'takeoff') { setTakeoff(at); setTool('select'); select({ kind: 'takeoff' }); return; }
  if (k === 'poi') { const id = addPoi(at); setTool('select'); select({ kind: 'poi', id }); return; }
  if (k === 'waypoint') { addWaypoint(at); return; }
  if (closes && k !== 'line' && k !== 'distance') { finishDraft(); return; }
  state.draft = [...d, at];
  if ((k === 'rectangle' || k === 'circle') && state.draft.length === 2) { finishDraft(); return; } notify(); redraw();
}
export function finishDraft() {
  const d = state.draft.filter((q, i, a) => !i || q.lat !== a[i - 1]!.lat || q.lon !== a[i - 1]!.lon), k = state.tool; if (k === 'waypoint') { setTool('select'); return; }
  if (k === 'distance' || k === 'area') { setTool('select'); return; } if (!d.length) return;
  if (k === 'line') { if (d.length < 2) return; setTool('select'); lineDialog([d]); return; }
  if (k === 'rectangle' && d.length === 2) { const [a, b] = [d[0]!, d[1]!]; addArea([a, { lat: a.lat, lon: b.lon }, b, { lat: b.lat, lon: a.lon }]); return; }
  if (k === 'circle' && d.length === 2) { const f = localFrame(d[0]!), r = dist([0, 0], f.xy(d[1]!)); addArea(circleRing(f, d[0]!, r), state.drawKind, state.drawKind === 'hole' ? undefined : { type: 'circle', center: d[0]!, radiusM: r }); return; }
  if (d.length < 3) { toast(t('too-few-points'), 'warning'); return; } addArea(d);
}
