# Phase 5: full test run and server readiness (8 Dec 2026)

Job prompt: `docs/prompts/MONDAY-2026-12-07.md`, Phase 5 steps 1, 2 and 3a. Everything ran on the test machine. No real
server, no real hosting, no passwords. AI stayed switched off.

## 1. Results

| Check | Result | Time |
|---|---|---|
| API tests (all files) | 164 files, 1,415 tests: 1,409 passed, 1 skipped (on purpose), 5 failed by time-out only; the 4 files rerun alone: 57 of 57 passed (section 2) | 52 min (full run); 3 min 10 s (rerun) |
| Admin panel build, normal and demo (ASCII check included) | passed | 2 s and 3 s |
| API typecheck (`npm run typecheck`) | passed | 37 s |
| Test typecheck (`npm run typecheck:tests`) | passed after 2 fixes (section 2) | 44 s |
| `npm run check:migrations` | passed: 217 files, manifest consistent | 0.4 s |
| `npm run check:boundaries` | passed (rule R4 was fixed in commit 601640f by moving office lookup to `api/src/algorithms/office-lookup/`; the rule file is unchanged) | 0.5 s |
| Website build, launch profile, with all its checks | passed: 389 pages built, 18 switched-off pages removed, 367 left | 58 s for website and app |
| - check-no-internal | passed: no internal/ material | |
| - check-public-build | passed: no review or status markers, no links to switched-off features | |
| - check-direction-words | passed: 5 sources and the built pages, no word of direction | |
| - SEO check | 367 pages (110 indexable), 110 sitemap URLs, 49 redirects; 0 errors, 1 warning (`eligibility-unchecked`: no API server during the build, expected) | |
| - redirect check | passed: 10 old addresses forward; no internal link to an old address | |
| App build with its checks | passed: 371 pages, no internal material, public-build and redirect checks passed; SEO 0 errors | |
| Link check (every internal `href` and `src`) | website: 367 pages, 30,710 links, 0 broken; app: 371 pages, 22,545 links, 0 broken | |
| Accessibility (axe-core, WCAG 2 A/AA, Chrome) | 20 website pages and 6 app pages: only two known items, see below | |
| Accountability Index recomputed on a copy of the preview database | 50 places (46 countries, 4 US states), 0 scored: all 50 show "not yet scored" (no score, no rank); 239 indicator values, every one with evidence; 518 evidence links to 328 records, 0 missing, all published | |

Accessibility, the two items found:
- `definition-list` (observatory pages): the title block's heading row sits inside its `<dl>`. Already listed in
  `docs/DESIGN-REVIEW-MONDAY.md` section 5 as a proposal for the owner (it changes the block on every page). Not changed.
- `label-content-name-mismatch` (header logo): an experimental axe rule. The logo draws the letter "i" as a bar and dot,
  with a hidden "i" for screen readers, so axe reads the visible text as "apolicy" and does not find it in the name
  "aipolicy — home". People and screen readers both get "aipolicy". Not changed (changing it would change the
  accessible name, which is wording).

## 2. What failed and how it was fixed

- `npm run typecheck:tests` had 3 errors:
  - `api/src/routes/debates.ts`: an unused parameter in the CSV route. Removed.
  - `api/test/office-lookup.test.ts` imports two browser modules of the website (`site/src/lib/office-search.js`,
    `office-letter.js`) that had no type declarations. Added `office-search.d.ts` and `office-letter.d.ts` next to them
    (types only, no change to the code), and one `!` in the test where a list item is known to exist.
- API tests: 5 tests in 4 files stopped at the 30-second limit per test (`Test timed out in 30000ms`) and nothing
  else. During the full run the machine (4 processors) was also running another job's tests and PDF reading, at a
  load of about 5. The files: `publication-holds-approvals` (1), `commitments-tracker` (2), `audit-incidents` (1),
  `account-whatsapp` (1). Run again on their own, all 4 files passed: 57 of 57 tests, 190 s. No test and no time limit
  was changed.

## 3. Server readiness: first data on an empty database

`deploy/first-data.sh` now loads one saved copy of everything the previews show:
`api/data/baseline/2026-12-08/` (one compressed file per table plus `manifest.json`; 173 tables, 373,867 rows, 42 MB),
exported from a fresh copy of the preview database with `npm run data:bundle -- export <folder>`.

