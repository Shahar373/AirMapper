import test from 'node:test'; import assert from 'node:assert/strict';
import { importLitchiCsv } from '../src/litchi/import.ts'; import { evidenceFor, latestTest } from '../src/core/smart3d.ts'; import { compileLitchi } from '../src/litchi/export.ts'; import { newProject } from '../src/core/defaults.ts'; import { projectFrame } from '../src/core/planner.ts'; import { isDay } from '../src/core/days.ts'; import { checkSetting } from '../src/io/project.ts'; import type { FieldTest } from '../src/core/types.ts';
const csv = (head: string, ...rows: string[]) => importLitchiCsv([head, ...rows].join('\r\n')), codes = (r: ReturnType<typeof csv>) => r.issues.map(i => i.code);
test('CSV without an altitude column is an error, not a flight at 0 m', () => { assert.ok(csv('latitude,longitude', '32.2,34.4', '32.2001,34.4').issues.some(i => i.code === 'im-no-altitude' && i.severity === 'error')); assert.ok(!codes(csv('latitude,longitude,altitude(m)', '32.2,34.4,30', '32.2001,34.4,30')).includes('im-no-altitude')); });
test('CSV with a gimbal aimed at a missing POI, or with a rotation direction, is reported', () => {
  const h = 'latitude,longitude,altitude(m),heading(deg),rotationdir,gimbalmode,poi_latitude,poi_longitude,poi_altitude(m),poi_altitudemode', r = csv(h, '32.2,34.4,30,0,1,1,0,0,0,0', '32.2001,34.4,30,0,0,1,32.2,34.4001,0,0');
  assert.deepEqual(r.issues.filter(i => ['im-no-poi', 'im-rotation'].includes(i.code)).map(i => i.params!.count), [1, 1]); assert.equal(r.mission.waypoints[0]!.pitch.mode, 'free'); assert.equal(r.mission.waypoints[1]!.pitch.mode, 'poi');
});
test('CSV keeps two POI that differ only in what their height refers to', () => { const h = 'latitude,longitude,altitude(m),gimbalmode,poi_latitude,poi_longitude,poi_altitude(m),poi_altitudemode'; assert.deepEqual(csv(h, '32.2,34.4,30,1,32.2,34.41,5,0', '32.2001,34.4,30,1,32.2,34.41,5,1').pois.map(p => p.heightRef), ['takeoff', 'agl']); });
test('field tests: the newest record counts, and on one day the later entry', () => {
  const r = (id: string, date: string, result: FieldTest['result']): FieldTest => ({ id, test: 'T01', date, result, appVersion: '', firmware: '', note: '' }), all = [r('a', '2027-01-05', 'pass'), r('b', '2027-01-05', 'fail'), r('c', '2027-01-02', 'pass')];
  assert.equal(latestTest(all, 'T01')!.id, 'b'); assert.equal(latestTest(all, 'T02'), null); assert.notEqual(evidenceFor('line', '12MP', false, all).state, 'verified');
  for (const x of ['2027-01-05', '2028-02-29']) assert.ok(isDay(x)); for (const x of ['5/1/2027', '2027-1-5', '2027-02-30', '']) assert.ok(!isDay(x), x);
});
test('an entry corner between two corners is refused', () => { assert.equal(checkSetting('entry', 1.5), undefined); assert.equal(checkSetting('entry', 2), 2); });
test('a mission that lies completely at the take-off height is an export error', () => {
  const run = (h: number) => { const m = csv('latitude,longitude,altitude(m),speed(m/s)', `32.2,34.4,${h},5`, `32.2001,34.4,${h},5`).mission, p = { ...newProject('x'), mission: m }; return compileLitchi(p, m, projectFrame(p)).issues.some(i => i.code === 'lt-ground' && i.severity === 'error'); }; assert.ok(run(0)); assert.ok(!run(30));
});

test('evidence: a test with stops never verifies photos while flying', () => {
  const pass = (...l: string[]) => l.map(k => ({ id: k, test: k, date: '2027-01-02', result: 'pass' as const, appVersion: '', firmware: '', note: '' }));
  assert.equal(evidenceFor('line', '12MP', false, pass('T01')).state, 'documented'); assert.equal(evidenceFor('chain', '12MP', false, pass('T01', 'T08')).state, 'experimental');
  assert.equal(evidenceFor('line', '12MP', false, pass('T01', 'T05')).state, 'verified'); assert.equal(evidenceFor('stop', '12MP', false, pass('T01', 'T05')).state, 'documented');
});
