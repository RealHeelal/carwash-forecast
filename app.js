// The forecast tool on the home and city pages. City pages set window.CWF_PAGE = { city, cc, lat, lon, lang }.
const { fetchT, store, getForecast, dustLevel, dustOr0, dayPollen, pollenPenalty, dayTmax, dayTmin, calculateWashScore, findBestDay, nextGoodDay, forecastDay, band, wash } = CWF;
const PAGE = window.CWF_PAGE;
const $ = (id) => document.getElementById(id);
const IP_API = `https://get.geojs.io/v1/ip/geo.json`;
const regionalRules = {
  'SA': { tipKey: 'tip_saudi_shamal' }, 'AE': { tipKey: 'tip_uae_humidity' },
  'KW': { tipKey: 'tip_kuwait_summer' }, 'GB': { tipKey: 'tip_uk_salt' },
  'DE': { tipKey: 'tip_de_winter' }, 'IN': { tipKey: 'tip_india_monsoon' }
};

let theme = store.get('cwf_theme') || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
document.documentElement.setAttribute('data-theme', theme);

currentLang = detectInitialLanguage(PAGE?.lang || null);
isRTL = currentLang === 'ar';
let weatherData = null;
let airData = null;
// Known before the first translation pass, so {city} in the heading is filled in.
let currentCity = PAGE?.city || '';
let currentCountryCode = PAGE?.cc || '';

let counterTimer = null;
let currentScore = 0;
let reqSeq = 0;
let loadWatch = null, washRaf = 0, washAt = 0, lastBestDay = null;
let forecastTs = 0;
let nextGoodIndex = -1;
// °F/mph only for US places, unless the visitor picked units themselves.
let chosenUnits = store.get('cwf_units');
const U = () => chosenUnits || (currentCountryCode === 'US' ? 'F' : 'C');
const fmtTemp = (c) => U() === 'F' ? `${Math.round(c * 9 / 5 + 32)}°F` : `${Math.round(c)}°C`;
const fmtTempShort = (c) => U() === 'F' ? `${Math.round(c * 9 / 5 + 32)}°` : `${Math.round(c)}°`;
const fmtWind = (k) => U() === 'F' ? `${Math.round(k * 0.621371)} mph` : `${Math.round(k)} km/h`;
function updateUnitsLabel() { document.getElementById('units-label').innerText = U() === 'F' ? '°F' : '°C'; }
function toggleUnits() {
  chosenUnits = U() === 'F' ? 'C' : 'F';
  store.set('cwf_units', chosenUnits);
  updateUnitsLabel();
  if (weatherData) renderAll(weatherData, airData);
}
let lastRequest = null;
let geoSettled = false;

document.getElementById('year').innerText = new Date().getFullYear();
updateUnitsLabel();
document.getElementById('lang-switcher').value = currentLang;
applyTranslations();
updateThemeIcon();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(()=>{}); });
}

// A widget for a place without its own page links here as /?lat=..&lon=..&name=..&cc=..
function placeFromUrl() {
  const q = new URLSearchParams(location.search);
  const lat = parseFloat(q.get('lat')), lon = parseFloat(q.get('lon'));
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return null;
  return { lat, lon, city: (q.get('name') || '').slice(0, 60), cc: (q.get('cc') || '').slice(0, 2).toUpperCase() };
}
const lastPlace = placeFromUrl() || store.json('cwf_last', null);
if (PAGE) { showLoading(); loadDataForLocation(PAGE.lat, PAGE.lon, PAGE.city, PAGE.cc); }
else if (lastPlace && lastPlace.lat != null) { showLoading(); loadDataForLocation(lastPlace.lat, lastPlace.lon, lastPlace.city, lastPlace.cc); }
else detectLocation();

function toggleTheme() {
  theme = theme === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', theme);
  store.set('cwf_theme', theme);
  updateThemeIcon();
  showPromo();
}

function updateThemeIcon() {
  const icon = document.getElementById('theme-icon');
  if (theme === 'dark') icon.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';
  else icon.innerHTML = '<circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>';
}

async function detectLocation() {
  showLoading();
  geoSettled = false;
  const settle = (fn) => { if (geoSettled) return; geoSettled = true; clearTimeout(guard); fn(); };
  // The browser's own timeout only starts after the user answers the prompt, so guard it ourselves.
  const guard = setTimeout(() => settle(() => fallbackLocation()), 6000);
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (pos) => settle(() => loadDataForLocation(pos.coords.latitude, pos.coords.longitude)),
      () => settle(() => fallbackLocation()),
      { timeout: 6000, maximumAge: 600000 }
    );
  } else settle(() => fallbackLocation());
}

