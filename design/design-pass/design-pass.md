# aipolicy platform design pass: prototypes and porting plan

Prepared 1 Dec 2026. Six standalone HTML prototypes that carry the language of the three architecture concepts (ink on paper, red annotations, peelable layers, follow one record) across the platform. Nothing in the repo was edited. All new wording is DRAFT for the owner.

Open any `*.html` in this folder (needs the `fonts/` folder beside it). Add `?still` to load the drawings paused.

| # | Page | File | What it prototypes |
|---|---|---|---|
| 1 | Home | `home.html` | Full composition |
| 2 | Database record | `record.html` | The record as an annotated drawing |
| 3 | Observatory template | `observatory.html` | Key questions, trackers, method as a layer |
| 4 | AI Law Provision Matrix | `matrix.html` | Matrix, compare overlay, one-cell zoom |
| 5 | How we verify | `method.html` | The Assay, following one real record |
| 6 | Design system sheet | `design-system.html` | Tokens, type, components, charts, motion, phone |

## What is real and what is sample

| Content | Status |
|---|---|
| Provision Matrix: 20 laws × 31 provisions, values, articles, quotations, notes | Real, from `api/data/law-provisions/release-1.json` and `release-2.json`; labels from `codebook.ts` |
| Record EN-F500A251 (fields, source, quotation, related case, change notes) | Real, from the Nov 2026 snapshot and the published record page |
| "Latest confirmed records" on Home | Real records, but a hand-picked selection; labelled |
| Observatory key questions | Real DRAFT questions from `api/src/modules/observatories` |
| Frontier, Safety, Geopolitics and Research counts; model tracker rows | Read off the 1 Dec review-preview screenshots, not from the API; labelled |
| Risk and Socioeconomic small multiples; disclosure matrix (Fig. 3) | Sample shapes; labelled |
| Today's top 5 | Sample headlines with "Publisher name"; labelled |
| Counts inside the Blueprint and Assay drawings (10 databases, 6, 4) | Sample, as in the concepts; labelled |
| Review-gate callout on the record page | The published date is real; who approved is a labelled sample shape |

## What was checked

| Check | Result |
|---|---|
| Layouts | 1440 and 390: no horizontal page overflow on any page. Wide tables scroll inside their own region |
| Console | No page errors on any page |
| Keyboard | Every control reached by Tab on all six pages had a visible focus ring (first 60 stops per page) |
| Reduced motion | Home and method load paused and complete; no reveal is left hidden |
| Motion | 60 fps in headless Chromium with the home drawings playing; only `transform` and `opacity` change per frame |
| Text size | No HTML text under 10.5 px. Drawing labels inherited from the concepts are still 8–9.4 px in places (13 on desktop home, 27 on phone home, 4 on method) |
| Chart palette | Run through the dataviz validator; results on the design system sheet |
| Contrast | Token pairs computed on the design system sheet; all text tokens pass 4.5:1 on paper |

Not checked: Firefox and Safari, a real screen reader, real touch devices, print. Contrast was computed for token pairs, not measured element by element. Faded (unselected) matrix columns are deliberately low contrast.

## 1. Home

**Changes against today**

| Today | Prototype | Why |
|---|---|---|
| Hero: old diagram of boxes, eyebrow, a long paragraph | Compact Blueprint; the framing one-liner; one film button "Watch: aipolicy in 2 minutes" opening a 16:9 slot | Owner decisions on the Blueprint, the film and the framing |
| No entry by audience | "Start here": six tiles drawn as doors A–F, each naming where it starts | Usability review, top problem 1 |
| No statement of what is different | "Why aipolicy": four points with small drawn glyphs, using the wording revised after the competitor check | Framing pack; competitor check |
| Architecture lives on a separate page | Expanded Blueprint with "peel a layer" and the eight-step "follow one record" stepper; the followed record gets a red ring and the others dim | Owner: C on home, with A's stepper |
| Status mix (Live / In build / Planned) | Everything drawn is Live. Alerts and Ask aipolicy are replaced on the terrace by Compare laws and Country pages; "Links" in the archive becomes "Versions" | "Everything visible is Live" |
| No featured content | Latest confirmed records, today's top 5, one matrix highlight with an exact quotation, six small multiples (one key question per observatory) | Owner: featuring and data storytelling; no mock data presented as live |
| Four arms as a list in the hero | Four cards with the one-line explainers and three working links each | Dividing rule; "four arms, one record" |
| Header button "Ask aipolicy" | Search icon and "Start here" | Ask is hidden until it operates |

On phones the hero drops the compact drawing (it appears once, lower, with the stepper), so Start here is reached within one scroll.

**Decisions needed from the owner**

- The drawing's gate label still reads "A person approves". The competitor check says this is not true of the first matrix release. Suggest "Review gate" alone, with the first-release sentence on the method page.
- "how to report harm" (public tile) and "the aipolicy monthly" (News arm) name features that are hidden until they operate. Both lines are from the framing pack; they need a pre-launch variant.
- "Teach or campaign" has no line in the framing pack; the one shown is new DRAFT wording.

