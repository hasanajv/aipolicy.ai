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
matters that are alleged, pending or reported, the subject's position.

**Every verifiable case is included and classified correctly** (owner's decision, 18 November 2026), also those in
which the organisation prevailed: a claim that a court or regulator rejected, a finding of no violation, a fine or ban
that a court annulled. They form a fourth status group, **Not upheld**, and are never counted or shown as findings of
harm (see "The fourth status group" below).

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
  status_groups: [{ code: established|alleged_or_pending|reported|not_upheld, label, statuses: […] }] }`
- `GET /dashboard` → `{ data_as_of, next_update, totals: { cases, countries, established, alleged_or_pending,
  reported, not_upheld, with_official_source }, by_year: [{ year, n, established, alleged_or_pending, reported,
  not_upheld }],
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
  is `alleged_or_pending` or `reported`; false for `established` and `not_upheld`), `labels`, `definitions: { legal_status, status_group, evidence_grade, system_type, ai_involved }`.
  `other_countries` is `[{ code, name }]`. `sources: [{ index, url, title, publisher, type, type_label, date, language,
  supports, quote, retrieved_at, last_checked, link_ok, establishes_status }]` (`link_ok`: `true`, `false`, or `null`
  when the link could not be judged). `timeline: [{ date, event, source, source_url }]` (`source` is a 0-based index into
  `sources`). `related: [{ kind, kind_label, note, url }]`. `published_at` is the first publication; `updated_at` the
  last public change. `corrections: [{ date, note }]` newest first. `history: [{ date, change, change_label, note }]`
  is the public history of the case (added, updated, status changed, corrected). `right_of_reply: { text, contact }`.
- **`/dashboard`**: also `schedule`, `totals.sources`, `by_status_group`, `by_grade`, `by_ai_involved`, `latest_changes`
  (item shape of `/changes`). `by_status` rows carry `status_group`. `sanctions: { cases_with_amount, note, largest:
  [{ id, title, country, country_name, year, amount, currency, legal_status, status_group }] }` (up to 8; cases of the
  group `not_upheld` are never in it and are not counted in `cases_with_amount`). Amounts are
  in the currency of the decision and are **not converted**, so do not chart them on one axis or call one "the largest fine".
- **`/map`**: `countries` rows also have `alleged_or_pending`, `reported` and `not_upheld`. `points` rows also have `country_name`. Only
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
- **Caching and limits** (changed 18 November 2026): lists and aggregates (`/dashboard`, `/map`, `/timeline`, `/cases`,
  `/changes`, the downloads) `Cache-Control: public, max-age=60`; the fixed texts (`/meta`, `/methodology`) `max-age=300`;
  **one case (`/cases/:id`) `no-cache`**, so an unpublished case disappears at once and is never shown from a browser's
  cache. Per client: every route together 900 requests per 10 minutes (`429 { error: "rate_limited" }`), and within that
  `/cases` 240 per 10 minutes, `/export.csv` 30 per 10 minutes, `/dataset` 20 per hour.
- **Preview data**: the default import puts every case `in_review` (nothing public). For the preview database only
  there are two flags: `--publish-established` (grade A, collector confidence high, established status: few cases,
  because the collectors mark most rows `medium`) and `--publish-preview` (every case that passes the blocking points
  of the pre-publication checklist: required fields, a source that was reachable when collected, a source for the legal
  status, and the organisation's position where the matter is alleged, pending or reported; evidence grade C with any
  status is published, see "The fourth status group" below). Both record the publisher as "import (preview)". The live server uses neither, **and cannot**: with
  `NODE_ENV=production` both flags are refused before anything is read or written, unless the operator sets
  `INCIDENTS_ALLOW_PREVIEW_PUBLISH=1` for that one command (for a preview database that runs in production mode).
  What the import publishes is the **baseline** of the list of changes (see `/changes` below), not news.

### Changes after the audits of 18 November 2026 (what a client can see)

Nothing of the contract was renamed or removed. Additions and corrections:

- **Search ignores accents** (`q` of `/cases` and `/export.csv`): `sao paulo` finds "São Paulo". Both the text and the
  query are folded the same way (SQL function `aip_fold`, migration 037); `q` now also matches the place.
