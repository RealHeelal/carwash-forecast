// The forecast page (home and city pages). Needs score.js, sky.js and translations.js first.
// window.CWF_PAGE is null on the home page and { city, cc, lat, lon, lang } on a city page.
const PAGE = window.CWF_PAGE || null;
const $ = (id) => document.getElementById(id);
const hero = $('hero');

const TIPS = { SA: 'tip_saudi_shamal', AE: 'tip_uae_humidity', KW: 'tip_kuwait_summer', GB: 'tip_uk_salt', DE: 'tip_de_winter', IN: 'tip_india_monsoon' };

currentLang = detectInitialLanguage(PAGE && PAGE.lang);
let currentCity = PAGE ? PAGE.city : '';
let currentCountryCode = PAGE ? PAGE.cc : '';
let weatherData = null, airData = null, forecastTs = 0;
let currentScore = 0, bestDayIndex = -1, nextGoodIndex = -1;
let reqSeq = 0, geoSettled = false, lastRequest = null, loadWatch = null, counterTimer = null, toastTimer = null;

// °F/mph only for US places, unless the visitor picked units themselves.
let chosenUnits = store.get('cwf_units');
const U = () => chosenUnits || (currentCountryCode === 'US' ? 'F' : 'C');
const fmtTemp = (c, unit = true) => `${Math.round(U() === 'F' ? c * 9 / 5 + 32 : c)}°${unit ? U() : ''}`;
const fmtWind = (k) => U() === 'F' ? `${Math.round(k * 0.621371)} mph` : `${Math.round(k)} km/h`;
const dayName = (i) => i === 0 ? t('today_label') : i === 1 ? t('tomorrow_label') : t('days')[forecastDay(weatherData, i)];

$('year').innerText = new Date().getFullYear();
$('lang-switcher').value = currentLang;
$('units-label').innerText = `°${U()}`;
applyTranslations();
if ('serviceWorker' in navigator) addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
start();

function start() {
  if (PAGE) return void loadDataForLocation(PAGE.lat, PAGE.lon, PAGE.city, PAGE.cc);
  // Links from the widget carry the place: /?lat=18.2&lon=42.5&name=Abha&cc=SA
  const q = new URLSearchParams(location.search);
  const lat = parseFloat(q.get('lat')), lon = parseFloat(q.get('lon'));
  if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return void loadDataForLocation(lat, lon, (q.get('name') || '').slice(0, 60), (q.get('cc') || '').slice(0, 2).toUpperCase());
  const last = store.json('cwf_last', null);
  if (last && last.lat != null) loadDataForLocation(last.lat, last.lon, last.city, last.cc);
  else detectLocation();
}

// --- settings
function toggleTheme() {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  store.set('cwf_theme', theme);
  updatePromo();
}
function toggleUnits() {
  chosenUnits = U() === 'F' ? 'C' : 'F';
  store.set('cwf_units', chosenUnits);
  $('units-label').innerText = `°${U()}`;
  if (weatherData) renderAll(weatherData, airData);
}
function toast(msg) {
  const el = $('toast'); el.innerText = msg; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 5000);
}

// --- finding the place
function detectLocation() {
  setLoading(t('location_detecting'));
  geoSettled = false;
  const settle = (fn) => { if (geoSettled) return; geoSettled = true; clearTimeout(guard); fn(); };
  // The browser's own timeout only starts after the user answers the prompt, so guard it ourselves.
  const guard = setTimeout(() => settle(fallbackLocation), 6000);
  if (!navigator.geolocation) return settle(fallbackLocation);
  navigator.geolocation.getCurrentPosition(
    (pos) => settle(() => loadDataForLocation(pos.coords.latitude, pos.coords.longitude)),
    () => settle(fallbackLocation),
    { timeout: 6000, maximumAge: 600000 }
  );
}

async function fallbackLocation() {
  const id = reqSeq;
  try {
    const data = await (await fetchT('https://get.geojs.io/v1/ip/geo.json', 5000)).json();
    if (id !== reqSeq) return;
    if (!data.latitude || !data.longitude) throw new Error('no location');
    await loadDataForLocation(data.latitude, data.longitude, data.city, data.country_code);
  } catch (e) {
    if (id === reqSeq) noForecast(t('error_location'), false);
  }
}

