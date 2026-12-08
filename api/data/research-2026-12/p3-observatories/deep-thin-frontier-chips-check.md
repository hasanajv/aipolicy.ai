# Chips and export controls (deep-thin B2): independent check, 8 Dec 2026

**Gate: PASSED.** 0 of 54 records failed (0%; the limit is 5%), so the batch is not held. 16 records are held one by one (see below).

**File checked:** `deep-thin-frontier-chips.jsonl` (`obs-2026-12-b3-tfc-001` to `-054`). It was rewritten in place and no record was dropped. Each record now has `check_result` and a `check` object (`checked_by`: "independent check (Fable)"). The unchecked file is kept at `<scratchpad>/chk-tfc/backup-before-check.jsonl`.

## Counts

| Result | Records |
|---|---|
| pass | 32 |
| verified_via_proxy | 6 (028, 029, 046, 050, 053, 054) |
| hold | 16 |
| fail | 0 |

## Method (100%, no sampling)
- **Sources:** all 86 distinct source URLs were fetched again. A script matched every quote (`sources[].quote`, `quotes.*`, `source_quote`) against the page text, ignoring whitespace (NFKC). Every quote whose source could be opened was found.
- **Federal Register (25 govinfo records):** checked FR citation (page header), document number, publication date, effective and comment dates (DATES text) and RIN. All match.
- **Other records:** `event_date`, `effective_on` and `published_on` were found in the source text. The exceptions are the proxy and held METI items, and two dates the researcher derived and documented: the EU entry into force counted from OJ publication, and the NL publication date confirmed from the Staatscourant header 24-11-2025.
- **Proxy sources:**
  - EUR-Lex (202): Cellar XHTML, found through SPARQL by CELEX number.
  - Taiwan ITA screening tool: both queries re-run by POST.
  - commerce.gov (403): Reuters report, read with WebFetch.
  - METI (403): official e-Gov law database (revision history and ordinance text: TPP 6,000 IC item, computational lithography).
- **Duplicates:** none in the DB copy (`ogm_measures` holds 3 investment rows) or in other research files. Related but distinct:
  - 001-018: the same FR instruments are Law & Standards candidates (`adjudication/`), a different dataset.
  - 011: the curated `us-bis-ai-diffusion-4e091` is the threshold aspect of the same rule.
  - 025 and 026: the same FR documents are in `deep-thin-pipeline-us.jsonl` (held).
- **Private individuals:** none named. In 049 the Nexperia grounds are marked alleged/unproven and the CEO is not named.
- **Corrections (no change to facts):**
  - 25 sources had "not saved" as their archive. Each was looked up with `archive.org/wayback/available`: 19 snapshots were stored. The other sources (MOFCOM attachment, MOFCOM No. 18/2025 and No. 58/2026, AMAT release, two METI PDFs, ITA tool) were set to `archive_url: null` with `archive_missing_reason: no_snapshot`.
  - 028: zero-width characters were removed from the quotes.

## Held (16)
- **Out of scope by the written inclusion rule (curated.ts):** "export control on AI chips or chip-making equipment, or chip subsidy/industrial policy act". Quotes and facts are correct in all of these.
  - 035, 037, 044: gallium, germanium and antimony controls. The text names no chip and no AI.
  - 040, 041, 042, 043: rare-earth controls with no chip or AI term.
  - 027 (US-UAE) and 047 (US-Taiwan ART): agreements. Agreements belong in Law & Standards, never in this dataset.
- **Scope uncertain:**
  - 024, 025, 026: procedural notices of the AI Exports Program (RFI and calls for proposals). 025 and 026 are also in the Pipeline dataset.
  - 045: China's anti-discrimination investigation, which is not an export-control measure.
- **Source not re-openable:** 031, 032, 033. meti.go.jp returned 403 to the checker and the quotes are unconfirmed. For 032, the Kanpo contents confirm that Notice No. 153 exists, but its PDF has no extractable text. Release these once a reviewer opens the METI pages in a browser.

## Notes for the owner
- 036, 038 and 039 (China rare-earth package No. 61 and its suspensions) were kept, because No. 61 names advanced-chip (14 nm / 256-layer) and AI end uses.
- 019 and 020 (BIS penalties) were kept as enforcement of chip-equipment and EDA controls.
- 049 (Nexperia) and 048 (Korea Chips Act) were kept as chip industrial and security policy. None of these four records is AI-specific.
