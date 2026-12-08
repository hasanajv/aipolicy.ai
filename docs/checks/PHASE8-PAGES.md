# Phase 8 — pages the design pass (B) must cover

Phase 8 added "In numbers" to every database page and the four observatory pages, and built risk profiles (A2, hidden until a profile passes its link check). The Fable design pass checks each page below at 390, 768, 1024, 1366 and 1600 px (website), on a phone in the app (PUBLIC_APP=1), and the admin screens at 1366 px. Check: one value axis per chart, colour by entity (not by value), legend plus table view, "n = …" and "complete back to <date>" notes readable, no sideways scroll, focus order, print.

## Website and app (block `InNumbers.jsx`, placed above "Over time")
| Page | Database / observatory | Notes |
|---|---|---|
| /intelligence-hub/law-and-standards/ | AI Law & Standards | status groups bars, by year, by jurisdiction; awaiting-review note |
| /rules-in-practice/ | Rules in Practice | |
| /intelligence-hub/algorithm-register/ | Algorithm Register | |
| /evaluations/ | AI Evaluation & Audit | |
| /registry/incident-map/ | AI Incident Map | |
| /enforcement/ | Enforcement & Litigation | fines bars, awaiting-outcome note |
| /accountability/ | AI Remedy / accountability | |
| /where-to-turn/ | Where to turn | page hidden (switch off); block hidden with it |
| /observatories/frontier-ai-commitments/commitments/ | Commitments Tracker | page hidden (switch off) |
| /public-procurement/ | Public AI Procurement | page hidden (switch off) |
| /observatories/frontier-ai-commitments/ | Frontier AI & Commitments Observatory | via ObsPage.astro |
| /observatories/policy-pipeline/ | Policy Pipeline Observatory | via ObsPage.astro |
| /observatories/safety-risk/ | AI Safety & Risk Observatory | via ObsPage.astro, plus the "Risk profiles" link (shown only when riskProfiles is on) |
| /observatories/ai-and-society/ | AI & Society Observatory | via ObsPage.astro |

## Risk profiles (switch `riskProfiles`, off until content/risk-profiles-live.json lists a risk)
- /observatories/safety-risk/risks/ (index) and /observatories/safety-risk/risks/<risk>/ (one per risk): chain of seven steps, gap summary, Over time columns. Preview with a local risk-profiles-live.json made by `npm run risk-profiles -- live --dry-run` against the test database.

## Embeds
- /embed/... for `in.<key>.<chart>` ids (bars, latest only) and `ot.risk-profiles.*`; light and dark (embed pages carry dark mode; the main site has no dark theme).

## Admin (1366 px, normal and demo mode)
- Intelligence → In numbers (all datasets, per-dataset detail with not-counted list).
- Intelligence → Risk profiles (gate status per risk, link check queue: right / wrong / unclear).
