// The forecast page (home and city pages). Needs score.js, glass.js and translations.js first.
// window.CWF_PAGE is null on the home page and { city, cc, lat, lon, lang } on a city page.
const PAGE = window.CWF_PAGE || null;
const $ = (id) => document.getElementById(id);
const hero = $('hero'), glass = Glass.mount($('glass'));

// Local advice, shown only on a day it applies to.
const TIPS = {
  SA: ['tip_saudi_shamal', (r) => r.wind > 20 || r.dust > 50], AE: ['tip_uae_humidity', (r) => r.humidity > 65], KW: ['tip_kuwait_summer', (r) => r.high >= 35],
  GB: ['tip_uk_salt', (r) => r.high < 5], DE: ['tip_de_winter', (r) => r.high < 5], IN: ['tip_india_monsoon', (r) => r.rain > 30],
};

currentLang = detectInitialLanguage((PAGE && PAGE.lang) || window.PAGE_LANG);
let currentCity = PAGE ? PAGE.city : '';
let currentCountryCode = PAGE ? PAGE.cc : '';
let weatherData = null, airData = null, forecastTs = 0;
let currentScore = 0, bestDayIndex = -1, nextGoodIndex = -1;
let reqSeq = 0, geoSettled = false, lastRequest = null, loadWatch = null, toastTimer = null, failed = null;

// °F/mph only for US places, unless the visitor picked units themselves.
let chosenUnits = store.get('cwf_units');
const U = () => chosenUnits || (currentCountryCode === 'US' ? 'F' : 'C');
const fmtTemp = (c, unit = true) => `${Math.round(U() === 'F' ? c * 9 / 5 + 32 : c)}°${unit ? U() : ''}`;
const fmtWind = (k) => U() === 'F' ? `${Math.round(k * 0.621371)} mph` : `${Math.round(k)} km/h`;
const dayName = (i) => i === 0 ? t('today_label') : i === 1 ? t('tomorrow_label') : new Date(`${weatherData.daily.time[i]}T12:00Z`).toLocaleDateString(currentLang, { weekday: 'long', timeZone: 'UTC' });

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
  glass.redraw();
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
    if (id === reqSeq) noForecast('error_location', false);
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
    showStatus(data.stale ? t('cached_note') : '');
    $('details').hidden = false;
    renderAll(weatherData, airData, true);
  } catch (e) {
    if (id === reqSeq) noForecast('error_weather', true);
  }
}

function setLoading(msg) {
  failed = null;
  $('quick-cities').hidden = true;
  toggleSearch(false);
  hero.classList.add('is-loading'); hero.classList.remove('is-failed');
  hero.dataset.scene = 'none';
  $('verdict-title').innerText = msg; $('verdict-sr').innerText = msg; $('reason').innerText = '';
  $('dust-warning').hidden = true;
  showStatus('');
  emptyWeek();
  glass.idle(true);
  clearTimeout(loadWatch);
  // Give up after 20 seconds and offer the city search.
  loadWatch = setTimeout(() => { reqSeq++; geoSettled = true; noForecast('error_location', !!lastRequest); }, 20000);
}
// No answer to show: say why in its place, with one way on (try again, or search for a city).
function noForecast(key, withRetry) {
  clearTimeout(loadWatch);
  failed = [key, withRetry];
  $('details').hidden = true;
  // City pages take the place kept for the best time, so nothing below moves.
  const quick = $('quick-cities');
  quick.querySelectorAll('a').forEach(l => l.remove());
  quick.append(...[...document.querySelectorAll('.cities a')].filter(l => l.dataset.city !== currentCity).slice(0, 8).map(l => l.cloneNode(true)));
  quick.hidden = false;
  hero.classList.add('is-loading', 'is-failed');
  $('verdict-title').innerText = t(key); $('verdict-sr').innerText = t(key);
  if (!currentCity) setCityName('');
  showStatus('', withRetry);
  renderRecent();
  if (!withRetry && $('search-container').hidden) toggleSearch(true);
  glass.idle(false);
}

