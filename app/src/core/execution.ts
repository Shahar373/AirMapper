// What the aircraft is expected to do with a list of waypoints. Used for edited, manual and imported missions
// and to check generated missions against their capture plan.
import type { CameraProfile, CaptureEvent, FlightSegmentKind, Mission, Poi, Project, Waypoint, XY } from './types.ts';
import { angleDiff, bearing, deg, dist, norm360, type Frame } from './geo.ts';

const poiPitch = (from: XY, hFrom: number, poi: XY, hPoi: number) => Math.max(-90, Math.min(0, deg(Math.atan2(hPoi - hFrom, Math.max(1e-6, dist(from, poi))))));
const course = (pos: XY[], i: number) => { for (let k = i; k < pos.length - 1; k++) if (dist(pos[k]!, pos[k + 1]!) > 0.05) return bearing(pos[k]!, pos[k + 1]!); for (let k = i; k > 0; k--) if (dist(pos[k - 1]!, pos[k]!) > 0.05) return bearing(pos[k - 1]!, pos[k]!); return 0; };

/** Heading and pitch at each waypoint as numbers. Pitch is null when the pilot controls the gimbal. */
export function resolveAttitude(wps: Waypoint[], pos: XY[], pois: Poi[], f: Frame) {
  return wps.map((w, i) => {
    const poi = pois.find(q => q.id === w.poiId), at = poi ? f.xy(poi.at) : null;
    const heading = w.heading.mode === 'fixed' ? w.heading.deg : w.heading.mode === 'poi' && at ? bearing(pos[i]!, at) : course(pos, i);
    const pitch = w.pitch.mode === 'fixed' ? w.pitch.deg : w.pitch.mode === 'poi' && at ? poiPitch(pos[i]!, w.heightM, at, poi!.heightM) : null;
    return { heading: norm360(heading), pitch };
  });
}
const lerpAngle = (a: number, b: number, t: number) => norm360(a + ((((b - a) % 360) + 540) % 360 - 180) * t);

export type Predicted = { captures: CaptureEvent[]; ignoredActions: number[]; tooFast: number[]; missed: number; unknownPitch: number };
export function predictCaptures(m: Pick<Mission, 'waypoints' | 'path'>, pois: Poi[], cam: CameraProfile, f: Frame): Predicted {
  const wps = m.waypoints, pos = wps.map(w => f.xy(w.at)), att = resolveAttitude(wps, pos, pois, f);
  const out: Predicted = { captures: [], ignoredActions: [], tooFast: [], missed: 0, unknownPitch: 0 };
  const add = (at: XY, h: number, hdg: number, pitch: number | null, passId: string | null) => {
    if (pitch === null) out.unknownPitch++;
    const p = pitch ?? -90; out.captures.push({ id: `c${out.captures.length + 1}`, at: f.ll(at), heightM: h, headingDeg: hdg, pitchDeg: p, purpose: p <= -85 ? 'nadir' : 'oblique', passId });
  };
  wps.forEach((w, i) => {
    let { heading, pitch } = att[i]!;
    if (w.actions.length) {
      if (m.path === 'curved') out.ignoredActions.push(i);
      else for (const a of w.actions) { if (a.type === 'tilt') pitch = a.value; if (a.type === 'rotate') heading = norm360(a.value); if (a.type === 'photo') add(pos[i]!, w.heightM, heading, pitch, w.passId); }
    }
    const next = wps[i + 1];
    if (!next || w.trigger.kind === 'none') return;
    const L = dist(pos[i]!, pos[i + 1]!), v = Math.max(0.1, w.speed), asked = w.trigger.kind === 'distance' ? w.trigger.valueM : w.trigger.valueS * v;
    if (!(asked > 0)) return;
    const step = Math.max(asked, cam.minIntervalS * v), planned = Math.floor((L + 1e-3) / asked) + 1, n = Math.floor((L + 1e-3) / step) + 1;
    if (step > asked + 1e-3 && planned > 1) { out.tooFast.push(i); out.missed += planned - n; }
    const b = att[i + 1]!;
    for (let k = 0; k < n; k++) {
      const t = L > 0 ? k * step / L : 0, p = pitch === null || b.pitch === null ? pitch : pitch + (b.pitch - pitch) * Math.min(1, t);
      add([pos[i]![0] + (pos[i + 1]![0] - pos[i]![0]) * t, pos[i]![1] + (pos[i + 1]![1] - pos[i]![1]) * t], w.heightM + (next.heightM - w.heightM) * t, lerpAngle(heading, b.heading, Math.min(1, t)), p, w.passId);
    }
  });
  return out;
}
export type PlanComparison = { planned: number; predicted: number; missing: number; extra: number; worstPositionM: number; worstPitchDeg: number };
/** Matches each planned photo with the nearest unused predicted photo. */
export function comparePlan(planned: CaptureEvent[], predicted: CaptureEvent[], f: Frame, toleranceM = 1): PlanComparison {
  const grid = new Map<string, number[]>(), xy = predicted.map(c => f.xy(c.at)), key = (x: number, y: number) => `${Math.floor(x / toleranceM)},${Math.floor(y / toleranceM)}`;
  xy.forEach((q, i) => { const k = key(...q); (grid.get(k) ?? grid.set(k, []).get(k)!).push(i); });
  const used = new Set<number>(); let missing = 0, wp = 0, wa = 0;
  for (const c of planned) {
    const q = f.xy(c.at); let best = -1, bd = toleranceM, ba = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of grid.get(key(q[0] + i * toleranceM, q[1] + j * toleranceM)) ?? []) {
      if (used.has(k)) continue; const d = dist(q, xy[k]!), a = Math.max(Math.abs(c.pitchDeg - predicted[k]!.pitchDeg), c.pitchDeg <= -89 ? 0 : angleDiff(c.headingDeg, predicted[k]!.headingDeg));
      if (d <= bd && a < 5) { bd = d; best = k; ba = a; }
    }
    if (best < 0) missing++; else { used.add(best); wp = Math.max(wp, bd); wa = Math.max(wa, ba); }
  }
  return { planned: planned.length, predicted: predicted.length, missing, extra: predicted.length - used.size, worstPositionM: wp, worstPitchDeg: wa };
}

