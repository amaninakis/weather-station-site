// Unit conversion, derived values and sanity checks shared by every data source.
// Everything is stored in metric: °C, %, hPa, km/h, degrees, mm/h, mm, UV index, klx.

export const FIELDS = ["temp", "feels", "dew", "rh", "press", "wind", "gust", "wdir", "rain_rate", "rain_day", "uv", "lux"];

export const num = (v) => {
  if (typeof v === "string" && v.trim() !== "") v = Number(v);
  return typeof v === "number" && Number.isFinite(v) ? v : null;
};
const map = (v, f) => (v === null ? null : f(v));

export const fToC = (v) => map(num(v), (x) => (x - 32) * 5 / 9);
export const mphToKmh = (v) => map(num(v), (x) => x * 1.609344);
export const msToKmh = (v) => map(num(v), (x) => x * 3.6);
export const inHgToHpa = (v) => map(num(v), (x) => x * 33.8639);
export const inToMm = (v) => map(num(v), (x) => x * 25.4);
// Solar radiation (W/m²) to approximate illuminance (klx): sunlight gives about 127 lux per W/m².
export const solarToKlx = (v) => map(num(v), (x) => x * 0.1267);

// Readings in US units (°F, mph, inHg, in) to metric.
export function fromImperial(r) {
  return {
    ...r,
    temp: fToC(r.temp), feels: fToC(r.feels), dew: fToC(r.dew), press: inHgToHpa(r.press),
    wind: mphToKmh(r.wind), gust: mphToKmh(r.gust), rain_rate: inToMm(r.rain_rate), rain_day: inToMm(r.rain_day),
  };
}

// Dew point (Magnus formula), °C
export function dewPoint(t, rh) {
  if (t === null || rh === null || rh <= 0) return null;
  const a = 17.62, b = 243.12, g = Math.log(rh / 100) + (a * t) / (b + t);
  return (b * g) / (a - g);
}

// Feels like: heat index when hot and humid, wind chill when cold and windy, otherwise the air temperature.
export function feelsLike(t, rh, wind) {
  if (t === null) return null;
  if (t >= 26.7 && rh !== null && rh >= 40) {
    const T = t * 9 / 5 + 32, R = rh;
    const hi = -42.379 + 2.04901523 * T + 10.14333127 * R - 0.22475541 * T * R - 0.00683783 * T * T
      - 0.05481717 * R * R + 0.00122874 * T * T * R + 0.00085282 * T * R * R - 0.00000199 * T * T * R * R;
    return (hi - 32) * 5 / 9;
  }
  if (t <= 10 && wind !== null && wind > 4.8) {
    const v = Math.pow(wind, 0.16);
    return 13.12 + 0.6215 * t - 11.37 * v + 0.3965 * t * v;
  }
  return t;
}

// Plausible ranges; anything outside is treated as a sensor error and dropped.
const RANGE = {
  temp: [-70, 65], feels: [-90, 80], dew: [-80, 40], rh: [0, 100], press: [850, 1090],
  wind: [0, 400], gust: [0, 450], wdir: [0, 360], rain_rate: [0, 1000], rain_day: [0, 2000], uv: [0, 25], lux: [0, 250],
};

// Cleans a reading: numbers only, within range, derived values filled in, sensible rounding.
// `solar` (W/m²) may be given instead of `lux`.
export function complete(input) {
  const r = {};
  for (const f of FIELDS) r[f] = num(input[f]);
  if (r.lux === null && num(input.solar) !== null) r.lux = solarToKlx(input.solar);
  for (const [f, [lo, hi]] of Object.entries(RANGE)) if (r[f] !== null && (r[f] < lo || r[f] > hi)) r[f] = null;
  if (r.wdir !== null) r.wdir = r.wdir % 360;
  if (r.dew === null) r.dew = dewPoint(r.temp, r.rh);
  if (r.feels === null) r.feels = feelsLike(r.temp, r.rh, r.wind);
  const round = { temp: 1, feels: 1, dew: 1, rh: 0, press: 1, wind: 1, gust: 1, wdir: 0, rain_rate: 1, rain_day: 1, uv: 1, lux: 2 };
  for (const [f, d] of Object.entries(round)) if (r[f] !== null) r[f] = Math.round(r[f] * 10 ** d) / 10 ** d;
  return r;
}

export const hasReadings = (r) => FIELDS.some((f) => r[f] !== null);
