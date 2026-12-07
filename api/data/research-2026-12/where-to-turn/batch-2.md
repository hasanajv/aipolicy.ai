# Where to turn, batch 2: coverage note

Scope: UK, Switzerland, Norway; US federal (FTC, EEOC, CFPB) and California, New York, Colorado, Texas, Illinois; Canada, Brazil, Japan, Korea, India, Australia, Singapore, China. Retrieved 7 December 2026. File: `batch-2.jsonl`, 28 records (ids `wtt-2026-12-b2-01` to `-28`), same keys as batch 1.

## What was covered
- All 17 jurisdictions (12 countries, counting the US once, plus 5 US states) have at least one record.
- 15 records are ready for the independent check: GB (ICO), CH (FDPIC), NO (Datatilsynet), US federal (FTC, EEOC, CFPB), California (CPPA), New York City (DCWP, Local Law 144), Colorado (Attorney General), Texas (Attorney General, AI complaint form), CA (OPC), BR (ANPD), JP (PPC), KR (KISA report centre for the PIPC), SG (PDPC).
- 13 records carry `held_reason` (uncertain) and must not be auto-published: GB Financial Ombudsman, California CRD, New York DHR, Colorado CCRD, Texas TWC, Illinois IDHR, CA CHRC, BR consumidor.gov.br, SG FIDReC, CN CAC, IN Data Protection Board, IN RBI ombudsman, AU OAIC.
- Two routes on file for: GB, US federal (three), California, New York, Colorado, Texas, Canada, Brazil, Singapore, India. In every case except US federal, the second route is a held record.
- No record names a private individual. Money appears in two records: Texas (civil penalties in the law, payable to the state) and SG FIDReC (S$150,000 adjudication limit, held).

## How the records were made
- Every quote was checked by script as an exact passage of the page text saved on the retrieval date (whitespace normalised). English translations (NO, BR, JP, KR, CN) are marked "translation: aipolicy".
- Law texts were read on official sites: legislation.gov.uk, fedlex.data.admin.ch, lovdata.no, govinfo.gov, capitol.texas.gov, leg.colorado.gov (bill summary), laws-lois.justice.gc.ca, planalto.gov.br, cac.gov.cn and npc.gov.cn.
- Authority names follow the platform's November snapshot (`api/data/snapshot-2026-11/*.json`) where it names them (ICO, FDPIC, FTC, OAIC, PDPC, ANPD, CAC and others); `data/institutions.json` was not found in the working copy. Other names are taken from the authority's own page.
- Rule used for holding: an equality, consumer or ombudsman route whose page does not mention automated decisions and for which no law text was read is held as an inference (same rule as Unia in batch 1). EEOC, CFPB and FTC are not held because the law text is quoted, but each note says the complaint page itself does not mention automated tools.

## Things that changed recently (check first)
- **UK:** Article 22 UK GDPR is replaced by Articles 22A to 22D (Data (Use and Access) Act 2025), and Article 77 is shown as omitted from 19 June 2026. The complaint right is now quoted from section 165 of the Data Protection Act 2018.
- **Colorado:** SB24-205 never applied in its first form. SB26-189 (signed May 2026) replaces it and takes effect on **1 January 2027**. The record quotes the bill summary and the Attorney General's rule-making page; the enacted text and who takes complaints under it were not confirmed.
- **California:** businesses must comply with the automated decision-making rules by **1 January 2027** (CPPA FAQ).
- **Texas:** HB 149 has applied since 1 January 2026; the Attorney General's site now has an "AI complaint form".
- **Canada:** an amendment to PIPEDA s. 11(1) (2026, c. 3, s. 390) is listed as not in force; the in-force wording is quoted.

## What is missing and why
- **Second publishable route** for almost every jurisdiction. Sector and equality pages rarely mention automated decisions, so those records are held. Switzerland, Norway, Japan, Korea, China, Australia and Illinois have one route only.
- **Australia:** all four official sites tried answered HTTP 403 (OAIC, Human Rights Commission, Ombudsman, AFCA). One held record with name and website only.
- **India:** the Data Protection Board site could not be reached and the law sites answered 403. Two held records. Whether the Board's complaint route is open yet (rules phased to May 2027 per the snapshot) is unknown.
- **China:** the law is quoted, but the complaint channel is not confirmed (www.12377.cn answered 403). Held.
- **Korea:** the article on automated decisions could not be read (law site is script-only); the record relies on the general reporting right as quoted by the report centre.
- **Illinois:** the law on AI in employment decisions could not be read (www.ilga.gov TLS failure). Held.
- **Norway:** the Discrimination Tribunal's site is script-only; no second route.
- **US federal:** ReportFraud.ftc.gov is script-only, so the FTC record has no outcomes. Regulation B (ecfr.gov) was not readable.
- **New York State:** the Attorney General's complaint page lists a category for AI and chatbots; seen, not turned into a record.
- **Thin fields everywhere:** cost (stated only for GB FOS, NY DHR, TX TWC, IL IDHR, all held), languages, lawyer needed, deadline (stated for GB ICO, EEOC, and held equality routes).
- **Licence or terms:** recorded only where the page read states them (ICO, legislation.gov.uk, ANPD, PPC, PDPC, NYC, RBI); otherwise "not recorded (terms page not read)".
- Blocked and unreadable hosts are listed in `../BLOCKED.md`.

## For the checker
- Records 05, 06, 07 (FTC, EEOC, CFPB): the link between the quoted law and the complaint route is our reading; see each `notes`.
- Record 12 (Colorado): future law, summary-level source, complaint route not confirmed for that law. Consider holding.
- Record 22 (Korea): the law is quoted from the report centre's page, not from an official law site.
- Record 23 (Singapore): quotes for channel and outcomes come from data embedded in the page source, not the visible text.
- Record 28 (Australia): the only quote is a table-of-contents heading.
- Records 09 and 26 have no source read at all (name and website only).
