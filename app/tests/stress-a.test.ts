// Part 1 of 3 of the stress test. Parts are separate files so that they run side by side.
import test from 'node:test'; import assert from 'node:assert/strict'; import { makeWide } from './cases.ts'; import { check } from './stress.ts';
test('500 wide random missions, part 1', () => { let flown = 0; for (let i = 0; i < 500; i++) { const seed = (104729 * (i * 3 + 1)) >>> 0; if (check(makeWide(seed), `seed ${seed}`)) flown++; } assert.ok(flown > 300, `only ${flown} missions`); });
