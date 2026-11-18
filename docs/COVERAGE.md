# Coverage matrix and population report (M4.11)

Milestone M4.11 of `docs/architecture/migration-plan.md`; brief §19 ("coverage matrix per jurisdiction") and §27
("per dataset report … population dashboard"). Migration `086_coverage.sql`; code `api/src/modules/coverage/*`
(`compute.ts`, `report.ts`), job `api/src/jobs/coverage.ts`, admin API `api/src/admin/coverage.ts`, admin page
*Sources & datasets → Coverage* (`admin/src/pages/core/Coverage.jsx`).

## In plain words (for the owner)

One page that answers, per country (and per sub-national unit the data contains) and per dataset: how many sources we
have identified, registered and actually collected, in which languages; how many records we hold, how many passed the
checks, how many are verified (each verification dimension separately), published, waiting for review, rejected, or
possible duplicates not yet resolved; when we last collected; and what we know is missing. The same figures summed per
dataset make the **population report** the brief asks for, which you can download as CSV or Excel.

Every number is counted from the platform's own tables by a nightly job. Nothing is estimated or typed in, except the
free-text "limitations" notes a person writes. Zero means zero. Where a dataset has no such stage the figure is
"not applicable" (for example, the Algorithm Register has no candidate stage). A country without a record reads
**"no records collected yet"** — never "no activity": absence of records is not evidence that nothing happened.

The page is for administrators only (super admins and admins). A reduced public view exists since 18 Nov 2026 (see "Public view" below); before that, a public view would
be a [COPY] milestone for the owner to approve.

## What is counted

Rows: every row of `countries` (197 countries, EU, INT), the sub-national units present in the data (Register entries'
`subnational_unit`, ISO 3166-2 codes on observatory records and registered sources), and one row "No jurisdiction
recorded (or a code outside the countries list)" when records have no recognised country. Columns: every
`ds_datasets` row except News and Weekly — the Incident Map, the Bias Registry (aggregate only), Law & Standards, the
Algorithm Register and all seven observatories, planned ones included.

