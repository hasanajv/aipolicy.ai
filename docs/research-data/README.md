# Research-data reference files

Internal reference files for researchers and for the research rounds (docs/DATA-SCIENCE-REVIEW.md). Not published on the
site; wording marked DRAFT awaits the owner.

## Licence, downloads and citation (owner decisions 2 and 4 of 8 Dec 2026)

- **Licence.** AIPolicy's own work in every database (selection, structure, codebooks, summaries, classifications) is
  published under the Creative Commons Attribution 4.0 International licence (CC BY 4.0,
  https://creativecommons.org/licenses/by/4.0/). This covers every database, including Where to turn, the Commitments
  Tracker and the Public AI Procurement Database. Quoted words of laws, authorities, notices and other sources keep their
  own terms; every row carries both licences (`licence` and `source_licence`).
- **Downloads.** CSV, Excel, JSON and the ZIP for R are free for anyone signed in with a free reader account
  (`api/src/account/downloads.ts`; a visitor who is not signed in gets `401 sign_in_required`). Reading in the browser and
  the read API need no account. There is no Zenodo deposit and no DOI for now; release packages built with
  `research-release.mts` are not published.
- **Citation.** The author is the platform, never a person: "AIPolicy (<year>). <dataset name>, version <version>, data
  as of <date>. <URL> (accessed <date>)." The template of each database is in `ds_datasets.citation` (migration 386);
  `CITATION.cff` and `CITATION.bib` in a release package name "AIPolicy" as author.
- **Chart embeds.** CC BY 4.0, credit line "Source: AIPolicy (aipolicy.ai), <database>, data as of <date>, CC BY 4.0"
  (`api/src/modules/embeds/index.ts`, `EMBED_LICENCE`).
- **Agreement between readings.** Where it is computed, it is published on the method notes: the AI Law Provision
  Matrix publishes the share of answers on which two separate runs agreed (917 of 930, 98.6 %, checks of 1 Dec 2026).
  The research databases record the independent checker's corrections in prose (`batch-N-check.md`); per-field agreement
  is counted from January 2027 (collection rule C8) and published with the method notes once computed.

| File | What it is | Made by |
|---|---|---|
| `jurisdictions.csv`, `jurisdictions.json` | Every jurisdiction code aipolicy uses (198: 196 countries, `EU`, `INT`) with ISO 3166-1 alpha-3 and numeric codes, UN M49 region and sub-region, EU membership. Join key for World Bank, OECD and V-Dem data (`iso3`). `EU` and `INT` are aipolicy codes with no ISO equivalent. | `api/scripts/research-data-crosswalk.mts` (from `api/src/countries.ts` and the `i18n-iso-countries` package); a test checks the CSV is current |
| `missing-codes.json` | The six proposed missing-value codes (DRAFT, decision B4) with definitions and examples. | `api/src/modules/research-data/missing.ts`; a test checks the copy matches |

Related tools (run from `api/`):
- `npx tsx scripts/research-lint.mts --dir data/research-<yyyy-mm>`: checks research files against collection rules C1–C8 and prints a coverage line per batch.
- `npx tsx scripts/research-release.mts --input <export.json> --dataset <id> --name "<name>" --out <dir>`: builds a versioned release package (tidy CSV, country-year panel, datapackage.json, checksums, CITATION.cff/.bib).
- Sub-national codes: `resolveJurisdiction()` in `api/src/modules/research-data/jurisdictions.ts` reads text such as "California (state)" into `US-CA` (first-level ISO 3166-2 subdivisions of 19 countries, generated from the iso-codes lists into `subdivisions-data.ts`).

## Backfill: filling empty fields with field-level provenance (Track B1, 8 Dec 2026)

A backfill file (`api/data/research-<yyyy-mm>/<dataset>/backfill-*.jsonl`) has one line per field of one existing record:
`id`, `record_id`, `field`, `value` (or `missing_reason`, a code of `missing-codes.json`), a short verbatim `quote`, `source_url`,
`archive_url` (or `archive_note` saying archive.org has no snapshot), `retrieved`, and the independent check's `check_result`
(`pending`, `pass`, `fail`, `verified_via_proxy`; a proxy line also gives `official_url` and `proxy_name`).

- `api/scripts/research-lint.mts` lints these lines in backfill mode (rules C1, C3–C6, C8).
- `api/scripts/backfill-import.mts --db <url> --file <backfill.jsonl> [--dry]` imports only when the check file
  `<file>-check.md` states the gate PASSED and the lint finds no error, and only `pass` / `verified_via_proxy` values. It fills
  EMPTY fields only (a filled field is never overwritten: listed as a conflict), never bends a dataset rule to fit a value
  (listed as blocked), writes through the dataset's own write path so the record gets a new version whose reason names the line,
  source, quotation, archived copy and check, and stores the evidence per field in `rec_field_provenance` (migration 388) with the
  version it created. Every value carries the label "not yet reviewed by a person". Idempotent.
- The record answers (`/v1/algorithms/systems/:id`, every observatory's `/records/:id`) list `field_provenance`; the record pages
  show it as "Values added from the source", with the proxy note where the official site could not be opened automatically.
- Supported so far: Algorithm Register entries (`start_date`, `end_date`, `source_updated`, `first_published`) and Impact
  Assessments (`risks_text`, `mitigation_text`, `conclusion_stated`, `assessed_on`, `published_on`, `document_url`). Other datasets
  are added as targets in the importer.
