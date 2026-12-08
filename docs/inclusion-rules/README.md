# Inclusion rules ("what counts as a record")

Written 8 Dec 2026 from the first two-judge adjudication (`api/data/research-2026-12/adjudication/`). Goal: two
independent judges agree on more than 95% of items in every group.

| File | Covers | Agreement of judges A and B (8 Dec 2026) | Two-pass test of the rules (disagreement set) | Estimate with the rules |
|---|---|---|---|---|
| `COMMON.md` | shared rules C1-C7, outcomes, reason codes | | | |
| `enforcement.md` | Enforcement & Litigation Tracker | 64/76 (84.2%) | 12/12 | 97-100% |
| `law-standards.md` | Law & Standards Database | 125/138 (90.6%) | 13/13 | 97-99% |
| `algorithm-register.md` | Algorithm Register, Impact Assessments | 86/90 (95.6%) | 4/4 | 98-100% |
| `incidents.md` | Incident Map | 13/15 (86.7%) | 2/2 | 95-100% |
| `evals-remedy.md` | Evaluations, Accountability & Remedy | 27/29 (93.1%) | 2/2 | 97-100% |
| `rules-in-practice.md` | Duties on the state, deliveries, Governance Implementation | 373/382 (97.6%) | 9/9 | about 99% |
| `commitments-wtt.md` | Commitments Tracker, Where to turn | 158/168 (94.0%) | 10/10 | 98-99% |
| `observatories.md` | the four observatories | not measurable (judge B not started) | draft, untested | |
| `procurement.md` | Public AI Procurement | not measurable (no decisions yet) | draft, untested | |
| `PUBLIC-WORDING-PROPOSALS.md` | public sentences that would change (before/after), owner decisions D1-D5 | | | |

How the test works: `tests/run_test.py <group>` re-decides the disagreement items and a few agreed items (controls) in
two separate model runs (Sonnet, Opus) with no tools. Each run sees only `COMMON.md` and the dataset file with its worked
examples and disagreement tables removed, plus neutral facts from the fetch log (`tests/<group>-evidence.jsonl`); it never
sees a judge's decision. Results: `tests/<group>-results.json`. Limits: the evidence files were written by the same
author as the rules, and the two runs share the same rules text, so the test measures whether the rules decide each
case without room for interpretation, not whether new judges would find the same facts. That is why the estimates are
ranges and not 100%.

Nothing here changes a record. The judge panel decides records (owner decision 17).
