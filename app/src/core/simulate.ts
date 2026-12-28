// Time and energy from the actual route. Every contribution is one item in one list; totals are sums of that list,
// so no part can be counted twice or left out of the total.
import type { Mission, Project } from './types.ts';
import { angleDiff, bearing, dist, rad } from './geo.ts';
import { hoverEnergy, legEnergy, RATES, verticalEnergy } from './energy.ts';
import { resolveAttitude, segmentsOf } from './execution.ts';
import { projectFrame } from './planner.ts';

export type EnergyCategory = 'takeoffLanding' | 'climb' | 'descent' | 'outbound' | 'capture' | 'turn' | 'transit' | 'return' | 'hover' | 'gimbal' | 'yaw';
export type EnergyItem = { category: EnergyCategory; s: number; wh: number; m: number; waypoint: number };
export type Simulation = { items: EnergyItem[]; seconds: number; wh: number; distanceM: number; legs: number; stops: number; turns: number; by: Record<string, { s: number; wh: number; m: number }>; cornerSpeeds: number[];
  /** False when no take-off point is set: take-off, landing, climb, the flight out and the flight home are then missing. */
  complete: boolean };

/** Duration of the photo command itself. An assumption; waiting time is planned as an explicit stay. */
export const PHOTO_COMMAND_S = 0.5;

export function simulate(p: Project, m: Mission): Simulation {
  const home = p.takeoff !== null, f = projectFrame(p), wps = m.waypoints, pos = wps.map(w => f.xy(w.at)), n = wps.length, items: EnergyItem[] = [], b = p.battery, v = new Array<number>(n).fill(0);
  const add = (category: EnergyCategory, e: { s: number; wh: number }, len = 0, waypoint = -1) => { if (e.s > 0 || len > 0) items.push({ category, s: e.s, wh: e.wh, m: len, waypoint }); };
  const cruise = (i: number) => Math.max(0.1, wps[i]!.speed);
  if (m.path === 'curved') {
    const legLen = (i: number) => dist(pos[i]!, pos[i + 1]!);
    for (let i = 1; i < n - 1; i++) {
      const turn = legLen(i - 1) < 0.05 || legLen(i) < 0.05 ? 0 : angleDiff(bearing(pos[i - 1]!, pos[i]!), bearing(pos[i]!, pos[i + 1]!)), flow = Math.min(cruise(i - 1), cruise(i));
      v[i] = turn < 1 ? flow : Math.min(flow, Math.sqrt(RATES.lateral * wps[i]!.cornerM / Math.tan(rad(Math.min(179.9, turn) / 2))));
    }
    for (let i = 1; i < n; i++) v[i] = Math.min(v[i]!, Math.sqrt(v[i - 1]! ** 2 + 2 * RATES.accel * legLen(i - 1)));
    for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i]!, Math.sqrt(v[i + 1]! ** 2 + 2 * RATES.accel * legLen(i)));
  }
  if (home) add('takeoffLanding', hoverEnergy(b.takeoffLandingS, b));
  const att = resolveAttitude(wps, pos, p.pois, f); let stops = 0, turns = 0;
  const climbTo = (dh: number, w: number) => { if (Math.abs(dh) > 0.01) add(dh > 0 ? 'climb' : 'descent', verticalEnergy(dh, b), 0, w); };
  if (n && home) climbTo(wps[0]!.heightM, 0);
  const segs = segmentsOf(p, m, f);
  for (const g of segs) {
    const i = g.from, track = bearing(g.a, g.b);
    if (g.from < 0 || g.to < 0) { add(g.kind, legEnergy(g.lengthM, p.settings.transitSpeed, 0, 0, track, b), g.lengthM, Math.max(0, i)); continue; }
    if (g.kind === 'turn') turns++;
    const e = legEnergy(g.lengthM, cruise(i), v[i]!, v[i + 1]!, track, b), dh = wps[i + 1]!.heightM - wps[i]!.heightM;
    add(g.kind, e, g.lengthM, i);
    if (Math.abs(dh) > 0.01) {                 // vertical motion happens during the leg; only extra time and lift energy are added
      const z = verticalEnergy(dh, b), extra = Math.max(0, z.s - e.s), base = z.wh - hoverEnergy(z.s, b).wh;
      add(dh > 0 ? 'climb' : 'descent', { s: extra, wh: hoverEnergy(extra, b).wh + Math.max(0, base) }, 0, i);
    }
  }
  if (m.path === 'straight') wps.forEach((w, i) => {
    stops++; let pitch = att[i]!.pitch ?? 0, hdg = i ? att[i - 1]!.heading : att[i]!.heading;
    const yaw = angleDiff(hdg, att[i]!.heading); if (yaw > 1) add('yaw', hoverEnergy(yaw / RATES.yaw, b), 0, i); hdg = att[i]!.heading;
    for (const a of w.actions) {
      if (a.type === 'stay') add('hover', hoverEnergy(a.value, b), 0, i);
      else if (a.type === 'tilt') { add('gimbal', hoverEnergy(Math.abs(a.value - pitch) / RATES.gimbal, b), 0, i); pitch = a.value; }
      else if (a.type === 'rotate') { add('yaw', hoverEnergy(angleDiff(a.value, hdg) / RATES.yaw, b), 0, i); hdg = a.value; }
      else add('hover', hoverEnergy(PHOTO_COMMAND_S, b), 0, i);
    }
  });
  if (n && home) climbTo(-wps[n - 1]!.heightM, n - 1);
  const by: Simulation['by'] = {}; let seconds = 0, wh = 0, distanceM = 0;
  for (const x of items) { const c = by[x.category] ??= { s: 0, wh: 0, m: 0 }; c.s += x.s; c.wh += x.wh; c.m += x.m; seconds += x.s; wh += x.wh; distanceM += x.m; }
  return { items, seconds, wh, distanceM, legs: segs.length, stops, turns, by, cornerSpeeds: v, complete: home };
}