async function fallbackLocation() {
  try {
    const res = await fetchT(IP_API, 5000);
    const data = await res.json();
    if (data.latitude && data.longitude) await loadDataForLocation(data.latitude, data.longitude, data.city, data.country_code);
    else throw new Error('no location');
  } catch (e) {
    loadFailed(); showStatus(t('error_location'), false); setCityName(''); toggleSearch(true);
  }
}

async function getCityName(lat, lon) {
  try {
    const res = await fetchT(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&accept-language=${currentLang}`, 5000);
    const data = await res.json();
    return { city: data.address.city || data.address.town || data.address.village || data.address.county || "Unknown", country_code: data.address.country_code?.toUpperCase() || "" };
  } catch(e) { return { city: "Unknown", country_code: "" }; }
}

async function loadDataForLocation(lat, lon, knownCity, knownCountry) {
  const id = ++reqSeq;
  try {
    let city = knownCity; let country = knownCountry;
    if (!city || city === "Unknown") { 
      const geo = await getCityName(lat, lon); 
      if (id !== reqSeq) return;
      city = geo.city; 
      country = geo.country_code; 
    }
    if (!city || city === "Unknown") {
      city = `${parseFloat(lat).toFixed(4)}, ${parseFloat(lon).toFixed(4)}`;
    }
    currentCity = city; currentCountryCode = country;
    setCityName(city);
    lastRequest = [lat, lon, knownCity, knownCountry];

    const data = await getForecast(lat, lon);
    if (id !== reqSeq) return;
    weatherData = data.weather; airData = data.air; forecastTs = data.ts;
    if (!PAGE) store.set('cwf_last', JSON.stringify({ lat: +lat, lon: +lon, city, cc: country }));
    updateUnitsLabel();
    hideStatus();
    if (data.stale) showStatus(t('cached_note'), false);

    hideLoading();
    renderAll(weatherData, airData);
  } catch(e) {
    if (id !== reqSeq) return;
    loadFailed();
    showStatus(t('error_weather'), true);
  }
}


function setCityName(city) {
  const el = document.getElementById('current-city-name');
  el.removeAttribute('data-i18n');
  el.dataset.city = city || '';
  el.innerText = city ? cityLabel(city) : t('location_change');
}
function refreshCityName() {
  const el = document.getElementById('current-city-name');
  if (el.dataset.city !== undefined) setCityName(el.dataset.city);
}

function showStatus(msg, withRetry) {
  const box = document.getElementById('status-message');
  box.innerHTML = '';
  const p = document.createElement('div'); p.innerText = msg; box.appendChild(p);
  if (withRetry && lastRequest) {
    const b = document.createElement('button');
    b.className = 'btn btn-solid'; b.innerText = t('retry');
    b.onclick = () => { hideStatus(); showLoading(); loadDataForLocation(...lastRequest); };
    box.appendChild(b);
  }
  box.classList.remove('hidden');
}
function hideStatus() { document.getElementById('status-message').classList.add('hidden'); }

function applyBackgroundTheme(rain, dust, wCode) {
  let weatherState = 'clear';
  if (wCode >= 71 && wCode <= 77) weatherState = 'snow';
  else if (dust > 200) weatherState = 'dust';
  else if (rain > 50) weatherState = 'rain';

  document.documentElement.setAttribute('data-weather', weatherState);
  return weatherState;
}

// Weather effects (sky.js) that match today's conditions at the forecast location.
function applySky(wData, aData) {
  if (!window.Sky || !wData) return;
  const code = wData.daily.weathercode[0], dust = dustOr0(aData);
  const rain = wData.daily.precipitation_probability_max[0] || 0;
  let kind = 'clear';
  if (code >= 95) kind = 'storm';
  else if ((code >= 71 && code <= 77) || code === 85 || code === 86) kind = 'snow';
  else if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) kind = 'rain';
  else if (dust > 100) kind = 'dust';
  else if (code >= 45 && code <= 48) kind = 'fog';
  else if (code === 3) kind = 'cloudy';
  else if (code === 2) kind = 'partly';
  const intensity = kind === 'dust' ? Math.min(1, dust / 300) : kind === 'rain' || kind === 'storm' ? Math.max(.4, rain / 100) : 1;
  window.Sky.set({ kind, wind: wData.daily.windspeed_10m_max[0] || 0, intensity });
  
}

const ICONS = {
  sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>',
  partly: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 3.5v1.3M3.5 8.5h1.3M5 5l.9.9M12 5l-.9.9"/><path d="M10.9 8.2A3.6 3.6 0 0 0 5.2 11"/><path d="M7.5 19.5h9a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6 1.6A2.7 2.7 0 0 0 7.5 19.5z"/></svg>',
  cloud: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 19h10a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6 1.8A3.1 3.1 0 0 0 7 19z"/></svg>',
  fog: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16M3 13h18M5 17h14"/></svg>',
  rain: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 15h10a4 4 0 0 0 .5-8A5.5 5.5 0 0 0 6.9 8.8 3.1 3.1 0 0 0 7 15z"/><path d="M8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5"/></svg>',
  snow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14h10a4 4 0 0 0 .5-8A5.5 5.5 0 0 0 6.9 7.8 3.1 3.1 0 0 0 7 14z"/><path d="M8 18h.01M12 20h.01M16 18h.01M10 22h.01M14 22h.01"/></svg>',
  storm: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14h10a4 4 0 0 0 .5-8A5.5 5.5 0 0 0 6.9 7.8 3.1 3.1 0 0 0 7 14z"/><path d="M12.5 14l-2.5 4h3l-2 4"/></svg>',
  dust: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h11a2.5 2.5 0 1 0-2.5-2.5M3 12h16a2.5 2.5 0 1 1-2.5 2.5M3 16h8"/></svg>',
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>'
};
function getWeatherIcon(code) {
  if (code === 0 || code === 1) return ICONS.sun;
  if (code === 2) return ICONS.partly;
  if (code === 3) return ICONS.cloud;
  if (code >= 45 && code <= 48) return ICONS.fog;
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return ICONS.rain;
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) return ICONS.snow;
  if (code >= 95) return ICONS.storm;
  return ICONS.sun;
}

function plain(text) { return String(text || '').replace(/[\s\u200d\ufe0f]*(\p{Extended_Pictographic}[\u200d\ufe0f]*)+\s*$/u, '').trim(); }

function renderAll(wData, aData) {
  const score = calculateWashScore(wData, aData);
  renderVerdict(score, wData, aData);
  const bestDayInfo = lastBestDay = findBestDay(wData, aData, score);
  bestDayIndex = bestDayInfo.bestDayIdx;
  renderForecastStrip(bestDayInfo.scores, wData);
  const cleanHours = calcSurvivalHours(bestDayInfo.bestDayIdx, wData);
  renderBestDayCard(bestDayInfo, cleanHours, wData);
  renderRiskCards(wData, aData);
  renderRegionalTips(currentCountryCode);
  renderWhy(wData, aData, score);
  renderBestHour(wData);
  renderNextRain(wData);
  updateNearbyLink();
  renderHistory();
  showPromo();
  setTimeout(() => checkPushNotification(score), 1000);
}

function renderVerdict(score, wData, aData) {
  const titleEl = $('verdict-title');
  const rain = wData.daily.precipitation_probability_max[0];
  const dust = dustOr0(aData);
  const wCode = wData.daily.weathercode[0];
  
  applyBackgroundTheme(rain, dust, wCode);
  applySky(wData, aData);

  if (dust > 400) {
    const w = document.getElementById('dust-warning');
    w.classList.remove('hidden'); w.innerText = t('dust_warning');
  } else document.getElementById('dust-warning').classList.add('hidden');

  currentScore = score;
  $('score').setAttribute('aria-label', `${t('score_label')}: ${score} / 100`);
  playWash(score);

  const b = band(score);
  const title = t({ yes: 'verdict_yes', caution: 'verdict_caution', wait: 'verdict_wait', no: 'verdict_no' }[b]);
  titleEl.removeAttribute('data-i18n');
  titleEl.innerText = plain(title);
  const sr = document.getElementById('verdict-sr'); const srText = `${plain(title)}. ${t('score_label')}: ${score} / 100`;
  if (sr.innerText !== srText) sr.innerText = srText;

  document.getElementById('brief-temp').innerText = fmtTemp(wData.daily.temperature_2m_max[0]);

  document.getElementById('brief-hum').innerText = `${Math.round(wData.hourly.relativehumidity_2m[12])}%`;
}

// The gantry drives along the car to today's score, once per score.
function playWash(score) {
  cancelAnimationFrame(washRaf);
  const svg = $('hero-scene').querySelector('svg'), out = $('score-value'), from = washAt;
  const draw = (v) => { washAt = v; wash(svg, v); out.innerText = Math.round(v); };
  if (from === score || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) { draw(score); return; }
  const t0 = performance.now(), ms = 500 + Math.abs(score - from) * 14;
  const step = (now) => {
    const k = Math.min(1, Math.max(0, (now - t0) / ms)), e = 1 - Math.pow(1 - k, 3);
    draw(from + (score - from) * e);
    if (k < 1) washRaf = requestAnimationFrame(step);
  };
  washRaf = requestAnimationFrame(step);
}

// First forecast day with a real chance of rain, so people can plan around it.
function renderNextRain(wData) {
  const el = document.getElementById('brief-rain'); if (!el) return;
  const p = wData.daily.precipitation_probability_max || [];
  const i = p.findIndex(v => (v || 0) >= 40);
  if (i === -1) { el.innerText = t('next_rain_none'); return; }
  const day = i === 0 ? t('today_label') : i === 1 ? t('tomorrow_label') : t('days')[forecastDay(wData, i)];
  el.innerText = `${day} (${Math.round(p[i])}%)`;
}

// Google Maps search for car washes around the forecast location, in the visitor's language.
function updateNearbyLink() {
  const a = document.getElementById('nearby-btn'); if (!a) return;
  const q = encodeURIComponent(t('nearby_query'));
  const ll = lastRequest && isFinite(+lastRequest[0]) && isFinite(+lastRequest[1]) ? `/@${(+lastRequest[0]).toFixed(4)},${(+lastRequest[1]).toFixed(4)},13z` : '';
  a.href = `https://www.google.com/maps/search/${q}${ll}`;
}

function calcSurvivalHours(startDayIdx, wData) {
  let cleanHours = 0; let startHour = startDayIdx * 24 + 12; 
  if (startHour >= 168) return 24; 
  for(let i = startHour; i < 168; i++) {
    if (wData.hourly.precipitation_probability[i] > 30 || wData.hourly.windspeed_10m[i] > 35) break;
    cleanHours++;
  }
  return cleanHours;
}

let bestDayIndex = -1;
function renderForecastStrip(scores, wData) {
  $('forecast-strip').innerHTML = scores.map((s, i) => `<li class="day">
    <span class="day-name">${i === 0 ? t('today_label') : t('days')[forecastDay(wData, i)]}</span>
    <span class="day-pane" style="--s:${s}"><span class="day-score num">${s}</span></span>
    <span class="day-meta">${getWeatherIcon(wData.daily.weathercode[i])}<bdi class="num">${fmtTempShort(wData.daily.temperature_2m_max[i])}</bdi></span>
    ${i === bestDayIndex ? `<span class="day-tag">${t('best_tag')}</span>` : ''}
  </li>`).join('');
}

function renderBestDayCard(bestDayInfo, cleanHours, wData) {
  const bestWeekday = forecastDay(wData, bestDayInfo.bestDayIdx);

  let clearDays = 0;
  for(let i = bestDayInfo.bestDayIdx + 1; i < 7; i++) {
    if (wData.daily.precipitation_probability_max[i] < 20) clearDays++; else break;
  }

  let hasGoodWindow = false;
  for (let i = 0; i < 7; i++) {
     let c = 0;
     for (let j = i + 1; j < 7; j++) {
        if (wData.daily.precipitation_probability_max[j] < 20) c++; else break;
     }
     if (c >= 2) hasGoodWindow = true;
  }

  const titleWrapper = document.getElementById('best-day-title-wrapper');
  const descEl = document.getElementById('best-day-desc');

  if (!hasGoodWindow) {
     titleWrapper.innerText = t('no_window');
     descEl.innerText = "";
  } else {
     titleWrapper.innerText = `${t('best_day_label')} ${t('days')[bestWeekday]}`;
     let suffixTemplate = i18n[currentLang].best_day_suffix || "";
     descEl.innerText = clearDays > 0 ? suffixTemplate.replace('{n}', clearDays) : '';
  }

  document.getElementById('add-cal-btn').hidden = !hasGoodWindow;
  renderRecent();
  const cleanPct = Math.min(100, Math.max(0, (cleanHours / 168) * 100));
  document.getElementById('survival-clean').style.width = `${cleanPct}%`;
  $('survival-hours-text').innerText = `${cleanHours} ${t('clean_hours')}`;
}

// The factors that moved today's score, same thresholds as calculateWashScore.
function renderWhy(wData, aData, score) {
  const list = document.getElementById('why-list'); list.innerHTML = '';
  const rain0 = wData.daily.precipitation_probability_max[0], rain1 = wData.daily.precipitation_probability_max[1];
  const wind = wData.daily.windspeed_10m_max[0], hum = wData.hourly.relativehumidity_2m[12] || 0;
  const dust = dustOr0(aData), vis = wData.hourly.visibility[12] || 10000;
  const items = [];
  const add = (key, v) => items.push(t(key).replace('{v}', Math.round(v)));
  if (rain0 > 15) add('f_rain_today', rain0);
  if (rain1 > 30) add('f_rain_tomorrow', rain1);
  if (dust > 50) add('f_dust', dust);
  if (wind > 20) items.push(t('f_wind').replace('{v}', fmtWind(wind)));
  if (hum > 70) add('f_humid', hum);
  if (vis < 5000) add('f_vis', 0);
  const hi0 = dayTmax(wData, 0), lo0 = dayTmin(wData, 0);
  if (hi0 !== null && hi0 <= 0) items.unshift(t('f_freeze').replace('{v}', fmtTemp(hi0)));
  else if (hi0 !== null && hi0 < 5) items.push(t('f_cold').replace('{v}', fmtTemp(hi0)));
  if (hi0 !== null && hi0 > 0 && lo0 !== null && lo0 <= -2) items.push(t('f_night_freeze').replace('{v}', fmtTemp(lo0)));
  const pollen = dayPollen(aData, 0);
  if (pollenPenalty(pollen)) add('f_pollen', pollen);
  if (!items.length || score >= 80) {
    let dry = 0; for (let i = 1; i <= 3; i++) if (wData.daily.precipitation_probability_max[i] < 15) dry++;
    const good = dry >= 2 ? t('f_dry') : t('why_good');
    const li = document.createElement('li'); li.innerText = good; list.appendChild(li);
  }
  items.slice(0, 3).forEach(txt => { const li = document.createElement('li'); li.innerText = txt; list.appendChild(li); });
  const when = forecastTs ? new Date(forecastTs).toLocaleTimeString(currentLang, { hour: '2-digit', minute: '2-digit' }) : '';
  document.getElementById('updated-note').innerText = `${t('updated_label')} ${when} · Open-Meteo`;
}

// Best 2-hour daylight window left today at the forecast location.
function renderBestHour(wData) {
  const row = document.getElementById('best-hour-row'), out = document.getElementById('best-hour');
  const label = document.getElementById('best-hour-label'), calBtn = document.getElementById('best-hour-cal');
  row.hidden = false;
  // On a poor day, point to the next good day instead of a time today.
  if (currentScore < 60) {
    // Today is poor: point to the best of the coming days (today itself is excluded).
    const sc = lastBestDay.scores, k = nextGoodDay(sc);
    nextGoodIndex = k;
    label.innerText = t('next_good_day');
    out.innerText = `${t('days')[forecastDay(wData, k)]} (${sc[k]})`;
    calBtn.hidden = false;
    return;
  }
  nextGoodIndex = -1;
  label.innerText = t('best_hour_label'); calBtn.hidden = true;
  const nowLocal = new Date(Date.now() + (wData.utc_offset_seconds || 0) * 1000);
  const hourNow = nowLocal.getUTCHours();
  const P = wData.hourly.precipitation_probability, W = wData.hourly.windspeed_10m, T = wData.hourly.time || [];
  const today = wData.daily.time[0];
  const idx = (h) => { const i = T.indexOf(`${today}T${String(h).padStart(2, '0')}:00`); return i >= 0 ? i : h; };
  const hot = (wData.daily.temperature_2m_max[0] || 0) >= 32;
  let best = -1, bestCost = Infinity;
  for (let h = Math.max(6, hourNow + 1); h <= 20; h++) {
    const a = idx(h), b = idx(h + 1);
    const ok = [a, b].every(x => P[x] != null && W[x] != null && P[x] < 25 && W[x] < 28);
    if (!ok) continue;
    const sun = (h >= 10 && h <= 15) ? (hot ? 30 : 8) : 0; // midday sun dries soap into spots
    const cost = P[a] + P[b] + (W[a] + W[b]) * 0.4 + sun;
    if (cost < bestCost) { bestCost = cost; best = h; }
  }
  const pad = (n) => String(n).padStart(2, '0') + ':00';
  out.innerText = best < 0 ? t('best_hour_none') : `${pad(best)}–${pad(best + 2)}`;
}

function addToCalendar(useNext) {
  const idx = useNext && nextGoodIndex > 0 ? nextGoodIndex : bestDayIndex;
  if (!weatherData || idx < 0) return;
  const day = weatherData.daily.time[idx].replace(/-/g, '');
  const [y, m, d] = weatherData.daily.time[idx].split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10).replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const where = currentCity ? cityLabel(currentCity) : '';
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CarWashForecast//EN', 'BEGIN:VEVENT',
    `UID:${day}-${Math.random().toString(36).slice(2)}@carwashforecast.com`, `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next}`,
    `SUMMARY:${(t('cal_title') + (where ? ' (' + where + ')' : '')).replace(/([\\;,])/g, '\\$1')}`,
    'DESCRIPTION:https://www.carwashforecast.com', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  a.download = 'car-wash.ics'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// Recently searched places, kept on this device only.
function getRecent() { return store.json('cwf_recent', []); }
function saveRecent(place) {
  const list = getRecent().filter(p => p.name !== place.name);
  list.unshift(place);
  store.set('cwf_recent', JSON.stringify(list.slice(0, 4)));
  renderRecent();
}
function renderRecent() {
  const box = document.getElementById('recent-cities'); box.innerHTML = '';
  const list = getRecent().filter(p => p.name !== currentCity);
  box.hidden = !list.length;
  list.slice(0, 3).forEach(p => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'text-btn'; b.innerText = cityLabel(p.name);
    b.onclick = () => { showLoading(); loadDataForLocation(p.lat, p.lon, p.name, p.cc); };
    box.appendChild(b);
  });
}

function getRiskLevel(val, low, med, high) {
  if (val > high) return { text: i18n[currentLang].extreme, cls: 'level-ext' };
  if (val > med) return { text: i18n[currentLang].high, cls: 'level-high' };
  if (val > low) return { text: i18n[currentLang].medium, cls: 'level-med' };
  return { text: i18n[currentLang].low, cls: 'level-low' };
}

function renderRiskCards(wData, aData) {
  const rain = wData.daily.precipitation_probability_max[0];
  const wind = wData.daily.windspeed_10m_max[0];
  const dust = dustOr0(aData);

  document.getElementById('risk-rain-val').innerText = `${rain}%`;
  document.getElementById('risk-wind-val').innerText = fmtWind(wind);
  const dustKnown = dustLevel(aData) !== null;
  document.getElementById('risk-dust-val').innerText = dustKnown ? `${Math.round(dust)} µg/m³` : '--';

  const rLvl = getRiskLevel(rain, 15, 30, 50);
  const wLvl = getRiskLevel(wind, 20, 35, 50);
  const dLvl = getRiskLevel(dust, 50, 100, 200);

  const rEl = document.getElementById('risk-rain-level');
  const wEl = document.getElementById('risk-wind-level');
  const dEl = document.getElementById('risk-dust-level');

  rEl.className = `level ${rLvl.cls}`; rEl.innerText = rLvl.text;
  wEl.className = `level ${wLvl.cls}`; wEl.innerText = wLvl.text;
  dEl.className = `level ${dLvl.cls}`; dEl.innerText = dLvl.text;
  if (dustLevel(aData) === null) { dEl.className = 'level'; dEl.innerText = ''; }
  const meter = (id, v) => { const m = document.getElementById(id); if (m) m.style.setProperty('--v', `${Math.max(3, Math.min(100, v))}%`); };
  meter('risk-rain-meter', rain);
  meter('risk-wind-meter', wind / 60 * 100);
  meter('risk-dust-meter', dust / 300 * 100);
}

function renderRegionalTips(countryCode) {
  const container = document.getElementById('regional-tips-container'); container.innerHTML = '';
  const rule = regionalRules[countryCode];
  if (rule && rule.tipKey && i18n[currentLang][rule.tipKey]) {
    container.innerHTML = `<p class="tip">${t(rule.tipKey)}</p>`;
  }
}

function toggleSearch(force) {
  const box = document.getElementById('search-container');
  box.classList.toggle('hidden', force === undefined ? undefined : !force);
  const btn = document.getElementById('change-location-btn'); if (btn) btn.setAttribute('aria-expanded', String(!box.classList.contains('hidden')));
  if (!box.classList.contains('hidden')) document.getElementById('city-search-input').focus();
}

document.getElementById('city-search-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); searchCity(); }
});