function setCityName(city) {
  const el = $('current-city-name');
  el.removeAttribute('data-i18n');
  el.dataset.city = city || '';
  el.innerText = city ? cityLabel(city) : t('location_change');
  $('place-btn').setAttribute('aria-label', city ? `${cityLabel(city)} – ${t('location_change')}` : t('location_change'));
}
function refreshCityName() {
  const el = $('current-city-name');
  if (el.dataset.city !== undefined) setCityName(el.dataset.city);
  if (failed) noForecast(...failed); else if (!weatherData) emptyWeek();
  updatePromo();
}

function showStatus(msg, withRetry) {
  const box = $('status-message'), again = withRetry && lastRequest;
  box.textContent = msg;
  if (again) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'act'; b.innerText = t('retry');
    b.onclick = () => loadDataForLocation(...lastRequest);
    box.appendChild(b);
  }
  box.hidden = !msg && !again;
}

// --- city search
function toggleSearch(force) {
  const box = $('search-container');
  box.hidden = force === undefined ? !box.hidden : !force;
  $('place-btn').setAttribute('aria-expanded', String(!box.hidden));
  hero.classList.toggle('is-searching', !box.hidden);
  if (!box.hidden) $('city-search-input').focus({ preventScroll: true });
}
$('search-container').addEventListener('keydown', (e) => { if (e.key === 'Escape') { toggleSearch(false); $('place-btn').focus(); } });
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
    const pick = () => { list.hidden = true; saveRecent(p); loadDataForLocation(p.lat, p.lon, p.name, p.cc); };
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
// land: a new place, so the wiper runs.
function renderAll(wData, aData, land) {
  const score = calculateWashScore(wData, aData);
  const best = findBestDay(wData, aData, score);
  bestDayIndex = best.bestDayIdx;
  renderVerdict(score, wData, aData, land);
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
  const [tip, applies] = TIPS[currentCountryCode] || [], d = wData.daily;
  const show = tip && applies({ wind: d.windspeed_10m_max[0], dust: dustOr0(aData), humidity: wData.hourly.relativehumidity_2m[12], high: dayTmax(wData, 0), rain: d.precipitation_probability_max[0] });
  $('tip').hidden = !show; if (show) $('tip').innerText = t(tip);
  setTimeout(() => dailyNotification(score), 1000);
}

function renderVerdict(score, wData, aData, land) {
  const title = t(`verdict_${band(score)}`), dust = dustOr0(aData), film = filmOf(wData, aData, score), causes = whyToday(wData, aData);
  // The reason under the verdict is whatever is on the glass.
  const main = causes.find(([kind]) => kind === film.kind) || causes[0];
  const reason = score >= 80 || !main ? goodReason(wData) : main[1];
  currentScore = score;
  $('verdict-title').innerText = title; $('reason').innerText = reason;
  $('score-value').innerText = score;
  $('dust-warning').hidden = dust <= 400; $('dust-warning').innerText = t('dust_warning');
  const sr = `${title}. ${reason} ${t('score_label')}: ${score} / 100`;
  if ($('verdict-sr').innerText !== sr) $('verdict-sr').innerText = sr;
  const kind = weatherKind(wData, aData), hot = (dayTmax(wData, 0) || 0) >= 40;
  hero.dataset.scene = film.kind === 'frost' ? 'snow' : { dust: 'dust', rain: 'rain', storm: 'rain', fog: 'fog', cloudy: 'fog' }[kind] || (hot ? 'heat' : 'clear');
  glass.show(score, film, land);
}

// A time today when today is worth it; otherwise the next good day. The one solid action follows.
function renderWhen(scores, wData) {
  const good = currentScore >= 60, cal = $('when-cal'), nearby = $('nearby-btn');
  nextGoodIndex = good ? -1 : nextGoodDay(scores);
  $('when-label').innerText = t(good ? 'best_hour_label' : 'next_good_day');
  const hour = good && bestHour(wData), value = $('when-value');
  if (hour) {
    const [from, to] = hour.split('–');
    if (currentLang === 'ar') value.innerText = `من ${from} إلى ${to}`; else value.innerText = hour;
  } else value.innerText = good ? t('best_hour_none') : dayName(nextGoodIndex);
  cal.hidden = good;
  nearby.className = good ? 'act' : 'link-btn';
}

