# Rules in Practice Tracker: written search rules (version 1, 8 Dec 2026)

Used by the monthly research run (docs/prompts/MONTHLY-RESEARCH.md, section 2) for acts of implementation: regulators
designated, guidance and implementing acts issued, plans and reports delivered, deadlines met or missed, duties on the state
fulfilled. The sources named here are registered in the source registry (`api/src/modules/sources/code-sources.ts`) and
linked to the tracker in `api/src/modules/datasets/governance-implementation/sources.ts` (linked again by every monthly
update through `prepareGovernance`). Free public official sources only; trackers, law firms and news are leads only.

Duties on the state keep their own declared search places (`sd_search_places`) for the absence rule ("no official notice
found as of …"); these rules are where the research looks for NEW acts and for evidence on the open rows. A passed deadline
without a full search of the declared places is "not yet checked", never "no official notice found". A new duty is coded
from the law's own text in a codebook release (`state-duties-release`), never from a research line.

Every rule: work newest first (status can still change or a date falls in the next 60 days first, then the last 3 months,
the rest of the year, the previous year, then one year at a time back to the law's entry into force). Record each listing
read and the date range covered, so the next run knows where to continue.

| Rule | Where | What to read | Keywords (any) |
|---|---|---|---|
| RIP-1 | European Commission (`eu-ai-office`, `eu-digital-library`, `eu-ai-policy`) | the AI topic list and library: guidelines, implementing and delegated acts, consultations, AI Board / Scientific Panel / Advisory Forum notices | AI Act, Article, guidelines, implementing act, code of practice, AI Board, Scientific Panel, sandbox, consultation |
| RIP-2 | Official Journal (`eu-ec-ai-act-standardisation`; EUR-Lex when reachable) and Member States' gazettes and regulators | references of harmonised standards; national designation acts of market surveillance and notifying authorities | harmonised standard, implementing decision, market surveillance authority, notifying authority, designation |
| RIP-3 | US federal (`us-federal-register` API, `us-govinfo-federal-register`, `us-presidential-actions`, `us-omb-memoranda`) | executive orders and their dated duties; agency plans, memoranda and reports delivered under them | artificial intelligence, AI, Super Intelligence, SI (EO 14434 replaces "AI" with these terms), executive order, memorandum |
| RIP-4 | US states (`us-ca-governor-news`, `us-ca-leginfo`, `us-ca-assembly-privacy-committee`; CPPA, Colorado AG, Texas DIR, New York DFS when reached) | executive orders, statutory reports (SB 53 CalCompute), rule-makings and committee oversight papers | CalCompute, executive order N-9-26, rulemaking, automated decision, report to the Legislature |
| RIP-5 | United Kingdom (`gb-govuk-ai-publications`, `uk-dsit`) | government responses, regulators' AI implementation reports and guidance | artificial intelligence, AI, government response, regulator, guidance |
| RIP-6 | Asia-Pacific (`jp-cao-ai`, `kr-msit-press`; China CAC, India, Australia, Singapore when reached) | AI Basic Plan, guidelines, headquarters decisions; Korea enforcement decree and guidelines | AI Basic Plan, AI Promotion Act, 人工知能基本計画, 인공지능 기본법, enforcement decree |
| RIP-7 | Open rows of the held duties | each duty with status "not yet checked", "partly" or "no official notice found", against its declared places | as coded in the duty |

Unreachable on 7 Dec 2026 (research-2026-12/BLOCKED.md; not worked around): eur-lex.europa.eu (blocked that day),
leginfo.legislature.ca.gov (HTTP 403), www.federalregister.gov full-text pages (automated-access challenge; the API and
govinfo.gov were used), www.msit.go.kr press list (loaded by a script).