async function searchCity() {
  const q = document.getElementById('city-search-input').value.trim(); if (!q) return;
  const list = document.getElementById('search-results'); list.innerHTML = ''; list.hidden = false;
  const note = (msg) => { const li = document.createElement('li'); li.className = 'note'; li.innerText = msg; list.appendChild(li); };
  let data = [];
  try {
    const res = await fetchT(`https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=${encodeURIComponent(q)}&limit=5&accept-language=${currentLang}`);
    data = await res.json();
    if (!Array.isArray(data)) data = [];
  } catch (e) { note(t('error_weather')); return; }
  if (!data.length) { note(t('search_none')); return; }
  data.forEach(item => {
    const li = document.createElement('li'); li.innerText = item.display_name;
    li.tabIndex = 0; li.setAttribute('role', 'button');
    const pick = () => {
      list.hidden = true; toggleSearch(false); showLoading();
      const name = item.name || String(item.display_name || '').split(',')[0];
      const cc = (item.address?.country_code || '').toUpperCase();
      saveRecent({ name, lat: +item.lat, lon: +item.lon, cc });
      loadDataForLocation(item.lat, item.lon, name, cc);
    };
    li.onclick = pick;
    li.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } };
    list.appendChild(li);
  });
}

const amazonStores = {
  'ar': 'https://www.amazon.sa',
  'en-US': 'https://www.amazon.com',
  'en-GB': 'https://www.amazon.co.uk',
  'fr': 'https://www.amazon.fr',
  'de': 'https://www.amazon.de',
  'tr': 'https://www.amazon.com.tr',
  'es': 'https://www.amazon.es',
  'it': 'https://www.amazon.it',
  'ja': 'https://www.amazon.co.jp',
  'default': 'https://www.amazon.com'
};

