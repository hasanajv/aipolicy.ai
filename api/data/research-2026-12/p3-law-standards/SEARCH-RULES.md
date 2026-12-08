# AI Law & Standards Database: written search rules (version 1, 8 Dec 2026)

Used by the monthly research run (docs/prompts/MONTHLY-RESEARCH.md, section 2) for laws, regulations, binding guidance,
bills with formal status and the official status of standards. The sources named here are registered in the source
registry (`api/src/modules/sources/code-sources.ts`, dataset `law-and-standards`). Free public sources only; trackers
(NCSL, IAPP, OECD.AI, law firms) and news are leads only. Paywalled standards: title and status only.

Every rule: work newest first, one time block at a time (dates in the next 60 days and instruments whose status can still
change first, then the last 3 months, the rest of the year, the previous year, then one year at a time back to the first
AI-specific instruments, about 2016-2017). Record each listing read and the date range covered, so the next run knows
where to continue. A Governor's or ministry's release supports a signing date and subject; the enacted text is the source
for duties, start dates and penalties ("not stated" until it is read). One release can announce several bills: one record
per bill or act number.

| Rule | Where | What to read | Keywords (any) |
|---|---|---|---|
| LAW-1 | US federal (`us-federal-register` API, types PRESDOCU and RULE; texts on `us-govinfo-federal-register`; Congress via `us-congress-api` once the key exists) | presidential documents and final or interim rules since the last run; bills with formal status | artificial intelligence, AI, machine learning, automated decision, frontier model, super intelligence |
| LAW-2 | California (`us-ca-governor-news` posts endpoint with `after=<last run>`; bill texts on `us-ca-leginfo`, read by a person) | signing releases, executive orders, signing and veto messages; chaptered texts for start dates, duties and penalties | artificial intelligence, AI, algorithm, automated decision, deepfake, chatbot |
| LAW-3 | New York and the other states (`us-ny-governor-news`, `us-ny-senate-legislation`; each legislature's own bill pages) | signed laws and bills with formal status, states in session first | as LAW-2 |
| LAW-4 | United Kingdom (`gb-parliament-bills-api`, `uk-parliament-bills`, `gb-legislation-ukpga-feed`, `gb-legislation-uksi-feed`, `uk-legislation-new`) | bills and their stages and listed sittings; Acts and statutory instruments by title | artificial intelligence, algorithm, automated, deepfake, superintelligence |
| LAW-5 | European Union (`eu-ai-policy`, `eu-ec-ai-act-standardisation`, `eu-publications-cellar-legal-texts`; EUR-Lex when reachable) | the Commission's AI Act page and its latest items: guidelines, implementing and delegated acts, consultations, codes, harmonised-standard references | AI Act, guidelines, implementing decision, harmonised standard, code of practice, consultation |
| LAW-6 | Canada, Switzerland and other national sources (`ca-parliament` LEGISinfo JSON per bill; `ch-kmu-admin-news`, `ch-federal-council`; `cn-cac`; the official gazettes of Japan, Korea, India, Australia, Singapore, Brazil and African Union members) | government bills and their stages; consultation drafts; regulations and binding guidance | artificial intelligence, intelligence artificielle, künstliche Intelligenz, 人工智能, AI |
| LAW-7 | Standards (`eu-ec-ai-act-standardisation`, `eu-oj-harmonised-standards-ai`, `eu-cen-cenelec-ai-topic`; ISO/IEC JTC 1/SC 42 catalogue) | titles and status only (published, under development, cited in the Official Journal) | JTC 21, SC 42, EN 18286, ISO/IEC 42001, harmonised standard |
| LAW-8 | Standards, deep research round 2 (8 Dec 2026): `int-iso-open-data-deliverables` (the ISO Open Data file), `int-etsi-sai` and `int-etsi-newsroom`, `eu-jtc21-blog` and `eu-cen-cenelec-ai-topic`, `us-nist-ai-standards-pages` and `us-nist-nvlpubs-ai` | ISO: entries of ISO/IEC JTC 1/SC 42 and entries with AI in the title in other committees, compared month to month by stage code and publication date (drafts from the enquiry stage on); ETSI TC SAI deliverables and releases; JTC 21 numbers, titles and status; NIST AI guidelines, drafts and publication series | SC 42, 42001, 42119, JTC 21, EN 18228, EN 18229, EN 18285, EN 18286, SAI, EN 304 223, AI 100, AI 800, CAISSI, super intelligence |
| LAW-9 | EU member states' gazettes, deep research round 2 (8 Dec 2026): `pl-sejm-eli-dziennik-ustaw` (ELI API search by title), `it-normattiva`; US states at source: `us-co-general-assembly`, `us-id-legislature` (LAW-3) | acts with AI in the title and their texts (articles on duties, authorities, penalties, start dates); bill pages for status and dates, then the enacted text | sztucznej inteligencji, intelligenza artificiale, artificial intelligence, algorithm |

Unreachable on 7 Dec 2026 (research-2026-12/BLOCKED.md; not worked around): leginfo.legislature.ca.gov and
www.nysenate.gov (HTTP 403), www.aph.gov.au (HTTP 403), www.admin.ch (HTTP 403), www.federalregister.gov full-text pages
(challenge page; the API and govinfo were used), eur-lex.europa.eu (bot challenge), bills.parliament.uk public pages
(HTTP 403 to scripts; the Bills API was used). Scanned PDFs without readable text: California Executive Order N-10-26 and
the signing messages for AB 1331 and AB 1883.
