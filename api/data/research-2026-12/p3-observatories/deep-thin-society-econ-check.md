# AI & Society: economy, labour, education (deep-thin B2): independent check, 8 Dec 2026

**Gate: PASSED.** 0 of 61 records failed (0%; the limit is 5%), so the batch is not held. No record is held.

**File checked:** `deep-thin-society-econ.jsonl` (`obs-2026-12-b3-tse-001` to `-061`). It was rewritten in place and no record was dropped. Each record now has `check_result` and a `check` object (`checked_by`: "independent check (Fable)"). The unchecked file is kept at `<scratchpad>/chk-tse/backup-before-check.jsonl`.

## Counts

| Result | Records |
|---|---|
| pass | 51 |
| verified_via_proxy | 10 (027, 028, 029, 032, 048, 057, 058, 059, 060, 061) |
| hold | 0 |
| fail | 0 |

The bar still holds after the check: 61 records (needs 50), 33 source domains (needs 10), 24 ISO country codes plus INT and EU (needs 5).

## Method (100%, no sampling)
- **Sources:** all 70 distinct source URLs were fetched again. A script matched every quote (`sources[].quote`, `quotes.*`, `source_quote`, and `finding` where it is an abstract quote) against the page text, ignoring whitespace (NFKC). Every quote was found. I then read each record's fields against its quotes and checked the numbers in titles and values against the source text.
- **Statistical APIs:**
  - SSB (019, 020), Statistics Finland (021-023) and SCB (024-026): the documented POST queries were run again. Every quoted row, every value in `obs_values`, and the "updated" or "published" release dates match.
  - Statistics Denmark (016-018): the CSV values for every period, and the tableinfo dates, match.
  - FRED (037): both CSVs match. They had to be read over HTTP/1.1, because HTTP/2 was reset.
- **Special cases:**
  - MIC white paper (030): the page is Shift_JIS. All quotes matched after decoding.
  - NZ Ministry of Education (040): the recorded URL now gives a 307 redirect to `/education-professionals/schools-year-0-13/digital-technology/generative-ai`. All 5 quotes were found there, and a `resolved_url` field was added.
  - Europe PMC (049-053): the web pages gave the checker a 403. The abstract, licence, firstPublicationDate and publication type were confirmed through the Europe PMC REST API, which is the same database. 049, 050 and 051 are tagged "Randomized Controlled Trial". 052 states a randomised crossover design. 053 consists of online experiments, which the codebook counts as rct.
  - NC-ND licences (052, 053): the finding is correctly written as a neutral description of the outcome, as the codebook requires.
- **Proxies:** all 10 were re-opened and every quote was found:
  - Forbes Brasil for IBGE (027).
  - KDI EIEC for MSIT and KISDI (028, 029).
  - Anadolu via foreks.com for TÜİK (032).
  - The eol.cn reprint and China News Service for the China MOE guide (048). No official page exists.
  - RePEc for the Bank of Canada and IMF papers (057-060).
  - OpenAlex for the OECD brief (061). The abstract was rebuilt from the inverted index. The title and the 2026-12-01 date match.
- **Duplicates:** none found.
  - No source URL or DOI appears in the DB copy (`obs_records`/`obs_sources`, `rp_publications`, `sev_studies`) or in any other file under `research-2026-12/`.
  - A title and keyword search also found no duplicates.
  - Related but distinct:
    - The DB holds Eurostat series rows for AT, IE, IT and FR (SX-2B8CBB32, SX-9B2F0714, SX-F87EC217, SX-D9F4DC91, SX-8B1D974A). Records 013, 014, 054, 055 and 056 are the national producers' own releases.
    - The US Census BTOS biweekly AI-use items in round 2 (r2s-049, r2s-050) differ from 005, which is the release of the AI-supplement data, and from 004, 006 and 007.
- **Scope:** every record is AI-specific. The RCTs fall under the codebook outcomes public_services, productivity and education.
- **Private individuals:** none named. The authors named in 037 and 006 act in their professional roles.
- **Archive:** 35 sources with no stored snapshot were looked up again with `archive.org/wayback/available`. Five snapshots were stored (statistik.at x2, cso.ie, RePEc IMF 2026/220 and 2026/204). The other sources are set to `archive_url: null` with `archive_missing_reason: no_snapshot`.

## Notes for the owner (no fact changed)
- 037: `release_date` and `date_key` stay `not_found`/"not stated". The FRED series page and the FRED API could not be reached without a key.
- 039: the notes mention "missing: not_found" for the first-publication date, but the record has no such field. This is harmless.
- 045 (MEXT ver2.1) records a revision in preparation, not an adopted text. 043 is a parliamentary reply and describes existing policy.
- The RCT sub-area is still thin and leans towards medicine (5 records). No new economics-journal RCTs were found.
