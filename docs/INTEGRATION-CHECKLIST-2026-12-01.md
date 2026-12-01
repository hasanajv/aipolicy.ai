# Integration and publication checklist — 1 Dec 2026

The single list of everything done or decided today that must reach the published previews and GitHub. Source of truth for decisions: docs/architecture/DECISIONS.md (1 Dec 2026 entries). Ticked only when verified in the integrated build.

## A. Work finished in the tree (integrate + verify)
- [ ] Ask aipolicy page /ask/ (chat), header button → /ask/, Hub Ask → /ask/
- [ ] Observatories step 2: Safety, Geopolitics (thresholds + export controls now views over Law & Standards, migration 355), Risk, Socioeconomic, Frontier AI (146 releases, disclosures, compute), Research (monitoring only, links to Research Publications); key questions; open data endpoints (CSV header first, datapackage); search registration (338); dark-surface wordmark; empty states
- [ ] /research-publications/ page (unlisted, DRAFT) with filter parameters
- [ ] AI Law Provision Matrix: /ai-law-provisions/ (unlisted until wording approved), codebook v2, 279 cells, texts in api/data/law-provisions/texts/, approve-first-release tool
- [ ] News & Publications: /news/ restored with News | Publications switch, /publications/ front, /news/digest/, no-AI daily top 5 (top5-v2, policy first), merge rule, empty states, admin Daily runs
- [ ] Home: mini architecture in hero, full architecture below (to be replaced by the chosen new concept), About "How aipolicy is built", decisions 1–11
- [ ] Usability wave A (docs/WORDING-PACK-USABILITY.md): header Search + Report AI bias, in-build honesty, app ticker removed, sample pulse removed, Ask gate, Compare fixes, sanction column, incident ↔ enforcement links, state names, a11y, phone text, cookie bar, arm explainers
- [ ] Migrations 310–355 (+ backbone range) apply cleanly from zero and on top of pg-final-v4

## B. In progress (wait, then integrate)
- [ ] Technical backbone fixes (INFRA-REVIEW items 1–10: lock, migration checksums + manifest, P1 collectors, run-stamped gate, AI first-release guard + generic tracker first-release job, verification store, target registry, staleness, PG17 CI, record contract warn mode)
- [ ] Architecture visual: 3 concepts → owner chooses → build into home (hero + expanded)
- [ ] Intro film v2 (≈2 min, launch version with Ask, Report AI bias, Research Lab; no "in development"; pre-launch version kept) → integrate in the home hero as soon as rendered ("Watch: aipolicy in 2 minutes"), About, press kit; owner suggests small changes at the end
- [ ] Matrix batch 2 (Fable): 11 instruments, 341 cells coded (scratchpad/provmatrix-b2) → independent Fable check (running) → codebook v3 sentence "binds the State, not operators" (re-check Japan) → add quote-check styles us-ca-code, us-ccr, us-ny, kr-decree, it, tw to repo → import job reads release-2 → Law & Standards candidate records for China GenAI Interim Measures and CoE Convention (normal intake) → first-release approval of confirmed cells; Vietnam and Kazakhstan on the "needs a person" growth list; timeline (41 events) → Deadlines Calendar
- [ ] "Why aipolicy is different" (six differences) in framing pack, home strip, About section, film beat; competitor feature check (Fable) before any named comparison
- [ ] DECIDED: everything visible is Live; hide not-yet-operational features (Ask, AI-written content, subscriptions, e-mail, Bias Registry intake, Advisory reviews, alerts) until switched on; remove all public "In build"/"Planned" labels; activation checklist for the owner

## C. Data to reproduce on the integrated database (data-release manifest, replayable)
- [ ] Provision Matrix import (release-1) + first-release approval of 278 confirmed cells (1 held for a person)
- [ ] Observatory collections + Frontier backfill + Safety/Geo/Risk/Socio curated data + 355 moves
- [ ] Verification verdicts imported (matrix, frontier, obs) → first-release approval of confirmed tracker items only (AI-checked basis; 4 + 32 + held items stay for a person)
- [ ] Today's news digest: owner approval or first-release approval of one day
- [ ] Status labels: anything that cannot operate is hidden (pending owner yes on "hidden, not in build"); everything shown is Live

