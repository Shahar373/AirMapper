// Random missions from a fixed seed. Looks for crashes, silent failures and files that Litchi would refuse.
import test from 'node:test'; import assert from 'node:assert/strict';
import { analyse } from '../src/core/analysis.ts'; import { newArea, newProject } from '../src/core/defaults.ts'; import { dist, localFrame } from '../src/core/geo.ts';
import { generate, projectFrame } from '../src/core/planner.ts'; import { STRATEGIES } from '../src/core/smart3d.ts'; import { parseProject, serialize } from '../src/io/project.ts'; import { compileLitchi } from '../src/litchi/export.ts';
import type { HeightValue, LL, Project, XY } from '../src/core/types.ts'; import { terrain } from './helpers.ts';
const f = localFrame({ lat: 32.2, lon: 34.4 }), HILL = terrain((x, y) => 20 + 6 * Math.sin(x / 30) + 0.05 * y), H = (m: number | null): HeightValue => ({ valueM: m, reference: 'takeoff', datum: null, source: 'manual', uncertaintyM: null });
type Case = { p: Project; nofly: XY[] | null };
function make(seed: number): Case {
  let s = seed >>> 0; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32, R = (a: number, b: number) => a + (b - a) * r(), P = <T,>(a: T[]) => a[Math.floor(r() * a.length)]!; for (let i = 0; i < 3; i++) r();
  const p = newProject('random'), w = R(30, 180), l = R(30, 180), k = 3 + Math.floor(r() * 6), ring: LL[] = Array.from({ length: k }, (_, i) => { const a = (i + R(0.1, 0.9)) / k * 2 * Math.PI, q = R(0.5, 1); return f.ll([w / 2 + Math.cos(a) * w / 2 * q, l / 2 + Math.sin(a) * l / 2 * q]); });
  const box = (x: number, y: number, a: number, b: number): XY[] => [[x, y], [x + a, y], [x + a, y + b], [x, y + b]]; let nofly: XY[] | null = null;
  const b = newArea('building', 'b', box(w * R(0.2, 0.6), l * R(0.2, 0.6), R(8, 30), R(8, 30)).map(f.ll)); b.obstacleHeight = H(R(3, 40)); p.areas = [newArea('region', 'r', ring), b];
  if (r() < 0.4) p.areas.push(newArea('nofly', 'n', (nofly = box(R(-20, w), R(-20, l), R(5, 40), R(5, 40))).map(f.ll)));
  if (r() < 0.3) { const o = newArea('obstacle', 'o', box(R(-20, w), R(-20, l), R(3, 15), R(3, 15)).map(f.ll)); o.obstacleHeight = H(R(5, 60)); p.areas.push(o); }
  if (r() < 0.8) p.takeoff = { at: f.ll([R(-40, w + 20), R(-40, 0)]), ground: H(null) }; if (r() < 0.35) p.terrain = [HILL];
  Object.assign(p.settings, { type: P(STRATEGIES.filter(x => x.type !== 'corridor')).type, heightM: R(25, 60), maxHeightM: P([50, 60, 80]), frontOverlap: R(0.6, 0.85), sideOverlap: R(0.5, 0.8), execution: r() < 0.35 ? 'stop' : 'continuous', ratio: P([1, 2, 3, 4]), secondPitch: -R(35, 80), patternMode: P(['legstart', 'hold']), altitudeMode: P(['region', 'takeoff', 'agl']), levels: P([null, 1, 3]), standoffM: P([null, 12, 25]) });
  return { p, nofly };
}
const inside = (q: XY, r: XY[]) => q[0] > r[0]![0] && q[0] < r[1]![0] && q[1] > r[0]![1] && q[1] < r[2]![1];
for (const part of [0, 1, 2, 3]) test(`random missions ${part * 60 + 1} to ${part * 60 + 60}`, () => {
  let flown = 0;
  for (let i = 0; i < 60; i++) {
    const seed = 7919 * (part * 60 + i + 1), { p, nofly } = make(seed), g = generate(p), a = analyse({ ...p, mission: g.mission }, g.issues, 600), errors = a.issues.filter(x => x.severity === 'error').map(x => x.code), at = `seed ${seed}, ${p.settings.type}`;
    if (!g.mission) { assert.ok(errors.length, `${at}: no mission and no reason`); continue; } flown++;
    const q = { ...p, mission: g.mission }, fr = projectFrame(q), c = compileLitchi(q, g.mission, fr), w = g.mission.waypoints, pos = w.map(x => f.xy(x.at));
    assert.ok(w.every(x => Number.isFinite(x.heightM) && x.speed > 0), `${at}: numbers`);
    for (const code of ['lt-leg-short', 'lt-plan-differs', 'lt-too-fast']) assert.ok(!c.issues.some(x => x.code === code), `${at}: ${code}`);
    if (nofly && !errors.length) for (let j = 1; j < pos.length; j++) { const n = Math.ceil(dist(pos[j - 1]!, pos[j]!)); for (let t = 0; t <= n; t++) assert.ok(!inside([pos[j - 1]![0] + (pos[j]![0] - pos[j - 1]![0]) * t / (n || 1), pos[j - 1]![1] + (pos[j]![1] - pos[j - 1]![1]) * t / (n || 1)], nofly), `${at}: leg ${j} crosses a No Fly area`); }
    assert.equal(parseProject(serialize(q)).mission!.waypoints.length, w.length);
  }
  assert.ok(flown > 25, `only ${flown} missions`);
});