function openAmazon(path) {
  let lang = navigator.language;
  let storeUrl = amazonStores[lang] || amazonStores[lang.split('-')[0]] || amazonStores['default'];
  window.open(storeUrl + path, '_blank');
}

function getShareText() {
  const score = currentScore;
  let template = i18n[currentLang].share_text_template || i18n['en'].share_text_template;
  return template.replace('[SCORE]', score);
}

async function shareOnX() {
  const canvas = await generateScoreCanvas();
  const link = document.createElement('a');
  link.download = `WashScore-${currentCity || 'City'}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  
  toast(t('share_x_downloaded'));
  const text = encodeURIComponent(getShareText());
  window.open(`https://twitter.com/intent/tweet?text=${text}`, '_blank');
}

function shareOnWhatsApp() {
  const text = encodeURIComponent(getShareText());
  window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
}

function logWash() {
  const score = currentScore;
  const history = store.json('wash_history', []);
  history.unshift({ date: new Date().toISOString(), score: score, location: currentCity || 'Unknown' });
  if (history.length > 50) history.length = 50;
  store.set('wash_history', JSON.stringify(history));
  renderHistory();
  toast(t('logged'));
}

function renderHistory() {
  const history = store.json('wash_history', []);
  const listEl = document.getElementById('history-list');
  const reminderEl = document.getElementById('history-reminder');
  
  if (history.length === 0) {
    listEl.innerHTML = `<p class="muted" data-i18n="history_empty">${t('history_empty')}</p>`;
    reminderEl.hidden = true;
    return;
  }

  listEl.innerHTML = '';
  const nDays = (n) => n === 1 ? t('stat_one_day') : t('stat_days').replace('{n}', n);
  const stats = document.createElement('div'); stats.className = 'history-stats';
  const avgScore = Math.round(history.reduce((a, h) => a + (+h.score || 0), 0) / history.length);
  const since = Math.floor((Date.now() - new Date(history[0].date)) / 86400000);
  const cells = [[t('stat_washes'), history.length], [t('stat_avg_score'), `${avgScore}/100`], [t('stat_since'), since === 0 ? t('today_label') : nDays(since)]];
  if (history.length > 1) {
    const span = (new Date(history[0].date) - new Date(history[history.length - 1].date)) / 86400000;
    cells.push([t('stat_every'), nDays(Math.max(1, Math.round(span / (history.length - 1))))]);
  }
  cells.forEach(([k, v]) => { const c = document.createElement('div'); const b = document.createElement('strong'); b.className = 'num'; b.innerText = v; const l = document.createElement('small'); l.innerText = k; c.append(b, l); stats.appendChild(c); });
  listEl.appendChild(stats);
  history.slice(0, 10).forEach(item => {
    const d = new Date(item.date);
    const row = document.createElement('div'); row.className = 'history-row';
    const a = document.createElement('span'); a.innerText = `${d.toLocaleDateString(currentLang)} · ${item.location}`;
    const b = document.createElement('span'); b.className = 'num'; b.innerText = `${item.score}/100`;
    row.append(a, b); listEl.appendChild(row);
  });

  const lastWash = new Date(history[0].date);
  const diffTime = Math.abs(new Date() - lastWash);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
  if (diffDays >= 14) {
    reminderEl.hidden = false;
    reminderEl.innerText = t('history_reminder');
  } else {
    reminderEl.hidden = true;
  }
}

