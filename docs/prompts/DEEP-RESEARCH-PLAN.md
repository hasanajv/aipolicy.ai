# Deep research round (agreed with the owner, 8 Dec 2026)

Starts after Phase 5 and the decision Q publication are finished and republished.

## Order
1. Global Algorithm Register: the 25 registers not yet re-read; then countries with no register in the list.
2. Enforcement & Litigation: the remaining EU/EEA data protection authorities, other US states (attorneys general), courts; back through 2025.
3. Law & Standards: read at source for the jurisdictions that were only searched; back through 2025.
4. Incident Map, Evaluation & Audit, Remedy Database, then the four observatories (each per its "next round" scope in MONDAY-PROGRESS.md).

## How
- 2 to 3 rounds per database, newest first, going back through 2025.
- Every record: researcher, then an independent checker; gate as before.
- Publishing under owner decision Q (8 Dec): published with "not yet reviewed by a person" when it fits; private individuals never named; allegations marked as alleged.
- Blocked sites (e.g. ftc.gov, the SB 53 / RAISE hosts): try other official routes first; where none works, ask the owner to allow the exact host in the environment.
- After each database: commit, push, republish website/app/admin, tell the owner what is new.
- Report per database: before → after counts, sources covered, what is still missing.

## Credibility rule (owner, 8 Dec 2026)
The databases and observatories are used by scholars, researchers and policymakers, so credibility comes first. From round 2 on, the independent checker re-opens the source of every record (100%, no sampling), records not clearly in scope are held, and a batch is held whole if more than 5% of records fail the check.

## Collection rules from round 3 (data-science review, 8 Dec 2026)
Research prompts from round 3 on include the rules block C1–C8 in docs/DATA-SCIENCE-REVIEW.md part (c) (stable IDs, ISO jurisdiction codes, ISO dates, missing-value reason codes, external IDs, archive copy per source, translation provenance, per-field check result), and each batch is run through `api/scripts/research-lint.mts` before import.

## Blocked official sites (owner, 8 Dec 2026)
When an official site refuses automated access, use a proxy source. Order: official mirror, then Official Journal or gazette, then official press release, then court-docket mirror, then a reliable secondary source quoting the document. Keep the official URL in the record and show the note "Official source could not be opened automatically; checked via <proxy>. Readers can verify it at <official URL>." The record's check result field says `verified_via_proxy`.

## No human review queue (owner decision 17, 8 Dec 2026)
"Held" is never a waiting state for a person. After each batch, every record not published by the checker goes to the judge panel: two independent Fable judges and a tie-break. The panel publishes or rejects; a rejected record is unpublished with its reason, never deleted. Names of private individuals are removed, never published.
