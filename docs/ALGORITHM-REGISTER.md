# Global Algorithm Register (second database of the Intelligence Hub)

The Intelligence Hub holds two separate databases that are never mixed:

1. **Global AI Law & Standards Database** — laws, regulations, strategies, institutions (the existing Hub).
2. **Global Algorithm Register** — algorithmic and AI systems that public bodies have declared in official registers
   and inventories (this document).

Source data and collectors: `research_notes/Algorithm register/` in the working folder (outside this repository):
`SPEC.md` (row schema and rules), `<collector>/entries.jsonl`, `sources.json`, `coverage.json`, `landscape.json`,
`failed.json`, `shared/derive.py`, `build/build_workbook.py` (merge rules, kinds of record, Excel export).

## Pages (website and app, same code)

| URL | Page |
|---|---|
| `/intelligence-hub/` | The Hub entrance: two large panels, one per database, each clickable; a note that the Hub is a living database updated periodically |
| `/intelligence-hub/law-and-standards/` | The existing database dashboard (moved from `/intelligence-hub/`); all its sub-pages keep their URLs |
| `/intelligence-hub/algorithm-register/` | Register dashboard |
| `/intelligence-hub/algorithm-register/systems/` | Explorer: search, filters, sortable table |
| `/intelligence-hub/algorithm-register/system/?id=AR-…` | One system |
| `/intelligence-hub/algorithm-register/countries/` and `/country/?code=NL` | Countries and one country |
| `/intelligence-hub/algorithm-register/sources/` | Every source: owner, licence, mandate, entries, kind |
| `/intelligence-hub/algorithm-register/landscape/` | Registers worldwide, and coverage (what was found, what was not) |
| `/intelligence-hub/algorithm-register/changes/` | New, changed and withdrawn systems per monthly update |
| `/intelligence-hub/algorithm-register/methodology/` | What the register is and is not, codebook, kinds of record, limits |

## Public API contract (`/v1/algorithms`)

All responses are JSON, cacheable, read-only. Enum values are those of `SPEC.md`. `kind` is the "Kind of record"
of the workbook, as a code: `official_register`, `research_compilation`, `commercial_ai_category`,
`oversight_compendium`, `academic_repository`, `non_official_open_database`, `official_survey`.

- `GET /meta` → `{ snapshot, data_as_of, next_update, schedule: { day, hour_utc }, kinds: [{code,label,definition}],
  enums: { status, level, policy_area, function, technology, automation_level, … with labels } }`
- `GET /dashboard` → `{ data_as_of, next_update, totals: { systems, official_entries, countries, sources, public_bodies },
  by_kind: [{code,label,n}], by_country: [{code,name,n,official}], by_level, by_status, by_policy_area: [{code,label,n,from_source,by_rule}],
  by_function, by_technology, by_role, by_year: [{year,n}] (+ `undated`), top_sources: [{id,name,kind,country,n}],
  top_bodies: [{country,name,n}], transparency: { impact_assessment_stated, personal_data_stated, human_oversight_text,
  legal_basis_text, risk_label, developer_stated } (each `{n, pct}`), latest_changes: […] }`
  Optional `?kind=official_register` restricts every figure.
- `GET /map` → `{ items: [{ code, name, n, official }] }`
- `GET /systems?q=&country=&kind=&level=&status=&policy_area=&function=&technology=&role=&source=&body=&personal_data=&impact_assessment=&year_from=&year_to=&sort=&dir=&page=&pageSize=`
  → `{ total, page, pageSize, items: [{ id, kind, country, country_name, level, subnational_unit, public_body, name, name_en,
  status, start_date, policy_area, function, technology, source_id, source_name, language }], facets: { country, kind, status, policy_area, … } }`
- `GET /systems/:id` → the full row: every `SPEC.md` field, `kind`, `source` (name, owner, licence, url), `possible_duplicates`,
  `first_seen`, `last_seen`, `withdrawn_at`, `history: [{ snapshot, change, fields: [{ field, from, to }] }]`
- `GET /countries` → `[{ code, name, n, official, national, regional, local, bodies, sources }]`;
  `GET /countries/:code` → profile: totals, breakdowns, sources, top bodies, coverage rows for the country
