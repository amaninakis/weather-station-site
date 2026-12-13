// Ecowitt cloud (ecowitt.net): your station's latest readings, via the API v3.
// Settings: source: { type: "ecowitt-cloud", mac: "AA:BB:CC:DD:EE:FF", rain: "piezo" }   (rain is optional)
// Secrets:  npx wrangler secret put ECOWITT_APPLICATION_KEY
//           npx wrangler secret put ECOWITT_API_KEY
//           (ecowitt.net > User Profile > Private center > API keys)
import { num } from "../derive.js";

export const name = "ecowitt-cloud";

export async function pull(env, src) {
  if (!env.ECOWITT_APPLICATION_KEY || !env.ECOWITT_API_KEY || !src.mac) throw new Error("ecowitt-cloud: set source.mac and the ECOWITT_APPLICATION_KEY and ECOWITT_API_KEY secrets");
  const q = new URLSearchParams({
    application_key: env.ECOWITT_APPLICATION_KEY, api_key: env.ECOWITT_API_KEY, mac: src.mac, call_back: "all",
    // metric units: °C, hPa, km/h, mm, W/m²
    temp_unitid: "1", pressure_unitid: "3", wind_speed_unitid: "7", rainfall_unitid: "12", solar_irradiance_unitid: "16",
  });
  const res = await fetch(`${env.ECOWITT_BASE || "https://api.ecowitt.net"}/api/v3/device/real_time?${q}`);
  if (!res.ok) throw new Error(`ecowitt-cloud: HTTP ${res.status}`);
  const j = await res.json();
  if (j.code !== 0 || !j.data) throw new Error(`ecowitt-cloud: ${j.msg || "no data"} (code ${j.code})`);
  const d = j.data, v = (o) => (o ? num(o.value) : null);
  const out = d.outdoor || {}, wind = d.wind || {}, sol = d.solar_and_uvi || {};
  const trad = d.rainfall || {}, piezo = d.rainfall_piezo || {};
  const rain = src.rain === "piezo" ? (d.rainfall_piezo ? piezo : trad) : (d.rainfall ? trad : piezo);
  return {
    ts: num(out.temperature && out.temperature.time) || num(j.time),
    reading: {
      temp: v(out.temperature), feels: v(out.feels_like), dew: v(out.dew_point), rh: v(out.humidity),
      press: v(d.pressure && d.pressure.relative),
      wind: v(wind.wind_speed), gust: v(wind.wind_gust), wdir: v(wind.wind_direction),
      rain_rate: v(rain.rain_rate), rain_day: v(rain.daily), uv: v(sol.uvi), solar: v(sol.solar),
    },
  };
}