async function getCityName(lat, lon) {
  try {
    const { address: a } = await (await fetchT(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&accept-language=${currentLang}`, 5000)).json();
    return { city: a.city || a.town || a.village || a.county || '', cc: (a.country_code || '').toUpperCase() };
  } catch (e) { return { city: '', cc: '' }; }
}

async function loadDataForLocation(lat, lon, city, cc) {
  const id = ++reqSeq;
  geoSettled = true;
  lastRequest = [lat, lon, city, cc];
  setLoading(city ? t('loading').replace('{city}', cityLabel(city)) : t('location_detecting'));
  try {
    if (!city) {
      ({ city, cc } = await getCityName(lat, lon));
      if (id !== reqSeq) return;
      if (!city) city = `${(+lat).toFixed(2)}, ${(+lon).toFixed(2)}`;
    }
    currentCity = city; currentCountryCode = cc;
    setCityName(city);
    const data = await getForecast(lat, lon);
    if (id !== reqSeq) return;
    weatherData = data.weather; airData = data.air; forecastTs = data.ts;
    if (!PAGE) store.set('cwf_last', JSON.stringify({ lat: +lat, lon: +lon, city, cc }));
    $('units-label').innerText = `°${U()}`;
    clearTimeout(loadWatch);
    hero.classList.remove('is-loading');
    if (data.stale) showStatus(t('cached_note'), false); else hideStatus();
    renderAll(weatherData, airData);
    hero.classList.remove('arrive'); void hero.offsetWidth; hero.classList.add('arrive');
  } catch (e) {
    if (id === reqSeq) noForecast(t('error_weather'), true);
  }
}

function setLoading(msg) {
  hero.classList.add('is-loading');
  hero.dataset.verdict = 'none'; hero.dataset.car = 'plain';
  $('verdict-title').innerText = msg;
  hideStatus();
  clearTimeout(loadWatch);
  // Give up after 20 seconds and offer the city search.
  loadWatch = setTimeout(() => { reqSeq++; geoSettled = true; noForecast(t('error_location'), !!lastRequest); }, 20000);
}
function noForecast(msg, withRetry) {
  clearTimeout(loadWatch);
  $('verdict-title').innerText = t('tagline');
  if (!currentCity) setCityName('');
  showStatus(msg, withRetry);
  toggleSearch(true);
}

function setCityName(city) {
  const el = $('current-city-name');
  el.removeAttribute('data-i18n');
  el.dataset.city = city || '';
  el.innerText = city ? cityLabel(city) : t('location_change');
}
function refreshCityName() {
  const el = $('current-city-name');
  if (el.dataset.city !== undefined) setCityName(el.dataset.city);
  updatePromo();
}

function showStatus(msg, withRetry) {
  const box = $('status-message');
  box.textContent = msg;
  if (withRetry && lastRequest) {
    const b = document.createElement('button');
    b.className = 'btn'; b.innerText = t('retry');
    b.onclick = () => loadDataForLocation(...lastRequest);
    box.appendChild(b);
  }
  box.hidden = false;
}
function hideStatus() { $('status-message').hidden = true; }

// --- city search
function toggleSearch(force) {
  const box = $('search-container');
  box.hidden = force === undefined ? !box.hidden : !force;
  $('place-btn').setAttribute('aria-expanded', String(!box.hidden));
  if (!box.hidden) $('city-search-input').focus();
}
$('search-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = $('city-search-input').value.trim(); if (!q) return;
  const list = $('search-results'); list.innerHTML = ''; list.hidden = false;
  const note = (msg) => { const li = document.createElement('li'); li.className = 'note'; li.innerText = msg; list.appendChild(li); };
  let data;
  try { data = await searchPlaces(q, currentLang); } catch (err) { note(t('error_weather')); return; }
  if (!data.length) { note(t('search_none')); return; }
  data.forEach(p => {
    const li = document.createElement('li'); li.innerText = p.label; li.tabIndex = 0; li.setAttribute('role', 'button');
    const pick = () => { list.hidden = true; toggleSearch(false); saveRecent(p); loadDataForLocation(p.lat, p.lon, p.name, p.cc); };
    li.onclick = pick;
    li.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(); } };
    list.appendChild(li);
  });
});

// Recently searched places, kept on this device only.
function saveRecent({ name, lat, lon, cc }) {
  const list = store.json('cwf_recent', []).filter(p => p.name !== name);
  store.set('cwf_recent', JSON.stringify([{ name, lat, lon, cc }, ...list].slice(0, 4)));
}
function renderRecent() {
  const box = $('recent-cities'); box.innerHTML = '';
  store.json('cwf_recent', []).filter(p => p.name !== currentCity).slice(0, 3).forEach(p => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'link-btn'; b.innerText = cityLabel(p.name);
    b.onclick = () => loadDataForLocation(p.lat, p.lon, p.name, p.cc);
    box.appendChild(b);
  });
}

// --- drawing the forecast
function renderAll(wData, aData) {
  const score = calculateWashScore(wData, aData);
  const best = findBestDay(wData, aData, score);
  bestDayIndex = best.bestDayIdx;
  renderVerdict(score, wData, aData);
  renderWhen(best.scores, wData);
  renderWeek(best.scores, wData);
  renderBestDay(wData);
  renderReadings(wData, aData);
  renderWhy(wData, aData, score);
  renderHistory();
  renderRecent();
  updatePromo();
  const ll = isFinite(+lastRequest[0]) ? `/@${(+lastRequest[0]).toFixed(4)},${(+lastRequest[1]).toFixed(4)},13z` : '';
  $('nearby-btn').href = `https://www.google.com/maps/search/${encodeURIComponent(t('nearby_query'))}${ll}`;
  const tip = TIPS[currentCountryCode];
  $('tip').hidden = !tip; if (tip) $('tip').innerText = t(tip);
  setTimeout(() => dailyNotification(score), 1000);
}

function renderVerdict(score, wData, aData) {
  const b = band(score), title = plain(t(`verdict_${b}`)), dust = dustOr0(aData);
  hero.dataset.verdict = b;
  hero.dataset.car = carState(score, wData, aData);
  $('verdict-title').innerText = title;
  $('dust-warning').hidden = dust <= 400; $('dust-warning').innerText = t('dust_warning');
  const sr = `${title}. ${t('score_label')}: ${score} / 100`;
  if ($('verdict-sr').innerText !== sr) $('verdict-sr').innerText = sr;

  const el = $('score-value'); let n = 0;
  clearInterval(counterTimer);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || currentScore === score) el.innerText = score;
  else counterTimer = setInterval(() => { n = Math.min(score, n + 4); el.innerText = n; if (n >= score) clearInterval(counterTimer); }, 20);
  currentScore = score;

  const kind = weatherKind(wData, aData), rain = wData.daily.precipitation_probability_max[0] || 0;
  if (window.Sky) Sky.set({ kind, wind: wData.daily.windspeed_10m_max[0] || 0, intensity: kind === 'dust' ? Math.min(1, dust / 300) : kind === 'snow' ? 1 : rain / 100 });
}

// A time today when today is worth it; otherwise the next good day.
function renderWhen(scores, wData) {
  const good = currentScore >= 60;
  nextGoodIndex = good ? -1 : nextGoodDay(scores);
  $('when-label').innerText = t(good ? 'best_hour_label' : 'next_good_day');
  $('when-value').innerText = good ? bestHour(wData) || t('best_hour_none') : `${dayName(nextGoodIndex)} (${scores[nextGoodIndex]}/100)`;
  $('when-cal').hidden = good;
}

function renderWeek(scores, wData) {
  $('week').innerHTML = scores.map((s, i) => `<li class="day${i === bestDayIndex ? ' is-best' : ''}" data-band="${band(s)}">
    <span class="day-name">${i === 0 ? t('today_label') : t('days')[forecastDay(wData, i)]}</span>
    ${getWeatherIcon(wData.daily.weathercode[i])}
    <span class="day-temp num">${fmtTemp(wData.daily.temperature_2m_max[i], false)}</span>
    <span class="day-bar num" style="--h:${s}px">${s}</span>${i === bestDayIndex ? `<span class="sr-only">${t('best_tag')}</span>` : ''}
  </li>`).join('');
}

function renderBestDay(wData) {
  const rain = wData.daily.precipitation_probability_max;
  const dryAfter = (i) => { let n = 0; while (i + n + 1 < 7 && rain[i + n + 1] < 20) n++; return n; };
  const hasWindow = rain.some((_, i) => dryAfter(i) >= 2);
  const line = $('best-day');
  if (!hasWindow) line.innerText = t('no_window');
  else {
    line.textContent = `${t('best_day_label')} `;
    const b = document.createElement('strong'); b.innerText = dayName(bestDayIndex); line.append(b);
    const clear = dryAfter(bestDayIndex);
    if (clear) line.append(' ' + t('best_day_suffix').replace('{n}', clear));
  }
  $('add-cal-btn').hidden = !hasWindow;
  const hours = calcSurvivalHours(bestDayIndex, wData);
  $('clean-bar').style.setProperty('--w', `${Math.min(100, hours / 168 * 100)}%`);
  $('clean-hours').innerText = `${hours}${currentLang === 'ar' ? '' : 'h'} ${t('clean_hours')}`;
}

function renderReadings(wData, aData) {
  const d = wData.daily, rain = d.precipitation_probability_max, wind = d.windspeed_10m_max[0], dust = dustLevel(aData), hum = wData.hourly.relativehumidity_2m[12];
  const level = (v, low, med, high) => v > high ? ['extreme', 'ext'] : v > med ? ['high', 'high'] : v > low ? ['medium', 'med'] : ['low', 'low'];
  const next = rain.findIndex(v => (v || 0) >= 40);
  const rows = [
    ['rain_label', `${Math.round(rain[0] || 0)}%`, level(rain[0], 15, 30, 50)],
    ['wind_label', fmtWind(wind), level(wind, 20, 35, 50)],
    ['dust_label', dust === null ? '--' : `${Math.round(dust)} µg/m³`, dust === null ? null : level(dust, 50, 100, 200)],
    ['humidity_label', hum == null ? '--' : `${Math.round(hum)}%`, hum == null ? null : level(hum, 65, 70, 85)],
    ['temp_label', fmtTemp(d.temperature_2m_max[0]), null],
  ];
  $('readings').innerHTML = rows.map(([k, v, l]) => `<tr><th scope="row">${t(k)}</th><td class="val"><bdi>${v}</bdi></td><td class="lvl">${l ? `<span class="level-${l[1]}">${t(l[0])}</span>` : ''}</td></tr>`).join('')
    + `<tr><th scope="row">${t('next_rain_label')}</th><td class="val" colspan="2">${next < 0 ? t('next_rain_none') : `${dayName(next)} (<bdi>${Math.round(rain[next])}%</bdi>)`}</td></tr>`;
}

// The factors that moved today's score, same thresholds as calculateWashScore.
function renderWhy(wData, aData, score) {
  const list = $('why-list'); list.innerHTML = '';
  const rain = wData.daily.precipitation_probability_max, wind = wData.daily.windspeed_10m_max[0];
  const hum = wData.hourly.relativehumidity_2m[12] || 0, dust = dustOr0(aData), vis = wData.hourly.visibility[12] || 10000;
  const items = [];
  const add = (key, v) => items.push(t(key).replace('{v}', typeof v === 'number' ? Math.round(v) : v));
  if (rain[0] > 15) add('f_rain_today', rain[0]);
  if (rain[1] > 30) add('f_rain_tomorrow', rain[1]);
  if (dust > 50) add('f_dust', dust);
  if (wind > 20) add('f_wind', fmtWind(wind));
  if (hum > 70) add('f_humid', hum);
  if (vis < 5000) add('f_vis', 0);
  const hi = dayTmax(wData, 0), lo = dayTmin(wData, 0);
  if (hi !== null && hi <= 0) items.unshift(t('f_freeze').replace('{v}', fmtTemp(hi)));
  else if (hi !== null && hi < 5) add('f_cold', fmtTemp(hi));
  if (hi !== null && hi > 0 && lo !== null && lo <= -2) add('f_night_freeze', fmtTemp(lo));
  const pollen = dayPollen(aData, 0);
  if (pollenPenalty(pollen)) add('f_pollen', pollen);
  const row = (txt, good) => { const li = document.createElement('li'); if (good) li.className = 'good'; const s = document.createElement('span'); s.innerText = txt; li.append(s); list.append(li); };
  if (!items.length || score >= 80) row(rain.slice(1, 4).filter(v => v < 15).length >= 2 ? t('f_dry') : t('why_good'), true);
  items.slice(0, 3).forEach(txt => row(txt));
  $('updated-time').innerText = `${t('updated_label')} ${new Date(forecastTs).toLocaleTimeString(currentLang, { hour: '2-digit', minute: '2-digit' })}`;
}

// The live sample in the widget section shows the place on screen.
function updatePromo() {
  const frame = $('promo-frame'); if (!frame || !lastRequest || !currentCity) return;
  const src = '/embed?' + new URLSearchParams({ lat: lastRequest[0], lon: lastRequest[1], name: currentCity, cc: currentCountryCode || '', lang: currentLang, theme: document.documentElement.dataset.theme });
  if (frame.getAttribute('src') !== src) frame.src = src;
}

// --- calendar, log, notifications
function addToCalendar(idx) {
  if (!weatherData || idx < 0) return;
  const iso = weatherData.daily.time[idx], day = iso.replace(/-/g, '');
  const next = new Date(Date.parse(iso) + 864e5).toISOString().slice(0, 10).replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const where = currentCity ? ` (${cityLabel(currentCity)})` : '';
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CarWashForecast//EN', 'BEGIN:VEVENT',
    `UID:${day}-${Math.random().toString(36).slice(2)}@carwashforecast.com`, `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next}`,
    `SUMMARY:${(t('cal_title') + where).replace(/([\\;,])/g, '\\$1')}`,
    'DESCRIPTION:https://www.carwashforecast.com', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  save(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), 'car-wash.ics');
}
function save(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function logWash() {
  if (!weatherData) return;
  const history = store.json('wash_history', []);
  history.unshift({ date: new Date().toISOString(), score: currentScore, location: currentCity || '' });
  store.set('wash_history', JSON.stringify(history.slice(0, 50)));
  renderHistory();
  toast(t('logged'));
}

function renderHistory() {
  const history = store.json('wash_history', []), list = $('history-list');
  const days = history.length ? Math.floor((Date.now() - new Date(history[0].date)) / 864e5) : 0;
  $('history-reminder').hidden = days < 14;
  if (!history.length) { list.innerHTML = `<p class="empty">${t('history_empty')}</p>`; return; }
  const nDays = (n) => n === 1 ? t('stat_one_day') : t('stat_days').replace('{n}', n);
  const avg = Math.round(history.reduce((a, h) => a + (+h.score || 0), 0) / history.length);
  const cells = [[t('stat_washes'), history.length], [t('stat_avg_score'), `${avg}/100`], [t('stat_since'), days ? nDays(days) : t('today_label')]];
  if (history.length > 1) {
    const span = (new Date(history[0].date) - new Date(history[history.length - 1].date)) / 864e5;
    cells.push([t('stat_every'), nDays(Math.max(1, Math.round(span / (history.length - 1))))]);
  }
  list.innerHTML = `<div class="history-stats">${cells.map(([k, v]) => `<div><strong class="num">${v}</strong><small>${k}</small></div>`).join('')}</div>`
    + history.slice(0, 10).map(h => `<div class="history-row"><span>${new Date(h.date).toLocaleDateString(currentLang)} · ${escapeHtml(cityLabel(h.location || ''))}</span><span class="num" data-band="${band(+h.score)}">${+h.score || 0}/100</span></div>`).join('');
}

async function subscribePush() {
  if (!('Notification' in window)) return toast(t('notify_unsupported'));
  if (await Notification.requestPermission() !== 'granted') return;
  store.set('push_subscribed', 'true');
  toast(t('subscribe_success'));
  $('subscribe-btn').hidden = true;
}
// Once a day, when the site is opened, for visitors who asked for it.
function dailyNotification(score) {
  if (!('Notification' in window) || store.get('push_subscribed') !== 'true' || Notification.permission !== 'granted') return;
  $('subscribe-btn').hidden = true;
  const today = new Date().toDateString();
  if (store.get('last_notif_date') === today) return;
  store.set('last_notif_date', today);
  const body = shareText();
  navigator.serviceWorker.ready.then(reg => reg.showNotification(t('app_name'), { body })).catch(() => { try { new Notification(t('app_name'), { body }); } catch (e) {} });
}

// --- sharing
const shareText = () => t('share_text_template').replace('[SCORE]', currentScore);
function openShare() {
  if (!weatherData) return;
  $('native-share-btn').hidden = !navigator.share;
  $('share-modal').showModal();
}
$('share-modal').addEventListener('click', (e) => { if (e.target.id === 'share-modal') e.target.close(); });
function shareOnWhatsApp() { window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText())}`, '_blank'); }
async function shareOnX() {
  window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText())}`, '_blank');
  await downloadCanvas();
  toast(t('share_x_downloaded'));
}
const canvasBlob = async () => { const c = await scoreCanvas(); return new Promise(r => c.toBlob(r, 'image/png')); };
async function downloadCanvas() { save(await canvasBlob(), `WashScore-${currentCity || 'city'}.png`); }
async function nativeShareCanvas() {
  try { await navigator.share({ title: t('score_label'), text: shareText(), files: [new File([await canvasBlob()], 'WashScore.png', { type: 'image/png' })] }); } catch (e) {}
}

