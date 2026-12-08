# AI Enforcement & Litigation Tracker (Europe), deep research round 2: independent check (8 Dec 2026)

**Gate: PASSED.** 0 of 26 records failed (0%; the limit is 5%). The batch is not held as a whole.

Checked by: independent check (Fable), not the researcher. File checked and rewritten in place: deep-r2-enforcement-europe.jsonl (26 records in, 26 out; none dropped). Every record carries a "check" object. No record is "not_sampled": the source of every record was re-opened.

## Counts
- Records: 26. Sources re-opened: 34 web addresses (all answered; the three Commission press pages load by script, so their text was read through the press corner's own document service).
- Passed: 22 (lines 1-7, 10 and 13-26; see table).
- Uncertain (not to be published until resolved): 4 (lines 8, 9, 11, 12).
- Failed: 0.
- Held: 1 (line 13, private individual who appears to be a minor; now marked "not in scope").
- Publishable (passed and no held_reason): 21.
- Records with a field corrected from the source: 5 (lines 16, 17, 18, 19, 25).
- Quotes: 142 quotes and source passages were compared by script with the re-fetched text; all are in the source (one differs only in spacing).
- Duplicates: none against batch-1.jsonl, deep-r2-enforcement-world.jsonl, existing.tsv or the published data in publish3/data-src. Related but different published cases (IM-75CEB7 DeepSeek order, IM-17D8D8 Grok images) are named in the records' notes.

## Per record (line number in the file)
| Line | Record | Check | What the check found |
|---|---|---|---|
| 1 | Garante: two Meta AI-training complaints rejected (n. 693, 694) | passed | Both decisions match. |
| 2 | Garante v. Menarini Silicon Biosystems, EUR 21,000 | passed | Operative part matches. |
| 3 | Garante v. AMAT Milan, EUR 9,000 | passed | Operative part matches. |
| 4 | Garante warning to a start-up (stress-detection plug-in) | passed | Rests on the authority's release; the warning is not published. |
| 5 | Garante request to Salesian schools' centre | passed | Request for information only; no finding. |
| 6 | DPC inquiry into X (Grok training) | passed | Announcement matches; current state not confirmed. |
| 7 | Hamburg authority, EUR 492,000 (automated credit card refusals) | passed | Release matches; date of the fine notice not published. |
| 8 | AEPD v. Aena, EUR 10,043,002 | uncertain | All fields match the resolution, but the decision date is not confirmed from an official source; main_date is the 2023 complaint date. |
| 9 | AEPD v. FC Barcelona, EUR 500,000 | uncertain | Same: fields match, decision date not confirmed; main_date is the 2023 complaint date. |
| 10 | AEPD v. Sidecu, EUR 96,000 | passed | Resolution matches; main_date is the payment date recorded in it. |
| 11 | AEPD v. Universitat Internacional Valenciana | uncertain | Matches the AEPD's summary, but the resolution was not found: number, date, sanction and appeal unknown. |
| 12 | AEPD, Social Links (closed, nothing found) | uncertain | Fields match; resolution undated, main_date is the 2023 complaint date. |
| 13 | AEPD v. private individual (AI-manipulated images) | passed, held | Facts match. Respondent acts through legal representatives (apparently a minor). Not in scope; stays held. |
| 14 | OLG Köln, Meta AI training (interim, refused) | passed | Release and judgment page match. |
| 15 | LG Köln, in-app AI tool and advertising | passed | Operative part matches. |
| 16 | LG München I, GEMA v. OpenAI companies | passed | Corrected status (see below). |
| 17 | LG München I, GEMA v. Suno | passed | Corrected status. |
| 18 | LG München I, AI overviews (interim injunction) | passed | Corrected status. |
| 19 | High Court, Getty Images v. Stability AI | passed | Corrected finding and outcome (mixed result). |
| 20 | Commission v. Meta, interim measures (AT.41034) | passed | Both releases match. |
| 21 | Commission v. Google, investigation (AT.40983) | passed | Release matches. |
| 22 | AGCM v. Meta, interim measures (A576) | passed | Release matches. |
| 23 | AGCM: DeepSeek, Mistral, NOVA AI commitments | passed | Release matches; decisions linked but not read. |
| 24 | AGCM v. Suno, investigation (CV278) | passed | Release matches. |
| 25 | AP v. Experian Nederland, EUR 2.7 million | passed | Decision read; date, articles and references corrected. |
| 26 | CJEU C-250/25 Like Company (AG opinion) | passed | Press release read in full; pending. |

## Corrections made (the source clearly showed the right value)
- Lines 16, 17, 18 (Munich): procedural_status "under_appeal" changed to "final_decision"; appeal_status now says an appeal is possible. The court only says the ruling is not final; no official source read shows that an appeal was lodged, and the tracker defines "under appeal" as a decision that is being challenged. final_status stays "pending".
- Line 19 (Getty v. Stability): finding "not_stated" changed to "violation", because the judgment states a finding (trade mark infringement established in part under s. 10(1) and 10(2)); outcome reworded to say that the copyright claim was dismissed and the trade mark findings are limited. One supporting quote added.
- Line 25 (Experian): decided_on and main_date set to 16 October 2025 (decision on objection); legal_frameworks given as the articles in the decision; respondent_name completed to "Experian Nederland B.V."; case_reference and outcome now say that the decision replaces the AP's decision of 6 December 2023; the decision PDF added as a source with quotes.
- Line 8 (Aena): note added: the latest date inside the PDF is 29 September 2025, not 3 September.
- Line 13: held_reason now begins "not in scope" and gives the checker's reason.

## What is still open
- Decision dates of four AEPD resolutions (lines 8, 9, 11, 12) are not published in the documents. Three of them use the complaint date as main_date, which is years before the decision and would distort any chart by date.
- Appeals: not confirmed from official sources for Aena, FC Barcelona, the three Munich rulings, LG Köln and Getty v. Stability.
- Nine decided records have no decided_on because the source gives none (lines 7, 8, 9, 10, 11, 12, 13, 18, 23). The tracker requires a decision date for decided statuses, so the importer has to handle this.
- sanction_type and appeal_status hold free text ("administrative fine", "not stated"), not the tracker's vocabulary values; the importer has to map them, as in batch 1.
- The finding vocabulary has no value for a mixed result (line 19).

## Scope
All 26 were tested against the dataset's rule (AI, automated decisions, profiling, facial recognition or algorithmic scoring is central). 25 are in scope. Line 13 is not (private individual). Three are in scope by a small margin and say so in their check notes: line 12 (nothing found), line 24 (consumer contract terms of an AI provider), line 25 (credit scoring service; the breaches concern legal basis and information).

## Sources: official and primary?
Yes for all 26: data protection authorities' own decisions and releases (Garante, AEPD, DPC, HmbBfDI, AP), competition authorities' releases (AGCM, European Commission), courts' own releases and judgment databases (NRW justice database, Bavarian justice site, gesetze-bayern.de, National Archives Find Case Law, Court of Justice). No record rests on news or on another tracker. A web search was used once as a lead for the Aena decision date; the date it gave comes from a private tracker and was not used.

## Names
No private individual is named in any record. Complainants are anonymised in the sources. Officials named in sources in a public role (commissioners, judges, an Advocate General) are not in record fields, apart from one Court of Justice quote that names the Advocate General.

Working files of this check (re-fetched sources, scripts, a copy of the file before the check): /tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/chk-enf-eu
