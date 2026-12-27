#!/usr/bin/env node
// Builds everything that is not an article or a city page:
//   embed.html                  the free widget, from content/templates/embed.html
//   widget.html, ar/widget.html the page where car washes get its code
//   about, contact, privacy, terms and index.html: refreshes the shared header, footer, scene and asset links
// build_blog.js runs this file, so `node build_blog.js && node generate_cities.js` is a full build.
const fs = require('fs');
const path = require('path');
const { ROOT, SITE, EMAIL, MARK, esc, asset, scene, headAssets, header, footer, homeUrl, widgetUrl } = require('./layout.js');
const cities = require('./cities.js');

const file = (p) => path.join(ROOT, p);
const read = (p) => fs.readFileSync(file(p), 'utf8');
const write = (p, s) => fs.writeFileSync(file(p), s);
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

// City names per language live in translations.js.
const CITY_NAMES = new Function('document', `${read('translations.js')}; return CITY_NAMES;`)({ title: '' });
const slugOf = (c) => c.filename.replace('.html', '');

// Replaces what sits between <!--name:start--> and <!--name:end-->.
function fillMarkers(html, parts, where) {
  for (const [name, value] of Object.entries(parts)) {
    const re = new RegExp(`(<!--${name}:start-->)[\\s\\S]*?(<!--${name}:end-->)`);
    if (!re.test(html)) throw new Error(`${where}: missing ${name} markers`);
    html = html.replace(re, (m, a, b) => a + value + b);
  }
  return html;
}

// --- the widget itself
const cityData = Object.fromEntries(cities.map((c) => [slugOf(c), { lat: c.lat, lon: c.lon, names: CITY_NAMES[c.city] || { en: c.city } }]));
write('embed.html', read('content/templates/embed.html')
  .replace('{{SCENE}}', () => scene('w')).replace('{{CORE}}', asset('core.js')).replace('{{CITIES}}', () => json(cityData)));

