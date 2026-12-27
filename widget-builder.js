// Widget builder on /widget and /ar/widget: pick options, see the real widget, copy its code.
(() => {
  const root = document.getElementById('builder'), L = JSON.parse(root.dataset.text);
  const $ = (id) => document.getElementById(id);
  const HEIGHT = { card: 300, strip: 112 };
  let other = null; // a searched place without its own page

  const pick = (name) => root.querySelector(`input[name="${name}"]:checked`).value;
  const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

  function update() {
    const isOther = $('w-city').value === 'other';
    $('w-other').hidden = !isOther;
    const q = new URLSearchParams(isOther ? (other || {}) : { city: $('w-city').value });
    const layout = pick('layout'), lang = $('w-lang').value;
    q.set('lang', lang);
    if (layout === 'strip') q.set('layout', 'strip');
    if (pick('theme') === 'dark') q.set('theme', 'dark');
    const ready = !isOther || other;
    $('w-copy').disabled = !ready;
    if (!ready) { $('w-code').textContent = L.pickFirst; return; }
    const src = `/embed?${q}`, frame = $('w-frame'), max = layout === 'card' ? 380 : 900;
    if (frame.getAttribute('src') !== src) frame.src = src;
    frame.height = HEIGHT[layout]; frame.style.maxWidth = max + 'px';
    $('w-code').textContent = `<iframe src="${attr('https://www.carwashforecast.com' + src)}" title="${attr(L.title[lang])}" width="100%" height="${HEIGHT[layout]}" style="border:0;max-width:${max}px" loading="lazy"></iframe>`;
  }

  async function search() {
    const text = $('w-search').value.trim(), list = $('w-results'); if (!text) return;
    list.replaceChildren(); list.hidden = false;
    const row = (label, onPick) => {
      const li = document.createElement('li'); li.textContent = label;
      if (onPick) { li.tabIndex = 0; li.setAttribute('role', 'button'); li.onclick = onPick; li.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(); } }; }
      else li.className = 'note';
      list.append(li);
    };
    let found = [];
    try {
      const res = await CWF.fetchT(`https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=${encodeURIComponent(text)}&accept-language=${$('w-lang').value}`);
      found = await res.json();
    } catch (e) { row(L.searchFail); return; }
    if (!Array.isArray(found) || !found.length) { row(L.searchNone); return; }
    found.forEach((p) => row(p.display_name, () => {
      const name = p.name || String(p.display_name).split(',')[0];
      other = { lat: (+p.lat).toFixed(3), lon: (+p.lon).toFixed(3), name, cc: (p.address?.country_code || '').toUpperCase() };
      $('w-search').value = name; list.hidden = true; update();
    }));
  }

  async function copy() {
    const code = $('w-code'), done = $('w-done');
    try { await navigator.clipboard.writeText(code.textContent); done.textContent = L.copied; }
    catch (e) { getSelection().selectAllChildren(code); done.textContent = L.copyManual; }
    clearTimeout(copy.timer); copy.timer = setTimeout(() => { done.textContent = ''; }, 5000);
  }

  root.addEventListener('change', (e) => { if (e.target.id !== 'w-search') update(); });
  $('w-search').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } });
  $('w-find').addEventListener('click', search);
  $('w-copy').addEventListener('click', copy);
  update();
})();
