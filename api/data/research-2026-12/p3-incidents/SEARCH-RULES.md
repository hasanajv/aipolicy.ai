# AI Incident Map: written search rules (version 1, 8 Dec 2026)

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

Unreachable on 7-8 Dec 2026: www.nhtsa.gov (403; the api.nhtsa.gov interface works), www.aph.gov.au (403),
www.ombudsman.gov.au, www.documentcloud.org (403), www.ag.ks.gov and dojmt.gov (403), www.jurist.org (403),
www.esafety.gov.au (503), www.autoriteitpersoonsgegevens.nl (403), www.ofcom.org.uk (403 on one page), www.priv.gc.ca (no
response), the ICO news list (loads by script).
