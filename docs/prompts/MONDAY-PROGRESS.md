# Monday prompt — progress

Started 7 Dec 2026, 08:50 Zurich time.

## Model note (owner, 7 Dec 2026)
Until 18:00 Zurich time only Opus 5.5 is available. Decision (owner, 7 Dec): **every step the prompt gives to Fable 5.2 waits until 18:00**; it is not done by Opus. Before 18:00 only the normal-model work runs: code, pages, admin screens, migrations, publishing (Phase 1; the build parts of Phases 2 and 4; build parts of later phases only if their Fable steps are not needed first). Fable steps that come up before 18:00 are listed under "Waiting for Fable (after 18:00)" and done first when the session continues at 18:05.

## Before you start
- [x] Safety net: GitHub refused the tag push (proxy), so the backup is branch `backup/pre-monday-2026-12-07` (commit 3634e6c). Local tag `pre-monday-2026-12-07` also exists in the git mirror.
- [x] Network check (7 Dec, 08:50). Not blocked by this environment's network. Two sites refuse automated requests at their own end:
  - www.congress.gov: Cloudflare bot challenge (HTTP 403). Use api.congress.gov (needs a free api.data.gov key; ask the owner via the secure credential form) or govinfo.gov bill status.
  - www.ftc.gov: returns 404 to automated requests (Akamai). Use FTC press-release RSS or a different path; log any record that cannot be confirmed.
  - All others answered: EUR-Lex, CURIA, TED, EDPB, CNIL, Garante, AEPD, Dutch DPA, ICO, Contracts Finder, Find a Tender, gov.uk (ATRS), SAM.gov, USAspending API, CourtListener API, ai.gov, Algoritmeregister, anthropic.com, openai.com, deepmind.google, darioamodei.com, EP Legislative Observatory.
- [x] Progress file written.

## Overnight rule (owner, 7 Dec 2026, 16:10)
"No pause in execution": from 18:05 run every remaining phase to the end without stopping to ask. Items that need the owner's OK (copy changes, ASK items, licence, outward-facing or hard-to-undo steps, merges, go-live, AI switch) are built behind a switch or as a proposal, keep the current live wording, and are listed under "Waiting for owner" below; then carry on. Commit/push and republish the previews after every phase. Finish with a plain-language morning report.

## Waiting for owner
- Phase 2 A (Where to turn): the new public texts (pages hidden until go-live; docs/WORDING-PACK-MONDAY.md "Phase 2 A") and, at go-live, the typed Hub sentence "each of its eight databases" → "nine"; switching the database on needs the threshold (20 jurisdictions × 2 checked routes), then `npm run where-to-turn:live` and a rebuild.
- Phase 2 B (Commitments Tracker): the new public texts (pages hidden until go-live; docs/WORDING-PACK-MONDAY.md "Phase 2 B", incl. the Anthropic "same rules" sentence for your check); going live needs all 280 promise pairs of the 2023/2024 commitments recorded and checked, then `npm run commitments-tracker:live` and a rebuild; proposal: carry the older Safety Commitments records (osc_commitments) into the tracker, or keep both (docs/COMMITMENTS-TRACKER.md §8).
- Phase 2 C (Public AI Procurement Database): the new public texts and the published search rules (pages hidden until go-live; docs/WORDING-PACK-MONDAY.md "Phase 2 C"; EU-1 non-English keyword lists want a translation check before the EU search); going live needs one jurisdiction complete for 2024-2026 (every portal × awards and tenders recorded complete in ppr_search_coverage), checked records and its rules on the method page, then `npm run public-procurement:live` and a rebuild; "bought but not registered" leads stay admin-only (Leads tab) for your review.
- Waiting for owner: monthly research schedule (first Monday of each month, Europe/Zurich, outside 15:00-18:00). Nothing is scheduled; the file is docs/prompts/MONTHLY-RESEARCH.md.
- Phase 4: the new public wording (Over time, series labels, the "aipolicy update" category and templates; docs/WORDING-PACK-MONDAY.md "Phase 4"); proposal: link update articles from the newsletter and push once those channels are switched on (not built).
- Phase 10 research (7 Dec): proposals in api/data/research-2026-12/phase10/a0-corrections.jsonl need your OK before any existing public wording changes (add the 2 December 2026 dates for Article 50(2) and the two new EU prohibitions; add the Product Liability Directive as a new record); leads not confirmed from a primary source are listed in phase10/README.md and are not shown.

