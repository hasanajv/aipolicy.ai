# CAIDP AI Policy Sourcebook 2026: coverage check against aipolicy

Date: 1 December 2026. Research only: nothing was changed in the repository or in any database. The Sourcebook is copyrighted and was used only as a list of leads (its table of contents); no text or excerpt of it is reproduced here. Every instrument below was looked up at its issuer.

Files: `coverage.csv` (one row per instrument, all fields and addresses), this summary, `definitions-view.md` (the "Compare definitions" specification).

## 1. Result in one paragraph

The contents page lists 39 distinct instruments (23 international, 8 domestic, 6 US executive actions, 2 sources used only in its comparison of definitions). aipolicy already holds 23 of them as Law & Standards records: 18 in good order and 5 that need repair (unverified, undated, or pointing at a weak address). Sixteen have no record: 2 of these are already queued as candidates because the Provision Matrix coded them, and 14 are new leads. The Provision Matrix codes 7 of the 39 directly and an eighth through its successor (Colorado). Four texts printed in the Sourcebook are no longer in effect, and aipolicy's records already say so for the two it holds.

| | International (23) | Domestic (8) | US executive (6) | Definition-only (2) | Total (39) |
|---|---|---|---|---|---|
| Held, in good order | 12 | 4 | 2 | 0 | **18** |
| Held but outdated or unverified | 2 | 3 | 0 | 0 | **5** |
| Missing, candidate already queued | 1 | 1 | 0 | 0 | **2** |
| Missing | 8 | 0 | 4 | 2 | **14** |
| Coded in the Provision Matrix | 2 | 5 + 1 successor | 0 | 0 | **7 + 1** |

How holdings were checked: a copy of the `pg-final-v4` database was opened once, read-only (366 Law & Standards records in `intel_records`, 17 standards in `std_standards`), and deleted afterwards; plus `api/data/snapshot-2026-11/international.json`, `api/data/releases/2026-12-01/intake-candidates.json` and the three matrix releases (release-1 and release-2 in `api/data/law-provisions/`, release-3 in the scratchpad, not imported). Record ids are the first eight characters.

## 2. Status findings that matter

1. **Colorado SB 24-205 is repealed.** The Sourcebook prints the 2024 act; it was delayed and then repealed and re-enacted in narrower form by SB 26-189 (effective 1 January 2027) before it ever applied. aipolicy's record `4eb4d5c8` says "repealed" and the matrix codes the successor.
2. **Three of the six US executive actions are no longer in effect.** EO 14110 was revoked by EO 14148 (20 January 2025); EO 14141 was revoked by EO 14318, section 4 (23 July 2025); NSM-25 was rescinded and replaced by National Security Presidential Memorandum 11 (5 June 2026). All three revocations were read in the official texts on govinfo.gov today. aipolicy holds EO 14110 (correctly "repealed"); EO 14141, NSM-25 and NSPM-11 are not held.
3. **Council of Europe Convention: not in force, as far as could be checked.** The Netherlands Government treaty database shows 21 signatories and two ratifications (European Union, 15 May 2026; Bosnia and Herzegovina, 28 October 2026) and no entry-into-force date; five ratifications are needed. The Council of Europe Treaty Office refuses automated readers, so a person must confirm this on the depositary's page before anything is recorded.
4. **Two symbols on the contents page are not the UN symbols.** "A/78/265" is A/RES/78/265, and "A/63/L.25" is the Human Rights Council draft A/HRC/63/L.25, adopted without a vote on 6 October 2026. The final A/HRC/RES/63/... number was not found.
5. **Canada's Directive was last amended on 24 June 2025** (official page, read today). aipolicy's record `2cad4a58` has no dates and is marked "access blocked"; the page now answers and robots.txt allows it.
6. **Vatican Decree N. DCCII: official text found.** Dated 16 December 2024, in force 1 January 2025, 8 pages, readable PDF on the Vatican State site. aipolicy's record `45587447` has no address and evidence grade E.
7. **California AI Transparency Act was amended again in 2026** (SB 1000, effective 30 September 2026; AB 2713 from 1 January 2027). The matrix already codes this; the Law & Standards record `3ce78951` does not mention it and points to a senator's press release.

