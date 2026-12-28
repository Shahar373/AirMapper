// Random missions from fixed seeds. Looks for crashes, silent failures and files that Litchi would refuse.
import test from 'node:test'; import assert from 'node:assert/strict';
import { analyse } from '../src/core/analysis.ts'; import { dist } from '../src/core/geo.ts'; import { generate, projectFrame } from '../src/core/planner.ts';
import { parseProject, serialize } from '../src/io/project.ts'; import { compileLitchi } from '../src/litchi/export.ts'; import { f, inside, make } from './cases.ts';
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
