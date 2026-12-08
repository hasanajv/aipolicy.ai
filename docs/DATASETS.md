# Dataset metadata registry

Milestone M1.4 of `docs/architecture/migration-plan.md` (brief §16: "each dataset: data dictionary, methodology,
sources, update frequency, version, citation, limitations, licence").

## In plain words

One table, `ds_datasets` (migration `042_datasets.sql`), describes every dataset and observatory: what it is, its
coverage, how often it is updated, where its version comes from, its licence, how to cite it, its limitations and a link
to its methodology. The public endpoint `GET /v1/datasets` publishes this for the four existing datasets, with record
counts **read live** from each dataset's own tables, so they can never go stale. The seven planned observatories are
registered with status *planned*: they are not listed publicly and have no counts (the database refuses to make a
planned dataset public).

No new public wording was written: every text comes verbatim from an existing public text (methodology endpoints,
site content files), and `test/datasets.test.ts` checks that they still match. Where no public text exists yet, the
field is empty.

## Licence and citation (migration `065_dataset_licence.sql`, owner decision of 18 November 2026)

aipolicy's own work in the three databases (summaries and classifications, coding and derived fields, the database
structure, codebooks and data dictionaries) is licensed **CC BY 4.0**. Third-party content keeps its source's terms:
Register entries keep each register's licence (`algo_sources.licence`, shown on the Register's Sources page and on
every entry); quotations and official texts remain their authors'; OECD descriptions stay internal. The Bias Registry
(aggregates only) had no licence recorded until 24 Nov 2026: per the lead's decision under the owner's "as you think is
best" (18 Nov), its aggregate statistics follow the same CC BY 4.0 rule once they are public; migration
`230_bias_registry_aggregate_licence.sql` records it (scope: the published aggregate statistics, counts and shares, never a
single report; individual reports are never published under any licence).

- `licence` (SPDX id `CC-BY-4.0`), `licence_name`, `licence_url`, `licence_scope` (the scope note is the wording the
  owner approved for the public pages, without "Licence:"). 065 only fills empty fields and never overwrites an edit.
