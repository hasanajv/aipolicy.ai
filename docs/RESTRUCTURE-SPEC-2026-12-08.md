# Restructure spec: the publication bar (owner decisions 14, 15, 16), 8 Dec 2026

Status: **applied 8 Dec 2026 (final clean-up).** The bar was rerun after the deep research; the rows that still failed are listed, with what was done, in `api/data/research-2026-12/adjudication/section-bar-final.txt` (Changelog v1.24.0). Most rows of this provisional spec passed by then and were not removed. **provisional, counts of 8 Dec morning.** Decision 15 says deep research comes first and the bar is applied only after it. Nothing in this spec is removed yet. When research on the thin sections ends, rerun the bar (§1.1). Then apply §2–§6 only to the rows that still fail. A section that still fails after that rerun is removed permanently.

Decision 14 set the bar. Decision 15 set the order and what happens to records. Decision 16 keeps the Remedy Database whatever the bar says. The **aipolicy Bias Registry is EXEMPT** (decision 14 addendum). It stays exactly as it is (pages, form, structure) and is left out of every removal and film edit below. The **AI Remedy Database is KEPT (owner, decision 16)**, also outside the bar.

## 1. The bar, measured

### 1.1 How it is measured (rerun this)

```
cp -r <scratchpad>/phase1-pg-after <scratch>/bar-copy      # a COPY; other jobs write to the original
cd api && DATABASE_URL=pglite://<scratch>/bar-copy npx tsx scripts/section-bar.mts [--json out.json]
rm -rf <scratch>/bar-copy
```

`api/scripts/section-bar.mts` only reads: it runs SELECTs and no migration. It prints the table below, the top five sources of each row and an optional JSON file. Its counting rules are written at the top of the script:

- **Records** are rows in their published state only. For the Algorithm Register that means not hidden and not withdrawn; for Governance, the confirmed public values.
- **Independent sources** are the distinct registrable domains (eTLD+1) of every source or evidence URL the records carry. Two-label public suffixes are collapsed, so `oag.ca.gov` counts as `ca.gov` and `ncsc.gov.uk` stays `ncsc.gov.uk`. Different pages of one site count once. The count is conservative: all `*.europa.eu` sites count as one source, and so does every page on `www.gov.uk`.
- **Jurisdictions** are the distinct non-empty country or jurisdiction codes of the published records. `EU` and `INT` count as one each.
- **Observatories are measured on their own records**: the `obs_records` datasets and the observatory developments. Their views over database records, such as Incident Map cases in the Risk view, are not counted again, because they would let any observatory pass on another database's data.
- **Part bar:** at least 20 records and at least 5 sources. Jurisdictions are not part of the part bar.
- **"Within 30%":** every measure is at least 70% of its bar.

The rows marked PROPOSED are the folds of §3. They are checked against the part bar like any other part.

### 1.2 Table (provisional, counts of 8 Dec morning; preview database `phase1-pg-after`, copied to /dev/shm because the scratchpad disk was full; the copy was deleted afterwards)

