# AI Evaluation & Audit Database: written search rules (version 2, 8 Dec 2026; version 1 of 8 Dec 2026 had EVA-1..EVA-6)

Used by the monthly research run (docs/prompts/MONTHLY-RESEARCH.md, section 2) for published evaluations, audits, conformity
assessments, red-teaming and bias audits of AI systems (spec: docs/EVALUATIONS.md). The sources named here are registered in
the source registry (`api/src/modules/sources/code-sources.ts`, linked to the dataset in
`api/src/modules/datasets/evaluations/sources.ts`). Free public sources only. The evaluating body's own publication is the
source; trackers, leaderboards without a published method, marketing claims and news are leads only. Results are quoted
within their stated scope (version, configuration, test period), never re-computed, compared or turned into a verdict.
Independence only as a source states it.

Every rule: work newest first, one time block at a time (anything with a date in the next 60 days first, then the last
3 months, the rest of the year, the previous year, then one year at a time back as far as the source goes). Record each
listing read and the date range covered, so the next run knows where to continue.

| Rule | Where | What to read | Keywords (any) |
|---|---|---|---|
| EVA-1 | UK AI Security Institute (`gb-aisi-evaluations` sitemap, `gb-aisi-research` research and blog lists) | every publication that tests a named model or system: pre-deployment tests, cyber ranges, red-teaming, alignment and monitorability studies, joint tests with other institutes | evaluation, testing, red-teaming, cyber range, pre-deployment, monitor, alignment, safeguards |
| EVA-2 | US CAISI/CAISSI at NIST (`us-nist-caissi-evaluations`), plus NIST FRTE (`us-nist-frte`, one record per published report) | news items naming an assessment or evaluation, and the full assessment PDF each links | assessment, evaluation, CAISI, CAISSI, FRTE, FATE |
| EVA-3 | Third-party evaluators' own sites (`us-metr-updates`, `us-apollo-research`; joint reports listed there, e.g. Redwood Research) | pre-deployment reports, red-teaming reports and evaluations of named models; the independence statement and any developer review of the text | pre-deployment, evaluation, red-teaming, monitoring, scheming, sabotage, autonomy |
| EVA-4 | Other AI safety institutes (Japan AISI `jp-aisi`, Korea AISI, Singapore AISI `sg-aisi-resources`, Singapore AI Verify / IMDA `sg-aiverify-foundation`, `sg-imda`, France INESIA, Canada CAISI, Australia) | published evaluation and testing reports, sandbox case studies | evaluation, testing, assessment, 評価, 평가, évaluation |
| EVA-5 | Public auditors and regulators (`uk-ico-audits`, `nl-rekenkamer-algoritmes`, UK NAO, `us-gao-reports` by a person, CNIL, BSI) | audits of AI or algorithm use by public bodies, regulator-commissioned tests | algorithm, artificial intelligence, AI, automated decision, audit, toets, onderzoek |
| EVA-6 | Register-linked reports (Algorithm Register sources already linked to this dataset) and NYC Local Law 144 bias-audit summaries (employers' own published summaries; search-led, separate sub-round) | peer reviews, audits and bias audits linked from register entries or published by employers | bias audit, Local Law 144, AEDT, peer review, impact ratio |
| EVA-7 | Independent evaluators' own model-assessment pages (`int-irregular-research`; next: FAR.AI, SecureBio, Gray Swan, Palisade Research, Transluce, Epoch AI, PRISM Eval) | one record per model-specific assessment page; a page where the developer ran the evaluator's benchmark itself is a developer self-report (EVA-9); studies not tied to one model are leads | assessment, evaluation, offensive security, cyber, benchmark, red-teaming |
| EVA-8 | Sandbox and assurance case studies (`sg-aiverify-sandbox-case-studies`, Global AI Assurance Sandbox) | one record per case-study PDF: tester, system, scope and method as stated; no result figure invented; year-only date when the PDF carries none; a tester comparing its own product is held | case study, sandbox, assurance, testing, red-teaming |
| EVA-9 | Developers' system cards (`us-openai-deployment-safety-hub`; next: Anthropic, Google DeepMind, Meta, xAI, Reflection) | one record per card, labelled self-reported by the developer; held for the owner until the decision on self-reports | system card, model card, preparedness, frontier safety, evaluation |

Held for the owner, never auto-published: a post with no results or stated scope; an incident report (decide between this
database and the Incident Map); anything naming a private individual; developers' self-reported evaluations and evaluations
of organisations rather than systems (owner decision pending).

Unreachable on 7 Dec 2026 (research-2026-12/BLOCKED.md; not worked around): www.gao.gov (HTTP 403), www.inesia.gouv.fr
(proxy refused), www.industry.gov.au (no response); ico.org.uk audit list and www.imda.gov.sg press list are loaded by script.
