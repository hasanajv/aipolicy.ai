# Check: deep-thin-frontier-models.jsonl (2026-12-08)

Result: NOTHING TO CHECK. Batch status: NOT STARTED (not HELD, not passed).

- deep-thin-frontier-models.jsonl does not exist on disk (verified with ls, 2026-12-08).
- The researcher report confirms the slice (re-check of 142 held model records + 2025-2026 frontier releases) was never started.
- Counts: records 0; pass 0; fail 0; verified_via_proxy 0; hold 0. Fail rate: n/a.
- Next: run the frontier-models research step, then re-run this check. Until then the frontier-models thin section has no new evidence under owner decision 15.
- Risks noted by the researcher (not verified here): main disk ~96% full; parked work and DB backup only in /dev/shm; no git history for .jsonl files.

---

# Independent check of deep-thin-frontier-models.jsonl (8 Dec 2026, later the same day)

The research file now exists (72 records, `obs-2026-12-b3-tfm-001` to `-072`); the note above is superseded. This check was done by a different agent from the researcher. The research file was **not edited** and nothing was imported. Per-record verdicts, with exact fixes, are in `deep-thin-frontier-models-check.jsonl` (one line per record).

**Result: 42 pass, 30 fix, 0 fail.** No record is held or rejected; the 30 fixes are field corrections (mostly dates and date bases), not changes to the substance of the quotes.

## Method (100%, no sampling)
- **Sources:** all 86 distinct URLs (source, supporting and model-card URLs) were fetched again on 8 Dec 2026; all answered 200. A script matched every quote (`sources[].quote`, `quotes.*`, `source_quote`) against the fresh text (NFKC, quotes and whitespace normalised). **All 168 quote checks were found verbatim**, including the Korean, Chinese and Japanese originals.
- **Translations:** every aipolicy translation of a Korean, Chinese or Japanese quote was read against the original and is faithful. Missing ones: the two MSIT title quotes and the NII Japanese title (fixes give them).
- **Dates:** each `event_date` was found on its source (date line, datePublished or article:published_time metadata, CAC `publishdate`, model-card news line) or, for repository dates, in the Hugging Face API (`createdAt`, re-read for all 31 repositories) and commit history.
- **Duplicates:** source URLs and model names were searched in all of `api/data/research-2026-12` (460 files), the publish3 `data-src/*.json` copy and `ai-models/backfill-data.ts`. None found. Related but distinct: Kimi K3.1 Pro has a FAR.AI evaluation (`eva-2026-12-b3-third-029`) and AISI's March 2026 cyber-range record covers other models; Timestral, Robostral Navigate and Tiny Aya appear only in leads files.
- **Private individuals:** none named. Blog authors on ARC Prize, BharatGen and MLCommons pages and the MSIT officials are not recorded.
- **Scope:** all 72 fit the Frontier AI & Models topics (model_releases, open_weight_models, multimodal, benchmarks, capabilities, frontier_models). Claims (benchmarks, "best", "first") are attributed to the developer or measuring body.

## The 19 records dated from Hugging Face repository creation
A dated official announcement was searched for each (developer newsroom or blog, then the web). **A better date or basis was found for 11:**

