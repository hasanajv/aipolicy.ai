# Database pages — visual summaries, charts, explorer, record frame (Dec 2026)

How the ten databases' own pages are built, and how to add or adjust a chart. Wording: `site/src/content/dbviz.json`
(DRAFT, listed in `docs/WORDING-PACK-DATABASES.md`). Content rules in `CLAUDE.md` come first.

## 1. What updates by itself

Nothing on these pages is typed in by hand. Every figure is read from the public API when the page opens, so a monthly
update shows on the next page view, with no code change:

| Piece | Live source |
|---|---|
| "This database at a glance" (records, jurisdictions, date span, data as of / next update) | `/v1/datasets/{id}`, the page's own `/stats` |
| Evidence-class bar, record evidence card, version history | `/v1/records/meta`, `/v1/records/{dataset}/{id}/meta` (Knowledge Engine) |
| Charts of Enforcement, Evaluations, Impact Assessments, Standards, Accountability | `GET /v1/{dataset}/stats` (same filters as `/records`) |
| Explorer list, facet counts, drawer | `/v1/{dataset}/records`, `/v1/{dataset}/records/{id}` |
| Governance coverage per indicator | `GET /v1/governance-implementation/coverage` |
| Algorithm Register treemap and policy area × level | `/v1/algorithms/dashboard` (`by_policy_area`, `area_by_level`) |
| Incident Map harm × year and harm × outcome | the published cases the dashboard already loads |
| Law & Standards status by region | `/v1/intel/dashboard` (`by_region`) |

Published records only. The `/stats` and `/coverage` endpoints are read-only, published-only, tested in
`api/test/observatory-stats.test.ts`, and count — they never score or rank.

The Databases overview (totals, world coverage, records per database) and Research & Analysis (Compare, Timeline, Trends
across databases) are **not repeated** here: each page links to Trends and Timeline with its own database pre-selected
(`RESEARCH` in `dbviz/Summary.jsx`) and to Compare.

## 2. Where the code is (one shared set, no copies)

```
site/src/components/dbviz/
  lib.js           palette (CAT, NEUTRAL, RAMP — validated), formats, useJson (cached), address state
  Charts.jsx       Panel (title, table view, "How this is counted"), Bars, StackRows, SegBar, YearColumns,
                   CountMap, Treemap, Heat, Amounts — plain SVG/HTML, hover + keyboard tooltip, table twin
  Summary.jsx      "This database at a glance" (every database page)
  ObsDatabase.jsx  the page of an observatory-scaffold database: summary, charts, explorer, downloads, drawer
  Drawer.jsx       row preview (status, key facts, sources with quotes, evidence class)
  RecordFrame.jsx  record page frame (chips, key facts, sources, steps, related, changes, cite, print, history)
site/src/styles/dbviz.css
```

Each observatory's file (`components/observatory/*Explorer.jsx`) is only a **config**: its filters, list columns, drawer
facts, status chips and a `charts()` function. The Hub dashboards (Law & Standards, Algorithm Register, Incident Map) and
the Governance page import the same `Summary` and `Charts` pieces.

## 3. How to add or adjust a chart

1. **Pick the form** (bar for ranked counts, `StackRows` for a part split per row, `SegBar` for one whole ≤ 6 parts,
   `YearColumns` for time, `CountMap` for places, `Heat` for two categories, `Amounts` for money per currency). One axis per
   chart; never add a second y-scale.
2. **Get the data from the API**, never from the page: for an observatory, `stats.fields` (every facet value in its fixed
   order), `stats.by_year`, `stats.by_country`, `stats.amounts`, and `cross(stats, a, b)` for any two facet fields. A new
   field becomes chartable by marking it `facet: true` in its definition (`api/src/modules/datasets/<db>/definition.ts`).
3. **Colours**: `CAT[i]` in the fixed order (colour follows the value, not its rank), `NEUTRAL` for "not stated"/"other",
   the teal `RAMP` for magnitude. A new palette must pass the dataviz validator.
4. **Wrap it in `<Panel>`** with `table` (head + rows: the chart's table twin) and `method` (one or two sentences: what is
   counted, and the coverage caveat `W.chart.coverageNote` / `absenceNote` where it applies).
5. **Words** go into `content/dbviz.json` (DRAFT) and the wording pack, never inline.
6. Pending matters keep their note (`notAFinding`, `settledNote`); a timeline states how many records have no public date.
7. Check at 1440 px, 390 px and on a Pixel 7: no page-level sideways scroll, no console error.
