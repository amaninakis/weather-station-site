// Weather station site: the History page (chart, summary, monthly table). Licensed under the GNU GPL v3 or later.
(function () {
  const { t, n, fmt, fmtU, unit, conv, hidden, time, date, dateY, esc, api, $, monthLabel } = window.WX;
  // [metric, label, unit kind, colour, hidden when station.config.js hides this]
  const METRICS = [
    ['temp', 'm_temp', 'temp', 'warm'], ['feels', 'm_feels', 'temp', 'warm', 'feels'], ['dew', 'm_dew', 'temp', 'cool', 'dew'], ['rh', 'm_rh', 'rh', 'cool'],
    ['press', 'm_press', 'press', 'ink'], ['wind', 'm_wind', 'wind', 'ink'], ['gust', 'm_gust', 'wind', 'ink', 'gust'],
    ['rain', 'm_rain', 'rain', 'cool', 'rain'], ['uv', 'm_uv', 'uv', 'warm', 'uv'], ['lux', WX.UN.light === 'wm2' ? 'm_solar' : 'm_light', 'light', 'warm', 'light'],
  ].filter((m) => !m[4] || !hidden(m[4]));
  const RANGES = ['24h', '7d', '30d', '1y', 'all'];
  const q = new URLSearchParams(location.search);
  let metric = METRICS.some((m) => m[0] === q.get('metric')) ? q.get('metric') : 'temp';
  let range = RANGES.includes(q.get('range')) ? q.get('range') : '24h';
  let custom = q.get('from') && q.get('to') ? [q.get('from'), q.get('to')] : null;

  function buttons() {
    $('#metrics').innerHTML = METRICS.map(([id, k]) => `<button type="button" data-m="${id}" aria-pressed="${id === metric}">${esc(t(k))}</button>`).join('');
    $('#ranges').innerHTML = RANGES.map((id) => `<button type="button" data-r="${id}" aria-pressed="${!custom && id === range}">${esc(t('r_' + id))}</button>`).join('');
    $('#metrics').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { metric = b.dataset.m; load(); }));
    $('#ranges').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { range = b.dataset.r; custom = null; load(); }));
  }
  $('#custom').addEventListener('submit', (e) => {
    e.preventDefault();
    const a = $('#from').value, b = $('#to').value;
    if (a && b) { custom = a <= b ? [a, b] : [b, a]; load(); }
  });

  // nice axis ticks
  function ticks(lo, hi, count) {
    const span = hi - lo || 1, raw = span / count, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((s) => s * mag).find((s) => span / s <= count) || 10 * mag;
    const out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
    return { out, step };
  }

  // the API answers in metric; convert points and summary to the units the site shows
  function toUnits(d, m) {
    const k = m[2], c = (v) => (v === null || v === undefined ? v : conv(k, v));
    d.points = d.points.map((p) => ({ t: p.t, a: c(p.a), lo: c(p.lo), hi: c(p.hi) }));
    const s = d.stats || {};
    for (const f of ['hi', 'lo', 'wettest']) if (s[f]) s[f] = { v: c(s[f].v), t: s[f].t };
    for (const f of ['mean', 'total']) if (s[f] !== undefined) s[f] = c(s[f]);
    return d;
  }

  function draw(d, m) {
    const pts = d.points.filter((p) => p.a !== null);
    if (!pts.length) { $('#chart').innerHTML = `<div class="empty">${esc(t('no_points'))}</div>`; $('#chartnote').textContent = ''; return; }
    const W = 1000, H = 340, L = 52, R = 14, T = 14, B = 34;
    const x0 = d.from, x1 = d.to;
    const bars = m[0] === 'rain' && d.res === 'day';
    let lo = Infinity, hi = -Infinity;
    for (const p of pts) { lo = Math.min(lo, p.lo ?? p.a); hi = Math.max(hi, p.hi ?? p.a); }
    if (bars || ['rain', 'uv', 'lux', 'wind', 'gust'].includes(m[0])) lo = Math.min(0, lo);
    if (hi === lo) { hi += 1; lo -= m[0] === 'rain' ? 0 : 1; }
    const pad = (hi - lo) * 0.08; hi += pad; if (lo !== 0) lo -= pad;
    const yt = ticks(lo, hi, 5);
    lo = Math.min(lo, yt.out[0]); hi = Math.max(hi, yt.out[yt.out.length - 1]);
    const X = (ts) => L + (ts - x0) / (x1 - x0) * (W - L - R);
    const Y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    let s = '';
    for (const v of yt.out) s += `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="var(--line)"/><text x="${L - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${n(v, yt.step < 1 ? 1 : 0)}</text>`;
    // x ticks
    const span = x1 - x0, hour = 3600, dayS = 86400;
    let step, fmt;
    if (span <= 2 * dayS) { step = 3 * hour; fmt = time; } else if (span <= 10 * dayS) { step = dayS; fmt = date; } else if (span <= 70 * dayS) { step = 7 * dayS; fmt = date; } else { step = 30 * dayS; fmt = date; }
    let first = Math.ceil(x0 / step) * step;
    if (step >= dayS) first = WX.midnight((x0 + dayS) * 1000) / 1000; // align to local midnight
    for (let ts = first; ts <= x1; ts += step) {
      const x = X(ts);
      if (x < L + 10 || x > W - R - 10) continue;
      s += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${H - B}" y2="${H - B + 5}" stroke="var(--muted)"/><text x="${x.toFixed(1)}" y="${H - 10}" text-anchor="middle">${esc(fmt(ts))}</text>`;
    }
    s += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="var(--muted)" stroke-opacity="0.6"/>`;
    const color = `var(--${m[3]})`;
    if (bars) {
      const bw = Math.max(2, (W - L - R) / ((x1 - x0) / dayS) * 0.7);
      for (const p of pts) if (p.a > 0) s += `<rect x="${(X(p.t + dayS / 2) - bw / 2).toFixed(1)}" y="${Y(p.a).toFixed(1)}" width="${bw.toFixed(1)}" height="${(Y(0) - Y(p.a)).toFixed(1)}" fill="var(--water)"><title>${esc(dateY(p.t))}: ${n(p.a, unitDec('rain'))} ${esc(unit('rain'))}</title></rect>`;
    } else {
      // break the line where there is a gap in the data
      const gap = d.res === '5min' ? 1200 : d.res === 'hour' ? 3 * 3600 : 2 * 86400;
      const segs = []; let cur = [];
      pts.forEach((p, i) => { if (i && p.t - pts[i - 1].t > gap) { segs.push(cur); cur = []; } cur.push(p); });
      segs.push(cur);
      for (const g of segs) {
        if (g[0].lo !== undefined && g[0].lo !== null && m[0] !== 'rain' && d.res !== '5min') {
          const up = g.map((p) => `${X(p.t).toFixed(1)},${Y(p.hi).toFixed(1)}`), dn = g.slice().reverse().map((p) => `${X(p.t).toFixed(1)},${Y(p.lo).toFixed(1)}`);
          s += `<polygon points="${up.concat(dn).join(' ')}" fill="${color}" opacity="0.16"/>`;
        }
        s += `<polyline points="${g.map((p) => `${X(p.t).toFixed(1)},${Y(p.a).toFixed(1)}`).join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>`;
      }
    }
    const label = `${t(m[1])}${unit(m[2]) ? ' (' + unit(m[2]) + ')' : ''}`;
    $('#chart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${s}</svg>`;
    $('#chartnote').textContent = !bars && d.res !== '5min' && m[0] !== 'rain' ? t('mean_band') : '';
  }

  function stats(d, m) {
    const s = d.stats, u = unit(m[2]), cls = m[3];
    const v = (x) => n(x, unitDec(m[2]));
    const at = (x) => (x ? (d.res === 'day' ? dateY(x.t) : `${date(x.t)}, ${time(x.t)}`) : '');
    const cell = (k, v, note, c) => `<div><div class="lbl">${esc(t(k))}</div><div><span class="val" style="color:var(--${c || 'ink'})">${v}</span> <span class="unit">${esc(u)}</span></div><div class="note">${esc(note || '')}</div></div>`;
    if (m[0] === 'rain' && d.res === 'day') {
      $('#stats').innerHTML = cell('s_total', v(s.total), '', 'cool') + cell('s_wettest', s.wettest ? v(s.wettest.v) : '—', s.wettest ? dateY(s.wettest.t) : '', 'cool')
        + `<div><div class="lbl">${esc(t('s_rain_days', { v: fmtU('rain', 0.2) }))}</div><div><span class="val">${s.rain_days}</span></div></div><div></div>`;
    } else {
      $('#stats').innerHTML = cell('s_hi', s.hi ? v(s.hi.v) : '—', at(s.hi), cls === 'ink' ? 'ink' : 'warm') + cell('s_lo', s.lo ? v(s.lo.v) : '—', at(s.lo), cls === 'ink' ? 'ink' : 'cool')
        + cell('s_mean', v(s.mean), '') + '<div></div>';
    }
  }

  // decimals per unit kind, for numbers already converted
  function unitDec(k) { const probe = fmt(k, 1); const i = probe.search(/[.,]/); return i < 0 ? 0 : probe.length - i - 1; }

  async function load() {
    buttons();
    const m = METRICS.find((x) => x[0] === metric);
    const qs = custom ? `from=${custom[0]}&to=${custom[1]}` : `range=${range}`;
    history.replaceState(null, '', `?metric=${metric}&${qs}`);
    $('#chart').innerHTML = `<div class="empty">${esc(t('loading'))}</div>`;
    try {
      const d = await api(`/api/series?metric=${metric}&${qs}`);
      toUnits(d, m);
      draw(d, m);
      stats(d, m);
    } catch (e) {
      $('#chart').innerHTML = `<div class="empty">${esc(t('error'))}</div>`;
    }
  }

  async function months() {
    try {
      const d = await api('/api/monthly');
      const head = ['mo_month', 'mo_mean', 'mo_max', 'mo_min', 'mo_rain', 'mo_rdays', 'mo_gust'].map((k) => `<th scope="col">${esc(t(k))}</th>`).join('');
      const rows = d.months.map((r) => `<tr><td>${esc(monthLabel(r.month))}</td><td>${fmtU('temp', r.temp_mean)}</td><td style="color:var(--warm)">${fmtU('temp', r.temp_max)}</td><td style="color:var(--cool)">${fmtU('temp', r.temp_min)}</td><td>${fmtU('rain', r.rain)}</td><td>${n(r.rain_days)}</td><td>${fmtU('wind', r.gust_max)}</td></tr>`).join('');
      $('#months').innerHTML = `<thead><tr>${head}</tr></thead><tbody>${rows}</tbody>`;
    } catch (e) { $('#months').innerHTML = `<tbody><tr><td>${esc(t('error'))}</td></tr></tbody>`; }
  }

  const today = WX.dayOf(Date.now() / 1000);
  $('#to').value = custom ? custom[1] : today;
  $('#from').value = custom ? custom[0] : today;
  $('#to').max = today; $('#from').max = today;
  load();
  months();
})();
