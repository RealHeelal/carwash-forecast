#!/usr/bin/env node
// Builds the blog from content/articles/*.json (one file per article, English + Arabic).
// Output: blog/index.html, blog/<slug>.html, ar/blog/index.html, ar/blog/<slug>.html,
// plus sitemap.xml, the article list in llms.txt and the "latest articles" block on the home and city pages.
// Usage: node build_blog.js   (then node generate_cities.js if index.html changed)
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const SITE = 'https://www.carwashforecast.com';
const PUB = 'ca-pub-4938853674969460';
const DIR = path.join(ROOT, 'content', 'articles');

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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

const urlOf = (lang, slug) => (lang === 'ar' ? '/ar/blog/' : '/blog/') + (slug || '');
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

const CSS = `
:root{--bg:#f3f6f9;--surface:#fff;--surface-2:#eaf0f5;--line:#d9e2ea;--ink:#0c1a28;--muted:#4f5f6f;--accent:#0670aa;--accent-ink:#fff;--accent-soft:#dff0fa;--r:14px;--wrap:760px;color-scheme:light}
[data-theme="dark"]{--bg:#09121b;--surface:#0f1c28;--surface-2:#152535;--line:#22364a;--ink:#e8eff5;--muted:#9db0c2;--accent:#4fb6ea;--accent-ink:#04131e;--accent-soft:#12324a;color-scheme:dark}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.75 Inter,'IBM Plex Sans Arabic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
[dir=rtl] body,[dir=rtl]{font-family:'IBM Plex Sans Arabic',Tahoma,system-ui,sans-serif}
a{color:var(--accent)}
.wrap{max-width:var(--wrap);margin:0 auto;padding:0 20px}
.site-header{border-bottom:1px solid var(--line);background:var(--surface)}
.site-header .wrap{max-width:1120px;display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:64px;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:10px;font-weight:800;color:var(--ink);text-decoration:none;font-family:'Bricolage Grotesque','IBM Plex Sans Arabic',system-ui,sans-serif}
.brand-mark{width:34px;height:34px;border-radius:10px;background:var(--accent);color:var(--accent-ink);display:grid;place-items:center}
.brand-mark svg{width:20px;height:20px}
.site-nav{display:flex;gap:6px;flex-wrap:wrap}
.site-nav a{padding:8px 12px;border-radius:999px;text-decoration:none;color:var(--ink);font-weight:600;font-size:.95rem}
.site-nav a:hover,.site-nav a[aria-current]{background:var(--surface-2)}
main{padding:28px 0 56px}
.crumbs{font-size:.88rem;color:var(--muted);margin-bottom:14px}.crumbs a{color:var(--muted)}
h1{font-family:'Bricolage Grotesque','IBM Plex Sans Arabic',system-ui,sans-serif;font-size:clamp(1.8rem,4.5vw,2.5rem);line-height:1.2;margin:0 0 12px}
[dir=rtl] h1,[dir=rtl] h2{font-family:'IBM Plex Sans Arabic',Tahoma,system-ui,sans-serif}
.meta{color:var(--muted);font-size:.92rem;margin-bottom:26px;display:flex;gap:6px 14px;flex-wrap:wrap}
.pill{display:inline-block;background:var(--accent-soft);color:var(--accent);border-radius:999px;padding:2px 10px;font-weight:600;font-size:.82rem}
article h2{font-size:1.4rem;line-height:1.3;margin:36px 0 10px}
article h3{font-size:1.12rem;margin:24px 0 6px}
article p,article li{color:var(--ink)}article ul,article ol{padding-inline-start:24px}article li{margin:6px 0}
.lede{font-size:1.1rem;color:var(--muted)}
.cta{margin:36px 0;padding:22px;border-radius:var(--r);background:var(--accent-soft);display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
.cta strong{font-size:1.08rem}
.btn{display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border-radius:999px;background:var(--accent);color:var(--accent-ink);font-weight:700;text-decoration:none}
.faq details{background:var(--surface);border:1px solid var(--line);border-radius:var(--r);padding:12px 16px;margin:10px 0}
.faq summary{cursor:pointer;font-weight:700}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px;margin-top:14px}
.card{display:block;background:var(--surface);border:1px solid var(--line);border-radius:var(--r);padding:16px;text-decoration:none;color:var(--ink)}
.card:hover{border-color:var(--accent)}
.card h3,.card h2{font-size:1.05rem;line-height:1.35;margin:8px 0 6px}
.card p{margin:0;color:var(--muted);font-size:.92rem;line-height:1.55}
.list-intro{color:var(--muted);font-size:1.05rem;margin-bottom:22px}
.cat-title{font-size:1.15rem;margin:30px 0 4px}
footer{border-top:1px solid var(--line);padding:26px 0;color:var(--muted);font-size:.9rem}
footer .wrap{max-width:1120px;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
footer nav{display:flex;gap:6px 18px;flex-wrap:wrap}footer a{color:var(--muted);text-decoration:none}footer a:hover{color:var(--ink);text-decoration:underline}
`;
const ICON = `<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22%3E%3Ctext y=%22.9em%22 font-size=%2290%22%3E%F0%9F%9A%97%3C/text%3E%3C/svg%3E">`;
const DROP = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8s6.5 6.6 6.5 11.4a6.5 6.5 0 0 1-13 0C5.5 9.4 12 2.8 12 2.8z"/><path d="M9 13.8l2.2 2.2 4-4.4"/></svg>`;

