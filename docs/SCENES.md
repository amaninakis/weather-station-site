# Scenes: drawing the station's view

The picture at the top of every page is drawn fresh in the browser. The site draws the sky, sun, moon, stars, clouds, rain, snow, fog and lightning. A **scene** draws what's below the sky: hills, water, islands, buildings, lights.

A scene is one file in `public/scenes/`. It calls `WX_SCENE({...})` with some settings and a `draw(c)` function that returns SVG markup as a string. To use it, set `scene: "<id>"` in `station.config.js` and deploy. To check it, open `/lab` on your site.

To have an AI assistant draw yours, see [SCENE-PROMPT.md](SCENE-PROMPT.md).

## The drawing area

The picture is **1440 × 420** units, with y increasing downwards. It always fills the top band of the page. It is scaled until the band is covered, aligned to the bottom, and cropped at the sides (`xMidYMax slice`). So:

| Screen | Visible x range | Notes |
|---|---|---|
| Wide monitor (1920 × 500) | 0 – 1440 | everything |
| Laptop (1360 × 500) | about 150 – 1290 | the edges are cut |
| Phone (390 × 620) | about **590 – 850** | only the middle fifth |

Keep the most recognisable landmark near the middle (x 600 – 850) so phones show it. The full height is visible on every screen.

The page text sits over the sky:
- top left: the temperature, about x 150 – 600 and y 60 – 280 on a laptop
- top right: the sun and moon cards

The land usually starts around **y 290 – 320**, which leaves the sky open.

## Settings

```js
WX_SCENE({
  id: 'myplace',        // the file name without .js; use this in station.config.js
  facing: 200,          // compass direction the view looks towards (0 north, 90 east, 180 south, 270 west)
  horizon: 318,         // y where the sun and moon rise and set (where sky meets land or sea)
  culminationX: 600,    // optional: x where the sun is highest on a computer (true south, or north in the
                        // southern hemisphere). Leave it out to use the middle. Phones always use the middle.
  sunFrom: 'left',      // optional: 'left' or 'right'; worked out from `facing` and the hemisphere if left out
  colors: {             // optional: your own colours for each time of day, blended in between
    night: { island: '#18263D' }, dawn: { island: '#8E8AA6' }, dusk: { island: '#7E7896' }, day: { island: '#86A1BC' },
  },
  haze: { island: 0.5 },// optional: how much cloud and rain grey each colour, 0 – 1 (default 0.4)
  names: { en: ['Island'], el: ['Νησί'] },   // optional: anything else you want; `this` inside draw is this object
  draw(c) { return '<path d="…" fill="' + c.p.island + '"/>'; },
});
```

`facing` decides which way clouds and rain drift for a given wind direction. Together with the hemisphere, it also decides which side the sun rises on.

## What `draw(c)` gets

| | |
|---|---|
| `c.p` | Colours for the current light and weather. Shared ones: `far` (distant hills), `hill`, `land` (foreground), `city`, `sea`, `seaFar`, `seaNear`, `sun`, and `s` (four sky colours, top to bottom). Plus your own from `colors` |
| `c.night`, `c.lightsOn` | true at night, and true from just after sunset (when to show lights) |
| `c.phone` | true on narrow screens. Labels are hidden there for you |
| `c.lang`, `c.pick(obj)` | the page language, and a helper that picks `obj[lang]` with a fallback |
| `c.sun`, `c.moon` | `{ x, y, up }` where they are drawn now; `c.moon.frac` is the lit fraction |
| `c.weather` | `{ cond, wind, wdir, rain, temp, grey, snow }` |
| `c.mix(a, b, f)` | blends two `#rrggbb` colours |
| `c.rng(seed)` | a repeatable random number generator, for buildings and trees that don't jump around |

Helpers that return SVG strings (empty when they don't apply):

| | |
|---|---|
| `c.sunOnWater([y1, y2, y3], width)` | shimmering lines under a low sun, at those heights |
| `c.moonOnWater([y1, y2, …])` | the same under the moon at night |
| `c.whitecaps(y0, y1, x0, x1)` | whitecaps between those heights when the wind is strong |
| `c.snowOn(pathData, opacity)` | a white layer over a shape when there's snow |
| `c.dots([[x, y, r], …], colour)` | lights after sunset |
| `c.label(text, x, y, size)` | a small place name; hidden on phones |

Return the layers from back to front. The site draws rain, snow and lightning over them afterwards.

## Tips

- Distances flatten everything. Real hills 10 km away are a few units tall. Exaggerate them 2 – 4 times or the view looks empty.
- Use far colours (`c.p.far`, or your own pale colours) for distant land, and darker ones for near land. That alone gives depth.
- Draw water as a rectangle from the horizon to the bottom, with a gradient from `seaFar` to `seaNear`. Then put islands and shores on top.
- Smooth outlines come from cubic curves: `M x y C x1 y1 x2 y2 x y …`. End shapes with `L 1440 420 L 0 420 Z` to fill down to the bottom.
- Give every gradient or filter a unique `id`, for example `myplace-sea`, so it can't clash with the site's own.
- Avoid `<text>` other than through `c.label`, and avoid images or anything loaded from elsewhere.
- Check `/lab` at night, at dusk, in rain and snow, and at phone size before you deploy.

See [`public/scenes/perama.js`](../public/scenes/perama.js) for a complete example, and [`public/scenes/default.js`](../public/scenes/default.js) for a minimal one.