- `GET /sources` → every source (ingested or not) with kind, licence, mandate, counts, `automation_feasibility`, `last_refreshed`, `last_refresh_status`;
  `GET /sources/:id`
- `GET /landscape` → registers worldwide; `GET /coverage` → coverage rows
- `GET /changes?snapshot=&type=&country=&page=` → `{ snapshots: […], items: [{ id, name, public_body, country, change: new|changed|withdrawn, snapshot, fields }] }`
- `GET /methodology` → codebook, kinds of record, limits, derived-code rules summary
- `GET /export.csv` (same filters as `/systems`), `GET /dataset` → the current Excel workbook

## Rules

- Source text stays in its original language. Nothing is translated or invented. Empty means "not stated by the source".
- Derived codes (policy area, function, technology, role in decisions) always show their basis.
- A system that disappears from its source is kept and marked withdrawn with the date.
- The register shows what public bodies declare, not everything they use. This caveat appears on the dashboard and methodology page.
- Refresh runs on the same schedule as the Hub's monthly run (settings `intel.monthly`). No AI is used.

## Backend notes: what the API returns where the contract above is silent (17 November 2026)

No field of the contract was renamed. These are clarifications and additions.

- **Ids** are `AR-` + 10 hexadecimal characters (for example `AR-7B0B4AA12C`), derived from the source and the entry's id in
  that source. They are the same in every monthly snapshot. `/systems/:id` accepts either case.
- **List envelopes.** `GET /countries` returns a bare array, as written above. `GET /sources`, `/landscape` and `/coverage`
  return an object: `{ totals?, total?, items: [...] }` (`/sources` → `{ totals: { listed, ingested, not_ingested, automatic, manual }, items }`;
  `/landscape` → `{ total, items }`; `/coverage` → `{ total, by_result, results: {code: label}, items }`).
- **Labels.** Every list item and the system page carry `labels: { kind, level, status, policy_area, function, technology, role, … }`
  next to the codes. `/meta` → `enums` is `{ name: [{ code, label }] }`, including `kind`, `basis`, `public_body_type`,
  `developer_type`, `impact_assessment`, `personal_data`, `change`, `refresh_mode`, `automation_feasibility`; plus `fields`
  (field → column label), `sorts`, `page_size`, `downloads`.
- **`/systems`**: enum filters accept one code or several separated by commas (`status=in_use,pilot`). `body` is the exact
  public body name (case-insensitive). `q` searches name, English name, body, developer and description (word prefixes),
  and also finds an id. Extra parameters: `language=nl`, `withdrawn=exclude|include|only` (default `exclude`), `facets=0`
  (skip the facet counts, for paging). `sort` is one of `relevance` (default with `q`), `name`, `public_body`, `country` (default
  without `q`), `status`, `start_date`, `kind`, `source`, `level`, `policy_area`, `function`, `technology`, `updated`, `retrieved`;
  `dir=asc|desc`. `pageSize` 1 to 100 (default 25). The response also has `pages`, `sort`, `dir`. An unknown value returns
  `400 { error: "invalid", field }`. Items also carry `role` (the automation level code) and `withdrawn_at`.
- **Facets**: `facets: { country, kind, level, status, policy_area, function, technology, role, personal_data, impact_assessment, source }`,
  each `[{ code, label, n }]`, counted with every other filter applied but not the facet's own (so the other choices stay visible).
- **`/systems/:id`**: every `SPEC.md` field under its own name (`jurisdiction`, `name_original`, `automation_level`, …), plus the
  aliases used in lists (`country`, `country_name`, `name`, `role`), `kind_label`, `language_name`, `labels`, `source`
  (`id, name, owner, licence, url, kind, refresh_mode, last_refreshed, last_refresh_status`), `possible_duplicates`
  (`[{ id, name, public_body, kind, kind_label, source_id, source_name }]`, both directions), `first_seen`, `last_seen`,
  `withdrawn_at`, `history` (`[{ snapshot, change, date, fields: [{ field, label, from, to }] }]`, newest first; empty for a
  system that has not changed since the baseline).
