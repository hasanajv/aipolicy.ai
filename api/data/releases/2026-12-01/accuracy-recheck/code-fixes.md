# Code fixes found by the accuracy recheck (1 Dec 2026)

Read-only findings for the engineer. Nothing was changed in the repository. Paths are relative to
`design_handoff_aipolicy_site/`. Line numbers are those of the files as read on 1 Dec 2026.

## 1. Law & Standards dashboard: "Data as of" shows the request time (list item 3)

**Cause.** The dashboard prints the time the API answered, not the date of the data.

- `api/src/routes/intel.ts`, route `GET /stats` (starts line 293): the answer has `generated_at: new Date().toISOString()`
  (line 312) and no `data_as_of`. The data date is only inside `monitoring.last_record_update` (line 322).
- `site/src/components/hub/HubDashboard.jsx` line 143: `fill(D.asOf, { date: day(d.generated_at) })` where `D.asOf` is
  "Data as of {date}" (`site/src/content/hub/ui.json` line 1054) and `d` is the `/stats` answer (line 133, 137).
- The same wrong date goes into the suggested citation, line 294:
  `fill(D.citation, { date: d ? day(d.generated_at) : '', ...citationParts(d?.generated_at, day) })`, so the citation
  says "data as of <today>" and takes its year from today.

**Fix.**

1. `api/src/routes/intel.ts`, in `GET /stats`: add the dataset's data date, computed by the function every other
   Law & Standards answer already uses (`intelFacts()`, line 691, used at lines 697–705 and 713–720). `intelFacts` is
   declared after the route; move its declaration above line 293 or call `liveFacts(db, { id: 'law-and-standards',
   status: 'in_development' }, …)` directly. Add to the JSON at line 312:
   `data_as_of: (await intelFacts()).data_as_of,` and keep `generated_at` (it is the truthful name for the request time).
   Do the same in `GET /dashboard` (line 361) so both answers carry the field.
2. `site/src/components/hub/HubDashboard.jsx` line 143: `{d?.data_as_of && <span>{fill(D.asOf, { date: day(d.data_as_of) })}</span>}`.
3. Same file, line 294: `fill(D.citation, { date: d?.data_as_of ? day(d.data_as_of) : '', ...citationParts(d?.data_as_of, day) })`
   (this is what `RegisterDashboard.jsx` line 311 already does for the Algorithm Register).
