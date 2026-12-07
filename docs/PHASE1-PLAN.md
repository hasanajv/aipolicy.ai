# Phase 1 plan: regroup into 8 databases and 4 observatories (7 Dec 2026)

Mapping pass only (grep, no edits). Binding: `docs/prompts/MONDAY-2026-12-07.md` §0 and Phase 1. Presentation layer only:
labels, menus, pages, filters, forwards. Table names, record IDs, `ds_datasets.id` values, API slugs and record addresses
stay as they are. Nothing is deleted. No table merge is proposed (so no ASK is needed for a migration that merges data).

## 1. Current state

### Databases (site card keys = `ds_datasets.id`; cards: `site/src/content/arms/databases.json` → `cards.items`, groups `cards.groups`)

| id | Current public name | Main route(s) | Listed at |
|---|---|---|---|
| law-and-standards | Global AI Law & Standards Database | /intelligence-hub/law-and-standards/, /intelligence-hub/record/ | databases.json:37,242 (card group "laws"); api migrations/042_datasets.sql:81; admin sections.jsx:76 |
| law-provisions | AI Law Provision Matrix | /ai-law-provisions/ (+ changes/, methodology/) | databases.json:329; features.json:164-169 (provisionHistory); admin sections.jsx:84 (prefix provision-matrix) |
| state-duties | Duties on the state (feature OFF) | /ai-law-provisions/state-duties/ | databases.json:336; features.json:186 (stateDuties, on:false); admin sections.jsx:84 |
| governance-implementation | AI Governance Implementation Database | /governance-implementation/ (+ codebook/, indicator/, jurisdiction/) | databases.json:69,317 (NOT in cards.groups); 042_datasets.sql:125; admin sections.jsx:95 |
| standards-implementation | Standards Implementation Tracker | /standards-implementation/ (+ record/, methodology/) | databases.json:65,302 (group "laws"); 042:128; admin sections.jsx:94 |
| algorithm-register | Global Algorithm Register | /intelligence-hub/algorithm-register/ (+ system/, systems/, country/, changes/, methodology/…) | databases.json:51,272 (group "government"); 042:93; admin sections.jsx:87 |
| impact-assessments | AI Impact Assessment Registry | /impact-assessments/ (+ methodology/, record) | databases.json:55,287 (group "government"); 042:110; admin sections.jsx:93 |
| evaluations | AI System Evaluation & Audit Database | /evaluations/ (+ methodology/) | databases.json:12,200 (group "oversight"); 042:116; admin sections.jsx:72 |
| incident-map | AI Incident Map | /registry/incident-map/ (+ case/, cases/, changes/, timeline/, methodology/) | databases.json:8,185 (group "harm"); 042:60; admin sections.jsx:66 |
| bias-registry | aipolicy Bias Registry (hidden until it operates) | /registry/, /report-bias/ | databases.json:85,227; features.json:41; 042:71; admin sections.jsx:60 |
| enforcement | AI Enforcement & Litigation Tracker | /enforcement/ (+ methodology/) | databases.json:41,257 (group "oversight"); 042:119; admin sections.jsx:86 |
| accountability | AI Accountability & Remedy Database | /accountability/ (+ record/, methodology/) | databases.json:16,215 (group "harm"); 042:122; admin sections.jsx:73 |
| research-publications | Research Publications | /research-publications/ (+ methodology/) | content/research-publications.json; 290_observatory_records.sql:162; admin sections.jsx:122 |

Current card groups (`cards.groups`): laws (law-and-standards, law-provisions, standards-implementation), government
(algorithm-register, impact-assessments), oversight (evaluations, enforcement), harm (incident-map, accountability, bias-registry).
Second, older grouping in databases.json:32-70 (laws / public-sector / implementation) feeds the hub entrance.

### Observatories (`site/src/content/arms/observatories.json:196-276`, route `site/src/pages/observatories/[slug].astro` via getStaticPaths; API `api/src/modules/observatories/definitions.ts`)

