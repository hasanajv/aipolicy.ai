# Polish pass across the public website (2 Dec 2026)

Owner delegation of 2 Dec 2026: "improve and change whatever you think is needed." A focused design pass so the main
pages look like the home page, follow the laptop and PC sizing standard of `docs/SIZING-AUDIT-2026-12-02.md`, and lose
a few small defects. CSS and layout only: no data, feature or structure changed, and one wording fix (a capital letter,
below). Nothing the owner rejected was brought back (no world map, no pricing, no search icon on Home, captions stay off,
no wordmark in the hero, no "On the record" on Home). The film's monitor and phone frame (`components/home/HeroFilm.astro`,
`styles/hero-film.css`) were left alone: another designer is redesigning them.

Pages checked: Home, /databases/, the AI Enforcement & Litigation Tracker with its full explorer, /observatories/ and the
AI Risk observatory (with its Explore records tab), the AI Law Provision Matrix and its Deadlines for governments page,
/news/, /ask/, /about/, /report-bias/, the header and the footer; also Contact, Services, Research, the Bias Registry,
the Incident Map, the Algorithm Register, Law & Standards, Governance Implementation, Glossary, Advisory, Press,
Methodology and the other database pages for overflow.

## 1. One page column for the whole site (sizing standard)

**Before.** Every family of pages had its own width: Home 1320, the database and observatory overview pages 1440, the
Provision Matrix 1244, the Hub database pages 1180, News 1304, About 1504, the header and footer 1440. On a 1920 screen
the logo, the page titles and the footer started at five different left edges (240, 272, 332, 370, 394 points).

**After.** One column for every page: 1320 wide including its 32-point margins, centred. The header, each page's title
and content, and the footer now start at the same left edge as Home's sections (332 at 1920 × 1080, 55 at 1366 × 768).

