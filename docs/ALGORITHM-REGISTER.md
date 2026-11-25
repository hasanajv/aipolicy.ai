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
  by_function, by_technology, by_role, by_year: [{year,n}] (+ `undated`, `future`), top_sources: [{id,name,kind,country,n}],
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
  (skip the facet counts, for paging). `sort` is one of `relevance` (default with `q`), `official` (default without `q`,
  since 18 November 2026; see below), `name`, `public_body`, `country`, `status`, `start_date`, `kind`, `source`, `level`, `policy_area`, `function`, `technology`, `updated`, `retrieved`;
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
- **Caching and limits** (changed 18 November 2026): lists and aggregates `Cache-Control: public, max-age=60`; the fixed
  texts (`/meta`, `/methodology`, `/landscape`, `/coverage`) `max-age=300`; **one system (`/systems/:id`) `no-cache`**, so a
  hidden entry disappears at once. Rate limits per client: every route together 900 requests per 10 minutes
  (`429 { error: "rate_limited" }`), and within that `/systems` 240 per 10 minutes, `/export.csv` 30 per 10 minutes,
  `/dataset` 20 per hour.

### Changes after the audits of 18 November 2026 (what a client can see)

Nothing of the contract was renamed or removed. Additions and corrections:

- **Search ignores accents** (`q` of `/systems` and `/export.csv`, and the `body` filter): `quebec` finds "Québec",
  `body=ville de quebec` is the body "Ville de Québec". Both sides are folded the same way (SQL function `aip_fold`,
  migration 037). `q` now also matches the state / region / city.
- **Sorting follows what is shown.** `sort=country` (and the default order) sorts by the country **name**, not the ISO
  code. `sort=source` sorts by the source **name**, not its id. `sort=start_date` ("In use since") is a **date sort**: the
  leading year or ISO date of the source's wording is read (`2021`, `2021-03`, `2021-03-15`; column `start_sort`);
  anything that cannot be read as a date ("March 2020", empty) comes **last in both directions**.
- **A page beyond the last one answers the last page** (`page` in the response is the page returned; `total` and `pages`
  are right), for `/systems` and `/changes`. Use `page`, `pageSize` and `total` of the response for "showing x–y of n".
- **`by_year` stops at the current year; `future` counts the rest.** A start date in the future (a planned system, or a
  typing error in the source) is kept in the data and can be filtered (`year_from`), but it is not part of `by_year`.
  New field `future` (a number) next to `undated`, in `/dashboard`, `/countries/:code` and `/sources/:id`:
  `sum(by_year.n) + future + undated = totals.systems`. **Frontend: do not plot `future`; state it in a line under the
  chart if it is not 0.**
- **A NUL character** in an address or query answers `400 { error: "invalid" }` (it used to be a 500).
- **The default sort is `official`** (18 November 2026, later the same day). `GET /systems` without `q` and without
  `sort` returns official register entries first (kind `official_register`), then the other kinds in the order of
  `/meta` → `kinds`, and inside a kind by country **name**, then by system name. The response says `sort: "official"`
  (it used to say `country`). `sort=official` can also be asked for; `dir=desc` reverses the order of the kinds only.
  With `q` the default is still `relevance`. `sort=country` is unchanged and still available.
- **Names sort under their first letter or digit.** `sort=name`, `sort=public_body` and the name used as the second
  key of every other sort ignore leading punctuation, quotes, brackets, dashes and spaces (`"Laura": …`, `[System 1]`,
  `(…)`, `- …` no longer come before A), and ignore capitals and accents (`aip_fold`). Only the order changes; the
  names are returned as the source wrote them.
- **An unknown enum value answers 400**, as this document always said: `status=nope` used to answer `200` with no
  results, because only the form of the value was checked. Now every enum filter of `/systems` and `/export.csv`
  (`kind`, `level`, `status`, `policy_area`, `function`, `technology`, `role`, `personal_data`, `impact_assessment`)
  accepts only the codes of `/meta` (for `role`: the codes of `enums.automation_level`); anything else, also inside a
  comma list, answers `400 { error: "invalid", field }`. An empty value is still "no filter".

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
  `last_refresh_error`) and in the run. The same holds when enough rows come back but fewer than half of the register's
  entries are **found again** among them (the source changed its ids or its format): that used to be accepted as
  "everything withdrawn, everything new". The rule applies to a source with at least 4 live entries; below that a share
  means nothing, and a real replacement of one or two entries goes through.
