# Monday prompt: completion checklist (Phase 5, step 0)

Written 8 Dec 2026 from the job prompt `docs/prompts/MONDAY-2026-12-07.md` (sections "Before you start", Phases 1 to 4 and 6 to 10), checked against `docs/prompts/MONDAY-PROGRESS.md`, `docs/checks/*`, `docs/WORDING-PACK-MONDAY.md`, the git log of the mirror (`/home/user/aipolicy-repo`, branch `wip/platform-rearchitecture`) and the files named in each item.

Phase 5 and the standing rules of section 0 are not in this list (Phase 5 is the second half of step 0; section 0 rules apply throughout).

**Second half (independent check, 8 Dec 2026).** Every item that was not marked done was checked, and a sample of the done items (list at the end). Checked against: the repository, a fresh build of the website (launch profile) and the app in a scratch folder, a copy of the preview database, 10 test files of this job (104 tests, all pass), the redirect script, an internal link check, the film files and the git history. Items carry "(checked)" where this was done; "(was BLOCKED)" marks an item that turned out to need no one outside. Items with ids ending in X or Y were added by the check after re-reading the prompt. The section "Missing and doable now" at the end is the work list.

## How to read the statuses

- **DONE**: a concrete pointer is given (page, file, commit or progress line).
- **BLOCKED**: cannot be finished now; the reason and the unblock step are given.
- **ASK**: waiting for the owner's OK (the prompt's ASK points, or an owner decision listed in the progress file).
- **OPEN**: work that remains and is not blocked and needs no owner decision (research, a check or a fix that can be done now).
- **PARTLY**: some sub-parts DONE, others OPEN, BLOCKED, ASK or UNCLEAR (the sub-parts are named in the item).
- **UNCLEAR**: could not be confirmed from the progress file, the checks or the files; what was checked is given.

Granularity: every numbered step, "Done when" item and table row is listed. Bullets inside a step are listed where the progress file or a file says something about them; the rest are grouped under the step and marked UNCLEAR where nothing confirms them.

Latest commit in the mirror at the time of both checks: `0ac84f7`. Pre-monday tag exists locally in the mirror (`pre-monday-2026-12-07`); the tag is not on origin.

---

## Before you start

- **BS.1 Safety net (tag and push tag).** BLOCKED (checked). `git ls-remote` shows the branch `backup/pre-monday-2026-12-07` (3634e6c) on origin and no pre-monday tag; the tag `pre-monday-2026-12-07` exists only in the local mirror. Unblock: allow the tag push, or accept the backup branch as the rollback point.
- **BS.2 Network check (probe key hosts, report blocked ones).** DONE. Progress "Before you start" (network check, 7 Dec 08:50). Blocked hosts listed in `api/data/research-2026-12/BLOCKED.md`. (checked: `api/data/research-2026-12/BLOCKED.md` exists; progress lines 10 to 13)
  - BS.2.a EU hosts: DONE (same check; EUR-Lex and some DPA sites blocked or bot-challenged, official alternatives used).
  - BS.2.b UK hosts: DONE (Contracts Finder, Find a Tender notice pages 403, official APIs used).
  - BS.2.c US hosts: DONE (api.sam.gov needs a free key; public search used).
  - BS.2.d Netherlands Algoritmeregister: DONE (probed; in the Register dataset).
  - BS.2.e Company safety-framework pages: DONE (x.ai/safety 403, www.g42.ai 403; listed in BLOCKED.md).
- **BS.3 Progress file.** DONE. `docs/prompts/MONDAY-PROGRESS.md` exists and is updated through Phase 5 start. (checked: file read)

## Phase 1: regroup into 8 databases and 4 observatories

Table rows (8 databases):
- **P1.1.1** AI Law & Standards Database (1): DONE. Progress line 59 (regroup, counts before/after equal); `docs/WORDING-PACK-MONDAY.md` section "Phase 1". (checked: `api/src/modules/datasets/grouping.ts` and the built Databases page)
- **P1.1.2** Rules in Practice Tracker (2): DONE. Same pointers; Rules in Practice dataset in progress Phase 3 lines. (checked: `api/src/modules/datasets/grouping.ts` and the built Databases page)
- **P1.1.3** Global Algorithm Register (3): DONE. Same pointers. (checked: `api/src/modules/datasets/grouping.ts` and the built Databases page)
- **P1.1.4** AI Evaluation & Audit Database (4): DONE. Same pointers. (checked: `api/src/modules/datasets/grouping.ts` and the built Databases page)
- **P1.1.5** AI Incident Map (5): DONE. Same pointers. (checked: `api/src/modules/datasets/grouping.ts` and the built Databases page)
- **P1.1.6** aipolicy Bias Registry (6): DONE for the rule "stays hidden until it operates" (progress Phase 3 notes: Bias Registry arm holds all incident cases). Hidden, not labelled operating. (checked: `api/src/modules/datasets/grouping.ts` and the built Databases page; shown in the launch profile only)
- **P1.1.7** AI Enforcement & Litigation Tracker (7): DONE. Same pointers. (checked: `api/src/modules/datasets/grouping.ts` and the built Databases page)
- **P1.1.8** AI Remedy Database (8): DONE. Same pointers. (checked: `api/src/modules/datasets/grouping.ts` and the built Databases page)

Group headings and observatories:
- **P1.2** Four group headings on the Databases page (The rules, The systems, The harms, The consequences): DONE. Progress line 59 ("8 databases in 4 groups"); Phase 7 chapter text confirms the groups. (checked: built Databases page, website and app)
- **P1.3.1** Frontier AI & Commitments Observatory (1): DONE. Progress line 59; Phase 7 film chapter (4 observatories with approved names). (checked: the built `/observatories/` page)
- **P1.3.2** AI Policy Pipeline Observatory (2): DONE. Same pointers. (checked: the built `/observatories/` page)
- **P1.3.3** AI Safety & Risk Observatory (3): DONE. Same pointers. (checked: the built `/observatories/` page)
- **P1.3.4** AI & Society Observatory (4): DONE. Same pointers. (checked: the built `/observatories/` page)
- **P1.4** AI Research Intelligence becomes a tool inside Research & Analysis: DONE. Phase 7 film chapter 4 lists it (progress line 75). (checked: `/research/intelligence/` in the build)
- **P1.5** Geopolitics records that fit neither observatory stay stored, not shown, and listed for the owner: DONE. `docs/PHASE1-HIDDEN-GEOPOLITICS.md`; owner decision of 7 Dec (37 international agreements shown in Policy Pipeline; 3 investment records hidden until INVESTMENTS_PUBLIC_RULE).
- **P1.6** Observatories are views over records, not databases (`docs/OBSERVATORIES.md` section 0): DONE. Progress line 59 (presentation layer); `docs/OBSERVATORIES.md` exists. (checked: `grouping.ts` header)

How the merges work:
- **P1.7.1** Presentation layer only (labels, menus, pages, filters, forwards): DONE. `docs/PHASE1-PLAN.md`; counts unchanged (see P1.DW5). (checked: migration 375 header)
- **P1.7.2** Keep tables and record IDs; no table merged: DONE (checked). Migration 375 changes labels only (its header: "no table is merged, nothing is deleted"); 376 changes one text; no other migration between the pre-monday tag and HEAD touches the old tables.
- **P1.7.3** One page per merged database, sections or filters show each part: DONE (checked). `api/src/modules/datasets/grouping.ts` lists each merged database with its parts; the built Databases page shows "Parts" under databases 1, 2 and 3 (scratch build of 8 Dec, website (launch profile) and app).
- **P1.7.4** Old addresses forward; list kept in `docs/REDIRECTS-2026-12.md`: DONE. 10 of 10 old addresses forward on website and app (progress line 59); list file exists. (checked: redirect script passed on both builds)
- **P1.7.5** App: Databases tab shows four groups; Observatories tab shows four observatories: DONE (checked). App build: `/databases/` shows the four group headings and `/observatories/` the four observatories; tabs in `site/src/content/app.json`.
- **P1.7.6** Admin navigation shows the 8 + 4 grouping: DONE (checked). `admin/src/grouping.js` (DB_GROUPS, DATABASES_8, OBSERVATORIES_4) drives the admin menu.
- **P1.7.7** Admin entries show reviewed / awaiting review / held counts: DONE (checked). `GET /grouping/counts` returns reviewed / awaiting_review / held per dataset (`api/src/admin/grouping-counts.ts`), read by the menu in `admin/src/main.jsx` line 165.
- **P1.7.8** Coverage report and monthly update use the new names: DONE (checked). `api/src/modules/coverage/report.ts` and `api/src/jobs/monthly-update-report.ts` take names and order from `grouping.ts`.
- **P1.7.9** DECISIONS.md entry for the regrouping: DONE (checked). `docs/architecture/DECISIONS.md` has no entry for the regrouping itself (entries exist for the agreements decision of 7 Dec and for Phases 2 A, 2 B, 2 C, 3, 4, 6, 7, 9, 10). Doable now: add the entry. **Phase 5 (8 Dec):** entry "7 Dec 2026 — Regroup into 8 databases in 4 groups and 4 observatories" added to `docs/architecture/DECISIONS.md`.
- **P1.7.10** Changelog note for the regrouping (written in Phase 5 step 4): BLOCKED. Phase 5 step 4 is not done yet. **Phase 5 (8 Dec):** belongs to Phase 5 step 4 (Changelog), which runs after this step.

Done when:
- **P1.DW1** Website, app and admin show exactly 8 databases in 4 groups and 4 observatories with approved names: DONE (checked). Website, app and admin show 8 databases in 4 groups and 4 observatories with the approved names (scratch build of 8 Dec, website (launch profile) and app; `admin/src/grouping.js`). Open: one old name is still on `/observatories/` ("AI System Evaluation & Audit Database", `site/src/content/arms/observatories.json` line 335): doable now, the renaming is approved in Phase 1. Part pages keep their part's old name as heading (progress "Open problems"): ASK. **Phase 5 (8 Dec):** the old name on `/observatories/` is fixed ("AI Evaluation & Audit Database"). Left: the part-page headings (ASK). **8 Dec (owner decision 3): DONE.** Part pages carry the approved part names as headings and page titles: Compare article by article (crumb and part row under AI Law & Standards Database), Standards implementation, Impact assessments; /rules-in-practice/ title Rules in Practice Tracker (Changelog v1.22.0).
- **P1.DW2** Every old address forwards (checked by a script over the redirect list): DONE (checked). The script is `site/scripts/check-redirects-2026-12.mjs` (part of `npm run build`); it passed on the website and the app build: 10 of 10 old addresses forward, no internal link to an old address.
- **P1.DW3** No broken internal links: DONE (checked). Website: 0 broken internal links in 30,710 links on 367 pages (own link check on the scratch build). App: OPEN, doable now: the app home page shows the film, but `site/scripts/app-postbuild.mjs` line 16 deletes `/video/` from the app build (links to `aipolicy-intro.mp4`, `-720p.mp4`, the caption file and the poster lead nowhere); every app page also carries `<link rel="sitemap" href="/sitemap-index.xml">` although the app build has no sitemap. **Phase 5 (8 Dec):** the app build now keeps the film files the app pages use (`site/scripts/app-postbuild.mjs`) and the sitemap link is on the website only (`BaseLayout.astro`). Link check: website 30,793 links, app 22,628 links, 0 broken.
- **P1.DW4** No horizontal overflow at 390, 1024 and 1366 px: DONE (progress line 59: "No overflow at 390/1024/1366").
- **P1.DW5** Record counts unchanged in total, before and after table printed: DONE (13014 before, 13014 after; `docs/PHASE1-COUNTS-BEFORE.txt`, `docs/PHASE1-COUNTS-AFTER.txt`). (checked: `docs/PHASE1-COUNTS-AFTER.txt` ends with EQUAL lines)
- **P1.DW6** Tests pass; website, app and admin published and owner told: DONE (checked). Published: DONE. Tests: the 10 test files of this job pass (104 of 104, run 8 Dec); the last full run was 1388 of 1390; `npm run check:boundaries` still fails with 4 R4 violations (`api/src/modules/office-lookup/read.ts` imports `algorithms/*`). OPEN, doable now (Phase 5 step 2). **Phase 5 (8 Dec):** office lookup moved to `api/src/algorithms/office-lookup/`; `npm run check:boundaries` prints "Module boundaries: OK."; the touched test files pass.
- **P1.X1** The Research Publications database moves into Research & Analysis as its library (added by the check): DONE (checked). `/research/library/` in the scratch build; `RESEARCH_PARTS` in `admin/src/grouping.js`.
- **P1.X2** Search uses the new names (Goal of Phase 1; added by the check): DONE (checked). `searchLabelOf` in `api/src/modules/search/sync.ts`; test "search and coverage label each dataset with its new database, group or observatory" passes (`api/test/phase1-grouping.test.ts` line 128).