- `citation` is a template filled live by `citationFor`: `{year}`, `{date}` (the dataset's own date of the data),
  `{edition}` ("version <v>, data as of <date>", or "data as of <date>" for the Incident Map, which has no versions),
  `{accessed}` (the day of the request; "[date of access]" in a stored file that is downloaded later). No DOI is given.
  Example: `aipolicy (2026). AI Incident Map, data as of 2026-11-15. A Swiss-based research project.
  https://aipolicy.ai/registry/incident-map/ (accessed 2026-11-18).` The citation is null while a dataset has no date.
- Where it appears: `GET /v1/datasets` (`licence {id, name, url, scope}`, `citation {text, version, data_as_of,
  accessed}`); `/v1/incidents/meta|methodology`, `/v1/algorithms/meta|methodology`, `/v1/intel/meta|methodology`,
  `/v1/intel/dataset` (the citation of the latest public workbook); `/v1/intel/export.json` (top-level `licence` and
  `citation`; `meta` unchanged); the "Read me" sheets of the Incident Map and Register workbooks and the Cover sheet of
  the Hub workbook (rows "Licence" and "How to cite"). CSV bodies are unchanged: every CSV and workbook download carries
  `Link: <https://creativecommons.org/licenses/by/4.0/>; rel="license"`.
- Code: `licenceOf`, `citationOf`, `datasetTerms`, `licenceLink` in `src/modules/publishing/datasets.ts`.

## Rows

| id | No. | Status | Public | Counts read live from (public filter) |
|---|---|---|---|---|
| `incident-map` | 1 | in development | yes | `im_cases.state = 'published'` (cases, countries, sources) |
| `bias-registry` | 2 | in development | yes, **aggregates only** | reports that qualify for the public statistics (consent to publication, not declined or merged, not coded "not credible"); `null` with `records_withheld` until `REGISTRY_PUBLIC_MIN` is reached. No report field other than status, consent and the coding verdict is read |
| `law-and-standards` | 3 | in development | yes | `intel_records` published, not deleted, not merged; published institutions; version from the latest public monthly workbook (`intel_archives`) |
| `algorithm-register` | 4 | in development | yes | `algo_systems` not hidden, not withdrawn; `algo_sources`; version = latest `algo_snapshots.id` |
| `news`, `weekly` | — | in development | no (publications; admin only) | published articles; distributed editions |
| `enforcement` | 8 | in development | yes since migration 110 | published `obs_records` (records, countries) |
| `procurement` | 6 | **retired** (migration 256); removed for good on 26 Nov 2026 (owner decision of 25 Nov 2026, `docs/architecture/DECISIONS.md`: code, tests and sources deleted; migration 273 drops its table) | no | — |
| `impact-assessments` | 5 | in development | yes since migration 125 | published `obs_records` (records, countries) |
| `evaluations` | 7 | in development | yes since migration 130 | published `obs_records` (records, countries) |
| `standards-implementation` | 11 | in development (migration 135) | yes since migration 136 | published `obs_records` (records, countries) |
| `accountability` | 9 | in development (migration 140) | yes since migration 141 | published `obs_records` (records, countries) |
| `governance-implementation` | 10 | in development (migration 145) | yes since migration 146 | `gov_public_observations` (observations confirmed by a person for approved indicators, jurisdictions) and approved indicators; never a score |

`ds_snapshots` (reproducible public snapshots) exists and is empty until M8.5.

## API

- `GET /v1/datasets` → `{ items, total }`; `GET /v1/datasets/:id` → one dataset; 404 for planned or internal ones.
  Fields: `id, number, name, short_name, kind, status, aggregate_only, description, coverage,
  update {frequency, policy, next_update}, version, data_as_of, records, record_unit, counted_at, licence {id, name, url,
  scope} | null, citation {text, version, data_as_of, accessed} | null,
  limitations, methodology_url, page_url, api_url` (+ `records_withheld` for the Bias Registry below the threshold).
  `next_update` is the Intelligence Hub's monthly run (settings `intel.monthly`) for the three monthly databases.
- Admin: `GET /admin/api/datasets` (area `datasets`: admin, analyst, editor) lists all 13 rows; page
  *Sources & datasets → Datasets* (read-only).

Code: `src/modules/publishing/datasets.ts`, `src/routes/datasets.ts`, `src/admin/datasets.ts`.

## Enforcement & Litigation Tracker (18 Nov 2026, migration 067)

`enforcement` moved from `planned` to `in_development`, still `public = false` (not listed by `/v1/datasets` until the
owner approves its pages). Licence CC BY 4.0 (owner decision of 18 Nov 2026) and a citation template are set; record
counts are read live from `obs_records` (published only) for every observatory on the scaffold
(`docs/OBSERVATORY-SCAFFOLD.md`). Setting the status back to `planned` makes every `/v1/enforcement` route answer 404.

## AI Procurement & Vendor Database (18 Nov 2026 – 26 Nov 2026)

Built on 18 Nov 2026 (migration 075), retired on 24 Nov 2026 without a published record (migration 256) and removed for good on 26 Nov 2026 (owner decision of 25 Nov 2026, `docs/architecture/DECISIONS.md`: code, tests and sources deleted; migration 273 drops its table).
Its row in `ds_datasets` stays (`status = 'retired'`, `public = false`); `/procurement/*` on the website redirects to
`/intelligence-hub/`. Where the dated sections below list `procurement` among the datasets, they describe the state at
that date.

## AI Impact Assessment Registry (18 Nov 2026, migration 105)

`impact-assessments` (dataset 5) moved from `planned` to `in_development`, still `public = false` (not listed by
`/v1/datasets`; pages unlisted until the owner approves their wording, `docs/IMPACT-ASSESSMENTS.md` §7). Licence CC BY 4.0
for aipolicy's own work (assessment documents keep their publishers' terms), citation template, `record_unit =
'assessment'`, `update_frequency = 'weekly'`, page `/impact-assessments/`, methodology `/impact-assessments/methodology/`,
API `/v1/impact-assessments`. Counts are read live from published `obs_records`. Rollback: status back to `planned` →
every `/v1/impact-assessments` route 404. Four observatories (evaluations, accountability, governance implementation,
standards implementation) remain `planned`.

## AI System Evaluation & Audit Observatory (18 Nov 2026, migration 120)

`evaluations` (dataset 7) moved from `planned` to `in_development`, still `public = false` (not listed by `/v1/datasets`;
pages unlisted until the owner approves their wording and the listing, `docs/EVALUATIONS.md` §7). Licence CC BY 4.0 for
aipolicy's own work (evaluation reports keep their publishers' terms), citation template, `record_unit = 'evaluation'`,
`update_frequency = 'weekly'`, page `/evaluations/`, methodology `/evaluations/methodology/`, API `/v1/evaluations`
(CSV, Excel and JSON exports behind the reader-account gate). The internal description is still the "Planned (brief
§4.7)…" text: it is replaced by the pages' approved text when the dataset is listed (as migration 110 did). Counts are
read live from published `obs_records`. Rollback: status back to `planned` → every `/v1/evaluations` route 404. Three
observatories (accountability, governance implementation, standards implementation) remain `planned`.

## Enforcement and Procurement listed (18 Nov 2026, evening, migration 110)

