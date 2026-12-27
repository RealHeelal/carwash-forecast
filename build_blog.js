#!/usr/bin/env node
// Builds the blog from content/articles/*.json (one file per article, English + Arabic).
// Output: blog/index.html, blog/<slug>.html, ar/blog/index.html, ar/blog/<slug>.html,
// plus sitemap.xml, the article list in llms.txt and the "latest articles" block on the home and city pages.
// Usage: node build_blog.js   (then node generate_cities.js if index.html changed)
const fs = require('fs');
const path = require('path');
const { esc, picture, guide, guidesSection, urlOf } = require('./guides.js');

const ROOT = __dirname;
const SITE = 'https://www.carwashforecast.com';
const PUB = 'ca-pub-4938853674969460';
const DIR = path.join(ROOT, 'content', 'articles');

const strip = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const words = (h) => strip(h).split(' ').filter(Boolean).length;

const CAT = {
  washing: { en: 'Washing', ar: 'الغسيل' },
  protection: { en: 'Paint & interior care', ar: 'حماية الطلاء والمقصورة' },
  accessories: { en: 'Accessories', ar: 'الإكسسوارات' },
  weather: { en: 'Weather & timing', ar: 'الطقس والتوقيت' },
};
const T = {
  en: {
    blog: 'Car Care Blog', blogSub: 'Practical guides on washing, protecting and equipping your car, written for real weather: heat, dust, humidity and rain.',
    forecast: 'Wash forecast', home: 'Home', read: 'min read', updated: 'Updated', faq: 'Frequently asked questions',
    cta: 'Is today a good day to wash your car?', ctaBtn: 'Check today’s wash score', related: 'Keep reading', other: 'العربية',
    about: 'About', contact: 'Contact', privacy: 'Privacy', terms: 'Terms', by: 'By the Car Wash Forecast team',
    all: 'All articles', latest: 'From the car care blog',
  },
  ar: {
    blog: 'مدونة العناية بالسيارة', blogSub: 'أدلة عملية لغسيل سيارتك وحمايتها وتجهيزها، مكتوبة لطقسنا الحقيقي: الحر والغبار والرطوبة والمطر.',
    forecast: 'توقعات الغسيل', home: 'الرئيسية', read: 'دقائق', updated: 'آخر تحديث', faq: 'أسئلة شائعة',
    cta: 'هل اليوم مناسب لغسيل سيارتك؟', ctaBtn: 'اعرف مؤشر الغسيل اليوم', related: 'مقالات أخرى', other: 'English',
    about: 'عن الموقع', contact: 'تواصل معنا', privacy: 'الخصوصية', terms: 'الشروط', by: 'فريق توقعات غسيل السيارة',
    all: 'كل المقالات', latest: 'من مدونة العناية بالسيارة',
  },
};

const articles = fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => {
  const a = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  for (const k of ['slug', 'date', 'category', 'en', 'ar']) if (!a[k]) throw new Error(`${f}: missing ${k}`);
  if (a.slug + '.json' !== f) throw new Error(`${f}: slug does not match file name`);
  return a;
}).sort((a, b) => (b.date + b.slug).localeCompare(a.date + a.slug));
const slugs = new Set(articles.map((a) => a.slug));

const indexUrl = (lang) => (lang === 'ar' ? '/ar/blog' : '/blog');

// Rewrite links between articles to this language's article URLs; keep tool and city links.
const CITIES = ['riyadh', 'dubai', 'jeddah', 'cairo', 'istanbul', 'paris', 'berlin', 'london', 'madrid', 'new-york', 'chicago', 'toronto', 'boston', 'denver', 'minneapolis', 'detroit', 'montreal', 'ottawa', 'calgary', 'milwaukee', 'cleveland', 'buffalo'];
const toolUrl = (lang, city) => (city ? '/' + city : '/') + (lang === 'ar' ? '?lang=ar' : '');
function fixLinks(html, lang) {
  return html
    .replace(/href="\/(?:ar\/)?(?:blog\/)?([a-z0-9-]+)"/g, (m, s) => (slugs.has(s) ? `href="${urlOf(lang, s)}"` : CITIES.includes(s) ? `href="${toolUrl(lang, s)}"` : m))
    .replace(/href="\/"/g, `href="${toolUrl(lang)}"`);
}
const fullTitle = (title, lang) => (title.length > 45 ? title : `${title} | ${lang === 'ar' ? 'توقعات غسيل السيارة' : 'Car Wash Forecast'}`);

