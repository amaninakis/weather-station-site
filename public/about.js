// Weather station site: the About page (station text, licence, data download). Licensed under the GNU GPL v3 or later.
(function () {
  const { S, t, pick, esc, $, dayOf, licenceUrl } = window.WX;
  const paras = pick(S.about) || [];
  // the contact address is put together here, so it never appears whole in the page source
  const hasMail = S.email && S.email.user && S.email.host;
  const mail = hasMail ? `<a class="mail" href="#">email</a><noscript>${esc(S.email.user)} [at] ${esc(S.email.host.replace(/\./g, ' [dot] '))}</noscript>` : '';
  // fills {word} placeholders with HTML that is already safe
  const html = (key, vars) => esc(t(key, Object.fromEntries(Object.keys(vars).map((k, i) => [k, `\u0000${i}\u0000`]))))
    .replace(/\u0000(\d+)\u0000/g, (m, i) => Object.values(vars)[+i]);
  let out = `<h2>${esc(t('a_station'))}</h2>${(Array.isArray(paras) ? paras : [paras]).map((p) => `<p>${esc(p)}</p>`).join('')}`;
  if (S.forecast === 'open-meteo') out += `<h2>${esc(t('a_forecast'))}</h2><p>${html('a_om', { link: '<a href="https://open-meteo.com/">Open-Meteo.com</a>' })}</p>`;
  if (S.licence && S.licence.name) {
    const lic = `<a href="${esc(licenceUrl())}">${esc(S.licence.name)}</a>`;
    out += `<h2>${esc(t('a_licence'))}</h2><p>${html(S.licence.nonCommercial ? 'a_lic_text_nc' : 'a_lic_text', { licence: lic, credit: esc(pick(S.credit) || '') })}`
      + (hasMail ? ' ' + html(S.licence.nonCommercial ? 'a_lic_contact' : 'a_contact', { mail }) : '') + '</p>';
  } else if (hasMail) out += `<p>${html('a_contact', { mail })}</p>`;
  out += `<h2>${esc(t('a_credits'))}</h2><p>${html('a_credits_text', {
    font: '<a href="https://github.com/mozilla/Fira">Fira Sans</a>', ofl: '<a href="/fonts/OFL.txt">SIL Open Font License</a>',
    noaa: '<a href="https://gml.noaa.gov/grad/solcalc/">NOAA</a>', suncalc: '<a href="https://github.com/mourner/suncalc">SunCalc</a>',
    bsd: '<a href="https://github.com/mourner/suncalc/blob/master/LICENSE">BSD</a>',
  })}</p>`;
  $('#about').innerHTML = out;
  if (hasMail) document.querySelectorAll('a.mail').forEach((a) => { a.textContent = S.email.user + '@' + S.email.host; a.href = 'mai' + 'lto:' + a.textContent; });

  // download form
  const today = dayOf(Date.now() / 1000), week = dayOf(Date.now() / 1000 - 6 * 86400);
  $('#to').value = today; $('#from').value = week; $('#to').max = today; $('#from').max = today;
  function link() {
    const p = new URLSearchParams({ res: $('#res').value, format: $('#fmt').value, from: $('#from').value, to: $('#to').value });
    $('#go').href = '/api/export?' + p.toString();
  }
  ['#res', '#fmt', '#from', '#to'].forEach((s) => $(s).addEventListener('change', link));
  link();
})();