| Section / part | Records | Sources | Jurisdictions | Verdict |
|---|---:|---:|---:|---|
| **1 AI Law & Standards Database** | 309 | 271 | 104 | PASS |
| ↳ Laws, bills and regulations (/intelligence-hub/regulations/) | 140 | 143 | 53 | PASS |
| ↳ Policies and strategies (/intelligence-hub/policies/) | 141 | 128 | 89 | PASS |
| ↳ International agreements (/intelligence-hub/international/) | 28 | 28 | 0 | PASS |
| ↳ Compare article by article (/ai-law-provisions/), cells | 770 | 17 | 16 | PASS |
| ↳ Provision changes (/ai-law-provisions/changes/), text versions | 28 | 17 | 16 | PASS |
| ↳ Implementation tracker (/intelligence-hub/implementation/) | 0 | 0 | 0 | REMOVE |
| ↳ Bills step by step (/intelligence-hub/law-and-standards/bills/) | 11 | 4 | 2 | REMOVE |
| ↳ Compare proposals (/intelligence-hub/law-and-standards/compare-proposals/) | 8 | 6 | 0 | REMOVE |
| **2 Rules in Practice Tracker** | 325 | 89 | 72 | PASS |
| ↳ Governance implementation (/rules-in-practice/) | 76 | 57 | 53 | PASS |
| ↳ Standards implementation (/rules-in-practice/standards/) | 40 | 7 | 5 | PASS |
| ↳ Duties on the state (/ai-law-provisions/state-duties/), duties | 87 | 6 | 6 | PASS |
| ↳ Duties on the state: delivery checks | 122 | 34 | 33 | PASS |
| **3 Global Algorithm Register** | 10177 | 48 | 48 | PASS |
| ↳ Systems (/intelligence-hub/algorithm-register/) | 9985 | 36 | 48 | PASS |
| ↳ Impact assessments (/intelligence-hub/algorithm-register/impact-assessments/) | 192 | 17 | 4 | PASS |
| ↳ Register changes (/intelligence-hub/algorithm-register/changes/) | 0 | 0 | 0 | REMOVE |
| **4 AI Evaluation & Audit Database** | 27 | 7 | 5 | REMOVE |
| **5 AI Incident Map** | 190 | 283 | 35 | PASS |
| ↳ Incident Map changes (/registry/incident-map/changes/) | 192 | 283 | 35 | PASS |
| **6 aipolicy Bias Registry** | 0 | 0 | 0 | EXEMPT (owner, decision 14) |
| **7 AI Enforcement & Litigation Tracker** | 117 | 43 | 23 | PASS |
| **8 AI Remedy Database** | 28 | 14 | 9 | KEPT (owner, decision 16) |
| **9 Where to turn (hidden until go-live)** | 34 | 32 | 27 | REMOVE |
| **10 Public AI Procurement Database (hidden until go-live)** | 692 | 4 | 17 | REMOVE |
| **O1 Frontier AI & Commitments Observatory** | 521 | 22 | 5 | PASS |
| ↳ Models (/observatories/frontier-ai-commitments/models/) | 13 | 7 | 5 | REMOVE |
| ↳ Commitments Tracker (/observatories/frontier-ai-commitments/commitments/) | 484 | 15 | 1 | PASS |
| ↳ Chips and export controls (/observatories/frontier-ai-commitments/export-controls/) | 0 | 0 | 0 | REMOVE |
| ↳ Frontier developments (feed) | 24 | 8 | 2 | PASS |
| **O2 AI Policy Pipeline Observatory** | 17 | 9 | 3 | REMOVE |
| ↳ Strategic measures (own records) | 0 | 0 | 0 | REMOVE |
| ↳ Geopolitics developments (held from view by placeOf) | 11 | 4 | 3 | REMOVE |
| ↳ Where the debates stand (/observatories/policy-pipeline/debates/) | 6 | 7 | 0 | REMOVE |
| **O3 AI Safety & Risk Observatory** | 126 | 20 | 5 | PASS |
| ↳ Safety commitments | 38 | 9 | 0 | PASS |
| ↳ Safety frameworks | 25 | 11 | 3 | PASS |
| ↳ Risk register | 34 | 4 | 3 | REMOVE (within 30%) |
| ↳ Security incidents | 12 | 2 | 1 | REMOVE |
| ↳ Risk assessments | 9 | 5 | 4 | REMOVE |
| ↳ Safety research (view of research publications) | 0 | 0 | 0 | REMOVE |
| ↳ Safety and risk developments (feed) | 8 | 3 | 2 | REMOVE |
| ↳ PROPOSED: Risk register, assessments and security incidents as one part | 55 | 7 | 4 | PASS |
| ↳ PROPOSED: Developments of the remaining observatories, one feed | 32 | 10 | 3 | PASS |
| **O4 AI & Society Observatory** | 190 | 5 | 52 | REMOVE |
| ↳ Official indicators | 106 | 1 | 37 | REMOVE |
| ↳ Public opinion | 75 | 1 | 25 | REMOVE |
| ↳ Evidence tracker (studies) | 0 | 0 | 0 | REMOVE |
| ↳ Society developments (feed) | 9 | 4 | 2 | REMOVE |
| ↳ Research & Analysis: library / AI Research publications (/research/library/, /observatories/ai-research/) | 0 | 0 | 0 | REMOVE |