- **`sort=country` sorts by the country name** that is shown (Denmark before Germany), not by the ISO code.
- **A page beyond the last one answers the last page** (`page` in the response is the page returned; `total` and
  `pages` are right). `/cases` and `/changes`. The site can trust `page` from the response for "showing x–y of n".
- **`/changes` leaves out the baseline.** A case the import published (the first load of a database) is not listed as
  "added". The list, `total`, the `type=` filter and `months` all count the same lines, so `type=added` returns exactly
  `months[].added` lines. New field `baseline: { cases, date, included, note }` (how many published cases belong to the
  baseline). `?baseline=include` lists them too, each item with `baseline: true`. `dashboard.latest_changes` leaves them
  out as well. A case page's own `history` still starts with its "added" line (with `baseline: true` when it applies).
  A case a person publishes in the admin panel is "added" as before.
- **`/timeline`**: `from`/`to` must be real dates (`2024-13` answers `400`); `/changes?month=` likewise. At most 5,000
  items are returned; if there were more, `truncated: true` and a `note` are added (narrow with `from` and `to`).
- **A NUL character** in an address or query answers `400 { error: "invalid" }` (it used to be a 500).

### The fourth status group, "Not upheld" (18 November 2026): what the site has to adapt

Nothing was renamed or removed. A client that knows three groups keeps working, but its sums no longer add up to
`totals.cases` and it has no label or colour for the new group. **Group order everywhere: `established`,
`alleged_or_pending`, `reported`, `not_upheld`.**

Two new values of `legal_status`, both in the new group:

| Code | Label | Definition |
|---|---|---|
| `claim_rejected_or_no_violation_found` | Claim rejected or no violation found | A court, tribunal or regulator examined the matter and rejected the claim, found no violation, or found the system compliant. |
| `decision_annulled` | Decision annulled | An earlier decision, fine or ban against the organisation was annulled or cancelled by a court, and no later ruling has restored it. |

The group: code `not_upheld`, label "Not upheld", definition "The matter was examined and the claim was not upheld, or
an earlier decision against the organisation was annulled. Shown so the record is complete: these are not findings of
harm."

**Response fields that gained `not_upheld`:**

| Endpoint | Field |
|---|---|
| `/meta` | `status_groups` has a fourth item; `enums.legal_status` has the two new codes (last in the list) |
| `/dashboard` | `totals.not_upheld` (number); every item of `by_year` has `not_upheld`; `by_status_group` has a fourth row (always present, `n` may be 0); `by_status` rows of the new statuses carry `status_group: "not_upheld"` |
| `/map` | every item of `countries` has `not_upheld`; `points[].status_group` can be `not_upheld` |
| `/timeline`, `/changes`, `dashboard.latest`, `dashboard.latest_changes` | `status_group` can be `not_upheld` |
| `/cases` | `status_group=not_upheld` and `status=claim_rejected_or_no_violation_found` / `status=decision_annulled` are accepted (also in comma lists); `facets.status_group` and `facets.status` include them when there are such cases; items carry `status_group: "not_upheld"` and `labels.status_group: "Not upheld"` |
| `/cases/:id` | `status_group`, `labels.status_group`, `definitions.status_group`, `definitions.legal_status`; `subject_position_required` is `false`; `sanction_amount` and `sanction_currency` are `null` (see below) |
| `/methodology` | `legal_statuses.groups` has a fourth group; new text `legal_statuses.not_upheld` (a paragraph on this group, to render after the groups); `legal_statuses.intro` says four groups; `enums`, `codebook` updated |
| `/export.csv`, `/dataset` | the columns "Legal status" and "Status group" carry the new labels; the Excel "Read me" lists the fourth group |

`dashboard.by_country` is unchanged (`{ code, name, n, established }`); `totals.with_official_source`, `totals.sources`
and the other breakdowns count every published case, whatever its group.

What a page should do with it:

- **Never add `not_upheld` to a count of harm.** `totals.cases` and `countries[].n` include these cases (they are on
  the map so the record is complete). A figure presented as "established harm" is `established` alone.
