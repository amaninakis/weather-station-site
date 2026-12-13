// Davis WeatherLink (weatherlink.com): your station's current conditions, via the v2 API.
// Settings: source: { type: "weatherlink", station: 123456 }   (the station id; see docs/DATA-SOURCES.md)
// Secrets:  npx wrangler secret put WEATHERLINK_API_KEY
//           npx wrangler secret put WEATHERLINK_API_SECRET
//           (weatherlink.com > Account > Generate v2 Key)
// The current-conditions record differs by console (WeatherLink Live, Console, EnviroMonitor, Vantage + WeatherLinkIP),
// so the fields are looked up by their known names across all sensors of the station.
import { num, fromImperial } from "../derive.js";

export const name = "weatherlink";

export async function pull(env, src) {
  if (!env.WEATHERLINK_API_KEY || !env.WEATHERLINK_API_SECRET || !src.station) throw new Error("weatherlink: set source.station and the WEATHERLINK_API_KEY and WEATHERLINK_API_SECRET secrets");
  const url = `${env.WEATHERLINK_BASE || "https://api.weatherlink.com"}/v2/current/${encodeURIComponent(src.station)}?api-key=${encodeURIComponent(env.WEATHERLINK_API_KEY)}`;
  const res = await fetch(url, { headers: { "X-Api-Secret": env.WEATHERLINK_API_SECRET, accept: "application/json" } });
  if (!res.ok) throw new Error(`weatherlink: HTTP ${res.status}`);
  const j = await res.json();
  // merge the latest record of every sensor; outdoor (ISS) sensors first so indoor values don't win
  const recs = (j.sensors || []).map((s) => (s.data && s.data[0]) || {}).sort((a, b) => ("temp" in b || "temp_out" in b) - ("temp" in a || "temp_out" in a));
  const g = (...names) => { for (const r of recs) for (const n of names) { const v = num(r[n]); if (v !== null) return v; } return null; };
  const ts = g("ts");
  if (ts === null) return null;
  // rain in mm where the record has it, otherwise inches
  const rateMm = g("rain_rate_last_mm", "rain_rate_mm"), dayMm = g("rainfall_day_mm", "rain_day_mm");
  const r = fromImperial({
    temp: g("temp", "temp_out"), dew: g("dew_point"), rh: g("hum", "hum_out"),
    press: g("bar_sea_level", "bar"),
    wind: g("wind_speed_last", "wind_speed"), gust: g("wind_speed_hi_last_10_min", "wind_gust_10_min"), wdir: g("wind_dir_last", "wind_dir"),
    rain_rate: rateMm === null ? g("rain_rate_last_in", "rain_rate_in") : null, rain_day: dayMm === null ? g("rainfall_day_in", "rain_day_in") : null,
    uv: g("uv_index", "uv"), solar: g("solar_rad"),
  });
  if (rateMm !== null) r.rain_rate = rateMm;
  if (dayMm !== null) r.rain_day = dayMm;
  return { ts, reading: r };
}
