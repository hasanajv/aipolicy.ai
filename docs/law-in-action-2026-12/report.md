# Law in action: preparation for roadmap A1–A3

Date: 1 December 2026. Research and data preparation only: nothing was written to the repository or to any database. Everything here is a proposal for a person to approve.

## What is in this folder

| File | Content |
|---|---|
| `legal-basis.json`, `legal-basis.csv` | The legal basis of each of the 75 published enforcement records, with the quotation that names it |
| `authorities.json` | The bodies each of the 20 coded laws designates, plus the 27 EU Member State entries of the Article 70 list |
| `links.json` | 217 proposed typed links |
| `gap-table.json`, `.csv`, `.md` | Counts per coded law |
| `scripts/`, `raw/`, `fetched/` | The programs, the query results and the text of every source read (PDF originals removed to save space) |

## Coverage

**Enforcement records.** The preview database holds 75 published records (plus 57 candidates and 1 in review, not covered). All 75 were seeded from the Incident Map, and in all 75 the fields "legal frameworks" and "alleged violation" are empty. The records cite 123 source addresses: 117 were read, 6 were not (list below).

| Result | Records |
|---|---|
| Stated: instrument and article or section in the source | 41 |
| Partly stated: instrument only, or press source only, or only a procedural or power provision | 25 |
| Not stated in the text read, or source not readable | 9 |

The 75 records carry 91 bases. What the source does with the provision: violation found 52; alleged, with no finding (complaints, charges, settlements) 24; court applies or interprets it 6; power used 3; claim rejected 2; compliance found 1; under investigation 1; procedural only 2. The role is kept on every link, so an allegation is never shown as a finding.

Instruments cited most often (records):

| Instrument | Records |
|---|---|
| GDPR (EU or UK) | 17 |
| Illinois Biometric Information Privacy Act | 4 |
| European Convention on Human Rights | 4 |
| PIPEDA | 3 |
| Codice in materia di protezione dei dati personali | 2 |
| Personal Information Protection Act | 2 |
| Age Discrimination in Employment Act | 2 |
| State common law | 2 |
| Privacy Act | 2 |
| Fair Housing Act | 2 |
| Online Safety Act 2023 | 1 |
| Consumer Financial Protection Act of 2010 | 1 |

GDPR articles by number of records: Art. 5 (9), Art. 6 (8), Art. 9 (6), Art. 12 (6), Art. 13 (6), Art. 15 (6), Art. 22 (5), Art. 14 (4), Art. 25 (3), Art. 27 (3), Art. 35 (3), Art. 21 (2).

**Mapping to the Provision Matrix.** No published enforcement record cites any of the 20 coded laws: **0 enforcement-to-provision links**. The enforcement database is, today, a record of data protection, discrimination, consumer and constitutional law applied to AI systems; the matrix codes AI-specific laws. The 82 enforcement links therefore point at an instrument and article with no provision key.

