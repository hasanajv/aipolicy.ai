# Inclusion rules: AI Enforcement & Litigation Tracker

Version 1, 8 Dec 2026. Read `COMMON.md` first. Sources of the existing method: `docs/codebooks/enforcement.md`,
`docs/ENFORCEMENT.md`, `api/data/research-2026-12/p3-enforcement/SEARCH-RULES.md`, owner decisions 11 and 17
(`docs/prompts/OWNER-DECISIONS-2026-12-08.md`), and the tie-break of 8 Dec 2026
(`api/data/research-2026-12/adjudication/enforcement-final.md`).

## Definition: what counts as a record

One record = one **legal action** by or before a public authority or a court, about an AI or automated system, in which
that system is central. A legal action is: an investigation opened, a complaint or lawsuit filed, a preliminary finding,
a decision, order, judgment or sanction, a settlement of a filed case, or a closure. Several steps of the same matter
(investigation, decision, appeal) are one record with dated events, not several records.

## Tests, in order (stop at the first "no")

| # | Question | If no |
|---|---|---|
| E1 | Is there **no** published record of the same matter? Look up by case or file number, decision number, docket number, and by authority + respondent + subject. (A later step of a published matter is an update.) | `DUPLICATE` or `MERGE_AS_UPDATE` |
| E2 | Was the action taken **by or before a public authority or a court** (regulator, ombudsman, equality body acting under its powers, tribunal, court, professional regulator such as a legal services board)? A settlement counts only if a claim was filed with a court or tribunal. A private settlement with no filing does not. | `OUT_OF_SCOPE` |
| E3 | Is an AI or automated system **central** to the action, that is, named in the alleged violation, the order or the reasoning? This includes: automated decisions, profiling, scoring, facial or other biometric recognition, generative AI output (including deepfakes and AI-invented citations filed in court), recommender and ranking algorithms. A passing mention, or a pure data breach, is not central. | `OUT_OF_SCOPE` |
| E4 | Is the respondent anyone other than a minor? **Any** person or organisation is in scope. A natural person (a lawyer sanctioned for AI-invented citations, an individual fined for deepfakes) is in scope: names are removed (C6) and the entity link stays empty. The entity types CO, ORG, AUTH, INST, DEPT describe only which respondents can be linked to the entity register; they are not a scope rule. **Exception:** proceedings against a minor (juvenile court, or a respondent the source says is or appears to be under 18) are not published. | `MINOR_RESPONDENT` (final) |
| E5 | Was at least one **official source opened and read** (C2): the decision, the judgment, the filing, or the deciding authority's own publication (press release, register entry, statement)? It counts when read on the authority's or court's site, an official mirror (including AustLII, SAFLII, Kenya Law, CanLII, BAILII), the gazette, a court docket mirror, an archive copy, or as a complete copy of the document hosted elsewhere. A press article, law-firm note, NGO analysis or a party's counsel that cites, links or summarises the document does **not** meet E5, even when the document's citation is known and the official site refuses automated access. | `NO_OFFICIAL_SOURCE` (re-admit; keep fixes and names to remove in the record) |
| E6 | Do opened sources support the **core facts**: authority or court, type of action, date, procedural status, and the outcome or sanction? (Status rules from the codebook: an investigation is never a finding; a proposed order is not an outcome until entered; an amount is a sanction only if decided or paid.) Facts that are not supported are removed (`publish_with_fixes`); if the procedural status itself is not supported, the record is rejected. | `STATUS_UNSUPPORTED` (re-admit) |
| E7 | If the matter is not final: does the record give the respondent's position, or say that none was found in the sources consulted? (Fix if missing.) | fix, never reject |

Publish when E1 to E6 pass (E7 by fix).

## Source requirements

- At least one official source under E5. Owner decision 11's fifth proxy (a reliable secondary source quoting the
  document) may support facts, with the standing proxy note, but never replaces the official source in this tracker,
  because the public method says "actions we could trace to official sources we opened and read".
