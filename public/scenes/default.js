// A plain landscape: far hills, nearer hills and open ground, with a few lights at night.
// Used when station.config.js names no scene, or until you draw your own (see docs/SCENES.md).
WX_SCENE({
  id: 'default',
  facing: 180,        // compass direction the view looks towards (south)
  horizon: 318,

  draw(c) {
    const p = c.p;
    const far = 'M0 312 C120 300 220 296 330 302 C430 308 520 294 640 290 C760 286 850 300 960 304 C1080 308 1180 292 1300 294 C1360 295 1410 300 1440 302 L1440 330 L0 330 Z';
    const hills = 'M0 336 C140 322 260 318 390 326 C500 333 600 322 720 318 C860 314 960 330 1090 332 C1210 334 1330 320 1440 322 L1440 352 L0 352 Z';
    const ground = 'M0 360 C200 352 420 350 720 354 C1000 358 1240 352 1440 356 L1440 420 L0 420 Z';
    const lights = [[180, 344, 1], [236, 341, 0.8], [520, 338, 1], [560, 340, 0.8], [905, 343, 1], [1130, 340, 0.9], [1180, 342, 1], [1300, 336, 0.8]];
    return `<path d="${far}" fill="${p.far}"/>`
      + `<path d="${hills}" fill="${p.hill}"/>` + c.snowOn(hills, 0.6)
      + `<rect y="350" width="1440" height="70" fill="${c.mix(p.hill, p.land, 0.5)}"/>`
      + `<path d="${ground}" fill="${p.land}"/>` + c.snowOn(ground, 0.7)
      + c.dots(lights);
  },
});