async function subscribePush() {
  if (!('Notification' in window)) { toast(t('notify_unsupported')); return; }
  const permission = await Notification.requestPermission();
  if (permission === 'granted') {
    store.set('push_subscribed', 'true');
    toast(t('subscribe_success'));
    const btn = document.getElementById('subscribe-btn');
    if (btn) btn.style.display = 'none';
  }
}

function checkPushNotification(score) {
  if (!('Notification' in window)) return;
  if (store.get('push_subscribed') === 'true' && Notification.permission === 'granted') {
    const btn = document.getElementById('subscribe-btn');
    if (btn) btn.style.display = 'none';
    
    if (score !== undefined && score !== '--') {
      const lastNotifDate = store.get('last_notif_date');
      const today = new Date().toDateString();
      if (lastNotifDate !== today) {
        let template = i18n[currentLang].share_text_template || i18n['en'].share_text_template;
        let text = template.replace('[SCORE]', score);
        
        navigator.serviceWorker.ready.then(reg => {
           reg.showNotification(i18n[currentLang].app_name, { body: text });
        }).catch(() => {
           new Notification(i18n[currentLang].app_name, { body: text });
        });
        store.set('last_notif_date', today);
      }
    }
  }
}


// While loading, the hero shows the car still covered in dust and a short status line; the page stays usable.
function showLoading() {
  const title = $('verdict-title');
  $('hero').dataset.loading = '';
  title.dataset.i18n = PAGE ? 'loading' : 'location_detecting';
  title.innerText = t(title.dataset.i18n).replace('{city}', cityLabel(currentCity) || '...');
  washAt = 0; wash($('hero-scene').querySelector('svg'), 0);
  clearTimeout(loadWatch);
  // Give up after 15 seconds and open the city search.
  loadWatch = setTimeout(() => {
    reqSeq++; geoSettled = true;
    loadFailed(); showStatus(t('error_location'), !!lastRequest); toggleSearch(true);
  }, 15000);
}
function hideLoading() { clearTimeout(loadWatch); delete $('hero').dataset.loading; }
// No forecast to show: keep the dusty car and ask the question instead of a verdict.
function loadFailed() {
  clearTimeout(loadWatch);
  $('hero').dataset.loading = '';
  const title = $('verdict-title'); title.dataset.i18n = 'no_forecast'; title.innerText = t('no_forecast');
  showPromo();
}

