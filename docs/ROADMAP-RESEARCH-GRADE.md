# Working plan: from good tracker to research infrastructure

Prepared 1 Dec 2026 by the lead engineer at the owner's request. Starts after today's integration and publication, so the work now in progress is not interrupted. Addresses the 7-point improvement list and the critique per dimension. Standing rules apply throughout: AI stays off until "switch AI on"; new wording is DRAFT; public, free sources only; no data loss; first release = independent Fable 5.2 check, monthly updates = a person approves.

## Targets

| Dimension | Now | Target | What moves it |
|---|---|---|---|
| Uniqueness | 7 | 9 | Law-in-action links (A), Commitments vs Delivery and Model Disclosure depth (F) |
| Richness | 6 | 8 | Matrix to ~30 instruments (B), global sources (G), tracker depth (F) |
| Analytical depth | 5 | 8 | Monthly data notes (E), law-in-action gap views (A) |
| Tools | 4 | 8 | Compliance Navigator, country pages/briefs, Compare laws, Deadlines, Evidence Explorer, "Am I affected?" (D) |
| Research usability | 6 | 9 | Open data, DOI releases, codebooks, change logs, API docs (C) |

## Foundation first (week 0, during integration — already planned)

Things every workstream below depends on, from the two expert reviews (docs/architecture/INFRA-REVIEW-2026-12-01.md, IA-REVIEW-2026-12-01.md):
1. One target registry (every database/tracker/matrix registered once; frequency configurable).
2. Run-stamped approval gate; honest "AI-checked" first-release basis, closed after first release.
3. Migration checksums and freeze rule; database lock for local copies.
4. Verification results stored in the database (campaigns + verdicts), so every new dataset reuses the same check.
5. Record contract in warn mode: stable ids, evidence with retrieval time, date + precision + basis.

## Workstreams

### A. Law in action — linking law to practice (flagship; uniqueness)
Goal: for each coded provision, show who enforces it, what enforcement exists under it, which incidents it would cover, which public-sector systems it touches, and which remedies are available — and where the gaps are.
- A1 Link model: provision ↔ authority ↔ enforcement action ↔ incident ↔ algorithm-register system ↔ remedy, stored once as typed links (Knowledge Engine), each link with its source and basis ("stated in the decision", "same legal basis", "person linked"). No inferred links published without approval.
- A2 Back-link existing records: enforcement actions to the legal basis they cite (article-level where the decision states it); incidents to the provisions they fall under only where a source or decision says so; authorities from AI Act Art. 70/77 lists and national designations.
- A3 Views: a "Provision in action" page (one provision across laws, with enforcement and incidents), a "Gap view" per law (duties with no designated authority, no enforcement, no remedy — counts, never scores), and a country "law → practice" strip.
- Who: legal-data engineer (Fable 5.2 for article-level legal-basis extraction) + independent Fable check of every link; person approves monthly additions.
- Done when: ≥ 80 % of enforcement actions carry an article-level legal basis where the decision states one; every link has a source; the gap view passes an expert read.
- Upkeep: new links come with each monthly enforcement/incident collection; ~2 h/month review.

### B. AI Law Provision Matrix to ~30 instruments (richness, research use)
- B1 Batch 2 (priority by user need and weight): California SB 243, SB 942, CCPA ADMT rules; New York RAISE Act; China Interim Measures for Generative AI (create its Law & Standards record first); Council of Europe Framework Convention; UK (AI regulation principles + relevant statutory duties); Singapore Model Framework (non-binding, coded as such); Brazil, Canada when law; India; South Korea Enforcement Decree; Japan guidelines; Vietnam, Kazakhstan and other new AI laws found by the Law & Standards monitor.
- B2 Provision timeline: application dates per provision per law → feeds the Deadlines Calendar (D4).
- B3 Codebook v3 only if batch 2 shows new concepts; versioned; old cells keep their version.
- B4 Native-language review route for KR/JP/CN and new non-English laws (volunteer or partner reviewers; tracked in the admin).
- Method per batch: Fable 5.2 coding → program quote check inside the cited article → independent Fable recoding → agreed cells approved (first release of each new law) → person approves later re-checks.
- Done when: ~30 instruments coded, agreement ≥ 95 %, all quotes pass the article check, dataset released with DOI (C2).
- Upkeep: ~0.5 day coding + 2–3 h review per new law; amendments flag cells automatically.