const BRAND = `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="15" fill="#0f55d6"/><path d="M9 43c0-6 2-9 8-10l6-1c4-7 8-10 16-10 9 0 12 4 15 11 3 2 4 5 4 10z" fill="#fff"/><path d="M28 31c2-4 5-5 9-5v6h-9zM41 26c4 0 6 2 8 6h-8z" fill="#0f55d6"/><circle cx="20" cy="44" r="6.5" fill="#0a1f3c"/><circle cx="46" cy="44" r="6.5" fill="#0a1f3c"/><circle cx="20" cy="44" r="2.5" fill="#fff"/><circle cx="46" cy="44" r="2.5" fill="#fff"/><path d="M17 8c4 5 6 7 6 10a6 6 0 0 1-12 0c0-3 2-5 6-10z" fill="#ffd23c"/></svg>`;
const FONTS = 'https://fonts.googleapis.com/css2?family=Alexandria:wght@500..800&family=Readex+Pro:wght@400..700&display=swap';

function page({ lang, title, description, canonical, alt, jsonld, top, hasArt, body, current, md, published, modified }) {
  const t = T[lang];
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const other = lang === 'ar' ? 'en' : 'ar';
  const hreflang = alt ? `
  <link rel="alternate" hreflang="${lang}" href="${SITE}${canonical}" />
  <link rel="alternate" hreflang="${other}" href="${SITE}${alt}" />
  <link rel="alternate" hreflang="x-default" href="${SITE}${lang === 'en' ? canonical : alt}" />` : '';
  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${SITE}${canonical}" />${hreflang}
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <meta property="og:type" content="${jsonld && jsonld.some((j) => j['@type'] === 'BlogPosting') ? 'article' : 'website'}" />
  <meta property="og:url" content="${SITE}${canonical}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:image" content="${SITE}/og-image.jpg" />
  <meta property="og:locale" content="${lang === 'ar' ? 'ar_SA' : 'en_US'}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <meta name="twitter:image" content="${SITE}/og-image.jpg" />${published ? `
  <meta property="article:published_time" content="${published}" />
  <meta property="article:modified_time" content="${modified || published}" />` : ''}${md ? `
  <link rel="alternate" type="text/markdown" href="${SITE}${md}" />` : ''}
  <meta name="google-adsense-account" content="${PUB}" />
  <meta name="theme-color" content="#56bdf6" />
  <link rel="icon" href="/icon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/icon-192.png">
  ${jsonld ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': jsonld }).replace(/</g, '\\u003c')}</script>` : ''}
  <script>try{var _t=localStorage.getItem('cwf_theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.setAttribute('data-theme',_t)}catch(e){}</script>
  <link rel="stylesheet" href="/site.css?v=20">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="${FONTS}" rel="stylesheet" media="print" onload="this.media='all'">
  <noscript><link href="${FONTS}" rel="stylesheet"></noscript>
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${PUB}" crossorigin="anonymous"></script>
</head>
<body>
  <div class="page-top">
  <header class="site-header">
    <div class="wrap">
      <a class="brand" href="/">${BRAND}<span>${lang === 'ar' ? 'توقعات غسيل السيارة' : 'Car Wash Forecast'}</span></a>
      <nav class="site-nav" aria-label="${lang === 'ar' ? 'القائمة' : 'Site'}">
        <a href="${toolUrl(lang)}">${t.forecast}</a>
        <a href="${indexUrl(lang)}"${current === 'blog' ? ' aria-current="page"' : ''}>${lang === 'ar' ? 'المدونة' : 'Blog'}</a>
        ${alt ? `<a href="${alt}" lang="${other}" hreflang="${other}">${t.other}</a>` : ''}
      </nav>
    </div>
  </header>
  <div class="wrap page-title${hasArt ? ' has-art' : ''}">
${top}
  </div>
  </div>
  <main>
${body}
  </main>
  <footer class="site-footer">
    <div class="wrap">
      <div>&copy; 2026 CarWashForecast.com</div>
      <nav aria-label="Footer">
        <a href="${indexUrl(lang)}">${lang === 'ar' ? 'المدونة' : 'Blog'}</a>
        <a href="/about">${t.about}</a><a href="/contact">${t.contact}</a><a href="/privacy">${t.privacy}</a><a href="/terms">${t.terms}</a>
      </nav>
    </div>
  </footer>
</body>
</html>
`;
}

const ORG = { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'Car Wash Forecast', alternateName: 'توقعات غسيل السيارة', url: `${SITE}/`, logo: `${SITE}/og-image.jpg`, email: 'patriot.sa4@gmail.com', publishingPrinciples: `${SITE}/about#editorial` };

function related(a) {
  const same = articles.filter((b) => b.slug !== a.slug && b.category === a.category);
  const rest = articles.filter((b) => b.slug !== a.slug && b.category !== a.category);
  return [...same, ...rest].slice(0, 3);
}

function articlePage(a, lang) {
  const L = a[lang], t = T[lang], other = lang === 'ar' ? 'en' : 'ar';
  const canonical = urlOf(lang, a.slug), alt = urlOf(other, a.slug);
  const mins = Math.max(3, Math.round(words(L.body_html) / (lang === 'ar' ? 180 : 220)));
  const updated = a.updated || a.date;
  const fmt = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const faq = (a.faq || []).map((f) => ({ q: lang === 'ar' ? f.q_ar : f.q_en, a: lang === 'ar' ? f.a_ar : f.a_en })).filter((f) => f.q && f.a);
  const jsonld = [
    ORG,
    {
      '@type': 'BlogPosting', '@id': `${SITE}${canonical}#post`, url: `${SITE}${canonical}`, isPartOf: { '@id': `${SITE}${indexUrl(lang)}#blog` }, headline: L.title, description: L.description, inLanguage: lang,
      datePublished: a.date, dateModified: updated, author: { '@id': `${SITE}/#org`, url: `${SITE}/about#editorial` }, publisher: { '@id': `${SITE}/#org` },
      mainEntityOfPage: `${SITE}${canonical}`, image: `${SITE}/og-image.jpg`, articleSection: CAT[a.category]?.[lang], keywords: (L.tags || a.tags || []).join(', '),
      wordCount: words(L.body_html),
    },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: t.home, item: `${SITE}${toolUrl(lang)}` },
      { '@type': 'ListItem', position: 2, name: t.blog, item: `${SITE}${indexUrl(lang)}` },
      { '@type': 'ListItem', position: 3, name: L.title, item: `${SITE}${canonical}` },
    ] },
  ];
  if (faq.length) jsonld.push({ '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
  const top = `    <div>
      <nav class="crumbs" aria-label="${lang === 'ar' ? 'مسار التنقل' : 'Breadcrumb'}"><a href="${toolUrl(lang)}">${t.home}</a> / <a href="${indexUrl(lang)}">${t.blog}</a></nav>
      <h1>${esc(L.title)}</h1>
      <div class="meta"><span>${CAT[a.category]?.[lang] || ''}</span><a href="/about#${lang === 'ar' ? 'editorial-ar' : 'editorial'}">${t.by}</a><time datetime="${updated}">${updated !== a.date ? t.updated + ' ' : ''}${fmt(updated)}</time><span>${lang === 'ar' ? `قراءة في ${mins} ${t.read}` : `${mins} ${t.read}`}</span></div>
    </div>
    ${picture(a)}`;
  const body = `    <div class="wrap"><article class="prose">
${fixLinks(L.body_html, lang)}
    </article></div>
    <aside class="cta"><div class="wrap"><strong>${t.cta}</strong><a class="btn" href="${toolUrl(lang)}">${t.ctaBtn}</a></div></aside>
${faq.length ? `    <section class="section"><div class="wrap split"><h2>${t.faq}</h2><div class="qa">
${faq.map((f, i) => `      <details${i ? '' : ' open'}><summary>${esc(f.q)}</summary><p class="answer">${esc(f.a)}</p></details>`).join('\n')}
    </div></div></section>` : ''}
    <section class="section band-soft"><div class="wrap"><div class="section-head"><h2>${t.related}</h2></div><div class="cards">${related(a).map((b) => guide(b, lang, 'h3')).join('')}</div></div></section>`;
  return page({ lang, title: fullTitle(L.title, lang), description: L.description, canonical, alt, jsonld, top, hasArt: true, body, current: 'blog', md: canonical + '.md', published: a.date, modified: updated });
}


// Markdown copy of each article for AI agents (served at <article url>.md)
function decode(s) { return s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"); }
function htmlToMd(html) {
  let s = html;
  s = s.replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (m, h, t) => `[${t}](${h.startsWith('/') ? SITE + h : h})`);
  s = s.replace(/<strong>([\s\S]*?)<\/strong>/g, '**$1**').replace(/<em>([\s\S]*?)<\/em>/g, '*$1*');
  s = s.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/g, '\n## $1\n').replace(/<h3[^>]*>([\s\S]*?)<\/h3>/g, '\n### $1\n');
  s = s.replace(/<ol>([\s\S]*?)<\/ol>/g, (m, inner) => { let n = 0; return '\n' + inner.replace(/<li>([\s\S]*?)<\/li>/g, (x, t) => `${++n}. ${t.trim()}\n`) + '\n'; });
  s = s.replace(/<ul>([\s\S]*?)<\/ul>/g, (m, inner) => '\n' + inner.replace(/<li>([\s\S]*?)<\/li>/g, (x, t) => `- ${t.trim()}\n`) + '\n');
  s = s.replace(/<p>([\s\S]*?)<\/p>/g, '\n$1\n').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '');
  return decode(s).replace(/\n{3,}/g, '\n\n').trim();
}
function articleMd(a, lang) {
  const L = a[lang], canonical = urlOf(lang, a.slug), updated = a.updated || a.date;
  const faq = (a.faq || []).map((f) => ({ q: lang === 'ar' ? f.q_ar : f.q_en, a: lang === 'ar' ? f.a_ar : f.a_en })).filter((f) => f.q && f.a);
  return `# ${L.title}\n\n> ${L.description}\n\n${lang === 'ar' ? 'نُشر' : 'Published'}: ${a.date} · ${lang === 'ar' ? 'آخر تحديث' : 'Updated'}: ${updated} · ${lang === 'ar' ? 'المصدر' : 'Source'}: ${SITE}${canonical}\n\n${htmlToMd(fixLinks(L.body_html, lang))}\n${faq.length ? `\n## ${T[lang].faq}\n\n${faq.map((f) => `### ${f.q}\n\n${f.a}\n`).join('\n')}` : ''}`;
}