**Authorities.** 59 rows: 31 rows for bodies named by the 20 laws (quotation and citation taken from the matrix cell, already checked against the official text; the AI Office and EDPS rows quote the Commission's page), one row recording that no Article 77 list could be read, and the European Commission's Article 70 list for the 27 Member States (13 listed, 11 pending, 3 none). 55 provision-to-authority links.

**Remedies.** 7 of the 28 published remedy records rest on a coded law: 4 on the EU AI Act (Articles 85, 86, 50(1), 26(11)), 1 on China's Algorithmic Recommendation Provisions (Article 17), 2 on the California CCPA regulations (no section named). 5 links to a provision, 3 to the law only.

**Incidents.** 1 incident-to-provision link: IM-0042AA (Denmark), where Amnesty International says the system "functions as a social scoring system under the new EU Artificial Intelligence law (AI Act)". It is an NGO's assessment, the operator rejects it on the same page, and no article number is given; it is marked as needing a person's approval. 71 further incident links point at uncoded instruments: 66 through the linked enforcement record and 5 read from the incident's own court or regulator source (of 27 such documents for incidents with no published enforcement record; 20 could be read).

## Gaps worth attention

1. **No enforcement found under any coded AI law.** All duties of all 20 laws are in the "no enforcement found" column. Several laws apply only from 2027 (Colorado, New York) or are months old.
2. **Four coded laws name no body with sanctioning power**: California SB 243 (private action only; 5 duties), the Council of Europe Convention (11), Taiwan's AI Basic Act (8) and Japan's AI Promotion Act (no duties coded).
3. **EU AI Act at national level**: 3 Member States show no Single Point of Contact (Austria, Belgium, Croatia) and 11 are still marked pending. No Article 77 national list was collected; the Commission page announces a consolidated list but served none.
4. **Remedy records exist for 2 of the EU AI Act's 16 coded duties**, and for none of the duties of the other 19 laws.
5. **34 of the 75 enforcement records have no article-level basis in their sources**, mostly because the record links an announcement and not the decision itself.

## Precision self-check

- Every quotation (87 of 87) was found by program in the fetched text of its source (letters and digits compared).
- Article numbers: of 60 bases with articles, 42 have every number inside the quotation. For the other 18 the remaining numbers are in neighbouring sentences; a program found the leading number of all 177 article entries in the same document, 11 of them more than 2,500 characters from the quotation. This check is loose (first number only) and does not replace reading.
- I did not have a second, independent reader. Treat the "stated" set as checked for presence of the words, not for legal correctness of the role.

## What a person must check

1. **Role of each provision** (found, alleged, interpreted), especially the court cases: 24 bases are allegations.
2. **The 18 bases whose articles extend beyond the quotation** (field `articles_not_inside_the_quotation`), first EN-4DF102F7, EN-C19C244A, EN-0FE66EE7 (Canadian joint findings, four statutes each) and EN-814D7E0C.
3. **EN-F9431C9A** (Tribunale di Bologna): the provision comes from the reasoning; the operative part was not isolated.
4. **EN-DCB74577** (Conseil d'État): the quotation reports what the CNIL found; the court's own outcome per breach was not coded. The published text replaces the regulation's name with "A...".
5. **EN-9B4AFD71** (Raine): the Penal Code allegations belong to other coordinated cases, not to Raine by name.
6. **Sources read from another official address** than the record's link: EN-730D02DF, EN-A279A683, EN-B9C506D7, EN-E602BCA1 (bailii.org returned a block page, so the National Archives copy was read; the Commission press page is built by script, so its data address was read).
7. **Basis stated only by a press source**: EN-02F6CE61, EN-9A0B509C.
8. **Non-English quotations** (Italian, Dutch, German, French, Spanish, Polish, Hungarian, Portuguese) were not read by a native speaker.
9. **Entity matches** for authorities are name matches only (7 found).
10. **The Article 70 list changes**: it was read on 1 December 2026 from a page dated 25 November 2026.

### Sources that could not be read

- https://ec.europa.eu/commission/presscorner/detail/en/ip_26_203 (empty)
- https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:62022CJ0203 (http error)
- https://www.accc.gov.au/media-release/trivago-to-pay-447-million-in-penalties-for-misleading-consumers-over-hotel-room-rates (http error)
- https://www.aepd.es/documento/ps-00120-2021.pdf (robots disallow)
- https://www.courtlistener.com/docket/71252521/porcha-woodruff-v-city-of-detroit-mi/ (robots disallow)
- https://www.justice.gov/archives/opa/pr/justice-department-sues-realpage-algorithmic-pricing-scheme-harms-millions-american-renters (empty)

EUR-Lex answered HTTP 202 to the program; the ACCC site refused automated readers; the AEPD's robots file disallows its document folder; two US Department of Justice pages and the Commission press page returned empty pages (built by script).

### Records with no basis stated in the text read (9)

- EN-268E0FE0 (UG): Initiative for Social and Economic Rights, Health Equity and Policy Initiative & Unwanted Witne — The court document among the sources is a ruling on an amicus application; it cites only the procedural basis of that application. The legal basis of the main cause (Misc. Cause No. 86 of 2022) is not stated in the record's sources. The NGO statement mentions the Registration of Persons Act 2015 as the law mandating the ID system, not as the basis of the claim.
- EN-3A56592B (GB): ICO enforcement notices, Serco Leisure Operating Limited and associated trusts (February 2024) — The announcement says 'unlawfully' and 'data protection law' without naming the instrument or article; the enforcement notices themselves are not among the record's sources.
- EN-58C4FD50 (NL): AP investigation report "Fraudeaanpak DUO" (11 November 2024) — The announcement says 'discriminatory and therefore unlawful' without naming an instrument or article in its text; the investigation report is not among the record's sources.
- EN-824B91EB (US): United States et al. v. RealPage, Inc. (M.D.N.C.) — The record's main source (justice.gov archive page) returned an empty page to the program. The settlement announcement that could be read names no statute as the basis (only the Tunney Act, for the comment procedure).
- EN-969BDCEE (IT): Garante, decision announced 25 January 2024 (doc. web 9977299, press release) — Press release only; the decision (a separate doc. web) is not among the record's sources.
- EN-B4AA46BF (ES): AEPD, procedimiento PS/00120/2021 (resolución de terminación por pago voluntario) — The AEPD's robots.txt disallows automated reading of /documento/; the decision was not fetched. A person must read it.
- EN-D2A15FAC (IT): Garante per la protezione dei dati personali, urgent limitation order of 30 January 2025 (DeepS — Press release: the measure (limitation of processing) is described; no instrument or article is cited. The order itself is not the linked source.
- EN-D7E882B9 (IT): Garante per la protezione dei dati personali, provvedimento of 1 October 2025 [doc. web 1017416 — Press release: no instrument or article found in the text read; the order (doc. web 10174164) is not the linked source.
- EN-ED2376CA (US): State of Texas / Pieces Technologies, Inc. — settlement announced 18 September 2024 — Attorney General's settlement announcement: 'false and misleading statements', 'deceptive claims'; no statute is named in the text read.

### Records with the instrument only (25)

- EN-02F6CE61 (GB): Ofcom fine on Itai Tech Ltd (Undress.cc) for failing to use highly effective age assurance (rep — Only a press source states the basis (the record has no Ofcom document); instrument named, no section. The record's second source (San Francisco City Attorney) concerns a different action.
- EN-11B6A1D8 (US): State of Texas v. Meta Platforms, Inc. — Attorney General's announcement of a settlement; the statement is the Attorney General's allegation, not a court finding. No section given.
- EN-13281669 (AT): CJEU, Case C-203/22, CK v Magistrat der Stadt Wien (Dun & Bradstreet Austria), judgment of 27 F — Only the Court's press release could be read (EUR-Lex returned HTTP 202 to the program). The press release names the GDPR and the trade-secrets directive without article numbers; the judgment itself must be read by a person for the articles.
- EN-143273E8 (NL): Parliamentary inquiry report 'Ongekend onrecht' (17 December 2020); AP fine decisions of 7 Dece — AP announcements name the GDPR only; the fine decisions themselves (PDF) are not among the record's sources.
- EN-147DFD07 (AT): Verwaltungsgerichtshof, Ro 2025/04/0007, decision of 24 June 2026; DSB penal decision of 2019 — Court press notice; no article numbers.
- EN-2A4534BD (US): EEOC v. iTutorGroup, Inc., et al., No. 1:22-cv-02565 (E.D.N.Y.) — EEOC announcement of a settlement; no section given.
- EN-2DD97D29 (CA): OIPC BC Investigation Report: Canadian Tire Associate Dealers' use of facial recognition techno — News release; the investigation report (with sections) is not among the record's sources.
- EN-3C1A5B8D (US): Estate of Gene B. Lokken et al. v. UnitedHealth Group, Inc. et al., No. 23-cv-3514 (D. Minn.) — No statute is the basis of the surviving claims. The statute discussed is the Medicare Act preemption clause (42 U.S.C. § 1395w-26(b)(3)), under which the other state-law claims were dismissed.
- EN-3FA2D998 (IT): Consiglio di Stato, Sez. VI, sentenza 8 April 2019, n. 2270 — The holding names principles, not an article; the judgment cites art. 1 l. 241/90 and art. 97 Cost. in its reasoning on automation. Copy hosted by a law journal (medialaws.eu), not the court's site.
- EN-5F541939 (US): In re Clearview AI, Inc., Consumer Privacy Litigation, No. 1:21-cv-00135 (N.D. Ill.) — Claims in multidistrict litigation; the appeal opinion (copy hosted by a law firm) vacated approval of the settlement. Other state-law claims are listed in the same passage.
- EN-5FC13670 (SE): Datainspektionen (now IMY), decision of August 2019: facial recognition to monitor school atten — The announcement says 'several articles' without listing them.
- EN-665C01A9 (US): ACLU v. Clearview AI, Inc. (Circuit Court of Cook County, Illinois) — Settlement agreement recital. The agreement's terms refer to 740 ILCS 14/15 and 14/25.
- EN-7E004A4B (US): Barrows v. Humana, Inc., No. 3:23-cv-00654 (W.D. Ky.) — Claims; the statutory counts (North Carolina unfair-claims and unfair-competition law) are named without section and were dismissed.
- EN-7FF89607 (GB): ICO reprimand, Chelmer Valley High School (July 2024) — The announcement states the failure to carry out a data protection impact assessment and names the UK GDPR in a note to editors; no article. The reprimand itself is not among the sources.
- EN-80D3C254 (BR): Defensoria Pública do Estado de São Paulo e outros v. Companhia do Metropolitano de São Paulo,  — Plaintiffs' allegation as summarised in the interim decision (copy hosted by InternetLab). The decision also mentions art. 4, III LGPD as the defendant's possible framing.
- EN-919AC1B8 (NZ): Privacy Commissioner inquiry into Foodstuffs North Island's trial use of facial recognition tec — A finding of compliance, not of a violation; no principle number in the summary.
- EN-9A0B509C (AU): Australian Competition and Consumer Commission v Trivago N.V. — Only a press source could be read: the ACCC page refuses automated readers (HTTP 403, robots file refused). No section.
- EN-9B4AFD71 (US): Raine v. OpenAI, Inc., et al. (San Francisco Superior Court, Case No. CGC-25-628528); ChatGPT P — The document is a coordination petition memorandum (copy hosted by reason.com). It attributes the Penal Code allegations (negligence per se) to other coordinated cases (Lacey, Shamblin, Enneking, Ceccanti), not to Raine by name; the legal basis of the Raine complaint itself is not stated in the record's source.
- EN-9F1D7A03 (US): IBM Corp. v. State of Indiana ex rel. Family & Social Services Administration (Ind. 2019) — The provision concerns post-judgment interest against the State. The underlying liability is breach of contract (common law); no statute is the basis of liability. Court's case summary page, not the opinion.
- EN-A279A683 (GB): R (Ayinde) v London Borough of Haringey; Al-Haroun v Qatar National Bank QPSC [2025] EWHC 1383  — The basis of the proceedings is the court's inherent power; the statutes are cited as the court's available powers, not as provisions found violated. Read from the National Archives copy (the bailii link returned a block page) and consistent with the judiciary.uk PDF.
- EN-B6987673 (IT): Garante per la protezione dei dati personali, provvedimento of 10 April 2025 [doc. web 10130115 — Press release: describes missing legal bases, an inadequate privacy policy and no age verification, without article numbers. The decision (doc. web 10130115) is not the linked source.
- EN-D201BEE5 (SE): IMY decision of February 2021 against the Swedish Police Authority — Announcement; no chapter or section.
- EN-D6CDD721 (US): People of the State of California v. Sol Ecom, Inc., et al. (San Francisco Superior Court, file — City Attorney's announcement of a lawsuit; only the Unfair Competition Law is named, no section.
- EN-ECC1A6EF (IT): Garante per la protezione dei dati personali, provvedimento n. 755 of 2 November 2024; Tribunal — Press release: the only article cited is the power used (information campaign). The violations (no legal basis for training, transparency, breach notification, age verification) are described without article numbers; the GDPR is named for the one-stop-shop transfer to Ireland.
- EN-F83B24C1 (US): NHTSA Recall 23V-838 (Engineering Analysis EA22-002; Recall Query RQ24-009) — A manufacturer's recall report and NHTSA investigation summaries: the only provision cited is the reporting rule; a 'safety defect finding' is mentioned without citing the statute.

## Method

Records were read from a private copy of the preview database (read-only queries, one process; the copy is deleted). Each source was fetched once with a generic client name after reading the site's robots file; two addresses were skipped because robots disallowed them. A basis was recorded only when the text names it. Authority designations come from the law's own words or from the European Commission's list.
