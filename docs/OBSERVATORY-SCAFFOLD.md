# Observatory scaffold (M3.0)

## In plain words (for the owner)

The brief asks for seven new observatories (datasets 5–11). Each needs the same machinery: stable public ids, sources
and quotations, separate verification checks, versions, a review queue, search, data-quality rules, a dataset entry
with licence and citation, an admin workspace, a public API with downloads — and the rule that **nothing is public
until a person approves it**. Instead of building that seven times, it is built once. A new observatory is now mostly a
**definition** (its fields, vocabularies and the checks specific to it) plus one table for its own columns. The first
observatory built this way is the AI Regulatory Enforcement & Litigation Tracker (`docs/ENFORCEMENT.md`). (The second
was the AI Procurement & Vendor Database, migration 075, removed on 26 Nov 2026.)

The publication rule is enforced by the database itself: a record can only be "published" together with the staff
accounts of the person who approved it and the person who published it. Collectors, seed steps and AI have no staff
account, so they can only create candidates. AI is off and is not used anywhere in the scaffold.

## 1. Where it lives

| Part | Files |
|---|---|
| Definition type, registry | `api/src/modules/observatory/types.ts`, `registry.ts` |
| Records: create, edit, review, publish, history, claims, mentions, verification | `api/src/modules/observatory/store.ts` |
| Public side: filters, facets, detail shape, exports | `api/src/modules/observatory/public.ts` |
| Data-quality rules | `api/src/modules/observatory/quality.ts` |
| Admin API (generic) | `api/src/admin/observatory.ts` at `/admin/api/observatories/…`, area `observatories` |
| Public API (generic) | `api/src/routes/observatory.ts`, mounted per observatory at its `apiPath` by `app.ts` |
| The observatories | `api/src/modules/datasets/<name>/` (boundary rule R1: they import no other dataset module), listed in `api/src/modules/datasets/index.ts` |
| Tables | `api/migrations/066_observatory_scaffold.sql` (shared), one migration per observatory for its own table (067 Enforcement) |
| Admin UI (generic) | `admin/src/pages/observatory/index.jsx` (list, sources), `Editor.jsx` (record); demo `admin/src/demo-observatory.js` |

## 2. Adding an observatory

