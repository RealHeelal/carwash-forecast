// Car Wash Forecast tool: location, forecast, wash score and everything drawn from it.
const IP_API = `https://get.geojs.io/v1/ip/geo.json`;
// Every network call gets a deadline, so a slow or stuck service can never freeze the page.
function fetchT(url, ms = 8000) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => ctl && ctl.abort(), ms);
  return Promise.race([
    fetch(url, ctl ? { signal: ctl.signal } : undefined),
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms + 500))
  ]).finally(() => clearTimeout(timer));
}

const regionalRules = {
  'SA': { tipKey: 'tip_saudi_shamal' }, 'AE': { tipKey: 'tip_uae_humidity' },
  'KW': { tipKey: 'tip_kuwait_summer' }, 'GB': { tipKey: 'tip_uk_salt' },
  'DE': { tipKey: 'tip_de_winter' }, 'IN': { tipKey: 'tip_india_monsoon' }
};

// Storage can be blocked (private mode, strict settings): never let it stop the page.
const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch(e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch(e) { return false; } },
  json(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch(e) { return d; } }
};
let theme = store.get('cwf_theme') || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
document.documentElement.setAttribute('data-theme', theme);

// City pages set window.CWF_PAGE = { lat, lon, city, cc, lang }.
const PAGE = window.CWF_PAGE || null;

currentLang = detectInitialLanguage(PAGE && PAGE.lang);
isRTL = currentLang === 'ar';
let weatherData = null;
let airData = null;
let currentCity = PAGE ? PAGE.city : '';
let currentCountryCode = '';

let counterTimer = null;
let currentScore = 0;
let reqSeq = 0;
let loadWatch = null, escapeTimer = null;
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
// Highest dust reading over the next 24 hours (null when the air-quality feed is missing).
function dustLevel(aData) {
  const d = aData?.hourly?.dust; if (!Array.isArray(d)) return null;
  const v = d.slice(0, 24).filter(x => typeof x === 'number');
  return v.length ? Math.max(...v) : null;
}
const dustOr0 = (aData) => dustLevel(aData) ?? 0;
// Peak pollen (grains/m³) for day i, from Open-Meteo's European pollen feed (null elsewhere).
const POLLEN_KEYS = ['grass_pollen', 'birch_pollen', 'olive_pollen', 'ragweed_pollen'];
function dayPollen(aData, i = 0) {
  const h = aData?.hourly; if (!h) return null;
  let max = null;
  for (const k of POLLEN_KEYS) {
    const arr = h[k]; if (!Array.isArray(arr)) continue;
    for (const x of arr.slice(i * 24, i * 24 + 24)) if (typeof x === 'number' && (max === null || x > max)) max = x;
  }
  return max;
}
// Cold: below freezing water locks doors and ices glass; just above it, wash with care.
const dayTmax = (w, i) => { const v = w?.daily?.temperature_2m_max?.[i]; return typeof v === 'number' ? v : null; };
const dayTmin = (w, i) => { const v = w?.daily?.temperature_2m_min?.[i]; return typeof v === 'number' ? v : null; };
function applyCold(score, w, i) {
  const hi = dayTmax(w, i), lo = dayTmin(w, i);
  if (hi === null) return score;
  if (hi <= 0) return Math.min(score, 30);
  if (hi < 5) score -= 20;
  if (lo !== null && lo <= -2) score -= 5;
  return score;
}
// Pollen settles on a fresh wash like fine dust: a small penalty, never a cap.
const pollenPenalty = (p) => p === null ? 0 : p >= 80 ? 10 : p >= 30 ? 5 : 0;
const escapeHtml = (x) => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let lastRequest = null;
let geoSettled = false;

document.getElementById('year').innerText = new Date().getFullYear();
updateUnitsLabel();
document.getElementById('lang-switcher').value = currentLang;
applyTranslations();
updateThemeIcon();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(()=>{}); });
}

const IS_CITY_PAGE = !!PAGE;
if (IS_CITY_PAGE) document.querySelector(`.city-link[data-city="${PAGE.city}"]`)?.setAttribute('aria-current', 'page');
const lastPlace = store.json('cwf_last', null);
if (IS_CITY_PAGE) loadDataForLocation(PAGE.lat, PAGE.lon, PAGE.city, PAGE.cc);
else if (lastPlace && lastPlace.lat != null) loadDataForLocation(lastPlace.lat, lastPlace.lon, lastPlace.city, lastPlace.cc);
else detectLocation();


