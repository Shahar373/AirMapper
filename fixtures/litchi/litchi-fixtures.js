/* AirMapper field-test fixture generator. Classic script: runs from file:// and in Node.
 * It contains no location. The operator supplies the start point, bearing and height at the test site.
 * Geometry is local: f = metres forward along the bearing, r = metres to the right of it. */
(function (root) {
  'use strict';
  const ACTIONS = { stay: 0, photo: 1, recStart: 2, recStop: 3, rotate: 4, tilt: 5 };
  const BASE = ['latitude', 'longitude', 'altitude(m)', 'heading(deg)', 'curvesize(m)', 'rotationdir', 'gimbalmode', 'gimbalpitchangle'];
  const TAIL = ['altitudemode', 'speed(m/s)', 'poi_latitude', 'poi_longitude', 'poi_altitude(m)', 'poi_altitudemode', 'photo_timeinterval', 'photo_distinterval'];
  const HEADER = [...BASE, ...Array.from({ length: 15 }, (_, i) => [`actiontype${i + 1}`, `actionparam${i + 1}`]).flat(), ...TAIL];
  const DEFAULTS = { height: 30, length: 60, speed: 3, interval: 3, holdS: 1, settleMs: 2000, pitchA: -90, pitchB: -60, width: 40, spacing: 10, photoWaitMs: 8000 };

  const wp = (f, r, o = {}) => ({ f, r, pitch: null, curve: 0, actions: [], time: -1, dist: -1, ...o });
  const shot = (pitch, p) => [['tilt', pitch], ['stay', p.settleMs], ['photo', 0], ['stay', 1000]];
  const line = (n, step, fn) => Array.from({ length: n }, (_, i) => fn(i * step, i));

  /** One photo per waypoint, pitch changing during the whole leg. The interval exceeds the leg, so one photo per leg. */
  function legStart(p, n) {
    const L = p.speed * p.interval;
    return line(n + 1, L, (f, i) => wp(f, 0, { pitch: i % 2 ? p.pitchB : p.pitchA, curve: 1, speed: p.speed, dist: i < n ? L + 1 : -1 }));
  }
  /** Two waypoints per photo: a constant-pitch hold leg (photo at its start), then a slew leg without capture. */
  function holdSlew(p, n) {
    const L = p.speed * p.interval, hold = p.speed * p.holdS, out = [];
    for (let i = 0; i < n; i++) {
      const pitch = i % 2 ? p.pitchB : p.pitchA, c = Math.min(1, 0.4 * Math.min(hold, L - hold));
      out.push(wp(i * L, 0, { pitch, curve: c, speed: p.speed, dist: hold + 1 }), wp(i * L + hold, 0, { pitch, curve: c, speed: p.speed }));
    }
    return out;
  }
  /** Lawnmower lines; pitchFor(lineIndex) is constant on a line. */
  function grid(p, cross, pitchFor) {
    const out = [], n = Math.floor(p.width / p.spacing) + 1, step = p.speed * p.interval;
    for (let i = 0; i < n; i++) {
      const off = i * p.spacing, ends = i % 2 ? [p.width, 0] : [0, p.width], pitch = pitchFor(i);
      const at = a => cross ? [off, a] : [a, off];
      out.push(wp(...at(ends[0]), { pitch, curve: 2, speed: p.speed, dist: step, yaw: (cross ? 90 : 0) + (i % 2 ? 180 : 0) }));
      out.push(wp(...at(ends[1]), { pitch, curve: 2, speed: p.speed, yaw: (cross ? 90 : 0) + (i % 2 ? 180 : 0) }));
    }
    return out;
  }

  // T10 changes pitch every TWO lines: lines alternate direction, so changing it on every line would tie each
  // pitch to one camera heading and lose half of the viewing directions.
  // path: value to select for Path Mode in Litchi. It cannot be stored in the CSV.
  const TESTS = {
    T01: { path: 'Straight Lines', build: p => line(3, 10, f => wp(f, 0, { actions: [['stay', p.settleMs], ['photo', 0], ['stay', 1000]] })) },
    T02: { path: 'Straight Lines', build: p => [-90, -60, -45].map((a, i) => wp(i * 10, 0, { actions: shot(a, p) })) },
    T03: { path: 'Straight Lines', build: p => [0, 15].map(f => wp(f, 0, { actions: [-90, -65, -45].flatMap(a => shot(a, p)) })) },
    T04: { path: 'Curved Turns', build: p => [-90, -45, -90].map((a, i) => wp(i * p.length / 2, 0, { pitch: a, curve: 1, speed: p.speed })) },
    T05_time: { path: 'Curved Turns', build: p => [-90, -45, -90].map((a, i) => wp(i * p.length / 2, 0, { pitch: a, curve: 1, speed: p.speed, time: i < 2 ? p.interval : -1 })) },
    T05_distance: { path: 'Curved Turns', build: p => [-90, -45, -90].map((a, i) => wp(i * p.length / 2, 0, { pitch: a, curve: 1, speed: p.speed, dist: i < 2 ? p.speed * p.interval : -1 })) },
    T06_leg_start: { path: 'Curved Turns', build: p => legStart(p, 8) },
    T06_hold_slew: { path: 'Curved Turns', build: p => holdSlew(p, 8) },
    T07: { path: 'Straight Lines', build: p => [0, 5].map(f => wp(f, 0, { actions: [['tilt', -90], ['stay', 3000], ['photo', 0], ['stay', p.photoWaitMs], ['photo', 0], ['stay', p.photoWaitMs], ['photo', 0], ['stay', p.photoWaitMs]] })) },
    T08_continuous: { path: 'Curved Turns', build: p => [wp(0, 0, { pitch: p.pitchB, curve: 1, speed: p.speed, dist: p.speed * p.interval }), wp(p.speed * p.interval * 8, 0, { pitch: p.pitchB, curve: 1, speed: p.speed })] },
    T08_stop: { path: 'Straight Lines', build: p => line(8, p.speed * p.interval, f => wp(f, 0, { speed: p.speed, actions: shot(p.pitchB, p) })) },
    T09_hover: { path: 'Straight Lines', build: () => [0, 2].map(f => wp(f, 0, { actions: Array.from({ length: 5 }, () => ['stay', 30000]) })) },
    T09_cruise: { path: 'Straight Lines', build: p => line(10, 0, (_, i) => wp(i % 2 ? p.length : 0, 0, { speed: p.speed })) },
    T10_nadir_grid: { path: 'Curved Turns', build: p => grid(p, false, () => -90) },
    T10_oblique_double_grid: { path: 'Curved Turns', build: p => { const pairs = i => Math.floor(i / 2) % 2 ? p.pitchB : -75; return [...grid(p, false, pairs), ...grid(p, true, pairs)]; } },
  };

  function toLatLon(site, f, r) {
    const b = site.bearing * Math.PI / 180, e = f * Math.sin(b) + r * Math.cos(b), n = f * Math.cos(b) - r * Math.sin(b);
    const phi = site.lat * Math.PI / 180, a = 6378137, e2 = 0.00669437999014, w = Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
    const mLat = a * (1 - e2) / w ** 3 * Math.PI / 180, mLon = a / w * Math.cos(phi) * Math.PI / 180;
    return [(site.lat + n / mLat).toFixed(8), (site.lon + e / mLon).toFixed(8)];
  }
  /** site = {lat, lon, bearing} from the operator, or null for a template that Litchi cannot import. */
  function generate(id, site, params = {}) {
    const p = { ...DEFAULTS, ...params };
    if (site && ![site.lat, site.lon, site.bearing].every(Number.isFinite)) throw new Error('Start latitude, longitude and bearing are required');
    const pts = TESTS[id].build(p);
    const rows = pts.map(q => {
      const [lat, lon] = site ? toLatLon(site, q.f, q.r) : [`{{LAT f=${q.f} r=${q.r}}}`, `{{LON f=${q.f} r=${q.r}}}`];
      const heading = site ? +((site.bearing + (q.yaw || 0)) % 360).toFixed(1) : `{{BEARING+${q.yaw || 0}}}`;
      const acts = Array.from({ length: 15 }, (_, i) => q.actions[i] ? [ACTIONS[q.actions[i][0]], q.actions[i][1]] : [-1, 0]).flat();
      return [lat, lon, p.height, heading, +q.curve.toFixed(2), 0, q.pitch === null ? 0 : 2, q.pitch === null ? 0 : q.pitch, ...acts,
        0, q.speed || 0, 0, 0, 0, 0, +q.time, +q.dist].join(',');
    });
    return [HEADER.join(','), ...rows].join('\r\n') + '\r\n';
  }

  /** Structural checks against docs/research/LITCHI_CSV_SPEC.md. Returns a list of problems. */
  function validate(csv, { pathMode, maxHeight = 50 } = {}) {
    const rows = csv.trim().split(/\r?\n/).map(l => l.split(',')), head = rows.shift(), out = [], col = n => head.indexOf(n);
    if (head.join() !== HEADER.join()) out.push('header differs from the 46-column metric schema');
    if (rows.length < 2) out.push('fewer than 2 waypoints');
    let prev = null;
    rows.forEach((r, i) => {
      const bad = m => out.push(`row ${i + 1}: ${m}`), v = n => Number(r[col(n)]);
      if (r.length !== head.length) return bad(`${r.length} columns`);
      if (r.some(x => x === '' || !Number.isFinite(Number(x)))) return bad('non-numeric cell');
      if (Math.abs(v('latitude')) > 90 || Math.abs(v('longitude')) > 180) bad('coordinate range');
      if (v('altitude(m)') > maxHeight) bad(`height above ${maxHeight} m`);
      if (v('heading(deg)') < 0 || v('heading(deg)') > 360) bad('heading range');
      if (v('gimbalpitchangle') < -90 || v('gimbalpitchangle') > 0) bad('gimbal pitch outside -90..0');
      if (v('speed(m/s)') < 0 || v('speed(m/s)') > 15) bad('speed range');
      if (v('photo_timeinterval') > 0 && v('photo_distinterval') > 0) bad('both photo intervals active');
      let any = false;
      for (let k = 1; k <= 15; k++) { const t = v(`actiontype${k}`), a = v(`actionparam${k}`); if (t < -1 || t > 5) bad(`action code ${t}`); any = any || t >= 0; if (t === 0 && a > 32000) bad('stay above 32 s'); if (t === 5 && (a < -90 || a > 0)) bad('tilt range'); }
      if (any && pathMode === 'Curved Turns') bad('waypoint actions are ignored in Curved Turns');
      if (prev) {
        const d = Math.hypot((v('latitude') - prev[0]) * 111000, (v('longitude') - prev[1]) * 111320 * Math.cos(prev[0] * Math.PI / 180));
        if (d < 0.6 || d > 1999) bad(`leg length ${d.toFixed(2)} m`);
      }
      prev = [v('latitude'), v('longitude')];
    });
    return out;
  }
  root.LitchiFixtures = { TESTS, DEFAULTS, HEADER, generate, validate };
})(typeof globalThis !== 'undefined' ? globalThis : window);
