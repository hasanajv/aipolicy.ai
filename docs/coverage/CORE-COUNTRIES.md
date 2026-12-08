# Core countries: what "jurisdictions in scope" should mean in depth (proposal, 8 Dec 2026)

Status: proposal for the owner. Internal working document; it changes no site wording (the public wording stays
"jurisdictions in scope", CLAUDE.md rule 2). Branch `quality/coverage-core-countries`.

## 1. Why

The site says "100+ jurisdictions in scope". In depth, outside the EU, the US and the UK, most of those jurisdictions
hold a handful of Law & Standards records and no enforcement records at all (table in section 2). This document
proposes a **core set of 25 jurisdictions** beyond the EU, US and UK for which aipolicy aims at real coverage, defines
what "covered" means, maps the official sources in each country's own language (section 4; registered in
`api/src/modules/sources/code-sources.ts`, switched off until tested) and records the first research round from those
sources (section 5; files in `api/data/research-2026-12/p4-core-countries/`).

## 2. Depth before this round (measured 8 Dec 2026)

Counted from the preview data published on 8 Dec 2026 (the `publish14` bundle the preview is built from: `core.json`
for Law & Standards, `explorer.json` for the observatory datasets, `incidents.json`, `algo-list.json`), plus the lines
of the imported research round 2 files that passed the independent check and are not yet in that preview (columns
"+r2"). Records per dataset per jurisdiction; zero means no record collected yet, not "no activity".

| Jurisdiction | Law & Standards | L&S +r2 | Enforcement | Enf. +r2 | Incidents | Algorithm Register | Impact assessments | Evaluations | Remedy | Standards impl. |
|---|---|---|---|---|---|---|---|---|---|---|
| EU | 15 | 0 | 4 | 3 | 0 | 21 | 0 | 0 | 11 | 0 |
| US | 48 | 8 | 44 | 16 | 68 | 4654 | 109 | 5 | 2 | 3 |
| GB | 11 | 0 | 9 | 1 | 16 | 315 | 4 | 9 | 2 | 5 |
| Brazil (BR) | 5 | 0 | 1 | 0 | 7 | 97 | 0 | 0 | 0 | 0 |
| Canada (CA) | 8 | 0 | 8 | 1 | 8 | 890 | 39 | 9 | 5 | 0 |
| China (CN) | 13 | 0 | 0 | 0 | 4 | 0 | 0 | 0 | 1 | 0 |
| India (IN) | 6 | 0 | 0 | 0 | 5 | 0 | 0 | 0 | 0 | 0 |
| Japan (JP) | 4 | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 0 | 0 |
| South Korea (KR) | 3 | 0 | 2 | 2 | 5 | 0 | 0 | 0 | 0 | 0 |
| Singapore (SG) | 9 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 0 |
| Australia (AU) | 7 | 0 | 1 | 0 | 10 | 292 | 0 | 0 | 0 | 1 |
| Mexico (MX) | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Chile (CL) | 3 | 0 | 0 | 0 | 1 | 206 | 0 | 0 | 0 | 0 |
| Colombia (CO) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| South Africa (ZA) | 2 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| Nigeria (NG) | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Kenya (KE) | 1 | 0 | 1 | 0 | 2 | 0 | 0 | 0 | 0 | 0 |
| Egypt (EG) | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Saudi Arabia (SA) | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| UAE (AE) | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Turkey (TR) | 3 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 |
| Indonesia (ID) | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Vietnam (VN) | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Taiwan (TW) | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Switzerland (CH) | 3 | 0 | 0 | 0 | 0 | 128 | 0 | 0 | 0 | 0 |
| Norway (NO) | 0 | 0 | 0 | 0 | 2 | 53 | 0 | 0 | 0 | 0 |
| Argentina (AR) | 1 | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 0 | 0 |
| Peru (PE) | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Totals in the preview: Law & Standards 309, Enforcement 117, Incidents 190, Algorithm Register 9,985 entries.
Before this round the 25 core jurisdictions together held 90 Law & Standards records and 16 enforcement records
(of which Canada 9, Korea 4); 20 of them had no enforcement record at all. Before this round the source registry
held 15 code sources for those 25 jurisdictions (CA 4, SG 3, CN 3, BR 2, KR, CH, AU 1 each), almost all in English.

## 3. The core set and the "covered" definition

