# Data-science review: making aipolicy's data easy to use for researchers

8 December 2026 · requested by the owner ("act as a top data scientist and see how best to collect and organise this data
so it is easier and convenient for researchers to use those data"). Benchmark: ICPSR, GESIS, V-Dem, OECD.AI, the
Comparative Constitutions Project. Readers: scholars, researchers, policymakers. Credibility first.

Scope read: dataset definitions (`api/src/modules/datasets/*`), migrations, public routes (`/v1/datasets`, dictionaries,
snapshots, exports, `/v1/numbers`), codebooks (`docs/codebooks/`, release 1.0.0), the importer
(`api/src/jobs/research-import.ts`, read only), all 22 record files of the December research round
(`api/data/research-2026-12/*`, 1,884 lines, 2,560 source citations) and the preview export. No data, importer, migration
or existing test was changed; no public copy was changed; nothing was published.

## Verdict in one paragraph

The **method** is already archive-grade: record states with a database-enforced publication rule, quotations for every
non-trivial field, written search rules per dataset, an independent checker with a 10 % gate, record versions,
checksummed snapshots, a corrections page, a CC BY 4.0 decision and codebook release 1.0.0 with 29 machine-readable
dictionaries. What a researcher cannot yet do is the last mile: **download a versioned, citable, self-describing file
without an account, join it to other country data, tell why a value is missing, and re-open a source whose page has
changed.** Those are the gaps below, in order of value.

## Audit per topic (summary)

| Topic | State today | Grade |
|---|---|---|
| Record identifiers | Stable platform ids (`EN-3F2A9C1B`, `IM-…`), never reused. **But about 285 research lines in 9 of 22 batch files have no `id`** (count of 8 Dec 2026; the round is still adding lines) (enforcement, law & standards, rules in practice, algorithm register, incidents, remedy, evaluation & audit), so the imported record's `origin_ref` cannot point back to the research line and its check verdict. | B |
| Jurisdiction codes | ISO 3166-1 alpha-2 + `EU`/`INT`, validated (`quality/validate.ts`). No alpha-3/numeric for joins (World Bank, OECD, V-Dem use alpha-3). Sub-national level is free text ("California (state)", "Oregon (state court)"). Phase 2 research files write names ("United Kingdom", "Netherlands", "US (federal)"). | B− |
| Organisation / company ids | Entity register exists (migration 046), but no external ids (LEI, Wikidata, national company numbers) except Companies House numbers in procurement research. | C |
| Law / instrument ids | No CELEX/ELI/ECLI column; `official_ref` (law text versions) and `case_reference` (enforcement) are free text. Roadmap C4 not started. | C |
| Model ids | AI Models identify a model by name + version label only; no Hugging Face / developer model id. | C |
| Dates | ISO 8601 partial dates almost everywhere (good). Precision is not stored (GAPS.md); 148 date values hold text that is not a date (129 commitment `date_assessed` values read "not yet assessed", a status inside a date field; 19 carry notes such as "2027-01-08 (end of feedback period)"); 473 commitment due dates hold the text "none stated". | B |
| Controlled vocabularies | Strong: codes + labels, codes never reused; 12 undefined codes listed in GAPS.md. Language fields are free text (GAPS #3). | A− |
| Missing-data codes | **Not distinguished.** At least nine spellings ("not stated", "none stated", "not stated on this page", "not found in this run", "not checked in this batch", "unknown", "not applicable", "", null). The importer empties four of them and stores the others as text depending on the path; every reason ends as the same empty cell. The Bias Registry instrument is the one dataset with proper codes (`api/docs/RESEARCH-DATA.md`). | D |
| Provenance | URL, retrieval day and quotation on 100 % of research source citations (excellent). **0 of 2,560 have an archived copy**; the platform has no column for one. Retrieval day survives import only as `last_checked`. Quotes cannot be re-proved from the database alone (no document hash, GAPS.md). | C+ |
| Translation flags | Rule exists ("translation: aipolicy"), `title_machine_translated` on Law & Standards; source `language` often missing and not ISO 639-1 everywhere. | B− |
| Versioning | Record versions (`rec_versions`), public `/changes` feeds per legacy dataset, corrections page, checksummed snapshot manifests. Missing: one public change log (roadmap C5) and a release-level change list (added / changed / corrected / withdrawn). | B+ |
| Coverage metadata | Coverage matrix (admin + reduced public view), written SEARCH-RULES per Phase 3 dataset, BLOCKED.md of unreachable hosts. Phase 2 datasets (commitments, where to turn) and Phase 10 have no search-rules file in their research folder; "complete back to" is only an import argument. | B |
| Review status labels | Clear: draft / in review / published / unpublished / archived; "not yet reviewed by a person" label under decision P; approval basis stored. | A |
| Export formats | CSV, Excel (with Read me + Codebook sheets), JSON, an R package; wide only, lists joined by "; ". No long/tidy tables, no country-year panel, no Parquet. **All behind a reader account.** | B− |
| Codebook | Release 1.0.0, Markdown + Frictionless-style JSON, made from code; GAPS.md honest. Missing for the Phase 2 datasets (Where to turn, Commitments Tracker, Public Procurement). | A− |
| Citation | Citation template filled live with version and data date. No DOI, no CITATION.cff/BibTeX, author is the organisation only. | B− |
| Licence | CC BY 4.0 for aipolicy's own work, source terms kept per source and shown as a second licence column. Not yet stated for the Phase 2 datasets; many procurement sources say "licence or terms: not stated". | B+ |
| API usability | OpenAPI 3.1, dictionary.json per dataset, filters, page/pageSize ≤ 100. No `updated_since` filter for incremental harvesting; bulk only through the gated exports. | B |
| Reproducibility | Inclusion rules in code and codebooks; search rules per dataset with time blocks; replayable data-release manifests. Not yet public as a "how this release was made" file. | B+ |
| Inter-coder reliability | Strong process (independent checker, 100 % of high-stakes records, 20 % sample, gate at 10 %, Matrix agreement ≥ 95 %). Results are prose in `batch-N-check.md`; no field-level agreement or kappa a researcher can cite. | B− |

## Findings ranked by value to researchers

Effort: S = under half a day, M = 1–2 days, L = a week or more (agent time).

| # | Finding | Fix | Effort | Who |
|---|---|---|---|---|
| 1 | **No archived copy of any source.** Official pages move or vanish (BLOCKED.md already lists 30+ hosts); a cited fact that cannot be re-opened is not reproducible. | Every source gets `archive_url` + `archived_on` (Wayback Machine "Save Page Now", or archive.today), from the next research round (rule C6). Platform: add the two columns to `obs_sources`, `im_sources`, `algo_sources` evidence and carry them through the importer; a monthly job archives every newly cited address. | S (rule) · M (platform) | C now; A-later |
| 2 | **Why a value is missing is lost.** Researchers must distinguish "the source does not say" from "we did not look" from "does not apply"; mixing them biases every count of "not stated". | Six codes (built: `missing.ts`, `docs/research-data/missing-codes.json`): not_stated, not_found, not_checked, not_applicable, withheld, not_recorded. Research files keep "not stated" in the field (importer-compatible) and give the code in a `missing` object (rule C4). Platform later: a `missing` jsonb per record and a `<field>_missing` column in exports. | S (rule) · M (platform) | C now; B4 labels; A-later |
| 3 | **No open, versioned, citable bulk download.** Exports need a reader account; snapshots hold ids and times, not the data; no DOI. This is the single biggest barrier to scholarly use and citation. | Release package per dataset per month (built: `research-release.mts`): tidy CSV tables, country-year panel, Frictionless `datapackage.json`, SHA-256 manifest, CITATION.cff/.bib, README. Deposit each release on Zenodo (concept DOI per dataset + version DOI). Public download page behind a feature switch, off until approved. | done (builder) · M (page + job) | B1, B2, B3 |
| 4 | **Joins with other country data are hard.** No ISO alpha-3; sub-national free text; names instead of codes in Phase 2 research files. | Crosswalk built (`docs/research-data/jurisdictions.csv/.json`: alpha-2, alpha-3, numeric, UN M49 region, EU membership); resolver reads "California (state)" → `US-CA` (445 first-level subdivisions of 19 countries from the iso-codes lists). Releases add `country_iso3`. Rule C2: `country` always a code, `subdivision` ISO 3166-2. | done · S (importer mapping later) | A done; C |
| 5 | **About 285 research lines without an id.** The link from a published record back to its research line, quotes and check verdict breaks. | Rule C1: every line `<prefix>-<yyyy>-<mm>-b<batch>-<nnn>`; the importer already stores `id` as `origin_ref`. Lint flags missing ids before import. | S | C |
| 6 | **Dates carry notes and missing text inside the value; precision is implicit.** | Rule C3: a date field holds only YYYY, YYYY-MM or YYYY-MM-DD (or "not stated"); the note goes in `<field>_basis`. Releases add `<date>_precision` columns (built). Platform: `aip_date_basis` columns (GAPS.md, INFRA-REVIEW D2). | S | C; A done |
| 7 | **No panel table.** Political scientists work in country-year. | `country_year.csv` in every release (built), with the explicit rule that an absent country-year means "no record held", never zero events. Later: a balanced panel with a coverage flag from the coverage matrix ("complete back to"). | done · M | A |
| 8 | **Inter-coder evidence cannot be cited.** The checker's work is excellent but sits in prose. | Rule C8: the checker writes per field `agree / corrected / unconfirmed`; a release then reports per-field agreement (and Cohen's kappa for coded fields) in its README. Publish the Matrix agreement figures the same way. | S (rule) · S (computation) | C; B7 wording |
| 9 | **Stable external ids for organisations, laws and models are missing.** Without them, records cannot be linked to company, legislative or model databases. | Rule C5: record an external id where the source shows one (LEI, national company number, Wikidata QID; CELEX/ELI, ECLI, bill number; Hugging Face repo id). Platform: `external_ids` on entities (046 already anticipates it), CELEX/ELI fields on Law & Standards (roadmap C4). | S (rule) · M (platform) | C; A-later |
| 10 | **Coverage statements are scattered.** A researcher needs "what was searched, from when, what is known missing" per release. | Lint prints a coverage manifest per batch (built): lines, ids, countries, date range, sources retrieved/archived, search-rules file, check gate, blocked hosts. Release README should carry the dataset's "complete back to" date and search rules version. Write SEARCH-RULES.md for Commitments, Where to turn and Phase 10. | done · S | A; C |
| 11 | **Codebooks missing for the Phase 2 datasets.** | Extend the codebook generator (`api/scripts/codebooks/`) to Where to turn, Commitments Tracker, Public Procurement; release 1.1.0 with the new missing codes and the crosswalk. | M | A-later |
| 12 | **Incremental harvesting is not possible.** | `updated_since=<ISO timestamp>` on every `/records` route and on exports; `pageSize` up to 1,000 for API keys. | S | A-later |
| 13 | **Language and translation flags are uneven.** | Rule C7: `language` ISO 639-1 on every source; a translated quote has `translation: { by: "aipolicy" \| "official" \| "machine", text }` and keeps the original. Closes GAPS.md #3. | S | C |
| 14 | **Release-level change list missing.** | Release builder diff: added / changed / corrected / withdrawn ids between two releases (from the manifests); one public change log (roadmap C5). | S | A-later |
| 15 | **Parquet / long formats for large tables.** | Not needed at today's sizes (largest table < 1 MB); add Parquet when the Algorithm Register or Procurement releases pass ~50 MB (needs a dependency such as DuckDB; engineering decision). | S | later |

## (a) Done now, without owner approval (internal tooling, nothing public)

| Item | Files |
|---|---|
| Missing-value codes and classifier of today's spellings | `api/src/modules/research-data/missing.ts`, `docs/research-data/missing-codes.json` |
| Jurisdiction crosswalk (198 jurisdictions: alpha-2, alpha-3, numeric, M49 region, EU membership) and sub-national resolver | `api/src/modules/research-data/jurisdictions.ts`, `subdivisions-data.ts` (generated), `docs/research-data/jurisdictions.csv/.json`, generator `api/scripts/research-data-crosswalk.mts` |
| Research-file lint (rules C1–C8) with a coverage manifest per batch | `api/src/modules/research-data/lint.ts`, `api/scripts/research-lint.mts` |
| Release-package builder (tidy CSV, long lists, child tables, country-year panel, datapackage.json, manifest with SHA-256, CITATION.cff/.bib, DRAFT README) | `api/src/modules/research-data/release.ts`, `csv.ts`, `api/scripts/research-release.mts` |
| Tests (15) | `api/test/research-data.test.ts` |

How to run (from `api/`):

```
npx tsx scripts/research-lint.mts --dir data/research-2026-12 [--json report.json --issues]
npx tsx scripts/research-release.mts --input export.json --dataset enforcement --name "AI Enforcement & Litigation Tracker" --out <dir>
npx tsx scripts/research-data-crosswalk.mts [--subdivisions /usr/share/iso-codes/json/iso_3166-2.json]
```

Results on 8 Dec 2026: the lint read 22 batch files, 1,884 lines: 610 errors (mostly missing ids and country names
instead of codes) and 6,112 warnings (mostly sources without an archived copy and non-standard missing values). A trial
release from the preview export produced complete packages for Enforcement (81 records, 137 source rows, 50 country-years)
and Impact Assessments (192 records); they stayed in the session scratchpad and were not published.

**Engineering follow-ups that need no owner decision** (A-later; not done today because other jobs are importing into the
same tables and the importer and migrations were out of bounds): columns `archive_url`, `archived_on` on source tables and
a `missing` jsonb on records (new migration), importer mapping of `missing`, `archive_url`, `subdivision`, `language`;
a monthly archiving job; `updated_since`; codebooks for the Phase 2 datasets; a release step in the monthly update that
writes packages to storage (not public); field-level agreement from check files; release diff.

## (b) Needs the owner's decision

| # | Decision | Recommendation |
|---|---|---|
| B1 | Open bulk downloads (CSV/JSON release packages) **without an account** for CC BY datasets. | Yes. Researchers and journals expect anonymous access; the account gate is the main reason a scholar would choose another source. Keep the account for the API key tier. |
| B2 | A **Zenodo account in aipolicy's name** (free) to mint DOIs: one concept DOI per dataset, one version DOI per release. | Yes; monthly releases, DOI deposited quarterly at first to keep upkeep low. |
| B3 | Public wording: the release README, the "How to cite" box and a download page (list below). | Approve as a wording pack. |
| B4 | Adopt the six missing-value codes and their labels (public in codebooks and exports). | Yes. |
| B5 | Citation authorship: organisation only ("aipolicy") or organisation plus named editors/coders. | Add named contributors per release (credit improves trust and is how scholars cite data). |
| B6 | Licence of the Phase 2 datasets (Where to turn, Commitments, Public Procurement) and of the release packages. | CC BY 4.0 for aipolicy's own work, as decided on 18 Nov 2026 for the other datasets; source terms kept per source. |
| B7 | Publishing inter-coder agreement figures per release. | Yes, with plain wording ("share of fields an independent checker confirmed"). |
| B8 | Release cadence and name (`aipolicy-data YYYY.MM`). | Monthly after the approved monthly update, as in roadmap C2. |

**Decided 8 Dec 2026 (owner decisions 2 and 4, docs/prompts/OWNER-DECISIONS-2026-12-08.md):**
- B1: not taken. Downloads (CSV/JSON/Excel/R) are free for anyone signed in with a free reader account ("keep it simple for
  now, free download for those signed up"); `DOWNLOADS_OPEN=1` serves them openly only where sign-in cannot operate.
- B2: not now (no Zenodo, no DOI).
- B5: organisation only. Every citation names "AIPolicy" as author (dataset name, version and date, URL); no people
  (migration 386; CITATION.cff/.bib in release packages).
- B6: CC BY 4.0 for AIPolicy's own work in every database, Where to turn, Commitments Tracker and Public Procurement
  included; source terms kept per source. Chart embeds: CC BY 4.0 with the credit line "Source: AIPolicy (aipolicy.ai)".
- B7: yes where computed: the AI Law Provision Matrix method notes publish the agreement rate between its two runs
  (917 of 930, 98.6 %). Per-field agreement for the research databases follows from rule C8 (January 2027).
- B3, B4, B8: not part of these decisions; the download page and release packages stay unpublished.

**Proposed public wording (DRAFT, not used anywhere yet):**
1. Download page heading: "Download the data" · sub-line: "Every release is versioned, checksummed and free to reuse under CC BY 4.0."
2. How-to-cite box: "Please cite the release you used: {citation}. The version number and the date of the data tell readers exactly which data you analysed."
3. Missing-value labels: "Not stated by the source", "Not found", "Not checked in this round", "Not applicable", "Withheld", "Not recorded".
4. Panel note: "A country-year without a row means no record is held, not that nothing happened."
5. Release README text as generated by `release.ts` (marked DRAFT in the file).

## (c) Collection rules for the research rounds (from the next round on)

Copy this block into each research prompt (e.g. `docs/prompts/MONTHLY-RESEARCH.md`, section 0). Every rule is additive to
today's importer (unknown keys are ignored, "not stated" is still emptied), so no importer change is needed to start.
Check a batch before import with `npx tsx scripts/research-lint.mts --dir data/research-<yyyy-mm>`.

```
DATA RULES FOR RESEARCH FILES (from Jan 2027; lint: api/scripts/research-lint.mts)
C1 ID: every line has "id" = <prefix>-<yyyy>-<mm>-b<batch>-<nnn> (e.g. enf-2027-01-b1-007), unique, never reused.
C2 PLACE: "country" = ISO 3166-1 alpha-2, or EU / INT. Never a name. Below national level add
   "subdivision" = ISO 3166-2 (US-CA, DE-BY) and keep any finer place (city, court) in "jurisdiction" as text.
C3 DATES: a date field holds only YYYY, YYYY-MM or YYYY-MM-DD at the precision the source gives (or "not stated").
   Never a note in the value: how the date was found goes in "<field>_basis" ("stated in the decision",
   "counted by aipolicy from …"). Never a date computed silently.
C4 MISSING: write "not stated" in the field (nothing else: not "none stated", not "unknown", not ""), and say why in
   "missing": {"<field>": "not_stated" | "not_found" | "not_checked" | "not_applicable" | "withheld"}.
   "none" / 0 only when the source STATES there is none (e.g. "no fine imposed"), with its quote.
C5 IDS OF THINGS: where the source shows one, record it: company number / LEI / Wikidata QID ("org_ids"),
   CELEX / ELI / ECLI / bill or case number ("instrument_ids"), model repo id ("model_id"). Never look one up by guess.
C6 SOURCES: each source has url, retrieved (YYYY-MM-DD), quote (exact, original language), language (ISO 639-1),
   and archive_url + archived_on: save the page in the Wayback Machine (web.archive.org/save/<url>) or archive.today
   when you read it; if saving fails write archive_url "not saved" and the reason in notes.
C7 TRANSLATION: a non-English quote stays in the original; add "translation": {"by": "aipolicy" | "official" |
   "machine", "text": "..."}. Titles you translate are marked the same way.
C8 CHECK: the independent checker writes check.status and, per checked field, check.fields:
   {"<field>": "agree" | "corrected" | "unconfirmed"}, so agreement can be counted per field.
   Each dataset folder keeps SEARCH-RULES.md (sources, keywords, time blocks read) and the run says
   "complete back to <date>" or names what is not yet searched.
```

## Files changed

New only (no existing file edited): `docs/DATA-SCIENCE-REVIEW.md`; `docs/research-data/README.md`,
`jurisdictions.csv`, `jurisdictions.json`, `missing-codes.json`; `api/src/modules/research-data/` (`index.ts`, `missing.ts`,
`csv.ts`, `jurisdictions.ts`, `subdivisions-data.ts`, `lint.ts`, `release.ts`); `api/scripts/research-lint.mts`,
`research-release.mts`, `research-data-crosswalk.mts`; `api/test/research-data.test.ts`.
