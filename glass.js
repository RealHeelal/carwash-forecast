// The windshield: weather on the glass, cleared by the wiper as far as the wash score allows.
// Used by the home and city pages (Glass), and by the widget (filmOf, dayFilm, gauge). Needs score.js first.

// What the weather leaves on the glass today and how thick it is (0 to 1), from the readings behind the score.
function filmOf(w, a, score) {
  const d = w.daily, rain = d.precipitation_probability_max, hum = w.hourly.relativehumidity_2m[12] || 0;
  const vis = w.hourly.visibility[12] || 10000, dust = dustOr0(a), hi = dayTmax(w, 0), snow = weatherKind(w, a) === 'snow';
  let film;
  if (snow || (hi !== null && hi <= 0)) film = ['frost', .88];
  else if (dust > 100) film = ['dust', .1 + dust / 420];
  else if (rain[0] > 15) film = ['water', rain[0] / 100];
  else if (dust > 50) film = ['dust', .1 + dust / 420];
  else if (hum > 65 || vis < 5000) film = ['mist', Math.max(hum, 60) / 140];
  else if (rain[1] > 30) film = ['water', rain[1] / 100];
  else film = ['dust', .1 + dust / 420];
  return { kind: film[0], depth: Math.min(.9, Math.max(score < 60 ? .4 : .1, film[1])) };
}

// The main thing on the glass on day i, for the small half circles.
function dayFilm(w, a, i) {
  const c = w.daily.weathercode[i], hi = dayTmax(w, i), dust = dayDust(a, i) || 0;
  if ((c >= 71 && c <= 77) || c === 85 || c === 86 || (hi !== null && hi <= 0)) return 'frost';
  return dust > 50 ? 'dust' : (w.daily.precipitation_probability_max[i] || 0) >= 5 ? 'water' : 'dust';
}

// Score to angle: 0 lies on the starting side, 100 on the other.
const wipeAngle = (score) => (4 + 172 * score / 100) * Math.PI / 180;

// A day as a small windshield. Drawn right to left; CSS mirrors it for left-to-right languages.
function gauge(score, film) {
  const a = wipeAngle(score), x = (60 + 54 * Math.cos(a)).toFixed(1), y = (58 - 54 * Math.sin(a)).toFixed(1);
  return `<svg class="gauge" data-film="${film}" viewBox="0 0 120 62" aria-hidden="true"><path class="g-film" d="M6 58A54 54 0 0 1 114 58z"/><path class="g-clear" d="M60 58H114A54 54 0 0 0 ${x} ${y}z"/><path class="g-blade" d="M60 58L${x} ${y}"/></svg>`;
}