Owner's instruction (`docs/architecture/DECISIONS.md`, "Procurement decisions", item 1): both observatories are listed
like the existing databases. `public = true` for `enforcement` and `procurement` (status stays `in_development`), so
`GET /v1/datasets` now lists six datasets (ordered by position: incident-map, bias-registry, law-and-standards,
algorithm-register, procurement, enforcement). The internal "Planned (brief §4.x)…" descriptions were replaced by the
pages' approved texts, verbatim (`explorer.description` → description, `common.devNote` → coverage; checked by
`test/datasets.test.ts`); the tracker's name follows its pages ("AI Enforcement & Litigation Tracker", citation
updated). Only rows still carrying the earlier values are changed. Counts stay live (published records only: 0 today).
Exports of both (`/export.csv`, `/export.xlsx`, new `/export.json`) carry two licence columns per record: aipolicy's work
(CC BY 4.0) and the licence of the source content from the source registry. Rollback: `status = 'planned', public =
false` (the constraint `ds_datasets_planned_not_public` needs both).

## AI Impact Assessment Registry listed (18 Nov 2026, migration 125)

The same owner's instruction, applied to `impact-assessments` exactly as migration 110 did for Enforcement and
Procurement: `public = true` (status stays `in_development`), so `GET /v1/datasets` lists seven datasets (ordered by
position: incident-map, bias-registry, law-and-standards, algorithm-register, impact-assessments, procurement,
enforcement). The internal "Planned (brief §4.5)…" description is replaced by the page's approved text, verbatim
(`explorer.description` → description, `common.devNote` → coverage; `test/datasets.test.ts`); name and citation were
already the page's. Only a row still carrying the earlier values is changed. Exports carry the two licence columns.
Rollback: `status = 'planned', public = false`. The Explore menu (`site/src/content/navigation.json` `exploreMenu`) names
each listed dataset by its `ds_datasets.name` and `page_url`; `test/datasets.test.ts` ("Explore menu (M8.6)") refuses an
entry for a dataset that `/v1/datasets` does not list. `evaluations` (migration 120) stays unlisted.

## AI System Evaluation & Audit Observatory listed (23 Nov 2026, migration 130)

The same owner's instruction (18 Nov 2026, evening), applied to `evaluations` exactly as migration 125 did for the Impact
Assessment Registry: `public = true` (status stays `in_development`), so `GET /v1/datasets` lists eight datasets (ordered
by position: incident-map, bias-registry, law-and-standards, algorithm-register, impact-assessments, procurement,
evaluations, enforcement). The internal "Planned (brief §4.7)…" description is replaced by the page's approved text,
verbatim (`explorer.description` → description, `common.devNote` → coverage; `test/datasets.test.ts`); name and citation
were already the page's. Only a row still carrying the earlier values is changed. Exports carry the two licence columns.
Rollback: `status = 'planned', public = false`. The Explore menu and the app's Explore group list it after the AI Impact
Assessment Registry (`evaluations` left `UNLISTED` in `test/datasets.test.ts`).

## Standards Implementation Tracker (23 Nov 2026, migration 135)

`standards-implementation` (dataset 11) moved from `planned` to `in_development`, still `public = false` (not listed by
`/v1/datasets`; pages unlisted until the owner approves their wording and the listing, `docs/STANDARDS-IMPLEMENTATION.md`
§7). Licence CC BY 4.0 for aipolicy's own work (standards remain their publishers' and are never reproduced; laws, official
acts and register entries keep their own terms), citation template, `record_unit = 'piece of implementation evidence'`,
`update_frequency = 'monthly'`, page `/standards-implementation/`, methodology `/standards-implementation/methodology/`,
API `/v1/standards-implementation`. Counts are read live from published `obs_records`. Rollback: status back to `planned`
→ every `/v1/standards-implementation` route 404. Two observatories (accountability, governance implementation) remain
`planned`. Sources of a dataset in development are listed by `/v1/sources` (only those of `planned` datasets are hidden), so
the tracker's sources, including the three paid standards texts recorded as "not collected: paid access", are now listed.
(Superseded on 23 Nov 2026: `/v1/sources` now lists sources only for datasets with `public = true`; see the next section.)

## Standards Implementation Tracker listed (23 Nov 2026, migration 136)

The same owner's instruction (18 Nov 2026, evening), applied to `standards-implementation` exactly as migration 130 did for
the Evaluation & Audit Observatory: `public = true` (status stays `in_development`), so `GET /v1/datasets` lists nine
datasets (ordered by position: incident-map, bias-registry, law-and-standards, algorithm-register, impact-assessments,
procurement, evaluations, enforcement, standards-implementation — position 170). The internal "Planned (brief §4.11)…"
description is replaced by the page's approved text, verbatim (`explorer.description` → description, `common.devNote` →
coverage; `test/datasets.test.ts`); name and citation (migration 135) were already the page's. Only a row still carrying the
earlier values is changed. Exports carry the two licence columns. Rollback: `status = 'planned', public = false`. The Explore
menu and the app's Explore group list it after the AI System Evaluation & Audit Observatory; `UNLISTED` in
`test/datasets.test.ts` is now empty.

