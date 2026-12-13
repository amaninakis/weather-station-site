// Weather station site: one Cloudflare Worker serving the API (/api/*), the station settings (/station.js)
// and the static site (public/). Licensed under the GNU GPL v3 or later.

import FILE_CONFIG from "../station.config.js";
import { FIELDS, complete, hasReadings } from "./derive.js";
import { fromJson, fromImperialFields } from "./sources/push.js";
import { PULL } from "./sources/index.js";
import { cond, slim, openMeteo } from "./forecast.js";

// Settings: station.config.js, with optional overrides from a STATION variable in wrangler.toml
// (handy for running a second station from the same code).
let CONFIG = FILE_CONFIG;
const TZ = () => CONFIG.timezone || "UTC";
const pick = (o) => (o && typeof o === "object" ? o[(CONFIG.languages || ["en"])[0]] || Object.values(o)[0] : o) || "";

const HM = ["temp", "feels", "dew", "rh", "press", "wind", "gust", "uv", "lux"]; // hourly metrics
// [daily column, reading field, "max" | "min"]
const EXTREMES = [
  ["temp_max", "temp", "max"], ["temp_min", "temp", "min"],
  ["dew_max", "dew", "max"], ["dew_min", "dew", "min"],
  ["rh_max", "rh", "max"], ["rh_min", "rh", "min"],
  ["press_max", "press", "max"], ["press_min", "press", "min"],
  ["wind_max", "wind", "max"], ["gust_max", "gust", "max"],
  ["rr_max", "rain_rate", "max"], ["uv_max", "uv", "max"], ["lux_max", "lux", "max"],
];
const SERIES_METRICS = [...HM, "rain"];

// ---------- time helpers (days follow the station's time zone) ----------
let dayFmt, partsFmt;
function setupTime() {
  dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ(), year: "numeric", month: "2-digit", day: "2-digit" });
  partsFmt = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ(), hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
}
setupTime();
const localDay = (ts) => dayFmt.format(new Date(ts * 1000));
function tzOffset(ts) {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(ts * 1000)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) / 1000 - ts;
}
function localMidnight(day) {
  const [y, m, d] = day.split("-").map(Number);
  const u = Date.UTC(y, m - 1, d) / 1000;
  return u - tzOffset(u);
}
function addDays(day, n) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
const isDay = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const nowSec = () => Math.floor(Date.now() / 1000);

