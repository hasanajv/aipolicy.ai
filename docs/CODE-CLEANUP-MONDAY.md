# Code clean-up, Monday job (Phase 5, step 0b)

Owner, 4 Dec 2026: "make sure the code is cleaned, dead code deleted, and only fully credible, used code exists in
GitHub." This file holds the list for that clean-up. **The approved entries were removed on 8 Dec 2026; see "Removed".** The list below is a list of
candidates found by tools and scripts. A Fable 5.2 helper reviewed it on 8 Dec 2026 and removed what it could not
confirm as unused (see "Review of the list"); only what is under "Approved for removal" is deleted, and after deleting the builds and the full test suite must pass.

Never deleted, whatever a tool says: code of features that are built but switched off in `features.json`; data,
records, migrations and snapshots; the film archives (`design/film/archive/`), the design concepts and the decision
docs; anything under `internal/`.

## How the list was made (8 Dec 2026)

- **knip 5.88.1** (run with `npx`-style local install in a scratch folder, not added to any `package.json`), once in
  `api/`, `site/` and `admin/`. For `admin/` a second run named the real entry points (`src/main.jsx`,
  `src/backend-demo.js`, `src/backend-http.js`, `src/demo-crypto.js`, `scripts/*.mjs`), because the build swaps the
  backend through a Vite alias (`admin/vite.config.js`), which knip cannot see.
- **depcheck 1.4.7**, once in `api/`, `site/` and `admin/`. `design/film/source/` has no `package.json`; its files were
  checked by hand against `design/film/render-all.sh` (all used: `build-film-data.mjs`, `render.cjs`, `music.py`,
  `captions.py`, `intro-v3.html`, `film-beats.json`, `film-data.js(on)`, `fonts/`).
- **An orphan script** over `api/src`, `api/scripts`, `site/src`, `site/scripts`, `admin/src`, `admin/scripts`,
  `design/film`, `deploy` and `.github`: for every source file it looks for the file's name anywhere in the repository
  (code, tests, `package.json` scripts, configs, docs; `internal/` and build folders left out). Astro pages under
  `site/src/pages/` count as served (file routing). A file is listed when nothing but a doc, or nothing at all, names it.
- **A dead-export check** on knip's "unused export" list: an export counts as dead code only if its name appears once
  in its own file (the declaration) and in no other code or test file of `api/`, `site/` or `admin/`. The rest are used
  inside their own file; only the word `export` is unneeded there.
- **Pattern searches** for stray `console.log`, commented-out code (two or more commented lines in a row that parse as
  code), `TODO`/`FIXME`/`XXX`, duplicate helper names (the same helper name defined in three or more files), large or
  generated files tracked in git (the mirror on `wip/platform-rearchitecture`), placeholder or sample paths in public
  builds, and numbers typed into code where the data should give them.

## Review of the list (8 Dec 2026, independent Fable 5.2 helper)

Every entry was checked again by hand, apart from the tools. For each name: a whole-word search over the whole working
copy (all of `api/`, `site/`, `admin/`, `scripts/`, `deploy/`, `design/`, `docs/`, `internal/`, `.github/`, the root
files; `.ts`, `.js`, `.jsx`, `.astro`, `.mjs`, `.mts`, `.py`, `.sh`, `.json`, `.yml`, `.md`), which also covers
`package.json` scripts, workflows, deploy scripts, tests and docs. Then the ways a name can be reached without being
written out: `import * as` and `await import(...)` of each file (what the caller reads from it), `export *` barrels,
and tests that walk a module's exports. Then `site/src/content/features.json`: for the data-driven switches
(`onWhenData`) the list file was read to see whether the part is shown now. Nothing was deleted in the review.

Result: **23 entries approved (29 names) plus the 10 stray wheel files; 4 names of section A rejected and kept.**
Sections B to H were re-read; their "keep" findings stand.

## Approved for removal

### Dead exports (23 rows, 29 names: 22 in `api/`, 7 in `site/`)

Each name appears once, in its declaration, and nowhere else in the working copy. Only the named declaration goes;
the file and everything else in it stay. After removing, run the type check (an import or type used only by the
removed lines may be left over and must go with them) and then the builds and the full test suite.

