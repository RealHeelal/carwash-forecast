// Shared by the site (app.js) and the embeddable widget (embed.html): forecast loading, wash score, icons.
// Change the scoring here and both stay in step.

// Every network call gets a deadline, so a slow or stuck service can never freeze the page.
function fetchT(url, ms = 8000) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => ctl && ctl.abort(), ms);
  return Promise.race([
    fetch(url, ctl ? { signal: ctl.signal } : undefined),
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms + 500))
  ]).finally(() => clearTimeout(timer));
}

// Storage can be blocked (private mode, strict settings): never let it stop the page.
const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch(e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch(e) { return false; } },
  json(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch(e) { return d; } }
};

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

// Verdict band for a score, shared by the hero, the week chart and the share image.
function band(score) { return score >= 80 ? 'yes' : score >= 60 ? 'caution' : score >= 40 ? 'wait' : 'no'; }

function plain(text) { return String(text || '').replace(/[\s\u200d\ufe0f]*(\p{Extended_Pictographic}[\u200d\ufe0f]*)+\s*$/u, '').trim(); }

// Day i's peak dust (the air-quality feed covers about 3 days; null beyond that).
function dayDust(aData, i) {
  const d = aData?.hourly?.dust; if (!Array.isArray(d)) return null;
  const v = d.slice(i * 24, i * 24 + 24).filter(x => typeof x === 'number');
  return v.length ? Math.max(...v) : null;
}

let lastBestDay = null;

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
    // Today's bar is today's main score, so the two never disagree.
    if (i === 0 && typeof todayScore === 'number') s = todayScore;
    s = Math.round(s);
    scores.push(Math.max(0, s));
    if (s > bestScore) { bestScore = s; bestDayIdx = i; }
  }
  lastBestDay = { bestDayIdx, bestScore, scores };
  return lastBestDay;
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

// What the sky is doing today: clear | partly | cloudy | fog | rain | storm | snow | dust.
function weatherKind(wData, aData) {
  const code = wData.daily.weathercode[0];
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (dustOr0(aData) > 100) return 'dust';
  if (code >= 45 && code <= 48) return 'fog';
  return code === 3 ? 'cloudy' : code === 2 ? 'partly' : 'clear';
}

// What today's weather would do to a car: picks the layer of the car drawing (see CAR in layout.js).
function carState(score, wData, aData) {
  const kind = weatherKind(wData, aData), rain = wData.daily.precipitation_probability_max;
  if (kind === 'snow') return 'snow';
  if (dustOr0(aData) > 100) return 'dust';
  if (score >= 80) return 'clean';
  if (rain[0] > 30 || rain[1] > 50) return 'mud';
  return dustOr0(aData) > 50 ? 'dust' : 'plain';
}

// Best 2-hour daylight window left today at the forecast location ("16:00–18:00"), or null.
function bestHour(wData) {
  const hourNow = new Date(Date.now() + (wData.utc_offset_seconds || 0) * 1000).getUTCHours();
  const P = wData.hourly.precipitation_probability, W = wData.hourly.windspeed_10m, T = wData.hourly.time || [];
  const today = wData.daily.time[0];
  const idx = (h) => { const i = T.indexOf(`${today}T${String(h).padStart(2, '0')}:00`); return i >= 0 ? i : h; };
  const hot = (wData.daily.temperature_2m_max[0] || 0) >= 32;
  let best = -1, bestCost = Infinity;
  for (let h = Math.max(6, hourNow + 1); h <= 20; h++) {
    const a = idx(h), b = idx(h + 1);
    if (![a, b].every(x => P[x] != null && W[x] != null && P[x] < 25 && W[x] < 28)) continue;
    const sun = (h >= 10 && h <= 15) ? (hot ? 30 : 8) : 0; // midday sun dries soap into spots
    const cost = P[a] + P[b] + (W[a] + W[b]) * 0.4 + sun;
    if (cost < bestCost) { bestCost = cost; best = h; }
  }
  const pad = (n) => String(n).padStart(2, '0') + ':00';
  return best < 0 ? null : `${pad(best)}–${pad(best + 2)}`;
}

// First coming day that scores 80 or more, else the best of the coming days (today is excluded).
function nextGoodDay(scores) {
  const k = scores.findIndex((v, i) => i > 0 && v >= 80);
  if (k > 0) return k;
  let best = 1;
  for (let i = 2; i < scores.length; i++) if (scores[i] > scores[best]) best = i;
  return best;
}

// City search (OpenStreetMap). Throws when the service can't be reached.
async function searchPlaces(q, lang) {
  const res = await fetchT(`https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=${encodeURIComponent(q)}&limit=5&accept-language=${lang}`);
  const data = await res.json();
  return (Array.isArray(data) ? data : []).map(p => ({
    label: p.display_name, name: p.name || String(p.display_name || '').split(',')[0],
    lat: +(+p.lat).toFixed(4), lon: +(+p.lon).toFixed(4), cc: (p.address?.country_code || '').toUpperCase(),
  }));
}