// ---------- responses ----------
function json(data, status = 200, maxAge = 0) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": maxAge ? `public, max-age=${maxAge}` : "no-store",
      "access-control-allow-origin": "*",
    },
  });
}
const text = (s, status = 200) => new Response(s, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
const bad = (msg) => json({ error: msg }, 400);

// constant-time comparison of the ingest token
function tokenOk(env, given) {
  const want = env.INGEST_TOKEN;
  if (!want || typeof given !== "string" || given.length !== want.length) return false;
  let d = 0;
  for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ given.charCodeAt(i);
  return d === 0;
}
const bearer = (request) => (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");

// ---------- storing readings ----------
// Saves a reading from any source. The sky condition comes with Home Assistant pushes, otherwise from the
// Open-Meteo current condition when that forecast is on.
async function save(env, raw, ts, forecastText, condition) {
  const r = complete(raw);
  if (!hasReadings(r)) return null;
  let c = cond(condition);
  if (!c && CONFIG.forecast === "open-meteo") {
    const m = await env.DB.prepare("SELECT v FROM meta WHERE k = 'om_cond'").first();
    c = m ? cond(m.v) : null;
  }
  const t = Math.floor(ts) - (Math.floor(ts) % 60);
  return storeReading(env, r, t, forecastText, c);
}

async function ingestJson(request, env) {
  if (!tokenOk(env, bearer(request))) return json({ error: "unauthorized" }, 401);
  let body;
  try { body = await request.json(); } catch { return bad("bad json"); }
  const forecast = typeof body.forecast === "string" && !["unknown", "unavailable", ""].includes(body.forecast) ? body.forecast.slice(0, 200) : null;
  const ts = await save(env, fromJson(body), nowSec(), forecast, body.condition);
  return ts === null ? bad("no readings") : json({ ok: true, ts, day: localDay(ts) });
}

// Ecowitt protocol: POST form body; the token is the last part of the path
async function ingestEcowitt(request, env, token) {
  if (!tokenOk(env, token)) return text("unauthorized", 401);
  let form;
  try { form = await request.formData(); } catch { return text("bad form", 400); }
  if (env.ECOWITT_PASSKEY && form.get("PASSKEY") !== env.ECOWITT_PASSKEY) return text("unknown station", 403);
  const ts = await save(env, fromImperialFields(form, (CONFIG.source || {}).rain), nowSec(), null, null);
  return ts === null ? text("no readings", 400) : text("success");
}

// Weather Underground protocol: GET query; the token is the last part of the path or the PASSWORD field
async function ingestWu(request, env, url, token) {
  const q = url.searchParams;
  if (!tokenOk(env, token || q.get("PASSWORD") || q.get("PASSKEY") || "")) return text("unauthorized", 401);
  const ts = await save(env, fromImperialFields(q, (CONFIG.source || {}).rain), nowSec(), null, null);
  return ts === null ? text("no readings", 400) : text("success");
}

// Saves one reading and updates the hourly and daily rollups. ts = unix seconds at the minute.
async function storeReading(env, r, ts, forecast, condition) {
  const hour = ts - (ts % 3600);
  const day = localDay(ts);
  const stmts = [];
  stmts.push(env.DB.prepare(
    `INSERT OR REPLACE INTO readings (ts,${FIELDS.join(",")},forecast,cond) VALUES (?,${FIELDS.map(() => "?").join(",")},?,?)`
  ).bind(ts, ...FIELDS.map((f) => r[f]), forecast, condition));

  // hourly: count, sum, min, max per metric
  const hCols = ["hour", "rain_day_max"], hVals = [hour, r.rain_day];
  const hSets = ["rain_day_max=CASE WHEN excluded.rain_day_max IS NULL THEN rain_day_max WHEN rain_day_max IS NULL OR excluded.rain_day_max>rain_day_max THEN excluded.rain_day_max ELSE rain_day_max END"];
  for (const m of HM) {
    const v = r[m];
    hCols.push(`${m}_n`, `${m}_sum`, `${m}_min`, `${m}_max`);
    hVals.push(v === null ? 0 : 1, v, v, v);
    hSets.push(
      `${m}_n=${m}_n+excluded.${m}_n`,
      `${m}_sum=CASE WHEN excluded.${m}_sum IS NULL THEN ${m}_sum ELSE COALESCE(${m}_sum,0)+excluded.${m}_sum END`,
      `${m}_min=CASE WHEN excluded.${m}_min IS NULL THEN ${m}_min WHEN ${m}_min IS NULL OR excluded.${m}_min<${m}_min THEN excluded.${m}_min ELSE ${m}_min END`,
      `${m}_max=CASE WHEN excluded.${m}_max IS NULL THEN ${m}_max WHEN ${m}_max IS NULL OR excluded.${m}_max>${m}_max THEN excluded.${m}_max ELSE ${m}_max END`,
    );
  }
  stmts.push(env.DB.prepare(
    `INSERT INTO hourly (${hCols.join(",")}) VALUES (${hCols.map(() => "?").join(",")}) ON CONFLICT(hour) DO UPDATE SET ${hSets.join(",")}`
  ).bind(...hVals));

  // daily: extremes with timestamps
  const dCols = ["day", "temp_n", "temp_sum", "rain_day"];
  const dVals = [day, r.temp === null ? 0 : 1, r.temp, r.rain_day];
  const dSets = [
    "temp_n=temp_n+excluded.temp_n",
    "temp_sum=CASE WHEN excluded.temp_sum IS NULL THEN temp_sum ELSE COALESCE(temp_sum,0)+excluded.temp_sum END",
    // rain_day follows the latest value: the station's daily counter only grows during a day
    "rain_day=COALESCE(excluded.rain_day,rain_day)",
  ];
  for (const [col, field, kind] of EXTREMES) {
    const op = kind === "max" ? ">" : "<";
    dCols.push(col, `${col}_ts`);
    dVals.push(r[field], r[field] === null ? null : ts);
    const better = `(excluded.${col} IS NOT NULL AND (${col} IS NULL OR excluded.${col}${op}${col}))`;
    dSets.push(`${col}_ts=CASE WHEN ${better} THEN excluded.${col}_ts ELSE ${col}_ts END`);
    dSets.push(`${col}=CASE WHEN ${better} THEN excluded.${col} ELSE ${col} END`);
  }
  stmts.push(env.DB.prepare(
    `INSERT INTO daily (${dCols.join(",")}) VALUES (${dCols.map(() => "?").join(",")}) ON CONFLICT(day) DO UPDATE SET ${dSets.join(",")}`
  ).bind(...dVals));

  await env.DB.batch(stmts);
  return ts;
}


// ---------- station settings for the browser ----------
const safeName = (s) => typeof s === "string" && /^[a-z0-9-]+$/i.test(s);

// /station.js: the public settings, the language files and the scene, in one script
async function stationJs(request, env) {
  const c = CONFIG, origin = new URL(request.url).origin;
  const langs = (c.languages || ["en"]).filter(safeName);
  const scene = safeName(c.scene) ? c.scene : "default";
  const mail = String(env.CONTACT_EMAIL || "").split("@");
  const pub = {
    id: c.id, lat: c.lat, lon: c.lon, timezone: TZ(), languages: langs, units: c.units || {}, hide: c.hide || [],
    name: c.name, place: c.place, model: c.model, where: c.where, every: c.every || 1, stale: c.stale || 600,
    about: c.about, licence: c.licence || null, credit: c.credit, forecast: c.forecast || "none", scene,
    source: (c.source || {}).type || "push",
    // the contact address is sent in two parts so it never appears whole in the page source
    email: mail.length === 2 ? { user: mail[0], host: mail[1] } : null,
  };
  const files = [...langs.map((l) => `/lang/${l}.js`), "/scenes/default.js", ...(scene !== "default" ? [`/scenes/${scene}.js`] : [])];
  const parts = await Promise.all(files.map(async (f) => {
    const r = await env.ASSETS.fetch(new Request(origin + f));
    return r.ok ? `// ${f}\n${await r.text()}` : `console.warn(${JSON.stringify("missing " + f)});`;
  }));
  const js = `window.STATION = ${JSON.stringify(pub)};\n`
    + "window.WX_LANGS = {}; window.WX_SCENES = {};\n"
    + "function WX_LANG(code, strings) { window.WX_LANGS[code] = strings; }\n"
    + "function WX_SCENE(scene) { window.WX_SCENES[scene.id] = scene; }\n"
    + parts.join("\n");
  return new Response(js, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "public, max-age=300" } });
}