| # | Where | What it is | Proof / note |
| --- | --- | --- | --- |
| A1 | `api/src/core/not-built.ts:13` `notBuilt()` | Stub thrower for work packages "not landed yet" (P0 scaffolding of the over-time / state-duties work). All packages have landed. | No caller. `NotBuiltError` in the same file is still used by `api/test/over-time-state-duties-p0.test.ts`, so only the function goes. Review: no stub calls it any more; `NotBuiltError` and the header comment stay. |
| A2 | `api/src/admin/law-provisions-versions.ts:31` `VERSIONS_ADMIN_ROUTES` | List of admin routes kept as a constant. | No import, no test. Review: the routes themselves are registered in the same file without this list. The part is shown (data-driven switch `provisionHistory` is on while its list has entries), so this is not code of a switched-off feature. |
| A3 | `api/src/admin/state-duties.ts:30` `STATE_DUTIES_ADMIN_ROUTES` | Same pattern as A2. | No import, no test. Review: as A2 (`stateDuties` is on while its list has entries). |
| A7 | `api/src/jobs/provision-matrix-text-watch.ts:19-21` `TEXT_WATCH_STEP`, `TEXT_QUEUE_STEP`, `TEXT_WATCH_TARGET` | Step and target name constants. | No import, no test (the job uses the string literals). Review: confirmed, the three names appear nowhere else. |
| A8 | `api/src/jobs/state-duties-check.ts:19-20` `STATE_DUTIES_STEP`, `STATE_DUTIES_TARGET` | Same pattern as A7. | No import, no test. Review: confirmed. |
| A9 | `api/src/modules/datasets/grouping.ts:155` `databaseByKey`, `:173` `displayName()` | Lookup helpers. | No caller. Review: `phase1-counts.mts` loads this module by dynamic import but reads only `DATABASES`, `OBSERVATORIES`, `RESEARCH_PLACES`, `placeOf`, `HIDDEN_GEOPOLITICS_DRAWS`. |
| A10 | `api/src/modules/datasets/observatory-developments/definition.ts:18` `OBSERVATORY_KEYS` | Constant list. | No import, no test. |
| A11 | `api/src/modules/datasets/research-publications/index.ts:7` re-export `publicationCandidatesFromItems` | Alias re-export of `candidatesFromItems`. | No import of the alias (the function itself stays). Review: only the alias goes; `candidatesFromItems` is used in `collect.ts`. |
| A12 | `api/src/modules/datasets/socioeconomic/index.ts:8` re-export `SOCIO_CURATED_AS_OF` | Alias re-export of `CURATED_AS_OF`. | No import of the alias. Review: only the alias goes from `index.ts`. `CURATED_AS_OF` in `curated.ts` stays: it is the date stamp of a curated record file (data). |
| A13 | `api/src/modules/datasets/state-duties/store.ts:34` `DATE_BASES` | Constant list of date bases. | No import, no test. Check: a migration CHECK constraint may hold the same list; the constant is not what enforces it. Review: `state-duties/index.ts` re-exports the whole file (`export *`) and one test reads the module as `SD.*`; that test reads eleven other lists, not this one. No type is derived from it. |
| A15 | `api/src/modules/numbers/index.ts:420` `headlineLabel()` | Async label lookup. | No caller, no test. Review: `HEADLINE_LABELS`, which it reads, stays (used by `modules/series/index.ts`). |
| A16 | `api/src/modules/observatories/definitions.ts:179` `INTEL_OBSERVATORY_IDS` | Derived id list. | No import, no test. |
| A17 | `api/src/modules/observatories/trackers/registry.ts:355` `trackerOf` | Lookup helper. | No caller. |
| A18 | `api/src/modules/publishing/monthly-gate.ts:29` `RUN_COVERS_SQL` | SQL fragment constant. | No import, no test. |
| A19 | `api/src/modules/search/sync.ts:24` `SEARCH_DATASETS` | Derived dataset list. | No import, no test. Review: confirmed. Note: `TYPE_DATASET`, which it reads, then has no reader left; it is **not** approved here (a doc, `docs/PHASE1-PLAN.md`, names it) and stays. |
| A20 | `api/src/modules/verification/store.ts:63` `verdictsOf()` | Reads verdicts of a record. | No caller, no test. Review: the two dynamic imports of this file (`jobs/data-release.ts`, `test/data-release.test.ts`) take other names. |
| A21 | `api/src/modules/knowledge/records.ts:116` type `CommonRecord` | Exported type. | No import. Review: the codebook helper `dump2.mts` loads this file but reads `EVIDENCE_CLASSES`, `FIELD_MAP`, `evidenceClassOf` only. |
| A22 | `site/src/components/dbviz/lib.js:103` `reducedMotion` | Reduced-motion check. | No import, no test. |
| A23 | `site/src/components/ds/index.js:13` alias `CHART_COLORS` | Alias re-export of `C` from `charts.js`. | No import of the alias. Review: callers import `C` straight from `charts.js`. |
| A24 | `site/src/components/provisions/marks.jsx:7` `VALUE_COLOR` | Colour table for matrix values. | No import, not used in its own file. |
| A25 | `site/src/lib/debates.js:22` `billBySlug` | Lookup helper. | No caller, no test. Review: the bills pages are shown (data-driven switches `billsStepByStep` and `compareProposals` are on); no page or component calls this helper. |
| A26 | `site/src/lib/news-design-preview.js:101` `sampleBanner` | Banner of the design preview. | No caller. The rest of the file is used by the flagged design preview (see "Reviewed and kept"). Review: preview helper, not feature code; the rest of the preview file stays. |
| A27 | `site/src/lib/obs-address.js:26` `obsPartShows`, `:28` `obsPartName()` | Observatory part helpers. | No caller. |