## D. Verify
- [ ] Full API suites on PGlite and PostgreSQL (frozen copy, --maxWorkers=2)
- [ ] Site, app (PUBLIC_APP=1), admin demo builds; check-no-internal; seo-check; no "Review preview"/DRAFT markers on public builds
- [ ] Dry run of a full monthly update across every target
- [ ] Persona walkthroughs repeated on the integrated build
- [ ] Screenshot review by the lead (desktop, tablet, phone)

## E. Then
- [ ] Fable 5.2 landing page design pass (framing lines from docs/WORDING-PACK-FRAMING.md, "Why aipolicy" strip, Start here tiles, real featured data)
- [ ] Code audit: remove dead code/files/routes/content keys (code only, never records); re-run all tests
- [ ] Publish: website preview (D1DqbExxcRS3fiT88UDnVC), app (A4bqjVcJ6cM7Mn7oHVqL8C, repackage), admin demo (4JRfYRmmansTF84FofJYSD), review previews (observatories, news digest)
- [ ] Push: wip → transformation → main once green
- [ ] Final report + all wording packs collected for owner approval + activation checklist (AI key, payments, e-mail, registry operator, hosting)

## F. After publication (approved roadmap)
- [ ] docs/ROADMAP-RESEARCH-GRADE.md waves 1–4 (law in action, matrix ~30, open data + DOI, tools, data notes, tracker depth, global coverage; sources in docs/research-sources-2026-12/)
- [ ] Competitor check (Fable) before any named comparison in pitch material

