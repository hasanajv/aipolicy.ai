# AI Incident Map (database of the Bias Registry arm)

A sourced map and timeline of documented cases in which automated or AI systems harmed people, built from court
rulings, regulator decisions, official inquiries and press reports. It lives inside Arm 1, the Bias Registry, and is
separate from the Registry's own reports (which come from the public) and from the two Intelligence Hub databases.

Data specification and collected cases: `research_notes/Incident map/` in the working folder (outside this
repository): `SPEC.md` (case schema and the binding accuracy rules), `<collector>/cases.jsonl`.

## Publication rule (binding)

Cases name real organisations. **Nothing becomes public automatically.** Every case has an editorial state:
`candidate` → `in_review` → `published` (or `rejected`, `unpublished`). The public API returns only `published`
cases. The monthly run only creates candidates and flags; a person publishes. Every publish, edit and unpublish is
recorded with who and when. A published case always shows its legal status, evidence grade, sources and, for
matters not decided by a court or regulator, the subject's position.

## Pages (website and app, same code)

| URL | Page |
|---|---|
| `/registry/` | The arm page: gains one large clickable panel that opens the Incident Map |
| `/registry/incident-map/` | Dashboard: interactive world map, timeline, key figures, breakdowns, latest cases |
| `/registry/incident-map/cases/` | Explorer: search, filters, sortable list |
| `/registry/incident-map/case/?id=IM-…` | One case: summary, status, timeline, sources, subject's position |
| `/registry/incident-map/timeline/` | All cases on a time axis |
| `/registry/incident-map/changes/` | What was added or updated, per monthly update |
| `/registry/incident-map/methodology/` | What is included, evidence grades, legal statuses, corrections, right of reply |

## Public API contract (`/v1/incidents`) — read-only, published cases only

- `GET /meta` → `{ data_as_of, next_update, schedule, enums: { sector, system_type, harm_types, protected_grounds,
  legal_status, evidence_grade, deployer_type, ai_involved } each `[{ code, label, definition? }]`,
  status_groups: [{ code: established|alleged_or_pending|reported, label, statuses: […] }] }`
- `GET /dashboard` → `{ data_as_of, next_update, totals: { cases, countries, established, alleged_or_pending,
  reported, with_official_source }, by_year: [{ year, n, established, alleged_or_pending, reported }],
  by_country: [{ code, name, n }], by_sector, by_system_type, by_harm, by_grounds, by_status, by_deployer_type
  (each `[{ code, label, n }]`), sanctions: { cases_with_amount, largest: […] }, latest: [case cards] }`
- `GET /map` → `{ countries: [{ code, name, n, established }], points: [{ id, title, lat, lon, country, place,
  year, status_group, sector }] }` (cases without a specific place carry no point and are counted on the country)
- `GET /timeline?from=&to=` → `{ items: [{ id, title, date, year, country, sector, status_group, event }] }`
- `GET /cases?q=&country=&sector=&system_type=&harm=&grounds=&status=&status_group=&grade=&deployer_type=&ai=&year_from=&year_to=&sort=&dir=&page=&pageSize=`
  → `{ total, page, pageSize, items: [{ id, title, country, country_name, place, date_start, date_key, sector,
  system_type, deployer, harm_types, legal_status, status_group, evidence_grade, people_affected, labels }], facets }`
- `GET /cases/:id` → the full case per `SPEC.md` (minus internal review fields), `sources` with type and publisher,
  `timeline`, `related`, `published_at`, `updated_at`, `corrections: [{ date, note }]`, `history`
- `GET /changes?page=` → `{ items: [{ id, title, change: added|updated|status_changed|corrected|withdrawn, date, note }] }`
- `GET /methodology` → inclusion rules, evidence grades, legal statuses, corrections and right-of-reply text
- `GET /export.csv` (same filters as `/cases`), `GET /dataset` → Excel workbook of published cases

Public id: `IM-` + 4–6 digits or a short hash, stable for the life of the case.

