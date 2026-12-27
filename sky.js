// Rain, snow and blowing dust inside the hero. Never takes clicks, pauses when the tab is hidden or the
// hero is off screen, and stays off for "reduce motion".
(function () {
  const box = document.getElementById('sky'); if (!box) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas'); box.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, parts = [], raf = 0, kind = 'clear', wind = 0, intensity = 1, seen = true;
  const COUNT = { rain: 110, storm: 150, snow: 80, dust: 120 };

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = box.clientWidth; H = box.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const rnd = (a, b) => a + Math.random() * (b - a);
  const make = () => ({ x: rnd(0, W), y: rnd(0, H), s: rnd(.6, 1), ph: rnd(0, 6.28) });
  function frame() {
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(11,27,43,.34)'; ctx.fillStyle = kind === 'snow' ? 'rgba(255,255,255,.95)' : 'rgba(96,58,16,.42)';
    ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    const slant = Math.min(3, wind / 14);
    for (const p of parts) {
      if (kind === 'snow') {
        ctx.beginPath(); ctx.arc(p.x, p.y, 4.5 * p.s * p.s, 0, 6.283); ctx.fill();
        p.ph += .02; p.y += 1.1 * p.s; p.x += Math.sin(p.ph) * .5 + slant * .3;
      } else if (kind === 'dust') {
        ctx.fillRect(p.x, p.y, 22 * p.s, 2.5 * p.s);
        p.ph += .03; p.x += (3 + slant * 2) * p.s; p.y += Math.sin(p.ph) * .4;
      } else {
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + slant * 3, p.y + 20 * p.s); ctx.stroke();
        p.y += 11 * p.s; p.x += slant * 1.6 * p.s;
      }
      if (p.y > H) { p.y = -22; p.x = rnd(0, W); }
      if (p.x > W) p.x = -24;
    }
    raf = requestAnimationFrame(frame);
  }
  function run() {
    cancelAnimationFrame(raf); ctx.clearRect(0, 0, W, H);
    if (COUNT[kind] && !reduce.matches && !document.hidden && seen) raf = requestAnimationFrame(frame);
  }
  function set(o) {
    kind = o.kind; wind = o.wind || 0; intensity = o.intensity ?? 1;
    resize();
    parts = Array.from({ length: Math.round((COUNT[kind] || 0) * (W < 700 ? .5 : 1) * Math.max(.4, intensity)) }, make);
    run();
  }
  new ResizeObserver(resize).observe(box);
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; run(); }).observe(box);
  document.addEventListener('visibilitychange', run);
  reduce.addEventListener('change', run);
  window.Sky = { set };
})();
