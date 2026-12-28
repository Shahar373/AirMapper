// Manual changes to a mission. Every function returns a new mission; a generated mission becomes "edited".
import type { ExecutionAction, LL, Mission, Waypoint } from './types.ts';
import { newId } from './defaults.ts';

const edited = (m: Mission, waypoints: Waypoint[]): Mission => ({ ...m, waypoints, origin: m.origin === 'auto' ? 'edited' : m.origin });
export const emptyMission = (): Mission => ({ type: 'manual', origin: 'manual', path: 'straight', waypoints: [], captures: [], passes: [], lostCaptureM: 0, settingsKey: '', gridBearingDeg: null });
export const newWaypoint = (at: LL, heightM: number, speed: number): Waypoint => ({ id: newId('w'), at, heightM, heightRef: 'takeoff', speed, heading: { mode: 'course' }, pitch: { mode: 'fixed', deg: -90 }, poiId: null, cornerM: 1, trigger: { kind: 'none' }, actions: [], role: 'manual', passId: null });
export const changeWaypoints = (m: Mission, ids: ReadonlySet<string>, fn: (w: Waypoint, i: number) => Partial<Waypoint>) => edited(m, m.waypoints.map((w, i) => ids.has(w.id) ? { ...w, ...fn(w, i) } : w));
export const deleteWaypoints = (m: Mission, ids: ReadonlySet<string>) => edited(m, m.waypoints.filter(w => !ids.has(w.id)));
/** Adds a waypoint based on its neighbour. A leg that takes interval photos keeps doing so on both halves. */
export function insertWaypoint(m: Mission, index: number, at: LL, like?: Waypoint): Mission {
  const base = like ?? m.waypoints[index - 1] ?? m.waypoints[index], w: Waypoint = { ...(base ?? newWaypoint(at, 50, 5)), id: newId('w'), at, actions: [], role: 'manual', trigger: index < m.waypoints.length && base ? base.trigger : { kind: 'none' } };
  delete w.extra; return edited(m, [...m.waypoints.slice(0, index), w, ...m.waypoints.slice(index)]);
}
export function duplicateWaypoints(m: Mission, ids: ReadonlySet<string>, shift: (p: LL) => LL): Mission {
  const last = m.waypoints.reduce((k, w, i) => ids.has(w.id) ? i : k, -1), copies = m.waypoints.filter(w => ids.has(w.id)).map(w => ({ ...w, id: newId('w'), at: shift(w.at), role: 'manual' as const, passId: null }));
  return edited(m, [...m.waypoints.slice(0, last + 1), ...copies, ...m.waypoints.slice(last + 1)]);
}
export const copyActions = (m: Mission, ids: ReadonlySet<string>, actions: ExecutionAction[]) => changeWaypoints(m, ids, () => ({ actions: actions.map(a => ({ ...a })) }));
/** Reverses the route. Speed and photo trigger belong to a leg, so they move to the waypoint that now starts that leg. */
export function reverseMission(m: Mission): Mission {
  const w = m.waypoints, n = w.length;
  return edited(m, w.map((_, j) => { const x = w[n - 1 - j]!, leg = w[n - 2 - j]; return { ...x, speed: leg?.speed ?? x.speed, trigger: leg?.trigger ?? { kind: 'none' as const } }; }));
}
export function moveWaypoints(m: Mission, ids: ReadonlySet<string>, by: (p: LL) => LL): Mission { return changeWaypoints(m, ids, w => ({ at: by(w.at) })); }