| slug (= API slug) | ds_datasets id | Current name | Route | Lines |
|---|---|---|---|---|
| frontier-ai | frontier-ai-observatory | Frontier AI & Models Observatory | /observatories/frontier-ai/ | observatories.json:198; definitions.ts:37 |
| ai-safety | ai-safety-observatory | AI Safety & Alignment Observatory | /observatories/ai-safety/ | :211; definitions.ts:60 |
| ai-risk | ai-risk-observatory | AI Risk Intelligence Observatory | /observatories/ai-risk/ | :224; definitions.ts:84 |
| ai-geopolitics | ai-geopolitics-observatory | AI Geopolitics & Strategy Observatory | /observatories/ai-geopolitics/ | :238; definitions.ts:111 |
| ai-socioeconomic | ai-socioeconomic-observatory | AI Socioeconomic Impact Observatory | /observatories/ai-socioeconomic/ | :251; definitions.ts:133 |
| ai-research | ai-research-observatory | AI Research Intelligence Observatory | /observatories/ai-research/ | :264; definitions.ts:156 |

Observatory record datasets (obs_records.dataset, migrations 290, 310-319): ai-models, research-publications,
observatory-developments (column `observatory` = one of the six slugs), safety-commitments, safety-frameworks,
strategic-measures (tracks threshold / export_control / investment), ai-risk-register, ai-security-incidents,
ai-risk-assessments, socioeconomic-evidence, socioeconomic-indicators, public-opinion-ai.
Admin nav groups them: `admin/src/sections.jsx:251-257` (NAV: "AI Bias", "Intelligence Hub", "Observatories" with 6 obsv* + 12 dataset items).

### Where the grouping is shown (besides the above)
- Menus: `site/src/content/navigation.json:6-13,102-107` (link only); app tabs `site/src/content/app.json:10-12,22-24,45-51` and
  `site/src/components/AppTabBar.astro` (tabs point at /databases/ and /observatories/, which render the grouping).
- Rendering: `site/src/pages/databases.astro`, `site/src/components/arms/DatabasesArm.jsx`, `site/src/pages/observatories.astro`,
  `site/src/components/arms/Observatories.jsx`, `site/src/components/arms/obs/*`, `site/src/components/hub/HubEntrance.jsx:1,92`,
  `site/src/components/home/HomeLive.jsx:3`, `site/src/components/BiasDatabases.jsx`, `site/src/components/explorer/adapters.js`.
- Counts in wording (grep `(six|ten|…) (observatories|databases)`): observatories.json:7,19; home.json:250; home-design.json:71,124;
  about.json:34; services.json:31; arms/five-arms.json:20; architecture.json:173,464; app.json:2; hub/ui-register.json:49;
  about/HowBuilt.astro:7; pages/intelligence-hub.astro:2,12; observatories/[slug].astro:2. changelog.json lines are history: do not edit.
- Names in wording: home-design.json:46,90,118-128; home.json:249-251,376,391-392; about.json:26-36,64,126; services.json:12-32,72;
  architecture.json:111-174,274-275,396-464,669-680,756,825-932; blueprint.json:23-31,72; arms/five-arms.json:3-20,49-67,117-179;
  arms/analysis.json:9,24,50,209,232,244,266,274,289-290; arms/research.json:101; glossary.json; plain-words.json;
  Blueprint drawing `site/src/components/ds/blueprint/data.js`.
- API: dataset registry `api/src/modules/intelligence/datasets.ts:44 (RECORD_OBSERVATORIES), :69-104 (ADAPTERS), :122 (publicDatasets reads
  ds_datasets.name)`; coverage `api/src/modules/coverage/compute.ts:28-34 (APPLICABLE)`, `coverage/public.ts:38-66`, `coverage/report.ts`;
  search `api/src/modules/search/sync.ts:16-21 (TYPE_DATASET)`; monthly update `api/src/jobs/monthly-update-report.ts:13-24 (MU_DATASETS, old names)`,
  `monthly-update.ts:173-176,291-333`, `monthly-update-approve.ts:44-165`; observatory defs `observatories/definitions.ts`.