function toggleTheme() {
  theme = theme === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', theme);
  store.set('cwf_theme', theme);
  updateThemeIcon();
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
    hideLoading(); showStatus(t('error_location'), false); setCityName(''); toggleSearch(true);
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
    if (!IS_CITY_PAGE) store.set('cwf_last', JSON.stringify({ lat: +lat, lon: +lon, city, cc: country }));
    updateUnitsLabel();
    hideStatus();
    if (data.stale) showStatus(t('cached_note'), false);

    renderAll(weatherData, airData);
    setTimeout(hideLoading, 500);
  } catch(e) {
    if (id !== reqSeq) return;
    hideLoading();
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
let toastTimer = null;
function toast(msg) {
  const el = document.getElementById('toast');
  el.innerText = msg; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 4500);
}
function hideStatus() { document.getElementById('status-message').classList.add('hidden'); }

// Today's date at the forecast location, as YYYY-MM-DD.
function locationToday(offsetSeconds) {
  return new Date(Date.now() + (offsetSeconds || 0) * 1000).toISOString().slice(0, 10);
}

async function getForecast(lat, lon) {
  const key = `cwf_fc_${(+lat).toFixed(2)}_${(+lon).toFixed(2)}`;
  let cached = null;
  try { cached = JSON.parse(localStorage.getItem(key) || 'null'); } catch(e) {}
  const age = cached ? Date.now() - cached.ts : Infinity;
  const sameDay = cached && cached.weather?.daily?.time?.[0] === locationToday(cached.weather.utc_offset_seconds);
  if (cached && sameDay && age < 30 * 60 * 1000) return cached;
  try {
    const wRes = await fetchT(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=precipitation_probability,windspeed_10m,relativehumidity_2m,visibility,weathercode&daily=weathercode,precipitation_sum,windspeed_10m_max,precipitation_probability_max,temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=auto&forecast_days=7`);
    const weather = await wRes.json();
    if (!wRes.ok || weather.error || !weather.daily || !weather.hourly) throw new Error(weather.reason || 'weather unavailable');
    let air = null;
    try {
      const aRes = await fetchT(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&hourly=dust,pm10,grass_pollen,birch_pollen,olive_pollen,ragweed_pollen&timezone=auto&forecast_days=3`);
      const a = await aRes.json();
      if (aRes.ok && a.hourly) air = a;
    } catch(e) {}
    const fresh = { ts: Date.now(), weather, air };
    try {
      const keys = Object.keys(localStorage).filter(k => k.startsWith('cwf_fc_') && k !== key);
      keys.map(k => [k, (store.json(k, {}) || {}).ts || 0]).sort((a, b) => b[1] - a[1]).slice(4).forEach(([k]) => localStorage.removeItem(k));
      localStorage.setItem(key, JSON.stringify(fresh));
    } catch(e) {}
    return fresh;
  } catch (e) {
    if (cached && sameDay && age < 6 * 3600 * 1000) return { ...cached, stale: true };
    throw e;
  }
}

