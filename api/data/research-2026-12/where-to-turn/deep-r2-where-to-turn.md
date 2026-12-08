# Where to turn, deep research round 2: coverage note

Focus: complaint and help routes for AI harms in more jurisdictions, from official pages. Retrieved 8 December 2026.
Files: `deep-r2-where-to-turn.jsonl` (21 records, ids `wtt-2026-12-r2-01` to `-21`, same keys as batches 1 and 2 plus `block` and `review_status`), `deep-r2-where-to-turn-leads.jsonl` (15 leads, not records).

## Counts
- 21 records: 19 fit the dataset and carry `review_status: "not yet reviewed by a person"`; 2 carry `held_reason` (New Zealand, Peru) and must not be published.
- New jurisdictions (no record before): Liechtenstein, Jersey, Guernsey, Uruguay, Kenya, Nigeria, South Africa, Quebec (first Canadian province), nine German states; held: New Zealand, Peru.
- New kind of route: complaints under the EU AI Act (Article 85): the European Commission's AI Act Complaints Tool (EU level) and Germany's central point for complaints at the Bundesnetzagentur.
- Germany now has publishable routes (10 records); in batch 1 its only record was held.
- No record names a private individual. No allegation is recorded. Money appears in two records: Liechtenstein (fee of up to CHF 500 an hour, only for abusive complaints) and Kenya (compensation order as a possible remedy, no amount).

## Blocks done (newest and exceptions first)
1. **In force today, AI Act complaint routes** (2 records): EU AI Office tool; Germany, Bundesnetzagentur.
2. **In force today, data protection routes in jurisdictions not covered before** (10 records): LI, JE, GG, CA-Quebec, UY, KE, NG, ZA; held: NZ, PE.
3. **In force today, German state data protection authorities** (9 records): North Rhine-Westphalia, Hesse, Lower Saxony, Rhineland-Palatinate, Baden-Württemberg, Bavaria (private sector office), Berlin, Schleswig-Holstein, Hamburg.

Stopped at the end of block 3. Complete back to: not applicable in the usual sense (this dataset describes routes as they stand today, not events over time); every record describes the route as published on 8 December 2026. Dated items seen: Chile's new data protection regime (text updated 1 December 2026, a lead), Colorado and California duties from 1 January 2027 (already in batch 2, not re-read this round).

## How the records were made
- Every page was opened and saved on the retrieval date. Every quote in the file, including each part of a quote joined with "[…]", was checked by script as an exact passage of the saved page text (whitespace normalised): 0 misses.
- Law texts read on official sites: EU Publications Office (GDPR; AI Act as first published), jerseylaw.je (both Jersey laws), legisquebec.gouv.qc.ca, impo.com.uy, the gazetted Acts on odpc.go.ke and ndpc.gov.ng, the Act on inforegulator.org.za.
- Non-English quotes (German, French, Spanish) carry an English translation marked "translation: aipolicy". GDPR and AI Act quotes are the official English text.
- Cost: where the authority's page is silent, EU and EEA data protection records say so and quote GDPR Art. 57(3), as in batch 1. Berlin, Liechtenstein, Kenya and the Bundesnetzagentur state the cost themselves.
- Holding rule as in batch 2: a route with no legal basis quoted and no mention of automated decisions on the page is held (NZ, PE).

## Points for the checker
- Guernsey (r2-13): the law text was not readable; sections 24 and 68 are quoted from the authority's own pages. The formal title of the law is from general knowledge.
- Bavaria (r2-08): the office's remit (private sector only) is not stated on the complaint page; see the note. The sub-national label should be confirmed.
- Baden-Württemberg (r2-07) and Hamburg (r2-11) are thin: entry pages to forms.
- Kenya (r2-17), Nigeria (r2-18), South Africa (r2-19): quotes are cut into parts because the printed pages carry marginal notes or line numbers. Kenya's Act is the 2019 gazetted text; later amendments were not checked. Nigeria's complaint platform address was not confirmed.
- Jersey, Quebec, Kenya: "lawyer not needed" is our reading; each note says so.
- AI Act records: Article 85 is quoted from the text as first published; the consolidated version on EUR-Lex was not readable today. The German act (KI-MIG) is cited as the authority's page cites it; its text was not read.
- German state records: the pages do not mention automated decisions; the link to Article 22 is the general GDPR complaint right, as in batch 1.

## Sources read (main)
digital-strategy.ec.europa.eu, ai-act-service-desk.ec.europa.eu, publications.europa.eu, bundesnetzagentur.de, ldi.nrw.de, datenschutz.hessen.de, lfd.niedersachsen.de, datenschutz.rlp.de, baden-wuerttemberg.datenschutz.de, lda.bayern.de, datenschutz-berlin.de, datenschutzzentrum.de, datenschutz-hamburg.de, datenschutzstelle.li, jerseyoic.org, jerseylaw.je, odpa.gg, cai.gouv.qc.ca, legisquebec.gouv.qc.ca, gub.uy, impo.com.uy, odpc.go.ke, ndpc.gov.ng, inforegulator.org.za, privacy.org.nz, gob.pe, inforights.im, bank.lv. Web search was used only to find addresses.

## Unreachable or unreadable (details in `../BLOCKED.md`)
New: www.kvkk.gov.tr, www.sic.gov.co, pdps.ge, privacy.gov.ph, www.pdpc.or.th, www.gov.il, www.difc.com, www.guernseylegalresources.gg, www.legislation.govt.nz, new.kenyalaw.org, www.agenciadatospersonales.cl (guessed address). Retried and still closed: tietosuoja.fi, vdai.lrv.lt, uodo.gov.pl, cpdp.bg, www.oaic.gov.au, eur-lex.europa.eu. Script-only: odpc.go.ke complaint page, pcpd.org.hk, bcn.cl.

## Next round
- Exception first: Chile (new regime from 1 December 2026; confirm from the agency and the law text); Colorado and California on 1 January 2027 (re-read the held and passed batch 2 records after that date).
- National AI Act complaint points in the other 26 member states (only DE and SI on file).
- Remaining German states (Bavaria public sector, Brandenburg, Bremen, Mecklenburg-Vorpommern, Saarland, Saxony, Saxony-Anhalt, Thuringia) and the federal commissioner (held in batch 1).
- Jurisdictions with a lead but no record: Isle of Man, Iceland, Cyprus (site now reachable), Serbia, Malaysia, Hong Kong, Chile; not reached: Turkey, Colombia, Georgia, Philippines, Thailand, Israel, DIFC, Argentina, Mexico.
- Second routes (equality, consumer, ombudsman) for the new jurisdictions; none was researched this round. Other Canadian provinces and US states.
- Law texts to read to release held records: New Zealand Privacy Act 2020, Peru Ley 29733.
