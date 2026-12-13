// Forecasts: pushed by Home Assistant, or fetched from Open-Meteo.
// Stored as one JSON row; conditions use Home Assistant's names (sunny, rainy, ...), which the site draws.
import { num, fToC, mphToKmh, inToMm } from "./derive.js";

export const CONDS = ["clear-night", "cloudy", "exceptional", "fog", "hail", "lightning", "lightning-rainy", "partlycloudy",
  "pouring", "rainy", "snowy", "snowy-rainy", "sunny", "windy", "windy-variant"];
export const cond = (v) => (typeof v === "string" && CONDS.includes(v) ? v : null);

// Home Assistant weather.get_forecasts lists -> the site's short form
export function slim(list, max, imperial) {
  if (!Array.isArray(list)) return [];
  const T = imperial ? fToC : num, W = imperial ? mphToKmh : num, P = imperial ? inToMm : num;
  return list.slice(0, max).map((f) => {
    const t = Date.parse(f.datetime);
    return Number.isFinite(t) ? {
      t: Math.floor(t / 1000), c: cond(f.condition), temp: T(f.temperature), lo: T(f.templow),
      pp: num(f.precipitation_probability), p: P(f.precipitation), w: W(f.wind_speed), g: W(f.wind_gust_speed),
    } : null;
  }).filter(Boolean);
}

// WMO weather codes (Open-Meteo) -> conditions
export function wmo(code, day) {
  if (code === null || code === undefined) return null;
  if (code <= 1) return day ? "sunny" : "clear-night";
  if (code === 2) return "partlycloudy";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "rainy";
  if (code === 61 || code === 63 || code === 80 || code === 81) return "rainy";
  if (code === 65 || code === 82) return "pouring";
  if (code === 66 || code === 67) return "snowy-rainy";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snowy";
  if (code === 96 || code === 99) return "hail";
  if (code >= 95) return "lightning-rainy";
  return null;
}

// Open-Meteo: 48 hours and 8 days, plus the current condition for the sky picture
export async function openMeteo(env, cfg) {
  const q = new URLSearchParams({
    latitude: cfg.lat, longitude: cfg.lon, timezone: cfg.timezone, timeformat: "unixtime", forecast_days: "8", wind_speed_unit: "kmh",
    current: "weather_code,is_day",
    hourly: "temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum",
  });
  const res = await fetch(`${env.OM_BASE || "https://api.open-meteo.com"}/v1/forecast?${q}`);
  if (!res.ok) throw new Error(`open-meteo: HTTP ${res.status}`);
  const d = await res.json(), H = d.hourly, D = d.daily;
  const r1 = (v) => (num(v) === null ? null : Math.round(v * 10) / 10);
  const hourly = H.time.slice(0, 48).map((t, i) => ({ t, c: wmo(H.weather_code[i], H.is_day[i]), temp: r1(H.temperature_2m[i]), lo: null,
    pp: num(H.precipitation_probability[i]), p: num(H.precipitation[i]), w: num(H.wind_speed_10m[i]), g: num(H.wind_gusts_10m[i]) }));
  const daily = D.time.map((t, i) => ({ t, c: wmo(D.weather_code[i], 1), temp: num(D.temperature_2m_max[i]), lo: num(D.temperature_2m_min[i]),
    pp: num(D.precipitation_probability_max[i]), p: num(D.precipitation_sum[i]), w: null, g: null }));
  return { hourly, daily, current: d.current ? wmo(d.current.weather_code, d.current.is_day) : null };
}