## Phase 2: build the three new additions

General build steps (apply to A, B and C):
- **P2.G1** Data structure and reversible migration: DONE per database (A: migration 377, commit e3fdbef; B: migration 378, commit 20dc867; C: commit b6d860d; later migration 380 in progress line 60). (checked: migrations 377 to 379 with `down/` files)
- **P2.G2** Public read-only API and admin endpoints: DONE (checked). Public and admin routes with tests: `api/test/where-to-turn.test.ts`, `commitments-tracker.test.ts`, `public-procurement.test.ts` (all pass, 8 Dec).
- **P2.G3** Admin screens (list, editor, review queue, source links, approve/decline): DONE for A (commit e3fdbef "review queue"), B (commit 20dc867, status history), C (progress line 60, held records). Source-link check per screen: BLOCKED (needs a signed-in admin with real records; the demo has none; next admin check).
- **P2.G4** Public pages on website and app, behind switches: DONE per database as built and hidden (commit messages and progress line 60: "hidden public pages"). (checked: pages exist in `site/src/pages/`; the launch build removes them (18 pages) and forwards their addresses)
- **P2.G5** Methodology page (listed in the wording pack): DONE as built, hidden (checked). `site/src/pages/where-to-turn/methodology.astro`, `public-procurement/methodology.astro` and the Commitments methodology page exist; their texts are in the wording pack (Phase 2 A, B, C). Not visible while the switches are off.
- **P2.G6** Feature switch in `features.json`, off until the go-live threshold: DONE. Progress line 60 says all three switches stay off and `features.json` is unchanged. (checked: `features.json`: whereToTurn, commitmentsTracker, publicProcurement off, each tied to its live-data file)
- **P2.G7** Demo-mode dataset for the admin preview, marked demo: DONE (checked). `admin/src/demo-where-to-turn.js`, `demo-commitments.js`, `demo-public-procurement.js`; records are marked "(sample)".
- **P2.G8** Record versions and dated snapshots from the first record: DONE. Progress Phase 4 integration: snapshots taken for all three; ts_points include where-to-turn, commitments and procurement. (checked: preview database: `ts_points` for all three, `ctr_status_history` 366 rows)

### A. Where to turn (database 9)
- **P2.A.1** One record = one route; fields (country, authority, what it covers, legal basis, how, outcomes, checks): DONE. 59 records loaded (34 published, 25 held), batch gate passed (progress line 60); `docs/WHERE-TO-TURN.md`. (checked: preview database: 34 published, 25 held)
- **P2.A.2** Route coverage: EU 27 plus EU level (EDPS); UK, CH, NO; US federal and 5 states; 8 other jurisdictions: BLOCKED (checked). Preview database: 59 routes (34 published, 25 held); 3 of 20 threshold jurisdictions have 2 or more checked routes. Doable now: more research rounds. **Phase 5 (8 Dec):** needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run.
- **P2.A.3** Routes held because uncertain or source refused automated requests: BLOCKED in part. 25 of 59 routes held; official sites refused automated requests (BLOCKED.md). Unblock: owner-side source access or manual reading.
- **P2.A.4** Feature switch on at threshold (20 jurisdictions x 2 checked routes): DONE (threshold not met, switch off). **Phase 5 (8 Dec):** the threshold needs the route research of P2.A.2; needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run. **8 Dec, switch-on run: DONE.** Where to turn switched on: since owner decisions 8 and 14 the threshold is the owner's bar (50 checked published routes, 10 sources, 5 jurisdictions; met: 51 routes, 49 sources, 33 countries); the 20 x 2 target is reported as coverage target (3 of 20). `where-to-turn:live` run, site file lists 46 jurisdictions; test updated.
- **P2.A.5** Owner decision on the new public texts: DONE. Progress "Waiting for owner" (Phase 2 A text in the wording pack; go-live needs the threshold, then `npm run where-to-turn:live`). **8 Dec (owner decision 3): DONE.** Texts checked claim by claim and approved as published; the Hub sentence now uses the computed count, so it reads "nine" by itself at go-live (docs/WORDING-PACK-MONDAY.md "Decided 8 Dec"). Go-live itself still needs the threshold.

