# Procurement, research round 2: independent check (8 Dec 2026)

Checked by: independent check (Fable), not the researcher. File checked: `deep-r2-procurement.jsonl` (549 records: TED 437, Find a Tender 80, AusTender 32). Every record now carries a `check` object. No record was dropped. Status "not_sampled" is not used.

## Gate result: PASSED

- Re-opened: 549 of 549 (100%), each fetched again from the official interface on 8 Dec 2026.
- Failed (a field wrong and not fixable from the source): 0 of 549 (0%). The limit is 5%.
- Records where a stored field was wrong and was corrected from the source: 57 of 549 (10.4%), all the same fault (a money label, below). No number, name or date was changed. 52 of the 57 were already held; 5 are passed records.

## Counts

| Result | Records | TED | Find a Tender | AusTender |
|---|---|---|---|---|
| Passed (may be published under decision Q, labelled "not yet reviewed by a person") | 199 | 151 | 36 | 12 |
| Uncertain (held, never published automatically) | 350 | 286 | 44 | 20 |
| Failed | 0 | 0 | 0 | 0 |

Passed by kind: TED awards 127, TED open tenders 24, Find a Tender awards 36, AusTender awards 12.

Held in total (`held_reason` set): 350 = 324 "uncertain" and 7 "named private individual" from the researcher (all confirmed) + 19 added by the checker (9 "not in scope", 10 "uncertain"). The researcher passed 218; the checker passed 199 of them.

## How it was checked

1. Fetch: TED Search API by publication number (437 of 437 answered); Find a Tender OCDS API by notice id (80 of 80); AusTender OCDS API by contract notice id (32 of 32).
2. Every stored field was compared with the fetched data by script, with no differences in: buyer, country, buyer type, suppliers and their identifiers, title, purpose quote, AI quote, matched words, values and currencies, estimates and deadlines (tenders), procedure, notice type, notice date, award and contract dates, contract period, classification codes, notice ids. Open tenders: every deadline is on or after 8 Dec 2026.
3. Scope: all 218 records the researcher passed were read one by one (title, quote, translation, description) against the dataset definition and the written rules. The 331 held records were read in short form; every hold is reasonable and stays.
4. Private individuals: all supplier names were read. The 7 sole-trader records do not contain the names (tested against each notice's winner list). No e-mail address, phone number or personal title is in the file. Company names that contain a surname (for example a Greek limited partnership in eu-0032) are registered company names and were kept; the researcher's reading is confirmed.
5. Duplicates: no notice id or procurement id repeats inside the file or against batch 1 and batch 2 (957 records). The published data files in the scratchpad `publish3/data-src` hold no procurement records. Records with the same buyer and title were compared by supplier and value (below).
6. Sources: all three are official and primary (Publications Office of the EU; UK Cabinet Office; Australian Department of Finance).

## Correction made (57 TED records)

The money label said "total value of the result notice (BT-161)". In these notices no result value is stated; TED's `total-value` field carries another figure:

- 29 records: the framework agreement value (BT-118), a ceiling. Largest: eu-0144 (1,515,642,134 PLN), eu-0173 and eu-0198 (48,000,000 EUR), eleven lots eu-0310 to eu-0320 (30,000,000 EUR each time, the same framework total repeated per lot notice).
- 26 records: the buyer's estimate for the procedure (BT-27). 22 of them are tenders closed without an award, where an "award value" would be plainly wrong.
- 2 records: a placeholder (eu-0141: 1 EUR; eu-0341: -1).

The label was rewritten in each record and the check note says so. Passed records affected: eu-0017, eu-0076, eu-0141, eu-0274, eu-0295. The same fault was found in batch 2 (11 records); the builder should take the label from `result-value-notice`, not from `total-value`.

## Held by the checker (19)

| Records | Reason |
|---|---|
| uk-fts-0002, uk-fts-0009, uk-fts-0040 | not in scope: the notice data calls the buyer a private utility (National Grid, Dwr Cymru, Yorkshire Water) |
| eu-0276, eu-0115 | not in scope: the buyer is a private company or a charity spending a public subsidy (TED code "org-sub") |
| uk-fts-0007 | not in scope: a register and assessment tool about police AI use, not an AI system |
| uk-fts-0029, uk-fts-0030 | not in scope: a requirements study on monitoring AI diagnostic tools; also the same contract published twice |
| eu-0232 | not in scope: penetration testing for a project that uses AI |
| eu-0094, eu-0206, au-0012 | uncertain: AI is one lot or one item; the value covers everything |
| eu-0136 | uncertain: one sentence of text; unclear whether a system or a staffed unit |
| eu-0321 | uncertain: a framework to help private firms run AI proofs of concept |
| eu-0342, eu-tn-0051 | uncertain: general computing or data-management purchase with AI as one use |
| uk-fts-0013 | uncertain: "AI writing detection"; AI is what is detected |
| eu-0329, eu-0261 | uncertain: same contract as eu-0199 and eu-0114 (same winner and value, published twice); the newer notice is the record |

## Notes for the import (not failures)

- **For the owner to decide:** whether private utilities and subsidised non-public buyers belong in "what governments buy". Until then the five records above are held. Three passed TED buyers are "entities with special or exclusive rights" (eu-0036, eu-0083, eu-0359); noted per record.
- **Possible duplicates among held records** (in `check.possible_duplicate_of`, not merged): eu-0021/0024, eu-0074/0368, eu-0085/0308, eu-0118 to 0121, eu-0306/0370, eu-0112 with batch-2 eu-0093, uk-fts-0025 to 0028. Other notices of the same procedure (same buyer and title, other winner or value, or no award) are listed in `check.related_records`, for example eu-0062/0117, eu-0116/0181 and eu-0173/0198, which look like repeated publications of one procedure.
- **Placeholder values in passed records** (must not be shown or counted as prices): eu-tn-0014 (0), eu-0037 (0), eu-0141 (1), uk-fts-0058 (1 GBP), and tender value -1 in eu-0008, eu-0017, eu-0077, eu-0220, eu-0288, eu-0295.
- **Record kind to change on review:** eu-0297 and eu-0298 are stored as "contract award" but name no winner (both held).
- 46 TED award records have some lots without a winner; 43 give more than one date per field (the record holds the first). In 15 passed records a matched word is in the notice but outside the quoted passage, and in 5 the notice writes it with a hyphen. Noted per record.
- 19 Find a Tender awards are "pending" (published before signature) and can still change. Open tenders (24 passed) must be read again after their deadlines; a later change or cancellation notice was not searched for.
- eu-tn-0030: only lot 1 (estimate 88,000,000 EUR) is the AI solution; the three lot estimates must not be added up.
- Values in general: many are ceilings or estimates. They must not be added up as spending.
- AI computing hardware (GPU servers, clusters, network switches "for AI") is passed under rule 10, about 50 passed records, almost all on TED. If the owner wants hardware out, these are the ones.
- The researcher's finding that Find a Tender is not complete before 7 Sep 2026 (stage filter) was not re-tested here; it concerns coverage, not these records.

## Could not be checked

- The public notice pages: ted.europa.eu (HTTP 202, empty), find-tender.service.gov.uk (HTTP 403), tenders.gov.au (HTTP 403). All fields were confirmed from the official APIs; record links still need the link check.
- Documents attached to notices were not read; scope was judged on the notice text only.
- TED's legal notice page could not be read (HTTP 202), so the reuse terms in the TED records are still as generally published, not as read on the day.