## Process rules for every engineer
- Stop only processes you started (no broad pkill); one process per database folder; never delete /tmp/aipolicy-test-*; targeted tests, --maxWorkers=2; delete own scratch copies when done.
- [ ] Open downloads without login (owner yes, 1 Dec): remove the reader-account requirement on all CC BY exports (API + site download buttons + docs/DATASETS.md + wording), keep rate limits; test anonymous download; wording "open data" then becomes true
- [ ] (wave 1) Resolve the 12 codebook gaps in docs/codebooks/GAPS.md (define fields in code + help text; ai_relation, source roles, obs_links relations, revoked vs rescinded, language field format, status_as_of, date_key rule) and regenerate codebooks with api/scripts/codebooks/
- [ ] Methodology pages: matrix (/ai-law-provisions/methodology/) + every database, observatory and tool (site/src/content/methodology/*.json) wired into the pages during the design port
- [ ] Methodology gaps (docs/METHODOLOGY-CODE-GAPS.md, docs/LAW-PROVISION-MATRIX-METHOD.md App. A): figure bugs, truthful verification wording, catalogue fixes; wave 1 verification campaign for 265 unquoted records + Algorithm Register sample

## G. Added after the first version of this checklist (owner instructions, 1 Dec) — audit of everything agreed
### This session (before publication)
- [ ] Matrix batch 3 (10 instruments incl. GDPR, BIPA; release-3 in repo) + per-law first release (migration 363) + scope_type filter/labels + the 15 matrix gaps (LAW-PROVISION-MATRIX-METHOD.md App. A) + codebook v3.1 in code
- [ ] Film v3 (4 accuracy fixes) → copy launch web set to site/public/video/ (names in home-design.json film.files) → pre-launch set to design/film/prelaunch/; About + press kit placement
- [ ] Design port part 1 (done: ds foundation, home, glossary, Start here) · part 2 (record sheets, How we verify/Assay, database methodology pages) · part 3 (matrix + compare definitions + matrix methodology, observatory template) → then the same language on Research & Analysis tools, News & Publications, About and the admin overview screens
- [ ] Methodology gap fixes (figures, truthful wording incl. About "Every record is checked…", catalogue, staleness)
- [ ] ACCURACY RECHECK before publication on Fable 5.2 (docs/ACCURACY-RECHECK-LIST.md: missing dates, frequency metadata, "Data as of" bug, EN-147DFD07 quotes, "not stated" fields, KE last-verified/source URLs) — required by the owner before publication
- [ ] Personal-data scrub (Algorithm Register e-mail) + test; tracker first-release approvals (summary-warning exemption, final-verdict precision gate); news first release
- [ ] Research Publications: verification campaign or person approval (no verdicts yet)
- [ ] Data notes 1–2 (docs/data-notes-2026-12/) published as Publications items (DRAFT wording; owner approval)
### Agreed earlier on 1 Dec, scheduled in the roadmap waves (not this session unless time allows)
- [ ] Ten improvements: one country page per country (+ printable brief), Cite this on every record (partly exists), Follow (needs e-mail; hidden), What changed this month + record change history, Standards & independence page, accessibility and speed audit, open data page + Google Dataset Search markup, legal pages (terms of use, licence), embeddable cards/charts, Start here (done) and press kit (page exists; add film, framing, data)
- [ ] Audience and trust: know-your-rights guides per country, suggest a record or correction (public form → admin queue), freshness and coverage indicators, more languages (German, French), conflict-of-interest register, monthly transparency note, persona walkthroughs each wave
- [ ] Original products: Government AI Use Tracker (Algorithm Register dashboard title, IA decision), Governance Trends cards (only non-artefact series), Model Disclosure / Commitments vs Delivery (built), compute thresholds in law (moved to matrix); later: aipolicy bias evaluations
- [ ] Unique tools: Compliance Navigator, Law Comparison Workbench (= Compare laws), Provision Library, Deadlines Calendar, Model Governance Card, Country Brief Builder, "Am I affected?", Evidence Explorer, Compare definitions (part 3)
- [ ] "Who is affected" view (crosswalk in docs/data-notes-2026-12/), stronger cybersecurity view, CAIDP additions (docs/caidp-coverage-2026-12/), soft-law layer, matrix batch 4, law in action (docs/law-in-action-2026-12/), global sources (docs/research-sources-2026-12/), DOI releases (Zenodo account), 12 codebook gaps, IA review changes (one country page, merge compare/trends tools, vocabulary rule, identifiers/crosswalks), infra review later items (admin per-target tabs, growth lists, review-load tools, concurrent runs, PITR, restore drill, rollback)
- [ ] Older backlog (#83–86 from an earlier session: Hub verification, monthly monitoring/archive/Excel export) — check whether superseded by today's work; close or schedule
- [ ] (wave 1–2) Matrix timeline import step (release-2/3 timeline.json → Deadlines Calendar; India rule 4(4) applies_from 2021-02-25; Peru ranges; SB 1119 versions) + calendar/navigator endpoints default scope_type=ai_specific
- [ ] Owner's admin list (matrix): Correct path for India human_oversight + post_market_monitoring, SB 942 ×2, NY RAISE penalties, China Anthropomorphic threshold; held: Peru entry_into_force, Japan risk_management, China Deep Synthesis conformity_assessment; 5 Law & Standards records to approve (China GenAI, CoE, NYC AEDT rules, SB 1119, BIPA)
- [ ] Owner's admin list (accuracy recheck of 1 Dec 2026; files in `api/data/releases/2026-12-01/accuracy-recheck/`). Applied on the integrated database by the manifest step `accuracy-corrections` (replayable): 70 of 82 corrections on 69 published records (all 50 high-confidence, 20 medium with the basis shown in the source's "supports" text), each a versioned change with a public change-log line "Pre-publication accuracy recheck, 1 Dec 2026, source quoted"; nothing deleted. Main dates now: Enforcement 61 of 75 (was 22), Impact Assessments 50 of 192 (was 41), Evaluations 8 of 14 (was 3), Standards 1 of 40 (was 0). Still for a person, in the admin (record → Edit, or Correct), reading the source named in the file:
  - **12 medium corrections held** (reasons in the manifest step, `hold`; candidate values in `corrections.json`):
    EN-CED10B49 (which of two orders is "the decision": 28 Mar 2016 or 20 Oct 2016);
    IA-529DBE45 ("12/3/2024": confirm day-first = 12 March 2024, or store the year 2024);
    IA-1BF1389D, IA-A5D53DA7, IA-E0081E51 (cover date only: decide once whether a published final assessment document counts as "completed (as stated by a source)", or add a "document date" field; code-fixes §6);
    ST-013274BB, ST-7CFF7CC3, ST-F9E2FBE5, ST-905E1176, ST-F6751146 (adoption status: an AI reading of the passage; coding "what the source states" is a person's task in the codebook; 4 × "use stated by the body", 1 × "conformity declared by the body");
    AM-1C41A59B, AM-3AF3470F (CCPA regulations "in force": the page gives the package date 1 Jan 2026; confirm that the automated-decision rules have no later compliance date, else "adopted, not yet applicable").
  - **48 items of `needs-person.json`** (reason, candidate and passage per row):
    Enforcement, 13 without a main date: EN-02F6CE61, EN-479B78F5, EN-4986C513, EN-5F541939, EN-76D0811A, EN-7E004A4B, EN-80D3C254, EN-824B91EB, EN-9A0B509C, EN-9B4AFD71, EN-B4AA46BF, EN-DE241282, EN-F83B24C1 (5 sites refuse automated readers; 4 pending cases without a filing date in the cited document; Everalbum and RealPage sources are not final decisions; Tesla is a composite record). Side finding: EN-5F541939 reads "complaint or lawsuit filed" while its source is an appeal opinion on a class settlement.
    Impact Assessments, 14: IA-43AE18ED, IA-5996A328 (SEC, HTTP 403); IA-127F9335 (robots.txt; title says December 2025); IA-79B99579 (the linked document is the organisation's general assessment, not this system's); IA-0896FC8C, IA-2EA8050F, IA-5717DEFC, IA-BBDEA219, IA-C354AF4E, IA-C6EB7ABF, IA-D235523A, IA-F02AD654 (open.amsterdam.nl, HTTP 403); IA-8E62E386, IA-E390BDD7 (dead links, next point).
    Evaluations, 5: EV-23115CC0, EV-8F5BC8CF, EV-FB753274 (Canadian files added to the portal years after the dataset date: which date is the publication), EV-31A3A859, EV-E2B74E55 (Amsterdam, HTTP 403).
    Standards adoption status, 5 borderline passages: ST-BA95E972, ST-C69AF6C5, ST-9B19FE48, ST-CC35E653, ST-05014D74.
    Accountability, status of the legal basis, 7: AM-6A63B0FE, AM-82DCC3FD, AM-BDF7A64B, AM-BE14AC4C (EU AI Act, next point); AM-026F0BCB, AM-EC9F167E (Quebec s. 12.1: start date from the amending act); AM-EDD3810E (Singapore: partial commencement, the record names no provision; one of its sources, a Ministry of Law page, returns HTTP 404).
    Accountability, sectors, 4 passages a person could code: AM-06331B5F, AM-E47EDE27, AM-BBC4AFDC, AM-B9C57083.
  - **EU AI Act accountability records, "in force"** (AM-6A63B0FE Chapter IX, AM-82DCC3FD Art. 50(1), AM-BDF7A64B Art. 26(11), AM-BE14AC4C Art. 86): the 2024 text says "It shall apply from 2 August 2026", but the Law & Standards Database holds Regulation (EU) 2026/1744 amending the Act (in force 27 July 2026). Read the consolidated text before setting "In force"; they stay "not stated" until then.
  - **Dead Federal Trade Commission links**: IA-8E62E386 (Sentinel Network Services PIA) and IA-E390BDD7 (February 2025 M365 PIA) say "document published" at addresses that return HTTP 404. Find the current address, or change the availability.
  - **EN-4D0283E0 date (applied; please confirm)**: decision date set to 6 October 2025 ("Decision date: 6 October 2025" on the official Upper Tribunal decisions page). The record's first source (the regulator's news item) is dated 8 October 2025; that source date was left as it is.
  - **EN-9B4AFD71 misprint in the source**: the court file says the Raine suit was filed "on August 26, 2026", impossible for case no. CGC-25-628528 and an order of 3 February 2026 (probably 2025). Not corrected by guess: a person reads the complaint's own filing stamp.
  - **Law & Standards source addresses**: 24 filled from official evidence (grade A or B: 11 records, 13 institutions; view only, migration 366). 216 stay empty for a person or a grading pass: 91 with secondary evidence only (87 records, 4 institutions), 125 with ungraded evidence (8 records, 117 institutions). Lists in `ke-fill-candidates.json`. 143 institutions have no establishment date (not researched).
  - **Two codebook codes proposed, not applied** (docs/codebooks/GAPS.md, "Proposed codes"): `named_only` for Standards adoption status (30 records) and `not_sector_specific` for Accountability sectors (11 EU provisions). Owner decision needed; then a codebook version, a vocabulary migration and a person's re-coding.
  - **Wording to approve (DRAFT)**: the date-basis sentences written into source notes ("Date basis: Decided 2024-07-30, taken from this announcement by the authority or a party, not from the decision or filing itself."; texts in `api/src/jobs/accuracy-corrections.ts`, `DATE_BASIS_TEXT`), and the label "Sources last read" on Incident Map records whose date is the retrieval date of their sources.
  - **Later (schema)**: date basis and precision columns for the six date fields (code-fixes §5), so the basis moves from the source note into its own field; run the Incident Map step of the monthly cycle once, so "Sources last read" becomes a real link check.

## H. Follow-ups noted 1 Dec 2026 (late)
- [ ] Law & Standards method "AI status" detail reads like an editor's note ("Owner, 1 Dec 2026: …") on a public page → reword as DRAFT.
- [ ] API may still serve the research-publications inclusion rule text containing "relevance.ts" → align with site text.
- [ ] Remove unread fields in code audit: account/ui.json download.dialogTitle/dialogText (false "downloads need an account").
- [ ] CLAUDE.md rule 4 says "real-time alerts" → owner to approve rewording to "e-mail alerts (daily or weekly)".
- [ ] Check og-images for news section/article titles by eye (rename side effect).
- [ ] Bias Registry: count reviewed reports only (owner decision) → code + registryAsBuilt text.
- [ ] Strategy 9.5: S2 over time, S3 state duties (design → build), S1 study design, S4, Panel.
- [ ] P10/P13: turn docs/STATE-DUTIES-METHOD.md (owner-facing method note, DRAFT) into site/src/content/state-duties-method.json and the /ai-law-provisions/state-duties/methodology/ page (Assay design); section 10 rewritten to actual counts at release. Same detailed method note for S2 (changes over time) on the matrix method page.
- [ ] api/schema.sql missing: CI step schema:snapshot --check needs it → generate on PostgreSQL 17 after migrations 367+ land. **Status 1 Dec 2026 (final release run):** migrations 367–373 have landed (head `373_law_ledger_mirror_on.sql`, 205 files). The snapshot was NOT generated: the release machine has no PostgreSQL 17 (no Docker daemon; only PostgreSQL 16 binaries), and a PostgreSQL 16 `pg_dump` must not be committed because CI diffs against a 17 dump. Until it is committed, `npm run schema:snapshot -- --check` reports "no api/schema.sql committed yet" and passes. To generate it, on a machine with PostgreSQL 17 (or in the CI `api-postgres` job's `postgres:17` service): `cd api && TEST_PG_URL=postgres://postgres@127.0.0.1:5432/postgres PG_BIN=<pg17>/bin npm run schema:snapshot`, then commit `api/schema.sql`. Ten stray .whl files at repo root excluded from git (repo.gitignore); owner may delete.
- [ ] Before publishing: run data:release steps persona-review-corrections (and S2/S3 imports, registry backfill) on pg-integrated; rebuild preview exports.
- [ ] Export limiter: code allows 30 anonymous bulk downloads per address per 60 minutes; DATASETS.md and constant name say "per minute" → align docs to the code at publication.
- [ ] WORDING-PACK-GLOSSARY.md still lists the deleted Calendar box → mark removed.
- [ ] S2 import: seed.json must match the backfill format (backfill reports 160 problems); `standing-corrections` must run BEFORE `text-versions-backfill` in the manifest.
- [ ] 1 Jan 2027: Colorado SB 24-205 record → "Repealed" (replaced by SB 26-189); Colorado sentences change tense (monthly cycle item / person).
- [ ] Old Colorado claim still in docs/caidp-coverage-2026-12/coverage.md:72 and design/design-pass/src/matrix.json (design source, not shipped) — fix in passing.
- [ ] Launch build warning: a script bundle mentions hidden /in-the-news/ page.
