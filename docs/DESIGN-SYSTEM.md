# aipolicy design system — working notes

Short and practical. It describes what the site already does, so new pages look like the existing ones.
Content rules (pre-launch tense, "100+" = jurisdictions in scope, labelled sample data, sourced case studies,
the Advisory/Research firewall) are in `CLAUDE.md` and always come first.

## Colour

| Token (`site/src/styles/global.css`) | Value | Use |
|---|---|---|
| `--paper` | `#F6F3EC` | Page background |
| `--paper-2` / `--paper-3` | `#EFEAE0` / `#EDE8DB` | Alternate section background / footer |
| `--ink` | `#161A22` | Headings, primary buttons, dark bands |
| `--body` / `--muted` | `#3A3F4B` / `#4A4F5C` | Body text / secondary text (both pass 4.5:1 on paper) |
| `--rule` | `#DCD6C8` | 1 px borders and dividers |
| `--red` / `--red-hover` | `#B23B2E` / `#8E2E24` | The accent: links, one primary action per view, current-page underline |
| `--red-on-dark` | `#E8785A` | The accent on ink backgrounds |
| `--teal` / `--brown` | `#2F5D62` / `#7A5C3E` | Intelligence Hub / Research accents (2–3 px top or left border, small labels) |
| Registry accent | `#8E2E24` | Same use as above |

Dark bands: background `#161A22`, body `#C9CDD6`, muted `#A8AEBA`, rule `#2A2F3A`.
The accent is for emphasis and for the one primary action; it is never a background for large areas.

## Type

- **Sora** (self-hosted, 400–800) for everything on the main site. Headings 700–800.
- **Source Serif 4** only inside AIPolicy News and AIPolicy Weekly (`news.css`, `weekly.css`).
- Mono labels: `'SF Mono','Roboto Mono',monospace`, 10.5–11.5 px, letter-spacing 0.1–0.12em, uppercase. Use for
  small technical labels and footnotes, not for body text.

| Role | Size | Notes |
|---|---|---|
| Home headline | `clamp(34px, 5.6vw, 68px)`, 800, −0.03em | Home only |
| Page headline (h1) | `clamp(30px, 4.4vw, 52px)`, 700, −0.022em, line-height 1.06 | `.ph__title`; `--sm` variant tops out at 42 px |
| Section heading (h2) | `clamp(22px, 2.9vw, 32px)`, 700, line-height 1.14 | |
| Block heading (h3) | 17–20 px, 700 | |
| Lede | 16–18 px (home up to 20 px), line-height 1.6 | max 60 characters per line |
| Body | 14.5–16 px, line-height 1.55–1.65 | |
| Small / meta | 12–13.5 px | |

`text-wrap: balance` on headlines, `pretty` on paragraphs. One `h1` per page; headings never skip a level.

## Space and shape

- Containers: 1440 px (full pages), 1180 px (reading-width sections, home, Hub), 820 px (documents).
  Side padding 32 px, 20 px at ≤ 640 px.
- Section padding 52–80 px vertical; sections are separated by a 1 px rule or a change of background, not both.
- Grid gaps: 16 px between cards, 40–56 px between columns of text.
- Radius: 2 px on buttons and inputs; cards on the main site are square. The Hub uses 12–14 px on its white cards
  (its own frame) — do not mix the two on one page.
- Touch targets: at least 44 × 44 px (header icons, menu rows, footer links on phones, buttons 48 px tall).

## The hero rule

**A hero has at most four text elements: one headline, one short supporting line, and one or two actions.**

- No eyebrow, no badge row, no statistics, no back link, no footnote, no second paragraph in the hero.
- Status that a rule requires ("in development", "in build") goes **in the supporting line** as plain words, or in
  a note directly under the hero — never as a badge stack.
- Whatever is displaced moves to the top of the page body: a facts strip (`.ph-facts`), a status note
  (`.ph-note`), or an opening paragraph with the old kicker as its label.
