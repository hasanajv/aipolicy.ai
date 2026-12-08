# Public AI Procurement Database: search rules, round 2 (8 Dec 2026)

Recorded on 8 Dec 2026 at import, copied from the researcher's coverage note (`deep-r2-procurement.md`, section 4, "Additions made this round"). The batch 1 and batch 2 rules (`SEARCH-RULES-batch1.md`, `SEARCH-RULES-batch2.md`) apply unchanged; these are additions. Rules version: **round-2 (2026-12-08)**.

## New portal

- **AusTender (Australia, federal)**, run by the Australian Government Department of Finance. Interface: the official OCDS API, `https://api.tenders.gov.au/ocds/findByDates/contractPublished/<from>/<to>` (every day in the block), then `findById/<contract notice id>`. Notice pages `www.tenders.gov.au/Cn/Show/<id>` answer HTTP 403 to scripts; the API is the source and the notice page is the record link. Stored with portal "other_official" (Other official portal).

## Additions

1. **Tender notices** are a record kind: "tender notice (open for bids on the retrieval day)". A tender is not an award: no supplier, values are estimates. Its status will change; it must be re-read after the deadline.
2. **Several notices of one procedure** (same buyer and title, or same OCDS id): the newest is the record; the earlier ones are listed in the exclusions as "earlier notice of the same procedure".
3. **AusTender:** the English terms of batch 2 plus the whole words "AI", "LLM", "NLP", tested on the contract description only (the only free-text field). Amended contracts: the latest stated value is recorded and the first published value is given in `notes`.
4. **Find a Tender:** no stage filter (the `stages=award` filter leaves out notices under the Procurement Act 2023); the notice kind is taken from the release tags.
5. **Find a Tender money:** where a notice gives only a gross amount (with VAT), `amount` is "not stated" and `amount_gross` carries the figure. The importer stores the gross figure with the label "... including VAT (gross), as stated; the net value is not stated".
6. **TED money** (independent check, 8 Dec 2026): the label is taken from `result-value-notice` (BT-161) and never from `total-value`, which may carry the framework value (BT-118) or the buyer's estimate (BT-27). A figure of 1 or less is a placeholder, never shown as a price.

## Search runs of this round

See `deep-r2-procurement.md`, section 3 (TED tenders and awards; Find a Tender awards and tenders; AusTender awards). Complete back to: TED awards 1 Jan 2026; Find a Tender awards 7 Sep 2026 (earlier blocks to be harvested again without the stage filter); AusTender awards 1 Mar 2026; tenders are a snapshot of those open on 8 Dec 2026.
