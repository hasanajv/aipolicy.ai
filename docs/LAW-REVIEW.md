# Law & Standards: primary-source review by editors

Milestone M2.6 of `docs/architecture/migration-plan.md`. Brief §4 (dataset 3, primary-source verification workflow),
§7 (mandatory human review, verification dimensions), §8 (never overwrite; corrections as proposals). Owner decision of
18 Nov 2026, item 1 (`DECISIONS.md`): a record may say "reviewed by an editor" only once an editor has actually reviewed
it. Migration `060_law_review.sql`; code `api/src/intel/review.ts`, `api/src/admin/law-review.ts`; admin
**Intelligence Hub → Primary-source review** (`admin/src/pages/intel/LawReview.jsx`).

## In plain words

366 Law & Standards records were published in bulk from the November 2026 research snapshot. Their public page says
"AI-assisted research, checked against its sources by automated verification; editorial review is in progress …". This
workflow lets an editor review them **one by one, over time**:

1. **Worklist**, in the brief's order: binding law in force first, then adopted but not yet in force, drafts and
   proposals, strategies and policies, then everything else (non-binding instruments, ended instruments, no status).
   Within a group, records not confirmed against a primary source come first. A progress counter shows
   *reviewed / 366* overall and per group. The same records also appear on the **Review** page (queue `law_review`).
2. **Review screen**, side by side: on the left the record's fields, its claims (from the verification engine's stored
   checks and the record's evidence, `ev_claims`) and the checklist; on the right the **official text the platform
   already retrieved and stored** (`doc_versions`), with the quotations the engine located marked. Nothing is fetched:
   a source that was never retrieved shows as such (a recheck can be queued in the Verification centre).
3. Per claim: **supported / partly supported / not supported / cannot find in the text** (a note is required for
   "partly" and "not supported"). Every decision is kept; a new one supersedes the previous one.
4. **Exact quotation**: the editor selects a passage in the stored text; the server cuts the stored text at that
   character range and refuses anything that is not exactly the selected text (a quotation cannot be typed in). It is
   kept with its location (`law_review_quotes`: retrieval, characters, section) and added as Law & Standards evidence
   (`intel_evidence`, quote found, checked by a person), which the public record page already shows. It can be withdrawn
   while the review is open.
5. **Correct a field**: creates an `intel_proposals` row (action `update`, old and new value, the quotation as evidence,
   reason "Correction from the primary-source review"; status, legal dates and bindingness are high impact) that is
   decided in **Verify** like every proposal. The record is never changed from the review screen.
6. **Legal status (review note)**: the record's status is mapped to the brief's vocabulary (in force; adopted, not in
   force; draft/proposal; repealed; superseded; expired; withdrawn; guidance; standard; strategy/policy). Where the
   native status is ambiguous (for example "adopted" with an entry-into-force date in the past, a law in force recorded
   as not binding, a strategy not yet adopted, no status), the editor must record the mapping with a reason before
   marking the record reviewed. This is an internal note: **no public wording changes** (the public status mapping is
   M2.5, a copy milestone).
7. **Checklist** (brief §4): official source found → official text retrieved and read → title, number, date and issuer
   compared → relevant provisions → exact quotations → currency (amendment, repeal, replacement, lapse) → legal status.
   Each step: done, not applicable, or problem found.
8. **Mark reviewed** — refused (with the list of what is missing) while a checklist step is unanswered, a step records a
   problem and no correction was proposed, a proposal for the record is still waiting in Verify, or an ambiguous status
   has no mapping. When accepted, in one transaction:
   * `law_reviews.state = 'reviewed'`, with the date and the editor (internal);
   * the record's `verified_by` becomes the editor and `verification = 'human'`; a record version is written
     (`intel_record_versions` with the reason "Reviewed by an editor against the primary source" and a change entry
     that names the review step, never the person; `rec_versions`, M1.11, through the existing hook);
   * the M1.9 human-review dimension becomes **individually reviewed** (basis and `detail.reviewed_on` carry the date,
     never the name), and classification confidence becomes "confirmed by a person";
   * the public API returns `published_from_snapshot: false` and `editor_reviewed_on` (date only) for **that record**,
     so the record page shows the editor wording the owner already approved ("AI-assisted, reviewed by an editor") — the
     page's existing rule, unchanged; no site file was edited.
