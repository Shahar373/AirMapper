// Part 3 of 3 of the stress test. Parts are separate files so that they run side by side.
import test from 'node:test'; import assert from 'node:assert/strict'; import { makeWide } from './cases.ts'; import { check } from './stress.ts';
test('500 wide random missions, part 3', () => { let flown = 0; for (let i = 0; i < 500; i++) { const seed = (104729 * (i * 3 + 3)) >>> 0; if (check(makeWide(seed), `seed ${seed}`)) flown++; } assert.ok(flown > 300, `only ${flown} missions`); });