**Sources of datasets that are not listed (23 Nov 2026).** `GET /v1/sources` used to hide only the sources of `planned`
datasets, so a dataset in development but not yet listed (`public = false`) had its sources — and its id in each source's
`datasets` — shown publicly. The rule is now `ds_datasets.public = true`, plus the publications News and the Weekly
(`kind = 'publication'`, not planned; their sources were public and stay so). A source that feeds only unlisted datasets
is hidden; a source shared with a listed dataset is shown with the unlisted ids removed; a source tied to no dataset is
still not listed. Behaviour for every listed dataset is unchanged (`src/modules/sources/registry.ts` `publicSources`;
`test/sources.test.ts`). The admin's Sources screen now labels each dataset from its actual status (`/admin/api/sources/meta`
`dataset_status`): "(planned)" only for a planned dataset, "(not listed publicly)" for an observatory in development that is
not listed, no suffix otherwise.

## AI Accountability & Remedy Observatory (23 Nov 2026, migration 140)

`accountability` (dataset 9) moved from `planned` to `in_development`, still `public = false` (not listed by
`/v1/datasets`; pages unlisted until the owner approves their DRAFT wording, `docs/ACCOUNTABILITY-REMEDY.md` §7). Licence
CC BY 4.0 for aipolicy's own work (laws, official pages, guidance and reports keep their own terms), citation template,
`record_unit = 'mechanism'`, `update_frequency = 'monthly'`, page `/accountability/`, methodology
`/accountability/methodology/`, API `/v1/accountability` (CSV, Excel and JSON exports behind the reader-account gate). The
internal description is still the "Planned (brief §4.9)…" text: it is replaced by the pages' approved text when the dataset
is listed. Counts are read live from published `obs_records`. Rollback: status back to `planned` → every
`/v1/accountability` route 404. One observatory (governance implementation) remains `planned`; the "a planned dataset may
not be public" test now uses it.

## AI Accountability & Remedy Observatory listed (23 Nov 2026, migration 141)

The same owner's instruction (18 Nov 2026, evening), applied to `accountability` exactly as migration 136 did for the
Standards Implementation Tracker: `public = true` (status stays `in_development`), so `GET /v1/datasets` lists ten datasets
(ordered by position: incident-map, bias-registry, law-and-standards, algorithm-register, impact-assessments, procurement,
evaluations, enforcement, accountability — position 150 —, standards-implementation). The internal "Planned (brief §4.9)…"
description is replaced by the page's approved text, verbatim (`explorer.description` → description, `common.devNote` →
coverage; `test/datasets.test.ts`); name and citation (migration 140) were already the page's. Only a row still carrying the
earlier values is changed. Exports carry the two licence columns; texts quoted from institution pages, guidance and reports
(`practical_text`, the nine content texts, `use_text`) are exported only as short quotations of at most 300 characters with
their source address (scaffold option `FieldDef.exportQuote`; `docs/ACCOUNTABILITY-REMEDY.md` §7). Rollback:
`status = 'planned', public = false`. The Explore menu and the app's Explore group list it after the Standards
Implementation Tracker; `UNLISTED` in `test/datasets.test.ts` now holds only `governance-implementation`. Its 17 linked
sources are now listed by `/v1/sources`.

## AI Governance Implementation Observatory (23 Nov 2026, migration 145)

`governance-implementation` (dataset 10) moved from `planned` to `in_development`, still `public = false` (not listed by
`/v1/datasets`; pages unlisted until the owner approves their DRAFT wording, `docs/GOVERNANCE-IMPLEMENTATION.md` §7).
It is not a record observatory on the shared scaffold: its unit is an **observation** of one indicator for one jurisdiction
and period (`record_unit = 'observation'`), defined by a researcher-controlled codebook (`gov_indicators`). Licence CC BY 4.0
for aipolicy's own work (the codebook and the coding; laws, official pages and reports cited as evidence keep their own
terms), citation template, `update_frequency = 'irregular'`, page `/governance-implementation/`, methodology
`/governance-implementation/codebook/`, API `/v1/governance-implementation` (JSON only; no bulk downloads yet). Counts
(`liveFacts`, `publishing/datasets.ts`): approved indicators, public observations, jurisdictions with a public observation —
read live from the view `gov_public_observations`. **No composite score, index or ranking** is counted, stored or returned.
The coverage matrix (`modules/coverage/compute.ts`) counts its observations per jurisdiction (proposals = candidates,
confirmed = extracted, public = published). Rollback: status back to `planned` → every `/v1/governance-implementation`
route 404 and the public view returns nothing. No observatory remains `planned`; the "a planned dataset may not be public"
test now puts this one back to `planned` first.

## AI Governance Implementation Observatory listed (23 Nov 2026, migration 146)

