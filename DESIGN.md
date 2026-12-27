---
name: Car Wash Forecast
direction: الزجاج الأمامي (The windshield)
colors:
  primary: "#222927"        # dashboard: the dark ground, solid text, solid buttons
  secondary: "#ff8a3d"      # the one main action on a screen, the best day
  on-secondary: "#1b2220"
  text: "#1b2220"
  text-2: "#4c5653"
  text-3: "#66706c"
  field: "#7d8884"          # input borders, 3:1 on white
  line: "#d3dad7"
  sunk: "#e9efed"
  bg: "#ffffff"
on-dash: ["#f2f4f1", "#b5c0bb", "#46514d"]   # text, supporting text, rule on the dashboard
gauge: { clear: "#dfeceb", dust: "#c2985c", water: "#84969e", frost: "#6f838d" }
verdict:                    # wash states, text on light / text on dark
  yes: ["#1a6b50", "#8fd9ba"]
  caution: ["#7a5200", "#f2cf7a"]
  wait: ["#97400f", "#ffb489"]
  no: ["#a3281c", "#ffa79d"]
film:                       # what the weather leaves on the glass, light / dark
  dust: ["#c2985c", "#6e5531"]
  water: ["#84969e", "#3d4e56"]
  frost: ["#f6f9fa", "#5b6b73"]
  mist: ["#cfdadb", "#4b5a5e"]
type: { family: "Readex Pro", license: "SIL OFL 1.1", weights: [400, 500, 600, 700] }
space: [8, 16, 24, 32, 48, 64, 96]
radius: { control: 6px, panel: 8px, pill: none }
---

# DESIGN.md

Working notes for whoever edits this site next. Not a page: `.vercelignore` keeps it out of the deploy.

## The idea

The visitor sits behind the wheel. The weather is on the windshield, and the wiper has cleared as much of it as today's score allows. What is still on the glass is the reason to wait.

Three numbers draw the picture, and nothing in it is decoration:

| Drawn | From |
|---|---|
| Angle swept by the wiper | today's score, 0 to 100 |
| What covers the glass | the main cause: frost, water, dust or mist (`filmOf` in `glass.js`) |
| How thick it is | the reading itself: dust in µg/m³, rain or humidity in % |

`data-scene` on the hero sets what is outside (clear, dust, rain, fog, snow, heat); the tokens are at the top of `site.css`. Article pictures (`art` in `layout.js`) use the same shapes with `data-film`.

Under 60 the blade stops where the score stops. At 60 and above it finishes and parks. The sweep starts where reading starts: from the right in Arabic, from the left elsewhere.

The same half circle, small, is a day in the week, the logo and the widget. Do not add a second motif.

## Colour

- **Primary** `#222927` is the dashboard. It grounds the first screen and closes the page. Solid buttons outside the dashboard use it.
- **Secondary** `#ff8a3d` marks one thing per screen: the main action. In the week it marks the day to wash. Never body text on white (2.3:1), never a background for a section.
- **Greys** are three: text, text-2 for supporting copy, text-3 for metadata at 16px or more.
- **Verdict colours** are for state words only (Low, High, a logged score). They never fill the hero, a button or a section. A state is always also a word or a number.
- **Share picture** (`scoreCanvas` in `app.js`): 1080 by 1350, the same windshield and dashboard as the first screen, with today's readings and the week. Shown in the share dialog before it is sent.
- **Score scale** (`#scale`, under “Why this score”): one half circle in three parts, wait, care, wash, with today's wiper on it.
- **Failure**: the sentence takes the verdict's place with one way on (try again, or city search), and city links fill the place kept for the best time. Loading, answer and failure keep the same heights.
- **Film colours** belong to the glass, the week, the widget and article headers. They mean weather.
- Links are text colour with an orange underline.

No gradients, glow, blur or shadow. The one exception to flat colour is the grain in the film, because dust has grain.

## Type

One family, Readex Pro, for Arabic and Latin, self-hosted in `fonts/` as one variable file per script. Weight and size make the hierarchy.

| Role | Size | Weight | Line height Latin / Arabic |
|---|---|---|---|
| Verdict | clamp(56, 7.6vw + 26, 144); French, German, Spanish and Turkish stop at 88 | 700 | 1.05 / 1.3 |
| Page title | clamp(32, 4vw, 56) | 600 | 1.15 / 1.4 |
| Section title | clamp(24, 2.4vw, 32) | 600 | 1.25 / 1.45 |
| Item title | 18 to 20 | 600 | 1.4 / 1.6 |
| Body | 17 | 400 | 1.65 / 1.85 |
| Small | 15 | 400 | 1.5 / 1.7 |

Nothing under 13px; the smallest is a day name on a phone. Measure stays under 68 characters. Arabic never gets letter-spacing, at any size. Latin gets -0.03em on the verdict only.

## Space and shape

Steps of 8: 8, 16, 24, 32, 48, 64, 96. Sections are 96 apart on desktop, 64 on phones. Content is 1200 wide with gutters of 16 to 48.

Corners: 6px on controls, 8px on panels that float or hold a frame. Bands, lists and the glass have none. No card inside a card; lists are rows with a hairline.

## Components

| Component | Rest | Hover | Pressed | Focus | Other |
|---|---|---|---|---|---|
| Main action | orange, dark text, 52 high | lighter orange | down 1px | 3px ring, 3px off | one per screen |
| Solid button | primary, white text, 48 | lighter primary | down 1px | ring | |
| Quiet action | text with underline, 44 high | thicker underline | | ring | sits beside a button instead of a second button |
| Field | white, 1px `field`, 48 high, 16px text | | | ring | error is a sentence under the field |
| Choice | 48 high, 1px border | sunk | | ring | selected is primary with white text |
| Row link | hairline above, title 600 | underline | | ring | |
| Question | row, chevron | | | ring | open turns the chevron |

**First screen states.** *Loading*: a neutral film, the wiper sweeping, the message in place of the verdict, the week as empty half circles, so nothing moves when data lands. *No location*: a sentence, and the city search opens. *Weather down*: the sentence and Try again as the main action. *Old forecast*: the verdict stays and a note says so. *Long place name*: wraps, never cut, and the glass grows.

If the blade would cross the words, the words step aside on wide screens and the arc shortens on narrow ones (`place` in `glass.js`).

## Motion

One moment: when the forecast lands the wiper clears the glass once, 0.6 to 1.1 s, ease in and out, then stops. It runs again only for a new place. While loading it sweeps on a slow loop.

Everything else is a response to a press: 120 to 180 ms, colour or 1px of travel. No scroll reveals, no counters, no parallax. With `prefers-reduced-motion` the glass is drawn in its final state and nothing moves. Hover styles sit inside `@media (hover: hover)`.

## Right to left

Arabic is the first layout, not a mirror. Use logical properties only. Mirrored: wiper direction, week order, chevrons that mean "next". Not mirrored: clock times (`18:00–20:00`, isolated left to right), units, the road. In an Arabic sentence a range is written out: من 18:00 إلى 20:00. Numbers are Latin digits, as in the rest of the site.

## Dark theme

The same drive at night: night sky, the road lit by headlights, a film dark enough for light text. Orange stays the same. Check that text passes 4.5:1 on both sides of the wiped edge.

## Ads

AdSense runs as before. A manual unit goes only through `adSlot()` in `layout.js`, which holds its height before the ad loads. Never next to a button, inside the first screen or inside the widget.

## Never

Traffic-light backgrounds, cartoon cars, three equal cards, icon tiles, pills, eyebrows above headings, two solid buttons side by side, everything centred. Only the verdict is centred, because it sits on the wiper's axis.
