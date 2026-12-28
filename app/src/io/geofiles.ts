import type { LL } from '../core/types.ts';
export type GeoItem = { name: string } & ({ type: 'polygon'; ring: LL[]; holes: LL[][] } | { type: 'line'; points: LL[] } | { type: 'point'; at: LL });
export class GeoError extends Error { code: string; constructor(code: string) { super(code); this.code = code; } }

const ok = (lat: number, lon: number) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
const openRing = (r: LL[]) => { const a = r[0], b = r[r.length - 1]; return a && b && r.length > 3 && a.lat === b.lat && a.lon === b.lon ? r.slice(0, -1) : r; };
const polygon = (name: string, rings: LL[][]): GeoItem[] => { const [o, ...h] = rings.map(openRing); return o && o.length >= 3 ? [{ type: 'polygon', name, ring: o, holes: h.filter(x => x.length >= 3) }] : []; };

export function parseGeoJson(text: string): GeoItem[] {
  let j: any; try { j = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new GeoError('geo-json'); }
  const crs = j?.crs?.properties?.name; if (typeof crs === 'string' && !/CRS84|4326/i.test(crs)) throw new GeoError('geo-crs');
  const pt = (c: any): LL => { const lon = Number(c?.[0]), lat = Number(c?.[1]); if (!ok(lat, lon)) throw new GeoError('geo-coordinates'); return { lat, lon }; }, out: GeoItem[] = [];
  const geom = (g: any, name: string) => {
    if (!g || typeof g !== 'object') return; const c = g.coordinates;
    if (g.type === 'GeometryCollection') (Array.isArray(g.geometries) ? g.geometries : []).forEach((x: any) => geom(x, name));
    else if (!Array.isArray(c)) throw new GeoError('geo-json');
    else if (g.type === 'Polygon') out.push(...polygon(name, c.map((r: any[]) => r.map(pt))));
    else if (g.type === 'MultiPolygon') c.forEach((q: any[]) => out.push(...polygon(name, q.map((r: any[]) => r.map(pt)))));
    else if (g.type === 'LineString') out.push({ type: 'line', name, points: c.map(pt) });
    else if (g.type === 'MultiLineString') c.forEach((l: any[]) => out.push({ type: 'line', name, points: l.map(pt) }));
    else if (g.type === 'Point') out.push({ type: 'point', name, at: pt(c) });
    else if (g.type === 'MultiPoint') c.forEach((q: any) => out.push({ type: 'point', name, at: pt(q) }));
  };
  if (j?.type === 'FeatureCollection' && Array.isArray(j.features)) j.features.forEach((x: any) => geom(x?.geometry, String(x?.properties?.name ?? x?.properties?.Name ?? '')));
  else if (j?.type === 'Feature') geom(j.geometry, String(j.properties?.name ?? '')); else if (typeof j?.type === 'string') geom(j, ''); else throw new GeoError('geo-json');
  return out;
}

type Node = { tag: string; text: string; kids: Node[] };
const entity = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (_, e: string) => { if (e[0] === '#') { const c = e[1]!.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : ''; } return ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" } as Record<string, string>)[e.toLowerCase()]!; });
/** Small XML reader for KML. No external entities are resolved. */
function parseXml(s: string): Node {
  const root: Node = { tag: '', text: '', kids: [] }, stack = [root], re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<![^>]*>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>|([^<]+)/g; let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const top = stack[stack.length - 1]!;
    if (m[1] !== undefined) top.text += m[1]; else if (m[6] !== undefined) top.text += entity(m[6]);
    else if (m[2]) { const t = m[2].replace(/^.*:/, ''); if (stack.length < 2 || top.tag !== t) throw new GeoError('kml-xml'); stack.pop(); }
    else if (m[3]) { const n: Node = { tag: m[3].replace(/^.*:/, ''), text: '', kids: [] }; top.kids.push(n); if (!m[5]) stack.push(n); }
  }
  if (stack.length !== 1) throw new GeoError('kml-xml'); return root;
}
export function parseKml(text: string): GeoItem[] {
  const root = parseXml(text.replace(/^\uFEFF/, '')), out: GeoItem[] = [], kid = (n: Node, t: string) => n.kids.find(k => k.tag === t), kids = (n: Node, t: string) => n.kids.filter(k => k.tag === t);
  if (!root.kids.some(k => k.tag === 'kml')) throw new GeoError('kml-xml');
  const coords = (n: Node | undefined): LL[] => (kid(n ?? { tag: '', text: '', kids: [] }, 'coordinates')?.text ?? '').trim().split(/\s+/).filter(Boolean).map(t => { const [lon, lat] = t.split(',').map(Number); if (!ok(lat!, lon!)) throw new GeoError('geo-coordinates'); return { lat: lat!, lon: lon! }; });
  const walk = (n: Node, name: string) => {
    if (n.tag === 'Placemark') name = kid(n, 'name')?.text.trim() ?? '';
    if (n.tag === 'Polygon') { const o = kid(n, 'outerBoundaryIs'); out.push(...polygon(name, [coords(o && kid(o, 'LinearRing')), ...kids(n, 'innerBoundaryIs').flatMap(b => kids(b, 'LinearRing').map(coords))])); }
    else if (n.tag === 'LineString') { const p = coords(n); if (p.length > 1) out.push({ type: 'line', name, points: p }); }
    else if (n.tag === 'Point') { const p = coords(n)[0]; if (p) out.push({ type: 'point', name, at: p }); }
    else n.kids.forEach(k => walk(k, name));
  };
  walk(root, ''); return out;
}
/** Returns the first .kml entry of a KMZ (ZIP) archive as text. */
export async function kmlFromKmz(buf: ArrayBuffer, maxBytes = 50e6): Promise<string> {
  const d = new DataView(buf); let e = buf.byteLength - 22; while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new GeoError('kmz-zip');
  let o = d.getUint32(e + 16, true); const n = d.getUint16(e + 10, true), found: { name: string; method: number; size: number; at: number }[] = [];
  for (let i = 0; i < n; i++) {
    if (o + 46 > buf.byteLength || d.getUint32(o, true) !== 0x02014b50) throw new GeoError('kmz-zip');
    const nl = d.getUint16(o + 28, true), name = new TextDecoder().decode(new Uint8Array(buf, o + 46, nl));
    if (/\.kml$/i.test(name)) found.push({ name, method: d.getUint16(o + 10, true), size: d.getUint32(o + 20, true), at: d.getUint32(o + 42, true) });
    o += 46 + nl + d.getUint16(o + 30, true) + d.getUint16(o + 32, true);
  }
  const f = found.find(x => /(^|\/)doc\.kml$/i.test(x.name)) ?? found[0]; if (!f) throw new GeoError('kmz-no-kml');
  const s = f.at + 30 + d.getUint16(f.at + 26, true) + d.getUint16(f.at + 28, true); if (s + f.size > buf.byteLength) throw new GeoError('kmz-zip');
  const raw = new Uint8Array(buf, s, f.size); if (f.method === 0) return new TextDecoder().decode(raw); if (f.method !== 8) throw new GeoError('kmz-zip');
  const reader = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts: Uint8Array[] = []; let total = 0;
  try { for (;;) { const { done, value } = await reader.read(); if (done) break; total += value.length; if (total > maxBytes) throw new GeoError('kmz-large'); parts.push(value); } } catch (x) { if (x instanceof GeoError) throw x; throw new GeoError('kmz-zip'); }
  const all = new Uint8Array(total); let k = 0; for (const c of parts) { all.set(c, k); k += c.length; } return new TextDecoder().decode(all);
}
