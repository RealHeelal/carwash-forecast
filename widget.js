// The builder on /widget and /ar/widget: pick a city, a shape and a look, copy the snippet.
(function () {
  const SITE = 'https://www.carwashforecast.com';
  const HEIGHT = { card: 280, bar: 96, week: 360 }, WIDTH = { card: 340, bar: 640, week: 420 };
  const ui = document.documentElement.lang;
  const COPY = ui === 'ar'
    ? { copied: 'تم النسخ', copy: 'انسخ الكود', none: 'لم نجد أماكن بهذا الاسم.', fail: 'تعذّر البحث الآن. حاول بعد قليل.' }
    : { copied: 'Copied', copy: 'Copy the code', none: 'No places found.', fail: 'Search is not available right now. Try again in a moment.' };
  const SOURCE = { ar: 'المصدر:', en: 'Source:', fr: 'Source :', es: 'Fuente:', de: 'Quelle:', tr: 'Kaynak:' };
  const TITLE = { ar: 'مؤشر غسيل السيارة', en: 'Car wash score', fr: 'Score de lavage auto', es: 'Puntuación de lavado', de: 'Waschbewertung', tr: 'Araç yıkama puanı' };
  const $ = (id) => document.getElementById(id), form = $('builder');
  let custom = null; // a place found by search, when it is not one of the listed cities

  const select = $('w-city');
  const names = Object.entries(CWF_CITIES).map(([slug, c]) => [slug, c.names[ui]]);
  select.innerHTML = names.map(([slug, n]) => `<option value="${slug}">${escapeHtml(n)}</option>`).join('');

  function build() {
    const f = new FormData(form), lang = f.get('lang'), size = f.get('size');
    const q = new URLSearchParams(custom ? { lat: custom.lat, lon: custom.lon, name: custom.name, cc: custom.cc } : { city: select.value });
    q.set('lang', lang); q.set('size', size); q.set('theme', f.get('theme'));
    const place = custom ? custom.name : CWF_CITIES[select.value].names[lang];
    const page = custom ? `${SITE}/?${new URLSearchParams({ lat: custom.lat, lon: custom.lon, name: custom.name, cc: custom.cc, lang })}` : `${SITE}/${select.value}?lang=${lang}`;
    const frame = (origin) => `<iframe src="${escapeHtml(`${origin}/embed?${q}`)}" title="${escapeHtml(`${TITLE[lang]}: ${place}`)}" width="100%" height="${HEIGHT[size]}" style="border:0;max-width:${WIDTH[size]}px" loading="lazy"></iframe>`;
    // nofollow: Google asks for it on links that are handed out inside widgets.
    const link = `<p style="margin:6px 0 0;font-size:13px"${lang === 'ar' ? ' dir="rtl"' : ''}>${SOURCE[lang]} <a href="${escapeHtml(page)}" target="_blank" rel="nofollow noopener">carwashforecast.com</a></p>`;
    $('w-code').value = `${frame(SITE)}\n${link}`;
    const html = frame('') + link;
    if ($('w-preview').dataset.html !== html) { $('w-preview').innerHTML = html; $('w-preview').dataset.html = html; }
    $('w-preview').style.setProperty('--w', `${WIDTH[size]}px`);
    $('w-copy').textContent = COPY.copy;
  }

  form.addEventListener('change', (e) => { if (e.target === select) { custom = null; $('w-picked').textContent = ''; } if (e.target.id !== 'w-search') build(); });
  form.addEventListener('submit', (e) => { e.preventDefault(); search(); });

  async function search() {
    const text = $('w-search').value.trim(); if (!text) return;
    const list = $('w-results'); list.hidden = false; list.innerHTML = '';
    const note = (msg) => { list.innerHTML = `<li class="note">${escapeHtml(msg)}</li>`; };
    let found;
    try { found = await searchPlaces(text, new FormData(form).get('lang')); } catch (e) { return note(COPY.fail); }
    if (!found.length) return note(COPY.none);
    found.forEach((p) => {
      const li = document.createElement('li'); li.textContent = p.label; li.tabIndex = 0; li.setAttribute('role', 'button');
      const pick = () => { custom = p; list.hidden = true; $('w-picked').textContent = p.label; build(); };
      li.onclick = pick;
      li.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } };
      list.appendChild(li);
    });
  }

  $('w-copy').addEventListener('click', async () => {
    const code = $('w-code');
    try { await navigator.clipboard.writeText(code.value); } catch (e) { code.select(); document.execCommand('copy'); }
    $('w-copy').textContent = COPY.copied;
  });
  $('w-code').addEventListener('focus', (e) => e.target.select());
  build();
})();
