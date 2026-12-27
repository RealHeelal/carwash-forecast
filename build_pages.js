#!/usr/bin/env node
// Builds the standalone pages: about, contact, privacy, terms (text in content/pages/), the widget page in
// English and Arabic, and embed.html (source: content/embed.html), the page car washes load in an iframe.
const fs = require('fs');
const path = require('path');
const { ROOT, SITE, EMAIL, esc, asset, stampAssets, CAR, page } = require('./layout.js');

const write = (f, html) => fs.writeFileSync(path.join(ROOT, f), html);
const site = { '@type': 'WebSite', name: 'Car Wash Forecast', url: `${SITE}/` };

const PAGES = {
  about: ['About | Car Wash Forecast', 'What Car Wash Forecast is and how the wash score uses rain, dust, wind and humidity forecasts.', 'AboutPage', 'About Car Wash Forecast'],
  contact: ['Contact | Car Wash Forecast', 'How to contact Car Wash Forecast about bugs, ideas, cities or advertising.', 'ContactPage', 'Contact Car Wash Forecast'],
  privacy: ['Privacy Policy | Car Wash Forecast', 'How Car Wash Forecast uses your location, what it stores on your device, and how ads and cookies work.', 'WebPage', 'Privacy Policy'],
  terms: ['Terms of Use | Car Wash Forecast', 'The terms for using Car Wash Forecast, a free weather-based car wash timing tool.', 'WebPage', 'Terms of Use'],
};
for (const [slug, [title, description, type, name]] of Object.entries(PAGES)) {
  const url = `${SITE}/${slug}`;
  write(`${slug}.html`, page({
    title, description, canonical: `/${slug}`, current: slug, ads: false,
    jsonld: { '@context': 'https://schema.org', '@type': type, name, url, isPartOf: site },
    body: fs.readFileSync(path.join(ROOT, 'content', 'pages', `${slug}.html`), 'utf8'),
  }));
}

