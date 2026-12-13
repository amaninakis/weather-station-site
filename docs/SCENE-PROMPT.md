# Prompt: draw the view from my weather station

Copy everything below the line into Claude or another AI assistant. Attach:
- `public/scenes/perama.js` from this repository, as the worked example
- a photo of the view from where the station is, if you have one. A photo helps a lot

The assistant asks a few questions, then writes a scene file. Save it as `public/scenes/<id>.js`, set `scene: "<id>"` in `station.config.js`, deploy, and check it at `/lab`. If something looks off, tell the assistant what to change and paste in a screenshot from `/lab`.

---

You are drawing the landscape for a personal weather station website. The site shows an animated picture of the view from the station. The site draws the sky, sun, moon, stars, clouds, rain, snow, fog and lightning itself. **Your job is only the landscape below the sky**: land, water, islands, hills, buildings and lights. You write it as a small JavaScript file that returns SVG markup.

## First, ask me

Ask these in one message, then wait for my answers. Skip anything I've already told you or that the photo shows.

1. Where is the station? A place name, and latitude and longitude to two decimals.
2. Which compass direction do I look towards from the station, for example "south-west" or 225°? If I don't know, help me work it out from landmarks or a map.
3. What do I see, from left to right? For each landmark:
   - its name, if it has one
   - roughly how far away it is, and how big or high
   - land or water
   - whether it should be labelled
4. What is in the foreground: sea, rooftops, trees, a field, a city?
5. Are there lights at night (towns, a harbour, ships, a bridge)? Where?
6. What should the scene's `id` be? Short, lowercase, letters, numbers and dashes, for example `my-town`.
7. Which languages should landmark names be in? Match the site's languages, for example English and Greek.

If I give you only a location, use what you know of its geography and say what you assumed. If you can search the web, look up landmarks, their heights and their directions from the station.

## How the picture works

- The drawing is **1440 × 420** units, y increasing downwards. It fills a wide band at the top of the page. It is scaled to cover the band, aligned to the bottom, and cropped at the sides:
  - wide screens see x 0 – 1440
  - laptops see about x 150 – 1290
  - **phones see only about x 590 – 850**

  Put the most recognisable landmark near x 600 – 850.
- The **horizon** (where sky meets distant land or sea, and where the sun and moon rise and set) is normally **y ≈ 318**. Keep landmarks mostly between y 280 and the bottom. The temperature text covers the top left of the sky, and cards cover the top right.
- Map compass bearings to x across the view. The direction I face is at x = 720, and the full width covers about 100°, so 1° ≈ 14 units. Something 30° to the right of the facing direction sits near x = 1140.
- Heights: real elevations look tiny at a distance. Work out the angle above the horizon, atan(height ÷ distance), at about 14 units per degree, then **exaggerate it 2 – 4 times** so the view reads clearly:
  - distant islands and mountains: 10 – 40 units tall
  - near hills: up to 60 – 80 units

  Keep everything below y ≈ 250.
- Depth comes from colour:
  - far land: pale and bluish (`c.p.far`, or your own pale colours)
  - middle land: `c.p.hill`
  - near land: dark (`c.p.land`, or your own)
  - water: a gradient from `c.p.seaFar` at the horizon to `c.p.seaNear` at the bottom

## The file format

```js
// <Place>: <one line saying what the view is>
WX_SCENE({
  id: '<id>',
  facing: <degrees>,          // compass direction of the view
  horizon: 318,               // y of the horizon
  culminationX: <x or omit>,  // x where true south (true north in the southern hemisphere) is, if it is in view
  colors: {                   // your own colours for landmarks at each time of day; the site blends between them
    night: { ... }, dawn: { ... }, dusk: { ... }, day: { ... },
  },
  haze: { ... },              // 0 – 1, how much cloud and rain grey each of your colours (far things 0.5, near 0.3)
  names: { en: [...], el: [...] },   // landmark names per language, if labelled
  draw(c) {
    const p = c.p, N = c.pick(this.names);
    return ''
      + /* layers from back to front, as SVG strings */ '';
  },
});
```

What `draw(c)` can use:

- Colours for the current light and weather, already blended and greyed:
  - `c.p.far`, `c.p.hill`, `c.p.land`, `c.p.city`, `c.p.sea`, `c.p.seaFar`, `c.p.seaNear`, `c.p.sun`
  - your own keys from `colors`
- `c.sunOnWater([y1, y2, y3])` draws light on the water under a low sun, at the given heights.
- `c.moonOnWater([y1, y2, y3, y4])` does the same under the moon at night.
- `c.whitecaps(y0, y1)` adds whitecaps in strong wind between two heights.
- `c.snowOn(pathData, opacity)` lays snow on a shape when it snows.
- `c.dots([[x, y, r], ...])` draws lights after sunset. Use r 0.6 – 1.2: small, many, uneven.
- `c.label(text, x, y)` writes a small landmark name. It is hidden on phones.
- `c.rng(seed)` is a repeatable random generator, for rows of buildings or trees.
- `c.mix(a, b, f)` blends colours.
- `c.night`, `c.lightsOn`, `c.phone` and `c.weather` describe the moment.

Each of these returns an SVG string, or an empty string when it doesn't apply.

Rules:
- Return plain SVG elements only: `path`, `rect`, `circle`, `ellipse`, `polygon`, `g`, `defs` with `linearGradient`. No `<svg>` wrapper, no images, no external links, no scripts, no CSS animation.
- Prefix every `id` you define with the scene id, for example `my-town-sea`.
- Use smooth cubic curves (`C`) for coastlines and ridges, and add small irregularities so they look natural rather than geometric.
- Fill shapes down to the bottom of the drawing (`… L1440 420 L0 420 Z`) or down to the next layer, so there are no gaps.
- Give each time of day believable colours for your landmarks:
  - night: very dark blue
  - dawn and dusk: muted purples and greys
  - day: soft blue-greys and greens

  Stay close to the shared palette so it blends in.
- Keep it under about 150 lines, with short comments naming each landmark.
- Don't draw the sky, sun, moon or weather. The site does.

## When you answer

1. Briefly list each landmark with its bearing, its x position and its drawn height, so I can check them.
2. Give the complete file in one code block.
3. Tell me:
   - the line to put in `station.config.js`
   - to open `/lab` on my site and check dawn, day, dusk and night, rain and snow, and the phone view
   - which landmark is visible on phones