## Do first at 18:05 (owner decision, 7 Dec 2026, 13:50: "as you think best fits")
- [x] (done 7 Dec, overnight run; republish with the next phase) Show the 37 international agreements in the **AI Policy Pipeline Observatory** (link + count "International agreements and declarations"), as an observatory view of the Law & Standards records (they stay records of database 1). Code: `HIDDEN_GEOPOLITICS_DRAWS` in `api/src/modules/datasets/grouping.ts` (move draw `agreements` to policy-pipeline), the link in `api/src/modules/observatories/trackers/safety-geopolitics.ts` (~line 352), the policy-pipeline `scope` in `site/src/content/arms/observatories.json`. Update tests, `docs/PHASE1-HIDDEN-GEOPOLITICS.md` and counts; rebuild; republish website, app and admin.
- The 3 "investment" records stay out of public view: their tracker was already held back from public pages until it passes its own public rule (INVESTMENTS_PUBLIC_RULE). They return with that tracker, in the Policy Pipeline Observatory.

- Phase 2/4 integration: 283 procurement, 25 Where to turn and 22 Commitments records are held for your review (uncertain, named private individual, or purpose not quoted); 1530 published records await your review in admin. Points the checkers raised for you: one rule for weak "intent" wording kept as promises (Paris PARIS-4, Bletchley BD-agenda-1/2, Seoul SSI-2.2/2.3); whether AI computing hardware belongs in the procurement database (about 35 passed records).

## Waiting for Fable (after 18:00)
(none yet)

## Phases (order 1 → 2 → 4 → 3 → 6 → 9 → 10 → 7 → 8 → 5)
- [x] Phase 1: regroup into 8 + 4 (done 13:40). Record counts 13014 before = 13014 after (docs/PHASE1-COUNTS-BEFORE.txt / -AFTER.txt). 10/10 old addresses forward on website and app (docs/REDIRECTS-2026-12.md). Hub entrance: 8 databases in 4 groups, "eight databases"; Observatories title without "and research" (owner approved both). API 1294/1296 tests pass (the 2 failures are the known account-whatsapp timeout under load; it passes alone). Admin builds. No overflow at 390/1024/1366. Website, app and admin previews republished. Plan: docs/PHASE1-PLAN.md; wording: docs/WORDING-PACK-MONDAY.md.
- [x] Phase 2 (7 Dec, overnight run, 22:40): the three additions are built and the first two research batches of each are loaded into scratchpad/phase1-pg-after (the preview database after Phase 1; migrated to 380) under decision P (label "not yet reviewed by a person"); every batch gate PASSED (batch-*-check.md). Records before → after (obs_records): Where to turn 0 → 59 (34 published, 25 held); Commitments Tracker 0 → 495 (473 published, 22 held; 0 "not kept" waiting); Public AI Procurement 0 → 957 (674 published, 283 held; 0 "bought but not registered" leads). All records 1241 → 2752. Go-live thresholds: none met, so all three feature switches stay off (features.json unchanged): Where to turn 3 of 20 jurisdictions with 2+ checked routes (EU, SI, US; 30 jurisdictions have a route); Commitments 272 of 280 promise pairs (missing: Technology Innovation Institute, Seoul items I–VIII); Procurement no jurisdiction complete (no search-coverage file yet, rules version not recorded). Fix: the procurement record definition made "notice date" required, against docs/PROCUREMENT.md §2; 263 checked USAspending awards (which have no notice) were held by it. Now not required; those 263 published by `public-procurement:import -- --recheck-holds` (holds closed with a dated note; 4 still held: purpose not quoted). Test added.
- [x] Phase 4 build (7 Dec, overnight run): 14 datasets on the Monthly update page with sources, held/changed, failing sources, next round; "Published, awaiting your review" (Accept/Reject/Fix, counter); 8 Phase 2 registry sources + step new-dataset-sources; ts_points (kinds a/b), status history, public "Over time" (3+ points; table, CSV) and admin this-vs-last month; aipolicy update articles (6 templates, label/filter, limits, held kinds, admin Accept/Edit/Unpublish). Test run on a copy of the preview database: ts_points filled for every dataset with published records; Over time would show on 6 database pages (checked at 390 and 1366 px, no overflow); 349 records awaiting review; November round-up written and checked. Docs: MONTHLY-RESEARCH.md, HOW-MONTHLY-UPDATES-WORK.md. Schedule waits for owner. Integration (7 Dec, 22:40): test monthly update re-run on the preview database after the imports: ts_points now include where-to-turn (b), commitments-tracker (a, b) and public-procurement (a, b); snapshots taken for all three; 1530 records in "Published, awaiting your review" (was 349; +34 Where to turn, +473 Commitments, +674 Procurement). API 1322/1325 in the full run (1 skipped): owner-workflow test fixed (the new step new-dataset-sources is skipped in a one-database run, as intended); account-whatsapp and operations timed out under load and pass alone. Admin builds (normal and demo) and the website + app build pass. Previews not republished in this step.
- [ ] Phase 3
- [ ] Phase 6
- [ ] Phase 9
- [ ] Phase 10
- [ ] Phase 7
- [ ] Phase 8
- [ ] Phase 5

