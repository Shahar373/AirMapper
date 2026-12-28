// Where the aircraft may fly home from, and what lies on the straight way. Static geometry only.
//
// Planned return: AirMapper adds waypoints around barriers after the last capture line, then a straight leg to the take-off point.
// Completion or emergency return-to-home (RTH): decided by the aircraft and the flight app. It can start anywhere, it does not follow
// AirMapper waypoints, and it is assumed here to follow the published Straight Line RTH: climb to the RTH altitude when more than 50 m away, fly straight home, land. AirMapper does not control it.
import type { Mission, Project, XY } from './types.ts';
import { barriers, blocked, type Barrier } from './avoid.ts';
import { batteryResult, legEnergy, verticalEnergy } from './energy.ts';
import { bearing, dist, segmentHits, type Frame } from './geo.ts';
import { elevation } from './elevation.ts';
import { simulate, type Simulation } from './simulate.ts';

/** DJI Mavic Air 2 User Manual v1.6, Straight Line RTH: closer than 50 m the aircraft goes home at its current altitude; closer than 5 m it lands. */
export const RTH_CLIMB_DISTANCE_M = 50;

export type ReturnPath = {
  waypoint: number; reason: 'end' | 'farthest' | 'sample' | 'selected';
  distanceM: number; altM: number; climbM: number; seconds: number; wh: number;
  /** Charge left after flying the plan up to this point and then going home. */
  remainingNominalPct: number; remainingConservativePct: number;
  noFly: string[]; obstacles: string[]; unknownObstacles: string[];
  /** Lowest known clearance above ground or surface on the way, and how much of the way has no height data. */
  clearanceM: number | null; unknownShare: number;
  from: XY; status: 'clear' | 'conflict' | 'unknown';
};
export type ReturnAnalysis = { paths: ReturnPath[]; rthAltM: number | null; assumedAltM: number; plannedDetour: number; worst: ReturnPath | null };

export function analyseReturns(p: Project, m: Mission, f: Frame, sim: Simulation = simulate(p, m), selected: number[] = []): ReturnAnalysis | null {
  const w = m.waypoints; if (!p.takeoff || !w.length) return null;
  const home = f.xy(p.takeoff.at), pos = w.map(x => f.xy(x.at)), e = elevation(p, f), rth = p.returnHome.rthAltitudeM, top = Math.max(...w.map(x => x.heightM)), assumed = rth ?? top, n = w.length;
  const cum = new Array<number>(n).fill(0); for (const x of sim.items) if (x.category !== 'return' && !(x.waypoint === n - 1 && x.category === 'descent')) cum[Math.max(0, x.waypoint)]! += x.wh; for (let i = 1; i < n; i++) cum[i]! += cum[i - 1]!;
  const far = pos.reduce((b, q, i) => dist(q, home) > dist(pos[b]!, home) ? i : b, 0), want = new Map<number, ReturnPath['reason']>(); selected.forEach(i => want.set(i, 'selected'));
  if (!want.has(n - 1)) want.set(n - 1, 'end'); if (!want.has(far)) want.set(far, 'farthest'); for (let k = 0; k < 10; k++) { const i = Math.round(k * (n - 1) / 9); if (!want.has(i)) want.set(i, 'sample'); }
  const byAlt = new Map<number, Barrier[]>(), paths = [...want].map(([i, reason]): ReturnPath => {
    const a = pos[i]!, L = dist(a, home), altM = L < RTH_CLIMB_DISTANCE_M ? w[i]!.heightM : Math.max(w[i]!.heightM, assumed), climbM = altM - w[i]!.heightM, bs = byAlt.get(altM) ?? byAlt.set(altM, barriers(p, f, altM)).get(altM)!, hit = bs.filter(b => blocked(a, home, [b]) && segmentHits(a, home, b.zone));
    const unknownObstacles = hit.filter(b => b.kind !== 'nofly' && p.areas.find(x => x.id === b.id)?.obstacleHeight?.valueM === null).map(b => b.name), steps = Math.max(1, Math.ceil(L / e.stepM)); let clearance: number | null = null, unknown = 0;
    for (let k = 0; k <= steps; k++) { const t = k / steps, q: XY = [a[0] + t * (home[0] - a[0]), a[1] + t * (home[1] - a[1])], g = e.ground(q), s = e.surface(q), z = s ?? (g.known ? g.zM + (g.uncertaintyM ?? 0) : null); if (z === null) unknown++; else clearance = Math.min(clearance ?? Infinity, altM - z); }
    const up = verticalEnergy(climbM, p.battery), fly = legEnergy(L, p.returnHome.rthSpeed, 0, 0, bearing(a, home), p.battery), down = verticalEnergy(-altM, p.battery), wh = up.wh + fly.wh + down.wh, b = batteryResult(cum[i]! + wh, p.battery);
    const noFly = hit.filter(x => x.kind === 'nofly').map(x => x.name), obstacles = hit.filter(x => x.kind !== 'nofly' && !unknownObstacles.includes(x.name)).map(x => x.name), low = clearance !== null && clearance < p.settings.obstacleMarginM, unknownShare = unknown / (steps + 1);
    return { waypoint: i, reason, distanceM: L, altM, climbM, seconds: up.s + fly.s + down.s, wh, remainingNominalPct: b.remainingNominalPct, remainingConservativePct: b.remainingConservativePct, noFly, obstacles, unknownObstacles, clearanceM: clearance, unknownShare, from: a, status: noFly.length || obstacles.length || low ? 'conflict' : unknownObstacles.length || unknownShare > 0 || rth === null ? 'unknown' : 'clear' };
  }).sort((x, y) => x.waypoint - y.waypoint);
  return { paths, rthAltM: rth, assumedAltM: assumed, plannedDetour: w.filter(x => x.role === 'return').length, worst: paths.reduce<ReturnPath | null>((b, x) => !b || x.remainingConservativePct < b.remainingConservativePct ? x : b, null) };
}
