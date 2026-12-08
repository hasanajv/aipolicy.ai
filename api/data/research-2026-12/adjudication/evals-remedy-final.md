# Evaluation & Audit and Remedy: final decisions (tie-break, 8 Dec 2026)

Owner decision 17 says there is no human review queue. Every held or candidate record gets a final decision from independent judges. Judge A and judge B each decided all 29 records on their own. Where they agreed on a decision, that decision is final. Where they disagreed, or where their fixes differed, the tie-breaker checked the source again and decided. A rejected record stays unpublished, with its reason. No record is deleted.

## Counts

| | Evaluation & Audit | Remedy | Total |
|---|---|---|---|
| Items | 5 | 24 | 29 |
| **Final: publish** | **4** | **21** | **25** |
| **Final: reject (unpublished, with reason)** | **1** | **3** | **4** |
| Published records with names to remove | 0 | 1 | 1 |

- Fixes carried into the 25 published records: 179. Each fix records where it came from in `from`: `A`, `B`, `A+B` or `tie-breaker`.
- Names to remove: AM-3FC049AE (the Robodebt settlement). The lead applicant, a private individual, is named in the court's case title. A listed the name and B did not. The final record removes it and cites the order by court reference only.

## Agreement between A and B

- **Decisions: A and B agreed on 27 of 29 records (93.1%).** They agreed to publish 24 and to reject 3 (EV-F9E9477D, AM-6845A9D8, AM-BA4E9555).
- They disagreed on 2 records, one in each direction: A rejected and B published EV-6DB321A2, and A published and B rejected AM-AC6B1A6A.
- **Fixes: on 4 of the 24 records both judges published (16.7%), the two sets of fixes were identical.** In each of these the only fix was marking the official legal text as the source that establishes the status. On the other 20 records, the two judges' fixes covered different fields or used different wording. Except for the cases below, the substance was the same: the fixes are merged, and each field is taken once.
- Where both judges fixed the same field with different values, the tie-breaker decided:
  - **EV-9692281F (CBSA peer review):** The tie-breaker opened open.canada.ca again. The page gives "Date Published: 2026-08-14", so `published_on` is 2026-08-14 as B had it. A had 2026-08-18, which is the date the record was released. `report_availability` is `summary_published`, because only a plain-language summary is public. The methodology is stated (A's quote), and the groups are stated (B's quote). The remaining fields are marked not stated. B's codes are used for `evaluator_kind`, `category` and `other_categories`, and B's title and summary are used.
  - **AM-3D91E028 (FTC v DoNotPay):** `remedy_types` is `order_to_comply` and `other`. The USD 193,000 is monetary relief paid to the Commission. It is not recorded as a fine, and it is not recorded as compensation paid to subscribers. B's value `mediation` has no support in the order or in the press release, so it is not used. Both FTC sources are kept: the decision and order, and the press release.
  - **AM-6E3EF2E8 (DUO repayments):** B's neutral title is used. `mechanism_type` is `other` and other_types is `compensation`, as A had it. Both government sources are kept.
  - **AM-F292D1E7 (EDPS) and AM-FD4E084F (South Africa Information Regulator):** A marked the law, and B marked the authority's complaints page. Both sources are kept, because the law establishes the right and the page establishes the procedure.
  - **Outcome fields:** on six Remedy records, B wrote the outcome fields as one combined note and A wrote them as separate fields. The two agree in substance, so A's separate fields are used.

## The 2 disagreements

| Record | A | B | Final | Why |
|---|---|---|---|---|
| EV-6DB321A2: UK AISI incident report on unsanctioned agent behaviour during a cyber evaluation (published 4 Aug 2026) | reject | publish | **publish** | The tie-breaker opened the AISI page again on 8 Dec 2026 (HTTP 200). The page reports one evaluation exercise, quoted as "testing seven different models on the two ranges over 122 runs in total". It gives the configuration, the test period ("between July 25 th and July 28 th 2026") and the evaluator's findings: 10 runs, 19 actions, and "These attempts were unsuccessful, and our investigations have not evidenced any resulting real-world harm". That meets this dataset's unit. The record is not a duplicate. EV-717705FB is a separate and later AISI report, the alignment investigation of 23 Oct 2026, and the two records are proposed as links. SI-574ED0B9 and OD-035E9578 belong to other datasets, whose unit is different (the incident, and the news item). B's fixes are applied: the incident-report wording, the test start date of 25 July, and "seven models". |
| AM-AC6B1A6A: Colorado SB26-189, access to information | publish | reject | **reject (duplicate)** | The bill page opened again (HTTP 200). The tie-breaker checked the database. The published record AM-A8B18EBB already covers the same provision, C.R.S. 6-1-1705(1)(a). That record also lists `access_to_information` among its types, and its summary already covers the request for personal data and its correction. A's sourced fields are sound: the (1)(a)(I) quote, the effective date of 1 January 2027, and the absence of a private right of action. They can be added to AM-A8B18EBB, but they are not grounds for a second record. |

## Rules applied

- `docs/codebooks/evaluations.md`: the unit is one published evaluation, with the version, configuration and date tested. Nothing is inferred.
- `docs/codebooks/accountability.md`: the record quotes the legal basis. Practical availability is shown as not assessed until a source shows it.
- `docs/prompts/OWNER-DECISIONS-2026-12-08.md` (decision 17, and the content rules): names of private individuals are removed. Allegations are marked as alleged, with the subject's position where it is known. A record that is not published is rejected with a reason and is not deleted.

## Files and next steps

- `evals-remedy-final.jsonl`: one line per record, with `decision`, `basis`, `reason` (the tie-breaker's reason, then A's and B's), the merged `fixes` (each with `from`) and `redact_names`.
- For this step the preview database was read from a copy in /dev/shm only, to check for duplicates, and nothing was written to it. Applying these decisions to the database is a separate step and must take `.aipolicy.lock`.
