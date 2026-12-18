// Weather effects behind the page: sun, moon and stars, drifting clouds, rain, storm flashes, snow and blowing dust.
// One fixed layer, never takes clicks, pauses when the tab is hidden, stays still for "reduce motion".
(function () {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sky = document.createElement('div');
  sky.className = 'sky';
  sky.setAttribute('aria-hidden', 'true');
  sky.innerHTML = '<div class="sky-glow"></div><div class="sky-sun"></div><div class="sky-moon"></div><div class="sky-stars"></div>' +
    '<div class="sky-clouds"><i></i><i></i><i></i><i></i></div><div class="sky-haze"></div><canvas class="sky-canvas"></canvas><div class="sky-flash"></div>';
  const mount = () => document.body.prepend(sky);
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);

  const canvas = sky.querySelector('canvas');
  const ctx = canvas.getContext && canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, parts = [], raf = 0, kind = 'clear', wind = 0, amount = 0, flashTimer = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Stars: one box-shadow list, generated once.
  (function stars() {
    let s = [];
    for (let i = 0; i < 70; i++) s.push(`${Math.round(Math.random() * 100)}vw ${Math.round(Math.random() * 60)}vh 0 ${Math.random() < .2 ? 1 : 0}px rgba(255,255,255,${(.4 + Math.random() * .6).toFixed(2)})`);
    sky.querySelector('.sky-stars').style.boxShadow = s.join(',');
  })();

  function spawn(n) {
    parts = [];
    for (let i = 0; i < n; i++) parts.push(make(true));
  }
  function make(anywhere) {
    const p = { x: Math.random() * (W + 200) - 100, y: anywhere ? Math.random() * H : -20 };
    if (kind === 'rain' || kind === 'storm') { p.len = 10 + Math.random() * 14; p.v = 9 + Math.random() * 6; p.a = .18 + Math.random() * .25; }
    else if (kind === 'snow') { p.r = 1 + Math.random() * 2.4; p.v = .5 + Math.random() * .9; p.ph = Math.random() * 6.28; p.a = .5 + Math.random() * .4; }
    else if (kind === 'dust') { p.r = .6 + Math.random() * 1.8; p.v = 1.2 + Math.random() * 2.4; p.y = Math.random() * H; p.x = anywhere ? Math.random() * W : (wind >= 0 ? -10 : W + 10); p.ph = Math.random() * 6.28; p.a = .15 + Math.random() * .35; }
    return p;
  }

  function frame() {
    ctx.clearRect(0, 0, W, H);
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    const slant = Math.max(-3, Math.min(3, wind / 12));
    if (kind === 'rain' || kind === 'storm') {
      ctx.lineCap = 'round'; ctx.lineWidth = 1.2;
      for (const p of parts) {
        ctx.strokeStyle = dark ? `rgba(160,200,255,${p.a})` : `rgba(40,90,160,${p.a})`;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + slant * p.len / 6, p.y + p.len); ctx.stroke();
        p.y += p.v; p.x += slant * p.v / 6;
        if (p.y > H) Object.assign(p, make(false));
      }
    } else if (kind === 'snow') {
      for (const p of parts) {
        ctx.fillStyle = dark ? `rgba(255,255,255,${p.a})` : `rgba(140,170,210,${p.a})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
        p.ph += .02; p.y += p.v; p.x += Math.sin(p.ph) * .6 + slant * .3;
        if (p.y > H + 5) Object.assign(p, make(false));
      }
    } else if (kind === 'dust') {
      const dir = wind >= 0 ? 1 : -1;
      for (const p of parts) {
        ctx.fillStyle = dark ? `rgba(230,180,120,${p.a})` : `rgba(160,105,50,${p.a})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
        p.ph += .03; p.x += p.v * dir; p.y += Math.sin(p.ph) * .4;
        if (p.x > W + 20 || p.x < -20) Object.assign(p, make(false));
      }
    }
    raf = requestAnimationFrame(frame);
  }

  function stop() { cancelAnimationFrame(raf); raf = 0; }
  function start() {
    stop(); if (!ctx) return; ctx.clearRect(0, 0, W, H);
    if (!['rain', 'storm', 'snow', 'dust'].includes(kind) || reduce.matches || document.hidden || !amount) return;
    raf = requestAnimationFrame(frame);
  }

  function lightning() {
    clearTimeout(flashTimer);
    if (kind !== 'storm' || reduce.matches) return;
    flashTimer = setTimeout(() => {
      if (!document.hidden) { const f = sky.querySelector('.sky-flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
      lightning();
    }, 5000 + Math.random() * 9000);
  }

  // opts: { kind: clear|partly|cloudy|fog|rain|storm|snow|dust, night: bool, wind: km/h (signed), intensity: 0..1 }
  function set(opts) {
    kind = opts.kind || 'clear';
    wind = opts.wind || 0;
    const small = W < 700;
    const base = { rain: 140, storm: 190, snow: 90, dust: 110 }[kind] || 0;
    amount = Math.round(base * (small ? .5 : 1) * Math.max(.35, Math.min(1, opts.intensity ?? 1)));
    sky.dataset.kind = kind;
    sky.dataset.night = opts.night ? '1' : '0';
    sky.classList.add('is-on');
    spawn(amount);
    start();
    lightning();
  }

  resize();
  window.addEventListener('resize', () => { const n = parts.length; resize(); if (n) spawn(n); }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
  (reduce.addEventListener ? reduce.addEventListener('change', () => { start(); lightning(); }) : null);
  window.Sky = { set };
})();