- **Sanctions.** A case of the group `not_upheld` is never in `dashboard.sanctions.largest` and is not counted in
  `sanctions.cases_with_amount`: an annulled fine is not a sanction. On the case itself (`/cases/:id`, CSV, Excel)
  `sanction_amount` and `sanction_currency` are `null`/empty for this group; the annulled amount appears in the
  `outcome` text only, as the researchers wrote it. So a page that shows "Sanction: …" from `sanction_amount` shows
  nothing for these cases, which is the intention.
- **The organisation's position** is optional for this group: `subject_position_required` is `false`, and
  `subject_position` is shown when present (as for `established`). Do not show "position missing".
- **Evidence grade C** no longer means "reported only". Its definition (from `/meta`, `/methodology` and
  `definitions.evidence_grade`) is now: "Press or NGO reporting only (at least two independent outlets, or one in-depth
  investigation). The legal status shown is as those sources report it." A grade C case can therefore carry any legal
  status and be in any group. Render the definition from the API; remove any page text that says grade C cases are
  always labelled "reported".
- A fourth colour/marker and legend entry are needed wherever the three groups are drawn (map points, the stacked
  years, country tooltips, filters, badges). The admin panel uses its neutral grey badge for it.

Backend side of the same change:

- Migration `038_incident_not_upheld.sql` replaces the generated column `im_cases.status_group` (its expression listed
  the statuses; 035 is not edited). No other constraint lists statuses or groups.
- Checklist: the organisation's position is not asked for a case that was not upheld. "Evidence grade C with a status
  other than reported only" is a note that blocks nothing (item `grade`, `ok: true, warn: true`), as is "the sanction
  amount of a matter that was not upheld is not shown as a sanction" (item `annulled_amount`). Items with `warn: true`
  are shown with an "i" in the editor and never stop a publication or an edit.
- The snapshot build warns (validation report) when a `not_upheld` row carries `sanction_amount`: the amount should be
  told in `outcome`. The row is kept and the stored amount is not lost; it is only left out of the public shapes.
- The data specification (`research_notes/Incident map/SPEC.md`, outside this repository) must list the two new values
  of `legal_status`, the fourth group, "position optional for not upheld" and the new meaning of grade C.

## Backend: where things are (17 November 2026)

| What | Where |
|---|---|
| Repository snapshot (valid cases, validation report, hold list, manifest with checksums, sample cases for the admin demo) | `api/data/incident-map/snapshot-2026-11/` |
| Build the snapshot from the research folder | `cd api && npm run incidents:build-snapshot -- "<…/research_notes/Incident map>"` (`src/incidents/build-snapshot.ts`, row rules in `validate.ts`) |
| Import the snapshot | `npm run incidents:import-snapshot [-- --publish-established \| --publish-preview]` (`src/incidents/import.ts`) |
| Tables | migration `035_incident_map.sql` (all start with `im_`), `036_incident_hold.sql`, `037_database_audit_fixes.sql` (one open run, `im_changes.baseline`, accent-insensitive search, URL check), and `038_incident_not_upheld.sql` (the status group of the two new statuses) |
| Public API | `api/src/routes/incidents.ts` (mounted at `/v1/incidents`) |
| Enums, labels, definitions, methodology texts, seed feeds, keywords | `api/src/incidents/constants.ts` |
| Editorial rules (checklist, publish, unpublish, audit trail, public changes) | `api/src/incidents/store.ts` |
| Excel export | `api/src/incidents/workbook.ts` (built on request from the published cases) |
| Monthly check and its command line | `api/src/incidents/monthly.ts`, `npm run incidents:monthly [-- --dry-run] [--only intake,links,status,snapshot] [--list]` |
| Worker job | `incidents-monthly` in `api/src/worker.ts` (own lock; same schedule as the Hub: settings `intel.monthly`) |
| Admin API | `api/src/admin/incidents.ts` (`/admin/api/incidents`, area `reports`: admins and analysts) |
| Admin pages | `admin/src/pages/incidents/` (Bias Reports → Incident Map); demo data `admin/src/demo-incidents.js` |
| Tests | `api/test/incidents.test.ts`, `api/test/audit-incidents.test.ts` (the audit findings of 18 November 2026), `api/test/incidents-not-upheld.test.ts` (the fourth group, grade C, re-import of import-published cases, lifted holds) |

