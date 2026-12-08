# AI Remedy Database: deep research round 2 (8 Dec 2026)

Focus of this round: routes to a remedy (rights in law to an explanation, a human review or a challenge; complaint routes; compensation) in more countries. Outcomes were not researched this round (see "Outcomes").

Files: `deep-r2-remedy.jsonl` (31 records), `deep-r2-remedy-leads.jsonl` (27 leads), this note. Hosts that failed were added to `../BLOCKED.md` (13 lines added by this helper, marked "p3-remedy deep round 2").

## Counts
- Records: 31, all `record_kind` "remedy_route" (spec fields of docs/ACCOUNTABILITY-REMEDY.md; no outcome keys). Held (`held_reason`): 0. No private individual is named. No record states an allegation.
- By country: EU 11, United Kingdom 2, Chile 2, South Africa 2, Kenya 2, United States 2 (Minnesota, Colorado), Australia 1, Brazil 1, Nigeria 1, Switzerland 1, China 1, Uruguay 1, Argentina 1, Mexico 1, Canada (Quebec) 1, New Zealand 1. New countries for the dataset: AU, CL, BR, ZA, KE, NG, CH, UY, AR, MX, NZ (11); CN, CA, US, GB and EU had records before.
- By kind: human review 10, contest or object 7, complaint to an authority 5, compensation 2, right to an explanation 2, judicial remedy 1, administrative appeal (complaint to the organisation) 1, public reporting 1, transparency obligation 1, other (out-of-court dispute settlement) 1.
- Legal basis: quoted from the official text in 29; "named" in 1 (Colorado, summary level); "none stated" in 1 (New Zealand charter, a voluntary commitment).
- Formal status with its own quote: in force 11, adopted and not yet applicable 4 (EU product liability from 9 Dec 2026; Australia from 10 Dec 2026; Chile, two records, from 15 Oct 2027), not stated 16.
- Practical availability: procedure documented by the institution itself 5 (EDPS data protection complaint; EDPS AI Act complaint; DSA out-of-court bodies, European Commission page; UK ICO page on automated decisions; South Africa Information Regulator); not assessed 26. No evidence of use (numbers) was recorded in any record.
- Money: no amounts. Legal outcomes: none (routes only).
- Duplicates: none against the 28 existing mechanism records (existing.tsv), batch-1.jsonl, or the preview snapshot. Three records sit next to existing ones on purpose and say so in `notes`: EDPS AI Act complaint (named body for Article 85; existing AM-6A63B0FE has no named body), UK Article 22C and section 164A (existing AM-1E736801 is the ICO route in general), Quebec section 65.2 (public sector; existing AM-EC9F167E and AM-026F0BCB are the private-sector section 12.1). The where-to-turn dataset (separate dataset) already lists the national data protection authorities; this round did not repeat them.

## Blocks done
1. Exceptions first, dates within 60 days or status still moving (8 records): EU Consumer Credit Directive Art. 18(8) (applied from 20 Nov 2026); EU Platform Work Directive Arts. 11 and 18 (transposition deadline 2 Dec 2026); EU Product Liability Directive Art. 5 (products placed on the market after 9 Dec 2026); Australia APP 1.7 to 1.9 (commences 10 Dec 2026); Chile Ley 21.719 Arts. 8 bis and 41 (entry into force moved on 23 Nov 2026 from 1 Dec 2026 to 15 Oct 2027); Colorado SB26-189 (Attorney General rules due by 1 Jan 2027).
2. 2026 (3 records): UK Article 22C (in force 5 Feb 2026), UK section 164A (in force 19 Jun 2026), EDPS complaint route under the AI Act.
3. 2025 (2 records): Mexico's new federal data protection law (published 20 Mar 2025), Minnesota section 325M.14.
4. Exceptions first, older law still applying today (18 records): DSA Arts. 20 and 21; Regulation (EU) 2018/1725 Arts. 24 and 63; AI Act Arts. 87 and 110; Brazil LGPD Art. 20; South Africa POPIA ss. 71 and 74; Kenya ss. 35 and 56/65; Nigeria s. 37; Switzerland FADP Art. 21; China PIPL Art. 24; Uruguay Art. 16; Argentina Art. 20; Quebec s. 65.2; New Zealand Algorithm Charter.

## Complete back to
- Routes in law (this round's focus): NOT complete for any period. Countries with a law on automated decisions that were tried and could not be read are in the leads file (France, Philippines, Uganda, Türkiye, Korea, Ecuador, Peru, Indonesia, Mauritius, Ghana, Rwanda, Connecticut); many more were not tried (EU Member States' own laws, Japan, India, Singapore, Gulf states, most US states, other Canadian provinces, most of Africa and Latin America).
- Outcomes: unchanged from batch 1. No "complete back to" date; charts over time must not use this dataset to show a trend.

## Outcomes
- None added. The table has no outcome columns (see batch-1.md, "Record shape"), and the task for this round was routes. Sources for open schemes were tried again and failed again (www.servicesaustralia.gov.au, www.art.gov.au: connection errors).

