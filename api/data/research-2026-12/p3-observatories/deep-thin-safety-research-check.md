# Safety research (deep-thin B2): independent check, 8 Dec 2026

**Gate: PASSED.** 0 of 113 records failed (0%; the limit is 5%), so the batch is not held. One record is held on its own (see below).

**File checked:** `deep-thin-safety-research.jsonl` (`obs-2026-12-b3-tsr-001` to `-113`). It was rewritten in place and no record was dropped. Each record now has `check_result` and a `check` object (`checked_by`: "independent check (Fable)", with field results and notes). The unchecked file is kept at `<scratchpad>/chk-tsr/backup-before-check.jsonl`.

## Counts

| Result | Records |
|---|---|
| pass | 110 |
| verified_via_proxy | 2 (003, 006) |
| hold | 1 (049) |
| fail | 0 |

By sub-area: frameworks 7 (5 pass, 2 proxy), official reports 2 (pass), AISI outputs 66 (65 pass, 1 hold), lab research 38 (pass).

## Method (100%, no sampling)
- **Sources:** all 117 distinct URLs (source, supporting and document URLs) were fetched again. HTML was converted to text and PDFs were read with pdftotext. A script matched every quote against the re-fetched text, ignoring whitespace and normalising with NFKC. The quotes checked were `source_quote`, `sources[].quote`, `quotes.*`, `domain_quotes`, `thresholds_stated` and `date_quote`. **Every quote was found** in every source that could be opened.
- **Titles:** every `bibliographic.title_as_published` was found on its landing page.
- **Dates:** every exact date or month was found on the source page, with the exceptions below. Each exception was confirmed in another way:
  - Japan AISI (061-071): the item pages have no date. Each date was matched against the date shown next to the item's link on the outputs list (aisi.go.jp/output/, re-fetched).
  - Anthropic 078, 079, 092 and 093: the posts have no date. Each month was confirmed from the month heading the post sits under on the alignment.anthropic.com index.
  - Cohere 005: the document states no date. The month (2025-02) comes from the file name and PDF metadata, as the record says.
- **Archive:** each stored snapshot was looked up with `archive.org/wayback/available`, and all 109 match a real snapshot. Six sources were marked "not saved":
  - Four now have snapshots, which were stored: 021, 081, 092 and 093.
  - Two still have none, so they were set to `archive_url: null` with `archive_missing_reason: no_snapshot`: 051 and 057.
- **Duplicates:**
  - The DB copy was searched across every table by URL slug, title and arXiv id. All research-2026-12 files were searched too, including the parallel deep-r2 files.
  - There are no duplicates within the dataset. `osf_frameworks` has no Meta, OpenAI FGF, Cohere, G42 or IBM row. `ara_assessments` has neither the IASR Second Key Update nor the 2024 Interim report.
  - Related records that are separate (noted on each record):
    - 008 is also OD-6481D8CC / r2s-038, but that is the Observatory developments dataset.
    - 069 is the 2024 edition; the 2025 edition is OD-200C3F02.
    - 072 is the 2025 Consensus; the 2026 Consensus is OD-0C2B0932.
    - 059 may describe the same joint paper as 022.
    - 089 and 104 are each lab's own findings from the joint exercise.
    - 087 is Anthropic's report; METR's review of it is a separate record.
- **Scope and individuals:** every record is specific to AI safety. No private individual is named, because author names are withheld. No record makes allegations.

## Proxy (2)
- 003 Meta Frontier AI Framework v1.0: the PDF returned HTTP 500 to the checker as well. The version and the date of 3 Feb 2025 were confirmed in the Meta newsroom post and in the change log of the v2 PDF.
- 006 G42 Frontier AI Safety Framework: g42.ai returned 403 to the checker as well. The date, the domains and the threshold sentence were confirmed verbatim in the PR Newswire release.

## Held (1)
- **049 (UK AISI "Adversarial machine learning: a taxonomy and terminology")**
  - This is NIST AI 100-2 E2025, a US NIST report. It is already a Law & Standards record (`p3-law-standards/deep-r2-law-standards.jsonl`) and is in the DB (`intel_records`).
  - The researcher skipped NIST AI 800-2 for exactly this reason, and this record's dedup note is wrong. Filing it as GB research by UK AISI also risks misattributing it.
  - The quote and the date are correct.

## Notes for the owner
- 002: Meta's v2 PDF answers HTTP 400 to a browser user agent and opens with a plain client. Readers using a browser can open it normally.
- 110 (DeepMind multi-agent safety funding call) is a funding call, not a research output. It is labelled correctly ("research funding call") and was kept.
- The researcher's report said 3 sources had no snapshot. There were 6 "not saved" entries, and after the fix 2 remain without one.
