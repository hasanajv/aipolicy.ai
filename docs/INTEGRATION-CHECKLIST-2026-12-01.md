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
- [ ] Intro film (text only, original light music) → owner approves → place in hero ("Watch: aipolicy in 60 seconds"), About, press kit
- [ ] Matrix batch 2 (Fable): coded in scratch → independent Fable check → integrate (first release per law)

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
