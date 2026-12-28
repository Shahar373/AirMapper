// Packs ../dist into ../release/AirMapper-v<version>.zip. File names use UTF-8 and a fixed date, so the same input gives the same file.
import { crc32, deflateRawSync } from 'node:zlib'; import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'; import { createHash } from 'node:crypto'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url)), { version } = JSON.parse(readFileSync(root + 'app/package.json')), top = `AirMapper-v${version}/`, walk = (d, p = '') => readdirSync(d).sort().flatMap(f => statSync(d + f).isDirectory() ? walk(`${d}${f}/`, `${p}${f}/`) : [p + f]);
const date = (2026 - 1980) << 9 | 1 << 5 | 1, local = [], central = []; let offset = 0;
for (const f of walk(root + 'dist/')) {
  const raw = readFileSync(root + 'dist/' + f), z = deflateRawSync(raw, { level: 9 }), name = Buffer.from(top + f), h = Buffer.alloc(26); h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(date, 8); h.writeUInt32LE(crc32(raw), 10); h.writeUInt32LE(z.length, 14); h.writeUInt32LE(raw.length, 18); h.writeUInt16LE(name.length, 22);
  const l = Buffer.concat([Buffer.from([80, 75, 3, 4]), h, name, z]), t = Buffer.alloc(14); t.writeUInt32LE(offset, 10); central.push(Buffer.concat([Buffer.from([80, 75, 1, 2, 20, 0]), h, t.subarray(0, 14), name])); local.push(l); offset += l.length;
}
const c = Buffer.concat(central), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(central.length, 8); e.writeUInt16LE(central.length, 10); e.writeUInt32LE(c.length, 12); e.writeUInt32LE(offset, 16);
mkdirSync(root + 'release', { recursive: true }); const out = Buffer.concat([...local, c, e]), name = `AirMapper-v${version}.zip`; writeFileSync(root + 'release/' + name, out); const sum = createHash('sha256').update(out).digest('hex'); writeFileSync(root + `release/${name}.sha256`, `${sum}  ${name}\n`); console.log(name, out.length, sum);
