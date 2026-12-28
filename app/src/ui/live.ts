// Route and analysis of the open project, calculated in one worker that stays alive. Newer edits always win: a result is only used when it
// belongs to the latest request, and a calculation that nobody needs any more is stopped.
import code from 'worker-code';
import type { Issue, Mission, Project, TerrainLayer } from '../core/types.ts';
import { live, revive, type Stage, type Step } from './compute.ts';

export type Hooks = { step: (s: Step) => void; stage: (s: Stage) => void; failed: (message: string) => void };
type Request = { id: number; p: Project; generate: boolean; issues: Issue[]; hooks: Hooks };
/** A finished-soon calculation is allowed to end before the next one starts. Longer ones are stopped, because starting a worker takes time as well. */
const GRACE_MS = 250;
let worker: Worker | null = null, broken = false, sent = new Set<string>(), current: Request | null = null, waiting: Request | null = null, started = 0, timer = 0, serial = 0;
const names = new WeakMap<TerrainLayer, string>(); let layerSerial = 0;
/** A terrain layer is never changed in place, so each object is sent once and then named. */
const nameOf = (l: TerrainLayer) => names.get(l) ?? names.set(l, `${l.id}#${++layerSerial}`).get(l)!;

function drop() { worker?.terminate(); worker = null; sent = new Set(); current = null; }
function start(r: Request) {
  current = r; started = performance.now(); if (!worker && !broken) open(); if (!worker) { local(r); return; }
  const keys = r.p.terrain.map(nameOf), fresh = r.p.terrain.map((l, i) => [keys[i]!, l] as const).filter(([k]) => !sent.has(k)); sent = new Set(keys);
  // Pictures are only drawn. They are not needed for any calculation and can be very large.
  worker.postMessage({ live: r.id, generate: r.generate, issues: r.issues, keys, fresh, p: { ...r.p, terrain: [], layers: [] } });
}
function open() {
  try { const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); worker = new Worker(url); URL.revokeObjectURL(url); } catch { broken = true; worker = null; return; }
  const me = worker;
  me.onerror = () => { if (worker !== me) return; const r = current; broken = true; drop(); if (r) start(r); };
  me.onmessage = (e: MessageEvent<{ id: number; stage?: Stage; step?: Step; error?: string }>) => {
    const r = current, d = e.data; if (worker !== me || !r || d.id !== r.id) return; if (d.stage) { if (!waiting) r.hooks.stage(d.stage); return; }
    const last = d.error !== undefined || d.step!.done; if (last) current = null; if (!waiting) { if (d.error !== undefined) r.hooks.failed(d.error); else r.hooks.step(revive(d.step!, r.p)); } if (last) next();
  };
}
const next = () => { clearTimeout(timer); timer = 0; const r = waiting; waiting = null; if (r) start(r); };
/** Without workers the same steps run here, with a pause between them so that the page can answer. */
function local(r: Request) { const it = live(r.p, r.generate, r.issues), go = () => { if (current !== r) return; try { const x = it.next(); if (x.done) { current = null; next(); return; } if (typeof x.value === 'string') r.hooks.stage(x.value); else r.hooks.step(x.value); } catch (e) { current = null; r.hooks.failed(String(e)); next(); return; } setTimeout(go, 20); }; setTimeout(go, 20); }

/** Starts a calculation and makes every earlier one obsolete. */
export function calculate(p: Project, generate: boolean, issues: Issue[], hooks: Hooks) {
  const r: Request = { id: ++serial, p, generate, issues, hooks }; if (!current) { start(r); return; }
  waiting = r; if (timer) return; const stop = () => { timer = 0; if (!waiting) return; const n = waiting; waiting = null; drop(); start(n); }; timer = window.setTimeout(stop, Math.max(0, GRACE_MS - (performance.now() - started)));
}
/** Stops everything. No hook of an earlier request is called afterwards. */
export function halt() { clearTimeout(timer); timer = 0; waiting = null; if (current) drop(); }
export type { Mission };