function indexPage(lang) {
  const t = T[lang], other = lang === 'ar' ? 'en' : 'ar';
  const order = ['weather', 'washing', 'protection', 'accessories'];
  const groups = order.map((c) => [c, articles.filter((a) => a.category === c)]).filter(([, l]) => l.length);
  const top = `    <div><h1>${t.blog}</h1><p class="intro">${t.blogSub}</p></div>`;
  const body = `    <div class="section"><div class="wrap">
${groups.map(([c, list]) => `      <section class="cat"><h2>${CAT[c][lang]}</h2><div class="cards">${list.map((a) => guide(a, lang, 'h3')).join('')}</div></section>`).join('\n')}
    </div></div>`;
  const jsonld = [ORG, { '@type': 'Blog', '@id': `${SITE}${indexUrl(lang)}#blog`, name: t.blog, url: `${SITE}${indexUrl(lang)}`, inLanguage: lang, publisher: { '@id': `${SITE}/#org` },
    blogPost: articles.map((a) => ({ '@type': 'BlogPosting', headline: a[lang].title, url: `${SITE}${urlOf(lang, a.slug)}`, datePublished: a.date })) }];
  return page({ lang, title: `${t.blog} | ${lang === 'ar' ? 'توقعات غسيل السيارة' : 'Car Wash Forecast'}`, description: t.blogSub, canonical: indexUrl(lang), alt: indexUrl(other), jsonld, top, body, current: 'blog' });
}

