# Weather station site

A website for a personal weather station. It shows live readings, history, highs and lows, and a forecast. At the top is an animated picture of the station's own view. The sun and moon follow their real paths, and the picture changes with the weather.

It runs on Cloudflare Workers and a D1 database, and the free plan is enough. Your station or Home Assistant sends readings out to the site, or the site reads them from a weather service. Nothing on your home network needs to be reachable from the internet.

The example in this repository is the station in Perama, Attica ([weather.maninakis.cc](https://weather.maninakis.cc)).

![The Now page at dusk](docs/images/now-desktop.jpg)

<p align="center"><img src="docs/images/now-phone.jpg" width="300" alt="The Now page on a phone at night"></p>

## Features

**Now page**
- [x] Current temperature, feels like, and today's low and high with their times
- [x] Condition text (from the forecast) and an optional short text forecast, such as Zambretti
- [x] Tiles with small instruments:
  - wind: compass and Beaufort force
  - gust: Beaufort scale with today's strongest
  - pressure: barometer and 3-hour trend
  - humidity: drop
  - dew point: comfort scale
  - rain today: gauge, with rate and heaviest rate
  - UV index: scale and today's peak
  - illuminance or solar radiation
- [x] Highs and lows for today, 7 days, this month, any year, or all time, with dates and times
- [x] Hourly forecast for 24 hours and daily forecast for 7 days
- [x] A warning when the station stops sending data

**Sky picture**
- [x] The station's own view, drawn as a scene file. Any place can have one; see [Draw your view](#draw-your-view)
- [x] The sun and moon at their real positions for your coordinates. Sunrise and sunset are stretched to the edges of the screen, and the highest point is placed over true south (or north). Phones get a narrower arch
- [x] Real moon phase, moonlight on water, stars at night and lights on the land
- [x] Sky colours blend smoothly through night, dawn, day and dusk
- [x] Weather:
  - drifting clouds that move with the real wind direction
  - rain slanted by the wind, snow, fog, and lightning
  - whitecaps in strong wind, and heat glare above 30 °C
- [x] Measured rain overrides the forecast condition: if the gauge says it's raining, it rains in the picture
- [x] The sun and moon fade when they pass behind the text
- [x] Respects "reduce motion" settings
- [x] **Sun and Moon cards**: day length, sunrise and sunset, the next event, moon phase with illumination, moonrise and moonset, and the next full moon
- [x] A **scene lab** at `/lab` to preview any scene at any time and in any weather, at computer and phone size

**History page**
- [x] Charts for every measurement over 24 hours, 7 days, 30 days, 12 months, all time, or any date range
- [x] The average line with a min-to-max band, and rain shown as daily bars
- [x] Highest, lowest and average with times, plus a monthly summary table

**About page and data**
- [x] Your station description, data licence and credit line
- [x] A contact email that never appears whole in the page source
- [x] Data downloads as CSV or JSON: daily, hourly, or every minute (up to 31 days)
- [x] A public read-only JSON API (see [API](#api))

**Customising**
- [x] One settings file, [`station.config.js`](station.config.js)
- [x] Any number of languages. English and Greek are included; adding one means translating one file. The site follows the visitor's browser and has a language button
- [x] Units:
  - temperature: °C or °F
  - wind: km/h, m/s, mph or knots
  - pressure: hPa, inHg or mmHg
  - rain: mm or in
  - light: klx or W/m²
- [x] Hide measurements your station doesn't have
- [x] Works in both hemispheres and in any time zone. Days and records follow your local midnight

**Data sources** (details in [docs/DATA-SOURCES.md](docs/DATA-SOURCES.md))
- [x] **Home Assistant** pushes readings and the forecast ([package included](integrations/home-assistant/weather_site.yaml))
- [x] **Ecowitt** gateways and consoles (GW1100, GW2000, GW3000, HP2560 …) upload directly with the "Customized" Ecowitt protocol
- [x] **Weather Underground protocol** uploads: Ecowitt and Ambient consoles, WeeWX, Meteobridge, Cumulus and others
- [x] **Weather Underground** API (reads your station)
- [x] **Ecowitt cloud** (ecowitt.net API v3)
- [x] **Ambient Weather** (ambientweather.net)
- [x] **Davis WeatherLink** v2 (WeatherLink Live, Console, EnviroMonitor, Vantage with WeatherLinkIP)
- [x] **Open-Meteo** forecast and sky condition, free with no key, or the Home Assistant forecast
- [x] Any script can push JSON in metric or US units
- [x] Readings are checked and cleaned: out-of-range values are dropped, and dew point and feels-like are calculated when missing

**Under the hood**
- [x] No framework and no build step: plain HTML, CSS and JavaScript, about 200 KB with fonts
- [x] Self-hosted Fira Sans font, with no requests to Google or other third parties
- [x] Readings every minute, with hourly and daily rollups for fast charts over years
- [x] Edge caching for history and downloads
- [x] `npm test` checks every data source against sample answers

## Set up

You need a free [Cloudflare account](https://dash.cloudflare.com/sign-up) and [Node.js](https://nodejs.org) 20 or later.

1. Get the code: `git clone https://github.com/amaninakis/weather-station-site`, then in that folder run `npm install`.
2. Sign in to Cloudflare: `npx wrangler login`.
3. Create the database: `npx wrangler d1 create weather-station`. Copy the `database_id` it prints into `wrangler.toml`.
4. Create the tables: `npm run db:init`.
5. Set a token for uploads. Use a long random string, for example from `openssl rand -hex 24`:

       npx wrangler secret put INGEST_TOKEN

6. Edit [`station.config.js`](station.config.js): coordinates, time zone, names, languages, units, data source and scene.
7. Deploy: `npm run deploy`. Wrangler prints your address, `https://weather-station.<subdomain>.workers.dev`.
8. Connect your station by following [docs/DATA-SOURCES.md](docs/DATA-SOURCES.md).

Optional:
- Your own domain: put the domain on Cloudflare, uncomment `routes` in `wrangler.toml`, then deploy again.
- A contact address for the licence text: `npx wrangler secret put CONTACT_EMAIL`.
- Rename the Worker or database: change `name` and `database_name` in `wrangler.toml`, and the `db:init` line in `package.json`.

Check that readings arrive:

    npx wrangler d1 execute weather-station --remote --command="SELECT ts, temp, press FROM readings ORDER BY ts DESC LIMIT 5"

## Draw your view

The picture at the top is a **scene**, a small JavaScript file in [`public/scenes/`](public/scenes/) that draws the land, water and landmarks as SVG. Two scenes are included:
- `default`: plain hills, for any station
- `perama`: the worked example, with islands, ships and shore lights

To get a scene of your own view, open [docs/SCENE-PROMPT.md](docs/SCENE-PROMPT.md) and paste it into Claude or another AI assistant. Attach `public/scenes/perama.js` and, ideally, a photo of the view. The assistant asks for your location and what you see, then writes the scene file.

Save it as `public/scenes/<name>.js`, set `scene: "<name>"` in `station.config.js`, and deploy. You can check it in every light and weather at `/lab`. The format is explained in [docs/SCENES.md](docs/SCENES.md) if you'd rather draw it yourself.

## Keeping your settings out of git

If you cloned this repository and want to pull updates later, keep your real Cloudflare settings in a copy of `wrangler.toml` named `wrangler.local.toml`. Git ignores that file. Deploy with `npm run deploy:local`, and add `-c wrangler.local.toml` to other Wrangler commands, for example `npx wrangler secret put INGEST_TOKEN -c wrangler.local.toml`. Updating is then `git pull` followed by `npm run deploy:local`.

The same works for more stations: Git also ignores any file ending in `.local.toml`, such as `wrangler.friend.local.toml`, and any scene named `public/scenes/local-*.js`. That way a scene that would reveal where someone lives never reaches GitHub, while it is still deployed from your computer.

## Everyday use

- After changing anything: `npm run deploy`.
- Run it on your computer with a local database: `npx wrangler d1 execute weather-station --local --file=schema.sql` once, then `npm run dev`.
- Live log: `npx wrangler tail`.
- Back up the database: `npx wrangler d1 export weather-station --remote --output=backup.sql`.
- Preview other conditions on any page by adding these to the address:
  - time and date: `?sky=dawn|day|dusk|night`, `?at=21:30`, `?date=2026-06-21`
  - weather: `?cond=rainy`, `?wind=40&wdir=0`, `?temp=35`, `?rr=10`
- Force a fetch from a cloud source or Open-Meteo:

      curl -X POST -H "Authorization: Bearer <INGEST_TOKEN>" https://<your-site>/api/pull

## Running a second station from the same code

Make a second Wrangler file, for example `wrangler.friend.toml`, with its own `name`, database and domain. Under `[vars.STATION]`, override any settings from `station.config.js`:

```toml
[vars.STATION]
lat = 51.48
lon = -0.01
timezone = "Europe/London"
languages = ["en"]
scene = "default"
source = { type = "wunderground", station = "IEXAMPLE1" }
forecast = "open-meteo"
name = { en = "Weather" }
place = { en = "Example Town" }
```

Then deploy and set its secrets with `-c wrangler.friend.toml`.

## API

All read endpoints are public and return JSON in metric units.

| Path | Returns |
|---|---|
| `/api/now` | Latest reading, today's highs and lows, and the 3-hour pressure and 1-hour temperature changes |
| `/api/extremes?period=today\|7d\|month\|year\|all&year=2026` | Highs and lows with times, total rain and rain days |
| `/api/series?metric=temp&range=24h\|7d\|30d\|1y\|all` (or `&from=YYYY-MM-DD&to=YYYY-MM-DD`) | Chart points and a summary. Metrics: `temp feels dew rh press wind gust rain uv lux` |
| `/api/monthly` | Monthly summary |
| `/api/forecast` | Hourly and daily forecast |
| `/api/export?res=daily\|hourly\|raw&format=csv\|json&from=&to=` | Data download |

Writing needs the `INGEST_TOKEN`:

| Path | Used by |
|---|---|
| `POST /api/ingest` with header `Authorization: Bearer <token>` | Home Assistant, scripts (JSON) |
| `POST /api/forecast` with header `Authorization: Bearer <token>` | Home Assistant forecast |
| `POST /api/ecowitt/<token>` | Ecowitt protocol uploads |
| `GET /api/wu/<token>?…` or `/weatherstation/updateweatherstation.php?PASSWORD=<token>&…` | Weather Underground protocol uploads |
| `POST /api/pull` with header `Authorization: Bearer <token>` | Fetch from the cloud source and Open-Meteo now |

JSON fields for `/api/ingest` are `temp feels dew rh press wind gust wdir rain_rate rain_day uv lux` (or `solar` in W/m²), plus optional `forecast` (text), `condition` (a Home Assistant condition such as `rainy`) and `units` (`"metric"` or `"imperial"`).

## Project layout

```
station.config.js        your station's settings
wrangler.toml            Cloudflare settings
schema.sql               database tables (migrations/ updates older databases)
src/index.js             the Worker: API, storage, station settings, scheduled fetches
src/derive.js            units, dew point, feels like, sanity checks
src/forecast.js          Home Assistant and Open-Meteo forecasts
src/sources/             one file per data source
public/                  the site: pages, app.js (shared), now.js, history.js, about.js, lab.js, app.css
public/lang/             one file per language
public/scenes/           one file per view
integrations/            Home Assistant package
docs/                    data sources, scenes, the scene prompt
scripts/test.mjs         checks for the data sources
```

## Licence

The code is licensed under the [GNU General Public License v3.0 or later](LICENSE). You can use, study, change and share it. If you distribute a changed version, it must stay under the GPL with its source available.

The project includes the Fira Sans font (SIL Open Font License) and moon calculations adapted from SunCalc (BSD 2-Clause). Sun calculations follow NOAA's public-domain equations. See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) for details. Forecasts from Open-Meteo are [CC BY 4.0](https://open-meteo.com/en/license). Each station's data carries the licence set in its own `station.config.js`. The Perama data are CC BY-NC 4.0.