4. Test: in `api/test/intel.test.ts` (the `/v1/intel/stats` cases at lines 392 and 428) assert that `data_as_of` equals the
   latest `updated_at` of the published records (or the latest public workbook's date) and is not the request time.

**Expected value on the integrated data.** `liveFacts` for `law-and-standards` (`api/src/modules/publishing/datasets.ts`
lines 39–46) gives the date of the latest public monthly workbook, else `max(updated_at)` of the published records.
The copy has no public monthly workbook, so the value is `2026-11-25T18:48:48Z`: **25 November 2026**, the date the
recheck list names. Measured: 285 published records, `max(updated_at) = 2026-11-25 18:48:48 UTC`.

Not affected: `site/src/components/hub/Coverage.jsx` line 69 also prints `generated_at`, but that value is the time the
daily coverage run finished (`api/src/modules/coverage/public.ts` line 31) and its label says "Figures as of … Counted
… once a day", which is true.

## 2. Update-frequency metadata (list item 2)

**Measured.** On the integrated data the problem is already closed: `ds_datasets.update_frequency` is `monthly` for
`enforcement`, `impact-assessments` and `evaluations`, migration `345_monthly_update_frequency.sql` is recorded as
applied, and `aip_target_status.public_frequency` (what `GET /v1/datasets` serves, `publishing/datasets.ts` line 157)
is `monthly` for all three.

**Cause of the old value.** The seed statements of `api/migrations/067_enforcement.sql` line 60,
`105_impact_assessments.sql` line 163 and `120_evaluations.sql` line 207 set `update_frequency = 'weekly'`.

**What is still open.**

1. `governance-implementation` still reads `irregular` in both `ds_datasets` and `aip_target_status` on the integrated
   copy: migration `365_methodology_audit_catalogue.sql` (lines 29–30) corrects it but is not applied there (the copy
   stops at 364). Apply 365 and re-run the target-status refresh before publication, or the page ("updated monthly")
   and `/v1/datasets` ("irregular") disagree (METHODOLOGY-CODE-GAPS D1).
2. A fresh database built from the migrations passes through `weekly` (067/105/120) before 345 corrects it. That is
   harmless, but the comment text of the three collectors still says "default weekly"
   (`api/src/modules/datasets/enforcement/collect.ts` line 78, `impact-assessments/collect.ts` line 109,
   `evaluations/collect.ts` line 118): reword to "the frequency set for the source (monthly by default)".
3. `procurement` reads `weekly`; it is retired and not public, so nothing is served. No action.

## 3. Doubled quotation marks in template summaries (list item 4)

**Cause.** `api/src/modules/observatory/template-summary.ts` line 35: `const q = (s) => \`“${String(s).trim()}”\`;`
wraps a name in curly quotation marks without looking at the name. `enf_actions.ai_system_name` of EN-147DFD07 is
`"Party affinity" (Parteiaffinität) scores`, so the sentence reads `about “"Party affinity" (Parteiaffinität) scores”`.

**Fix.** Make inner marks single before wrapping:

```ts
const q = (s: unknown) => `“${String(s).trim().replace(/["“”„«»]([^"“”„«»]*)["“”„«»]/g, '‘$1’')}”`;
```

Add a test with the name above; expected `“‘Party affinity’ (Parteiaffinität) scores”`. The data correction for the one
record is in `corrections.json` (item 4). A query over all published scaffold records found no other summary or title
with the pattern.

## 4. Knowledge Engine record layer: last-verified date and source address (list item 6)

The view is `ke_records`, last defined in `api/migrations/290_observatory_records.sql` (line 254; first version in
`286_ke_records.sql`). Fix it in a new migration that re-creates the view (and `ke_nodes` if it depends on it).

### 4a. 183 Incident Map records without a last-verified date: real absence, with a truthful fallback

- Mapping (290 line 307): `greatest(c.last_checked_at, c.last_reviewed_at)`.
- `im_cases.last_reviewed_at` is empty for all 183 published cases (no person has marked a case reviewed).
- `im_cases.last_checked_at` is derived in `api/src/incidents/review.ts` line 24 from `max(im_sources.last_checked)`,
  and `im_sources.last_checked` is empty for all 494 sources of published cases: it is written only by the monthly link
  check (`api/src/incidents/monthly.ts` line 248), which has never run on this data (`aip_target_status` of
  `incident-map`: status "not_started"; `next_review_at` is empty on all 183 cases too, so `refreshReviewSchedule` has
  not run either).
- What exists: `im_sources.retrieved_at` for every source of every published case (latest per case: 17 Nov 2026 for
  146 cases, 18 Nov for 28, 26 Nov for 9).

Two ways, not exclusive:

1. Run the incident-map step of the monthly cycle once before publication (it checks links, sets `last_checked` and
   calls `refreshReviewSchedule`). This fills the field by the platform's own rule.
2. In the view, fall back to the retrieval date and say so:
   `greatest(c.last_checked_at, c.last_reviewed_at, (SELECT max(x.retrieved_at) FROM im_sources x WHERE x.case_id = c.id))`.
   The public label must then read "sources last read", not "verified by a person" (DECISIONS 1 Dec 2026, truthful
   verification wording). Per-case values: `ke-fill-candidates.json › incident_cases_without_last_verified`.

### 4b. Law & Standards: 211 public records without last-verified: mapping

- Mapping: records `r.last_verified_at` (290 line 271); institutions `i.last_verified_at` (line 289).
- `last_verified_at` is filled only where the outcome is `verified_primary` / `verified_multiple` (183 records, 34
  institutions). The other 102 records and 109 institutions have `verification_at` (the time the verification run
  reached its outcome, e.g. `secondary_only`, `unable_to_verify`) and no `last_verified_at`.
- Fix: `coalesce(r.last_verified_at, r.verification_at)` and `coalesce(i.last_verified_at, i.verification_at)`. The
  outcome is already served beside it (`verification_status`), so a date next to "secondary_only" reads truthfully as
  "last checked", not as "verified". Rename the public label accordingly ("Last checked").

### 4c. Law & Standards: 240 public records without a source address: mostly real absence

- Mapping: records `r.official_url` (290 line 262); institutions `i.website` (line 287). `official_url` is empty for 106
  published records, `website` for 134 published institutions.
- Every one of the 240 has evidence rows with addresses in `intel_evidence`. By the best evidence row:

| | without address | official evidence (grade A/B) | secondary evidence only (C/D/E) | evidence without a grade |
|---|---|---|---|---|
| Records | 106 | 11 | 87 | 8 |
| Institutions | 134 | 13 | 4 | 117 |

- Fix in the view: `source_url = coalesce(r.official_url, <best evidence address>)` with
  `source_type = 'evidence grade ' || <that row's grade>` so that a secondary address is never shown as official:

```sql
LEFT JOIN LATERAL (SELECT e.url, e.grade FROM intel_evidence e
  WHERE e.record_id = r.id AND e.url IS NOT NULL
  ORDER BY e.grade NULLS LAST, e.quote_found DESC NULLS LAST, e.id LIMIT 1) be ON true
```

  (the same with `e.institution_id = i.id` for institutions). Only the 24 rows with official evidence are a mapping gap;
  for the other 216 the absence of an official address is real (the records are labelled `secondary_only` /
  `unable_to_verify`), and the 125 rows whose evidence has no grade need a person or a grading pass before any address
  is shown. Lists: `ke-fill-candidates.json`.
- Do not copy the evidence address into `intel_records.official_url` or `intel_institutions.website` by program: those
  fields mean "the official text" and "the institution's own site".

## 5. Dates: basis and precision cannot be stored yet (blocks part of `corrections.json`)

`docs/architecture/RECORD-CONTRACT-STATUS.md` rule 2: `enf_actions.decided_on / opened_on`, `ia_assessments.assessed_on
/ published_on`, `evo_evaluations.published_on`, `std_adoptions.effective_on` have no `_basis` and no `_precision`
column. 25 of the date corrections have the basis `official_announcement`, `publication_metadata` or `file_name` (the date of the
authority's announcement, of the portal's record, or of the upload folder) because the source gives no other date.
They are truthful only if the basis is shown.

- Add, in one migration, `<field>_basis aip_date_basis` (type exists since migration 362) and a generated
  `<field>_precision` for the six fields above, and add both to the field definitions
  (`api/src/modules/datasets/{enforcement,impact-assessments,evaluations,standards-implementation}/definition.ts`).
- Show the basis beside the date on the record page and in the CSV ("announced 23 February 2024", "published on the
  portal 12 March 2026"), and put it in the dataset codebook.
- Until then: apply the `high` corrections (basis `stated_in_document`); hold the `medium` ones, or apply them with the
  basis written in the source's "supports" text. Never pad a partial date: EN-6E9278B1 is "2018", EN-D6CDD721 is
  "2024-08", two Federal Reserve assessments are "2024-11", and EV-F6B1E2D8 stays "2018-07".

## 6. Impact Assessments: a document's own date cannot be recorded without "completed"

`api/src/modules/datasets/impact-assessments/definition.ts` line 160 (checklist item `planned_not_completed`) refuses
`assessed_on` unless `completion_status = 'completed'`. 10 published records link an assessment document that carries
its own approval, signature or cover date while their completion reads "not stated". The corrections give the
companion fields for the seven signed or approved documents. For the three with a cover date only, decide the rule
once: either a published final assessment document counts as "completed (as stated by a source)", or add a field
"document date" that does not imply completion. Line 190 (`date_key = assessed_on ?? published_on`) then needs no change.

## 7. Evaluations: "2018-07" is in the wrong field

`evo_evaluations.published_on = '2018-07'` on EV-F6B1E2D8, but the source gives July 2018 as the time of the evaluation.
`definition.ts` lines 255–256 (`date_key = tested_to ?? tested_from ?? published_on`) give the same main date either
way; the fix is the data correction (move the value to `tested_to`, empty `published_on`).

## 8. Standards Implementation and Accountability: the vocabulary cannot say what the sources say

Not bugs; two codebook gaps that keep 30 + 11 records on a "not yet recorded / not stated" code although the source was
read:

- `standards-implementation/definition.ts` lines 63–74: there is no code for "the source names the standard and states
  no adoption, use or certification". `not_determined` is defined as "a person has not yet recorded what the source
  states" (line 73), which is no longer true for the 30 records in `verified-not-stated.json`. Proposal: add
  `named_only` ("Named by the source; no claim stated"). The main date of this tracker (line 129, 227–228) is "the date
  the source gives for the reference, adoption or use": 39 of 40 sources give none, so the page should say "date not
  stated by the source" and offer the register entry's date under its own label, not leave an empty sort column.
- `accountability/definition.ts` line 75: `SECTOR_SCOPE` has `all_sectors`, `specific_sectors`, `not_stated`. Laws of
  general application (GDPR, AI Act: 11 records) state their scope by activity and never say "all sectors". Proposal:
  add `not_sector_specific` ("Applies across sectors; the text sets no sector limit").

## 9. Source addresses that fail for an automated reader (affects the link check, not the content)

- `https://publications.europa.eu/resource/celex/<number>` (11 Accountability records) answers HTTP 400 to a request
  without an `Accept` header and serves the text with `Accept: application/xhtml+xml, text/html` and
  `Accept-Language: en`. If the platform's link check sends no `Accept` header it will mark these sources dead.
  `https://eur-lex.europa.eu/eli/...` answers HTTP 202 (a script challenge) to a program. Send browser-like `Accept`
  headers in the link check, and treat 202 from eur-lex as "not checkable", not as "ok".
- BAILII (`www.bailii.org`) returns a short page without the judgment to a program (2 Enforcement records): cite the
  National Archives "Find Case Law" copy beside it (done in the correction for EN-730D02DF).
- `https://ec.europa.eu/commission/presscorner/detail/...` is drawn by script; the same release is readable at
  `https://ec.europa.eu/commission/presscorner/api/documents?reference=IP/26/203&language=en`.
- Two published Impact Assessment records point at Federal Trade Commission files that return HTTP 404
  (IA-8E62E386, IA-E390BDD7) while the record says "document published": see `needs-person.json`.
- One Accountability record (AM-EDD3810E) cites a Ministry of Law page that returns HTTP 404.
