# Record versions and publication states

Milestone M1.11 of `docs/architecture/migration-plan.md`. Brief §8 (change management), §19–21 (record version and
publication status); `docs/architecture/data-architecture.md` §7, §8.1. Migration `049_record_versions.sql`; code
`api/src/modules/publishing/versions.ts`; job `versions-sync`; admin panel "Record history".

## In plain words

Every change to a record of the four public datasets (Law & Standards records and institutions, Incident Map cases,
Algorithm Register entries) is now kept as a **version**: the whole record as it was stored, which fields changed (from
→ to), who changed it, why, when, and whether the record was public at that version. Each record got a version 1 (the
state when versioning began); the datasets' own history tables (`intel_record_versions`, `im_history`, `algo_changes`)
are unchanged and still hold the earlier history.

All datasets also share **one vocabulary for "can the public see it"**: draft, in review, published, unpublished,
withdrawn, archived. It is a mapping; every dataset keeps its own states exactly as before.

## Tables

| Table | What it holds |
|---|---|
| `rec_versions` | record type and id, version number (1, 2, 3 … without gaps), `snapshot` (the row as JSON, without volatile columns; NULL when the record was deleted), `changes` (`{field: {from, to}}` against the previous version), content hash, `pub_state` and `native_state` at that version, `changed_by`, `reason`, `origin` (the write function, `backfill` or `sweep`), time |
| `pub_events` | every change of publication state between two versions (from, to, who, why, when); feeds dataset change logs later |
| `aip_pub_state(type, jsonb)` | the mapping function (below) |
| view `pub_states` | the current shared state of every record next to its own state label |

Left out of snapshots (observations or derived values, not edits): search vectors, `updated_at`; Law & Standards
`version` (the dataset's own counter) and `last_verified_at` (set by every routine re-crawl); Incident Map
`public_updated_at`, `dead_primary_source`, `status_review_due` (set by the monthly checks) and `import_pending` (an
import's proposed changes until an editor decides); Register `last_seen`, `retrieved_at`, `content_hash`, `body_norm`,
`start_year`, `start_sort` and `possible_duplicate_of` (recomputed over the whole register at each refresh). A case's
sources and timeline are part of its snapshot (content fields only).

## Publication states (mapping only)

| Shared state | Law & Standards records and institutions (`state`) | Incident Map cases (`state`) | Register entries |
|---|---|---|---|
| draft | discovered, retrieved, processing, classified | candidate | — |
| in_review | awaiting_verification, verified | in_review (also when held) | — |
| published | published | published | listed (not hidden, not withdrawn) |
| unpublished | — | unpublished | hidden (`hidden_at`, reversible) |
| withdrawn | deleted after it had been published | — | — |
| archived | archived (incl. merged), rejected, deleted without ever being published | rejected | withdrawn by its source (`withdrawn_at`; still readable by id as a historical entry) |

The test `record-versions.test.ts` checks every native value and that each dataset's public route serves exactly the
records mapped to `published`.

## How changes are captured: hooks in the existing write paths

`recordVersion(db, type, ids, {by, reason, origin})` reads the record as stored, compares it with its latest version and
writes the next version only when it differs; calling it twice writes nothing. It is called **after** the existing
functions have written, in the same transaction where there is one (a rolled-back change leaves no version). The
functions themselves are not rewritten:

| Dataset | Hooked in |
|---|---|
| Law & Standards records | `intel/records.ts` `writeVersion` (every versioned change: edits, approvals, restores, merges, state changes) and the end of `applyProposal`; `intel/verify.ts` (a verification decision) |
| Institutions | `applyProposal`, `findOrCreateInstitution`, admin add/edit (`admin/intel.ts`), verification decisions |
| Incident Map | `incidents/store.ts` `addHistory` (every case change writes a history line after the change: edits, status changes, publish, unpublish, reject, reopen, import, flags, corrections), admin delete |
| Register | `algorithms/refresh.ts` (monthly refresh: new, changed, withdrawn, restored, arriving hidden), `algorithms/import.ts`, admin hide / unhide / note |

**Safety net.** The job `versions-sync` (daily 03:20 UTC; CLI `npm run versions:sync`) writes version 1 of records
that have none (the backfill and new records written by a path without a hook) and records any other difference
between a record and its latest version as a version by **"unattributed (detected by versions-sync)"**, origin
`sweep`. Reconciliation (any failure rolls the run back): every record has a current version; the latest version equals
the stored record; the latest publication state equals the mapped state of the record; version numbers have no gaps.

## Admin

"Record history" panel on the Law & Standards record page, the institution dialog, the Incident Map case page and the
Register entry dialog: versions newest first, each with its changes (from → to), who, why and the publication state
(`admin/src/pages/core/RecordInfo.jsx`; API `GET …/record-info/:type/:id` and `…/versions/:n` for one snapshot). The Law
& Standards page keeps its own "Versions" section with restore and compare, unchanged.

## Backfill on a copy of the preview database (18 Nov 2026)

`scratchpad/p1b-pg`: version 1 for 10,521 records in 6.4 s (366 law records, 149 institutions, 185 cases, 9,821 Register
entries); publication states: published 10,520, in review 1 (one Incident Map case); 0 publication events; a second run
writes nothing; every reconciliation check passed.

## Public correction history (M7.5, 23 Nov 2026)

A published correction entry (`corr_entries`, `docs/CORRECTIONS.md`) may point to the version of the record in which the
change was made (`version_source = rec_versions`, checked to exist); News articles point to `news_story_versions`, Governance
indicators to `gov_indicator_versions`. Versions themselves stay internal; the public history shows the entry's own text.

## Not done yet

* New code should call the shared `publishing` helper; switching each dataset's own history table to read from
  `rec_versions` (and a public change log fed by `pub_events`) is later work.
* Field-level change suggestions from source changes (M2.7, M4.8) will write review tasks that reference versions.

## Monthly series and status history (Phase 4, 7 Dec 2026)
`ts_points` (migration 380) holds the monthly series: kind (a) "When it happened" (by the date the source states; recounted
monthly, so a rejected record drops out; never a month that has not come yet) and kind (b) "What our record shows each month"
(counted at each snapshot, never backfilled; a trigger refuses changing a past month). `ts_notes` records published records
later unpublished, so the chart can note the correction. `rip_status_history` keeps every status change of Rules in Practice
items (standards adoptions, confirmed governance observations); Commitments use `ctr_status_history`. Public:
`GET /v1/series/:key`, `/v1/series/:key.csv`, `/v1/series/status-history/:dataset/:id`.