(A7 holds three names; A8, A9 and A27 hold two each.)

### Stray files outside git (10 files)

| # | Where | What it is | Proof / note |
| --- | --- | --- | --- |
| F1 | Ten Python wheel files in the working-copy root (`click`, `cloudpickle`, `defusedxml`, `joblib`, `nltk`, `pyphen`, `regex`, `setuptools`, `textstat`, `tqdm`; 6.3 MB) | Leftovers of the plain-language measurement. | Not in git (`*.whl` is ignored) and never copied to the mirror; no script, doc or workflow names the files (the only mentions are the two audit docs that list them as leftovers). Not data, not a record. Removing them changes nothing in GitHub. |

## Removed (8 Dec 2026, Phase 5 step 0b)

Exactly the entries under "Approved for removal" were removed, nothing else. No file was deleted from git, no package
was removed, no record, data, migration, snapshot or anything under `internal/` was touched. Each removal is the named
declaration only (with its doc comment where it had one); the file and everything else in it stay. No import became
unused through a removal, so no other line changed.

| # | File | Removed | Reason |
| --- | --- | --- | --- |
| A1 | `api/src/core/not-built.ts` | `notBuilt()` and its doc comment (5 lines with the blank line) | Dead export: no caller. `NotBuiltError` stays. |
| A2 | `api/src/admin/law-provisions-versions.ts` | `VERSIONS_ADMIN_ROUTES` (5 lines) | Dead export: no import, no test. |
| A3 | `api/src/admin/state-duties.ts` | `STATE_DUTIES_ADMIN_ROUTES` (4 lines) | Dead export: no import, no test. |
| A7 | `api/src/jobs/provision-matrix-text-watch.ts` | `TEXT_WATCH_STEP`, `TEXT_QUEUE_STEP`, `TEXT_WATCH_TARGET` (4 lines) | Dead exports: the job uses the string literals. |
| A8 | `api/src/jobs/state-duties-check.ts` | `STATE_DUTIES_STEP`, `STATE_DUTIES_TARGET` (3 lines) | Dead exports. |
| A9 | `api/src/modules/datasets/grouping.ts` | `databaseByKey`, `displayName()` (7 lines) | Dead exports: no caller. |
| A10 | `api/src/modules/datasets/observatory-developments/definition.ts` | `OBSERVATORY_KEYS` (1 line) | Dead export. |
| A11 | `api/src/modules/datasets/research-publications/index.ts` | alias re-export `publicationCandidatesFromItems` (part of 1 line) | Alias not imported; `candidatesFromItems` stays. |
| A12 | `api/src/modules/datasets/socioeconomic/index.ts` | alias re-export `SOCIO_CURATED_AS_OF` (part of 1 line) | Alias not imported; `CURATED_AS_OF` in `curated.ts` stays. |
| A13 | `api/src/modules/datasets/state-duties/store.ts` | `DATE_BASES` and its comment (2 lines) | Dead export; the database CHECK constraint (migrations 362, 372) is unchanged. |
| A15 | `api/src/modules/numbers/index.ts` | `headlineLabel()` (4 lines) | Dead export; `HEADLINE_LABELS` stays. |
| A16 | `api/src/modules/observatories/definitions.ts` | `INTEL_OBSERVATORY_IDS` (1 line) | Dead export. |
| A17 | `api/src/modules/observatories/trackers/registry.ts` | `trackerOf` (1 line) | Dead export. |
| A18 | `api/src/modules/publishing/monthly-gate.ts` | `RUN_COVERS_SQL` and its comment (3 lines) | Dead export. |
| A19 | `api/src/modules/search/sync.ts` | `SEARCH_DATASETS` (1 line) | Dead export; `TYPE_DATASET` stays. |
| A20 | `api/src/modules/verification/store.ts` | `verdictsOf()` and its comment (7 lines) | Dead export; the type `Verdict` is still used in the file. |
| A21 | `api/src/modules/knowledge/records.ts` | type `CommonRecord` (1 line) | Dead export. |
| A22 | `site/src/components/dbviz/lib.js` | `reducedMotion` (1 line) | Dead export. |
| A23 | `site/src/components/ds/index.js` | alias re-export `CHART_COLORS` (part of 1 line) | Alias not imported; `C` in `charts.js` stays. |
| A24 | `site/src/components/provisions/marks.jsx` | `VALUE_COLOR` (1 line) | Dead export. |
| A25 | `site/src/lib/debates.js` | `billBySlug` (1 line) | Dead export. |
| A26 | `site/src/lib/news-design-preview.js` | `sampleBanner` and its comment (2 lines) | Dead export; the rest of the preview file stays. |
| A27 | `site/src/lib/obs-address.js` | `obsPartShows`, `obsPartName()` with comments (8 lines with the blank line) | Dead exports. |
| F1 | working-copy root (outside git) | 10 Python wheel files, 6.0 MB on disk | Stray leftovers; not in git, so this changes nothing in GitHub. |