function calculateWashScore(wData, aData) {
  let score = 100;
  const rain24h = wData.daily.precipitation_probability_max[0];
  const rain48h = wData.daily.precipitation_probability_max[1];
  const windSpeed = wData.daily.windspeed_10m_max[0];
  const humidity = wData.hourly.relativehumidity_2m[12] || 50; 
  const dustLevel = dustOr0(aData);
  const visibility = wData.hourly.visibility[12] || 10000;

  if (rain48h > 50) score -= 20; else if (rain48h > 30) score -= 10;
  if (windSpeed > 50) score -= 20; else if (windSpeed > 35) score -= 12; else if (windSpeed > 20) score -= 5;
  if (humidity > 85) score -= 15; else if (humidity > 70) score -= 7;
  if (visibility < 1000) score -= 20; else if (visibility < 5000) score -= 10;

  let clearCount = 0;
  for(let i=1; i<=3 && i<wData.daily.weathercode.length; i++) {
    if(wData.daily.precipitation_probability_max[i] < 15) clearCount++;
  }
  score += clearCount * 8;
  
  // Strict Hard Caps
  if (dustLevel > 600) score = Math.min(score, 5);
  else if (dustLevel > 400) score = Math.min(score, 10);
  else if (dustLevel > 200) score = Math.min(score, 25);
  else if (dustLevel > 100) score -= 25; 
  else if (dustLevel > 50) score -= 15;

  if (rain24h > 70) score = Math.min(score, 10);
  else if (rain24h > 50) score = Math.min(score, 25);
  else if (rain24h > 30) score -= 30; 
  else if (rain24h > 15) score -= 15;

  score = Math.min(score, 100) - pollenPenalty(dayPollen(aData, 0));
  score = applyCold(score, wData, 0);

  if (humidity > 65) score = Math.min(score, 70);
  if (rain24h > 30 || windSpeed > 35 || dustLevel > 100) score = Math.min(score, 64);

  return Math.max(0, Math.min(100, Math.round(score)));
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
  const offset = (wData.utc_offset_seconds || 0) * 1000;
  const nowLocal = new Date(Date.now() + offset).toISOString().slice(0, 16);
  const rise = wData.daily.sunrise?.[0], set = wData.daily.sunset?.[0];
  const hour = new Date(Date.now() + offset).getUTCHours();
  const night = rise && set ? (nowLocal < rise || nowLocal >= set) : (hour < 6 || hour >= 18);
  const intensity = kind === 'dust' ? Math.min(1, dust / 300) : kind === 'rain' || kind === 'storm' ? Math.max(.4, rain / 100) : 1;
  window.Sky.set({ kind, night, wind: wData.daily.windspeed_10m_max[0] || 0, intensity });
}

const ICONS = {
  sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>',
  partly: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 3.5v1.3M3.5 8.5h1.3M5 5l.9.9M12 5l-.9.9"/><path d="M10.9 8.2A3.6 3.6 0 0 0 5.2 11"/><path d="M7.5 19.5h9a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6 1.6A2.7 2.7 0 0 0 7.5 19.5z"/></svg>',
  cloud: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 19h10a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6 1.8A3.1 3.1 0 0 0 7 19z"/></svg>',
  fog: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16M3 13h18M5 17h14"/></svg>',
  rain: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 15h10a4 4 0 0 0 .5-8A5.5 5.5 0 0 0 6.9 8.8 3.1 3.1 0 0 0 7 15z"/><path d="M8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5"/></svg>',
  snow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14h10a4 4 0 0 0 .5-8A5.5 5.5 0 0 0 6.9 7.8 3.1 3.1 0 0 0 7 14z"/><path d="M8 18h.01M12 20h.01M16 18h.01M10 22h.01M14 22h.01"/></svg>',
  storm: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14h10a4 4 0 0 0 .5-8A5.5 5.5 0 0 0 6.9 7.8 3.1 3.1 0 0 0 7 14z"/><path d="M12.5 14l-2.5 4h3l-2 4"/></svg>',
  dust: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h11a2.5 2.5 0 1 0-2.5-2.5M3 12h16a2.5 2.5 0 1 1-2.5 2.5M3 16h8"/></svg>'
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

// Verdict band for a score, shared by the hero, the week chart and the share image.
function band(score) { return score >= 80 ? 'yes' : score >= 60 ? 'caution' : score >= 40 ? 'wait' : 'no'; }
function plain(text) { return String(text || '').replace(/[\s\u200d\ufe0f]*(\p{Extended_Pictographic}[\u200d\ufe0f]*)+\s*$/u, '').trim(); }

function renderAll(wData, aData) {
  const score = calculateWashScore(wData, aData);
  renderVerdict(score, wData, aData);
  const bestDayInfo = findBestDay(wData, aData, score);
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
  setTimeout(() => checkPushNotification(score), 1000);
}

function renderVerdict(score, wData, aData) {
  const el = document.getElementById('score-value');
  const titleEl = document.getElementById('verdict-title');
  
  const rain = wData.daily.precipitation_probability_max[0];
  const dust = dustOr0(aData);
  applySky(wData, aData);

  if (dust > 400) {
    const w = document.getElementById('dust-warning');
    w.classList.remove('hidden'); w.innerText = t('dust_warning');
  } else document.getElementById('dust-warning').classList.add('hidden');

  currentScore = score;
  document.getElementById('score-ring').setAttribute('aria-label', `${t('score_label')}: ${score} / 100`);
  let current = 0;
  clearInterval(counterTimer);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) current = score - 1;
  counterTimer = setInterval(() => {
    current += 2;
    if(current >= score) { current = score; clearInterval(counterTimer); }
    el.innerText = current;
  }, 15);

  const b = band(score);
  document.getElementById('score-scale').style.setProperty('--p', score);
  document.documentElement.dataset.verdict = b;
  const title = t({ yes: 'verdict_yes', caution: 'verdict_caution', wait: 'verdict_wait', no: 'verdict_no' }[b]);
  titleEl.innerText = plain(title);
  const sr = document.getElementById('verdict-sr'); const srText = `${plain(title)}. ${t('score_label')}: ${score} / 100`;
  if (sr.innerText !== srText) sr.innerText = srText;

  document.getElementById('brief-temp').innerText = fmtTemp(wData.daily.temperature_2m_max[0]);

  document.getElementById('brief-hum').innerText = `${Math.round(wData.hourly.relativehumidity_2m[12])}%`;
}

