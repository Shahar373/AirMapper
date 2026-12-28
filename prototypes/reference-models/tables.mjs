import * as C from './camera.mjs'; import * as E from './energy.mjs'; import * as K from './capture.mjs'; import { compare, BASE } from './strategies.mjs';
const f = (x, n = 2) => x.toFixed(n);
console.log('Camera', Object.fromEntries(['focalMm', 'fPx'].map(k => [k, f(C.MA2_12MP[k], 3)])), ['hfov', 'vfov', 'dfov'].map(k => `${k} ${f(C.deg(C.MA2_12MP[k]))}`).join(' '));
for (const h of [30, 40, 50, 80, 120]) { const g = C.nadirGsd(C.MA2_12MP, h), s = C.nadirSpacing(C.MA2_12MP, h, .8, .7);
  console.log(`h=${h} GSD=${f(g * 100)}cm foot=${f(4000 * g, 1)}x${f(3000 * g, 1)} spacing80/70=${f(s.alongTrack)}/${f(s.betweenLines)} v@2s=${f(s.alongTrack / 2)} v@3s=${f(s.alongTrack / 3)} v@5s=${f(s.alongTrack / 5)}`); }
for (const p of [-90, -75, -60, -50, -45]) { const o = C.obliqueGsd(C.MA2_12MP, 50, p); console.log(`pitch ${p}: centre GSD cross ${f(o.cross * 100)} along ${f(o.along * 100)} cm`, JSON.stringify(C.footprint(C.MA2_12MP, [0, 0, 50], 0, p).map(q => q && q.map(v => +f(v, 1))))); }
console.log('Energy prior', { hover: f(E.P_HOVER), v0: f(E.V0), induced: f(E.PRIOR.inducedW), profile: f(E.PRIOR.profileW), parasite: f(E.PRIOR.parasite, 5), range: f(E.PRIOR.rangeM, 0) });
console.log('P(v)', [0, 2, 3, 5, 8, 10, 12, 15].map(v => `${v}:${f(E.PRIOR.power(v), 1)}`).join(' '), 'budget Wh', f(E.budgetWh()), 'hover-min at budget', f(E.budgetWh() / E.P_HOVER * 60, 1));
for (const r of [15, 20, 30]) console.log(`slew ${r} deg/s: readout 27ms ${f(C.rotationShiftPx(C.MA2_12MP, r, .027), 1)} px; 1/1000 s ${f(C.rotationShiftPx(C.MA2_12MP, r, .001))} px`);
for (const [d, T, L] of [[30, 3, .5], [45, 3, .5], [45, 3, 1], [45, 3, 1.5], [30, 2, .5], [45, 2, 1], [45, 5, 1.5]]) { const s = K.holdSlewSchedule({ deltaDeg: d, period: T, triggerLatencyMax: L, exposureS: .001, readoutS: .027 }); console.log(`delta ${d} period ${T} latency<=${L}: hold ${f(s.holdS)} slew ${f(s.slewS)} rate ${f(s.rate, 1)} feasible ${s.feasible}`); }
console.log('BASE', JSON.stringify(BASE));
for (const o of [{}, { interval: 2 }, { h: 40 }, { a: 200, b: 150, front: .75 }]) { console.log('\n', JSON.stringify(o)); console.table(compare(o).map(r => ({ ...r, dist: Math.round(r.dist), min: +f(r.min, 1), wh: +f(r.wh, 1), whHigh: +f(r.whHigh, 1) }))); }