// Puts the station's name into page titles and headers before the page leaves the server.
async function stationPage(request, env) {
  const resp = await env.ASSETS.fetch(request);
  const type = resp.headers.get("content-type") || "";
  if (!type.includes("text/html")) return resp;
  const c = CONFIG, langs = c.languages || ["en"];
  const by = (o, l) => (o && typeof o === "object" ? o[l] || o[langs[0]] : o) || "";
  const names = [...new Set(langs.map((l) => by(c.name, l)))].filter(Boolean);
  const places = [...new Set(langs.map((l) => by(c.place, l)))].filter(Boolean);
  const setText = (txt) => ({ element(el) { el.setInnerContent(txt); } });
  return new HTMLRewriter()
    .on("html", { element(el) { el.setAttribute("lang", langs[0]); } })
    .on("title", { element(el) { el.setInnerContent(`${names.join(" · ")} · ${by(c.place, langs[0])}`); } })
    .on('meta[name="description"]', { element(el) { el.setAttribute("content", places.join(" · ")); } })
    .on('[data-i18n="brand"]', setText(by(c.name, langs[0])))
    .on('[data-i18n="place"]', setText(by(c.place, langs[0])))
    .transform(resp);
}

// ---------- scheduled work (every 5 minutes) ----------
async function pullSource(env) {
  const src = CONFIG.source || {};
  const mod = PULL[src.type];
  if (!mod) return `source: ${src.type || "push"} (nothing to fetch)`;
  const got = await mod.pull(env, src);
  if (!got || !got.ts) return `${mod.name}: nothing new`;
  const key = `last_${mod.name}`;
  const last = await env.DB.prepare("SELECT v FROM meta WHERE k = ?").bind(key).first();
  const t = Math.floor(got.ts) - (Math.floor(got.ts) % 60);
  if (last && +last.v >= t) return `${mod.name}: no new observation`;
  const stored = await save(env, got.reading, t, null, null);
  await env.DB.prepare("INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)").bind(key, String(t)).run();
  return `${mod.name}: stored ${stored}`;
}

