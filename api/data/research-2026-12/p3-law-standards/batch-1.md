# Phase 3, dataset 5 (AI Law & Standards Database): batch 1 coverage note, 7 Dec 2026

## Counts
- Existing published records before this round: 285 (existing.tsv).
- batch-1.jsonl: 33 candidate records. 26 ready for the independent check, 7 marked held (`held_reason`, all "uncertain").
- By jurisdiction: US 25 (California 21, New York 1, federal 3), EU 3, UK 2, Canada 1, Switzerland 1, China 1.
- By type: 20 state laws, 3 executive orders (2 federal, 1 California), 2 regulations, 2 bills, 1 standard, 5 guidance or policy documents.
- By block: 30 in the last-3-months block (Sep-Dec 2026); 2 older instruments added under the exception "in force today" (Executive Order 14409 of June 2026; UK S.I. 2026/425 of April 2026); 1 from July 2026 found in passing (Commission opinion on the transparency code).
- leads.jsonl: 20 lines (unconfirmed items, updates to existing records, and next-round pointers).
- No money amounts except statutory maximum penalties (New York: up to $25,000 per violation; EU: up to EUR 35 million or 7%). No record names a private individual. Legislators and officials are not recorded as fields.

## Blocks done
- Exceptions (dates in the next 60 days, status can change): done for the sources reached. Dates found: EU draft guidelines feedback closes 8 Jan 2027; UK Artificial Intelligence (Consent and Misuse) Bill second reading listed 29 Jan 2027; UK Artificial Superintelligence Bill second reading listed 5 Feb 2027 (update to an existing record, in leads); several state laws start 1 Jan 2027 (existing records; others in leads).
- Last 3 months (1 Sep - 7 Dec 2026): read at source for five source groups:
  1. US federal: Federal Register API, all presidential documents of 2026 and all final rules since 1 Sep 2026 that mention "artificial intelligence" (12 and 15 hits; 3 qualify). Texts read on govinfo.gov.
  2. California: every Governor's release since 1 Sep 2026 on AI signings and orders (9, 10, 16, 18, 30 Sep; 18 Nov), plus the signed Executive Order N-9-26 and the Government Operations Agency report.
  3. New York: the Governor's release of 28 Oct 2026.
  4. EU: the Commission's AI Act page and its latest items (to 4 Dec 2026).
  5. UK: Parliament bills API ("artificial intelligence") and legislation.gov.uk titles for 2026; Canada: LEGISinfo for C-34 and C-36 and the C-34 text; Switzerland: the federal SME portal notice of 23 Sep 2026.
- Last 3 months, searched only (no official page opened, nothing new found or left as leads): the other 48 US states, Congress bills, China (one news item on cac.gov.cn read), Japan, Korea, India, Australia, Singapore, Brazil, African Union members.
- Rest of 2026 (Jan-Aug) and 2025: not started, apart from the 3 older items above.

## Complete back to
- **Not yet established for the whole dataset.** The last-3-months block is finished at source only for the five source groups above; for those, new instruments are complete back to **1 September 2026**. For the other jurisdictions in scope the block rests on searches, so no date should be shown for them yet. Recommended wording for the progress file: "Law & Standards: new research complete back to 1 Sep 2026 for US federal, California, EU Commission and UK Parliament sources; other jurisdictions in progress."

## Limits of this batch (for the checker)
- The 19 California bill records and the New York record rest on the Governors' own releases, because the legislatures' bill pages were blocked. Signing dates and subjects are supported; start dates, duties and penalties are "not stated" unless the release states them. Six California bills whose link to AI is stated only at package level are held as uncertain.
- For the California releases, measures are described in one list and bill numbers in another; where a record's summary uses a package-level description, the notes say that the release does not print the bill number next to the measure.
- Quotes: " [...] " marks an omission inside a quote; quotes from official APIs are field and value pairs. Every quote was matched by script against the downloaded source text, except the Swiss notice (read on screen) and the API pairs.
- EN 18286:2026: title and status only (the standard is paid). The Implementing Decision itself was not opened (eur-lex blocked).
- China record is held: only a republished news item on the regulator's site was read.
- Two records may be better treated as updates of existing records than as new ones (EN 18286 vs "Harmonised standards for the AI Act"; Commission opinion vs "Code of Practice on Transparency of AI-Generated Content"). Updates to existing records found on the way are in leads.jsonl (UK superintelligence bill, EU ban now applying, Canada C-36).
- Executive Order 14434 tells federal agencies to say "Super Intelligence" in place of "Artificial Intelligence". The record reports it as published; no change to the platform's own wording is proposed.

## Next round
1. Finish the last-3-months block at source for: the other US states (legislatures' own pages, starting with those in session in autumn: New York, New Jersey, Pennsylvania, Michigan, Massachusetts, Ohio), Congress (govinfo bill status), China (TC260, CAC), Japan, Korea, India, Australia, Singapore, Brazil, African Union members.
2. California: chaptered texts, start dates and penalties for the 19 bills once the legislature's site can be reached; the remaining 2026 AI bills (a tracker counts more than two dozen); Executive Order N-10-26.
3. Rest of 2026 (Jan-Aug): 2026-session state laws not yet held (Colorado HB26-1263, Hawaii SB 3001 and others), EU drafts and action plan, South Africa draft policy, China agent guidance. Laws that start on 1 Jan 2027 first.
4. Then 2025, then earlier years one at a time, back to the first AI-specific instruments (about 2016-2017) and to the ISO/IEC standards (titles and status only).
5. Standards: CEN-CENELEC JTC 21 work programme and ISO/IEC JTC 1/SC 42 published standards were not opened this round.

## Sources that could not be reached (also in ../BLOCKED.md)
- leginfo.legislature.ca.gov (HTTP 403), www.nysenate.gov (HTTP 403), www.aph.gov.au (HTTP 403), www.admin.ch (HTTP 403), www.federalregister.gov full-text pages (challenge page; API and govinfo used), eur-lex.europa.eu (already listed).
- Scanned PDFs without readable text: California Executive Order N-10-26 and the signing messages for AB 1331 and AB 1883.

## New sources for the source registry (step 6)
- https://www.federalregister.gov/api/v1/documents.json (term "artificial intelligence", types PRESDOCU and RULE) with texts on https://www.govinfo.gov/content/pkg/FR-<date>/html/<doc>.htm
- https://www.gov.ca.gov/wp-json/wp/v2/posts?search=artificial+intelligence&after=<date>
- https://bills-api.parliament.uk/api/v1/Bills?SearchTerm=artificial%20intelligence and /Bills/<id>/Stages
- https://www.legislation.gov.uk/all/<year>/data.feed?title=artificial%20intelligence
- https://www.parl.ca/legisinfo/en/bill/<parliament-session>/<bill>/json
- https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai (latest items list)
- https://www.governor.ny.gov/news (technology items); https://www.kmu.admin.ch/en (AI notices)
