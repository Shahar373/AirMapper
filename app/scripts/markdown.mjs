// Turns the Hebrew Markdown guides into pages that open with a double click and print well. Only the Markdown that those guides use.
const esc = s => s.replace(/&(?!nbsp;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = s => esc(s).replace(/`([^`]+)`/g, '<code dir="ltr">$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>').replace(/((?<![A-Za-z0-9&])\d*[A-Za-z][A-Za-z0-9]*(?:[ .-][A-Za-z0-9]+)*)(?![^<]*>)(?![^<]*<\/(?:code|a)>)/g, m => /^nbsp$/.test(m) ? m : `<bdi>${m}</bdi>`);
const row = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
export function page(md, css) {
  const L = md.split('\n'), out = []; let title = '';
  for (let i = 0; i < L.length; i++) {
    const l = L[i]; let m; if (!l.trim()) continue;
    if ((m = l.match(/^(#{1,3}) (.*)/))) { if (m[1].length === 1) title = m[2]; out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); }
    else if (/^---+$/.test(l)) out.push('<hr>');
    else if (l.startsWith('> ')) out.push(`<div class="note">${inline(l.slice(2))}</div>`);
    else if (l.startsWith('|')) { const t = []; while (L[i]?.startsWith('|')) t.push(row(L[i++])); i--; const [head, , ...body] = t, cells = (r, k) => `<tr>${r.map(c => `<${k}>${inline(c)}</${k}>`).join('')}</tr>`; out.push(`<table>${head.some(c => c) ? cells(head, 'th') : ''}${body.map(r => cells(r, 'td')).join('')}</table>`); }
    else if (/^(- |\d+\. )/.test(l)) { const n = /^\d/.test(l), t = []; while (/^(- |\d+\. )/.test(L[i] ?? '')) { const x = L[i++].replace(/^(- |\d+\. )/, ''); t.push(x.startsWith('[ ] ') ? `<li class="box">☐ ${inline(x.slice(4))}</li>` : `<li>${inline(x)}</li>`); } i--; out.push(`<${n ? 'ol' : 'ul'}>${t.join('')}</${n ? 'ol' : 'ul'}>`); }
    else out.push(`<p>${inline(l)}</p>`);
  }
  return `<!DOCTYPE html>\n<html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AirMapper: ${title}</title><link rel="icon" href="assets/icon.svg">\n<style>${css}li.box{list-style:none;margin-inline-start:-20px}td{min-width:40px;height:1.6em}@media print{body{max-width:none;padding:0;font-size:12px}h2{break-after:avoid}table,tr{break-inside:avoid}}</style></head><body>\n${out.join('\n')}\n</body></html>\n`;
}
