# Algorithm register: final decisions (tie-break, 8 Dec 2026)

Owner decision 17 says there is no human review queue. Every held or candidate record gets a final decision from independent judges. Judge A and judge B each decided all 90 records. Where they agreed, their decision is final. Where they disagreed, or where their fixes differed, the tie-breaker re-opened the source where it could and decided. A rejected record is unpublished with a reason. No record is deleted.

## Counts

| | Records |
|---|---|
| Items | 90 |
| **Final: publish** | **37** |
| **Final: reject (unpublished, with reason)** | **53** |
| Final records with names to remove | 0 |

## Agreement between A and B

- **Decisions:** A and B agreed on **86 of 90 records (95.6%)**: 36 publish and 50 reject. On their own, A published 37 and B published 39.
- **Disagreements:** 4. In 3 of them A rejected and B published. In 1, A published and B rejected.
- **Fixes:** on none of the 36 agreed publishes were the two sets of fixes identical.
  - **Wording only (25 DHS/FTC privacy impact assessment records):** B adds a method note saying the PIA assesses the host system, not necessarily the AI component. On some records the two document titles differ only in format or by an edition qualifier. The final record takes A's fields plus B's method note.
  - **Compatible (3):** IA-56022EB6, IA-59A32852 and IA-8DDD633E. B labels the extra sources that A also said to keep. The final record takes both sets of fixes.
  - **No fix needed (1):** AR-9E2627DDFB. B's note repeats one the record already has, so the record is published with no fixes.
  - **Real differences (7), settled by tie-break:** the statuses of three register entries and four impact-assessment records. Six are in the next section. The seventh, IA-CDE81FB6 (CBP traveller self-service PIA), is published with A's document title, because B's edition qualifier "(update (j), July 2024)" could not be re-checked (dhs.gov answers 403 here); B's supporting sources and method note are kept.
- **Names to remove:** neither judge listed any.

## Tie-breaks

| Record | Final | Why |
|---|---|---|
| AR-2AD73181D5 ABS free-text pipeline | publish, status not stated | The row contradicts itself ("Operate", "Delivery", "Not used in any production workflows"). "In development" would be an inference, so the status is not stated. The old note that says "coded in_development" is replaced. |
| AR-408ABDB1EE Seattle BA CoPilot | publish, status not stated | Re-opened the Q3 2026 report. The source status is "Never used". The report has a separate column for "Not used yet but will be soon", and BA CoPilot is not in it for Seattle City Light, so it is not coded "planned". |
| AR-5C64E5B85B DESNZ Home Energy Advice | publish, in development | Re-opened the ATRS record. The service is "not yet live", there was a private beta with 556 users, and launch communications are scheduled. The source phase "Production" is shown in a note. |
| IA-6EE44612 Haarlem visitor-parking DPIA | publish, register claims only | The council PDF serves a bot-challenge page, so nobody has read it. The PDF is not recorded as a read document. |
| IA-747D9421 France Travail SI Fraude DPIA | publish, completed (stated by source) | Read the PDF (p. 55): the information-security officer and the data protection officer each gave an opinion on "l'AIPD menée" on 29 June 2021. The DPIA covers all of SI Fraude, and the copy is published by La Quadrature du Net. The officials' names are not carried. |
| IA-CB0AEFD9 DESNZ Warm Home Discount DPIA | publish, completion not stated, referred to but not published | The source says the DPIA "exists internally". It does not say the DPIA was completed. |
| IA-2647787A SSA e-Authentication PIA | reject | The SSA page returns 403 to everyone. A's identification of the document rests on a search index. The proposed title is kept as a lead. |
| IA-4A4E23BA CBP Cargo Classification Tool | reject | Read the PDF. It is a 2014 ATS update about the TSA/CBP Common Operating Picture and says nothing about classifying cargo. |
| IA-920C98ED ICE Hurricane Score | publish | Read the PDF: the PIA of the ATD programme (PIA-062, 17 Mar 2023). It does not describe the score. This is the same case as the other host-system PIAs, so it is published with a method note saying the score is not described. |
| IA-E51FEC72 ICE AI résumé screening | reject | Read the PDF. The ICE appendix lists ESP, HITS and TOPS, and footnote 95 says "DHS will not purchase or use any features that leverage artificial intelligence as part of candidate assessments". |

## Files

- `algorithm-register-final.jsonl`: one line per record (id, decision, basis, reason, fixes, redact_names).
- Next step, not done here: apply the decisions to the preview database under the importer's `.aipolicy.lock`.