**Core set (25):** Brazil, Canada, China, India, Japan, South Korea, Singapore, Australia, Mexico, Chile, Colombia,
South Africa, Nigeria, Kenya, Egypt, Saudi Arabia, United Arab Emirates, Turkey, Indonesia, Vietnam, Taiwan,
Switzerland, Norway, Argentina, Peru. Chosen for: size of AI market or population, an AI law or strategy in force or in
parliament, an active data-protection regulator, and spread across regions (Americas 8, Asia-Pacific 9, Africa 4,
Middle East 3, Europe outside the EU 2 — Turkey counted as Middle East/Europe).

**A core jurisdiction counts as "covered" when all of these hold** (checked per jurisdiction in the coverage report):

| # | Element | Minimum |
|---|---|---|
| C1 | National AI law, bill with formal status, or national AI strategy/policy | every instrument currently in force or in parliament has a record, read from the gazette or legislature in the local language |
| C2 | Data-protection law and regulator | one Law & Standards record for the law; the regulator registered as a source (local language) |
| C3 | Key enforcement | every published decision, fine or court ruling on AI or automated decision-making by the DPA, the competition/consumer authority or the courts from 2025 on has an enforcement record, or the coverage report states "none found in <sources>, searched <date>" |
| C4 | Sector guidance | binding or official guidance on AI by the financial, health or telecom regulator, where it exists |
| C5 | Public-sector AI register | entries collected where an official register exists (CL, CA, AU, CH, NO, BR already have entries); "no official register exists" recorded otherwise |
| C6 | Sources | at least: legislature, official gazette, DPA, competition/consumer authority, government AI office or ministry, highest court or case-law portal, each registered in the local language with a tested address or a recorded block |
| C7 | Freshness | sources read at least monthly; "complete back to" date recorded |

"Covered" is an internal measure. It is not a public claim until the coverage report shows it (CLAUDE.md rules 1-2).

**Other trackers (owner, 8 Dec 2026):** OECD.AI, IAPP, AIAAIC, the AI Incident Database and the Stanford AI Index are
leads only. A lead is read to find what exists; the record is built from the primary source in our own words; no text,
summary, classification, tag or score is copied and nothing is bulk-imported. Each record names its lead in
`provenance.lead` and cites only the primary source.

## 4. Source map

See `api/src/modules/sources/code-sources.ts`, section "Core countries source map (8 Dec 2026)". Every source is
official, in the local language where one exists, `enabled: false` and `collection: 'manual'` until a person tests the
address in the registry; `access_note` records what one request on 8 Dec 2026 returned.

## 5. Research round (Law & Standards and Enforcement)

Filled in at the end of the round: see section 6 and `api/data/research-2026-12/p4-core-countries/IMPORT-REPORT.md`.

## 6. Result of the first research round (8 Dec 2026)

16 records from official sources in the local language: 11 Law & Standards (CO, PE, MX, JP, BR, VN x2, SG, AR, AU, KE) and
5 Enforcement (CN, KR, TR x2, CO). Check pass: every source re-opened, 0 failed; 11 pass, 5 held for a person (4 possible
duplicates of records awaiting verification, 1 check not independent). Not imported yet. No core jurisdiction meets the
"covered" definition yet (C3, C6 and C7 are open everywhere). Details, searches with no result and blocked sources:
`api/data/research-2026-12/p4-core-countries/IMPORT-REPORT.md`.


## 7. Round 2 (8 Dec 2026)

Round 2 covered all 25 core jurisdictions in three regional passes: Americas, Asia-Pacific, and Europe, Middle East and
Africa. Each pass researched Law & Standards, Enforcement and the coverage elements C1 to C7.

A separate session checked each pass and re-opened every source (`api/data/research-2026-12/p4-core-countries/r2-*-check.md`).
Two kinds of line went to the decision-17 panel: the scope questions the checks left open, and the round-1 lines held for
a person. The panel was two independent judges in separate sessions, with a third on a tie
(`api/data/research-2026-12/adjudication/dec19b-*.jsonl`).

The checked lines were imported with the research importer on 8 Dec 2026. They are labelled "not yet reviewed by a
person". This section is internal and makes no public "covered" claim (CLAUDE.md rules 1-2).

### 7.1 C1 to C7 per jurisdiction (after the checker corrections)

