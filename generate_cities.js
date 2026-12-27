const fs = require('fs');
const path = require('path');

const { cities } = require('./generate_cities_data.js');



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
const escH = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const CITY_DATA = require('./cities.js');
function guidesBlock(city) {
  city.ar = CITY_DATA[city.filename.replace('.html', '')].names.ar;
  const set = GUIDE_SETS[city.winter ? 'winter' : (CLIMATE[city.filename] || 'mixed')].filter((s) => ARTS[s]);
  const en = set.map((s) => `<a class="guide" href="/blog/${s}"><strong>${escH(ARTS[s].en.title)}</strong><span>${escH(ARTS[s].en.description)}</span></a>`).join('');
  const ar = set.map((s) => `<a class="guide" href="/ar/blog/${s}"><strong>${escH(ARTS[s].ar.title)}</strong><span>${escH(ARTS[s].ar.description)}</span></a>`).join('');
  return `<!--blog:start-->
    <section id="blog" class="section">
      <div class="section-head"><h2><span class="blog-en">Car care guides for ${city.city} weather</span><span class="blog-ar" lang="ar">أدلة العناية بالسيارة حسب طقس ${city.ar || city.city}</span></h2></div>
      <div class="guides blog-en">${en}</div>
      <div class="guides blog-ar" lang="ar" dir="rtl">${ar}</div>
      <p class="more"><a class="blog-en" href="/blog">All articles</a><a class="blog-ar" href="/ar/blog" lang="ar">كل المقالات</a></p>
    </section>
    <!--blog:end-->`;
}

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
  put(/<!--hero-title:start-->[\s\S]*?<!--hero-title:end-->/, `<h1 class="signal-q" data-i18n="hero_title">Car Wash Forecast for ${city.city}</h1>`);
  put(/<!--CITY_INTRO-->/, `<section class="section">
        <h2 data-i18n="about_city">Washing your car in ${city.city}</h2>
        <p class="lead" style="margin-top:14px" data-i18n="hero_intro_${key}">${city.intro}</p>
      </section>`);
  put(/<!--blog:start-->[\s\S]*?<!--blog:end-->/, guidesBlock(city));

  // The place this page is about; these four cities open in Arabic.
  const lang = ['riyadh.html', 'dubai.html', 'jeddah.html', 'cairo.html'].includes(city.filename) ? 'ar' : null;
  put(/window\.CWF_PAGE = null;/, `window.CWF_PAGE = ${JSON.stringify({ city: city.city, cc: city.cc, lat: city.lat, lon: city.lon, lang })};`);

  fs.writeFileSync(path.join(__dirname, city.filename), cityHtml, 'utf-8');
  console.log(`Generated ${city.filename}`);
});
