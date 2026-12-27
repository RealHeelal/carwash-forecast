// Moving weather in front of the hero scene: rain, storm flashes, snow and blowing dust.
// Never takes clicks, pauses when hidden or scrolled away, stays still for "reduce motion".
(function () {
  const box = document.querySelector('.scene-fx');
  if (!box) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  box.innerHTML = '<canvas></canvas><div class="flash"></div>';
  const canvas = box.firstChild, flash = box.lastChild, ctx = canvas.getContext && canvas.getContext('2d');
  let W = 0, H = 0, parts = [], raf = 0, kind = 'clear', wind = 0, amount = 0, flashTimer = 0, inView = true;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = box.clientWidth; H = box.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function make(anywhere) {
    const p = { x: Math.random() * (W + 200) - 100, y: anywhere ? Math.random() * H : -20, ph: Math.random() * 6.28 };
    if (kind === 'snow') { p.r = 1.5 + Math.random() * 3; p.v = .6 + Math.random(); }
    else if (kind === 'dust') { p.len = 20 + Math.random() * 70; p.v = 2 + Math.random() * 4; p.y = Math.random() * H; if (!anywhere) p.x = -90; }
    else { p.len = 14 + Math.random() * 16; p.v = 10 + Math.random() * 6; }
    return p;
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    const slant = Math.max(1, Math.min(4, wind / 12));
    ctx.lineCap = 'round';
    for (const p of parts) {
      if (kind === 'snow') {
        ctx.fillStyle = 'rgba(255,255,255,.95)';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
        p.ph += .02; p.y += p.v; p.x += Math.sin(p.ph) * .6 + slant * .2;
      } else if (kind === 'dust') {
        ctx.strokeStyle = 'rgba(126,76,28,.24)'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + p.len, p.y); ctx.stroke();
        p.x += p.v;
      } else {
        ctx.strokeStyle = 'rgba(200,226,250,.5)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + slant * 2, p.y + p.len); ctx.stroke();
        p.y += p.v; p.x += slant * p.v / 8;
      }
      if (p.y > H + 10 || p.x > W + 110) Object.assign(p, make(false));
    }
  }
  const frame = () => { draw(); raf = requestAnimationFrame(frame); };
  function start() {
    cancelAnimationFrame(raf); raf = 0;
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    if (!amount) return;
    if (reduce.matches) { draw(); return; }
    if (!document.hidden && inView) frame();
  }
  function lightning() {
    clearTimeout(flashTimer);
    if (kind !== 'storm' || reduce.matches) return;
    flashTimer = setTimeout(() => {
      if (!document.hidden && inView) { flash.classList.remove('on'); void flash.offsetWidth; flash.classList.add('on'); }
      lightning();
    }, 6000 + Math.random() * 9000);
  }
  const spawn = () => { parts = Array.from({ length: amount }, () => make(true)); };

  // opts: { kind: clear|partly|cloudy|fog|rain|storm|snow|dust, night, wind: km/h, intensity: 0..1 }
  function set(opts) {
    kind = opts.kind || 'clear'; wind = opts.wind || 0;
    const calm = ['clear', 'partly', 'cloudy'].includes(kind);
    document.documentElement.dataset.sky = opts.night && calm ? 'night' : kind;
    const base = { rain: 130, storm: 180, snow: 100, dust: 60 }[kind] || 0;
    amount = Math.round(base * (W < 700 ? .5 : 1) * Math.max(.35, Math.min(1, opts.intensity ?? 1)));
    spawn(); start(); lightning();
  }
  resize();
  new ResizeObserver(() => { resize(); spawn(); start(); }).observe(box);
  new IntersectionObserver((e) => { inView = e[0].isIntersecting; start(); }).observe(box);
  document.addEventListener('visibilitychange', start);
  reduce.addEventListener?.('change', () => { start(); lightning(); });
  window.Sky = { set };
})();