**Totals:** 23 source files changed (17 in `api/`, 6 in `site/`), 0 source files deleted; 29 exported names removed;
65 lines removed and 3 lines shortened (the three alias re-exports); 0 packages removed; 10 stray files outside git
deleted from the working copy (6.0 MB). Nothing had to be restored: "Kept, with reason" is unchanged.

**Checks after the removal (8 Dec 2026):** API type check (`npm run typecheck`) clean; `check:migrations` (217 files,
manifest consistent) and `check:boundaries` OK; admin build and admin demo build pass; website build
(`PUBLIC_FEATURE_PROFILE=prelaunch`, in a scratch copy) passes every step including `check-no-internal`,
`check-public-build`, direction words, SEO check (0 errors) and the redirect check; app build passes with its
public-build and redirect checks. `npm run typecheck:tests` reports three errors that are older than this clean-up and
in files it did not touch (`src/routes/debates.ts:29` unused `c`; `test/office-lookup.test.ts:21-22` untyped imports of
two site files). API tests: the 45 test files that import any changed module (or its barrel) were run: 44 passed and
one (`test/owner-workflow.test.ts`) hit the 30-second time limit under load; run alone it passes (4 of 4). In all 380 tests
pass, 1 is skipped (a skip in the test file itself).

## Kept, with reason

