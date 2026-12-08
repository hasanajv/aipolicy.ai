# Inclusion rules: AI Law & Standards Database

Version 1, 8 Dec 2026. Read `COMMON.md` first. Sources of the existing method: `docs/codebooks/law-and-standards.md`,
`docs/INTELLIGENCE-HUB.md` §5, `api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md`, owner decisions 11 and 17.
Covers the three record types judged in this group: instrument records (`intel_record`), proposals for new records
(`intel_proposal`) and compute-threshold values (`lpm_threshold_value`).

## Definition: what counts as a record

One record = one **instrument**: a law, regulation, implementing or delegated act, binding or official guidance, a bill
with formal status (filed, numbered), a national strategy or policy, a standard, an export-control or chip measure, an
international agreement or declaration, or a body created by an official act. It is identified by its own number or, where
there is none, by issuer + title + date. Two instruments are two records even when one is published in the same notice.
A step in the life of an instrument (introduction, reading, adoption, signature, publication, entry into force,
amendment proposal, an opinion or assessment about it, a court ruling on it) is **not** a new record: it is a status event
of the instrument's record. Exception: an act that itself creates or formally approves rules (an implementing act, a
delegated act, guidelines adopted under the law, an amending law) is its own record, linked to the parent.

## Tests, in order (stop at the first "no")

