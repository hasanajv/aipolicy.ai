# Duties on the state: release 1 content report

Candidate content, 1 December 2026. Nothing here is published; the public switch stays off until the release is approved (CLAUDE.md rule 1). Information, not legal advice.

Files in this folder: `duties.json` (sd_duties and sd_units), `delivery.json` (sd_delivery with sd_searches rows inside each row), `search-places.json` (sd_search_places), `verify.json` (second-pass verdicts), `SOURCES.md`, this report.

## 1. Counts

### Duties per law and type

| Law | Duties | authority_designation | guidance | implementing_rules | institution_setup | other | plan_or_strategy | register_or_publication | report_or_review | sandbox_or_facility | With a dated or computed deadline | No deadline stated |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| EU AI Act | 54 | 6 | 13 | 8 | 3 | 4 | 0 | 5 | 14 | 1 | 18 | 35 |
| Italy Law 132/2025 | 15 | 0 | 0 | 11 | 0 | 0 | 1 | 0 | 1 | 2 | 5 | 10 |
| Korea AI Basic Act | 7 | 0 | 1 | 2 | 1 | 0 | 1 | 1 | 0 | 1 | 0 | 7 |
| Colorado SB 26-189 | 3 | 0 | 0 | 2 | 0 | 0 | 0 | 0 | 1 | 0 | 3 | 0 |
| California SB 53 | 7 | 0 | 0 | 0 | 1 | 2 | 0 | 0 | 4 | 0 | 4 | 3 |
| Texas HB 149 | 5 | 0 | 0 | 1 | 1 | 1 | 0 | 0 | 1 | 1 | 1 | 4 |
| **Total** | **91** | 6 | 14 | 24 | 6 | 7 | 2 | 6 | 21 | 5 | 31 | 59 |

One EU duty (Article 57(16)) has a relative deadline with no computable date, so it is in neither of the last two columns.

The design estimated 31 to 50 duties. The coding gives 91, because every undated duty that meets the inclusion rule was coded (59 of the 91 have no deadline stated). EU AI Act: 42 Union-level duties and 12 Member-State duties.

### Delivery rows per law and status (tracked units)

Status counts count units, not duties. Rows for the ten EU Member-State duties that are listed but not tracked in release 1 (270 rows, all "not_assessed") are shown in their own line and are not added to the tracked counts.

| Law | Tracked units | done | done_after_deadline | partly | no_official_notice_found | not_yet_due | not_assessed |
|---|---|---|---|---|---|---|---|
| EU AI Act: Union-level duties | 42 | 7 | 1 | 5 | 11 | 10 | 8 |
| EU AI Act: Article 70 x 27 Member States | 27 | 3 | 3 | 18 | 3 | 0 | 0 |
| EU AI Act: Article 77 x 27 Member States | 27 | 3 | 1 | 0 | 0 | 0 | 23 |
| Italy Law 132/2025 | 15 | 1 | 0 | 2 | 0 | 0 | 12 |
| Korea AI Basic Act | 7 | 1 | 0 | 0 | 0 | 0 | 6 |
| Colorado SB 26-189 | 3 | 2 | 0 | 0 | 0 | 1 | 0 |
| California SB 53 | 7 | 1 | 0 | 0 | 0 | 3 | 3 |
| Texas HB 149 | 5 | 1 | 0 | 0 | 0 | 0 | 4 |
| **Total tracked** | 133 | 19 | 5 | 25 | 14 | 14 | 56 |
| EU AI Act: ten other Member-State duties x 27 (listed, not tracked) | 270 | 0 | 0 | 0 | 0 | 0 | 270 |

Second pass (`verify.json`): delivery evidence {"confirmed": 47, "not_found": 2}; duty quotations {"confirmed": 91}. Rows with needs_person_review: 73.

## 2. The rows a person should read first: the 54 Member-State rows

Both duties are read from the consolidated text of 27 July 2026; neither date was moved by Regulation (EU) 2026/1744. "EC list" is the European Commission's list of single points of contact, page last updated 25 November 2026, read 1 December 2026. An asterisk in the EC list means, in the Commission's words, "the national designation decision is still pending final adoption".

### Article 70: authorities designated and contact point published (deadline 2 August 2025)