let lastBestDay = null;
// Day i's peak dust (the air-quality feed covers about 3 days; null beyond that).
function dayDust(aData, i) {
  const d = aData?.hourly?.dust; if (!Array.isArray(d)) return null;
  const v = d.slice(i * 24, i * 24 + 24).filter(x => typeof x === 'number');
  return v.length ? Math.max(...v) : null;
}
function findBestDay(wData, aData, todayScore) {
  let bestDayIdx = 0; let bestScore = -1; let scores = [];
  for (let i = 0; i < 7; i++) {
    let rain = wData.daily.precipitation_probability_max[i] || 0;
    let wind = wData.daily.windspeed_10m_max[i] || 0;
    let s = 100 - (rain * 0.8);
    
    if (wind > 50) s -= 20; else if (wind > 35) s -= 12; else if (wind > 20) s -= 5;
    
    if (rain > 70) s = Math.min(s, 20);
    else if (rain > 50) s = Math.min(s, 40);
    else if (rain > 30) s = Math.min(s, 64);
    
    // Same dust limits as today's score, for the days the dust feed covers.
    const dust = dayDust(aData, i);
    if (dust !== null) {
      if (dust > 600) s = Math.min(s, 5);
      else if (dust > 400) s = Math.min(s, 10);
      else if (dust > 200) s = Math.min(s, 25);
      else if (dust > 100) s = Math.min(s - 25, 64);
      else if (dust > 50) s -= 15;
    }
    s -= pollenPenalty(dayPollen(aData, i));
    s = applyCold(s, wData, i);
    // Today's bar never reads better than today's main score.
    if (i === 0 && typeof todayScore === 'number') s = Math.min(s, todayScore);
    s = Math.round(s);
    scores.push(Math.max(0, s));
    if (s > bestScore) { bestScore = s; bestDayIdx = i; }
  }
  lastBestDay = { bestDayIdx, bestScore, scores };
  return lastBestDay;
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

// Weekday of forecast day i, from the forecast's own local date (not the visitor's clock).
function forecastDay(wData, i) {
  const iso = wData.daily.time && wData.daily.time[i];
  if (iso) { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }
  const d = new Date(); d.setDate(d.getDate() + i); return d.getDay();
}

let bestDayIndex = -1;
function renderForecastStrip(scores, wData) {
  const strip = document.getElementById('forecast-strip');
  strip.innerHTML = '';
  for (let i = 0; i < 7; i++) {
    let dayName = t('days')[forecastDay(wData, i)];
    let s = scores[i];
    let code = wData.daily.weathercode[i];
    const best = i === bestDayIndex;
    strip.innerHTML += `
      <li class="day${best ? ' is-best' : ''}" data-band="${band(s)}">
        <span class="day-name">${dayName}</span>
        <span class="day-score">${s}</span>
        <span class="day-bar"><span style="--h:${Math.max(4, s)}%"></span>${best ? `<b class="day-tag">${t('best_tag')}</b>` : ''}</span>
        <span class="day-icon">${getWeatherIcon(code)}</span>
        <span class="day-temp">${fmtTempShort(wData.daily.temperature_2m_max[i])}</span>
      </li>
    `;
  }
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
     titleWrapper.innerHTML = i18n[currentLang].no_window;
     descEl.innerText = "";
  } else {
     titleWrapper.innerHTML = `<span data-i18n="best_day_label">${i18n[currentLang].best_day_label}</span> <span id="best-day-name">${t('days')[bestWeekday]}</span>`;
     let suffixTemplate = i18n[currentLang].best_day_suffix || "";
     descEl.innerText = clearDays > 0 ? suffixTemplate.replace('{n}', clearDays) : '';
  }

  document.getElementById('add-cal-btn').hidden = !hasGoodWindow;
  renderRecent();
  const cleanPct = Math.min(100, Math.max(0, (cleanHours / 168) * 100));
  document.getElementById('survival-clean').style.width = `${cleanPct}%`;
  document.getElementById('survival-hours-text').innerText = isRTL ? cleanHours : `${cleanHours}h`;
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
    const li = document.createElement('li'); li.className = 'good'; li.innerText = good; list.appendChild(li);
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
    const sc = (lastBestDay || findBestDay(wData)).scores;
    let k = sc.findIndex((v, i) => i > 0 && v >= 80);
    if (k < 1) { k = 1; for (let i = 2; i < sc.length; i++) if (sc[i] > sc[k]) k = i; }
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
    const b = document.createElement('button'); b.type = 'button'; b.innerText = cityLabel(p.name);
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

  rEl.className = `risk-level ${rLvl.cls}`; rEl.innerText = rLvl.text;
  wEl.className = `risk-level ${wLvl.cls}`; wEl.innerText = wLvl.text;
  dEl.className = `risk-level ${dLvl.cls}`; dEl.innerText = dLvl.text;
  if (dustLevel(aData) === null) { dEl.className = 'risk-level'; dEl.innerText = '--'; }
}

