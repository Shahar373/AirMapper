import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import './litchi-fixtures.js';
const F = globalThis.LitchiFixtures;
const site = { lat: 0.001, lon: 0.001, bearing: 90 }; // mathematical test point in the Gulf of Guinea, not a flight location
const parse = csv => { const [h, ...r] = csv.trim().split('\r\n').map(l => l.split(',')); return r.map(x => Object.fromEntries(h.map((k, i) => [k, Number(x[i])]))); };
test('schema has 46 columns', () => assert.equal(F.HEADER.length, 46));
for (const id in F.TESTS) test(`${id} passes structural validation`, () => assert.deepEqual(F.validate(F.generate(id, site), { pathMode: F.TESTS[id].path }), []));
test('templates match the generator and are rejected by validation', () => { for (const id in F.TESTS) { const t = readFileSync(new URL(`./templates/${id}.template.csv`, import.meta.url), 'utf8'); assert.equal(t, F.generate(id, null)); assert.ok(F.validate(t).length); } });
test('coordinates are mandatory', () => { assert.throws(() => F.generate('T01', { lat: NaN, lon: 1, bearing: 0 })); });
test('hold-slew: photo legs have constant pitch, slew legs have no capture', () => {
  const r = parse(F.generate('T06_hold_slew', site)); assert.equal(r.length, 16);
  for (let i = 0; i < r.length - 1; i += 2) { assert.ok(r[i].photo_distinterval > 0); assert.equal(r[i].gimbalpitchangle, r[i + 1].gimbalpitchangle); assert.equal(r[i + 1].photo_distinterval, -1); if (r[i + 2]) assert.notEqual(r[i].gimbalpitchangle, r[i + 2].gimbalpitchangle); }
});
test('actions are flagged in Curved Turns and out-of-range values are flagged', () => {
  assert.match(F.validate(F.generate('T02', site), { pathMode: 'Curved Turns' })[0], /ignored in Curved/);
  assert.match(F.validate(F.generate('T01', site, { height: 60 }))[0], /height above 50/);
  assert.match(F.validate(F.generate('T04', site, { speed: 16 }))[0], /speed range/);
});
test('10 m forward on bearing 90 moves east by 10 m', () => { const r = parse(F.generate('T01', site)); assert.ok(Math.abs((r[1].longitude - r[0].longitude) * 111319.49 - 10) < 0.01); assert.ok(Math.abs(r[1].latitude - r[0].latitude) < 1e-8); });
test('T10: each pitch is flown in both directions of the first grid, and capture is off in turns', () => {
  const r = parse(F.generate('T10_oblique_double_grid', site)).slice(0, 10), seen = {};
  r.forEach((x, i) => { if (i % 2 === 0) (seen[x.gimbalpitchangle] ??= new Set()).add(x['heading(deg)']); assert.equal(x.photo_distinterval > 0, i % 2 === 0); assert.equal(r[i - i % 2].gimbalpitchangle, x.gimbalpitchangle); });
  assert.deepEqual(Object.values(seen).map(s => s.size), [2, 2]);
});
