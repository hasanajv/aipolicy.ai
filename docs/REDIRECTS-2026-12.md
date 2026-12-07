# Redirects of the Phase 1 regrouping (7 Dec 2026)

Every old page address that moved when the site was regrouped into 8 databases (four groups) and 4 observatories
(`docs/prompts/MONDAY-2026-12-07.md` Phase 1; `docs/PHASE1-PLAN.md` §3). Presentation layer only: tables, dataset ids and
record ids are unchanged.

- **Record, method, codebook and change pages keep their addresses** (for example `/standards-implementation/record/<key>/`,
  `/impact-assessments/methodology/`, `/governance-implementation/codebook/`, `/research-publications/methodology/`), so
  they need no forward. Their breadcrumbs now lead to the new page.
- **How each old address forwards:** on aipolicy.ai a single `301!` in `dist/_redirects` (`site/scripts/seo-redirects.mjs`);
  in addition a forward page is built at each old address (`site/src/pages/[...moved].astro`: noindex, immediate refresh,
  keeps the query and `#section`), because the preview artifacts and the app do not read `_redirects`.
- **Source in the site:** `site/src/content/redirects-2026-12.json` holds the same list.
- **Check:** `node site/scripts/check-redirects-2026-12.mjs [dist] [--app]` reads this table and checks, for every row,
  that the JSON list agrees, that the new address is a page of the build, that the old address has a forward page to it,
  and (website build) that `_redirects` holds the 301. It also fails on any internal link in the build to an old address.
- `/ai-law-provisions/state-duties/` stays where it is (hidden while the feature `stateDuties` is off); it is shown as the
  part "Deadlines for governments" of the Rules in Practice Tracker and of the AI Policy Pipeline Observatory once it operates.

| Old address | New address | What |
|---|---|---|
| /governance-implementation/ | /rules-in-practice/ | Rules in Practice Tracker, part "Governance implementation" |
| /standards-implementation/ | /rules-in-practice/standards/ | Rules in Practice Tracker, part "Standards implementation" |
| /impact-assessments/ | /intelligence-hub/algorithm-register/impact-assessments/ | Global Algorithm Register, part "Impact assessments" |
| /research-publications/ | /research/library/publications/ | Research & Analysis library: Research Publications |
| /observatories/frontier-ai/ | /observatories/frontier-ai-commitments/ | Frontier AI & Commitments Observatory, part "Models" |
| /observatories/ai-geopolitics/ | /observatories/policy-pipeline/ | AI Policy Pipeline Observatory, part "National strategies" |
| /observatories/ai-safety/ | /observatories/safety-risk/ | AI Safety & Risk Observatory, part "Safety" |
| /observatories/ai-risk/ | /observatories/safety-risk/risk/ | AI Safety & Risk Observatory, part "Risk" |
| /observatories/ai-socioeconomic/ | /observatories/ai-society/ | AI & Society Observatory |
| /observatories/ai-research/ | /research/intelligence/ | AI Research Intelligence (a tool of Research & Analysis) |

New addresses without an old one: `/observatories/frontier-ai-commitments/export-controls/` (part "Chips and export
controls"). Unchanged addresses that now carry a part row: `/intelligence-hub/law-and-standards/` (Records · Compare article
by article = `/ai-law-provisions/`), `/intelligence-hub/algorithm-register/` (Systems · Impact assessments).
