# Dataset excellence plan (owner, 8 Dec 2026)

Owner's request: "massively" enrich every database and observatory through deep research, newest data first, then older. Improve how the data is organised and presented, and the user experience, as a researcher and top data scientist would. Goal: the world's best and most advanced AI-policy data platform. Credibility comes first (users are scholars, researchers and policymakers).

Baseline: `docs/checks/DATASET-AUDIT-2026-12-08.md` (published counts, field fill, empty views).

## Track A: make every existing record visible (preview fixes, now)
The preview answers `/v1` from snapshot files, and missing files cause the empty views. Fix:
- `/v1/numbers/*` and `/v1/series/*`, governance indicators, graph/related and record meta;
- a fresh snapshot (Enforcement +17, Algorithm Register +129, matrix +2 laws);
- the Commitments Tracker pages; `compare-proposals.csv`; the stale 401 on `/v1/intel/dataset`;
- bulk downloads that work in the preview (CSV/JSON/Excel with codebook);
- a proper Rules in Practice overview page;
- honest states where a part is empty, saying why and what comes next, instead of a bare 0.

## Track B: deep research, two kinds of work in every dataset
1. **Backfill:** fill the empty key fields of existing records from their own source, with a quote and the C1–C8 rules. Priorities by audit:
   - Law & Standards: obligations, penalties, risk class, implementation tracker.
   - Algorithm Register: dates (51% undated), impact-assessment conclusion, risks and mitigation.
   - Remedy: eligibility, procedure, time limits, costs, appeal, dates.
   - Evaluations: outcome, independence.
   - Enforcement: legal framework, opened date.
   - Rules in Practice: evidence quotes; dates of the 39 standards.
   - Incidents: place, developer.
   - Observatories: a summary for every record.
2. **Extend:** add new records, newest first, back through 2025 and then 2024. Weakest first:
   - Policy Pipeline (own trackers: bills in progress, consultations, hearings, deadlines);
   - Remedy;
   - Evaluations (AISI/CAISI evaluations, third-party audits, red-team reports, model cards);
   - Frontier & Commitments (export controls and chips, model releases with capability and benchmark data, re-checking the 142 held models);
   - Enforcement;
   - Safety & Risk (the 54 held security incidents, safety research papers);
   - AI & Society (surveys from many pollsters, labour and education studies, RCTs, official statistics);
   - Rules in Practice, Incidents, Law, Algorithm Register.
   - Work is split by region and by period, so each research helper goes deep on a narrow slice.
3. **Held records:** each held record is re-checked. It is published when it fits and is sourced; otherwise it stays held with a reason.
4. **Blocked official sites:** use proxy sources, show a note, and keep the official link (DEEP-RESEARCH-PLAN.md).
5. **Archive copy** of every source (web.archive.org); 100% independent check; 5% batch gate; research-lint before import.

## Track C: organisation, presentation and user experience (per dataset)
For each of the 12, a researcher and data-scientist design pass, then build:
- **Codebook page:** every variable with definition, allowed values, % filled and missing-value reasons. Unit of analysis and inclusion rules stated.
- **Coverage view:** map and table of jurisdictions × years with record counts, and the known gaps stated openly.
- **Faceted explorer:** filter by jurisdiction, region, year, type and status. Sort, saved links (filters in the URL), and a compare view.
- **Timeline / "over time"** charts, built from published records only.
- **Record pages:** full provenance (source, archive copy, quote, check result, version history, "verified via proxy" note), related records across datasets, and a citation (AIPolicy, dataset, version, date).
- **Downloads:** tidy CSV, JSON and Excel with codebook and version (free with an account); stable IDs; a changelog of releases.
- **Cross-dataset links** (law → enforcement → remedy → incident) and country pages that draw on all 12.
- Observatories get a briefing per quarter, written from published records and fully sourced, plus key indicators.

## Track D: AI ready but off
Every AI feature complete and tested in dry-run with the switch off, so that switching on is one step (owner, 8 Dec).

## Order
- Now: A (preview fixes) and B1 backfill, alongside research round 2 and the owner-decisions work.
- Then: B2 extend (round 3, weakest first) and C (design pass, then build per dataset).
- After each dataset: tests, republish, report counts before and after, merge to main (standing rule to 31 Dec).