### Snapshot build

Reads `<collector>/cases.jsonl` for `europe`, `north_america`, `rest_of_world`, `core_and_genai`. It can be run again at any
time. A line that is not valid JSON or a row that breaks the specification (missing required field, unknown code,
country that is not a two-letter code, date that is not `YYYY`, `YYYY-MM` or `YYYY-MM-DD`, no source with a web address)
is skipped and listed in `validation-report.json`; it never stops the build. One case per `key`: inside one collector's
file the last line with a key is used, between collectors the first collector. Fields that are not in the specification
(for example `raw_extract` on a source) are not copied. Coordinates are kept only when both are given together with a
place; a case without them has no point and is counted on its country. `build/hold.json` (`[{ "key", "reason" }]`) is
copied into the snapshot and onto its cases. `demo-cases.json` (sample data of the admin demo build) holds ten decided
cases and, once the research files carry the new statuses, up to two that were not upheld; until then the demo takes its
two "not upheld" examples from `admin/src/demo-incidents-not-upheld.json` (the researchers' rows for the New York DFS
inquiry into the Apple Card and for Walters v. OpenAI, with only the legal status changed).

### Import and editorial state

- Default: every new case is `in_review`. This is what `deploy/first-data.sh` runs.
- `--publish-established` and `--publish-preview` are for the preview database only (see the Backend notes above). Both
  record the publisher as "import (preview)". Both are refused when `NODE_ENV=production` unless
  `INCIDENTS_ALLOW_PREVIEW_PUBLISH=1` is set for the command. Since 18 November 2026 `--publish-preview` also
  publishes a grade C case whose status is not "reported only", when it passes the blocking points (required fields, a
  reachable source, a source for the status, the organisation's position where the matter is alleged, pending or
  reported).
- A held case (hold list) is never published by a flag. In the admin panel it shows "Held for editorial decision:
  <reason>"; only an admin can publish it while the hold stands, or an editor clears the hold first.
- **A hold follows the hold list** (18 November 2026). When a later snapshot's hold list no longer contains a case, the
  import lifts the hold (history: "No longer on the hold list … the hold was lifted", result `hold_lifted`), and with a
  preview flag the case is then published like any other untouched case in review. This also holds for a case the
  import had published and then took back because it was put on the list. A hold an editor set, changed or cleared by
  hand is never touched by an import in either direction.
- Running the import again updates cases that are not published, except fields an editor changed in the admin panel
  (the sources and the timeline each count as one field). It never changes the state of a case a person has touched.
- A case a **person** published is never changed by an import. If the snapshot differs, the difference is kept on the
  case and shown in the editor with **Apply** and **Set aside**.
- A case the **import itself** published (publisher "import (preview)", so only in a preview database) follows the
  snapshot (18 November 2026): a re-import updates its status, title, summary, sources, timeline and every other
  field, **with or without a preview flag**, except fields an editor changed (result `updated_published`). No person
  approved its text, so the researchers' file stays its authority. Before this change such a case was updated only when
  a preview flag was given and no person had touched it in any way (not even a note); otherwise the difference waited
  as "Snapshot differs". The update writes no line to the public list of changes (the case is still part of the
  baseline) and sets its "updated" date. If nobody has touched the case and the new row no longer passes the blocking
  points (for example a matter now pending without the organisation's position), it goes back to review, as a first
  import would have left it (history `import_withdrawn`, result `withdrawn_unpublishable`).

### Pre-publication checklist (computed by the server)

Required fields filled in; at least one source that opens; the legal status has a source among the case's sources (at
import: the first source); the organisation's position is present when the status group is `alleged_or_pending` or
`reported` (optional for `established` and `not_upheld`); summary between 15 and 125 words; title of 90 characters at
most. Also listed when they apply: a hold, the collector's note for the reviewer, a dead first source. Open points are
warnings. Two further lines are notes only and never block (`warn: true`): evidence grade C with a status other than
"reported only", and a sanction amount on a case that was not upheld.
An admin can publish over them ("Publish anyway"); an analyst cannot. Either way the publication is recorded with the
person's name, and "anyway" with the open points.

