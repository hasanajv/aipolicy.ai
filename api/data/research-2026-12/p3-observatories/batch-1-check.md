# Observatories (briefs 8-11), batch 1: independent check, 7 Dec 2026

**Gate: PASSED.** 0 of 38 checked records failed (0%; the limit is 10%). The batch is not held as a whole.

Checked by: independent check (Fable), not the researcher. File checked: `batch-1.jsonl` (38 records in, 38 records out; none dropped). Every record now carries a `check` object.

## What was re-opened
- **100% group** (money, legal effect, named companies in an incident): 007, 008, 009, 011, 012, 024, 028. No record names a private individual. No record has a "not kept" status.
- **The rest:** the rule asks for every 5th record (20%). All 38 sources answered, so all 38 were re-opened instead; no record is "not_sampled".
- How: each source page was fetched again and every quote was searched for in the page text. Dates were read from the page's own date line or metadata. US Federal Register items were confirmed in the Federal Register's own API record and the official gazette copy at govinfo.gov (the federalregister.gov pages answer automated requests with a challenge page). GOV.UK dates and departments were confirmed in the GOV.UK content record.

## Counts
| Result | Records |
|---|---|
| Passed, no change | 29 |
| Passed, with a correction or a completed field | 7 (004, 005, 009, 015, 018, 019, 036; see below) |
| Passed on the facts but still held for the owner | 1 (028) |
| Uncertain: held, never published | 1 (024) |
| Failed | 0 |
| Not sampled | 0 |

(004, 005, 015, 036 had a field corrected or completed; 009, 018, 019 only gained a reference number.)

**Publishable under decision P: 36. Held for the owner: 2 (024, 028).**

## Corrections made (each is noted in the record's `check.notes`)
- **004 Mistral Large 4, weights:** `licence_stated` said "not stated in the passage read". The page states it: "Mistral Ecosystem Open-Weight license, a modified MIT license". Corrected, quote added. The parameter figure (1 trillion, 52 billion active) is from the 6 Oct preview page; that page was opened, confirmed and added as a second source.
- **005 Gemini 3.8 Flash Cyber:** `weights_access` said "restricted access". The page says nothing about weights; only use of the model is limited to "trusted defenders". Now "not stated" with that explanation. This is the one field in the batch that said more than its source (1 of 38 = 2.6% on the strictest count).
- **015 EU AI Office workshop:** `application_deadline` was "not captured". The page says "until 9 December 2026" (two days away). Completed; `upcoming_date` updated. The workshop day itself is not stated on the page.
- **036 Pew, employment and AI exposure:** period, data source and exposure measure completed from the page (Current Population Survey 2017-19 against January 2023-June 2026; O*NET 30.3; score 0 to 3.5 over 480 occupations), and Pew's own caveat added ("not necessarily direct"). The researcher's hold rested only on these missing fields, so **the hold was lifted**. Owner: say so if this record should stay held.
- **009, 018, 019:** added the regulation number (1505-AC94) and the gazette citations (91 FR 77464, 91 FR 74206) from the Federal Register record.

## Held
- **024 (uncertain):** the OpenAI page only refers to the "Hugging Face incident". Its date, what happened and Hugging Face's own account are not on this page. Stays held until the original incident disclosure is read (it is in `leads.jsonl`).
- **028 (facts confirmed, hold kept):** AISI's official report of a real-world incident attributed to models of two named companies. The page gives no statement of the companies' positions. Hold kept as the researcher set it.
- No held category was missed: no private individuals, no "not kept" status, no procurement leads, nothing from the Bias Registry. 020, 022 and 029 also name companies' models, but they are test results with their scope limits quoted, not incidents, so they are not held.

## Decisions on the researcher's questions
- 006: date 1 Dec 2026 confirmed from the page's own metadata.
- 009: an outbound-investment rule, not an export control. Its `kind` already says so; it may stay in the tracker and should also show in the Policy Pipeline.
- 017: the data-centres page is not about AI in its own words, but GOV.UK files it under "Artificial intelligence" and it is compute infrastructure policy. It may stay.
- 027: guidance; it fits here. Whether it also belongs in Rules in Practice is left to the import step (not changed).

## Things for the next steps to know
- Possible duplicates remain as the researcher marked them (004, 005, 026); the clean and dedup steps decide. 020, 022, 029 may overlap the Evaluation & Audit database; 024, 028 the Incident Map.
- 012: "€35 million / 7%" is the maximum penalty in the law, not a fine imposed. Show it that way.
- 009: its comment period closes today (7 Dec 2026); the status will read "closed" from tomorrow.
- Pew (031-036) is the publisher of its own surveys: primary for them, not an official statistics office (the records say this).
- Licence for AISI pages is still "not confirmed on the page" (020-022, 028-030).
- A copy of the file as it was before this check: /tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/obs-b1-check/batch-1.before-check.jsonl (temporary).