## Published (7 Dec, 22:55)
Phases 2 and 4 republished: website v67, app v75, admin v32. New database pages stay hidden (switches off); the admin panel shows the new review screens (Where to turn, Commitments review queue and due soon, procurement review) with sample data marked "(sample)".
Scratchpad folders the publishing needs, never delete: publish/ (page files), publish3/data-src (preview data), publish4/app, publish13, publish14.

## Running now (23:05)
- Workflow `monday-phase-3` (run `wf_bbdf54b8-0bc`): Fable research + independent Fable check per dataset, newest first; then one importer and sequential imports into the preview database; wrap-up with review-hours estimate and spot check. Script: /root/.claude/projects/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/workflows/scripts/monday-phase-3-wf_bbdf54b8-0bc.js
- Workflow `monday-build-6-9-10-7-8` (run `wf_7d44c9e5-ea8`): Phase 6 Index → Phase 9 tools → Phase 10 debates (after Fable research + check) → Phase 7 film/drawings → Phase 8 numbers and risk profiles → Fable design pass → fixes. Script: /root/.claude/projects/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/workflows/scripts/monday-build-6-9-10-7-8-wf_7d44c9e5-ea8.js
- If the session restarts: resume each with Workflow({scriptPath, resumeFromRunId}). Republish the previews at each night check and when a workflow finishes. Then Phase 5 (test, publish, report).

## Next step
Phase 3: deep research, one dataset at a time (first: more Where to turn routes to reach 20 jurisdictions × 2; the 8 missing Commitments pairs; a complete procurement jurisdiction with its batch-N-coverage.json).

## Open problems (for the owner's report)
- Decided 7 Dec: the 37 international agreements are shown in the AI Policy Pipeline Observatory (link and count of the published ones); the 3 investment records stay hidden until INVESTMENTS_PUBLIC_RULE (docs/PHASE1-HIDDEN-GEOPOLITICS.md).
- Some part pages keep their part's old name as the heading (e.g. AI Law Provision Matrix). Renaming them is copy: ask the owner.
- The preview data snapshot is from 2 Dec, so some data labels in the previews still show old names; the live data has the new names.
- The app has one broken link to /video/aipolicy-intro.mp4 (Phase 7 item).
- Procurement go-live cannot be reached until the research writes batch-N-coverage.json (search runs per portal × awards/tenders) and records the rules version; the first two batches have none.
- Where to turn: 25 of 59 routes are held (uncertain), many because official sites refused automated requests or their pages were not read (see blocked hosts below).
- The integrated database folder pg-integrated is behind (migration 373); the preview database now used is phase1-pg-after (380, with the imports). Disk was 99% full; superseded preview bundles publish…publish12 in the scratchpad were removed (publish13/14 kept).
- Blocked hosts (api/data/research-2026-12/BLOCKED.md, 7 Dec): cpdp.bg, uodo.gov.pl, www.ilga.gov (TLS through proxy); www.gov.cy, tietosuoja.fi, vdai.lrv.lt, calcivilrights.ca.gov, www.oaic.gov.au, humanrights.gov.au, www.ombudsman.gov.au, www.afca.org.au, www.12377.cn, www.meity.gov.in, www.indiacode.nic.in, www.g42.ai, x.ai/safety (HTTP 403); dpb.gov.in (proxy 502); cms.rbi.org.in, pipc.go.kr report page (reset); www.antidiskriminierungsstelle.de (no answer); eur-lex.europa.eu and www.ecfr.gov (bot challenge; official alternatives used); Contracts Finder / Find a Tender notice pages (403; official APIs used); api.sam.gov (needs a free key; public search used).
