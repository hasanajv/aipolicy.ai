# Audit of the 8 databases and 4 observatories (8 Dec 2026)

This was a read-only audit. The sources were:

- **The database:** a copy of the preview database (`phase1-pg-after`, copied to `audit-pg-copy` and deleted afterwards). I ran `api/scripts/phase1-counts.mts` and my own profile queries on the copy.
- **The published site:** the built website `publish14/website`, served on 127.0.0.1:8911. I opened every page with Playwright at 1366 px, recorded every `/v1` call the page made (wrapping `preview-api.js`), and clicked every download link.

Scripts, raw JSON and screenshots are in `scratchpad/audit/` (`pass1.json`, `pass2.json`, `profile.json`, `shots/`).

## 0. Why "I do not see the data": the root cause

The published site has **no server**. `preview-api.js` intercepts every `/v1/...` call and answers it from the 28 JSON files in `website/data/`. These are snapshots built from `publish3/data-src` at about 06:30 on 8 Dec. That gives three effects.

1. **Any call not in the snapshot gets `404 not_found`.** Each component then hides itself or shows an empty state. These calls are never answered:
   - `/v1/numbers/<db>` and `/v1/series/<db>`. They feed the "In numbers" and "Over time" blocks on all 8 databases and 4 observatories. `InNumbers.jsx` and `OverTime.jsx` return `null` on a 404, so the blocks vanish silently. The database holds 3,797 `ts_points` rows for them.
   - `/v1/graph/records/...`, the "related records" block on every record page.
   - `/v1/records/<db>/<id>/meta`, the version and citation panel.
   - `/v1/governance-implementation/indicators/<id>`. Every indicator page says "No indicator was requested, or it is no longer public".
   - `/v1/intel/records/<id>/diff`.
2. **Every bulk download is blocked.** This covers CSV, JSON, Excel and R on each database page.
   - `export.csv`, `export.json` and `export.r.zip` show the notice "Bulk downloads are not included in this preview copy".
   - `.xlsx`, `/dataset`, `matrix.csv` and `/v1/state-duties/deadlines` show "This file is not included in this preview copy".
   - Separately, `answer()` still returns `401 sign_in_required` for `/v1/intel/dataset` and `/export.*` when a page fetches them. That contradicts API 1.17.0 ("open downloads without login", 1 Dec).
3. **The snapshot is older than the database.**

   | Database | Snapshot | Preview database |
   |---|---|---|
   | Enforcement | 81 published | 98 published |
   | Algorithm Register | 9,856 systems | 9,985 visible |
   | Law-provision matrix | 23 laws, 709 cells | 25 laws, 770 cells (missing: `us-il-hb3773`, `pe-l31814-regulation`) |

   The 17 newer enforcement IDs, for example `EN-FD19F4F7`, open a record page that says "No record was requested, or it is no longer public".

   `publish3/data-src/explorer.json` was rewritten at 09:24, after publish14 was built at 07:48, so a newer explorer is waiting to be published.

No page had a JS error. The only static-file 404 was `compare-proposals.csv`. Cross-origin calls were not intercepted.

## 1. The 12, with numbers from the preview database

"Pub" means published. "Held" means candidate, in review or awaiting verification. The jurisdiction count is over published rows. Fill is the % of published rows that are non-empty. Where two numbers are shown (a/b), the second excludes values such as `not_stated` and `unknown`.

### Databases