Not verified, and said so in the CSV: dates that were not read on an official page today come from aipolicy's own records or from background knowledge, namely the adoption date of ACHPR Resolution 473, the dates of the Universal Guidelines, the Rome Call, the ASEAN Guide and the BRICS statement, the earlier amendments of Canada's Directive, and the passage or signature dates of the Japanese, Korean and Texan acts; whether EO 13859 and EO 13960 have been revoked (no revocation was found, and EO 14319 of July 2025 cites EO 13960 as a basis, but the Federal Register's own site blocks automated readers); the addresses of the BRICS statement, the CESI white paper and the European Law Institute paper (hosts did not answer or served a script challenge); the official texts of the Doha and Santo Domingo declarations (only secondary pages were found). The UN documents address answers 200 for any symbol, so the HRC address is unconfirmed until a person opens it.

## 3. Coverage tables

Full titles, issuers, addresses, robots.txt results and record notes are in `coverage.csv`.

### International instruments

| No | Instrument | Type | Status on 1 Dec 2026 | aipolicy | Matrix |
|---|---|---|---|---|---|
| 1 | Universal Guidelines for AI (2018) | principles (civil society) | current; non-governmental text, endorsements open | missing | not coded |
| 2 | OECD AI Principles / G20 AI Principles (2019) | recommendation / principles | in effect as revised 3 May 2024 | held `da474eab` | not coded |
| 3 | Rome Call for AI Ethics (2020) | declaration / principles (multi-stakeholder) | current; further signatories since | missing | not coded |
| 4 | ACHPR Resolution 473 (2021) | resolution | adopted; study mandate | missing | not coded |
| 5 | AU Continental AI Strategy (2024) | strategy | adopted; implementation 2025-2030 | held `a8974c7b` | not coded |
| 6 | UNESCO Recommendation on the Ethics of AI (2021) | recommendation | in effect | held but outdated `404d5020` | not coded |
| 7 | Windhoek Statement on AI in Southern Africa (2022) | declaration / statement | adopted | missing | not coded |
| 8 | Bletchley Declaration (2023) | declaration | adopted | held `96d3e158` | not coded |
| 9 | Hiroshima Process Guiding Principles for All AI Actors (2023) | principles | adopted | held `b0142c8e` | not coded |
| 10 | Santiago Declaration (2023) | declaration | adopted; followed by Montevideo (2024) and Santo Domingo (2026) | held `8fcf649e` | not coded |
| 11 | SDAIA AI Ethics Principles (2023) | principles / guidance (national) | adopted | held `86da19d4` | not coded |
| 12 | ASEAN Guide on AI Governance and Ethics (2024) | guidance | adopted; expanded guide on generative AI 2025 | held but outdated `b31a57a3` | not coded |
| 13 | Council of Europe Framework Convention (CETS 225) (2024) | treaty | NOT IN FORCE as far as could be verified: the Netherlands Government treaty database (1 Dec 2026) shows 21 signatories and two ratifications (European Union 15 May 202... | missing (candidate pending) | coded: release-2 (coe-ai-convention) |
| 14 | EU AI Act (2024) | binding law (regulation) | in force since 1 Aug 2024; partially applicable; amended 2026 (Digital Omnibus on AI, in force 27 Jul 2026) | held `f51814ed; amendment 934a3a33` | coded: release-1 (eu-ai-act), consolidated text of 27 Jul 2026 |
| 15 | Montevideo Declaration (2024) | declaration | adopted; roadmap 2024-2025 completed, replaced by the 2026-2027 roadmap | missing | not coded |
| 16 | Seoul Declaration (2024) | declaration | adopted | held `b51b246c` | not coded |
| 17 | UNGA resolution 78/265 (2024) | resolution | adopted without a vote | held `283bf38d` | not coded |
| 18 | UNGA resolution 78/311 (2024) | resolution | adopted without a vote | held `f7df03de` | not coded |
| 19 | BRICS Leaders' Statement on AI governance (2025) | declaration / statement | adopted | held `a1a9c359` | not coded |
| 20 | Doha Declaration on AI and Human Rights (2025) | declaration (conference outcome) | adopted | missing | not coded |
| 21 | Paris AI Action Summit Statement (2025) | declaration / statement | adopted (the United States and the United Kingdom did not sign) | held `1b957b23` | not coded |
| 22 | Santo Domingo Declaration (2026) | declaration | adopted; approves the regional roadmap 2026-2027 | missing | not coded |
| 23 | UN Human Rights Council resolution on AI (HRC 63) (2026) | resolution | adopted without a vote; final A/HRC/RES/63/... number not yet identified | missing | not coded |

### Domestic laws

| No | Instrument | Type | Status on 1 Dec 2026 | aipolicy | Matrix |
|---|---|---|---|---|---|
| 24 | Canada Directive on Automated Decision-Making (2019) | directive (binding on federal institutions) | in force as amended 24 Jun 2025 (page 'Date modified: 2025-06-24'; systems existing before 24 Jun 2025 had until 24 Jun 2026 to comply) | held but outdated `2cad4a58` | not coded |
| 25 | China Interim Measures for Generative AI Services (2023) | regulation (departmental rules) | in force | missing (candidate pending) | coded: release-2 (cn-genai-measures) |
| 26 | California AI Transparency Act (2024) | binding law (state) | in force; chapter operative since 2 Aug 2026; amended by SB 1000 (effective 30 Sep 2026); AB 2713 changes s. 22757.3.1 from 1 Jan 2027 | held but outdated `3ce78951` | coded: release-2 (us-ca-sb942) |
| 27 | Colorado AI Act (SB 24-205) (2024) | binding law (state) | REPEALED before applying: delayed to 30 Jun 2026 by SB 25B-004, then repealed and re-enacted in narrower form by SB 26-189 (approved 14 May 2026, effective 1 Jan 2027)... | held `4eb4d5c8; successor 2f3a3798` | successor coded: release-1 (us-co-sb26-189); the 2024 act is deliberately not coded |
| 28 | Vatican Decree N. DCCII (2024) | decree (binding within the Governorate) | in force (in-force date from the record, not re-read) | held but outdated `45587447` | not coded |
| 29 | Japan AI Promotion Act (2025) | binding law (framework) | in force; fully since 1 Sep 2025 | held `2341c658` | coded: release-1 (jp-ai-promotion) |
| 30 | Korea AI Basic Act (2024) | binding law | in force since 22 Jan 2026; amended 20 Jan 2026 and 20 Oct 2026 (the latter applies from 21 Apr 2027) | held `a04da188; decree 09ebb973; amendment 26e96188` | coded: release-1 (kr-ai-basic-act); decree in release-2 |
| 31 | Texas TRAIGA (2025) | binding law (state) | in force | held `d7574c15` | coded: release-1 (us-tx-hb149) |

### US executive actions

| No | Instrument | Type | Status on 1 Dec 2026 | aipolicy | Matrix |
|---|---|---|---|---|---|
| 32 | Executive Order 13859 (2019) | executive order | no revocation found (not verified against the Federal Register disposition tables, which refuse automated readers) | missing | not coded |
| 33 | Executive Order 13960 (2020) | executive order | no revocation found; cited as a basis by EO 14319 (July 2025) | missing | not coded |
| 34 | Executive Order 14110 (2023) | executive order | REVOKED on 20 Jan 2025 by Executive Order 14148, sec. 2(ggg) (90 FR 8237), read in the Federal Register text on govinfo | held `64d38448` | not coded (revoked) |
| 35 | National Security Memorandum on AI (NSM-25) (2024) | presidential memorandum | RESCINDED AND REPLACED on 5 Jun 2026 by National Security Presidential Memorandum 11 (text read on govinfo, DCPD-202600387) | missing | not coded |
| 36 | Executive Order 14141 (2025) | executive order | REVOKED on 23 Jul 2025 by Executive Order 14318, sec. 4 (Federal Register of 28 Jul 2025, FR Doc. 2025-14212; text read on govinfo) | missing | not coded (revoked) |
| 37 | Executive Order 14179 (2025) | executive order | in force | held `8bbdc99b` | not coded |

### Sources used only in the Sourcebook's comparison of definitions

| No | Instrument | Type | Status on 1 Dec 2026 | aipolicy | Matrix |
|---|---|---|---|---|---|
| 38 | CESI AI Standardization White Paper (2018) | white paper (standardisation; not binding) | superseded by later editions (2021 edition known from background, not re-verified) | missing | not coded |
| 39 | European Law Institute, three-factor approach (2024) | expert paper (not an instrument) | - | missing | not coded |

### Access to the official sources (robots.txt and first request, 1 December 2026)

- Open and readable by program: OECD, Rome Call, ACHPR, African Union, UNESCO main site, gov.uk, Japan's Hiroshima Process pages, Chile's ministry, SDAIA, ASEAN, Uruguay's Agesic, UN documents, the Elysee, the Qatar NHRC site, OECD.AI, Canada's Treasury Board, the CAC, the Vatican State site, e-Gov Japan, the Korean law centre, Texas Legislature Online and govinfo.gov. The African Union, ACHPR and UNESCO robots files allow general robots but disallow named AI agents: the platform's collector identity decides whether they count as open.
- Closed to automated readers: the Council of Europe (robots.txt 403), California leginfo (403), Japan's foreign ministry (403, G20 principles), UNESCO's document library (page 403), federalregister.gov (redirects to a block page; govinfo.gov carries the same texts), EUR-Lex (empty HTTP 202; the matrix reads it through the Publications Office).
- Not determined: thepublicvoice.org (HTTP 500), brics.br and europeanlawinstitute.eu (no answer), cesi.cn (script challenge), leg.colorado.gov (HTTP 406 to this request).

## 4. Recommendations

### (a) Add to Law & Standards as candidates

All through the normal intake (pending proposals for a person to approve), never directly. In order of value:

| # | Candidate | Kind | Official address | Note |
|---|---|---|---|---|
| 1 | National Security Presidential Memorandum 11 (5 Jun 2026) | US presidential memorandum, in force | https://www.govinfo.gov/content/pkg/DCPD-202600387/html/DCPD-202600387.htm | Not in the Sourcebook; found while checking NSM-25. Add NSM-25 (2024) as its rescinded predecessor: https://www.govinfo.gov/content/pkg/DCPD-202400945/html/DCPD-202400945.htm |
| 2 | Executive Order 13960 (2020) | executive order, no revocation found | https://www.govinfo.gov/content/pkg/FR-2020-12-08/html/2020-27065.htm | The standing order on federal agencies' own use of AI. |
| 3 | Executive Order 13859 (2019) | executive order, no revocation found | https://www.govinfo.gov/content/pkg/FR-2019-02-14/html/2019-02544.htm | |
| 4 | Executive Order 14141 (2025) | executive order, revoked | https://www.govinfo.gov/content/pkg/FR-2025-01-17/html/2025-01395.htm | Status "repealed"; relation "repealed by" EO 14318 (`8fe0b9ac`). |
| 5 | UN Human Rights Council resolution on AI and human rights, 63rd session (6 Oct 2026) | resolution | https://docs.un.org/en/A/HRC/63/L.25 | A person finds the final resolution number. Second candidate from the same session: A/HRC/63/L.10 (OHCHR guidance on AI in public administration). |
| 6 | Montevideo Declaration (4 Oct 2024) | declaration | https://www.gub.uy/agencia-gobierno-electronico-sociedad-informacion-conocimiento/comunicacion/noticias/aprobacion-declaracion-montevideo | Link to Santiago (`8fcf649e`). |
| 7 | Santo Domingo Declaration (26 Jun 2026) | declaration | official text to be located (UNESCO or the Dominican Government); lead: the OECD.AI catalogue entry in the CSV | Completes the Santiago, Montevideo, Santo Domingo series. |
| 8 | ACHPR Resolution 473 (2021) | resolution | https://achpr.au.int/en/adopted-resolutions/473-resolution-need-undertake-study-human-and-peoples-rights-and-art | |
| 9 | Windhoek Statement on AI in Southern Africa (9 Sep 2022) | declaration | https://unesdoc.unesco.org/ark:/48223/pf0000383197 | A person must open it (the library refuses robots). |
| 10 | Rome Call for AI Ethics (28 Feb 2020) | multi-stakeholder declaration | https://www.romecall.org/the-call/ | |
| 11 | Doha Declaration on AI and Human Rights (28 May 2025) | conference declaration | official text to be located on https://www.nhrc-qa.org/ | |
| 12 | Universal Guidelines for AI (23 Oct 2018) | civil-society principles | https://thepublicvoice.org/ai-universal-guidelines/ | Only if Law & Standards accepts non-governmental texts; a lead decision. |

Already queued, needing only a person: the Council of Europe Convention and China's Generative AI Measures (`api/data/releases/2026-12-01/intake-candidates.json`).

Not for Law & Standards: the CESI white paper (2018, superseded, unreadable by program) and the European Law Institute paper (an expert paper; it fits Research publications).

Repairs to existing records (a person, in the admin): UNESCO Recommendation `404d5020` (verify from the primary source; date 23 November 2021); ASEAN Guide `b31a57a3` (verify; address); Canada Directive `2cad4a58` (verify; dates); Vatican `45587447` (address and adoption date found); California `3ce78951` (address; 2026 amendments); addresses for OECD `da474eab`, Bletchley `96d3e158`, Seoul `b51b246c`, BRICS `a1a9c359`; a better address for Santiago `8fcf649e`; dates for Hiroshima `b0142c8e`. The addresses are in the CSV.

### (b) Binding instruments to code in the matrix next

| Order | Instrument | Why | Text | Expected shape |
|---|---|---|---|---|
| 1 | Canada, Directive on Automated Decision-Making (as amended 24 Jun 2025) | The reference public-sector instrument: impact assessment with four levels, notice, explanation, human involvement, recourse, peer review, publication. Binding on federal institutions, not on the private sector. | Official page, English and French, open to robots | Many "present" cells in risk, obligations and rights; "not found" for GPAI and penalties. Needs a new law-level attribute beside `scope_type`: who is bound (`addressees`: public bodies only). |
| 2 | Vatican City State, Decree N. DCCII (in force 1 Jan 2025) | A complete small binding regime with prohibited uses and a commission; short, so cheap to code. | Official PDF, Italian, 8 pages, about 3,200 words | Italian with working translations, as for Italy's Law 132/2025. |
| 3 | US federal executive layer, coded as one group: EO 13960, EO 14179, EO 14319, EO 14365, OMB M-25-21 and M-25-22 | Binding on agencies, and where the federal rules for government AI now sit (the OMB memoranda hold the "high-impact AI" duties). EO 14179 alone would be nearly empty. | govinfo.gov and whitehouse.gov | Same `addressees` attribute. Do not code the revoked EO 14110, EO 14141 or NSM-25. |
| 4 | El Salvador, Legislative Decree 234 | Already read and saved in batch 3 ("ready to code next"). | Saved text | |
| 5 | NSPM-11 | Only once it has a record; national-security scope, mostly "not found". Low priority. | govinfo.gov | |

Not to code: Colorado SB 24-205 (repealed; successor already coded).

### (c) A soft-law layer: recommendation

The 31 provisions ask whether a legal text contains a rule. Applied to a declaration they return 25 to 30 "not found" cells, which reads as "weak text" when the truth is "different kind of text". Three options were weighed:

1. The full 31 provisions for soft law. Rejected: mostly empty, and it puts a "present" in a UN resolution beside a "present" in the EU AI Act as if they were the same.
2. A short subset of the 31 (for example definition, prohibited practices, impact assessment, transparency, human oversight, redress, enforcement). Simple, but the legal provisions that matter most (penalties, registration, conformity assessment) never apply, and what soft law does contain (principles, follow-up machinery, endorsers) is lost.
3. **Recommended: a separate, small principle-level codebook, in the same table design, shown in its own view.** About 18 questions, each cell with the same evidence rule as the matrix (value, paragraph, exact quotation checked by program, note).

Proposed codebook "International AI instruments (soft law), version 1":

- **About the instrument (6, not quotation cells):** issuer type (intergovernmental body, summit, regional body, single state, multi-stakeholder, civil society); form (treaty, recommendation, resolution, declaration, principles, guidance, strategy); how adopted (vote, consensus, signature, endorsement); number of states or parties; addressees (states, organisations, all actors); follow-up machinery (reporting duty, review conference, working group, secretariat, none).
- **Content (11, each with quotation):** definition of AI (the same key as the matrix, `ai_definition`, so both layers feed one definitions view); human rights and dignity; fairness and non-discrimination; transparency and explainability; human oversight; safety, security and robustness; accountability and remedy; privacy and data governance; risk or impact assessment; prohibited or "red line" uses; sustainability and development or capacity-building.
- **Force (1):** strength of language, coded per content cell as "commits" (shall, commit, undertake), "calls on" (should, encourage, call upon), or "mentions" (recognises, notes). This is the one thing a legal matrix does not need and a soft-law one must have.

Values: present / partly / not found, as in the matrix, plus the strength value. Rules: one law-level attribute `instrument_class` = `binding_law`, `binding_public_sector`, `treaty`, `soft_law`, so views never mix them without saying so; the Council of Europe Convention stays in the legal matrix (it is a treaty) and is also coded here as the bridge between the two layers. Because adoption lists are a separate fact from content, endorsers go to the existing memberships data (`international.json` already holds memberships), not into cells.

Pilot set of 8, all with open official texts: OECD Recommendation, UNESCO Recommendation, Hiroshima Guiding Principles, Bletchley Declaration, Seoul Declaration, Paris Statement, UNGA resolution 78/265, ASEAN Guide. Roughly 8 x 12 = 96 quotation cells, about a third of one matrix batch. Second set: Santiago, Montevideo, Santo Domingo, BRICS, AU Strategy, HRC resolution, Global Digital Compact, New Delhi Declaration.

### (d) "Compare definitions" view

The matrix already holds what this needs: the `ai_definition` cell (the brief called it `definition_ai`) is filled for all 30 coded instruments, 28 with a word-for-word quotation and the defined term, 10 of them with a working translation. Details and the list are in `definitions-view.md`. It needs no new coding to start, only a page over the existing public endpoint; under the site rules it can appear only when the matrix page itself is public, and the wording needs the owner's approval.

### (e) "AI Resources" sections of the Sourcebook

Only the section headings are visible in the contents page (the lists themselves were not read, to stay within the lead-list use), so this compares categories, not items.

| Sourcebook section | What aipolicy holds | Gap and suggestion |
|---|---|---|
| National Strategies & Guidelines | 59 national AI strategy records for 57 jurisdictions, 59 guideline records, 20 action plans; 115 jurisdictions with at least one record | Good cover. Once the owner has the book, a person compares its country list with ours and files misses as candidates. |
| International Organizations' Statements and Reports | Instruments are held; reports are not a record type. Repository search finds no entry for the UN advisory body's final report "Governing AI for Humanity" (2024); the International AI Safety Report and UNESCO readiness assessments appear only in notes and observatory sources | Add a small "reference reports of international bodies" list to Research publications: UN advisory body report, International AI Safety Report (yearly), OECD definition memorandum (2024), UNESCO readiness assessment reports, Council of Europe HUDERIA methodology, OHCHR reports to the Human Rights Council, Commission Guidelines on the AI system definition (2025). Each is a strong citation for existing records. |
| Other Reports | Indices are covered in `methods_and_trackers` notes (Stanford AI Index, Oxford Insights, GIRAI, CAIDP index) | No action beyond the list above. |
| Organizations | 374 sources in the source registry (21 civil society, 16 intergovernmental, 19 research); 149 institution records, all national bodies | International and civil-society organisations exist only as sources, not as public profiles. If an "organisations directory" is wanted, it is a new small dataset; otherwise no gap. |
| CAIDP books, network, fellows | Not relevant to holdings | CAIDP's yearly index "AI and Democratic Values" is noted in our methods file as a cross-check; nothing to add. |

One more idea the book suggests: a **"commitments" block per jurisdiction** (which states endorsed the OECD Principles, UNESCO Recommendation, Bletchley, Seoul, Paris, New Delhi, signed or ratified CETS 225). The memberships data already exists in the November snapshot; the declarations missing above are the ones needed to complete it for Africa and Latin America.

## 5. Sources read today

Official: govinfo.gov (Federal Register texts of EO 13859, 13960, 14110, 14141, 14148, 14179, 14318; NSM-25; NSPM-11), tbs-sct.canada.ca, vaticanstate.va, soumu.go.jp, achpr.au.int, au.int, gub.uy, ungeneva.org (press release on the close of the 63rd session), treatydatabase.overheid.nl, oecd.ai, docs.un.org, gov.uk, asean.org, elysee.fr, minciencia.gob.cl, sdaia.gov.sa, cac.gov.cn, capitol.texas.gov, laws.e-gov.go.jp, law.go.kr. Search results were used to locate pages and for the items marked unverified.
