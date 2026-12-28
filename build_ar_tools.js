// Arabic copies of the forecast pages, at their own addresses (/ar and /ar/<city>), so Google
// can index them, with hreflang between each English page and its Arabic copy.
// Runs after generate_cities.js. The other languages stay a switch on the English page.
const fs = require('fs');
const path = require('path');
const { ROOT, SITE, AR_TOOLS, fontPreload } = require('./layout.js');
const CITY_DATA = require('./cities.js');
const GUIDES = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'city-guides.json'), 'utf8'));

// translations.js is written for the browser; read its tables without a page.
const src = fs.readFileSync(path.join(ROOT, 'translations.js'), 'utf8');
const box = {};
new Function('box', 'document', 'navigator', 'location', src + ';box.i18n=i18n;box.CN=CITY_NAMES;')(box, { title: '' }, { language: 'en' }, { search: '' });
const AR = box.i18n.ar;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plain = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

// Replace what is inside every element that carries data-i18n="key", the way applyTranslations does.
function translateBody(html, cityAr) {
  const open = /<([a-z][a-z0-9]*)\b[^>]*\sdata-i18n="([a-z0-9_]+)"[^>]*>/g;
  let out = '', last = 0, m;
  while ((m = open.exec(html))) {
    const [tag, name, key] = m, start = m.index + tag.length;
    // find the matching close tag, counting nested tags of the same name
    const re = new RegExp(`<(/?)${name}\\b[^>]*>`, 'g'); re.lastIndex = start;
    let depth = 1, end = -1, t;
    while ((t = re.exec(html))) { if (t[1]) { if (--depth === 0) { end = t.index; break; } } else if (!/\/>$/.test(t[0])) depth++; }
    if (end < 0) throw new Error(`no close for ${key}`);
    let text = AR[key];
    if (!text) continue;
    text = text.replace(/\{city\}/g, cityAr || '...');
    out += html.slice(last, start) + text;
    last = end; open.lastIndex = end;
  }
  out += html.slice(last);
  return out
    .replace(/(<[^>]*\sdata-i18n-placeholder="([a-z_]+)"[^>]*>)/g, (tag, _t, k) => (AR[k] ? tag.replace(/placeholder="[^"]*"/, `placeholder="${esc(AR[k])}"`) : tag))
    .replace(/(<[^>]*\sdata-i18n-title="([a-z_]+)"[^>]*>)/g, (tag, _t, k) => (AR[k] ? tag.replace(/\stitle="[^"]*"/, ` title="${esc(AR[k])}"`).replace(/aria-label="[^"]*"/, `aria-label="${esc(AR[k])}"`) : tag))
    .replace(/<a\b([^>]*?)\shref="([^"]*)"([^>]*?)\sdata-ar="([^"]*)"/g, (all, a, en, b, ar) => `<a${a} href="${ar}" data-en="${en}"${b} data-ar="${ar}"`)
    .replace(/<a href="\/([a-z-]+)" data-city="([^"]+)">[^<]*<\/a>/g, (all, slug, city) => `<a href="${AR_TOOLS.includes(slug) ? '/ar/' + slug : '/' + slug + '?lang=ar'}" data-city="${city}">${(box.CN[city] && box.CN[city].ar) || city}</a>`)
    .replace(/<a class="brand" href="\/">/, '<a class="brand" href="/ar">');
}

const alternates = (slug) => {
  const en = SITE + (slug ? '/' + slug : '/'), ar = SITE + '/ar' + (slug ? '/' + slug : '');
  return `<link rel="alternate" hreflang="en" href="${en}" />\n  <link rel="alternate" hreflang="ar" href="${ar}" />\n  <link rel="alternate" hreflang="x-default" href="${en}" />`;
};
const stripAlt = (h) => h.replace(/\n?\s*<link rel="alternate" hreflang="[^"]*" href="[^"]*" \/>/g, '');

function arabicPage(enHtml, slug) {
  const cityAr = slug ? CITY_DATA[slug].names.ar : '';
  const url = SITE + '/ar' + (slug ? '/' + slug : '');
  const title = slug ? `توقعات غسيل السيارة في ${cityAr}: أفضل وقت لغسل سيارتك` : 'هل أغسل سيارتي اليوم؟ مؤشر غسيل مجاني حسب الطقس';
  const desc = slug
    ? `هل اليوم مناسب لغسل سيارتك في ${cityAr}؟ شوف مؤشر الغسيل من 0 إلى 100 حسب المطر والغبار والرياح، مع أفضل يوم للغسيل هذا الأسبوع. مجاني.`
    : 'اعرف في ثوانٍ هل اليوم مناسب لغسل سيارتك: مؤشر من 0 إلى 100 لموقعك حسب المطر والغبار والرياح والبرودة، مع أفضل يوم للغسيل هذا الأسبوع. مجاني.';
  const keys = slug ? `توقعات غسيل السيارة ${cityAr}, هل أغسل سيارتي اليوم ${cityAr}, أفضل وقت لغسل السيارة ${cityAr}, طقس غسيل السيارة ${cityAr}` : 'هل أغسل سيارتي اليوم, توقعات غسيل السيارة, أفضل يوم لغسل السيارة, طقس غسيل السيارة, مؤشر غسيل السيارة';
  const guide = slug && GUIDES[slug] && GUIDES[slug].ar;
  const faq = guide ? guide.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) : [1, 2, 3, 4, 5].filter((i) => AR[`article_${i}_title`] && enHtml.includes(`data-i18n="article_${i}_title"`))
    .map((i) => ({ '@type': 'Question', name: plain(AR[`article_${i}_title`]), acceptedAnswer: { '@type': 'Answer', text: plain(AR[`article_${i}_body`]) } }));
  const app = { '@context': 'https://schema.org', '@type': 'WebApplication', name: 'توقعات غسيل السيارة', alternateName: 'Car Wash Forecast', url, inLanguage: 'ar', applicationCategory: 'UtilityApplication', operatingSystem: 'All', description: desc, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } };
  const graph = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'Car Wash Forecast', alternateName: 'توقعات غسيل السيارة', url: `${SITE}/` },
    { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'Car Wash Forecast', url: `${SITE}/`, logo: `${SITE}/og-image.jpg` },
    ...(faq.length ? [{ '@type': 'FAQPage', inLanguage: 'ar', mainEntity: faq }] : []),
  ] };
  const ld = `<script type="application/ld+json">${JSON.stringify(app)}</script>\n  <script type="application/ld+json">${JSON.stringify(graph)}</script>`;

  let h = stripAlt(enHtml);
  const head = h.slice(0, h.indexOf('</head>'));
  let body = h.slice(head.length);
  let hd = head
    .replace(/<html lang="en" dir="ltr"/, '<html lang="ar" dir="rtl"')
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(desc)}" />`)
    .replace(/<meta name="keywords" content="[^"]*" \/>/, `<meta name="keywords" content="${esc(keys)}" />`)
    .replace(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />\n  ${alternates(slug)}`)
    .replace(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />\n  <meta property="og:locale" content="ar_AR" />`)
    .replace(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(title)}" />`)
    .replace(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(desc)}" />`)
    .replace(/<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${esc(title)}" />`)
    .replace(/<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${esc(desc)}" />`)
    .replace(/<meta name="apple-mobile-web-app-title" content="[^"]*" \/>/, '<meta name="apple-mobile-web-app-title" content="توقعات غسيل السيارة" />')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, () => ld)
    .replace(/var PAGE_LANG=(null|'[a-z]+')/, "var PAGE_LANG='ar'")
    .replace(/<link rel="preload"[^>]*as="font"[^>]*>/, fontPreload('ar'));
  body = translateBody(body, cityAr).replace(/window\.CWF_PAGE = (\{[^;]*\});/, (all, j) => `window.CWF_PAGE = ${JSON.stringify({ ...JSON.parse(j), lang: 'ar' })};`);
  for (const [re, what] of [[/<html lang="ar"/, 'html lang'], [/hreflang="ar"/, 'hreflang'], [/PAGE_LANG='ar'/, 'PAGE_LANG']]) if (!re.test(hd)) throw new Error(`${slug || 'home'}: ${what} not set`);
  return hd + body;
}

const pages = [['', 'index.html'], ...AR_TOOLS.map((s) => [s, s + '.html'])];
fs.mkdirSync(path.join(ROOT, 'ar'), { recursive: true });
// English pages: drop any old alternates (city pages copy the home page), then add them where an Arabic copy exists.
const allTools = ['index.html', ...Object.keys(CITY_DATA).map((s) => s + '.html')];
for (const f of allTools) {
  const p = path.join(ROOT, f);
  let h = stripAlt(fs.readFileSync(p, 'utf8'));
  const slug = f === 'index.html' ? '' : f.replace('.html', '');
  if (f === 'index.html' || AR_TOOLS.includes(slug)) h = h.replace(/(<link rel="canonical" href="[^"]*" \/>)/, `$1\n  ${alternates(slug)}`);
  fs.writeFileSync(p, h);
}
for (const [slug, f] of pages) {
  const en = fs.readFileSync(path.join(ROOT, f), 'utf8');
  fs.writeFileSync(path.join(ROOT, 'ar', slug ? slug + '.html' : 'index.html'), arabicPage(en, slug));
}
console.log(`built ${pages.length} Arabic forecast pages`);