- Secondary sources (press, law firms, NGOs, the parties) may add facts and the respondent's position. A source written by
  a party or its counsel is attributed ("according to Naver's counsel").

## Boundary cases (from the 8 Dec 2026 disagreements)

| Case | Why it was hard | Decision under these rules |
|---|---|---|
| EN-1B17CA5D, Victorian Legal Services Board varies a solicitor's practising certificate for AI-invented citations | Judge A read the entity-type list as a scope rule and rejected a natural-person respondent | E4: natural persons are in scope. E5: the regulator's own statement (lsbc.vic.gov.au) was opened. **Publish**, solicitor not named. |
| EN-8C30D4A3, 2024 BCSC 285 (costs against counsel for ChatGPT-invented cases) | Same as above | E4 in scope; E5 judgment opened on bccourts.ca. **Publish**, all names removed. |
| EN-6F3B7A18, eSafety Commissioner v [respondent], civil penalty for deepfakes | Natural person; judgment identified but federal court site refused access | E4 in scope; E5 fails (only Information Age opened). **Reject `NO_OFFICIAL_SOURCE`**, re-admit when the judgment ([2025] FCA 1191) or eSafety's release is opened. |
| EN-8FDE3FCE, IEJ v Minister of Social Development | The judgment PDF was opened from the applicant's site, SAFLII refused | E5: a complete copy of the judgment counts wherever hosted. **Publish**, appeal as reported by the press (attributed). |
| EN-27A36A8B Newby v Adelphi; EN-2BA269E3 Bunnings (ARTA); EN-40AD41D8 Clearview (OAIC); EN-50FB050A Kenya NIIMS; EN-5869B2C9 7-Eleven (OAIC); EN-606F605F Kmart (OAIC); EN-DCA5ACF9 Naver (Supreme Court of Korea) | Official document identified by citation; only press, law-firm, NGO or counsel's pages opened (official sites answer 403) | E5 fails. **Reject `NO_OFFICIAL_SOURCE`** (re-admit). Next round: archive copies (decision 10) or the legal information institutes from another route. |
| EN-D289A903, Uber Eats facial-recognition discrimination claim, settled | A filed Employment Tribunal claim was settled; only BBC opened; the EHRC (funder of the claim) release refused access | E2 passes (claim filed). E5 fails: no tribunal document or deciding authority's publication opened; the EHRC funded the claimant and is not the deciding body. **Reject `NO_OFFICIAL_SOURCE`**. |

Re-decided by these rules, all 12 match the tie-break of 8 Dec 2026 (3 publish, 9 reject).

## Reason codes added by this dataset

- `MINOR_RESPONDENT` (E4, final): the respondent is or appears to be a minor (agreed rejects EN-4A8E05E0, EN-7BF6CEE1,
  EN-F0DFB11A).

 The re-admission condition for `NO_OFFICIAL_SOURCE` is written in the record's
reason as "re-admit when <document> is opened (<citation or URL>)".

## Disagreements of 8 Dec 2026

Judges A and B agreed on 64 of 76 items (84.2%). All 12 disagreements were A reject, B publish. Causes:

| Cause | Items |
|---|---|
| Source type: the official document was identified (citation, link) but only press, law-firm, NGO or counsel's pages were opened | 9 |
| Scope: A treated a natural-person respondent as out of scope (the entity-type list of the respondent link), B did not | 3 |
| Access: one judge opened an official copy the other could not reach | 3 (overlap with the above) |

