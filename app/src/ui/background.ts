import code from 'worker-code';
import type { Project } from '../core/types.ts';
import { run, unpack, type JobName, type Jobs } from './compute.ts';
export type Job<T> = { result: Promise<T>; cancel: () => void };
/** Runs in a worker made from bundled text, because file:// pages cannot load worker files. Without workers it runs here. */
export function background<K extends JobName>(k: K, p: Project): Job<Jobs[K]> {
  let w: Worker | null = null, url = ''; try { url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); w = new Worker(url); } catch { w = null; }
  const local = () => new Promise<Jobs[K]>((ok, no) => setTimeout(() => { try { ok(run(k, p)); } catch (e) { no(e); } }, 40)), done = () => { w?.terminate(); w = null; URL.revokeObjectURL(url); };
  if (!w) return { result: local(), cancel: () => {} };
  const result = new Promise<Jobs[K]>((ok, no) => { w!.onmessage = (e: MessageEvent<{ r?: Jobs[K]; error?: string }>) => { done(); e.data.error !== undefined ? no(new Error(e.data.error)) : ok(unpack(k, e.data.r as Jobs[K], p)); }; w!.onerror = () => { done(); local().then(ok, no); }; w!.postMessage({ k, p }); });
  return { result, cancel: done };
}