function page({ lang, title, description, canonical, alt, jsonld, body, current, md, published, modified }) {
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
  <meta name="theme-color" content="#0670aa" />
  ${ICON}
  ${jsonld ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': jsonld }).replace(/</g, '\\u003c')}</script>` : ''}
  <script>try{var _t=localStorage.getItem('cwf_theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.setAttribute('data-theme',_t)}catch(e){}</script>
  <style>${CSS}</style>
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${PUB}" crossorigin="anonymous"></script>
</head>
<body>
  <header class="site-header">
    <div class="wrap">
      <a class="brand" href="/"><span class="brand-mark">${DROP}</span><span>${lang === 'ar' ? 'توقعات غسيل السيارة' : 'Car Wash Forecast'}</span></a>
      <nav class="site-nav" aria-label="${lang === 'ar' ? 'القائمة' : 'Site'}">
        <a href="${toolUrl(lang)}">${t.forecast}</a>
        <a href="${indexUrl(lang)}"${current === 'blog' ? ' aria-current="page"' : ''}>${lang === 'ar' ? 'المدونة' : 'Blog'}</a>
        ${alt ? `<a href="${alt}" lang="${other}" hreflang="${other}">${t.other}</a>` : ''}
      </nav>
    </div>
  </header>
  <main>
    <div class="wrap">
${body}
    </div>
  </main>
  <footer>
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

function card(a, lang, tag = 'h3') {
  const L = a[lang];
  return `<a class="card" href="${urlOf(lang, a.slug)}"><span class="pill">${CAT[a.category]?.[lang] || a.category}</span><${tag}>${esc(L.title)}</${tag}><p>${esc(L.description)}</p></a>`;
}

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
  const body = `      <nav class="crumbs" aria-label="${lang === 'ar' ? 'مسار التنقل' : 'Breadcrumb'}"><a href="${toolUrl(lang)}">${t.home}</a> › <a href="${indexUrl(lang)}">${t.blog}</a></nav>
      <article>
        <h1>${esc(L.title)}</h1>
        <div class="meta"><span class="pill">${CAT[a.category]?.[lang] || ''}</span><a href="/about#${lang === 'ar' ? 'editorial-ar' : 'editorial'}">${t.by}</a><time datetime="${updated}">${updated !== a.date ? t.updated + ' ' : ''}${fmt(updated)}</time><span>${lang === 'ar' ? `قراءة في ${mins} ${t.read}` : `${mins} ${t.read}`}</span></div>
${fixLinks(L.body_html, lang)}
      </article>
      <aside class="cta"><strong>${t.cta}</strong><a class="btn" href="${toolUrl(lang)}">${t.ctaBtn}</a></aside>
${faq.length ? `      <section class="faq"><h2>${t.faq}</h2>
${faq.map((f) => `        <details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('\n')}
      </section>` : ''}
      <section><h2>${t.related}</h2><div class="cards">${related(a).map((b) => card(b, lang)).join('')}</div></section>`;
  return page({ lang, title: fullTitle(L.title, lang), description: L.description, canonical, alt, jsonld, body, current: 'blog', md: canonical + '.md', published: a.date, modified: updated });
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
  const body = `      <h1>${t.blog}</h1>
      <p class="list-intro">${t.blogSub}</p>
${groups.map(([c, list]) => `      <h2 class="cat-title">${CAT[c][lang]}</h2>
      <div class="cards">${list.map((a) => card(a, lang)).join('')}</div>`).join('\n')}`;
  const jsonld = [ORG, { '@type': 'Blog', '@id': `${SITE}${indexUrl(lang)}#blog`, name: t.blog, url: `${SITE}${indexUrl(lang)}`, inLanguage: lang, publisher: { '@id': `${SITE}/#org` },
    blogPost: articles.map((a) => ({ '@type': 'BlogPosting', headline: a[lang].title, url: `${SITE}${urlOf(lang, a.slug)}`, datePublished: a.date })) }];
  return page({ lang, title: `${t.blog} | ${lang === 'ar' ? 'توقعات غسيل السيارة' : 'Car Wash Forecast'}`, description: t.blogSub, canonical: indexUrl(lang), alt: indexUrl(other), jsonld, body, current: 'blog' });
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
const homeBlock = `<!--blog:start-->
    <section id="blog" class="section">
      <div class="section-head"><h2><span class="blog-en">${T.en.latest}</span><span class="blog-ar" lang="ar">${T.ar.latest}</span></h2></div>
      <div class="blog-list blog-en">${latest.map((a) => `<a class="blog-link card" href="${urlOf('en', a.slug)}"><strong>${esc(a.en.title)}</strong><span>${esc(a.en.description)}</span></a>`).join('')}</div>
      <div class="blog-list blog-ar" lang="ar" dir="rtl">${latest.map((a) => `<a class="blog-link card" href="${urlOf('ar', a.slug)}"><strong>${esc(a.ar.title)}</strong><span>${esc(a.ar.description)}</span></a>`).join('')}</div>
      <p class="blog-more"><a class="blog-en" href="/blog">${T.en.all} →</a><a class="blog-ar" href="/ar/blog" lang="ar">${T.ar.all} ←</a></p>
    </section>
    <!--blog:end-->`;
if (idx.includes('<!--blog:start-->')) idx = idx.replace(/<!--blog:start-->[\s\S]*?<!--blog:end-->/, homeBlock);
else idx = idx.replace('    <section id="articles"', `    ${homeBlock}\n\n    <section id="articles"`);
fs.writeFileSync(idxPath, idx);

console.log(`built ${articles.length} articles x2 languages; sitemap ${sm.length} urls`);
