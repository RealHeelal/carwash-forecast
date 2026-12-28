// Shared page shell for the generated pages (blog, about, contact, privacy, terms, widget) and the
// pieces the home page, the city pages and the embed page have in common.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const SITE = 'https://www.carwashforecast.com';
const PUB = 'ca-pub-4938853674969460';
const EMAIL = 'patriot.sa4@gmail.com';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Asset URLs carry a content hash, so a new deploy is never mixed with a cached old file.
const asset = (f) => `/${f}?v=${crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, f))).digest('hex').slice(0, 8)}`;
const stampAssets = (html) => html.replace(/\/(site\.css|score\.js|glass\.js|translations\.js|app\.js|widget\.js|cities\.js)(\?v=\w+)?(?=")/g, (m, f) => asset(f));

// The logo is a small windshield: the same half circle as a day in the week.
const MARK = `<svg class="brand-mark" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="8" fill="#222927"/><path d="M6 28A14 14 0 0 1 34 28z" fill="#c2985c"/><path d="M20 28H6A14 14 0 0 1 28.2 16.7z" fill="#dfeceb"/><path d="M20 28L28.2 16.7" stroke="#ff8a3d" stroke-width="3" stroke-linecap="round"/></svg>`;

// The road ahead. Colours come from CSS (data-scene on an ancestor); glass.js has the same shapes for the share image.
const LAND = '<path fill="var(--far)" d="M0 372L90 350 190 366 300 338 392 352 470 344 560 356 690 332 800 354 900 340 1000 362V500H0z"/><path fill="var(--land)" d="M0 386Q500 372 1000 386V500H0z"/><path fill="var(--road)" d="M488 380H512L740 500H260z"/><path fill="var(--lane)" d="M498.5 388h3l1 12h-5zM496.5 412h7l2 20h-11zM493 446h14l4 40h-22z"/>';
const SCENE = `<svg class="scene" viewBox="0 0 1000 500" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${LAND}</svg>`;

// Articles open on a windshield covered with their own subject: dust, water, frost, mist or sun.
const FILMS = {
  'washing-your-car-after-a-dust-storm': 'dust', 'cleaning-your-car-after-a-desert-trip': 'dust', 'how-often-to-wash-your-car-in-the-gulf': 'dust', 'cleaning-wheels-and-tires-in-hot-weather': 'dust',
  'washing-your-car-after-rain': 'water', 'water-spots-causes-and-removal': 'water', 'two-bucket-hand-wash-guide': 'water', 'waterless-and-rinseless-car-wash': 'water', 'reading-the-forecast-before-a-car-wash': 'water', 'clean-glass-headlights-and-wipers': 'water',
  'stop-car-windows-fogging-and-damp-interior': 'mist', 'remove-bird-droppings-tree-sap-and-bugs': 'mist', 'car-cleaning-kit-essentials': 'mist',
  'is-it-too-cold-to-wash-your-car': 'frost', 'washing-your-car-in-winter-road-salt': 'frost', 'how-to-clear-snow-and-ice-off-your-car': 'frost',
};
const filmFor = (slug) => FILMS[slug] || 'sun';
// How far the wiper has gone in each picture, in degrees.
const WIPED = { dust: 72, water: 116, frost: 48, mist: 94, sun: 108 };
let artId = 0;
function art(film) {
  const id = `art${++artId}`;
  const a = WIPED[film] * Math.PI / 180, tip = `${(320 + 270 * Math.cos(a)).toFixed(1)} ${(296 - 270 * Math.sin(a)).toFixed(1)}`;
  // Specks and drops as round-ended strokes, in three sizes, scattered the same way on every build.
  let n = 11; const r = () => (n = n * 16807 % 2147483647) / 2147483647;
  const T = 240, wet = film === 'water';
  const specks = (count, width, len) => { let d = ''; for (let i = 0; i < count; i++) d += `M${(6 + r() * (T - 12)).toFixed(0)} ${(14 + r() * (T - 28)).toFixed(0)}v${len}`; return `<path d="${d}" stroke-width="${width}"/>`; };
  const grain = `<g fill="none" stroke-linecap="round"><g stroke="var(--spot-a)">${wet ? specks(34, 2, 1) + specks(12, 4.5, 2) + specks(4, 8, 3) : specks(60, 1.1, '.1') + specks(14, 2, '.1')}</g><g stroke="var(--spot-b)">${wet ? specks(24, 2, 1) + specks(5, 6, 3) : specks(34, 1.2, '.1') + specks(5, 2.6, '.1')}</g></g>`;
  return `<svg class="art" viewBox="0 0 640 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><pattern id="${id}p" width="240" height="240" patternUnits="userSpaceOnUse">${grain}</pattern><clipPath id="${id}c"><path d="M320 296H590A270 270 0 0 0 ${tip}z"/></clipPath></defs><path fill="url(#${id}p)" d="M0 0H640V300H0z"/><g clip-path="url(#${id}c)"><path fill="var(--sky)" d="M0 0H640V300H0z"/><g transform="translate(-180 -200)">${LAND}</g></g><path d="M320 296L${tip}" stroke="#161b1a" stroke-width="6" stroke-linecap="round"/><circle cx="320" cy="296" r="11" fill="#161b1a"/></svg>`;
}
// A list of articles: the first one large with its picture, the rest as rows. items: [{ slug, href, title, description }]
const guideList = (items, cls = '', attrs = '') => `<div class="guides ${cls}"${attrs}>${items.map((g, i) => `<a class="guide" href="${g.href}"${i ? '' : ` data-film="${filmFor(g.slug)}"`}>${i ? '' : art(filmFor(g.slug))}<strong>${esc(g.title)}</strong><span>${esc(g.description)}</span></a>`).join('')}</div>`;

// Manual AdSense units. Empty until a unit id from the AdSense account is written here; then the space is held
// before the ad loads. Keep them away from buttons, the first screen and the widget.
const AD_UNITS = { article: '' };
const adSlot = (k) => AD_UNITS[k] ? `<aside class="ad"><ins class="adsbygoogle" style="display:block" data-ad-client="${PUB}" data-ad-slot="${AD_UNITS[k]}" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({})</script></aside>` : '';

const MENU_ICON = '<svg class="line-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16M4 16h16"/></svg>';
const menuBtn = (label, extra = '') => `<button type="button" class="icon-btn menu-btn" aria-expanded="false" aria-controls="site-nav" aria-label="${label}"${extra} onclick="this.setAttribute('aria-expanded',this.getAttribute('aria-expanded')!=='true')">${MENU_ICON}</button>`;
const fontPreload = (lang) => `<link rel="preload" href="/fonts/readex-${lang === 'ar' ? 'arabic' : 'latin'}.woff2" as="font" type="font/woff2" crossorigin />`;

const NAV = {
  en: { name: 'Car Wash Forecast', forecast: 'Forecast', blog: 'Blog', widget: 'Free widget', about: 'About', contact: 'Contact', privacy: 'Privacy', terms: 'Terms', other: 'العربية', nav: 'Site', foot: 'Footer', theme: 'Toggle dark mode' },
  ar: { name: 'توقعات غسيل السيارة', forecast: 'التوقعات', blog: 'المدونة', widget: 'ويدجت مجانية', about: 'عن الموقع', contact: 'تواصل معنا', privacy: 'الخصوصية', terms: 'الشروط', other: 'English', nav: 'القائمة', foot: 'روابط أسفل الصفحة', theme: 'تبديل المظهر' },
};
const THEME_INIT = `<script>try{document.documentElement.dataset.theme=localStorage.getItem('cwf_theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch(e){}</script>`;
const ICONS = `<link rel="icon" href="/icon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/icon-192.png" />
  <link rel="manifest" href="/manifest.json" />`;
// Forecast pages that also exist in Arabic at their own address (built by build_ar_tools.js).
const AR_TOOLS = ['riyadh', 'dubai', 'jeddah', 'cairo', 'istanbul', 'paris', 'berlin', 'london', 'madrid', 'new-york'];
const toolUrl = (lang, city) => (lang !== 'ar' ? (city ? '/' + city : '/') : !city ? '/ar' : AR_TOOLS.includes(city) ? '/ar/' + city : '/' + city + '?lang=ar');

function page({ lang = 'en', title, description, canonical, alt, jsonld, body, current, head = '', ads = true, type = 'website', wide = false, bare = false }) {
  const t = NAV[lang], other = lang === 'ar' ? 'en' : 'ar';
  const cur = (k) => (current === k ? ' aria-current="page"' : '');
  const pre = lang === 'ar' ? '/ar' : '';
  return `<!DOCTYPE html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" data-theme="light">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${SITE}${canonical}" />${alt ? `
  <link rel="alternate" hreflang="${lang}" href="${SITE}${canonical}" />
  <link rel="alternate" hreflang="${other}" href="${SITE}${alt}" />
  <link rel="alternate" hreflang="x-default" href="${SITE}${lang === 'en' ? canonical : alt}" />` : ''}
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <meta property="og:type" content="${type}" />
  <meta property="og:url" content="${SITE}${canonical}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:image" content="${SITE}/og-image.jpg" />
  <meta property="og:locale" content="${lang === 'ar' ? 'ar_SA' : 'en_US'}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <meta name="twitter:image" content="${SITE}/og-image.jpg" />
  <meta name="google-adsense-account" content="${PUB}" />
  <meta name="theme-color" content="#222927" />
  ${ICONS}${head ? '\n  ' + head : ''}
  ${jsonld ? `<script type="application/ld+json">${JSON.stringify(Array.isArray(jsonld) ? { '@context': 'https://schema.org', '@graph': jsonld } : jsonld).replace(/</g, '\\u003c')}</script>` : ''}
  ${THEME_INIT}
  ${fontPreload(lang)}
  <link rel="stylesheet" href="${asset('site.css')}" />${ads ? `
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${PUB}" crossorigin="anonymous"></script>` : ''}
</head>
<body>
  <header class="site-header">
    <div class="wrap">
      <a class="brand" href="${toolUrl(lang)}">${MARK}<span>${t.name}</span></a>
      ${menuBtn(t.nav)}
      <nav class="site-nav" id="site-nav" aria-label="${t.nav}">
        <a href="${toolUrl(lang)}">${t.forecast}</a>
        <a href="${pre}/blog"${cur('blog')}>${t.blog}</a>
        <a href="${pre}/widget"${cur('widget')}>${t.widget}</a>
        ${alt ? `<a href="${alt}" lang="${other}" hreflang="${other}">${t.other}</a>` : ''}
      </nav>
    </div>
  </header>
  <main${bare ? '' : ` class="wrap page${wide ? '' : ' narrow'}"`}>
${body}
  </main>
  <footer class="site-footer">
    <div class="wrap">
      <div>&copy; 2026 CarWashForecast.com</div>
      <nav aria-label="${t.foot}">
        <a href="${pre}/blog">${t.blog}</a><a href="${pre}/widget">${t.widget}</a><a href="/about">${t.about}</a><a href="/contact">${t.contact}</a><a href="/privacy">${t.privacy}</a><a href="/terms">${t.terms}</a>
      </nav>
    </div>
  </footer>
</body>
</html>
`;
}

module.exports = { ROOT, SITE, PUB, EMAIL, esc, asset, stampAssets, MARK, SCENE, ICONS, art, filmFor, guideList, adSlot, menuBtn, fontPreload, toolUrl, AR_TOOLS, page };