## 2. Database record page

**Changes against today**

| Today | Prototype | Why |
|---|---|---|
| Record on the left, three small boxes on the right (evidence class, versions, cite) | The record is a sheet in the middle; six numbered notes sit around it with leader lines to the exact place they describe: source, exact quote, checks passed, evidence class, date basis, review gate | Makes "checked against its source" visible on the thing itself |
| Summary in template language | "In plain words" box first, key facts below | Two-level rule |
| Evidence class as a paragraph in a side box | A teal tag on the sheet, explained by its note | One place, one explanation |
| "Changes to this record" as a bullet list | Version history as a dated timeline, with the next monthly check as an open dot | Record change history |
| Cite box in the side rail | "Use it" block: citation with version, copy, BibTeX, JSON, CSV row, print | Cite this on every record |
| Related record as a plain link | Related card that says it is the same matter, recorded once | No repetition; cross-links |

An "Annotated / Plain page" switch folds the notes away for readers who want the page without the drawing. Under 1100 px the leader lines are replaced by the same number on the note and on the point.

## 3. Observatory template

**Changes against today**

| Today | Prototype | Why |
|---|---|---|
| Header with "In build" and a preview banner | Title block: collected monthly, last and next collection, checked by a person; Live chip; the dividing-rule line with a link to the databases | Live rule; dividing rule; visible last-updated |
| Key question boxes, some reading "Nothing collected yet" | Only questions with data are shown. Each is a numbered figure: headline number, chart, and Chart / Table / Method layers in the same frame | No empty promised features; method one layer down |
| Charts without notes | At most two annotations per chart in the drawing style ("Not stated ≠ closed", "Collection starts: earlier months are empty, not quiet") | The chart says how to read it and what it does not measure |
| Method as a text section | Five peelable layers (sources, inclusion rule, checks, review gate, update path), the same for every observatory | Quality rules (b) and (c), in the Blueprint's language |
| Tracker with a "Collected" badge on every row | Compact table: weights as a marked label, evidence tag, date in mono; sorted by date, never ranked | Published items only |

## 4. AI Law Provision Matrix

**Changes against today**

| Today | Prototype | Why |
|---|---|---|
| Every cell is a coloured pill with a word | Every cell is a mark: filled circle, half circle, small ring, dash, question mark. All 20 laws fit in 1180 px without scrolling | Shape carries the answer; the whole matrix reads at a glance |
| Compare is a separate tab that leaves the matrix | Compare is drawn on the matrix: pick up to four laws by their column heads; chosen columns get an ink frame and a letter, rows that differ get a red band and a red line between the chosen laws, the rest fade, and the margin carries "24 of 31 differ" | The reader sees where laws differ before reading how |
| "Show differences only" on the compare tab | A switch on the same view; rows that agree are removed | Same control, no change of place |
| Cell opens a modal panel | One-cell zoom: a red ring on the cell and a detail sheet with the article, the exact quotation, the coder's note, the checks passed and the official text. Bottom sheet on phones. Esc returns focus to the cell | The matrix stays in view |
| Draft banner | Two plain notes: "Information, not legal advice" and how the first release was checked | Competitor check: say how |

Below the matrix a comparison sheet lists each differing provision with every chosen law's answer, article and quotation. It is the list form of the overlay and the main view on phones. Arrow keys move between cells.

## 5. How we verify

**Changes against today**

| Today | Prototype | Why |
|---|---|---|
| Methodology as a text page | The Assay drawing with the eight-step stepper. A panel shows the real artefact at each step for record EN-F500A251: its URL, its quotation, its date basis, its class, its publication date | Owner: A for the method pages |
| No step-by-step account | Eight cards: what is checked, by what (program, second AI pass, written rule, person), and what happens when it fails. A card moves the drawing | "Checked" is defined |
| First release and monthly updates not distinguished | Two sheets either side of a gate: first release checked by program and re-checked by AI under a named account; every later change approved by a person | Owner's delegation decision; competitor check problems 1 and 2 |
| — | Kinds of evidence, the corrections route in three steps, and "What we do not claim" | CLAUDE.md rules 2, 3 and 7 |

## 6. Design system sheet

Tokens (with computed contrast), type scale, annotation components (status chip, key label, tags, stamp, callout and leader line, numbered marker, dimension line, title block, quotation, sheet and grid paper), four interaction patterns, chart palette with validator results and three chart specimens, motion rules, and five phone patterns.

Chart palette findings:

- The four categorical colours already used by the observatory charts pass on lightness, colour-blind separation (worst pair ΔE 10.5), normal-vision separation (15.1) and contrast.
- The brand teal fails the chroma floor. It is kept for the brand, so legends and labels carry identity.
- Teal and blue (slots 1 and 4) are too close to sit side by side (ΔE 10.5).
- Amber and grey in the matrix marks are close (ΔE 10.6), which is why shape carries the answer there.

## Components to build

