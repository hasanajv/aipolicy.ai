# Shared validation library and data quality report

Milestone M1.14 of `docs/architecture/migration-plan.md`. Brief §8, §19–21. Code `api/src/modules/quality/*`
(`validate.ts`, `fields.ts`, `report.ts`), job `api/src/jobs/quality-report.ts`, migration `054_data_quality.sql`, admin
*Sources & datasets → Data quality*.

## The library (`modules/quality/validate.ts`)

| Check | Functions |
|---|---|
| Required fields | `missingFields(row, fields, blank)` — `isBlank` (null, blank text, empty list) by default; `isFalsy` keeps the Register importer's rule (a space is a value) |
| Text | `cleanText` (control characters → space, trimmed, empty → null) |
| Dates at source precision | `partialDate` (YYYY, YYYY-MM, YYYY-MM-DD; a timestamp is cut to its day), `ISO_PARTIAL_DATE`, `DATE_SHAPE` (the looser shape the Law & Standards import uses), `precisionOf`, `isCalendarDate`, `isFutureDate` |
| Countries and jurisdictions | `isIsoCountry` (assigned ISO 3166-1 alpha-2, from the ISO table the API ships), `COUNTRY_SHAPE`, `isJurisdiction` (country, EU, INT, optionally ISO 3166-2) |
| Controlled vocabularies | `inVocab(value, list / set / map)` |
| Web addresses | `httpUrl(v)` — http(s) only, never with a user name or password; `httpUrl(v, { publicHostsOnly: true })` — the fetching rule of `core/url.ts` (also refuses local and private hosts, 2,000 characters); `urlProblem` for reports |
| Records | `checkRecord(row, spec)`, `completeness(row, spec)`, `publicationReadiness(issues, { sources, licence })` |

Field rules of the four datasets are in `fields.ts`; their vocabularies are added by the report job (the shared module
may not import a dataset module, boundary rule R4).

### Used by the existing validators, without a change of behaviour

| Validator | What it now takes from the library |
|---|---|
| Incident Map `incidents/validate.ts` (`validateCase`, and the admin's address checks) | `ISO_DATE`, `httpUrl`, text cleaning, dates |
| Register `algorithms/merge.ts` (`validateEntry`) | required fields (`missingFields` with `isFalsy`), vocabularies (`inVocab`); `ENUMS` exported for the report |
| Law & Standards snapshot import, extraction step and verification engine | the date shape `DATE_SHAPE` |

Proof: the existing suites of those modules pass unchanged (incidents, intel, algorithms, verify, snapshot, audit
tests), and `data-quality.test.ts` compares the new functions with the rules they replaced on tricky inputs.

## The report

`quality-report` (worker, daily 03:40 UTC; CLI `npm run quality:report`; "Run the report now" on the page) checks
every live record (not archived, not withdrawn) and replaces the issue list (`qa_issues`, latest run only; counts per
run in `qa_runs.stats`). Nothing in the datasets is changed.

| Check | Rule |
|---|---|
| Missing required field | the dataset's required fields (error) |
| Missing optional field | counted per field (not listed one by one) |
| Invalid value | not in the vocabulary; not a calendar date; not an ISO country / jurisdiction code; a web address that is not http(s) or carries a user name or password |
| Without sources | Law & Standards: no evidence row and no official address; institutions: no evidence and no website; Incident Map: no case source; Register: no entry address. Error when published |
| Outdated / never checked (published records) | Law & Standards and institutions: last verification decision older than 365 days, or none; Incident Map: the monthly status-review flag, or the last link check of the sources older than 183 days, or never; Register: last retrieval older than 62 days (monthly refresh) |
| Licence | each dataset's licence in `ds_datasets` (owner decision pending), each ingested Register source's licence |
| Publication readiness | records not yet published that pass all checks |

`next_review_at` fields do not exist yet (M2.1 adds them to the Incident Map); the report uses the last-check dates the
datasets record today.

## Admin

*Sources & datasets → Data quality* (area `datasets`: admin, analyst, editor; advisors have no access): per dataset,
records checked, required fields missing, invalid values, records without sources, outdated and never checked, optional
fields not filled, readiness of unpublished records; the issue list with filters (dataset, check, severity), each row
linking to the record screen. Analysts see the Incident Map, editors the Law & Standards database and the Register.
The page also offers "Recompute verification and versions" (the M1.9 and M1.11 jobs).

## Report on a copy of the preview database (18 Nov 2026)

`scratchpad/p1b-pg`, 1.0 s: 10,521 live records checked, 189 issues listed.

| Dataset | Findings |
|---|---|
| Law & Standards records (366) | **2 records without a status**; 0 invalid values; 0 without sources; 0 outdated; optional fields empty: institution link 366, original language 366, original title 273, official address 205, adoption date 57 (legal) |
| Institutions (149) | nothing invalid; website, mandate, establishment date and original name empty for all 149 |
| Incident Map (185) | **184 published cases never link-checked** (0 of 492 sources checked); 0 invalid values; optional: developer 103, place 80, system name 33, outcome 14; the 1 case in review passes the checks |
| Register (9,821) | nothing invalid, none outdated (snapshot of November 2026); optional: developer 5,564, start date 4,989, English name 2,848, description 985 |
| Licences | no licence recorded for the Law & Standards database, the Incident Map and the Register (owner decision, M8.5); every ingested Register source has its licence |
