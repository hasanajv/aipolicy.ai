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