// --- write pages
fs.mkdirSync(path.join(ROOT, 'blog'), { recursive: true });
fs.mkdirSync(path.join(ROOT, 'ar', 'blog'), { recursive: true });
for (const d of [path.join(ROOT, 'blog'), path.join(ROOT, 'ar', 'blog')]) for (const f of fs.readdirSync(d)) if (f.endsWith('.html')) fs.unlinkSync(path.join(d, f));
for (const a of articles) {
  fs.writeFileSync(path.join(ROOT, 'blog', a.slug + '.html'), articlePage(a, 'en'));
  fs.writeFileSync(path.join(ROOT, 'ar', 'blog', a.slug + '.html'), articlePage(a, 'ar'));
  fs.writeFileSync(path.join(ROOT, 'blog', a.slug + '.md'), articleMd(a, 'en'));
  fs.writeFileSync(path.join(ROOT, 'ar', 'blog', a.slug + '.md'), articleMd(a, 'ar'));
}
fs.writeFileSync(path.join(ROOT, 'blog', 'index.html'), indexPage('en'));
fs.writeFileSync(path.join(ROOT, 'ar', 'blog', 'index.html'), indexPage('ar'));

// --- sitemap
const today = articles.reduce((m, a) => ((a.updated || a.date) > m ? a.updated || a.date : m), '2026-12-19');
const cities = CITIES;
const u = (loc, lastmod, freq, pri, alt) => `  <url><loc>${SITE}${loc}</loc><lastmod>${lastmod}</lastmod><changefreq>${freq}</changefreq><priority>${pri}</priority>${alt ? alt.map(([l, h]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${h}"/>`).join('') : ''}</url>`;
const sm = [
  u('/', today, 'daily', '1.0'),
  ...cities.map((c) => u('/' + c, today, 'daily', '0.9')),
  u('/blog', today, 'daily', '0.8', [['en', '/blog'], ['ar', '/ar/blog'], ['x-default', '/blog']]),
  u('/ar/blog', today, 'daily', '0.8', [['en', '/blog'], ['ar', '/ar/blog'], ['x-default', '/blog']]),
  ...articles.flatMap((a) => {
    const alt = [['en', urlOf('en', a.slug)], ['ar', urlOf('ar', a.slug)], ['x-default', urlOf('en', a.slug)]];
    return [u(urlOf('en', a.slug), a.updated || a.date, 'monthly', '0.7', alt), u(urlOf('ar', a.slug), a.updated || a.date, 'monthly', '0.7', alt)];
  }),
  ...['about', 'contact', 'privacy', 'terms'].map((p) => u('/' + p, '2026-12-19', 'monthly', '0.4')),
];
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${sm.join('\n')}\n</urlset>\n`);

