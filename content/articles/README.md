# Blog articles

One JSON file per article, named `<slug>.json`. To publish a new article:

1. Add the file here (same fields as the others: `slug`, `date` (YYYY-MM-DD), optional `updated`, `category` (washing | protection | accessories | weather), `tags`, `en` and `ar` each with `title`, `description`, `body_html` (optional `tags`), and `faq` with `q_en`, `a_en`, `q_ar`, `a_ar`).
2. Link to other articles with `/<slug>` and to the tool with `/` or `/riyadh` etc.; the build rewrites them per language.
3. Run `node build_blog.js && node generate_cities.js`, then commit.

The build writes `blog/`, `ar/blog/`, `sitemap.xml`, the article list in `llms.txt` and the latest-articles block on the home and city pages.


Each article shows a picture from `art.svg`. Pick one in the `ART` list in `guides.js`; without an entry the article uses its category's picture.

When you change `site.css`, `app.js`, `sky.js` or `translations.js`, raise the `?v=20` number in `index.html`, `build_blog.js`, `sw.js` and the four legal pages, then rebuild, so returning visitors get the new files.
