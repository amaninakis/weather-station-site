// Weather station site: the "Now" page. Licensed under the GNU GPL v3 or later.
(function () {
  const { t, n, fmt, fmtU, unit, hidden, time, when, dateY, esc, api, $, inst, dirName, beaufort, uvCat, skyNow, setWeather, icon, condLabel, lang, loc } = window.WX;
  let firstDay = null;

  function tile(label, value, unit, sub, note, svg, stack) {
    return `<div class="tile${stack ? ' stack' : ''}"><div><div class="lbl">${esc(label)}</div><div><span class="val">${value}</span> <span class="unit">${esc(unit)}</span></div>${sub ? `<div class="sub">${sub}</div>` : ''}${stack ? svg : ''}${note ? `<div class="note">${note}</div>` : ''}</div>${stack ? '' : svg}</div>`;
  }

  // Zambretti forecast codes (from Home Assistant's Weather Station Core and similar) are translated in the language files
  function forecastText(code) {
    if (!code) return '';
    if (code === 'insufficient_data') return '';
    const hit = (t('zambretti') || {})[code];
    if (hit) return hit;
    const s = String(code).replace(/_/g, ' ').trim();
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  // the sun and moon cards in the picture
  function sunMoon(st) {
    const c = st.cards, m = c.moon;
    const sunIcon = '<svg class="ic" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="4" fill="#FFD59A"/><g stroke="#FFD59A" stroke-width="1.6" stroke-linecap="round"><path d="M9 1.5v2M9 14.5v2M1.5 9h2M14.5 9h2M3.7 3.7l1.4 1.4M12.9 12.9l1.4 1.4M3.7 14.3l1.4-1.4M12.9 5.1l1.4-1.4"/></g></svg>';
    const k = Math.cos(2 * Math.PI * m.phase), rx = (8 * Math.abs(k)).toFixed(2);
    const lit = m.frac < 0.02 ? '' : m.phase < 0.5 ? `M9 1 A8 8 0 0 1 9 17 A${rx} 8 0 0 ${k > 0 ? 0 : 1} 9 1 Z` : `M9 1 A8 8 0 0 0 9 17 A${rx} 8 0 0 ${k > 0 ? 1 : 0} 9 1 Z`;
    const moonIcon = `<svg class="ic" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="8" fill="#2A3446" opacity="0.5"/><path d="${lit}" fill="#ECE7D8"/></svg>`;
    $('#sunnote').innerHTML =
      `<div class="sm"><div class="sm-h">${sunIcon}${esc(t('sun_title'))}</div><div>${esc(c.sun.state)}</div><div>${esc(t('ev_rise'))} <b>${esc(c.sun.rise)}</b>&nbsp;&nbsp; ${esc(t('ev_set'))} <b>${esc(c.sun.set)}</b></div><div class="sm-n">${esc(c.sun.next)}</div></div>`
      + `<div class="sm"><div class="sm-h">${moonIcon}${esc(t('moon_title'))}</div><div>${esc(m.state)}, <b>${m.pct} %</b></div><div>${esc(m.ev[0].lbl)} <b>${esc(m.ev[0].t)}</b>&nbsp;&nbsp; ${esc(m.ev[1].lbl)} <b>${esc(m.ev[1].t)}</b></div><div class="sm-n">${esc(m.next)}</div></div>`
      // phone: two columns on the water, sun on the left, moon on the right
      + `<div class="smp"><div class="smp-col smp-sun"><div>${sunIcon}${esc(t('sun_title'))}</div><div>${esc(t('ev_rise'))} <b>${esc(c.sun.rise)}</b></div><div>${esc(t('ev_set'))} <b>${esc(c.sun.set)}</b></div><div class="n">${esc(c.sun.next)}</div></div>`
      + `<div class="smp-col smp-moon"><div>${moonIcon}${esc(t('moon_title'))} <span class="pc">${m.pct} %</span></div><div>${esc(m.ev[0].lbl)} <b>${esc(m.ev[0].t)}</b></div><div>${esc(m.ev[1].lbl)} <b>${esc(m.ev[1].t)}</b></div><div class="n">${esc(m.nextShort)}</div></div></div>`;
  }

  function render(d) {
    sunMoon(skyNow());
    if (!d.now) { $('#when').textContent = t('nodata'); return; }
    const r = d.now, day = d.today || {};
    firstDay = d.first_day;
    $('#when').textContent = t('now_at', { t: time(r.ts) });
    $('#temp').textContent = fmt('temp', r.temp);
    setWeather(r);
    const zt = forecastText(r.forecast);
    $('#forecast').textContent = condLabel(r.cond) || zt;
    const parts = [];
    if (r.cond && zt) parts.push(t('next_hours', { v: zt.charAt(0).toLowerCase() + zt.slice(1) }));
    if (r.feels !== null && !hidden('feels')) parts.push(t('feels', { v: fmtU('temp', r.feels) }));
    // only once the day has a separate low and high
    if (day.temp_max !== null && day.temp_max !== undefined && day.temp_max_ts !== day.temp_min_ts) parts.push(t('today_range', { lo: fmtU('temp', day.temp_min), lot: time(day.temp_min_ts), hi: fmtU('temp', day.temp_max), hit: time(day.temp_max_ts) }));
    $('#nowsub').textContent = parts.join(' ');
    $('#stale').innerHTML = d.age > (WX.S.stale || 600) ? `<span class="stale">${esc(t('stale', { t: when(r.ts) }))}</span>` : '';

    const bfNow = r.gust !== null ? beaufort(r.gust) : 0, bfMax = day.gust_max !== null && day.gust_max !== undefined ? beaufort(day.gust_max) : null;
    const pt = d.press_3h;
    const ptext = pt === null ? '' : Math.abs(pt) < 0.5 ? t('p_steady') : pt > 0 ? t('p_rising', { v: fmtU('pdelta', pt) }) : t('p_falling', { v: fmtU('pdelta', -pt) });
    const range = (k, lo, lot, hi, hit) => (lo === null || lo === undefined ? '' : esc(t('range_at', { lo: fmt(k, lo), lot: time(lot), hi: fmt(k, hi), hit: time(hit) })));
    const windSub = r.wind !== null && r.wind < 1 ? t('calm') : t('from_dir', { d: r.wdir !== null ? dirName(r.wdir) : '—', b: beaufort(r.wind || 0) });
    const uvc = r.uv !== null ? t('uv_cat')[uvCat(r.uv)] : '';

    // tiles for measurements the station has (station.config.js "hide" leaves some out)
    $('#tiles').innerHTML = [
      tile(t('wind'), fmt('wind', r.wind), unit('wind'), esc(windSub), '', inst.compass(r.wdir)),
      !hidden('gust') && tile(t('gust'), fmt('wind', r.gust), unit('wind'), '', day.gust_max != null ? esc(t('strongest_at', { v: fmtU('wind', day.gust_max), t: time(day.gust_max_ts) })) : '', inst.beaufort(bfNow, bfMax), true),
      tile(t('press'), fmt('press', r.press), unit('press'), esc(ptext), '', inst.barometer(r.press)),
      tile(t('rh'), n(r.rh), '%', '', range('rh', day.rh_min, day.rh_min_ts, day.rh_max, day.rh_max_ts), inst.drop(r.rh)),
      !hidden('dew') && tile(t('dew'), fmt('temp', r.dew), unit('temp'), '', range('temp', day.dew_min, day.dew_min_ts, day.dew_max, day.dew_max_ts), inst.comfort(r.dew), true),
      !hidden('rain') && tile(t('rain_today'), fmt('rain', r.rain_day), unit('rain'), '', esc((r.rain_rate > 0 ? t('raining', { v: fmtU('rate', r.rain_rate) }) : t('not_raining')) + (day.rr_max > 0 ? ' ' + t('heaviest', { v: fmtU('rate', day.rr_max), t: time(day.rr_max_ts) }) : '')), inst.gauge(r.rain_day)),
      !hidden('uv') && tile(t('uv'), n(r.uv), '', esc(uvc), day.uv_max != null ? esc(t('highest_at', { v: n(day.uv_max), t: time(day.uv_max_ts) })) : '', inst.uv(r.uv, day.uv_max), true),
      !hidden('light') && tile(WX.UN.light === 'wm2' ? t('solar') : t('lux'), fmt('light', r.lux), unit('light'), '', day.lux_max != null ? esc(t('highest_f_at', { v: fmtU('light', day.lux_max), t: time(day.lux_max_ts) })) : '', inst.light(r.lux), true),
    ].filter(Boolean).join('');
  }

  // ---------- highs and lows ----------
  const PERIODS = [['today', 'p_today'], ['7d', 'p_7d'], ['month', 'p_month'], ['year', 'p_year'], ['all', 'p_all']];
  let period = 'today', year = String(new Date().getFullYear());

  function periodButtons() {
    const years = [];
    const y0 = firstDay ? +firstDay.slice(0, 4) : new Date().getFullYear();
    for (let y = new Date().getFullYear(); y >= y0; y--) years.push(y);
    $('#periods').innerHTML = PERIODS.map(([id, k]) => `<button type="button" data-p="${id}" aria-pressed="${id === period}">${esc(t(k))}</button>`).join('')
      + (period === 'year' && years.length > 1 ? `<select id="year" aria-label="${esc(t('year'))}">${years.map((y) => `<option${String(y) === year ? ' selected' : ''}>${y}</option>`).join('')}</select>` : '');
    $('#periods').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { period = b.dataset.p; loadExtremes(); }));
    const sel = $('#year');
    if (sel) sel.addEventListener('change', () => { year = sel.value; loadExtremes(); });
  }

  async function loadExtremes() {
    periodButtons();
    let d;
    try { d = await api(`/api/extremes?period=${period}&year=${year}`); } catch (e) { $('#ext').innerHTML = `<div>${esc(t('error'))}</div>`; return; }
    const it = d.items, today = period === 'today';
    const at = (x) => (!x || x.v === 0 ? '' : today ? t('at', { t: time(x.t) }) : `${WX.date(x.t)}, ${time(x.t)}`);
    const cell = (k, x, kind, cls) => `<div><div class="lbl">${esc(t(k))}</div><div><span class="v" style="color:var(--${cls || 'ink'})">${x ? fmt(kind, x.v) : '—'}</span> <span class="unit">${esc(unit(kind))}</span></div><div class="note">${esc(at(x))}</div></div>`;
    const since = d.data_from && !today ? t('since_short', { d: WX.dayLabel(d.data_from) }) : '';
    const sinceCell = `<div><div class="note">${firstDay ? esc(t('since', { d: WX.dayLabel(firstDay) })) : ''}</div></div>`;
    const rainCell = `<div><div class="lbl">${esc(t('x_rain'))}</div><div><span class="v" style="color:var(--cool)">${fmt('rain', d.rain)}</span> <span class="unit">${esc(unit('rain'))}</span></div><div class="note">${esc(today ? '' : t('x_rain_days', { v: fmtU('rain', 0.2) }) + ': ' + (d.rain_days || 0))}${since && !today ? ', ' + esc(since) : ''}</div></div>`;
    // four per row on a computer: temperatures, gust and the note on top; pressures and rain below
    $('#ext').innerHTML = [
      cell('x_temp_max', it.temp_max, 'temp', 'warm'),
      cell('x_temp_min', it.temp_min, 'temp', 'cool'),
      hidden('gust') ? cell('x_wind_max', it.wind_max, 'wind') : cell('x_gust_max', it.gust_max, 'wind'),
      sinceCell,
      cell('x_press_max', it.press_max, 'press'),
      cell('x_press_min', it.press_min, 'press'),
      hidden('rain') ? '<div></div>' : cell('x_rr_max', it.rr_max, 'rate', 'cool'),
      hidden('rain') ? '<div></div>' : rainCell,
    ].join('');
  }

  async function loadNow() {
    try { render(await api('/api/now')); } catch (e) { $('#when').textContent = t('error'); }
  }

  // ---------- forecast ----------
  const wday = new Intl.DateTimeFormat(loc, { timeZone: WX.S.timezone, weekday: 'long' });
  async function loadForecast() {
    let d;
    try { d = await api('/api/forecast'); } catch (e) { return; }
    if (!d.hourly.length && !d.daily.length) { $('#fcpanel').hidden = true; return; }
    $('#fcpanel').hidden = false;
    if (d.source === 'open-meteo') $('#fccredit').innerHTML = `<a href="https://open-meteo.com/">Open-Meteo.com</a>`;
    const pp = (f) => (f.pp > 0 ? `${n(f.pp)} %` : f.p > 0 ? fmtU('rain', f.p) : '');
    $('#hourly').innerHTML = d.hourly.map((f) => `<div><span class="h">${esc(time(f.t))}</span>${icon(f.c)}<span class="tp">${fmt('temp', f.temp, 0)}°</span><span class="pp">${esc(pp(f))}</span></div>`).join('');
    const today = WX.dayOf(Date.now() / 1000), tom = WX.dayOf(Date.now() / 1000 + 86400);
    const dname = (ts) => { const k = WX.dayOf(ts); if (k === today) return t('today'); if (k === tom) return t('tomorrow'); const s = wday.format(new Date(ts * 1000)); return s.charAt(0).toUpperCase() + s.slice(1); };
    $('#daily').innerHTML = d.daily.map((f) => `<div><span class="d">${esc(dname(f.t))}</span>${icon(f.c)}<span class="c">${esc(condLabel(f.c))}</span><span class="hl"><b>${fmt('temp', f.temp, 0)}°</b><span>${fmt('temp', f.lo, 0)}°</span></span><span class="pp">${esc([f.pp > 0 ? n(f.pp) + ' %' : '', f.p > 0 ? fmtU('rain', f.p) : ''].filter(Boolean).join(', '))}</span></div>`).join('');
  }

  // keep the sun and moon lines in step with the picture
  document.addEventListener('sky', (e) => sunMoon(e.detail));

  loadNow().then(loadExtremes);
  loadForecast();
  setInterval(loadForecast, 15 * 60000);
  setInterval(loadNow, 60000);
  setInterval(() => { if (period === 'today') loadExtremes(); }, 5 * 60000);
})();
