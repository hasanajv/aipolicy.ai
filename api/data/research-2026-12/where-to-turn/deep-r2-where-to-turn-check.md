# Where to turn, deep research round 2: independent check

Checked 8 December 2026 by the independent check (Fable). File: `deep-r2-where-to-turn.jsonl`, 21 records (`wtt-2026-12-r2-01` to `-21`). Every record now carries a `check` object. No record was dropped.

## Gate result: PASSED

- Coverage: 21 of 21 records re-opened (100%, no sampling). All 37 listed addresses were fetched again on the check date, plus two more opened by the check.
- Failed: 0 of 21 (0%). The limit is 5%.
- Quotes: 213 quoted passages were compared by script with the page or law text fetched on the check date. All were found as exact passages (whitespace normalised), including the law texts: GDPR Arts. 22(1), 57(3) and 77(1), AI Act Art. 85, both Jersey laws, Quebec P-39.1 s. 12.1, Uruguay Ley 18.331 Art. 16, the Kenyan Act and Regulations, the Nigerian Act and Directive, and South Africa's POPIA ss. 71 and 74.
- Sources: all are official and primary (authority sites, official law portals, the EU Publications Office). None is a tracker or a news page.
- Duplicates: none. No authority in this file appears in `batch-1.jsonl`, `batch-2.jsonl` or the published data. The EU AI Office and the Bundesnetzagentur are different bodies from the EDPS and the federal data protection commissioner already on file.
- Scope: all 21 describe a complaint route to an oversight body. None was moved to held for "not in scope".
- Private individuals: no record names one.

## Counts

| Result | Records |
|---|---|
| Passed | 17 |
| Uncertain (held, not to be published) | 4 |
| Failed | 0 |
| Not sampled | 0 |

- Passed (17): EU AI Office (01), DE Bundesnetzagentur (02), nine German state authorities (03 to 11), LI (12), JE (13), GG (14), CA-Quebec (15), UY (16), ZA (19).
- Uncertain, hold confirmed (2): NZ (20) and PE (21). No legal basis is quoted and the pages do not mention automated decisions.
- Uncertain, newly held by the check (2), `held_reason` added:
  - KE (17): the complaint page answers only with a browser check, for the researcher and for the check, so the official link is not confirmed. Amendments to the 2019 Act were not checked. The legal content is confirmed.
  - NG (18): the address given is the contact page, which does not describe a complaint route. The linked portal is titled "Report a Breach in Data Protection and Privacy Violation" but was not confirmed as the complaint platform. The legal content is confirmed.

## Corrections made (8 records, each noted in the record's `check.notes`)

- NRW (03): `what_it_covers` listed three excluded bodies; the page lists more (federal authorities, church bodies, private broadcasters, press, telecommunications and postal services). Field widened.
- Hesse (04): `channel` now includes the route the page gives for sensitive data (encrypted e-mail or post). Quote and translation extended.
- Bavaria (08): the open point on the office's remit is settled from its tasks page, which was added as a source. `what_it_covers` now names the non-public sector.
- Schleswig-Holstein (10): exclusions stated on the page added (courts acting as courts, parliament, audit office).
- Guernsey (14): the law's formal title is confirmed from the authority's rights page; the note no longer rests on general knowledge.
- Quebec (15): `possible_outcomes` now names the investigation and states that the Commission cannot order damages, compensation or an apology.
- Kenya (17): the article field now says the quoted complaint sentence is regulation 4(1); section 56(1) of the Act is worded differently. The complaint page address is marked as not read.
- Nigeria (18): `held_reason` added; no field value changed.

## Points for the owner and the next round

- Readings, not statements: "lawyer not needed" in JE (13), Quebec (15), KE (17) and NZ (20) is inferred from sentences about representation. Each record says so.
- Thin records that passed: Baden-Württemberg (07) and Hamburg (11) are entry pages to forms. Hesse (04) has only a loose quote for what the route covers.
- German state records and Liechtenstein: cost comes from GDPR Art. 57(3) where the page is silent, and no page mentions automated decisions, as in batch 1.
- Guernsey (14): the law text itself is still unread; sections 24 and 68 are as the authority cites them.
- EU law source address: `publications.europa.eu/resource/celex/...` returns the text only when HTML is requested; a plain request returns a metadata file. A EUR-Lex address would be easier for readers once it is reachable.
- To release KE and NG: open the complaint page (KE) and the reporting portal (NG) in a browser and confirm the route. To release NZ and PE: read the Privacy Act 2020 and Ley 29733.

## Files

- Checked file, rewritten in place: `deep-r2-where-to-turn.jsonl`.
- Copy of the file before the check and the fetched pages: scratchpad folder `wttr2chk/` (temporary).
