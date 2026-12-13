// Quick checks of unit conversion and every data source, with made-up API answers (no network needed).
// Run: npm test
import assert from "node:assert/strict";
import { complete, dewPoint, feelsLike } from "../src/derive.js";
import { fromJson, fromImperialFields } from "../src/sources/push.js";
import { PULL } from "../src/sources/index.js";
import { wmo, slim } from "../src/forecast.js";

const near = (a, b, tol = 0.15, what = "") => assert.ok(a !== null && Math.abs(a - b) <= tol, `${what}: ${a} is not about ${b}`);
let fetchAnswer;
globalThis.fetch = async (url, opts) => ({ ok: true, status: 200, json: async () => fetchAnswer(String(url), opts) });

// derived values
near(dewPoint(20, 50), 9.3, 0.1, "dew point");
near(feelsLike(32, 60, 5), 36.6, 0.6, "heat index");
near(feelsLike(0, 80, 20), -5.2, 0.3, "wind chill");
assert.equal(complete({ temp: 99, rh: 50 }).temp, null, "out-of-range temperature is dropped");

// JSON push, metric and imperial
assert.equal(complete(fromJson({ temp: "14.2", rh: 70 })).temp, 14.2);
near(complete(fromJson({ temp: 50, press: 30, wind: 10, units: "imperial" })).temp, 10, 0.05, "imperial JSON temp");

// Ecowitt protocol with a WS90 (piezo rain only)
const eco = complete(fromImperialFields(new URLSearchParams("tempf=68&humidity=50&baromrelin=29.92&windspeedmph=10&windgustmph=20&winddir=270&rrain_piezo=0.1&drain_piezo=0.5&solarradiation=500&uv=4")));
near(eco.temp, 20, 0.05, "ecowitt temp"); near(eco.press, 1013.2, 0.2, "ecowitt pressure"); near(eco.wind, 16.1, 0.1, "ecowitt wind");
near(eco.rain_rate, 2.5, 0.1, "ecowitt piezo rate"); near(eco.rain_day, 12.7, 0.1, "ecowitt piezo day"); near(eco.lux, 63.4, 0.1, "solar to klx");
// both gauges: traditional by default, piezo when asked
const both = new URLSearchParams("tempf=60&dailyrainin=0.2&drain_piezo=0.4");
near(complete(fromImperialFields(both)).rain_day, 5.1, 0.1, "traditional gauge");
near(complete(fromImperialFields(both, "piezo")).rain_day, 10.2, 0.1, "piezo gauge");
// Weather Underground protocol
near(complete(fromImperialFields(new URLSearchParams("tempf=32&baromin=30.00&rainin=0.04&dailyrainin=0.1&dewptf=23"))).dew, -5, 0.1, "wu dew point");

// Weather Underground API
fetchAnswer = () => ({ observations: [{ epoch: 1765000000, humidity: 60, winddir: 90, uv: 2, solarRadiation: 300,
  metric: { temp: 18.5, heatIndex: 18.5, windChill: 18.5, dewpt: 10.6, pressure: 1015.2, windSpeed: 12, windGust: 20, precipRate: 0, precipTotal: 1.2 } }] });
let r = await PULL.wunderground.pull({ WU_API_KEY: "k" }, { station: "IX" });
assert.equal(r.ts, 1765000000); near(complete(r.reading).temp, 18.5, 0.01, "wu temp");

// Ecowitt cloud
fetchAnswer = (url) => {
  assert.ok(url.includes("temp_unitid=1") && url.includes("mac=AA"), "ecowitt asks for metric");
  return { code: 0, msg: "success", time: "1765000000", data: {
    outdoor: { temperature: { time: "1765000060", unit: "℃", value: "21.3" }, humidity: { value: "55" }, dew_point: { value: "11.9" }, feels_like: { value: "21.3" } },
    wind: { wind_speed: { value: "8.6" }, wind_gust: { value: "14.4" }, wind_direction: { value: "200" } },
    pressure: { relative: { value: "1012.5" } }, rainfall_piezo: { rain_rate: { value: "0.0" }, daily: { value: "3.4" } },
    solar_and_uvi: { solar: { value: "410.2" }, uvi: { value: "3" } } } };
};
r = await PULL["ecowitt-cloud"].pull({ ECOWITT_APPLICATION_KEY: "a", ECOWITT_API_KEY: "b" }, { mac: "AA" });
assert.equal(r.ts, 1765000060); near(r.reading.rain_day, 3.4, 0.01, "ecowitt-cloud rain"); near(complete(r.reading).lux, 52, 0.1, "ecowitt-cloud light");

// Ambient Weather
fetchAnswer = () => [{ macAddress: "11", lastData: { dateutc: 1765000000000, tempf: 77, humidity: 40, baromrelin: 29.5, windspeedmph: 5, windgustmph: 9, winddir: 10, hourlyrainin: 0, dailyrainin: 0.3, uv: 5, solarradiation: 700, feelsLike: 77, dewPoint: 50.6 } }];
r = await PULL.ambient.pull({ AMBIENT_APPLICATION_KEY: "a", AMBIENT_API_KEY: "b" }, {});
near(r.reading.temp, 25, 0.01, "ambient temp"); near(r.reading.rain_day, 7.62, 0.01, "ambient rain"); assert.equal(r.ts, 1765000000);

// Davis WeatherLink (WeatherLink Live: ISS record plus a barometer record)
fetchAnswer = (url, opts) => {
  assert.equal(opts.headers["X-Api-Secret"], "s");
  return { sensors: [
    { data_structure_type: 12, data: [{ ts: 1765000000, bar_sea_level: 30.1, temp_in: 70 }] },
    { data_structure_type: 10, data: [{ ts: 1765000000, temp: 59, hum: 80, dew_point: 53, wind_speed_last: 4, wind_dir_last: 180, wind_speed_hi_last_10_min: 9, rain_rate_last_mm: 1.2, rainfall_day_mm: 4.4, solar_rad: 120, uv_index: 1 }] },
  ] };
};
r = await PULL.weatherlink.pull({ WEATHERLINK_API_KEY: "k", WEATHERLINK_API_SECRET: "s" }, { station: 1 });
near(r.reading.temp, 15, 0.01, "weatherlink temp"); near(r.reading.press, 1019.3, 0.1, "weatherlink pressure"); near(r.reading.rain_day, 4.4, 0.01, "weatherlink rain mm");

// forecasts
assert.equal(wmo(0, 1), "sunny"); assert.equal(wmo(0, 0), "clear-night"); assert.equal(wmo(95, 1), "lightning-rainy");
near(slim([{ datetime: "2026-12-14T10:00:00Z", temperature: 50, condition: "rainy" }], 5, true)[0].temp, 10, 0.01, "imperial forecast");

console.log("All checks passed.");