- **Sources that re-key every edition.** New York City and Connecticut publish a yearly list with the year in the entry's
  id. Their adapters declare `rekeys`: an entry whose id is unknown is recognised by its public body and name (when
  exactly one entry of the register and one row of the download share them) and **keeps its register id**; it is a
  "changed" row if a field differs, otherwise nothing is recorded. Entries that cannot be matched one to one are new
  and withdrawn as before. The match rule above does not apply to these two sources.
- **A hidden entry stays hidden under a new id.** When a new row has the same public body and name as a hidden row of
  the same source, it arrives hidden with the same reason; the run report (`sources[].hidden_carried`, a warning in the
  log) and the entry's administration log say so. If it is a different system after all, unhide it in the panel.
- **Snapshots.** A refresh in which at least one source was refreshed records a snapshot: `2026-12`, or `2026-12-r2` for a
  second refresh in the same month. A refresh in which **every source failed records none**: `data_as_of`, the snapshot
  and the public list of changes do not move, the run is "failed" with `snapshot: null`, and the sources it did not touch
  keep their status. The snapshot row is written in the same transaction as the first refreshed source, so a crash
  cannot leave an empty snapshot behind.
- **Runs.** One waiting or running refresh only (`algo_runs_open_idx`, migration 037): "Run refresh now" pressed twice
  queues one run. The 90-minute job lock is pushed forward while a run works; a run left "running" is taken up again
  only once it is older than the lock. A scheduled refresh that **failed** is tried again once a day while the catch-up
  window is open. The window now crosses a month end (schedule on day 28). `npm run register:refresh` holds the same
  lock as the worker job (a dry run needs none).
- **Downloads** are cut off at the size limit while they are read (80 MB by default), not after. Only public addresses
  are fetched (see `docs/INCIDENT-MAP.md`, Monthly check).
- **Archive.** Raw files as downloaded, the run log and the Excel export, under `HUB_STORAGE_DIR/algorithm-register/<snapshot>/`
  (rows in `algo_files`). Back up the storage volume, as for the Hub's archive.
- **Politeness.** User-Agent `aipolicy-research/1.0 (public-sector algorithm register)`; robots.txt honoured (including a
  Crawl-delay that applies to us); one request at a time per host with a pause; no login, no CAPTCHA, no browser automation.
- **By hand.** `npm run register:refresh -- --dry-run` (compare only), `-- --source <id>[,<id>]`, `-- --examples` (show sample
  differences). On the server: `docker compose -f deploy/docker-compose.yml exec worker node dist/worker.js register-monthly`.

### On the shared job queue (M4.5, 18 November 2026; migration 070)

The schedule, the run record (`algo_runs`), "Run refresh now", the job lock and every rule above are unchanged; the
existing refresh tests (`algorithms.test.ts`, `audit-register.test.ts`) pass unchanged. What changed is how the
downloads are made:

- **One queue job per source.** A run enqueues one `register_source` job per adapter (the US federal inventory's two
  sources share one download, so one job) in the shared queue (`intel_jobs`, queue `register`, dataset
  `algorithm-register`), with the idempotency key `register:<period>:<sources>:run-<id>.<retries>`. The run works its
  own jobs (`runBy: 'owner'`: the shared `queue` worker job never takes them) and waits for them.
- **Retries and dead letter per source.** A server error (5xx) or a network failure is tried once more at once; any other
  failure (robots.txt, a refusal, a parse error) is not. After the last attempt the job is in the dead letter with its
  error and error class; the source fails in the run and **keeps last month's rows**, as before. "Retry" on such a job in
  the automation centre after its run has finished queues a new refresh of that source (run `requested_by` "dead-letter
  retry (automation centre)"; the retried job is closed with a note).
- **Attempts and documents.** Every try is a row in `src_attempts` (with its job) against the source's registry entry
  (created from `algo_sources` if the hourly sync has not seen it yet). Every downloaded file is recorded through the
  document store (`doc_documents`/`doc_versions`, HTTP metadata and checksum; a new version only when the checksum
  changes): a copy is kept only where the source's licence permits (an open licence such as CC0, CC BY, Licence
  Ouverte, OGL), otherwise metadata and checksum only. The run's own archive under
  `algorithm-register/<snapshot>/raw/` is kept exactly as before.