Source: `r2-americas-coverage.jsonl`, `r2-apac-coverage.jsonl` and `r2-emea-coverage.jsonl`. The four corrections from the
independent checks are applied and marked \*:

- **BR C1:** partial, not met. TSE Resolution 23.755/2026 is in force and has no record, because its pages were blocked.
- **CH C5:** met, not "none found". The preview register holds 116 official entries from the federal list of AI projects
  (`ch-bund-ki-projekte`).
- **NG C3:** "none found for named decisions". The line cited P4-ENF-NG-001, which failed its check. That line stays a
  lead and C3 evidence only.
- **VN C2:** met, now that the VN-003 fix is applied. The gazette text is read and the regulator is registered.

The checks also flagged two lenient readings, which are kept:
- KR C2 (and round-1 JP C2) is met through an amendment record only.
- AE C2 is met through a portal-summary record.

| Jurisdiction | C1 | C2 | C3 | C4 | C5 | C6 | C7 |
|---|---|---|---|---|---|---|---|
| Brazil (BR) | partial\* | met | partial | met | met | partial | partial |
| Canada (CA) | met | met | partial | partial | met | met | partial |
| Mexico (MX) | partial | met | partial | gap | none found | partial | partial |
| Chile (CL) | partial | met | partial | gap | none found | partial | partial |
| Colombia (CO) | partial | met | partial | gap | partial | partial | partial |
| Argentina (AR) | partial | met | partial | partial | none found | partial | partial |
| Peru (PE) | partial | met | none found | gap | none found | partial | partial |
| China (CN) | partial | met | partial | partial | no official register | partial | partial |
| India (IN) | partial | partial | gap | partial | no official register | partial | gap |
| Japan (JP) | partial | met | partial | partial | no official register | partial | partial |
| Singapore (SG) | met | met | partial | partial | no official register | met | partial |
| Australia (AU) | partial | met | partial | gap | partial | partial | gap |
| South Korea (KR) | partial | met | partial | partial | no official register | partial | partial |
| Indonesia (ID) | partial | partial | gap | partial | no official register | partial | gap |
| Vietnam (VN) | met | met\* | gap | gap | no official register | partial | gap |
| Taiwan (TW) | met | met | gap | gap | no official register | partial | gap |
| South Africa (ZA) | met | met | partial | met | none found | partial | partial |
| Nigeria (NG) | partial | met | none found (named decisions)\* | met | none found | partial | partial |
| Kenya (KE) | partial | met | gap | gap | none found | partial | gap |
| Egypt (EG) | partial | gap | none found | none found | none found | partial | gap |
| Saudi Arabia (SA) | partial | met | none found | met | none found | partial | gap |
| UAE (AE) | partial | met | gap | met | none found | partial | gap |
| Turkey (TR) | partial | met | partial | gap | none found | partial | gap |
| Switzerland (CH) | partial | met | partial | partial | met\* | partial | gap |
| Norway (NO) | partial | met | none found | partial | none found | partial | gap |

Elements met, out of 25 jurisdictions:

| C1 | C2 | C3 | C4 | C5 | C6 | C7 |
|---:|---:|---:|---:|---:|---:|---:|
| 5 | 22 | 0 | 5 | 3 | 2 | 0 |

What the statuses mean:
- **Partial:** some of the minimum is recorded.
- **Gap:** nothing is recorded yet.
- **None found:** a dated search with no result, which C3 and C5 accept.

**No core jurisdiction meets the "covered" definition after round 2.**
- C7 (monthly reading, with a recorded "complete back to" date) is open everywhere.
- C3 is met nowhere.
- C6 is met only for Canada and Singapore.
- All core-country sources in the registry stay switched off until a person tests them.

### 7.2 Records imported (rounds 1 and 2)

These are the lines that passed the independent check, imported on 8 Dec 2026.
- **Merged:** the panel found the line repeats an existing published record. It was applied as a new version of that
  record, not as a second record.
- **Rejected:** the record is kept unpublished, with the panel's reason, and is never deleted.

