# Verification dimensions per record

Milestone M1.9 of `docs/architecture/migration-plan.md`. Brief §7; data model in `docs/architecture/data-architecture.md`
§6. Migration `048_verification_dimensions.sql`; code `api/src/modules/evidence/verification.ts`; job
`verification-sync`; admin panel "Verification" on each record screen. The public display is M1.10 (wording needs the
owner's approval); **nothing on the website changes with M1.9.**

## In plain words

Until now each dataset said "how far is this checked" in its own words: the Law & Standards database has a
verification outcome (verified against the primary source, secondary only, access blocked …), the Incident Map has an
evidence grade and a publisher, the Register records where each coded value came from. Those labels stay exactly as
they are. M1.9 adds, for every **published** record, eight separate answers that read the same in every dataset:

| Dimension | The question |
|---|---|
| Source accessibility | Could the platform reach the record's sources? |
| Source authority | How authoritative is the best source (tier 1 official primary … tier 4 other)? |
| Retrieval | Was a source retrieved and its text read? |
| Claim-to-source support | Does the source support what the record says? |
| Completeness | Are the required fields filled? Which optional ones are empty? |
| Classification confidence | How was the record classified (stated by the source, keyword rule, AI-suggested, confirmed by a person)? |
| Human review | Did a person review this record individually, or was it published in bulk? |
| Current-status verification | When was the current status last confirmed, and is it possibly outdated? |

They are **never combined into one score.** Each value is derived by a fixed rule from what the dataset already
records and from the claims of M1.8; the rule is stored with the value (`basis`) and the native label it came from is
kept verbatim (`native`). When no rule can give a value, the value is "not recorded", never a guess.

Records published from the November 2026 research snapshot show **human review = "Bulk-published, not individually
reviewed"** (all 366 Law & Standards records and 149 institutions in the preview data; the 184 Incident Map cases
published by the preview import likewise).

## The rules

`ev_verification` holds one current row per published record and dimension (`current = true`); a changed value
supersedes the old row, which is kept (`current = false`, `superseded_at`). Values outside each dimension's vocabulary
are refused by a database constraint.

### Law & Standards records and institutions (`intel_records`, `intel_institutions`)

