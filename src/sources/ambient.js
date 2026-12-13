// Ambient Weather (ambientweather.net): your station's latest readings.
// Settings: source: { type: "ambient", mac: "AA:BB:CC:DD:EE:FF" }   (mac only needed if you have several devices)
// Secrets:  npx wrangler secret put AMBIENT_APPLICATION_KEY
//           npx wrangler secret put AMBIENT_API_KEY
//           (ambientweather.net > Account > API Keys; create both)
import { num, fromImperial } from "../derive.js";

export const name = "ambient";

export async function pull(env, src) {
  if (!env.AMBIENT_APPLICATION_KEY || !env.AMBIENT_API_KEY) throw new Error("ambient: set the AMBIENT_APPLICATION_KEY and AMBIENT_API_KEY secrets");
  const q = new URLSearchParams({ applicationKey: env.AMBIENT_APPLICATION_KEY, apiKey: env.AMBIENT_API_KEY });
  const res = await fetch(`${env.AMBIENT_BASE || "https://rt.ambientweather.net"}/v1/devices?${q}`);
  if (!res.ok) throw new Error(`ambient: HTTP ${res.status}`);
  const list = await res.json();
  const dev = (Array.isArray(list) ? list : []).find((x) => !src.mac || String(x.macAddress).toLowerCase() === String(src.mac).toLowerCase());
  if (!dev || !dev.lastData) return null;
  const d = dev.lastData;
  return {
    ts: Math.floor(num(d.dateutc) / 1000),
    reading: fromImperial({
      temp: num(d.tempf), feels: num(d.feelsLike), dew: num(d.dewPoint), rh: num(d.humidity), press: num(d.baromrelin),
      wind: num(d.windspeedmph), gust: num(d.windgustmph), wdir: num(d.winddir),
      // Ambient has no rain rate; the last hour's rain is close enough
      rain_rate: num(d.hourlyrainin), rain_day: num(d.dailyrainin), uv: num(d.uv), solar: num(d.solarradiation),
    }),
  };
}
