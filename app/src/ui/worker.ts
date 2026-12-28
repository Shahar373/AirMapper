import { live, pack, run, strip, type JobName } from './compute.ts';
import type { Issue, Project, TerrainLayer } from '../core/types.ts';
type Job = { k: JobName; p: Project }; type Live = { live: number; generate: boolean; issues: Issue[]; keys: string[]; fresh: [string, TerrainLayer][]; p: Project };
const w = globalThis as unknown as { onmessage: (e: MessageEvent<Job | Live>) => void; postMessage: (x: unknown) => void };
/** Terrain stays here between calculations, so that it is copied and decoded only once. */
let terrain = new Map<string, TerrainLayer>();
w.onmessage = e => {
  const d = e.data;
  if ('live' in d) {
    const id = d.live;
    try { for (const [k, l] of d.fresh) terrain.set(k, l); terrain = new Map(d.keys.map(k => [k, terrain.get(k)!])); for (const x of live({ ...d.p, terrain: [...terrain.values()] }, d.generate, d.issues)) w.postMessage(typeof x === 'string' ? { id, stage: x } : { id, step: strip(x) }); } catch (x) { w.postMessage({ id, error: String(x) }); }
    return;
  }
  const { k, p } = d; try { w.postMessage({ r: pack(k, run(k, p)) }); } catch (x) { w.postMessage({ error: String(x) }); }
};