function todayShort() { return currentLang === 'fr' ? 'Auj.' : t('today_label'); } // the French word is wider than a day
function weekDay(name, film, score, temp, extra = '') {
  return `<li class="day${extra ? ' is-best' : ''}"><span class="day-name">${name}</span>${gauge(score, film)}<span class="day-score num">${temp ? score : ''}</span><span class="day-temp num">${temp}</span>${extra}</li>`;
}
let weekScores = [];
function renderWeek(scores, wData) {
  weekScores = scores;
  $('week').innerHTML = scores.map((s, i) => weekDay(i === 0 ? todayShort() : t('days')[forecastDay(wData, i)], dayFilm(wData, airData, i), s, fmtTemp(wData.daily.temperature_2m_max[i], false),
    i === bestDayIndex ? `<span class="sr-only">${t('best_tag')}</span>` : '')).join('');
}
// The week before its numbers arrive, at its final size.
function emptyWeek() {
  const now = new Date().getDay();
  $('week').innerHTML = Array.from({ length: 7 }, (_, i) => weekDay(i === 0 ? todayShort() : t('days')[(now + i) % 7], 'none', 0, '')).join('');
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
    if (clear > 1) line.append(t('best_day_suffix').replace('{n}', clear));
  }
  $('add-cal-btn').hidden = !hasWindow || bestDayIndex === 0 || currentScore < 60; // below 60 the main button already adds a day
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

// The factors that moved today's score, same thresholds as calculateWashScore. Each is [what it leaves on the glass, sentence].
function whyToday(wData, aData) {
  const rain = wData.daily.precipitation_probability_max, wind = wData.daily.windspeed_10m_max[0];
  const hum = wData.hourly.relativehumidity_2m[12] || 0, dust = dustOr0(aData), vis = wData.hourly.visibility[12] || 10000;
  const items = [];
  // A reading in brackets keeps its order inside Arabic: (340 µg/m³), not (µg/m³ 340).
  const say = (key, v) => t(key).replace('{v}', typeof v === 'number' ? Math.round(v) : v).replace(/\(([^()\u0600-\u06ff]*)\)/, '(\u2066$1\u2069)');
  const add = (film, key, v) => items.push([film, say(key, v)]);
  if (rain[0] > 15) add('water', 'f_rain_today', rain[0]);
  if (rain[1] > 30) add('water', 'f_rain_tomorrow', rain[1]);
  if (dust > 50) add('dust', 'f_dust', dust);
  if (wind > 20) add('wind', 'f_wind', fmtWind(wind));
  if (hum > 70) add('mist', 'f_humid', hum);
  if (vis < 5000) add('mist', 'f_vis', 0);
  const hi = dayTmax(wData, 0), lo = dayTmin(wData, 0);
  if (hi !== null && hi <= 0) items.unshift(['frost', say('f_freeze', fmtTemp(hi))]);
  else if (hi !== null && hi < 5) add('frost', 'f_cold', fmtTemp(hi));
  if (hi !== null && hi > 0 && lo !== null && lo <= -2) add('frost', 'f_night_freeze', fmtTemp(lo));
  const pollen = dayPollen(aData, 0);
  if (pollenPenalty(pollen)) add('pollen', 'f_pollen', pollen);
  return items;
}
const goodReason = (wData) => t(wData.daily.precipitation_probability_max.slice(1, 4).filter(v => v < 15).length >= 2 ? 'f_dry' : 'why_good');

// Where today's score falls: the part of the glass that means wait, care or wash, and the wiper on it.
function renderScale(score) {
  const dir = document.documentElement.dir === 'rtl' ? 1 : -1;
  const at = (s, r) => { const a = wipeAngle(s); return [(120 + dir * r * Math.cos(a)).toFixed(1), (112 - r * Math.sin(a)).toFixed(1)]; };
  const part = (from, to, cls) => `<path class="${cls}" d="M${at(from, 88)}A88 88 0 0 ${dir > 0 ? 0 : 1} ${at(to, 88)}L120 112z"/>`;
  const mark = (s) => { const [x, y] = at(s, 101); return `<text x="${x}" y="${+y + 4}">${s}</text>`; };
  $('scale').innerHTML = `<svg viewBox="0 0 240 120">${part(0, 60, 's-wait')}${part(60, 80, 's-care')}${part(80, 100, 's-wash')}${[0, 60, 80, 100].map(mark).join('')}<path class="s-blade" d="M120 112L${at(score, 84)}"/><circle cx="120" cy="112" r="6"/></svg>`;
}

