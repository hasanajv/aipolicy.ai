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

## Do first at 18:05 (owner decision, 7 Dec 2026, 13:50: "as you think best fits")
- [x] (done 7 Dec, overnight run; republish with the next phase) Show the 37 international agreements in the **AI Policy Pipeline Observatory** (link + count "International agreements and declarations"), as an observatory view of the Law & Standards records (they stay records of database 1). Code: `HIDDEN_GEOPOLITICS_DRAWS` in `api/src/modules/datasets/grouping.ts` (move draw `agreements` to policy-pipeline), the link in `api/src/modules/observatories/trackers/safety-geopolitics.ts` (~line 352), the policy-pipeline `scope` in `site/src/content/arms/observatories.json`. Update tests, `docs/PHASE1-HIDDEN-GEOPOLITICS.md` and counts; rebuild; republish website, app and admin.
- The 3 "investment" records stay out of public view: their tracker was already held back from public pages until it passes its own public rule (INVESTMENTS_PUBLIC_RULE). They return with that tracker, in the Policy Pipeline Observatory.

## Waiting for Fable (after 18:00)
(none yet)

## Phases (order 1 → 2 → 4 → 3 → 6 → 9 → 10 → 7 → 8 → 5)
- [x] Phase 1: regroup into 8 + 4 (done 13:40). Record counts 13014 before = 13014 after (docs/PHASE1-COUNTS-BEFORE.txt / -AFTER.txt). 10/10 old addresses forward on website and app (docs/REDIRECTS-2026-12.md). Hub entrance: 8 databases in 4 groups, "eight databases"; Observatories title without "and research" (owner approved both). API 1294/1296 tests pass (the 2 failures are the known account-whatsapp timeout under load; it passes alone). Admin builds. No overflow at 390/1024/1366. Website, app and admin previews republished. Plan: docs/PHASE1-PLAN.md; wording: docs/WORDING-PACK-MONDAY.md.
- [ ] Phase 2 — next (build parts only before 18:00)
- [x] Phase 4 build (7 Dec, overnight run): 14 datasets on the Monthly update page with sources, held/changed, failing sources, next round; "Published, awaiting your review" (Accept/Reject/Fix, counter); 8 Phase 2 registry sources + step new-dataset-sources; ts_points (kinds a/b), status history, public "Over time" (3+ points; table, CSV) and admin this-vs-last month; aipolicy update articles (6 templates, label/filter, limits, held kinds, admin Accept/Edit/Unpublish). Test run on a copy of the preview database: ts_points filled for every dataset with published records; Over time would show on 6 database pages (checked at 390 and 1366 px, no overflow); 349 records awaiting review; November round-up written and checked. Docs: MONTHLY-RESEARCH.md, HOW-MONTHLY-UPDATES-WORK.md. Schedule waits for owner.
- [ ] Phase 3
- [ ] Phase 6
- [ ] Phase 9
- [ ] Phase 10
- [ ] Phase 7
- [ ] Phase 8
- [ ] Phase 5

## Running now (18:08)
Workflow `monday-phase-2-4`, run id `wf_17265a0c-a95`, script `/root/.claude/projects/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/workflows/scripts/monday-phase-2-4-wf_17265a0c-a95.js`. Build lane: agreements fix → Where to turn → Commitments → Procurement → Phase 4 build. Research lane (Fable): first batches + independent check, files in api/data/research-2026-12/. Then integrate (import, thresholds, tests, progress). If the session restarts: resume with Workflow({scriptPath, resumeFromRunId}); cached steps are reused.

## Next step
Phase 2: build parts (Fable research steps go to the waiting list).

## Open problems (for the owner's report)
- Decided 7 Dec: the 37 international agreements are shown in the AI Policy Pipeline Observatory (link and count of the published ones); the 3 investment records stay hidden until INVESTMENTS_PUBLIC_RULE (docs/PHASE1-HIDDEN-GEOPOLITICS.md).
- Some part pages keep their part's old name as the heading (e.g. AI Law Provision Matrix). Renaming them is copy: ask the owner.
- The preview data snapshot is from 2 Dec, so some data labels in the previews still show old names; the live data has the new names.
- The app has one broken link to /video/aipolicy-intro.mp4 (Phase 7 item).