async function pullForecast(env, force) {
  if (CONFIG.forecast !== "open-meteo") return `forecast: ${CONFIG.forecast || "none"} (nothing to fetch)`;
  const prev = await env.DB.prepare("SELECT ts FROM forecast WHERE id = 1").first();
  if (!force && prev && nowSec() - prev.ts < 29 * 60) return "open-meteo: fresh";
  const f = await openMeteo(env, CONFIG);
  await env.DB.batch([
    env.DB.prepare("INSERT OR REPLACE INTO forecast (id, ts, data) VALUES (1, ?, ?)").bind(nowSec(), JSON.stringify({ hourly: f.hourly, daily: f.daily, source: "open-meteo" })),
    env.DB.prepare("INSERT OR REPLACE INTO meta (k, v) VALUES ('om_cond', ?)").bind(f.current || ""),
  ]);
  return `open-meteo: ${f.hourly.length} hours, ${f.daily.length} days, now ${f.current}`;
}

async function runJobs(env, force) {
  const out = [];
  for (const job of [() => pullForecast(env, force), () => pullSource(env)]) {
    try { out.push(await job()); } catch (e) { out.push(String(e.message || e)); }
  }
  return out;
}

// ---------- forecast pushed by Home Assistant ----------
async function forecastIn(request, env) {
  if (!tokenOk(env, bearer(request))) return json({ error: "unauthorized" }, 401);
  let body;
  try { body = await request.json(); } catch { return bad("bad json"); }
  const imp = body.units === "imperial";
  const data = { hourly: slim(body.hourly, 48, imp), daily: slim(body.daily, 10, imp) };
  if (!data.hourly.length && !data.daily.length) return bad("no forecast entries");
  await env.DB.prepare("INSERT OR REPLACE INTO forecast (id, ts, data) VALUES (1, ?, ?)").bind(nowSec(), JSON.stringify(data)).run();
  return json({ ok: true, hourly: data.hourly.length, daily: data.daily.length });
}

async function forecastOut(env) {
  const row = await env.DB.prepare("SELECT ts, data FROM forecast WHERE id = 1").first();
  if (!row) return json({ ts: null, hourly: [], daily: [] });
  const d = JSON.parse(row.data), t = nowSec(), today = localDay(t);
  return json({
    ts: row.ts,
    source: d.source || null,
    hourly: d.hourly.filter((f) => f.t >= t - 3600).slice(0, 24),
    daily: d.daily.filter((f) => localDay(f.t) >= today).slice(0, 7),
  });
}

// ---------- read endpoints ----------
async function firstDay(env) {
  const row = await env.DB.prepare("SELECT MIN(day) AS d FROM daily").first();
  return row && row.d;
}

async function now(env) {
  const t = nowSec();
  const latest = await env.DB.prepare("SELECT * FROM readings ORDER BY ts DESC LIMIT 1").first();
  if (!latest) return json({ now: null });
  const back = (secs, col) => env.DB.prepare(
    `SELECT ${col} AS v, ts FROM readings WHERE ts <= ? AND ts >= ? AND ${col} IS NOT NULL ORDER BY ts DESC LIMIT 1`
  ).bind(latest.ts - secs, latest.ts - secs - 1800);
  const [today, p3, t1, fd] = await Promise.all([
    env.DB.prepare("SELECT * FROM daily WHERE day = ?").bind(localDay(latest.ts)).first(),
    back(3 * 3600, "press").first(),
    back(3600, "temp").first(),
    firstDay(env),
  ]);
  return json({
    server_ts: t,
    now: latest,
    age: t - latest.ts,
    today,
    press_3h: p3 ? latest.press - p3.v : null,
    temp_1h: t1 ? latest.temp - t1.v : null,
    first_day: fd,
  });
}

