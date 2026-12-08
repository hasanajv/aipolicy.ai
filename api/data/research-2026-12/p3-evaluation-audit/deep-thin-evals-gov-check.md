# AI Evaluation & Audit Database: track B2 thin sections (government and public evaluations), independent check (8 Dec 2026)

**Gate: PASSED.** 0 of 36 records failed (limit: 5%).

File checked: `deep-thin-evals-gov.jsonl` (36 records). Checked by: independent check (Fable), who did not write the records.
Every record was checked (100%, no sampling). All 48 source addresses were opened again on 8 Dec 2026. 43 answered; 5 did not (see Problems). The checker's original copy of the file is kept at `<scratchpad>/chk-gov/orig-backup.jsonl`.

## Counts
| Result | Records |
|---|---|
| Passed | 32 |
| Verified via proxy | 0 |
| Held (not to be published) | 4 |
| Failed | 0 |

- Quotes: 311 quoted passages (field texts, outcome quotes, source quotes, `quotes` entries) were matched by script against the re-downloaded sources. All 311 matched after corrections. The 2 replacement quotes added by the checker were matched separately.
- Duplicates: none. Checked against the preview database (72 evaluation rows, read from a separate copy that was deleted afterwards), `batch-1.jsonl`, `deep-r2-evaluation-audit.jsonl`, `deep-thin-evals-third.jsonl`, `evaluation-audit/backfill-r1-evaluations.jsonl` and the adjudication files. Matches were checked by report address, key, evaluator and system. Seven AISI posts (017, 019, 023-026, 036) also appear in the **observatories** dataset (`p3-observatories/batch-1.jsonl`, `deep-r2-obs-safety.jsonl`). That dataset is separate, so these are not duplicates within this database. Shared report addresses inside this file (001/002, 006/007, 015/016) cover different systems in the same report, so they are not duplicates either.
- Private individuals: none named in any record. Record 024's source says the agent inferred an operator's full name; the record does not give it.
- Lint (`research-lint.mts`): 0 errors, 21 warnings (19 sources with no archive copy, 2 missing-value codes).

## Held (4)
1. `nl-rekenkamer-2024-10-focus-op-ai-rijksoverheid` (009). The researcher's hold is confirmed. The audit covers AI use across 70 organisations, not one system, and that question waits for an owner decision.
2. `no-riksrevisjonen-2024-09-ki-i-staten` (032). The researcher's hold is confirmed for the same reason: an audit across central government.
3. `gb-aisi-2026-04-propensity-inference-23-models` (023). **New hold.** The post names no model it tested. SEARCH-RULES EVA-1 covers publications that test a named model or system.
4. `gb-aisi-2026-03-sandboxescapebench` (025). **New hold**, for the same reason: the models are not named in the post.

## Corrections made (9 records; each one is noted in the record's `check.notes`)
- **Developer not stated by source (017, 020, 026):** changed to "not stated". These AISI posts name models but not developers, and the developer had been inferred from the model name.
- **019:** developer changed to "Google (named in the post); other developers not stated". The post names Google but not Anthropic or OpenAI.
- **Singapore 2025 pilot (029, 030, 031):** independence changed from "commissioned" to "not stated". The quoted sentences only describe the tester; no source says the deployer commissioned or paid for the test. This matches the coding of the 2026 sandbox case studies. For 030 the tester is described as "an industry partner of HTX"; the notes keep that.
- **013 (Commerce OIG):** the independence source www.ignet.gov answered HTTP 406. It was replaced by 5 U.S.C. 402(b) on govinfo.gov (official), quoted: "established in order to create independent and objective units". That quote was re-read and confirmed.
- **014 (VA OIG):** the supporting landing-page quote could not be re-read (HTTP 406) and is not in the memorandum. It was replaced by the memorandum's own sentence: "findings will be included in the final report, following completion of standard review processes."

## Things readers and the importer should know
- In 011, 012 and 013, the Oversight.gov landing pages cited as supporting sources answered HTTP 406. Their quotes were found word for word in the report PDFs on the same portal.
- 010 (NAO, Justice Transcribe): the 20% inaccuracy figure is HMPPS's own, reported by the NAO. The "tested" dates are the NAO's interview period. The record states both points.
- 014 is a preliminary result memorandum, not a final report.
- 029-031: the dates are year only ("2025"); the importer must not invent a day. The case-study PDFs sit under an upload path from 2026/08.
- 001-008 are audits of public-sector algorithms (`public_sector_algorithm`). They are in scope under EVA-5 ("audits of AI or algorithm use by public bodies"); the sources do not always say that the system is AI.

## Problems
- These sources could not be reached on 8 Dec 2026: oversight.gov landing pages (4, HTTP 406) and www.ignet.gov (HTTP 406). None of them carries a field on its own after the corrections above.
- archive.org/wayback/available answered HTTP 429, so the new govinfo source has no archive copy.
- Disk is at about 96% (1.7 GB free). The database copy and the downloaded PDFs were deleted; only text extracts remain, in `<scratchpad>/chk-gov/`.