The figures have moved since the audit of the same morning. Enforcement now has 117 published records (98 at the audit), and the Incident Map has 190 (189).

**Borderline passes.** Both observatories that pass do so on exactly 5 jurisdictions:
- **AI Safety & Risk** reaches 5 only if `INT` (the International AI Safety Report) counts. Its five are US, GB, INT, EU and KR.
- **Frontier AI & Commitments** gets its 5 from the 13 model records: CH, CN, DE and FR have one model each. 481 of the 484 promises have no country.

If the owner wants `INT` excluded, or developer home countries not counted as jurisdictions, both observatories fail. The script is the place to change that rule (`jur`).

**Likely to return soon** (failing now, every measure within 30% of the bar):
- AI Safety & Risk, part *Risk register*: 34 records, 4 sources, 3 jurisdictions. It needs 1 more source. It passes today inside the proposed fold.

Near-misses outside 30%, where research is running today:
- **AI Evaluation & Audit:** 27 records, 7 sources, 5 jurisdictions. It needs 23 records and 3 sources; 5 records are held.
- **Where to turn** (hidden): 34 records, 32 sources, 27 jurisdictions. It needs 16 records; 25 are held.
- **AI & Society:** 190 records, 5 jurisdictions, but only 5 sources. It needs 5 more independent producers; the 16 held studies would add some.

Remedy (kept) and the observatories also receive new records today. **Rerun the script before acting.**

**Hidden databases 9 and 10** are not on the public site today. Under the bar they stay hidden, and their go-live condition becomes "passes the bar".
- **Where to turn** fails on records.
- **Public Procurement** fails on sources: its 692 notices come from 4 portal domains (`service.gov.uk`, `usaspending.gov`, `europa.eu`, `sam.gov`). Counted by buying organisation instead, it would pass. That is an owner call; this spec keeps the strict domain rule.

**Already off for other reasons.** Some features fail the bar but are off by feature switch already: `billsStepByStep`, `compareProposals` and `debatePages`. Note that `billsStepByStep` and `compareProposals` are on in the `pre` profile, so they *are* in the prelaunch film and build.

**Commitments Tracker.** It passes (484 / 15 / 1), but its feature `commitmentsTracker` is still off. The Frontier observatory passes only because of it. Without it, the public page shows 13 models and 24 developments, which fails. So the tracker must be switched on together with this restructure (owner decisions 7 and 8: anything that operates is switched on).

## 2. Each REMOVE: where its records go, what disappears, where old URLs forward

General rules:
- **Records:**
  - No record is deleted.
  - Records that fit a remaining database move there as a filtered collection.
  - After the final rerun (decision 15), the rest are set unpublished with the reason **"section removed (owner decision 15)"**. They stay in the internal database for the audit trail.
  - Record IDs never change.
- **Old addresses:**
  - Every old page address forwards with a 301. Add the forwards to `site/src/content/redirects-2026-12.json`, which feeds `pages/[...moved].astro` and `scripts/seo-redirects.mjs`, and to `docs/REDIRECTS-2026-12.md`.
  - Repoint existing forwards so there are no chains: today `/observatories/ai-geopolitics/` goes to `/observatories/policy-pipeline/`, and `/observatories/ai-socioeconomic/` goes to `/observatories/ai-society/`.
  - `scripts/check-redirects-2026-12.mjs` must pass.
- **Temporary removal (provisional phase):** if something must be hidden before the final rerun, use a `features.json` key with no profile on, plus `routes` and a `fallback`. `drop-hidden-pages.mjs` and `seo-redirects.mjs` then remove the pages and forward them.
- **Permanent removal (after the rerun):** delete the pages, components, content entries and grouping entries.