function periodRange(period, year, today, first) {
  switch (period) {
    case "today": return [today, today];
    case "7d": return [addDays(today, -6), today];
    case "month": return [today.slice(0, 8) + "01", today];
    case "year": { const y = /^\d{4}$/.test(year || "") ? year : today.slice(0, 4); return [`${y}-01-01`, `${y}-12-31`]; }
    case "all": return [first || today, today];
    default: return null;
  }
}

async function extremes(url, env) {
  const today = localDay(nowSec());
  const first = await firstDay(env);
  const range = periodRange(url.searchParams.get("period") || "today", url.searchParams.get("year"), today, first);
  if (!range) return bad("period must be today, 7d, month, year or all");
  const [from, to] = range;
  const stmts = EXTREMES.map(([col, , kind]) => env.DB.prepare(
    `SELECT ${col} AS v, ${col}_ts AS t FROM daily WHERE day BETWEEN ? AND ? AND ${col} IS NOT NULL ORDER BY ${col} ${kind === "max" ? "DESC" : "ASC"} LIMIT 1`
  ).bind(from, to));
  stmts.push(env.DB.prepare(
    "SELECT SUM(rain_day) AS rain, MIN(day) AS f, MAX(day) AS l, SUM(CASE WHEN rain_day >= 0.2 THEN 1 ELSE 0 END) AS rain_days FROM daily WHERE day BETWEEN ? AND ?"
  ).bind(from, to));
  const res = await env.DB.batch(stmts);
  const items = {};
  EXTREMES.forEach(([col], i) => { items[col] = res[i].results[0] || null; });
  const agg = res[EXTREMES.length].results[0] || {};
  return json({ from, to, data_from: agg.f, items, rain: agg.rain, rain_days: agg.rain_days, first_day: first });
}

function seriesBounds(url, firstTs) {
  const t = nowSec();
  const from = url.searchParams.get("from"), to = url.searchParams.get("to");
  if (isDay(from) && isDay(to)) {
    const a = localMidnight(from), b = localMidnight(addDays(to, 1)) - 1;
    return b > a ? [a, b] : null;
  }
  const spans = { "24h": 86400, "7d": 7 * 86400, "30d": 30 * 86400, "1y": 365 * 86400 };
  const range = url.searchParams.get("range") || "24h";
  if (range === "all") return [firstTs || t - 86400, t];
  return spans[range] ? [t - spans[range], t] : null;
}

async function series(url, env) {
  const metric = url.searchParams.get("metric") || "temp";
  if (!SERIES_METRICS.includes(metric)) return bad("unknown metric");
  const fr = await env.DB.prepare("SELECT MIN(ts) AS t FROM readings").first();
  const b = seriesBounds(url, fr && fr.t);
  if (!b) return bad("use range=24h|7d|30d|1y|all or from/to as YYYY-MM-DD");
  const [a, z] = b;
  const span = z - a;
  let res, rows;

  if (metric === "rain") {
    if (span <= 2 * 86400) {
      res = "5min";
      rows = (await env.DB.prepare(
        "SELECT (ts/300)*300 AS t, MAX(rain_day) AS a FROM readings WHERE ts BETWEEN ? AND ? AND rain_day IS NOT NULL GROUP BY ts/300 ORDER BY t"
      ).bind(a, z).all()).results;
    } else {
      res = "day";
      rows = (await env.DB.prepare("SELECT day, rain_day AS a FROM daily WHERE day BETWEEN ? AND ? ORDER BY day")
        .bind(localDay(a), localDay(z)).all()).results.map((r) => ({ t: localMidnight(r.day), a: r.a }));
    }
  } else if (span <= 2 * 86400) {
    res = "5min";
    const agg = metric === "gust" ? "MAX" : "AVG";
    rows = (await env.DB.prepare(
      `SELECT (ts/300)*300 AS t, ${agg}(${metric}) AS a, MIN(${metric}) AS lo, MAX(${metric}) AS hi FROM readings WHERE ts BETWEEN ? AND ? AND ${metric} IS NOT NULL GROUP BY ts/300 ORDER BY t`
    ).bind(a, z).all()).results;
  } else if (span <= 92 * 86400) {
    res = "hour";
    const mean = metric === "gust" ? `${metric}_max` : `${metric}_sum*1.0/${metric}_n`;
    rows = (await env.DB.prepare(
      `SELECT hour AS t, ${mean} AS a, ${metric}_min AS lo, ${metric}_max AS hi FROM hourly WHERE hour BETWEEN ? AND ? AND ${metric}_n > 0 ORDER BY hour`
    ).bind(a, z).all()).results;
  } else {
    res = "day";
    const off = tzOffset(z);
    const mean = metric === "gust" ? `MAX(${metric}_max)` : `SUM(${metric}_sum)*1.0/SUM(${metric}_n)`;
    rows = (await env.DB.prepare(
      `SELECT ((hour + ?)/86400)*86400 - ? AS t, ${mean} AS a, MIN(${metric}_min) AS lo, MAX(${metric}_max) AS hi FROM hourly WHERE hour BETWEEN ? AND ? AND ${metric}_n > 0 GROUP BY (hour + ?)/86400 ORDER BY t`
    ).bind(off, off, a, z, off).all()).results;
  }

  // summary
  let hi = null, lo = null, sum = 0, n = 0;
  for (const r of rows) {
    const h = r.hi ?? r.a, l = r.lo ?? r.a;
    if (h !== null && (hi === null || h > hi.v)) hi = { v: h, t: r.t };
    if (l !== null && (lo === null || l < lo.v)) lo = { v: l, t: r.t };
    if (r.a !== null) { sum += r.a; n++; }
  }
  const stats = metric === "rain" && res === "day"
    ? { total: sum, wettest: hi, rain_days: rows.filter((r) => r.a >= 0.2).length }
    : { hi, lo, mean: n ? sum / n : null };
  return json({ metric, res, from: a, to: z, points: rows, stats }, 200, res === "5min" ? 0 : 300);
}