| Item | A | B | A's reason (shortened) | B's reason (shortened) | Cause |
|---|---|---|---|---|---|
| EN-1B17CA5D: Proceedings — A Victorian solicitor (user of the tool) | reject | publish | Out of scope: the respondent is a natural person, and the tracker covers companies and public bodies only (entity types CO, ORG, AUTH, INST, DEPT). The subject is an individual solicitor, and the record rests on trade press only. | Regulator's own statement found and opened (lsbc.vic.gov.au, 'Statement on the Mr Dayal matter'): certificate varied 19 Aug 2025; conditions match the Lawyers Weekly article. In scope (sanction for AI-generated false citations). … | Scope: natural-person respondent (entity-type list read as scope rule); also access (B opened regulator's statement) |
| EN-27A36A8B: Matter of Newby v. Adelphi University, 2026 NY Slip Op 26021 (New York Supreme … | reject | publish | Not published: the tracker method requires at least one official source (the decision, judgment, filing or the authority's own publication) and excludes press-only cases. Only a law-firm note could be opened; nycourts.gov is … | LCW note (26 Feb 2026) re-opened: petition granted, violation annulled, record expunged; official citation 2026 NY Slip Op 26021. nycourts.gov refuses automated access (403), so the slip opinion itself was not read; the citation … | Source type: official document identified by citation but not opened |
| EN-2BA269E3: Bunnings Group Limited and Privacy Commissioner (Administrative Review … | reject | publish | Not published: the tracker method requires at least one official source (the decision, judgment, filing or the authority's own publication) and excludes press-only cases. Only press could be opened; the tribunal decision on … | iTnews (5 Feb 2026) re-opened; it links the Tribunal's decision on AustLII ([2026] ARTA 130). AustLII refuses automated access (403), so the decision text was not read; the official decision is identified and linked. Facts in the … | Source type: official document identified by citation but not opened |
| EN-40AD41D8: OAIC determination against Clearview AI, Inc. (2021); no further enforcement … | reject | publish | Not published: the tracker method requires at least one official source (the decision, judgment, filing or the authority's own publication) and excludes press-only cases. Only a trade-press article could be opened; the OAIC … | Information Age (22 Aug 2024) re-opened; it quotes the Privacy Commissioner's own statement and the OAIC's position that the 2021 determination stands. The official determination is identifiable; oaic.gov.au refuses automated … | Source type: official document identified by citation but not opened |
| EN-50FB050A: High Court of Kenya: judgment of 30 January 2020 on NIIMS (petitions including … | reject | publish | Not published: the tracker method requires at least one official source (the decision, judgment, filing or the authority's own publication) and excludes press-only cases. Only an NGO analysis could be opened; the judgment on … | Privacy International analysis re-opened: ruling of 14 Oct 2021 (roll-out decision quashed, impact assessment ordered) and judgment of 30 Jan 2020; PI took part in the 2020 case and links that judgment on Kenya Law (kenyalaw.org … | Source type: official document identified by citation but not opened |
| EN-5869B2C9: OAIC determination: Commissioner initiated investigation into 7-Eleven Stores … | reject | publish | Not published: the tracker method requires at least one official source (the decision, judgment, filing or the authority's own publication) and excludes press-only cases. Only trade press could be opened; the OAIC page is blocked … | iTWire (14 Oct 2021) re-opened; it reproduces the OAIC's news release and links it and the full decision. oaic.gov.au refuses automated access (403); the official publication is identified and linked. Facts match. | Source type: official document identified by citation but not opened |
| EN-606F605F: Commissioner Initiated Investigation into Kmart Australia Limited (Privacy) … | reject | publish | Not published: the tracker method requires at least one official source (the decision, judgment, filing or the authority's own publication) and excludes press-only cases. Only press could be opened; the OAIC determination ([2025] … | SBS News (18 Sep 2025) re-opened: finding against Kmart (28 stores), Kmart 'disappointed' and reviewing appeal options. The review before the Tribunal is NOT in any source I opened (the SBS sentence concerns Bunnings): remove it. … | Source type: official document identified but not opened; status (tribunal review) unsupported |
| EN-6F3B7A18: eSafety Commissioner v [respondent] (Federal Court of Australia; civil penalty … | reject | publish | Out of scope: the respondent is a natural person, and the tracker covers companies and public bodies only (entity types CO, ORG, AUTH, INST, DEPT). A civil penalty against a private individual; the cited source is press and the … | Information Age (30 Sep 2025) re-opened: AUD 343,500 plus costs, civil case brought by the eSafety Commissioner. The official judgment (eSafety Commissioner v [respondent] (No 4) [2025] FCA 1191, 26 Sep 2025) and eSafety's own … | Scope: natural-person respondent; source type: judgment identified but not opened |
| EN-8C30D4A3: Zhang v. Chen (Supreme Court of British Columbia, ruling reported 26 February … | reject | publish | Out of scope: the respondent is a natural person, and the tracker covers companies and public bodies only (entity types CO, ORG, AUTH, INST, DEPT). The order was against an individual lawyer. An official judgment exists (2024 … | CBC (26 Feb 2024) re-opened; the court's own judgment was found and opened (bccourts.ca, 2024 BCSC 285). Official source attached. The parties are private individuals in a family case and the lawyer is a private professional: … | Scope: natural-person respondent; access (B opened the judgment) |
| EN-8FDE3FCE: Institute for Economic Justice and #PayTheGrants v Minister of Social … | reject | publish | Not published: the tracker method requires at least one official source (the decision, judgment, filing or the authority's own publication) and excludes press-only cases. Only the applicant's own page and press could be opened; … | IEJ statement re-opened; it links the High Court judgment (PDF opened: Gauteng Division, Pretoria, case 071891/2023, 23 Jan 2025). The appeal, missing from the cited source, is confirmed by Daily Maverick (26 Aug 2026, opened): … | Source type: copy of the judgment on a non-official host; access |
| EN-D289A903: Discrimination claim against Uber Eats UK over facial-recognition identity … | reject | publish | Not published: the tracker method requires at least one official source (the decision, judgment, filing or the authority's own publication) and excludes press-only cases. An out-of-court settlement reported by one broadcaster; no … | BBC News (26 Mar 2024) re-opened: out-of-court settlement with a payout, courier reinstated, Uber's statement; the Equality and Human Rights Commission (the statutory equality body) funded the case and its own release exists but … | Source type: settled claim with no tribunal document; funder's release not opened |
| EN-DCA5ACF9: KFTC corrective order against Naver (2021); Supreme Court of Korea Decision … | reject | publish | Not published: the tracker method requires at least one official source (the decision, judgment, filing or the authority's own publication) and excludes press-only cases. Only an article by the respondent's counsel could be … | IFLR article by Naver's counsel (23 Oct 2025) re-opened: KRW 26.6 billion order (January 2021), High Court dismissal on 14 Dec 2022, reversal and remand by the Supreme Court, Decision 2023Du32709, 16 Oct 2025. The official … | Source type: decision identified by number via the party's counsel only |

## Test of these rules

Method (`tests/run_test.py`): the 12 disagreement items and 6 agreed items (controls: 3 publish, 3 reject) were
re-decided twice, in two separate model runs (Sonnet and Opus) with no tools, from `COMMON.md` and this file with the
"Boundary cases" and "Disagreements" sections removed, so neither pass saw the earlier answers. Each item carried only the
record and neutral facts from the fetch log (`tests/enforcement-evidence.jsonl`: what was opened, with which result, and
what it says), never a judge's decision. Results: `tests/enforcement-results.json`.

| | Items | Two passes agree | Match the tie-break / agreed decision |
|---|---|---|---|
| Disagreement set | 12 | 12 (100%) | 12 |
| Agreed controls | 6 | 6 (100%) | 6 |

Agreement estimate for the whole group: before 84.2% (64/76); with these rules about 97-100%. The remaining risk is
facts, not rules: whether a respondent is a minor, and whether a copy found elsewhere is the complete official document.
The shared fetch log (C1) removes the access part.
