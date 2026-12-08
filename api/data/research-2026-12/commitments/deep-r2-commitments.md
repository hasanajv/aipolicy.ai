# Commitments Tracker, deep research round 2: coverage note (8 Dec 2026)

Files: `deep-r2-commitments.jsonl` (73 candidate records, one single promise per record, same shape as batches 1 and 2, plus `country`, `block`, `names_private_individual`), `deep-r2-commitments-leads.jsonl` (16 leads). Not imported, not checked yet.

Focus of the round: the missing promise pairs of the 2023/2024 voluntary commitments, each from the organisation's own publication.

## Blocks done (newest first, exceptions first)

| Block | What | Records |
|---|---|---|
| A, exceptions first | The 8 missing Seoul pairs (Technology Innovation Institute, items I to VIII) plus its F, U and B lines, now with the kind of organisation from the institute's own page | 11 |
| A | xAI Frontier Artificial Intelligence Framework, effective 30 June 2026 (in force) | 10 |
| A | xAI draft framework: "updated version ... within three months" (held) | 1 |
| A | Microsoft Frontier Governance Framework, February 2026 update: changed and new promises | 7 |
| A | Meta Superintelligence Scaling Framework, Version 2.1 (2 October 2026): changed and new promises | 5 |
| A | Status updates for batch-2 lines (Microsoft `b2-115`, Meta `b2-066`, Meta `b2-082`) | 3 |
| B, rest of 2026 | NAVER AI Safety Framework 2.0 (7 July 2026) | 4 |
| C, 2025 | NVIDIA Frontier AI Risk Assessment ("Applicable from August 2025") | 2 |
| D, 2024 | Magic AGI Readiness Policy 1.0 (2 July 2024; the page now says it is outdated) | 7 |
| E, 2023 | Microsoft's own 14 commitments of 21 July 2023, plus the joint end-of-2023 update promise | 15 |
| E, 2023 | Inflection AI, "Our policy on frontier safety" (30 October 2023), its own progress note on the White House commitments | 7 |

Totals: 73 records. Status: 70 not yet assessed, 2 kept, 1 partly kept (held). No "not kept", no "withdrawn". Held: 2 (reason "uncertain"). Nothing disputed. No named private individuals (officers appear by role only). No money, no legal outcome.

## The 8 missing pairs

Batches 1 and 2 covered 272 of the 280 threshold pairs. The 8 missing were Technology Innovation Institute × Seoul items I to VIII: the lines existed (`cmt-2026-12-b1-188` and following) but were held because the kind of organisation was "not stated". The institute's own "About us" page says: "We are part of Abu Dhabi Government's Advanced Technology Research Council". The 11 new lines (`cmt-2026-12-r2-001` to `-011`) carry `organisation_type: government` with that quote, `replaces_research_id` (the batch-1 id) and, for item F, the existing platform id in `possible_duplicate_of`. Use them in place of the batch-1 lines; do not publish both. "Government" is the closest value in the approved list (company, government, international group); the note in each record says it is a government research institute, not a ministry.

## For the checker and the import

- **Duplicates to merge, not add (14 lines):** the 11 institute lines above, and three status updates that carry the batch-2 id in `possible_duplicate_of`: Microsoft `MS-update-a` (kept: February 2026 update published), Meta `META-4.x-update` (kept: Version 2.1 dated 2 October 2026, within twelve months of Version 2), Meta `META-update-pub` (partly kept, held).
- **"Kept" (2)** means only that a later dated version was published by the company; it is not a judgement of the content. Both promises recur.
- **Held (2):** Meta `META-update-pub` (the change log lists changes; reasons are only in the preface) and xAI `XAI-draft-3months` (the draft states no date; only the file name reads 2025.02.20; the next version says "Last updated: August 20, 2025". No status is set; "not kept" would be the owner's decision and xAI's position was not found).
- **Changed wording between versions** is recorded as a new line with the old research id in the notes (Microsoft: six-monthly deeper assessments and six-monthly discussion became "material changes" and "at least every twelve months"; updates public "within 30 days of adoption"; Meta: the high-threshold deployment sentence). The old lines were not marked "withdrawn"; the Meta change is not in Meta's own change log.
- **Microsoft 2023 PDF:** the text layer drops letter pairs ("ft", "ti", "tt"); quotes give the words as printed. They were matched by script with those pairs treated as wildcards. One record (`MS23-2-update`) names Anthropic among the four companies; it carries the disclosure line.
- **Seoul quotes:** matched after removing the page's footnote marker (item II) and one spacing artefact ("AI -generated").
- **NAVER:** two quotes are the first part of a longer sentence (the PDF breaks words at line ends). The promises are general principles without measures or dates.
- **xAI records** come from the latest version only; `country` is US for xAI, Microsoft, Meta, Magic, NVIDIA and Inflection, KR for Naver, AE for the institute (our reading of where each is based; not quoted from the documents).
- Every quote in the file was matched by script against the text downloaded on 8 Dec 2026 (0 unmatched).

