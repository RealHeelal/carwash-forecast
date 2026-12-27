// Which picture (art.svg) each guide uses. Unlisted guides fall back to their category's picture.
const ART = {
  'washing-your-car-after-rain': 'rain', 'stop-car-windows-fogging-and-damp-interior': 'glass', 'how-to-clear-snow-and-ice-off-your-car': 'snow',
  'cleaning-your-car-after-a-desert-trip': 'desert', 'cleaning-wheels-and-tires-in-hot-weather': 'wheel', 'remove-bird-droppings-tree-sap-and-bugs': 'wash',
  'is-it-too-cold-to-wash-your-car': 'cold', 'washing-your-car-in-winter-road-salt': 'salt', 'washing-your-car-after-a-dust-storm': 'dust',
  'best-time-of-day-to-wash-a-car-in-hot-weather': 'sun', 'water-spots-causes-and-removal': 'drops', 'protecting-car-paint-from-sun-and-heat': 'sun',
  'how-often-to-wash-your-car-in-the-gulf': 'wash', 'reading-the-forecast-before-a-car-wash': 'rain', 'two-bucket-hand-wash-guide': 'bucket',
  'waterless-and-rinseless-car-wash': 'drops', 'car-cleaning-kit-essentials': 'bucket', 'clean-glass-headlights-and-wipers': 'glass',
  'cleaning-car-interior-in-hot-weather': 'seat', 'sunshades-and-car-covers-guide': 'shade',
};
const CATEGORY_ART = { washing: 'wash', protection: 'sun', accessories: 'bucket', weather: 'rain' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const picture = (a) => `<svg class="art" viewBox="0 0 480 270" aria-hidden="true"><use href="/art.svg#${ART[a.slug] || CATEGORY_ART[a.category] || 'wash'}"/></svg>`;
const urlOf = (lang, slug) => (lang === 'ar' ? '/ar/blog/' : '/blog/') + slug;
const guide = (a, lang, tag = 'strong') => `<a class="guide" href="${urlOf(lang, a.slug)}">${picture(a)}<${tag}>${esc(a[lang].title)}</${tag}><span class="txt">${esc(a[lang].description)}</span></a>`;
// The guides section of the home page and the city pages, in English and Arabic (site.css shows one).
const guidesSection = (list, en, ar) => `<!--blog:start-->
  <section id="blog" class="section band-soft">
    <div class="wrap">
      <div class="section-head"><h2><span class="blog-en">${esc(en)}</span><span class="blog-ar" lang="ar">${esc(ar)}</span></h2></div>
      <div class="cards blog-en">${list.map((a) => guide(a, 'en')).join('')}</div>
      <div class="cards blog-ar" lang="ar" dir="rtl">${list.map((a) => guide(a, 'ar')).join('')}</div>
      <p class="more"><a class="btn blog-en" href="/blog">All articles</a><a class="btn blog-ar" href="/ar/blog" lang="ar">كل المقالات</a></p>
    </div>
  </section>
  <!--blog:end-->`;
module.exports = { esc, picture, guide, guidesSection, urlOf };