## Backend notes: what the API returns where the contract above is silent (17 November 2026)

No field of the contract was renamed. These are clarifications and additions. The API is mounted at `/v1/incidents`.

- **Published only.** Every endpoint reads only cases whose editorial state is `published`. A case in any other state
  answers `404` by id and is absent from every list, count, facet, map, timeline, change list and download. Before
  anything is published the lists are empty, the totals are 0, `data_as_of` is `null` and `/dataset` answers `404`:
  the pages must handle an empty database.
- **Ids** are `IM-` + 6 hexadecimal characters (for example `IM-3FA9C2`), derived from the case's key, so they are the
  same on every server and never change. In the rare case of a clash an id has 8 characters. Accept `^IM-[0-9A-F]{6,8}$`
  (`/meta` → `id_pattern`). `/cases/:id` accepts either case.
- **`/meta`**: `enums` is `{ name: [{ code, label, definition? }] }` for `sector`, `system_type`, `harm_types`,
  `protected_grounds`, `legal_status`, `evidence_grade`, `deployer_type`, `ai_involved`, and also `source_type`, `change`,
  `related_kind`. `status_groups: [{ code, label, definition, statuses }]`. Also `fields` (field → label), `sorts`,
  `page_size`, `id_pattern`, `downloads`, `contact`, `schedule: { day, hour_utc, enabled }`.
- **Case card** (items of `/cases` and `dashboard.latest`): the contract's fields plus `year`, `deployer_type`,
  `ai_involved`, `protected_grounds`, `has_point`, `published_at`. `labels` is `{ sector, system_type, ai_involved, deployer_type,
  legal_status, status_group, evidence_grade, harm_types: [label, …] }` (same order as `harm_types`).
- **`/cases`**: enum filters take one code or several separated by commas (`status=pending_litigation,regulator_decision`).
  `harm` and `grounds` match a case that has any of the given codes. `country` also matches `other_countries`.
  `ai` is the `ai_involved` code. `grade` is `A`, `B` or `C`. `q` searches title, formal case name, organisation, system
  name, summary and outcome (word prefixes) and finds an id. `sort` is `relevance` (default with `q`), `date` (default:
  key date, newest first), `start`, `title`, `country`, `sector`, `status`, `grade`, `deployer`, `published`; `dir=asc|desc`.
  `pageSize` 1 to 100 (default 25); `facets=0` skips the facet counts. The response also has `pages`, `sort`, `dir`.
  An unknown value answers `400 { error: "invalid", field }`.
- **Facets**: `facets: { country, sector, system_type, harm, grounds, status, status_group, deployer_type, ai, grade }`,
  each `[{ code, label, n }]`, counted with every other filter applied but not the facet's own.
