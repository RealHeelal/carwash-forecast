// Shared page parts for the build scripts: the wash scene, icons, header, footer and versioned asset links.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const SITE = 'https://www.carwashforecast.com';
const PUB = 'ca-pub-4938853674969460';
const EMAIL = 'patriot.sa4@gmail.com';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// /site.css -> /site.css?v=1a2b3c4d, so a new deploy never mixes new pages with old cached files.
const asset = (file) => `/${file}?v=${crypto.createHash('md5').update(fs.readFileSync(path.join(ROOT, file))).digest('hex').slice(0, 8)}`;

// ---- The wash scene: a car, a film of dust over it, and a wash gantry.
// The gantry stands at the day's score: everything behind it is clean, everything ahead is still dusty.
// Colours are attributes (not CSS) so the same drawing works on the page, in the widget and on the share image.
const BODY = 'M52 214 L50 168 Q50 142 72 137 L98 132 L118 72 Q124 54 146 52 L432 48 Q460 48 480 64 L556 122 L684 136 Q728 142 736 172 L744 210 Q746 228 728 228 L60 228 Q52 228 52 214 Z';
const WHEELS = [196, 604];
const wheel = (x) => `<g transform="translate(${x} 222)"><circle r="47" fill="#14202e"/><circle r="31" fill="#dfe7ee"/><circle r="26" fill="#8d9cab"/><g fill="#eef3f7">${[0, 72, 144, 216, 288].map((a) => `<path d="M-5 -4 L-7 -27 H7 L5 -4Z" transform="rotate(${a})"/>`).join('')}</g><circle r="7" fill="#14202e"/></g>`;
const silhouette = `<path d="${BODY}"/><rect x="30" y="128" width="22" height="66" rx="8"/>${WHEELS.map((x) => `<circle cx="${x}" cy="222" r="47"/>`).join('')}`;
function scene(id, { cls = 'scene' } = {}) {
  // A fixed scatter of specks, so every build gives the same file.
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const specks = Array.from({ length: 90 }, () => `<circle cx="${Math.round(40 + rnd() * 705)}" cy="${Math.round(52 + rnd() * 200)}" r="${(1 + rnd() * 2.6).toFixed(1)}"/>`).join('');
  const drops = [[-34, 40, 5], [-46, 92, 7], [-30, 150, 4], [-58, 180, 5], [-40, 226, 6], [36, 70, 4], [46, 128, 5], [38, 196, 4]].map(([x, y, r]) => `<path transform="translate(${x} ${y}) scale(${r / 5})" d="M0 -8 C4 -2 5 1 5 3 A5 5 0 0 1 -5 3 C-5 1 -4 -2 0 -8Z"/>`).join('');
  const bristle = Array.from({ length: 11 }, (_, i) => `<path d="M-17 ${10 + i * 21} q17 10 34 0 v12 q-17 10 -34 0Z" fill="${i % 2 ? '#ffffff' : '#1f8fc4'}"/>`).join('');
  return `<svg class="${cls}" viewBox="0 0 800 290" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
<defs><clipPath id="${id}-car">${silhouette}</clipPath><clipPath id="${id}-dust"><rect class="dust-window" x="40" y="0" width="800" height="290"/></clipPath><linearGradient id="${id}-glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26455f"/><stop offset="1" stop-color="#0f2538"/></linearGradient></defs>
<ellipse cx="396" cy="268" rx="372" ry="9" fill="#0b2340" opacity=".28"/>
<rect x="30" y="128" width="22" height="66" rx="8" fill="#14202e"/>
<path d="M146 46 H420" stroke="#14202e" stroke-width="7" stroke-linecap="round"/><path d="M170 46v8M396 46v8" stroke="#14202e" stroke-width="7"/>
<path d="${BODY}" fill="#ff6a1f"/>
<g clip-path="url(#${id}-car)"><path d="M53 176 H760 V240 H53Z" fill="#e2530b"/><path d="M53 208 H760 V240 H53Z" fill="#14202e"/><path d="M60 146 H560 L690 150 L724 160 H60Z" fill="#ff9a5c"/><circle cx="196" cy="222" r="60" fill="#14202e"/><circle cx="604" cy="222" r="60" fill="#14202e"/></g>
<path d="M120 126 L135 80 Q139 68 154 67 L236 66 V126Z M250 66 L354 64 V126 H250Z M368 64 L430 63 Q450 63 464 74 L524 126 H368Z" fill="url(#${id}-glass)"/>
<path d="M150 126 L176 67 H200 L172 126Z M286 126 L310 65 H328 L304 126Z M410 126 L432 64 Q440 63 446 65 L436 126Z" fill="#8fc8e4" opacity=".35"/>
<path d="M243 66 V204 M361 64 V206 M524 128 L532 176 L520 206" fill="none" stroke="#a83a03" stroke-width="3"/>
<rect x="258" y="152" width="30" height="7" rx="3.5" fill="#14202e"/><rect x="378" y="152" width="30" height="7" rx="3.5" fill="#14202e"/>
<path d="M496 118 q2 -16 18 -16 h10 v20 h-20Z" fill="#14202e"/>
<path d="M698 150 q30 4 36 24 l-34 -2 q-8 -10 -2 -22Z" fill="#fff6d8"/><rect x="52" y="146" width="12" height="34" rx="4" fill="#c21f1f"/>
<path d="M690 204 h52 v14 h-52Z" fill="#8d9cab"/>
${WHEELS.map(wheel).join('')}
<g clip-path="url(#${id}-dust)"><g clip-path="url(#${id}-car)"><rect x="20" y="30" width="760" height="250" fill="#cdb183" opacity=".84"/><path d="M20 190 H780 V280 H20Z" fill="#a98a58" opacity=".55"/><g fill="#8f7344" opacity=".55">${specks}</g></g></g>
<g class="gantry" transform="translate(40 0)"><g fill="#ffffff" stroke="#1f8fc4" stroke-width="1.5">${drops}</g><rect x="-17" y="6" width="34" height="244" fill="#ffffff"/>${bristle}<rect x="-25" y="-4" width="50" height="20" rx="6" fill="#0b2340"/><rect x="-30" y="246" width="60" height="24" rx="6" fill="#0b2340"/><circle cx="-14" cy="270" r="7" fill="#14202e"/><circle cx="14" cy="270" r="7" fill="#14202e"/></g>
</svg>`;
}

