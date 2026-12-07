# Commitments, batch 2: coverage note (7 Dec 2026)

File: `batch-2.jsonl`, 147 candidate records, one single promise per record, newest instrument first. Same field names as batch 1. Not imported, not checked yet.

## What was covered

| Instrument (version read, date) | Who | Records | Status |
|---|---|---|---|
| Amazon's Frontier Model Safety Framework (updated 17 Sep 2026) | Amazon | 12 | 1 not yet due, 11 not yet assessed |
| Responsible Scaling Policy, version 3.4 (effective 8 Jul 2026) | Anthropic | 41 | 5 kept, 1 partly kept (held), 1 not yet due, 34 not yet assessed |
| Frontier Safety Framework, version 3.1 (17 Apr 2026) | Google DeepMind | 12 | not yet assessed |
| Advanced AI Scaling Framework, version 2 (7 Apr 2026) | Meta | 17 | 2 not yet due, 15 not yet assessed |
| Preparedness Framework, version 2 (15 Apr 2025), plus one promise from OpenAI's announcement page | OpenAI | 20 | not yet assessed |
| Paris statement, AI Action Summit (11 Feb 2025) | 65 names on the official list; 1 record is for the 10 founding members of the Public Interest AI initiative | 5 | not yet assessed |
| Frontier Governance Framework, version 1 (Feb 2025) | Microsoft | 12 | not yet assessed |
| Frontier AI Framework, first version (3 Feb 2025): the "Stop" measure | Meta | 1 | withdrawn (held) |
| Seoul Ministerial Statement (22 May 2024) | 27 countries and the EU | 10 | not yet assessed |
| Seoul Declaration (21 May 2024) | 10 countries and the EU | 5 | 1 kept (held), 4 not yet assessed |
| Seoul Statement of Intent on AI safety science (21 May 2024, annex) | 10 countries and the EU | 4 | 1 kept (held), 3 not yet assessed |
| Bletchley Declaration (1 Nov 2023) | 28 countries and the EU | 8 | 1 kept (held), 7 not yet assessed |

Totals: 8 kept, 1 partly kept, 1 withdrawn, 4 not yet due, 133 not yet assessed. No record is "not kept". No named private individuals. Nothing is disputed.

Sources opened on 7 Dec 2026, all official and primary: the three GOV.UK pages for Bletchley and Seoul plus the annex page; the Élysée English page for Paris; each company's own framework PDF; Anthropic's policy page and Frontier Safety Roadmap page; OpenAI's announcement page; Amazon's publication page; one NIST fact sheet (launch of the International Network of AI Safety Institutes, 20 Nov 2024) used as evidence. All texts are in English, so no translations. Every quote was matched by script against the downloaded text (two OpenAI quotes matched only when digits were ignored, because a footnote or page number sits inside the sentence in the PDF text).

## How the records were made

- **Government texts:** one record per promise for the group that issued the text, not one per country. The list of participants is in `signatories`. Only sentences with promise wording ("we resolve", "we will", "we are committed", "we intend", "we plan", "we aim", "we strive") were taken. Sentences that only recognise, welcome, encourage or affirm were left out.
- **Company frameworks:** only sentences where the company says what it will or will not do. Descriptions of thresholds, definitions and recommendations to the rest of the industry were left out.
- **Status:** "kept" only where the organisation's own page or an official text shows the act. Ongoing promises marked "kept" mean "kept as of 7 Dec 2026". Related but not conclusive evidence is listed with the status left at "not yet assessed" and a note.
- **Check-by dates (7 records):** Anthropic's next Risk Report (14 Feb 2027), Meta's yearly review and update (7 Apr 2027, two records), Amazon's yearly revisit (17 Sep 2027), OpenAI's yearly review (15 Apr 2026, already past, see below), the Seoul ministers' threshold proposals (10 Feb 2025), Bletchley "meeting again in 2024" (31 Dec 2024). Where the date is counted by us from an interval, `check_by_basis` says so. None falls in the next 60 days.

