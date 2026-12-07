# Procurement, batch 1: independent check (7 Dec 2026)

Checked by: independent check (Fable), not the researcher. File checked: `batch-1.jsonl` (458 records, United Kingdom, Contracts Finder 359 and Find a Tender 99). Every record now carries a `check` object. No record was dropped.

## Gate result: PASSED

- Sample: 458 of 458 re-opened (100%, because every record states money).
- Failed: 0 of 458 (0%). The limit is 10%. The batch is not flagged.

## Counts

| Result | Records |
|---|---|
| Passed (may be published under decision P, labelled "not yet reviewed by a person") | 335 |
| Uncertain (held for the owner, never auto-published) | 123 |
| Failed | 0 |
| **Held in total** (`held_reason` set) | **123** = 109 held by the researcher + 14 added by the checker |

Other held categories: no record names a private individual; no "bought but not registered" lead is claimed (`register_link` says "not checked in this batch" in all 458).

## How it was checked

1. Each record's `sources[0].api_url` was fetched again on 7 Dec 2026 from the official portal (458 of 458 answered).
2. Field by field against the portal data: buyer, title, description quote, AI quote and matched words, supplier names, company numbers, values (per award, and the low/high range), currency, notice date, award date, procedure, contract period, framework flag, legal basis, notice number, record id / OCID, CPV codes, award status, licence. All 458 match. Three AI quotes are cut-outs that begin mid-sentence (0056, 0206, 0208); the words are in the notice.
3. Each of the 349 records the researcher did not hold was read against the written rule ("the notice itself describes an AI or automated-decision system, or a service to build, supply, host, run, test or evaluate one").
4. All records were searched for e-mail addresses, phone numbers and personal names in the stored text: none found. Supplier names were read for private individuals: none found.
5. Both portals are official UK Government sources (primary), under the Open Government Licence.

## Corrections made

- Buyer level set to "not stated" in 5 records where the researcher's own classification did not fit the body and the portal states none: 0001, 0254, 0288 (College of Policing, was "university or college"), 0250 (Salvation Army Housing Association, was "central government or national public body"), 0291 (Parliamentary and Health Service Ombudsman, was "health service or health body"). Each correction is noted in the record.
- `held_reason: "uncertain"` added to 14 records (below). No other field was changed.

## Marked uncertain by the checker (14)

| Record | Why |
|---|---|
| 0002 | one-line notice, "technical advice and support"; may be advice, not a system |
| 0014, 0057, 0172, 0243 | contact-centre or customer-contact products where AI is one feature |
| 0017, 0152 | wider licences that include an AI part |
| 0044 | antivirus / endpoint protection; AI only in the product description |
| 0122 | market-intelligence subscription; AI is only how the supplier gathers data |
| 0173 | data platform; "AI" only in the name "Data & AI Platform" |
| 0200 | support and embedded-teams service; no AI system clearly built or supplied |
| 0264 | portal gives "Air Training Corps" as buyer of a National Digital Twin Programme trial; looks like a publishing account |
| 0303 | buyer is a privately owned water company (utilities rules), and no supplier is named |
| 0411 | 5G smart-port project; AI is one bullet |

## Notes for the import (not failures)

- Placeholder values: 7 passed or held records carry a value of 0, 0.01 or 1 as typed by the buyer (0099, 0243, 0260, 0268, 0326, 0340, 0361). Each is noted; they must not be shown or counted as spending. Framework ceilings (for example 300,000,000 in 0081 and 0228) are as stated.
- Possible duplicates the researcher did not flag (same supplier and same title or text on the other portal): 0107/0109, 0438/0440, 0445/0447, 0456/0457, 0452/0453, 0384/0386; and two looser pairs with different buyers, 0133/0134 and 0163/0174. Noted in each record; not merged.
- 3 Find a Tender records are "tender closed without an award" (0296, 0299, 0328): the portal's award status is "unsuccessful". They stay held.
- 10 Contracts Finder records show a publishing account where the buyer should be; the buyer stays "not stated" and they stay held.
- Buyer level on Contracts Finder is our own classification, not the portal's. It should be shown as such or left out.
- Could not be checked: the public notice pages (HTTP 403 from this environment on both portals) and the contract documents attached to notices. All fields were confirmed from the portals' official APIs. The record links still need the link check in the Clean step.
- Whether a later notice has changed any Find a Tender award after the stored release was not checked.