9. **Reopen** (administrators only, with a reason): the record returns to the bulk-publication wording until it is
   reviewed again; versioned and logged.

Every action is in the activity log (`law review: …`). Roles: editors, admins, super admins (Hub area, checked on the
server); analysts and advisors have no access; reopening is for admins and super admins.

## Why a separate review table

The label must not switch for the wrong reason. Before M2.6 the page decided "bulk-published" from
`verified_by = 'Snapshot … publication'`, but approving any proposal on a record sets `verified_by` to the approver. With
`law_reviews` the bulk publication is remembered (`bulk_published_by`) and only "mark reviewed" ends it: an approved
correction alone leaves the page on the bulk-publication wording (tested). Keeping the review outside `intel_records`
also leaves the record row, its versions and its public shape unchanged.

## Tables (migration 060)

| Table / function | What it holds |
|---|---|
| `law_reviews` | one row per bulk-published record: `bulk_published_by`/`_at`, `state` (not_started, in_progress, reviewed), `checklist` (step → value, note, who, when), `brief_status` + note, started/reviewed/reopened who and when, `reviewed_version` |
| `law_review_claims` | decisions per claim origin (`origin_table/id/part`, so a decision survives a re-sync of `ev_claims`), note, optional quotation, who, when, `superseded_at` |
| `law_review_quotes` | retrieval (`doc_versions`), document, `char_start`/`char_end`, the exact text, checksum, page/section, field, the `intel_evidence` row it created, withdrawn |
| `law_review_corrections` | field, from, to, reason, quotation, the `intel_proposals` row |
| `aip_law_review_group()` | the priority group from kind, subtype, status and bindingness (never stored) |
| view `law_review_worklist` | bulk-published records still published, with their group |

The migration seeds a row for every record whose `verified_by` is a snapshot publication; the worklist adds rows for
records bulk-published later (`ensureLawReviews`).

## Backfill on a copy of the preview database (18 Nov 2026)

`scratchpad/p2a-pg` (a copy of `p1b-pg`) and the same data in a real PostgreSQL 16 server: **366** review rows, all
"not started" (0 / 366 reviewed). Groups: binding law in force 94, adopted not in force 13, drafts and proposals 46,
strategies and policies 169, other 44. Review list: 366 `law_review` tasks (reconciliation passed; second run: nothing
changed). Verification dimensions: 366 bulk-published, reconciliation passed. On the PostgreSQL copy one record was
taken through the whole workflow (quotation, checklist, mark reviewed: 40 ms): public state switched for that record
only, dimensions 365 bulk / 1 individually reviewed, reconciliation passed. (A copy: nothing was reviewed in a real
database.) Worklist 60 ms, review screen 22 ms, stored text 4 ms.

## Not done yet

* The public status wording (M2.5, derivation built §9) and the public display of the verification dimensions (M1.10,
  backend and hidden components built) need the owner's approval of the DRAFT labels.
* The 23 held proposals are decided in Verify as before; this screen covers the published bulk records.
* No batch review: each record is reviewed on its own (brief §7: legal interpretations are not batch decisions).
* Editor time (owner, migration plan **[OWNER]**).

## 9. The brief's legal status, derived (M2.5, 23 Nov 2026, migration 190)

`intel_status_briefs` holds, for every current Law & Standards record, the brief's status derived by
`suggestBriefStatus()` (the rules above, tested per native value) with the native inputs it came from; **no native
value is changed**. View `intel_legal_status_brief` gives the status in force and its basis: a person's mapping
(`person`, valid only while the record's status, dates, bindingness and type are the ones it was made for — otherwise
"mapping out of date" and the task reopens), the M2.6 review note (`review_note`), else the rule (`rule`). Ambiguous
**published** records become review tasks (queue `legal_status_brief`, class C); a person maps them in Intelligence Hub →
**Legal status** (`/admin/api/intel/legal-status`, hub:edit, note required, activity log). Job `legal-status-brief`
(daily 04:32, also "Derive now"), idempotent, with a reconciliation (one row per current record).
Public: `/v1/intel/records/:id` returns `legal_status_brief: {code, basis, awaiting_review}` only when the configuration
centre's `publication.legal_status_brief_public` is on (off: the labels are a DRAFT,
`site/src/content/drafts/public-fields.json`); an ambiguous record waiting for a person is returned without a code.
