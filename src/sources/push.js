// Readings sent to the site by the station side (nothing on your network has to be reachable).
//
//   POST /api/ingest                  JSON, header "Authorization: Bearer <INGEST_TOKEN>" (Home Assistant, scripts)
//   POST /api/ecowitt/<INGEST_TOKEN>  Ecowitt "Customized" upload, Ecowitt protocol (form body)
//   GET  /api/wu/<INGEST_TOKEN>?...   Weather Underground upload protocol, used by Ecowitt and Ambient consoles
//                                     ("Wunderground" / "AmbientWeather" protocol), WeeWX, Meteobridge, Cumulus ...
//   GET  /weatherstation/updateweatherstation.php?ID=...&PASSWORD=<INGEST_TOKEN>&...
//                                     the same, for software where only the server name can be changed

import { num, fromImperial } from "../derive.js";

// JSON body. Field names are the site's own (see README). Add "units": "imperial" for °F, mph, inHg and inches.
export function fromJson(body) {
  const r = {};
  for (const k of ["temp", "feels", "dew", "rh", "press", "wind", "gust", "wdir", "rain_rate", "rain_day", "uv", "lux", "solar"]) r[k] = num(body[k]);
  return body.units === "imperial" ? fromImperial(r) : r;
}

// Ecowitt and Weather Underground protocols share most field names; both send US units.
// p: a URLSearchParams or FormData-like object with .get(); prefer: "piezo" | "traditional" | undefined
export function fromImperialFields(p, prefer) {
  const g = (...names) => { for (const n of names) { const v = num(p.get(n)); if (v !== null) return v; } return null; };
  const piezo = { rate: g("rrain_piezo"), day: g("drain_piezo") };
  // WU protocol "rainin" is rain over the last hour, which is close enough to a rate in in/h
  const trad = { rate: g("rainratein", "rainrate"), day: g("dailyrainin") };
  if (trad.rate === null) trad.rate = g("rainin", "hourlyrainin");
  const usePiezo = prefer === "piezo" ? piezo.day !== null || piezo.rate !== null : trad.day === null && trad.rate === null;
  const rain = usePiezo ? piezo : trad;
  return fromImperial({
    temp: g("tempf"), dew: g("dewptf"), feels: g("feelslikef", "feelslike"), rh: g("humidity"),
    press: g("baromrelin", "baromin"),
    wind: g("windspeedmph"), gust: g("windgustmph"), wdir: g("winddir"),
    rain_rate: rain.rate, rain_day: rain.day,
    uv: g("uv", "UV"), solar: g("solarradiation"),
  });
}
