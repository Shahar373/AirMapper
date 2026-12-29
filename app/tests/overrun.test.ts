import test from 'node:test'; import assert from 'node:assert/strict'; import { generate } from '../src/core/planner.ts'; import { barriers, blocked } from '../src/core/avoid.ts'; import { projectFrame } from '../src/core/planner.ts'; import { area, project, rect } from './helpers.ts';
// A fast flight needs more than the former fixed 1.5 m behind the last photo. The end of the line then lay inside the clearance of the barrier and no way led on.
for (const intervalS of [2, 3]) for (const type of ['nadir', 'oblique', 'double'] as const) test(`lines cut by a barrier end outside its clearance: ${type}, ${intervalS} s`, () => {
  for (let x = 40; x < 56; x++) {
  const p = project({ type, intervalS, heightM: 50, frontOverlap: 0.6, triggerLatencyS: 0.6, bearing: 90 }, [area('region', rect(0, 0, 160, 120)), area('nofly', rect(x, 40, x + 22, 80))]), g = generate(p), m = g.mission!, f = projectFrame(p), bs = barriers(p, f, 50); assert.ok(!g.issues.some(i => i.code === 'no-route'));
  for (const w of m.waypoints) { const q = f.xy(w.at); assert.ok(!blocked(q, q, bs), `x ${x} ${w.id} ${w.role}`); }
  }
});