The owner's instruction of 18 Nov 2026, evening, applied to `governance-implementation` as migration 141 did for the
Accountability & Remedy Observatory: `public = true` (status stays `in_development`), so `GET /v1/datasets` lists eleven
datasets (ordered by position: incident-map, bias-registry, law-and-standards, algorithm-register, impact-assessments,
procurement, evaluations, enforcement, accountability, governance-implementation — position 160 —,
standards-implementation). The internal "Planned (brief §4.10)…" description is replaced by the home page's approved text,
verbatim (`home.description` → description, `common.devNote` → coverage; `test/datasets.test.ts`); name and citation
(migration 145) unchanged; only a row still carrying the earlier values is changed. Counts stay those of `liveFacts`
(approved indicators, public observations, jurisdictions) — never a score. Bulk downloads now exist for this dataset:
the codebook and the confirmed observations, each as CSV, Excel and JSON behind the reader-account gate
(`reader_downloads.database` gains `governance-implementation`; observations carry the two licence columns, the codebook
aipolicy's licence; `docs/GOVERNANCE-IMPLEMENTATION.md` §7). The codebook's indicators are in the search index
(`search_documents.doc_type` gains `governance-implementation`). Rollback: `status = 'planned', public = false`. The Explore
menu and the app's Explore group list it after the Accountability & Remedy Observatory; `UNLISTED` in
`test/datasets.test.ts` is now empty.

## Downloads with a free reader account (8 Dec 2026)

Owner decision 4 of 8 Dec 2026 (docs/prompts/OWNER-DECISIONS-2026-12-08.md): "free download for those signed up". Every
bulk download in `DOWNLOADS` (CSV, Excel, JSON, R) is served to a signed-in reader (session or two-minute ticket), limited
per reader and recorded in reader_downloads; anyone else gets `401 sign_in_required` and the site's DownloadLink sends them
to the free sign-in. `DOWNLOADS_OPEN=1` restores the open downloads below for a deployment whose sign-in cannot operate.
Citations name "AIPolicy" as author (migration 386). The section below is kept as history.

## Open downloads without login (1 Dec 2026, replaced on 8 Dec 2026)

Owner decision of 1 Dec 2026 ("Open downloads without login": "yes"; docs/architecture/DECISIONS.md). **Every CC BY
data download is open: no reader account, no ticket.** This covers the database exports (CSV, JSON, Excel, Download
for R) of every path in `DOWNLOADS` (`api/src/account/downloads.ts`), the observatory tracker open data
(`GET /v1/observatories/{key}/trackers/{tracker}/data?format=json|csv|datapackage`, open since it was built) and the AI
Law Provision Matrix CSV (`GET /v1/law-provisions/matrix.csv`, open since it was built), and the Bias Registry's
published aggregate tables (never a single report).

- **One middleware, `openDownload`**, in front of every path in `DOWNLOADS` (it replaces `requireReader`). Rate limits
  stay: an anonymous request draws on a per-address limit (`ANON_DOWNLOADS_PER_MINUTE` = 30 a minute; the address is
  only ever used inside an HMAC, like every other limit) and the routes keep their own per-address limits; a signed-in
  reader (session or two-minute ticket) draws on the per-reader limit (60 a minute) as before.
- **What is recorded:** an anonymous download is not recorded anywhere. A download by a signed-in reader is still
  recorded in `reader_downloads` (database, format, filters, time; no address), so the staff 30-day counts now cover
  signed-in downloads only. An invalid or expired ticket is ignored: the file is served as an anonymous download.
- **Third-party text keeps its own licence** (the two-licence columns are unchanged); personal data never appears in an
  export.
- **Site:** `site/src/components/account/DownloadLink.jsx` is now a plain link (no "Free account" tag, no sign-in
  dialog); the "free reader account" wording next to the download buttons became "open data, no account needed"
  (DRAFT, docs/WORDING-PACK-DATABASES.md "Open downloads"). Reader accounts remain for Follow, Ask aipolicy and
  subscriptions, which are not shown until they operate (site/src/content/features.json).
- **Tests:** `api/test/downloads.test.ts` (every download served anonymously, with a bad token or ticket too, nothing
  recorded; the file itself as an attachment; anonymous per-address limit; signed-in reader still recorded and limited
  per reader), and the per-database tests (`incidents`, `algorithms`, `r-downloads`, `governance-implementation`,
  `enforcement`, `evaluations`, `impact-assessments`, `standards-implementation`, `accountability`) now expect 200 for
  an anonymous download. OpenAPI: every bulk download's `security` is `[{}, readerSession, downloadTicket]` (anonymous
  allowed).
- Monthly versioned releases with DOIs on Zenodo follow in roadmap wave 1 (needs the owner's free Zenodo account).

The section below describes the 24 Nov 2026 state (downloads behind a reader account), kept for the record.

## Downloads for reader accounts in every format, and Download for R (24 Nov 2026, migration 215)

Owner, 24 Nov 2026 (finishing package, item 4): "Downloads for registered (reader-account) users: Excel and R (data +
labelled R load script; also CSV/JSON as now) for every dataset." Every download below needs a free reader account
(`requireReader`, two-minute HMAC ticket) and is recorded in `reader_downloads` (format `csv`, `json`, `xlsx` or `r`;
migration 215 adds `r` and the database `bias-registry`, rebuilding both list constraints from either stored form and
keeping every value). `test/r-downloads.test.ts` checks that every dataset has all four formats.