## Held for the owner (5 records, reason "uncertain")

- `RSP-2-b` Anthropic: roadmap shared internally and published in redacted form. Publication is visible; internal sharing rests on Anthropic's own statement. Marked "partly kept".
- `META-v1-stop` Meta: version 2's own change log says the critical measure changed from "Stop" to "Develop with Mitigations" and the high measure from "Do not release" to "Deploy with mitigations". Recorded as "withdrawn"; the first version could not be opened, so its wording is not quoted.
- `SD-9` Seoul and `BD-next` Bletchley: "we look forward to" the next summit. The summits took place, but the later texts carry fewer or different names (for example the Paris list does not name the United Kingdom or the United States). "Kept" means only that the meeting was held.
- `SSI-3` Seoul: the safety-institute network was launched with nine of the eleven participants named as initial members. "Kept" or "partly kept" is the owner's call.

## For the checker and the import

- **Anthropic (41 records)** carry the disclosure note and need a 100% re-check. Several quotes are sentence fragments because the PDF text layer moves the first letter of some lines; the notes give the full sentence where it matters.
- **OpenAI `PF-6-review`:** the check-by date (15 Apr 2026) has passed and the address read still serves version 2 of April 2025. This is a lead, not a finding: a review need not produce a new version, and OpenAI's other pages were not searched. Status left "not yet assessed".
- **Seoul `SMS-W3`** (threshold proposals before Paris): no primary source found either way. Left "not yet assessed".
- **Duplicates:** the platform's existing records were not looked up for these instruments (it mentions Bletchley and the frameworks in its November snapshot and verification files). Run the duplicate pre-check before import. Batch 1's Seoul "F" records (framework published by the Paris summit) are about the same documents as the framework records here but are different promises.
- **Organisation type** for the summit texts is "government" with a note: the groups include the European Union and, for Paris, the African Union Commission.
- **Topic "other"** (47 records) covers governance, review cycles, cooperation and capacity building, as in batch 1.

## What is missing and why

- **xAI:** x.ai returned HTTP 403 on its safety page and the framework PDF address is not found (both in BLOCKED.md). No records.
- **Other developers with published frameworks** (Cohere, NVIDIA, Naver, Magic, G42, Mistral AI and the other Seoul signatories): not split into single promises in this batch. Next round.
- **Earlier framework versions** (Anthropic 1.0 to 3.3, OpenAI beta of 2023, Google DeepMind 1.0 to 3.0, Meta's first version, Amazon's February 2025 version) and promises dropped or changed between versions: not compared, except the one Meta change-log line. Next round, oldest last.
- **Later OpenAI and Microsoft versions:** only the addresses known from batch 1 and the pages they link were read; a newer version elsewhere on their sites was not searched for.
- **Phase 10 additions** (Anthropic "Part 1" and "Part 2" promises, other developers' 2026 statements outside their frameworks, the US–China incident channel, the New Delhi declaration): not part of this batch's scope.
- **Evidence for most framework promises** needs each model report, system card or risk report read against the wording; this batch opened none of them (only the pages that list them).
- **Paris:** the six "main priorities" are affirmations and were not split into records; the Paris side documents (for example on sustainable AI or on AI and work) were not opened. UN documents on the Scientific Panel and the Global Dialogue were not opened (lead noted on `PARIS-4`).
- **Bletchley and Seoul:** country-by-country status (for example national risk-based policies) is not attempted here.

## Sources not reached

- x.ai: HTTP 403 (BLOCKED.md).
- ai.meta.com, first framework version: HTTP 500 again.
- A guessed GOV.UK address for the safety-institute network mission statement: HTTP 404; the NIST fact sheet was used instead.

Procurement search rules and where-to-turn authority names do not apply to this dataset; no SEARCH-RULES file was written by this helper.