- **`/cases/:id`**: every public field of `SPEC.md` (never `collector_confidence`, `review_note` or editors' notes), plus
  `country_name`, `year`, `status_group`, `status_source_url`, `subject_position_required` (true when the status group
  is not `established`), `labels`, `definitions: { legal_status, status_group, evidence_grade, system_type, ai_involved }`.
  `other_countries` is `[{ code, name }]`. `sources: [{ index, url, title, publisher, type, type_label, date, language,
  supports, quote, retrieved_at, last_checked, link_ok, establishes_status }]` (`link_ok`: `true`, `false`, or `null`
  when the link could not be judged). `timeline: [{ date, event, source, source_url }]` (`source` is a 0-based index into
  `sources`). `related: [{ kind, kind_label, note, url }]`. `published_at` is the first publication; `updated_at` the
  last public change. `corrections: [{ date, note }]` newest first. `history: [{ date, change, change_label, note }]`
  is the public history of the case (added, updated, status changed, corrected). `right_of_reply: { text, contact }`.
- **`/dashboard`**: also `schedule`, `totals.sources`, `by_status_group`, `by_grade`, `by_ai_involved`, `latest_changes`
  (item shape of `/changes`). `by_status` rows carry `status_group`. `sanctions: { cases_with_amount, note, largest:
  [{ id, title, country, country_name, year, amount, currency, legal_status, status_group }] }` (up to 8). Amounts are
  in the currency of the decision and are **not converted**, so do not chart them on one axis or call one "the largest fine".
- **`/map`**: `countries` rows also have `alleged_or_pending` and `reported`. `points` rows also have `country_name`. Only
  cases with a specific place have a point; the others are counted on their country (most cases have no point).
- **`/timeline`**: one item per case, dated by its key date; `event` is the timeline entry of that date (or the last
  entry), possibly `null`. `from` and `to` accept `YYYY`, `YYYY-MM` or `YYYY-MM-DD`. `events=all` returns one item per
  timeline event of every case instead. Dates can be a year or a year and month only: do not assume a day.
- **`/changes`**: `{ total, page, pageSize, pages, items, months: [{ month, added, updated, status_changed, corrected,
  withdrawn }], types }`; items also carry `change_label`, `country`, `country_name`, `sector`, `status_group`. Optional
  `type=` and `month=YYYY-MM`. A withdrawn case is no longer published, so it is not listed (a `withdrawn` entry is
  visible only if the case was published again later).
- **`/methodology`**: `{ what_it_is, what_it_is_not: [], inclusion: { intro, rules: [], excluded: [] }, wording: [],
  evidence_grades: { intro, note, items: [{ code, label, definition }] }, legal_statuses: { intro, note, groups: [{ code,
  label, definition, statuses: [{ code, label, definition }] }] }, subject_position, publication, corrections: { text },
  right_of_reply: { text, contact }, update: { text, uses_ai: false, ai_note }, ids, licence_note, enums, codebook:
  [{ column, meaning }] }` plus the clock (`data_as_of`, `next_update`, `schedule`). These texts are drafts awaiting the
  owner's approval: render them from the API, do not copy them into the pages.
- **Downloads**: `/export.csv` (UTF-8 with BOM, labels instead of codes, lists joined with "; "; a cell starting with
  `=`, `+`, `-` or `@` gets a leading apostrophe; header `X-Total-Count`) and `/dataset` (Excel: Read me, Cases, Sources,
  Timeline, Codebook; built at the moment of the request from the published cases).
- **Caching and limits**: `Cache-Control: public, max-age=300`. Per client: `/cases` 240 per 10 minutes, `/export.csv` 30
  per 10 minutes, `/dataset` 20 per hour.
- **Preview data**: the default import puts every case `in_review` (nothing public). For the preview database only
  there are two flags: `--publish-established` (grade A, collector confidence high, established status: few cases,
  because the collectors mark most rows `medium`) and `--publish-preview` (every case that passes the blocking points
  of the pre-publication checklist: required fields, a source that was reachable when collected, a source for the legal
  status, the organisation's position where the matter is not established). Both record the publisher as
  "import (preview)". The live server uses neither.

## Backend: where things are (17 November 2026)

| What | Where |
|---|---|
| Repository snapshot (valid cases, validation report, hold list, manifest with checksums, sample cases for the admin demo) | `api/data/incident-map/snapshot-2026-11/` |
| Build the snapshot from the research folder | `cd api && npm run incidents:build-snapshot -- "<…/research_notes/Incident map>"` (`src/incidents/build-snapshot.ts`, row rules in `validate.ts`) |
| Import the snapshot | `npm run incidents:import-snapshot [-- --publish-established \| --publish-preview]` (`src/incidents/import.ts`) |
| Tables | migration `035_incident_map.sql` (all start with `im_`) and `036_incident_hold.sql` |
| Public API | `api/src/routes/incidents.ts` (mounted at `/v1/incidents`) |
| Enums, labels, definitions, methodology texts, seed feeds, keywords | `api/src/incidents/constants.ts` |
| Editorial rules (checklist, publish, unpublish, audit trail, public changes) | `api/src/incidents/store.ts` |
| Excel export | `api/src/incidents/workbook.ts` (built on request from the published cases) |
| Monthly check and its command line | `api/src/incidents/monthly.ts`, `npm run incidents:monthly [-- --dry-run] [--only intake,links,status,snapshot] [--list]` |
| Worker job | `incidents-monthly` in `api/src/worker.ts` (own lock; same schedule as the Hub: settings `intel.monthly`) |
| Admin API | `api/src/admin/incidents.ts` (`/admin/api/incidents`, area `reports`: admins and analysts) |
| Admin pages | `admin/src/pages/incidents/` (Bias Reports → Incident Map); demo data `admin/src/demo-incidents.js` |
| Tests | `api/test/incidents.test.ts` |

### Snapshot build

Reads `<collector>/cases.jsonl` for `europe`, `north_america`, `rest_of_world`, `core_and_genai`. It can be run again at any
time. A line that is not valid JSON or a row that breaks the specification (missing required field, unknown code,
country that is not a two-letter code, date that is not `YYYY`, `YYYY-MM` or `YYYY-MM-DD`, no source with a web address)
is skipped and listed in `validation-report.json`; it never stops the build. One case per `key`: inside one collector's
file the last line with a key is used, between collectors the first collector. Fields that are not in the specification
(for example `raw_extract` on a source) are not copied. Coordinates are kept only when both are given together with a
place; a case without them has no point and is counted on its country. `build/hold.json` (`[{ "key", "reason" }]`) is
copied into the snapshot and onto its cases.

### Import and editorial state

- Default: every new case is `in_review`. This is what `deploy/first-data.sh` runs.
- `--publish-established` and `--publish-preview` are for the preview database only (see the Backend notes above). Both
  record the publisher as "import (preview)".
- A held case (hold list) is never published by a flag. In the admin panel it shows "Held for editorial decision:
  <reason>"; only an admin can publish it while the hold stands, or an editor clears the hold first.
- Running the import again updates cases that are not published, except fields an editor changed in the admin panel
  (the sources and the timeline each count as one field). It never changes the state of a case a person has touched.
- A case a person published is never changed by an import. If the snapshot differs, the difference is kept on the case
  and shown in the editor with **Apply** and **Set aside**.

### Pre-publication checklist (computed by the server)

Required fields filled in; at least one source that opens; the legal status has a source among the case's sources (at
import: the first source); the organisation's position is present when the status group is not `established`; summary
between 15 and 125 words; title of 90 characters at most. Also listed when they apply: a hold, the collector's note for
the reviewer, evidence grade C with a status other than "reported only", a dead first source. Open points are warnings.
An admin can publish over them ("Publish anyway"); an analyst cannot. Either way the publication is recorded with the
person's name, and "anyway" with the open points.

### Public list of changes

`added` when a case is published; `updated` when a public field, the sources or the timeline of a published case change
(internal notes never count); `status_changed` when the legal status changes (the change asks for its source);
`corrected` when a correction note is added; `withdrawn` when a case is unpublished. The list shows only cases that are
published at the time of the request.

### Monthly check

No AI and no paid service. It reads the enabled feeds of `im_feeds` (RSS/Atom, or a web page whose links are read),
keeps items whose title or summary match the keyword rules and that are not older than 120 days, and stores them as
candidates unless the address is already a candidate or a source of a case. It then opens every source address of the
published cases (HEAD, then GET; `robots.txt` respected; a pause per host): 2xx/3xx = opens, 404/410/5xx or a vanished
host = broken, 401/403/429 or a time-out = could not be judged. It flags alleged or pending cases whose status is older
than the setting (default 6 months) and stores the published dataset (Excel and JSON) and the run log under
`HUB_STORAGE_DIR/incident-map/<month>/`. It never publishes, edits or unpublishes a case. A clearly marked, empty AI
hook is in `monthly.ts` (`aiHook`); nothing calls a model.
