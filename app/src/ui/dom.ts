type Child = Node | string | number | null | undefined | false | Child[];
type Props = Record<string, unknown>;
type Live = HTMLElement & { _on?: Record<string, (e: never) => void>; _key?: string };
const SVG = 'http://www.w3.org/2000/svg';
function append(el: Element, kids: Child[]) { for (const k of kids) { if (Array.isArray(k)) append(el, k); else if (k !== null && k !== undefined && k !== false) el.append(k instanceof Node ? k : String(k)); } }
function listen(el: Live, type: string) { el.addEventListener(type, e => el._on?.[type]?.(e as never)); }
/** Creates an element. on* props are handlers, `key` identifies it across renders. Text is never parsed as HTML. */
export function h(tag: string, props: Props = {}, ...kids: Child[]): HTMLElement {
  const [name, ...cls] = tag.split('.'), el = document.createElement(name!) as Live; if (cls.length) el.className = cls.join(' ');
  append(el, kids);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false && !k.startsWith('aria-')) continue;
    if (k === 'key') { el._key = String(v); el.dataset.key = String(v); }
    else if (k.startsWith('on')) { const type = k.slice(2).toLowerCase(); if (!el._on?.[type]) listen(el, type); (el._on ??= {})[type] = v as never; }
    else if (k === 'class') el.className = [el.className, v].filter(Boolean).join(' ');
    else if (k === 'value') (el as HTMLInputElement).value = String(v);
    else if (k === 'checked' || k === 'indeterminate') (el as unknown as Record<string, unknown>)[k] = v;
    else if (k === 'style') el.style.cssText = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  return el;
}
const same = (a: Node, b: Node) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && (a as Live)._key === (b as Live)._key;
/** Updates `a` to look like `b` while keeping focus, scroll position and open sections. */
function morph(a: Node, b: Node) {
  if (a.nodeType === 3) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  const x = a as Live & HTMLInputElement, y = b as Live & HTMLInputElement;
  for (const n of x.getAttributeNames()) if (!y.hasAttribute(n) && !(n === 'open' && x.nodeName === 'DETAILS')) x.removeAttribute(n);
  for (const n of y.getAttributeNames()) if (!(n === 'open' && x.nodeName === 'DETAILS') && x.getAttribute(n) !== y.getAttribute(n)) x.setAttribute(n, y.getAttribute(n)!);
  for (const t of Object.keys(y._on ?? {})) if (!x._on?.[t]) listen(x, t);
  if (x._on || y._on) x._on = y._on ?? {};
  if (x.namespaceURI !== SVG) kids(x, [...y.childNodes]);
  else if (x.innerHTML !== y.innerHTML) x.innerHTML = y.innerHTML;
  if (x.nodeName === 'INPUT') { x.checked = y.checked; x.indeterminate = y.indeterminate; }
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(x.nodeName) && document.activeElement !== x && x.value !== y.value) x.value = y.value;
}
function kids(el: Node, next: Node[]) {
  let i = 0;
  for (const n of next) { const cur = el.childNodes[i]; if (cur && same(cur, n)) morph(cur, n); else if (cur) { const later = [...el.childNodes].slice(i + 1, i + 12).find(k => (k as Live)._key !== undefined && same(k, n)); if (later) { el.insertBefore(later, cur); morph(later, n); } else el.replaceChild(n, cur); } else el.appendChild(n); i++; }
  while (el.childNodes.length > next.length) el.removeChild(el.lastChild!);
}
export function render(el: HTMLElement, ...content: Child[]) { const box = document.createElement(el.nodeName); append(box, content); kids(el, [...box.childNodes]); }

