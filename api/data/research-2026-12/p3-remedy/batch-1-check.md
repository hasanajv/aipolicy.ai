# AI Remedy Database, batch 1: independent check (7 Dec 2026)

Checker: independent check (Fable). File checked: `batch-1.jsonl`, 8 records. Nothing dropped; each record now carries a `check` object.

## Gate result: PASSED

- Checked sample: 8 of 8 records (100%). All 8 state money or a legal outcome, so none was left to the 20% sample ("not_sampled": 0).
- Failed: 0 (0%). The limit is 10%.
- Note for the decision: one record (Robodebt) had a wrong statement about money in its summary, taken faithfully from the page the researcher read. It was corrected from the court's order and the record is held as uncertain, not counted as failed. Counted as a failure it would be 1 of 8 (12.5%), above the limit.

## Counts

| Result | Records |
|---|---|
| Passed | 7 (3 of them with corrections) |
| Uncertain (held for the owner, not to be published) | 1 |
| Failed | 0 |
| Not sampled | 0 |
| Held in total | 1 |

Held record:
- `au-robodebt-appeal-settlement-2026`: the Federal Court's own site answered HTTP 403 again. The order of 23 June 2026 and the judgment [2026] FCA 1029 could be read only as copies on the site of Gordon Legal, the law firm that is the scheme administrator and acted for the applicants. Its page says the compensation is "minus a 15% funding commission"; the court's order allows the funder AUD 35 million (15% was what the funder asked for). `held_reason` set. To release: open the judgment on the court's own site and point the record to it.

Other held categories: none found. No record names a private individual (ministers, a judge, the Information Commissioner, agency lawyers and case officers appear in the sources in a public role and are not recorded; the Robodebt lead applicant's name is in the case title and is kept out of the record). No "not kept" status. Nothing from the Bias Registry.

## How it was checked

- All sources were opened again on 7 Dec 2026. Read in full as text: the Dutch letter to parliament (PDF), the DUO page, the Rijksoverheid news item, the IMY decision (PDF), the ICO news item, the EEOC release, the Gordon Legal page, the Federal Court order and judgment (PDF copies), and the FTC's DoNotPay Decision and Order (PDF).
- Every quote and every quoted text field was matched against the downloaded text by script; figures, dates and summaries were then read by eye against the passages.
- ftc.gov refuses direct requests. The two FTC releases were re-read through the page-reading tool, which returns short passages; they agree with the record, and for DoNotPay the order itself was read in full.
- Not reached: www.judgments.fedcourt.gov.au (HTTP 403, already in BLOCKED.md).

## Corrections made (4 records)

1. `au-robodebt-appeal-settlement-2026`: summary changed from "less a 15% litigation funder commission" to the AUD 35 million the court allowed; the supporting quote for the amount ("more than $2.4 billion", which is the total of all the class actions) replaced by the order's wording on the AUD 475 million; the order and the judgment added as sources.
2. `us-ftc-donotpay-final-order-2025`: `practical_text` was not the release's wording and was replaced by the passage as published; the order shows the USD 193,000 is paid to the Commission and may be used for consumer redress (summary and `outcome_kind` now say so; the order added as a source with its quote).
3. `nl-duo-uitwonendenbeurs-compensation-2026`: `practical_status` lowered from "observed_in_use" to "documented_procedure": the sources only announce a planned start, no offer or payment is shown.
4. `us-ftc-rite-aid-facial-recognition-order-2023`: `practical_status` lowered the same way: the release shows a proposed order only.

## Points for the import and the next round (not failures)

- Record shape: as the researcher wrote, these are outcomes written into a table built for routes to a remedy. The amounts, people covered and outcome status live in extra keys and would be lost in a plain import. This still needs a decision.
- `mechanism_type` was assigned by rule in every record and fits poorly in places (the Dutch reversal is coded "administrative_appeal" although the government reversed the decisions itself).
- Rite Aid: the FTC case page (E.D. Pa., No. 2:23-cv-5023) lists a stipulated order dated 8 March 2024. It was not opened, so the record still says court approval is not confirmed. Open it next round.
- DoNotPay: the order copy is stamped "ISSUED: January 14, 2025"; the release gives the vote as 16 January 2025. The remedy code "fine_or_sanction" is the closest available; the order calls the payment monetary relief.
- The Dutch reversal title reads as finished ("reversed and repaid") while repayments run until 2028; the summary is clear about it.
- Sweden: "about July-August 2025" is our reading of "a little over a month before the reply", not a date in the decision.
- Charts: the batch is not complete for any time block (see batch-1.md), so it must not be used for an "over time" chart.
