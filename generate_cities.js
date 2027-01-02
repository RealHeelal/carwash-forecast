const fs = require('fs');
const path = require('path');

const { cities } = require('./generate_cities_data.js');
const { guideList, fontPreload } = require('./layout.js');



// City-specific car care guides (replaces the home page's latest-articles block)
const ART_DIR = path.join(__dirname, 'content', 'articles');
const ARTS = Object.fromEntries(fs.readdirSync(ART_DIR).filter((f) => f.endsWith('.json')).map((f) => { const a = JSON.parse(fs.readFileSync(path.join(ART_DIR, f), 'utf8')); return [a.slug, a]; }));
const GUIDE_SETS = {
  winter: ['is-it-too-cold-to-wash-your-car', 'washing-your-car-in-winter-road-salt', 'how-to-clear-snow-and-ice-off-your-car', 'stop-car-windows-fogging-and-damp-interior', 'washing-your-car-after-rain', 'cleaning-wheels-and-tires-in-hot-weather'],
  hot: ['washing-your-car-after-a-dust-storm', 'best-time-of-day-to-wash-a-car-in-hot-weather', 'water-spots-causes-and-removal', 'cleaning-your-car-after-a-desert-trip', 'protecting-car-paint-from-sun-and-heat', 'how-often-to-wash-your-car-in-the-gulf'],
  wet: ['washing-your-car-after-rain', 'stop-car-windows-fogging-and-damp-interior', 'reading-the-forecast-before-a-car-wash', 'water-spots-causes-and-removal', 'two-bucket-hand-wash-guide', 'is-it-too-cold-to-wash-your-car'],
  mixed: ['best-time-of-day-to-wash-a-car-in-hot-weather', 'washing-your-car-after-rain', 'water-spots-causes-and-removal', 'remove-bird-droppings-tree-sap-and-bugs', 'two-bucket-hand-wash-guide', 'waterless-and-rinseless-car-wash'],
};
const CLIMATE = { 'riyadh.html': 'hot', 'dubai.html': 'hot', 'jeddah.html': 'hot', 'cairo.html': 'hot', 'london.html': 'wet', 'paris.html': 'wet', 'berlin.html': 'wet', 'madrid.html': 'mixed', 'istanbul.html': 'mixed' };
const CITY_DATA = require('./cities.js');
function guidesBlock(city) {
  city.ar = CITY_DATA[city.filename.replace('.html', '')].names.ar;
  const set = GUIDE_SETS[city.winter ? 'winter' : (CLIMATE[city.filename] || 'mixed')].filter((s) => ARTS[s]);
  const list = (lang) => set.filter((s) => lang !== 'ar' || ARTS[s].ar).map((s) => ({ slug: s, href: `${lang === 'ar' ? '/ar' : ''}/blog/${s}`, title: ARTS[s][lang].title, description: ARTS[s][lang].description }));
  return `<!--blog:start-->
    <section id="blog" class="section">
      <div class="section-head"><h2><span class="blog-en">Car care guides for ${city.city} weather</span><span class="blog-ar" lang="ar">أدلة العناية بالسيارة حسب طقس ${city.ar || city.city}</span></h2></div>
      ${guideList(list('en'), 'blog-en')}
      ${guideList(list('ar'), 'blog-ar', ' lang="ar" dir="rtl"')}
      <p class="more"><a class="blog-en" href="/blog">All articles</a><a class="blog-ar" href="/ar/blog" lang="ar">كل المقالات</a></p>
    </section>
    <!--blog:end-->`;
}


