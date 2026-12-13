// Scene lab: draws the sky picture for any time and weather, at computer and phone sizes. Licensed under the GNU GPL v3 or later.
(function () {
  const { skyState, sceneSVG, dayOf, midnight, time } = window.WX;
  const $ = (id) => document.getElementById(id);
  const CONDS = ['', 'sunny', 'clear-night', 'partlycloudy', 'cloudy', 'windy', 'windy-variant', 'fog', 'rainy', 'pouring', 'lightning', 'lightning-rainy', 'hail', 'snowy', 'snowy-rainy', 'exceptional'];
  $('cond').innerHTML = CONDS.map((c) => `<option value="${c}">${c || '(none)'}</option>`).join('');
  $('scene').innerHTML = Object.keys(window.WX_SCENES || {}).map((s) => `<option${s === WX.scene.id ? ' selected' : ''}>${s}</option>`).join('');
  $('scene').addEventListener('change', () => { location.search = '?scene=' + $('scene').value; });
  $('date').value = dayOf(Date.now() / 1000);
  const now = Date.now();
  $('time').value = Math.round((now - midnight(now)) / 6e4 / 5) * 5;

  // the same sums the site does to find which part of the 1440 x 420 drawing is on screen, at the real size
  function viewFor(W2, H2) {
    const k = Math.max(W2 / 1440, H2 / 420), vw = W2 / k;
    return { vx0: 720 - vw / 2, vx1: 720 + vw / 2, phone: W2 < 700, zone: null };
  }
  function draw() {
    const [y, m, d] = $('date').value.split('-').map(Number);
    const ms = midnight(Date.UTC(y, m - 1, d, 12)) + (+$('time').value) * 6e4;
    const st = skyState(ms);
    const w = { cond: $('cond').value || null, wind: +$('wind').value, wdir: +$('wdir').value, rr: +$('rr').value, temp: +$('temp').value };
    $('timeOut').textContent = `${time(ms / 1000)} · sun ${st.el.toFixed(1)}°, moon ${st.moon.el.toFixed(1)}°`;
    ['wind', 'wdir', 'rr', 'temp'].forEach((k) => { $(k + 'Out').textContent = $(k).value; });
    $('desk').querySelector('.sky').innerHTML = sceneSVG(st, w, viewFor(1360, 500));
    $('phone').querySelector('.sky').innerHTML = sceneSVG(st, w, viewFor(390, 620));
  }
  ['date', 'time', 'cond', 'wind', 'wdir', 'rr', 'temp'].forEach((id) => $(id).addEventListener('input', draw));
  draw();
})();
