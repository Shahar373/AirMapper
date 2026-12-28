import { pack, run, type JobName } from './compute.ts';
import type { Project } from '../core/types.ts';
const w = globalThis as unknown as { onmessage: (e: MessageEvent<{ k: JobName; p: Project }>) => void; postMessage: (x: unknown) => void };
w.onmessage = e => { const { k, p } = e.data; try { w.postMessage({ r: pack(k, run(k, p)) }); } catch (x) { w.postMessage({ error: String(x) }); } };
