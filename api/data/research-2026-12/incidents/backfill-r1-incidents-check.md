# Check: backfill-r1-incidents.jsonl (Incident Map, Track B1)

Checked on 8 December 2026 by an independent checker who did not take part in the backfill.

## Gate result: PASSED (not held)

6 of 253 filled values fail, which is 2.4%. The batch is held only above 5%. The 6 failing lines must be fixed or dropped before import. They must not be imported as they stand.

## Method

- All 253 lines with a filled value were checked (`missing_reason` is null). This is 100%, with no sampling.
- Every source URL was fetched again from scratch (306 URLs). The fetches did not reuse the researcher's cached copies.
- For each filled value:
  - The quote was searched for on the page's text, after normalising quote marks, dashes and whitespace.
  - The quote and the surrounding text were then read to judge whether they support the value exactly.
- 246 quotes were found by a plain fetch.
- 7 lines were confirmed with a web-fetch tool, because the plain fetch was blocked. The blocked sites were:
  - techjusticelaw.org: HTTP 403
  - humanservices.arkansas.gov: HTTP 403
  - bundesverfassungsgericht.de: connection reset
- Codebook rule applied: `developer` means "Developer or vendor" (docs/codebooks/incident-map.md). A named contractor, service provider or tender winner therefore counts as support.
- A missing legal-form suffix was not counted as a failure when the entity itself is confirmed (for example "GmbH", "Corp.").

## Counts (filled values)

| check_result | lines |
|---|---|
| pass | 245 |
| fail | 6 |
| verified_via_proxy | 2 |
| **total** | **253** |

The 2 proxy lines are IM-0CD8B4 developer and IM-0CD8B4 city:
- eur-lex still returns a 202 challenge.
- The quotes are confirmed on the CJEU press release at curia.europa.eu, which is the court's own site.

By field:

| Field | Pass | Fail | Proxy |
|---|---|---|---|
| region | 86 | 0 | 0 |
| city | 46 | 1 | 1 |
| investigation_date | 85 | 1 | 0 |
| developer | 13 | 3 | 1 |
| place | 4 | 0 | 0 |
| outcome | 11 | 1 | 0 |

## Failures

| Record | Field | Value | Reason |
|---|---|---|---|
| IM-567D74 | developer | Österreichische Post AG | The VwGH release says only "die Unternehmerin". The company name is not on the cited source. |
| IM-F732D2 | developer | NEC | The judgment names only "the NEC-3 algorithm". The company is inferred from the algorithm name. |
| IM-76A672 | developer | Dataprev | The source says only that Dataprev was ordered to adapt the systems. It does not say Dataprev built or supplied them. |
| IM-16A03C | outcome | Case pending (Kampala, filed April 2022, AG denial, March 2023 amicus) | The amicus part comes from an uncited "source 6" and cannot be checked. The rest is supported. |
| IM-2C5FCF | city | Pittsburgh | The source says "Pittsburgh-area" (Allegheny County) agency. The city is not stated. |
| IM-AB1BAE | investigation_date | 2020-02 | "January and February 2020" is the date of the press reports. The report does not give the date the investigation opened. |

Suggested fix: change each to the missing-value code (`not_stated_in_source`). Alternatively, re-source the IM-16A03C outcome with a cited URL for the amicus ruling.

## Not in scope

- The 515 missing-value lines (not_applicable, not_stated, not_found, withheld) were not judged. Their `check_result` is unchanged (513 pending, 2 verified_via_proxy).
- Each of those lines carries a `check_scope_note`:
  - 510 quotes were found on the page again.
  - 5 could not be re-found: the dfs.ny.gov pages returned 403, and the sources for IM-11B956/IM-BD870E/IM-442D2D developer were blocked to the plain fetch.
- Archive URLs were not completed. About 140 newer lines still lack one.

## Notes for the importer

- Each checked line now has `check_result`, `check_note`, `checked_on` and `checked_by`.
- Some pass notes record minor points. For example:
  - The supporting text sits in the note rather than in the quote (IM-0900EF, IM-65E0D0).
  - Extremadura is derived from "provincia de Badajoz" (IM-7F30D8).
- The quote for IM-442D2D investigation_date ends with a period that is not on the page. This is harmless.