| # | Where | Why it is kept |
| --- | --- | --- |
| A4 | `api/src/ai/catalogue.ts:68` `unitPrice` | Unused today (no caller, no test), but it is code of the AI layer, which is built and switched off. The never-delete rule covers it; its comment names it as the measure for the rule "no automatic step up to a dearer model". Decide when AI is switched on. |
| A5 | `api/src/algorithms/office-lookup/build.ts:18` `LEVEL_KEYS` | Unused today, but it is code of the public-office lookup, which is built and switched off (`officeLookup`; its list file is empty). Never-delete rule. |
| A6 | `api/src/jobs/initial-collections-2026-11.ts:307` `exportCandidateSnapshot()` | No caller, but it is the only code that writes `candidates.json`, the candidate snapshot that `importCandidateSnapshot` reads (the snapshot note names this file). Snapshots are on the never-delete list; the code that produced one is kept with it so the file can be reproduced. |
| A14 | `api/src/modules/embeds/index.ts:32` `chartIdOf` | Unused today, but it is code of the embeddable charts, which are built and switched off (`chartEmbeds`); it is the writing half of `parseChartId` in the same file. Never-delete rule. |
| (A) | `api/src/modules/datasets/ai-risk/curated.ts:202` `TO_ADD` | A list a person reads (documents still to add), named in `docs/OBSERVATORIES.md`. A record, not dead code. |
| C1 | `api/scripts/codebooks/dump2.mts`, `dump3.mts`, `dump4.mts`, `dump5.mts`, `run_all.py` | Docs name the folder as the way to regenerate the codebooks (`docs/WORDING-PACK-LAUNCH.md`, `docs/CODE-AUDIT-2026-12-01.md`, `docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md`), so "no doc tells a person to use it" is not met. |
| C1a | `api/scripts/codebooks/` (whole folder) | Same reason. It cannot run as stored (missing input files, absolute paths); making it runnable or removing it is an owner decision (see C1a below). |
| C2 | `api/scripts/phase1-counts.mts` | Finished one-off, but `docs/PHASE1-HIDDEN-GEOPOLITICS.md` cites it as the source of recorded counts. Kept as the record of how those numbers were made. |
| B | About 500 exports used only inside their own file | Not dead code: each is used in its file. Dropping the word `export` is a large diff with no change in what runs. Left alone in this job. |
| C (other) | The files knip called unused (operator scripts, audit records, `gen-hub-data.mts`, `news-push-sw.js`, the 49 admin demo files, `translations-doc-cli.ts`) | Each is run by a script, a test, a doc or the demo build (details in section C below). |
| D1 to D5 | `playwright-core`; `d3-geo`, `i18n-iso-countries`, `topojson-client`, `world-atlas`; three `@fontsource` packages; `qrcode`; `exceljs` | All loaded at run time, by a generator script, by `.astro` files or by the demo build. No package is removed. |
| F3 | Videos tracked in git | Used by the home page and the film build. |

Not for this list: section E (duplicate helpers) is a merge proposal, not a removal; each merge needs its own check
that the output stays the same (E1 is security-relevant, E8 and E10 change what readers see if done carelessly).

## Candidates as found (kept as the finder's record)

Each entry: where, what it is, and the proof. "No import" means no code file imports or names it; "no script" means no
`package.json` script, shell script or CI file runs it; "no test" means no file under `api/test` names it; "no doc"
means no doc tells a person to run or use it.

### A. Dead code: exported, never used anywhere

The 27 rows (33 names) found here were reviewed: 23 rows are now under "Approved for removal", 4 rows (A4, A5, A6,
A14) under "Kept, with reason". `TO_ADD` (`api/src/modules/datasets/ai-risk/curated.ts:202`) was flagged by the tools
and never listed; see "Kept, with reason".

### B. Exports used only inside their own file (about 500 names)

knip lists 452 unused exports and exported types in `api/`, 67 in `site/` (18 of them the `default` export next to a
named export of the same component) and 14 in `admin/`. Apart from section A, each of these names is used inside its
own file. Nothing is deleted for them; the clean-up would only drop the word `export`. Proposal: do **not** change
these in this job (large diff, no gain in what runs, and tests or later jobs may import them). Reproduce with
`npx knip --include exports,types` in each folder.

### C. Files nothing imports and no script runs (doc-named only, or named by nothing)