1. A migration with its table: `CREATE TABLE <x> (id text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE, …)`,
   its constraints (the dataset's hard rules belong here), the `ds_datasets` row moved from `planned` to
   `in_development` (public stays false until the owner approves the pages), and its record type added to the two
   CHECK lists (`rec_versions.subject_type`, `ev_verification.subject_type`) and to `reader_downloads.database`.
2. `api/src/modules/datasets/<name>/definition.ts`: `defineObservatory({...})` with dataset id, record type, two-letter
   prefix, label, `apiPath`, `slug`, admin `area`, `fields` (kind, vocabulary with definitions, required — boolean or a
   function of the record —, public, filter, facet, entity role and types), `sourceTypes`, `officialSourceTypes`,
   `eventTypes`, `statusField`, `checklist(r)` (its own items; `warn: true` items never block), `normalise(r)` (values
   that follow by rule), `searchText`, `card`, default `keywords` for collection, `staleAfterDays`, `methodology`
   (rules, limitations, `wording: 'draft' | 'approved'`), `sorts`.
3. One line in `api/src/modules/datasets/index.ts`.
4. Its sources (`obs_dataset_sources`), seed and collection steps, if any, in its own folder.
5. Public pages (a **[COPY]** milestone): unlisted and noindex until the owner approves their wording.

Defining an observatory registers its record type with the version layer and its queue with the review list; the
public routes, admin routes, reader-download gate, search index, publication-state view, quality report and dataset
counts pick it up from the registry or from `obs_records` without further code.

## 3. The shared tables (migration 066)

| Table | What |
|---|---|
| `obs_records` | the common columns of every record: id `XX-` + 8 hex (from the md5 of dataset + key; longer only on a collision), dataset, record type, stable `key` (`incident-map:IM-…`, `collected:<url>`, `manual:<uuid>`), title, summary, country, other countries, jurisdiction, main date and year, editorial `state` (candidate, in_review, published, unpublished, rejected, archived) with the shared `pub_state` generated (draft, in_review, published, unpublished, archived), origin and origin reference, `created_by_kind` person/system, review note and editors' notes (internal), reviewer, reviewed/last checked/next review, record version, source version, method note, approval and publication (by staff account), edited fields, search text, card |
| `obs_sources` | sources in order, each linked to `doc_documents` (created as "cited, not retrieved" when we do not hold it) and to `src_sources` where the host matches one registered source; type, role (official decision, establishes the status, supporting, background), quotation, what it supports, link health |
| `obs_events` | dated procedural steps or milestones |
| `obs_links` | related records in other datasets (Incident Map, Law & Standards, Register, another observatory) with relation, basis (shared source document, seed origin, person), the shared document and a state (proposed, confirmed, rejected). Public pages show only confirmed links to records that are themselves public. Since M5.1 they are part of the unified relationship layer (`rel_all`, docs/INTELLIGENCE.md §9), where a person can also confirm or reject them (`store.ts` `decideLink`: trail and version) |
| `obs_history` | the record's own trail: who (person or system), what, field changes |
| `obs_changes` | the public list of changes (added, updated, status changed, corrected, withdrawn) |
| `obs_dataset_sources` | which registered sources feed which observatory, whether its own job collects them, keyword rules |

The constraint `obs_published_by_a_person` refuses a published row without `approved_by_staff`, `published_by_staff`,
`approved_at` and `published_at`; `staff_users` is the only source of those ids.

## 4. What every write does (store.ts)

`createRecord` (person or system; always a **candidate**; an existing key is never overwritten), `updateRecord` (a
person; a published record may not be left with a newly open blocking checklist item — 409 `checklist_would_open`),
`submitRecord` (candidate → in review), `publishRecord`, `moveRecord` (unpublish with a reason, reject with a reason,
reopen). After every write, in the same transaction:

- `obs_history` line;
- claims in `ev_claims`: one per source (origin `obs_sources`, its quotation and what it supports) and the field-level
  quotations a person recorded (origin `obs_records`, `claim:<field>:<hash>`); a changed claim supersedes the old one;
  method `human` for a person, `imported_snapshot` for a seed; separate accessibility, authority and retrieval values;
- entity mentions in `ent_mentions` for the entity fields (`match = 'person'` when a person chose the entity, the seed's
  resolution otherwise); entity types are checked against the field's allowed types; the entities sync (M1.7) now
  reconciles only the record types it derives itself and leaves these alone;
- the eight verification dimensions in `ev_verification` (source accessibility, source authority, retrieval, claim
  support, completeness, classification confidence, human review, current status), by fixed rules, never one score;
  computed for every record (not only published ones) because the reviewers need them; the verification sync (M1.9)
  now supersedes only its own record types;
- `search_text`, `card`, `year`;
- the record version (`rec_versions`, `pub_events`) through `modules/publishing/versions.ts`, which now accepts
  registered record types (`registerVersionSubject`); `record_version` is set to the latest version number.

## 5. Publication and the checklist

Publishing needs an Actor of kind `person` with a staff id (403 `person_required` otherwise), the state `in_review`
(409 `wrong_state`), no open **blocking** item (409 `checklist_open`; nobody can override one) and every open
**warning** acknowledged (409 `warnings_unacknowledged` until `acknowledge: true`). The checklist as it stood is stored
with the approval (`approval_checklist`). Scaffold items: required fields (including conditional ones), at least one
source, at least one official source (blocking); a source known to open, summary length, title length (warnings); the
"published by a person" line. The observatory adds its own (Enforcement: §4 of `ENFORCEMENT.md`).

## 6. APIs

Admin (`/admin/api/observatories`, area `observatories`: super admins, admins, analysts, editors; advisors 403 — the
Advisory firewall): `GET /`, `GET /:slug/meta`, `GET|POST /:slug/records`, `GET|PUT /:slug/records/:id`,
`POST /:slug/records/:id/{submit,publish,unpublish,reject,reopen}`, `GET /:slug/records/:id/preview`,
`GET /:slug/records/:id/versions/:v`, `GET /:slug/entities`, admins only: `POST /:slug/prepare`, `POST /:slug/collect`.
A CHECK violation of the dataset's table comes back as 400 with the rule in words. Every change writes the activity log.

Public (`<apiPath>`, e.g. `/v1/enforcement`): `GET /meta`, `GET /records` (q, country, the definition's enum filters,
year_from/year_to, sort incl. `-` for descending, page, pageSize ≤ 100; facets per enum and country and year, each
counted without its own filter; unknown values 400), `GET /records/:id` (404 unless published; internal fields and
entity ids never returned), `GET /methodology` (rules, limitations, licence, citation, codebook), `GET /changes`,
`GET /export.csv` and `GET /export.xlsx` (Read me, Records, Codebook sheets; formula-safe cells; licence as a
`Link: rel="license"` header) — both behind the reader-account gate (`account/downloads.ts`, downloads logged in
`reader_downloads` with the dataset id). A dataset whose `ds_datasets.status` is not `in_development` answers 404 on
every route (the rollback of every M3.x milestone).
A field marked `exportQuote: <n>` (a text quoted from a third-party source whose terms may not allow reproduction) is
exported (CSV, Excel, JSON) only as a short quotation of at most n characters, cut at a word and marked "…"
(`shortQuote`); its own source address is exported beside it. Used by the Accountability & Remedy Observatory (300, since
23 Nov 2026); unset everywhere else (exported in full).
A field marked `quoteLimit: { max, source }` is limited at entry: when the source cited in its `source` field is not
openly licensed in the source registry (`modules/observatory/licence.ts`; unknown counts as restricted), a text longer than
`max` is refused on save (only when the text or its source changes), opens a blocking checklist item (`quote_<field>`) and
gets a live character counter in the admin form (meta `quote_limit`). Used by the Accountability & Remedy Observatory (300;
migration 142 adds the database trigger), unset everywhere else.

## 7. Shared layers, extended additively

| Layer | Change |
|---|---|
| Publication states | `aip_pub_state` gains a generic branch for snapshots carrying their own `record_type`; `pub_states` lists `obs_records` |
| Versions | `registerVersionSubject`; `versions-sync` backfills and reconciles registered types too |
| Review list | `registerQueue`; one queue per observatory (`observatory_<dataset>`), class B for system-created candidates and C for a person's, high risk (names an organisation) |
| Search | `search_documents.doc_type` gains the observatory ids (the existing list is read from the constraint, so later additions of the search module are kept); views `obs_search_source` and `obs_search_rows` (same columns and computation as 061's `search_rows`), a row trigger on `obs_records`, and `search-sync` unions them and reconciles per type. `/v1/search` still lists only its eight groups (its country facet now filters to them too): showing observatory groups is a **[COPY]** decision |
| Data quality | `runQuality(…, extras)`; `observatoryQuality()` supplies each observatory's rules; the admin Data quality page shows them to the observatories area |
| Dataset counts | `liveFacts` counts published `obs_records` for any observatory without its own counter |
| Source registry | `sources-sync` adds the datasets an observatory subscribed to (`obs_dataset_sources`) to `src_sources.datasets`; code-defined sources may carry a connector configuration and a licence |
| Connectors | `collectSource(…, { keepItems: true })` returns every item (`all`) for a dataset step that turns items into candidates |

## 8. Tests

`api/test/enforcement.test.ts` proves the scaffold through the first observatory: the rule "investigation ≠ finding"
(normalisation, checklist, database constraints), the publication rule (system actor refused, candidate refused,
database refuses a published row without a person, blocking items, warnings), the admin workflow end to end (advisor
403, create, refused edit leaves no trace, submit, publish, public detail without internal fields, list and facets,
invalid filter 400, meta wording draft, CSV/Excel behind the reader gate and logged, search index published-only and
reconciled, `/v1/search` unchanged, unpublish with reason, trail, versions, eight dimensions, public changes), the
rollback switch, the seed from the Incident Map and the collection through the connector interface.

## 9. Additions with the second observatory (M3.5, 18 Nov 2026)

- `obs_links`: relation `HAS_ASSESSMENT`, basis `shared_entity_and_name`, constraint `obs_links_confirmed_by_a_person`
  (migration 075); `store.ts` `proposeLink()` (a system step proposes, with trail and version; never confirms) and a
  system actor's "confirmed" in `writeLinks` becomes "proposed".
- Public detail: confirmed links to Algorithm Register entries (`algo_systems`, not hidden) are listed with their page.
- Migration 075 extends the shared CHECK lists by reading each from its constraint (both the `'a'::text` and the
  `'{a,b}'::text[]` forms), so values added by other migrations are kept.
- Admin meta: `can.prepare_label` names the observatory's "prepare" action.

## 10. Additions with the third observatory (M3.9, 18 Nov 2026)

- `obs_links`: relation `ASSESSES` (an assessment → the system it assesses), added to the relation constraint by reading
  its current values (migration 105) and to `store.ts` `RELATIONS`.
- A dataset may guard its own rows of `obs_records` with a trigger (`ia_documents_never_certifies`, `WHEN (NEW.dataset =
  'impact-assessments')`) raising `23514` with a constraint name: the admin API turns it into the rule in words like a
  CHECK violation.

## 11. Additions with the fourth observatory (M3.13, 18 Nov 2026)

- `obs_links`: relation `EVALUATES` (an evaluation → the Register system it evaluates), added by migration 120, which reads
  the relation constraint in both stored forms (`IN ('A','B')` after 075, `= ANY ('{A,B}'::text[])` after 105) and stops if
  it cannot read it; `store.ts` `RELATIONS`. Links to other observatories use `RELATES_TO` with target `obs_records`.
- A second dataset-guard trigger on `obs_records` (`evo_never_certifies`, `WHEN (NEW.dataset = 'evaluations')`).
- Collection by generic connectors only (sitemap, HTML listing): the shared link parser canonicalises hosts without
  `www.`, so a `link_pattern` should accept `(www\.)?`.
- Dedup: `system_entity_id`, `deployer_entity_id`, `evaluator_entity_id` join the observatory entity fields.

## 12. Additions with the fifth observatory (M3.17, 23 Nov 2026)

- `obs_links`: relations `CONCERNS_STANDARD` (a record → the Law & Standards record of the standard itself) and
  `REFERENCED_IN_LAW` (a record → the Law & Standards record of the law an official act references), added by migration
  135, which reads every shared list (record versions, verification dimensions, reader downloads, search document types,
  relations) in both stored forms, keeps every value and stops if a list cannot be read; `store.ts` `RELATIONS`.
- A dataset may keep a reference table beside its record table: `std_standards`, one row per standard version (free
  metadata only), referenced by `std_adoptions.standard_id`; a trigger on the dataset's own table (`std_versions_separate`)
  checks a record against it.
- A third dataset-guard trigger on `obs_records` (`std_never_says_complies`, `WHEN (NEW.dataset = 'standards-implementation')`).
- Dedup: `adopting_body_entity_id`, `organisation_entity_id` join the observatory entity fields.

## 13. Additions with the sixth observatory (M3.21, 23 Nov 2026)

- `obs_links`: relation `HAS_LEGAL_BASIS` (a mechanism → the Law & Standards record of the law that provides it), added by
  migration 140 with the same both-forms reading block as 135 (every value kept, stops if unreadable); `store.ts` `RELATIONS`.
- A fourth dataset-guard trigger on `obs_records` (`acc_never_advises`, `WHEN (NEW.dataset = 'accountability')`).
- Two separate "sides" of a record, each with its own source, enforced by a constraint (`acc_practice_separate_from_law`:
  the practical source may never be the legal-basis source). "Stated" checks use `IS NOT DISTINCT FROM 'stated'`, so a NULL
  status never lets a text through (the earlier observatories' `= 'stated'` relies on the source being NULL as well).
- Dedup: `institution_entity_id` joins the observatory entity fields.

