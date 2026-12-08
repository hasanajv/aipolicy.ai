# AI Evaluation & Audit Database: deep research round 2, independent check (8 Dec 2026)

**Gate: PASSED.** 0 of 40 records failed (limit: 5%).

File checked: `deep-r2-evaluation-audit.jsonl` (40 records). Checked by: independent check (Fable), who did not write the records.
Every record was checked (100%, no sampling). All 47 source addresses were opened again on 8 Dec 2026 (all answered) and read.

## Counts
| Result | Records |
|---|---|
| Passed (may be published, labelled "not yet reviewed by a person") | 33 |
| Uncertain (held, not to be published) | 7 |
| Failed | 0 |
| Not sampled | 0 |

- Quotes: 345 quoted passages matched by script against the re-downloaded sources; 343 matched at their stated source, 2 stood in a different source of the same record (corrected, see below). After correction: 345 of 345.
- Duplicates: none against `batch-1.jsonl` (by report address and key) and none against the published data in `publish3/data-src` (the only match there is the GPT-6 Cyber model-release entry of another dataset, same date, not an evaluation record).
- Private individuals: none named in any record. Two reports list their authors; the records do not.
- Sources: all are the publisher's own page or PDF (Irregular, Singapore AISI, IMDA, AI Verify Foundation, OpenAI). No record rests on news, a tracker or a search snippet.

## Held for the owner (7)
1. **Developer self-reports (5):** `irregular-2026-10-reflection-beam-offensive-security`, `irregular-2026-10-gemini-4-argon-cyscenariobench`, `irregular-2026-09-claude-opus-5-5-cyscenariobench`, `irregular-2026-07-claude-opus-5-cyscenariobench`, `openai-2026-11-gpt-6-cyber-system-card`. Fields are confirmed, but SEARCH-RULES.md version 1 says developers' self-reported evaluations wait for an owner decision and are never auto-published. For the four Irregular pages there is a second concern: the page is the benchmark owner's account of a test the developer ran, not the evaluating body's own publication. **Owner decision needed: publish developer self-reports with the label "self-reported by the developer", or keep them out.**
2. **Vendor comparing its own product (1):** `sg-aiv-sandbox-2026-fourtitude-guardrails-dynamo-ai`. The tester measures its own guardrail product against a competitor's and reports that its own did better. Not clearly in scope (close to a marketing claim).
3. **No results or scope (1):** `irregular-2025-02-claude-3-7-sonnet-cyber`. Held by the researcher; hold confirmed.

## Corrections made (4 records; each noted in the record's check)
- `irregular-2026-09-claude-opus-5-5-cyscenariobench`: block 2026-Q4 changed to 2026-Q3 (page dated 22 September 2026).
- `sg-imda-2026-07-red-teaming-challenge-2026`: evaluator kind "AI safety or security institute" changed to "Other public body"; the report calls IMDA a government agency and does not present it as a safety institute.
- `sg-aisi-network-2025-07-joint-testing-agentic`: source of the sample quote and of the findings quote changed from the evaluation report to the summary PDF, where those exact words stand.
- `sg-aiv-sandbox-2026-lawnet-ai-resaro`: developer "Singapore Academy of Law" changed to "not stated"; the case study says the Academy deployed the application, not who built it.

## Things readers and the importer should know
- **Sandbox case studies (12 passed):** real third-party tests with stated scope and method, but almost no published result figures. The records say so and claim no results. Dates are year only ("2026"); the importer must not invent a day.
- **Irregular pages (17 passed):** several give qualitative results only (Kimi K3, GLM-5.2, GPT-5.5, GPT-5.4-Thinking, Claude Sonnet 4.5, GPT-5, o3 and o4-mini). The two thinnest are GPT-5 (Aug 2025) and o3/o4-mini (Apr 2025): a quoted conclusion and a general scope, no figures.
- "Commissioned" for the GPT-5 record rests on "OpenAI asked us to evaluate"; payment is not stated.
- Evaluator country is "not stated" in the 22 Irregular records; the OpenAI record has "US", which the page does not state.
- `sg-aiv-sandbox-2026-ncs-career-guidance-aiquris`: the builder ran the tests; the independent party reviewed them. The record says so in title, summary and evaluator name.
- `sg-kr-aisi-2026-06-agent-data-leakage`: the quoted result ranges are for the Singapore institute's runs; the report gives other ranges for both institutes together.

## Problems
None that stopped the check. Disk at 91% (3.7 GB free); the checker deleted its own downloaded PDFs and pages; only small text copies remain in the scratchpad folder `chk-eval/`.