- **Staged, then written.** A job never writes the register: what it downloaded is staged (`algo_refresh_fetches`,
  `algo_refresh_files`) and the run writes the register only once every download is in — the network circuit breaker
  (a run that cannot reach a large share of the hosts writes nothing) now adds up the hosts of all the jobs of the run.
  The half-rows guard, the "found again" guard, re-keying, hidden carry-forward, "a failed source keeps its rows" and
  "a snapshot only when a source was refreshed" run on the staged rows unchanged. Staged copies are deleted once the
  run has written and archived them.
- **Taken up again.** A run taken up after a crash finds its jobs by their keys: a download already staged is not
  downloaded again, and a source already written by the earlier attempt is reported, not written twice, into the same
  snapshot. A scheduled run retried the next day (after it failed) gets a new key and downloads afresh.
- **Admin.** The run page (`GET /admin/api/intel/register/runs/:id`) lists the run's per-source jobs; the automation
  centre lists the type `register_source` with its runs, retries and dead letter.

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

Added 18 November 2026: the admin list of systems searches without regard to accents; **Switch refresh off** asks for
confirmation and says what happens to the source's entries; the result is confirmed by name. Tests of the audit
findings: `api/test/audit-register.test.ts`. Migration `037_database_audit_fixes.sql` adds `algo_systems.search_fold`
and `start_sort` (generated columns), the function `aip_fold` and the index `algo_runs_open_idx`.

## New adapters, switched off (M2.9, 23 Nov 2026)

`api/src/algorithms/adapters/pending.ts` ports the research collectors of ten carried-forward sources: the French
inventories on data.gouv.fr (`frOdap`, `frLaRochelleVille`, `frLaRochelleCda`, `frIdf`, `frAntibes`, `frNantes`,
`frParis`: the dataset API gives the current address of the named resource), the Swiss federal list of AI projects
(`chBundKi`, CSV), the Basque catalogue (`esPvCatalogo`, XLSX) and Chile's Repositorio de Algoritmos Públicos
(`clGoblab`, paged JSON API). They are **not in `ADAPTERS`**: the monthly refresh does not run them and their sources
stay carried forward. `api/test/register-adapters.test.ts` runs each on the files the 2026-11 baseline was built from
(`api/test/fixtures/register-adapters`, gzip, personal data removed where the adapter does not keep it) and requires
equality with the baseline field by field: **486 of 486 entries equal** (ODAP 120, La Rochelle 6 + 4, Île-de-France 9,
Antibes 14, Nantes 2, Paris 5, Switzerland 116, Basque 17, Chile 193). The Swiss reviewed project-lead values that
contain a name are keyed by a hash, so no name is kept in the code.

