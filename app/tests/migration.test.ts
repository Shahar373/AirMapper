import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { analyse } from '../src/core/analysis.ts'; import { parseProject, serialize } from '../src/io/project.ts';
test('a v0.9 project opens with its route unchanged and is judged by the present rules', () => {
  const text = readFileSync(new URL('../../fixtures/project-v0.9.airmapper.json', import.meta.url), 'utf8'), old = JSON.parse(text), p = parseProject(text); assert.equal(old.appVersion, '0.9.0');
  assert.deepEqual(p.areas, old.areas); assert.deepEqual(p.mission!.waypoints, old.mission.waypoints); assert.deepEqual(p.mission!.captures, old.mission.captures); assert.deepEqual(parseProject(serialize(p)), p);
  for (const [k, v] of Object.entries(old.settings)) assert.deepEqual((p.settings as never as Record<string, unknown>)[k], v, k);
  const a = analyse(p); assert.ok(a.mission && a.predicted!.captures.length > 0 && a.battery);
});