// --- widget page
const W = {
  en: {
    title: 'Free Car Wash Weather Widget for Your Website', description: 'Show your city’s live car wash score on your car wash website. Free, no sign-up: pick your city, copy one snippet, paste it. Works in six languages.',
    h1: 'A free wash score widget for your car wash’s website',
    lead: 'Show customers whether today is a good day to wash, and which day is best this week. Pick your city, copy the code, paste it into your site. No account, no fee, and it updates itself.',
    city: 'City', other: 'City not listed? Search for it', search: 'Search', ph: 'e.g. Abha', lang: 'Language', size: 'Shape', theme: 'Look',
    sizes: { card: 'Card', bar: 'Bar', week: 'Whole week' }, themes: { color: 'Colour', light: 'Light', dark: 'Dark' },
    code: 'Your code', copy: 'Copy the code', preview: 'Preview with today’s forecast', noscript: 'The builder needs JavaScript.',
    how: 'Where to paste it', steps: [
      ['WordPress', 'Edit the page, add a “Custom HTML” block and paste the code.'],
      ['Wix', 'Add an “Embed HTML” element, choose code and paste it.'],
      ['Squarespace', 'Add a “Code” block and paste it.'],
      ['Any other site', 'Paste it into the page’s HTML where you want the widget to appear. Your site builder has to allow iframes.'],
    ],
    faq: 'Questions', qa: [
      ['What does it show on a bad day?', 'The score is always the real one, the same number visitors see on carwashforecast.com. When today is a poor day to wash, the headline becomes the best coming day, for example “Best day to wash: Thursday”, so the customer still knows when to visit you.'],
      ['Is it really free?', 'Yes. There is no paid version, no sign-up and no ads inside the widget. In return it links to the full forecast on carwashforecast.com; please keep that link.'],
      ['Does it slow my site down or track my customers?', 'It loads only when the visitor scrolls near it, in its own frame, so it cannot affect the rest of your page. It sets no cookies. The visitor’s browser asks Open-Meteo for your city’s forecast, and a copy is kept in the browser for 30 minutes.'],
      ['Can I change its size?', 'It fills the width it is given, up to a maximum. To change the maximum, edit the max-width number in the code. Keep the height as it is.'],
      ['Which cities work?', 'Any city. The listed ones link to their own forecast page; for any other place the link opens the forecast for that place.'],
    ],
    help: 'Need a hand, or want another shape or language?', contact: 'Email us',
  },
  ar: {
    title: 'ويدجت مؤشر الغسيل المجانية لمواقع مغاسل السيارات', description: 'اعرض مؤشر غسيل السيارة لمدينتك مباشرة في موقع مغسلتك. مجانًا ودون تسجيل: اختر مدينتك وانسخ كودًا واحدًا والصقه. تعمل بست لغات.',
    h1: 'ويدجت مجانية تعرض مؤشر الغسيل في موقع مغسلتك',
    lead: 'أخبر زبائنك هل اليوم مناسب للغسيل، وما أفضل يوم هذا الأسبوع. اختر مدينتك وانسخ الكود والصقه في موقعك. دون حساب ودون رسوم، وتتحدّث وحدها.',
    city: 'المدينة', other: 'مدينتك ليست في القائمة؟ ابحث عنها', search: 'بحث', ph: 'مثلًا: أبها', lang: 'اللغة', size: 'الشكل', theme: 'المظهر',
    sizes: { card: 'بطاقة', bar: 'شريط', week: 'الأسبوع كامل' }, themes: { color: 'ملوّن', light: 'فاتح', dark: 'داكن' },
    code: 'الكود الخاص بك', copy: 'انسخ الكود', preview: 'معاينة بتوقعات اليوم', noscript: 'تحتاج هذه الأداة إلى تفعيل JavaScript.',
    how: 'أين تلصق الكود', steps: [
      ['ووردبريس', 'افتح الصفحة للتعديل، وأضف مكوّن «HTML مخصص» والصق الكود فيه.'],
      ['ويكس (Wix)', 'أضف عنصر تضمين HTML، واختر الكود والصقه.'],
      ['سكوير سبيس (Squarespace)', 'أضف مكوّن «Code» والصق الكود فيه.'],
      ['أي موقع آخر', 'الصقه في HTML الصفحة في المكان الذي تريد ظهور الويدجت فيه. يجب أن تسمح منصة موقعك بإطارات iframe.'],
    ],
    faq: 'أسئلة شائعة', qa: [
      ['ماذا تعرض في الأيام غير المناسبة؟', 'المؤشر حقيقي دائمًا، وهو الرقم نفسه الذي يراه الزائر في carwashforecast.com. وعندما لا يكون اليوم مناسبًا يصبح العنوان أفضل يوم قادم، مثل «أفضل يوم للغسيل: الخميس»، فيعرف الزبون متى يزورك.'],
      ['هل هي مجانية فعلًا؟', 'نعم. لا توجد نسخة مدفوعة ولا تسجيل ولا إعلانات داخل الويدجت. وفي المقابل تحمل رابطًا للتوقعات الكاملة في carwashforecast.com، ونرجو إبقاءه.'],
      ['هل تبطئ موقعي أو تتتبّع زبائني؟', 'تُحمَّل فقط عندما يقترب الزائر منها، وداخل إطار مستقل فلا تؤثر على بقية صفحتك. لا تستخدم ملفات تعريف ارتباط. يطلب متصفح الزائر توقعات مدينتك من Open-Meteo ويحتفظ بنسخة منها لمدة 30 دقيقة.'],
      ['هل أستطيع تغيير حجمها؟', 'تملأ العرض المتاح لها حتى حد أقصى. لتغييره عدّل رقم max-width في الكود، واترك الارتفاع كما هو.'],
      ['ما المدن المتاحة؟', 'أي مدينة. المدن الموجودة في القائمة يفتح رابطها صفحة المدينة، وأي مكان آخر يفتح رابطه توقعات ذلك المكان.'],
    ],
    help: 'تحتاج مساعدة، أو تريد شكلًا أو لغة أخرى؟', contact: 'راسلنا',
  },
};
const LANGS = { ar: 'العربية', en: 'English', fr: 'Français', es: 'Español', de: 'Deutsch', tr: 'Türkçe' };
const radios = (name, opts) => `<div class="choice">${Object.entries(opts).map(([v, l], i) => `<label><input type="radio" name="${name}" value="${v}"${i ? '' : ' checked'}><span>${l}</span></label>`).join('')}</div>`;

