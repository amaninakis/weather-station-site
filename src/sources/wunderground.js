// Weather Underground: your station's latest observation, via the PWS API.
// Settings: source: { type: "wunderground", station: "IATHEN123" }
// Secret:   npx wrangler secret put WU_API_KEY   (wunderground.com > My Profile > API Keys)
import { num } from "../derive.js";

export const name = "wunderground";

export async function pull(env, src) {
  const station = src.station || env.WU_STATION;
  if (!env.WU_API_KEY || !station) throw new Error("wunderground: set source.station and the WU_API_KEY secret");
  const url = `${env.WU_BASE || "https://api.weather.com"}/v2/pws/observations/current?stationId=${encodeURIComponent(station)}`
    + `&format=json&units=m&numericPrecision=decimal&apiKey=${encodeURIComponent(env.WU_API_KEY)}`;
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (res.status === 204) return null; // no observation in the last hour
  if (!res.ok) throw new Error(`wunderground: HTTP ${res.status}`);
  const o = ((await res.json()).observations || [])[0];
  if (!o || !o.metric) return null;
  const m = o.metric, temp = num(m.temp);
  // the API gives heat index and wind chill; use whichever applies
  const feels = temp === null ? null : temp >= 26 ? num(m.heatIndex) ?? temp : temp <= 10 ? num(m.windChill) ?? temp : temp;
  return {
    ts: o.epoch,
    reading: {
      temp, feels, dew: num(m.dewpt), rh: num(o.humidity), press: num(m.pressure),
      wind: num(m.windSpeed), gust: num(m.windGust), wdir: num(o.winddir),
      rain_rate: num(m.precipRate), rain_day: num(m.precipTotal), uv: num(o.uv), solar: num(o.solarRadiation),
    },
  };
}