- **`/dashboard`**: also `snapshot`, `kind` (the filter applied), `undated` (a number, next to `by_year`),
  `totals.sources_listed`, `totals.withdrawn`, `totals.possible_duplicates`. `by_function`, `by_technology` and `by_role` have
  the same shape as `by_policy_area`. `top_sources` has 12 rows, `top_bodies` 15 (`{ country, country_name, name, n }`).
  `latest_changes` uses the item shape of `/changes` (empty until the first monthly update).
- **`/countries`** rows also have `other` (supranational and other public bodies). **`/countries/:code`** →
  `{ code, name, totals: { systems, official_entries, public_bodies, sources, national, regional, local, other }, by_kind, by_level, by_status,
  by_policy_area, by_function, by_technology, by_role, by_year, undated, transparency, sources, top_bodies: [{ name, n }], coverage, landscape }`.
- **Sources**: each has `kind`, `kind_label`, `ingested`, `not_ingested_reason`, `licence`, `mandate`, `entries_in_source` (the
  source's own count), `entries` (rows in the register now), `withdrawn`, `automation_feasibility`, `refresh_mode`
  (`automatic` = downloaded again each month; `manual` = carried forward, updated by hand; `none` = not in the register),
  `last_refreshed` (when its rows were last retrieved), `last_refresh_status` (`baseline`, `ok`, `failed`, `carried_forward`),
  `last_refresh_error`. `/sources/:id` adds the breakdowns, `countries`, `completeness` (`[{ field, label, n, pct }]`) and `latest_changes`.
- **Coverage** rows: `country, iso2, unit, level, status` (the researchers' wording), `result` (`ingested`, `found_not_ingested`,
  `none_found`, `not_checked`), `register_name, url, legal_mandate, entries, notes`.
- **`/changes`**: `{ snapshots: [{ id, kind, baseline, data_as_of, date, new, changed, withdrawn }], total, page, pageSize, pages, items, note }`.
  The baseline snapshot has no change rows: its systems are the starting point, not news.
- **Withdrawn systems** are kept and can be opened by id; they are left out of totals and lists unless `withdrawn=include|only`.
- **Downloads**: `/export.csv` (UTF-8 with BOM; a cell starting with `=`, `+`, `-` or `@` gets a leading apostrophe) and `/dataset`
  (the Excel workbook of the current snapshot, written when the snapshot is imported or refreshed).
- **Caching and limits**: `Cache-Control: public, max-age=300`. Rate limits per client: `/systems` 240 per 10 minutes, `/export.csv`
  30 per 10 minutes, `/dataset` 20 per hour.

## Backend: where things are (17 November 2026)

| What | Where |
|---|---|
| Repository snapshot (merged rows, sources, coverage, landscape, failed, manifest with checksums) | `api/data/algorithm-register/snapshot-2026-11/` |
| Build the snapshot from the research folder | `cd api && npm run register:build-snapshot -- "<…/research_notes/Algorithm register>"` (`src/algorithms/build-snapshot.ts`, merge rules in `merge.ts`) |
| Import (first import = baseline, no change rows; again = nothing added; `--force` overwrites with the snapshot) | `npm run register:import-snapshot` (`src/algorithms/import.ts`); on a new server it is step 4 of `deploy/first-data.sh` |
| Tables | `api/migrations/034_algorithm_register.sql`: `algo_systems`, `algo_sources`, `algo_coverage`, `algo_landscape`, `algo_snapshots`, `algo_changes`, `algo_runs`, `algo_files` |
| Public API | `api/src/routes/algorithms.ts`, labels in `src/algorithms/constants.ts` |
| Excel export (Read me, Register, By country, By source, Sources, World landscape, Coverage, Codebook) | `src/algorithms/workbook.ts`; stored under `HUB_STORAGE_DIR/algorithm-register/<snapshot>/` |
| Monthly refresh | `src/algorithms/refresh.ts` (engine, queue, worker job, command line), `http.ts` (polite downloads), `adapters/` (one file per source family), `derive.ts` + `derive-data.ts` (derived codes) |
| Admin | API `api/src/admin/algorithms.ts` (`/admin/api/intel/register`), page `admin/src/pages/intel/Register.jsx` (Intelligence Hub → Algorithm Register) |
| Tests | `api/test/algorithms.test.ts` |

The merge rules are those of `build/build_workbook.py`: a source belongs to the first collector that lists it (the second copy of
`eu-jrc-pstw` is skipped), rows missing a required field or repeated inside a source are dropped, invalid enum values become
`not_stated`, first.last@ addresses are removed from contacts, and a row with the same country, body and name in another source is
flagged, not removed. The build was compared row by row with the Python merge: 9,821 rows, same order, no field differs.

## Monthly refresh

- **Clock.** Worker job `register-monthly`, every minute, under its own lock and with its own run record. On the Hub's monthly
  day and hour (settings `intel.monthly`, default day 1 at 00:00 UTC, same catch-up window) it queues one refresh for the month
  and carries it out. It also carries out a refresh asked for in the admin panel. It can be paused on its own under
  AI & automation. A failure here cannot fail the Hub's `hub-monthly` run, and the other way round. No AI is called.
- **What a refresh does.** For each source with an adapter: download the official file or API again, map it to the row schema,
  compare with the register by id. New rows are inserted; changed rows are updated and the old and new value of every changed
  field is recorded; a row the source no longer lists is kept and gets `withdrawn_at`; a row that comes back has its withdrawal
  cleared (recorded as a change). The retrieval time is not a change.
- **Failures.** A source that cannot be retrieved, that is closed by robots.txt, or that returns fewer than half the rows the
  register holds for it, keeps its rows untouched; the error is stored on the source (`last_refresh_status: failed`,
  `last_refresh_error`) and in the run.
- **Snapshots.** Every refresh records a snapshot: `2026-12`, or `2026-12-r2` for a second refresh in the same month.
- **Archive.** Raw files as downloaded, the run log and the Excel export, under `HUB_STORAGE_DIR/algorithm-register/<snapshot>/`
  (rows in `algo_files`). Back up the storage volume, as for the Hub's archive.
- **Politeness.** User-Agent `aipolicy-research/1.0 (public-sector algorithm register)`; robots.txt honoured (including a
  Crawl-delay that applies to us); one request at a time per host with a pause; no login, no CAPTCHA, no browser automation.
- **By hand.** `npm run register:refresh -- --dry-run` (compare only), `-- --source <id>[,<id>]`, `-- --examples` (show sample
  differences). On the server: `docker compose -f deploy/docker-compose.yml exec worker node dist/worker.js register-monthly`.

### Sources refreshed automatically (13 sources, 8,408 of 9,821 rows)

Each adapter was run against the live source on 17 November 2026 (dry run against the imported baseline). All rows came back
with the same ids and no differing field.

| Source | Rows | How it is retrieved | Note |
|---|---|---|---|
| `us-federal-ai-inventory-2025` | 3,609 | CSV on raw.githubusercontent.com (`main` branch) | The repository's last-commit date is not in the file: `source_updated` keeps its value. |
| `us-federal-ai-inventory-2025-cots` | 468 | same repository, second CSV | Only rows with "Agency Use = Y". |
| `nl-algoritmeregister` | 1,662 | the register's bulk JSON | |
| `eu-jrc-pstw` | 1,447 | CSV on interoperable-europe.ec.europa.eu | AI cases of government and EU bodies only. The file address contains `2026-09`: a new edition at a new address is not found automatically. |
| `ca-qc-portrait-ia` | 432 | the 2026 CSV on Données Québec | The portal's robots.txt closes its API, so the file is taken from its address. A 2027 portrait is a new publication and is not taken automatically. |
| `ca-gc-ai-register` | 412 | CKAN description + CSV on open.canada.ca | |
| `uk-atrs` | 155 | GOV.UK search API + one Content API request per record | About 4 minutes. If one record cannot be read the source fails as a whole. |
| `us-nyc-algorithmic-tools` | 86 | Socrata CSV | Latest reporting year only. The record id contains the year: when a new year is published, last year's rows are withdrawn and the new year's are new. |
| `us-sf-ai-use-inventory` | 52 | Socrata CSV | |
| `es-ct-registre-ia` | 35 | Socrata CSV | |
| `us-ct-ai-inventory` | 28 | Socrata CSV | Latest inventory date only (same effect as New York City when a new inventory is published). |
| `us-ny-state-ai-inventory` | 19 | Socrata CSV | |
| `ca-on-ai-use-cases` | 3 | CSV on data.ontario.ca | The portal's robots.txt closes its API: `source_updated` keeps its value. |

### Sources carried forward (manual: 23 sources, 1,413 rows)

No adapter: PDF reports, web pages that need a browser, or files with hand-reviewed mappings. They keep the rows and the retrieval
date of the snapshot; the API says so (`refresh_mode: manual`, `last_refresh_status: carried_forward`, `last_refreshed`).
`au-nsw-ombudsman-adm-compendium` (275), `cl-goblab-algoritmos-publicos` (193), `us-md-ai-inventory` (132),
`ee-kratid-kasutuslood` (131), `us-wa-ads-inventory` (129), `fr-odap-inventaire` (120), `ch-bund-ki-projekte` (116),
`br-cnj-pesquisa-ia-2024` (97), `ca-aia-open-government` (39), `uy-agesic-casos-ia` (35), `gb-sct-ai-register` (34),
`us-vt-ai-inventory` (26), `es-pv-catalogo-algoritmos` (17), `fi-helsinki-ai-register` (15), `fr-antibes` (14),
`fr-idf-region` (9), `us-ca-high-risk-ads` (8), `fr-la-rochelle-ville` (6), `fr-paris` (5), `fr-la-rochelle-cda` (4),
`ca-toronto-ai-register` (3), `nz-moj-algorithm-charter` (3), `fr-nantes-metropole` (2).
Several of these have a stable file (the French CSV files, the Swiss CSV, the Chilean API, the Basque XLSX) and could get an
adapter the same way: port the collector, run it live, compare with the baseline.

### Derived codes

`src/algorithms/derive.ts` is a port of the research module `shared/derive.py` (policy area, function, technology, role in
decisions, status, developer type), including the Spanish "llama" guard. The keyword lists and label maps are in
`derive-data.ts`, generated from the Python module (dump the module's dictionaries to JSON in their order and wrap them as
`export const DERIVE_DATA = … as const`); do not edit them by hand. The port was compared with the Python module on all 11,677
collected rows (13 functions each, 151,801 comparisons, no difference). The North America rule (a fully automated decision is
accepted only from an explicit source field) is in `adapters/common.ts` (`codeDerivedNA`). The "Polis" guard belongs to the
Helsinki collector, which has no adapter (manual source).

### Not verified, or to decide

- The monthly job has not run on a real server or against real PostgreSQL: the tests use PGlite, and the live runs here were
  dry runs plus one written refresh in a local test database.
- The wording of the Excel "Read me" sheet, of `/methodology` and of the labels is taken from the research deliverable and the
  codebook; it is shown to readers and needs the owner's approval like any other public text.
- A source that changes its file format makes its adapter fail (and keeps the rows); it does not repair itself.

## Administration of entries (17 November 2026)

Admin → Intelligence Hub → Algorithm Register (`/admin/api/intel/register`, area `hub`):

- **Hide / unhide an entry**, with a reason (`POST /systems/:id/hide`, `/unhide`). A hidden entry is left out of every
  public endpoint (`/systems`, `/systems/:id` → 404, dashboard, map, countries, sources' counts, changes, possible
  duplicates), of the CSV and of the Excel download (the stored workbook is rebuilt). The monthly refresh keeps
  updating it but never shows it; only an unhide makes it public again. Every hide and unhide is recorded
  (`algo_admin_log` and the activity log).
- **Internal note** on an entry (`PUT /systems/:id/note`): never returned by the public API.
- **Switch a source's automatic refresh off or on** (`PUT /sources/:id`): off means the source is carried forward.
- **What a run changed** (`GET /runs/:id/changes`) and its **log** (`GET /runs/:id`).
- Columns added by migration `035_incident_map.sql`: `algo_systems.hidden_at/hidden_by/hidden_reason/internal_note`,
  `algo_sources.refresh_enabled`, table `algo_admin_log`.

The shared monthly schedule of the three databases is in Admin → Settings → Databases: updates
(`/admin/api/automation/databases`, admin only).