| Unit | Status | Date | Evidence publisher | EC list entry on 1 Dec 2026 | Second pass |
|---|---|---|---|---|---|
| Austria (AT) | no_official_notice_found | - | - | - | - |
| Belgium (BE) | no_official_notice_found | - | - | - | - |
| Bulgaria (BG) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | * Комисия за регулиране на съобщенията (КРС) / Communications Regulation Commission | confirmed |
| Croatia (HR) | no_official_notice_found | - | - | - | - |
| Cyprus (CY) | done | 2025-01-22 | Republic of Cyprus, Deputy Ministry of Research, Innovation and Digital Policy | * ΕΠΙΤΡΟΠΟΣ ΕΠΙΚΟΙΝΩΝΙΩΝ / Commissioner of Communications | confirmed |
| Czech Republic (CZ) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | * Český telekomunikační úřad / Czech Telecommunication Office | confirmed |
| Denmark (DK) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | Digitaliseringsstyrels / Agency for Digital Government | confirmed |
| Estonia (EE) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | * Tarbijakaitse ja Tehnilise Järelevalve Amet / Consumer Protection and Technical Regulatory Authority | confirmed |
| Finland (FI) | done_after_deadline | 2025-12-22 | Finlex (Ministry of Justice of Finland), open data service | Traficom / Transport and Communications Agency | confirmed |
| France (FR) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | * Direction générale de la concurrence, de la consommation et de la répression des fraudes (DGCCRF) / Directorate General for Competition Policy, Consumer Affairs and Fraud Control | confirmed |
| Germany (DE) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | Bundesnetzagentur / Federal Network Agency | confirmed |
| Greece (GR) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | Αρχή Προστασίας Δεδομένων Προσωπικού Χαρακτήρα / Hellenic Data Protection Authority | confirmed |
| Hungary (HU) | done_after_deadline | 2025-10-31 | Nemzeti Jogszabálytár (National Legislation Database of Hungary) | Tudományos és Technológiai Minisztérium / Ministry of Science and Technology | confirmed |
| Ireland (IE) | done | 2025-07-29 | Office of the Attorney General of Ireland (electronic Irish Statute Book) | Oifig IS na hÉireann / AI Office of Ireland | confirmed |
| Italy (IT) | done_after_deadline | 2025-09-25 | Normattiva (official consolidated text of Italian legislation) | Agenzia per la cybersicurezza nazionale / National Cybersecurity Agency | not_found (confirmed_in_saved_text) |
| Latvia (LV) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | Patērētāju tiesību aizsardzības centrs / Consumer Rights Protection Centre | confirmed |
| Lithuania (LT) | done | - | European Commission (AI Act Service Desk) | Lietuvos Respublikos ryšių reguliavimo tarnyba / Communications Regulatory Authority of the Republic of Lithuania | confirmed |
| Luxembourg (LU) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | * Commission nationale pour la protection des données / National Commission for Data Protection | confirmed |
| Malta (MT) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | L-Awtorità Maltija għall-Innovazzjoni Diġitali / Malta Digital Innovation Authority (MDIA) | confirmed |
| Netherlands (NL) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | * Rijksinspectie Digitale Infrastructuur / Dutch Authority for Digital Infrastructure | confirmed |
| Poland (PL) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | Komisja Rozwoju i Bezpieczeństwa Sztucznej Inteligencji (KRiBSI) / Commission for the Development and Security of Artificial Intelligence | confirmed |
| Portugal (PT) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | * ANACOM / National Regulatory Authority for Communications | confirmed |
| Romania (RO) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | * ANCOM / National Authority for Management and Regulation in Communications of Romania | confirmed |
| Slovakia (SK) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | Ministerstvo investícií, regionálneho rozvoja a informatizácie Slovenskej republiky (MIRRI) / Ministry of Investment, Regional Development and Informatics | confirmed |
| Slovenia (SI) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | Agencija za komunikacijska omrežja in storitve Republike Slovenije (AKOS) / Agency for Communication Networks and Services of the Republic of Slovenia | confirmed |
| Spain (ES) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | * Agencia Española de Supervisión de Inteligencia Artificial / Spanish Artificial Intelligence Surveillance Agency | confirmed |
| Sweden (SE) | partly | - | European Commission (Directorate-General for Communications Networks, Content and Technology) | * Post- och telestyrelsen / The Swedish Post and Telecom Authority | confirmed |

How to read the Article 70 statuses:

- **done / done_after_deadline** (6 rows: Cyprus, Ireland, Lithuania; Finland, Hungary, Italy): an official source read by aipolicy shows the notifying authority, the market surveillance authority and the single point of contact. For Finland, Hungary and Italy the date is the date of the national act, which is after 2 August 2025. For Lithuania the source is the European Commission's own statement and no date was established.
- **partly** (18 rows): the only evidence is the EC list entry. Eight are listed without an asterisk (Denmark, Germany, Greece, Latvia, Malta, Poland, Slovakia, Slovenia) and ten with an asterisk (Bulgaria, Czech Republic, Estonia, France, Luxembourg, Netherlands, Portugal, Romania, Spain, Sweden); the part_note of each row says which. "Partly" here says what aipolicy could evidence, not what the Member State did: several of these states have national acts that were not opened in release 1 (leads: Denmark Act No 467 of 2025, Slovenia's implementing act of November 2025, Poland's Act on AI systems of 2026, Malta, Latvia).
- **no_official_notice_found** (3 rows: Austria, Belgium, Croatia): the EC list shows "-". The national gazettes were not searched. These three sentences are the ones most worth a person's check before publication.
- Cyprus: the Cypriot government announcement says the designation was decided on 22 January 2025 and notified; the EC list marks Cyprus with an asterisk. The row is "done" on the national source and carries a note; a person should decide.
- Germany: the EC list names the Bundesnetzagentur without an asterisk, while the agency's own page says it "soll" (is to) take the role. The row is "partly" and quotes both.

### Article 77: list of fundamental-rights authorities published and notified (deadline 2 November 2024)

| Unit | Status | Date | Evidence publisher | Second pass |
|---|---|---|---|---|
| Austria (AT) | done | - | Republic of Austria, Federal Chancellery (Digital Austria) | confirmed |
| Belgium (BE) | done | - | European Commission (AI Act Service Desk) | confirmed |
| Bulgaria (BG) | not_assessed | - | - | - |
| Croatia (HR) | not_assessed | - | - | - |
| Cyprus (CY) | not_assessed | - | - | - |
| Czech Republic (CZ) | not_assessed | - | - | - |
| Denmark (DK) | not_assessed | - | - | - |
| Estonia (EE) | not_assessed | - | - | - |
| Finland (FI) | not_assessed | - | - | - |
| France (FR) | not_assessed | - | - | - |
| Germany (DE) | not_assessed | - | - | - |
| Greece (GR) | not_assessed | - | - | - |
| Hungary (HU) | not_assessed | - | - | - |
| Ireland (IE) | done | 2024-10-31 | Government of Ireland, Department of Enterprise, Trade and Employment | confirmed |
| Italy (IT) | not_assessed | - | - | - |
| Latvia (LV) | not_assessed | - | - | - |
| Lithuania (LT) | not_assessed | - | - | - |
| Luxembourg (LU) | not_assessed | - | - | - |
| Malta (MT) | not_assessed | - | - | - |
| Netherlands (NL) | done_after_deadline | 2024-11-19 | Government of the Netherlands (Rijksoverheid.nl) | confirmed |
| Poland (PL) | not_assessed | - | - | - |
| Portugal (PT) | not_assessed | - | - | - |
| Romania (RO) | not_assessed | - | - | - |
| Slovakia (SK) | not_assessed | - | - | - |
| Slovenia (SI) | not_assessed | - | - | - |
| Spain (ES) | not_assessed | - | - | - |
| Sweden (SE) | not_assessed | - | - | - |

How to read the Article 77 statuses:

- Only 4 of 27 units have a status with evidence (Ireland, Netherlands, Austria, Belgium). The other 23 are **not_assessed**, on purpose: the European Commission's consolidated list page was served to a program without the list, and no national page was read. No "no official notice found" sentence is made for any of the 23, because the one required place could not be read.
- Netherlands is "done_after_deadline" on the date of the Rijksoverheid document (19 November 2024). If the list was made public earlier by another official route, the status changes to "done"; a person should check.
- Austria and Belgium are "done" without a date (see open question 1).

## 3. All other tracked rows with a status other than not_assessed or not_yet_due