Test, on an empty PostgreSQL 16 in a scratch folder (deleted afterwards):

1. empty database: 0 tables;
2. server start: 217 migrations applied;
3. `first-data.sh` step 1, load: 373,867 rows in 173 tables, 44 s, in one transaction, foreign keys checked, counters set;
4. step 2, counts: "all the same" (exit 0);
5. step 3, monthly import: "Nothing new to load";
6. running the load a second time: "Baseline already loaded: nothing changed".

Then every table was compared with the preview: 367 of 367 tables checked; all equal except the five that are left
out on purpose and that the server fills itself (preview → fresh server): usage counters 96 → 0, intel jobs 276 → 0,
job runs 19 → 0, rate limits 660 → 0, migration events 132 → 0. The content of all 173 loaded tables is identical
(checksum per table). Also left out on purpose: staff sign-in sessions, recovery codes, API keys and settings values
with secrets; of the staff accounts only the system account of the first release (no password, inactive) is kept.

### Counts per dataset: preview and fresh server

| Dataset | State | Preview | Fresh server | Same |
|---|---|---:|---:|---|
| accountability | candidate | 11 | 11 | yes |
| accountability | in_review | 2 | 2 | yes |
| accountability | published | 28 | 28 | yes |
| ai-models | candidate | 142 | 142 | yes |
| ai-models | published | 13 | 13 | yes |
| ai-risk-assessments | candidate | 1 | 1 | yes |
| ai-risk-assessments | published | 9 | 9 | yes |
| ai-risk-register | candidate | 10 | 10 | yes |
| ai-risk-register | published | 34 | 34 | yes |
| ai-security-incidents | candidate | 54 | 54 | yes |
| ai-security-incidents | published | 12 | 12 | yes |
| algorithm-register | decommissioned | 500 | 500 | yes |
| algorithm-register | in_development | 2183 | 2183 | yes |
| algorithm-register | in_use | 5274 | 5274 | yes |
| algorithm-register | not_stated | 695 | 695 | yes |
| algorithm-register | pilot | 1118 | 1118 | yes |
| algorithm-register | planned | 88 | 88 | yes |
| commitments-tracker | candidate | 14 | 14 | yes |
| commitments-tracker | published | 484 | 484 | yes |
| commitments: status history | all | 366 | 366 | yes |
| coverage cells | all | 5657 | 5657 | yes |
| dataset snapshots | all | 30 | 30 | yes |
| enforcement | candidate | 60 | 60 | yes |
| enforcement | in_review | 1 | 1 | yes |
| enforcement | published | 81 | 81 | yes |
| evaluations | candidate | 5 | 5 | yes |
| evaluations | published | 27 | 27 | yes |
| governance-implementation | confirmed | 76 | 76 | yes |
| governance-implementation | proposed | 31 | 31 | yes |
| governance-implementation | withdrawn | 25 | 25 | yes |
| impact-assessments | candidate | 81 | 81 | yes |
| impact-assessments | published | 192 | 192 | yes |
| incident-map | in_review | 4 | 4 | yes |
| incident-map | published | 189 | 189 | yes |
| index: corrections | all | 0 | 0 | yes |
| law-and-standards | archived | 3 | 3 | yes |
| law-and-standards | awaiting_verification | 78 | 78 | yes |
| law-and-standards | published | 309 | 309 | yes |
| law-provisions | candidate | 5 | 5 | yes |
| law-provisions | published | 770 | 770 | yes |
| news items | all | 1627 | 1627 | yes |
| news stories | discovered | 74 | 74 | yes |
| observatory-developments | candidate | 25 | 25 | yes |
| observatory-developments | published | 52 | 52 | yes |
| office-lookup: change log | all | 16 | 16 | yes |
| office-lookup: coverage notes | all | 48 | 48 | yes |
| office-lookup: letter templates | offline | 6 | 6 | yes |
| office-lookup: merges | all | 45 | 45 | yes |
| office-lookup: names | all | 3448 | 3448 | yes |
| office-lookup: offices | all | 2927 | 2927 | yes |
| phase10: bill | published | 11 | 11 | yes |
| phase10: bill steps | all | 38 | 38 | yes |
| phase10: bills | all | 11 | 11 | yes |
| phase10: compare_row | held | 2 | 2 | yes |
| phase10: compare_row | published | 8 | 8 | yes |
| phase10: debate | published | 6 | 6 | yes |
| phase10: history | all | 68 | 68 | yes |
| phase10: key_text | published | 7 | 7 | yes |
| public-opinion-ai | published | 75 | 75 | yes |
| public-procurement | candidate | 265 | 265 | yes |
| public-procurement | published | 692 | 692 | yes |
| publication holds | all | 833 | 833 | yes |
| record history | all | 7853 | 7853 | yes |
| record links | all | 572 | 572 | yes |
| record versions | all | 18245 | 18245 | yes |
| research-publications | candidate | 160 | 160 | yes |
| review tasks | all | 1779 | 1779 | yes |
| risk-profile links | all | 160 | 160 | yes |
| safety-commitments | candidate | 6 | 6 | yes |
| safety-commitments | published | 38 | 38 | yes |
| safety-frameworks | candidate | 2 | 2 | yes |
| safety-frameworks | published | 25 | 25 | yes |
| search documents | all | 11105 | 11105 | yes |
| socioeconomic-evidence | candidate | 16 | 16 | yes |
| socioeconomic-indicators | published | 106 | 106 | yes |
| standards-implementation | candidate | 1 | 1 | yes |
| standards-implementation | published | 40 | 40 | yes |
| state-duties: delivery | candidate | 279 | 279 | yes |
| state-duties: delivery | published | 122 | 122 | yes |
| state-duties: delivery | rejected | 2 | 2 | yes |
| state-duties: duties | candidate | 2 | 2 | yes |
| state-duties: duties | published | 87 | 87 | yes |
| state-duties: duties | rejected | 2 | 2 | yes |
| strategic-measures | candidate | 3 | 3 | yes |
| ts_points: accountability | all | 3 | 3 | yes |
| ts_points: ai-society | all | 5 | 5 | yes |
| ts_points: algorithm-register | all | 1837 | 1837 | yes |
| ts_points: commitments-tracker | all | 15 | 15 | yes |
| ts_points: enforcement | all | 301 | 301 | yes |
| ts_points: evaluations | all | 43 | 43 | yes |
| ts_points: frontier-ai-commitments | all | 5 | 5 | yes |
| ts_points: incident-map | all | 521 | 521 | yes |
| ts_points: law-and-standards | all | 494 | 494 | yes |
| ts_points: office-lookup | all | 242 | 242 | yes |
| ts_points: policy-pipeline | all | 1 | 1 | yes |
| ts_points: public-procurement | all | 184 | 184 | yes |
| ts_points: risk-profiles | all | 72 | 72 | yes |
| ts_points: rules-in-practice | all | 36 | 36 | yes |
| ts_points: safety-risk | all | 8 | 8 | yes |
| ts_points: where-to-turn | all | 30 | 30 | yes |
| where-to-turn | candidate | 25 | 25 | yes |
| where-to-turn | published | 34 | 34 | yes |

## 4. Monthly import (one command)

`bash deploy/monthly-import.sh` (also run by `deploy/update.sh` after every update) loads each file listed in
`api/data/monthly/<year-month>/manifest.json` once, through the same importers as before (decision P applied by them),
and records each loaded file with its checksum in the database. Explained in `docs/HOW-MONTHLY-UPDATES-WORK.md`.

Test on a copy loaded from the baseline, with the three research files of round 2 as a test month:
- run 1: 3 files loaded in about 110 s (enforcement 25 lines: 16 held for review, 9 already there; register 136 lines:
  17 held or hidden, 119 already there; commitments 147 lines, all already there);
- run 2: "Nothing new to load (3 monthly file(s) already loaded)", 0 s; 0 of 367 tables changed (checksums).

## 5. Waits for the owner

- A real server (Hetzner or Render) and its passwords: `docs/GO-LIVE-HETZNER-NETLIFY.md` and `docs/LAUNCH-CHECKLIST.md`.
- The two accessibility items above (proposal in `docs/DESIGN-REVIEW-MONDAY.md`).
- The known checksum note on migration 382 (rebaseline needs the owner).