| # | Database (part) | Pub | Held | Oldest → newest date | Jurisdictions (top 10) | Key fields: fill % |
|---|---|---|---|---|---|---|
| 1 | Law & Standards: records (`intel_records`) | 309 | 78 awaiting verification (+3 merged) | 2014-06-27 → 2026-12-02 (46 undated) | 104: US 48, none 31, EU 15, CN 13, GB 11, SG 9, CA 8, AU 7, SA 7, IN 6 | summary 100, status 99, scope 87, themes 83, adopted_on 68, official_url 66, in_force_on 24, sectors 17, main_obligations **5**, penalties **2**, risk_classification **0**, regulated_entities **0**, key_provisions **0**, institution_id **0** |
| 1 | Law & Standards: article by article (`lpm_cells`) | 770 (site shows 709) | 5 | all coded 2026-12-01 | 16 (25 laws): US-CA 124, CN 123, EU 62, KR 62, US-IL 62, IT 31, TW 31, US-CO 31, US-NY 31, NYC 31 | value 100, source_url 100, note 97, articles 52, quote 52, quote_translation 24 |
| 2 | Rules in Practice: governance implementation | 76 confirmed | 31 proposed, 25 withdrawn | as_of 2026-11-17 → 11-24 | 53: GB 4, CA 3, ES 3, IE 3, NL 3, US 3, CR 2, CY 2, CZ 2, FI 2 | value_status 100, value_code 97, source_url 100, value_number 3, value_text **0**, evidence_quote **0** |
| 2 | Rules in Practice: standards implementation | 40 | 1 | 39 of 40 undated (one dated 2026-10-15) | 5: NL 29, GB 5, US 3, ES 2, AU 1 | standard_reference 100, organisation 100, evidence_text 100, effective_on 3, adopting_body **0**, official_reference_url **0**, sector **0**, certification_body **0** |
| 2 | Rules in Practice: duties on the state (`sd_duties`) | 87 | 4 | coded 2026-12-01 | 6 laws: EU 54, IT 15, KR 6, TX 5, CA 4, CO 3 | what, quote, articles, source 100; deadline_on 33 |
| 2 | Rules in Practice: delivery (`sd_delivery`) | 122 | **281 candidate**, 2 rejected | due/delivered 2024-10-31 → 2031-08-02 (38 undated) | 28 units ("self" 69, EU members 2 each) | status 100, due_on 64, evidence_url 54, evidence_quote 54, evidence_date 40, delivered_on 22 |
| 3 | Algorithm Register: systems | 9,985 (site shows 9,856) | 9 hidden | start_date 1990-01 → 2029-09 (**5,127 undated**) | 48: US 4,654, NL 1,832, CA 890, GB 315, AU 292, FR 231, CL 206, EE 204, ES 169, IT 156 | body 100, policy_area 100, description 90, name_en 71, technology 100/64, start_date 49, developer 43, human_oversight 24, personal_data 100/23, legal_basis 14, automation_level 100/13, impact_assessment 100/**9** |
| 3 | Algorithm Register: impact assessments | 192 | 81 | 2020-12-18 → 2026-09-29 (**142 undated**) | **4**: US 109, NL 40, CA 39, GB 4 | type 100, authority 100, system 100, completion 100/78, document_url 31, published_on 22, legal_framework 20, risk_level 20, conclusion **0**, risks **0**, affected_groups **0**, mitigation **0**, sector **0** |
| 4 | Evaluation & Audit | 27 | 5 | 2018-07 → 2026-12-02 (6 undated) | **5**: CA 9, GB 9, US 5, NL 3, ES 1 | system 100, evaluator 100, report_url 100, published_on 74, findings 48, methodology 48, limitations 48, results 41, developer 37, independence 100/30, outcome_stated **15** |
| 5 | Incident Map | 189 | 4 in review | 2016-03-28 → 2026-11-06 | 35: US 68, GB 16, NL 11, AU 10, IT 10, CA 8, BR 7, FR 5, IN 5, KR 5 | summary, harm_types, affected_groups, legal_status, evidence_grade 100; outcome 93; system 83; place 57; people_affected 56; developer 46; lat 47; sanction_amount 28 |
| 6 | Bias Registry | **0** (`reports` is empty) | 0 | – | – | aggregate only; `/v1/registry/stats` returns `live:false, threshold 50` |
| 7 | Enforcement & Litigation | 98 (site shows 81) | 69 candidate, 1 in review | 2018 → 2026-11-23 (14 undated) | 22: US 28, IT 19, GB 9, NL 8, CA 7, DE 5, EU 4, AT 2, ES 2, SE 2 | authority, respondent, status 100; official_url 86; ai_system 86; outcome 80; decided_on 69; sanction_type 43; sanction_amount 36; legal_frameworks 23; alleged_violation 23; opened_on 18; remedy 12 |
| 8 | Remedy (accountability) | 28 | 11 candidate, 2 in review | **all 28 undated** | 9: EU 11, CA 5, NL 3, FR 2, GB 2, US 2, CN 1, IT 1, SG 1 | mechanism_type 100, practical_status 100, legal_basis 71, formal_status 100/39, institution 29, guidance_url 29; eligibility, procedure, time limits, costs, appeal, remedies, remedy_types and use_count all **0** |

Other notes on the databases:

- **Human review:** 0 records were individually reviewed in Law & Standards, the Algorithm Register, the Incident Map, Enforcement, Remedy and Evaluations. They are "published, awaiting review".
- **Hidden databases 9 and 10:** Where to turn has 34 published and 25 held. Public Procurement has 692 published and 265 held. Both are hidden until their go-live threshold.

### Observatories

These are views over records.

| # | Observatory (part) | Pub | Held | Dates | Jurisdictions | Fill / notes |
|---|---|---|---|---|---|---|
| O1 | Frontier & Commitments: models (`ai-models`) | **13** | **142** | 2025-09-02 → 2026-11-17 | 5: US 9, CH, CN, DE, FR | model_card 77, modalities 46, licence 46, evals/external testing/framework 38, compute 15, parameters 8; summary, capabilities_stated, benchmark_results and risks_text all **0** |
| O1 | Commitments Tracker (`ctr_promises`) | **484** | 14 | 2023-07-21 → 2026-11 | 1 (481 have no country) | quote, topic, due_date, status 100; evidence_url 4; check_by 5. **The page is not in the published build** (feature flag) |
| O1 | Chips and export controls (`ogm_measures`) | **0** | 3 | – | – | trackers `thresholds` and `export_controls` have 0 items; the card on `/observatories/` says 0 and 0. The 16 "instruments" Law & Standards records in the draw count are not used by these trackers |
| O1 | Developments (all four observatories) | 52 | 25 | 2026-01-05 → 2026-12-07 | US 36, GB 9, EU 4 | summary 54, location 0 |
| O2 | Policy Pipeline | **0 own records** | 3 (`strategic-measures`, candidate) | – | – | page = 2 link cards: 65 strategies and 28 agreements in Law & Standards |
| O3 | Safety & Risk: commitments | 38 | 6 | 2023-07-21 → 2025-07-10 | none (country empty) | due_on 37, delivery_url 13; 5 of 38 "done", 33 "not yet assessed" |
| O3 | Safety & Risk: frameworks | 25 | 2 | 2023-09 → 2026-09 | US 19, GB 4, KR 2 | risk_domains 88, thresholds 56 |
| O3 | Safety & Risk: risk register | 34 | 10 | 2023-10 → 2026-02 | INT 28, GB 5, EU 1 | evidence_level 82 |
| O3 | Safety & Risk: security incidents | 12 | **54** | 2024-05 → 2026-10 | US only | activity_date 8, affected_system 17 |
| O3 | Safety & Risk: risk assessments | 9 | 1 | 2023-10 → 2026-02 | INT 4, GB 3, EU 1, US 1 | |
| O3 | Safety research (view of research publications) | **0** | 160 (all candidate) | | | tile shows "0" |
| O4 | Society: official indicators | 106 | 0 | releases 2026-06-05 → 06-15 | 37 (Europe only) | complete, but one producer and one release |
| O4 | Society: public opinion | 75 | 0 | single date 2025-10-15 | 25 | one Pew survey (3 questions × 25 countries) |
| O4 | Society: evidence tracker (`sev_studies`) | **0** | 16 | – | – | tiles "Empirical studies 0" and "RCTs 0 of 0"; evidence chart says "No published items to count yet" |

`summary` is 0 % for every observatory record type: none of these records has a summary.

## 2. What each page shows (publish14 at 1366 px)

| Page | Visible count | Empty, zero or missing parts |
|---|---|---|
| `databases.html` | "11,507 published entries", 119 jurisdictions | Bias Registry "not published yet"; Duties on the state is not in the chart; the chart shows the old figures 9,856, 709 and 81 |
| `hub--law-and-standards.html` | 309 records, 104 jurisdictions | In numbers and Over time missing (404); `/v1/intel/dataset` returns 401 |
| `hub--implementation.html` | – | **Empty page by design**: "Implementation has not been assessed yet: 59 adopted AI laws … none has a recorded milestone" (`intel_implementation` has 0 rows) |
| `hub--policies.html` | 141 | "Research" kind = 0 records |
| `ai-law-provisions*.html` | 31 provisions × 23 laws | Changes and duties pages work after choosing a law |
| `rules-in-practice.html` | Shows the **Governance Implementation** page (same 12,444 characters as `governance-implementation.html`) | There is no Rules in Practice overview of the three parts; In numbers and Over time missing |
| `governance-implementation--indicator.html?id=GOV-LEG-02` | – | **"No indicator was requested, or it is no longer public"** for every indicator (404) |
| `standards-implementation.html` | 40 | "No published record yet records a claim of adoption, certification or compliance: the sources name the standard only" |
| `hub--algorithm-register*.html` | 9,856 systems, 48 countries | Changes page: "0 changes" (first build 17 Nov) |
| `impact-assessments.html` | 192 | Content fields are empty (see section 1) |
| `evaluations.html` | 27 | In numbers and Over time missing |
| `registry--incident-map*.html` | 189 cases, 35 countries | OK; the fullest database |
| `registry.html` (Bias Registry) | 0 | The page lists other databases; no registry data (stats `live:false`, threshold 50) |
| `enforcement.html` | 81 | 17 newer records are missing and their record pages say "not public" |
| `accountability.html` | 28 | 15 "not yet" cells; every procedure and remedy field is empty |
| `observatories.html` | 70, 126 and 190 items | **Policy Pipeline card: "No published items yet"**; Frontier card: "thresholds in law 0", "export controls 0"; Safety card: "Safety research 0"; Society card: "Evidence tracker 0" |
| `observatories--frontier-ai-commitments.html` | 70 items, 13 models | No Commitments part (hidden); briefing "No briefing is published" |
| `…--export-controls.html` | **Published items 0** | "Nothing published yet"; "No developments published yet"; "No published items to count yet" (the chart is empty) |
| `observatories--policy-pipeline.html` (also `--ai-geopolitics`) | Header "Published items 93" | **Text-only page**: 2 link cards, no trackers, feed, indicators or charts; contradicts the "No published items yet" on its card |
| `observatories--safety-risk.html` / `--risk` | 66 + risk items | Tile "Safety research papers 0"; "Nothing new this month" twice; no briefing |
| `observatories--ai-society.html` | 190 | Tiles "Empirical studies 0" and "RCTs 0 of 0"; evidence chart empty; no briefing |
| `observatories--ai-research.html` | 0 | "Nothing published yet" (moved to Research & Analysis; all 160 publications are candidates) |
| Record pages (enforcement, evaluations, accountability, impact, standards, hub record, incident case, algorithm system) | Load | Related-records graph and version/citation meta return 404 on all of them |

## 3. Files and downloads

| Link | Pages | Result in the published copy | Cause |
|---|---|---|---|
| `/v1/<db>/export.csv`, `.json`, `.r.zip` | every database page; also `/v1/intel/export.csv?kind=…`, `/v1/algorithms/export.*`, `/v1/incidents/export.*` | Blocked; notice "Bulk downloads are not included in this preview copy" | Intercepted by `preview-api.js` (`DOWNLOADS`); no file shipped |
| `/v1/<db>/export.xlsx`, `/v1/algorithms/dataset`, `/v1/incidents/dataset` | enforcement, evaluations, impact, standards, accountability, governance; algorithm register, incident map | "This file is not included in this preview copy" | Not in the data files |
| `/v1/governance-implementation/codebook.*` and `observations.csv/xlsx/r.zip` | rules-in-practice, governance | Blocked or not included. **Exception:** `observations.json` is in `explorer.json` and would download | |
| `/v1/law-provisions/matrix.csv?laws=…` | ai-law-provisions | "not included" | |
| `/v1/law-provisions/matrix?laws=…` (JSON) | ai-law-provisions | **Works** (719 KB) | in `core.json` |
| `/v1/state-duties/duties.csv`, `delivery.csv`, `delivery-history.csv`, `searches.csv`; `/v1/state-duties/deadlines` | state duties | Blocked or "not included" | |
| `intelligence-hub/law-and-standards/compare-proposals/compare-proposals.csv` | compare-proposals | **HTTP 404**: the file is not in the build, and the relative link does not fit the flat file names | build omits the file |
| Observatory tracker "Download CSV" | observatory trackers | **Works** (built in the browser, e.g. 4.6 KB for 13 models) | |
| Observatory "Data package" and "Open data" (`/trackers/<t>/data`) | observatories | "not included" | |
| `/v1/intel/dataset` (fetched by the hub page) | hub--law-and-standards | **401 sign_in_required** | Out-of-date rule in the preview shim; API 1.17 removed the login wall |

On the live server (API 1.17.0) these downloads are documented as open without login. In the published copy, **no database-level file can be downloaded**. Only the observatory tracker CSVs and the law-provision matrix JSON work.

## 4. Ranking by depth, weakest first

Depth combines published records, jurisdictions, how full the key fields are, and whether the page shows the data.

| Rank | Entry | Published (visible on the site) | Jurisdictions | Main gap |
|---|---|---|---|---|
| 1 | Bias Registry (database 6) | 0 (0) | 0 | no reports; aggregate needs 50 |
| 2 | Policy Pipeline Observatory | 0 own (93 linked) | – | text-only page; 3 strategic measures held; the index card says none |
| 3 | AI Remedy Database (database 8) | 28 (28) | 9 | all procedure, eligibility, time-limit, cost, appeal, remedy and use fields 0 %; undated |
| 4 | Evaluation & Audit (database 4) | 27 (27) | 5 | outcome 15 %, independence 30 %, 5 held |
| 5 | Frontier & Commitments Observatory | 13 models + 52 developments; 484 promises hidden (70 shown) | 5 | 142 models held; export controls 0; Commitments Tracker not published; capabilities and benchmarks 0 % |
| 6 | Enforcement & Litigation (database 7) | 98 (81) | 22 | 70 held; snapshot 17 behind; legal framework 23 %, opened_on 18 % |
| 7 | Safety & Risk Observatory | 118 (+8 developments) (126) | mostly INT/US | 54 of 66 security incidents held; safety research 0; 33 of 38 commitments "not yet assessed" |
| 8 | AI & Society Observatory | 181 (+9 developments) (190) | 37 (Europe) / 25 | 2 sources only (one indicator release, one Pew survey); evidence tracker 0 of 16 |
| 9 | Rules in Practice (database 2) | 76 + 40 + 87 + 122 = 325 | 53 / 5 / 6 | 281 delivery candidates held; evidence quotes 0 %; standards 39 of 40 undated; indicator pages broken; landing page = governance page only |
| 10 | Incident Map (database 5) | 189 (189) | 35 | location 57 %, developer 46 %, sanction 28 % |
| 11 | Law & Standards (database 1) | 309 + 770 cells (309 + 709) | 104 / 16 | obligations 5 %, penalties 2 %, risk class 0 %; 78 awaiting verification; implementation tracker empty |
| 12 | Global Algorithm Register (database 3) | 9,985 + 192 impact assessments (9,856 + 192) | 48 / 4 | 51 % undated; impact-assessment content fields 0 %; 4 jurisdictions only |

## 5. What to fix, from the findings

1. Ship the missing endpoints in the preview data, or publish against the live API: `/v1/numbers/*`, `/v1/series/*`, `/v1/graph/records/*`, `/v1/records/*/meta`, `/v1/governance-implementation/indicators/*`, and the export files. Rebuild from current data to fix enforcement 81 → 98, algorithms 9,856 → 9,985, and matrix 23 → 25 laws.
2. Drop the 401 `sign_in_required` branch in `preview-api.js`.
3. Ship `compare-proposals.csv`, or make its link flat.
4. Before showing these as live, either publish or hide:
   - the Policy Pipeline page,
   - Chips and export controls,
   - the Society evidence tracker,
   - safety research.
5. Review the held queues:
   - 142 AI models
   - 54 security incidents
   - 281 state-duty deliveries
   - 69 enforcement actions
   - 81 impact assessments
   - 78 laws awaiting verification
   - 16 socio-economic studies
   - 160 research publications
6. Decide whether to publish the Commitments Tracker (484 published promises).
