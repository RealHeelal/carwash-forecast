# Car Wash Forecast

Static site for carwashforecast.com, hosted on Vercel. No dependencies; generated pages are committed.

After any change run `node build.js` and commit the result.

| Edit this | To change |
|---|---|
| `site.css` | the look of every page (the widget has its own styles) |
| `layout.js` | header, footer and head of the generated pages; the logo, the road scene and the article pictures; `AD_UNITS` for fixed ad places |
| `glass.js` | the windshield: which dirt the weather leaves and how far the wiper goes |
| `DESIGN.md` | the design rules (colours, type, spacing, motion). Read it before changing the look. Not published: see `.vercelignore` |
| `index.html` | the home page, and the template for the city pages |
| `app.js` | what the home and city pages do |
| `score.js` | forecast loading and the wash score, shared by the site and the widget |
| `translations.js` | interface text in six languages, city names |
| `generate_cities_data.js` | the list of city pages |
| `content/articles/` | blog articles (see the README there) |
| `content/pages/` | about, contact, privacy, terms |
| `build_pages.js` | the widget page (`/widget`, `/ar/widget`) |
| `widget.js` | the widget builder on that page |
| `content/embed.html` | the widget itself (`/embed`) |

Generated, don't edit: city pages, `blog/`, `ar/`, `about.html`, `contact.html`, `privacy.html`, `terms.html`, `widget.html`, `embed.html`, `cities.js`, `sitemap.xml`.

## Widget address

`/embed?city=riyadh&lang=ar&size=card|bar|week&theme=color|light|dark`, or for any place `/embed?lat=18.22&lon=42.51&name=Abha&cc=SA&lang=ar`. These addresses live in other people's websites: keep them, and the heights in `widget.js`, working. `vercel.json` lets only `/embed` be framed by other sites.