## Things the checker should look at first
- Chile: the entry-into-force date. The consolidated text of Ley Chile shows the first transitional article amended by "Ley 21855 Art. Único N° 2 D.O. 23.11.2026" to "15 de octubre de 2027", and the service alert "Entra en vigencia el 15-OCT-2027". Ley 21855 itself was not opened. Any other record on the platform that says Chile's law is in force since 1 December 2026 needs the same correction.
- EU Platform Work Directive (2 records): formal status "in force" rests on the transposition deadline having passed; national transposition was not checked.
- Australia APP 1.7: status changes to "in force" on 10 Dec 2026. The formal status quote is taken from a three-column table and is joined with " … ".
- EU AI Act records (Arts. 85/EDPS, 87, 110): quoted from the consolidated text of 27 July 2026 (documentation tool, no legal effect). Application dates were not quoted because the Act was amended in 2026; formal status is "not stated".
- UK Article 22C: the ICO page used for the practical procedure still describes the former Article 22 wording.
- Colorado: summary-level source (the legislature's bill page); enacted text not read. Consider holding if the rule is "official text only".
- Brazil Art. 20: classed "human review" as the closest kind, although the current wording no longer says the review is done by a natural person (said in the summary and notes).
- Kind of body: for rights exercised against the organisation itself, `institution_status` is "kind_only" and `institution_name` holds the designation in the law's words ("the controller", "the creditor"), never a named institution.
- Gazette PDFs (South Africa, Kenya, Nigeria) print margin numbers or marginal notes inside sentences; quotes there are shorter passages, and split quotes are joined with " … ".

## How the records were made
- Every source was fetched on 8 Dec 2026 and saved as text; every quote in every record (legal basis, institution, formal status, practice, sectors, each stated item, extra quotes) was checked by script as an exact passage of the saved text (Unicode and whitespace normalised; parts of a split quote checked one by one). The script refuses to write the file if one quote fails; a deliberately wrong quote was used to test it.
- Our titles and summaries were checked by script for advice wording ("you", "your", "should", "is entitled", "will get", "will receive", "guaranteed").
- Non-English quotes (Spanish, Portuguese, Chinese) are kept in the original; English is in `translation`, marked "translation: aipolicy". The Swiss text is Fedlex's own English version, which has no legal force (said in the source title and notes).
- `event_date` (extra key) is the date the route starts or started to apply, where a source states it; `date_key` and `status_as_of` are the check date, as the spec requires. `sources[].all_quotes` lists every passage taken from that source.
- Licences or terms of the sources were not recorded this round (terms pages not read).

## Sources read (31 documents in records, 2 more read as leads)
publications.europa.eu (Directives (EU) 2023/2225, 2024/2831, 2024/2853, 2020/1828; Regulations (EU) 2022/2065, 2018/1725; AI Act consolidated 27.7.2026), www.edps.europa.eu (2 pages), digital-strategy.ec.europa.eu, www.legislation.gov.uk (4 pages), ico.org.uk, www.legislation.gov.au (amending Act PDF and title API), www.leychile.cl and nuevo.leychile.cl (XML and JSON of Ley 21.719), www.planalto.gov.br, www.gov.za, inforegulator.org.za, www.odpc.go.ke, ndpc.gov.ng, fedlex.data.admin.ch, www.npc.gov.cn, www.impo.com.uy, www.argentina.gob.ar, www.diputados.gob.mx, www.legisquebec.gouv.qc.ca, www.revisor.mn.gov, leg.colorado.gov, data.govt.nz, www.privacy.org.nz (read, lead only), www.justice.govt.nz (read, lead only).

## Could not be reached or read
See `../BLOCKED.md` (lines dated 2026-12-08) and the `why_not_a_record` field of each lead.

## Next round (in this order)
1. Re-check on or after 10 Dec 2026: Australia APP 1.7 (in force), EU product liability (applies), Colorado rules (1 Jan 2027).
2. Leads with a law already identified: France CRPA L311-3-1, Council of Europe convention Arts. 14 and 15, Korea PIPA Art. 37-2 and the AI framework act, Türkiye, Philippines, Uganda, Ecuador, Peru, Indonesia, Mauritius, Ghana, Rwanda, Connecticut; the practical pages for Brazil (ANPD), Kenya, Nigeria, Chile (Agency) and the EU national authorities' pages on automated decisions.
3. Not yet tried: laws of EU Member States that add to GDPR Art. 22 (for example Germany, Netherlands, Spain, Hungary), other US states with profiling rights, other Canadian provinces, Japan, India, Singapore, Gulf states, further African and Latin American data protection laws; ombudsmen and tribunals that publish findings on automated decisions (rule REM-5).
4. Outcomes (batch-1 plan, steps 1 to 3) once the table can hold them: Robodebt payments, Dutch childcare benefits and DUO figures, then the pool in existing.tsv.
