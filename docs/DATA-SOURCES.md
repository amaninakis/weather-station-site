# Connecting your station

Choose one way for readings to reach the site, set `source` in `station.config.js`, and deploy.

| Your setup | `source` | How often | Notes |
|---|---|---|---|
| Home Assistant | `{ type: "push" }` | every minute | Also sends HA's forecast and sky condition |
| Ecowitt gateway or console | `{ type: "push" }` | 16 s to 1 min, as you set it | Direct upload; HTTP only, see below |
| Ambient console, WeeWX, Meteobridge, Cumulus … | `{ type: "push" }` | as you set it | Weather Underground upload protocol |
| Station already on Weather Underground | `{ type: "wunderground", station: "IXXX" }` | 5 min | Needs a WU API key |
| Station already on ecowitt.net | `{ type: "ecowitt-cloud", mac: "AA:BB:…" }` | 5 min | Needs two Ecowitt keys |
| Station already on ambientweather.net | `{ type: "ambient" }` | 5 min | Needs two Ambient keys |
| Davis station on weatherlink.com | `{ type: "weatherlink", station: 123456 }` | 5 min | Needs a WeatherLink v2 key and secret |

Every way stores readings in metric. Values outside believable ranges are dropped. Dew point and feels-like are calculated when the source doesn't send them.

Secrets are set with `npx wrangler secret put NAME`. Each command asks for the value, so it never sits in a file or in your shell history. Keep them out of `station.config.js`, which is public.

## Forecast and sky condition

`forecast` in `station.config.js`:

