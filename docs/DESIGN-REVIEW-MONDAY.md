# Design review, Monday prompt (Phase 8 B and its missing half)

Written 8 Dec 2026, Phase 5. Two parts:

1. **The review itself** is `docs/checks/PHASE8-DESIGN-PASS.md` (Fable 5.2 design reviewer, 8 Dec): website and app at 390 and 1366 px, the hidden pages, embeds in light and dark, 103 screenshots, 42 items. 41 items were fixed by the builder; the 2 layout proposals and item 42 wait for the owner (they change approved copy or layout). This file does not repeat that list.
2. **The missing half** (below): the widths and screens that review left out, an accessibility check, the sizing audit and a colour-blind check. These were run by this session (Claude Opus, the builder), **not by Fable reviewers**. Where the prompt asks a Fable reviewer to confirm something, that is said below and left open.

All checks ran on fresh scratch builds of `site/` (launch profile; website and app) served by `api/src/preview.ts` on the preview database, so the "In numbers" blocks and charts show real published records. A third build with every switch on was used only for the header check (scratch only; `features.json` untouched). Chromium through Playwright; axe-core for accessibility.

## 1. Widths 768, 1024 and 1600 px (sideways overflow)

| Build | Widths | Pages | Pages with sideways scroll |
|---|---|---|---|
| Website (launch) | 768, 1024, 1600 | 370 each | 0 |
| App | 768, 1024 | 370 each | 0 |

47 page loads first failed because the page forwards to another address on load (old addresses and pages whose switch is off). They were measured again after the forward: 0 with sideways scroll.

## 2. Laptop size (1024 px): the Phase 8 and Phase 10 pages

Looked at: AI Law & Standards, Bills step by step (index and the EU Digital Omnibus bill), Compare proposals, Enforcement, AI Policy Pipeline Observatory. All hold the layout: the stage line of a bill fits on one row with its seven labels, the Compare table scrolls inside its own frame (with the edge shadow) and not the page, the observatory title block and part tabs fit. No fix needed.

## 3. Header at 1024 to 1366 px with "Look up an office" switched on

Checked on a non-home page (the entry is not shown on Home by design) with every switch on.

- 1024 to 1240 px: the header shows the menu button; the entry sits in the phone menu. Fine.
- **Found:** at 1280 px the row (menu items, Search, Account, "Look up an office", "Report AI bias" and the red button) is 1329 px wide, so the page scrolled sideways by 49 px between 1280 and about 1330 px.
- **Fixed** (style only, no wording): the entry now shows in the header from 1340 px (`site/src/components/Header.astro`, was 1280). Between 1241 and 1339 px it is reached from the Databases pages; below 1241 px from the phone menu. Measured again: no sideways scroll at 1280, 1300, 1339, 1340 and 1366 px; the entry shows at 1340 and 1366.

The switch itself stays off (go-live waits for the owner).

## 4. Admin panel (demo mode) at 1366 and 768 px

Signed in to the demo, then every section reachable from the menu (80 addresses) was opened at both widths.

- Sideways scroll: 0 sections at 1366, 0 at 768.
- Accessibility (axe, WCAG 2 A and AA): one finding type only, `definition-list`, once on each of the 31 database and observatory screens. It comes from the shared title block (`site/src/components/ds/TitleBlock.jsx`, the same block as on the public pages, see 5).

## 5. Accessibility check (axe-core) on key public pages

34 page views: 17 pages (Home, Databases, Observatories, the database pages with charts, the four observatories, Bills, one bill, Compare proposals) at 390 and 1366 px.

| Finding | Before | After the fixes | What was done |
|---|---|---|---|
| Interactive parts inside an element marked as an image (`nested-interactive`) | 8 | 0 | The segmented bar is now a labelled group; each part names itself (`site/src/components/dbviz/Charts.jsx`). |
| `aria-label` on an element with no role (`aria-prohibited-attr`) | 216 | 0 | Chart parts and dots that take focus now carry `role="img"` (`dbviz/Charts.jsx`, `arms/obs/Charts.jsx`, `observatories/ValueCharts.jsx`, `observatories/Step2Charts.jsx`). |
| Text contrast under 4.5:1 (`color-contrast`) | 46 | 0 on chart labels; 15 fixed by colour change, see note | Percentage labels inside chart parts are white only where white reaches 4.5:1 on that colour, else ink, and black on the mid teal where neither does (`dbviz/Charts.jsx`). The small section numbers in the observatory page menu went from #8C8577 (3.3:1) to #6B6558 (5.2:1, `site/src/styles/observatories.css`). |
| Small tap targets on chart marks (`target-size`) | 339 | 339 | Not changed. The marks are small parts of charts (thin bars, map dots). Every chart has a table view and a CSV with the same values, which is the equivalent the rule allows; enlarging the marks would change the charts' design. Listed as a **layout proposal for the owner**. |
| Title block (`definition-list`) | 8 | 8 | Not changed. The title block's heading row sits inside its `<dl>`. A fix changes the block's markup on every page; left as a **proposal** (code only, no wording): move the heading row out of the `<dl>`. |

