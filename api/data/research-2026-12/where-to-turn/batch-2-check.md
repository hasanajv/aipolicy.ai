# Where to turn, batch 2: independent check

Checked 7 December 2026 by the independent check (Fable). File: `batch-2.jsonl`, 28 records (UK, Switzerland, Norway, US federal and five states, Canada, Brazil, Japan, Korea, India, Australia, Singapore, China). Every record now carries a `check` object. No record was dropped.

## Gate result: PASSED

- Sample: 28 of 28 records re-opened (100%, not only the required groups). 79 of the listed addresses were fetched again on the check date.
- Failed: 0 of 28 (0%). The limit is 10%.
- Quotes: every quote from a page that could be reached was found as an exact passage (whitespace normalised), including the law texts (UK GDPR Art. 22C, DPA 2018 s. 165, Swiss FADP Arts. 21 and 49, GDPR Arts. 22 and 77 in Norwegian, 15 U.S.C. 45 and 1691, 42 U.S.C. 2000e-2, Texas HB 149, PIPEDA s. 11(1), LGPD Arts. 18 and 20, China PIPL Arts. 24 and 65).
- Not reachable with a plain request on the check date: FTC contact page (404), New York DHR (403), Texas Workforce Commission (empty answer), Reserve Bank of India (418), Korean Commission's English page (connection reset). FTC, New York DHR and the Korean page were confirmed through a second fetch tool; the Texas Workforce Commission and RBI quotes could not be confirmed (both records were already held).

## Counts

| Result | Records |
|---|---|
| Passed | 12 |
| Uncertain (held for the owner, not to be published) | 16 |
| Failed | 0 |
| Held in total | 16 |

- Passed (12): GB ICO (01), CH FDPIC (03), NO Datatilsynet (04), US FTC (05), US EEOC (06), US CFPB (07), California CPPA (08), New York City DCWP (10), Texas Attorney General (14), CA OPC (17), BR ANPD (19), KR report centre (22).
- Uncertain and held, flag confirmed (13): 02, 09, 11, 13, 15, 16, 18, 20, 24, 25, 26, 27, 28.
- Uncertain and newly held by the check (3), `held_reason` added:
  - Colorado Attorney General (12): the law applies only from 1 January 2027, only the bill summary was read, and the complaint page does not name the law.
  - JP PPC (21) and SG PDPC (23): no legal basis is quoted and the pages do not mention automated decisions, which is the batch's own rule for holding. SG also takes two quotes from data embedded in the page source.
- Other held categories: no record names a private individual; none states a legal outcome or a "not kept" status. Two records state money: Texas (14, penalties in the law, confirmed in sec. 552.105) and SG FIDReC (24, S$150,000 limit, confirmed, held).

## Corrections made (4 records, each noted in the record's `check.notes`)

- Colorado (12): the note said the pages do not say who enforces the law. The bill summary does: the Attorney General, through the Colorado Consumer Protection Act. Note rewritten.
- Texas (14): article citation widened from 552.101(b) to 552.101(a)-(b), because exclusive enforcement authority sits in 552.101(a).
- Illinois (16, held): channel changed from "not stated" to the form plus e-mail (recommended) or mail, as the filers page states.
- Japan (21, held): languages changed from "not stated" to Japanese only, as the PPC's English page states.

## Points for the owner and the next round

- Go-live threshold: in this batch only US federal has 2 checked routes (three). With batch 1 (EU level, Slovenia) that makes 3 jurisdictions; 20 are needed.
- Owner's call on Japan and Singapore: both are accurate descriptions of the data protection complaint route, but with no legal basis quoted. If a general route without an automated-decision right is acceptable (as for Canada and Korea, where the general complaint right is quoted), they can be released after the law text is read.
- FTC (05), EEOC (06) and CFPB (07) passed, but the link between the quoted law and the complaint route is our reading; each record says so. The FTC route is a reporting route with no individual outcome.
- California (08): the automated decision-making duties bind businesses from 1 January 2027; until then the route covers other privacy rights.
- Korea (22): the law is quoted from the report centre's own page, not from an official law site; the article on automated decisions is still unread.
- Illinois (16): the review step for "lack of substantial evidence" findings was not re-confirmed on the check date.
- Sources are official and primary throughout (the authorities' own sites and official law sites). FIDReC is an independent dispute body, not a public authority (held for that reason among others).
- A copy of the file as it was before the check is not kept in the repository; the corrections above are the only field changes.