function renderRegionalTips(countryCode) {
  const container = document.getElementById('regional-tips-container'); container.innerHTML = '';
  const rule = regionalRules[countryCode];
  if (rule && rule.tipKey && i18n[currentLang][rule.tipKey]) {
    container.innerHTML = `<div class="tip">${i18n[currentLang][rule.tipKey]}</div>`;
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
  
  if (i18n[currentLang].share_x_downloaded) {
      toast(i18n[currentLang].share_x_downloaded);
  }
  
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
  toast(t('log_done'));
}

function renderHistory() {
  const history = store.json('wash_history', []);
  const listEl = document.getElementById('history-list');
  const reminderEl = document.getElementById('history-reminder');
  
  if (history.length === 0) {
    listEl.innerHTML = `<div class="empty" data-i18n="history_empty">${i18n[currentLang].history_empty}</div>`;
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
    const b = document.createElement('span'); b.className = 'num'; b.dataset.band = band(+item.score); b.innerText = `${item.score}/100`;
    row.append(a, b); listEl.appendChild(row);
  });

  const lastWash = new Date(history[0].date);
  const diffTime = Math.abs(new Date() - lastWash);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
  if (diffDays >= 14) {
    reminderEl.hidden = false;
    reminderEl.innerHTML = `<span data-i18n="history_reminder">${i18n[currentLang].history_reminder}</span>`;
  } else {
    reminderEl.hidden = true;
  }
}