| Dataset | CSV | Excel | JSON | R (ZIP) |
|---|---|---|---|---|
| Law & Standards — records | `/v1/intel/export.csv` | `/v1/intel/dataset/download` (public monthly workbook) | `/v1/intel/export.json` | `/v1/intel/export.r.zip` |
| Law & Standards — institutions and developments | `/v1/intel/dataset/download?format=csv&table=institutions-developments` | in the workbook | **new** `/v1/intel/institutions/export.json` | in `/v1/intel/export.r.zip` (`institutions.csv`) |
| Algorithm Register | `/v1/algorithms/export.csv` | `/v1/algorithms/dataset` | **new** `/v1/algorithms/export.json` | `/v1/algorithms/export.r.zip` |
| AI Incident Map | `/v1/incidents/export.csv` | `/v1/incidents/dataset` | **new** `/v1/incidents/export.json` | `/v1/incidents/export.r.zip` |
| Enforcement, Impact Assessments, Evaluations, Standards Implementation, Accountability | `<api>/export.csv` | `<api>/export.xlsx` | `<api>/export.json` | `<api>/export.r.zip` |
| Governance Implementation — codebook / confirmed observations | `/codebook.csv`, `/observations.csv` | `.xlsx` | `.json` | `/codebook.r.zip`, `/observations.r.zip` |
| Bias Registry — published aggregate tables only | **new** `/v1/registry/aggregates.csv?table=counts\|monthly\|rights` | **new** `/v1/registry/aggregates.xlsx` | **new** `/v1/registry/aggregates.json` | **new** `/v1/registry/aggregates.r.zip` |

- **Same data as before.** JSON and R are built by the same code as each dataset's CSV (one builder per route): only
  published records, the same filters, the same withheld fields (Register keyword-rule codes, migration 205), the same
  short quotations for restricted licences (Accountability, Governance evidence), the same formula guard. Law & Standards'
  R package and institutions JSON use the public monthly workbook's tables and columns (`buildDataset`, public scope)
  built live; record filters narrow the records, `country` also the institutions. CSV and Excel bodies are unchanged.
- **Bias Registry:** the three tables of `/v1/registry/stats` (counts by answer and region, reports by month, shares of
  the rights questions), never a report; 404 `not_published` until `REGISTRY_PUBLIC_MIN` qualifying reports; counts
  below `REGISTRY_CELL_MIN` empty. Licence CC BY 4.0 for the published aggregates (migration 230, 24 Nov 2026): in
  `GET /v1/datasets`, the dictionary (`/v1/registry/dictionary.json` `licence`), the JSON (`licence`), the Excel "Read me",
  the R README and the `Link` header. The website's "Use the data" block for them is on the AI Bias arm page
  (`/registry/`, "What reports show", below) and is shown only once the statistics are published.