// --- the widget page
const FRAME_TITLE = { en: "Today's car wash score", ar: 'مؤشر غسيل السيارة اليوم', fr: 'Score de lavage du jour', es: 'Puntuación de lavado de hoy', de: 'Waschbewertung heute', tr: 'Bugünün yıkama puanı' };
const W = {
  en: {
    title: 'Free Car Wash Weather Widget for Your Website', desc: "Show your customers today's car wash score for your city, and the best day to come in. Free, no account, one line of code.",
    h1: "Show today's wash score on your car wash website", lead: "Your customers check the weather before they come in. This free widget answers them on your own site: today's score for your city, and on a poor day, the next day worth coming in.",
    city: 'Your city', other: 'Another city...', search: 'Search for your city', find: 'Search', lang: 'Language', layout: 'Shape', card: 'Card', strip: 'Wide strip', theme: 'Colours', light: 'Light', dark: 'Dark',
    preview: 'Preview', code: 'The code', copy: 'Copy the code', def: 'riyadh',
    js: { title: FRAME_TITLE, pickFirst: 'Search for your city and pick it to get the code.', copied: 'Copied. Paste it into your site.', copyManual: 'The code is selected. Press Ctrl+C (or ⌘C) to copy it.', searchFail: 'The search did not work. Try again in a moment.', searchNone: 'No places found. Try another spelling.' },
    howH: 'How to add it', steps: ['Pick your city, language and shape above.', 'Copy the code.', 'Paste it where you want it, using the "HTML" or "Embed" block in your site builder.'],
    faqH: 'Common questions',
    faq: [
      ['Is it really free?', 'Yes. There is no account, no fee and no ads inside the widget. In return it links to carwashforecast.com, where visitors can see the full week.'],
      ['Will it put customers off on a bad day?', 'When today scores under 60, the widget leads with the next good day this week instead, so customers know when to come. If no day this week is good, it says so.'],
      ['Which sites does it work on?', 'Any site or store that lets you paste HTML or embed code. It resizes to fit phones and computers.'],
      ['Will it slow my site down?', "It loads on its own, only when a visitor scrolls near it, and runs in its own frame, so it can't change or break your page."],
      ['How is the score worked out?', 'From rain, dust, wind, humidity and freezing temperatures in the Open-Meteo forecast. It is the same score as on our site.'],
      ['What does it collect about my visitors?', "It doesn't ask for their location and sets no cookies. It uses the city you picked. Details are in our <a href=\"/privacy\">privacy policy</a>."],
    ],
    helpH: 'Need a hand?', help: `Email us your car wash name, city and website: <a href="mailto:${EMAIL}">${EMAIL}</a>`,
  },
  ar: {
    title: 'ويدجت مؤشر الغسيل المجانية لمغاسل السيارات', desc: 'اعرض لعملائك مؤشر غسيل السيارة اليوم في مدينتك وأفضل يوم للزيارة. مجانية، بدون حساب، وبسطر كود واحد.',
    h1: 'اعرض مؤشر الغسيل اليوم في موقع مغسلتك', lead: 'عميلك يشوف الطقس قبل ما يجيك. هذه الويدجت المجانية تجيبه من داخل موقعك: مؤشر اليوم في مدينتك، وإذا كان اليوم غير مناسب تقترح عليه أقرب يوم يستحق الزيارة.',
    city: 'مدينتك', other: 'مدينة أخرى...', search: 'ابحث عن مدينتك', find: 'بحث', lang: 'اللغة', layout: 'الشكل', card: 'بطاقة', strip: 'شريط عريض', theme: 'الألوان', light: 'فاتح', dark: 'داكن',
    preview: 'معاينة', code: 'الكود', copy: 'انسخ الكود', def: 'riyadh',
    js: { title: FRAME_TITLE, pickFirst: 'ابحث عن مدينتك واخترها ليظهر الكود.', copied: 'تم النسخ. الصقه في موقعك.', copyManual: 'حددنا لك الكود. اضغط Ctrl+C (أو ⌘C) لنسخه.', searchFail: 'لم يعمل البحث. حاول مرة أخرى بعد قليل.', searchNone: 'لم نجد أماكن بهذا الاسم. جرّب كتابة أخرى.' },
    howH: 'طريقة التركيب', steps: ['اختر المدينة واللغة والشكل من الأعلى.', 'انسخ الكود.', 'الصقه في المكان الذي تريده من موقعك، داخل عنصر «HTML» أو «كود مخصص».'],
    faqH: 'أسئلة متكررة',
    faq: [
      ['هل هي مجانية فعلًا؟', 'نعم. بدون حساب ولا رسوم ولا إعلانات داخل الويدجت. وبالمقابل فيها رابط إلى carwashforecast.com يشوف منه الزائر توقعات الأسبوع كاملة.'],
      ['هل تبعد عني العملاء في اليوم غير المناسب؟', 'إذا كان مؤشر اليوم أقل من 60 تعرض الويدجت أقرب يوم مناسب هذا الأسبوع بدلًا من ذلك، فيعرف العميل متى يجيك. وإذا ما فيه يوم مناسب هذا الأسبوع توضح ذلك.'],
      ['على أي مواقع تعمل؟', 'أي موقع أو متجر يسمح لك بلصق كود HTML. ومقاسها يتكيف مع الجوال والكمبيوتر.'],
      ['هل تبطئ موقعي؟', 'تُحمّل وحدها عندما يقترب الزائر منها، وتعمل داخل إطار مستقل، فلا تغيّر صفحتك ولا تعطلها.'],
      ['كيف يُحسب المؤشر؟', 'من المطر والغبار والرياح والرطوبة والتجمد في توقعات Open-Meteo، وهو نفس المؤشر الذي يظهر في موقعنا.'],
      ['ماذا تجمع عن زوار موقعي؟', 'لا تطلب موقعهم الجغرافي ولا تضع ملفات تعريف ارتباط، وتعتمد على المدينة التي اخترتها أنت. التفاصيل في <a href="/privacy">سياسة الخصوصية</a>.'],
    ],
    helpH: 'تحتاج مساعدة؟', help: `راسلنا باسم مغسلتك ومدينتك ورابط موقعك: <a href="mailto:${EMAIL}">${EMAIL}</a>`,
  },
};
const LANGS = [['ar', 'العربية'], ['en', 'English'], ['fr', 'Français'], ['es', 'Español'], ['de', 'Deutsch'], ['tr', 'Türkçe']];

