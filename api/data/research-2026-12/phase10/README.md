# Phase 10 research: coverage note (7 December 2026)

Research content only, for the helper that builds the pages. Nothing here was imported; no code or database was touched.
Every quote in the five files was checked by script against the saved copy of its source page (ignoring spaces). All sources retrieved 2026-12-07.

## Files
- `a0-corrections.jsonl` (9): facts that changed or were confirmed, with the place in the repository that holds them.
- `bills.jsonl` (11): one record per bill, `steps` newest first as the official record lists them. EU: the Digital Omnibus on AI (procedure 2025/0359(COD)). US: H.R. 8800 and S. 4784 (FY2027 defence bill), H.R. 8170 (MATCH), H.R. 3447 and S. 1705 (Chip Security), H.R. 6875 (AI OVERWATCH), S. 2938, S. 2937 (AI LEAD), H.R. 5388 (preemption), and the 2025 moratorium struck from H.R. 1.
- `compare.jsonl` (10 rows x 11 fixed questions): cells are Yes / Partly / No / Not addressed with quote, or "not researched". "not researched" is not a finding and must not be shown as "Not addressed".
- `debates.jsonl` (6): question, what happened, positions on record, what is next, sides with no statement found, unconfirmed leads. All six have `complete: false`.
- `key-texts.jsonl` (7 cards): each sentence with its quote.

## Main findings
- The Digital Omnibus on AI is confirmed: Regulation (EU) 2026/1744 of 8 July 2026, OJ 24.7.2026. Annex III high-risk duties from 2 December 2027, Annex I from 2 August 2028. The repository files already carry these dates (snapshot-2026-11, state-duties release 1, matrix text version). No old date was found in files; database records were not inspected.
- Also in the regulation, not in the leads: sandbox date moved to 2 August 2027; Article 50(2) extra time to 2 December 2026 for systems already on the market; two new prohibited practices from 2 December 2026.
- Product Liability Directive: applies to products placed on the market after 9 December 2026. No platform record holds it.
- Senate 99-1 vote: 1 July 2025, roll call 363. Justice Department: "moved to intervene" (24 April 2026), not "joined".
- Chip bills: all three are in House committee (ordered reported). The official record does not show them attached to the defence bill; S. 4784 has not passed the Senate on the record as updated 18 November 2026. Shown as unconfirmed.
- H.R. 5388 (introduced) has a five-year moratorium. The "Great American AI Act" (three years) was not found as an official text.

## Leads not confirmed (dropped for now; list them in the progress file)
- Responses of other company leaders to the Amodei essays; the OpenAI training pause (September 2026).
- The "White House Accord on Super Intelligence": named in the Part 2 essay and in press; White House text not found.
- "Great American AI Act" draft; letter from 200+ state lawmakers; preemption left out of the FY2026 defence bill.
- Chip bills attached to the FY2027 defence bill; MATCH left out.
- Whether the US-China exchange due "by November 2026" took place; next summit host (Geneva).
- Garcia v. Character Technologies and other chatbot cases (court records not opened).
- New York RAISE Act status; California SB 53 text; Colorado's current date of application (SB 26-189 lead).

## Cautions for the builder
- The two Amodei essays carry a month, not a day. "Has been done" lines are the company's own statements.
- The Part 2 essay describes an "OpenAI-Hugging Face incident". This is one company's account of another; it is not recorded as a fact anywhere in these files.
- Quotes from the White House PDF are in short pieces because of its two-column layout; re-read against the PDF before display.
- The date of the December 2025 executive order was not extracted from the page; confirm before display.
- One essay sentence about staff moves is cut off in our copy; re-read before making it a promise.
- Chinese quotes carry an English translation marked "translation: aipolicy".
- Held: SB 53 and RAISE rows (`held_reason`: source not read). Any court case naming a private individual is held for the owner.
- Anthropic disclosure: the research tool is Claude, made by Anthropic. Same rules applied; the checker should re-open 100% of these records.

## What remains (next run, in this order)
1. Section A promises as Commitments records (Anthropic Part 1 and 2; other developers' own 2026 statements; US-China channel; New Delhi declaration text and endorsers).
2. Positions for the missing sides of each debate, from their own publications; court records for the Colorado and chatbot cases.
3. Compare rows: SB 53, RAISE, remaining "not researched" cells (EU AI Act Articles 92-93, S. 2938 definitions, China Measures other articles), UK statements after January 2025, other developers' policy proposals.
4. Bills: text of the AI provisions of H.R. 8800 / S. 4784; Senate companion of MATCH; UK bills (bills.parliament.uk); US state bills already in Phase 3 scope; EU files still in procedure.
5. Database check for old EU AI Act dates (deadlines board, risk profiles, index indicators).