- `"open-meteo"`: hourly and 7-day forecast from [Open-Meteo](https://open-meteo.com). It's free for non-commercial use and needs no key. Its current condition (sunny, cloudy, rain …) also sets the sky picture. It is fetched every 30 minutes for your coordinates.
- `"home-assistant"`: Home Assistant sends the forecast of a weather entity (see below). The condition of that entity comes with each reading.
- `"none"`: no forecast panel. The sky still follows measured rain, wind and temperature.

## Home Assistant

1. Copy [`integrations/home-assistant/weather_site.yaml`](../integrations/home-assistant/weather_site.yaml) to `/config/packages/`.
2. Follow the steps at the top of that file: secrets, your entity IDs, and units.
3. Restart Home Assistant. Then check **Settings > Automations**: "Weather site: push readings" should run every minute.

If you get `401 unauthorized`, the token in `secrets.yaml` doesn't match `INGEST_TOKEN`. The value must be `"Bearer "` followed by the token, inside quotes.

## Ecowitt gateways and consoles (direct upload)

In the **WS View Plus** or **Ecowitt** app: open your device, then **Others > DIY Upload Servers > Customized**.

- Protocol type: **Ecowitt**
- Server IP / Hostname: your site's host name, for example `weather.example.com` (no `https://`)
- Path: `/api/ecowitt/<INGEST_TOKEN>`
- Port: `80`
- Upload interval: `60` seconds is plenty

Ecowitt devices upload over plain HTTP, not HTTPS. Cloudflare passes HTTP through to the Worker unless **Always Use HTTPS** is on for your domain. If it is on:
- either turn it off: **SSL/TLS > Edge Certificates**
- or add a Configuration Rule that turns it off for URI path starting with `/api/ecowitt/` and `/api/wu/`

Use your own domain for this. The `workers.dev` address may redirect HTTP to HTTPS, and gateways don't follow redirects.

Over plain HTTP the token can be seen by anyone on the network path. It can only add readings, not read or delete anything, but use a token that you don't use anywhere else. Optionally, also set the gateway's PASSKEY as a secret so only your device is accepted:

    npx wrangler secret put ECOWITT_PASSKEY

To find the PASSKEY, look in the Worker log (`npx wrangler tail`) or your gateway's local web page.

**WS90 and other piezo rain gauges.** If both a piezo and a tipping-bucket gauge are connected, the tipping bucket is used. Set `source: { type: "push", rain: "piezo" }` to use the piezo instead.

## Weather Underground upload protocol

Many consoles and programs can send to a "custom" or "Weather Underground compatible" server:
- Ambient Weather consoles
- Ecowitt in "Wunderground" mode
- WeeWX (the `[[Wunderground]]` uploader with `server_url`)
- Meteobridge, Cumulus

Point them at one of these:

- `http://<your host>/api/wu/<INGEST_TOKEN>`, if the path can be changed
- `http://<your host>/weatherstation/updateweatherstation.php`, if only the server name can be changed. Enter the `INGEST_TOKEN` as the station **password** or **key**; the station ID can be anything

The same HTTP notes as for Ecowitt apply when the device can't use HTTPS. WeeWX and most programs can use HTTPS.

## Weather Underground (read)

    source: { type: "wunderground", station: "IATHEN123" }

1. On wunderground.com, open **My Profile > API Keys** and create a key. It is free for station owners.
2. Store the key as a secret:

       npx wrangler secret put WU_API_KEY

3. Deploy. The site reads your station every 5 minutes.

The key is a 32-character hexadecimal string.

## Ecowitt cloud (read)

    source: { type: "ecowitt-cloud", mac: "AA:BB:CC:DD:EE:FF" }

1. On ecowitt.net, open **User Profile > Private center**. Create an **Application Key** and an **API Key**.
2. Find the device MAC address on the device page or in the app.
3. Store both keys:

       npx wrangler secret put ECOWITT_APPLICATION_KEY
       npx wrangler secret put ECOWITT_API_KEY

Add `rain: "piezo"` to `source` to use the piezo gauge when both are present.

## Ambient Weather (read)

    source: { type: "ambient" }   // or { type: "ambient", mac: "..." } with several devices

1. On ambientweather.net, open **Account > API Keys**. Create an API key, then request an Application key on the same page.
2. Store both keys:

       npx wrangler secret put AMBIENT_APPLICATION_KEY
       npx wrangler secret put AMBIENT_API_KEY

Ambient has no rain rate, so the last hour's rain is used instead.

## Davis WeatherLink (read)

    source: { type: "weatherlink", station: 123456 }

1. On weatherlink.com, open **Account** and click **Generate v2 Key**. You get an API Key and an API Secret.
2. Store both:

       npx wrangler secret put WEATHERLINK_API_KEY
       npx wrangler secret put WEATHERLINK_API_SECRET

3. Find your station id. In the command below, replace `KEY` with your API Key and `SECRET` with your API Secret, then look for `station_id` in the answer:

       curl -H "X-Api-Secret: SECRET" "https://api.weatherlink.com/v2/stations?api-key=KEY"

How often current conditions update depends on your WeatherLink subscription. With a free plan it may be every 15 minutes.

## Your own script

Send JSON to `POST /api/ingest` with the header `Authorization: Bearer <INGEST_TOKEN>`:

```sh
curl -X POST https://<your-site>/api/ingest \
  -H "Authorization: Bearer $TOKEN" -H "content-type: application/json" \
  -d '{"temp": 18.4, "rh": 62, "press": 1016.2, "wind": 9, "gust": 17, "wdir": 310, "rain_rate": 0, "rain_day": 1.2, "uv": 3, "solar": 420}'
```

The fields are `temp feels dew rh press wind gust wdir rain_rate rain_day uv`, plus `lux` (klx) or `solar` (W/m²). Add `"units": "imperial"` for °F, mph, inHg and inches. `rain_day` is rain since local midnight. `press` is sea-level pressure.

## Adding another service

Copy one of the files in [`src/sources/`](../src/sources/). Export `name` and an `async pull(env, settings)` that returns `{ ts, reading }`, and list it in `src/sources/index.js`. Add sample answers to `scripts/test.mjs` and run `npm test`.
