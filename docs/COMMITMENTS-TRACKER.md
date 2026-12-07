# Commitments Tracker

A dataset inside the **Frontier AI & Commitments Observatory** (Monday prompt of 7 Dec 2026, Phase 2 B, with the status
extensions of Phase 10 A built in so the schema is final). Pattern: `docs/ENFORCEMENT.md` and `docs/WHERE-TO-TURN.md`.

**Description (approved):** *Every public promise AI companies and governments made about AI safety, broken into single
promises, with the evidence of whether it was kept.*

Dataset id `commitments-tracker` · record type `ctr_promises` · public ids `CT-…` · migration 378 (reversible:
`api/migrations/down/378_commitments_tracker.down.sql`) · public API `/v1/commitments-tracker` · admin
`/admin/api/commitments-tracker` · pages `/observatories/frontier-ai-commitments/commitments/` (tracker, `record/?id=`,
`methodology/`) on the website and the app · site feature `commitmentsTracker` (OFF until the threshold, §6).

## 1. One record = one single promise

| Part | Fields |
|---|---|
| Who made it | `organisation_name`, `organisation_type` (company, government, international_group), `country` (ISO; INT for an international group) |
| Where it was made | `instrument_name`, `instrument_type` (voluntary_commitment, safety_framework, summit_declaration, other), `instrument_date`, `instrument_url` (official link), `instrument_item` (its number or heading), `instrument_key` (internal; e.g. `us_voluntary_2023`, `seoul_frontier_2024`) |
| The promise | `promise_quote` (exact words), `promise_summary` (our one line, shown marked as ours), `topic` (security_testing, information_sharing, transparency, watermarking, risk_thresholds, incident_reporting, other) |
| When | `due_date` (date or "none stated"), `due_quote`; Phase 10 A: `check_by_date`, `check_by_basis` (due_date, report_or_decision_date, none_stated), `check_by_quote`, `what_would_show_kept` |
| Status as assessed (internal) | `assessed_status`, `assessed_evidence_url`, `assessed_evidence_quote`, `assessed_evidence_type` (own_report, official_evaluation, regulator_finding, official_statement, other), `assessed_evidence_date`, `assessed_on`; `not_kept_accepted_at/by` (the owner's acceptance) |
| Status as shown (public) | `status`, `evidence_url`, `evidence_quote`, `evidence_type`, `evidence_date`, `date_assessed` — written by the database (§3), never by hand |
| Extended | `extended_to` (the later date), `extension_url`, `extension_quote` (the organisation's own announcement); the original date is `check_by_date` |
| Disputes | `disputed` (yes/no), `organisation_position`, `organisation_position_url` |
| Research (internal) | `date_retrieved`, `check_status` (passed, uncertain, failed), `check_notes`, `held_reason`, `research_notes`, `research_id` |

Sources (`obs_sources`): the instrument (always), the research file's sources, the evidence (unless masked, §3), the
extension announcement and the organisation's position. Claims (`ev_claims`): one per quoted field.

## 2. Statuses (seven)

kept · partly kept · not kept · withdrawn · not yet assessed (Phase 2 B) · not yet due · extended (Phase 10 A).

- With no evidence the status is **not yet assessed** (rule 7). Kept, partly kept, not kept, withdrawn and extended need the
  evidence's address and words (database: `ctr_evidence_needed`); the importer records a line without them as not yet
  assessed and says why in `check_notes`.
- **Not yet due**: before the check-by date, with no evidence yet (`ctr_not_yet_due_needs_check_by`).
- **Extended**: the organisation itself announced a later date; both dates and the announcement are shown
  (`ctr_extended_needs_announcement`). Extended is never "not kept".
- **Not kept** needs a primary source that shows it, never an inference, and is held for the owner (§3).
- A disputed status is marked disputed, with the organisation's own position (held if the position is missing).

## 3. "Not kept" and the status history

The status has two layers. Trigger `ctr_promise_status` writes the public layer from the assessed one: an assessed
"not kept" **without** `not_kept_accepted_at` is shown as **not yet assessed**, with no evidence and no date; the record
itself is published (decision P) and the evidence stays internal (the importer adds no public source or claim for it).
The owner decides in the review queue: **Accept "not kept"** (shown from then on, a dated public change entry) or
**Do not accept** (recorded as not yet assessed, reason kept). Any later change of the assessed status or its evidence
clears an earlier acceptance.

Every status change is a row of `ctr_status_history` (trigger `ctr_status_log`): assessed and shown status, evidence
address and words, date assessed, extension, whether "not kept" was accepted, and the time. Append-only
(`ctr_history_append_only`). Public: `GET /v1/commitments-tracker/records/:id/status-history` (published records only;
each entry as it was shown at the time — a masked entry has no evidence). Admin: `/records/:id/status-history`.

## 4. Publication, versions, snapshots

Decision P (2 Dec 2026), as Where to turn: a promise is published by the owner's decision (`approval_basis
owner_decision`, label "not yet reviewed by a person") only when its independent check passed and the batch's 10% gate is
recorded as passed (`ctr_owner_decision_needs_passed_check`, `ctr_promise_complete`). Held (`pub_holds`): uncertain or
failed check, failed or unrecorded gate, `held_reason`, a private individual named, an unknown kind of organisation or
topic, a dispute without the organisation's position. Rejected records are unpublished, never deleted.
Versions (`rec_versions`) from the first record; dated snapshots after each import that published something and in the
monthly snapshot job (`SNAPSHOT_BEFORE_LISTING`), served publicly only once the dataset is listed.

## 5. Research files and the importer

`api/data/research-2026-12/commitments/*.jsonl` (not `*-check.jsonl`), one promise per line, in the snake_case keys of §1
(`organisation_name`, `organisation_type`, `country`, `instrument_name`, `instrument_type`, `instrument_key`,
`instrument_item`, `instrument_date`, `instrument_url`, `promise_quote`, `promise_summary`, `topic`, `due_date`,
`due_quote`, `check_by_date`, `check_by_basis`, `check_by_quote`, `what_would_show_kept`, `status`, `evidence`
[{url, quote, type, date}], `date_assessed`, `extended_to`, `extension_url`, `extension_quote`, `disputed`,
`organisation_position`, `organisation_position_url`, `date_retrieved`) plus, as in the other datasets, `quotes`
{field: quote}, `sources` [{url, title, type, retrieved, quote}], `check` {status, notes, date}, `held_reason`, `notes`,
`names_private_individual`. Check verdicts may also come from `batch-N-check.jsonl`; the gate from `batch-N-check.md/.json`.

The importer also reads the shape the Phase 2 B research helpers wrote (`flatten()`): `organisation`, an `instrument`
object {name, type, date, url, issuer}, `promise_number` (→ `instrument_item`), `summary_aipolicy` (→ `promise_summary`),
evidence {document, document_date}, quotes keyed `organisation` / `promise` / `status`, and a free-text `check_by_basis`
(coded to the three bases; the text kept in the internal notes). `instrument_key` is derived from the instrument's name.
Mapping-only dry check on 7 Dec (no database write): batches 1–2, 495 lines → 473 publishable, 22 held, 0 invalid;
threshold coverage 272 of 280 (missing: Technology Innovation Institute, Seoul items I–VIII).

    npm run commitments-tracker:import -- [files…] [--dry-run]

Idempotent (key `research:commitments-tracker:<id>`). **Not run in Phase 2**: the first batch is loaded at the start of
Phase 3. Anthropic's records follow the same rules; the checker re-opens 100% of them (Phase 10 A).

## 6. Go-live threshold and switch

"All promises of the 2023 and 2024 commitments recorded and checked": for every signatory of the White House voluntary
commitments (July + September 2023, 15 companies) and of the Frontier AI Safety Commitments (Seoul 2024, 20 organisations
with those added in Feb 2025), and for each of the instrument's 8 numbered items, at least one published promise whose
check passed (280 pairs). Signatories come from the curated instrument list
(`modules/datasets/safety-commitments/instruments.ts`). `npm run commitments-tracker:live` lists the dataset
(`ds_datasets.public`) and writes `site/src/content/commitments-tracker-live.json`; the site feature
`commitmentsTracker` (onWhenData) and the observatory's part link turn on with the next build. Below the threshold both
stay off.

## 7. Admin

`#/commitments-tracker` (Frontier AI & Commitments Observatory → Commitments Tracker): review queue sorted by risk (high:
"not kept" waiting, held, check not passed, disputed; medium: a status without a date assessed, past its check-by date
and not assessed), Accept / Fix / Reject, Approve / Decline, Accept "not kept" / Do not accept, status history, "Due soon"
(check-by date within 60 days, plus overdue not yet assessed), Excel export, go-live line. Records and editor:
`#/observatory/commitments-tracker`. Demo mode: `admin/src/demo-commitments.js` (sample data, marked demo).

## 8. Relation to "Safety commitments" (osc_commitments)

The older Safety Commitments tracker (migration 311, AI Safety & Risk Observatory) records one promise per developer and
instrument with a delivery status. It is left unchanged (no record moved or deleted). Whether its records should be
carried into this tracker is a proposal for the owner (MONDAY-PROGRESS.md, "Waiting for owner").