| # | Where | What it is | Proof / note |
| --- | --- | --- | --- |
| C1 | `api/scripts/codebooks/dump2.mts`, `dump3.mts`, `dump4.mts`, `dump5.mts`, `run_all.py` | Helpers of the codebook generator. | No import, no script, no test, and no file names them (orphan script: NONE). The folder as a whole is named by docs ("regenerate through `api/scripts/codebooks/`", `docs/CODE-AUDIT-2026-12-01.md`, `docs/WORDING-PACK-LAUNCH.md`, `docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md`). |
| C1a | `api/scripts/codebooks/` (whole folder: `dump*.mts`, `schema.mts`, `*.py`) | Codebook generator. | **Cannot run as stored**: `lib.py` calls itself a "scratchpad tool, not part of the repo", writes to an absolute path of this machine, and loads `defs.json`, `trackers.json`, `targets.json`, `schema.json`, `schema2.json`, `native.json`, `ke.json`, `vocabs.json`, `topics.json` from its own folder, which are not there. The `dump*.mts` files also import by absolute path. Decision for the reviewer and owner: either make it runnable (relative paths, one `package.json` script, a short README) or delete it and point the docs to the generated `docs/codebooks/`. Not proven unused while docs name it; **not** on the deletion list unless the owner agrees. |
| C2 | `api/scripts/phase1-counts.mts` | One-off count script of Phase 1 (hidden geopolitics). | No import, no script, no test. Named only by `docs/PHASE1-PLAN.md` and `docs/PHASE1-HIDDEN-GEOPOLITICS.md` as the source of the recorded counts. Finished one-off, but a record cites it as how the numbers were made; recommendation: keep (reproducibility) unless the reviewer finds the counts are reproducible another way. |

Checked and **not** candidates (knip called them unused files): `api/scripts/admin-click-through.mts`,
`backup-load-pglite.mts`, `seed-demo.mts` (operator tools named in `README.md`, `docs/OPERATIONS.md`,
`docs/ACCEPTANCE.md`); `analysis-reconcile.mts` (named by `api/src/modules/analysis/tools.ts` and its test);
`law-provisions-integrate.mjs` (run by `api/test/data-release.test.ts`, named in `docs/LAW-PROVISION-MATRIX.md`);
`final-audit-fixes-2026-11-26.mts`, `incident-audit-patches-2026-11-26.mjs` (audit records, named by
`api/src/jobs/accuracy-audit-2026-11-26.ts` and `api/test/seed-reproduces-audits.test.ts`); `test-pg-template.mts`
(run by `scripts/test-pg.mjs` and `scripts/schema-snapshot.mjs`); `api/src/experiments/translations-doc-cli.ts` (run
by `scripts/study-translations-doc.mjs`, i.e. `npm run lab:translations-doc`); `site/scripts/gen-hub-data.mts` (map
generator, "Usage" line in the file, named by `WorldMap.jsx` and `incident/lib.jsx`); `site/public/news-push-sw.js`
(registered at runtime by `NewsPush.jsx`); all 49 `admin/src/demo-*.js` files and `src/pages/ask/demo.js` (reached from
`backend-demo.js` through the Vite alias; admin demo mode only, marked by the "Demo" bar).

### D. Packages

| # | Package | Tool says | Finding |
| --- | --- | --- | --- |
| D1 | `api`: `playwright-core` | knip: unused dependency | **Keep.** Loaded at run time by `require` in `api/src/intel/verify-fetch.ts:219` and `api/src/weekly/render.ts:207`, and imported by `api/scripts/admin-click-through.mts`. |
| D2 | `site`: `d3-geo`, `i18n-iso-countries`, `topojson-client`, `world-atlas` (dev) | knip: unused devDependencies | **Keep.** Used by `site/scripts/gen-hub-data.mts`, the map generator a person runs (`npx tsx scripts/gen-hub-data.mts`). Optional tidy-up: add a `gen:map` script to `site/package.json` so tools see it. |
| D3 | `site`: `@fontsource/sora`, `@fontsource/source-serif-4`, `@fontsource/space-grotesk` | depcheck: unused | **Keep.** Imported as CSS in `site/src/layouts/BaseLayout.astro`, `WeeklyLayout.astro`, `components/arms/obs/ObsPage.astro` (depcheck does not read `.astro`). |
| D4 | `site`: `qrcode` (dev) | depcheck: unused | **Keep.** Imported by `site/src/components/AppPromo.astro:11`. |
| D5 | `admin`: `exceljs` (dev) | knip (first run): unused | **Keep.** Loaded by `admin/src/demo-v3.js:7` in demo mode (workbook downloads). |

Result: **no package is a deletion candidate.**

### E. Duplicate helpers (keep one, point the callers to it)

The same small helper is written again in many files. Bodies differ slightly, so each merge needs care; the proposal
names the one to keep.