async function subscribePush() {
  if (!('Notification' in window)) { toast(t('notify_unsupported')); return; }
  const permission = await Notification.requestPermission();
  if (permission === 'granted') {
    store.set('push_subscribed', 'true');
    toast(i18n[currentLang].subscribe_success);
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


function showLoading() {
  const el = document.getElementById('loading-overlay'); el.classList.remove('hidden'); el.style.opacity = '1';
  const esc = document.getElementById('loading-escape'); if (esc) { esc.hidden = true; esc.textContent = t('location_change'); }
  clearTimeout(loadWatch); clearTimeout(escapeTimer);
  // After a few seconds, let the visitor pick a city instead of waiting.
  escapeTimer = setTimeout(() => { if (esc) esc.hidden = false; }, 4000);
  // Never leave the page behind the loader: give up after 15 seconds and open the city search.
  loadWatch = setTimeout(() => {
    reqSeq++; geoSettled = true;
    hideLoading(); showStatus(t('error_location'), !!lastRequest); toggleSearch(true);
  }, 15000);
}
function hideLoading() {
  clearTimeout(loadWatch); clearTimeout(escapeTimer);
  const el = document.getElementById('loading-overlay'); el.style.opacity = '0'; setTimeout(() => el.classList.add('hidden'), 500);
}
document.getElementById('loading-escape')?.addEventListener('click', () => {
  reqSeq++; geoSettled = true; hideLoading(); toggleSearch(true);
});

function openShareModal() {
  const modal = document.getElementById('share-modal');
  lastFocus = document.activeElement;
  modal.classList.remove('hidden');
  document.querySelectorAll('body > :not(.modal, script)').forEach(el => el.inert = true);
  setTimeout(() => modal.querySelector('.modal-close')?.focus(), 0);
  if (navigator.share) {
    document.getElementById('native-share-btn').hidden = false;
  }
}

let lastFocus = null;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.getElementById('share-modal').classList.contains('hidden')) closeShareModal(); });
function closeShareModal() {
  document.querySelectorAll('body > :not(.modal, script)').forEach(el => el.inert = false);
  if (lastFocus && lastFocus.focus) setTimeout(() => lastFocus.focus(), 0);
  document.getElementById('share-modal').classList.add('hidden');
}

// The hero car as an image, in the state it has on the page right now.
function carImage() {
  const src = document.getElementById('car'), copy = src.cloneNode(true);
  for (const c of ['dirt', 'snowcap', 'splash', 'shine']) copy.querySelector('.' + c).style.opacity = getComputedStyle(src.querySelector('.' + c)).opacity;
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); copy.setAttribute('width', 920); copy.setAttribute('height', 350);
  return new Promise((done) => {
    const img = new Image(); img.onload = () => done(img); img.onerror = () => done(null);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
  });
}
async function generateScoreCanvas() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1080;
  const ctx = canvas.getContext('2d'), score = currentScore || 0;
  const css = getComputedStyle(document.documentElement), v = (n) => css.getPropertyValue(n).trim();
  const sky = ctx.createLinearGradient(0, 0, 0, 860);
  sky.addColorStop(0, v('--s1')); sky.addColorStop(1, v('--s2'));
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 1080, 1080);
  ctx.fillStyle = v('--near'); ctx.beginPath(); ctx.moveTo(0, 800); ctx.quadraticCurveTo(300, 640, 620, 760); ctx.quadraticCurveTo(860, 830, 1080, 700); ctx.lineTo(1080, 900); ctx.lineTo(0, 900); ctx.fill();
  ctx.fillStyle = v('--ground'); ctx.fillRect(0, 880, 1080, 200);
  const car = await carImage();
  if (car) ctx.drawImage(car, 110, 588, 860, 327);

  const font = (w, px, fam = v('--display')) => { ctx.font = `${w} ${px}px ${fam}`; };
  // Shrink a line until it fits the picture.
  const line = (text, w, px, y) => { do { font(w, px); px -= 4; } while (ctx.measureText(text).width > 960 && px > 24); ctx.fillText(text, 540, y); };
  ctx.textAlign = 'center'; ctx.direction = isRTL ? 'rtl' : 'ltr'; ctx.fillStyle = v('--on-sky');
  const date = new Date().toLocaleDateString(currentLang, { weekday: 'long', month: 'long', day: 'numeric' });
  line([currentCity ? cityLabel(currentCity) : '', date].filter(Boolean).join(' · '), 500, 40, 120);
  line(plain(t({ yes: 'verdict_yes', caution: 'verdict_caution', wait: 'verdict_wait', no: 'verdict_no' }[band(score)])), 800, 92, 250);
  ctx.direction = 'ltr';
  line(`${score}/100`, 800, 230, 500);
  ctx.fillStyle = '#fff';
  const val = (id) => document.getElementById(id).innerText;
  ctx.direction = isRTL ? 'rtl' : 'ltr';
  const ltr = (x) => `\u2066${x}\u2069`;
  line([['rain_label', 'risk-rain-val'], ['wind_label', 'risk-wind-val'], ['temp_label', 'brief-temp']].map(([k, id]) => `${t(k)} ${ltr(val(id))}`).join('  ·  '), 500, 34, 970);
  ctx.direction = 'ltr';
  line('carwashforecast.com', 700, 40, 1034);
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
  } catch(e) { /* the visitor closed the share sheet */ }
}
