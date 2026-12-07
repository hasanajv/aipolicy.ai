# Observatories (briefs 8-11), batch 1: coverage note, 7 Dec 2026

**Files:** `PLAN.md`, `batch-1.jsonl` (38 records), `leads.jsonl` (20 leads), `existing-urls.txt` (325 addresses already held, for duplicate checks).

**Blocks done**
- Block 1, 7 Sep-7 Dec 2026 ("2026-Q4"): 34 records. Done for the sources listed below only; it is **not** complete for every source (see "Next round").
- Exceptions taken first: every date found in the next 60 days (7 records carry `upcoming_date`: 18 Dec 2026, 8 Jan 2027 twice, 15 Jan, 19 Jan, January 2027, 4 Feb 2027); instruments in force that later records cite (Executive Order 14434; the EU prohibitions applying from 2 Dec 2026).
- Block 2 (rest of 2026) is **not started**. 4 records from it were taken out of order and are marked "2026-Q3 (partial)": the AISI incident report that the Q4 records cite, two AISI assessments read on the way, and the ONS indicator's latest release.

**Counts:** Frontier AI & Commitments 10 · AI Policy Pipeline 8 · AI Safety & Risk 11 · AI & Society 9. Held for the owner: 3 (024 and 036 uncertain; 028 names companies' models in an incident without their positions). Marked possible duplicates of existing records: 3 (004, 005, 026). No record names a private individual. No non-English source was used.

**Complete back to:** 7 Sep 2026 for these sources: OpenAI news feed (model releases and safety posts only), Google DeepMind feed (main Gemini models), Federal Register API (BIS rules; presidential documents; notices with an open comment date naming AI), European Commission digital-strategy consultations, GOV.UK consultations and DSIT publications, UK AISI blog (posts dated Sep-Dec that were opened), Pew Research Center AI topic page (six of eleven items). For everything else the observatories stay at the 1 Dec 2026 collection. Honest dataset-level statement: **complete back to 1 Dec 2026 (the last collection); partly researched back to 7 Sep 2026.**

**Checks made:** every quote in `quotes` was matched by script against the saved text of its source (0 failures). Statements in `notes` quoted from govinfo.gov were read but not script-checked. Checker priority (100% re-open): 007, 008, 009, 011, 012 (legal effect, money), 024, 028 (incidents, named companies), 006 (date from the feed).

**Findings worth knowing**
- The model tracker was already current to 1 Dec for the main releases (GPT-6.x, Gemini 4, Mistral Large 4); this batch adds variants and one weights update only.
- Eurostat's AI-in-enterprises table (isoc_eb_ai) was last updated 15 Jun 2026 (latest value 19.95% for the EU): no new release in the window. The International AI Safety Report publications page shows nothing newer than 3 Feb 2026.
- US official documents since Executive Order 14434 (29 Sep 2026) say "Super Intelligence (SI)" where they mean AI. Search rules that look for "artificial intelligence" will miss them: add "super intelligence" to the Federal Register search rule (proposal for the source registry; nothing was changed).

**Next round**
1. Finish block 1: the leads (GPT-6 Cyber system card and disclosure fields; Genie 4; White House Accord text; OpenAI Hugging Face incident disclosure; remaining OpenAI, DeepMind, Anthropic, Mistral, NVIDIA, AISI and Pew items), plus sources not yet opened: xAI, Meta, Microsoft, Amazon, DeepSeek, Moonshot, Zhipu, Alibaba newsrooms; NIST/CAISI; US Census BTOS; OECD, ILO; China (MOFCOM, CAC), Japan, Korea, India, Canada, Australia consultations and strategies; the Netherlands and Japan chip export measures; US Congress bill steps (Phase 10 holds these).
2. Block 2: 1 Jan-6 Sep 2026. 3. Block 3: 2025.

**Unreachable or unreadable sources** (also in `../BLOCKED.md`): www.federalregister.gov full-text pages (automated-access challenge; API and govinfo.gov copies used); x.ai/news (HTTP 403); about.fb.com AI feed address (HTTP 404, not a block); two AISI pages and one DeepMind page whose text could not be read with a plain request.
