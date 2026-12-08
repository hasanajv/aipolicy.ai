# Incidents: final adjudication (tie-break), 8 Dec 2026

Inputs: incidents-items.jsonl (15), incidents-judge-A.jsonl (15), incidents-judge-B.jsonl (15). Output: incidents-final.jsonl (15 lines, one per id).
Rule (owner decision 17): where both judges agree, final; where decisions or fixes differ, the tie-breaker re-opened the sources and decided.

## Counts
- Publish: 13 (IM-0A115D, IM-4D976C, IM-DB69BB, IM-A9EF22, IM-2B81E7, IM-531398, IM-685F77, IM-724C3B, IM-BCF0C2, IM-88DC4F, IM-AD1B5B, IM-C1E34A, IM-FF24E7)
- Reject (unpublished with a reason, not deleted): 2 (IM-775930, IM-B8CCF1)
  - IM-775930: ruling vacated on appeal on 4 Dec 2023 after the plaintiff's death, and not in scope as it now stands (human-requested room scan, no automated decision).
  - IM-B8CCF1: duplicate of published IM-17D8D8; Canadian finding merged into it.
- Records with private names to keep out: 3 (IM-2B81E7, IM-88DC4F, IM-775930). No names are written in this file.

## Agreement between judge A and judge B
- Decision agreement: 13/15 (87%). Disagreements: IM-775930 (A publish, B reject -> reject), IM-A9EF22 (A reject, B publish -> publish, as study_or_audit_finding / reported, grade B).
- Identical fixes: 3/15 (20%) (IM-0A115D, IM-4D976C, IM-DB69BB). The other 12 were settled by the tie-breaker after re-opening the sources.
- Full agreement (decision and fixes): 3/15.

## Per record
| id | A | B | same fixes | final | basis |
|---|---|---|---|---|---|
| IM-0A115D | publish | publish | yes | **publish** | agreed |
| IM-4D976C | publish | publish | yes | **publish** | agreed |
| IM-DB69BB | publish | publish | yes | **publish** | agreed |
| IM-775930 | publish | reject | no | **reject** | tie-break (A publish, B reject) |
| IM-A9EF22 | reject | publish | no | **publish** | tie-break (A reject, B publish) |
| IM-2B81E7 | publish | publish | no | **publish** | agreed decision; fixes differed, settled by tie-breaker |
| IM-531398 | publish | publish | no | **publish** | agreed decision; fixes differed, settled by tie-breaker |
| IM-685F77 | publish | publish | no | **publish** | agreed decision; fixes differed, settled by tie-breaker |
| IM-724C3B | publish | publish | no | **publish** | agreed decision; fixes differed, settled by tie-breaker |
| IM-BCF0C2 | publish | publish | no | **publish** | agreed decision; fixes differed, settled by tie-breaker |
| IM-88DC4F | publish | publish | no | **publish** | agreed decision; fixes differed, settled by tie-breaker |
| IM-AD1B5B | publish | publish | no | **publish** | agreed decision; fixes differed, settled by tie-breaker |
| IM-B8CCF1 | reject | reject | no | **reject** | agreed decision; fixes differed, settled by tie-breaker |
| IM-C1E34A | publish | publish | no | **publish** | agreed decision; fixes differed, settled by tie-breaker |
| IM-FF24E7 | publish | publish | no | **publish** | agreed decision; fixes differed, settled by tie-breaker |