| Component | Used on | Notes |
|---|---|---|
| `Blueprint` (hero and expanded) | Home, About | Already being integrated from concept C. Add: follow mode (ring and dimming), the Live-only data, larger phone labels |
| `FollowStepper` | Home, method | Range input, previous and next, captions, live region. Drives any drawing through an `onStep` callback |
| `Assay` | Method | From concept A; same stepper |
| `PeelTabs` and `Layers` | Home, observatory | `aria-pressed` buttons and a live readout |
| `AnnotatedSheet`, `Callout`, `LeaderLines` | Record pages of every database | Notes declare `data-lead`, points declare `data-anchor`; the overlay is drawn on the client and redrawn on resize |
| `Stamp`, `TitleBlock`, `DimensionLine`, `NumberMarker`, `LiveChip`, `EvidenceTag`, `Quote` | Everywhere | CSS only |
| `Figure` (headline, Chart / Table / Method tabs, annotations) | Observatories, Research & Analysis, Home | Wraps the existing chart code |
| Chart primitives: stacked bars, columns, presence matrix | Observatories | Restyle of `Step2Charts.jsx` and `dbviz/Charts.jsx`; same palette file |
| `VersionTimeline` | Record pages | Reads the existing version history |
| `MatrixGrid`, `CompareOverlay`, `CellZoom`, `ComparisonSheet` | Provision Matrix | Replaces the table, compare tab and panel in `ProvisionMatrix.jsx`; data and URL state unchanged |
| `StartHereTiles`, `WhyStrip`, `FilmSlot`, `SmallMultiples`, `ArmCards` | Home | `FilmSlot` takes the video file when it is rendered |
| `MethodStrata` | Observatories | Five fixed layers, text from each observatory's definition |

## Porting plan and effort

Estimates are working days for one engineer who knows the codebase, including phone layout and keyboard checks.

| Step | Work | Days |
|---|---|---|
| 1 | Tokens and annotation CSS into `global.css`; update `docs/DESIGN-SYSTEM.md` | 1 |
| 2 | Home: hero, Start here, Why strip, arm cards, film slot in `HomePage.jsx` | 2 |
| 3 | Blueprint follow mode and stepper on top of the integration in progress | 1.5 |
| 4 | Home featured content wired to the API (latest records, top 5, matrix highlight, six small multiples) | 2.5 |
| 5 | Record page: annotated sheet, leader lines, timeline, cite block, for one database (`EnforcementRecord.jsx`) | 3 |
| 6 | Roll the record layout out to the other record components through `dbviz/RecordFrame.jsx` | 2 |
| 7 | `Figure` wrapper and restyled chart primitives | 2.5 |
| 8 | Observatory template: header, method strata, tracker table, applied to the six observatories | 2.5 |
| 9 | Provision Matrix: grid, compare overlay, cell zoom, comparison sheet | 4 |
| 10 | Method page with the Assay | 2.5 |
| 11 | Accessibility and performance pass: screen reader, Safari and Firefox, print, server rendering of the drawings | 2 |
| | **Total** | **about 25.5** |

Suggested order: 1, then 2–4 (home is the owner's stated priority), then 9 (the strongest content), then 5–6, 7–8, 10, 11.

**Things the port must do that the prototypes do not**

- Render the drawings and charts on the server. In the prototypes they are drawn by JavaScript, so without scripts only the `noscript` sentence shows.
- Raise the drawing labels inherited from the concepts to at least 9.5 px on desktop and 11 px on phones.
- Read every count from the API and remove the "sample" labels only where the figure is live.
- Put all wording through the owner. Every line marked DRAFT is new or moved.
- Decide what the review-gate note on a record may truthfully say for first-release records (see the home decisions above).
- The Assay's record plate still draws lines between blocks, which suggests links between records. Remove them until the law-in-action links are live.

## Files

- `home.html`, `record.html`, `observatory.html`, `matrix.html`, `method.html`, `design-system.html`: the prototypes.
- `fonts/`: Sora, copied from `design/arch-concepts/fonts`.
- `src/`: sources. `ds.css` and `ds.js` are the shared language; `pages/` holds each page's HTML, CSS and JS; `blueprint-boot.js` adds the stepper to concept C; `build.cjs` assembles the pages and patches the concept code from the repo to the Live-only rule; `data.py` builds `matrix.json` from the two releases.
- `shots/`: screenshots at device scale factor 2, named `{page}-{1440|390}-{state}.png`.
  - `rest`: full page. `reducedmotion`: full page with reduced motion.
  - Home: `view-hero`, `stepper`, `peel`, `list`, `featured`, `view-film`, `view-keyboard`.
  - Record: `plain`, `view-focus` (a note focused, its leader and anchor lit).
  - Observatory: `method-layer`, `strata`.
  - Matrix: `view-overlay`, `diffonly`, `view-zoom`, `view-p` (phone matrix).
- `shot.cjs`, `verify.cjs`, `ovf.cjs`: the Playwright scripts for screenshots, the checks above, and phone overflow.