| Duty | Article | Unit | Status | Deadline | Date | Second pass |
|---|---|---|---|---|---|---|
| SD-eu-ai-act-002 | Article 4(2) | the Commission | no_official_notice_found | none stated | - | - |
| SD-eu-ai-act-003 | Article 4(3) | the Board | no_official_notice_found | none stated | - | - |
| SD-eu-ai-act-004 | Article 5(6) | the Commission | no_official_notice_found | none stated | - | - |
| SD-eu-ai-act-005 | Article 5(7) | the Commission | no_official_notice_found | none stated | - | - |
| SD-eu-ai-act-006 | Article 6(5) | the Commission | partly | 2026-02-02 | - | confirmed |
| SD-eu-ai-act-007 | Article 11(1) | the Commission | no_official_notice_found | none stated | - | - |
| SD-eu-ai-act-009 | Article 27(5) | the AI Office | no_official_notice_found | none stated | - | - |
| SD-eu-ai-act-012 | Article 40(2) | the Commission | done | none stated | 2025 | confirmed |
| SD-eu-ai-act-013 | Article 52(6) | the Commission | no_official_notice_found | none stated | - | - |
| SD-eu-ai-act-014 | Article 56(6) | the Commission | done | none stated | 2025-08-01 | confirmed |
| SD-eu-ai-act-015 | Article 56(9) | the AI Office | done_after_deadline | 2025-05-02 | 2025-07-10 | confirmed |
| SD-eu-ai-act-020 | Article 58(1) | the Commission | partly | none stated | - | confirmed |
| SD-eu-ai-act-022 | Article 62(3), point (b) | the AI Office | done | none stated | - | confirmed |
| SD-eu-ai-act-023 | Article 63(1) | the Commission | no_official_notice_found | none stated | - | - |
| SD-eu-ai-act-025 | Article 65(5) | The designated representatives of the Me | no_official_notice_found | none stated | - | - |
| SD-eu-ai-act-027 | Article 67(3) | the Commission | done | none stated | - | confirmed |
| SD-eu-ai-act-028 | Article 68(1) | the Commission | done | none stated | 2025 | confirmed |
| SD-eu-ai-act-030 | Article 70(2) | The Commission | done | none stated | - | confirmed |
| SD-eu-ai-act-032 | Article 71(1) | The Commission | no_official_notice_found | none stated | - | - |
| SD-eu-ai-act-034 | Article 73(7) | The Commission | partly | 2025-08-02 | - | confirmed |
| SD-eu-ai-act-037 | Article 84(1) | The Commission | no_official_notice_found | none stated | - | - |
| SD-eu-ai-act-039 | Article 96(1), points (a) to (f) | The Commission | partly | none stated | - | confirmed |
| SD-eu-ai-act-047 | Article 112(1) | The Commission | done | none stated | 2026-05-22 | confirmed |
| SD-eu-ai-act-053 | Article 112(11) | the AI Office | partly | none stated | - | confirmed |
| SD-it-l132-2025-007 | Article 12(2) | Ministro del lavoro e delle politiche so | done | 2026-01-08 | 2025-12-15 | confirmed |
| SD-it-l132-2025-014 | Article 24(1) | Il Governo | partly | 2026-10-10 | - | confirmed |
| SD-it-l132-2025-015 | Article 24(3) | Il Governo | partly | 2026-10-10 | - | confirmed |
| SD-kr-ai-basic-act-007 | Article 7(14); also Articles 6(7), 31(4), 33(4), 35(3), 38(3) and others | 대통령령 | done | none stated | 2026-01-21 | not_found (confirmed_in_saved_text) |
| SD-us-co-sb26-189-001 | C.R.S. § 6-1-1704(4)(b) | THE ATTORNEY GENERAL | done | 2027-01-01 | 2026-11-19 | confirmed |
| SD-us-co-sb26-189-002 | C.R.S. § 6-1-1705(3) | THE ATTORNEY GENERAL | done | 2027-01-01 | 2026-11-19 | confirmed |
| SD-us-ca-sb53-004 | Bus. & Prof. Code § 22757.14(a) and (c) | the Department of Technology | done | 2027-01-01 | 2026-11 | confirmed |
| SD-us-tx-hb149-001 | Section 8 of the Act; Bus. & Com. Code § 552.102 | the attorney general | done | 2026-09-01 | - | confirmed |

Deadlines that have passed with a status other than done (tracked, single-body units): SD-eu-ai-act-006 (Article 6(5), due 2026-02-02): partly; SD-eu-ai-act-034 (Article 73(7), due 2025-08-02): partly; SD-it-l132-2025-003 (Article 9(1), due 2026-02-07): not_assessed; SD-it-l132-2025-009 (Article 16(1), due 2026-10-10): not_assessed; SD-it-l132-2025-014 (Article 24(1), due 2026-10-10): partly; SD-it-l132-2025-015 (Article 24(3), due 2026-10-10): partly.

## 4. EU deadlines: 2024 Official Journal text against the consolidated text

Each EU duty was looked for word for word in the 2024 text (OJ L, 2024/1689, 12.7.2024). Result per duty is in `duties.json` under `oj_2024_comparison`.

