// Weather station site: shared code for every page (language, units, formatting, sun and moon, sky picture, instruments).
// Licensed under the GNU GPL v3 or later.
(function () {
  // station settings, language files and the scene all come from /station.js (built by the Worker from station.config.js)
  const S = Object.assign({ lat: 0, lon: 0, timezone: 'UTC', languages: ['en'], units: {}, hide: [], every: 1, stale: 600, forecast: 'none', scene: 'default' }, window.STATION || {});
  const TZ = S.timezone, LAT = S.lat, LON = S.lon;
  const LANGS = window.WX_LANGS || {};
  const SCENES = window.WX_SCENES || {};
  const hidden = (k) => (S.hide || []).includes(k);

  // ---------- language ----------
  const codes = S.languages.filter((l) => LANGS[l]);
  if (!codes.length) codes.push(Object.keys(LANGS)[0] || 'en');
  function pickLang() {
    try { const s = localStorage.getItem('lang'); if (codes.includes(s)) return s; } catch (e) {}
    for (const l of (navigator.languages || [navigator.language || ''])) {
      const b = String(l).slice(0, 2).toLowerCase();
      if (codes.includes(b)) return b;
    }
    return codes[0];
  }
  const lang = pickLang();
  const STR = LANGS[lang] || {}, FALLBACK = LANGS[codes[0]] || {};
  const loc = STR.locale || lang;
  document.documentElement.lang = lang;
  // a station text: { el: '...', en: '...' } or a plain string
  const pick = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? (o[lang] !== undefined ? o[lang] : o[codes[0]] !== undefined ? o[codes[0]] : Object.values(o)[0]) : o);
  function t(key, vars) {
    let s = STR[key] !== undefined ? STR[key] : FALLBACK[key];
    if (s === undefined) return key;
    if (vars && typeof s === 'string') s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
    return s;
  }
  // the station's own name and place
  const STATION_TEXT = { brand: pick(S.name) || '', place: pick(S.place) || '' };

  // ---------- formatting ----------
  const nf = {};
  function n(v, d) {
    if (v === null || v === undefined || !Number.isFinite(+v)) return '—';
    const k = d || 0;
    nf[k] = nf[k] || new Intl.NumberFormat(loc, { minimumFractionDigits: k, maximumFractionDigits: k, useGrouping: false });
    return nf[k].format(+v).replace('-', '−');
  }
  const tf = new Intl.DateTimeFormat(loc, { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const df = new Intl.DateTimeFormat(loc, { timeZone: TZ, day: 'numeric', month: 'short' });
  const dyf = new Intl.DateTimeFormat(loc, { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' });
  const myf = new Intl.DateTimeFormat(loc, { timeZone: 'UTC', month: 'long', year: 'numeric' });
  const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  const time = (ts) => (ts ? tf.format(new Date(ts * 1000)) : '—');
  const date = (ts) => (ts ? df.format(new Date(ts * 1000)).replace('.', '') : '—');
  const dateY = (ts) => (ts ? dyf.format(new Date(ts * 1000)).replace('.', '') : '—');
  const dayOf = (ts) => dayKey.format(new Date(ts * 1000));
  // "14:12" if today, otherwise "8 Dec, 14:12"
  function when(ts) {
    if (!ts) return '—';
    return dayOf(ts) === dayOf(Date.now() / 1000) ? time(ts) : `${date(ts)}, ${time(ts)}`;
  }
  function dayLabel(day) { const [y, m, d] = day.split('-').map(Number); return dyf.format(new Date(Date.UTC(y, m - 1, d, 12))).replace('.', ''); }
  function monthLabel(ym) { const [y, m] = ym.split('-').map(Number); const s = myf.format(new Date(Date.UTC(y, m - 1, 15))); return s.charAt(0).toUpperCase() + s.slice(1); }


  // ---------- units (data arrive in metric; the site shows what station.config.js asks for) ----------
  const UN = Object.assign({ temp: 'C', wind: 'kmh', press: 'hPa', rain: 'mm', light: 'klx' }, S.units || {});
  const id = (v) => v;
  const UNIT = {
    temp: UN.temp === 'F' ? { f: (v) => v * 1.8 + 32, u: '°F', d: 1 } : { f: id, u: '°C', d: 1 },
    wind: ({ ms: { f: (v) => v / 3.6, u: 'm/s', d: 1 }, mph: { f: (v) => v / 1.609344, u: 'mph', d: 0 }, kn: { f: (v) => v / 1.852, u: 'kn', d: 0 } })[UN.wind] || { f: id, u: 'km/h', d: 0 },
    press: ({ inHg: { f: (v) => v / 33.8639, u: 'inHg', d: 2 }, mmHg: { f: (v) => v * 0.750062, u: 'mmHg', d: 0 } })[UN.press] || { f: id, u: 'hPa', d: 0 },
    rain: UN.rain === 'in' ? { f: (v) => v / 25.4, u: 'in', d: 2 } : { f: id, u: 'mm', d: 1 },
    rate: UN.rain === 'in' ? { f: (v) => v / 25.4, u: 'in/h', d: 2 } : { f: id, u: 'mm/h', d: 1 },
    light: UN.light === 'wm2' ? { f: (v) => v / 0.1267, u: 'W/m²', d: 0 } : { f: id, u: 'klx', d: 1 },
    rh: { f: id, u: '%', d: 0 }, uv: { f: id, u: '', d: 0 },
  };
  // a pressure change (no offset; one more decimal than readings)
  UNIT.pdelta = { f: UNIT.press.f, u: UNIT.press.u, d: UNIT.press.d + 1 };
  const conv = (k, v) => (v === null || v === undefined || !Number.isFinite(+v) ? null : UNIT[k].f(+v));
  const fmt = (k, v, d) => n(conv(k, v), d === undefined ? UNIT[k].d : d);
  const fmtU = (k, v, d) => `${fmt(k, v, d)} ${UNIT[k].u}`.trim();
  const unit = (k) => UNIT[k].u;

  // ---------- sun and moon ----------
  const rad = Math.PI / 180;
  const QS = new URLSearchParams(location.search);
  const partsF = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  // minutes the station's time zone is ahead of UTC at a given instant
  function offMin(ms) {
    const p = Object.fromEntries(partsF.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(ms / 6e4) * 6e4) / 6e4);
  }
  // start of the local calendar day that contains ms
  function midnight(ms) {
    const [y, m, d] = dayOf(ms / 1000).split('-').map(Number);
    const u = Date.UTC(y, m - 1, d);
    return u - offMin(u) * 6e4;
  }
  // Solar position from NOAA's published equations (public domain): elevation and azimuth (degrees from north, clockwise)
  function sunPos(ms) {
    const dt = new Date(ms), y0 = Date.UTC(dt.getUTCFullYear(), 0, 1);
    const doy = Math.floor((ms - y0) / 864e5) + 1, hr = (((ms % 864e5) + 864e5) % 864e5) / 36e5;
    const g = 2 * Math.PI / 365 * (doy - 1 + (hr - 12) / 24);
    const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    const ha = ((hr * 60 + eq + 4 * LON) / 4 - 180) * rad, la = LAT * rad;
    const cz = Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha);
    const el = 90 - Math.acos(Math.max(-1, Math.min(1, cz))) / rad;
    const az = (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) / rad + 180 + 360) % 360;
    return { el, az };
  }
  // sunrise, sunset and noon of the local day containing ms (to the minute)
  function sunDay(ms) {
    const d0 = midnight(ms);
    let rise = null, set = null, noon = d0, best = -99, prev = sunPos(d0).el;
    for (let i = 1; i <= 1440; i++) {
      const tt = d0 + i * 6e4, e = sunPos(tt).el;
      if (e > best) { best = e; noon = tt; }
      if (prev < -0.833 && e >= -0.833 && rise === null) rise = tt;
      if (prev >= -0.833 && e < -0.833 && set === null) set = tt;
      prev = e;
    }
    return { rise, set, noon };
  }
  // Moon position, phase and illumination, adapted from SunCalc (https://github.com/mourner/suncalc),
  // which uses formulas from Jean Meeus, "Astronomical Algorithms". Accurate to a few minutes.
  // SunCalc licence:
  //   Copyright (c) 2014, Vladimir Agafonkin. All rights reserved.
  //   Redistribution and use in source and binary forms, with or without modification, are permitted provided
  //   that the following conditions are met:
  //   1. Redistributions of source code must retain the above copyright notice, this list of conditions and
  //      the following disclaimer.
  //   2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and
  //      the following disclaimer in the documentation and/or other materials provided with the distribution.
  //   THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED
  //   WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A
  //   PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY
  //   DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
  //   PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION)
  //   HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING
  //   NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
  //   POSSIBILITY OF SUCH DAMAGE.
  const J2000 = (ms) => ms / 864e5 - 0.5 + 2440588 - 2451545;
  const obl = rad * 23.4397;
  const raOf = (l, b) => Math.atan2(Math.sin(l) * Math.cos(obl) - Math.tan(b) * Math.sin(obl), Math.cos(l));
  const decOf = (l, b) => Math.asin(Math.sin(b) * Math.cos(obl) + Math.cos(b) * Math.sin(obl) * Math.sin(l));
  function moonC(d) {
    const L = rad * (218.316 + 13.176396 * d), Mm = rad * (134.963 + 13.064993 * d), F = rad * (93.272 + 13.229350 * d);
    const l = L + rad * 6.289 * Math.sin(Mm), b = rad * 5.128 * Math.sin(F);
    return { ra: raOf(l, b), dec: decOf(l, b), dist: 385001 - 20905 * Math.cos(Mm) };
  }
  function moonPos(ms) {
    const d = J2000(ms), c = moonC(d), la = LAT * rad;
    const H = rad * (280.16 + 360.9856235 * d) + rad * LON - c.ra;
    const alt = Math.asin(Math.sin(la) * Math.sin(c.dec) + Math.cos(la) * Math.cos(c.dec) * Math.cos(H));
    const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(la) - Math.tan(c.dec) * Math.cos(la));
    return { el: alt / rad, az: (az / rad + 180 + 360) % 360 };
  }
  function moonIllum(ms) {
    const d = J2000(ms), mc = moonC(d), sdist = 149598000;
    const Ms = rad * (357.5291 + 0.98560028 * d);
    const Ls = Ms + rad * (1.9148 * Math.sin(Ms) + 0.02 * Math.sin(2 * Ms) + 0.0003 * Math.sin(3 * Ms)) + rad * 102.9372 + Math.PI;
    const sc = { ra: raOf(Ls, 0), dec: decOf(Ls, 0) };
    const phi = Math.acos(Math.sin(sc.dec) * Math.sin(mc.dec) + Math.cos(sc.dec) * Math.cos(mc.dec) * Math.cos(sc.ra - mc.ra));
    const inc = Math.atan2(sdist * Math.sin(phi), mc.dist - sdist * Math.cos(phi));
    const ang = Math.atan2(Math.cos(sc.dec) * Math.sin(sc.ra - mc.ra), Math.sin(sc.dec) * Math.cos(mc.dec) - Math.cos(sc.dec) * Math.sin(mc.dec) * Math.cos(sc.ra - mc.ra));
    return { frac: (1 + Math.cos(inc)) / 2, phase: 0.5 + 0.5 * inc * (ang < 0 ? -1 : 1) / Math.PI };
  }
  // the instant the picture shows: now, or a preview with ?at=HH:MM (&date=YYYY-MM-DD) or ?sky=dawn|day|dusk|night
  function shownMs() {
    const at = QS.get('at'), dt = QS.get('date'), sk = QS.get('sky');
    let base = Date.now();
    if (dt && /^\d{4}-\d{2}-\d{2}$/.test(dt)) { const [y, m, d] = dt.split('-').map(Number); const u = Date.UTC(y, m - 1, d, 12); base = u - offMin(u) * 6e4; }
    if (at && /^\d{1,2}:\d{2}$/.test(at)) { const [h, mi] = at.split(':').map(Number); return midnight(base) + (h * 60 + mi) * 6e4; }
    if (sk) { const s = sunDay(base); const m = 6e4; const v = { dawn: s.rise + 20 * m, day: s.noon + 90 * m, dusk: s.set - 25 * m, night: s.set + 180 * m }[sk]; if (v) return v; }
    return base;
  }
  function skyState(ms) {
    const s = sunDay(ms), sp = sunPos(ms), e = sp.el, min = 6e4;
    const phase = e < -6 ? 'night' : e < 8 ? (ms < s.noon ? 'dawn' : 'dusk') : 'day';
    let note;
    if (s.rise && ms < s.rise) note = t('sunrise', { t: time(s.rise / 1000) });
    else if (s.set && ms < s.set) { const m = Math.round((s.set - ms) / min); note = m <= 120 ? t('sunset_in', { t: time(s.set / 1000), m }) : t('sunset', { t: time(s.set / 1000) }); }
    else { const tm = sunDay(ms + 864e5); note = t('sunrise_tom', { t: time(tm.rise / 1000) }); }
    // moon: current pass, today's rise and set, next full moon
    const mp = moonPos(ms), mi = moonIllum(ms), H0 = 0.133;
    let pRise = null, pSet = null;
    for (let tt = ms, prev = mp.el; tt > ms - 26 * 36e5; tt -= 3e5) { const e2 = moonPos(tt - 3e5).el; if (e2 < H0 && prev >= H0) { pRise = tt; break; } prev = e2; }
    for (let tt = ms, prev = mp.el; tt < ms + 26 * 36e5; tt += 3e5) { const e2 = moonPos(tt + 3e5).el; if (prev >= H0 && e2 < H0) { pSet = tt; break; } prev = e2; }
    const d0 = midnight(ms);
    let dRise = null, dSet = null;
    for (let tt = d0, prev = moonPos(d0).el; tt < d0 + 864e5; tt += 3e5) { const e2 = moonPos(tt + 3e5).el; if (prev < H0 && e2 >= H0 && dRise === null) dRise = tt + 3e5; if (prev >= H0 && e2 < H0 && dSet === null) dSet = tt + 3e5; prev = e2; }
    let full = null;
    for (let tt = ms, prev = mi.phase; tt < ms + 31 * 864e5; tt += 36e5) {
      const ph = moonIllum(tt + 36e5).phase;
      if (prev < 0.5 && ph >= 0.5) { let a2 = tt, b2 = tt + 36e5; for (let i = 0; i < 12; i++) { const mid = (a2 + b2) / 2; if (moonIllum(mid).phase < 0.5) a2 = mid; else b2 = mid; } full = b2; break; }
      prev = ph;
    }
    const ph = mi.phase;
    const idx = ph < 0.03 || ph > 0.97 ? 0 : ph < 0.22 ? 1 : ph < 0.28 ? 2 : ph < 0.47 ? 3 : ph < 0.53 ? 4 : ph < 0.72 ? 5 : ph < 0.78 ? 6 : 7;
    const name = (t('phases') || [])[idx] || '';
    const moonNote = [
      t('moon_line', { n: name, p: Math.round(mi.frac * 100) }),
      t('moon_rs', { r: dRise ? time(dRise / 1000) : '—', s: dSet ? time(dSet / 1000) : '—' }),
      mi.frac > 0.985 ? t('full_today') : t('full_next', { d: full ? `${date(full / 1000)}, ${time(full / 1000)}` : '—' }),
    ].join('\n');
    // the two cards: what's happening now, rise and set, and what comes next
    const best = sunPos(s.noon).el, dayMin = s.rise && s.set ? Math.round((s.set - s.rise) / min) : 0;
    const dur = (m) => (m < 60 ? t('mins', { m }) : t('hmin', { h: Math.floor(m / 60), m: m % 60 }));
    let sunNext;
    if (s.rise && ms < s.rise) sunNext = t('rise_in', { v: dur(Math.round((s.rise - ms) / min)) });
    else if (s.set && ms < s.set) { const left = Math.round((s.set - ms) / min); sunNext = left <= 120 ? t('set_in', { m: left }) : t('highest', { t: time(s.noon / 1000), d: Math.round(best) }); }
    else sunNext = t('rise_tom', { t: time(sunDay(ms + 864e5).rise / 1000) });
    const ev = [[t('ev_rise'), dRise], [t('ev_set'), dSet]].sort((a2, b2) => (a2[1] ?? 9e15) - (b2[1] ?? 9e15));
    const cards = {
      sun: { state: t('daylen', { h: Math.floor(dayMin / 60), m: dayMin % 60 }), rise: s.rise ? time(s.rise / 1000) : '—', set: s.set ? time(s.set / 1000) : '—', next: sunNext },
      moon: { state: name, pct: Math.round(mi.frac * 100), phase: ph, frac: mi.frac,
        ev: ev.map(([lbl, tt]) => ({ lbl, t: tt ? time(tt / 1000) : '—' })),
        next: mi.frac > 0.985 ? t('full_today') : t('next_full', { d: full ? `${date(full / 1000)}, ${time(full / 1000)}` : '—' }),
        nextShort: mi.frac > 0.985 ? t('full_today') : t('full_next', { d: full ? date(full / 1000) : '—' }) },
    };
    return {
      ms, phase, el: e, az: sp.az, noon: s.noon, note, moonNote, cards,
      riseAz: s.rise ? sunPos(s.rise).az : 120, setAz: s.set ? sunPos(s.set).az : 240,
      moon: { el: mp.el, az: mp.az, frac: mi.frac, phase: ph, riseAz: pRise ? moonPos(pRise).az : 90, setAz: pSet ? moonPos(pSet).az : 270 },
    };
  }

  // ---------- sky picture ----------
  // The picture is a 1440 x 420 drawing: sky above, the station's view (a scene from public/scenes/) below.
  // These are the shared colours by time of day; a scene adds its own (see docs/SCENES.md).
  const PAL = {
    night: { s: ['#08111F', '#13233D', '#1E3352', '#2A4466'], sun: '#ECE7D8', far: '#1D2B42', hill: '#0A1322', land: '#0B1526', city: '#0E1828', sea: '#14243B', seaFar: '#1A2C46', seaNear: '#0F1D31' },
    dawn: { s: ['#3F5A8C', '#6A78A6', '#D9A3A6', '#F3C9A8'], sun: '#FFE0B0', far: '#B9A9B8', hill: '#3A4560', land: '#30394F', city: '#3A4560', sea: '#4D6688', seaFar: '#8C93AE', seaNear: '#4D6688' },
    dusk: { s: ['#344F7C', '#5B6C98', '#D29788', '#F2BE8E'], sun: '#FFD59A', far: '#B48C96', hill: '#2F3A54', land: '#29324A', city: '#2F3A54', sea: '#46607F', seaFar: '#9C8C9E', seaNear: '#46607F' },
    day: { s: ['#1F5C9E', '#3B7FC2', '#8DBCE4', '#C9E2F5'], sun: '#FFF3C4', far: '#A9C3DC', hill: '#4E6A7A', land: '#56705E', city: '#6E8191', sea: '#2E6E9F', seaFar: '#6E9DC4', seaNear: '#2E6E9F' },
  };
  // how much bad weather greys each colour (0 none, 1 fully grey)
  const HAZE = { far: 0.5, hill: 0.3, land: 0.25, city: 0.3, sea: 0.6, seaFar: 0.6, seaNear: 0.6 };
  const SC = Object.assign({ id: 'default', facing: 180, horizon: 318, culminationX: null, colors: {}, haze: {}, water: null, draw: () => '' },
    SCENES[QS.get('scene')] || SCENES[S.scene] || SCENES.default || {});
  for (const ph of Object.keys(PAL)) Object.assign(PAL[ph], (SC.colors || {})[ph] || {});
  function mixPal(a, b, f) { const o = {}; for (const k of Object.keys(a)) o[k] = Array.isArray(a[k]) ? a[k].map((c, i) => mix(c, b[k][i], f)) : mix(a[k], b[k] || a[k], f); return o; }
  function palette(st) {
    const e = st.el, tw = st.ms < st.noon ? PAL.dawn : PAL.dusk;
    return e >= 10 ? PAL.day : e >= 0 ? mixPal(tw, PAL.day, e / 10) : e >= -8 ? mixPal(PAL.night, tw, (e + 8) / 8) : PAL.night;
  }
  // how much each condition greys the sky, and which layers it draws
  const WEATHER = {
    sunny: { g: 0 }, 'clear-night': { g: 0 }, windy: { g: 0.05, clouds: 3, stretch: true }, exceptional: { g: 0.4, clouds: 6 },
    partlycloudy: { g: 0.1, clouds: 3 }, 'windy-variant': { g: 0.3, clouds: 6, stretch: true },
    cloudy: { g: 0.5, clouds: 9, hideSun: true }, fog: { g: 0.55, fog: true, hideSun: true },
    rainy: { g: 0.6, clouds: 9, rain: 70, hideSun: true }, pouring: { g: 0.7, clouds: 9, rain: 150, hideSun: true },
    lightning: { g: 0.75, clouds: 9, bolt: true, hideSun: true }, 'lightning-rainy': { g: 0.75, clouds: 9, rain: 110, bolt: true, hideSun: true },
    hail: { g: 0.65, clouds: 9, rain: 60, snow: 40, hideSun: true }, snowy: { g: 0.5, clouds: 9, snow: 90, hideSun: true },
    'snowy-rainy': { g: 0.6, clouds: 9, rain: 50, snow: 50, hideSun: true },
  };
  const CLOUDS = [[900, 115, 0.9], [1180, 170, 1.1], [1330, 60, 1], [820, 210, 1.2], [160, 70, 1.3], [600, 160, 1.4], [1000, 110, 1.5], [1320, 80, 1.2], [260, 210, 1.1], [900, 220, 1.3]];
  function mix(a, b, f) {
    const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
    const A = h(a), B = h(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * f).toString(16).padStart(2, '0')).join('');
  }
  function rng(seed) { let x = seed; return () => (x = (x * 16807) % 2147483647) / 2147483647; }
  const STARS = [[210, 60, 1.4], [420, 120, 1], [610, 48, 1.6], [760, 150, 1], [880, 80, 1.2], [1230, 54, 1.5], [1330, 140, 1], [1080, 200, 1], [330, 200, 1.2], [520, 230, 0.9], [150, 150, 1]];
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const FONT = 'Fira Sans, sans-serif';

  // Builds the picture. st = sky state, w = { cond, wind (km/h), wdir (degrees the wind comes from), rr (rain mm/h), temp (°C) },
  // view = the part of the 1440-wide drawing that is on screen
  function sceneSVG(st, w, view) {
    const P0 = palette(st), night = st.el < -6;
    const W = Object.assign({}, WEATHER[w.cond] || { g: 0 });
    const rr = Math.max(0, w.rr || 0), temp = w.temp, wind = Math.max(0, w.wind || 0);
    const freezing = temp !== null && temp !== undefined && temp <= 1;
    // measured rain overrides the forecast condition: if the gauge says it's raining, show it
    if (rr > 0) {
      W.g = Math.max(W.g, rr > 8 ? 0.7 : 0.6); W.clouds = 9; W.hideSun = true;
      if (freezing) { W.snow = W.snow || 90; W.rain = 0; } else W.rain = Math.min(220, 40 + rr * 25);
    }
    if (W.snow && freezing && !W.rain) W.rain = 0;
    const snowGround = !!W.snow && (temp === null || temp === undefined || temp <= 3);
    const grey = night ? '#2A3340' : W.snow ? '#A9B1BC' : '#8C96A3';
    const p = Object.assign({}, P0, { s: P0.s.map((c) => mix(c, grey, W.g)) });
    for (const k of Object.keys(P0)) if (k !== 's' && k !== 'sun') p[k] = mix(P0[k], grey, W.g * ((SC.haze || {})[k] ?? HAZE[k] ?? 0.4));

    // wind: clouds and rain move the way the wind blows, as seen by someone facing the scene's direction
    const toward = ((w.wdir || 0) + 180) * rad, right = ((SC.facing || 180) + 90) * rad;
    let hx = Math.cos(toward - right);
    if (Math.abs(hx) < 0.25) hx = hx < 0 ? -0.25 : 0.25; // head and tail winds still drift a little
    const drift = (4 + wind * 0.8) * Math.sign(hx);       // cloud speed, drawing units per second
    const cloudSecs = Math.max(18, 1440 / Math.abs(drift)).toFixed(0);
    const slant = Math.max(-0.6, Math.min(0.6, hx * wind / 40)); // rain angle

    // Sun and moon paths, stretched so rising and setting happen at the edges of what's on screen.
    // On a computer the highest point stands at the scene's culminationX; on a phone they make a narrow arch.
    const horizon = SC.horizon || 318;
    const L = view.vx0 + (view.phone ? 24 : 60), R = view.vx1 - (view.phone ? 24 : 60);
    const S0 = view.phone || SC.culminationX == null ? (L + R) / 2 : Math.min(R - 60, Math.max(L + 60, SC.culminationX));
    const north = LAT >= 0, C = north ? 180 : 0, hs = north ? 1 : -1;
    const eastLeft = SC.sunFrom ? SC.sunFrom === 'left' : north ? Math.cos((SC.facing || 180) * rad) < 0.7 : Math.cos((SC.facing || 0) * rad) <= -0.7;
    const A0 = eastLeft ? L : R, B0 = eastLeft ? R : L;
    const dAz = (az) => hs * ((((az - C) % 360) + 540) % 360 - 180);
    const along = (az, a0, a1) => {
      const d = dAz(az), d0 = Math.min(-1, dAz(a0)), d1 = Math.max(1, dAz(a1));
      return d <= 0 ? A0 + clamp01((d - d0) / -d0) * (S0 - A0) : S0 + clamp01(d / d1) * (B0 - S0);
    };
    const height = (el) => horizon - (horizon - 33) * Math.sin(Math.max(-0.2, el * rad));
    const x = along(st.az, st.riseAz, st.setAz), y = height(st.el), r = 24;
    const mo = st.moon, mx = along(mo.az, mo.riseAz, mo.setAz), my = height(mo.el);
    // behind the temperature and text they fade, so the numbers stay readable
    const Z = view.zone, behind = (px, py) => Z && px > Z.x0 - 30 && px < Z.x1 + 30 && py > Z.y0 - 30 && py < Z.y1 + 30;
    const sunFade = behind(x, y) ? 0.45 : 1, moonFade = behind(mx, my) ? 0.45 : 1;
    const low = st.el > -1.5 && st.el < 12;
    const starOp = Math.max(0, Math.min(0.75, (-st.el - 4) / 8));
    const stars = starOp > 0 && W.g < 0.3 ? STARS.map(([a2, b, c], i) => `<circle class="twinkle" style="animation-delay:-${i * 0.7}s" cx="${a2}" cy="${b}" r="${c}" fill="#fff" opacity="${starOp.toFixed(2)}"/>`).join('') : '';

    // the sun, with glare when it's hot
    let sun = '';
    if (!W.hideSun && st.el > -3) {
      const hot = temp !== null && temp !== undefined && temp >= 30 && st.el > 10;
      sun = `<g opacity="${sunFade}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="70" fill="${p.sun}" opacity="${st.el < 8 ? 0.2 : 0.13}"/>`;
      if (hot) {
        const k = temp >= 35 ? 1.6 : 1.25;
        const rays = Array.from({ length: 12 }, (_, i) => { const t2 = (i * Math.PI) / 6; return `<line x1="${(x + Math.cos(t2) * 34).toFixed(1)}" y1="${(y + Math.sin(t2) * 34).toFixed(1)}" x2="${(x + Math.cos(t2) * 34 * k * 1.25).toFixed(1)}" y2="${(y + Math.sin(t2) * 34 * k * 1.25).toFixed(1)}"/>`; }).join('');
        sun += `<circle class="glare" style="transform-origin:${x.toFixed(1)}px ${y.toFixed(1)}px" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(70 * k).toFixed(0)}" fill="#FFF6D6" opacity="0.22"/>`
          + `<g class="spin" style="transform-origin:${x.toFixed(1)}px ${y.toFixed(1)}px" stroke="#FFF3C4" stroke-width="2.5" stroke-linecap="round" opacity="0.4">${rays}</g>`;
      }
      sun += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${p.sun}"/></g>`;
    }
    // the moon with its real phase: lit on the right while waxing (left in the southern hemisphere)
    let moon = '';
    const moonUp = mo.el > -1 && mo.frac > 0.01 && !W.hideSun;
    if (moonUp) {
      const r0 = 16, kk = Math.cos(2 * Math.PI * mo.phase), rx = (r0 * Math.abs(kk)).toFixed(2), waxing = (mo.phase < 0.5) === north;
      const top = `${mx.toFixed(1)} ${(my - r0).toFixed(1)}`, bot = `${mx.toFixed(1)} ${(my + r0).toFixed(1)}`;
      const lit = waxing ? `M${top} A${r0} ${r0} 0 0 1 ${bot} A${rx} ${r0} 0 0 ${kk > 0 ? 0 : 1} ${top} Z` : `M${top} A${r0} ${r0} 0 0 0 ${bot} A${rx} ${r0} 0 0 ${kk > 0 ? 1 : 0} ${top} Z`;
      moon = `<g opacity="${((night ? 1 : st.el < 0 ? 0.85 : 0.55) * moonFade).toFixed(2)}">`
        + (night ? `<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="${(22 + 16 * mo.frac).toFixed(0)}" fill="#ECE7D8" opacity="${(0.03 + 0.12 * mo.frac).toFixed(2)}"/><circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="${r0}" fill="#2A3446" opacity="0.35"/>` : '')
        + `<path d="${lit}" fill="#ECE7D8"/></g>`;
    }
    const cf = night ? '#3A4659' : W.g >= 0.7 ? '#6E7682' : W.g >= 0.55 ? '#A7B0BC' : W.g >= 0.4 ? '#D5DAE1' : '#FFFFFF';
    let back = '', front = '';
    if (W.clouds) {
      const one = (dx) => CLOUDS.slice(0, W.clouds).map(([cx, cy, k], i) => `<g transform="translate(${cx + dx} ${cy}) scale(${W.stretch ? k * 1.6 : k} ${W.stretch ? k * 0.55 : k})" fill="${cf}" opacity="${(0.92 - i * 0.03).toFixed(2)}"><ellipse rx="60" ry="22"/><circle cx="-22" cy="-12" r="22"/><circle cx="10" cy="-22" r="28"/><circle cx="38" cy="-8" r="18"/></g>`).join('');
      // two copies side by side slide by one width, so the loop is seamless
      const from = drift < 0 ? 0 : -1440, to = drift < 0 ? -1440 : 0;
      back += `<g class="drift" style="--from:${from}px;--to:${to}px;animation-duration:${cloudSecs}s">${one(0)}${one(1440)}</g>`;
    }
    if (W.fog) back += `<defs><filter id="fogb" x="-10%" y="-50%" width="120%" height="200%"><feGaussianBlur stdDeviation="14"/></filter></defs><g class="breathe" filter="url(#fogb)" fill="#E6E9ED">${[[0, 250, 0.35], [200, 285, 0.45], [-100, 318, 0.55], [300, 350, 0.4]].map(([x2, y2, o]) => `<ellipse cx="${x2 + 700}" cy="${y2}" rx="900" ry="22" opacity="${o}"/>`).join('')}</g>`;
    if (W.bolt) {
      back += `<rect class="flash" width="1440" height="${horizon + 14}" fill="#F4F1FF"/>`;
      front += '<path class="flash bolt" d="M985 150 L958 232 L984 232 L962 304 L1022 204 L994 204 L1012 150 Z" fill="#FFE9A8"/>';
    }
    // rain and snow: a 280-high tile drawn twice, sliding down one tile height, clipped to the picture
    const fall = (count, seed, item, secs) => {
      const R2 = rng(seed);
      let tile = '';
      for (let i = 0; i < count; i++) tile += item(R2() * 1600 - 80, R2() * 280, R2);
      return `<g clip-path="url(#fallclip)"><g transform="translate(0 120)"><g class="fall" style="--dx:${(slant * 280).toFixed(0)}px;animation-duration:${secs}s"><g transform="translate(0 -280)">${tile}</g>${tile}</g></g></g>`;
    };
    if (W.rain) {
      const heavy = rr > 8 || w.cond === 'pouring';
      front += fall(Math.round(W.rain), 7, (x2, y2, R2) => { const l = 14 + R2() * 14; return `<line x1="${x2.toFixed(0)}" y1="${y2.toFixed(0)}" x2="${(x2 + slant * l).toFixed(0)}" y2="${(y2 + l).toFixed(0)}"/>`; }, heavy ? 0.45 : 0.7)
        .replace('<g class="fall"', `<g stroke="#C9D6E6" stroke-width="${heavy ? 2 : 1.4}" stroke-linecap="round" opacity="0.6"><g class="fall"`) + '</g>';
    }
    if (W.snow) front += fall(Math.round(W.snow), 11, (x2, y2, R2) => `<circle cx="${x2.toFixed(0)}" cy="${y2.toFixed(0)}" r="${(1.5 + R2() * 2).toFixed(1)}"/>`, 9)
      .replace('<g class="fall"', '<g fill="#F7F9FC" opacity="0.9"><g class="fall"') + '</g>';

    // ---- the view itself, drawn by the scene ----
    // light on water: short shimmering lines under the sun (or moon) at the given heights
    const glints = (cx, ys, wid, col, op) => `<g class="shimmer" stroke="${col}" stroke-linecap="round" opacity="${op}">${ys.map((yy, i) => `<line x1="${(cx - wid * (1 - i * 0.25)).toFixed(0)}" y1="${yy}" x2="${(cx + wid * (1 - i * 0.28)).toFixed(0)}" y2="${yy}" stroke-width="${(3 - i * 0.4).toFixed(1)}"/>`).join('')}</g>`;
    const sunOnWater = low && !W.hideSun, moonOnWater = night && moonUp && mo.el > 0 && mo.el < 40 && mo.frac > 0.15;
    // whitecaps when it's windy, scattered over the scene's water band
    const whitecaps = (y0, y1, x0 = 0, x1 = 1440) => {
      if (wind < 25) return '';
      const R2 = rng(3), count = Math.min(26, Math.round((wind - 20) / 2));
      let out = '';
      for (let i = 0; i < count; i++) {
        const cx = x0 + R2() * (x1 - x0), cy = y0 + R2() * (y1 - y0), d = (R2() * 4).toFixed(1);
        out += `<line class="cap" style="animation-delay:-${d}s" x1="${cx.toFixed(0)}" y1="${cy.toFixed(0)}" x2="${(cx + 14).toFixed(0)}" y2="${cy.toFixed(0)}" stroke="#EEF3F8" stroke-width="2" stroke-linecap="round"/>`;
      }
      return out;
    };
    const c = {
      p, st, night, phone: view.phone, view, lang, t, pick, mix, rng, font: FONT,
      weather: { cond: w.cond, wind, wdir: w.wdir, rain: rr, temp, grey: W.g, snow: snowGround },
      sun: { x, y, up: !!sun, low }, moon: { x: mx, y: my, up: moonUp, frac: mo.frac },
      lightsOn: st.el < -3, snow: snowGround,
      sunOnWater: (ys, wid = 40) => (sunOnWater ? glints(x, ys, wid, p.sun, 0.45) : ''),
      moonOnWater: (ys) => (moonOnWater ? glints(mx, ys, 12 + 40 * mo.frac, '#E6E9F0', (0.15 + 0.4 * mo.frac).toFixed(2)) : ''),
      whitecaps,
      snowOn: (d, op = 0.6) => (snowGround ? `<path d="${d}" fill="#F2F5F9" opacity="${op}"/>` : ''),
      dots: (list, color = '#F6D58A') => (st.el < -3 ? `<g fill="${color}" opacity="0.85">${list.map(([lx, ly, lr]) => `<circle cx="${lx}" cy="${ly}" r="${lr || 1}"/>`).join('')}</g>` : ''),
      label: (txt, lx, ly, size = 12) => (view.phone ? '' : `<text x="${lx}" y="${ly}" text-anchor="middle" font-family="${FONT}" font-size="${size}" fill="#fff" opacity="0.6">${esc(txt)}</text>`),
    };
    let land = '';
    try { land = SC.draw(c) || ''; } catch (e) { console.error('scene', e); }
    return `<svg class="scene" viewBox="0 0 1440 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<defs><linearGradient id="skyg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.s[0]}"/><stop offset="0.72" stop-color="${p.s[1]}"/><stop offset="0.9" stop-color="${p.s[2]}"/><stop offset="1" stop-color="${p.s[3]}"/></linearGradient>
<radialGradient id="scrim" cx="0.28" cy="0.42" r="0.42"><stop offset="0" stop-color="${p.s[0]}" stop-opacity="0.55"/><stop offset="1" stop-color="${p.s[0]}" stop-opacity="0"/></radialGradient>
<clipPath id="fallclip"><rect width="1440" height="420"/></clipPath></defs>
<rect width="1440" height="${horizon + 14}" fill="url(#skyg)"/>${stars}${sun}${moon}${back}
${land}${front}
<rect width="1440" height="420" fill="url(#scrim)"/></svg>`;
  }
  // current weather for the picture; ?cond= ?wind= ?wdir= ?rr= ?temp= preview other weather
  const forcedWx = {};
  ['wind', 'wdir', 'rr', 'temp'].forEach((k) => { if (QS.get(k) !== null && QS.get(k) !== '') forcedWx[k] = +QS.get(k); });
  if (QS.get('cond')) forcedWx.cond = QS.get('cond');
  let wx = Object.assign({ cond: null, wind: 0, wdir: 0, rr: 0, temp: null }, forcedWx);
  // only repaint when the picture would visibly change, so the animation doesn't restart every minute
  const wxKey = (o) => [o.cond, Math.round((o.wind || 0) / 5), Math.round((o.wdir || 0) / 45), o.rr > 0 ? Math.ceil(o.rr / 2) : 0, o.temp == null ? 'n' : o.temp >= 35 ? 2 : o.temp >= 30 ? 1 : o.temp <= 1 ? -2 : o.temp <= 3 ? -1 : 0].join('|');
  function setWeather(r) {
    const next = Object.assign({}, wx, { cond: r.cond, wind: r.wind, wdir: r.wdir, rr: r.rain_rate, temp: r.temp }, forcedWx);
    const changed = wxKey(next) !== wxKey(wx);
    wx = next;
    if (changed) paintSky();
  }
  let lastPhase = null, lastState = null;
  function paintSky() {
    const st = skyState(shownMs());
    lastPhase = st.phase; lastState = st;
    const sky = palette(st).s[0];
    document.documentElement.dataset.theme = st.phase === 'night' ? 'night' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = sky;
    document.querySelectorAll('.sky').forEach((el) => {
      // the picture is cropped to fill the band: work out which part of the 1440 x 420 drawing is visible
      const W2 = el.clientWidth || 1360, H2 = el.clientHeight || 500;
      const k = Math.max(W2 / 1440, H2 / 420), vw = W2 / k;
      const view = { vx0: 720 - vw / 2, vx1: 720 + vw / 2, phone: W2 < 700, zone: null };
      const box = el.getBoundingClientRect(), parts = ['.now-temp', '.now-fc', '.now-sub', '.page-title'].map((q) => el.querySelector(q)).filter(Boolean);
      if (parts.length) {
        const rs = parts.map((n) => n.getBoundingClientRect());
        const sx0 = Math.min(...rs.map((r2) => r2.left)) - box.left, sx1 = Math.max(...rs.map((r2) => r2.right)) - box.left;
        const sy0 = Math.min(...rs.map((r2) => r2.top)) - box.top, sy1 = Math.max(...rs.map((r2) => r2.bottom)) - box.top;
        // the drawing is aligned to the bottom of the band (xMidYMax slice)
        const oy = H2 - 420 * k;
        view.zone = { x0: view.vx0 + sx0 / k, x1: view.vx0 + sx1 / k, y0: (sy0 - oy) / k, y1: (sy1 - oy) / k };
      }
      const old = el.querySelector('svg.scene');
      const tmp = document.createElement('div');
      tmp.innerHTML = sceneSVG(st, wx, view);
      if (old) old.replaceWith(tmp.firstChild); else el.prepend(tmp.firstChild);
      el.style.background = sky;
    });
    document.dispatchEvent(new CustomEvent('sky', { detail: st }));
    return st;
  }
  const skyNow = () => lastState || paintSky();
  // the sun and moon move along every 5 minutes; repaint at once when day turns to dusk, night and so on
  setInterval(() => { const ph = skyState(shownMs()).phase; if (ph !== lastPhase) paintSky(); }, 60000);
  setInterval(paintSky, 5 * 60000);
  let resizeTimer;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(paintSky, 300); });

  // ---------- static text, nav, language button ----------
  function applyStatic() {
    document.querySelectorAll('[data-i18n]').forEach((el) => { const k = el.dataset.i18n; el.textContent = STATION_TEXT[k] !== undefined ? STATION_TEXT[k] : t(k); });
    document.querySelectorAll('[data-i18n-label]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nLabel)); });
    document.querySelectorAll('[data-unit]').forEach((el) => { el.textContent = unit(el.dataset.unit); });
    // the language button shows the next language in its own name; with one language it is hidden
    const b = document.querySelector('.lang');
    if (b) {
      const next = codes[(codes.indexOf(lang) + 1) % codes.length];
      if (codes.length < 2) { b.hidden = true; return; }
      b.hidden = false;
      b.textContent = (LANGS[next] && LANGS[next].name) || next;
      b.lang = next;
      b.addEventListener('click', () => { try { localStorage.setItem('lang', next); } catch (e) {} location.reload(); });
    }
  }

  // ---------- helpers ----------
  const $ = (s, r) => (r || document).querySelector(s);
  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  async function api(path) {
    const r = await fetch(path, { headers: { accept: 'application/json' }, cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }
  const DIRS = { [lang]: t('dirs') };
  const dirName = (deg) => DIRS[lang][Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];
  const beaufort = (kmh) => [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118].filter((x) => kmh >= x).length;
  const uvCat = (u) => (u < 3 ? 0 : u < 6 ? 1 : u < 8 ? 2 : u < 11 ? 3 : 4);

  // ---------- instruments (SVG strings; values are numbers only) ----------
  const F = 'font-family="Fira Sans, sans-serif" fill="currentColor"';
  const inst = {
    compass(deg) {
      const has = Number.isFinite(deg);
      const a = (deg || 0) * Math.PI / 180, sx = Math.sin(a), cy = Math.cos(a);
      const ox = 42 + 30 * sx, oy = 42 - 30 * cy, tx = 42 + 4 * sx, ty = 42 - 4 * cy;
      const bx = (ang) => { const b = a + ang; return [tx + 10 * Math.sin(b), ty - 10 * Math.cos(b)]; };
      const [b1x, b1y] = bx(0.45), [b2x, b2y] = bx(-0.45);
      const d = DIRS[lang];
      const arrow = has ? `<path d="M${ox.toFixed(1)} ${oy.toFixed(1)} L${tx.toFixed(1)} ${ty.toFixed(1)} M${tx.toFixed(1)} ${ty.toFixed(1)} L${b1x.toFixed(1)} ${b1y.toFixed(1)} M${tx.toFixed(1)} ${ty.toFixed(1)} L${b2x.toFixed(1)} ${b2y.toFixed(1)}" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" fill="none"/>` : '';
      return `<svg class="inst" width="84" height="84" viewBox="0 0 84 84" role="img" aria-label="${esc(has ? dirName(deg) : '—')}"><circle cx="42" cy="42" r="30" fill="none" stroke="currentColor" stroke-opacity="0.25"/><g ${F} font-size="11" text-anchor="middle" opacity="0.75"><text x="42" y="9">${d[0]}</text><text x="80" y="46">${d[4]}</text><text x="42" y="83">${d[8]}</text><text x="4" y="46">${d[12]}</text></g>${arrow}<circle cx="42" cy="42" r="3" fill="currentColor"/></svg>`;
    },
    beaufort(now, max) {
      let s = '';
      for (let i = 0; i <= 12; i++) {
        const x = i * 12;
        if (i === now) s += `<rect x="${x}" y="0" width="11" height="12" rx="2" fill="var(--accent)"/>`;
        else s += `<rect x="${x}" y="0" width="11" height="12" rx="2" fill="currentColor" opacity="0.14"/>`;
        if (i === max && max !== now) s += `<rect x="${x + 0.5}" y="0.5" width="10" height="11" rx="2" fill="none" stroke="var(--accent)"/>`;
      }
      return `<svg class="scale" viewBox="0 0 156 30" role="img" aria-label="${t('bf')} ${now}">${s}<g ${F} font-size="10" opacity="0.7" text-anchor="middle"><text x="5.5" y="26">0</text>${now > 0 && now < 12 ? `<text x="${now * 12 + 5.5}" y="26">${now}</text>` : ''}<text x="149.5" y="26">12</text></g></svg>`;
    },
    barometer(p) {
      const f = Math.max(0, Math.min(1, ((p || 1013) - 970) / 80));
      const ang = Math.PI * (1 - f), ex = 52 + 42 * Math.cos(ang), ey = 56 - 42 * Math.sin(ang);
      return `<svg class="inst" width="104" height="70" viewBox="0 0 104 70" role="img" aria-label="${fmtU('press', p)}"><path d="M8 56 A44 44 0 0 1 96 56" fill="none" stroke="currentColor" stroke-opacity="0.2" stroke-width="7" stroke-linecap="round"/><path d="M52 12 A44 44 0 0 1 96 56" fill="none" stroke="var(--sunny)" stroke-opacity="0.55" stroke-width="7" stroke-linecap="round"/><line x1="52" y1="56" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><circle cx="52" cy="56" r="4" fill="currentColor"/><g ${F} font-size="10" opacity="0.75"><text x="2" y="69">${t('baro_rain')}</text><text x="102" y="69" text-anchor="end">${t('baro_fair')}</text></g></svg>`;
    },
    drop(rh) {
      const top = 59 - Math.max(0, Math.min(100, rh || 0)) / 100 * 56;
      const d = 'M22 3 C22 3 4 28 4 41 A18 18 0 0 0 40 41 C40 28 22 3 22 3Z';
      return `<svg class="inst" width="44" height="62" viewBox="0 0 44 62" role="img" aria-label="${n(rh)} %"><defs><clipPath id="dropc"><path d="${d}"/></clipPath></defs><path d="${d}" fill="currentColor" fill-opacity="0.1"/><rect x="0" y="${top.toFixed(1)}" width="44" height="62" fill="var(--water)" clip-path="url(#dropc)"/><path d="${d}" fill="none" stroke="var(--water)" stroke-width="1.5"/></svg>`;
    },
    comfort(dp) {
      const x = Math.max(4, Math.min(196, ((dp || 0) + 5) / 30 * 200));
      return `<svg class="scale" viewBox="0 0 200 30" role="img" aria-label="${fmtU('temp', dp)}"><rect x="0" y="2" width="99" height="8" rx="3" fill="#8DB9E6"/><rect x="101" y="2" width="39" height="8" fill="#9CCB8E"/><rect x="142" y="2" width="25" height="8" fill="#E6C066"/><rect x="169" y="2" width="31" height="8" rx="3" fill="#E08A6A"/><circle cx="${x.toFixed(1)}" cy="6" r="6" fill="currentColor" stroke="var(--panel)" stroke-width="2"/><g ${F} font-size="10" opacity="0.75"><text x="0" y="26">${t('dry')}</text><text x="120" y="26" text-anchor="middle">${t('comfy')}</text><text x="200" y="26" text-anchor="end">${t('oppressive')}</text></g></svg>`;
    },
    gauge(mm) {
      const v = Math.max(0, mm || 0), top = v <= 10 ? 10 : Math.ceil(v / 10) * 10;
      const h = Math.max(v > 0 ? 1.5 : 0, v / top * 59);
      return `<svg class="inst" width="50" height="70" viewBox="0 0 50 70" role="img" aria-label="${fmtU('rain', v)}"><rect x="8" y="4" width="24" height="60" rx="4" fill="currentColor" fill-opacity="0.08" stroke="currentColor" stroke-opacity="0.35"/><rect x="9" y="${(63.5 - h).toFixed(1)}" width="22" height="${h.toFixed(1)}" fill="var(--water)"/><g stroke="currentColor" stroke-opacity="0.45"><line x1="32" y1="9" x2="37" y2="9"/><line x1="32" y1="36" x2="35" y2="36"/><line x1="32" y1="63" x2="37" y2="63"/></g><g ${F} font-size="9" opacity="0.7"><text x="39" y="12">${fmt('rain', top, UN.rain === 'in' ? 1 : 0)}</text><text x="39" y="66">0</text></g></svg>`;
    },
    uv(u, max) {
      const pos = (v) => Math.min(155, v * 13 + 6.5);
      const m = Number.isFinite(max) ? `<line x1="${pos(max).toFixed(1)}" y1="0" x2="${pos(max).toFixed(1)}" y2="12" stroke="currentColor" stroke-width="2"/>` : '';
      return `<svg class="scale" viewBox="0 0 156 30" role="img" aria-label="UV ${n(u)}"><rect x="0" y="2" width="38" height="8" rx="2" fill="#3EA72D"/><rect x="39" y="2" width="38" height="8" fill="#F2D600"/><rect x="78" y="2" width="25" height="8" fill="#F18B00"/><rect x="104" y="2" width="38" height="8" fill="#E53210"/><rect x="143" y="2" width="13" height="8" rx="2" fill="#B567A4"/>${m}<circle cx="${pos(u || 0).toFixed(1)}" cy="6" r="6" fill="currentColor" stroke="var(--panel)" stroke-width="2"/><g ${F} font-size="10" opacity="0.75"><text x="0" y="26">0</text><text x="45" y="26" text-anchor="middle">3</text><text x="91" y="26" text-anchor="middle">6</text><text x="156" y="26" text-anchor="end">11+</text></g></svg>`;
    },
    light(klx) {
      const f = Math.max(0, Math.min(1, (Math.log10(Math.max(0.1, klx || 0.1)) + 1) / 3.08));
      const x = Math.max(6, f * 194);
      return `<svg class="scale" viewBox="0 0 200 30" role="img" aria-label="${fmtU('light', klx)}"><rect x="0" y="2" width="200" height="8" rx="4" fill="currentColor" fill-opacity="0.12"/><rect x="0" y="2" width="${x.toFixed(1)}" height="8" rx="4" fill="var(--sunny)"/><circle cx="${x.toFixed(1)}" cy="6" r="6" fill="currentColor" stroke="var(--panel)" stroke-width="2"/><g ${F} font-size="10" opacity="0.75"><text x="0" y="26">${t('lux_dusk')}</text><text x="120" y="26" text-anchor="middle">${t('lux_cloud')}</text><text x="200" y="26" text-anchor="end">${t('lux_sun')}</text></g></svg>`;
    },
  };

  // small condition icons for the forecast (32 x 32)
  const CLOUD = 'M9 24h14a6 6 0 0 0 .6-12A8 8 0 0 0 8.2 14.3 5 5 0 0 0 9 24z';
  function icon(c) {
    const sun = '<g stroke="#E0A23A" stroke-width="2" stroke-linecap="round"><circle cx="16" cy="16" r="6" fill="#F2C14E" stroke="none"/><path d="M16 3v3M16 26v3M3 16h3M26 16h3M6.8 6.8l2.1 2.1M23.1 23.1l2.1 2.1M6.8 25.2l2.1-2.1M23.1 8.9l2.1-2.1"/></g>';
    const moon = '<path d="M20 5a11 11 0 1 0 7 16 9 9 0 0 1-7-16z" fill="#C9D3E3"/>';
    const cloud = (f) => `<path d="${CLOUD}" fill="${f || 'currentColor'}" fill-opacity="${f ? 1 : 0.55}"/>`;
    const drops = (n) => Array.from({ length: n }, (_, i) => `<line x1="${11 + i * 4}" y1="26" x2="${9.5 + i * 4}" y2="30" stroke="var(--water)" stroke-width="2" stroke-linecap="round"/>`).join('');
    const flakes = '<g fill="var(--water)"><circle cx="12" cy="28" r="1.6"/><circle cx="17" cy="29" r="1.6"/><circle cx="22" cy="28" r="1.6"/></g>';
    const bolt = '<path d="M17 22l-4 6h4l-2 4 6-7h-4l2-3z" fill="#E0A23A"/>';
    const body = {
      sunny: sun, 'clear-night': moon,
      partlycloudy: `<g transform="translate(-5 -5) scale(.8)">${sun}</g>${cloud()}`,
      cloudy: cloud(), 'windy-variant': cloud() + '<path d="M3 28h14M6 31h10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".6"/>',
      windy: '<path d="M4 11h16a4 4 0 1 0-4-4M4 17h22a4 4 0 1 1-4 4M4 23h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".7"/>',
      fog: '<path d="M5 12h22M3 17h26M6 22h20M9 27h14" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".6"/>',
      rainy: `<g transform="translate(0 -3)">${cloud()}</g>${drops(3)}`, pouring: `<g transform="translate(0 -3)">${cloud()}</g>${drops(4)}`,
      lightning: `<g transform="translate(0 -4)">${cloud()}</g>${bolt}`, 'lightning-rainy': `<g transform="translate(0 -4)">${cloud()}</g>${bolt}${drops(2)}`,
      snowy: `<g transform="translate(0 -3)">${cloud()}</g>${flakes}`, 'snowy-rainy': `<g transform="translate(0 -3)">${cloud()}</g>${flakes}`,
      hail: `<g transform="translate(0 -3)">${cloud()}</g>${flakes}`, exceptional: cloud() + '<path d="M16 12v6M16 21v1" stroke="#E0A23A" stroke-width="2.4" stroke-linecap="round"/>',
    }[c] || cloud();
    return `<svg width="32" height="32" viewBox="0 0 32 32" role="img" aria-label="${esc(condLabel(c))}">${body}</svg>`;
  }
  const condLabel = (c) => (c && t('cond')[c]) || '';

  // shared footer
  function footer() {
    const f = $('footer.foot');
    if (!f) return;
    const every = S.every === 1 ? t('every_1') : t('every_n', { n: S.every });
    const station = S.model ? esc(t('foot_station', { model: S.model, where: pick(S.where) || '', every })) : '';
    const om = S.forecast === 'open-meteo' ? ' ' + t('forecast_credit', { src: '<a href="https://open-meteo.com/">Open-Meteo.com</a> (CC BY 4.0)' }) : '';
    const lic = S.licence && S.licence.name
      ? ' ' + esc(t('foot_licence', { licence: '\u0000' })).replace('\u0000', `<a href="${esc(licenceUrl())}">${esc(S.licence.name)}</a>`) : '';
    f.innerHTML = `<div>${station}${om}</div><div>${esc(t('foot2'))}${lic}</div><div>${esc(t('foot3'))} <a href="/api/export?res=daily&amp;format=csv">CSV</a> ${esc(t('or'))} <a href="/api/export?res=daily&amp;format=json">JSON</a>.</div>`;
  }
  // Creative Commons licences have a page in each language
  function licenceUrl() {
    const u = (S.licence && S.licence.url) || '';
    return /creativecommons\.org\/licenses\/[^/]+\/[\d.]+\/?$/.test(u) ? u.replace(/\/?$/, '/') + 'deed.' + lang : u;
  }

  window.WX = { S, setWeather, icon, condLabel, lang, loc, t, pick, n, fmt, fmtU, unit, conv, UN, hidden, time, date, dateY, when, dayOf, dayLabel, monthLabel, midnight, esc, api, $, inst, dirName, beaufort, uvCat, skyState, skyNow, paintSky, licenceUrl, sceneSVG, scene: SC };
  applyStatic();
  paintSky();
  footer();
  // pages other than "Now" ask once for the current condition so their sky matches
  if (document.body.dataset.page !== 'now' && document.body.dataset.page !== 'lab') api('/api/now').then((d) => d.now && setWeather(d.now)).catch(() => {});
})();