- `styles/global.css`: two tokens, `--page-max` (1320, the outer width) and `--page-in` (1256, the content width).
- Used by: the header bar and the footer, `.ds-wrap` and `.ds-wrap--r` (design-system pages, the Provision Matrix and its
  sub-pages), `.arm-wrap` (Databases, Observatories, every observatory, Research), `.hb-wrap` (every Hub database page;
  its margins are now 32 like the others, 16 on phones as before), News (`--np-max`), About (also "How aipolicy is
  built" on About and its wide drawing), Contact, Services, Research, the Bias Registry page, its statistics and the
  Incident Map overview. The Matrix's figure block and column widths follow the same token.
- The narrower reading pages (the report form, Glossary, the Research Lab study pages) keep their reading widths.

## 2. Page titles that grow with the screen

**Before.** Page titles had fixed or unrelated sizes: 40 on Databases, Observatories and every observatory; 50 on the
Matrix at every laptop size; 46 on About; 24 on every Hub database page, even on a 1920 screen.

**After.** One fluid size for page titles, `--h1-page` = 28 on phones → 40 at 1366 → 43 at 1536 → 49 at 1920, never above 50
(Home's hero stays larger, 46–56, as the sizing audit set it). Used on Databases, Observatories, every observatory and
Research page (`ArmHero`), the Matrix and Deadlines for governments, About and the Hub landing page. The compact title of
the Hub database pages grows from 24 to 30 between laptop and PC (22 on phones, as before). Titles also balance their
lines (`text-wrap: balance`), so "Eleven open databases, in five groups." breaks into two even lines on a wide screen.

## 3. First screen at 1366 × 768 and 1536 × 864

Measured in a real browser window (1366 × 657 and 1536 × 754, after the browser's bars):

| Page | Before | After |
|---|---|---|
| /databases/: the red button ends at | 400 | 381 (1366), 390 (1536) |
| AI Risk observatory: the four tabs end at | 609 | 592 (1366), 600 (1536) |
| Provision Matrix: "Explore all records" ends at | 550 | 516 (1366), 519 (1536) |

The top padding of the overview pages (`.arm-hero`) now follows the window height, 32 to 56, like Home's hero. At 1920
the pages no longer leave a wide empty band on each side of a narrower column.

## 4. Buttons, corners and empty states

- **Buttons.** The red and dark buttons of the overview pages (`.arm-btn`, e.g. "Report AI bias — 3 minutes" on
  /databases/) are now the same button as Home's hero: 14.5 bold, 46 high, flat. The heavy coloured shadow under them is
  gone. "Explore all records" (the explorer's entry button) is 14.5 like them.
- **Corners.** The full explorer used rounded 6–8 point corners on its buttons, fields, cards, chart frame and the
  "Explore all records" button, while the rest of the site uses square 2-point corners. They are now 2 points (the
  phone filter sheet keeps its rounded top, as a sheet).
- **Empty states.** The explorer's "no records" message was plain text on the page; it now uses the site's one empty-state
  frame (dashed rule on paper, muted text), as on the observatory and Hub pages.

## 5. Small defects fixed

1. **Phone architecture drawing (Home, 390 wide).** In "What you can use", "Data & API" and "Countries" touched the
   dividers of their cells (a 13-point label in a 68-point cell). On phones the inner dividers now stop under the icons,
   so each label has open space, and "Countries" is set flush right inside the outer wall
   (`components/ds/blueprint/draw.js`; the wide and tablet drawings are unchanged).
2. **/observatories/ scrolled sideways on phones and tablets.** At 390 the page was 445 wide and at 768 it was 798 wide:
   the line at the foot of each observatory card ("Latest activity … · Explore all records → · Open the observatory →")
   could not wrap. The card grid now lets its cards shrink and the foot line wraps (`styles/observatories.css`).
3. **Observatory breadcrumb.** It read "All observatories /" and stopped. It now ends with the page's own title
   ("All observatories / AI Risk Intelligence Observatory"), as the Matrix's breadcrumb does; the same component gives the
   Research tools pages "Research & Analysis / [tool]". No new words: the title is the page's existing title.
4. **Footer on phones.** The footer links were rows of about 24 points, hard to tap. On phones each link now has a
   finger-sized row (about 35 points).
5. **"Report AI Bias"** in the footer and on the Contact page was capitalised differently from everywhere else; now
   "Report AI bias" (recorded in `docs/WORDING-PACK-LAUNCH.md`).

## 6. Focus outlines on custom controls

- Sliders (`input[type=range]`, e.g. the "follow one record" stepper on Home and the study scales) had their focus
  outline removed by the global field rule; they now keep the red outline (`styles/global.css`).
- Chart marks with a tooltip in design-system charts (`.ds-chart [data-tip]`) only darkened slightly on focus; they now
  also get an ink outline stroke (`styles/ds.css`).
- The hit areas of the database charts (`.dv-hit`) had no focus mark at all; they now get a red stroke
  (`styles/dbviz.css`).
- Checked and left as they were (they already show focus): the card links (their card is outlined), the explorer, the
  Ask aipolicy chat, the observatory charts, matrix cells and value charts.

## 7. Performance basics

- **Fonts.** The site preloaded Sora 400 and 700. The menu (500) and the page titles and Home heading (800) are also in
  the first screen, so 500 and 800 are now preloaded too (`layouts/BaseLayout.astro`). Layout shift on Home with normal
  loading: before 0.0025 at 1366 and 0.0010 at 1920 (the menu moving when its font arrived); after 0.0000 at 1366 and
  1920, 0.0001 at 390 (the "good" mark is 0.1).
- **Images.** Every image on the pages checked has a width and a height or an aspect ratio: no change needed.
- **Home hero.** No layout shift from the hero itself; the film frame is out of scope for this pass (see above).

## 8. Checks

- Builds: launch (`PUBLIC_FEATURE_PROFILE=launch`, news design preview, as the preview bundle), pre-launch
  (`PUBLIC_FEATURE_PROFILE=prelaunch`) and the app (`PUBLIC_APP=1`). Each passes `check-public-build`,
  `check-no-internal` and `check-direction-words`.
- No horizontal page scroll at 390, 768, 1366 and 1920 on 21 pages (the list at the top, plus the database and Hub
  pages).
- Screenshots before and after at 1366 × 768, 1920 × 1080 and 390 × 844 of every page listed at the top, plus the
  explorer open on a database and on an observatory, in the working folder `polish/` (`before/`, `after/`,
  `before-x/`, `after-x/`); twelve key pairs in `polish/shots/`.

## Files changed

`site/src/styles/`: global.css, ds.css, arms.css, hub.css, news.css, observatories.css, explorer.css, dbviz.css,
provisions-ds.css, registry-stats.css, incident-map.css. `site/src/components/`: Header.astro, Footer.astro,
ArmPage.jsx, ContactPage.jsx, about/HowBuilt.astro, arms/ArmHero.astro, ds/blueprint/draw.js. `site/src/pages/`:
about.astro, registry.astro, research.astro, services.astro. `site/src/layouts/BaseLayout.astro`.
`site/src/content/navigation.json` (the capital letter). Not touched: home-ds.css, home-bg.css, HeroFilm.astro,
hero-film.css, any content other than the one label, any data.