- **Moved**: SD-eu-ai-act-016, Article 57(1): 2026-08-02 -> 2027-08-02. The 2024 text said the national sandbox "shall be operational by 2 August 2026"; Regulation (EU) 2026/1744 moved the date to 2 August 2027. This is a text_change of the duty.
- **Moved**: SD-eu-ai-act-033, Article 72(3): 2026-02-02 -> 2027-09-02. The 2024 text required the Commission to "adopt an implementing act laying down detailed provisions establishing a template for the post-market monitoring plan and the list of elements to be included in the plan by 2 February 2026". Regulation (EU) 2026/1744 replaced this with guidance, including a template, by 2 September 2027: the instrument and the date both changed. This is a text_change of the duty.
- **New dated duty**: SD-eu-ai-act-001, Article 2(13), 2027-08-02. Article 2 had twelve paragraphs in the 2024 text; paragraph 13 and its date of 2 August 2027 were added by Regulation (EU) 2026/1744.
- **New dated duty**: SD-eu-ai-act-040, Article 96(1), point (g), 2027-08-01. Point (g) of Article 96(1) and its date of 1 August 2027 were added by Regulation (EU) 2026/1744; the 2024 text had points (a) to (f) only.
- Reworded without a date: SD-eu-ai-act-002 (Article 4(2)), SD-eu-ai-act-003 (Article 4(3)), SD-eu-ai-act-007 (Article 11(1)), SD-eu-ai-act-014 (Article 56(6)), SD-eu-ai-act-020 (Article 58(1)), SD-eu-ai-act-023 (Article 63(1)).
- All other dated EU duties have the same words and the same date in the 2024 text: Article 6(5) 2026-02-02, Article 56(9) 2025-05-02, Article 70(1) and (2) 2025-08-02, Article 70(6) 2025-08-02, Article 73(7) 2025-08-02, Article 77(2) 2024-11-02, Article 97(2) 2028-11-01, Article 99(1) and (2) 2025-08-02, Article 112(2) 2028-08-02, Article 112(3) 2029-08-02, Article 112(5) 2028-08-02, Article 112(6) 2028-08-02, Article 112(7) 2028-08-02, Article 112(13) 2031-08-02.

## 5. Uncertainties and open questions

