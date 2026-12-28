// Rules that every generated mission must keep, whatever the settings are. Used by the stress tests and the list of earlier failures.
import assert from 'node:assert/strict'; import { analyse } from '../src/core/analysis.ts'; import { dist } from '../src/core/geo.ts'; import { generate, projectFrame } from '../src/core/planner.ts'; import { parseProject, serialize } from '../src/io/project.ts'; import { compileLitchi } from '../src/litchi/export.ts'; import { f, inside, type Case } from './cases.ts';
/** Returns the number of photos, 0 without a mission. `strict` also refuses missions that carry a timing or leg error. */
export function check({ p, nofly }: Case, at: string, strict = false): number {
  const g = generate(p), a = analyse({ ...p, mission: g.mission }, g.issues, 200), errors = new Set(a.issues.filter(x => x.severity === 'error').map(x => x.code)); at += ` ${p.settings.type}`;
  if (!g.mission) { assert.ok(a.issues.some(x => x.severity === 'error' || x.code === 'no-building' || x.code === 'no-region'), `${at}: no mission and no reason`); return 0; }
  const m = g.mission, q = { ...p, mission: m }, w = m.waypoints, pos = w.map(x => f.xy(x.at)), c = compileLitchi(q, m, projectFrame(q)), bad = c.issues.filter(x => x.severity === 'error').map(x => x.code);
  assert.ok(w.every(x => Number.isFinite(x.heightM) && Number.isFinite(x.at.lat) && Number.isFinite(x.at.lon) && x.speed > 0), `${at}: numbers`);
  // The finished route is judged by code that shares no formula with the planner. Whatever it finds must be an error for the user.
  for (const v of a.timing?.violations ?? []) assert.ok(errors.has('timing-' + v.code), `${at}: ${v.code} is not reported`);
  // A file that Litchi would refuse, or that gives other photos than planned, is only allowed when the plan itself is already in error.
  if (bad.length) assert.ok(errors.size, `${at}: ${bad} without an error in the plan`); if (strict) { assert.deepEqual(a.timing?.violations ?? [], [], at); assert.ok(!bad.includes('lt-leg-short'), `${at}: short leg`); }
  if (nofly && !errors.size) for (let j = 1; j < pos.length; j++) { const n = Math.ceil(dist(pos[j - 1]!, pos[j]!) * 2); for (let t = 0; t <= n; t++) assert.ok(!inside([pos[j - 1]![0] + (pos[j]![0] - pos[j - 1]![0]) * t / (n || 1), pos[j - 1]![1] + (pos[j]![1] - pos[j - 1]![1]) * t / (n || 1)], nofly), `${at}: leg ${j} crosses a No Fly area`); }
  if (!errors.size) assert.ok(a.battery!.conservativeWh <= a.battery!.usableWh + 1e-6 || !p.takeoff, `${at}: battery`);
  assert.deepEqual(parseProject(serialize(q)).mission, JSON.parse(JSON.stringify(m)), `${at}: saved file`); return a.predicted!.captures.length;
}
