// Writes templates with {{...}} placeholders in place of coordinates. Litchi cannot import them, on purpose.
import './litchi-fixtures.js'; import { writeFileSync, mkdirSync } from 'node:fs';
const F = globalThis.LitchiFixtures, dir = new URL('./templates/', import.meta.url); mkdirSync(dir, { recursive: true });
for (const id in F.TESTS) writeFileSync(new URL(`${id}.template.csv`, dir), F.generate(id, null));