| Removed | Its published records go to | Pages and routes that disappear | Old URL → forward |
|---|---|---|---|
| **Database 4, AI Evaluation & Audit** (27) | 14 public-sector algorithm evaluations go to the **Global Algorithm Register** as the filtered collection "Evaluations and audits" (`?part=evaluations`), linked from the matching system entries. 13 AI-model and AI-system evaluations go to the **AI Safety & Risk Observatory**, which already draws them ("Evaluations and audits"), as the collection "Evaluations of AI models". Neither collection gets its own part page, because each is under 20. | `/evaluations/`, `/evaluations/methodology/`, `/evaluations/record/` (and `[key]`); `EvaluationShell/Explorer/Record`; its `DATABASES_8`/`DATABASES` entry; the `BIAS_DBS` entry in `lib/app-nav.js`; risk-profile step "testing" (`in-numbers.json` `steps.testing`, `api/src/modules/numbers/risk-profiles.ts` STEPS); the `arms/databases.json` card | `/evaluations/` → `/intelligence-hub/algorithm-register/?part=evaluations`; `/evaluations/methodology/` → `/intelligence-hub/algorithm-register/methodology/`; record pages `/evaluations/record/<id>` → the record in its new place (public-sector: `/intelligence-hub/algorithm-register/?part=evaluations#<id>`; AI-model: `/observatories/safety-risk/?collection=evaluations#<id>`) |
| **O2 AI Policy Pipeline Observatory** (0 own, 17 incl. hidden developments and debates) | Its views are already database records and stay where they are: strategies and agreements are AI Law & Standards (`/intelligence-hub/policies/`, `/intelligence-hub/international/`); deadlines are Rules in Practice (Duties on the state); "What changed" is `/intelligence-hub/changes/`. The 11 geopolitics developments are already held from view (`placeOf`). Their 4 sources are federalregister, europa, gov.uk and govinfo; at the final rerun, those about export rules go to Law & Standards as candidates, and the rest are unpublished. The 6 debates (p10 `debate`) are unpublished with the reason. The 3 strategic-measure candidates stay candidates. | `/observatories/policy-pipeline/` (and its `[part]` pages), `/observatories/policy-pipeline/debates/` (and `[slug]`); `DebatesShell`, `Stages`, `KeyTextCard`, `lib/debates.js` (debate pages only); `methodology/ai-geopolitics.json` (as an observatory method); `OBSERVATORIES[1]`; the `ai-geopolitics` API view `/v1/observatories/ai-geopolitics` and `/v1/debates`; the film beat `dw` | `/observatories/policy-pipeline/` and `/observatories/ai-geopolitics/` → `/intelligence-hub/policies/`; `…/policy-pipeline/debates/*` → `/intelligence-hub/law-and-standards/` |
| **O4 AI & Society Observatory** (190 / 5 sources) | There is no database home: the indicators are Eurostat series, the opinions are one Pew survey, and the developments are society news. At the final rerun they are unpublished with the reason. Until then they stay reachable through search and the country pages. The 16 held studies stay candidates; if research brings at least 5 more producers, the observatory returns as a new release. | `/observatories/ai-society/` (and parts); `methodology/ai-socioeconomic.json`; `OBSERVATORIES[3]`; `/v1/observatories/ai-socioeconomic`, `/v1/socioeconomic-indicators`, `/v1/public-opinion-ai`, `/v1/socioeconomic-evidence` (public list endpoints; admin endpoints stay) | `/observatories/ai-society/` and `/observatories/ai-socioeconomic/` → `/observatories/` |
| Part **Chips and export controls** (O1; 0) | none published (18 Law & Standards export-control candidates stay in review) | `/observatories/frontier-ai-commitments/export-controls/`; part `export-controls` in `arms/observatories.json` and `grouping.ts` (draws `instruments`, trackers `thresholds`, `export_controls`); the 2 zero tiles on the `/observatories/` card | → `/observatories/frontier-ai-commitments/` |
| Part **Models** (O1; 13) | Folded: the 13 models become a table ("AI models", with the CSV download) on the Frontier overview page. They are no longer a part page. | `/observatories/frontier-ai-commitments/models/` (part page) | → `/observatories/frontier-ai-commitments/#models` |
| Part **Compare proposals** (L&S; 8 rows) | The 8 compare rows are unpublished with the reason. The bills they compare stay AI Law & Standards records. | `/intelligence-hub/law-and-standards/compare-proposals/` and `compare-proposals.csv`; the `compareProposals` feature; its `views` row in `arms/databases.json`; the O1 part link | → `/intelligence-hub/law-and-standards/` |
| Part **Bills step by step** (L&S; 11) | The 11 bills are AI Law & Standards records (32 bills published) and stay there. The step pages (p10 `bill`, `key_text`) are unpublished with the reason. | `/intelligence-hub/law-and-standards/bills/` (and `[slug]`); the `billsStepByStep` feature | → `/intelligence-hub/regulations/?subtype=bill` |
| Part **Implementation tracker** (L&S; 0) | none (`intel_implementation` is empty) | `/intelligence-hub/implementation/`; its links in `arms/analysis.json`, `glossary.json`, `plain-words.json`, `lib/arm-of.js` | → `/intelligence-hub/law-and-standards/` |
| Part **Register changes** (Register; 0) | none | `/intelligence-hub/algorithm-register/changes/` (it returns when the first monthly refresh writes changes, as a new release) | → `/intelligence-hub/algorithm-register/` |
| O3 parts **Risk register** (34), **Security incidents** (12), **Risk assessments** (9) | **Folded** into one part, "Risk register and assessments", that passes (55 / 7). Security incident reports are a filter inside it. | the three separate part tabs and tiles | old part anchors and `?part=` → `/observatories/safety-risk/?part=risk` |
| O3 part **Safety research** (0) | none (160 candidates) | the tile "Safety research papers 0" and the draw `publications` in the safety view | – |
| Developments feeds (frontier 24 pass; safety and risk 8, society 9 fail) | **One feed** "Developments" for the two remaining observatories (32 / 10, which passes), shown on `/observatories/` and filtered on each observatory. The 9 society developments are unpublished with the reason. | per-observatory "Nothing new this month" blocks | – |
| Research & Analysis: **AI Research Intelligence** and **library publications** (0 published; 160 candidates) | none | `/research/intelligence/`, `/research/library/publications/`; `RESEARCH_PARTS`/`RESEARCH_PLACES` entries; the film list items "Research library" and "AI Research Intelligence" | `/research/intelligence/`, `/observatories/ai-research/` → `/research/`; `/research/library/publications/` and `/research-publications/` → `/research/library/` (or `/research/` if the library holds nothing else) |
| O2 and O4 parts (strategic measures 0, debates 6, indicators, opinion, evidence 0) | as their sections | as their sections | as their sections |

