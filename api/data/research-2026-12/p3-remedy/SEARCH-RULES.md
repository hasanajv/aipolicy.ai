# AI Remedy Database: written search rules (version 1, 8 Dec 2026)

Used by the monthly research run (docs/prompts/MONTHLY-RESEARCH.md, section 2) for remedy OUTCOMES (what the people affected
actually got: compensation, refund, reversal, withdrawal, apology, policy change), explicitly stated by a primary source. The
sources named here are registered in the source registry (`api/src/modules/sources/code-sources.ts`, linked to the dataset in
`api/src/modules/datasets/accountability/sources.ts`). Free public sources only; trackers, law firms and news are leads only.
Never infer a remedy. A scheme administrator's or law firm's page is a lead: the court's or the authority's own record is the source.

Every rule: work newest first, one time block at a time (open schemes and deadlines in the next 60 days first, then the last
3 months, the rest of the year, the previous year, then one year at a time back to 2016). Record each listing read and the
date range covered, so the next run knows where to continue.

| Rule | Where | What to read | Keywords (any) |
|---|---|---|---|
| REM-1 | US FTC (`us-ftc-refunds`, `us-ftc-press`, `us-ftc-cases-proceedings`) | the refunds list (each programme's page); orders with redress, deletion of data or a ban; whether a proposed order was entered by the court | artificial intelligence, AI, algorithm, chatbot, automated, facial recognition, refund, redress |
| REM-2 | Courts and settlements (`au-fedcourt-judgments`, `us-eeoc-newsroom`; court portals of the jurisdictions in the Enforcement Tracker) | class action settlement approvals and orders, consent decrees, judgments ordering compensation | settlement, consent decree, compensation, class action, plus the case names of open matters |
| REM-3 | Government compensation schemes (`nl-officielebekendmakingen-kamerstukken`, `nl-rijksoverheid-news`, `nl-duo-news`; Services Australia, DEWR and the Attorney-General's ministers when reachable) | letters to parliament and progress reports on compensation, repayment and reversal of automated decisions | herstel, compensatie, schadeafhandeling, terugbetaling, Robodebt, income apportionment, Targeted Compliance Framework, MiDAS |
| REM-4 | Data protection authorities (`uk-ico-enforcement`, `im-se-imy`; the authorities of the Enforcement Tracker, ENF-2 and ENF-4) | decisions and notices that order processing to stop, data to be deleted or a system to be withdrawn, or record that it was | stop processing, delete, withdrawn, upphört, facial recognition, profiling, Art. 22 |
| REM-5 | Ombuds and tribunals (national ombudsmen, audit offices, civil resolution tribunals) | findings with a remedy the body records as given | automated decision, algorithm, compensation, apology |
| REM-6 | The pool of existing cases | each Incident Map case whose outcome text names a remedy, and each Enforcement record, against its own primary source | as recorded in the case |
| REM-7 | Routes in law (deep research round 2, 8 Dec 2026): `eu-publications-cellar-legal-texts`, `gb-legislation-ukpga-feed`, `au-legislation-federal`, `cl-leychile`, `br-planalto-legislacao`, `za-gov-acts`, `ke-odpc`, `ng-ndpc`, `ch-fedlex`, `cn-npc-laws`, `uy-impo-normativa`, `ar-argentina-normativa`, `mx-diputados-leyes`, `ca-qc-legisquebec`, `us-mn-revisor`, `us-co-general-assembly`; complaint pages `edps` (p2-wtt-www-edps-*), `eu-dsa-out-of-court-dispute-settlement`, `za-inforegulator`, `uk-ico` | the official text of each data protection, AI or platform law: the provision that gives a right to an explanation, a human review, to contest or object, or a complaint route, with its formal status and start date; the institution's own page for how the route works in practice | automated decision, decisión automatizada, decisão automatizada, profiling, human intervention, explanation, complaint, out-of-court |

Unreachable on 7 Dec 2026 (research-2026-12/BLOCKED.md; not worked around): www.servicesaustralia.gov.au, www.dewr.gov.au and
ministers.ag.gov.au (HTTP 503), www.judgments.fedcourt.gov.au (HTTP 403), www.mass.gov (HTTP 403),
decisions.civilresolutionbc.ca (HTTP 403), www.ombudsman.gov.au; ftc.gov refuses direct automated requests.
