# Rules in practice: final decisions (tie-break, 8 Dec 2026)

Owner decision 17: there is no human review queue. Every held or candidate record gets a final decision from independent judges. Judge A and judge B each decided all 382 records. Where they agreed, their decision is final. Where they disagreed, or where their fixes differed, the tie-breaker re-opened the source and decided. A rejected record is unpublished with a reason. No record is deleted.

## Counts

| | Records |
|---|---|
| Items | 382 |
| **Final: publish** | **308** (50 with field fixes) |
| **Final: reject (unpublished, with reason)** | **74** |
| Final records with names to remove | 0 |

| Group | Publish | Reject |
|---|---|---|
| Delivery rows (sd_delivery) | 279 | 0 |
| Duties and status changes (SB 53 x2, sd:8:v123, sd:22:v124) | 4 | 0 |
| Research lines (RIP-*) | 20 | 22 |
| Governance observations | 4 | 52 |
| Harmonised standard (ST-7D03DCCC) | 1 | 0 |

## Agreement between A and B

- Decisions: A and B agreed on **373 of 382 (97.6%)**: 305 publish, 68 reject. Disagreements: 9 (4 where A published and B rejected, 5 where A rejected and B published).
- Fixes: of the 305 agreed publishes, the fixes were identical on **258 (84.6%)** and differed on 47. Full agreement (same decision and same fixes): **326 of 382 (85.3%)**.
- Most fix differences were one judge adding a fix the other did not make, with no conflict: 30 EU AI Act rows (B: cite the text as amended by Regulation (EU) 2026/1744, because the quoted dates and wording are the consolidated text of 27.07.2026, not the original OJ text), and A's codebook fixes (evidence_kind, law_id) on 8 research lines. These were merged.
- Real conflicts on fixes: sd_delivery:388 (Korea Enforcement Decree: A done, B kept not_assessed), RIP-R2-022 (Texas sandbox: A partly, B not_assessed), gov_observations:4 (which official German source to cite), and the part_note wording on sd:22:v124.
- Names to remove: neither judge listed any.

## The 9 decision disagreements

| Record | A | B | Final | Why |
|---|---|---|---|---|
| RIP-2026-12-014: EO 14434 Sec. 2(a), use "Super Intelligence" for "AI" | publish | reject | reject | Re-opened the Federal Register text. This is a standing instruction with no single public act, so it fails inclusion condition 3 of the method ("ongoing duties without a single act are left out"). |
| RIP-2026-12-015: EO 14434 Sec. 3(b), legislative language to the President in 60 days | publish | reject | reject | Re-opened. An internal submission to the President that the order does not require to be made public: it fails condition 3, and its delivery could never be shown or refuted. |
| RIP-2026-12-018: CA EO N-9-26 para. 3, recommendations to the Governor by 16 Nov 2026 | publish | reject | reject | Re-opened the signed PDF. An internal submission with no publication requirement: it fails condition 3. Kept as a lead. |
| RIP-R2-012: EO 14409 Sec. 3, classified benchmarking and voluntary framework | publish | reject | reject | Re-opened. (a) is classified by the order's own terms; (b) is a design with developers and need not be published. Can be coded later if the framework is published. |
| RIP-2026-12-020: Japan, second AI Basic Plan (14 Jul 2026) | reject | publish | reject | Duplicate row. Re-read Art. 18 of the AI Promotion Act: one duty to set the plan, and (5) covers changes to it. The duty is published as RIP-2026-12-021 (first plan, 23 Dec 2025). The July 2026 plan goes into that row's part_note. |
| RIP-R2-019: Korea, decree approved by the State Council (MSIT release) | reject | publish | reject | Not a separate record. Its fact is carried on sd_delivery:388, which is now done (21 Jan 2026, Presidential Decree No. 36053). The evidence is the saved official law.go.kr text, which is stronger than the press release. |
| gov_observations:79: GOV-LEG-03 FR = yes | reject | publish | publish | Re-opened the government page on entreprises.gouv.fr: "le Gouvernement a lancé en 2018 une stratégie nationale pour l'intelligence artificielle (SNIA)". It replaces the CMS source. |
| gov_observations:84: GOV-LEG-03 IT = yes | reject | publish | publish, with a note | Re-opened AgID (22 Jul 2024). The Government's agency published the Strategia Italiana per l'IA 2024-2026. The coding note gives A's point: the strategy was drafted by an expert committee, and no separate adoption act was found. |
| gov_observations:98: GOV-LEG-03 SA = yes | reject | publish | publish | Re-opened SDAIA's page: the strategy's royal approval "was issued on July 17, 2020". It replaces the CMS source. |

## Other tie-breaks on fixes

- sd_delivery:388 (Korea): status done, delivered on 21 Jan 2026. The evidence is the saved official decree text (sha256 44434bd1..., addenda "<대통령령 제36053호, 2026. 1. 21.> ... 2026년 1월 22일부터 시행"). The MSIT page opens and corroborates it, but law.go.kr reset the connection on 8 Dec. B's unit label fix is also taken.
- RIP-R2-022 (Texas SB 1964 sandbox): the duty is published with status not_assessed and no evidence fields. B and the tie-breaker both got HTTP 403 from dir.texas.gov, and even as quoted the page only announces the programme. A's law_id fix is taken.
- gov_observations:4 (DE KI-MIG): A's source, gesetze-im-internet.de, is used. It opened on 8 Dec and gives in force 29.7.2026. recht.bund.de returned 403.
- RIP-2026-12-021 (Japan): the fixes are merged (law_id, law quote, articles, addressee as the Act states it). The part_note records the July 2026 plan.

## Rules applied

- `docs/STATE-DUTIES-METHOD.md` section 3: an obligation, on a government body, for a single act that can be seen in public, and not a duty on parliament to legislate.
- Evidence kinds as listed in `api/src/modules/datasets/state-duties/codebook.ts`. A not_assessed row makes no claim and carries no evidence fields.
- `docs/prompts/OWNER-DECISIONS-2026-12-08.md`: names of private individuals are removed (none found). A rejected record is unpublished with a reason and never deleted.

## Files and next steps

- File: `rules-in-practice-final.jsonl`, one line per record, with `decision`, `basis`, `reason` (the tie-breaker's reason followed by A's and B's), the merged `fixes` (each tagged with `from`) and `redact_names`.
- This step did not read or write the preview database. Applying these decisions there is a separate step and must take `.aipolicy.lock`.