**For every row above, also remove these** (one pass; check each with `grep -rl`):
- **Navigation:** `content/navigation.json` has no entry per section, so nothing changes there. Change the observatory and database lists that the menu panels and the footer read: `arms/observatories.json` `items`, `arms/databases.json` `cards`, `home-design.json` menu blocks (`"/observatories/"` links: drop "AI Policy Pipeline"; "All four observatories" → "Both observatories"), and `lib/obs-address.js`.
- **Home:** `home.json:250` and the observatory block in `home-design.json:124-130`; `HomeLive` is unaffected (its five databases do not include Evaluations; confirm at build).
- **Counts and charts:** `databases.html` total and chart (`dbviz.json`), the `/observatories/` cards and tiles, `/v1/numbers/<db>`, `/v1/series/<db>` for removed ids, and `DATABASES_8`/`OBSERVATORIES_4` in `admin/src/grouping.js` and `api/src/modules/datasets/grouping.ts` (keep both in step).
- **Sitemap:** generated from the built HTML (`scripts/seo-sitemaps.mjs`). Removed pages drop out by themselves once they are deleted or noindexed; add the forwards to `seo-redirects.mjs` via the redirects file, and update `seo-known-issues.json` if it lists any of them.
- **App:** `lib/app-nav.js` (`BIAS_DBS` has `/evaluations/`; the observatories tab lists the 4), `app-promo.json`, and `site/app-dist` after rebuild.
- **Admin:** the public-preview links of removed sections ("open on site") in `demo-observatory.js`, `demo-intel-observatories.js`, `demo-db-workspace.js` and `demo-workspaces.js`. The admin workspaces and record editing stay, because research continues. Label them "not public: section below the bar (decision 14)".
- **API public endpoints:**
  - Stop listing removed sections in `/v1/datasets` and `/v1/observatories`.
  - Return 410 with a pointer for public list/export endpoints whose whole section is gone: `/v1/evaluations` → `/v1/algorithms?part=evaluations`; `/v1/observatories/ai-geopolitics` and `/v1/observatories/ai-socioeconomic`; `/v1/debates`; `/v1/socioeconomic-*`; `/v1/public-opinion-ai`. Do not return 404.
  - Record endpoints `/v1/records/<dataset>/<id>` keep working for moved records.
  - Update `openapi.ts` and the API changelog with a minor version.