1. **"Done" without a date.** The codebook requires a date for "done". For 7 rows an official page shows the act but not when it was done (SD-eu-ai-act-022 self, SD-eu-ai-act-027 self, SD-eu-ai-act-030 self, SD-eu-ai-act-029 LT, SD-eu-ai-act-036 AT, SD-eu-ai-act-036 BE, SD-us-tx-hb149-001 self). They are coded "done" with delivered_on empty and the reason in delivered_on_basis; the importer rule sd_delivery_evidenced will refuse them as they stand. Decide: add a status or a date basis "date not established", or have a person find the dates.
2. **"Partly" without a date.** The same rule asks for a date for "partly". The 25 "partly" rows carry the date printed on the evidence page in the extra field evidence_date and leave delivered_on empty.
3. **Article 70 "partly" rows.** Is "partly" the right public status when the only evidence is the Commission's list of single points of contact? The alternative is "not_assessed" with the Commission entry as a lead. This affects 18 named governments.
4. **Article 70: what counts as the deadline.** The date in Article 70(2) is attached to publishing contact information; the designation date comes from Article 113(b) and the Commission's own statement. The row uses 2 August 2025 for both and says so in the note.
5. **Article 99(2) EU ("date of entry into application").** Computed as 2 August 2025 (Chapter XII, Article 113(b)); the other reading is 2 August 2026. Not tracked in release 1.
6. **Article 112(1) EU.** "Once a year following the entry into force" is coded without a date. One report was found (22 May 2026). Should the first year (to 1 August 2025) be shown as its own period?
7. **Article 56(9) EU.** The date belongs to the codes being ready; the duty on the AI Office is to "take the necessary steps". The row reads delivery as the publication of the code (10 July 2025, after 2 May 2025). Confirm this reading before publishing "done after the deadline" for the AI Office.
8. **Colorado.** The rules were adopted on 19 November 2026 per the Attorney General's page, before the 1 January 2027 deadline, but are not yet final and the adopted text could not be opened by program. Both rows are "done" on the page's statement.
9. **Texas complaint mechanism.** The page exists on 1 December 2026; the posting date (deadline 1 September 2026) was not established.
10. **California CalCompute.** The section is operative only upon an appropriation, and an Assembly committee paper of 27 October 2026 says none was made. The codebook has no status for "duty not operative"; the two rows are "not_assessed" and "not_yet_due" with the quotation in the note.
11. **Italy.** Two draft legislative decrees under Article 24 reached Parliament in June and July 2026 (acts 418 and 421). Whether final decrees were published by 10 October 2026 could not be checked: the Gazzetta Ufficiale and Normattiva were not searchable by program. The Article 9 decree (computed deadline 7 February 2026) and the Article 16 delegation (10 October 2026) are "not_assessed".
12. **Korea.** Only the Enforcement Decree is evidenced (from the saved official text). The Basic Plan, the committee, the notification under Article 32(3) and the other acts are "not_assessed" because the official search pages could not be read by program.
13. **Search places are per unit in the design, but a unit can carry several duties.** `search-places.json` adds a field duty_ids to scope a place to one duty. EUR-Lex is declared but could not be read by program (HTTP 202); for implementing-act duties no absence statement is made.
14. **Two evidence rows could not be confirmed online** (Italy Article 70; Korea decree): the official pages are built by script. The quotations were confirmed in the official texts saved in the repository. Under the first-release rule these stay for a person.
15. **Search hits labelled possible_notice inside "no official notice found" rows** were read by the coder and are not notices; a person may prefer narrower search terms for the monthly check.
16. **Addressee kinds.** Duties written in the passive (Italy Articles 6(3), 19(4), 23(2); Korea Article 7(1) and the decree delegation) name an instrument or a position, not a body; addressee_as_written keeps the text's words and the note explains.
17. **text_version_id, deadline_anchor_version_id and addressee_entity_id are empty**: the ledger ids do not exist yet. The matrix cell used for the anchor date is given in deadline_anchor_cell where one exists (Italy's date is read from the heading of the saved text).
18. **Wording rule.** The six banned words do not appear in any aipolicy sentence in these files. One statute quotation (SD-us-co-sb26-189-003) was cut before a clause that contains one of them. Verbatim quotations and search passages from official pages could contain such words in later releases; the wording test should exempt quotation fields.
19. **origin.** `sd_delivery.origin` allows collector, person or government_response. The rows were written by an AI model, so origin is left empty and created_by_kind says ai_model.

## 6. What was not done

- 23 of the 27 Article 77 units and all ten untracked Member-State duties have no research behind them.
- National gazettes were not searched for any Member State.
- No implementing act was looked up in EUR-Lex.
- No lawyer of any jurisdiction has read the rows.
- Working translations of the Italian, Korean, Greek, Hungarian, Finnish, Dutch and German quotations are by aipolicy and not official.

## 7. Follow-up research (1 December 2026)

Done after lead decisions 1 to 10, on the gaps in section 6. It supersedes the status tables in sections 1 to 3 wherever they differ. Every changed row in `delivery.json` (84 rows) and every new or changed search place in `search-places.json` (39 places; 91 places in all) carries a `research_note` that says what was searched and what was found. Lead decision 3 (`as_reported_by_commission`) and the date basis `not_established` (lead decisions 1 and 2) are now in use. No undated "done" or "partly" row is left without one of the two. Official sources only; news, trackers and law-firm notes were used as leads and are named as leads where they are mentioned.

### Counts per status, tracked units (before → after)

| Law | Units | done | done_after_deadline | partly | as_reported_by_commission | no_official_notice_found | not_yet_due | not_assessed |
|---|---|---|---|---|---|---|---|---|
| EU AI Act: Union-level duties | 42 | 7 → 7 | 1 → 1 | 5 → 5 | 0 → 0 | 11 → 11 | 10 → 10 | 8 → 8 |
| EU AI Act: Article 70 x 27 | 27 | 3 → 3 | 3 → 6 | 18 → 2 | 0 → 13 | 3 → 3 | 0 → 0 | 0 → 0 |
| EU AI Act: Article 77 x 27 | 27 | 3 → 11 | 1 → 1 | 0 → 6 | 0 → 1 | 0 → 0 | 0 → 0 | 23 → 8 |
| Italy Law 132/2025 | 15 | 1 → 3 | 0 → 0 | 2 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 12 → 12 |
| Korea AI Basic Act | 7 | 1 → 3 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 6 → 4 |
| Colorado SB 26-189 | 3 | 2 → 2 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 1 → 1 | 0 → 0 |
| California SB 53 | 7 | 1 → 3 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 3 → 3 | 3 → 1 |
| Texas HB 149 | 5 | 1 → 1 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 4 → 4 |
| **Total tracked** | 133 | **19 → 33** | **5 → 8** | **25 → 13** | **0 → 14** | **14 → 14** | **14 → 14** | **56 → 37** |

The 270 rows for the ten untracked Member-State duties stay `not_assessed`. All rows in the file: done 33, done_after_deadline 8, partly 13, as_reported_by_commission 14, no_official_notice_found 14, not_yet_due 14, not_assessed 307. Rows with needs_person_review: 97 (was 73).

### Article 77 (list of fundamental-rights bodies)

The European Commission's consolidated list page ("Last update 25 November 2026") was read again in English, German and French, as its "Print as PDF" version, through the site search and as Drupal JSON (refused, HTTP 406). The AI Act Service Desk Article 77 page was also read. None of these holds the list as served to a program. The 23 open units were then searched at national official sources:

- **done, date not established** (7): Croatia (Ministry notice, page dated 5 December 2024), Czech Republic (Ministry of Industry and Trade page), Denmark (Agency for Digital Government; called "foreløbig", preliminary), Italy (Department for Digital Transformation, page updated 18 February 2026), Greece (digi.gov.gr notice dated 12 November 2024), Romania (Authority for the Digitalisation of Romania, page dated 13 November 2024), Finland (Traficom news item of 7 January 2026; tem.fi answered HTTP 403). Austria (from release 1) also has its basis now set to not_established. Under lead decision 1-2 a page date is never used as the delivery date, so nothing is said about any of these relative to 2 November 2024.
- **done, dated** (2): Luxembourg (list "Version du 31 octobre 2024", smc.gouvernement.lu) and Poland (Ministry of Digital Affairs page of 31 October 2024; list "od 2 listopada 2024 r.").
- **partly** (6): an official source shows the identification or the notification, but no list published by the State itself was read. Slovakia (Public Defender of Rights: notified on 2 November 2024), Sweden (inquiry report SOU 2025:101: notified on 30 October 2024), Latvia (ministry news item, future tense), Malta (IDPC: designated on 2 November 2024; mdia.gov.mt answered HTTP 403), Spain (BOE, Real Decreto 634/2026 on one body; the AESIA list address returns a page shell), France (statement of the Défenseur des droits, republished on the European Ombudsman's ENO site).
- **as_reported_by_commission** (1): Belgium, formerly "done". The only evidence read is the Commission Service Desk, which says the FPS Economy has a page with the list. That page answered with a script challenge at four addresses. Lead decision 3 was applied for consistency: never "done" on the Commission's statement alone.
- **not_assessed** (8), shown as "Not yet checked by aipolicy": Bulgaria (Council of Ministers PRIS decision, HTTP 500; a BTA report is a lead), Cyprus, Estonia, Germany, Hungary, Lithuania (eimin.lrv.lt list page, HTTP 403), Portugal (anacom.pt HTTP 403; digital.gov.pt page shell), Slovenia. Each row lists the addresses tried.

### Article 70 (authorities and single point of contact)

- **National act found, status set from the act** (4 of the 18 former "partly" rows): Denmark, **done** (Act No 467 of 14 May 2025, Retsinformation); Poland, **done_after_deadline** (Act of 3 July 2026, Dz.U. 2026 item 1003); Germany, **done_after_deadline** (KI-MIG of 22 July 2026, gesetze-im-internet.de); Malta, **done_after_deadline** (L.N. 226 of 2025, Government Gazette of 10 October 2025, legislation.mt). Each date is the date of the act, with its basis stated.
- **partly on a national source** (2): Greece (Data Protection Authority page on Law 5321/2026; the law itself was not read) and Slovenia (gov.si news item of 24 October 2025 on the implementing act; Uradni list not readable).
- **as_reported_by_commission** (13): Bulgaria, Czech Republic (government bill only), Estonia, France (planned scheme subject to a bill), Latvia, Luxembourg (bill 8476 "En commission"), Netherlands (consultation draft), Portugal, Romania, Slovakia, Spain, Sweden (inquiry proposal), plus Lithuania. Lithuania was formerly "done" on the Commission Service Desk alone; the two amending laws on e-tar.lt and e-seimas.lrs.lt answered HTTP 403. Each note gives the Commission entry and says whether it carries the "pending final adoption" mark.
- **Austria, Belgium, Croatia: no_official_notice_found kept**, with the places searched recorded in the rows:
  - Austria: RIS Bundesgesetzblatt full-text search, 1 August 2024 to 1 December 2026, for "2024/1689", "KI-Verordnung", "Marktüberwachungsbehörde KI" and "Künstliche Intelligenz"; the last gave hits, none of them a designation. A control search for "2022/2065" returned hits. rtr.at gave HTTP 404 and parlament.gv.at HTTP 400. The Länder gazettes were not searched.
  - Croatia: Narodne novine, five searches (titles and full text, 2025 and 2026), with 0, 0, 0, 11 and 9 documents; none is a designation.
  - Belgium: the Moniteur belge search (two addresses) and economie.fgov.be answered with a script challenge, so **the Belgian gazette could not be searched**. The status rests on the two required Commission places. A person should search the Moniteur belge before publication.

### Italy Law 132/2025

- Article 24(1) and 24(3), "partly" → **done**. Legislative Decree No 179 of 7 October 2026 (Gazzetta Ufficiale Serie Generale n. 234 of 8 October 2026) cites Article 24(1) and (2). Legislative Decree No 160 of 9 September 2026 (GU n. 214 of 15 September 2026) cites Article 24(1), (2)(h), (3) and (5). Both were read on Normattiva and in the whole GU issues as PDFs from their ELI addresses. Both publication dates are before the computed deadline of 10 October 2026. Whether every principle of Article 24 is covered was not checked.
- Article 9 (decree of the Minister of Health, computed deadline 7 February 2026) and Article 16 (legislative decrees on training data, computed deadline 10 October 2026): no instrument was identified. Neither decree cites Article 16, and no other act in GU n. 214 and n. 234 cites Law 132/2025. Both rows stay **not_assessed**; nothing is said about delivery.
- The other 10 Italian units stay not_assessed. The GU and Normattiva search pages are built by script, so an act can be opened only by its number or issue.

### Korea, Texas, California

- Korea: Basic Plan (Article 6) **done 25 February 2026**, adopted by the National AI Strategy Committee as the statutory "인공지능 기본계획" (Committee press release on aikorea.go.kr). The Committee (Article 7) is **done, date not established**: it operates under the Act, but the date it was constituted under the Act was not found. The training-data system, ethics measures, safety-duty notification and statistics stay not_assessed: msit.go.kr did not answer and law.go.kr administrative rules are built by script.
- California SB 53: the critical-incident and internal-use assessment reporting mechanisms are **done, date not established**. Cal OES has a "Transparency in Frontier AI Act Reporting" page with a TFAIA portal. The site search shows a page date of 6 May 2026, which is not used as the delivery date.
- Texas HB 149: the Attorney General complaint page is now basis not_established. The sandbox, application rule, annual report and council chair stay not_assessed: dir.texas.gov answered HTTP 403, the TAC viewer returned no content, and the Governor's appointments list has no item.

### Undated "done" rows

Dates were established for SD-eu-ai-act-022 (Single Information Platform, Commission news item of 8 October 2025) and SD-eu-ai-act-027 (Advisory Forum, news item of 1 June 2026). Both are dated by the news item that says the act "has" happened, and the basis says so. All other undated done and partly rows now carry basis `not_established`: SD-eu-ai-act-030; Article 77 for Austria and 7 of the new national lists; Korea Committee; California x 2; Texas complaint page; the new partly rows; and the five Union-level partly rows from release 1, whose earlier basis text is kept in their research_note.

### Self-check (`verify.json`)

Each of the 29 new or changed evidence addresses was fetched again by program into a fresh folder. The quotation was compared in two ways: by the first-pass method (letters and digits), and exactly, with every character including punctuation and accents compared and only whitespace and markup ignored. 28 are confirmed, all 28 on the exact comparison as well. Germany's KI-MIG PDF had its connection reset by the server on three attempts; its quotation is confirmed exactly in the PDF saved in the coding run (same hash), and it is recorded as `unreachable` with `saved_page_check`. The Italy Article 70 row (Normattiva, Law 132/2025) was re-checked and is still not matched online. Delivery verdicts are now confirmed 65, not_found 2, unreachable 1.

### What remains

- Article 77: 8 units not assessed (BG, CY, EE, DE, HU, LT, PT, SI), and the Commission's consolidated list is still not readable by program. For a person: open https://digital-strategy.ec.europa.eu/en/policies/fundamental-rights-protection-authorities-ai-act in a browser, and check the leads for BG (pris.government.bg), LT (eimin.lrv.lt) and PT (anacom.pt contentId=1800891).
- Article 70: 13 rows rest on the Commission alone. Belgium's gazette has not been searched, and the Austrian Länder gazettes were not searched. The Greek law (5321/2026) and the Slovenian act were not read.
- Italy: 10 units not assessed, plus Articles 9 and 16 with no instrument found. Korea: 4 units. Texas: 4 units. California: CalCompute stays as in lead decision 7.
- 13 "done" rows and 13 "partly" rows carry date basis "not_established"; they need a person if a date is wanted.
- No lawyer has read the rows. The independent verification run of lead decision 10 has not been done.