| Jurisdiction | L&S published | L&S merged | L&S rejected | Enf. published | Enf. rejected | Not imported |
|---|---:|---:|---:|---:|---:|---|
| Argentina (AR) | 5 | 0 | 0 | 2 | 0 | |
| Australia (AU) | 1 | 0 | 0 | 0 | 0 | |
| Brazil (BR) | 4 | 0 | 0 | 2 | 0 | |
| Canada (CA) | 3 | 0 | 0 | 1 | 0 | |
| Chile (CL) | 1 | 0 | 1 | 1 | 0 | |
| China (CN) | 3 | 0 | 0 | 2 | 0 | |
| Colombia (CO) | 3 | 1 | 0 | 5 | 0 | |
| Egypt (EG) | 0 | 0 | 0 | 0 | 0 | |
| India (IN) | 1 | 0 | 0 | 0 | 0 | |
| Indonesia (ID) | 2 | 0 | 0 | 0 | 0 | |
| Japan (JP) | 2 | 0 | 0 | 1 | 0 | |
| Kenya (KE) | 1 | 1 | 0 | 0 | 0 | |
| Mexico (MX) | 3 | 0 | 0 | 2 | 0 | |
| Nigeria (NG) | 4 | 0 | 0 | 0 | 0 | P4-ENF-NG-001 (check failed; kept as a lead) |
| Norway (NO) | 2 | 0 | 0 | 0 | 0 | |
| Peru (PE) | 2 | 1 | 0 | 0 | 0 | |
| Saudi Arabia (SA) | 2 | 0 | 0 | 0 | 0 | |
| Singapore (SG) | 2 | 0 | 0 | 1 | 0 | |
| South Africa (ZA) | 3 | 0 | 0 | 1 | 0 | |
| South Korea (KR) | 2 | 0 | 0 | 2 | 2 | |
| Switzerland (CH) | 3 | 0 | 0 | 2 | 0 | |
| Taiwan (TW) | 1 | 0 | 0 | 0 | 0 | |
| Turkey (TR) | 2 | 0 | 0 | 2 | 0 | |
| UAE (AE) | 2 | 0 | 0 | 0 | 0 | |
| Vietnam (VN) | 2 | 1 | 0 | 0 | 0 | |
| **Total** | **56** | **4** | **1** | **24** | **2** | **1** |

The panel's merges:
- CO-001 into the record of Proyecto de Ley 025/2026.
- PE-001 into Supreme Decree 115-2025-PCM.
- VN-001 into its decree record.
- KE-001 into Senate Bill No. 4 of 2026. Its status stays "introduced".

The panel's rejects:
- CL-001. Law 21.855 only moves the start date of Law 21.719 and contains no AI rule.
- KR-002 and KR-004, on a tie: judges A and C rejected, judge B would have published. Each is a pre-launch review the
  company asked for itself, with nothing alleged and nothing found.

Corrections made at the same time:
- The Chile Law 21.719 record now enters into force on 15 Oct 2027, the date set by Law 21.855. The backfill line, the
  where-to-turn lead and rule WTT-7 now give the same date.
- AU-001 is recorded as Act No. 117 of 2026.
- BR-002 (enforcement) and Incident Map case IM-0A115D are the same matter. They are cross-linked, not merged, by a
  proposed link that a person confirms.

Format fixes made before import, with nothing changed in substance:
- Four Asia-Pacific guidance lines (CN-003, JP-002, KR-002, ID-002) are coded as Law & Standards "legal / guidance". The
  check had set subtype "guidance", which exists only under kind "legal".
- BR-001 keeps its daily fine in the outcome text only. The database stores an amount only for a decided matter.
- CO-005 is dated from 2024.
- The CH-001 and CH-002 annual-report sources are marked as the sources that establish the status.

### 7.3 Blocked sources

`api/data/research-2026-12/BLOCKED.md` lists every block with its date, under "core-countries source map" and "p4
core-countries". None was worked around. By jurisdiction:

**Americas**
- BR: TSE, STF portal, Diário Oficial search
- CA: Health Canada device guidance (timed out)
- MX: Senate, SCJN
- CL: Senate, Chamber, SERNAC
- CO: SIC, SUIN, Diario Oficial (TLS)
- AR: HCDN (geo-restricted), CSJN, Infoleg
- PE: Congress texts, SBS

**Asia-Pacific**
- CN: State Council policy list root
- IN: e-Gazette, DPB, CCPA
- JP: JFTC
- KR: FTC, Supreme Court, MFDS, some PIPC list pages (intermittent)
- AU: OAIC, ACCC, Federal Court, APH, High Court, AustLII, Industry
- ID: DPR, Supreme Court, BPK and Setneg regulations, Komdigi, KPPU
- VN: VBPL, A05, VCCA, court judgments
- TW: judgment search, LIS

