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
const stampAssets = (html) => html.replace(/\/(site\.css|score\.js|sky\.js|translations\.js|app\.js|widget\.js|cities\.js)(\?v=\w+)?(?=")/g, (m, f) => asset(f));

const MARK = `<svg class="brand-mark" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="9" fill="#0B1B2B"/><path d="M6 27v-4.5c0-1.6 1-2.7 2.5-3l4.5-.8c2.7-3.6 5.5-5.2 10-5.2 4 0 6.3 1.7 8.6 5l1.9.6c1.5.5 2.5 1.6 2.5 3.200V27z" fill="#fff"/><circle cx="13.5" cy="27.5" r="3.7" fill="#FFC83A" stroke="#0B1B2B" stroke-width="2"/><circle cx="28" cy="27.5" r="3.7" fill="#FFC83A" stroke="#0B1B2B" stroke-width="2"/><circle cx="12" cy="10" r="2.6" fill="#9AD3F2"/><circle cx="18.5" cy="7.5" r="1.7" fill="#9AD3F2"/></svg>`;

// The car. It is always drawn clean; CSS shows the layer that matches the weather (data-car on an ancestor).
const CAR = `<svg class="car" viewBox="0 0 720 250" aria-hidden="true">
<defs><clipPath id="car-clip"><path d="M44 180Q34 178 35 164L36 132Q37 114 56 110L122 98Q184 50 240 40Q306 30 376 36Q432 42 502 96L612 108Q672 116 682 148L686 168Q686 182 674 182L601 182A56 56 0 0 0 489 182L221 182A56 56 0 0 0 109 182Z"/></clipPath></defs>
<ellipse cx="360" cy="230" rx="322" ry="9" fill="#0B1B2B" opacity=".22"/>
<path d="M44 180Q34 178 35 164L36 132Q37 114 56 110L122 98Q184 50 240 40Q306 30 376 36Q432 42 502 96L612 108Q672 116 682 148L686 168Q686 182 674 182L601 182A56 56 0 0 0 489 182L221 182A56 56 0 0 0 109 182Z" fill="#fff"/>
<g clip-path="url(#car-clip)">
<path d="M30 150H690V190H30z" fill="#DCE7EE"/>
<g class="car-dust"><path d="M30 28H690V190H30z" fill="#D9A866" opacity=".55"/><path d="M30 190V140Q90 118 150 138T290 134T430 140T560 130T690 142V190z" fill="#B9803F" opacity=".7"/><g fill="#8A5B26" opacity=".6"><circle cx="84" cy="128" r="3"/><circle cx="260" cy="118" r="2.5"/><circle cx="340" cy="126" r="3"/><circle cx="420" cy="116" r="2"/><circle cx="560" cy="122" r="3"/><circle cx="628" cy="128" r="2.5"/><circle cx="200" cy="124" r="2"/></g></g>
<g class="car-mud"><path d="M30 190V152Q60 132 86 150T150 122Q190 112 214 146T300 156T380 150T470 154Q486 116 536 116T612 148T690 146V190z" fill="#7A5432"/><g fill="#7A5432"><circle cx="232" cy="124" r="6"/><circle cx="252" cy="138" r="4"/><circle cx="96" cy="126" r="5"/><circle cx="468" cy="126" r="6"/><circle cx="452" cy="140" r="4"/><circle cx="620" cy="130" r="5"/><circle cx="330" cy="138" r="4"/></g></g>
<path class="car-shine" d="M60 122L500 108L640 122" fill="none" stroke="#9AD3F2" stroke-width="6" stroke-linecap="round" opacity=".9"/>
</g>
<path d="M152 98Q198 60 246 52L302 48V98zM318 47L370 48Q414 54 466 98H318z" fill="#16344D"/>
<path d="M210 98L252 53L274 50L230 98zM372 98L400 53L416 60L396 98z" fill="#fff" opacity=".22"/>
<path d="M310 100V178M476 104Q488 128 482 150" fill="none" stroke="#0B1B2B" stroke-width="3" opacity=".55"/>
<path d="M262 118h26M426 118h26" stroke="#0B1B2B" stroke-width="5" stroke-linecap="round"/>
<path d="M636 122Q668 126 676 142L650 142Q638 138 636 122z" fill="#FFE08A" stroke="#0B1B2B" stroke-width="4" stroke-linejoin="round"/>
<path d="M37 130H58Q64 130 64 138V144H36z" fill="#F4655C" stroke="#0B1B2B" stroke-width="4" stroke-linejoin="round"/>
<path d="M44 180Q34 178 35 164L36 132Q37 114 56 110L122 98Q184 50 240 40Q306 30 376 36Q432 42 502 96L612 108Q672 116 682 148L686 168Q686 182 674 182L601 182A56 56 0 0 0 489 182L221 182A56 56 0 0 0 109 182Z" fill="none" stroke="#0B1B2B" stroke-width="7" stroke-linejoin="round"/>
<g class="car-snow" fill="#fff" stroke="#0B1B2B" stroke-width="5" stroke-linejoin="round"><path d="M222 46Q222 20 262 18Q330 6 380 16Q412 20 412 46Q396 56 384 46Q368 58 350 46Q326 58 304 48Q280 58 262 48Q240 60 222 46z"/><path d="M506 98Q512 82 548 88Q606 88 628 104Q634 116 620 116Q604 122 590 113Q568 120 552 110Q528 114 506 98z"/><path d="M50 112Q58 92 96 94Q122 88 130 98Q120 110 104 108Q86 118 72 112Q58 120 50 112z"/></g>
<g class="car-wheels"><g><circle cx="165" cy="184" r="43" fill="#0B1B2B"/><circle cx="165" cy="184" r="25" fill="#E6ECEF"/><path d="M165 161V207M142 184H188M149 168L181 200M181 168L149 200" stroke="#0B1B2B" stroke-width="4"/><circle cx="165" cy="184" r="7" fill="#0B1B2B"/></g><g><circle cx="545" cy="184" r="43" fill="#0B1B2B"/><circle cx="545" cy="184" r="25" fill="#E6ECEF"/><path d="M545 161V207M522 184H568M529 168L561 200M561 168L529 200" stroke="#0B1B2B" stroke-width="4"/><circle cx="545" cy="184" r="7" fill="#0B1B2B"/></g></g>
<g class="car-foam" fill="#fff" stroke="#0B1B2B" stroke-width="4"><circle cx="70" cy="222" r="17"/><circle cx="98" cy="228" r="12"/><circle cx="44" cy="230" r="11"/><circle cx="330" cy="226" r="14"/><circle cx="356" cy="231" r="9"/><circle cx="640" cy="224" r="15"/><circle cx="664" cy="231" r="9"/><circle cx="30" cy="84" r="9"/><circle cx="58" cy="58" r="13"/><circle cx="88" cy="30" r="7"/></g>
<g class="car-spark" fill="#fff" stroke="#0B1B2B" stroke-width="4" stroke-linejoin="round"><path d="M566 34q4 18 22 22q-18 4-22 22q-4-18-22-22q18-4 22-22z"/><path d="M626 62q3 10 13 13q-10 3-13 13q-3-10-13-13q10-3 13-13z"/></g>
</svg>`;

const NAV = {
  en: { name: 'Car Wash Forecast', forecast: 'Forecast', blog: 'Blog', widget: 'Free widget', about: 'About', contact: 'Contact', privacy: 'Privacy', terms: 'Terms', other: 'العربية', nav: 'Site', foot: 'Footer', theme: 'Toggle dark mode' },
  ar: { name: 'توقعات غسيل السيارة', forecast: 'التوقعات', blog: 'المدونة', widget: 'ويدجت مجانية', about: 'عن الموقع', contact: 'تواصل معنا', privacy: 'الخصوصية', terms: 'الشروط', other: 'English', nav: 'القائمة', foot: 'روابط أسفل الصفحة', theme: 'تبديل المظهر' },
};
const THEME_INIT = `<script>try{document.documentElement.dataset.theme=localStorage.getItem('cwf_theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch(e){}</script>`;
const ICONS = `<link rel="icon" href="/icon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/icon-192.png" />
  <link rel="manifest" href="/manifest.json" />`;
const toolUrl = (lang, city) => (city ? '/' + city : '/') + (lang === 'ar' ? '?lang=ar' : '');

function page({ lang = 'en', title, description, canonical, alt, jsonld, body, current, head = '', ads = true, type = 'website', wide = false }) {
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
  <meta name="theme-color" content="#0B1B2B" />
  ${ICONS}${head ? '\n  ' + head : ''}
  ${jsonld ? `<script type="application/ld+json">${JSON.stringify(Array.isArray(jsonld) ? { '@context': 'https://schema.org', '@graph': jsonld } : jsonld).replace(/</g, '\\u003c')}</script>` : ''}
  ${THEME_INIT}
  <link rel="stylesheet" href="${asset('site.css')}" />${ads ? `
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${PUB}" crossorigin="anonymous"></script>` : ''}
</head>
<body>
  <header class="site-header">
    <div class="wrap">
      <a class="brand" href="${toolUrl(lang)}">${MARK}<span>${t.name}</span></a>
      <nav class="site-nav" aria-label="${t.nav}">
        <a href="${toolUrl(lang)}">${t.forecast}</a>
        <a href="${pre}/blog"${cur('blog')}>${t.blog}</a>
        <a href="${pre}/widget"${cur('widget')}>${t.widget}</a>
        ${alt ? `<a href="${alt}" lang="${other}" hreflang="${other}">${t.other}</a>` : ''}
      </nav>
    </div>
  </header>
  <main class="wrap page${wide ? '' : ' narrow'}">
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

module.exports = { ROOT, SITE, PUB, EMAIL, esc, asset, stampAssets, MARK, CAR, ICONS, toolUrl, page };