## 3. The new structure after removal

**Databases: 7 shown in 4 groups**, plus 2 hidden until they pass. Names are kept, the order follows `DB_GROUPS`, and the display numbers are renumbered (dataset ids and URLs unchanged).

| Group | # | Database (approved name kept) | Parts shown |
|---|---|---|---|
| The rules | 1 | AI Law & Standards Database | Laws & regulations; Policies & strategies; International agreements; Compare article by article; Provision changes (`provisionHistory`) |
| The rules | 2 | Rules in Practice Tracker | Governance implementation; Standards implementation; Duties on the state (with delivery checks) |
| The systems | 3 | Global Algorithm Register | Systems; Impact assessments; collection "Evaluations and audits" (14, filter only). One-line becomes: "The AI systems public bodies use, each with its impact assessment, and any evaluation or audit, where one is published." (claim change: Changelog) |
| The harms | 4 | AI Incident Map | Cases; Changes; Timeline |
| The harms | 5 | aipolicy Bias Registry | EXEMPT, unchanged (shown as today: launch profile only) |
| The consequences | 6 | AI Enforcement & Litigation Tracker | – |
| The consequences | 7 | AI Remedy Database | KEPT (owner, decision 16) |
| (hidden) | – | Public AI Procurement Database; Where to turn | go-live only when they pass the bar |

**Observatories: 2**, in this order. The names are approved and kept.

| # | Observatory | Parts shown |
|---|---|---|
| 2.1 | Frontier AI & Commitments Observatory | Commitments Tracker (switch on); "AI models" table folded into the overview; Developments (shared feed, filtered) |
| 2.2 | AI Safety & Risk Observatory | Safety commitments; Safety frameworks; **Risk register and assessments** (proposed name for the fold of register + government risk assessments + security incident reports, 55 / 7); collection "Evaluations of AI models" (13, filter only); Developments (shared feed, filtered); Risk profiles (`riskProfiles`, still off; remove its "testing" step) |

Proposed names for the merged collections:
- "Risk register and assessments" (O3 part).
- "Evaluations and audits" (Register collection).
- "Evaluations of AI models" (O3 collection).
- "Developments" (one feed for both observatories).

**Research & Analysis** keeps the Accountability Index, Compare jurisdictions, Timeline, Trends, Signals and Charts others can embed. It loses Research library publications and AI Research Intelligence until they pass.

## 4. The intro film

Source: `design/film/source/`.
- `film-beats.json` (hand-edited) is the beat list.
- `film-data.json` is generated by `build-film-data.mjs` from `arms/databases.json` `cards`, `arms/observatories.json` `items`, `research/library-ui.json` and `features.json`.
- `intro-v3.html` holds the hand-made scenes. Its `TPL_TEXT` (line 798) writes the count sentence from the number of names shown, so the counts follow the data once it is regenerated.
- Captions are made from the on-screen text by `captions.py`.

The installed files are:
- `site/public/video/aipolicy-intro*.mp4|webm` and `aipolicy-intro*.en.vtt` (launch cut: 8 databases).
- `design/film/prelaunch/*` (prelaunch cut: 7 databases; the Bias Registry is off there).