**A published case stays under its checklist** (18 November 2026). An edit (`PUT /cases/:id`), a change of legal status
(`POST /cases/:id/status`) or applying a snapshot difference (`POST /cases/:id/import-pending`) that would OPEN a checklist
item on a published case is refused: `409 { error: "checklist_would_open", open: [text], open_items: [{ id, text, hint }],
canOverride, message }`, and nothing is saved. Examples: the sources emptied, the summary emptied, the organisation's
position removed from a matter that is alleged, pending or reported, the status moved from established to pending without a position,
the only checked source replaced by an address nobody has seen open. Items that were already open when the case was
published anyway do not block later edits. An admin may repeat the request with `anyway: true`: the change is saved, the
history line is `edited_anyway` with the open items, and the activity log records it. The editor shows the items in a
dialog ("Nothing was saved"), with **Save anyway** for admins only. The check runs inside the transaction on the row as
it is at that moment (`SELECT … FOR UPDATE`), before anything is written.

**A source that opens.** A source counts as opening when the monthly check or "Check links now" found it open, or (not
checked yet) when the collector recorded an HTTP status of 2xx/3xx. A source typed in by hand has neither, so:
`POST /admin/api/incidents/cases/:id/check-links` (button **Check links now** in the Sources card) opens every source of
that case once, with the same safety rules as the monthly check (public addresses only, robots.txt, one attempt, a time
budget of 45 seconds; 30 checks per person per 10 minutes) and records the result. The monthly check also opens the
never-checked sources of cases that are candidates or in review.

**The key of a case cannot be changed** after it is created (`400 key_immutable`): the import finds a case by its key, and
a changed key made the next import add the case a second time. The editor shows it read-only.

**Bulk actions** (`POST /cases/bulk`): `publish`, `reject`, `reopen`, and `unpublish`. Unpublishing several cases at once
is for an **admin only** (`403` otherwise), needs a reason, has the same dry run (`dry: true` lists what would leave the
public site) and is recorded in each case's history and in the activity log. It is the way back from a mistaken mass
publication. In the panel: Review queue and cases → tick the cases → **Unpublish selected…**.

**Addresses.** A source, a related link or a status source with a user name or password in it (`http://user:pw@host/`)
is refused. The database refuses a source that is not `http(s)://` (CHECK constraint, migration 037). A feed
(`POST/PUT /feeds`) must be a public address: `localhost`, private, link-local and similar addresses, in any spelling,
answer `400`.

**Deleting a case.** Only a case that was never public can be deleted (admin). Its own audit trail (`im_history`) goes
with it (ON DELETE CASCADE); what remains is the line in the activity log (`admin_audit`: who, when, title, key, state).

### Public list of changes

A line the import writes when it publishes a case carries `im_changes.baseline = true` (migration 037; existing lines by
"import (preview)" were marked by the migration) and is left out of the public list unless `baseline=include`.

`added` when a case is published; `updated` when a public field, the sources or the timeline of a published case change
(internal notes never count); `status_changed` when the legal status changes (the change asks for its source);
`corrected` when a correction note is added; `withdrawn` when a case is unpublished. The list shows only cases that are
published at the time of the request.

### Monthly check