### C. Research-grade open data (research usability)
- C1 Open data page: every CC BY dataset downloadable without login (CSV, JSON), with data dictionary and licence; API documentation linked.
- C2 Monthly versioned releases (aipolicy-data YYYY.MM) with DOI via Zenodo (free), checksum, change log (added / changed / corrected / withdrawn), citation file (CITATION.cff, BibTeX).
- C3 Codebook per database and tracker, versioned, published with each release.
- C4 Identifiers: ELI/CELEX for EU law, ECLI for case law where available, national identifiers; crosswalk ids to AIAAIC, AI Incident Database, OECD AIM and MITRE ATLAS where the same item exists (links, not copies).
- C5 One public change log replacing the six separate feeds.
- Done when: a researcher can download, cite (DOI) and reproduce a figure from a release without an account.
- Upkeep: release job runs after each approved monthly update; ~30 min/month.

### D. Tools that answer real questions (tools)
Order by value (persona review): 
- D1 Compliance Navigator (product type × jurisdictions → candidate laws, the matrix rows that matter, dates; "information, not legal advice"; never says "does not apply").
- D2 Country page + printable Country Brief (one page per country replacing the four that exist; everything linked: laws, provisions, authorities, enforcement, incidents, algorithms, remedies, observatory signals).
- D3 Compare laws (matrix comparison becomes the main Compare; existing jurisdiction compare fixed and merged; differences-only view; export).
- D4 Deadlines Calendar (from B2; iCal export; Follow).
- D5 Evidence Explorer (studies by outcome × method × country with findings in the source's words; gaps shown).
- D6 "Am I affected?" (country → area → public or private body → declared systems, rights and remedies, matching cases, Report AI bias) — a guided route over existing data, plain language first.
- D7 Provision Library (a citable page per provision across laws), Cite this everywhere, embeds.
- Done when: each tool passes the persona walkthrough for its audience (task success ≥ 80 %) and shows its sources and limits.

### E. Original findings — monthly data notes (analytical depth)
- E1 "aipolicy data note" each month: one question answered from our own data with 2–3 charts, method and limits; counts and comparisons, never scores or rankings.
- First six candidates: Seoul 2024 promises — evidence of delivery; how 9 → 30 laws treat AI-generated content labelling; enforcement by legal basis 2018–2026; where AI laws designate no enforcer (from A3); open vs closed weights over two years; what rigorous studies say about AI and productivity, and where evidence is missing.
- Produced from rules and charts while AI is off; AI drafting only after "switch AI on", always with person approval. Each note gets a DOI-backed data snapshot (C2).
- Upkeep: ~1 day/month.

### F. Deepen the most original trackers (uniqueness, richness)
- F1 Commitments vs Delivery: add G7 Hiroshima Process reporting framework reports, the full 2023 White House commitments, Frontier Model Forum and company safety/transparency reports; delivery evidence rules per commitment type; timeline per company.
- F2 Model Disclosure: every frontier release in scope, disclosure timeline per developer, codebook published.
- F3 Security incidents: finish coding the 23 items held; crosswalk to ATLAS ids.
- Same verification pipeline (program check → independent Fable check → person for monthly).

### G. Global coverage (richness, uniqueness)
- G1 Source expansion by region: official gazettes, regulators and parliaments in Asia, Latin America, Africa and the Middle East; data protection authorities' AI decisions; national algorithm registers; statistical offices (OECD ICT adoption, US Census BTOS, ILO, World Bank).
- G2 Original-language quotes with working translations marked "not official"; language field on every source.
- G3 Coverage map per database: which jurisdictions are covered, partly covered, not covered — shown publicly.
- Done when: every database shows its coverage map; at least 15 new official non-EU/US sources collected monthly.

## Sequence (after today's integration, design pass and publication)

| Wave | Duration (agent time) | Contents |
|---|---|---|
| 1 | 2–3 days | Foundation items 1–5 finished · C1, C2, C3 (open data, DOI releases, codebooks) · D3 Compare laws · B1 first half (US states, China GenAI, CoE Convention) |
| 2 | 3–4 days | A1–A2 (links) · D2 country pages + briefs · D4 Deadlines (from B2) · B1 second half · E1 first data note |
| 3 | 3–4 days | A3 gap views · D1 Compliance Navigator · D5 Evidence Explorer · F1–F3 · C4 identifiers and crosswalks |
| 4 | 2–3 days | D6 "Am I affected?" · D7 Provision Library + embeds · G1–G3 · second data note · persona re-test, accessibility and speed audit |

Each wave ends with: full tests on both engines, persona walkthroughs, independent Fable verification of new data, screenshots reviewed by the lead, push, previews republished, report to the owner.

## Quality gates (every workstream)
- Written inclusion rule and codebook before collection; precision measured on a sample; below threshold → rule fixed before release.
- Every value: source, quote, retrieval time, date + precision + basis.
- No fact stored twice (dividing rule; link instead).
- Public wording DRAFT until approved; status Live / In build / Planned only.

## Maintenance budget (monthly, after all waves)
Approx. 10–14 hours of human review per month at current scope (matrix re-checks 3–4 h, links 2 h, trackers 4–6 h, data note 1 day of agent time, release 30 min). Review tools (pre-verified batches with sampled full reads) keep this flat as data grows; review load is the first limit, so growth is paced to it.

## Owner decisions needed later (not blocking)
1. DOI publisher account (Zenodo, free) in aipolicy's name.
2. Whether CSV downloads stay open without account (recommended: yes, CC BY).
3. Approve wording packs per wave.
4. Native-language reviewers or partners for KR/JP/CN and new languages.

## Additions from the owner conversation (1 Dec 2026) — consider while developing
- **"Who is affected" view (wave 2, next to country pages):** one cross-database lens by group (children, workers, migrants, people with disabilities, women, ethnic minorities, older people, patients, students) and by industry (health, finance, employment, education, public services, policing and justice, migration, media): incidents and harm types, enforcement, public-sector systems, impact assessments (affected groups, consultation), protecting provisions from the Provision Matrix, remedies, research evidence. Built only from groups/sectors the sources state (existing fields: incidents `affected_groups`/`harm_types`, impact assessments `affected_groups`, sector fields across databases); links, never copies. Feeds "Am I affected?" and the Compliance Navigator.
- **AI cybersecurity as a stronger feature:** extend the security-incidents tracker and risk register with national cyber agencies' AI advisories and ENISA Threat Landscape 2026 (sources in docs/research-sources-2026-12/), crosswalk to MITRE ATLAS ids, and a cyber view combining incidents, assessments, developers' cyber evaluations and the Matrix "accuracy, robustness and cybersecurity" provision.

## From the CAIDP Sourcebook coverage check (1 Dec 2026, docs/caidp-coverage-2026-12/)
- Wave 1: "Compare definitions" view from the matrix `ai_definition` cells (endpoint exists; 30 instruments once release 3 is imported); add definition-only cells for OECD, UNESCO, ASEAN, EO 14179, EO 14110 (revoked); later an element grid (machine-based, autonomy, adaptiveness, infers, outputs).
- Wave 1: 12 Law & Standards candidates via normal intake (NSPM-11 with NSM-25 rescinded; EO 13960, EO 13859, EO 14141 as revoked by EO 14318; HRC resolution of 6 Oct 2026; Montevideo, Santo Domingo, ACHPR 473, Windhoek, Rome Call, Doha) and 10 record repairs (UNESCO, ASEAN, Canada Directive, Vatican Decree, California AI Transparency Act sources/amendments) — official addresses in coverage.csv.
- Wave 2: matrix batch 4 — Canada Directive on Automated Decision-Making (new law-level attribute "who is bound": public bodies), Vatican Decree, the US federal executive layer as one group (EO 13960, 14179, 14319, 14365, OMB M-25-21/M-25-22), El Salvador Decree 234.
- Wave 2: soft-law layer — separate principle-level codebook (~18 questions: 6 instrument facts, 11 content principles with quotations, "strength of language"), `instrument_class` attribute; pilot OECD, UNESCO, Hiroshima, Bletchley, Seoul, Paris, UNGA 78/265, ASEAN.
- Later: reference reports of international bodies (e.g. UN advisory body "Governing AI for Humanity") in Research Publications; organisation profiles; per-jurisdiction "commitments" (who endorsed which instrument).
- Status corrections to apply: EO 14141 revoked (EO 14318 s.4); NSM-25 rescinded by NSPM-11; CoE Convention not in force (21 signatories, 2 ratifications as of 28 Oct 2026; person to confirm on the Treaty Office page).

## Additions from the 9.5 strategy (owner, 1 Dec 2026; docs/STRATEGY-9.5-2026-12-01.md)
- S1 Accuracy study: blind check of ~200 matrix answers by two named outside legal scholars, per-question agreement and kappa published, disagreements and corrections listed; then one named editor per jurisdiction. Build now: sample, reviewer instructions, admin review screen, results page (hidden until results exist). Owner recruits reviewers.
- S2 Changes over time (standing mechanism): versioned matrix answers (every monthly change = new dated version with quote and text version), back-coding of earlier texts, per-law "What changed in the text" view; no "weakened/strengthened" labels; failed bills marked never law.
- S3 Duties on the state: new codebook questions for duties on government with deadlines; delivery status with dated official evidence or "No official notice found as of [date]" plus where we looked; monthly check; correction route for governments.
- S4 Test the matrix: open test set of human-checked answers only; credited challenges; agreement with an outside human-coded source (licence permitting).
- Signature: AI Regulation Panel — jurisdiction × quarter (since 2016) × questions, starting with 15–20 jurisdictions with a published instrument list each; yearly DOI release and data paper.