- Admin: `admin/src/sections.jsx:60-122,251-257`, `admin/src/pages/core/Datasets.jsx`, `pages/observatory/index.jsx`,
  `pages/observatory/Governance.jsx`, `pages/approvals/UpdateApprovals.jsx`, `pages/automation/Schedules.jsx`, `databases.js`;
  demo data `demo-monthly-update.js:12-13,21-23,65`, `demo-coverage.js:13`, `demo-db-workspace.js`, `demo-intel-observatories.js`,
  `demo-workspaces.js`, `demo-owner.js`, `demo-roles.js`, `demo-sources.js`, `demo-agents.js`, `demo-automation.js`, `backend-demo.js`.

## 2. Mapping old → new (approved names and descriptions, verbatim from Phase 1)

### 8 databases in 4 groups (group headings in this order: The rules · The systems · The harms · The consequences)

| Group | # | New name | One-line description | Made from (ids kept) |
|---|---|---|---|---|
| The rules | 1 | AI Law & Standards Database | What the rules on AI say, law by law and article by article. | law-and-standards + law-provisions (its "Compare article by article" view) |
| The rules | 2 | Rules in Practice Tracker | Whether the rules are applied: regulators named, deadlines met, guidance issued, duties on the state. | governance-implementation + standards-implementation + state-duties |
| The systems | 3 | Global Algorithm Register | The AI systems public bodies use, each with its impact assessment where one is published. | algorithm-register + impact-assessments |
| The systems | 4 | AI Evaluation & Audit Database | Whether AI systems were tested, and what the tests found. | evaluations |
| The harms | 5 | AI Incident Map | Documented cases where AI harmed people. | incident-map |
| The harms | 6 | aipolicy Bias Registry | What people report to us, as anonymous counts only. | bias-registry (stays hidden until it operates) |
| The consequences | 7 | AI Enforcement & Litigation Tracker | What regulators and courts did. | enforcement |
| The consequences | 8 | AI Remedy Database | Whether the people affected got anything back: compensation, a decision reversed, a system withdrawn. | accountability (renamed) |

Research Publications (research-publications) → the library of Research & Analysis (/research/library/).

### 4 observatories

| # | New name | One-line description | Made from |
|---|---|---|---|
| 1 | Frontier AI & Commitments Observatory | What AI companies release and promise. | frontier-ai + geopolitics draw `instruments` (export controls, chips/compute) + strategic-measures tracks threshold/export_control |
| 2 | AI Policy Pipeline Observatory | What governments plan and promise: bills in progress, consultations, national strategies, upcoming deadlines. | geopolitics draw `strategies` + deadlines board (`components/state-duties/DeadlinesBoard.jsx`) + "what changed" pages (/intelligence-hub/changes/ and the per-database changes/ pages) |
| 3 | AI Safety & Risk Observatory | How serious risks develop. | ai-safety + ai-risk |
| 4 | AI & Society Observatory | What AI does to people's lives: work, wages, public services, rights. | ai-socioeconomic |

- ai-research (AI Research Intelligence) → a tool inside Research & Analysis (/research/intelligence/).
- Geopolitics records that fit neither 1 nor 2 (draw `agreements`, strategic-measures track `investment`, geopolitics-topic
  publications/news, observatory-developments with observatory='ai-geopolitics' not classifiable) → stay stored, not shown,
  listed by id in `docs/prompts/MONDAY-PROGRESS.md` for the owner's decision (list produced by the counts script, §5).
- Observatories remain views over records (OBSERVATORIES.md §0). API slugs stay; the site maps new slug → old API slug(s) + draw filter.

## 3. New routes and forwards (becomes docs/REDIRECTS-2026-12.md)

One page per merged database; its sections/filters (`?part=<id>`) show each part it was made from. Record, method,
codebook and changes sub-pages of every part keep their addresses (record IDs unchanged), with the breadcrumb pointing to the new page.