| Record | Model | Fix |
|---|---|---|
| 007 | Solar Open 2 | same date; basis is Upstage's blog announcement of 22 Jul 2026 |
| 008 | Solar Open 100B | **2025-12-10 → 2026-01-06** (Upstage press release; repository 4 weeks earlier) |
| 009 | A.X K2 | **2026-07-28 → 2026-07-29** (SKT press release "Starting today ... available") |
| 010 | A.X K1 | **2025-12-29 → 2025-12-28** (SKT unveiling; open-source release stated as planned; shards uploaded from 31 Dec) |
| 011 | HyperCLOVA X SEED 32B Think | **2025-12-23 → 2025-12-29** (NAVER press release) |
| 014 | Motif 3 | **2026-08-07 → 2026-08-08** (no announcement; the repository held only an initial commit on 7 Aug; files uploaded 8 Aug, licence changed to MIT on 9 Aug) |
| 017 | LLM-jp-4.1 | **2026-09-16 → 2026-09-28** (NII LLMC announcement); kind "model update" recommended |
| 019 | PLaMo 3 Translate | **2026-10-26 → 2026-11-05** (PFN press release: weights published that day) |
| 032 | Apertus 1.5 | same date; basis is the ETH/EPFL/CSCS announcement of 24 Jul 2026 |
| 035 | MiMo-V2.6 | **2026-09-21 → 2026-09-22** (Xiaomi MiMo news post) |
| 071 | Gemma-3-TAIDE-12b-Chat-2602 | same date; basis is the TAIDE project's own news item of 13 Feb 2026 |

The other 8 pass as recorded: no dated official announcement could be read for 020 (PLaMo 3 NICT), 021 (Stockmark-2-100B-Instruct), 033 (ALIA-40b-instruct-2606), 034 (Step 5 Preview), 036 (MiMo-V2.5-Pro), 037 and 038 (LongCat-2.5 and 2.0: the official blog is client-rendered and unreadable), or 070 (SEA-LION v5). The basis already says "repository creation". For 034 and 037, press leads say the public weights came later (about 15 Oct and 9-10 Nov 2026); if StepFun or Meituan confirm this, the weights date should follow.

## Other findings
- **ARC Prize (048-052):** the basis "page shows no date; sitemap lastmod" is wrong. Each page carries a byline date ("Published 04 Dec 2026" etc.), which equals the sitemap lastmod. The dates stand; the basis is fixed. Also fixed: in 049 a leading ", " is cut from the quote, and 050's quote is noted as a flattened table.
- **MSIT (012, 013):** the Markdown attachments are the ministry's own files. The page's JSON-LD lists each one as `associatedMedia` with the KOGL licence, and each attachment opens with "이용조건: 공공누리 제1유형 - 출처표시" and the release date (2026. 8. 18.; 2026. 1. 15.). The quotes and translations are correct. Fixes: the attachment sources' `licence_or_terms` is KOGL Type 1, not "not stated"; add the title translations. In 013, rewrite the note that asks a person to read the ministry's text on NAVER Cloud.
- **UK AISI cyber ranges (058, 8 Dec 2026):** the post was read in full. Its date line reads "Dec 8, 2026". The summary matches the post: Kimi K3.1 Pro is comparable to Claude Mythos 5 on three new ranges, and neither model completed Zero Energy. The limits AISI states were checked: the ranges have no active defenders and no penalty for alerts, and the Doing Life ranges contain a planted attack path. The only fix is to the note, which asked for a person's read.
- **CAC filing notices (039-047):** quotes, translations and `publishdate` are correct. These are lists of generative AI services, not frontier models, so `frontier_models` is dropped from the topics (model_releases is kept).
- **Minor:** in 018 the Japanese title quote is labelled `en` and has no translation. In 004 the note asks a person to choose a date: the note is replaced, because decision 17 removed the human review queue.

## Owner bar (decision 14), measured on passed + fixed records only
| Measure | Result | Bar | Met |
|---|---|---|---|
| Checked records | 72 | ≥ 50 | yes |
| Independent publishers | 31 (CAC 9, LG AI Research 6, BFL 5, ARC Prize 5, MLCommons 5, Stability 4, 25 others 1-2 each; NII counted once) | ≥ 10 | yes |
| Jurisdictions | 15 (KR 16, CN 14, US 12, GB 6, JP 5, DE 5, IN 4, AE 2, FR 2, EU, CH, ES, SG, TW, CA 1 each) | ≥ 5 | yes |

**The Frontier AI & Models batch meets the bar on its own.** The fixes should be applied before import; none of them changes whether a record counts.
