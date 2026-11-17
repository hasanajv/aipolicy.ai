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

- Header (`Header.astro`, data in `content/navigation.json`): the five pillars in a fixed order — Research,
  Intelligence Hub, Registry, News, Weekly — then About and Advisory in a quieter group, search, account,
  "Report AI bias". Do not add a sixth primary item; new destinations go in the footer or inside a pillar.
- ≤ 1,120 px: search stays in the bar, everything else is in the menu (60 px rows, one-line description per pillar).
- Footer: Platform · Institute · Take part · AIPolicy Weekly sign-up · legal row.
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
  series (`HubCharts.astro`).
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
| `page-hero.css` | The hero (`.ph…`), buttons (`.ph-btn…`), status note and facts strip — loaded on every page |
| `home.css` | Website home: pillar sequence (`.pf…`), live blocks (`.hl…`), report band, case studies (`.cs…`) |
| `hover.css` | Hover states for the pages that still use inline styles |
| `hub.css` | Intelligence Hub frame, cards, tables, filters, status pills, timeline, chart ramp |
| `news.css`, `weekly.css` | AIPolicy News and AIPolicy Weekly |
| `survey.css`, `experiment-runner.css` | Report form and experiments |
| `components/Header.astro`, `Footer.astro` | Their own scoped styles |

Many static pages still carry inline styles from the original design references. When you next edit one of their
heroes, move it to `page-hero.css` classes rather than copying the inline block.
