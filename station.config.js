// Station settings. This is the one file to edit for your own station.
// The values below are the Perama example (weather.maninakis.cc).
// Texts that differ by language are objects keyed by language code, for example { en: "...", el: "..." }.
// A missing language falls back to the first one in `languages`.

export default {
  // Short id, used in file names of data downloads.
  id: "perama-weather",

  // Where the station is. Used for the sun and moon, the forecast and day boundaries.
  // Two decimals (about 1 km) is plenty, and keeps your exact address private.
  lat: 37.97,
  lon: 23.57,
  timezone: "Europe/Athens",

  // Languages of the site. The first is the default; visitors whose browser prefers another one get that.
  // Each needs a file in public/lang/ (en.js and el.js are included; copy en.js to add another).
  languages: ["el", "en"],

  // Units shown on the site. Data are always stored in metric.
  //   temp: "C" | "F"    wind: "kmh" | "ms" | "mph" | "kn"    press: "hPa" | "inHg" | "mmHg"
  //   rain: "mm" | "in"  light: "klx" (illuminance) | "wm2" (solar radiation)
  units: { temp: "C", wind: "kmh", press: "hPa", rain: "mm", light: "klx" },

  // Header: big name, and the place under it.
  name: { el: "Καιρός", en: "Weather" },
  place: { el: "Πέραμα Αττικής", en: "Perama, Attica" },

  // Footer line: "Private <model> station <where>. Updated every <every> minute(s)."
  model: "Ecowitt WS90",
  where: { el: "στο Πέραμα", en: "in Perama" },
  every: 1,

  // Seconds without a new reading before the site says the station is not sending data.
  stale: 600,

  // Measurements your station does not have. They are left out of the tiles, highs and lows, and charts.
  // Any of: "feels", "dew", "gust", "uv", "light", "rain"
  hide: [],

  // The "About" page.
  about: {
    el: [
      "Ιδιωτικός μετεωρολογικός σταθμός Ecowitt WS90 στο Πέραμα Αττικής. Μετρά θερμοκρασία, υγρασία, πίεση, άνεμο, βροχή, ακτινοβολία UV και φωτεινότητα. Οι μετρήσεις ενημερώνονται κάθε λεπτό.",
      "Η πίεση είναι ανηγμένη στη στάθμη της θάλασσας. Το σημείο δρόσου και η αισθητή θερμοκρασία υπολογίζονται από τις μετρήσεις του σταθμού. Η πρόγνωση ακολουθεί τη μέθοδο Zambretti, από την τάση της πίεσης, και είναι ενδεικτική.",
    ],
    en: [
      "A private Ecowitt WS90 weather station in Perama, Attica. It measures temperature, humidity, pressure, wind, rain, UV and illuminance. Readings are updated every minute.",
      "Pressure is reduced to mean sea level. Dew point and feels-like temperature are calculated from the station's readings. The forecast uses the Zambretti method, from the pressure trend, and is only a guide.",
    ],
  },

  // Licence of your data, and how people should credit it.
  licence: { name: "CC BY-NC 4.0", url: "https://creativecommons.org/licenses/by-nc/4.0/", nonCommercial: true },
  credit: { el: "Σταθμός Περάματος", en: "Perama weather station" },
  // A contact address for the licence text is set as a secret, so it is not in this public file:
  //   npx wrangler secret put CONTACT_EMAIL

  // Where readings come from. See docs/DATA-SOURCES.md.
  //   "push"           you send readings to the site: Home Assistant, an Ecowitt or Ambient console,
  //                    or anything that speaks the Weather Underground upload protocol (WeeWX, Meteobridge ...)
  //   "wunderground"   the site reads your station from Weather Underground every 5 minutes
  //   "ecowitt-cloud"  the site reads your station from ecowitt.net
  //   "ambient"        the site reads your station from ambientweather.net
  //   "weatherlink"    the site reads your Davis station from weatherlink.com
  // Settings that are not secret go here too, for example { type: "wunderground", station: "IATHEN123" }.
  // Ecowitt consoles with both rain gauges: rain: "piezo" or "traditional" picks one (default: traditional if present).
  source: { type: "push" },

  // Forecast and sky condition:
  //   "home-assistant"  pushed by Home Assistant (integrations/home-assistant)
  //   "open-meteo"      fetched from open-meteo.com every 30 minutes, free, no key
  //   "none"            no forecast; the sky still shows measured rain, wind and temperature
  forecast: "home-assistant",

  // The picture at the top: a file in public/scenes/. "default" is a plain landscape.
  // To draw your own view, see docs/SCENE-PROMPT.md.
  scene: "perama",
};
