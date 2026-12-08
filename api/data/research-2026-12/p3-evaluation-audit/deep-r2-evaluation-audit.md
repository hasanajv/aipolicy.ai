# AI Evaluation & Audit Database: deep research round 2, coverage note (8 Dec 2026)

Focus of this round: evaluators other than UK AISI, US CAISI, METR and Apollo (other safety institutes, independent
evaluators and testers, company system cards), 2026 first, then 2025.

Files: `deep-r2-evaluation-audit.jsonl` (40 records), `deep-r2-evaluation-audit-leads.jsonl` (19 leads).

## Counts
- **Records: 40.** None duplicates batch 1 (checked by report address). Held: 1. To publish under decision Q: 39, of which 5 are developer self-reports (see "For the checker").
- By source: Irregular (independent cyber evaluator) 22; AI Verify Foundation, Global AI Assurance Sandbox case studies 13; Singapore AISI / Korea AISI / International Network joint tests 3; IMDA red-teaming challenge 1; OpenAI system card 1.
- By block: 2026-Q4 7, 2026-Q3 6, 2026-Q2 4, 2026-Q1 2, "2026" (sandbox case studies, year only) 13, 2025 8.
- Independence: not stated 20; carried out with the developer 11; self-reported by the developer 5; independent as stated 3; commissioned 1.
- Money or legal outcome: 0. Named private individuals: 0 (report authors are not named). Allegations: 0.
- Non-English sources: 0 (Japan AISI pages were read in Japanese only to find the linked English reports; no Japanese text is quoted).

## Blocks done
- **2026 (all quarters) and 2025** for: Irregular model assessments (every model-specific page on its research list, Feb 2025 to Nov 2026); Singapore AISI resource list (all 14 items, Nov 2024 to Jul 2026, read through the site's public interface); AI Verify sandbox case studies listed under 2026 (all 13).
- **Read with no evaluation of a named system found:** Japan AISI output list (back to Apr 2024) and international activity list; Korea AISI English site; Canadian AI Safety Institute page.
- **Not done:** developers' system cards (1 of about 30 read: OpenAI GPT-6 Cyber); AI Verify 2025 pilot case studies (16); Irregular's studies not tied to one model (11); EU AI Office; other independent evaluators (FAR.AI, SecureBio, Gray Swan, Palisade, Transluce and others).

## Complete back to
- **Irregular model assessments: complete back to 2025-02-25** (its oldest model-specific page).
- **Singapore AISI evaluation reports: complete back to 2025-06-26**; older items (Feb 2025 blog, Jan 2025 red-teaming challenge, Nov 2024 pilot exercise) are leads.
- **AI Verify sandbox case studies: 2026 list complete; 2025 not started.**
- **Company system cards: not complete for any date** (one card only).
- Japan, Korea, Canada: lists read to their start; nothing to record. France, Australia: unreachable. EU AI Office: not read.

## How the records were made
- Every record comes from the publisher's own page or PDF, downloaded and read on 8 Dec 2026. Every quote (285 passages: field texts, field quotes, source quotes) was matched by script against the downloaded text, with 0 mismatches at write time; each stored quote is the exact substring of the source (only line breaks collapsed).
- Each record's `notes` say which parts of a long document were read. Three long PDFs were read in part (joint testing reports 2025, SG-KR report 2026); the 13 sandbox case studies were read in their summary, deployer, tester, risk, test-design and insights sections.
- Titles and summaries are our words; results are quoted, not re-computed or compared. Where a page states a comparison in its own words, it is left out of the outcome field and noted.

## For the checker (judgement calls)
1. **Developer self-reports (5 records, flag `self_report: true`).** SEARCH-RULES.md version 1 lists these as "owner decision pending, never auto-published"; the dataset spec supports them with the label "self-reported by the developer", and this round's brief asked for system cards. `held_reason` is left empty; apply whichever rule is current at import. Four of the five are Irregular pages that say the developer itself ran Irregular's benchmark (Anthropic for Claude Opus 5 and 5.5, Google DeepMind for Gemini 4 Argon, Reflection for Beam): recorded with the developer as evaluator and Irregular as publisher; "carried out with the developer" is the alternative.
2. **Irregular, "carried out with the developer" (11 records):** based on the pages' words ("We worked with OpenAI to evaluate", "As part of our collaboration with Meta", "partnered with Anthropic"). One record is "commissioned" on the words "OpenAI asked us to evaluate" (payment is not stated).
3. **Evaluator country of Irregular:** not stated on the pages read; `country` is "not stated" in those 22 records (batch 1 used ISO codes). Fill from a primary source or leave.
4. **Sandbox case studies, dates:** the PDFs carry no date; `published_on` is "not stated" and `main_date` is the year "2026" (as listed on the Foundation's page). The importer may need a rule for year-only dates; do not invent a day.
5. **Sandbox case studies, outcome:** most publish no result figures in the text read; outcome is "not stated" in 12 of 13. They are records of third-party tests with stated scope and method, not of results. One (Dynamo AI) has the tester comparing its own product; noted in the record.
6. **Held (1):** `irregular-2025-02-claude-3-7-sonnet-cyber`, no quotable results or scope (same ground as the Apollo record held in batch 1).
7. **Anonymised models:** three safety-institute records test models named only "Model A/B/..."; system name says so, developer is "not stated".
8. **Evaluator kind** for IMDA's red-teaming challenge is recorded as "AI safety or security institute" (IMDA hosts the Singapore AISI); "regulator" is the alternative.

## Next round
1. Company system cards, newest first: Anthropic (13 cards in 2026, 6 in 2025), OpenAI Deployment Safety Hub (GPT-6.2, GPT-6.2 in ChatGPT, addenda, then "View more"), Google DeepMind model cards and Frontier Safety Framework reports, Meta, xAI, Reflection. One record per card, labelled self-reported; each card is 200,000 to 450,000 characters, so plan one helper per two or three cards.
2. AI Verify sandbox: 2025 pilot case studies (16) and main report; re-read the 2026 PDFs with a layout-aware reader to recover result tables and charts.
3. Irregular's 11 studies not tied to a single model; the UK AISI page on the cyber strand of the 2025 joint test; the Nov 2024 pilot joint test (PDF on nist.gov); IMDA red-teaming challenge 2024 report.
4. Other independent evaluators (FAR.AI, SecureBio, Gray Swan, Palisade Research, Transluce, Epoch AI, PRISM Eval) and third-party assessments named inside system cards.
5. EU AI Office; Korea AISI Korean-language site; Japan AISI JAI-Trust; NIST publication, if any, on GPT-6 Cyber.

## Sources not reached (added to ../BLOCKED.md, 8 Dec 2026)
- inesia.gouv.fr and www.inesia.gouv.fr (proxy 502); www.aisi.gov.au (proxy 502); www.industry.gov.au (connection failed again).
- Not blocks: deepmind.google model-cards page (text not parseable with a plain request); the sandbox one-page compendium PDF (images only); guessed addresses on sgaisi.sg, aisi.re.kr, aiverifyfoundation.sg, indiaai.gov.in (404).
