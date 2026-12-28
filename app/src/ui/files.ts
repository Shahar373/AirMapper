import { newProject } from '../core/defaults.ts';
import type { Project } from '../core/types.ts';
import { parseProject, serialize } from '../io/project.ts';
import { kmlFromKmz, parseGeoJson, parseKml } from '../io/geofiles.ts';
import { importLitchiCsv } from '../litchi/import.ts';
import { setLang, t, getLang } from '../i18n.ts';
import { confirmDialog, geoDialog, importReport } from './dialogs.ts';
import { clearDraft, load, notify, state, update } from './store.ts';
import { issueText } from './panels.ts';
import { fit } from './map.ts';
import { toast } from './toast.ts';
import { rasterFile } from './gis.ts';

export const fileName = (name: string, ext: string) => `${(name || 'airmapper').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim().slice(0, 80) || 'airmapper'}.${ext}`;
export function download(name: string, data: string, type: string) { const url = URL.createObjectURL(new Blob([data], { type: type + ';charset=utf-8' })), a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); }
export function save() {
  const l = getLang(); setLang('en'); const notes = !state.fresh ? ['info: Saved before the calculation ended. Checks are not included.'] : state.analysis.issues.map(i => `${i.severity}: ${issueText(i)}`.replace(/[\u2066-\u2069]/g, '')); setLang(l);
  download(fileName(state.project.name, 'airmapper.json'), serialize(state.project, notes), 'application/json'); state.dirty = false; clearDraft(); notify(); toast(t('saved'), 'ok');
}
const guard = (text: string, run: () => void) => state.dirty ? confirmDialog(t('unsaved'), text, t('discard'), run) : run();
export const newFile = () => guard(t('confirm-new'), () => load(newProject('')));
export function openProject(p: Project) { load(p); setTimeout(() => fit()); }
export function pick(accept: string) { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.addEventListener('change', () => { const f = i.files?.[0]; if (f) void openFile(f); }); i.click(); }
const fail = (e: unknown) => { const x = e as { code?: string; params?: Record<string, string | number> }; toast(x.code && typeof x.code === 'string' ? t('e-' + x.code, x.params) : t('file-failed'), 'error'); };
/** Opens any supported file. A file that cannot be read leaves the current project untouched. */
export async function openFile(f: File) {
  if (/\.g?tiff?$/i.test(f.name)) { void rasterFile(f); return; }
  if (f.size > 50e6) { toast(t('file-large'), 'error'); return; }
  try {
    const n = f.name.toLowerCase();
    if (n.endsWith('.kmz')) { geoDialog(parseKml(await kmlFromKmz(await f.arrayBuffer()))); return; }
    const text = await f.text();
    if (n.endsWith('.kml')) geoDialog(parseKml(text)); else if (n.endsWith('.geojson')) geoDialog(parseGeoJson(text));
    else if (n.endsWith('.json')) { if (/"format"\s*:\s*"airmapper/.test(text) || !/"type"\s*:/.test(text.slice(0, 5000))) { const p = parseProject(text); guard(t('confirm-open'), () => { openProject(p); toast(t('opened'), 'ok'); }); } else geoDialog(parseGeoJson(text)); }
    else if (n.endsWith('.csv')) { const r = importLitchiCsv(text), run = () => { update(p => ({ ...p, settings: { ...p.settings, type: 'manual' }, pois: [...p.pois, ...r.pois], mission: r.mission })); state.importIssues = r.issues; state.tab = 'waypoints'; notify(); fit(r.mission.waypoints.map(w => w.at)); importReport(r.issues, r.mission.waypoints.length); }; state.project.mission?.waypoints.length ? confirmDialog(t('import'), t('confirm-import'), t('replace'), run) : run(); }
    else toast(t('file-unknown'), 'error');
  } catch (e) { fail(e); }
}
