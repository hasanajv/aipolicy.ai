# AI Safety & Risk Observatory, research round 2: coverage note, 8 Dec 2026

**Files:** `deep-r2-obs-safety.jsonl` (47 records), `deep-r2-obs-safety-leads.jsonl` (24 leads). Focus: official safety and risk publications (safety institutes, the International AI Safety Report, government risk assessments, cyber agencies on AI), 2026 first, then 2025.

**Counts**
- By block: 7 Sep-8 Dec 2026: 16 · 1 Jan-6 Sep 2026: 26 · 2025: 5 (not a finished block, see below).
- By tracker: official assessments and evaluations 29 · frameworks, guidance and cooperation 16 · incidents 2.
- By issuer: UK AI Security Institute 22 · UK NCSC 6 · GOV.UK (DSIT and others) 7 · NIST CAISSI 3 · ENISA 3 · Singapore AISI site 2 · Japan AISI 2 · International AI Safety Report 1 · Canadian AISI 1.
- Held: 0. Dropped as already recorded elsewhere: 1 (Singapore-Korea agent data leakage evaluation, in the Evaluation & Audit round 2 file). No record names a private individual: staff authors and commissioned researchers are replaced by their institution. No allegation against a named person or company is recorded.

**Exceptions taken first**
- Dates ahead: NIST SP 2400-801 draft, comments until 22 Feb 2027 (r2s-035; 76 days ahead, just outside the 60-day window). No other date within 60 days was found in these sources.
- Status that can still change: UK measures "to be considered" under the Cyber Security and Resilience Bill regime (r2s-007); AISI evaluations partly resumed after the August incident (r2s-017).
- Missing item that later records cite: International AI Safety Report, Second Key Update of 25 Nov 2025 (r2s-038) was not in the platform (it held the First Key Update and both annual reports).
- Two batch 1 leads resolved: the UK-Germany joint statement (r2s-048, read from GOV.UK) and the Frontier AI Trends Report (r2s-012, r2s-034). The AISI letter to the Prime Minister is still unreadable.

**Sources opened and read (all official, 8 Dec 2026)**
- UK AI Security Institute: blog list (100 posts back to Aug 2024) and research list (70 papers); 28 posts opened, 22 recorded.
- UK NCSC: main feed (back to 28 Sep 2026), 6 pages opened and recorded.
- GOV.UK search and content interfaces: AISI's 18 listed items and DSIT's latest 80; 7 records (one is the UK-Germany statement).
- NIST CAISSI page and research blog: 5 pages opened, 3 recorded.
- International AI Safety Report: publications page and the Second Key Update.
- ENISA: publications list, Threat Landscape 2026 (page and report PDF), frontier AI view, joint advisory with CERT-EU, one news item.
- Singapore AISI resources page and three documents; Canadian AISI page and containment guidelines; Japan AISI outputs list and two English reports.

**Checks made**
- Every quote was matched by script against the saved text of its source, ignoring only spacing (0 failures). Quotes from PDFs were taken from running text only.
- Dates come from the page's own date line or the official record's date field. Three records carry `date_basis` because the document and the listing differ or the document prints no date (r2s-044, r2s-046; r2s-043 uses the resources page date, the document says "July 2026").
- Addresses were compared with all earlier records in `research-2026-12` (leads excluded): no duplicate left.
- For the checker (100% re-open): r2s-009 (money: £5.6 million and "over £27 million"; GOV.UK date 19 Feb against "Friday 20 February" in the text); r2s-031 (two named companies' defences, with their response as AISI reports it); r2s-028 (two named Anthropic models with scores; position not looked up); r2s-002 (aggregate incident account; tools named, no allegation); r2s-003 (judgements about states are forward-looking); r2s-020 (per-model figures deliberately left out).
- Many AISI and CAISI evaluation posts recorded here are also candidates for the Evaluation & Audit database (they are in its leads): the import should link, not copy.
- Note on wording: US pages now say "super intelligence (SI)" and "CAISSI"; 2025 and early 2026 posts say "CAISI". Records keep the name used at the time and say so.

**Complete back to**
- UK AISI blog (risk and evaluation posts): 1 Jan 2026, with the posts already held by batch 1 and by the Evaluation & Audit research; December 2025 has two of five posts.
- UK NCSC posts on AI: 28 Sep 2026 (feed limit), plus one post of 30 Mar 2026.
- NIST CAISSI news shown on its centre page: 23 Jul 2026; research blog: 2 Dec 2025.
- International AI Safety Report: complete (all six publications on its page are now held or noted).
- ENISA AI publications: 7 Jul 2026. Singapore AISI: 16 Jun 2026 (first resources page only). Canada, Japan: only the items listed.
- Honest statement for the dataset: official safety and risk publications are **partly researched back to 1 Jan 2026** for the UK institute and to late 2025 for single items; the dataset-level "complete back to" date does not move.

**Next round**
1. The leads: NCSC State of the Cyber Nation and Annual Review 2026, the Frontier AI Trends Report itself, the EU Action Plan on Cybersecurity and AI, ENISA State of Cybersecurity in the Union 2026, the GOV.UK AI cyber security research set, the Prime Minister's statement of 22 Sep 2026.
2. Block 2025 for UK AISI (about 38 posts), NCSC, NIST CAISI (2025 evaluations and guidance), ENISA; then 2024.
3. Institutes not yet read: Korea AISI, France (INESIA, ANSSI), Germany (BSI and the German AI Safety and Security Institute), EU AI Office, Australian AI Safety Institute, Canadian Centre for Cyber Security, US CISA, Japan AISI's Japanese-only guides (with translations), India and Kenya as Network members.
4. Developers' own safety publications of 2026 (system cards, misuse reports) are with the Frontier observatory and the commitments research; not repeated here.

**Unreachable or unreadable** (also in `../BLOCKED.md`): www.cisa.gov (HTTP 403 on /ai, /news-events/news and the advisories feed); www.cyber.gov.au (no response); cyber.gouv.fr (publications page text loaded by script); www.industry.gov.au (Australian AI Safety Institute page: empty answer, host already listed); www.aisi.re.kr (news list address not found: HTTP 404, not a block); aisi.go.jp/en/ (HTTP 404, not a block; the Japanese pages and English PDFs were readable); www.ncsc.gov.uk topic listings and four AISI pages (letter to the Prime Minister, Australia partnership): text loaded by script or absent.
