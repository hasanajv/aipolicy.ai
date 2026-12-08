# AI Enforcement & Litigation Tracker (Europe): deep research round 2 (8 Dec 2026)

Files: deep-r2-enforcement-europe.jsonl (26 records), deep-r2-enforcement-europe-leads.jsonl (16 lines: leads, read-and-excluded items, and items already covered by the Incident Map).

## Counts
- Records: 26. By block: 2026-Q4 3, 2026-Q3 2, 2026-Q2 5, 2025-Q4 8, 2025-Q3 1, 2025-Q2 7.
- By country: Italy 8, Germany 6, Spain 6, EU 3, Ireland 1, United Kingdom 1, Netherlands 1.
- By status: final decision 14, under appeal (court says "not final") 3, investigation 4, preliminary finding (interim measures) 2, settled with commitments 1, closed without finding 1, pending court case 1.
- With money or a legal outcome (checker re-opens 100%): 21. The other 5 are open investigations, a request for information and one pending court case.
- Held for the owner (held_reason set): 1 (AEPD sanction of a private individual over AI-manipulated images: the respondent is a private person and minors appear to be affected).
- No record repeats a published Incident Map case or a batch-1 record. Related but different actions are named in each record's notes (Meta AI training, DeepSeek, Grok).

## Sources read (official sites only)
- Italy, Garante: the "Intelligenza artificiale" topic listing, all 12 pages (back to January 2024); every decision and press release of 2025 and 2026 on it was opened.
- Spain, AEPD: the legal-criteria feed (May 2025 to Nov 2026, all items) and seven resolution PDFs.
- Ireland, DPC: news list (only 31 different items could be read; pages repeat).
- France, CNIL: sanctions list, 2025 and 2026 tables (2026 table on the page ends 2 April 2026). No AI, biometric or algorithm matter is named in them.
- Netherlands, AP: news list pages 0 to 14 (about October 2025 to December 2026).
- Germany: Hamburg authority press releases; Cologne Higher Regional Court and Cologne Regional Court (NRWE database); Munich Regional Court I press releases 2026 nos. 1 to 22 and 2025 nos. 8 and 11.
- UK: ICO enforcement list and news list in full through the site's own search interface (enforcement 2023 to 4 Dec 2026; news 2024 to 2026); National Archives Find Case Law for one judgment.
- EU: Commission press corner search and document interface (2025 and 2026, ten search terms); Court of Justice press release 155/26.
- Italy, AGCM: four press releases found through a search limited to agcm.it.

## Blocks
- Exceptions first: open matters whose status can change were recorded or re-checked: Commission v Meta (WhatsApp, interim measures), Commission v Google (AI content), CJEU C-250/25 (judgment pending), AGCM v Suno, AGCM v Meta, DPC inquiry into Grok training, Garante request to the Salesian schools, and three German judgments that are not final. No date in the next 60 days was found in these sources.
- 2026 (Jan to Dec) and 2025: done for the listings named above. NOT done for the authorities and courts named under "Next round".

## Complete back to
- For the listings read: Garante AI topic listing, AEPD legal-criteria feed, CNIL sanctions list, ICO enforcement list, Commission press corner (AI terms): complete back to 1 January 2025.
- For the dataset as a whole (Europe): no date can be given yet. Most national authorities and nearly all national courts were not read systematically. Charts over time should not use this file to show a trend.

## Next round (in this order)
1. Re-check open matters: CJEU C-250/25 judgment; Commission cases AT.41034 and AT.40983; AGCM A576 and CV278; appeals in the three Munich and Cologne cases; decision dates of the AEPD resolutions against Aena and FC Barcelona (the PDFs carry no date); the full AEPD resolution against Universitat Internacional Valenciana.
2. Authorities not read this round: German federal and other state authorities (BfDI, Berlin, Bavaria, Baden-Württemberg, NRW), Austria (DSB, BVwG), Belgium, Denmark, Norway, Sweden (decision lists load by script or could not be listed), Finland, Poland, Greece, Hungary, Portugal, Luxembourg and the rest of the EU/EEA; EDPB register; EDPS; UK Ofcom (host refused earlier) and CMA; national consumer and market surveillance authorities other than AGCM.
3. Courts: OLG Hamburg, LG Hamburg, OLG Schleswig, French administrative courts and Conseil d'État, Dutch courts, UK tribunals, ECHR (HUDOC). Leads are in the leads file.
4. Garante: other topic listings (facial recognition, biometrics, deepfake, work), since the AI topic tag does not carry every AI decision (the Clothoff order is not on it).
5. Then 2024 and earlier, one year per block.

## Limits the checker should know
- Pages were fetched directly and read as text; long decisions were read in the operative part and the passages quoted, not line by line.
- Every quote was compared by script with the fetched text: 136 of 140 matched exactly; the other 4 (Munich press releases, AGCM) were confirmed by a second text search of the page.
- Dates: several records use the press release or publication date, or the opening date, as main_date because the decision itself is undated; each such record says so in notes.
- Status mapping: interim measures are "preliminary_finding"; commitments are "settled"; a pending court case is "complaint"; "not final" court rulings are "under_appeal" although an appeal is not confirmed.
- Party names anonymised by a court or authority were left anonymised.
- Three German records and the Commission records rest on press releases; full texts are listed in the leads file.

## Could not be reached or read
- No new blocked host this round. www.edpb.europa.eu news pages after the first still return the first page (already in ../BLOCKED.md).
- Not blocks: www.agcm.it press list address returned 404 (wrong address; en.agcm.it list shows only the newest items); imy.se, datatilsynet.no and datatilsynet.dk decision lists gave no readable item list with a plain request; dataprotection.ie news pages repeat.