// City guides: when to wash through the year, local problems and city questions, in English (and Arabic where written).
const GUIDES = JSON.parse(fs.readFileSync(path.join(__dirname, 'content', 'city-guides.json'), 'utf8'));
const escH = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const both = (g, fn) => (g.ar ? `<div class="blog-en">${fn(g.en, 'en')}</div>\n        <div class="blog-ar" lang="ar" dir="rtl">${fn(g.ar, 'ar')}</div>` : fn(g.en, 'en'));
function cityGuide(city, g) {
  const ar = CITY_DATA[city.filename.replace('.html', '')].names.ar;
  const body = (t, lang) => {
    const name = lang === 'ar' ? ar : city.city;
    const h2 = lang === 'ar' ? `غسيل السيارة في ${name} خلال السنة` : `Washing your car in ${name} through the year`;
    const h3 = lang === 'ar' ? `انتبه لهذه الأشياء في ${name}` : `What to watch for in ${name}`;
    return `<h2>${h2}</h2>\n          ${t.season.map((p) => `<p class="lead">${escH(p)}</p>`).join('\n          ')}\n          <h3>${h3}</h3>\n          <ul class="city-tips">${t.issues.map(([a, b]) => `<li><strong>${escH(a)}:</strong> ${escH(b)}</li>`).join('')}</ul>`;
  };
  return `<section class="section city-guide">\n        ${both(g, body)}\n      </section>`;
}
function cityFaq(g) {
  const qa = (t) => t.faq.map(([q, a]) => `        <details class="qa">\n          <summary><h3>${escH(q)}</h3></summary>\n          <div><p>${escH(a)}</p></div>\n        </details>`).join('\n');
  return both(g, qa);
}
const faqLd = (faq) => ({ '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });

const templatePath = path.join(__dirname, 'index.html');
let indexHtml = fs.readFileSync(templatePath, 'utf-8');

cities.forEach(city => {
  let cityHtml = indexHtml;

  // Replace Title
  cityHtml = cityHtml.replace(
    /<title>.*?<\/title>/,
    city.winter ? `<title>Should I Wash My Car Today in ${city.city}? Wash Score & Freeze Check</title>` : `<title>Car Wash Forecast ${city.city} — Best Time to Wash Your Car</title>`
  );

  // Replace meta descriptions
  cityHtml = cityHtml.replace(
    /<meta name="description" content=".*?" \/>/,
    city.winter ? `<meta name="description" content="Is today a good day to wash your car in ${city.city}? See the wash score from rain, snow, freezing temps and wind, plus the best day this week. Free." />` : `<meta name="description" content="Check the real-time car wash forecast for ${city.city}. Find out the exact probability of rain, dust, and wind to know the best day to wash your car in ${city.city}." />`
  );

  // Replace meta keywords
  cityHtml = cityHtml.replace(
    /<meta name="keywords" content=".*?" \/>/,
    `<meta name="keywords" content="car wash forecast ${city.city}, should I wash my car today ${city.city}, car wash weather ${city.city}, best day to wash car ${city.city}" />`
  );

  // Replace Canonical
  cityHtml = cityHtml.replace(
    /<link rel="canonical" href="https:\/\/www\.carwashforecast\.com\/" \/>/,
    `<link rel="canonical" href="https://www.carwashforecast.com/${city.filename.replace('.html', '')}" />`
  );

  // Replace OG tags
  cityHtml = cityHtml.replace(
    /<meta property="og:url" content="https:\/\/www\.carwashforecast\.com\/" \/>/,
    `<meta property="og:url" content="https://www.carwashforecast.com/${city.filename.replace('.html', '')}" />`
  );
  cityHtml = cityHtml.replace(
    /<meta property="og:title" content=".*?" \/>/,
    `<meta property="og:title" content="${city.winter ? `Should I Wash My Car Today in ${city.city}? Wash Score & Freeze Check` : `Car Wash Forecast ${city.city} — Best Time to Wash Your Car`}" />`
  );
  cityHtml = cityHtml.replace(
    /<meta property="og:description" content=".*?" \/>/,
    `<meta property="og:description" content="${city.winter ? `Is today a good day to wash your car in ${city.city}? See the wash score from rain, snow, freezing temps and wind, plus the best day this week. Free.` : `Is today a good day to wash your car in ${city.city}? See the wash score from rain, dust and wind, plus the best day this week. Free.`}" />`
  );

  // Replace Twitter tags
  cityHtml = cityHtml.replace(
    /<meta name="twitter:title" content=".*?" \/>/,
    `<meta name="twitter:title" content="${city.winter ? `Should I Wash My Car Today in ${city.city}? Wash Score & Freeze Check` : `Car Wash Forecast ${city.city} — Best Time to Wash Your Car`}" />`
  );
  cityHtml = cityHtml.replace(
    /<meta name="twitter:description" content=".*?" \/>/,
    `<meta name="twitter:description" content="${city.winter ? `Is today a good day to wash your car in ${city.city}? See the wash score from rain, snow, freezing temps and wind, plus the best day this week. Free.` : `Is today a good day to wash your car in ${city.city}? See the wash score from rain, dust and wind, plus the best day this week. Free.`}" />`
  );

  // The city heading replaces the page question (one h1 per page); the intro sits below the forecast.
  const key = city.city.toLowerCase().replace(/ /g, '_');
  const put = (re, html) => { if (!re.test(cityHtml)) throw new Error(`index.html: ${re} not found`); cityHtml = cityHtml.replace(re, () => html); };
  put(/<!--hero-title:start-->[\s\S]*?<!--hero-title:end-->/, `<h1 class="ask" data-i18n="hero_title">Car Wash Forecast for ${city.city}</h1>`);
  // Each city has its own guide and questions (content/city-guides.json), in place of the shared intro and FAQ.
  const slug = city.filename.replace('.html', '');
  const g = GUIDES[slug];
  if (!g) throw new Error(`content/city-guides.json: no guide for ${slug}`);
  put(/<!--CITY_INTRO-->/, cityGuide(city, g));
  put(/<div id="articles">[\s\S]*?\n        <\/div>\n      <\/section>/, `<div id="articles">\n${cityFaq(g)}\n        </div>\n      </section>`);
  put(/\{"@type":"FAQPage","mainEntity":\[[\s\S]*?\]\}(?=\]\}<\/script>)/, JSON.stringify(faqLd(g.en.faq)));
  put(/<!--blog:start-->[\s\S]*?<!--blog:end-->/, guidesBlock(city));

  // The place this page is about. Arabic readers have their own copy at /ar/<city> (build_ar_tools.js).
  const lang = null;
  if (lang) put(/PAGE_LANG=null/, `PAGE_LANG='${lang}'`);
  if (lang) put(/<link rel="preload"[^>]*as="font"[^>]*>/, fontPreload(lang));
  put(/window\.CWF_PAGE = null;/, `window.CWF_PAGE = ${JSON.stringify({ city: city.city, cc: city.cc, lat: city.lat, lon: city.lon, lang })};`);

  fs.writeFileSync(path.join(__dirname, city.filename), cityHtml, 'utf-8');
  console.log(`Generated ${city.filename}`);
});