- **The R package** (`src/modules/publishing/r-package.ts`; writers shared with the Research Lab exports in
  `src/core/stat-files.ts`): `<table>.csv` (UTF-8, no BOM), `load.R` (base R only; `colClasses`, Date/POSIXct, factors
  with labels from the data dictionary where every value that occurs is labelled, `attr(, "labels")` otherwise, variable
  labels; ASCII only), `codebook.csv`, `README.txt` (dataset, version, date of the data, generated, filters, contents,
  licence lines — aipolicy's work under the dataset's licence and how each row's source licence is given: the
  `source_licence` column of the observatories and Governance observations, each register's licence for the Register,
  the sources' own terms for the Incident Map and Law & Standards —, citation, use), `SHA256SUMS.txt`. Folder and file
  `aipolicy-<dataset>-r-<date>.zip`. Details: `docs/API.md` §6a.
- **Website and app:** "Use the data" blocks gain a "Download for R" button (observatories, Governance per table,
  Incident Map, Register, Law & Standards); the Incident Map, Register and Law & Standards blocks also gain "Download as
  JSON", and Law & Standards "Download as Excel" once a public monthly workbook exists. Labels in
  `site/src/content/account/ui.json` (`download.formats`); Changelog entry of 24 Nov 2026.

## Database placement and the Bias Registry summaries template (24 Nov 2026, migration 230)

Owner, 24 Nov 2026 (finishing package items 1, 2, 5 and 9; `docs/architecture/DECISIONS.md`). The Explore menu (header,
mobile menu, the app's More → Explore) is removed. Every publicly listed dataset is shown on exactly one arm page, from
`site/src/content/arms/databases.json` (`test/datasets.test.ts` checks it against `GET /v1/datasets`: same ids, each once,
`page_url` = the link):

| Arm page (website and app tab) | Databases |
|---|---|
| AI Bias — `/registry/` (app: AI Bias) | 1 Bias Registry, 2 AI Incident Map, 3 AI System Evaluation & Audit Observatory, 4 AI Accountability & Remedy Observatory |
| Intelligence Hub — `/intelligence-hub/` (app: AI Hub), "Laws and enforcement" | 5 Global AI Law & Standards Database, 6 AI Enforcement & Litigation Tracker, 7 Standards Implementation Tracker |
| Intelligence Hub, "Public-sector AI" | 8 Global Algorithm Register, 9 AI Impact Assessment Registry, 11 AI Governance Implementation Observatory (10, the AI Procurement & Vendor Database, was removed) |

Coverage by jurisdiction and Profiles and comparisons stay linked from the Hub entrance; the research assistant
(`/research-assistant/`, in build) is linked by one line from both arm pages. Research and Advisory hold no databases.
Evaluations and Accountability pages carry the breadcrumb "AI Bias / …".

**"What reports show"** (`site/src/components/BiasDatabases.jsx`, wording `site/src/content/arms/databases.json`
`summaries`): reads only `GET /v1/registry/stats`. While `live` is false (fewer than `REGISTRY_PUBLIC_MIN` qualifying
reports: consent to an aggregated summary, not declined, merged or coded "not credible") it shows its empty state and the
cell minimum; once `live`, it shows the existing statistics (`RegistryStats`: totals, months, breakdowns, rights shares;
counts below `REGISTRY_CELL_MIN` shown as "fewer than N") and a "Use the data" block with the three aggregate tables as
CSV, the workbook, JSON and the R package (reader account). Nothing about a single report is read or shown; the
thresholds and consent rules are unchanged. The Bias Registry panel shows the number of reports in the published
statistics (a dash until then).


## Sparse fields: the completeness rule (24 Nov 2026, finishing package item 3)

Owner, 24 Nov 2026: "fields (categories) with so many missing values that they make a dataset look incomplete are removed
from public views and downloads (kept internally)". Lead's rule: a field is shown publicly only when it is filled for **at
least half** of the dataset's published records; identity fields (id, title or name, jurisdiction, source or link, dates of
record, status, licence and citation) are always shown; a field that applies only to a defined subset of records is judged
within that subset. A dataset with **no** published record is not judged: no field is removed, its dictionary and codebook
keep every field, and its pages and downloads show no column that no published record has. Full per-field figures and the
reading of "filled" (honest coded answers such as "not stated" count; the "unknown" defaults of Law & Standards' framework
flags and institution powers do not): `SPARSE-FIELDS-2026-11-24.md` (owner\'s report archive, outside this repository).

- **Mechanism.** `api/src/modules/publishing/field-visibility.ts` (the rule; one aggregate query over the published records,
  cached per connection while the watched tables are unchanged) with one spec per published table:
  `incidents/public-fields.ts`, `algorithms/public-fields.ts`, `intel/public-fields.ts` (records, institutions,
  developments), `modules/datasets/governance-implementation/public-fields.ts` (observations), and for the six observatories
  `observatoryFieldSpec` built from each definition (`FieldDef.visibility`: `'identity'`, `{ subset, label }` or
  `{ with }`; `*_basis` / `*_source` columns go with their field). Nothing is stored: a field comes back on its own when
  enough records have it. Threshold: configuration centre `publication.sparse_field_threshold_percent` (default 50, Super
  Administrators; 0 switches the rule off).
- **Where it applies.** Record and list answers of the public API (the key is left out), filters and facets (a hidden
  field's filter is ignored and has no facet; sorts by it are not offered), `/meta` and methodology codebooks, the data
  dictionaries, every download (CSV, Excel, JSON, R; the Register's stored workbook is kept per set of shown columns; the Law &
  Standards workbook tables), the Hub's country comparison, record histories (a change of a hidden field is not listed),
  and through them the website and app pages. Kept: the admin, review, record versions and the data model.
- **Endpoints.** `GET /v1/datasets/{id}/fields` (per table: name, label, class, fill rate, shown; never a value);
  admin `GET /admin/api/datasets/fields` (counts, reasons, and the candidates' fill rates where nothing is published).
- **Hidden on 24 Nov 2026** (integrated data): Incident Map — developer, sanction amount and currency (48.1% of decided or
  settled cases), and the six brief fields (region, city, investigation date, proceeding, date of the position, authority:
  0%). Register — in use since (49.2%), ended (19.8% of decommissioned systems), what it does (24.7%), human oversight
  (24.4%), legal basis (13.7%), developer (43.3%), contact (46.0%), possibly the same system (0.02%). Law & Standards records
  — officially published on, applicable from, ended on, enforcement from, sectors (17.9%), original language (1.0%),
  responsible institution, the sixteen empty text facts (regulated entities … implications, gazette reference), budget
  amount, the nine framework flags (all "unknown"); institutions — mandate, legal basis, responsibilities, supervisory and
  enforcement powers ("unknown"), powers note, established on; developments — sectors (19.0%), institution. While sectors
  are hidden, `/v1/intel/sectors` is empty and a sector page answers 404. The observatories, the Governance observations
  and the Bias Registry (aggregates only) have nothing published: nothing removed. Changelog v1.14.21.

## Initial collections of the observatories published (24 Nov 2026, migrations 257–258)

Owner decision of 24 Nov 2026 (`docs/architecture/DECISIONS.md`, "Publish the initial collections after checking"); what
is public and what is held: `PUBLICATION-2026-11-24.md` (owner\'s report archive, outside this repository). Applied by `api/scripts/publish-initial-collections-2026-11-24.mts`
(code `api/src/jobs/initial-collections-2026-11.ts`) from the verdict files of the independent source check, copied to
`api/data/snapshot-2026-11/verification/observatories-2026-11-24/` together with `candidates.json`, the candidates as they
stood before the check, so a fresh database reproduces the published state (`importCandidateSnapshot`, then
`publishInitialCollections`; `api/test/seed-reproduces-audits.test.ts`).

- **Approval basis.** `obs_records.approval_basis`, `gov_indicators.approval_basis`, `gov_indicator_approvals.basis` and
  `gov_observations.confirmation_basis` are `person` (the staff account is required, as before) or `owner_decision` (the
  decision is named instead: approver "Owner decision of 24 Nov 2026", publisher "Initial collections 2026-11-24
  publication", the reference to this decision and the check's report). The database accepts nothing else. A record
  published by the decision has the verification dimension human_review "Bulk-published, not individually reviewed" and
  its "last checked" date is the date of the check; it is never shown or counted as a person's review. The next decision
  by a person (publish again, unpublish, a new indicator version) sets the basis back to `person`.
- **Corrections.** Every fix of the check is written exactly as given, with its trail line ("Independent source check 24
  Nov 2026") and a record version. Notation: a field name; `sources[n].field` (the n-th source; a corrected address also
  replaces the same address in the record's document, report or source fields); `sources[n]: null` (remove the source).
  Evaluations: `evaluator` → evaluator name (its source and basis: the report the check read, "stated by the source"),
  `system` → system name, `self_reported` → independence "self-reported by the developer". The owner also accepted the
  check's advisory for Canada: the 39 impact levels are "as stated in the document" (the label of that basis now reads
  "As stated in the document (checked in the document)", no longer "checked by a person"). Governance: replaced source
  addresses drop the title of our own record page (the check gives none); the 8 indicator wording fixes make version 2 of
  each indicator (all 41: the draft sentence is removed on approval; where it was the whole of the limitations, the text
  reads "No further limitations are recorded beyond the coding rules and the missing-data treatment (approved 24 Nov
  2026)."); the derivation rules are kept, so later proposals still come from the platform's data and need approval.
- **Template summaries.** No record had a summary. Each published record has a summary written from a fixed sentence
  template over its own checked fields (`api/src/modules/observatory/template-summary.ts`; no AI, no new facts), marked in
  `method_note` ("Summary generated from a fixed sentence template …") and in its trail.
- **Required fields left empty** under this decision (nothing invented; hidden publicly by the completeness rule while
  fewer than half of the published records have them): Enforcement — alleged violation, type of action, decided, appeal,
  final status, finding; Impact Assessments — legal framework, sector, the six content items (risks … monitoring);
  Evaluations — kind of evaluation, category, kind of evaluator, sector, version / configuration / test period stated?,
  the eleven content items; Standards — version stated?; Accountability — the nine content items (who may use it …
  accessibility). Two checklist items that only say a coded value is still empty stay open and are shown as such:
  Standards "no claim recorded yet", Accountability "legal basis not checked". Every other blocking item still blocks; the
  38 records it refused are held (34 Enforcement records without an official source, and IA-747D9421, ST-7D03DCCC,
  EV-9692281F). `DECISION_RELAXED_REQUIRED` / `DECISION_RELAXED_ITEMS` hold the lists; the same lists apply when a person
  approves a held record of these collections.
- **Held records.** `pub_holds` keeps, per held record (and Governance observation), the check's reason, the addresses it
  checked, its proposed corrections and its evidence. They are tasks of the Review list (queue `publication_held`,
  priority 2, one per record, grouped by database; the record leaves its observatory's own queue) and of Home "Needs you
  now". The held list in Review (admin API `/admin/api/held`) offers "Approve and publish", "Edit, then publish" (the
  corrections and the summary pre-filled), "Keep held" and "Reject"; approving runs the dataset's normal publication path
  and is recorded as that person's own review.
- **Hidden by the completeness rule after publication** (integrated copy, 24 Nov 2026): see `GET /v1/datasets/{id}/fields`;
  among others the empty fields above, and for Governance the source title (64 of 79 replaced addresses have none).