| Scene (beat) | Today (caption) | After | Edit |
|---|---|---|---|
| d1 databases list | prelaunch "Seven databases, in four groups."; site cut "Eight databases, in four groups." | prelaunch **"Six databases, in four groups."**; site cut **"Seven databases, in four groups."** (Bias Registry stays in the launch list, exempt) | remove the Evaluations card from `arms/databases.json` `cards`; remove the `views` row "Compare proposals" under AI Law & Standards; regenerate. No hand edit. |
| o1 observatories list | "Four observatories, each a view over the same records." | **"Two observatories, each a view over the same records."** | remove `policy-pipeline` and `ai-society` from `arms/observatories.json` `items`; regenerate. Drop the now-unused `ai-society` icon in `intro-v3.html` line ~796 (optional). |
| o3 AI Safety & Risk close-up (main cut 7 s; not in the short cut) | "AI security threats, as documented. / Misuse of AI systems and attacks on them, from public reports." | The security-incident part on its own fails (12 records, 2 sources). Rewrite to the passing fold: kicker unchanged; h **"AI risks, <u class="mk">as documented</u>."**; s **"Risk statements and government risk assessments, each quoted from its source."** | `intro-v3.html` lines 482–487 (`data-beat="o3"`); the security-grid drawing may stay (a layout, no figures). Film wording: add to the Phase 7 wording pack. |
| r1 research list | names "Research library", "AI Research Intelligence" | removed until they pass | `research/library-ui.json` (film list source); regenerate |
| dw debates, rp risk profiles, ds Commitments "Due soon" | not in either cut (features off in both profiles) | dw: delete the beat (section removed permanently). ds: appears in the launch cut once `commitmentsTracker` is on (it passes). Decide whether it also goes into the prelaunch profile; otherwise no change. rp: unchanged. | `film-beats.json` |
| h4/a0 "Four arms" and all other scenes | unaffected | – | – |

**Re-render: yes.** Run `bash design/film/render-all.sh`. It renders both cuts (main and 60 s, landscape and vertical) and the captions, and installs the files into `site/public/video/` and `design/film/prelaunch/`. The previous files are archived in `design/film/archive/<date>/`. Run `--check-only` first and read the contact sheets for d1, o1 and o3. Update `design/film/source/SCENES.md` (o3 row) and write a `fact-check-v5.md` the way v4 was written.

## 5. Other places that state the structure or counts

These are copy changes to claims, so each one needs a Changelog entry. CLAUDE.md working rule: decision 14 authorises the reorganisation, so it is listed in the wording pack.

| File | Today | After |
|---|---|---|
| `content/about.json:34` | "four observatories, on frontier AI and commitments, the policy pipeline, safety and risk, and AI and society" | "two observatories, on frontier AI and commitments, and on safety and risk" |
| `content/home.json:250`, `content/services.json:31`, `content/arms/five-arms.json:20` | "Four observatories: frontier AI and commitments, the policy pipeline, safety and risk, and AI and society." | "Two observatories: frontier AI and commitments, and safety and risk." |
| `content/architecture.json:172,173,430,952` (How aipolicy is built) and `components/about/HowBuilt.astro` | "Four observatories …", "4 observatories" | "Two observatories …" |
| `content/arms/observatories.json` (intro "Four observatories. Each follows one field…", `items`, `views`, card tiles) | 4 items | 2 items; drop the pipeline, society, export and safety-research texts |
| `content/arms/databases.json` (`_status` "8 databases", `cards`, line 267 Evaluations card) | 8 | 7 in four groups; Evaluations card removed |
| `content/hub/ui-register.json:49` | "each of its eight databases is built to be updated every month" | "each of its seven databases …" |
| `content/home-design.json:124-130` | "All four observatories", link "AI Policy Pipeline" | "Both observatories"; link removed |
| `content/in-numbers.json` (risk-profile step "testing: AI Evaluation & Audit") | step present | remove the step, or point it to "Evaluations and audits (Global Algorithm Register)" |
| `content/app.json:2` | "eight databases in four groups" | "seven databases in four groups" |
| `pages/intelligence-hub.astro`, `components/hub/HubEntrance.jsx`, `components/arms/DatabasesArm.jsx`, `pages/observatories/[slug].astro`, `[part].astro`, `components/arms/Observatories.jsx`, `lib/obs-address.js` | "8 databases in 4 groups", "four observatories" (comments and UI) | follow the grouping, with no hard-coded numbers |
| Method pages: `content/methodology/evaluations.json`, `ai-geopolitics.json`, `ai-socioeconomic.json`, `ai-research.json` (whole page goes); `frontier-ai.json`, `ai-safety.json`, `ai-risk.json`, `compare.json`, `trends.json` (references to Evaluations, export controls, security incidents) | | edit or remove the references; `how-we-verify.json` and `methodology.json`: check for counts |
| `content/glossary.json`, `content/plain-words.json`, `content/search/ui.json`, `content/standards-implementation.json`, `content/accountability.json`, `content/governance-implementation.json`, `content/arms/advisory.json`, `content/corrections.json` | links to `/evaluations/`, the pipeline, society, implementation | repoint to the forwards in §2 |
| **Changelog** (`content/changelog.json`) | – | one entry: "Sections below the publication bar removed (owner decisions 14–16)". It lists each removed section and part, where its records went, the new counts (7 databases, 2 observatories), the film re-render and the forwards. Older entries stay as they are (history). |
| **"In numbers"** (`/v1/numbers/*`, `InNumbers.jsx`) and `/databases/` totals (`dbviz.json`) | totals include Evaluations and the four observatories | recomputed from the grouping. `databases.html` "published entries" changes; take the figure from the rebuilt data, never hand-type it |
| **OG images** (`scripts/og-images.mjs`) | one per built page, made from `<title>` | regenerated by the build; the images of removed pages vanish with them. The default `/og-image.png` has no counts (check). |
| **App store text** | none found: `app-promo.json` and `get-app` carry no section counts. Check `app-promo.json` for observatory names at build. | – |
| **API**: `openapi.ts` ("six observatories" text is already outdated), `routes/datasets.ts`, `routes/observatories.ts` comments | | "two observatories"; list from grouping |
| **Docs**: `docs/PHASE1-PLAN.md`, `docs/OBSERVATORIES.md`, `docs/REDIRECTS-2026-12.md`, `docs/WORDING-PACK-*` (film and the observatory names), `README.md` / `CLAUDE.md` if they state counts, `design/film/source/SCENES.md` | 8 + 4 | 7 + 2, with a link to this spec |