No AI and no paid service. It reads the enabled feeds of `im_feeds` (RSS/Atom, or a web page whose links are read),
keeps items whose title or summary match the keyword rules and that are not older than 120 days, and stores them as
candidates unless the address is already a candidate or a source of a case. It then opens every source address of the
published cases, and of candidates and cases in review the addresses nobody has seen open yet (HEAD, then GET;
`robots.txt` respected; a pause per host): 2xx/3xx = opens; a 4xx such as 404 or 410, or a host name that no longer
exists = broken; 401/403/429 = could not be judged; a server error (5xx) or a time-out is tried a second time and then
also counts as "could not be judged", not as broken (a site that is down for an hour is not a dead link). A site whose
`robots.txt` itself answers 401 or 403 is treated as closed to robots (as the register's downloads and the newsroom do):
its feed fails with that reason and its links "could not be judged". None of the seed feeds is known to answer that way;
if one does, the Feeds page shows the error and the feed can be switched off or read by hand. It flags alleged or pending cases whose status is older
than the setting (default 6 months) and stores the published dataset (Excel and JSON) and the run log under
`HUB_STORAGE_DIR/incident-map/<month>/`. It never publishes, edits or unpublishes a case. A clearly marked, empty AI
hook is in `monthly.ts` (`aiHook`); nothing calls a model.

Runs (18 November 2026):

- **One run at a time.** The database allows one waiting or running run only (`im_runs_open_idx`, migration 037): "Run
  monthly check now" pressed twice, by two people, queues one run. A scheduled run that finds another run open is queued
  at the next tick of its window.
- **A long run keeps its lock.** The job lock lasts 90 minutes and is pushed forward every 30 while the run works (for
  12 hours at most), so a second worker never starts the same run beside it. A run left "running" by a worker that
  stopped is taken up again only once it is older than the lock (three times at most).
- **`npm run incidents:monthly`** goes through the same lock and the same queue as the worker job. If the worker is
  running the check, the command says so and starts nothing. `--dry-run` writes nothing and needs no lock.
- **A failed scheduled run is tried again** once a day while the catch-up window is open (default three days), as the
  same run (`stats.retries`). "Partial" (some feeds failed) is not retried.
- **The catch-up window crosses the month end**: with the schedule on day 28 and three catch-up days, a worker that
  comes back on the 1st still runs the check of the 28th. (The Hub's own monthly run still cuts its window at the month
  end; that is the Hub's code and was not changed here.)
- **Downloads are cut off at the size limit** while they are read (6 MB for a feed or page), not after.
- **Only public addresses are fetched**: IPv4-mapped and NAT64 IPv6 spellings of private addresses, carrier NAT,
  benchmark and documentation ranges are refused, on every redirect; a host name that cannot be resolved is refused
  (it used to be let through). Limit that remains: the address is checked before the request, not pinned for it, so a
  DNS answer that changes between the check and the request is not caught (DNS rebinding).

### On the shared job queue (M4.6, 18 November 2026; migration 071)

The schedule, the run record (`im_runs`), "Run monthly check now", the lock, the four steps and their rules are
unchanged (the existing tests pass unchanged). Inside a run:

- **One job per feed** (`incident_feed`, queue `incidents`): reads the feed through the shared client, stores it through
  the document store (copy only where the licence permits), records an attempt in `src_attempts`, updates the feed's
  health and writes **candidates only** (`im_candidates`) — never a case, never published.
- **One job per host for the link check** (`incident_links`, concurrency key `host:<name>`): opens that host's source
  addresses and stages the verdicts (`im_run_items`). The run writes the link results only after every host was tried;
  the network circuit breaker adds up the hosts of all the run's jobs (intake and links), and a run that trips it writes
  nothing (no statuses, no flags, no history). 5xx, 401/403/429, robots.txt and network-level failures remain "could not
  be judged", never "broken".
- Idempotency key per feed or host, period and run (`incident-feed:<period>:<feed>:run-<id>.<retries>`); a 5xx or a
  network failure is tried once more at once, anything else goes to the dead letter. A run taken up after a crash does
  not read a feed twice. A dead-letter retry after the run has finished queues a new check. The run page
  (`GET /admin/api/incidents/runs/:id`) lists the run's jobs.

### Record-keeping and periodic review (M2.1, 18 November 2026; migration 072)

Internal fields on every case (never in the public API, pages, CSV/Excel or record versions): `reviewer` (a member of
staff with access to the Incident Map), `last_reviewed_at` / `last_reviewed_by`, `next_review_at`, `last_checked_at`
(latest link check of its sources) and `review_overdue`.

- **Next review** = (last review, else first publication, else creation) + the interval of the status group, settings
  `incidents.settings.reviewMonths`, editable by administrators on *Feeds and settings → Periodic review*: alleged or
  pending **6** months, established **12**, reported **12**, not upheld **24** (a case without a group: "reported").
- Recomputed on every worker tick of `incidents-monthly` (only changed rows are written), in the monthly status step,
  after "Check links now" and when the intervals change. A published case past its date is **overdue**: a "Periodic
  review due" line in its audit trail, a review task (`rev_tasks` queue `incident_review_due`, class A, assigned to the
  reviewer when there is one), an "outdated" issue in the data quality report (detail "periodic review overdue since …";
  counted in `review_overdue`), the overview's "Periodic review due" and the case list filter `review=overdue`.
- **Mark reviewed** (`POST /admin/api/incidents/cases/:id/reviewed`, optional note) records the review in the audit trail
  and moves the date on; `PUT /cases/:id/reviewer` assigns the reviewer; `GET /reviewers` lists who may be assigned.
  Nothing public changes.
- **First link check on the live server.** The 492 sources have never been link-checked (the sandbox has no public
  DNS). The check is proved against real local HTTP servers through the pinned client (`test/incidents-queue.test.ts`:
  200 opens, 404 broken, 503 and 403 not judged, robots.txt 403 closed, HEAD refused then GET, connection refused not
  written, all hosts unreachable → nothing written). On the server it runs with the first monthly check (or "Run monthly
  check now"); expect roughly 1.5 s per address on the same host plus the answer time, so the 492 addresses take tens of
  minutes. Afterwards the cases' `last_checked_at` is filled and the data quality report's "never checked" count falls.

### Discovery de-duplicated, and sources submitted by hand (M2.3, 18 November 2026; migration 073)

- **Exact duplicates are not taken in** (no candidate): the same address as a source of a case or another candidate, as
  written or normalised (`aip_url_key`: case of scheme and host, fragment, trailing slash — the document store's
  `url_key`), or the same stored document. The intake counts them as "already known".
- **Possible duplicates are flagged** (`im_candidates.possible_duplicates`): the same normalised title as a case or an
  open candidate (trigram similarity ≥ 0.72 where `pg_trgm` exists), or the deployer of a case — its name, or a name or
  alias of the canonical entity the case mentions as deployer — named in the candidate's text within the date window
  (settings `duplicateWindowDays`, default 180 days) of the case's dates. Nothing is merged. Starting a case from a
  flagged candidate asks the reviewer to confirm it is a different matter (`confirm_not_duplicate`, recorded in the
  case's audit trail); an address that has become a source of a case meanwhile is refused.
- **Submit a source** (admin only, area "reports"; no public form): *Candidates → Submit a source*. An address
  (`POST /admin/api/incidents/candidates/submit`) is read once through the shared client and stored as a document —
  metadata and checksum only unless the submitter confirms the site's terms permit a copy; a document
  (`POST /candidates/upload`, PDF/Word/OpenDocument/HTML/text/image, 10 MB) is kept as a restricted internal copy under
  `upload:sha256:<checksum>`. Either becomes a candidate (`origin = 'manual'`, with the document, submitter and note),
  checked for duplicates and listed in the review queue (`incident_candidate`). A case started from an uploaded document
  has no source until an editor adds a public one.

## Brief fields (M2.2, 23 Nov 2026, migration 191)

New nullable case fields, edited in the case screen like every other field (history, record versions): `region`,
`city`, `investigation_date` and `subject_position_date` (YYYY, YYYY-MM or YYYY-MM-DD), `proceeding` (as the court or
regulator names it), and the court / regulator / inquiry body as a canonical entity (`authority_entity_id` →
`ent_entities`, with `authority_role` court / regulator / inquiry / ombudsman / other; both or neither, checked in the
route and by a database constraint). The organisation's response text is the existing `subject_position`; its date is
`subject_position_date` (M7.5's consented, published responses are separate, `corr_responses`). Public only when the
configuration centre's `publication.incident_brief_fields_public` is on (on since 24 Nov 2026: labels approved,
`site/src/content/drafts/public-fields.json`, migration 200): then the public case has an additive `brief` object and the CSV/Excel
downloads get eight columns **at the end** (region, city, investigation_date, proceeding, subject_position_date,
authority_name, authority_entity_id, authority_role); the existing columns keep their order. Tests:
`api/test/brief-backlog.test.ts`.