## Sources read (all on 8 Dec 2026, all official or the organisation's own)

GOV.UK Seoul commitments page; tii.ae "About us"; xAI framework files of February 2025 (draft), 20 August 2025, 30 December 2025 (date line only) and 30 June 2026; Microsoft Frontier Governance Framework, Version 1 and February 2026; Microsoft blog post of 21 July 2023 and the linked commitments PDF; Microsoft's Responsible AI Transparency Report page; Meta Superintelligence Scaling Framework 2.1; NAVER ASF 2.0 (and the Clova blog page, not used); NVIDIA Frontier AI Risk Assessment; Magic AGI Readiness Policy; Inflection AI frontier-safety page; Cohere framework V1.0 and OpenAI Frontier Governance Framework (read, not recorded: no date in the documents, see leads); Anthropic Transparency Hub voluntary-commitments page (read in part, not coded). METR's list of published policies was used only to find addresses, never as a source.

## Complete back to

- Threshold pairs (US 2023 and Seoul 2024, 8 items × signatories): **all 280 now have a line** (272 from batches 1 and 2, 8 here), subject to the check.
- Company frameworks, latest version in force: read for xAI, Microsoft, Meta, NAVER, NVIDIA, Magic in this round, and for Amazon, Anthropic, Google DeepMind, OpenAI (Preparedness Framework v2) in batch 2. **Not complete for any earlier version.**
- Companies' own publications on the 2023 commitments: Microsoft and Inflection only. **Complete back to: not yet; 2 of 16 companies.**

## Next round

1. Own publications of the other 14 US signatories on the 2023 commitments (OpenAI, Google and Amazon pages are already downloaded; the eight September 2023 companies and Apple still to be found by site search).
2. Evidence, item by item, for Seoul I to VIII and US 1 and 3 to 8 from model reports, system cards and transparency pages (start with Anthropic's Transparency Hub page, which maps its practices to the Seoul commitments; 100% re-check).
3. Earlier framework versions and what changed between them (xAI 2025 versions, Microsoft v1 against 2026 in full, NAVER 1.0, Meta's first version, OpenAI beta, Anthropic 1.0 to 3.3, Google DeepMind 1.0 to 3.0).
4. Frameworks not found or not reachable: G42 (blocked), IBM, Samsung Electronics, Mistral AI, Zhipu.ai, Minimax, 01.ai, Technology Innovation Institute, Inflection (Seoul promise F).
5. OpenAI Frontier Governance Framework and Cohere framework once a dated page by the company is found.
6. Microsoft transparency reports for 2024 and 2025 (for `MS23-13`); the detail section of Microsoft's 2023 document.

## Sources not reached

- www.g42.ai: HTTP 403 again on the framework PDF (BLOCKED.md, 8 Dec).
- web.archive.org: connection reset on the archived copy of Meta's first framework (BLOCKED.md, 8 Dec).
- Guessed addresses for the September 2023 companies' own announcements (Adobe, IBM, Nvidia, Salesforce, Scale AI, Stability, Cohere) and Meta's July 2023 post returned HTTP 404; Palantir's blog returned 403 (BLOCKED.md). These were guesses, not confirmed addresses; no record rests on them.

Procurement search rules and where-to-turn authority names do not apply to this dataset; no SEARCH-RULES file was written by this helper.
