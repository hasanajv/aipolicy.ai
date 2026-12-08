# AI Incident Map: written search rules (version 2, 8 Dec 2026; INC-7 and INC-8 added by deep research round 2)

Used by the monthly research run (docs/prompts/MONTHLY-RESEARCH.md, section 2) for this dataset. The feeds named here are
in the Incident Map's intake feeds (`api/src/incidents/constants.ts`, FEED_SEEDS; mirrored into the source registry by the
source sync, dataset `incident-map`). Free public sources only. AIID, AIAAIC, OECD AIM and news are leads only; news is a
secondary source only as the Incident Map spec allows (grade B or C, always "reported").

Every rule: read the body's OWN listing, newest first, one time block at a time (last 3 months, rest of the year, previous
year, then one year at a time). Include documented harm or a credible allegation with a primary source; pending matters
are marked unproven, with the subject's position. Exclude hypothetical risks and research demos. Record each listing read
and the date range covered. Every Incident Map case is held for the owner (Bias Registry arm, decision P rule 6).

| Rule | Where | What to read | Keywords |
|---|---|---|---|
| INC-1 | US NHTSA (`us-nhtsa-odi`: `https://api.nhtsa.gov/safetyIssues/byNhtsaId?nhtsaId=<PE\|EA\|AQ\|RQ><yy><nnn>`, documents on static.nhtsa.gov) and NTSB (`us-ntsb-investigations`, `us-ntsb-press`) | each new action number since the last run (count up from the last one read); the opening resume (INOA PDF); NTSB investigation pages | driving automation, automated driving, self-driving, driverless, autonomous vehicle, driver assistance, Autopilot, FSD, ADS, ADAS |
| INC-2 | US state attorneys general (`us-id-ag-news`, `us-ne-ag-news`, `us-wv-ag-news`, `us-ia-ag-news`; the Enforcement tracker's AG sources) | news releases, and the complaint linked from them; the court's own record for outcomes | chatbot, OpenAI, Character.AI, Grok, minors, deepfake, artificial intelligence |
| INC-3 | Data protection authorities and regulators outside the US (Garante, CNIL, AEPD, AP, DPC, ICO, Ofcom, eSafety, OAIC, OPC Canada, ANPD, PIPC; existing feeds) | news and decision lists, month by month (web search returned little for Oct-Dec 2026) | as in the intake keyword list |
| INC-4 | Ombudsmen, audit offices and inquiries (NL, UK, AU, CA, FR, SE, DK) | reports on public-sector algorithms (benefits, tax, migration, policing) | algorithm, automated decision, risk scoring, profiling |
| INC-5 | Courts (facial recognition arrests, benefit algorithms): national court portals; CourtListener for docket identification only | complaints, orders, judgments; the court's own record is the source | facial recognition, wrongful arrest, algorithm |
| INC-6 | Open matters in this dataset | re-check each held or pending case's status source before new research (Fargo complaint; Iowa and Kansas suits; OpenAI's position) | the case names |
| INC-7 | Equality bodies, information commissioners and data protection authorities outside the EU/US with their own decision lists: College voor de Rechten van de Mens (`nl-crm-oordelen`), OVIC Victoria (`au-ovic-regulatory-action`), ANPD Brazil (`br-anpd-noticias`; board votes under deliberações do Conselho Diretor), OPC Canada findings (`ca-opc-findings-businesses`; also the federal-institution findings) | rulings, investigation reports, findings, board votes; read the full decision, not only the news item | algorithm, automated, artificial intelligence, ChatGPT, facial recognition, biometric, iris; algoritme, discriminatie; inteligência artificial, biometria |
| INC-8 | UK inspectorates and police technology tests: HMICFRS letters and reports (hmicfrs.justiceinspectorates.gov.uk answered 403 on 8 Dec 2026; UK Parliament deposited papers carry the letters), GOV.UK publications of the Home Office and NPL tests, ICO statements | letters, inspection reports, test reports (open the full PDF report, not only the summary) | facial recognition, live facial recognition, Copilot, AI, algorithm, bias |

Unreachable on 7-8 Dec 2026: www.nhtsa.gov (403; the api.nhtsa.gov interface works), www.aph.gov.au (403),
www.ombudsman.gov.au, www.documentcloud.org (403), www.ag.ks.gov and dojmt.gov (403), www.jurist.org (403),
www.esafety.gov.au (503), www.autoriteitpersoonsgegevens.nl (403), www.ofcom.org.uk (403 on one page), www.priv.gc.ca (no
response), the ICO news list (loads by script).

Round 2 (8 Dec 2026), listings read to the end: Canada OPC investigations into businesses (pages 1-5 of 18, all 2025-2026 findings); Italy Garante newsletters 10 Sep 2025 - 27 Nov 2026 (`it-garante-stampa`); Ireland DPC news back to 1 Jun 2025. Unreachable on 8 Dec 2026: www.cnil.fr (403), www.legifrance.gouv.fr (challenge), decisions.ipc.on.ca (403), www.essex.police.uk (403), ombudsman.gov.au (403), www.courtlistener.com search (401), hmicfrs.justiceinspectorates.gov.uk (403). www.priv.gc.ca answered on 8 Dec 2026.