**Europe, Middle East and Africa**
- ZA: SAFLII, DCDT
- KE: ODPC decisions and guidance, Kenya Law. The AI Bill text is a scan without a text layer.
- EG: Parliament, Senate, SIS, ECA
- SA: Shura, Board of Grievances, NDMO, BOE, GAC
- AE: UAE legislation, AI Office, Central Bank, FNC, MoJ e-laws, Data Office, DoH
- TR: KVKK, Constitutional Court, Court of Cassation, CBDDO
- CH: Federal Supreme Court
- NO: regjeringen.no hearings, Forbrukertilsynet

### 7.4 Depth after round 2 (re-measured 8 Dec 2026)

Counted from the refreshed preview data in `publish3/data-src`, captured on the evening of 8 Dec 2026 from a copy of the
preview database after the imports. The files are `core.json`, `explorer.json`, `incidents.json` and `algo-list.json`.

Each cell is the number of published records for that dataset and jurisdiction. Zero means no record collected yet, not
"no activity". Compare with section 2.

| Jurisdiction | Law & Standards | Enforcement | Incidents | Algorithm Register | Impact assessments | Evaluations | Remedy | Standards impl. |
|---|---|---|---|---|---|---|---|---|
| EU | 17 | 4 | 0 | 21 | 0 | 0 | 3 | 1 |
| US | 80 | 64 | 71 | 4655 | 137 | 46 | 8 | 3 |
| GB | 11 | 9 | 19 | 316 | 5 | 26 | 2 | 5 |
| Brazil (BR) | 9 | 5 | 8 | 97 | 0 | 0 | 2 | 0 |
| Canada (CA) | 12 | 11 | 9 | 890 | 39 | 10 | 3 | 0 |
| China (CN) | 20 | 2 | 4 | 0 | 0 | 0 | 0 | 0 |
| India (IN) | 7 | 0 | 5 | 0 | 0 | 0 | 1 | 0 |
| Japan (JP) | 7 | 2 | 2 | 0 | 0 | 0 | 1 | 0 |
| South Korea (KR) | 7 | 5 | 5 | 0 | 0 | 0 | 1 | 0 |
| Singapore (SG) | 12 | 1 | 0 | 0 | 0 | 19 | 2 | 0 |
| Australia (AU) | 10 | 4 | 11 | 293 | 0 | 0 | 0 | 1 |
| Mexico (MX) | 6 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| Chile (CL) | 4 | 1 | 1 | 206 | 0 | 0 | 0 | 0 |
| Colombia (CO) | 6 | 5 | 0 | 0 | 0 | 0 | 0 | 0 |
| South Africa (ZA) | 5 | 2 | 1 | 0 | 0 | 0 | 1 | 0 |
| Nigeria (NG) | 6 | 0 | 0 | 0 | 0 | 0 | 1 | 0 |
| Kenya (KE) | 3 | 1 | 2 | 0 | 0 | 0 | 1 | 0 |
| Egypt (EG) | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Saudi Arabia (SA) | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| UAE (AE) | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Turkey (TR) | 7 | 2 | 0 | 1 | 0 | 0 | 0 | 0 |
| Indonesia (ID) | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Vietnam (VN) | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Taiwan (TW) | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Switzerland (CH) | 7 | 2 | 0 | 128 | 0 | 0 | 1 | 0 |
| Norway (NO) | 4 | 1 | 2 | 53 | 0 | 1 | 1 | 0 |
| Argentina (AR) | 6 | 3 | 2 | 0 | 0 | 0 | 0 | 0 |
| Peru (PE) | 5 | 0 | 0 | 0 | 0 | 0 | 1 | 0 |

Totals in the preview:

| Dataset | Section 2 | Now |
|---|---:|---:|
| Law & Standards | 309 | 561 |
| Enforcement | 117 | 188 |
| Incidents | 190 | 203 |
| Algorithm Register entries | 9,985 | 9,989 |

The 25 core jurisdictions now hold:
- 182 Law & Standards records (90 before round 1)
- 49 enforcement records (16 before round 1)

Nine still have no enforcement record: India, Nigeria, Egypt, Saudi Arabia, UAE, Indonesia, Vietnam, Taiwan and Peru.
