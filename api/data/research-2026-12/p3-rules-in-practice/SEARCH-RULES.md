# Rules in Practice Tracker: written search rules (version 2, 8 Dec 2026: RIP-8..RIP-10 added by deep research round 2)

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
| RIP-8 | EU AI Act Service Desk (`eu-ai-act-service-desk`) and the Publications Office copy of the Official Journal (`eu-publications-cellar-legal-texts`) | the application timeline, the resources and national-resources lists; OJ acts amending or implementing the AI Act (read at the Publications Office when EUR-Lex refuses) | AI Act, amending regulation, implementing decision, national competent authority, timeline |
| RIP-9 | US states, round 2 additions (`us-co-ag-news` coag.gov/ai, `us-ca-cppa-regulations`, `us-tx-dir-public-sector-ai`, `us-tx-legislature-online`) | rule-making pages and adopted rules; agency programme pages; enrolled bill texts that set the duty (the bill text, not the agency page, establishes the duty) | rulemaking, adopted rules, automated decision-making technology, sandbox, Government Code, enrolled |
| RIP-10 | UK Acts (`gb-legislation-ukpga-feed`) with GOV.UK deliveries (`gb-govuk-ai-publications`) | sections of Acts that require the government to report or publish by a date (e.g. Data (Use and Access) Act 2025 ss. 135-137) and the documents laid in answer ("Presented to Parliament"; record the GOV.UK date when the laying day is not stated) | must publish, report, lay before Parliament, beginning with the day |

Unreachable on 7 Dec 2026 (research-2026-12/BLOCKED.md; not worked around): eur-lex.europa.eu (blocked that day),
leginfo.legislature.ca.gov (HTTP 403), www.federalregister.gov full-text pages (automated-access challenge; the API and
govinfo.gov were used), www.msit.go.kr press list (loaded by a script).