function toast(msg) {
  const el = $('toast'); el.innerText = msg; el.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { el.hidden = true; }, 4000);
}

// The sample widget in the car-wash section shows this page's city.
function showPromo() {
  const q = new URLSearchParams(PAGE ? { city: location.pathname.replace(/^\/|\.html$/g, '') }
    : lastRequest ? { lat: (+lastRequest[0]).toFixed(3), lon: (+lastRequest[1]).toFixed(3), name: currentCity, cc: currentCountryCode || '' } : { city: 'riyadh' });
  q.set('lang', currentLang); q.set('theme', theme);
  const src = `/embed?${q}`, frame = $('promo-widget');
  if (frame.getAttribute('src') !== src) frame.src = src;
}

function openShareModal() {
  const modal = document.getElementById('share-modal');
  lastFocus = document.activeElement;
  modal.classList.remove('hidden');
  document.querySelectorAll('header, main, footer').forEach(el => el.inert = true);
  setTimeout(() => modal.querySelector('.modal-close')?.focus(), 0);
  if (navigator.share) {
    document.getElementById('native-share-btn').hidden = false;
  }
}

let lastFocus = null;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.getElementById('share-modal').classList.contains('hidden')) closeShareModal(); });
function closeShareModal() {
  document.querySelectorAll('header, main, footer').forEach(el => el.inert = false);
  if (lastFocus && lastFocus.focus) setTimeout(() => lastFocus.focus(), 0);
  document.getElementById('share-modal').classList.add('hidden');
}

