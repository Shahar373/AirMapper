// Turns map clicks and typed coordinates into project objects.
import type { Area, LL } from '../core/types.ts';
import { newArea, newId, unknownHeight } from '../core/defaults.ts';
import { emptyMission, insertWaypoint, newWaypoint } from '../core/edit.ts';
import { circleRing, dist, inRing, localFrame, ringArea } from '../core/geo.ts';
import { planHeight } from '../core/planner.ts';
import { t } from '../i18n.ts';
import { notify, select, setTool, state, update } from './store.ts';
import { toast } from './toast.ts';
import { redraw } from './map.ts';
import { lineDialog } from './dialogs.ts';

const nextName = (kind: Area['kind']) => { const n = state.project.areas.filter(a => a.kind === kind).length + 1; return `${t('kind-' + kind)} ${n}`; };
export function addArea(ring: LL[], kind = state.drawKind, shape?: Area['shape']) {
  if (ring.length < 3 || Math.abs(ringArea(ring.map(localFrame(ring[0]!).xy))) < 0.5) { toast(t('too-few-points'), 'warning'); return; }
  if (kind === 'hole') { const host = state.project.areas.find(a => a.kind === 'region' && ring.every(q => inRing([q.lon, q.lat], a.ring.map(z => [z.lon, z.lat])))); if (!host) { toast(t('hole-outside'), 'warning'); return; } update(p => ({ ...p, areas: p.areas.map(a => a.id === host.id ? { ...a, holes: [...a.holes, ring] } : a) })); setTool('select'); select({ kind: 'area', id: host.id }); return; }
  const a: Area = { ...newArea(kind, nextName(kind), ring), ...(shape ? { shape } : {}) }; update(p => ({ ...p, areas: [...p.areas, a] })); setTool('select'); select({ kind: 'area', id: a.id });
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