**Before switching one on**: on the real server, `npm run register:compare-adapter -- <key> [--examples]` downloads
live (shared client, robots.txt, politeness) and diffs against the stored rows with the refresh's own pure diff; it
writes nothing. When the differences are the source's own updates since 17 Nov 2026, move the adapter into `ADAPTERS`
(and its source's `refresh_mode` follows through the sources sync). The build sandbox cannot resolve public names, so
no live run was possible here. The Swiss `source_updated` is the date shown on the publisher's page when the collector
ran (2026-09-10): check it on the live comparison.

## Provenance values (M2.10, 23 Nov 2026, migration 193)

The four basis columns accept six values (database CHECK, validated: source_field, rule, not_coded, extracted,
ai_suggested, human_confirmed). A person confirms or corrects one coded field of one entry in
`algo_coding_confirmations` (`/admin/api/intel/register-coding/:id/confirm`, hub:edit, note required, activity log);
the entry itself is never edited and the monthly refresh is unchanged. View `algo_coding_provenance` gives the code and
basis in force (`human_confirmed` while the entry's compared content is the one confirmed; otherwise the stored ones,
the confirmation shown as stale). `ai_suggested` is reserved for AI suggestions kept apart in `ai_operations`
(M4.7): **none is made — AI is off**, and a suggestion is never shown as a statement of the source. No public route
reads the view yet: the provenance labels are a DRAFT (`site/src/content/drafts/public-fields.json`).

## What is public of the coded fields (24 Nov 2026, migrations 205–208)

Owner decision of 24 Nov 2026 ("Hide until a person checks"; `docs/architecture/DECISIONS.md`). **Policy area,
function and role in decisions** are public (site, app, `/v1/algorithms/*`, CSV, Excel, `/v1/intelligence/sectors*`,
the dataset dictionary) only when the register itself states the value (basis `source_field` or `extracted`) or a
person has confirmed it (`human_confirmed`). A value produced only by our keyword rules (basis `rule`, or an AI
suggestion) is **withheld**: code `null`, public basis `not_checked` (label "Keyword rule, not yet checked by a person:
not shown"; on the site "Not yet checked"). "Not coded" / "not stated" (basis `not_coded`) is no claim and is shown as
before. **Technology is unchanged.** Stored rows are never edited; the admin sees every stored value.

- **Where:** view `algo_public_coding` (migration 205) gives the public value and basis per entry; every public reader
  joins it (`src/algorithms/public-coding.ts`: `PUBLIC_JOIN`, alias `pc`; `withPublicCoding` for `s.*` readers).
  Filters, facets, sorting, dashboard/country/source breakdowns and completeness read `pc.*`; a withheld value counts
  as one row with code `null` and `withheld: true`. List items carry `policy_area_basis`, `function_basis`,
  `role_basis`. `coding_provenance` on one system takes these three from the public values.
- **Changes:** a recorded change of these fields may hold a rule value, so `/changes`, the dashboard's latest changes
  and a system's `history` leave those fields out, and a "changed" record with nothing else is not public
  (`PUBLIC_CHANGE_SQL`). The admin's run changes show everything.
- **Excel:** the stored workbook is rebuilt on the next download after any confirmation (and once after migration
  205, which removed the stored workbook rows written with rule codes).
- **Confirmations stay current** while the entry's compared content (`content_hash`) **or** the source's own text
  (`algo_source_hash(row)`: body, names, language, description, category, status wording, dates, developer, risk
  label, impact-assessment detail, human-oversight and legal-basis texts; stored as `algo_coding_confirmations.source_hash`)
  is the one confirmed — so re-deriving the codes with corrected rules does not undo a person's check; a change of the
  source's text makes it stale (and the value is withheld again). `algo_coding_provenance` uses the same rule.
- **A person may confirm "not stated" / "not coded"** (the register states no value): shown as such with basis
  `human_confirmed`.
- **Review list (admin):** Intelligence Hub → Algorithm Register → "Codes to check" (`GET
  /admin/api/intel/register-coding/review?field=automation_level|policy_area|function&q=&source=&page=`, hub:view):
  every withheld value with the source text, the rule's code, a stale earlier confirmation; "Check" confirms or
  corrects it with a required internal note (`POST …/:id/confirm`, hub:edit). Open **proposals** (below) come first,
  each with `proposal: { code, label, quotation, note, proposed_by, proposed_at, source_text_changed }`; the dialog
  starts on the proposed code; `proposed` counts the open proposals per field. **Only this route writes a
  confirmation** (`confirmCoding`, recorded in the signed-in staff member's name and audit-logged); nothing automatic
  does.
- **The 21 corrections of the source audit**, as revised by the independent re-check of the same day
  (`INDEPENDENT-RECHECK-HOME-REGISTER-2026-11-24.md` (owner\'s report archive, outside this repository), Check 2: only what the register states; "Niet van
  toepassing" / "No procede" → `not_stated`; Apeldoorn Copilot → `human_decides_with_support`; Rotterdam noise →
  `not_stated`; Swiss ground robotics → `defence`; full quotations), are in
  `api/data/algorithm-register/coding-proposals-2026-11-24.json`. **They are proposals, not confirmations** (24 Nov
  2026, migration 208): the audit and the re-check were automated research-integrity reviews (AI agents), not a
  person, so "Confirmed by a person" would be untrue. After every snapshot import `applyCodingProposals`
  (`src/algorithms/coding.ts`) stores them in `algo_coding_proposals` (proposed code, the register's quotation in
  full, the note "Proposed by the 24 Nov 2026 source audit — confirm or correct", `proposed_by` naming the automated
  review — never a person or staff user): idempotent; an open proposal with another code or quotation is closed as
  `replaced`; a field a person has ever confirmed is not proposed again. **Publicly nothing changes**: the value
  stays as its stored basis gives it (a keyword-rule value withheld, "not yet checked"). When a staff member confirms
  or corrects the field in "Codes to check", the normal confirmation applies in their name and the proposal is
  closed (`confirmed` / `corrected`, `confirmation_id`). Migration 208 moved the confirmations the audit had
  written earlier (its two `confirmed_by` labels) into open proposals, deleted them from
  `algo_coding_confirmations` and removed the stored workbook rows. **On the server:** run `npm run
  register:import-snapshot` once (it changes no entry; it applies migrations 205–208, the landing-page corrections
  and the 21 proposals).
- **Counts on the audit copy** (9,821 live entries, after 205–207 and the 21 audit values then recorded as
  confirmations — since migration 208 those 21 are proposals, so the "confirmed" figures below are 0 until staff
  confirm them, and each of the 21 values returns to what its stored basis gives): policy area shown 7,895
  (6,487 from the source's category, 4 confirmed, plus 1,404 not coded), withheld 1,926; function shown 2,430 (533 +
  2 confirmed, plus 1,895 not coded), withheld 7,391; role in decisions shown 8,697 (120 from a source field, 15
  confirmed of which 5 "not stated", plus 8,562 not stated), withheld 1,124.

### Keyword rule for role in decisions (derive.ts, 24 Nov 2026)

`automationLevel` reads a negation **within the clause** (back to the last `. ; : ! ?`, line break or "but"-word, at
most 100 characters) instead of the fixed 30 characters of `shared/derive.py`, and knows a few more phrases
(`AUTOMATION_EXTRA`: "no independent decisions", "geen zelfstandige besluiten", "niet besluitvormend", "full autonomy",
"no manual review", "geen sprake van menselijke tussenkomst", …). `status()` maps the Basque "En desuso" to
`decommissioned` (`STATUS_EXTRA`). `derive-data.ts` stays the generated copy of the research module; these additions
live in `derive.ts` and must be ported to `shared/derive.py` when it is next rebuilt. On the baseline files of the ten
pending adapters the only changed values are the two Basque tools (`register-adapters.test.ts` records them). A refresh
of an automatic source will re-derive some role codes; they stay withheld unless a person confirms them, and a
confirmation survives the re-derivation (source hash).

### Landing pages and the methodology sentence (24 Nov 2026)

- `src/algorithms/source-corrections.ts` (applied by every import) and migration 206: `us-vt-ai-inventory` →
  https://digitalservices.vermont.gov/ai (the Agency of Digital Services page listing the Inventory of Automated
  Decision Systems); `us-ca-high-risk-ads` → CDT's "Reports to the State Legislature" page, with a note that CDT
  publishes the inventory only as a report (no web page of its own). Both opened on 24 Nov 2026; data files unchanged.
- The methodology no longer says names and descriptions are "not translated, shortened or edited". What the code does
  (checked in the adapters and on the 9,821 rows): text from the register's own fields, original language, never
  translated; several description fields joined, usually each under a label naming the field (some sources, e.g.
  Antibes and Île-de-France, join without labels); HTML markup removed; texts over 4,000 characters cut (marked " […]"
  in the text, or in the notes for one Brazilian entry). Same statement in `/methodology` `limits`, the codebook,
  the Excel "Read me" and `ds_datasets.limitations` (migration 207). Changelog v1.14.10 (`site/src/content/changelog.json`).
