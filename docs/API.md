# Public API — description, versioning, keys, usage, dictionaries, snapshots

Milestone M8.4 (and the parts of M8.5 that need no public wording) of `docs/architecture/migration-plan.md`; brief §16
("Public API and open research infrastructure"). Built 23 Nov 2026. Migrations `170_api_keys_usage.sql` and
`171_dataset_snapshots.sql` (172–174 unused).

## In plain words (for the owner)

- The whole public API is now **described in one standard document** (OpenAPI 3.1) at `/v1/openapi.json`: 177
  operations — every dataset and observatory, the intelligence layer, coverage, sources, search, downloads, the new
  data dictionaries and snapshots, and `/v1/health` and `/v1/ready`. A test reads the server's own list of routes and
  fails if a public route is missing from the description, or described but gone. So it cannot fall out of date.
- **Nothing changes for anonymous users.** Reading needs no account and no key, as before. Since 1 Dec 2026 bulk
  downloads need no account either (owner decision "Open downloads without login"; rate-limited; see 1.17.0 below).
- **API keys (optional)** for partners who need more: an administrator issues a key in *Settings → Public API*, with a
  ceiling of requests per minute and a multiplier of the normal limits. The key is shown once; only a fingerprint (hash)
  is stored. Keys can have an expiry and are revoked with one click (permanently). Every issue, change and revocation is
  in the activity log.
- **Usage analytics** in the same screen: requests per endpoint and per day, per key, with errors and rate-limited
  requests. **No IP address is stored** (nor a hash of one, the browser, the reader account or what was searched) —
  consistent with the privacy page.
- **Data dictionaries**: each listed dataset now has a machine-readable dictionary (`…/dictionary.json`): every field,
  its type, its definition and its allowed values — all taken from the definitions and codebooks that already exist. No
  new wording.
- **Snapshots**: a snapshot records exactly which published records a dataset held at a moment, with counts, the date of
  the data and a checksum anyone can verify. Taken from *Sources & datasets → Datasets* (or `npm run datasets:snapshot`).
  They are permanent.
- **Approved on 24 Nov 2026** (approval pack A2.1, A2.2, B10, B11, B13; "All recommended"): the wording of the
  human-readable API page `/api-docs/` (`site/src/content/api-docs.json`; draft banner and "Draft" in the search summary
  removed), the six months' notice before removing anything, keys requested by e-mail to info@aipolicy.ai, and no bulk
  downloads with a key alone (a reader account is still needed). **Listing condition (B11):** the page is linked from the
  footer and the Methodology page, indexed and put in the sitemap only once info@aipolicy.ai works (C1) — set
  `listing.listed` to `true` in `api-docs.json` then (and add a Changelog entry). Until then it stays unlisted.

## 1. Where it lives

| Part | Files |
|---|---|
| OpenAPI description | `api/src/routes/openapi.ts` (`operations()`, `NOT_DESCRIBED`, `buildOpenApi()`), served by `api/src/routes/public-api.ts` |
| Data dictionaries | `api/src/routes/dictionary.ts` (`DICTIONARY_DATASETS`, `dictionaryTables`, `dictionaryVersion`) |
| Snapshots | `api/src/modules/api/snapshots.ts`; admin `api/src/admin/snapshots.ts`; CLI `api/src/jobs/dataset-snapshots.ts` |
| API keys, usage | `api/src/modules/api/{keys,usage,middleware,deprecations}.ts`; `api/src/ratelimit.ts` (`setLimitFactor`); admin `api/src/admin/api-access.ts` |
| Wiring | `api/src/app.ts` (two middlewares on `/v1/*`, `/v2/*`; `/v1` infrastructure routes before the dataset routes); `admin/routes.ts`; `ROUTE_CAPABILITIES` row `/api-access` (config area) |
| Admin screens | `admin/src/pages/core/ApiAccess.jsx` (Settings → Public API), snapshots section in `admin/src/pages/core/Datasets.jsx`; demo `admin/src/demo-api.js` |
| Public page (DRAFT, unlisted) | `site/src/pages/api-docs/index.astro`, wording `site/src/content/api-docs.json`; sitemap exclusion in `site/astro.config.mjs` |
| Tests | `api/test/openapi.test.ts` (11 tests) |

Small additive exports so the description is generated rather than copied: `ENUM_FILTERS`/`SORTS`
(`routes/incidents.ts`), `ENUM_CODES`/`SORTS` (`routes/algorithms.ts`), `querySchema` (`routes/search.ts`),
`RECORD_COLS`/`INSTITUTION_COLS`/`Column` (`intel/export-workbook.ts`). No behaviour changed.

## 2. The OpenAPI description (`GET /v1/openapi.json`)

- OpenAPI **3.1.0**, JSON Schema 2020-12 dialect; `info.version` is the version of the description (§3);
  `info.x-wording: "approved"` since the owner approved the API documentation's wording (24 Nov 2026).
- **Generated where the code has the facts:** the six record observatories (8 operations each) and their filters from
  `OBSERVATORY_DEFS` (enum vocabularies of each `definition.ts`, sorts from `sortsOf`); Incident Map and Register filters
  and sorts from the routes' own tables; `/v1/search` parameters from its zod schema (`z.toJSONSchema`); one dictionary
  operation per `DICTIONARY_DATASETS` entry; bulk downloads from `DOWNLOADS` (security: anonymous, or an
  optional `readerSession` or `downloadTicket` — open since 1 Dec 2026; `x-bulk-download: true`). Everything else is described by hand in `operations()`.