Note: the colour change of the observatory menu numbers was checked by calculation (5.2:1) and not by a new browser run; it is one CSS colour.

## 6. Sizing audit (method of `docs/SIZING-AUDIT-2026-12-02.md`)

11 window sizes, including "real windows" (screen height minus about 110 px for browser bars): 1280×609, 1366×657, 1440×900, 1536×864, 1229×691, 1680×1050, 1920×1080, 2560×1440, 1024×768, 768×1024, 390×844. Home at every size; 6 inner pages at 1229, 1280, 1366 and 1920.

- No sideways scroll at any size (35 page views).
- Home: the hero heading scales from 32 px (390) to 78 px (1920 and up); body text 17 to 24 px. The hero buttons end above the fold on every real laptop window (1280×609: 580 px; 1366×657: 618 px; 1229×691: 619 px). At 1024×768 and 768×1024 they sit just below the first screen (993 and 995 px), as in the 2 Dec audit.
- Inner pages: headings 26 to 49 px; the menu shows from 1280 px and the phone menu below, as designed.
- The "body" figure of the inner pages (11.5 to 13 px) is the first small label the script found (eyebrows and labels), not the reading text; the reading text was checked on the screenshots and is unchanged.

## 7. Colour-blind check of the chart colours

The six chart colours (`site/src/components/dbviz/lib.js`) were simulated for protanopia, deuteranopia and tritanopia (Machado 2009, full severity) and every pair compared (CIEDE2000).

- Across the whole palette some pairs come close under protanopia (ochre and green 2.7; blue and purple 3.4). Charts never rely on colour alone: every chart has a legend with labels and counts, labels on the parts where they fit, a 2 px gap between parts, a table view and a CSV.
- **Fixed:** the segmented bars of "In numbers" without red used the order teal, ochre, blue, purple, green, which put blue and purple next to each other. Green now comes before purple (`site/src/components/dbviz/InNumbers.jsx`); the weakest pair of neighbouring colours went from 3.4 to 13.0.

## 8. Re-check of the Phase 8 B fixes (after-screenshots)

The builder took 59 after-screenshots in Phase 8 B. The prompt asks the **Fable reviewers** to confirm each fix on them. No Fable reviewer was available in this run, so that confirmation is **open** (next design run). This session's own checks above (overflow at five widths, axe, sizing, laptop screenshots) found no regression of the Phase 8 B fixes.

## Files changed by this review

`site/src/components/Header.astro`, `site/src/components/dbviz/Charts.jsx`, `site/src/components/dbviz/InNumbers.jsx`, `site/src/components/arms/obs/Charts.jsx`, `site/src/components/observatories/ValueCharts.jsx`, `site/src/components/observatories/Step2Charts.jsx`, `site/src/styles/observatories.css`. Style and markup only; no wording changed.

## Decisions of 8 Dec 2026 (owner decision 3: "as you think best")

| Proposal | Decision | Result |
|---|---|---|
| Item 42 (home) | Applied: "Enforcement & Litigation" | home-design.json, architecture.json |
| Layout A, step 1 | Applied: "In numbers" leaves out what the page already shows (`omit` prop on six database pages) | Checked: Enforcement shows decided, fines, largest fine; no records, jurisdictions or by-jurisdiction chart |
| Layout A, step 2, and B | Not applied: the record list stays first; the block stays after it (moving 1,000–2,800 px above the records would bury them) | — |
| Small chart marks (target size) | Kept: each chart has a table view and a CSV with the same values (the WCAG 2.5.8 equivalent) | — |
| Title block (`definition-list`) | Applied: heading row outside the `<dl>`, the `<dl>` its own two-column grid; looks the same | axe definition-list 0 on 15 pages at 390 and 1366 px |
| Logo label | Name kept; the drawn "i" carries a transparent real "i" | axe label-content-name-mismatch 0 on the logo (26 remain on the matrix cells of /ai-law-provisions/, an older finding) |

Overflow re-check (Playwright, scratch build of the launch profile with captured API answers): 15 pages (home, Compare article by article, Deadlines for governments, Rules in Practice, Standards implementation, Impact assessments, Intelligence Hub, Enforcement, Evaluation & Audit, Remedy, Evaluation method, Press, Frontier AI & Commitments, Changelog, Law & Standards) at 390, 1024 and 1366 px: no sideways scroll.
