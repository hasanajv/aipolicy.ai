# AI Law & Standards Database: independent check of batch 1 (7 Dec 2026)

**Gate: PASSED.** 0 of 33 checked records failed (0%; the limit is 10%). The batch is not held as a whole.

Checked by: independent check (Fable), not the researcher. File checked and rewritten in place: batch-1.jsonl (33 records in, 33 records out; none dropped). Every record now carries a "check" object.

## Counts
- Records: 33. Re-opened: 33 (100%). No record is "not_sampled".
  - Must-check group (money, legal outcome, named person, "not kept"): 21. Money as a statutory maximum: records 22 and 27. A person named in a supporting quote (legislators in public roles): records 1-19. No legal outcome and no "not kept" status in this dataset.
  - The rest: 12 (records 20, 21, 23-26, 28-33). Every 5th would have been 2 or 3 records; all 12 sources were reachable, so all 12 were re-opened.
- Passed: 26 (records 1-4, 7-15, 20-32).
- Uncertain (held, never published): 7 (records 5, 6, 16, 17, 18, 19, 33). All seven were already held by the researcher; the check could not lift any of them.
- Failed: 0.
- Records with a field corrected or completed from the source: 2 (records 30 and 27).
- Held category the researcher missed: 1 (record 3, names a private individual).
- Publishable under decision P (passed and no held_reason): 25.
- Held for the owner: 8 (records 3, 5, 6, 16, 17, 18, 19, 33).

## How the check was done
- All 26 source addresses were downloaded again on 7 Dec 2026 (the 27th, the public page bills.parliament.uk/bills/4310, returns HTTP 403 to scripts; the official bills API for the same bill was read instead).
- Every supporting quote in every record was matched by script against the downloaded source text: all matched (differences only in spacing and punctuation marks).
- Every filled field was then read against the source passage by hand. Fields marked "not stated" were checked to be truly absent from the sources read.
- Sources are all official and primary for what they support: Governors' own releases and a signed order (signing dates and subjects), govinfo.gov and the Federal Register API, the European Commission's own pages, the UK Parliament bills API and legislation.gov.uk, parl.ca, the Swiss federal SME portal. The exception is record 33 (a republished news item), which stays held.
- Still blocked: leginfo.legislature.ca.gov and www.nysenate.gov (HTTP 403), so no California or New York bill text was read. Start dates, duties and penalties for those laws stay "not stated".

