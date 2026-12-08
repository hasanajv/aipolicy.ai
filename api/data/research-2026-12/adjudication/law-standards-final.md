# Laws and standards: final decisions (tie-break, 8 Dec 2026)

Owner decision 17: there is no human review queue. Judge A and judge B each decided all 138 held or candidate records. Where they agreed, their decision is final. Where they disagreed, or where their fixes conflicted, the tie-breaker re-opened the source or checked the database, then decided. A rejected record is unpublished with a reason. No record is deleted.

## Counts

| | Records |
|---|---|
| Items | 138 |
| **Final: publish** | **121** |
| **Final: reject (unpublished, with reason)** | **17** |
| Final records with names to remove | 1 (rejected anyway) |

## Agreement between A and B

- Decisions: A and B agreed on **125 of 138 (90.6%)**: 116 publish, 9 reject.
- Disagreements: 13. In every one, A rejected and B published. There was no case of A publishing and B rejecting.
- Fixes on the 116 agreed publishes:
  - On 23, both judges fixed the same set of fields (16 of these had no fixes at all).
  - On 38, both judges fixed at least one same field. Mostly the wording differed: B often wrote an instruction where A wrote a value.
  - There were real value conflicts on 7 fields (all `status` except one `in_force_on`). The tie-breaker settled each one; see below.
  - Elsewhere, the final record keeps A's value where both judges fixed a field (B's wording is kept as `b_value`) and keeps every fix that only one judge made. Each fix records its origin in `from`.
- Names to remove: A and B differed only on the California SB 1119 ("Adam's Law") proposal. Both reject it as a duplicate of fff93bd2. The final record takes every name either judge listed.

## The 13 disagreements

| Record | Final | Why |
|---|---|---|
| cc364c2c Armenia: labelling of AI-generated content (audiovisual media law) | publish | The listed source does not support it. ARKA (re-opened, 7 Apr 2026) confirms that parliament adopted the labelling amendments, which it reports as a first reading. Entry into force on 28 Apr 2026 is reported by IRIS Merlin, which was seen in search only, so it is not recorded as a date. |
| e186eec6 Colombia: PL 025/2026 Cámara | publish | The tie-breaker re-opened Gaceta del Congreso 1445/2026: the bill was filed on 21 Jul 2026. The source is replaced. Status: introduced. |
| d2112d81 Israel: PPA guidance on privacy-enhancing technologies in AI | publish | The tie-breaker re-opened Pearl Cohen (28 Jan 2026): the guide was released in late Dec 2025. The source is replaced; published_on is 2025-12. |
| 8b0ce58b Kuwait: draft National AI Strategy 2025-2028 | publish (draft) | The tie-breaker re-opened Nemko Digital: "Kuwait has formally launched the draft". The source is replaced. Status: in preparation, not binding. |
| 1fb910a1 Oman: National Programme for AI and Advanced Digital Technologies | publish | The tie-breaker re-opened Times of Oman (22 Sep 2024): the programme was launched and covers 2024-2026. The Council of Ministers approval date is not in the opened page, so it is not recorded. |
| 722478b5 "Laos" draft National AI Strategy 2025-2030 | reject | The tie-breaker re-opened the source: it is Cambodia's draft (Open Development Cambodia, Cambodia's Ministry of Posts and Telecommunications, Phnom Penh). The country is wrong, and the record duplicates the published Cambodian record 50cea060. |
| 2843a1c2, 77762fc9, 14addcbc, cc6af482: ISO/IEC 22989, 23894, 42001, 42005 + 42006 | reject | The tie-breaker checked the database: each standard is already published (6cf890a3, 94a081da, 71eed4d2, 732515ab, c461fdb3). Duplicates. |
| proposal:4f8c0104 BIS licence review policy, advanced computing | reject | Same rule as the published record 0cede388. Suggested follow-up: add FR 2026-00789 as the gazette reference on 0cede388. |
| proposal:64e31c1f Commission opinion on the AI-generated content Code of Practice | reject | The opinion of 8 Jul 2026 is already described in the published record 7ed37390. It is a step in that record's history, not a separate instrument. |
| proposal:a0d68da8 Poland: Act on AI Systems | reject | Already published as ec4d1f56 (Dz.U. 2026 item 1003). Duplicate. |

## Field conflicts settled (agreed publishes)

- e5666e8d Bangladesh: Personal Data Protection Ordinance. in_force_on is left empty, because the sources give no single date. Some sections take effect 18 months after gazette notification.
- db5f1b1b Türkiye: AI bill 2/2234. Status: introduced. The bill is under review in parliament.
- proposal:76f97ea5 US: AI Diffusion Rule. Status: withdrawn. A rescission was announced on 13 May 2025, but no Federal Register rescission is cited, so the record does not say "repealed".
- proposal:c61ca05b Council of Europe Framework Convention (CETS 225). Status: adopted. It is not yet in force: B found 2 of the 5 ratifications it needs.
- proposal:a63e85cc White House "National Policy Framework for AI: Legislative Recommendations". Status: published. These are recommendations, not a bill.
- proposal:4a068420 Virginia HB 2094. Status: expired. The Governor vetoed it on 24 Mar 2025.
- proposal:74a4aadc Greece: AI provisions of Law 4961/2022. Status: superseded, because Law 5321/2026 replaces them.

## Files

- `law-standards-final.jsonl`: one line per record, with `decision`, `basis`, `reason` (the tie-breaker's reason, then A's and B's), the merged `fixes` (each with `from`) and `redact_names`.
- This step did not write to the preview database. It only read a copy of it to check for duplicates. Applying these decisions is a separate step and must take `.aipolicy.lock`. Some B-origin fix values are instructions in prose (for example "replace with ..."). The apply step must turn them into field values.