// --- llms.txt article list (between markers)
const llmsPath = path.join(ROOT, 'llms.txt');
let llms = fs.readFileSync(llmsPath, 'utf8');
const block = `<!-- articles:start -->\n## Car care articles\n${articles.map((a) => `- [${a.en.title}](${SITE}${urlOf('en', a.slug)}): ${a.en.description}`).join('\n')}\n\n## مقالات بالعربية\n${articles.map((a) => `- [${a.ar.title}](${SITE}${urlOf('ar', a.slug)}): ${a.ar.description}`).join('\n')}\n\nEditorial policy: ${SITE}/about#editorial\n<!-- articles:end -->`;
llms = llms.includes('<!-- articles:start -->') ? llms.replace(/<!-- articles:start -->[\s\S]*<!-- articles:end -->/, block) : llms.replace('\n## About', `\n${block}\n\n## About`);
fs.writeFileSync(llmsPath, llms);

// --- latest-articles block on the home page (copied to city pages by generate_cities.js)
const idxPath = path.join(ROOT, 'index.html');
let idx = fs.readFileSync(idxPath, 'utf8');
const latest = articles.slice(0, 6);
const homeBlock = guidesSection(latest, T.en.latest, T.ar.latest);
if (idx.includes('<!--blog:start-->')) idx = idx.replace(/<!--blog:start-->[\s\S]*?<!--blog:end-->/, () => homeBlock);
else throw new Error('index.html: blog markers not found');
fs.writeFileSync(idxPath, idx);

console.log(`built ${articles.length} articles x2 languages; sitemap ${sm.length} urls`);