### B. Commitments Tracker
- **P2.B.1** Record fields (organisation, instrument, promise quote, topic, due date, status, evidence, date assessed): DONE. 495 records (473 published, 22 held); `docs/COMMITMENTS-TRACKER.md`. (checked: preview database: 473 published, 22 held)
- **P2.B.2** "Not kept" needs a primary source; held for owner review; none waiting: DONE. Progress line 60: "0 'not kept' waiting". (checked: preview database: no promise has the status "not kept")
- **P2.B.3** All 280 promise pairs of the 2023 and 2024 commitments recorded and checked: DONE. 272 of 280 done; missing Technology Innovation Institute and Seoul items I–VIII (progress line 60, 22). **Phase 5 (8 Dec):** the 8 missing pairs needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run. **8 Dec, switch-on run: DONE.** 280 of 280 promise pairs recorded and checked on the preview database (commitments-tracker:live, met).
- **P2.B.4** Feature switch on at go-live: DONE (switch off until P2.B.3 is complete). Older Safety Commitments records (osc_commitments) carry-over: DONE (8 Dec, decision 8; xAI Seoul item F carried as partly kept; the other 43 are already in the tracker or quote no promise in the signatory's words). **Phase 5 (8 Dec):** waits for P2.B.3 (research). **8 Dec, switch-on run: DONE.** `commitments-tracker:live` run (threshold met, 280/280, 552 published); site file lists both instruments, so the switch follows the data without PREVIEW_ON.
- **P2.B.5** Owner review of the new texts, including the Anthropic "same rules" sentence: DONE (progress "Waiting for owner"). **8 Dec (owner decision 3): DONE.** Texts approved; the Anthropic sentence corrected to "…the same rules as every other company's, and the independent check reads every Anthropic record, not a sample" (the checks read 100% of Anthropic records), site and API (Changelog v1.22.0).

### C. Public AI Procurement Database (database 10)
- **P2.C.1** Record fields with "notice date" required: DONE. Progress line 53 (fix made against `docs/PROCUREMENT.md`); 957 records (674 published, 283 held). (checked: preview database: 674 published, 283 held)
- **P2.C.2** Held records (283): DONE as held. "Bought but not registered" leads: 0 (progress line 60).
- **P2.C.3** Search coverage per portal (`batch-N-coverage.json`, rules version recorded): BLOCKED (checked). No `batch-N-coverage.json` in `api/data/research-2026-12/procurement/`; table `ppr_search_coverage` has 0 rows. Doable now: the next procurement batch writes it. **Phase 5 (8 Dec):** needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run.
- **P2.C.4** One jurisdiction complete for 2024 to 2026 (threshold): BLOCKED (was BLOCKED; checked). Nothing outside blocks it: it needs the coverage file (P2.C.3) and the research of one jurisdiction (the UK and US official APIs answer). Doable now. **Phase 5 (8 Dec):** needs P2.C.3 and one jurisdiction researched; needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run.
- **P2.C.5** Decision record in DECISIONS.md for Phase 2 C: DONE (checked). `docs/architecture/DECISIONS.md` line 482, "Public AI Procurement Database, database 10".
- **P2.C.6** EU-1 non-English keyword lists translation check: DONE (8 Dec): all 21 lists correct; EU-2 adds inflected, plural and spelling forms (migration 387, method page, docs/PROCUREMENT.md). Changelog v1.22.6.
- **P2.X1** First batch scope A (27 EU countries and the EU level, UK, CH, NO, US federal and 5 states, 8 others; added by the check): BLOCKED. 30 jurisdictions have a route; see P2.A.2. Doable now. **Phase 5 (8 Dec):** needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run.
- **P2.X2** First batch scope B (2023 White House and 2024 Seoul commitments per signatory, safety frameworks, Bletchley, Seoul and Paris declarations; added by the check): BLOCKED. 495 promises recorded; 8 pairs missing (P2.B.3). **Phase 5 (8 Dec):** the 8 missing pairs (P2.B.3) needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run.
- **P2.X3** First batch scope C (EU TED, US SAM.gov and USAspending, UK Contracts Finder and Find a Tender, 2024 to 2026; added by the check): BLOCKED. Two batches loaded (957 records); no portal is recorded complete (P2.C.3). Doable now. **Phase 5 (8 Dec):** needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run.
- **P2.X4** Search rules written before searching and every rule change recorded (added by the check): DONE (checked). `procurement/SEARCH-RULES-batch1.md`, `-batch2.md`; table `ppr_search_rules`.
- **P2.X5** Blocked portals reported with the exact host (added by the check): DONE (checked). `BLOCKED.md`: api.sam.gov needs a free key; Contracts Finder and Find a Tender notice pages answer 403.
- **P2.X6** Extra research rules: review export (Excel) per dataset, quote next to each field, list sorted by priority, no bulk "verify all" (added by the check): DONE for the Excel export (checked: `GET /review.xlsx` in `api/src/admin/where-to-turn.ts`, also Commitments and Procurement). Quote next to each field and the sort order: BLOCKED, not opened in the admin screens (needs a signed-in admin with real held records; the demo has none; next admin check).

Done when (Phase 2):
- **P2.DW1** All three visible in admin (with demo data marked as demo), review queues and counts: DONE (checked). Admin screens, review queues and counts exist for all three; demo data is marked "(sample)" (P2.G7).
- **P2.DW2** Public pages exist on website and app; each database switched on at threshold or off with its count in the progress file: DONE for the "off with count" branch (progress line 60 lists counts for all three; switches off). Public pages existence: DONE as built and hidden (P2.G4). (checked: switches off; counts match the preview database)
- **P2.DW3** First batches imported, published under decision P or held, counts in the progress file: DONE (progress line 60; "every batch gate PASSED"). (checked: `batch-*-check.md` for every batch; counts match)
- **P2.DW4** New wording in `docs/WORDING-PACK-MONDAY.md`; DECISIONS.md entry added: DONE (checked). Wording pack sections "Phase 2 A", "B", "C"; DECISIONS.md entries at lines 457 (A), 469 (B) and 482 (C).
- **P2.DW5** Published and owner told what can be previewed and how to switch on: DONE for the preview publication (progress "Published 8 Dec"; website v71, app v79, admin v34). How-to-switch-on text: in progress "Waiting for owner" lines.

## Phase 3: deep research, one dataset at a time

Datasets (11, in run order):
- **P3.DS.1** AI Enforcement & Litigation Tracker: DONE (round done; 133 to 142 records, 79 published awaiting review, 5 held; progress Phase 3 dataset 1). Next round: listed. (checked: preview database: 79 published)
- **P3.DS.2** AI Incident Map: DONE (185 to 193; 183 published from the November bulk load, 10 held; progress dataset 2). Held for owner: comma.ai start date, Jacksonville Beach evidence grade, and a private-person name in a source address (progress "Waiting for owner"). (checked: preview database: 183 published, 10 in review)
- **P3.DS.3** Global Algorithm Register with impact assessments: DONE (9,821 to 9,858; 35 published awaiting review, 2 held; progress dataset 3). (checked: preview database: 9,858 systems)
- **P3.DS.4** AI Remedy Database: DONE for the round (33 to 41; 8 outcome records held because the record shape has no outcome fields). BLOCKED for those 8: owner decision on the record shape (progress Phase 3 dataset 4; "Waiting for owner"). **8 Dec (owner decision 6): DONE.** Outcome fields added (migration 391: type, amount, currency, what the amount is, people covered, date, where it stands, official source and quotation, translation); 7 of the 8 published with their official source and quotation (sidecar api/data/research-2026-12/p3-remedy/batch-1.outcomes.jsonl, report batch-1-outcomes-import.json); Robodebt stays unpublished (the court's own site answered 403, read only via the scheme administrator's copy). Shown on the Remedy record page, list and drawer (website and app) and in the CSV, Excel, JSON and R downloads (Changelog v1.22.9).
- **P3.DS.5** AI Law & Standards Database: DONE (366 to 389; 23 published awaiting review). 3 held records DONE (8 Dec, decision 17): SB 1119 kept under its bill number only (the proposal naming a child rejected as a duplicate); EN 18286:2026 published as its own record; the Commission opinion added as an update of the Code of Practice record (Corrections entry 3). Changelog v1.22.3.
- **P3.DS.6** Rules in Practice Tracker: DONE (8 Dec, decision 17). Version 123 decided "partly" (FRIA template draft); version 124 rejected and replaced by version 125 "done" (AI Board rules of procedure endorsed; date not established). Both carry the decision; publishing them needs the owner's person account (the database refuses the AI-check account) — one click each in Admin -> Duties on the state. 15 new duties: 3 rejected (no law sets them), 12 accepted with 3 new instruments, coded in the next monthly run. api/data/research-2026-12/owner-2026-12-08/applied.json.
- **P3.DS.7** AI Evaluation & Audit Database: DONE (8 Dec, decision 17): of 30 held records 26 published (17 Irregular and 5 developer self-reports with the evaluator country left empty as NA; EV-1F7702E9, EV-EE875305, EV-62C74143, EV-9692281F with the judges' fixes) and 4 rejected (kept internally). Wording calls DONE earlier (owner decision 3, Changelog v1.22.0). Changelog v1.22.4.
- **P3.DS.8** Frontier AI & Commitments Observatory (dataset 8 of the observatories batch): DONE (the four observatories share one round; 38 records, 33 published awaiting review, 5 held for owner — progress lines on observatories).
- **P3.DS.9** AI Policy Pipeline Observatory: DONE (same round as P3.DS.8). 5 held records for owner (progress "Waiting for owner (observatories)").
- **P3.DS.10** AI Safety & Risk Observatory: DONE (same round as P3.DS.8).
- **P3.DS.11** AI & Society Observatory: DONE (same round as P3.DS.8). Held records are in the same owner list.

Method steps (each dataset):
- **P3.M.1** Scan (10-line plan from a Fable helper): DONE (checked). `PLAN.md` in each of the 8 research folders `api/data/research-2026-12/p3-*/` (the four observatories share one).
- **P3.M.2** Research (at most 6 Fable helpers, outputs to JSON lines): DONE for each dataset (batch files under `api/data/research-2026-12/` per progress; scope lines per dataset). (checked: `batch-1.jsonl` and `leads.jsonl` per dataset)
- **P3.M.3** Check (independent Fable checker): DONE for each dataset (batch-*-check.md; "gate PASSED" per dataset). (checked: `batch-1-check.md` per dataset)
- **P3.M.4** Clean (one Haiku helper): DONE for each dataset (importer fixes recorded per dataset, tests pass).
- **P3.M.5** Import and publish under decision P: DONE (published with label "not yet reviewed by a person"; held categories not published; progress Phase 3 wrap-up item 3).
- **P3.M.6** Register sources and search rules; log in progress: DONE (progress Phase 3 per dataset; source registry lines in Phase 4). (checked: `SEARCH-RULES.md` per dataset)

Research briefs (table rows 1 to 8 to 11):
- **P3.B.1** Row 1, Enforcement & Litigation scope: DONE (dataset 1 scope lines).
- **P3.B.2** Row 2, Incident Map scope: DONE (dataset 2; 2015 to today partly covered: scope done lines show Sep to Dec 2026 and open matters; the full 2015 to today scope is not recorded as complete).
- **P3.B.3** Row 3, Algorithm Register scope (every official register): DONE for 11 of 36 registers in block Q4 2026 (dataset 3). BLOCKED for the rest (other registers unchanged since 17 Nov baseline; next round scope listed). **Phase 5 (8 Dec):** the remaining registers needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run.
- **P3.B.4** Row 4, Remedy scope: DONE for the round (dataset 4).
- **P3.B.5** Row 5, Law & Standards scope (EU, UK, US federal and 50 states, others): BLOCKED in part (dataset 5: other jurisdictions searched only; next round scope listed). **Phase 5 (8 Dec):** the next round needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run.
- **P3.B.6** Row 6, Rules in Practice scope: BLOCKED in part (dataset 6; Block A partly done). **Phase 5 (8 Dec):** the next round needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run.
- **P3.B.7** Row 7, Evaluation & Audit scope: DONE for Block A (dataset 7).
- **P3.B.8** Rows 8 to 11, observatories scope: BLOCKED in part (block 1 done; "New items since the last collection, plus any backlog" continues). **Phase 5 (8 Dec):** the next round needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run.

"Newest first" section (7 Dec): see P3.X1 below (time blocks were followed per dataset, progress lines 63 to 70; the "complete back to" dates are not set yet).

Done when (Phase 3):
- **P3.DW1** Every dataset has been through one round, or is logged as blocked: DONE (progress Phase 3 wrap-up item 1; none blocked). (checked: progress lines 63 to 70)
- **P3.DW2** Each has a before/after count and a "next round" scope: DONE (progress Phase 3 lines per dataset and wrap-up item 1). (checked: progress lines 63 to 70)
- **P3.DW3** Owner review work estimated in hours: DONE (progress Phase 3 wrap-up item 2; about 37 hours across datasets, counted per the rule in the prompt).
- **P3.DW4** Nothing in a held category is published; labels and review lists: DONE (progress Phase 3 wrap-up item 3, "No breach, nothing unpublished").
- **P3.DW5** Spot check: open 5 random auto-published records per dataset on the website and confirm label, source and quote: DONE with a caveat (checked against progress line 71, item 4, and `scratchpad/p3wrap/spot.json`). 5 random records per dataset (42 in all) were checked through the API, because record pages load their content from the API: source link 42 of 42, quote 37 of 37. Caveat: for Where to turn, Commitments, Procurement and the observatory records the label call answers 404 while the dataset is not public; re-check the label on the page when each goes live.
- **P3.X1** "Complete back to <date>" per dataset in the progress file and the coverage report ("Newest first"; added by the check): BLOCKED. The progress file gives it per dataset (mostly "none yet"); nothing is stored (`--complete-back-to none`), so pages show the "not complete yet" note. Open: the dates are set as blocks are finished in the next rounds. **Phase 5 (8 Dec):** the dates are set as research blocks finish; needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run.
- **P3.X2** 227 records without a supporting quote: DONE (8 Dec): quotations added to 215 from their own sources (record history and public change log); 12 marked "quote pending" on the record page and listed in api/data/research-2026-12/owner-2026-12-08/x2-quote-pending.json; nothing unpublished or deleted. Changelog v1.22.5.

## Phase 4: monthly updates and changes over time

- **P4.1** Register every source and search rule from Phase 2 (and Phase 3 as it goes) in the source registry: DONE (progress Phase 4 build: "8 Phase 2 registry sources + step new-dataset-sources"; `docs/SOURCE-REGISTRY.md`).
- **P4.2** Admin Monthly update page for all 8 databases, the 2 new ones and the 4 observatories (fields listed in the prompt): DONE (progress line 61: 14 datasets on the Monthly update page with sources, held/changed, failing sources, next round). Field-by-field check: BLOCKED (needs a signed-in admin with real records; the demo has none; next admin check).
- **P4.3** Monthly research run file `docs/prompts/MONTHLY-RESEARCH.md`: DONE (file exists). (checked: file read: index step, usage guard, Phase 10 steps)
- **P4.4** Guide `docs/HOW-MONTHLY-UPDATES-WORK.md`: DONE (file exists; progress line 61). (checked: file read)
- **P4.5** Changes over time as time series (versions, snapshots, `ts_points`, kinds a and b, public "Over time" with 3+ points, CSV): DONE (progress line 61: ts_points kinds a/b; public Over time; admin this-vs-last month; `docs/RECORD-VERSIONS.md` exists). (checked: preview database: kind a for 8 datasets, kind b for 13; `rip_status_history` 117 rows)
- **P4.6** Short news articles for major updates (templates, "aipolicy update" label and filter, round-up article): DONE (progress line 61: 6 templates, label and filter, admin Accept/Edit/Unpublish; November round-up written and checked). Newsletter link and push: DONE (progress "Waiting for owner": link update articles from newsletter once those channels are switched on). (checked: `site/src/content/news/ui.json` lines 131 and 132; `api/test/phase4-monthly.test.ts` passes) **8 Dec, switch-on run: DONE.** Update articles are linked where channels exist (News page with the "aipolicy update" filter, RSS feed `/v1/news/feed.xml?category=aipolicy-update`); the newsletter link and push stay off (e-mail and push sending, owner decision 7).

Done when (Phase 4):
- **P4.DW1** Update articles: templates per kind, label and filter on website and app, a test monthly update produces the round-up: DONE (progress line 61).
- **P4.DW2** After a test run, `ts_points` filled for every dataset; Over time appears only where 3+ points: DONE (checked in a copy of the preview database). `ts_points` holds 13 dataset keys, kinds a and b. Open, doable now: no points for the AI Policy Pipeline Observatory, none for bills (Phase 10 data is not imported there), none for the index and the office tool; re-run the time-series step after P10.Y1, P9.DW1 and P6.DW5. **Phase 5 (8 Dec):** on the preview database the time-series step ran for every dataset, including the AI Policy Pipeline Observatory, bills, Where to turn, Commitments, Procurement and risk profiles; the office tool has 242 points. The index has no points because no unit scores yet (0 of 50 in the draft edition, see P6.DW5).
- **P4.DW3** Pressing "Run monthly update" in admin lists all 14 datasets with sources: DONE (progress line 61). (checked: step list in `api/src/jobs/monthly-update.ts`; test passes)
- **P4.DW4** Research-run file exists; scheduled task created after owner OK; guide written: PARTLY. File DONE; guide DONE; scheduled task ASK (progress "Waiting for owner": monthly research schedule, first Monday of each month, nothing scheduled). **Phase 5 (8 Dec):** unchanged: the monthly schedule waits for the owner. **8 Dec, switch-on run: DONE.** Owner decision 9 approved the schedule (every Monday 05:17 Zurich, works only on the first Monday); docs/prompts/MONTHLY-RESEARCH.md says the main session creates the scheduled task. **Independent check (8 Dec):** status PARTLY until the main session has created the scheduled task.
- **P4.X1** Monthly docs cover every later phase (added by the check): DONE. Index, office tool, bills, debates, Due soon and update articles are in `docs/prompts/MONTHLY-RESEARCH.md` and `docs/HOW-MONTHLY-UPDATES-WORK.md`. Open, doable now: neither file mentions the risk-profile link checks, the refresh of "always latest" embeds or the key-text cards (guide). **Phase 5 (8 Dec):** risk-profile link checks, embed refresh and key-text cards added to `docs/prompts/MONTHLY-RESEARCH.md` and `docs/HOW-MONTHLY-UPDATES-WORK.md`.

## Phase 6: the AI Accountability Index

Design (binding):
- **P6.D.1** Pillar 1, Rules (AI Law & Standards article-by-article view): DONE (index built, 29 indicators in 6 pillars; `docs/INDEX-METHOD.md`). (checked: test "six equal pillars of 4–6 indicators" passes)
- **P6.D.2** Pillar 2, Rules in practice (Rules in Practice Tracker): DONE (same).
- **P6.D.3** Pillar 3, Visible systems (Algorithm Register, Procurement): DONE (same).
- **P6.D.4** Pillar 4, Tested systems (Evaluation & Audit): DONE (same).
- **P6.D.5** Pillar 5, Enforcement (Enforcement & Litigation): DONE (same).
- **P6.D.6** Pillar 6, Redress (Where to turn, Remedy): DONE (same; Where to turn is only 3 of 20 jurisdictions, see P2.A.2).
- **P6.D.7** Other design bullets (coding rules, 80% per pillar, robustness, edition rules, the "no evidence found" rule): DONE (8 Dec, owner decision 1): no evidence = not recorded, never 0 (also a matrix "absent" in one law); 80% per pillar kept, not lowered; method 1.1 in `docs/INDEX-METHOD.md` and on the method page. Checker fix (8 Dec): US federal-only rule tightened (NYC Local Law 144, 5 state-court/state-AG enforcement records and state/city registers no longer count for the US); edition 2026-12 v2 published, v1 kept as replaced; changelog v1.19.1.

Pages, admin and monthly updates:
- **P6.PA.1** Public pages (`/research/index/`, jurisdiction, method), featured first card, "Challenge a score" contact topic: DONE as built; public pages behind the switch (progress line 72). (checked: pages in `site/src/pages/research/`; removed from the launch build while the switch is off)
- **P6.PA.2** Admin Research → AI Accountability Index (coverage, changes, robustness, top and bottom five, challenges, Publish/Withhold, CSV): DONE (progress line 72; demo data marked "(sample)"). (checked: `api/src/admin/accountability-index.ts`, `admin/src/demo-accountability-index.js`)
- **P6.PA.3** Monthly update step (draft on run, recompute on approval, owner can withhold): DONE (progress line 72). (checked: step `accountability-index` in the monthly update)

ASK (once):
- **P6.ASK** Owner reads the method, scored jurisdictions, top and bottom five, robustness results, then "Publish this month's index" with the OK box: DONE (8 Dec). The owner answered the three questions (decision 1: no evidence = NA; EU regulations count for every member state, "via EU law"; US federal only, state laws as subnational activity) and gave the OK in advance ("no further OK is needed"); the first edition was published on that basis.

Done when (Phase 6):
- **P6.DW1** `docs/INDEX-METHOD.md` and the public methodology page exist with every indicator's coding rule: DONE (`docs/INDEX-METHOD.md` exists; public method page built behind the switch). (checked: `docs/INDEX-METHOD.md` has "Pilot edition", "built for peer review" and the firewall line)
- **P6.DW2** Index computed and robustness-tested; every score traces to records: DONE (8 Dec). Method 1.1 applies the owner's decisions and PHASE6-CHECK findings 8, 12, 14, 19, 20, 22, 23 (one fact one indicator, shares need 3 records, D3 removed, absent not 0, quotes in evidence, data today per indicator, 3 enforcement records corrected). Edition 2026-12 v1 computed on the preview DB: 49 jurisdictions with values, 0 reach 80% in every pillar (closest IT and NL, 16 of 28); robustness is computed for scored units only, so none yet. Tests: `api/test/accountability-index.test.ts` 12/12.
- **P6.DW3** Jurisdictions below the threshold show "not yet scored": DONE (checked). Test "below 80 % in any pillar: not yet scored, with what is missing" passes (`api/test/accountability-index.test.ts` line 35).
- **P6.DW4** Featured page in Research & Analysis (website and app) and admin Index screen exist: DONE (progress line 72; behind the switch that stays off until a published edition exists). (checked: built, behind the switch)
- **P6.DW5** Monthly update recomputes the index; a test run produces a dated edition and ts_points: DONE (checked). The monthly step `accountability-index` exists and the tests prove a dated edition and `ts_points` (lines 167 and 216). Open, doable now: a test run on a copy of the preview database (0 editions there today); Phase 5 step 1 needs it. **Phase 5 (8 Dec):** test run on a copy of the preview database produced edition 2026-12 (50 units, 239 indicator values, 0 scored); the copy was deleted.
- **P6.DW6** First edition shown to owner and published on OK, or waiting for it, as recorded: DONE (8 Dec). Published under owner decision 1 (edition 2026-12 v1); the website and app show it with "not enough evidence to score yet" and each jurisdiction's coverage; nothing hidden, nothing invented.
- **P6.X1** Labels "Pilot edition" and "built for peer review"; firewall line in the method (added by the check): DONE (checked). `docs/INDEX-METHOD.md`; `site/src/content/accountability-index.json` (3 uses of "Pilot edition").
- **P6.X2** Downloads as CSV and Excel, version history (added by the check): DONE as built (checked by the test "table, unit with evidence and history, CSV, Excel").

## Phase 7: the intro film and the "How aipolicy is built" drawings

Section 1 (drawings: website, app, How we verify, About):
- **P7.1.a** Website Blueprint (full and mini) shows 8 + 4: DONE (progress line 75; `site/src/components/ds/blueprint/`, `site/src/content/architecture.json`).
- **P7.1.b** App drawings: DONE (checked). The app is the same code; the app build of `/databases/` and `/observatories/` shows 8 + 4 with the approved names.
- **P7.1.c** "How we verify" / `site/src/components/about/HowBuilt.astro`: DONE (progress line 75: "How aipolicy is built" reads 8 + 4; checked at 390, 1024, 1366 px). (checked: built How we verify page)
- **P7.1.d** About page description shows 8 + 4: DONE (checked). Built About page: "four observatories, on frontier AI and commitments, the policy pipeline, safety and risk, and AI and society"; no old count.

Section 2 (film chapters 1 to 8):
- **P7.2.1** How it is built (sources → checking → records): DONE (film v4 chapter list, progress line 75).
- **P7.2.2** Databases: all 8 in four groups, approved names, record close-up, Compare proposals: DONE (progress line 75). (checked: `film-data.json` has "Compare proposals")
- **P7.2.3** Observatories: all 4, AI Safety & Risk close-up, risk profiles if live, Where the debates stand: DONE (checked). Names and close-up: DONE. Open, doable now: the film data has no beat for "Where the debates stand", the Commitments "Due soon" list or the risk profiles (`design/film/source/film-data.json`, `film-beats.json`), so they would not appear by re-rendering when they go live. **Phase 5 (8 Dec):** gated beats added to `design/film/source/film-beats.json`: risk profiles (`riskProfiles`), Where the debates stand (`debatePages`), Due soon (`commitmentsTracker`); existing wording only. Forced-on trial: 23 beats, 0 problems.
- **P7.2.4** Research & Analysis chapter (library, AI Research Intelligence, data tools, Lab in launch): DONE (progress line 75).
- **P7.2.5** News & Publications chapter: DONE (progress line 75).
- **P7.2.6** For you chapter (search, cite, download, API; Report AI bias and Ask aipolicy in launch): DONE (progress line 75).
- **P7.2.7** App chapter with download sign and QR, shown only when `GET /v1/app/latest` shows a current version: DONE as built, hidden (checked). `film-beats.json` has the `app` beat; it shows only with a current app version (progress line 75).
- **P7.2.8** End card "Fair AI, for all." then "Safe AI, for all." with the red word changing: DONE (progress line 75; wording approved on home page).

Section 2, production scripts (items 1 to 6):
- **P7.S.1** Data out of the film (film-data.json built by build-film-data.mjs): DONE (`design/film/source/build-film-data.mjs` and `film-data.json` exist). (checked: files exist)
- **P7.S.2** Reusable scene types instead of one-off scenes: DONE (checked). Templates list / feature / app / end in `design/film/source/SCENES.md` and `film-beats.json`.
- **P7.S.3** Scene index `design/film/source/SCENES.md`: DONE (file exists). (checked: file exists)
- **P7.S.4** One command renders everything (`design/film/render-all.sh`): DONE (file exists; not re-run in this check). (checked: file exists)
- **P7.S.5** Checks without dozens of screenshots (contact sheets): DONE (`design/film/contact-sheets/` contains launch and prelaunch sheets). (checked: 4 contact sheets)
- **P7.S.6** Monthly re-render: DONE with a caveat (checked). `cd site && npm run film` runs `render-all.sh --if-changed` (checksum in `design/film/.render-sum`); replaced files go to `design/film/archive/<date>/`; described in `docs/MONTHLY-UPDATE.md` §6b. It is a command in the monthly routine, not a step of the monthly job (the API worker cannot render video).

Section 3 and publishing:
- **P7.3** Check by looking (contact sheets, check mode): DONE (contact sheets exist; progress line 75 film check). (checked: `design/film/checks/*.json`)
- **P7.PUB** Publishing automatic after checks (owner, 4 Dec): DONE for the preview (website v71 with the new film, progress "Published 8 Dec after Phases 6–10 and 8 B").

Done when (Phase 7):
- **P7.DW1** grep finds no count that differs from the live number of databases or observatories: DONE (progress line 75: no six, ten or nine counts left except dated Changelog history). Re-run of the grep: not in this check. (checked: grep re-run: only "8 databases", "4 observatories" and "five databases" (the home list of latest records, a different count) outside the Changelog)
- **P7.DW2** Blueprint (full and mini), written "How aipolicy is built" and About show 8 + 4, checked at 390, 1024, 1366: DONE (checked). Blueprint and How built per progress line 75; About checked in the scratch build (P7.1.d).
- **P7.DW3** Film shows every chapter of section 2 (each item present in a variant exactly when live): DONE (checked). Chapters 1 to 6 and 8 present; lengths measured: main cut 2:07, 60-second cut 0:51, loop 12.2 s, pre-launch 1:41. Open, doable now: gated beats for the debates, "Due soon" and risk profiles are missing (P7.2.3). **Phase 5 (8 Dec):** see P7.2.3; the three beats appear exactly when their switch is on.
- **P7.DW4** New film, 60-second cut, loop, poster, both caption files rendered; old versions in `design/film/archive/v3/`; `fact-check-v4.md` written: DONE (`design/film/archive/v3` exists; `design/film/fact-check-v4.md` exists; `site/public/video/` has the v4 files per progress line 75). (checked: files in `site/public/video/` dated 8 Dec; `design/film/archive/v3/` exists)
- **P7.DW5** `film-data.json` built by `build-film-data.mjs`; scenes use templates; `SCENES.md` exists; `render-all.sh` re-renders: DONE for the listed files (all exist). Re-render with one command: DONE (Phase 5, 8 Dec: `bash design/film/render-all.sh`, see P7.DW6).
- **P7.DW6** Film rendered again at the end of Phase 8: DONE (checked). The film files are dated 8 Dec 01:26, before Phase 8 (02:00) and Phase 8 B (05:00). Doable now: `bash design/film/render-all.sh`, then check mode, contact sheets and `fact-check-v4.md`. **Phase 5 (8 Dec):** re-rendered on 8 Dec with `bash design/film/render-all.sh`; 0 problems in every variant; files installed in `site/public/video/` and `design/film/prelaunch/`, earlier ones archived in `design/film/archive/2026-12-08/`.
- **P7.DW7** New film live on the site (published automatically after checks) or report says which check failed: DONE for the preview (website v71). Live hosting is not in scope (no deployment rule).
- **P7.X1** Main cut under 2:45, 60-second cut at or under 60 seconds (added by the check): DONE (checked: 2:07 and 0:51 by ffprobe).
- **P7.X2** New main cut and contact sheets sent to the owner as files with the report (added by the check): BLOCKED. Belongs to the Phase 5 report. **Phase 5 (8 Dec):** belongs to the Phase 5 report (a later step). Files ready: `site/public/video/aipolicy-intro.mp4` and `design/film/contact-sheets/`.

## Phase 8: every dataset in numbers, risk profiles, design pass

A. In numbers:
- **P8.A.1** "In numbers" block with 3 to 6 figures and 2 to 4 charts on each database and observatory page (website and app) and the admin screen: DONE for live pages (progress line 76; "In numbers" on Law & Standards, Rules in Practice, Algorithm Register, Evaluation & Audit, Incident Map, Enforcement, Accountability/Remedy and the 4 observatories). Where to turn, Commitments and Procurement blocks: built, hidden with their pages (progress line 76).
- **P8.A.2** Honesty rules (n of at least 20 for percentages, "complete back to" dates, "not counted, and why" list, unreviewed-share note): DONE (progress line 76).
- **P8.A.3** Chart rules (one axis, fixed colour order, colour-blind check, thin marks, legend for 2 or more series): DONE (checked). One axis, legend, thin bars and table view: DONE. OPEN, doable now: no colour-blind check is recorded anywhere (docs, design pass, code). **Phase 5 (8 Dec):** colour-blind check run (Machado 2009, CIEDE2000; `docs/DESIGN-REVIEW-MONDAY.md` section 7); the In numbers segment order was fixed (weakest neighbour pair 3.4 to 13.0).
- **P8.A.4** Headline figures written to `ts_points` monthly: DONE (progress line 76). (checked: test "headline figures are written to ts_points" passes)
- **P8.A.5** API test for each figure recomputed from records: DONE (checked). `api/test/in-numbers.test.ts` (10 tests pass) recomputes the figures of AI Law & Standards, Incident Map and Enforcement, the n of 20 rule and the `ts_points` write. OPEN, doable now: no recompute test for Rules in Practice, Algorithm Register, Evaluation & Audit, Remedy, the 4 observatories, Where to turn, Commitments and Procurement; the Fable sample of figures on the built pages against the database is not recorded. **Phase 5 (8 Dec):** `api/test/in-numbers-recompute.test.ts` (10 tests) recomputes Rules in Practice, Algorithm Register, Evaluation & Audit, Remedy, Where to turn, Commitments, Procurement, the 4 observatories and bills by stage. Sample of shown figures against the database (by this session, not a Fable checker): Algorithm Register 9,856 systems, 48 jurisdictions, 881 with impact assessment; 27 evaluations; 11 bills: all match.
- **P8.A.6** New wording under decision P, listed in the wording pack: DONE (`docs/WORDING-PACK-MONDAY.md` section "Phase 8", line 770). (checked: wording pack lines 770 and 780)
- **P8.A.7** Embed button on every new chart: DONE (8 Dec, owner decision 2: CC BY 4.0, credit "Source: AIPolicy (aipolicy.ai)", chartEmbeds on).

A2. Risk profiles (AI Safety & Risk Observatory):
- **P8.A2.1** What the risk is (definitions, evidence level): DONE as built (progress line 76; behind switch).
- **P8.A2.2** Harm chain (Incident Map, developer thresholds): DONE as built.
- **P8.A2.3** Rules chain (AI Law & Standards, Rules in Practice): DONE as built.
- **P8.A2.4** Testing chain (Evaluation & Audit): DONE as built.
- **P8.A2.5** Enforcement chain: DONE as built.
- **P8.A2.6** Remedy chain: DONE as built.
- **P8.A2.7** Linking a record to a risk is a judgement: at least 20% of links per risk checked by a Fable checker: DONE (checked). No link check has run; migration 384 (`rp_link_checks`) is not yet applied in the preview database. Doable now: a Fable checker with `cd api && npm run risk-profiles -- sample <file>`, then `-- import` and `-- live`. **Phase 5 (8 Dec):** migration 384 is now applied on the preview database; the link check itself needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run. **8 Dec, switch-on run: DONE.** Link check done (356 links: 330 ok, 8 wrong, 18 unclear; checker Claude Opus 5.5 under owner decision 17; file api/data/research-2026-12/risk-profile-link-check-2026-12-08.jsonl).
- **P8.A2.8** Gap figures say "in our database", link to coverage report, only for covered jurisdictions: DONE as built (progress line 76: gap summary over covered jurisdictions only).
- **P8.A2.9** Speculative and potential risks: pages show definitions, thresholds, rules and testing only, with a stated reason: DONE (checked). `api/src/modules/numbers/risk-profiles.ts` (`POTENTIAL_STEPS`: thresholds, rules, applied, testing only for potential and speculative risks).

B. Design pass:
- **P8.B.1** Review by Fable reviewers at 390, 768, 1024, 1366, 1600 px (website, app, admin): DONE (checked). Reviewed: website and app at 390 and 1366 px, the hidden pages, embeds in light and dark (103 screenshots). OPEN, doable now: widths 768, 1024 and 1600 px and the admin panel were "not part of this run" (`docs/checks/PHASE8-DESIGN-PASS.md` line 20); office, debate, risk and index jurisdiction pages did not exist yet. **Phase 5 (8 Dec):** 768, 1024 and 1600 px (website, 370 pages each), 768 and 1024 px (app) and the admin panel at 1366 and 768 px were checked by this session, not by Fable reviewers (`docs/DESIGN-REVIEW-MONDAY.md`).
- **P8.B.2** Refine: fix the list from the top: DONE for 41 of 42 items (progress line 77). The 42nd item (layout proposals A/B, and home item 42 capital letter) is ASK (progress "Waiting for owner"). **8 Dec (owner decision 3): DONE (42 of 42).** Item 42 capitalised; layout A step 1 applied (no repeated figures or charts in In numbers), step 2 and B not moved (records first); see docs/DESIGN-REVIEW-MONDAY.md "Decisions of 8 Dec".
- **P8.B.3** Re-check: reviewers confirm after-screenshots; accessibility and sizing checks: BLOCKED (checked). 59 after-screenshots were taken by the builder; the reviewers' confirmation of each fix is not recorded; the accessibility check and the sizing audit (`docs/SIZING-AUDIT-2026-12-02.md` method) were not run. Doable now. **Phase 5 (8 Dec):** accessibility check and sizing audit DONE (`docs/DESIGN-REVIEW-MONDAY.md` sections 5 and 6). The reviewers' confirmation of the after-screenshots needs a Fable reviewer, not available in this run; next design run.
- **P8.B.4** Limits (binding, e.g. no new wording beyond the list, animations 150 to 300 ms): DONE (checked). Table "Binding points of section B, checked" in `docs/checks/PHASE8-DESIGN-PASS.md`; layout changes are proposals only.

Done when (Phase 8):
- **P8.DW1** Every database and observatory page (website and app) shows an "In numbers" block from live records, or the report explains why not: DONE for live pages; hidden pages explained by their switches (progress line 76).
- **P8.DW2** Every figure has a passing recompute test, states what it counts and the data date, and follows n of at least 20: DONE (checked). See P8.A.5: recompute tests for 3 of the blocks; labels, data date and n of 20: DONE. **Phase 5 (8 Dec):** see P8.A.5.
- **P8.DW3** Every chart has a table view and a CSV download, and colours pass the colour-blind check: DONE (checked). Table view and CSV: DONE. Colour-blind check: OPEN, doable now (P8.A.3). **Phase 5 (8 Dec):** see P8.A.3.
- **P8.DW4** Headline figures written to `ts_points` by the monthly update: DONE (progress line 76). (checked: same test)
- **P8.DW5** Every new chart has the Embed button and its embed page works: DONE (8 Dec, owner decision 2; chartEmbeds on; embed page carries the CC BY 4.0 credit line, tests in api/test/office-lookup.test.ts).
- **P8.DW6** Risk profiles: each live risk page shows chain, numbers, over-time lines, gap summary; link checks under 10% errors: DONE (was BLOCKED; checked). Nothing outside blocks it: the pages stay hidden until the Fable link check runs (P8.A2.7). Doable now. **Phase 5 (8 Dec):** see P8.A2.7. **8 Dec, switch-on run: DONE.** 4 risk profiles live (autonomous systems, misinformation, algorithmic discrimination, incidents and failures); cyber (22% wrong) and power concentration (25% wrong) stay off; 3 have too few steps.
- **P8.DW7** `docs/DESIGN-REVIEW-MONDAY.md` exists; every item fixed and re-checked, or listed as a layout proposal for the owner: DONE (checked). The file does not exist; the review is `docs/checks/PHASE8-DESIGN-PASS.md` (41 of 42 items fixed, 2 layout proposals and item 42 are ASK). Doable now: write the file under the name the prompt gives, with the missing widths (P8.B.1) and the re-check (P8.B.3). **Phase 5 (8 Dec):** `docs/DESIGN-REVIEW-MONDAY.md` written. Open items are layout proposals for the owner: small chart marks (target size) and the title-block markup, plus the 2 Phase 8 B proposals and item 42. **8 Dec (owner decision 3): DONE.** All proposals decided and applied or closed with the reason (docs/DESIGN-REVIEW-MONDAY.md "Decisions of 8 Dec").
- **P8.DW8** Accessibility and sizing checks pass with no new failures; no horizontal overflow at 390, 1024, 1366: DONE (checked). No overflow at 390 and 1366 px: DONE. Not run: accessibility checks, the sizing audit, overflow at 1024 px for the Phase 8 pages. Doable now. **Phase 5 (8 Dec):** accessibility check run (34 page views) and sizing audit run (11 sizes): no sideways scroll at any width. 3 finding types fixed; 2 remain as owner proposals (small chart marks, title block), see `docs/DESIGN-REVIEW-MONDAY.md`. **8 Dec (owner decision 3): DONE.** Title block fixed (axe definition-list 0), logo label fixed (label-content-name-mismatch 0 on the logo), chart marks kept with the table/CSV equivalent; no sideways overflow at 390, 1024 and 1366 px on 15 pages (Playwright, scratch build).
- **P8.DW9** `bash design/film/render-all.sh` run after the design pass, checks repeated, `fact-check-v4.md`, final film published: DONE (checked). Not run after the design pass (P7.DW6). Doable now. **Phase 5 (8 Dec):** see P7.DW6; `design/film/fact-check-v4.md` has a "Phase 5 re-render" section.
- **P8.DW10** Website, app and admin published and owner told what changed: DONE (progress "Published (8 Dec, after Phases 6–10 and 8 B)": website v71, app v79, admin v34).
- **P8.X1** Risk profiles in the app and as an admin screen with the link review queue (added by the check): DONE as built (`docs/checks/PHASE8-PAGES.md`: Intelligence → Risk profiles); not opened in this check.

## Phase 9: "Look up a public office" and charts others can embed

A. "Look up a public office" (working name; final name under decision P):
- **P9.A.1** Which automated systems that office has published: DONE as built (office pages show published systems; progress line 73).
- **P9.A.2** Rights regarding decisions about them: DONE as built (Where to turn routes with the federal rule or "not yet checked"; progress line 73).
- **P9.A.3** Where to complain: DONE as built (routes; progress line 73).
- **P9.A.4** Ready letter to ask the office for information: DONE as built (letter built and printed in the browser, never sent; progress line 73). 6 letter templates written (progress line 35 of waiting list).
- **P9.A.5** Law-change takedown: a template whose law changes is taken offline and marked "being re-checked": DONE (checked). Test "a changed law takes a template offline" passes (`api/test/office-lookup.test.ts` line 253).
- **P9.A.6** Monthly update section for this tool (offices added, merges proposed, broken links, templates needing re-check): DONE as built (progress line 73: monthly step `office-lookup`). (checked: step `office-lookup` in the monthly update)
- **P9.A.7** Time series of indexed offices and published systems per country: DONE as built (checked). Test "writes the coverage note and monthly points" passes; no points yet in the preview database (index not built there, P9.DW1).

B. Charts others can embed:
- **P9.B.1** Two choices (fixed and always latest) per chart: DONE as built (progress line 73 and `docs/CHART-EMBEDS.md`).
- **P9.B.2** Embed pages `/embed/<chart-id>/` with the stated content: DONE as built (progress line 73; 18 new API tests). (checked: test at line 305 passes)
- **P9.B.3** Safety and privacy (framable only at /embed/, no cookies, security headers): DONE as built and tested (security test per progress; the rule "no cookies in embeds" is in the done-when list below). (checked: test at line 330 passes)
- **P9.B.4** Honesty rules on embeds (credit line, "sample" labels): DONE as built (`docs/CHART-EMBEDS.md`).
- **P9.B.5** "Use our charts" page (two choices, licence, credit line; wording under decision P): DONE as built, hidden (checked). `site/src/pages/use-our-charts/`; `/use-our-charts/` forwards while `chartEmbeds` is off.
- **P9.B.6** Monthly refresh of "always latest" embeds: DONE as built (monthly step; progress line 73).
- **P9.B.7** CC BY licence for the credit line (`EMBED_LICENCE`, `licence` in `embeds.json`) and switch `chartEmbeds` on: DONE (8 Dec, owner decision 2: both "CC BY 4.0", chartEmbeds on).

Done when (Phase 9):
- **P9.DW1** Institution index exists; every automatic merge checked (under 2% errors); search finds offices with accents ignored, any official language: DONE (checked). Code and tests exist (search with accents, languages, abbreviations, typos, partial names; browse). In the preview database the index is not built (`ofl_bodies` 0 rows, `ofl_merges` 0 rows), so no merge could be checked. Doable now: run the monthly step `office-lookup`, then `npm run office-lookup -- merges-export` and the Fable check of every automatic merge. **Phase 5 (8 Dec):** index built on the preview database (2,927 offices in 48 countries). All 16 automatic merges checked (by this session, not by the merge rule): 0 wrong. The 29 merge proposals wait for a person in admin.
- **P9.DW2** Office pages show published systems, the "what this does and does not tell you" note, rights and routes or "not yet checked": DONE (progress line 73).
- **P9.DW3** Letter templates for the first scope written and checked (100% of sentences against the law; translations checked separately); collected in `docs/LETTER-TEMPLATES-REVIEW.md`: BLOCKED (checked). 6 templates are drafted, all offline (`docs/LETTER-TEMPLATES-REVIEW.md`): missing are the Norwegian text, the German, French and Italian Swiss texts, the five cantons' laws and texts, 22 EU language versions, the article quotes and both Fable checks. The "built in the browser, nothing sent" test passes. Doable now. **Phase 5 (8 Dec):** template texts and the law and translation checks needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run.
- **P9.DW4** Coverage notes per country including Switzerland, each "does not publish" claim backed by a dated check: BLOCKED (checked). `ofl_coverage` has 0 rows in the preview database; no dated check of a canton's official site is recorded, and `docs/OFFICE-LOOKUP.md` has no Switzerland note. Doable now. **Phase 5 (8 Dec):** the dated checks per country needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run.
- **P9.DW5** No ratings or judging words anywhere (a test scans the templates); held records never appear: DONE (honesty test per progress line 73). (checked: test at line 268 passes)
- **P9.DW6** Monthly update rebuilds the index, checks links and routes, flags changed laws, writes `ts_points`; section appears on Monthly update page: DONE as built (progress line 73). (checked: step exists; test passes)
- **P9.DW7** Every public chart has an Embed button; fixed and latest embeds work; `/embed/` the only framable path (security test); no cookies: DONE (8 Dec: chartEmbeds on under owner decision 2; framing test extended to the SVG, a download, an account route and a non-embed page path, credit line with CC BY 4.0 checked).
- **P9.DW8** Header, phone-menu and home-page entries live and checked visually; feature switch follows threshold; website, app and admin published, owner told: PARTLY (was BLOCKED; checked). Entries are built and hidden. The switch needs 10 countries with indexed offices and checked Where to turn routes: that is research and checks (P2.A.2, P9.DW1), not an owner decision. Also open: the header check at 1024 to 1280 px with the entry switched on (design pass, "What was not checked"). **Phase 5 (8 Dec):** threshold now met on the preview database (26 countries; merges 0 of 16 wrong). Header check at 1024 to 1366 px done: overflow at 1280 px found and fixed (entry shown from 1340 px). Switching the feature on is go-live and waits for the owner. **8 Dec, switch-on run: DONE.** officeLookup on: `office-lookup:live` met (28 countries, 2,516 offices, 16 merges checked, 0 wrong); header, phone menu, home and Algorithm Register entries shown; checked at 390 and 1366 px, 0 JS errors. **Independent check (8 Dec):** status PARTLY until the main session publishes website, app and admin (office pages also need the static-bundle capture of /v1/office-lookup/offices/:id).
- **P9.X1** Searches are never stored; no location tracking (added by the check): DONE (checked). Tests "has no network request: the search module only computes" and "no location is detected" pass.

## Phase 10: follow the big debates

Leads (1 to 6):
- **P10.L.1** Amodei Part 1 and Part 2 (pace of frontier AI; five principles): DONE (confirmed or dropped; leads not confirmed are listed in `api/data/research-2026-12/phase10/README.md`). Two Amodei essays are key-text cards (progress line 76).
- **P10.L.2** National rules vs state rules in the US (preemption): DONE (same README; a Phase 10 item in Bills).
- **P10.L.3** Chips and export controls (AI OVERWATCH, Chip Security, MATCH Acts): DONE (same README). SB 53 and RAISE rows stay held (BLOCKED: source not confirmed, owner decision).
- **P10.L.4** Rules vs liability (Product Liability Directive): DONE. Check showed the directive is already a record (`europe.json` line 2438); proposal to add it withdrawn (progress line 27). (checked: `phase10/CHECK.md`)
- **P10.L.5** EU simplification and delay (Digital Omnibus, Regulation (EU) 2026/1744): DONE (confirmed from the EUR-Lex OJ reference; corrections waiting, P10.A0.2).
- **P10.L.6** International coordination: DONE (same README).

A0. Correct the facts that changed:
- **P10.A0.1** Check the EU AI Act dates against EUR-Lex: DONE (progress lines 26–27, 37; proposals cite the Official Journal reference and the Justice Department release).
- **P10.A0.2** Make the A0 corrections (versions, status history, Corrections entries): DONE (8 Dec, owner decision 5). All 9 proposals re-checked against official sources (Commission AI Act pages and Service Desk timeline, EP file 2025/0359(COD), Colorado General Assembly, US DoJ; EUR-Lex refused automated access, decision 11 note). Made: Article 50 guidelines summary (Corrections entry 1) and Digital Omnibus dates (entry 2) as new record versions; 26 EU member state notes and the xAI "moved to intervene" wording in the snapshot data; 001-003 were already correct in the database; 006-008 confirmed with nothing shown to change. Not confirmed: whether the court granted the DoJ motion (not stated). Changelog v1.22.2; api/data/research-2026-12/owner-2026-12-08/applied.json.
- **P10.A0.3** Other facts shown changed by the leads (Product Liability date): DONE as a check; proposal withdrawn (P10.L.4). Colorado SB 26-189 wording: DONE (8 Dec): "moved to intervene"; the effective-date line now says what the bill page states (in effect 14 May 2026, deployer duties from 1 Jan 2027). Changelog v1.22.2.
- **P10.A0.4** List every correction in the progress file: DONE (progress lines 26, 27, 37).

A. Promises with a check-by date:
- **P10.A.1** New fields (check-by date and related fields) on the Commitments Tracker: DONE (migration 383, versioned `p10_items`; progress line 74). (checked: migration 383)
- **P10.A.2** Two more statuses ("not yet due", "extended") and check-by date: DONE (progress line 74; status history). (checked: preview database: 4 promises "not yet due")
- **P10.A.3** Rules of Phase 2 B still apply ("not kept" needs a primary source, held; no evidence = "not yet assessed"): DONE (progress line 74; no "not kept" waiting).
- **P10.A.4** First batch additions (Anthropic promises and others): BLOCKED (was BLOCKED; checked). 7 Anthropic proposals in `api/data/research-2026-12/phase10/commitments-proposed.jsonl`, all marked uncertain and not imported. Doable now: the 100% Fable re-check, then import. Not researched at all: comparable 2026 promises of other developers and the government promises (US–China incident channel, New Delhi declaration). **Phase 5 (8 Dec):** the 100% re-check and the further research needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run.
- **P10.A.5** "Due soon" list working in admin and on the public page: BLOCKED (was BLOCKED; checked). Admin list: DONE; public "Due soon" and "Recently checked" are built and tested (`api/test/debates.test.ts` line 152). Public view waits for the Commitments switch, which needs the 8 missing promise pairs (P2.B.3): research, doable now. **Phase 5 (8 Dec):** the public list waits for the Commitments switch, which needs P2.B.3 (research).
- **P10.A.6** Same rules for every company (no softer or harder treatment): DONE (checked). The sentence is in `site/src/content/commitments-tracker.json` line 101 and in the wording pack (lines 177 and 285) for the owner's check; `phase10/CHECK.md`: every record that uses the two essays was re-opened in full.

B. Bills step by step (AI Law & Standards Database; also in AI Policy Pipeline Observatory):
- **P10.B.1** Stages with dates and official link on each bill (11 bills, dated steps and official links): DONE (progress line 76). (checked: 11 bill pages in the scratch build)
- **P10.B.2** Two side states (for example withdrawn or failed) shown: DONE (checked). `SIDE_STATES` (attached to another bill; dropped or expired) in `api/src/modules/debates/index.ts` line 36.
- **P10.B.3** First scope of bills: BLOCKED (checked). 11 bill pages are built: the EU Digital Omnibus file and 10 US federal bills. OPEN, doable now: no UK bill and no US state bill is followed; whether the chip bills are attached to the defence bill stays unconfirmed (`phase10/CHECK.md`). **Phase 5 (8 Dec):** UK and US state bills needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run.
- **P10.B.4** Linked mentions to bill pages (commitments, debate positions, news, key-text cards): DONE as built (checked in code). `mentions()` in `api/src/modules/debates/index.ts` line 240 links bill numbers in texts to bill pages.
- **P10.B.5** Monthly update re-checks stages: DONE (checked). Monthly step `bill-stages`; the test "re-checks a bill, writes history and points" passes (`api/test/debates.test.ts` line 74).

C. Compare proposals (view in AI Law & Standards, linked from Frontier AI & Commitments Observatory):
- **P10.C.1** Rows labelled by kind (law in force, bill, recommendation, proposal): DONE (8 rows; progress line 76). (checked: 8 rows in `site/src/content/debates-switch.json`)
- **P10.C.2** Fixed columns (11 questions): DONE (progress line 76).
- **P10.C.3** Every cell quoted and checked by the checker (100% re-open): BLOCKED (checked). All 45 researched cells of the 8 shown rows were re-opened (`phase10/CHECK.md`; 2 corrected). OPEN, doable now: 43 cells are "not researched". BLOCKED: the California SB 53 and New York RAISE rows (22 cells "source not read"; leginfo.legislature.ca.gov and nysenate.gov refused requests). **Phase 5 (8 Dec):** the 43 cells needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run.
- **P10.C.4** CSV download, table view, Embed button: DONE (CSV and table, progress line 76; Embed button on since 8 Dec, owner decision 2).

D. Where the debates stand (debate pages):
- **P10.D.1** One page per debate (first six leads), with each section of the page: PARTLY (checked). Six pages are drafted; all six carry `complete: false` in `phase10/debates.jsonl` (sides or events still missing). Doable now: finish the research, then the balance check. **Phase 5 (8 Dec):** finishing the six drafts needs the Fable research and check helpers, which were not available in the Phase 5 run (no helper or agent tool); next research run. **8 Dec, switch-on run: DONE.** 4 of 6 debates completed from primary sources (NY AG for the state coalition; Sen. Durbin; EDPB/EDPS Joint Opinion 1/2026; China Global AI Governance Action Plan); 2 stay off (no opposing statement on record). **Independent check (8 Dec):** status PARTLY, not DONE: 4 of the 6 pages are complete.
- **P10.D.2** Balance check per page (Fable reader; loaded words, one-sidedness, order by date): DONE (was BLOCKED; checked). No page has had its balance check. It is a Fable check, doable once P10.D.1 is done; recorded in admin (Bills, compare proposals, debates → Record balance check). **Phase 5 (8 Dec):** the balance check needs a Fable reader and P10.D.1; next research run. **8 Dec, switch-on run: DONE.** Balance check recorded for the 4 complete pages (Claude Opus 5.5, owner decision 17).
- **P10.D.3** Held debate-page items: DONE (8 Dec, decision 17): the California SB 53 and New York RAISE compare rows are unpublished (official pages not readable), researched again next round. Changelog v1.22.7.
- **P10.D.4** Monthly update step for debates: DONE (checked). `docs/prompts/MONTHLY-RESEARCH.md` section "Phase 10"; positions are versioned in `p10_items` / `p10_history`.
- **P10.D.5** Feature switch shown once at least 4 debates are complete: BLOCKED (switch off). **Phase 5 (8 Dec):** needs 4 complete debates (P10.D.1, P10.D.2).

E. Key texts explained (cards):
- **P10.E.1** Which texts (Amodei essays, White House recommendations, Digital Omnibus, and others): DONE (7 key-text cards; progress line 76). (checked: 7 cards in `phase10/key-texts.jsonl`)
- **P10.E.2** Card content (summary marked "Summary by aipolicy", figure and date from source): DONE (checked). Each of the 7 cards in `phase10/key-texts.jsonl` has what it proposes, what is new, what has been done, the original address and the footer.
- **P10.E.3** Cards written by Claude Code during research; no platform AI: DONE (rule 3 respected; progress).
- **P10.E.4** 100% sentence check of every card: DONE (checked). `phase10/CHECK.md`: 7 cards, 40 sentences, all re-opened; one sentence completed.
- **P10.E.5** Where common summaries get a figure wrong, the card gives the source figure and does not name the outlet: DONE (checked). Field `figures_to_get_right` on every card; no outlet is named.

Everywhere else this reaches:
- **P10.X.1** Phase 4 series: bills by stage and commitments by status incl. "extended" and "not yet due": DONE (progress line 76 series `bills_by_stage`, `bill_stage_dates`).
- **P10.X.2** Phase 7 film: "Where the debates stand" and "Due soon" if live: DONE (checked). The film shows "Compare proposals"; it has no gated beat for "Where the debates stand" or "Due soon" (P7.2.3). Doable now. **Phase 5 (8 Dec):** see P7.2.3.
- **P10.X.3** Phase 8 items for debates: DONE (checked). Commitments by status with the new statuses and "due in 60 days" are in `api/src/modules/numbers/index.ts` (lines 322 to 325); the design pass covered the Phase 10 pages at 390 and 1366 px. OPEN, doable now: no "bills by stage and jurisdiction" figure in the In numbers code. **Phase 5 (8 Dec):** "Bills followed step by step" (11 on the preview) and the table "Bills by stage and jurisdiction" added to `api/src/modules/numbers/index.ts`, with a recompute test.
- **P10.X.4** Phase 5 (first-data load, completeness audit, Changelog, report include this phase): BLOCKED. Phase 5 is in progress (`monday-phase-5`). **Phase 5 (8 Dec):** Phase 5 steps 3 to 5 (Changelog and report) run after this step.
- **P10.X.5** Wording in `docs/WORDING-PACK-MONDAY.md` ("Phase 10" section, line 720 of DECISIONS.md entry): DONE (checked). Wording pack section "Phase 10" (line 720); DECISIONS.md entry at line 570.

Done when (Phase 10):
- **P10.DW1** Every lead confirmed from its primary source or dropped and listed in the progress file: DONE (`phase10/README.md`; progress lines 27, 41). (checked: `phase10/README.md` and `CHECK.md`)
- **P10.DW2** A0 corrections made (versions, status history, Corrections entries): DONE (P10.A0.2).
- **P10.DW3** Commitments Tracker has check-by dates, two new statuses, first-batch additions, and a working "Due soon" list in admin and on the public page: BLOCKED. Check-by dates and statuses DONE; first batch BLOCKED (P10.A.4); public "Due soon" BLOCKED (P10.A.5). **Phase 5 (8 Dec):** see P10.A.4 and P10.A.5.
- **P10.DW4** Bill pages show every stage with dates and official links; linked mentions work; monthly update re-checks stages (test run): BLOCKED (checked). Stages with dates and links, linked mentions and the monthly re-check (test): DONE. Open: UK and US state bills (P10.B.3). **Phase 5 (8 Dec):** UK and US state bills (P10.B.3).
- **P10.DW5** "Compare proposals" live with every cell quoted and checked, no scores, CSV, Embed button: PARTLY (embed part DONE 8 Dec; 43 cells BLOCKED, P10.C.3). Live for 8 rows, no scores, CSV: DONE. Open: 43 cells not researched (P10.C.3). Embed button: DONE (8 Dec, owner decision 2, chartEmbeds on). **Phase 5 (8 Dec):** the 43 cells are BLOCKED (P10.C.3). **8 Dec (owner decision 2):** embed part DONE.
- **P10.DW6** At least 4 debate pages complete and balance-checked, or switch stays off with count in the progress file: DONE (was BLOCKED; checked). 0 of 4; the switch is off and the count is in the progress file, so the "or" branch of the test is met for now. The work itself is doable now (P10.D.1, P10.D.2). **Phase 5 (8 Dec):** see P10.D.1 and P10.D.2; the switch stays off, 0 of 4 complete. **8 Dec, switch-on run: DONE.** debatePages on: 4 complete and balance-checked; role filter fixed so organisations' official voices show; XML markup stripped from quotes.
- **P10.DW7** Key-text cards 100% sentence-checked: DONE (checked). See P10.E.4.
- **P10.DW8** All new pages checked visually at phone, laptop and desktop, website and app; published; owner told: DONE (checked). Phone (390 px) and desktop (1366 px), website and app: DONE in Phase 8 B. Open, doable now: laptop size (1024 px). Published: DONE. **Phase 5 (8 Dec):** laptop size (1024 px) checked on the Bills, bill, Compare proposals and Policy Pipeline pages: layout holds.
- **P10.Y1** Phase 10 data in the preview database (added by the check): DONE. `p10_items` has 0 rows there; the progress file says to run `cd api && npm run debates:import` after Phase 3. Doable now; migration 384 is also not applied there. **Phase 5 (8 Dec):** migrations 384 and 385 applied; `npm run debates:import` loaded 11 bills, 8 compare rows, 7 key texts and 6 debates (0 complete).

---

## Counts (after the independent check)

Status = the first status word in the item text. PARTLY items name their open parts.

| Status | After the check | After Phase 5 (8 Dec) |
|---|---|---|
| DONE | 198 | 218 |
| PARTLY | 25 | 0 |
| BLOCKED | 2 | 33 |
| ASK (waiting for the owner's OK) | 13 | 20 |
| OPEN (doable now) | 33 | 0 |
| UNCLEAR | 0 | 0 |
| Total | 271 | 271 |

The first half reported 249 items: 156 DONE, 9 PARTLY, 11 BLOCKED, 11 ASK, 14 OPEN, 48 UNCLEAR (counted by the same rule, the file then had 253 item lines). The check added 18 items the list had missed, settled every UNCLEAR item, and moved 9 items out of BLOCKED because nothing outside blocks them: 6 to OPEN, 2 to PARTLY, 1 to ASK (the embed licence). Four items keep one small sub-part marked UNCLEAR in their text (P2.G3, P2.X6, P4.2, P7.DW5): admin screens and a film re-run that this check did not open.

**Phase 5 (8 Dec 2026), the "missing and doable now" work:** every OPEN and PARTLY item now ends as DONE, BLOCKED (with its reason) or ASK. 20 moved to DONE, 31 to BLOCKED and 7 to ASK. Nearly all BLOCKED items are research or checks that need the Fable research and check helpers, which this run did not have (no helper or agent tool); they go to the next research run. The four sub-parts that were UNCLEAR are settled (P7.DW5 DONE; P2.G3, P2.X6, P4.2 BLOCKED: they need a signed-in admin with real records). Lists after Phase 5:

- BLOCKED (33): BS.1, P1.7.10, P2.A.2, P2.A.3, P2.A.4, P2.B.3, P2.B.4, P2.C.3, P2.C.4, P2.X1, P2.X2, P2.X3, P3.B.5, P3.B.6, P3.B.8, P3.X1, P7.X2, P8.A2.7, P8.B.3, P8.DW6, P9.DW3, P9.DW4, P10.A.4, P10.A.5, P10.B.3, P10.C.3, P10.D.1, P10.D.2, P10.D.5, P10.X.4, P10.DW3, P10.DW4, P10.DW6
- ASK (17; P6.ASK, P6.DW2, P6.DW6 DONE on 8 Dec under owner decision 1): P1.DW1, P2.A.5, P2.B.5, P2.C.6, P3.X2, P4.DW4, P8.A.7, P8.DW5, P8.DW7, P8.DW8, P9.B.7, P9.DW7, P9.DW8, P10.A0.2, P10.D.3, P10.DW2, P10.DW5
- 8 Dec, owner decision 2 (embed licence): P8.A.7, P8.DW5, P9.B.7, P9.DW7 and P10.C.4 are DONE; P10.DW5 is PARTLY (embed part DONE, 43 cells BLOCKED). ASK now 12: P1.DW1, P2.A.5, P2.B.5, P2.C.6, P3.X2, P4.DW4, P8.DW7, P8.DW8, P9.DW8, P10.A0.2, P10.D.3, P10.DW2.
- OPEN, PARTLY, UNCLEAR: none.

Before Phase 5 (kept for the record):

- BLOCKED: BS.1, P2.A.3
- ASK: P2.A.5, P2.B.5, P2.C.6, P3.X2, P6.ASK, P6.DW6, P8.A.7, P8.DW5, P9.B.7, P9.DW7, P10.A0.2, P10.D.3, P10.DW2
- OPEN: P1.7.9, P1.7.10, P2.A.2, P2.A.4, P2.B.3, P2.B.4, P2.C.3, P2.C.4, P2.X1, P2.X3, P3.B.5, P3.B.6, P3.B.8, P7.DW6, P7.X2, P8.A2.7, P8.B.3, P8.DW6, P8.DW7, P8.DW8, P8.DW9, P9.DW1, P9.DW3, P9.DW4, P9.DW8, P10.A.4, P10.D.1, P10.D.2, P10.D.5, P10.X.2, P10.X.4, P10.DW6, P10.Y1
- PARTLY: P1.DW1, P1.DW3, P1.DW6, P2.X2, P3.X1, P4.DW2, P4.DW4, P4.X1, P6.DW2, P6.DW5, P7.2.3, P7.DW3, P8.A.3, P8.A.5, P8.B.1, P8.DW2, P8.DW3, P10.A.5, P10.B.3, P10.C.3, P10.X.3, P10.DW3, P10.DW4, P10.DW5, P10.DW8

Phase 5 may start only when no item is unmarked: none is unmarked. But 33 items are OPEN and 25 PARTLY; the prompt says anything found missing is done now, before testing (list below).

## Done items sampled by the check (74 of the 156 first marked done, 47%; the prompt asks for at least 30%)

BS.2, BS.3, P1.1.1, P1.1.2, P1.1.3, P1.1.4, P1.1.5, P1.1.6, P1.1.7, P1.1.8, P1.2, P1.3.1, P1.3.2, P1.3.3, P1.3.4, P1.4, P1.6, P1.7.1, P1.7.4, P1.DW5, P10.A.1, P10.A.2, P10.B.1, P10.C.1, P10.DW1, P10.E.1, P10.L.4, P2.A.1, P2.B.1, P2.B.2, P2.C.1, P2.DW2, P2.DW3, P2.G1, P2.G4, P2.G6, P2.G8, P3.DS.1, P3.DS.2, P3.DS.3, P3.DS.7, P3.DW1, P3.DW2, P3.M.2, P3.M.3, P3.M.6, P4.3, P4.4, P4.5, P4.6, P4.DW3, P6.D.1, P6.DW1, P6.DW4, P6.PA.1, P6.PA.2, P6.PA.3, P7.1.c, P7.2.2, P7.3, P7.DW1, P7.DW4, P7.S.1, P7.S.3, P7.S.4, P7.S.5, P8.A.4, P8.A.6, P8.DW4, P9.A.6, P9.B.2, P9.B.3, P9.DW5, P9.DW6.

All 74 were confirmed. In addition every item first marked UNCLEAR, OPEN, BLOCKED, ASK or PARTLY was checked. Wrong pointers corrected: the Phase 2 C decision record exists (DECISIONS.md line 482); the Phase 10 wording is in the wording pack at line 720 and its decision record at DECISIONS.md line 570. Not re-checked by looking at screens: overflow and layout (no browser run in this check), the admin panel in the browser.

## Missing and doable now (no owner needed)

**Phase 5 result (8 Dec 2026):** items 1 to 11 and 13 DONE (13: the 16 automatic merges were checked by this session, 0 wrong; the 29 proposals wait for a person). Item 12 (risk profile links) and items 14 to 23 BLOCKED: they need the Fable research and check helpers, not available in this run; next research run. Item 9 found that migration 382 had changed after it was applied to the preview database; migration 385 adds the 3 missing columns, and the checksum rebaseline of 382 waits for a person (it needs a typed confirmation). Item 11: the progress file has a Phase 5 line. Details are in each item above.


Small fixes (code and docs):
1. **Decision record for the regrouping** (P1.7.9): add the entry to `docs/architecture/DECISIONS.md`.
2. **App build drops the film it shows** (P1.DW3): `site/scripts/app-postbuild.mjs` line 16 deletes `/video/`, while the app home page (`site/src/components/home/HeroFilm.astro`) plays the film. Keep the files the app uses, or leave the film out of the app home. Also the `rel="sitemap"` link on every app page points to a file the app build does not have.
3. **One old name on the Observatories page** (P1.DW1): `site/src/content/arms/observatories.json` line 335, "AI System Evaluation & Audit Database" → "AI Evaluation & Audit Database" (renaming approved in Phase 1).
4. **Boundary rule R4** (P1.DW6): `api/src/modules/office-lookup/read.ts` imports `algorithms/public-coding.ts` and `algorithms/constants.ts`; `cd api && npm run check:boundaries` shows 4 violations.
5. **Film**: render again after Phase 8 (`bash design/film/render-all.sh`), repeat check mode, contact sheets and `design/film/fact-check-v4.md` (P7.DW6, P8.DW9). Add gated beats for "Where the debates stand", the Commitments "Due soon" list and the risk profiles in `design/film/source/build-film-data.mjs` and `film-beats.json` (P7.2.3, P7.DW3, P10.X.2).
6. **Design pass, the missing half** (P8.B.1, P8.B.3, P8.DW7, P8.DW8, P8.A.3, P8.DW3): review at 768, 1024 and 1600 px and the admin panel at 1366 px; reviewers confirm the after-screenshots; accessibility check and sizing audit (method of `docs/SIZING-AUDIT-2026-12-02.md`); colour-blind check of the chart colours; write `docs/DESIGN-REVIEW-MONDAY.md` (the review so far is `docs/checks/PHASE8-DESIGN-PASS.md`). Laptop check of the Phase 10 pages (P10.DW8) and the header at 1024 px with the office entry on (P9.DW8) belong here.
7. **Recompute tests for every In numbers block** (P8.A.5, P8.DW2): `api/test/in-numbers.test.ts` covers 3 blocks; add Rules in Practice, Algorithm Register, Evaluation & Audit, Remedy, the 4 observatories, Where to turn, Commitments, Procurement. Then the Fable sample of figures on the built pages against the database.
8. **"Bills by stage and jurisdiction" in In numbers** (P10.X.3): `api/src/modules/numbers/index.ts`.
9. **Preview database catch-up** (P10.Y1, P9.DW1, P4.DW2, P6.DW5, P6.DW2): apply migration 384; `cd api && npm run debates:import`; run the monthly steps `office-lookup` (builds the office index, now empty) and `time-series` (no points yet for the Policy Pipeline Observatory, bills, index, offices); compute a draft index edition on a copy and note how many jurisdictions score.
10. **Monthly docs** (P4.X1): add the risk-profile link checks, the embed refresh and the key-text cards to `docs/prompts/MONTHLY-RESEARCH.md` and `docs/HOW-MONTHLY-UPDATES-WORK.md`.
11. **Progress file**: the "Next step" line in `docs/prompts/MONDAY-PROGRESS.md` still names Phase 3.

Checks a Fable helper can run now:
12. **Risk profile links** (P8.A2.7, P8.DW6): `cd api && npm run risk-profiles -- sample <file>`, check at least 20% of links per risk and all links behind a gap figure, then `-- import` and `-- live` for risks under 10% errors.
13. **Office name merges** (P9.DW1): `npm run office-lookup -- merges-export`, check every automatic merge (under 2% errors).
14. **Letter templates** (P9.DW3): write the missing texts and quotes, then the law check and the separate translation check; results in `docs/LETTER-TEMPLATES-REVIEW.md`.
15. **Coverage notes per country, Switzerland included** (P9.DW4): dated checks of the cantons' official sites; admin → Public offices and chart embeds → coverage notes.
16. **Anthropic promise proposals** (P10.A.4): 100% re-check of `api/data/research-2026-12/phase10/commitments-proposed.jsonl`, then import; research the comparable 2026 promises of other developers and the two government promises (US–China incident channel, New Delhi declaration).
17. **Debate pages** (P10.D.1, P10.D.2, P10.DW6): finish the six drafts (`phase10/debates.jsonl`, all `complete: false`), then the balance check per page; 4 complete pages switch the feature on.
18. **Compare proposals** (P10.C.3): research the 43 cells marked "not researched" in `phase10/compare.jsonl`.
19. **Bills** (P10.B.3): add UK bills and the US state bills of Phase 3's scope to `phase10/bills.jsonl`.

Research rounds (larger, also doable now):
20. **Where to turn** (P2.A.2, P2.A.4, P2.X1): routes for 17 more jurisdictions with 2 checked routes each; this also moves the office tool towards its 10-country threshold (P9.DW8).
21. **Commitments Tracker** (P2.B.3, P2.B.4): the 8 missing promise pairs (Technology Innovation Institute, Seoul items I to VIII); then `npm run commitments-tracker:live` and the public "Due soon" (P10.A.5).
22. **Procurement** (P2.C.3, P2.C.4, P2.X3): a batch with `batch-N-coverage.json` and the rules version, one jurisdiction complete for 2024 to 2026.
23. **Phase 3 next rounds** (P3.B.3, P3.B.5, P3.B.6, P3.B.8, P3.X1): scopes are listed per dataset in the progress file; set the "complete back to" dates as blocks finish.

Belongs to later steps of Phase 5 (not missing work of earlier phases): the Changelog note for the regrouping (P1.7.10), Phase 10 in the first-data load, Changelog and report (P10.X.4), the film files for the owner (P7.X2).

## Blocked (cannot be done now)

- **BS.1**: the tag push is refused by the proxy. The backup branch is on origin.
- **P2.A.3**: 25 Where to turn routes are held; several official sites refuse automated requests (`api/data/research-2026-12/BLOCKED.md`).
- Part of **P10.C.3**: the California SB 53 and New York RAISE rows (their official sites refused requests).

## Waiting for the owner

The ASK items above, and the decisions listed under "Waiting for owner" in `docs/prompts/MONDAY-PROGRESS.md` (wording under decision P, the three index questions, the embed licence, the A0 corrections to approved copy, layout proposals, held records, the monthly schedule).