const P: Record<string, string> = {
  new: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M12 11v6M9 14h6"/>', open: '<path d="M3 6h6l2 2h10v11H3z"/><path d="M3 11h18"/>', save: '<path d="M4 4h13l3 3v13H4z"/><path d="M8 4v5h7V4M7 20v-7h10v7"/>', import: '<path d="M12 3v11M8 10l4 4 4-4M4 16v4h16v-4"/>', export: '<path d="M12 14V3M8 7l4-4 4 4M4 16v4h16v-4"/>',
  undo: '<path d="M9 5 4 10l5 5"/><path d="M4 10h10a5 5 0 0 1 0 10h-3"/>', redo: '<path d="m15 5 5 5-5 5"/><path d="M20 10H10a5 5 0 0 0 0 10h3"/>', settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2"/>', language: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>', theme: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
  select: '<path d="m5 3 14 8-6 2-3 6z"/>', polygon: '<path d="m5 8 8-4 7 7-4 9H7z"/><circle cx="5" cy="8" r="1.6" fill="currentColor"/><circle cx="13" cy="4" r="1.6" fill="currentColor"/><circle cx="20" cy="11" r="1.6" fill="currentColor"/><circle cx="16" cy="20" r="1.6" fill="currentColor"/><circle cx="7" cy="20" r="1.6" fill="currentColor"/>', rectangle: '<rect x="4" y="6" width="16" height="12"/>', circle: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>', line: '<path d="m4 19 6-9 5 4 5-9"/>', waypoint: '<path d="M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11z"/><path d="M12 7v6M9 10h6"/>', poi: '<path d="m12 3 2.6 5.6 6 .7-4.500 4.100 1.200 6L12 16.400l-5.300 3 1.200-6L3.400 9.300l6-.7z"/>', takeoff: '<circle cx="12" cy="12" r="9"/><path d="M9 8v8M15 8v8M9 12h6"/>', exclusion: '<circle cx="12" cy="12" r="9"/><path d="M5.700 5.700 18.300 18.300"/>', distance: '<path d="m3 16 13-13 5 5L8 21z"/><path d="m7 12 2 2M10 9l3 3M13 6l2 2"/>', area: '<path d="M4 4h16v16H4z"/><path d="M4 10l6-6M4 16 16 4M4 20 20 4M10 20 20 10M16 20l4-4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', copy: '<rect x="8" y="8" width="12" height="12"/><path d="M16 8V4H4v12h4"/>', chevron: '<path d="m8 10 4 4 4-4"/>', panel: '<rect x="3" y="5" width="18" height="14"/><path d="M15 5v14"/>', error: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16v1"/>', warning: '<path d="M12 4 2.500 20h19z"/><path d="M12 10v5M12 17v1"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v1"/>', ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>', battery: '<rect x="3" y="8" width="16" height="9"/><path d="M21 11v3"/>', fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', layers: '<path d="m12 4 9 5-9 5-9-5z"/><path d="m3 14 9 5 9-5"/>', reverse: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
  building: '<path d="M5 21V6l8-3v18M13 9l6 2v10M3 21h18"/><path d="M8 9h2M8 13h2M8 17h2M16 14h1M16 17h1"/>', terrain: '<path d="m2 19 6-10 4 6 3-4 7 8z"/>', profile: '<path d="M3 4v16h18"/><path d="m5 16 4-5 4 3 6-7"/>', view3d: '<path d="m12 3 8 4.500v9L12 21l-8-4.500v-9z"/><path d="m4 7.500 8 4.500 8-4.500M12 12v9"/>', up: '<path d="m8 14 4-4 4 4"/>',
  't-altline': '<path d="M5 3v18M14 3v18"/><path d="M9.500 3v18M19 3v18" stroke-dasharray="3 3"/>', 't-multiangle': '<circle cx="12" cy="6" r="2" fill="currentColor"/><path d="M12 8v12M12 8 5 19M12 8l7 11"/>', 't-altpitch': '<path d="M3 5h18"/><path d="M6 5v10M12 5l4 10M18 5v10"/>', 't-triple': '<path d="M3 5h18"/><path d="M5 5v10M11 5l3 10M17 5l5 9"/>', 't-asym': '<path d="M3 5h18"/><path d="M5 5v10M9 5v10M13 5v10M17 5l4 10"/>', 't-selective': '<path d="M4 3v18M20 3v18"/><path d="M9 9h6v6H9z"/><path d="M2 12h7M15 12h7" stroke-width="2.600"/>', 't-adaptive': '<path d="M5 3v18M12 3v18M19 3v18"/><path d="M3 9h9M12 16h9" stroke-width="2.600"/>', 't-corridor': '<path d="M4 20c0-9 14-7 14-17M8 21C8 13 21 13 21 4"/>',
  't-orbit': '<path d="M9 9h6v6H9z"/><circle cx="12" cy="12" r="9"/>', 't-levels': '<path d="M9 5h6v14H9z"/><ellipse cx="12" cy="8" rx="9" ry="2.500"/><ellipse cx="12" cy="16" rx="9" ry="2.500"/>', 't-perimeter': '<path d="M9 8h6v4h-3v4H9z"/><path d="M4 3h16v14h-4v4H4z"/>', 't-facade': '<path d="M14 3h6v18h-6z"/><path d="M4 6h6M4 12h6M4 18h6"/><path d="m8 4 2 2-2 2M8 16l2 2-2 2"/>', 't-roof': '<path d="M4 20V11l8-6 8 6v9z"/><path d="M8 2v3M12 1v2M16 2v3"/>', 't-structure': '<path d="M8 8h8v12H8z"/><path d="M3 13a9 4 0 0 0 18 0M6 4h12M9 2v4M15 2v4"/>',
  't-nadir': '<path d="M4 20V4h5v16h5V4h5v16"/>', 't-double': '<path d="M5 3v18M12 3v18M19 3v18M3 5h18M3 12h18M3 19h18"/>', 't-oblique': '<path d="M7 3v18M17 3v18"/><path d="m3 9 4 3-4 3M21 9l-4 3 4 3"/>', 't-sparse': '<path d="M5 3v18M10 3v18M14 3v18M19 3v18"/><path d="M2 12h20" stroke-width="2.600"/>', 't-manual': '<path d="m5 18 5-9 5 5 4-9"/><circle cx="5" cy="18" r="1.800" fill="currentColor"/><circle cx="10" cy="9" r="1.800" fill="currentColor"/><circle cx="15" cy="14" r="1.800" fill="currentColor"/><circle cx="19" cy="5" r="1.800" fill="currentColor"/>',
};
export function icon(name: string, size = 20): SVGSVGElement {
  const s = document.createElementNS(SVG, 'svg'); for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, String(v)); s.innerHTML = P[name] ?? ''; return s;
}