## 6. Checklist for the build agent

1. **Wait for the research** on Remedy, Evaluations, the observatories and the thin parts (decision 15). Then copy the preview database and run `api/scripts/section-bar.mts`. Use only that run's REMOVE rows; drop any rows of this spec that now pass.
2. **Switch on `commitmentsTracker`** (it passes, and Frontier depends on it). Leave the Bias Registry exactly as it is. Leave Remedy as it is.
3. **Records**, in one migration with an audit row each and no deletes:
   - Moved records go to their filtered collection: evaluations to the Register (14) and to O3 (13).
   - The rest are unpublished with the reason **"section removed (owner decision 15)"**.
   - The folds keep their records: O3 risk register, assessments and security incidents; the shared Developments feed; the Frontier models table.
4. **Grouping:** edit `api/src/modules/datasets/grouping.ts` and `admin/src/grouping.js` together: the 7 databases with renumbered display numbers, 2 observatories, the folds as parts, and no removed ids left in `parts`/`members`.
5. **Pages:** delete the routes and components in §2. Add each old address to `redirects-2026-12.json`/`docs/REDIRECTS-2026-12.md` (no chains). Run `check-redirects-2026-12.mjs` and `seo-check.mjs`, and check that no removed address returns 404.
6. **API:** remove the public list endpoints of removed sections (410 with a pointer), drop them from `/v1/datasets` and `/v1/observatories`, update `openapi.ts`, and bump the API minor version with a changelog line.
7. **Copy and counts:** make every edit in §5. Grep `four observatories|eight databases|8 databases|Policy Pipeline|AI & Society|Evaluation & Audit|/evaluations/|export-controls|compare-proposals|law-and-standards/bills|intelligence-hub/implementation|research/intelligence` over `site/src`, `admin/src`, `api/src` and `docs`. The only hits left should be the Changelog history, this spec and dormant admin code.
8. **App:** fix the tabs in `lib/app-nav.js`, then rebuild `app-dist`. **Admin:** relabel the public-preview links of removed sections as "not public".
9. **Film:** regenerate the data, edit beat o3, delete beat dw, run `render-all.sh --check-only`, look at the contact sheets, then run the full `render-all.sh`. Update `SCENES.md` and write `fact-check-v5.md`.
10. **Changelog:** add one entry (decisions 14–16) with the new counts, read from the rebuilt data.
11. **Build and publish:**
    - Run the full tests and the build (sitemaps and OG images regenerate).
    - Republish the website, app and admin previews (standing rule).
    - Merge to `main` (decision 8).
    - Tell the owner what is now visible.