function widgetPage(lang) {
  const t = W[lang], other = lang === 'ar' ? 'en' : 'ar', url = SITE + widgetUrl(lang);
  const radio = (name, value, label, on) => `<label><input type="radio" name="${name}" value="${value}"${on ? ' checked' : ''}>${label}</label>`;
  const strip = (s) => s.replace(/<[^>]+>/g, '');
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'SoftwareApplication', name: t.title, url, description: t.desc, inLanguage: lang, applicationCategory: 'BusinessApplication', operatingSystem: 'Web', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, publisher: { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'Car Wash Forecast', url: `${SITE}/` } },
    { '@type': 'FAQPage', mainEntity: t.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: strip(a) } })) },
  ] };
  return `<!DOCTYPE html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(t.title)}</title>
  <meta name="description" content="${esc(t.desc)}" />
  <link rel="canonical" href="${url}" />
  <link rel="alternate" hreflang="en" href="${SITE}/widget" />
  <link rel="alternate" hreflang="ar" href="${SITE}/ar/widget" />
  <link rel="alternate" hreflang="x-default" href="${SITE}/widget" />
  <meta name="robots" content="index, follow" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${url}" />
  <meta property="og:title" content="${esc(t.title)}" />
  <meta property="og:description" content="${esc(t.desc)}" />
  <meta property="og:image" content="${SITE}/og-image.jpg" />
  <meta name="twitter:card" content="summary_large_image" />
  ${headAssets()}
  <script type="application/ld+json">${json(ld)}</script>
</head>
<body>
  ${header(lang, { current: 'widget', alt: widgetUrl(other) })}
  <main class="wrap page wide">
    <h1>${t.h1}</h1>
    <p class="lead" style="margin:14px 0 36px">${t.lead}</p>
    <div class="builder" id="builder" data-text="${esc(JSON.stringify(t.js))}">
      <form onsubmit="return false">
        <fieldset>
          <label class="label" for="w-city">${t.city}</label>
          <select id="w-city" class="field">${cities.map((c) => `<option value="${slugOf(c)}"${slugOf(c) === t.def ? ' selected' : ''}>${esc((CITY_NAMES[c.city] || {})[lang] || c.city)}</option>`).join('')}<option value="other">${t.other}</option></select>
          <div id="w-other" style="margin-top:10px" hidden>
            <div class="search-row"><input type="search" id="w-search" class="field" placeholder="${t.search}" aria-label="${t.search}" autocomplete="off"><button type="button" class="btn btn-solid" id="w-find">${t.find}</button></div>
            <ul id="w-results" class="search-results" hidden></ul>
          </div>
        </fieldset>
        <fieldset>
          <label class="label" for="w-lang">${t.lang}</label>
          <select id="w-lang" class="field">${LANGS.map(([v, n]) => `<option value="${v}"${v === lang ? ' selected' : ''}>${n}</option>`).join('')}</select>
        </fieldset>
        <fieldset><legend>${t.layout}</legend><div class="choices">${radio('layout', 'card', t.card, true)}${radio('layout', 'strip', t.strip)}</div></fieldset>
        <fieldset><legend>${t.theme}</legend><div class="choices">${radio('theme', 'light', t.light, true)}${radio('theme', 'dark', t.dark)}</div></fieldset>
      </form>
      <div>
        <h2 class="sr-only">${t.preview}</h2>
        <div class="preview"><iframe id="w-frame" class="widget-frame" title="${t.preview}" height="300" style="max-width:380px"></iframe></div>
        <p class="label" style="margin:22px 0 8px">${t.code}</p>
        <code class="code" id="w-code" dir="ltr"></code>
        <button type="button" class="btn btn-solid" id="w-copy">${t.copy}</button> <span id="w-done" role="status"></span>
      </div>
    </div>
    <section><h2 style="margin-bottom:20px">${t.howH}</h2><ol class="steps">${t.steps.map((s) => `<li>${s}</li>`).join('')}</ol></section>
    <section class="faq"><h2>${t.faqH}</h2>${t.faq.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</section>
    <section><h2>${t.helpH}</h2><p>${t.help}</p></section>
  </main>
  ${footer(lang)}
  <script src="${asset('core.js')}"></script>
  <script src="${asset('widget-builder.js')}"></script>
</body>
</html>
`;
}
write('widget.html', widgetPage('en'));
fs.mkdirSync(file('ar'), { recursive: true });
write('ar/widget.html', widgetPage('ar'));

// --- shared parts of the hand-written pages
for (const p of ['about', 'contact', 'privacy', 'terms']) {
  write(`${p}.html`, fillMarkers(read(`${p}.html`), { assets: headAssets(), header: header('en', { current: p }), footer: footer('en') }, `${p}.html`));
}
write('index.html', fillMarkers(read('index.html'), {
  assets: headAssets(), mark: MARK, scene: scene('s'),
  scripts: ['core.js', 'sky.js', 'translations.js', 'app.js'].map((f) => `<script src="${asset(f)}"></script>`).join('\n  '),
}, 'index.html'));

console.log(`built embed.html, widget pages (en, ar) and shared parts of 5 pages; ${Object.keys(cityData).length} widget cities`);
