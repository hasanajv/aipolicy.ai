# AI Remedy Database, deep research round 2: independent check (8 Dec 2026)

**Gate: PASSED.** 31 records checked (100%, no sampling): 31 passed, 0 uncertain, 0 failed, 0 not sampled. Failure rate 0% (limit 5%).

Checked by: independent check (Fable). File checked and rewritten in place: `deep-r2-remedy.jsonl` (31 records, none dropped; every record now carries a `check` object). The file as it stood before the check is kept in the checker's scratchpad (`remedy-check-fable/deep-r2-remedy.before-check.jsonl`).

## What was done
- Every source of every record (30 documents) was fetched again by the checker on 8 Dec 2026, independently of the writer's saved copies, and turned into text. All 506 quote passages (source quotes, field texts, extra quotes) were found word for word (whitespace and Unicode normalised). Two pages (Planalto, IMPO) are ISO-8859-1 and need that decoding.
- For each quote the surrounding text was read to confirm the article or section number, the dates, and that title and summary say no more than the source.
- Scope: all 31 are routes to an explanation, review, challenge, complaint or compensation, which is the dataset's definition (docs/ACCOUNTABILITY-REMEDY.md). None held as "not in scope".
- Sources: all official and primary (official journals and legislation sites, legislatures, regulators' own pages). Two are official texts without legal force and say so: the AI Act consolidated text of 27 July 2026, and Fedlex's English version of the Swiss Act.
- Duplicates: none against the 28 existing records (existing.tsv), batch-1.jsonl (8 outcome records) or the publish3 snapshot; keys are unique within the file. The three "next to an existing record on purpose" cases (EDPS/Article 85, UK Article 22C and section 164A, Quebec section 65.2) are distinct routes.
- Private individuals: none named. Allegations: none. Advice wording in titles and summaries: none.

## Corrections made (9 records; each is listed in the record's `check.corrected_fields` and notes)
1. EU Product Liability Directive: time-limits field held the transposition deadline; replaced by Article 16(1) (limitation period of three years). Old quote kept under `quotes.transposition_deadline`.
2. DSA Article 21: kind of body "other public body" changed to "not named" (certified bodies can be private).
3. AI Act Article 85 (EDPS) and 4. Article 87: formal status "not stated" changed to "in force", start date 2 August 2026, from Article 113 of the consolidated text.
5. AI Act Article 110: formal status changed to "in force", start date 27 July 2026 (Article 113, point (d)); time-limits field set to "not stated" (the quote was an application date).
6. Brazil LGPD Art. 20: kind changed from "human review" to "right to contest or object" (the current wording does not say a person does the review).
7. Nigeria section 37: formal status changed to "in force" (Gazette: "[12th Day of June, 2023]" beside the marginal note "Commencement"); the writer had left this for the checker.
8. Mexico Artículo 26: formal status changed to "in force"; start date changed from 20 March 2025 (publication) to 21 March 2025 (first transitional article); the writer had left this for the checker.
9. Colorado SB26-189: the checker opened the session law (chapter 131) linked from the bill page. Legal basis now quoted (C.R.S. 6-1-1705(1)(a)); formal status "adopted, not yet applicable" (takes effect 1 January 2027); summary now carries the limit "to the extent commercially reasonable". Second source added.

## Confirmed points the writer flagged
- Chile: Ley 21.855 was opened by the checker on Ley Chile. Its Artículo único, N° 2, moves the entry into force of Ley 21.719 to 15 October 2027. Any other record on the platform that says 1 December 2026 needs the same correction.
- Australia APP 1.7: commencement 10 December 2026 confirmed in the amending Act's table.
- UK Article 22C (5 February 2026) and section 164A (19 June 2026): commencement annotations confirmed.

## For the reviewer (not errors)
- Status changes soon: EU product liability (9 Dec 2026), Australia APP 1.7 (10 Dec 2026), Colorado (1 Jan 2027).
- Remedy type "compensation paid" in four records (EDPS Article 63, South Africa section 74, Nigeria section 37, China Article 24) is quoted from a separate court route in the same law, not an outcome of the route in the title. The records say so.
- Three EU directive records are "in force" on the directive's own dates; national transposition was not checked.
- New Zealand: the Charter is dated "July 2020" only; the day in the start date is a placeholder.
- The EDPS AI Act page address now redirects to `/our-work/our-role-under-ai-act/complaints-under-ai-act_en`; the record keeps the address the writer used (it still resolves).
- The Colorado session law prints new text in capitals and pdf extraction puts a space before some commas; quotes were matched with whitespace removed.