| # | Helper | Copies | Proposal |
| --- | --- | --- | --- |
| E1 | `csvCell` (CSV cell quoting) | 9 in `api/src`: `core/stat-files.ts:52`, `routes/algorithms.ts:56`, `routes/incidents.ts:37`, `routes/intel.ts:84`, `routes/research.ts:50`, `routes/law-provisions-history.ts:46`, `routes/state-duties.ts:82`, `admin/experiments.ts:1032`, `modules/accountability-index/edition.ts:248` | One shared helper in `api/src/core/` with the spreadsheet-formula guard (the copies differ on whether `=`, `+`, `-`, `@`, tab are guarded; the shared one must guard all). Security-relevant: check every export keeps the guard. |
| E2 | `esc` (regex escape) | 6 identical copies: `modules/datasets/{standards-implementation,enforcement,safety-commitments,evaluations}/collect.ts`, `modules/datasets/accountability/links.ts:34`, `modules/observatories/taxonomy.ts:135` | One `escapeRegExp` in `api/src/core/`. |
| E3 | `esc` (HTML escape) | 5 in `api/src`: `modules/search/highlight.ts:23`, `modules/embeds/index.ts:71`, `modules/embeds/page.ts:8`, `weekly/render.ts:15`, `routes/news.ts:26` | One `escapeHtml` in `api/src/core/` (the `routes/news.ts` copy does not escape `'`; the shared one should). |
| E4 | `sha` (sha256 hex) | 6 identical: `algorithms/import.ts:27`, `algorithms/build-snapshot.ts:22`, `incidents/import.ts:48`, `incidents/build-snapshot.ts:24`, `modules/datasets/law-provisions/signals.ts:25`, `.../text-versions.ts:74` | One shared helper. |
| E5 | `hostOf` (host of a URL) | 9 in `api/src` (`modules/discovery/rules.ts`, `modules/dedup/normalise.ts`, `modules/embeds/index.ts`, `modules/datasets/accountability/links.ts`, `modules/datasets/standards-implementation/definition.ts`, `modules/documents/store.ts`, `jobs/research-import.ts`, `net-health.ts`, `intel/change-monitor.ts`) | Two meanings exist (`hostname` without `www.` vs `host` with port); keep `modules/discovery/rules.ts` for the first and leave `net-health.ts` alone. |
| E6 | `getJson` (public API fetch) | 4 identical in `site/src`: `components/ds/blueprint/client.js:107`, `components/arms/DatabasesArm.jsx:53`, `components/arms/ObsKeyQuestions.jsx:20`, `components/home/HomeLive.jsx:28` | Use `components/dbviz/lib.js` `getJson` (or `lib/news.js`) instead. |
| E7 | `useWidth` (chart width hook) | 6 in `site/src` (`dbviz/lib.js`, `analysis/lib.jsx`, `arms/obs/Figures.jsx`, `provisions/MethodFigures.jsx`, `observatories/ValueCharts.jsx`, `observatories/Step2Charts.jsx`) | Keep `dbviz/lib.js`. |
| E8 | `fmtDate` | 6 in `site/src` (`research/lib.js`, `dbviz/lib.js`, `hub/lib.js`, `analysis/lib.jsx`, `lib/debates.js`, `search/GlobalSearch.jsx`) | Keep one; check that every page keeps its date format (visible output must not change). |
| E9 | `safeUrl` | 4 in `site/src` (`observatory/lib.js`, `research/lib.js`, `hub/lib.js`, `home/HomeLive.jsx`) | Keep the `URL`-parsing one (`observatory/lib.js`); `research/lib.js` only tests the prefix. |
| E10 | `niceMax` (chart axis top) | 4 in `site/src` (`dbviz/Charts.jsx`, `arms/obs/Charts.jsx`, `analysis/Trends.jsx`, `observatories/ValueCharts.jsx`) | Bodies differ (different steps), so merging changes axes. Recommendation: leave, or merge only where the steps are equal. |
| E11 | `usd` (money format) | 11 in `admin/src/pages` (`agents/Agents.jsx`, `automation/Schedules.jsx`, `automation/Cycle.jsx`, `ask/AskUsage.jsx`, `intel/Monthly.jsx`, `news/common.jsx`, `commerce/shared.jsx`, `Dashboard.jsx`, `core/CostControl.jsx`, `core/Jobs.jsx`, `core/Backlog23Nov.jsx`) | Two styles ("$" and "US$"); one helper in `admin/src/ui.jsx` with the style as a parameter. |

