# Where to turn, batch 1: coverage note

Scope: the 27 EU member states and the EU level (EDPS). Retrieved 7 December 2026. File: `batch-1.jsonl`, 31 records.

## What was covered
- All 28 jurisdictions have at least one record (a data protection route).
- 22 records are ready for the independent check: EU (2), AT, HR, CZ, DK, EE, FR, GR, IE, IT, LV, LU, MT, NL, PT, RO, SK, SI (2), ES, SE.
- 9 records carry `held_reason` (uncertain) and must not be auto-published: BE (2), DE, HU, BG, CY, FI, LT, PL.
- Three jurisdictions have two routes: EU (EDPS data protection + EDPS under the AI Act), Slovenia (data protection + AI Act prohibited practices), Belgium (data protection + Unia, held).

## How the records were made
- Every quote in the file was checked by script as an exact passage of the page text saved on the retrieval date (whitespace normalised). English translations are marked "translation: aipolicy".
- Legal basis for the data protection routes: GDPR Articles 22(1) and 77(1), quoted from the English text at the EU Publications Office (EUR-Lex itself did not answer; see BLOCKED.md). EDPS: Regulation 2018/1725 Articles 24 and 63. AI Act routes: Article 85.
- Cost: where the authority's page says nothing, the record says "free of charge under GDPR Art. 57(3)" and quotes the law, and says the authority's page does not state it. Austria and Slovakia state the cost themselves.
- Fields with no support are "not stated". Deadline to complain is stated only for the EDPS (2 years) and Austria (1 year / 3 years).
- Authority names: `data/institutions.json` named in the prompt was not found in the working copy. Names follow the platform's November snapshot (`api/data/snapshot-2026-11/europe.json`) where it has them, otherwise the authority's own site or the EDPB members list.

## What is missing and why
- **Second route for 25 of 28 jurisdictions.** The target is two routes each (data protection plus a sector or equality route). Time went to reading 28 data protection pages; equality-body pages tried by guessed address mostly returned 404 (France, Netherlands, Austria, Sweden) or did not answer (Germany). Ireland (Workplace Relations Commission) and Denmark (Ligebehandlingsnævnet) were reached but not read far enough to support a record. Next round.
- **Five authorities unreachable** (BG, CY, FI, LT, PL): record holds only the name and website from the EDPB members list; held.
- **Belgium:** the authority's page says complaint intake is temporarily suspended while it updates its procedures; no reopening date. Held; re-check.
- **Germany:** only the federal commissioner's contact page was read. The 16 state authorities, which handle most complaints, are not covered. Held.
- **Hungary:** the two procedure pages (report / application) were not read. Held.
- **Sub-national authorities** not covered: German states, Catalonia and the Basque Country (Spain).
- **AI Act complaint routes** at national level: only Slovenia. The other member states' market surveillance authorities were not researched.
- **Thin fields:** languages (stated for AT, FR, GR, MT, NL only), lawyer needed (DK, IT, LU, NL only), deadline (EU, AT only), channel missing for IE and RO.
- **Licence or terms** of each source site were not read; recorded as such in every source entry.

## For the checker
- Records 7 (DK) and 11 (GR) contain a reading that goes slightly beyond the quote (lawyer not needed; Greek as portal language); each says so in `notes`. Records 14 (IT) and 18 (NL) read "no lawyer needed" from a sentence saying the person can complain personally or authorise a lawyer.
- Record 26 (Unia) is an inference that an equality body is a route for automated decisions; the page does not mention algorithms.