// The share picture: the hero scene at today's score.
async function generateScoreCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  const svg = $('hero-scene').querySelector('svg').cloneNode(true);
  wash(svg, currentScore);
  svg.setAttribute('width', 1600); svg.setAttribute('height', 580);
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await img.decode();
  try { await document.fonts.load('800 60px Alexandria', plain(t('verdict_yes'))); } catch (e) {}

  const ink = '#0b2340', rtl = isRTL, x = rtl ? 1000 : 80;
  const font = (w, px) => { ctx.font = `${w} ${px}px Alexandria, "IBM Plex Sans Arabic", Tahoma, Arial, sans-serif`; };
  const line = (text, y, w, px) => { font(w, px); while (ctx.measureText(text).width > 920 && px > 24) font(w, px -= 2); ctx.fillText(text, x, y); };
  ctx.fillStyle = '#8fd3ee'; ctx.fillRect(0, 0, 1080, 1080);
  ctx.fillStyle = '#5b7f96'; ctx.fillRect(0, 850, 1080, 60);
  ctx.fillStyle = ink; ctx.fillRect(0, 910, 1080, 170);
  ctx.save();
  if (rtl) { ctx.translate(1080, 0); ctx.scale(-1, 1); }
  ctx.drawImage(img, 40, 530, 1000, 362);
  ctx.restore();

  ctx.direction = rtl ? 'rtl' : 'ltr'; ctx.textAlign = rtl ? 'right' : 'left'; ctx.fillStyle = ink;
  const date = new Date().toLocaleDateString(currentLang === 'ar' ? 'ar-u-ca-gregory-nu-latn' : currentLang, { weekday: 'long', month: 'long', day: 'numeric' });
  line(currentCity ? `${cityLabel(currentCity)}, ${date}`.replace(',', rtl ? '،' : ',') : date, 118, 600, 36);
  line(plain(t({ yes: 'verdict_yes', caution: 'verdict_caution', wait: 'verdict_wait', no: 'verdict_no' }[band(currentScore)])), 214, 800, 68);
  ctx.direction = 'ltr';
  font(800, 220); ctx.fillText(String(currentScore), x, 440);
  const w = ctx.measureText(String(currentScore)).width;
  font(600, 48); ctx.fillText('/100', rtl ? x - w - 20 : x + w + 20, 440);
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff'; font(700, 42); ctx.fillText('carwashforecast.com', 540, 1010);
  return canvas;
}

async function downloadCanvas() {
  const canvas = await generateScoreCanvas();
  const link = document.createElement('a');
  link.download = `WashScore-${currentCity}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

async function nativeShareCanvas() {
  if (!navigator.share) return;
  const canvas = await generateScoreCanvas();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  const file = new File([blob], 'WashScore.png', { type: 'image/png' });
  try {
    await navigator.share({
      title: 'Car Wash Score',
      text: getShareText(),
      files: [file]
    });
  } catch(e) {
    // Closing the share sheet also lands here.
  }
}
