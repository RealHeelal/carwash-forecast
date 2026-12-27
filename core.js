// Forecast loading and wash-score rules. Shared by the site (app.js) and the embeddable widget (embed.html),
// so both always show the same score.
const CWF = (() => {
  // Every network call gets a deadline, so a slow or stuck service can never freeze the page.
  function fetchT(url, ms = 8000) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => ctl && ctl.abort(), ms);
    return Promise.race([
      fetch(url, ctl ? { signal: ctl.signal } : undefined),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms + 500))
    ]).finally(() => clearTimeout(timer));
  }

  // Storage can be blocked (private mode, third-party frames): never let it stop the page.
  const store = {
    get(k, d = null) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    json(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }
  };

  // Today's date at the forecast location, as YYYY-MM-DD.
  function locationToday(offsetSeconds) {
    return new Date(Date.now() + (offsetSeconds || 0) * 1000).toISOString().slice(0, 10);
  }

  async function fetchWeather(lat, lon) {
    const res = await fetchT(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=precipitation_probability,windspeed_10m,relativehumidity_2m,visibility,weathercode&daily=weathercode,precipitation_sum,windspeed_10m_max,precipitation_probability_max,temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=auto&forecast_days=7`);
    const w = await res.json();
    if (!res.ok || w.error || !w.daily || !w.hourly) throw new Error(w.reason || 'weather unavailable');
    return w;
  }
  // Dust and pollen are extras: the forecast still works without them.
  async function fetchAir(lat, lon) {
    try {
      const res = await fetchT(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&hourly=dust,pm10,grass_pollen,birch_pollen,olive_pollen,ragweed_pollen&timezone=auto&forecast_days=3`);
      const a = await res.json();
      return res.ok && a.hourly ? a : null;
    } catch (e) { return null; }
  }

  async function getForecast(lat, lon) {
    const key = `cwf_fc_${(+lat).toFixed(2)}_${(+lon).toFixed(2)}`;
    const cached = store.json(key, null);
    const age = cached ? Date.now() - cached.ts : Infinity;
    const sameDay = cached && cached.weather?.daily?.time?.[0] === locationToday(cached.weather.utc_offset_seconds);
    if (cached && sameDay && age < 30 * 60 * 1000) return cached;
    try {
      const [weather, air] = await Promise.all([fetchWeather(lat, lon), fetchAir(lat, lon)]);
      const fresh = { ts: Date.now(), weather, air };
      try {
        const keys = Object.keys(localStorage).filter(k => k.startsWith('cwf_fc_') && k !== key);
        keys.map(k => [k, (store.json(k, {}) || {}).ts || 0]).sort((a, b) => b[1] - a[1]).slice(4).forEach(([k]) => localStorage.removeItem(k));
        localStorage.setItem(key, JSON.stringify(fresh));
      } catch (e) {}
      return fresh;
    } catch (e) {
      if (cached && sameDay && age < 6 * 3600 * 1000) return { ...cached, stale: true };
      throw e;
    }
  }

  // Highest dust reading over the next 24 hours (null when the air-quality feed is missing).
  function dustLevel(aData) { return dayDust(aData, 0); }
  const dustOr0 = (aData) => dustLevel(aData) ?? 0;
  // Day i's peak dust (the air-quality feed covers about 3 days; null beyond that).
  function dayDust(aData, i) {
    const d = aData?.hourly?.dust; if (!Array.isArray(d)) return null;
    const v = d.slice(i * 24, i * 24 + 24).filter(x => typeof x === 'number');
    return v.length ? Math.max(...v) : null;
  }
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
  // Pollen settles on a fresh wash like fine dust: a small penalty, never a cap.
  const pollenPenalty = (p) => p === null ? 0 : p >= 80 ? 10 : p >= 30 ? 5 : 0;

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

  function calculateWashScore(wData, aData) {
    let score = 100;
    const rain24h = wData.daily.precipitation_probability_max[0];
    const rain48h = wData.daily.precipitation_probability_max[1];
    const windSpeed = wData.daily.windspeed_10m_max[0];
    const humidity = wData.hourly.relativehumidity_2m[12] || 50; 
    const dust = dustOr0(aData);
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
    if (dust > 600) score = Math.min(score, 5);
    else if (dust > 400) score = Math.min(score, 10);
    else if (dust > 200) score = Math.min(score, 25);
    else if (dust > 100) score -= 25; 
    else if (dust > 50) score -= 15;

    if (rain24h > 70) score = Math.min(score, 10);
    else if (rain24h > 50) score = Math.min(score, 25);
    else if (rain24h > 30) score -= 30; 
    else if (rain24h > 15) score -= 15;

    score = Math.min(score, 100) - pollenPenalty(dayPollen(aData, 0));
    score = applyCold(score, wData, 0);

    if (humidity > 65) score = Math.min(score, 70);
    if (rain24h > 30 || windSpeed > 35 || dust > 100) score = Math.min(score, 64);

    return Math.max(0, Math.min(100, Math.round(score)));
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
      // Today's column always shows today's main score.
      if (i === 0 && typeof todayScore === 'number') s = todayScore;
      s = Math.round(s);
      scores.push(Math.max(0, s));
      if (s > bestScore) { bestScore = s; bestDayIdx = i; }
    }

    return { bestDayIdx, bestScore, scores };
  }

  // Weekday of forecast day i, from the forecast's own local date (not the visitor's clock).
  function forecastDay(wData, i) {
    const iso = wData.daily.time && wData.daily.time[i];
    if (iso) { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }
    const d = new Date(); d.setDate(d.getDate() + i); return d.getDay();
  }

  // Verdict band for a score, shared by the hero, the week chart and the share image.
  function band(score) { return score >= 80 ? 'yes' : score >= 60 ? 'caution' : score >= 40 ? 'wait' : 'no'; }

  // Where to point people on a poor day: the first good day ahead, or else the best of the coming days.
  function nextGoodDay(scores) {
    let k = scores.findIndex((v, i) => i > 0 && v >= 80);
    if (k < 1) { k = 1; for (let i = 2; i < scores.length; i++) if (scores[i] > scores[k]) k = i; }
    return k;
  }

  // Moves the wash gantry in a scene (see SCENE in layout.js) to `score` percent of the car.
  function wash(svg, score) {
    if (!svg) return;
    const x = 40 + 7.2 * Math.max(0, Math.min(100, score));
    svg.querySelector('.dust-window').setAttribute('x', x);
    svg.querySelector('.gantry').setAttribute('transform', `translate(${x} 0)`);
  }

  return { fetchT, store, getForecast, dustLevel, dustOr0, dayPollen, pollenPenalty, dayTmax, dayTmin, calculateWashScore, findBestDay, nextGoodDay, forecastDay, band, wash };
})();
