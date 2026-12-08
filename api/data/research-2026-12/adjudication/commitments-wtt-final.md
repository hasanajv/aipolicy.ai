# Commitments and Where to turn: final decisions (tie-break, 8 Dec 2026)

Owner decision 17 says there is no human review queue. Every held or candidate record gets a final decision from independent judges. Judge A and judge B each decided all 168 items (107 Commitments, 61 Where to turn). Where they agreed, their decision is final. Where they disagreed, or where their fixes differed, the tie-breaker decided. A rejected record is unpublished with a reason. No record is deleted.

**Limitation:** the tie-breaker could not re-open sources itself on 8 Dec 2026, because outbound fetching was not permitted in this session. The tie-breaks therefore rest on the two judges' recorded re-reads, which quote the sources. Where one judge read a page and the other got an error (Meta v2, NY DHR, consumidor.gov.br), the judge who read it and quoted it is relied on. Each such line says so in its reason.

## Counts

| | Commitments | Where to turn | Total |
|---|---|---|---|
| Items | 107 | 61 | 168 |
| **Final: publish** | **74** | **39** | **113** |
| **Final: reject (unpublished, with reason)** | **33** | **22** | **55** |
| Published with field fixes | | | 38 |
| Records with names to remove | | | 0 |

## Agreement between A and B

- **Decisions:** A and B agreed on **158 of 168 items (94.0%)**: 110 publish and 48 reject. On their own, A published 118 and B published 112.
- **Disagreements:** 10. In 8, A published and B rejected. In 2, B published and A rejected, but these 2 (cmt-2026-12-r2-029, r2-035) differ only in label: both judges say they are not new records and that their status evidence goes to the existing record.
- **Fixes:** on 75 of the 110 agreed publishes the fixes were identical (often none). On 35 they differed:
  - **Same fix, extra field (11 TII records):** both set organisation type to government. A also sets country AE from the same quote. Final: both.
  - **Same meaning, different field (12):** the 5 EDPB-proxy data protection authorities (LT, CY, PL, FI, BG), 5 equality or sector routes and the NZ and Peru records. A's note is kept, since its wording matches owner decision 11. B's note repeated it, so it is dropped.
  - **Compatible, combined (11):** the 4 Anthropic essay records, Seoul network CT-A2424DC8, Kenya, Nigeria, CHRC Canada, Illinois DHR, RBI India and the UK Financial Ombudsman. Japan PPC (languages: "Japanese") is the same correction in different words.
  - **Real difference (1):** WT-A9C5BC9E consumidor.gov.br. B quotes the page naming Senacon as the operating body, so B's name fix applies.
- **Agreed reject with differing fixes (1):** cmt-2026-12-r2-036. A's status update "partly kept" applies to CT-3992CEDF. Both judges confirm the facts behind it from Meta's own files: an update with a change log was published, reasons appear only in a general preface, and one changed sentence is missing from the log.
- **Names to remove:** neither judge listed any.

## Tie-breaks

| Record | A / B | Final | Why |
|---|---|---|---|
| CT-8102F38A Meta v1 "stop" | publish / reject | publish | A read Meta's v2 change log (B got HTTP 400). Meta's own dated document records the v1 "Stop" threshold and its replacement, so the status is withdrawn. The wording is marked as taken from the change log. |
| WT-099FC71E BfDI (DE) | publish / reject | publish | Same EDPB-list proxy basis as the five agreed DPAs. A's scope fix says most complaints go to the authorities of the German states (Länder), which answers B's concern. |
| WT-B37DE097 NY Division of Human Rights | publish / reject | publish | A got HTTP 200 and found the cost, no-lawyer and three-year-limit sentences word for word. B got 403 and does not dispute them. The channel rests on the online form. |
| WT-1EFF65CE Colorado AG (SB26-189) | publish / reject | reject | The right applies only from 1 Jan 2027. A right that does not exist yet is not claimed (rule 1). Re-check in January. |
| WT-A0D3E4C5 Belgian DPA | publish / reject | reject | Both judges found that complaint intake is suspended, with no reopening date. A closed route is not shown. Re-check when it reopens. |
| WT-B3CB8D30 CAC (CN) | publish / reject | reject | Art. 65 PIPL sends complaints to several departments. The only channel found, 12377, is not shown to take personal-information complaints. |
| WT-B433F8E5 OAIC (AU) | publish / reject | reject | Only contents-list headings were read. The channel, scope and the right itself are not stated. Re-research and quote s.36(1). |
| cmt-2026-12-r2-029 Microsoft update | reject / publish | reject as a separate record | Its status "kept" is applied to CT-6FA7F485 (b2-115), as both judges say. |
| cmt-2026-12-r2-035 Meta 12-month update | reject / publish | reject as a separate record | Its status "kept for this cycle" is applied to CT-56B14DC3 (b2-066), as both judges say. |
| cmt-2026-12-r2-037 xAI "within three months" | publish / reject | reject | The draft states no date and "we plan to" is only intent, so no status can ever be set from the source. |

## Files

- `commitments-wtt-final.jsonl`: one line per item (id, dataset, decision, basis, reason, fixes, redact_names). Status updates for existing records are carried as fixes with a `CT-…` field prefix (CT-6FA7F485, CT-56B14DC3, CT-3992CEDF). The duplicate research lines r2-001 to r2-011 are rejected and merged into the TII CT-* records.
- Next step, not done here: apply the decisions to the preview database under the importer's `.aipolicy.lock`.
