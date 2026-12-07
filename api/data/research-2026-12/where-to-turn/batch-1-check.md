# Where to turn, batch 1: independent check

Checked 7 December 2026 by the independent check (Fable). File: `batch-1.jsonl`, 31 records (27 EU member states and the EU level). Every record now carries a `check` object. No record was dropped.

## Gate result: PASSED

- Sample: 31 of 31 records re-opened (100%, not only the required groups), against 32 source pages fetched again on the check date.
- Failed: 0 of 31 (0%). The limit is 10%.
- Every quote in the file was found as an exact passage in its source (whitespace normalised), including the law texts (GDPR Arts. 22(1), 57(3), 77(1); Regulation 2018/1725 Arts. 24(1), 63(1); AI Act Art. 85).

## Counts

| Result | Records |
|---|---|
| Passed | 22 |
| Uncertain (held for the owner, not to be published) | 9 |
| Failed | 0 |
| Held in total | 9 |

- Passed: EU (2), AT, HR, CZ, DK, EE, FR, GR, IE, IT, LV, LU, MT, NL, PT, RO, SK, SI (2), ES, SE.
- Uncertain and held: BE data protection (intake suspended), BE Unia (inference, no legal basis quoted), DE (remit not read, state authorities missing), HU (procedure pages not read), BG, CY, FI, LT, PL (authority site not read; name and website only). Each already had `held_reason`; all nine flags are confirmed.
- Other held categories: no record names a private individual; none states a legal outcome or a "not kept" status. Two records state a cost position in money terms (AT fee of up to EUR 400, SK no fee); both re-opened and correct.

## Corrections made (11 records, each noted in the record's `check.notes`)

They add or tighten what the source clearly states; none reverses a legal claim.

- HR (05): channel also includes fax; quote replaced by the page's own list of ways.
- CZ (06): the e-mail condition is now quoted in full (recognised e-signature, or confirmation by a hand-signed form).
- DK (07): `lawyer_needed` changed from "no" to "not stated"; the page has no such sentence.
- FR (09): post added as a channel (the page gives a postal address for complaints).
- GR (11): "Greek (portal)" removed from languages; it was an inference.
- IE (13): channel changed from "not stated" to "online form" (stated on the page read).
- IT (14): delivery by hand added as a third channel.
- LV (15): cost changed to "free", stated on the service page itself.
- NL (18): post (letter) added as a channel.
- SI AI Act (23): channel is e-mail to the address given on the page.
- HU (12, held): the page says a procedure cannot be started by e-mail; the earlier wording suggested the opposite.

## Points for the owner and the next round

- Go-live threshold not met by this batch: only the EU level and Slovenia have 2 checked routes (2 jurisdictions; 20 are needed). Belgium's two routes are both held.
- "No lawyer needed" for IT and NL rests on a sentence saying the person can complain personally or authorise a lawyer. Kept as a fair reading; say if you want it changed to "not stated".
- In 16 passed records the cost is taken from GDPR Art. 57(3), not from the authority's page; each record says so.
- The licence or terms of the source sites were not read (recorded as such in each source entry).
- LV: e-mail and e-address in `channel` come from the site-wide contact block, not from a sentence about complaints.
- Sources are official and primary throughout: the authorities' own sites, EU law at the Publications Office, and the EDPB members list (used only for names and websites of the five unreached authorities).
