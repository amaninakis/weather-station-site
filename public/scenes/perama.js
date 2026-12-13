// Perama, Attica: the view from a balcony looking south-west over the Saronic Gulf.
// From left to right: Psyttaleia, Aegina far off with ships at anchor below it, the low Kynosoura peninsula
// in front, and the hills of Salamis on the right. A worked example of a scene; see docs/SCENES.md.
WX_SCENE({
  id: 'perama',
  facing: 240,          // compass direction the view looks towards
  horizon: 318,         // where the sea meets the sky: the sun and moon rise and set here
  culminationX: 600,    // on a computer the sun is highest above x = 600, which is true south in this view

  // colours of this view's landmarks at each time of day (mixed smoothly in between)
  colors: {
    night: { aegina: '#18263D', psyt: '#0E182A', kyn: '#0A1322', sal: '#101B2E', ship: '#0A1322' },
    dawn: { aegina: '#8E8AA6', psyt: '#4A5272', kyn: '#3A4462', sal: '#465070', ship: '#3A4560' },
    dusk: { aegina: '#7E7896', psyt: '#3C4564', kyn: '#2C3550', sal: '#38425F', ship: '#2F3A54' },
    day: { aegina: '#86A1BC', psyt: '#5F7A8C', kyn: '#4A6576', sal: '#5A7587', ship: '#34495A' },
  },
  // how much cloud and rain grey each colour: far things more, near things less
  haze: { aegina: 0.5, psyt: 0.3, kyn: 0.3, sal: 0.3, ship: 0.3 },

  names: {
    el: ['Ψυττάλεια', 'Αίγινα', 'Κυνόσουρα', 'Σαλαμίνα'],
    en: ['Psyttaleia', 'Aegina', 'Kynosoura', 'Salamis'],
  },

  draw(c) {
    const p = c.p, N = c.pick(this.names);
    const sal = 'M1060 338 C1090 330 1125 318 1160 307 C1190 297 1220 287 1250 282 C1275 279 1300 284 1325 291 C1360 299 1400 301 1440 303 L1440 340 L1060 340 Z';
    const kyn = 'M630 337 C652 332 690 330 740 329.5 C800 329 860 328.5 920 328 C980 327.5 1030 326.5 1070 325 C1105 323.5 1135 322 1160 322.5 C1185 323 1205 327 1225 333 C1235 336 1242 338 1246 340 L630 340 Z';
    // night lights: Salamis shore and hillside, Kynosoura, Psyttaleia, ships at anchor and the shore of Aegina
    const lights = [[1150, 322, 1.1], [1196, 314, 1.2], [1262, 306, 1], [1300, 310, 1.1], [1350, 314, 1], [1400, 312, 1.1], [1120, 330, 1],
      [900, 327.5, 0.9], [1040, 325.5, 0.9], [695, 316.8, 1], [766, 316.8, 1], [841, 316.8, 1], [440, 323.5, 1],
      [618, 317.3, 0.7], [632, 317, 0.6], [645, 316.6, 0.8], [661, 316.4, 0.6], [676, 315.8, 0.7], [742, 315.6, 0.7], [757, 316, 0.6], [779, 316.4, 0.8],
      [796, 316.7, 0.6], [818, 317, 0.7], [834, 317.2, 0.6], [852, 317.5, 0.7], [866, 317.7, 0.6], [700, 312, 0.6], [726, 310.5, 0.6]];
    return ''
      // distant Peloponnese hills either side of Aegina
      + `<path d="M470 318 C510 314 548 310 590 311 C620 312 640 309 662 310 L690 318 Z" fill="${p.far}"/>`
      + `<path d="M880 318 C915 313 950 309 995 309 C1035 309 1060 312 1080 314 C1095 312 1110 311 1125 314 L1140 318 Z" fill="${p.far}"/>`
      // Aegina
      + `<path d="M610 318 C640 315 668 310 690 303 C702 298 709 294 716 293 C724 294 734 299 748 303 C778 309 812 311 846 314 L872 318 Z" fill="${p.aegina}"/>`
      // the sea
      + `<defs><linearGradient id="perama-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.seaFar}"/><stop offset="1" stop-color="${p.seaNear}"/></linearGradient></defs>`
      + `<rect y="318" width="1440" height="102" fill="url(#perama-sea)"/>`
      // ships at anchor
      + `<g fill="${p.ship}"><rect x="690" y="316" width="10" height="2"/><rect x="724" y="316.5" width="7" height="1.6"/><rect x="760" y="316" width="12" height="2"/><rect x="804" y="316.5" width="8" height="1.6"/><rect x="836" y="316" width="11" height="2"/><rect x="874" y="316.5" width="7" height="1.6"/></g>`
      // Psyttaleia, Salamis, Kynosoura
      + `<path d="M384 330 C396 326 414 324 438 323.5 C462 323 482 324 496 327 L504 330 Z" fill="${p.psyt}"/>`
      + `<path d="${sal}" fill="${p.sal}"/><path d="${kyn}" fill="${p.kyn}"/>`
      + c.snowOn(sal, 0.7) + c.snowOn(kyn, 0.5)
      + c.sunOnWater([344, 356, 368])
      + c.moonOnWater([346, 358, 371, 386])
      + c.whitecaps(342, 412)
      + c.dots(lights)
      + c.label(N[0], 444, 346) + c.label(N[1], 716, 288) + c.label(N[2], 880, 356) + c.label(N[3], 1252, 300);
  },
});