- **Security schemes:** `apiKey` (header `X-API-Key`, optional on every non-download operation: `security: [{}, {apiKey: []}]`),
  `readerSession` (bearer token of a reader account), `downloadTicket` (query `ticket`).
- **Errors:** one `Error` schema (`{error, field?, limit?}`) and the shared responses 400, 401, 404, 429 (with
  `Retry-After` for a key's ceiling), 500.
- **Response schemas** are detailed for the API's own infrastructure (`Dataset`, `DatasetList`, `Dictionary`,
  `Snapshot`, `SnapshotList`, `SnapshotManifest`); other answers are `type: object` with their fields named in the summary
  (§9).
- **Not described (with the reason, `NOT_DESCRIBED`):** Bias Registry intake (`/v1/reports*`, `/v2/reports`), site forms
  (subscriptions, contact), the page-view counter (`/v1/collect`), Research Lab participation (`/v1/experiments/*`), the
  reader's own account except sign-in and download tickets, Weekly subscriber preferences and the mail-event hook, web
  push, "Ask aipolicy" (`POST /v1/intel/ask`, in build, AI off), the "Ask aipolicy" research assistant (`/v1/research-assistant/*`, in build; `docs/RESEARCH-ASSISTANT.md`), and the token-only Registry research export.
- `/v1/ready` (operations engineer, M8.3) is **described only**; its code is unchanged.

**The drift test** (`test/openapi.test.ts`, "describes every public route"): reads `app.routes` of the composed app;
every `/v1` and `/v2` route must be described or match `NOT_DESCRIBED`; every described operation must exist; no route may
be both; every `NOT_DESCRIBED` row must still match a route. Further tests: downloads ⇔ reader requirement; operation
ids unique; path parameters declared exactly; every `$ref` resolves; every observatory enum filter is a parameter;
every described GET without parameters answers on an empty database without 404/5xx. **Adding a public route therefore
means adding it to `operations()` (or to `NOT_DESCRIBED` with a reason) and a changelog line below.**

## 3. Versioning policy

1. **Major version in the path.** Everything is under `/v1`. Within `/v1` changes are **additive only**: new endpoints,
   new optional parameters, new fields in answers, new values in open lists (vocabularies grow). Clients must ignore
   fields they do not know.
2. **Breaking changes** (removing or renaming an endpoint, parameter or field; changing a field's type or meaning;
   making a parameter required) happen only in a new major version (`/v2/…` for the data API), with `/v1` kept running in
   parallel until its sunset.
3. **Stable identifiers.** Dataset ids (`incident-map`, `enforcement`, …), record ids (`IM-…`, `EN-…`, Register ids,
   Law & Standards UUIDs, `GI-…` indicators), vocabulary codes and snapshot versions never change meaning and are never
   reused. A corrected record keeps its id; a withdrawn or unpublished record answers 404; a merged organisation answers
   404 `merged` with `moved_to`.
4. **Deprecation.** A deprecated operation is entered in `api/src/modules/api/deprecations.ts` and in the changelog
   below. From then on the description marks it `deprecated: true` (with `x-deprecation`: announced, sunset,
   replacement) and every answer carries `Deprecation: @<time>` (RFC 9745), `Sunset: <date>` (RFC 8594) and, when there
   is one, `Link: <…>; rel="successor-version"`. At least **six months** pass between announcement and sunset (the test
   refuses a shorter notice); the operation is removed only after its sunset.
5. **Description version** (`info.version`, `API_DESCRIPTION_VERSION` in `routes/openapi.ts`): semantic — minor for
   additions, patch for corrections of the description, major with a new API version. The test checks that the current
   version appears in the changelog below.
6. **Dataset versions** are separate from the API version: each dataset's version and date of the data are in
   `/v1/datasets`, its dictionary has a `dictionary_version` (hash of its content), and snapshots have their own versions (§6).

### Changelog of the public API