async function monthly(env) {
  const rows = (await env.DB.prepare(
    `SELECT substr(day,1,7) AS month, COUNT(*) AS days,
      SUM(temp_sum)/NULLIF(SUM(temp_n),0) AS temp_mean, MAX(temp_max) AS temp_max, MIN(temp_min) AS temp_min,
      SUM(rain_day) AS rain, SUM(CASE WHEN rain_day >= 0.2 THEN 1 ELSE 0 END) AS rain_days,
      MAX(gust_max) AS gust_max, MAX(press_max) AS press_max, MIN(press_min) AS press_min
     FROM daily GROUP BY month ORDER BY month DESC LIMIT 120`
  ).all()).results;
  return json({ months: rows }, 200, 600);
}

function csvCell(v) {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function exportData(url, env) {
  const res = url.searchParams.get("res") || "daily";
  const format = url.searchParams.get("format") || "csv";
  const today = localDay(nowSec());
  let from = url.searchParams.get("from"), to = url.searchParams.get("to");
  if (!isDay(to)) to = today;
  if (!isDay(from)) from = res === "raw" ? addDays(to, -6) : "2000-01-01";
  if (from > to) return bad("from is after to");
  let rows;
  if (res === "raw") {
    if (localMidnight(to) - localMidnight(from) > 31 * 86400) return bad("raw export is limited to 31 days; use res=hourly for longer");
    rows = (await env.DB.prepare("SELECT * FROM readings WHERE ts BETWEEN ? AND ? ORDER BY ts")
      .bind(localMidnight(from), localMidnight(addDays(to, 1)) - 1).all()).results;
  } else if (res === "hourly") {
    const cols = HM.map((m) => `ROUND(${m}_sum/NULLIF(${m}_n,0),2) AS ${m}_mean, ${m}_min, ${m}_max`).join(", ");
    rows = (await env.DB.prepare(`SELECT hour AS ts, ${cols}, rain_day_max AS rain_day FROM hourly WHERE hour BETWEEN ? AND ? ORDER BY hour`)
      .bind(localMidnight(from), localMidnight(addDays(to, 1)) - 1).all()).results;
  } else if (res === "daily") {
    rows = (await env.DB.prepare("SELECT *, ROUND(temp_sum/NULLIF(temp_n,0),2) AS temp_mean FROM daily WHERE day BETWEEN ? AND ? ORDER BY day")
      .bind(from, to).all()).results.map(({ temp_sum, temp_n, ...r }) => r);
  } else return bad("res must be raw, hourly or daily");

  // add readable local time next to unix timestamps
  const local = (ts) => {
    const p = Object.fromEntries(partsFmt.formatToParts(new Date(ts * 1000)).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
  };
  rows = rows.map((r) => {
    const o = {};
    for (const [k, v] of Object.entries(r)) {
      o[k] = v;
      if ((k === "ts" || k.endsWith("_ts")) && typeof v === "number") o[k === "ts" ? "local_time" : k.replace(/ts$/, "local")] = local(v);
    }
    return o;
  });

  const name = `${CONFIG.id || "weather"}-${res}-${from}-${to}`;
  const licence = `${pick(CONFIG.credit) || CONFIG.id} data, ${(CONFIG.licence && CONFIG.licence.name) || "all rights reserved"}`;
  if (format === "json") {
    return new Response(JSON.stringify({ licence, from, to, res, rows }), {
      headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="${name}.json"`, "cache-control": "public, max-age=600" },
    });
  }
  const keys = rows.length ? Object.keys(rows[0]) : [];
  const csv = [`# ${licence}`, keys.join(","), ...rows.map((r) => keys.map((k) => csvCell(r[k])).join(","))].join("\n");
  return new Response(csv, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}.csv"`, "cache-control": "public, max-age=600" },
  });
}

// ---------- router ----------
async function route(request, env, url) {
  const p = url.pathname, m = request.method;
  if (p === "/api/ingest") return m === "POST" ? ingestJson(request, env) : json({ error: "POST only" }, 405);
  if (p.startsWith("/api/ecowitt/")) return m === "POST" ? ingestEcowitt(request, env, decodeURIComponent(p.slice(13))) : text("POST only", 405);
  if (p === "/api/wu" || p.startsWith("/api/wu/")) return ingestWu(request, env, url, p.length > 8 ? decodeURIComponent(p.slice(8)) : "");
  if (p === "/weatherstation/updateweatherstation.php") return ingestWu(request, env, url, "");
  if (p === "/api/forecast" && m === "POST") return forecastIn(request, env);
  if (p === "/api/pull" && m === "POST") {
    if (!tokenOk(env, bearer(request))) return json({ error: "unauthorized" }, 401);
    return json({ ok: true, result: await runJobs(env, true) });
  }
  if (m !== "GET") return json({ error: "GET only" }, 405);
  if (p === "/api/now") return now(env);
  if (p === "/api/forecast") return forecastOut(env);
  if (p === "/api/extremes") return extremes(url, env);
  if (p === "/api/series") return series(url, env);
  if (p === "/api/monthly") return monthly(env);
  if (p === "/api/export") return exportData(url, env);
  return json({ error: "not found" }, 404);
}

function configure(env) {
  if (env.STATION && !CONFIG.__merged) {
    const o = typeof env.STATION === "string" ? JSON.parse(env.STATION) : env.STATION;
    CONFIG = Object.assign({}, FILE_CONFIG, o, { __merged: true });
    setupTime();
  }
}

export default {
  async fetch(request, env, ctx) {
    configure(env);
    const url = new URL(request.url);
    if (url.pathname === "/station.js") return stationJs(request, env);
    const api = url.pathname.startsWith("/api/") || url.pathname.startsWith("/weatherstation/");
    if (!api) return stationPage(request, env);

    // Edge cache for heavier GET requests (works on a custom domain; ignored on workers.dev).
    const cache = caches.default;
    const cacheable = request.method === "GET" && ["/api/series", "/api/monthly", "/api/export"].includes(url.pathname);
    if (cacheable) {
      const hit = await cache.match(request);
      if (hit) return hit;
    }
    let resp;
    try {
      resp = await route(request, env, url);
    } catch (e) {
      console.error(e);
      return json({ error: "server error" }, 500);
    }
    if (cacheable && resp.ok && /max-age=\d+/.test(resp.headers.get("cache-control") || "")) {
      ctx.waitUntil(cache.put(request, resp.clone()));
    }
    return resp;
  },

  async scheduled(event, env, ctx) {
    configure(env);
    for (const line of await runJobs(env, false)) console.log(line);
  },
};

// exported for the tests in scripts/
export const _test = { save, localDay, localMidnight };
