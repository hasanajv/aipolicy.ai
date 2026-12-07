# Procurement, batch 2: independent check (7 Dec 2026)

Checked by: independent check (Fable), not the researcher. File checked: `batch-2.jsonl` (499 records: TED 126, USAspending 332, SAM.gov 41). Every record now carries a `check` object. No record was dropped.

## Gate result: PASSED

- Sample: 499 of 499 re-opened (100%, because almost every record states money).
- Failed (a field wrong and not fixable from the source): 0 of 499 (0%).
- Records where the source showed a stored field was wrong and it was corrected: 12 of 499 (2.4%). Counted either way, this is under the 10% limit. The batch is not flagged.

## Counts

| Result | Records | TED | USAspending | SAM.gov |
|---|---|---|---|---|
| Passed (may be published under decision P, labelled "not yet reviewed by a person") | 343 | 55 | 263 | 25 |
| Uncertain (held for the owner, never auto-published) | 156 | 71 | 69 | 16 |
| Failed | 0 | 0 | 0 | 0 |
| **Held in total** (`held_reason` set) | **156** | | | |

Held = 118 "uncertain" from the researcher + 34 "uncertain" added by the checker + 4 "named private individual". No "bought but not registered" lead is claimed (`register_link` says "not checked in this batch" in all 499).

## How it was checked

1. Every record was fetched again on 7 Dec 2026 from the official interface (499 of 499 answered): TED Search API by publication number; USAspending per-award API; SAM.gov per-notice interface, plus SAM.gov's federal organisation record for each buyer.
2. Field by field against the portal data. TED: buyer, country, legal type, winners, title, purpose and AI quotes, matched words, total value, tender values, currencies, framework values, procedure, notice type, dates, contract period, contract nature, CPV codes, notice UUID, lot status. USAspending: award ID, agency, sub-agency, office, recipient, description, amount obligated, base-and-all-options value, dates, award type, competition fields, parent contract, solicitation, NAICS, PSC. SAM.gov: notice type, title, description, awardee, amount, dates, award and solicitation numbers, codes, buyer.
3. Each of the 377 records the researcher did not hold was read against the written rule, including the batch 2 rule changes (AI computing hardware is in; ordinary PCs with an AI label, staff support, advice and "AI in a product name only" are out or held).
4. Held categories: the 4 sole-trader notices were confirmed and the names are not in the file. All other winner and recipient names were read for private individuals: none found. No e-mail address or phone number is in the file.
5. Sources: all three are official and primary (Publications Office of the EU; US Treasury; US General Services Administration).

## Corrections made (12 records)

- **Framework ceilings labelled as result values (11 TED records).** In eu-0009, 0029, 0032, 0040, 0044, 0064, 0098, 0105 and 0119 the notice states no result value (BT-161); the number in TED's total-value field is the framework maximum (BT-118). The records called it a result value and had no ceiling note. The label was corrected and `framework_maximum_value` / `framework_note` added. In eu-0081 and eu-0118 the ceiling note was there but the label was wrong; label corrected. No number was changed. These 11 values are ceilings, not spending (largest: 100,000,000 EUR in 0118; 24,702,305 EUR in 0044).
- **Buyer (sam-0023).** Was "not stated"; SAM.gov's organisation record gives the Environmental Protection Agency. Corrected. The record stays held.
- `held_reason: "uncertain"` and a "Why held (checker)" note were added to 34 records (below). Nothing else was changed.

## Marked uncertain by the checker (34)

| Records | Why |
|---|---|
| eu-0001, eu-0009, usasp-0086, sam-0022, sam-0026 | a service where AI is the contractor's own method; no AI system is clearly supplied |
| eu-0044, eu-0088, eu-0107, usasp-0063, usasp-0049 | AI is one lot or one item of a wider purchase; the value covers everything |
| eu-0011, eu-0093, eu-0114, usasp-0057, sam-0030 | AI is one feature or one part of a wider system |
| usasp-0012, usasp-0029, usasp-0052, usasp-0204, usasp-0227 | general professional, programme or staff support |
| usasp-0024, usasp-0026, usasp-0040, usasp-0097, sam-0018, usasp-0267 | research or a study about AI; no system clearly built |
| usasp-0091, usasp-0109 | "AI mobile workstation": looks like ordinary PCs with an AI label |
| usasp-0070, usasp-0111, usasp-0151, usasp-0180, usasp-0238, sam-0006 | wording too short or unclear (includes "AI-resilient" authentication and "Gen AI" in a product name) |

## Notes for the import (not failures)

- **Possible duplicates the researcher did not flag** (noted in `check.possible_duplicate_of`, not merged): SAM.gov and USAspending pairs sam-0016/usasp-0084, sam-0022/usasp-0086, sam-0024/usasp-0191, sam-0028/usasp-0234; the same award published twice on SAM.gov: sam-0003/0004, sam-0008/0009, sam-0020/0021; the same contract published twice on TED: eu-0007/eu-0016. The researcher's 11 duplicate flags were confirmed.
- **Placeholder values** (as stated, must not be shown or counted as spending): eu-0005 (0.01), eu-0013 (1), eu-0071 (1), eu-0093 (2.72), usasp-0257 (0), usasp-0302 (1).
- **Total value and winning tender differ inside the notice itself** (both recorded as stated): eu-0040, 0051, 0072, 0076, 0112, 0121 (in 0121 the notice says 50,070 total and 500,700 tender, probably a typing slip by the buyer).
- **eu-0103** is recorded as a "contract award" but no lot in the notice has a winner (lot statuses: closed without winner / no winner yet). It was already held; its 715,982.36 RON is not an award value. The record kind should be changed on review.
- **eu-0015 and eu-0075** (closed without an award) carry tender values from tenders received; these are not award values.
- TED notices with several lots: 10 records have some lots closed without a winner, and 15 have more than one date per field (the record holds one). Noted per record.
- 10 records carry "generative AI" as a matched word where the notice writes "GenAI" or "generative artificial intelligence". The quotes are exact.
- AI computing hardware (GPU servers and clusters "for AI") is passed, as rule change 10 says. If the owner wants hardware out of the database, the affected passed records are about 20 on TED and about 15 on USAspending.
- USAspending amounts are money obligated so far, not ceilings; five "Ask Sage" orders share one description and are separate orders, not duplicates.
- **Terms of reuse** (the researcher asked the checker to confirm): SAM.gov's terms page was read (most material free of copyright, public domain in the US). The Publications Office copyright notice was read (reuse allowed with acknowledgement, CC BY 4.0 for editorial content). TED's own legal notice page and the USAspending terms could not be read from this environment (TED pages answer HTTP 202 with no content; USAspending pages are script-only). To confirm before the sources go into the source registry.
- Could not be checked: the public notice pages on ted.europa.eu (HTTP 202, empty) and usaspending.gov (script-only), the TED XML files (HTTP 202, empty), and documents attached to notices. All fields were confirmed from the official APIs. Record links still need the link check in the Clean step.
- sam-0002: SAM.gov's search and its organisation record name different commands for the same buying office; left as recorded.