| Version | Date | Change |
|---|---|---|
| 1.21.0 | 2026-12-08 | Sections removed under owner decision 15 (below the publication bar of decision 14). **Removed**: `/v1/debates/*` (bills step by step, compare proposals, key texts, debate pages) and `/v1/public-procurement/*` now answer `410 {"error":"gone","reason":"section removed (owner decision 15)","see":…}`; their operations are dropped from the description. The records stay in the internal database, unpublished with that reason. |
| 1.20.0 | 2026-12-08 | Bulk downloads need a free reader account (owner decision 4 of 8 Dec 2026). **Changed**: every path of `DOWNLOADS` (CSV, Excel, JSON, R) answers `401 {"error":"sign_in_required"}` without a reader session (`Authorization: Bearer`) or a download ticket (`?ticket=`, from `POST /v1/account/download-ticket`); the OpenAPI security of these operations is now `readerSession` or `downloadTicket` only. Reading endpoints are unchanged. Citations in exports name "AIPolicy" as author; chart embeds carry CC BY 4.0. |
| 1.19.0 | 2026-12-01 | Changes over time of the AI Law Provision Matrix (S2; `docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md` §2.8; DRAFT wording). **Added**, read-only, published answer versions of public laws only, approval basis and date (never a name), 404 `not_published` while `lpm_settings.public_api` or `lpm_settings.public_api_history` is off: `GET /v1/law-provisions/laws/{id}/text-versions`, `/laws/{id}/provisions/{key}/history`, `/laws/{id}/changes` (`from`, `to`), `/changes` (`since`, required), `/history.csv`, `/history.json` (`laws`), `/text-versions.csv`, `/law-links.csv`. **Added** to `/matrix`, `/matrix.csv` and `/laws/{id}/provisions`: `as_of=YYYY-MM-DD` (404 while the history is not public) and, while the history is public, the additive cell fields `text_version`, `history_count`, `last_change_kind`. Numbered after 1.18.0 (S3), which landed the same day. |
| 1.18.0 | 2026-12-01 | Duties on the state (S3; part of the AI Law Provision Matrix; `docs/STATE-DUTIES-METHOD.md`; DRAFT wording). **Added**, read-only, published rows only, 404 `not_published` while `sd_settings.public_api` is off: `GET /v1/state-duties/meta`, `/codebook`, `/laws/{id}`, `/duties/{id}`, `/duties/{id}/history`, `/deadlines` (`from`, `to`, `status`, `jurisdiction`, `type`, `law`), `/deadlines.ics`, and the open downloads `/duties.csv`, `/delivery.csv`, `/delivery-history.csv`, `/searches.csv` (notice on the first line, formula-safe). Status codes, dates and the sources' own words only; approval basis and date, never names. Nothing removed or changed. |
| 1.17.0 | 2026-12-01 | Open downloads without login (owner decision of 1 Dec 2026; `docs/DATASETS.md` "Open downloads without login"). **Changed**: every bulk download (`DOWNLOADS` in `account/downloads.ts`: database CSV/JSON/Excel/R, governance codebook and observations, Bias Registry aggregates) is served without a reader session or ticket; `401 sign_in_required` is no longer answered. Rate limits stay (30 a minute per address anonymously, 60 per reader signed in); only signed-in downloads are recorded. OpenAPI `security` of a bulk download: `[{}, readerSession, downloadTicket]`. **Added**: `GET /v1/news/digest` (the daily top AI-policy stories selected by written rules without AI, approved days and items only; `?day=YYYY-MM-DD`; no approved day → `{ day: null, items: [], none: true }`), `GET /v1/news/digests` (approved days, newest first), `GET /v1/features` (which not-yet-public features have their prerequisites on this server — AI, payments, e-mail, operators declared by `FEATURE_*` variables; booleans only; docs/ACTIVATION-CHECKLIST.md), and the description of `GET /v1/observatories/{key}/trackers/{tracker}/data` (open data of a table tracker: JSON, CSV with the header first, or a data package). Additive and a relaxation; nothing removed. |
| 1.16.0 | 2026-12-01 | AI Law Provision Matrix (`docs/LAW-PROVISION-MATRIX.md`; DRAFT wording). **Added**, read-only, approved cells only, of laws whose Law & Standards record is public: `GET /v1/law-provisions/meta`, `/codebook`, `/matrix` (`laws`, `provisions`, `theme`), `/matrix.csv`, `/laws/{id}/provisions` (matrix key, Law & Standards record id or public key), `/provisions/{key}` (one provision across all coded laws). Every answer carries `wording: "draft"`, the notice "Information, not legal advice", the codebook version and the coding dates; each cell carries its article, exact quotation, address, coding date and `under_recheck`. The owner's switch answers 404 `not_published` on every route. Nothing removed or changed. |
| 1.15.0 | 2026-12-01 | Observatories are products, not databases (owner decision of 1 Dec 2026; `docs/OBSERVATORIES.md` §0, §9; DRAFT wording). **Added**, read-only, published tracker items only, no AI: `/v1/observatories/{key}/summary`, `/feed`, `/trackers/{tracker}`, `/trackers/{tracker}/compare`, `/indicators`, `/briefing`, `/method`, `/related`; `/v1/observatories` and `/v1/observatories/{key}` now describe the observatory's trackers (fields with codebooks, filters, sorts, notes), charts, stage and briefing status, and no longer list database records. **Removed, before the API was announced** (as in 1.8.0): `/v1/observatories/{key}/records` and `/v1/observatories/{key}/outputs/{output}` (they re-listed database records; the "Related in our databases" box gives counts and links instead). The scaffold's routes of the new record type Field Developments (`/v1/observatory-developments/…`) answer like the other record types. |
| 1.14.0 | 2026-12-01 | Database pages (charts). **Added**: `GET /v1/{enforcement,evaluations,impact-assessments,standards-implementation,accountability}/stats` — counts of published records for the database pages' charts, with the same filters as `/records`: per facet value (fixed vocabulary order), per year of the public main date, per country (each split by the facet fields), the date span, and amounts per year and currency where the dataset has an amount (Enforcement: sanctions; currencies never converted or added together). Also **added** `GET /v1/governance-implementation/coverage`: per approved indicator, in codebook order, the number of public observations and jurisdictions, by value state and (categorical indicators) by value — each indicator on its own, no total across indicators, no order of jurisdictions. Counts only, no score or ranking. No route changed or removed. |
| 1.13.0 | 2026-12-01 | aipolicy 2.0 Phase 6, commercialisation (`docs/COMMERCE.md`; DRAFT wording). **Added**: `GET /v1/commerce/products` (published plans with prices; empty until the owner publishes) and the first premium endpoint `GET /v1/commerce/api/plan` (needs an `X-API-Key` whose holder has an active API access plan: 401 without a key, 402 without a plan). API keys gain scopes and a paying owner; existing keys and every existing endpoint are unchanged (no existing endpoint is premium; the owner may list premium path prefixes later). The reader's own subscription routes (`/v1/commerce/checkout`, `/me`, `/portal`, `/cancel`, `/resume`, `/licences/claim`, `/api-keys`) and the Stripe webhook are not part of the data API. No route changed or removed. |
| 1.12.0 | 2026-11-30 | aipolicy 2.0 Phase 3, Analysis engine (WP3.3; `docs/ANALYSIS-METHODOLOGY.md`, DRAFT). **Added**, read-only, published records only, no AI, draft wording: `/v1/analysis/meta`, `/signals`, `/early-warning`, `/benchmark`, `/benchmark/ranking` (answers `published: false` until the owner approves the methodology and switches the ranking on), `/effectiveness`, `/policy-technology-gap`, `/comparison`, `/timelines`, `/trends`, `/methodology`. Every answer carries `query_version`, `input_hash` (SHA-256 of exactly the inputs read), `reference_month`, `computed_at`, `config`, `coverage` and the record keys or counts behind each number. No route changed or removed. |
| 1.11.0 | 2026-11-30 | aipolicy 2.0 Phase 3, the six intelligence observatories (`docs/OBSERVATORIES.md` §9). **Added**, read-only, published records only, draft wording: `/v1/observatories`, `/v1/observatories/{key}`, `/v1/observatories/{key}/records` and `/v1/observatories/{key}/outputs/{output}` (key: frontier-ai, ai-safety, ai-risk, ai-geopolitics, ai-socioeconomic, ai-research); the scaffold's routes of the two new datasets `/v1/ai-models/…` and `/v1/research-publications/…` (meta, records, methodology, changes; exports behind the reader gate). The tag of the Governance Implementation routes is renamed "AI Governance Implementation Database" (owner's naming decision). No route changed or removed. |
| 1.10.0 | 2026-11-30 | aipolicy 2.0 Phase 2, global search (`docs/SEARCH.md` §9). **Added** to `/v1/search` (no AI; earlier parameters and the grouped response unchanged, fields only added): `layout=list` (one ranked list across every registered type with `page`, `page_size`, `total`, `pages`), filters `types`, `arm`, `region`, `evidence_class`, `from`, `to` and lists in `dataset` and `country`, `groups` (which groups the grouped layout returns; other registered types such as the five databases on the shared scaffold, Governance Implementation indicators and knowledge-graph entities on request), facets `arm`, `region`, `evidence_class` (and every facet in the list layout), on every result `dataset`, `arm`, `countries`, `regions`, `evidence_class`, `highlight` (`title`, `snippet`: HTML-escaped text with `<mark>` around matching words) and `related` (public neighbours in the knowledge graph; list layout by default, `related=1` in the grouped layout). **New** `/v1/search/sources`. No route changed or removed. |
| 1.9.0 | 2026-11-30 | aipolicy 2.0 Phase 2, Knowledge Engine (`docs/KNOWLEDGE-ENGINE.md`). **Added**, read-only, published data only, draft wording (`wording: "draft"` in every answer; the website uses none of it before the owner approves): `/v1/records/meta` and `/v1/records/{dataset}/{id}/meta` (the common record fields of every database except the Bias Registry, with the record's evidence class and its basis, provenance and history), `/v1/graph/meta`, `/v1/graph/entities`, `/v1/graph/entities/{id}` and `/v1/graph/records/{type}/{id}` (entities, records and the links between them; every edge with its provenance; only links a published record states in its own fields or a person confirmed; never a proposal, never a ranking). No route changed or removed. |
| 1.8.0 | 2026-11-26 | Clean-up before publication (owner decisions of 25 Nov 2026, `docs/architecture/DECISIONS.md`). **Removed, before the API was announced** (the page `/api-docs/` is still unlisted and no key has been issued, so the six-month notice of rule 4 had no reader to serve; from publication on, rule 4 applies without exception): the four operations of the first Intelligence Hub page, `/v1/hub/documents`, `/v1/hub/countries`, `/v1/hub/countries/{code}`, `/v1/hub/stats` (replaced since 16 Nov 2026 by `/v1/intel/*`; the website had stopped calling them); every described operation under `/v1/procurement/*` (the AI Procurement & Vendor Database was removed; these answered 404 since migration 256). Not part of the description, also removed: the first report form's intake `POST /v1/reports` (the form posts to `POST /v2/reports`; `POST /v1/reports/lookup`, `/messages` and `DELETE /v1/reports` are unchanged). Nothing else changed. |
| 1.7.0 | 2026-11-24 | Owner, 24 Nov 2026 (finishing package item 3: sparse fields "removed from public views and downloads (kept internally)"; `docs/DATASETS.md` "Sparse fields", `SPARSE-FIELDS-2026-11-24.md` (owner\'s report archive, outside this repository)). A publication rule, like 1.4.0's withheld codes: on every dataset's public routes, a field filled for fewer than `publication.sparse_field_threshold_percent` (default 50%) of the published records (identity fields always shown; subset fields judged within their subset; nothing judged while a dataset has no published record, when only columns no published record has are left out) is **left out** of record and list answers (the key is absent), facets, `/meta` field lists and vocabularies, methodology codebooks, `dictionary.json` and every download (CSV, Excel, JSON, R); a filter or sort on such a field is ignored, not refused. The set changes with the data: a field returns on its own when enough published records have it. Added: `/v1/datasets/{id}/fields` (per table: each field's name, label, class, fill rate and whether it is shown; never a value). While Law & Standards sectors are hidden, `/v1/intel/sectors` answers an empty list and `/v1/intel/sectors/{code}` 404. No route removed. |
| 1.6.0 | 2026-11-24 | SEO programme WP-2 (docs/SEO-ARCHITECTURE.md; §10 below). Added: `/v1/seo/manifest` (indexing eligibility per dataset: eligible and built-noindex items with id, key, lastmod and reason codes; merged → surviving pairs; public-key redirects; news section and region counts; version hash) and `/v1/seo/records/{dataset}` (the public payloads of those items, each the answer of its public detail endpoint, called in-process; 404 for `bias-registry` and `register-systems`). New field on Law & Standards records: `public_key` (migration 240; also in `/v1/intel/records/{id}`, which returns the record's columns). Nothing removed or changed. |
| 1.5.0 | 2026-11-24 | Owner decision of 24 Nov 2026 (finishing package item 4: "Downloads for registered (reader-account) users: Excel and R … for every dataset"). Added, all bulk downloads behind the reader account (`readerSession` / `downloadTicket`, `x-bulk-download`), recorded in `reader_downloads` (format `r`, database `bias-registry`; migration 215): **Download for R** (`application/zip`: data CSV, base-R `load.R`, `codebook.csv`, `README.txt`, `SHA256SUMS.txt`) at `/v1/{enforcement,procurement,impact-assessments,evaluations,standards-implementation,accountability}/export.r.zip`, `/v1/incidents/export.r.zip`, `/v1/algorithms/export.r.zip`, `/v1/intel/export.r.zip` (records and institutions/developments), `/v1/governance-implementation/{codebook,observations}.r.zip`, `/v1/registry/aggregates.r.zip`; JSON where it was missing: `/v1/incidents/export.json`, `/v1/algorithms/export.json`, `/v1/intel/institutions/export.json`; the Bias Registry's published aggregate tables `/v1/registry/aggregates.{csv,json,xlsx}` (404 `not_published` below the threshold; never a report) and its dictionary `/v1/registry/dictionary.json` (tables `counts`, `monthly`, `rights`). Every dictionary table lists its R package in `downloads`. Same rows, filters and withheld fields as the existing downloads; CSV, Excel and existing JSON bodies unchanged. Nothing removed. |
| 1.4.0 | 2026-11-24 | Owner decision of 24 Nov 2026 ("Hide until a person checks"; migration 205): on every `/v1/algorithms/*` route, the downloads and `/v1/intelligence/sectors*`, policy area, function and role in decisions are given only when the register states them (basis `source_field`/`extracted`) or a person has confirmed them (`human_confirmed`); a keyword-rule value is `null` with basis `not_checked` (new value of `enums.basis`, label "Keyword rule, not yet checked by a person: not shown"). Filters, facets, sorting and counts use only shown values (a withheld value counts under code `null`). Additive fields: `policy_area_basis`, `function_basis`, `role_basis` on `/systems` items; `by_person` and, on the withheld row, `withheld: true` in `by_policy_area`/`by_function`/`by_role`; `by_basis.confirmed_by_person` on sector counts (`keyword_rule` stays, now 0). `/changes` and `history` leave out recorded changes of these three fields (a change record with nothing else is not listed). `/methodology` `limits` 2 and 3, the codebook and the Excel "Read me" state exactly what is done to the source's text. No route, field or code removed. |
| 1.3.0 | 2026-11-24 | Owner approval of 24 Nov 2026 (approval pack A1, A2, A4.1, A5.1): `info.x-wording` is `"approved"`; `/v1/intelligence/*` and `/v1/corrections/*` answer `wording: "approved"` (was `"draft"`; same field, new value). The three publication switches of 1.2.0 are on (migration 200), and a fourth additive field, also on: `coding_provenance` (`[{field, code, basis}]`, never who confirmed it) on `/v1/algorithms/systems/{id}` behind `publication.register_provenance_public`. `/v1/algorithms/systems?q=`: a query of two letters matches words that begin with it and entry ids only, matching inside words starts at three letters (owner decision B14). The code carried 1.1.0 although 1.2.0 was entered below; the version is now 1.3.0. Nothing removed. |
| 1.2.0 | 2026-11-23 | Added, additive fields only, each off by default (configuration centre, Super Administrators; DRAFT wording awaiting the owner): `verification_dimensions` (codes only) on `/v1/intel/records/{id}` and `/v1/incidents/cases/{id}` (M1.10); `legal_status_brief` on `/v1/intel/records/{id}` (M2.5); `brief` on `/v1/incidents/cases/{id}` and eight CSV/Excel columns at the end of `/v1/incidents/export.csv` and the workbook (M2.2). Always on: `facets.year` and `facets.type` on `/v1/search`, and `synonyms_applied` when an approved synonym widened a query (M5.7; no synonym is approved yet). No new route; nothing removed or changed. If 1.2.0 collides with another entry of the same day, renumber this one. |
| 1.1.0 | 2026-11-23 | Added (M7.5, draft wording): `/v1/corrections/meta`, `/v1/corrections/records/{dataset}/{id}`, `/v1/corrections/recent` — the public correction history and published organisation responses of public records. `POST /v1/corrections/requests` (the request form) is a site form and listed in `NOT_DESCRIBED`. Nothing removed or changed. |
| 1.0.0 | 2026-11-23 | First OpenAPI description of `/v1` (M8.4): 177 paths, 177 operations. New: `/v1/openapi.json`; `/v1/datasets/{id}/snapshots`, `/v1/datasets/{id}/snapshots/{version}`; `<dataset API>/dictionary.json` for ten datasets; optional `X-API-Key` header (401 `invalid_api_key`, 429 `rate_limited` with `limit: "api_key"`). Nothing removed or changed. |

## 4. API keys

- **Format:** `aip_` + 43 URL-safe characters (256 random bits). Stored: SHA-256 of `aipolicy-api-key|<key>` and the
  12-character prefix (`aip_` + 8). The value is returned once by `POST /admin/api/api-access/keys` and appears nowhere
  else — not in the list, the activity log (prefix only) or the request log.
- **On a request** (`modules/api/middleware.ts`, on `/v1/*` and `/v2/*` after the client key is set):
  no header → unchanged; unknown, revoked or expired key → **401 `invalid_api_key`** (same answer for all three; never a
  silent fall-back to anonymous); otherwise the key's ceiling `requests_per_minute` over the whole API (429
  `{error: "rate_limited", limit: "api_key"}`, `Retry-After: 60`), then every route's own limit is counted **per key**
  instead of per address and multiplied by `route_limit_multiplier` (`ratelimit.ts` `setLimitFactor`). A forwarded
  address of the form `apikey:…` is replaced, so nobody can pose as a key. `last_used_at` is written at most once a minute.
- **Bulk downloads need no account and no key** since 1 Dec 2026 (owner decision "Open downloads without login"); a key raises the rate limits only.
- **Database rules (170):** a key is never deleted (revoked only, so usage stays attributable), its hash, prefix and issue
  date never change, a revoked key stays revoked, a revocation names the person.
- **Admin** (`/admin/api/api-access`, area config = Administrators and the Super Administrator; others 403):
  `GET /keys`, `POST /keys` `{name, holder?, purpose?, requests_per_minute? (1–100000, default 600),
  route_limit_multiplier? (1–100, default 10), expires_at?}`, `PUT /keys/:id/limits`, `POST /keys/:id/revoke {reason?}`,
  `GET /usage?days=&key=`, `GET /overview`. Activity-log actions `api_key.issue`, `api_key.limits`, `api_key.revoke`.
- CORS is unchanged (`X-API-Key` is not an allowed browser header): keys are for server-to-server use.

## 5. Usage analytics

`api_usage_daily`: one row per UTC day, method, **route pattern** (e.g. `/v1/enforcement/records/:id`, or `(no route)`)
and key (NULL = anonymous), with `requests`, `client_errors` (4xx except 429), `rate_limited` (429) and `server_errors`
(5xx). Nothing else: **no IP address or hash of one, user agent, reader account, referrer, query or path value** (tested
on the table's columns and content). `/v1/health` and `/v1/ready` are not counted. Requests are added up in memory and
written at most every 30 s (or at 500 distinct rows) in one statement; the admin screens flush first. With several API
processes, each flushes its own counts. Admin report: totals, per day, per endpoint (with days used), per key, per
endpoint and day.

## 6. Data dictionaries and snapshots (M8.5, machine-readable parts)

**Dictionaries** — `GET <api>/dictionary.json` for `incident-map` (`/v1/incidents`), `law-and-standards` (`/v1/intel`),
`algorithm-register` (`/v1/algorithms`), the six record observatories, `governance-implementation` and (since 1.5.0)
`bias-registry` (`/v1/registry`: its three published aggregate tables only); 404 while the dataset is not listed. Answer: `{dataset, name, dictionary_version, licence, methodology_url, tables: [{name, label,
downloads, fields: [{name, label, type, format?, description, values?}]}]}`. Sources (nothing new written):
observatories — exactly the export's columns (`exportRows` with no rows), `help` and vocabularies of `definition.ts`;
Incident Map and Register — `EXPORT_COLUMNS`, `FIELD_LABELS`, `CODEBOOK` meanings (matched by label) and the /meta
vocabularies; Law & Standards — the public workbook's column definitions (records and institutions); Governance —
the codebook and observations export columns, value statuses; Bias Registry — the aggregate tables of `/v1/registry/stats`
(question labels from the instrument; `routes/registry.ts` `aggregateFields`). A column with no existing definition has
`description: null`. The dictionaries type and label the columns of the **Download for R** packages (§6a).

### 6a. Download for R (24 Nov 2026)

Every public dataset has a ZIP for R next to its CSV, Excel and JSON downloads (paths in the 1.5.0 changelog row; reader
account, ticket, `reader_downloads.format = 'r'`). Contents (`src/modules/publishing/r-package.ts`, writers shared with the
Research Lab in `src/core/stat-files.ts`, ZIP from `src/core/zip.ts`): `<table>.csv` (UTF-8, no BOM, variable names in the
first row, the rows and cells of the dataset's CSV/JSON export with the same filters — published records only, withheld
fields withheld, short quotations kept short, the same formula guard), `load.R` (base R, no package, ASCII only: `read.csv`
with fixed `colClasses`, `as.Date`/`as.POSIXct` for full dates and ISO times, a factor with labels where every value that
occurs is labelled in the dictionary — codes or labels —, `attr(, "labels")` otherwise, `attr(, "label")` for every column),
`codebook.csv` (variable, dictionary name, label, R type, factor, definition, values, labels, definitions), `README.txt`
(dataset, version, date of the data, generated, filters, contents, licence lines — aipolicy's CC BY 4.0 work and how each
row's source licence is given —, citation, use) and `SHA256SUMS.txt`. A column is numeric, a date or a factor only when
every value fits; otherwise it stays text (never a silent NA). Tests: `api/test/r-downloads.test.ts` with the R check
`api/test/r-check.ts` (R is not installed on the test machines; the script is lexed, parsed and checked against its CSV,
and run with `Rscript` when it is on the PATH).

**Snapshots** — `ds_snapshots` (042) + `manifest`, `data_as_of`, `dictionary_version` (171). The manifest is canonical
JSON: `{dataset, name, version, created_at, counts, data_as_of, dictionary_version, licence, record_unit, records}`,
`records` = `[[id, latest public change], …]` sorted byte-wise (identical on both engines), chosen with the intelligence
adapters' public rules (Governance: `gov_public_observations`; Bias Registry: `records: null`, counts under its
threshold). `checksum = sha256:<hex of the exact manifest bytes>`; `GET /v1/datasets/{id}/snapshots/{version}` returns
those bytes (`X-Checksum-SHA256`, cached immutable). Versions: the UTC day, `.2`, `.3`… later the same day; a snapshot
with nothing changed returns the latest. Rows can never be updated or deleted (trigger). Taken by a person in the admin
(datasets:edit; activity log `dataset.snapshot`) or `npm run datasets:snapshot [-- <ids>]`. Not scheduled yet (§9).

## 7. Wording (approved 24 Nov 2026)

Approved by the owner on 24 Nov 2026 (approval pack A2.1). Below, the text as it stood for approval. All in `site/src/content/api-docs.json` (page `/api-docs/`, unlisted until the mailbox works (B11), banner removed): title, lede, five sections
(getting started, datasets/dictionaries/snapshots, versioning and stable identifiers — including the six-month
deprecation notice —, rate limits and API keys — including "write to info@aipolicy.ai" —, licence and citation), the
endpoint-list labels. The list of endpoints itself is read live from `/v1/openapi.json`. The OpenAPI summaries are
technical texts drafted from the code (`info.x-wording: "draft"`). After approval: set `_status`, remove the draft
banner, decide where to link the page (footer, Coverage, Methodology), add it to the sitemap, Changelog entry; consider
whether the privacy page should mention API keys (an administrator records a name and optionally an organisation and
purpose per key; no e-mail address is stored by the API).

## 8. Results

`test/openapi.test.ts` 11 tests on both engines; see `docs/architecture/implementation-status.md` for the full-suite
totals of 23 Nov 2026.

## 9. Deferred

- Full response schemas for every endpoint (today: infrastructure answers in detail, others `type: object` + summary).
- A check that every query parameter a route reads is described (today: generated for observatories, Incident Map,
  Register and search; hand-written elsewhere).
- Scheduled snapshots (a monthly worker job) and downloadable snapshot **content** (the full records of a version, behind
  the reader gate) — the manifest lists ids and change times only.
- Key scopes for restricted endpoints (e.g. downloads without a reader account) — owner decision B13 (24 Nov 2026): **no**, not now.
- Usage retention (rows are counts only; no deletion job yet) and per-key usage alerts.
- Listing and linking the `/api-docs/` page: wording approved; waits for the info@aipolicy.ai mailbox (C1), then
  `listing.listed: true` (footer, Methodology, sitemap, indexed) and a Changelog entry.

## 10. SEO feed for the website build (`/v1/seo/*`, 24 Nov 2026)

SEO programme WP-2 (`docs/SEO-ARCHITECTURE.md` §2.2, §2.4). Description version 1.6.0. Migrations 240 and 241 (242–244
unused).

**In plain words.** The website decides nothing about search engines by itself: the server says, per dataset, which
published items may become an indexed page ("eligible"), which get a page that search engines are asked not to index
("built noindex", with the reason), and which have no page at all. The website build reads that list and the records'
public data from two addresses. Only published records appear; a Bias Registry report never does.

| Part | Files |
|---|---|
| Rules | `api/src/modules/seo/eligibility.ts` (`buildManifest`, one function per dataset, `MIN` minimums); dataset constants passed in by `api/src/seo-context.ts` (module-boundary rule R4) |
| Routes | `api/src/routes/seo.ts` (`DETAIL_PATH`), mounted in `app.ts` at `/v1/seo` |
| Public keys | migration `240_seo_public_keys.sql`: `intel_records.public_key`, `seo_redirects`, trigger `intel_records_public_key_trg` |
| Rebuild and IndexNow | `api/src/modules/publishing/rebuild.ts` (D3), `api/src/modules/seo/indexnow.ts` (D6), worker jobs `seo-rebuild`, `indexnow`; migration `241_seo_site_state.sql` |
| Tests | `api/test/seo-eligibility.test.ts` (13 tests, both engines) |

**`GET /v1/seo/manifest`** → `{version: 1, hash, generated_at, datasets: {<name>: {dataset, rule, path_template,
query_template: {path, param} | null, eligible: [{id, key, lastmod}], noindex: [{id, key, lastmod, reasons}], merged:
[{from_id, from_key, to_id, to_key}]}}, redirects: [{dataset, from_key, to_key}], news: {sections, regions}}`.
Datasets: `incident-map`, `law-and-standards`, the six observatories (`enforcement`, `procurement`,
`impact-assessments`, `evaluations`, `standards-implementation`, `accountability`), `governance-indicators`,
`governance-jurisdictions`, `hub-institutions`, `hub-sectors`, `register-countries`, `register-systems` (Phase 1: none),
`countries` (key = the country page slug), `news`, `research`, `bias-registry` (always empty). `hash` is a SHA-256 of
everything except `generated_at`; it changes only when the published set, a date, a merge or a key redirect changes.

Reason codes of built-noindex items: `missing_required_fields`, `short_text`, `short_summary`, `short_abstract`,
`no_source_url`, `no_source`, `evidence_grade`, `no_subject_position`, `private_individual`, `held`, `not_verified`,
`mostly_empty_fields`, `possible_duplicate_of:<id>` (same normalised title and country as an earlier eligible record:
held back until a person decides), `draft`, `no_confirmed_observation`, `few_observations`, `few_records`,
`no_description`, `no_published_record`.

| Dataset | Eligible when (all: published, not deleted) |
|---|---|
| Incident Map | required fields (`REQUIRED_FIELDS` + harm types); summary + what the system did ≥ 300 characters; a source with an address; grade A–C; the subject's position when the status group is not established / not upheld; not a private individual; not held; not merged (merged → `merged`) |
| Law & Standards | verification outcome `verified_primary` or `verified_multiple`; title, country, kind, status; `official_url` or an evidence address; summary ≥ 120; not held by the 24 Nov source audit (title + country; such a record is left out entirely); not merged |
| Observatories | dataset `in_development`; title, country, date; summary ≥ 120; a source with an address; at least half of the dataset's public specific fields filled |
| Governance | indicator: approved with ≥ 1 confirmed observation (draft → `draft`); jurisdiction: ≥ 3 confirmed observations (1–2 → noindex, 0 → no page) |
| Hub institutions / sectors | institution: a mandate and ≥ 1 linked published record; sector: ≥ 3 published records (1–2 → noindex), and **none at all while the completeness rule hides the sectors field** for both records and developments (then `/v1/intel/sectors/:code` answers 404, so no sector page may be built; `EligibilityContext.hubSectorsShown`, WP-5, 24 Nov 2026) |
| Register countries | ≥ 1 listed system and its source register. Systems: never in Phase 1 (D8) |
| Countries | ≥ 1 eligible Law & Standards record, or ≥ 3 eligible items (incidents, observatory records, listed Register systems counted up to 3, published developments and commitments) |
| News | published with a slug (= `routes/news.ts` PUBLISHED); sections and regions indexable from 3 articles |
| Research | the library rule (= `routes/research.ts` LIBRARY) and an abstract or summary ≥ 150 characters |
| Bias Registry | never |

**`GET /v1/seo/records/{dataset}?page=&pageSize=(≤ 50)&decision=eligible|noindex`** → `{dataset, manifest_hash, total,
page, pageSize, pages, items: [{id, key, decision, lastmod, reasons?, status, record}]}`. `record` is **the answer of
the public detail endpoint** (`DETAIL_PATH`: `/v1/incidents/cases/{id}`, `/v1/intel/records/{id}`,
`<observatory>/records/{id}`, `/v1/governance-implementation/indicators/{id}` and `/jurisdictions/{code}`,
`/v1/intel/institutions/{id}`, `/v1/intel/sectors/{code}`, `/v1/algorithms/countries/{code}`,
`/v1/intel/countries/{slug}`, `/v1/news/article/{slug}`, `/v1/research/outputs/{slug}`), run in-process by the same
route code, so a static page can never hold more than the live API gives (tested by deep equality). A record that
stopped being public between the two reads has `record: null` and its status. `bias-registry`, `register-systems` and
unknown names: 404. Both routes: 600 requests per 10 minutes per client, `Cache-Control: public, max-age=60`.

**Law & Standards public key.** `intel_records.public_key` = the folded words of the title + the country code
(`artificial-intelligence-act-eu`; `-2`, `-3` … when taken), given by the trigger when a record is first published,
backfilled for published records in publication order, never removed (setting it to NULL keeps it). A change by hand
must be lower-case words joined by hyphens; the old key goes into `seo_redirects` (earlier redirects are pointed at the
new key, so there is one hop) and can never be given again. Also returned by `/v1/intel/records/{id}` (the route returns
the record's columns).

**Rebuild (D3).** Worker job `seo-rebuild`, every 15 minutes: with `SITE_REBUILD_HOOK` set, it calls the hook when at
least 6 hours have passed since the last call and the manifest hash differs from the hash of that call; a failed call is
not counted. News publication records its reason (`requestSiteRebuild`) instead of calling the hook every 10 minutes.

**IndexNow (D6).** Worker job `indexnow`, every 30 minutes, with `INDEXNOW_KEY` set: reads the live
`https://aipolicy.ai/sitemap-index.xml` and its files, compares them with the snapshot of its last notification and
POSTs the added, changed (lastmod) and removed addresses to `api.indexnow.org` (at most 10,000 per request), after
checking that `https://aipolicy.ai/<key>.txt` holds the key. The first run records a baseline only. No visitor data.