// The hero as a 1080 square: verdict colour, score, the car, the road.
async function scoreCanvas() {
  const c = document.createElement('canvas'); c.width = c.height = 1080;
  const x = c.getContext('2d'), rtl = currentLang === 'ar', side = rtl ? 1000 : 80;
  const font = (w, px) => { x.font = `${w} ${px}px Alexandria, 'IBM Plex Sans Arabic', Arial, sans-serif`; };
  const fit = (txt, w, px, y) => { do font(w, px--); while (x.measureText(txt).width > 920 && px > 24); x.fillText(txt, side, y); };
  x.fillStyle = getComputedStyle(hero).getPropertyValue('--v').trim() || '#9ad3f2'; x.fillRect(0, 0, 1080, 1080);
  x.fillStyle = '#0b1b2b'; x.fillRect(0, 930, 1080, 150);
  x.direction = rtl ? 'rtl' : 'ltr'; x.textAlign = rtl ? 'right' : 'left';
  const date = new Date().toLocaleDateString(currentLang, { weekday: 'long', month: 'long', day: 'numeric' });
  fit(`${cityLabel(currentCity)} · ${date}`, 600, 40, 130);
  fit(plain(t(`verdict_${band(currentScore)}`)), 800, 96, 260);
  font(800, 270); x.fillText(currentScore, side, 540);
  const w = x.measureText(String(currentScore)).width;
  x.direction = 'ltr'; font(600, 44); x.fillText('/100', rtl ? side - w - 24 : side + w + 24, 540);
  const svg = document.querySelector('.hero .car').cloneNode(true);
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); svg.setAttribute('width', 760); svg.setAttribute('height', 264);
  const show = { clean: ['foam', 'spark', 'shine'], dust: ['dust'], mud: ['mud'], snow: ['snow'] }[hero.dataset.car] || [];
  ['foam', 'spark', 'shine', 'dust', 'mud', 'snow'].forEach(k => { if (!show.includes(k)) svg.querySelectorAll(`.car-${k}`).forEach(n => n.remove()); });
  const img = new Image(); img.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await img.decode();
  x.save(); if (rtl) { x.translate(1080, 0); x.scale(-1, 1); } x.drawImage(img, 270, 672, 760, 264); x.restore();
  x.fillStyle = '#ffc83a'; for (let i = 0; i < 1080; i += 90) x.fillRect(i, 948, 52, 7);
  x.fillStyle = '#fff'; font(600, 38); x.direction = 'ltr'; x.textAlign = 'center'; x.fillText('carwashforecast.com', 540, 1028);
  return c;
}

// Product links open the visitor's own Amazon store.
const AMAZON = { ar: 'sa', 'en-GB': 'co.uk', fr: 'fr', de: 'de', tr: 'com.tr', es: 'es', it: 'it', ja: 'co.jp' };
document.querySelectorAll('.products a').forEach(a => {
  const l = navigator.language, tld = AMAZON[l] || AMAZON[l.split('-')[0]];
  if (tld) a.href = a.href.replace('amazon.com/', `amazon.${tld}/`);
});
