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
