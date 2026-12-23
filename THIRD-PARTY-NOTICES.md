# Third-party notices

The code of this project is licensed under the GNU GPL v3 or later (see [LICENSE](LICENSE)). It includes or builds on the following works by others.

## Fira Sans

- **Used in:** `public/fonts/` (self-hosted web font files, from the [Fontsource](https://fontsource.org) package `@fontsource/fira-sans`)
- **Copyright:** © 2012-2016 The Mozilla Foundation and Telefonica S.A.
- **Licence:** SIL Open Font License 1.1. The full text is in [public/fonts/OFL.txt](public/fonts/OFL.txt) and is served with the site at `/fonts/OFL.txt`.
- **Source:** https://github.com/mozilla/Fira

## SunCalc

- **Used in:** the moon position, phase and illumination calculations in `public/app.js`, adapted from SunCalc
- **Copyright:** © 2014 Vladimir Agafonkin
- **Licence:** BSD 2-Clause. The full notice is kept in `public/app.js` above the adapted code.
- **Source:** https://github.com/mourner/suncalc

SunCalc's formulas come from Jean Meeus, *Astronomical Algorithms*.

## NOAA solar equations

- **Used in:** the sun position, sunrise and sunset calculations in `public/app.js`
- **Source:** the equations published by the US National Oceanic and Atmospheric Administration, https://gml.noaa.gov/grad/solcalc/
- **Licence:** works of the US government are in the public domain.

## Open-Meteo (data, when enabled)

- **Used in:** forecasts and sky condition, fetched at run time when `forecast: "open-meteo"`. No Open-Meteo code is included.
- **Licence:** the data are CC BY 4.0. The site credits Open-Meteo in the footer and on the About page.
- **Terms:** the free API is for non-commercial use: https://open-meteo.com/en/terms

## Development tools

[Wrangler](https://github.com/cloudflare/workers-sdk) (MIT OR Apache-2.0) builds and deploys the site. It is only a development dependency, and none of its code is served to visitors.
