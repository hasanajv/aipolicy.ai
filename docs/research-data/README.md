# Research-data reference files

Internal reference files for researchers and for the research rounds (docs/DATA-SCIENCE-REVIEW.md). Not published on the
site; wording marked DRAFT awaits the owner.

| File | What it is | Made by |
|---|---|---|
| `jurisdictions.csv`, `jurisdictions.json` | Every jurisdiction code aipolicy uses (198: 196 countries, `EU`, `INT`) with ISO 3166-1 alpha-3 and numeric codes, UN M49 region and sub-region, EU membership. Join key for World Bank, OECD and V-Dem data (`iso3`). `EU` and `INT` are aipolicy codes with no ISO equivalent. | `api/scripts/research-data-crosswalk.mts` (from `api/src/countries.ts` and the `i18n-iso-countries` package); a test checks the CSV is current |
| `missing-codes.json` | The six proposed missing-value codes (DRAFT, decision B4) with definitions and examples. | `api/src/modules/research-data/missing.ts`; a test checks the copy matches |

Related tools (run from `api/`):
- `npx tsx scripts/research-lint.mts --dir data/research-<yyyy-mm>`: checks research files against collection rules C1–C8 and prints a coverage line per batch.
- `npx tsx scripts/research-release.mts --input <export.json> --dataset <id> --name "<name>" --out <dir>`: builds a versioned release package (tidy CSV, country-year panel, datapackage.json, checksums, CITATION.cff/.bib).
- Sub-national codes: `resolveJurisdiction()` in `api/src/modules/research-data/jurisdictions.ts` reads text such as "California (state)" into `US-CA` (first-level ISO 3166-2 subdivisions of 19 countries, generated from the iso-codes lists into `subdivisions-data.ts`).