// The mark: a dusty square wiped clean from one side.
const MARK = '<svg class="mark" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="9" fill="#d3b98c"/><path d="M9 0H25V40H9A9 9 0 0 1 0 31V9A9 9 0 0 1 9 0Z" fill="#ff6a1f"/><rect x="22" width="6" height="40" fill="#0b2340"/></svg>';

const FONTS = 'https://fonts.googleapis.com/css2?family=Alexandria:wght@600..800&family=Figtree:wght@400..700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap';
const THEME_JS = "try{var _t=localStorage.getItem('cwf_theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.setAttribute('data-theme',_t)}catch(e){}";
// Theme, fonts and stylesheet: the same on every page.
const headAssets = () => `<link rel="icon" href="/icon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/icon-192.png" />
  <meta name="theme-color" content="#8fd3ee" />
  <script>${THEME_JS}</script>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="${asset('site.css')}" />
  <link href="${FONTS}" rel="stylesheet" media="print" onload="this.media='all'" />
  <noscript><link href="${FONTS}" rel="stylesheet" /></noscript>`;

const NAV = {
  en: { name: 'Car Wash Forecast', forecast: 'Forecast', blog: 'Blog', widget: 'Free widget', about: 'About', contact: 'Contact', privacy: 'Privacy', terms: 'Terms', nav: 'Site', foot: 'Footer' },
  ar: { name: 'توقعات غسيل السيارة', forecast: 'التوقعات', blog: 'المدونة', widget: 'ويدجت مجانية', about: 'عن الموقع', contact: 'تواصل معنا', privacy: 'الخصوصية', terms: 'الشروط', nav: 'القائمة', foot: 'روابط الموقع' },
};
const homeUrl = (lang) => (lang === 'ar' ? '/?lang=ar' : '/');
const blogUrl = (lang) => (lang === 'ar' ? '/ar/blog' : '/blog');
const widgetUrl = (lang) => (lang === 'ar' ? '/ar/widget' : '/widget');

// Header and footer of every page except the home and city pages (those carry the tool's own controls).
// `alt` is the same page in the other language.
function header(lang, { current, alt } = {}) {
  const n = NAV[lang], other = lang === 'ar' ? 'en' : 'ar';
  const link = (href, key) => `<a href="${href}"${current === key ? ' aria-current="page"' : ''}>${n[key]}</a>`;
  return `<header class="site-header">
    <div class="wrap">
      <a class="brand" href="${homeUrl(lang)}">${MARK}<span>${n.name}</span></a>
      <nav class="site-nav" aria-label="${n.nav}">${link(homeUrl(lang), 'forecast')}${link(blogUrl(lang), 'blog')}${link(widgetUrl(lang), 'widget')}</nav>
      ${alt ? `<div class="controls"><a class="lang-link" href="${alt}" lang="${other}" hreflang="${other}">${other === 'ar' ? 'العربية' : 'English'}</a></div>` : ''}
    </div>
  </header>`;
}
function footer(lang) {
  const n = NAV[lang];
  return `<footer class="site-footer">
    <div class="wrap">
      <div>&copy; 2026 CarWashForecast.com</div>
      <nav aria-label="${n.foot}"><a href="${blogUrl(lang)}">${n.blog}</a><a href="${widgetUrl(lang)}">${n.widget}</a><a href="/about">${n.about}</a><a href="/contact">${n.contact}</a><a href="/privacy">${n.privacy}</a><a href="/terms">${n.terms}</a></nav>
    </div>
  </footer>`;
}

module.exports = { MARK, NAV, headAssets, header, footer, homeUrl, blogUrl, widgetUrl, THEME_JS, FONTS, ROOT, SITE, PUB, EMAIL, esc, asset, scene };
