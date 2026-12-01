# Persona usability review — 1 Dec 2026

Evaluated by a UX specialist agent on the last integrated previews (website artifact-final7, app artifact-app7; static, no API) plus screenshots of the work in progress (observatories step 2, Provision Matrix). Screenshots and scripts: session scratchpad `persona-review/`. Wording below is proposal only (owner approves copy).

## Task success
| Persona | Success |
|---|---|
| 1 Member of the public (phone) | 50 % |
| 2 Journalist | 50 % |
| 3 Researcher | 50 % |
| 4 Official | 33 % |
| 5 Compliance lead | 50 % |
| 6 Civil society / educator | 75 % |
| 7a Low literacy / non-native | ~40 % |
| 7b Keyboard / screen reader | ~75 % |

Content is excellent once reached (record pages, Provision Matrix). What fails is getting there: no entry by question/audience, empty promised features, unclear live vs in build.

## Top problems
1. No way in by question or audience (internal names; no Start here / Am I affected? / check a claim / what applies to my product).
2. Status confusion: app "ENGINE scanned/flagged" ticker; sample Bias Registry pulse percentages; "Verified incident registry" while in build; report form doesn't say in build; "Subscribe to ask" while subscriptions aren't open; "Review preview" labels must never reach public pages.
3. Promised features empty: News, Daily Briefing, Monthly, Calendar (0 of 285 records), observatories with no published items.
4. Search hidden (not in header/mobile menu) and misses Enforcement, Remedy and others; no plain-word mapping.
5. Country views split (law page vs profile) and not linked to enforcement, incidents, algorithm register, remedies.
6. Compare misleads: EU vs US shown "same" on model and AI law; counts disagree on one screen; "policy null" leak; jargon method note; two compare tools.
7. Brand word breaks: "Ask ‌ policy" on red button, invisible "policy" on dark band; screen readers read "a i policy".
8. Reading level grade 10–13 on gateway pages; justified + hyphenated text on phones; jargon unexplained.
9. Citing/reuse: no Cite this on Enforcement/Remedy; downloads need an account although CC BY; no sanction column/filter; US state laws don't name the state.
10. Duplicates/noise: same matters in Incident Map and Enforcement without cross-links; "110+" vs 104 vs "100+ in scope"; Frontier tracker repo names and scraped titles (fixed in step 2).
Also: cookie banner covers ~25 % of phone screens.

## Strengths
Record pages; AI Law Provision Matrix; honesty about evidence; humane report form; accessibility basics (skip link, focus, headings, landmarks, no overflow).

## Fixes (Quick / Design / Feature → planned tool)
1. Feature — Start here: six audience tiles under the hero (Am I affected? · Check a claim · Data & methods · Compare / brief · What may apply to my product · Teach or campaign).
2. Quick — Search and Report AI bias in header and mobile menu.
3. Design — Search covers every database and observatory items; plain-word synonyms ("benefits", "fine", "rights").
4. Design — Phone: Report AI bias and Start here above the fold.
5. Quick — Remove ENGINE ticker from app home.
6. Quick — Bias Registry chip In build; in-build line on the report form; check help/reply promises against rule 1.
7. Design — Grey out or drop sample pulse figures until real data.
8. Quick — Ask for non-subscribers: in-build message + free guided page; no pricing link without plans.
9. Design — No "Review preview" on public pages; published items only.
10. Quick — Empty states point to something that works; In build in menu.
11. Design → Country Brief Builder — one connected page per country, printable brief (test case: Netherlands).
12. Design → Law Comparison Workbench — fix Compare logic/counts/null/jargon; federal vs state; Matrix "Compare laws" as main tool; merge the two compare tools.
13. Feature → Deadlines Calendar — fill from Matrix application dates.
14. Feature → Compliance Navigator — product type × jurisdiction → laws + Matrix rows + dates; add SB 243, SB 942, CCPA ADMT rules to next Matrix batch; US state field.
15. Feature → "Am I affected?" — country → area → public/private body → declared systems, remedies, cases, Report it.
16. Quick — Enforcement sanction column + filter; Cite this on Enforcement and Remedy.
17. Design — Cross-link Incident Map ↔ Enforcement for the same matter; each fact in one place.
18. Quick — One headline figure ("100+ jurisdictions in scope" or live count).
19. Design — Frontier tracker: inclusion rule before display; compact table on phone.
20. Quick — Incident page: one status vocabulary; hide "Not tried yet" lines on graded records.
21. Feature → glossary / plain language — tap-to-define, "In plain words" boxes, grade ≤ 8 on gateway pages.
22. Quick — Left-align, no hyphenation on phones.
23. Quick — Wordmark: aria-label="aipolicy", contrast on red/dark backgrounds.
24. Quick — Decorative ticker out of tab order; aria-hidden on decorative SVGs; Filters/Results H2s; remove empty H3s.
25. Design — One-line cookie bar on phones.
26. Design → Open data page — CC BY downloads without login (or dictionary/sample); versioned monthly releases.
27. Feature → Evidence Explorer — Socioeconomic matrix with linked study list.
28. Feature → Provision Library — citable page per Matrix provision.

Limits: new pieces judged from screenshots; timings from scripted runs; before launch run 5-person moderated tests per audience.