const Glass = (() => {
  const LAND = [
    ['--far', 'M0 372L90 350 190 366 300 338 392 352 470 344 560 356 690 332 800 354 900 340 1000 362V500H0z'],
    ['--land', 'M0 386Q500 372 1000 386V500H0z'],
    ['--road', 'M488 380H512L740 500H260z'],
    ['--lane', 'M498.500 388h3l1 12h-5zM496.500 412h7l2 20h-11zM493 446h14l4 40h-22z'],
  ];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const night = () => document.documentElement.dataset.theme === 'dark';
  const rtl = () => document.documentElement.dir === 'rtl';
  // Same specks every time, so the glass does not flicker when it is redrawn.
  const seeded = (n) => () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const sheet = (w, h, dpr) => { const c = document.createElement('canvas'); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); const x = c.getContext('2d'); x.scale(dpr, dpr); return [c, x]; };
  const dot = (x, a, b, rx, ry) => { x.beginPath(); x.ellipse(a, b, rx, ry, 0, 0, 7); x.fill(); };

  // The covered glass, before the wiper.
  function filmLayer(W, H, dpr, film, colour) {
    const [c, x] = sheet(W, H, dpr), r = seeded(7), dark = night(), k = film.kind;
    x.globalAlpha = k === 'water' ? .3 + film.depth * .25 : film.depth; x.fillStyle = colour; x.fillRect(0, 0, W, H); x.globalAlpha = 1;
    if (k === 'water') {
      const n = Math.min(1100, W * H / 700 * film.depth), [rim, core, run] = dark ? ['190,212,220', '10,18,22', '190,212,220'] : ['244,249,250', '52,70,78', '236,243,245'];
      for (let i = 0; i < n; i++) {
        const a = r() * W, b = r() * H, s = 1.2 + r() ** 4 * 8, w = s * (.75 + r() * .3), tilt = r() - .5;
        // A big drop has run down: a thin broken track above it.
        if (s > 6) for (let k = 1; k < 9; k++) { x.fillStyle = `rgba(${run},${.3 - k * .03})`; dot(x, a + Math.sin(k + a) * 1.5, b - s - k * 7, 1.6 - k * .1, 3); }
        x.fillStyle = `rgba(${core},${dark ? .55 : .3})`; x.beginPath(); x.ellipse(a, b, w, s, tilt, 0, 7); x.fill();
        x.strokeStyle = `rgba(${rim},${dark ? .5 : .85})`; x.lineWidth = Math.max(.7, s * .24); x.beginPath(); x.ellipse(a, b, w * .8, s * .8, tilt, .3, 2.8); x.stroke();
        if (s > 4) { x.fillStyle = `rgba(${rim},.8)`; dot(x, a - w * .3, b - s * .4, s * .14, s * .14); }
      }
      return c;
    }
    // Grain on a tile, so a wide screen costs no more than a phone.
    const T = 360, [tile, g] = sheet(T, T, dpr), n = T * T / 14 * Math.max(.12, film.depth);
    const tones = { dust: dark ? ['40,26,8', '214,184,136', .22] : ['110,74,30', '255,238,205', .34], frost: dark ? ['30,42,50', '225,238,244', .2] : ['176,198,210', '255,255,255', .55], mist: dark ? ['20,32,36', '190,208,212', .14] : ['150,172,178', '255,255,255', .3] }[k];
    for (let i = 0; i < n; i++) {
      const s = .5 + r() ** 6 * (k === 'frost' ? 3.4 : 2.4);
      g.fillStyle = `rgba(${tones[r() < .62 ? 0 : 1]},${tones[2]})`; g.fillRect(r() * T, r() * T, s, s);
    }
    x.fillStyle = x.createPattern(tile, 'repeat');
    x.save(); x.scale(1 / dpr, 1 / dpr); x.fillRect(0, 0, W * dpr, H * dpr); x.restore();
    if (k === 'dust' && film.depth > .4) for (let i = 0; i < 46; i++) { x.fillStyle = 'rgba(90,58,20,.09)'; x.fillRect(r() * W, r() * H * .9, 2 + r() * 5, 30 + r() * 120); }
    return c;
  }

  // g: W, H, px, py (the wiper's axis), R (its reach), way (1 when the sweep starts on the right).
  const axis = (x, g) => { x.save(); x.translate(g.px, g.py); x.scale(g.way, 1); };
  function wipe(x, g, layer, a, stuck) {
    x.clearRect(0, 0, g.W, g.H); x.drawImage(layer, 0, 0, g.W, g.H);
    if (a <= 0) return;
    axis(x, g);
    x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, g.R, 0, -a, true); x.closePath(); x.fill();
    x.globalCompositeOperation = 'source-over'; x.strokeStyle = night() ? 'rgba(220,235,240,.18)' : 'rgba(255,255,255,.42)';
    const r = seeded(3); // thin lines the rubber leaves
    for (let i = 0; i < 7; i++) { const q = g.R * (.25 + r() * .72); x.lineWidth = .6 + r() * 1.6; x.beginPath(); x.arc(0, 0, q, -a * (.1 + r() * .3), -a * (.7 + r() * .3), true); x.stroke(); }
    if (stuck) { x.strokeStyle = 'rgba(30,24,14,.4)'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * g.R, -Math.sin(a) * g.R); x.stroke(); }
    x.restore();
  }
  function blade(x, g, a) {
    axis(x, g); x.rotate(-a); x.lineCap = 'round'; x.strokeStyle = x.fillStyle = night() ? '#050807' : '#161b1a';
    x.lineWidth = 7; x.beginPath(); x.moveTo(0, 0); x.lineTo(g.R * .6, -5); x.stroke();
    x.lineWidth = 5; x.beginPath(); x.moveTo(g.R * .16, 0); x.lineTo(g.R, 0); x.stroke();
    dot(x, 0, 0, 13, 13); x.restore();
  }

  // Does the blade at angle a cross box b (pixels, with some air around it)?
  function crosses(g, a, R, b) {
    for (let s = 0; s <= R; s += 6) { const x = g.px + g.way * Math.cos(a) * s, y = g.py - Math.sin(a) * s; if (x > b.l - 16 && x < b.r + 16 && y > b.t - 8 && y < b.b + 12) return true; }
    return false;
  }

  function mount(box) {
    const film = box.querySelector('.g-film-layer'), arm = box.querySelector('.g-arm'), say = box.querySelector('.say'), tag = box.querySelector('.score');
    const fx = film.getContext('2d'), ax = arm.getContext('2d');
    let g = {}, layer = null, now = null, raf = 0;
    const css = (v) => getComputedStyle(box).getPropertyValue(v).trim();
    const PARK = .035;

    function size() {
      const dpr = Math.min(devicePixelRatio || 1, 2), W = box.clientWidth, H = box.clientHeight;
      for (const c of [film, arm]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0); }
      g = { W, H, px: W / 2, py: H - 14, way: rtl() ? 1 : -1, R: Math.min(H * .86, Math.max(W * .62, H * .8)) };
      layer = filmLayer(W, H, dpr, now.film, css(`--film-${now.film.kind}`));
    }
    function words() {
      const o = box.getBoundingClientRect(), b = { l: 1e9, r: -1e9, t: 1e9, b: -1e9 };
      for (const e of say.children) { const q = e.getBoundingClientRect(); if (!q.width) continue; b.l = Math.min(b.l, q.left - o.left); b.r = Math.max(b.r, q.right - o.left); b.t = Math.min(b.t, q.top - o.top); b.b = Math.max(b.b, q.bottom - o.top); }
      return b;
    }
    // Words, blade and score never overlap: the words step aside if there is room, else the arc gets shorter.
    function place() {
      say.style.transform = '';
      if (now.score == null) return;
      const a = wipeAngle(now.score); let b = words();
      if (now.score < 60) {
        if (crosses(g, a, g.R, b) && g.W >= 900) {
          const toStart = now.score >= 50, right = toStart === (g.way === 1), dx = right ? g.W - 56 - b.r : 56 - b.l;
          say.style.transform = `translateX(${dx}px)`; b = words();
        }
        while (g.R > 120 && crosses(g, a, g.R, b)) g.R -= 6;
      }
      const tw = tag.offsetWidth / 2, th = tag.offsetHeight / 2, at = (r, n) => [g.px + g.way * (Math.cos(a) * r - Math.sin(a) * n), g.py - Math.sin(a) * r - Math.cos(a) * n];
      const free = ([x, y]) => x - tw > 12 && x + tw < g.W - 12 && y - th > 64 && y + th < g.H - 32 && (x + tw < b.l - 8 || x - tw > b.r + 8 || y - th > b.b + 4 || y + th < b.t);
      const spots = now.score < 60 ? [at(g.R + 12 + Math.abs(Math.cos(a)) * tw + Math.sin(a) * th, 0), ...[.95, .8, .65, .5, .4, .34, .28].map((k) => at(g.R * k, tw + 18)), at(g.R * .5, th + 30)] : [];
      if (now.score >= 60 && g.W < 640) spots.push([g.px, b.b + th + 20]);
      const [x, y] = spots.find(free) || [g.px - g.way * (g.W / 2 - tw - Math.max(16, g.W * .04)), g.H - th - 44];
      tag.style.left = `${x}px`; tag.style.top = `${y}px`;
    }
    function settle() {
      cancelAnimationFrame(raf); const a = wipeAngle(now.score), stuck = now.score < 60;
      wipe(fx, g, layer, a, stuck); ax.clearRect(0, 0, g.W, g.H); blade(ax, g, stuck ? a : PARK); box.classList.add('is-set');
    }
    const ease = (t) => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    function sweep() {
      const to = wipeAngle(now.score), stuck = now.score < 60, up = 500 + 5 * now.score, back = stuck ? 0 : up * .7; let t0;
      box.classList.remove('is-set');
      raf = requestAnimationFrame(function f(t) {
        t0 ??= t; const u = t - t0;
        if (u >= up + back) return settle();
        const a = u < up ? to * ease(u / up) : to + (PARK - to) * ease((u - up) / back);
        wipe(fx, g, layer, u < up ? a : to, false); ax.clearRect(0, 0, g.W, g.H); blade(ax, g, a);
        if (u >= up) box.classList.add('is-set');
        raf = requestAnimationFrame(f);
      });
    }
    function wait() {
      const far = wipeAngle(100); let t0;
      const still = () => { wipe(fx, g, layer, 0); ax.clearRect(0, 0, g.W, g.H); blade(ax, g, PARK); };
      if (reduce.matches || !now.busy) return still();
      raf = requestAnimationFrame(function f(t) {
        t0 ??= t; const u = ((t - t0) % 2600) / 2600, a = u < .4 ? far * ease(u / .4) : u < .8 ? far * (1 - ease((u - .4) / .4)) : 0;
        wipe(fx, g, layer, u < .4 ? a : u < .8 ? far : far * (1 - (u - .8) / .2)); ax.clearRect(0, 0, g.W, g.H); blade(ax, g, Math.max(PARK, a));
        raf = requestAnimationFrame(f);
      });
    }
    function draw(move) {
      if (!now || !box.clientWidth) return;
      cancelAnimationFrame(raf); size(); place();
      if (now.score == null) { box.classList.remove('is-set'); return wait(); }
      move && !reduce.matches && !document.hidden ? sweep() : settle();
    }
    let seen = '';
    new ResizeObserver(() => { const s = `${box.clientWidth}x${box.clientHeight}`; if (s !== seen) { seen = s; draw(false); } }).observe(box);
    if (document.fonts) document.fonts.ready.then(() => { if (now && now.score != null) draw(false); });
    return {
      show(score, filmNow, move) { now = { score, film: filmNow }; seen = `${box.clientWidth}x${box.clientHeight}`; draw(move); },
      // busy: the wiper keeps moving while the forecast loads.
      idle(busy) { now = { score: null, busy, film: { kind: 'mist', depth: .5 } }; draw(false); },
      redraw() { draw(false); },
      // The same picture on any canvas (the share image). The caller writes the words.
      paint(x, W, H, reach) {
        const s = Math.max(W / 1000, H / 500), a = wipeAngle(now.score), stuck = now.score < 60;
        x.fillStyle = css('--sky'); x.fillRect(0, 0, W, H);
        x.save(); x.translate((W - 1000 * s) / 2, H - 500 * s); x.scale(s, s); for (const [v, p] of LAND) { x.fillStyle = css(v); x.fill(new Path2D(p)); } x.restore();
        const o = { W, H, px: W / 2, py: H - 10, way: rtl() ? 1 : -1, R: reach }, [c, y] = sheet(W, H, 1);
        wipe(y, o, filmLayer(W, H, 1, now.film, css(`--film-${now.film.kind}`)), a, stuck); x.drawImage(c, 0, 0); blade(x, o, stuck ? a : PARK);
      },
    };
  }
  return { mount };
})();
