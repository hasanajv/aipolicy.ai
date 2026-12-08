# Enforcement tracker: final decisions (tie-break, 8 Dec 2026)

Owner decision 17: there is no human review queue. Every held or candidate record gets a final decision from independent judges. Judge A and judge B each decided all 76 records. Where they agreed, their decision is final. Where they disagreed, or where their fixes differed, the tie-breaker re-opened the source and decided. A rejected record is unpublished with a reason. No record is deleted.

## Counts

| | Records |
|---|---|
| Items | 76 |
| **Final: publish** | **49** |
| **Final: reject (unpublished, with reason)** | **27** |
| Final records with names to remove | 17 |

## Agreement between A and B

- Decisions: A and B agreed on **64 of 76 (84.2%)**: 46 publish, 18 reject.
- Disagreements: 12, all with A rejecting and B publishing. There was no case of A publishing and B rejecting.
- Fixes: on 0 of the 46 agreed publishes were the two sets of fixes identical. On 27 of them both judges fixed the same field with different values. In most of these the meaning was the same and only the wording differed. The real disagreements were these:
  - DoNotPay: A recorded a proposed order; B found the final order.
  - O.D.I.A. v. GCBA: the decision date (first-instance judgment or appeal ruling).
  - New Mexico v. Meta: the remedy.
  - Air Canada: which address to use for the official decision.
- Names to remove: A and B listed different names on 5 of the agreed publishes. The final record takes every name either judge listed.

## The 12 disagreements

| Record | Final | Why |
|---|---|---|
| EN-1B17CA5D: Victorian Legal Services Board, solicitor's practising certificate varied | publish | The tie-breaker re-opened the regulator's own statement. The respondent being a natural person does not take a record out of scope: owner decision 17 says names are removed and the rest is judged. |
| EN-8C30D4A3: 2024 BCSC 285, costs against counsel for ChatGPT-invented cases | publish | The tie-breaker re-opened the judgment on bccourts.ca. All names are removed. The decision date is 20 Feb 2024. |
| EN-8FDE3FCE: IEJ v Minister of Social Development (SRD grant verification) | publish | The tie-breaker re-opened the High Court judgment text (case 071891/2023, 23 Jan 2025). The appeal is shown as reported by the press. |
| EN-27A36A8B, EN-2BA269E3, EN-40AD41D8, EN-50FB050A, EN-5869B2C9, EN-606F605F, EN-6F3B7A18, EN-D289A903, EN-DCA5ACF9 | reject | The official document is identified, but neither B nor the tie-breaker could open it (HTTP 403 from nycourts, AustLII, OAIC, Kenya Law, Federal Court of Australia, EHRC and SAFLII). The method publishes only actions traced to official sources "we opened and read". B's fixes and the names to remove are kept in each record so it can be re-admitted once the document is opened. |

## Rules applied

- `docs/codebooks/enforcement.md`: at least one official source, opened and read.
- `docs/prompts/OWNER-DECISIONS-2026-12-08.md`: private individuals' names are removed and the record is judged on the rest; allegations are published marked as alleged, with the subject's position.

## Files and next steps

- File: `enforcement-final.jsonl`, one line per record. Each line holds `decision`, `basis`, `reason`, the merged `fixes` (each fix records which judge it came from in `from`) and `redact_names`.
- The preview database was not read or written by this step. Applying these decisions to the database is a separate step and must take `.aipolicy.lock`.