| Figure | Counted from |
|---|---|
| Sources registered / official / not collected / paid | `src_sources` rows whose `datasets` contain the dataset, by `country` (sub-national: ISO 3166-2 `jurisdiction`); `official`; `access` not `public`/`free_registration`; `access = not_collected_paid` |
| Sources suggested | pending `src_suggestions` proposing the dataset and country (M4.10) |
| Sources identified | registered + suggested |
| Sources collected | registered sources with at least one successful collection attempt in `src_attempts` (`kind = collection`, `ok`) |
| Sources with a success recorded | `src_sources.last_success_at` (mirrored from the dataset's own collector); shown separately so the report never hides real collections that pre-date `src_attempts` |
| Languages | union of the registered sources' languages |
| Candidates | Incident Map: `im_candidates` new + cases in state `candidate`; Law & Standards: pending proposals for new records + records in a pre-extraction state; observatories: `obs_records` candidates. Register and Bias Registry: not applicable |
| Records collected | everything taken in, any state (records + open and decided candidates; promoted Incident Map candidates are not counted twice) |
| Extracted | structured records (Incident Map cases, Law & Standards records past extraction, Register entries not withdrawn, observatory records past candidate, Bias Registry reports with a coding row) |
| Passing validation | extracted records without an error in the latest data-quality run (`qa_issues`, M1.14); not applicable for the Bias Registry; shown as empty until a quality run exists |
| Verified, per dimension | current `ev_verification` rows at the verified value of each dimension: source accessibility `retrieved`, source authority `tier1_official_primary`, retrieval `retrieved_and_read`, claim support `supported`, completeness `complete`, classification `stated_by_source` or `human_confirmed`, human review `individually_reviewed`, current status `confirmed_current_at:*`. Never one combined score |
| Published | the dataset's own public state (Register: not hidden, not withdrawn) |
| Awaiting review | Incident Map cases candidate / in review + new intake candidates; Law & Standards proposals pending or needing research + records awaiting verification + bulk-published records not yet reviewed by an editor (M2.6); observatories candidate / in review; Bias Registry reports received, screening, triage, in review or verifying |
| Rejected | Incident Map rejected cases and dismissed candidates; Law & Standards rejected records and proposals; Register entries hidden by an admin; observatories rejected; Bias Registry rejected |
| Unresolved duplicates | Since M4.9 (`docs/DEDUPLICATION.md`): records in at least one open or deferred pair of the deduplication engine (`dd_candidates`; a record in two pairs counts once) — Law & Standards, Incident Map cases, Register entries and every observatory. Also: Incident Map intake candidates flagged as possible duplicates (M2.3); Register entries carrying the Register's own `possible_duplicate_of` flag (not hidden or withdrawn) until a person decided that pair. Bias Registry: not applicable |
| Last collection | latest of: successful attempt, the source's recorded success, the dataset's own retrieval dates (Register `retrieved_at`, Incident Map candidates `fetched_at`, Hub documents `fetched_at`) |
| Primary-source coverage | an official tier-1 source of the dataset with a recorded success for the jurisdiction, **or** at least one record whose source authority is "official primary" |
| Countries covered | country rows with at least one record collected |

**Bias Registry.** Counts only: status, country and whether a report was coded; nothing else of a report is read. A
country cell below the platform's small-count rule (`REGISTRY_CELL_MIN`, default 10) has its counts withheld
(`suppressed`); the dataset total is exact. Reports are never published individually, so "published" is not
applicable.

## Job, API and page

- Worker job **`coverage`** — daily 04:50 UTC, after the data-quality report (no network, no AI); CLI
  `npm run coverage:compute`; "Compute now" on the page. Each run: `cov_runs` row; `cov_jurisdictions` and `cov_cells`
  replaced (latest matrix); `cov_dataset_days` keeps the per-dataset report of each day (history).
- Admin API (`/admin/api/coverage`, capability `coverage:view` / `coverage:edit`, administrators only): `GET /` matrix with
  filters (`kind`, `region`, `q`, `dataset`, `show=with_records|no_records|no_primary`), `GET /cell?j=&dataset=`
  drill-down (every figure, the registered sources, pending suggestions, sub-national units, limitations),
  `GET /report`, `GET /export.csv?part=report|matrix`, `GET /export.xlsx` (About, Report, Matrix sheets; formula-safe
  cells), `PUT /limitations`, `POST /run`. Every download is in the activity log.
- **Limitations** (`cov_limitations`): free text per jurisdiction × dataset (`*` = every dataset of a jurisdiction, or the
  dataset as a whole: its "known gaps" note). Shown in the drill-down, the report and both exports.
- **Known gaps** of each dataset are computed: countries with no records yet, countries without primary-source coverage,
  no source registered, registered sources never collected, sources not collected (paid and others), sources without a
  country, records without a jurisdiction, no quality run yet, the Bias Registry rule.

## Results on a copy of the preview database (18 Nov 2026)

`scratchpad/p4d-pg` (a copy of `scratchpad/p2b-pg`; migrations up to 091 applied, including other engineers' 075, 080,
090, 091 present in the repository; `sources-sync` and the data-quality report run first). Coverage run about 1.1–1.5 s on PGlite,
2,662 cells, 671 jurisdiction rows (197 countries, EU, INT, 471 sub-national units from the Register, one "no
jurisdiction" row). A second run gives the same matrix.

| Dataset | Sources registered (official) | Collected (attempts / collector success) | Records collected | Published | Awaiting review | Countries with records | Countries with primary-source coverage |
|---|---:|---:|---:|---:|---:|---:|---:|
| Incident Map | 19 (18) | 0 / 0 | 185 (1 with the code HK, outside the countries list) | 184 | 1 | 34 | 23 |
| Bias Registry (aggregate) | 0 | — | 0 | n/a | 0 | 0 | 0 |
| Law & Standards | 114 (99) | 0 / 0 | 389 (366 records + 23 proposals) | 366 | 389 (23 proposals + 366 records awaiting editor review) | 119 | 50 |
| Algorithm Register | 77 (73) | 0 / 76 | 9,821 | 9,821 | n/a | 48 (+471 sub-national units) | 17 |
| Enforcement & Litigation | 12 (10) | 0 / 0 | 0 | 0 | 0 | 0 | 0 |
| Procurement | 29 (27; 6 not collected, 1 paid) | 0 / 0 | 0 | 0 | 0 | 0 | 0 |
| Standards Implementation | 3 (3, all paid: not collected) | 0 / 0 | 0 | 0 | 0 | 0 | 0 |
| Impact Assessments, Evaluations, Accountability, Governance Implementation | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Across datasets: 129 of the 199 rows (countries, EU, INT) have at least one record in at least one dataset; 57 have
primary-source coverage in at least one dataset; 69 countries have no record in any dataset yet (25 in Africa, 17 in the
Americas, 11 in Oceania, 10 in Asia, 6 in Europe); 147 countries have no registered source with that country in any
dataset. Only 22 countries have records in three datasets or more (all in Europe, North America, Oceania, Brazil and
Chile). Four planned observatories have no source registered at all. The discovery steps that run without a network
(legacy suggestion lists, addresses in stored official documents) found nothing to suggest on this copy (its Hub
suggestion list and crawler documents are empty); the network probe would look at 157 registered official sites without
a feed on its first live runs (40 per run).

The copy has no row in `src_attempts` yet (the per-source queue jobs of M4.3–M4.6 have never run against the network
here), so "sources collected" is 0 everywhere; the Register's 76 sources show their collector's recorded success. The
figures above are re-computed on the live server by the nightly job.

## Not done yet

- ~~No public coverage page.~~ Done 18 Nov 2026 (owner decision, night, item 9): see "Public view" below.
- Legal instruments, registers, regulators, enforcement and research sources are not split out per jurisdiction as
  separate counts (brief §19 lists them); they are available through the drill-down's source list by category. A
  per-category column set is a small follow-up.
- ~~"Unresolved duplicates" for Law & Standards and the observatories waits for their own duplicate queues (M4.9).~~ Done 18 Nov 2026 (M4.9, below).
- Country profiles that reuse these figures (M5.3).

## Unresolved duplicates from the deduplication engine (M4.9, 18 Nov 2026)

The figure now comes from the one deduplication engine (`docs/DEDUPLICATION.md`, migration 095) for every dataset with
records, and is applicable to Law & Standards and the observatories as well. The daily `dedup` job (04:40 UTC) runs before
the coverage job (04:50 UTC), so the matrix shows the pairs of the same night.

On a copy of the preview database (`scratchpad/p4e-pg`, engine run, then review-sync and coverage): Algorithm Register 28
records in 14 open pairs (CA 10, US 6 — 3 of them in Connecticut, Maryland and Vermont — EU 4, NL 4, FR 2, GB 2); Law &
Standards 0; Incident Map 0; observatories 0 (no records on the copy); Bias Registry not applicable. Before M4.9 the
Register showed 2 (the two entries its own rule flags); those two pairs are among the 14.

## Public view (owner decision 18 Nov 2026, night, item 9)

Page `/intelligence-hub/coverage/` ("Coverage by jurisdiction"; `site/src/pages/intelligence-hub/coverage.astro`,
`site/src/components/hub/Coverage.jsx`, wording `site/src/content/hub/coverage.json`), linked once from the Hub entrance
(under the update schedule). API `GET /v1/coverage` (`api/src/modules/coverage/public.ts`, `api/src/routes/coverage.ts`).

* Rows: the jurisdictions in scope (the `countries` list: countries, EU, INT). No sub-national rows, no "no
  jurisdiction" row. Columns: public databases and observatories (`ds_datasets.public`, not planned) and the Bias
  Registry; never News or the Weekly.
* Per cell only: published records (`cov_cells.published`) and primary-source coverage. Dataset totals: published
  records from the run's per-dataset report (they include records without a single jurisdiction, e.g. law
  instruments without a country), jurisdictions with published records, jurisdictions with primary-source coverage.
* Never: sources (registered, collected, suggested, paid), candidates, extracted, valid, awaiting review, rejected,
  duplicates, verification dimensions, last collection, limitations text.
* Bias Registry: counted live under the Registry's public rule (`routes/registry.ts`): only reports with consent to an
  aggregated summary, not rejected, merged or coded "not credible"; nothing at all below `REGISTRY_PUBLIC_MIN`
  (`withheld: below_publication_threshold`); any country count below `REGISTRY_CELL_MIN`, zero included, withheld
  (`fewer_than_cell_min`). `cov_cells` of the Registry (all reports) are never used here.
* Empty cell: "No records published yet" — never "no activity". The page carries the note that coverage is in
  development and that a gap is a gap in our collection, not an absence of activity; "jurisdictions in scope", never
  "countries tracked" (CLAUDE.md rule 2).
* Before the first coverage run: `computed: false` and the page says so. Tests: `api/test/coverage.test.ts`
  ("public coverage view").

