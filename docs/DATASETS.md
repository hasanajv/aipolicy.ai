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
(aggregates only) has no licence recorded: it was not part of the decision.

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
| `procurement`, `enforcement` | 6, 8 | in development | yes since migration 110 | published `obs_records` (records, countries) |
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

## AI Procurement & Vendor Database (18 Nov 2026, migration 075)

`procurement` (dataset 6) moved from `planned` to `in_development`, still `public = false` (not listed by `/v1/datasets`;
pages unlisted until the owner approves their wording, `docs/PROCUREMENT.md` §7). Licence CC BY 4.0 for aipolicy's own
work (notices and contracts keep their publishers' terms), citation template, `record_unit = 'procurement'`,
`update_frequency = 'weekly'`, page `/procurement/`, methodology `/procurement/methodology/`, API `/v1/procurement`.
Counts are read live from published `obs_records`. Rollback: status back to `planned` → every `/v1/procurement` route 404.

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