### F. Build outputs and large files

| # | Where | Finding |
| --- | --- | --- |
| F1 | Ten Python wheel files in the working-copy root (`click`, `cloudpickle`, `defusedxml`, `joblib`, `nltk`, `pyphen`, `regex`, `setuptools`, `textstat`, `tqdm`; 6.3 MB) | Not in git (`*.whl` is in `.gitignore`), nothing names them, not installed. Leftovers of the plain-language measurement. Candidate to delete from the working copy (already flagged by `docs/CODE-AUDIT-2026-12-01.md`). |
| F2 | Build folders `site/dist` (69 MB), `site/app-dist` (37 MB), `admin/dist`, `admin/demo-dist`, `api/storage` (75 MB) | All ignored by `.gitignore`; none tracked. No action. |
| F3 | Videos tracked in git: `site/public/video/*` (about 37 MB) and `design/film/prelaunch/*` (about 27 MB) | Used: the home page (`site/src/content/home-design.json`) and `design/film/render-all.sh`. Not a deletion candidate. Note for the owner: Git LFS would keep the repository small; that is a separate decision. |
| F4 | `api/schema.sql` | Missing, while CI runs `npm run schema:snapshot -- --check` against it (`api/scripts/schema-snapshot.mjs`). Not unused code; listed so it is not forgotten (needs a PostgreSQL 17 server). |

### G. Debug code, commented-out code, TODOs

- **`console.log`:** none in `site/src` or `admin/src` outside the demo files. In `api/src` 75 files print with
  `console.log`, all of them command-line entry points run by `package.json` scripts, except two that are
  deliberate development-only mail and code printers (`api/src/mailer.ts:15`, `api/src/account/whatsapp.ts:73`, both
  only when the environment is `development`, the second masks the number). **No candidate.**
- **Commented-out code:** the only run of commented code lines is a usage example in a header comment
  (`api/src/jobs/observatories-collect.ts:7-9`). **No candidate.**
- **TODO / FIXME / XXX:** none, apart from the id pattern `GOV-XXX-00` and the word list of the confidential-text
  filter (`api/src/weekly/confidential.ts:22`). **No candidate.**

### H. Placeholder or fake code paths in public builds; hard-coded numbers

- The three review and design previews (`site/src/lib/news-design-preview.js` with
  `content/news-design-preview.json`, `news-digest-preview.js`, `obs-review-preview.js`) only switch on with a build
  flag that is never set for production, and `site/scripts/check-public-build.mjs` fails a build that carries a sample
  without the preview flag. Admin sample data lives only in the demo build (alias, "Demo" bar). **No candidate**; only
  `sampleBanner` (A26) is dead.
- Numbers: the counts that pages state come from data (`site/src/lib/database-count.js`, the In numbers blocks, the
  API). The pattern search found no count typed into a component. Two code comments name a count that could go stale
  ("the 31 provisions", `site/src/components/provisions/ProvisionMatrix.jsx:3` and `:7`); they are comments, not
  shown text. **No candidate.**
- Personal names: the only hit is the existing About page portrait `.jpg` in `site/public/images/about/`, unreferenced
  (the page uses the `.webp`); kept by owner decision pending (`docs/CODE-AUDIT-2026-12-01.md`). No new file added.

## Counts

- Dead exports found (section A): 33 names in 27 rows (26 in `api/`, 7 in `site/`, 0 in `admin/`). After the review:
  **29 names in 23 rows approved** (22 in `api/`, 7 in `site/`); 4 names kept (A4, A5, A6, A14).
- Files: 0 proven unused source files to delete; 1 folder (`api/scripts/codebooks/`) for an owner decision; 1 finished
  one-off (`api/scripts/phase1-counts.mts`) recommended kept as a record.
- Packages: 0 to remove (9 tool hits checked, all used).
- Duplicate helper groups: 11 (about 70 copies).
- Large or stray files: 10 wheel files outside git (approved for removal from the working copy); no tracked build output.
- Debug code, commented-out code, TODOs, placeholder paths in public builds, hard-coded counts: 0 found.
