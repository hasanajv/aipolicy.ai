# Commitments, batch 1: coverage note (7 Dec 2026)

File: `batch-1.jsonl`, 348 candidate records, one single promise per record. Not imported, not checked yet.

## What was covered

| Instrument | Signatories | Promises each | Records |
|---|---|---|---|
| Frontier AI Safety Commitments, AI Seoul Summit (21 May 2024; list updated 7 Feb 2025) | 20 (16 + 4 added: Magic, Minimax, 01.ai, NVIDIA) | 11: the framework by the France summit (F), public updates on changes (U), the best-practice affirmation (B), and I to VIII | 220 |
| US Voluntary AI Commitments (21 Jul 2023; 12 Sep 2023; Apple 26 Jul 2024) | 16 (7 + 8 + 1) | 8 numbered commitments | 128 |

Order: Seoul first (newer), later signatories before earlier ones; then the US commitments, Apple (2024) first.

Sources opened (all on 7 Dec 2026): the GOV.UK commitments page and its publication page with the change history; both White House commitment texts (July and September 2023 PDFs) and the three fact sheets on bidenwhitehouse.archives.gov; the Élysée Paris summit statement (for the summit dates); the Frontier Model Forum membership page; and the developers' own framework pages or PDFs for OpenAI, Anthropic, Google DeepMind, Amazon, Meta (announcement only), Microsoft, Cohere, Naver, Magic and NVIDIA. Every quote in the file was matched by script against the downloaded text.

## Status

- **Kept, 13 records.**
  - Seoul framework promise (due 10 Feb 2025), 7: OpenAI, Anthropic, Google, Amazon, Magic, Naver, Meta. "Kept" means a dated framework by the organisation was public on or before the due date; it says nothing about the content.
  - US commitment 2 (join a forum), 6: Amazon, Anthropic, Google, Meta, Microsoft, OpenAI, named as members on the Frontier Model Forum's own page on the read date.
- **Not yet assessed, 335 records.** No record is "not kept", "partly kept" or "withdrawn".
- **Held for the owner (uncertain), 4 records:** the Seoul framework promise for Meta (the framework file itself could not be opened; the status rests on Meta's dated announcement), Microsoft ("February 2025", no day), Cohere (no day) and NVIDIA (only "Applicable from August 2025").
- No named private individuals. Nothing is disputed.

## For the checker and the import

- **Duplicates.** The platform already holds 20 Seoul framework records (SC-…) and 15 US records. Each Seoul "F" record names the existing id in `possible_duplicate_of`; merge, do not add twice. The existing US ids were not looked up.
- **Anthropic records (19)** carry the disclosure note and need a 100% re-check.
- **Apple:** the 2024 fact sheet does not say which text Apple signed. The quoted heading and sentence are identical in both texts; the scope clause is "not stated".
- **Wave-2 dates (Seoul):** 7 Feb 2025 is the date the list was updated, not necessarily the date each organisation agreed.
- **Technology Innovation Institute:** organisation type "not stated".
- **Amazon:** the page says the report was updated on 17 Sep 2026; the 2025 text was not compared.
- **Topic "other"** was used for weight security, vulnerability reporting, societal-risk research, societal challenges, governance and investment, because the approved topic list has no closer value.

## What is missing and why

- **Per-promise status for Seoul I to VIII, U and B (200 records)** and for US commitments 1 and 3 to 8 (112 records): this needs each framework and each model report coded against the wording. Left as "not yet assessed" for the next round (the "published safety frameworks" part of the first-batch scope).
- **US commitment 6** (a report per significant model release) is event-driven and must be assessed release by release.
- **Sub-promises** inside the US commitments (e.g. detection tools in no. 5, disclosing red-teaming procedures in no. 1) are listed in the notes, not split into their own records.
- **Seoul framework promise, no framework opened:** G42, xAI, IBM, Inflection AI, Mistral AI, Samsung Electronics, Technology Innovation Institute, Zhipu.ai, Minimax, 01.ai. "Not yet assessed" is not a finding that none was published.
- **Later framework versions** (e.g. after February 2025) and whether organisations gave "public updates" on changes were not researched.
- **US commitment 2 for the 10 non-members of the Frontier Model Forum:** other forums or mechanisms were not checked.

## Leads not confirmed, sources not reached

- G42 framework PDF on www.g42.ai: HTTP 403 (in BLOCKED.md).
- Meta's framework file on ai.meta.com: HTTP 500.
- xAI draft framework address on x.ai: redirected to another host, HTTP 404.
- Microsoft and NVIDIA: PDF file metadata shows creation dates of 11 and 12 Feb 2025. Metadata is not a statement by the company, so it was not used.
- Guessed addresses for a Microsoft blog post, a Mistral AI page and an IBM page returned 404 or a general page; no record rests on them.

Procurement search rules and where-to-turn authority names do not apply to this dataset; no SEARCH-RULES file was written by this helper.