| New page | Sections / filters |
|---|---|
| /intelligence-hub/law-and-standards/ (DB 1, kept) | Records · Compare article by article (= /ai-law-provisions/, kept as the view's address) |
| /rules-in-practice/ (DB 2, new) | ?part=governance (GovernanceHome) · ?part=standards (StandardsExplorer) · ?part=state-duties (only when feature stateDuties is on) |
| /intelligence-hub/algorithm-register/ (DB 3, kept) | Systems · ?part=impact-assessments (ImpactAssessmentExplorer) |
| /evaluations/, /registry/incident-map/, /registry/, /enforcement/, /accountability/ | kept, renamed where listed |
| /observatories/frontier-ai-commitments/ | ?part=models · ?part=export-controls |
| /observatories/policy-pipeline/ | ?part=strategies · ?part=deadlines · ?part=changes |
| /observatories/safety-risk/ | ?part=safety · ?part=risk |
| /observatories/ai-society/ | (single) |
| /research/library/ | Research Publications explorer |
| /research/intelligence/ (new) | AI Research Intelligence tool |

| Old address | Forwards to |
|---|---|
| /governance-implementation/ | /rules-in-practice/?part=governance |
| /standards-implementation/ | /rules-in-practice/?part=standards |
| /ai-law-provisions/state-duties/ | /rules-in-practice/?part=state-duties (only once the feature is on; until then it stays as today, hidden) |
| /impact-assessments/ | /intelligence-hub/algorithm-register/?part=impact-assessments |
| /observatories/frontier-ai/ | /observatories/frontier-ai-commitments/ |
| /observatories/ai-geopolitics/ | /observatories/policy-pipeline/ |
| /observatories/ai-safety/ | /observatories/safety-risk/?part=safety |
| /observatories/ai-risk/ | /observatories/safety-risk/?part=risk |
| /observatories/ai-socioeconomic/ | /observatories/ai-society/ |
| /observatories/ai-research/ | /research/intelligence/ |
| /research-publications/ | /research/library/ |
| /research-publications/methodology/ | /research/library/#method (or kept; decide when building) |

Mechanism: add rules to `site/scripts/seo-redirects.mjs` (dist/_redirects, single 301 hop) AND emit a static stub page
(meta refresh + canonical + link) at each old index address, because the claude.ai preview artifacts do not honour _redirects.
`seo-check.mjs` fails on internal links to a redirect source, so every internal link must move to the new address in the same change.

## 4. File-by-file change list (three disjoint areas)

### A. site/ + app (owner: site agent)
- Content: arms/databases.json (cards.groups → 4 groups rules/systems/harms/consequences, 8 items, new names/oneLines; hub grouping :32-70),
  arms/observatories.json (4 items, new slugs, map to API slugs+draws, "Six observatories" count), navigation.json (labels unchanged; footer list if any),
  app.json (count "ten databases" :2; tab texts if they list names), features.json (stateDuties route; new route keys),
  home.json, home-design.json, about.json, services.json, architecture.json, blueprint.json, arms/five-arms.json,
  arms/analysis.json, arms/research.json (library + Research Intelligence tool), research-publications.json, glossary.json,
  plain-words.json, hub/ui-register.json — renaming and counts only.
- Pages: databases.astro, observatories.astro, observatories/[slug].astro (new slugs), new rules-in-practice/index.astro,
  intelligence-hub/algorithm-register/index.astro (impact-assessments section), intelligence-hub/law-and-standards.astro
  (Compare view link), research/library.astro, new research/intelligence.astro, intelligence-hub.astro (counts), stub pages for old index addresses.
- Components: arms/DatabasesArm.jsx, arms/Observatories.jsx, arms/obs/* (data.js), hub/HubEntrance.jsx, home/HomeLive.jsx,
  BiasDatabases.jsx, explorer/adapters.js, about/HowBuilt.astro, ds/blueprint/data.js, AppTabBar.astro (check only),
  observatory/*Shell.astro breadcrumbs (Governance, Standards, ImpactAssessment, Accountability, ResearchPublications), provisions/ProvisionsShell.astro.
- Scripts: site/scripts/seo-redirects.mjs (rules), new site/scripts/check-redirects-2026-12.mjs (reads docs/REDIRECTS-2026-12.md, checks each
  old address forwards in dist/ and target exists). Doc: docs/REDIRECTS-2026-12.md.
- Approx. 45-50 files.

### B. admin/ (owner: admin agent)
- sections.jsx: NAV groups → "Databases" with 4 sub-headings (8 entries: law [+provision matrix tool], rulesInPractice [governance, standards, state duties],
  register [+impact], evaluations, incidents, registry, enforcement, accountability→"AI Remedy Database"), "Observatories" (4 entries; the 12
  record datasets become tools under their observatory; research-publications + obsvResearch move to "Research"). Entry ids and #/ routes kept.
- Each entry shows counts: reviewed / published awaiting review / held for review (new small component reading the API counts endpoint, area C).
- pages/core/Datasets.jsx, pages/observatory/index.jsx, pages/observatory/Governance.jsx, pages/approvals/UpdateApprovals.jsx,
  pages/automation/Schedules.jsx, databases.js — names.
- Demo data: demo-monthly-update.js, demo-coverage.js, demo-db-workspace.js, demo-intel-observatories.js, demo-workspaces.js,
  demo-owner.js, demo-roles.js, demo-sources.js, demo-agents.js, demo-automation.js, backend-demo.js (+ counts per new group).
- Approx. 18-20 files.

### C. api/ (owner: api agent)
- New `api/src/modules/datasets/grouping.ts`: the single source of the 8+4 grouping (group, number, approved name, oneLine, member ids,
  observatory → API slugs + draw filters, hidden geopolitics rule). Everything below reads it.
- intelligence/datasets.ts (publicDatasets: add group/position from grouping.ts; names), observatories/definitions.ts (names/short via grouping; keep slugs),
  coverage/compute.ts, coverage/public.ts, coverage/report.ts (report per new group), search/sync.ts (+ search label per group),
  jobs/monthly-update-report.ts (MU_DATASETS names), monthly-update.ts, monthly-update-approve.ts, jobs/coverage.ts.
- Migration (reversible, labels only): new `api/migrations/3xx_phase1_names.sql` — UPDATE ds_datasets SET name/short_name for
  evaluations, enforcement, accountability, impact-assessments, governance-implementation (042 still holds "…Observatory" names) and the
  four observatory rows; rollback lines with the old values. No table merge.
- Admin counts endpoint: reviewed / published-awaiting-review / held per new grouping entry (existing review state columns).
- Script api/scripts/phase1-counts.mjs (§5). Tests: update fixtures that assert names. Approx. 14-16 files.

## 5. Record counts before / after

`api/scripts/phase1-counts.mjs` (run with tsx like scripts/record-contract-report.mts):
- Opens the database in `DATABASE_URL` through `src/open-db.js` (`pglite://<copy of the preview database folder>`, the way
  docs/COVERAGE.md runs coverage: on a COPY, then `migrate`), never the original folder.
- Per old dataset id: count rows in its table (ADAPTERS in intelligence/datasets.ts and the observatory registry `obs_records`
  grouped by dataset), split by state: published-reviewed, published-awaiting-review, held, other.
- Then maps the same rows to the new 8+4 grouping via grouping.ts (observatory views counted per draw, plus the "hidden geopolitics" bucket).
- Prints a before/after table and asserts SUM(before rows per table) = SUM(after rows per table) (observatory views are views, counted
  separately, not added to totals). Writes the hidden-geopolitics id list to a JSON for MONDAY-PROGRESS.md.
- Run once before any edit (baseline) and once after Phase 1.

## Risks
1. Preview database location unknown in the working copy (no .pgdata found; COVERAGE.md used `scratchpad/p4e-pg`, may be cleared). Counts need it.
2. `ds_datasets.name` drives public names: renaming needs a migration (labels only) — confirm it counts as presentation layer.
3. "Deadlines board" lives inside Duties on the state (feature OFF, hidden) yet belongs to observatory 2; it cannot be shown until it operates.
4. strategic-measures collector keeps only the investment track (collect.ts:135), so most of it may fall into the hidden bucket.
5. governance-implementation is not in today's card groups (possibly not public); DB 2 must not show a part that does not operate.
6. Preview artifacts ignore _redirects: stub pages needed; seo-check forbids internal links to redirect sources.
7. AI Research Intelligence observatory has AI summaries (AI is OFF): the tool must show only records, no AI output.
