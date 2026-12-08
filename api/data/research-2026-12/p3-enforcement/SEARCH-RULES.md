# AI Enforcement & Litigation Tracker: written search rules (version 1, 7 Dec 2026)

Used by the monthly research run (docs/prompts/MONTHLY-RESEARCH.md, section 2) for this dataset. The sources named here
are registered in the source registry (`api/src/modules/sources/code-sources.ts`, linked to the tracker in
`api/src/modules/datasets/enforcement/sources.ts`). Free public sources only; trackers, law firms and news are leads only.

Every rule: read the authority's or court's OWN listing, newest first, one time block at a time (last 3 months, rest of the
year, previous year, then one year at a time). Include a matter only where AI, automated decisions, profiling, facial
recognition or algorithmic scoring is central; exclude passing mentions and pure data breaches. Record each listing read
and the date range covered, so the next run knows where to continue.

| Rule | Where | What to read | Keywords (any, in the listing title or summary) |
|---|---|---|---|
| ENF-1 | US FTC (`us-ftc-press`, `us-ftc-cases-proceedings`, `us-ftc`) | press releases with the artificial-intelligence tag; cases and proceedings; check whether a proposed order was entered by the court | artificial intelligence, AI, algorithm, chatbot, automated, facial recognition |
| ENF-2 | EU data protection authorities and EDPB (`eu-edpb-news`, `eu-edpb-oss-decisions`, `fr-cnil-sanctions`, `it-garante`, `it-garante-stampa`, `ie-dpc-news`, `es-aepd-resoluciones`, `nl-ap`, `de-bfdi`, `de-hmbbfdi-news`, `no-datatilsynet`, `im-se-imy`) | sanctions and decisions lists; the Garante's docweb decisions (operative part); news only to find the decision | intelligenza artificiale, intelligence artificielle, inteligencia artificial, KI, profiling, automated decision, Art. 22, facial recognition, biometric |
| ENF-3 | US state attorneys general (`us-ca-oag-news`, `us-or-doj-news`, `us-mn-ag-news`, `us-co-ag-news`, `us-tx-oag-news`, `us-fl-ag-news`, `us-ny-ag-news`, `us-va-oag-news`, `us-az-ag-news`; MA, IL when registered) | news releases, and the complaint or filing linked from them; the court's own record for outcomes | artificial intelligence, AI, chatbot, Character.AI, OpenAI, Grok, xAI, deepfake, algorithm |
| ENF-4 | Canada OPC, UK ICO, Australia OAIC (`ca-opc-investigations`, `ca-opc-news`, `uk-ico-enforcement`, `au-oaic-news`, `au-esafety`) | findings and enforcement lists | artificial intelligence, AI, facial recognition, automated decision, generative |
| ENF-5 | Brazil ANPD and MPF, Korea PIPC, Japan PPC (`br-anpd-noticias`, `br-anpd`, `br-mpf-noticias`, `kr-pipc`, `kr-korea-kr-press` for the Korean originals) | news and sanctions; keep the original quote with a translation marked "translation: aipolicy" | inteligência artificial, IA, medida preventiva, 인공지능, 生成AI |
| ENF-6 | Courts (`eu-curia-infocuria`, `eu-cjeu-press`, `coe-hudoc`, `uk-find-case-law`, `de-nrwe-rechtsprechung`, `de-olg-koeln-presse`, `de-lg-muenchen1-presse`, `de-gesetze-bayern`, other national court portals; CourtListener for docket identification only) | judgments and orders in matters above; the court's own record is the source | as above, plus the case names of open matters in this tracker |
| ENF-7 | Competition and consumer authorities (`eu-commission-presscorner`, `it-agcm-press`; other national competition authorities when registered) | antitrust, DMA and unfair-practice proceedings: the authority's own release, then the decision it links | artificial intelligence, AI, chatbot, generative, Meta AI, Gemini, DeepSeek, Mistral, Suno, algorithm |

Open matters first (status can still change): re-check each held or pending record's case page before new research.

Unreachable on 7 Dec 2026: oag.ca.gov (HTTP 500), www.texasattorneygeneral.gov (HTTP 402), www.myfloridalegal.com
(HTTP 403), the ICO enforcement list (loads by script), EDPB news page 2 onwards (returns page 1), www.oaic.gov.au (403).

Version 2 (8 Dec 2026, deep research round 2, Europe): ENF-7 added (competition and consumer authorities); new sources
`de-hmbbfdi-news` (ENF-2), `uk-find-case-law`, `de-nrwe-rechtsprechung`, `de-olg-koeln-presse`, `de-lg-muenchen1-presse`,
`de-gesetze-bayern` (ENF-6), `eu-commission-presscorner`, `it-agcm-press` (ENF-7), registered and linked to the tracker.
AEPD resolutions: record the resolution's own date (signature block) as the decision date; the complaint date is never the
main date of a decided matter. Notes on 8 Dec 2026: the Commission press corner loads by script (read through its document
service); nrwe.justiz.nrw.de start page answers 404 (judgment addresses open); www.agcm.it/media/comunicati-stampa answers 404
(use en.agcm.it press releases and the Italian release addresses).

Version 3 (8 Dec 2026, deep research round 2, Americas / Asia-Pacific / rest): new sources `us-ny-ag-news`,
`us-va-oag-news`, `us-az-ag-news` (ENF-3) and `kr-korea-kr-press` (ENF-5) registered; `au-esafety` (already in the registry
for the newsroom) linked to the tracker under ENF-4 for eSafety formal warnings, directions to comply and legal notices.
FTC: a proposed stipulated order is not an outcome until the court enters it (case page "Pending" = hold). Korea PIPC:
check amounts against the Korean original (korea.kr), not the English title. Unreachable on 8 Dec 2026: www.esafety.gov.au
(HTTP/2 stream error, HTTP 503), www.ftc.gov on direct requests (404/403; read through a second fetch route), the stamped
complaint PDFs at www.myfloridalegal.com (403). The Florida Attorney General's site (myfloridalegal.com) counts as the
authority's own publication in the importer.