- One visual beside the text is allowed if it is decorative (`aria-hidden`) and carries no text.
- Functional controls (the Hub's search field and section navigation, the News masthead navigation) are not counted.
- Mark the hero with `data-hero` so the verification script counts exactly what readers see.

Markup:

```html
<section class="ph" data-hero>
  <h1 class="ph__title">Headline</h1>
  <p class="ph__lede">One supporting line.</p>
  <div class="ph__actions">
    <a class="ph-btn ph-btn--ink" href="…">Primary action</a>
    <a class="ph-btn ph-btn--ghost" href="…">Second action</a>
  </div>
</section>
```

Variants: `ph--split` (text + one visual), `ph--narrow` (820 px documents), `ph--center`.
Buttons: `ph-btn--primary` (accent; at most one per view, and the header already has one), `ph-btn--ink`,
`ph-btn--ghost`.

## Navigation

- Header (`Header.astro`, data in `content/navigation.json`), as built today: Home · Services (with a menu for
  Registry, Research, Intelligence Hub, Advisory) · Alignment · About · Contact, the account entry and the
  "AI Policy News" button. The five-pillar header tried in November 2026 was reverted outside the Intelligence Hub.
- ≤ 860 px: the items move into a disclosure menu.
- Footer: brand blurb · Initiative · Resources · Newsletter sign-up · legal row.
- The current page is marked with `aria-current="page"` and a 2 px accent underline.

## Patterns

**Sequence / diagram** (home "Five pillars"): numbered nodes on paper cards with a 3 px accent top border, joined
by thin arrows; the hand-over is written in words next to the arrow. Built in HTML and CSS as an ordered list so it
reads correctly without the drawing. No icons, no illustrations.

**List block** (home live blocks): a heading on a 2 px ink rule with an "All …" link on the right, then rows
separated by 1 px rules: meta line (12.5 px), title (16 px, 600), source line.

**Empty and not-connected states:** a dashed box (`1px dashed #C9C2B2`, background `#FBFAF6`) with one bold line
saying what is missing and one line saying when it will appear. Use the section's own wording
(`content/news/ui.json`, `content/hub/ui.json`, `content/weekly/ui.json`). Never invent placeholder items; sample
data must be labelled as sample.

**Cards:** on the main site, a 1 px rule border, square corners, optional 2–3 px accent top border; hover lifts by
3 px with `0 16px 32px rgba(22,26,34,.1)`. In the Hub: white, 12–14 px radius (`.hb-card`, `.hb-rec`, `.hb-tile`).

**Tables** (`.hb-table` inside `.hb-table-wrap`): left-aligned, 14 px, uppercase 12 px sticky header on
`#FBFAF6`, row rules `#ECE8DE`; the wrapper scrolls sideways on phones, the page never does.

**Filters** (`.hb-filters`, `.hb-field`): one white bar above the results; each control has a visible label above
it, is at least 42 px tall, wraps to full width on phones; filter state is written to the URL.

**Status** (`.hb-status--pre|adopted|applies|ended|other`): a labelled pill, always with text, never colour alone.

**Dark band** (home "report" band, footer status): ink background, one heading, one line, one accent button.

## Charts (conventions already used in the Hub)

- One hue per chart. Bars for one magnitude per category use a single colour and no legend; the title names the
  series.
- Ordinal data (the map's development stages) uses one blue ramp, light → dark: `--s0 #E4E0D6` (no data),
  `--s1 #86B6EF`, `--s2 #3987E5`, `--s3 #1C5CAB`, `--s4 #0D366B`. "No verified information" is the neutral
  `--s0`, never the lightest blue.
- The accent red is reserved for "major" markers and alerts, not for series.
- Every chart has a text alternative (table or list) and a visible legend when there is more than one category.
- Every number links to, or names, the records it was counted from; sample data carries the label
  "sample shapes, not live data".
- Timelines: a 2 px vertical rule with 10 px dots; "major" events use the accent dot.

## Do / don't

Do
- Say what a thing is in plain words before saying why it matters.
- Keep one primary action per view.
- Write status in words ("in development", "in build").
- Give every claim its source and every sample its label.
- Test at 375 px: no horizontal page scroll, targets ≥ 44 px, focus visible.
- Respect `prefers-reduced-motion`: no auto-rotation, no looping animation.

Don't
- No gradients for decoration (flat paper and ink; existing product visuals such as the app band are the exception,
  not the model).
- No generic AI imagery (robots, brains, glowing networks, stock "data" art).
- No stacked promotional badges, pulsing dots or counters that animate up.
- No carousels for content that must be read (sources, legal notes).
- No second accent colour for emphasis; no accent-coloured large backgrounds.
- No new fonts, no web requests to third parties for assets.

## Where shared styles live

| File (`site/src/styles/`) | What |
|---|---|
| `global.css` | Tokens, focus outlines, skip link, reduced-motion and print rules, app-shell rules |
| `hover.css` | Hover states for the pages that still use inline styles |
| `hub.css` | Intelligence Hub frame, cards, tables, filters, status pills, timeline, chart ramp |
| `news.css`, `weekly.css` | AIPolicy News and AIPolicy Weekly |
| `survey.css`, `experiment-runner.css` | Report form and experiments |
| `components/Header.astro`, `Footer.astro` | Their own scoped styles |

Many static pages still carry inline styles from the original design references.

## Design pass (1 Dec 2026): the drawing language, as components

The architecture drawings' language (ink on paper, red annotations, peelable layers, follow one record) is available
to every page as components. Prototypes and reasoning: `design/design-pass/`. Wording of the home page and the
Blueprint: `docs/WORDING-PACK-DESIGN-PASS.md` (DRAFT).

**Files**

| File | What |
|---|---|
| `site/src/styles/ds.css` | The added tokens and every `ds-` class. Loaded by the components; safe next to any page CSS |
| `site/src/components/ds/` | The components (`index.js` exports all of them) |
| `site/src/components/ds/enhance.js` + `DsRuntime.astro` | Behaviour, once per page: `<DsRuntime />` |
| `site/src/components/ds/blueprint/` | The Blueprint: `layout.js` (geometry, frames), `draw.js` (SVG at build time), `client.js` (motion), `Blueprint.jsx`, `BlueprintRuntime.astro` |
| `site/src/components/ds/charts.js` | Chart primitives that return SVG strings (`hbars`, `cols`, `dots`) |

**Tokens added to `global.css`'s** (in `ds.css`): `--sheet` `#FDFBF7` (drawing surface), `--grid` `#E6E0D2`, `--rule-2`
`#BDB6A6`, `--amber` / `--amber-wash` (held in review), `--red-wash`, `--teal-wash`, the chart palette `--c1` `#00707B`,
`--c2` `#B23B2E`, `--c3` `#B47A12`, `--c4` `#3B66B0`, `--c-other` `#8C8577`, `--c1-light`; motion `--e-out`, `--t-fast`
160 ms, `--t-med` 320 ms, `--t-slow` 600 ms; the label floor `--ds-label` (12 px, 13 px at ≤ 760 px); `--ds-mono`.

**Rules**

- **Labels: never under 12 px on desktop, 13 px on phones.** Use `var(--ds-label)` for mono labels. In a drawing the
  floor is in rendered pixels: choose the font size in drawing units for the width the drawing is shown at
  (`blueprint/layout.js` shows how; `charts.js` takes the shown width as `W`).
- **Server first.** A drawing or chart is written as SVG at build time (a pure function that returns a string, inside
  a component rendered without a client directive). JavaScript only adds motion and interaction.
- **Complete at rest.** Without JavaScript, with `prefers-reduced-motion` and in print, everything is visible: hidden
  layers are shown one under the other, steppers read as numbered lists, reveals are already in place.
- **Motion** changes `transform` and `opacity` only, stops off screen and in a hidden tab, and can be paused.
- **Status:** `<StatusChip />` says Live. There is no other status; what is not live is not shown (or, inside a
  drawing that must show the structure, is an outline without a status).
- **No sample data** in a production build. A figure without data is left out.

**Components** (`import { … } from '../components/ds/index.js'`)

| Component | Use |
|---|---|
| `StatusChip` | The Live chip (`onDark`, `live={bool}`) |
| `KeyLabel`, `Tag` (`evidence`), `Quote` (`cite`, `lang`) | Red mono eyebrow; small tag / evidence class; the exact words of a source |
| `Sheet` (`grid`, `pad`, `as`) | The framed drawing surface a record or chart sits on |
| `TitleBlock` (`title`, `tag`, `cells`) | The title block of a sheet: what it is and its facts |
| `Stamp` (`title`, `lines`, `tone`) | A dated mark on a sheet |
| `DimensionLine` | A measured span with its label |
| `Callout` (`n`, `title`, `lead`), `NumberMarker` (`n`, `anchor`), `Tick` | A numbered note and the point it belongs to |
| `LeaderLines` | Wraps callouts and their sheet; lines are drawn in the browser between `data-lead` and `data-anchor`. Set `--ds-leaders: off` on it under about 1100 px: the numbers then carry the link |
| `PeelLayers` + `PeelPanels` | "Peel a layer" buttons and the notes of each layer; emits `ds:peel` |
| `Stepper` | "Follow one record": steps, range input, previous / next; emits `ds:step`; `el.dsStep(i, { silent })` |
| `Figure` (+ `Headline`, `Legend`, `Chart`, `DataTable`, `MethodSheet`) | The figure frame: number, title, headline figure, Chart / Table / Method as layers; emits `ds:tab` |
| `Term`, `Defined`, `PlainWords` | Tap-to-define glossary words; the "In plain words" box of a page (`page` = key in `plain-words.json`) |
| `Blueprint` (`variant="compact" | "expanded"`, `stepper`, `peel`) | The building. Needs `<BlueprintRuntime />` for motion |

`data-ds-reveal` on any element gives it the reveal on scroll (only when it starts below the fold).
Islands that render ds markup later call `window.dsEnhance?.(element)` for reveals, leader lines and steppers; clicks
and keys are delegated from the document and need nothing.


### Part 2 (1 Dec 2026): record sheets, the Assay, methodology blocks

| File | What |
|---|---|
| `site/src/components/ds/record/RecordSheet.jsx`, `model.js`, `site/src/styles/ds-record.css` | The record as an annotated sheet, for every database record page; `ObservationNotes` is its compact form |
| `site/src/components/ds/assay/` (`draw.js`, `Assay.jsx`, `client.js`, `AssayRuntime.astro`) | The Assay (concept A): the route of one record, SVG at build time; the browser moves the ring |
| `site/src/components/ds/method/MethodologyBlock.astro`, `pages.js`, `site/src/styles/ds-method.css` | The ten-section methodology block of a database, observatory or tool; which page shows which block |
| `site/src/pages/how-we-verify.astro` | "How we verify" |

| Component | Use |
|---|---|
| `RecordSheet` (`dataset`, `id`, `title`, `sources`, `quote`, `date`, `changes`, `version`, `publishedAt`, `updatedAt`, `lastChecked`, `cite`, `page`, `api`, `corrections`) | Wrap a record page's existing layout: it becomes the sheet. Put `data-anchor="source" \| "quote" \| "date"` on the existing elements, and `data-rs-plain` on what the sheet replaces (the page's own cite, history and evidence boxes). Inside a Preact island; it loads `enhance.js` itself |
| `ObservationNotes` (`notes`, `dataset`, `id`) | The same notes as a folded numbered list, for one value among many (governance observations) |
| `Assay` (`id`, `stepper`) + `<AssayRuntime />` | The drawing; follows the `Stepper` named by `stepper`. `[data-as-artifacts="#stepper"] > [data-i]` are per-step panels, `[data-as-cards="#stepper"] button[data-i]` step cards |
| `MethodologyBlock` (`block`, `words`, `as`) | `block` = key of `content/methodology/<key>.json`; `words` = key in `plain-words.json` whose terms are tap-to-define (default: the block's key) |

**Rules of the record sheet** (`record/model.js`; DECISIONS.md, 1 Dec 2026, truthful verification wording)

- A note states only what the API records for this one record: the record's own payload (sources, quotation, dates,
  changes) and `GET /v1/records/:dataset/:id/meta` (evidence class, verification dimensions, approval basis, stored versions).
- A check appears with a tick only when it is recorded. What is not recorded is listed as "not recorded".
- The approval basis is the stored one (`provenance.approval_basis`, else the `human_review` dimension): a person, the
  owner's bulk decision of 24 Nov 2026, the AI-checked first release, bulk publication, taken as declared, or not recorded.
- The quote note exists only when the record has a quotation.
- One DOM, two views: "Plain page" shows the existing layout unchanged; the choice is kept on the device.
- Under 1100 px, in print and without JavaScript there are no leader lines: the numbers on note and point carry the link.

### Design pass, part 3 (1 Dec 2026): matrix and observatory template

No ds component was changed. Page-level files that use them:

| File | What |
|---|---|
| `site/src/components/provisions/ProvisionMatrix.jsx`, `marks.jsx`, `site/src/styles/provisions-ds.css` | The AI Law Provision Matrix: marks (shape carries the value), Compare drawn on the matrix, comparison sheet, cell detail (bottom sheet on phones), "Compare definitions", general laws as their own labelled group with a filter |
| `site/src/pages/ai-law-provisions/methodology.astro`, `components/provisions/MethodDetail.astro`, `MethodFigures.jsx` | The matrix methodology page (ten sections, native `<details>`), with three worked examples as ds `Figure`s counted from the live data |
| `site/src/components/arms/obs/Figures.jsx` | A key question of an observatory as a ds `Figure`: headline number, chart with annotations from the data, Chart / Table / Method layers. `bars` and single-series `columns` charts use `charts.js`; other kinds keep their own drawing inside the frame |
| `site/src/components/arms/obs/MethodLayers.astro`, `Details.astro`, `site/src/styles/observatories-ds.css` | The method of an observatory as five peelable layers (ds `PeelLayers`), from `content/methodology/<key>.json`; passed to the island as the `method` slot, so it is static HTML |

Patterns worth reusing: a chart inside an island is drawn at the measured width of its container (`useWidth` in
`Figures.jsx`), so the 12 / 13 px label floor holds at every width; a grid that holds a `Figure` needs
`grid-template-columns: minmax(0, 1fr)`; an arrow-key grid keeps one cell in the tab order by setting `tabindex` in the DOM.

### Design pass, part 4 (1 Dec 2026): Research & Analysis, News & Publications, About, Advisory, Press, admin

No ds component and no line of `ds.css` was changed. Page-level files that use them:

| File | What |
|---|---|
| `site/src/components/analysis/AnalysisShell.astro` (`tool`, `methodology`), `site/src/styles/analysis-ds.css` | The frame of a Research & Analysis tool: "In plain words" (`plain-words.json` `research-<tool>`), the tool, then its `MethodologyBlock` "one layer down"; slots `before` and `after`; the label floor for the tools' own small text |
| `site/src/components/analysis/{Compare,Trends,Timeline,Signals}.jsx`, `lib.jsx` (`FG`, `useWidth`) | Each result is a ds `Figure` with a headline number and Chart / Table / Method layers. Trends and Signals charts are drawn at the measured width; Signals uses `charts.js` `cols` |
| `site/src/pages/research.astro`, `research/method.astro` | The arm page (plain words, the "how the tools read the record" strip, Live chips, the link to the matrix); the method page (nine rules on one sheet, `PeelLayers` over the four tools' methodologies) |
| `site/src/components/news/NewsDigest.jsx`, `site/src/styles/news-ds.css` | The daily top five as an annotated front page: `TitleBlock` (day, sources read, published, rule version: all from the API), notes A and B (`Callout`, `NumberMarker`), sources per story, "Also reported by" shown. Rendered at build time when `NEWS_BUILD_API` is set |
| `site/src/components/about/Firewall.astro`, `site/src/styles/firewall.css` | The firewall as a plan drawn in HTML (two rooms, the wall, what may cross), optional `rules` as numbered notes. Used on /advisory/, /services/ and About section 09 |
| `site/src/components/about/HowBuilt.astro` | About: the expanded `Blueprint` (static), a title block, the ds Live chip instead of the page's own |
| `site/src/components/ds-pages/BrandBlock.jsx` | `TitleBlock` with the wordmark as its title, for `.astro` pages |
| `site/src/pages/press.astro`, `publications.astro`, `advisory.astro`, `services.astro` | "aipolicy in brief" sheet; plain line and Live chips; title block, Live chips and the firewall; the firewall |
| `admin/src/ui.jsx` (`SheetBlock`, `FigFrame`, `PageHeader` `eyebrow` / `block`), `admin/src/styles.css` (`dx-` classes) | The admin's own light version: title block, mono eyebrow, counts in a figure frame, "Update due" / "Up to date" chips. Presentation only |

Things learned, worth knowing before the next page:

- **An element passed as a prop from an `.astro` file does not reach a Preact component as an element.**
  `<TitleBlock title={<Brand />} />` written in `.astro` renders an empty title (and `brandify()` prints
  `[object Object]`). Use `BrandBlock`, or build the element inside a `.jsx` component. `MethodologyBlock.astro` has
  this fault today: its title block shows no wordmark (part 2's file; reported, not changed here).
- **A chart inside an island that draws after its data has loaded needs a callback ref** to measure its width
  (`useWidth` in `analysis/lib.jsx`): with a plain ref the element does not exist when the effect runs.
- **A drawing that must stay readable on a phone can be HTML.** The firewall and the "how the tools read the record"
  strip are grids with CSS lines: every label is real text at the label floor, and they need no second drawing.
- A wide ds drawing in a narrow column (About's 1180 px column) must be let out to the width it was drawn for, or its
  labels fall under 12 px (`.hb__draw` in `HowBuilt.astro`).