function renderWhy(wData, aData, score) {
  renderScale(score);
  const items = whyToday(wData, aData).slice(0, 3).map(([, text]) => ({ text }));
  if (!items.length || score >= 80) items.unshift({ text: goodReason(wData), good: true });
  $('why-list').replaceChildren(...items.map(({ text, good }) => { const li = document.createElement('li'); li.innerText = text; if (good) li.className = 'good'; return li; }));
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
const SHARE_URL = `https://www.carwashforecast.com${PAGE ? location.pathname : '/'}`;
// The answer in words: place and verdict, the reason, when to wash, and the link. No coordinates.
function shareText() {
  const when = $('when-value').innerText, good = currentScore >= 60;
  const lines = [`${cityLabel(currentCity)}: ${$('verdict-title').innerText} (${currentScore}/100)`, $('reason').innerText,
    good && !bestHour(weatherData) ? '' : `${$('when-label').innerText}: ${when}`, bestDayIndex > 0 && dayName(bestDayIndex) !== when ? $('best-day').innerText : ''];
  return [...lines.filter(Boolean), SHARE_URL].join('\n').replace(currentLang === 'ar' ? /$^/ : /[\u2066\u2069]/g, '');
}
let card = null; // the picture is ready before a button is pressed: phones only allow sharing straight after a tap
async function openShare() {
  if (!weatherData) return;
  $('native-share-btn').hidden = !navigator.share;
  $('share-modal').showModal();
  const img = $('share-preview');
  card = null; img.removeAttribute('src');
  const blob = await canvasBlob();
  if (img.dataset.url) URL.revokeObjectURL(img.dataset.url);
  card = blob; img.src = img.dataset.url = URL.createObjectURL(blob); img.alt = shareText();
}
$('share-modal').addEventListener('click', (e) => { if (e.target.id === 'share-modal') e.target.close(); });
function shareOnWhatsApp() { window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText())}`, '_blank'); }
async function shareOnX() {
  window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText())}`, '_blank');
  await downloadCanvas();
  toast(t('share_x_downloaded'));
}
const canvasBlob = async () => { const c = await scoreCanvas(); return new Promise(r => c.toBlob(r, 'image/png')); };
async function downloadCanvas() { save(card || await canvasBlob(), `WashScore-${currentCity || 'city'}.png`); }
async function nativeShareCanvas() {
  try { await navigator.share({ title: t('score_label'), text: shareText(), files: [new File([card || await canvasBlob()], 'WashScore.png', { type: 'image/png' })] }); } catch (e) {}
}

