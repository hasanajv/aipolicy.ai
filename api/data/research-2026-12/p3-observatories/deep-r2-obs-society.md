# AI & Society Observatory, research round 2: coverage note, 8 Dec 2026

**Files:** `deep-r2-obs-society.jsonl` (68 records), `deep-r2-obs-society-leads.jsonl` (26 leads). Focus: official statistics and reputable survey bodies on AI use, jobs, education and public opinion.

**Counts**
- By block: 7 Sep-8 Dec 2026: 14 · 1 Jan-6 Sep 2026: 32 · 2025: 22.
- By tracker: indicators 36 · opinion 20 · evidence 12.
- By publisher: Pew Research Center 24 · UK Office for National Statistics 14 · UK government departments (GOV.UK) 10 · Gallup 8 · International Labour Organization 5 · Eurostat 3 · US Census Bureau 2 · Destatis 1 · Australian Bureau of Statistics 1.
- By place: US 33 · UK 24 · EU 3 · Germany 1 · Australia 1 · international 6.
- Held: 0. No record names a private individual (authors named on source pages are not repeated). No allegation is recorded. One non-English source (Destatis, German) with the original quotes and a translation marked "translation: aipolicy".

**Exceptions taken first**
- Newest values of standing indicators: US Census business survey (collected 16-29 Nov 2026, published 3 Dec 2026: 24.6%), ONS business survey (bulletins of 3 Dec and 8 Oct 2026), Destatis (24 Nov 2026: 37%), HMRC survey (26 Nov 2026), Pew (7 Dec 2026).
- Dates in the next 60 days: ONS next bulletin 17 Dec 2026 (r2s-033, `upcoming_date`). Two more are in the leads because no official date was read: Eurostat's 2026 AI results (December in earlier years) and the ONS AI wave expected in January 2027.
- Status that can still change: ONS AI thematic account (experimental estimates "after Quarter 1 2027", r2s-036).

**Sources opened and read (all on 8 Dec 2026)**
- Pew Research Center: AI topic list, pages 1-7; all 32 items of 2025-2026 not yet held were opened; 24 recorded, 8 in the leads (round-ups, Q&As, a methods study, a page reporting another body's figures).
- ONS: site search for "artificial intelligence" (33 results, 4 pages); eight quarterly AI waves of the business survey (9 Jan 2025 to 8 Oct 2026) and the bulletin of 3 Dec 2026; public opinion bulletins of June 2026 and August 2025; the AI thematic account and data centres articles; the 2023 management practices article; three freedom-of-information replies (read, not recorded).
- GOV.UK: official search and content interfaces; ten research publications opened (AI adoption surveys 2026 and 2025, labour market assessment, AI labour market survey, public and employer skills surveys, job vacancy analysis, HMRC survey, AI coding assistant trial, AI sector study 2024).
- US Census Bureau: Business Trends and Outlook Survey national data file, questionnaire and the story of 26 May 2026.
- Eurostat: dissemination API (isoc_ai_iaiu by age and purpose, isoc_ai_iaiuxr), table of contents, news article of 16 Dec 2025.
- ILO: AI topic page and six publication pages. Gallup: AI topic page and eight articles. Destatis: topic page and press release No. 408. ABS: Characteristics of Australian Business 2024-25.

**Checks made:** every quote was matched by script against the saved text of its source, ignoring only spacing and quote-mark style (0 failures). Source addresses were compared with `existing-urls.txt` and `batch-1.jsonl`: no duplicate. Dates are the page's own date line (Gallup: the page's publication metadata; Eurostat datasets: the API's "updated" time; Census file: its own dates sheet).
For the checker (re-open first): r2s-049 (values are spreadsheet cells; the "cells" quote is our rendering of a row), r2s-052 and r2s-053 (Eurostat API values; "row" quotes are our rendering), r2s-068 (the ABS page gives two different comparison years), r2s-033 and r2s-068 (addresses ending in "latest" will change content), r2s-067 (translation), r2s-048 and r2s-045 (money figures), r2s-041 (figures belong to the IMF and OECD, cited by the UK government).

**Things a reader of the data should know**
- Business AI-use rates are not comparable across sources: ONS all businesses 30% (Sep 2026) and 10+ employees 38%; UK AI adoption survey 32%; UK employer skills survey 31% (earlier fieldwork); US Census 24.6% (two-week window, wording changed Nov 2025); Destatis 37% (10+ employees); ABS 12% (2024-25). Each record states its base and method; charts must not put them on one line.
- "Exposure" figures (ILO, IMF as cited by the UK government) describe tasks AI could do, not jobs lost; two ILO records say so in the source's own words.
- US official sources now say "Super Intelligence or SI (formerly referred to as Artificial Intelligence or AI)" (Census questionnaire): search rules need both terms.
- Pew, Gallup and the UK government-commissioned surveys are primary only for their own surveys and are not official statistics; each record's `evidence_status`, `method` and notes say which is which (two use non-random samples: r2s-046 quota panel, r2s-066 opt-in panel).

**Complete back to**
- Pew AI topic list: 1 Jan 2025 (every item opened; recorded, already held, or in the leads).
- ONS business survey AI waves: 9 Jan 2025 (December 2024 wave). ONS public opinion AI modules: August 2025 (the November 2024 and August 2024 bulletins are next).
- GOV.UK research on AI use, skills and jobs: partly, back to Sep 2025 (titles found by search; 10 of about 25 opened).
- Eurostat, Census, ILO, Gallup, Destatis, ABS: latest releases only; not complete for any period.
- Honest dataset-level statement: **complete back to 1 Dec 2026 (the last collection); partly researched back to 1 Jan 2025 for the sources above.**

**Next round**
1. Dates due: Eurostat 2026 AI results (December 2026); ONS bulletin 17 Dec 2026 and the January 2027 AI wave; replace the two "latest" addresses with dated ones.
2. Sources not reached: OECD (Employment Outlook, AI adoption data via sdmx.oecd.org), BLS, Statistics Canada, Eurobarometer, INSEE, CBS, Statistics Denmark/Sweden, Istat, Japan, Korea, Singapore, central bank surveys, IMF and World Bank; the IEA for data centre energy; DESNZ data centre electricity statistics.
3. Education: Ofsted early-adopters report (27 Jun 2025), UK Department for Education surveys, OECD education publications, UNESCO; the remaining "AI Skills for Life and Work" reports.
4. Remaining items in the leads (Gallup, ILO, Census AI supplement, Destatis tables, Eurostat by activity and region).
5. Older blocks: 2024 (Pew pages 5-7, ONS 2024 waves and bulletins, Eurostat 2024 news), then 2023.
6. Proposals for the source registry (nothing was changed): Eurostat `isoc_ai_iaiuxr` and the age and purpose breakdowns of `isoc_ai_iaiu`; the Census BTOS national file; the ONS business survey bulletin series; Destatis press releases with code 52911; the GOV.UK search interface filtered to research and statistics.

**Unreachable or unreadable** (also in `../BLOCKED.md`): www.oecd.org and www.bls.gov (HTTP 403); www150.statcan.gc.ca search and catalogue pages (HTTP 403); www.destatis.de search forms (HTTP 403; topic and press pages readable); europa.eu Eurobarometer pages and the Census BTOS download page (loaded by script); www.stlouisfed.org (connection error).