## Per record
| # | Record | Check | Held | What the check found |
|---|---|---|---|---|
| 1 | California SB 813 | passed | no | Signed 9 Sep 2026; Executive Order N-9-26 deadline 1 May 2027 confirmed. |
| 2 | California AB 1405 | passed | no | Signed 9 Sep 2026; order's deadline 1 Dec 2027 confirmed. |
| 3 | California SB 1119 ("Adam's Law") | passed | **yes (added by the check)** | Facts confirmed. Title and quote name a private individual (a child who died); held for the owner. |
| 4 | California SB 867 | passed | no | Signed 10 Sep 2026; five-year ban wording is in the 18 Sep release. |
| 5 | California AB 1159 | uncertain | yes | Signing and title confirmed; link to the AI measure not confirmed. |
| 6 | California SB 1276 | uncertain | yes | Signing and title confirmed; link to the AI measure not confirmed. |
| 7 | California SB 1050 | passed | no | Confirmed. Signing date is the release date (16 Sep 2026); the release does not say "today". |
| 8 | California AB 1979 | passed | no | Title and signing 30 Sep 2026 confirmed. |
| 9 | California SB 503 | passed | no | Title and signing 30 Sep 2026 confirmed. |
| 10 | California AB 2392 | passed | no | Title and signing 30 Sep 2026 confirmed. |
| 11 | California AB 2713 | passed | no | Title and signing 30 Sep 2026 confirmed. |
| 12 | California SB 1000 | passed | no | Title and signing 30 Sep 2026 confirmed. |
| 13 | California SB 1111 | passed | no | Title and signing 30 Sep 2026 confirmed. |
| 14 | California SB 1159 | passed | no | Title and signing 30 Sep 2026 confirmed. |
| 15 | California SB 947 | passed | no | Title and signing 30 Sep 2026 confirmed; measure quoted as package wording. |
| 16 | California SB 951 | uncertain | yes | Signing and title confirmed; AI layoff-notice measure not tied to the bill. |
| 17 | California AB 1331 | uncertain | yes | AI relevance only at package level. |
| 18 | California AB 1883 | uncertain | yes | AI relevance not confirmed. |
| 19 | California SB 574 | uncertain | yes | AI measure for lawyers not tied to the bill. |
| 20 | California Executive Order N-9-26 | passed | no | Signed PDF matches every field. |
| 21 | Report "AI Safety in 2026 and Beyond" | passed | no | Report title and date, and the three recommendations, confirmed. Not law. |
| 22 | New York S.9051B/A.10379C | passed | no | Up to $25,000 per violation and all duties confirmed in the Governor's release. |
| 23 | Executive Order 14434 | passed | no | Federal Register text and citation confirmed. |
| 24 | BIS interim final rule (remote access) | passed | no | Effective 19 Nov 2026, citation, RIN, docket and summary confirmed. |
| 25 | Executive Order 14409 | passed | no | Federal Register text confirmed. |
| 26 | EN 18286:2026 | passed | no | Title and status confirmed on the Commission's notice. Merge with the existing harmonised-standards record. |
| 27 | Draft Commission guidelines (addendum) | passed | no | Dates and the EUR 35 million / 7% maximum confirmed. Publication date now quoted from the consultation page. |
| 28 | Commission opinion on the transparency code | passed | no | Confirmed. Likely an update of an existing record. |
| 29 | UK AI (Consent and Misuse) Bill | passed | no | First reading 20 Oct 2026; second reading listed 29 Jan 2027. |
| 30 | UK S.I. 2026/425 | passed (corrected) | no | Made 16 April 2026 and in force 12 May 2026 filled in from the instrument's header. |
| 31 | Canada Bill C-34 | passed | no | Stages, titles, chatbot definition and duties confirmed. |
| 32 | Switzerland consultation draft | passed | no | Notice of 23 Sep 2026 confirmed. |
| 33 | China AI Safety Governance Framework 3.0 | uncertain | yes | Only a republished news item was read; the issuer's notice and the framework text were not found. |

## Corrections made (source clearly showed the right value)
- Record 30: adopted_on "not stated" changed to 2026-04-16; in_force_on "21 days after the day on which the Regulations were laid" changed to 2026-05-12. The instrument's header on legislation.gov.uk reads "Made 16th April 2026, Laid before Parliament 21st April 2026, Coming into force 12th May 2026". Quotes and a source line added.
- Record 27: quote added for published_on from the consultation page itself ("Publication 02 December 2026, Opening: 02 December 2026, Closing: 08 January 2027"); the value was already right.

## Held category the researcher missed
- Record 3 (California SB 1119): the title carries the law's popular name and the supporting quote gives the full name of the child the law is named after. He is a private individual, not named in a public role. held_reason set. Option for the owner: publish under the bill number and official subject only.

## Notes for the next steps
- Clean and deduplication: records 26 and 28 are probably updates of existing records (harmonised standards for the AI Act; Code of Practice on Transparency of AI-Generated Content). Decide there whether they are merged.
- Link check: bills.parliament.uk/bills/4310 (record 29) blocks scripts; test it in a browser.
- Records 7, 23 and 25: the date used is the date of the release or of the order; the sources give no separate signing or effective date. Said in the check notes.
- Records 1, 2 and 4 take one field from a second official source (the Executive Order, the 18 Sep release) that does not print the bill number; the record's notes say so.
- Next round can lift the seven uncertain records once the California bill texts and the Chinese issuer's notice can be opened.