| # | Question | If no |
|---|---|---|
| L1 | Is there **no** published record of the same instrument? Look up by: standard number with year and part (ISO/IEC 42001:2023); Official Journal, Federal Register or gazette document number (FR 2026-00789; Dz.U. 2026 poz. 1003); bill number with chamber and session; act or decree number; issuer + title + year. Also check the published record's other titles and the text of its summary. | `DUPLICATE` |
| L2 | Is it an instrument in its own right, not a step of a published instrument (see the definition)? A Commission opinion, assessment, report or communication about a published code, law or standard is a step. | `MERGE_AS_UPDATE` |
| L3 | Does at least one **opened** source (C2) name this instrument (title or number) and match its issuing jurisdiction (C4: the issuer named in the document, not the host website)? The repair search (C3) is mandatory when the listed source does not name it. A search-result snippet is not a source. | `SOURCE_DOES_NOT_SUPPORT` (re-admit) or `WRONG_SUBJECT` |
| L4 | Is it in scope: AI-specific, or a general instrument with AI provisions (automated decisions, profiling, biometric systems, synthetic content), or a chip/compute export control, or a data-protection base law that AI rules rely on, or an AI standard? | `OUT_OF_SCOPE` |
| L5 | Do opened sources support the **status** and the dates recorded (draft, bill filed, adopted, in force; each date)? A source published before the date it would have to support cannot support it. A Governor's or ministry's release supports a signing date and subject; duties, start dates and penalties come only from the text ("not stated" until read). | fix from an opened source, else `STATUS_UNSUPPORTED` (re-admit) |
| L6 | Verification label: is an official primary source (the text, the gazette, the legislature's or issuer's page, the standards body's catalogue page) among the opened sources? If yes: "verified against a primary source". If no: "secondary source only" (press, law firm, NGO, independent archive). Paywalled standards: title and status only. | label only, never rejects |

Publish when L1 to L5 pass; L6 sets the label.

## Source requirements

- At least one opened source that names the instrument (L3). Secondary sources are allowed for publication, labelled
  "secondary source only" (L6), as in the agreed decisions of 8 Dec 2026.
- Grade E secondary sources (aggregators, trackers: NCSL, IAPP, OECD.AI, regulations.ai summaries, Digital Watch) are
  leads only (`GRADES.E`): they never establish legal status alone. A copy of the instrument's own text hosted by an
  aggregator counts as a copy of the text (C2), and the record names the host.
- An opinion piece or article that predates the instrument cannot support it.

## Boundary cases (from the 8 Dec 2026 disagreements)

| Case | Why it was hard | Decision under these rules |
|---|---|---|
| ISO/IEC 22989, 23894, 42001 and 42005+42006 snapshot records (2843a1c2, 77762fc9, 14addcbc, cc6af482) | B judged scope and found iso.org blocked; A ran the duplicate lookup and found published records for each standard | L1: duplicates by standard number. **Reject `DUPLICATE`**. |
| BIS "Revision to License Review Policy for Advanced Computing Commodities" (proposal 4f8c0104) | Same: B checked the Federal Register record, A found the published record 0cede388 | L1: the same BIS rule (published 15 Jan 2026) is published as 0cede388. **Reject `DUPLICATE`**. |
| Poland, Act on Artificial Intelligence Systems (proposal a0d68da8) | Same | L1: Dz.U. 2026 poz. 1003 is published. **Reject `DUPLICATE`**; the proposal's dates go to the published record as fixes if they differ. |
| Commission opinion on the Code of Practice on Transparency of AI-Generated Content (proposal 64e31c1f) | A: a step of the published Code of Practice record; B: a distinct document | L2: an opinion about an instrument is a step. **Reject `MERGE_AS_UPDATE`**; the opinion of 8 July 2026 is added to record 7ed37390 as an event. |
| "Draft National AI Strategy 2025-2030 (version 5)" filed under Laos (722478b5) | The page is hosted on the Laos site of Open Development Mekong but the document is Cambodia's (published by Open Development Cambodia, Pentagonal Strategy, Cambodian ministry address) | C4: issuer is Cambodia; Cambodia's draft is published (50cea060). **Reject `WRONG_SUBJECT`**. |
| Colombia, PL 025 de 2026 Cámara (e186eec6) | Listed source is an opinion piece of 2025 that cannot support a 2026 bill; B opened the Gaceta del Congreso | L3 by repair: the Gaceta (official) names the bill, filed 21 July 2026. **Publish with fixes** (source replaced). |
| Armenia AI-labelling law (cc364c2c), Israel PET guidance (d2112d81), Kuwait draft strategy (8b0ce58b), Oman National Programme (1fb910a1) | Listed sources do not name the instrument. B "confirmed by search" (search results, Digital Watch, law-firm pages, press) without recording an opened page; A did not search | L3: the repair search is mandatory, but "confirmed by search" is not an opened source. As recorded: **reject `SOURCE_DOES_NOT_SUPPORT`** (re-admit). If the next judge opens IRIS Merlin or Armenpress (Armenia), the Privacy Protection Authority's page (Israel), the draft's text (Kuwait) or the Times of Oman / Oman Observer articles (Oman), the record is published with the source replaced (L6: secondary only, except official pages). |

## Reason codes added by this dataset

None; the shared codes cover every case.

## Disagreements of 8 Dec 2026

Judges A and B agreed on 125 of 138 items (90.6%). All 13 disagreements were A reject, B publish. Causes:

| Cause | Items |
|---|---|
| Duplicate lookup: A looked the record up among published records and found it; B judged scope and sources only | 6 |
| Source repair: the listed source does not name the instrument; B searched for a replacement, A did not (in 4 of 5 B's replacement was only "confirmed by search") | 5 |
| Unit: an opinion about a published instrument treated as a separate record | 1 |
| Jurisdiction: the host website's country taken for the issuer's | 1 |

| Item | A | B | A's reason (shortened) | B's reason (shortened) | Cause |
|---|---|---|---|---|---|
| cc364c2c-99eb-4b8a-b4c2-f4a4438c4b9f: Law on labelling of AI-generated content in broadcasting (amendments to … | reject | publish | Source opened (PanARMENIAN, 14 Apr 2026): a minister's speech on AI strategy; no law on labelling AI content in broadcasting is mentioned. Unsupported. | Listed source is a different article (a minister's speech; no law). The law itself is confirmed by search in IRIS Merlin (Council of Europe audiovisual observatory) and Armenpress: adopted 7 April 2026, new Article 9.1 of the Law … | Source repair: listed source does not name it; replacement only 'confirmed by search' |
| e186eec6-3043-4673-83c8-b4cd683e8c66: AI bill PL 025/2026 Camara | reject | publish | Source opened: the article is dated 24 July 2025 and names no PL 025/2026; it cannot support a bill filed in July 2026. | Listed source is an opinion piece of 24 July 2025 and cannot support a 2026 bill. The bill is confirmed in the Gaceta del Congreso (ponencia para primer debate, PL 025 de 2026 Cámara), re-opened: filed 21 July 2026. In scope. | Source repair: listed source predates the bill; B opened the official Gaceta, A did not search |
| d2112d81-979e-43ae-9d2d-32f0d32f702e: Guidance on the Use of Privacy-Enhancing Technologies in AI Systems | reject | publish | Source opened (Regulations.AI Israel summary): no guidance on privacy-enhancing technologies in AI is mentioned. Unsupported. | Listed page (regulations.ai summary) does not name this guidance. Confirmed by search: the Privacy Protection Authority's guide on privacy-enhancing technologies in AI systems (Pearl Cohen, 28 Jan 2026; MoFo lists February 2026). … | Source repair: replacement only search results / law-firm pages |
| 8b0ce58b-4e11-423a-9fb4-880302e7f1e4: Kuwait National AI Strategy 2025–2028 (draft) | reject | publish | Source opened through WebFetch: the King & Spalding article does not mention Kuwait or its AI strategy. Unsupported. | K&S page blocked (403). The draft is confirmed by search (Digital Watch hosts 'The Kuwait National AI Strategy (2025-2028) / Draft'); no adoption found; described as forthcoming in late 2025. In scope; status in_preparation is … | Source repair: replacement only a search result (grade E aggregator) |
| 722478b5-eed6-42d1-8447-7eb52aa48e13: Draft National Artificial Intelligence Strategy 2025-2030 (version 5) | reject | publish | Wrong country: the source page is Cambodia's draft strategy (published by Open Development Cambodia, Pentagonal Strategy). Duplicate of the published Cambodian record 50cea060. | Source re-opened (Open Development Mekong library record): 'Draft National Artificial Intelligence Strategy 2025-2030 (Version 5)' is held there. In scope. The summary already says content and adoption are not verified. The 0.86 … | Jurisdiction: host site's country vs issuer (Cambodia); duplicate |
| 1fb910a1-dcbd-4d83-a45a-3ff75aed58b5: National Program for Artificial Intelligence and Advanced Digital Technologies | reject | publish | Source opened: the post is about the draft National AI Policy consultation (Aug 2024); it does not mention the National Program for AI and Advanced Digital Technologies. See the separate Omani policy proposal. | Listed source is about a different instrument (the draft National AI Policy consultation, August 2024). The programme itself is confirmed by search (Times of Oman; Oman Observer): approved by the Council of Ministers on 19 … | Source repair: replacement only search results (press) |
| 2843a1c2-dbfa-4d6f-ab8f-7b6a3125605c: ISO/IEC 22989:2022 Artificial intelligence concepts and terminology | reject | publish | Duplicate of the published record for ISO/IEC 22989:2022. | iso.org blocked (403); the ISO catalogue entry appears in the search index with the publication date. In scope as an AI standard. Published 2022-07. | Duplicate lookup done by A only |
| 77762fc9-84c7-4915-89f1-3d6014508342: ISO/IEC 23894:2023 Artificial intelligence - Guidance on risk management | reject | publish | Duplicate of the published record for ISO/IEC 23894:2023. | iso.org blocked (403); the ISO catalogue entry appears in the search index with the publication date. In scope as an AI standard. Published 2023-02 (IEC: 2023-02-06). Not a duplicate of the MAS guidelines. | Duplicate lookup done by A only |
| 14addcbc-e69d-4226-b1e7-36be9bdb28db: ISO/IEC 42001:2023 Information technology - Artificial intelligence - … | reject | publish | Duplicate of the published record for ISO/IEC 42001:2023. | iso.org blocked (403); the ISO catalogue entry appears in the search index with the publication date. In scope as an AI standard. Edition 1, 2023-12. | Duplicate lookup done by A only |
| cc6af482-4668-4815-b6f8-3a074230a4b7: ISO/IEC 42005:2025 (AI system impact assessment) and ISO/IEC 42006:2025 … | reject | publish | Both standards (ISO/IEC 42005:2025 and 42006:2025) are already published as separate records. | iso.org blocked (403); the ISO catalogue entry appears in the search index with the publication date. In scope as an AI standard. Two standards in one record: ISO/IEC 42005 (published 2025, reported May) and ISO/IEC 42006 … | Duplicate lookup done by A only (two standards in one record) |
| proposal:4f8c0104-9e89-4669-b0ba-2bb35a89d430: Revision to License Review Policy for Advanced Computing Commodities | reject | publish | Duplicate of the published record 0cede388 (BIS final rule revising licence review policy for advanced computing chips). | Federal Register API record for this document re-opened on 8 Dec 2026 (the HTML page shows a CAPTCHA to automated readers): title, agency (BIS), action type, publication and effective dates match, and the quoted abstract is word … | Duplicate lookup: B found no duplicate, A matched the published BIS rule |
| proposal:64e31c1f-c89d-4786-9463-c8e5f3981ccc: Commission opinion on the assessment of the Code of Practice on Transparency of … | reject | publish | Verified, but it is a status step for the published Code of Practice record 7ed37390, not a separate instrument. Add it there as an update (Commission opinion of 8 July 2026). | Commission page re-opened (9 Jul 2026); quotes found. A Commission opinion is a distinct document: publish and link it to the published Code of Practice record, whose status should also mention it. | Unit: a step (opinion) of a published instrument vs a separate document |
| proposal:a0d68da8-c3cb-49b1-a716-a3c11bf7ecd3: Act on Artificial Intelligence Systems | reject | publish | Duplicate of the published record ec4d… (Act of 3 July 2026 on artificial intelligence systems, Dz.U. 2026 item 1003). Dates in this proposal also differ from it. | Official Journal of Laws text re-opened (Dz.U. 2026 poz. 1003): Act of 3 July 2026, published 27 July 2026, in force 14 days after publication. In scope. The recorded adoption date is the President's signature. | Duplicate lookup done by A only |

## Test of these rules

Method as in `enforcement.md` (two separate runs, Sonnet and Opus, no tools, worked examples and disagreements removed
from the rules they saw; evidence in `tests/law-standards-evidence.jsonl`, results in `tests/law-standards-results.json`).

| | Items | Two passes agree | Note |
|---|---|---|---|
| Disagreement set | 13 | 13 (100%) | 12 reject, 1 publish (Colombia, source replaced); reason codes differ on 1 (Laos: `DUPLICATE` vs `WRONG_SUBJECT`) |
| Agreed controls | 5 | 5 (100%) | 4 of 5 match the earlier agreed decision |

The one control that changes is deliberate: the Moroccan AI agency bill (74134528) was published by both judges on
search results alone; under C2 and L3 a search result is not a source, so both passes reject it (`SOURCE_NOT_OPENED`,
re-admit). **44 of the 116 agreed publishes mention search results in a judge's reason, and for about 20-25 of them a core
fact (date, adoption, number) rests on search results only** (count from the judges' reasons, not re-checked). Under these rules each needs one opened page for that fact before publication. This is a tightening, not a
source of disagreement, and is put to the owner in `PUBLIC-WORDING-PROPOSALS.md` (decision point D2).

Agreement estimate for the whole group: before 90.6% (125/138); with these rules about 97-99%. Residual risk: whether a
later step is "its own instrument" (L2) for acts the definition does not list, and duplicates whose titles differ
(mitigated by looking up numbers, not titles).