/** Purpose of the leg from waypoint i to i + 1. Every leg has exactly one kind, so nothing is counted twice. */
export function legKind(wps: Waypoint[], pos: XY[], i: number): FlightSegmentKind {
  const a = wps[i]!, b = wps[i + 1]!;
  if (b.role === 'return') return 'return';
  if (a.trigger.kind !== 'none') return 'capture';
  if (a.role === 'stop' && b.role === 'stop' && a.passId === b.passId) {
    const h = a.heading.mode === 'fixed' && b.heading.mode === 'fixed' && angleDiff(a.heading.deg, b.heading.deg) > 1;
    const p = pos[i - 1], c = bearing(pos[i]!, pos[i + 1]!), prev = p && wps[i - 1]!.role === 'stop' ? angleDiff(bearing(p, pos[i]!), c) : 0, nxt = pos[i + 2] && wps[i + 2]!.role === 'stop' ? angleDiff(c, bearing(pos[i + 1]!, pos[i + 2]!)) : 0;
    return h || Math.min(prev, nxt) > 20 || (prev > 20 && nxt > 20) ? 'turn' : 'capture';
  }
  if (a.role === 'capture' && b.role === 'capture' && a.passId === b.passId) return 'capture';
  return a.passId !== null && a.passId === b.passId ? 'turn' : 'transit';
}
/** Every leg flown under mission control or assumed after it. `from: -1` is the flight from take-off, `to: -1` the straight flight home. */
export function segmentsOf(p: Project, m: Mission, f: Frame) {
  const pos = m.waypoints.map(w => f.xy(w.at)), out: { from: number; to: number; kind: FlightSegmentKind; lengthM: number; a: XY; b: XY; heightM: number }[] = [];
  const home = p.takeoff ? f.xy(p.takeoff.at) : null, n = pos.length;
  if (!n) return out;
  if (home) out.push({ from: -1, to: 0, kind: 'outbound', lengthM: dist(home, pos[0]!), a: home, b: pos[0]!, heightM: m.waypoints[0]!.heightM });
  for (let i = 0; i < n - 1; i++) out.push({ from: i, to: i + 1, kind: legKind(m.waypoints, pos, i), lengthM: dist(pos[i]!, pos[i + 1]!), a: pos[i]!, b: pos[i + 1]!, heightM: Math.min(m.waypoints[i]!.heightM, m.waypoints[i + 1]!.heightM) });
  if (home) out.push({ from: n - 1, to: -1, kind: 'return', lengthM: dist(pos[n - 1]!, home), a: pos[n - 1]!, b: home, heightM: m.waypoints[n - 1]!.heightM });
  return out;
}