fs.mkdirSync(path.join(ROOT, 'ar'), { recursive: true });
for (const lang of ['en', 'ar']) {
  const t = W[lang], canonical = lang === 'ar' ? '/ar/widget' : '/widget';
  write(lang === 'ar' ? 'ar/widget.html' : 'widget.html', page({
    lang, title: t.title, description: t.description, canonical, alt: lang === 'ar' ? '/widget' : '/ar/widget', current: 'widget', ads: false, wide: true,
    jsonld: [
      { '@type': 'WebPage', name: t.title, description: t.description, url: SITE + canonical, inLanguage: lang, isPartOf: site },
      { '@type': 'FAQPage', mainEntity: t.qa.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    ],
    body: `    <h1 style="max-width:20ch">${t.h1}</h1>
    <p class="lede" style="max-width:62ch;margin-top:14px">${t.lead}</p>
    <noscript><p>${t.noscript}</p></noscript>
    <form class="builder" id="builder">
      <div class="fields">
        <div class="field"><label for="w-city">${t.city}</label><select id="w-city" class="select"></select></div>
        <div class="field"><label for="w-search">${t.other}</label>
          <div class="search-row"><input id="w-search" class="search-input" type="search" placeholder="${t.ph}" autocomplete="off"><button class="btn">${t.search}</button></div>
          <ul id="w-results" class="search-results" hidden></ul><p id="w-picked" class="updated" role="status"></p></div>
        <div class="field"><label for="w-lang">${t.lang}</label><select id="w-lang" name="lang" class="select">${Object.entries(LANGS).map(([v, l]) => `<option value="${v}"${v === lang ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        <fieldset class="field"><legend>${t.size}</legend>${radios('size', t.sizes)}</fieldset>
        <fieldset class="field"><legend>${t.theme}</legend>${radios('theme', t.themes)}</fieldset>
      </div>
      <div>
        <p class="updated" style="margin-bottom:8px">${t.preview}</p>
        <div class="preview" id="w-preview"></div>
        <div class="code field"><label for="w-code">${t.code}</label><textarea id="w-code" readonly spellcheck="false"></textarea><button type="button" class="btn btn-solid" id="w-copy">${t.copy}</button></div>
      </div>
    </form>
    <section class="split">
      <div><h2>${t.how}</h2><dl>${t.steps.map(([k, v]) => `<dt style="font-weight:600;margin-top:16px">${k}</dt><dd class="lead">${v}</dd>`).join('')}</dl></div>
      <div><h2>${t.faq}</h2>${t.qa.map(([q, a]) => `<details class="qa"><summary><h3>${q}</h3></summary><p>${a}</p></details>`).join('')}
        <p style="margin-top:24px">${t.help} <a href="mailto:${EMAIL}">${t.contact}</a></p></div>
    </section>
    <script src="${asset('cities.js')}"></script>
    <script src="${asset('score.js')}"></script>
    <script src="${asset('widget.js')}"></script>`,
  }));
}

// --- the embedded page itself
write('embed.html', stampAssets(fs.readFileSync(path.join(ROOT, 'content', 'embed.html'), 'utf8').replace('<!--car-->', () => CAR)));
console.log('built about, contact, privacy, terms, widget (en, ar), embed');