| Dimension | Rule |
|---|---|
| Source accessibility | outcome `access_blocked` → blocked, `broken_link` → broken; otherwise the best result among the record's checks in `ev_claims` (retrieved > blocked > broken > error); no check → not attempted |
| Source authority | best tier among the **retrieved** sources of the verification engine; otherwise the best evidence grade recorded with the record (A→1, B→2, C/D→3, E→4), with a basis saying the source was not retrieved by the platform; otherwise not recorded |
| Retrieval | from the checks: retrieved and read > retrieved, no readable text > not retrieved |
| Claim support | `verification_outcome`: verified_primary, verified_multiple, secondary_only → supported; partially_verified, outdated → partly supported; contradicted → contradicted; unable_to_verify → not stated; access_blocked, broken_link, not_applicable, none → not assessed. **A bill is never shown as more than partly supported** (the verification engine's rule, kept and checked by the reconciliation) |
| Completeness | required: title, kind, subtype, status, summary (institutions: name, type); optional fields listed |
| Classification confidence | individually reviewed → confirmed by a person; `analysis_origin` ai/mixed or `origin` pipeline (institutions: snapshot publication) → AI-suggested; otherwise not recorded |
| Human review | records (M2.6): reviewed by an editor in the primary-source review (`law_reviews.state = 'reviewed'`) → individually reviewed, with the date in `detail.reviewed_on` (never the name); a bulk-published record not yet reviewed (`law_reviews` row, or `verified_by` a snapshot publication or import) → bulk-published, not individually reviewed — also after an approved correction named a person; otherwise `verification = 'human'` and a named person → individually reviewed; automatic rules or nothing → not reviewed |
| Current status | outcome `outdated` → possibly outdated; verified_primary / verified_multiple → confirmed current on the date of the check; any other outcome → checked, status not confirmed; no decision → not checked |

The secondary-only case shows the point of separate dimensions: claim support "supported", source authority "tier 3 ·
reputable secondary".

### Incident Map cases (`im_cases`)

`legal_status`, `status_group` and `evidence_grade` are the case's procedural labels and stay its public labels; they
are kept in `native` and are not converted into support values.

| Dimension | Rule |
|---|---|
| Source accessibility | the platform's own link check of the case sources (`im_sources.last_checked`/`ok`); not yet run → not attempted |
| Source authority | best source type: court ruling, regulator decision, official report, legislative record → tier 1; peer-reviewed study, press, NGO report → tier 3; the operator's own statement → tier 4 |
| Retrieval | as recorded by the research snapshot builder: retrieved, not assessed |
| Claim support | not assessed (no claim-to-source assessment is recorded on case sources) |
| Completeness | the specification's required fields (as `validateCase`), optional fields listed |
| Classification confidence | published by a named editor → confirmed by a person; published by the import → not recorded (the collector and its confidence kept in `native`) |
| Human review | `published_by` an import → bulk-published; a person → individually reviewed |
| Current status | `status_review_due` → possibly outdated; otherwise "as stated by the sources on `status_as_of`" (`stated_as_of:<date>`, not re-confirmed) |

### Algorithm Register entries (`algo_systems`, not hidden, not withdrawn)

Accessibility and retrieval from the entry's claim (the source dataset was retrieved and the entry read from it);
authority = the registry tier of the Register source; claim support not assessed (the entry reproduces the source's own
record); completeness from the import's required fields; classification confidence = the **weakest** provenance among
the four coded fields (`*_basis`: source field → stated by the source, rule → keyword rule; none coded → not coded);
human review not reviewed; current status "as stated by the source at the last retrieval".

## The job, reconciliation and rollback

`verification-sync` (worker, daily 03:10 UTC after `evidence-sync`; CLI `npm run verification:sync`; admin *Data
quality → Recompute verification and versions*) runs in one transaction. Checks, any failure rolls back: current rows =
published records × 8 per record type; every published record has all eight; every snapshot-published law record is
shown as bulk-published; no bulk publication or import is shown as an individual review; no bill is shown as
supported; no current row for a record that is not published. Since M2.6 also: records reviewed by an editor = records shown as individually reviewed; a bulk-published record is never individually reviewed before that review. `refreshRecordVerification` recomputes one record at once after "mark reviewed" or a reopen. A second run changes nothing. Rollback: delete the rows
(nothing reads them outside the admin panel).

## Admin

The "Verification" panel on the Law & Standards record page, the institution edit dialog, the Incident Map case page
and the Register entry dialog (`admin/src/pages/core/RecordInfo.jsx`; API `GET /admin/api/intel/record-info/:type/:id`
for the Hub area, `/admin/api/incidents/record-info/im_cases/:id` for the Registry area). Every value is written out
(never colour alone), with its basis.

## Backfill on a copy of the preview database (18 Nov 2026)

On `scratchpad/p1b-pg` (a copy of `scratchpad/ent-pg`): 84,160 current rows in 6.6 s (366 law records, 149
institutions, 184 published cases, 9,821 Register entries × 8); a second run: 0 created, 0 superseded, 84,160
unchanged; every reconciliation check passed.

| | Law & Standards records (366) | Institutions (149) | Incident Map cases (184) | Register entries (9,821) |
|---|---|---|---|---|
| Source accessibility | retrieved 304, blocked 40, error 14, broken 8 | retrieved 147, blocked 2 | not attempted 184 | retrieved 9,821 |
| Source authority | tier 1: 153, tier 2: 24, tier 3: 95, tier 4: 86, not recorded 8 | 47 / 15 / 67 / 18, not recorded 2 | tier 1: 106, tier 3: 77, tier 4: 1 | 7,318 / 275 / 1,760 / 468 |
| Retrieval | read 297, not retrieved 69 | read 147, not retrieved 2 | retrieved, not assessed 184 | read 9,821 |
| Claim support | supported 130 (of which 101 secondary only), partly 80, not stated 108, not assessed 48 | 85 / 7 / 55 / 2 | not assessed 184 | not assessed 9,821 |
| Completeness | missing optional 364, **missing required 2** (status empty) | missing optional 149 | complete 43, missing optional 141 | complete 1,544, missing optional 8,277 |
| Classification | AI-suggested 366 | AI-suggested 149 | not recorded 184 | keyword rule 8,050, stated by source 1,226, not coded 545 |
| Human review | **bulk-published, not individually reviewed 366** | bulk 149 | bulk 184 | not reviewed 9,821 |
| Current status | confirmed current 54, not confirmed 312 | confirmed 34, not confirmed 115 | as stated on its date 184 | as stated on its date 9,821 |

## Not done yet

* Public display of the dimensions (M1.10): **on since 24 Nov 2026** (owner approval pack A5.1; labels approved, switch on by migration 200; Changelog v1.14.4).
* The sealed `registry_verification` table for the Bias Registry's internal report coding (report-level, confidential;
  not one of the four public datasets) is not built.
* `next_review_at` / `last_checked_at` per Incident Map case come with M2.1; the link check has not run yet, so all
  cases are "not attempted".
* Claims-level dimensions for News (grounding) are not derived.

## Public display (M1.10, 23 Nov 2026): built, hidden

`modules/evidence/verification.ts publicVerification()` returns a published record's dimensions as **codes only**
(`{dimension, value}`; never the basis, detail, native labels, method or assessor) in `/v1/intel/records/:id` and
`/v1/incidents/cases/:id` (`verification_dimensions`) — only when the configuration centre's
`publication.public_verification_dimensions` is on (off by default). The site components
(`site/src/components/drafts/DraftFields.jsx`, placed on the Law & Standards record page and the Incident Map case
page) render nothing until the DRAFT labels in `site/src/content/drafts/public-fields.json` are approved
(`approved: true`). Showing them needs the owner's approval of the labels and a Changelog entry (CLAUDE.md rule 7).