// The share picture, 1080 x 1350: the windshield with the answer, and the dashboard with when to wash, today's readings and the week.
async function scoreCanvas() {
  await document.fonts.ready;
  const W = 1080, H = 1350, G = 730, M = 60, ar = currentLang === 'ar', d = weatherData.daily;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), start = ar ? W - M : M, end = W - start, way = ar ? -1 : 1;
  // One line of text, made smaller until it fits the room it has. Readings and numbers always run left to right.
  const put = (txt, w, px, at, y, room, align = 'center', colour = x.fillStyle, dir = ar ? 'rtl' : 'ltr') => {
    x.direction = dir; x.textAlign = align; x.fillStyle = colour;
    do x.font = `${w} ${px}px 'Readex Pro', Arial, sans-serif`; while (x.measureText(txt).width > room && --px > 20);
    x.fillText(txt, at, y);
  };
  const near = ar ? 'right' : 'left', far = ar ? 'left' : 'right', WHITE = '#f2f4f1', SOFT = '#b5c0bb', ACT = '#ff8a3d';
  const rule = (y) => { x.fillStyle = '#46514d'; x.fillRect(M, y, W - 2 * M, 2); };

  glass.paint(x, W, G + 20, 290);
  const ink = getComputedStyle(hero).getPropertyValue('--on-glass').trim();
  const day = new Date(`${d.time[0]}T12:00Z`).toLocaleDateString(currentLang, { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
  put(cityLabel(currentCity) + (ar ? '، ' : ', ') + day, 500, 38, W / 2, 84, 960, 'center', ink);
  put($('verdict-title').innerText, 700, 124, W / 2, ar ? 212 : 222, 960);
  put($('reason').innerText, 500, 36, W / 2, ar ? 322 : 304, 960);
  put(`${currentScore}/100`, 600, 72, W / 2, ar ? 408 : 398, 600, 'center', ink, 'ltr');

  x.fillStyle = '#222927'; x.fillRect(0, G, W, H - G);
  // When: today's best hours or the next good day on one side, the best day of the week on the other.
  put($('when-label').innerText, 400, 28, start, G + 62, 540, near, SOFT);
  put($('when-value').innerText, 600, 40, start, G + 114, 560, near, WHITE);
  if (bestDayIndex >= 0) {
    put(t('share_best_day'), 400, 28, end, G + 62, 360, far, SOFT);
    put(dayName(bestDayIndex), 600, 40, end, G + 114, 360, far, ACT);
  }
  rule(G + 146);
  // Today's readings, the same values as the table on the page.
  const cells = [...document.querySelectorAll('#readings tr')].slice(0, 5).map(r => [r.cells[0].innerText, r.cells[1].innerText]);
  const cw = (W - 2 * M) / cells.length;
  cells.forEach(([k, v], i) => { const at = start + way * cw * (i + .5); put(k, 400, 26, at, G + 192, cw - 16, 'center', SOFT); put(v, 600, 34, at, G + 238, cw - 16, 'center', WHITE, 'ltr'); });
  rule(G + 268);
  // The week: how far the wiper gets each day.
  const FILM = { dust: '#c2985c', water: '#84969e', frost: '#6f838d' }, dw = (W - 2 * M) / 7, R = 52, base = G + 398;
  weekScores.forEach((s, i) => {
    const at = start + way * dw * (i + .5), best = i === bestDayIndex, a = wipeAngle(s), half = (from, to, fill) => { x.fillStyle = fill; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R, -from, -to, true); x.closePath(); x.fill(); };
    put(i === 0 ? todayShort() : t('days')[forecastDay(weatherData, i)], best ? 600 : 400, 28, at, G + 322, dw - 8, 'center', best ? ACT : SOFT);
    x.save(); x.translate(at, base); x.scale(ar ? 1 : -1, 1);
    half(0, Math.PI, FILM[dayFilm(weatherData, airData, i)]); half(0, a, '#dfeceb');
    x.strokeStyle = best ? ACT : '#222927'; x.lineWidth = best ? 6 : 4; x.lineCap = 'round'; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * R, -Math.sin(a) * R); x.stroke(); x.restore();
    put(String(s), 600, 36, at, base + 46, dw - 8, 'center', best ? ACT : WHITE, 'ltr');
    put(fmtTemp(d.temperature_2m_max[i], false), 400, 26, at, base + 82, dw - 8, 'center', SOFT, 'ltr');
  });
  rule(H - 92);
  put('carwashforecast.com', 600, 32, start, H - 36, 560, near, WHITE, 'ltr');
  put('Open-Meteo', 400, 26, end, H - 36, 300, far, SOFT, 'ltr');
  return c;
}

// Product links open the visitor's own Amazon store.
const AMAZON = { ar: 'sa', 'en-GB': 'co.uk', fr: 'fr', de: 'de', tr: 'com.tr', es: 'es', it: 'it', ja: 'co.jp' };
document.querySelectorAll('.products a').forEach(a => {
  const l = navigator.language, tld = AMAZON[l] || AMAZON[l.split('-')[0]];
  if (tld) a.href = a.href.replace('amazon.com/', `amazon.${tld}/`);
});
