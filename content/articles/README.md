# Blog articles

One JSON file per article, named `<slug>.json`. To publish a new article:

1. Add the file here (same fields as the others: `slug`, `date` (YYYY-MM-DD), optional `updated`, `category` (washing | protection | accessories | weather), `tags`, `en` and `ar` each with `title`, `description`, `body_html` (optional `tags`), and `faq` with `q_en`, `a_en`, `q_ar`, `a_ar`).
2. Link to other articles with `/<slug>` and to the tool with `/` or `/riyadh` etc.; the build rewrites them per language.
3. Run `node build_blog.js && node generate_cities.js`, then commit.

The first command also runs `build_pages.js` (widget, widget pages, shared header and footer, versioned links to `site.css` and the scripts). Run the same two commands after any change to `site.css`, `app.js`, `core.js`, `sky.js`, `translations.js`, `layout.js` or `content/templates/embed.html`, so visitors get the new files.

The build writes `blog/`, `ar/blog/`, `sitemap.xml`, the article list in `llms.txt` and the latest-articles block on the home and city pages.
