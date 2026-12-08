# AI Evaluation & Audit Database: track B2 third-party and developer evaluations, independent check (8 Dec 2026)

**Gate: PASSED (batch not held).** 0 of 39 records failed (limit: 5%).

File checked: `deep-thin-evals-third.jsonl` (39 records, eva-2026-12-b3-third-001..039). The checker (Fable) did not write the records.
Every record was checked (100%, no sampling). All 40 source addresses were downloaded again on 8 Dec 2026. All returned HTTP 200 and were read.

## Counts
| Result | Records |
|---|---|
| pass | 31 (3 of them corrected) |
| hold (for the judge panel, owner decision 17) | 8 |
| fail | 0 |
| verified_via_proxy | 0 (no proxy used) |

- **Quotes:** a script matched 325 quoted passages against the re-downloaded sources. It checked every `*_text` field, every outcome, the `quotes` map and every `sources[].quote`.
  - All quotes match word for word, after normalising whitespace, quote marks and spaces before punctuation.
  - The 12 "misses" are the literal values "not stated" in the independence and outcome fields. They are missing-value codes, not quotes.
- **Dates:** the `published_on` value of all 39 records was found on its page (037 is month-only, "July 2026").
- **Duplicates:** none were found. The comparison covered:
  - the preview DB copy (72 evaluation rows; read from a private copy that has since been deleted; no writes, no lock taken);
  - every `research-2026-12/**/*.jsonl`, including batch-1, deep-r2, deep-thin-evals-gov (36 lines) and evaluation-audit backfill.
  - Same-system matches come from other evaluators' publications and are not duplicates: UK AISI and Irregular on GPT-5.6 Sol, GPT-6 Astra and Gemini 4 Argon; CAISI and Irregular on GLM-5.3; batch-1 METR on Mythos 5.2.
- **Private individuals:** one record (004) quoted a named METR staff member. The name was removed under owner decision 17 (see corrections). No other record contains a name taken from a page's author or contributor lines.
- **Archive (Wayback availability API, re-checked):**
  - 001, 003 and 038 have no snapshot.
  - 002's only snapshot is HTTP 204, so "not saved" is correct.
  - 010 and 033: the API returned nothing on the re-check (likely intermittent). Their stored snapshots were kept.
  - All other stored snapshots were confirmed as HTTP 200.

## Held (8)
| Record | Why held |
|---|---|
| 007 | Evaluation of an organisation (Anthropic's R&D process), not of a system. Researcher's hold confirmed. |
| 010 | Incident investigation (OpenAI agents / Hugging Face). Needs a choice between this database and the Incident Map. Researcher's hold confirmed. |
| 023 | No results or outcome published. Researcher's hold confirmed. |
| 028 | Transluce study of 77 model variants from 8 developers. Rule EVA-7 says studies not tied to one model are leads. New hold by the checker. |
| 033 | Epoch study of 6 models, flagged under EVA-7. New hold by the checker. |
| 034, 038, 039 | Developer self-reports (OpenAI GPT-6.2 card, Anthropic Fable/Mythos 5.2 card, Gemini 4 Argon card). EVA-9 says these are held until a decision on self-reports. Fields are confirmed. |

On 039: the country codes GB and US are not stated on the card. They are inferred from the developer, so the judges should confirm them or set "not stated".

## Corrections (3 records; old values kept in `check.fields`)
- **004:** two fields quoted a named METR staff member. Under owner decision 17 the name was removed:
  - `methodology_text` became an elided quote: "...a METR staff member [...] recently spent...".
  - `findings_text` was replaced by an unnamed verbatim sentence from the same page. The name is also redacted in the stored old values.
- **016:** `results_text` was a sentence about method (the GPQA check). It was replaced by the RE-Bench result sentence from the same page.
- **017:** `results_text` stopped before the figure. It now quotes the 35-minute time horizon, with the footnote marker elided.

## Notes for the importer and judges
- **Independence coding:**
  - 001 is coded joint_with_developer, which fits the codebook because the developer could review and edit. Batch-1 coded the companion METR Mythos 5.2 summary as independent_stated. Align the two.
  - 002/011/012 (OpenAI approval of the posts) and 037 (veto rights not used) are coded joint_with_developer. Both readings are defensible.
- **Country "not stated" (15 records):**
  - The importer requires a country before a record is published, so these 15 will not publish until it is filled in.
  - Possible sources: FAR.AI's privacy policy (far.ai/privacy-policy) says "FAR AI, Inc. ... a 501(c)(3)", "governed by the laws of the State of California and the United States of America". Transluce's site says "Independent 501(c)(3) nonprofit".
  - These pages were not added to the records, so the researcher's "never guess" choice stands.
  - METR is coded US without a location stated on the pages; this follows the batch-1 precedent.
- **Developer "not stated"** in 022, 025, 026, 031 and 033 is correct: the pages do not name the developer as such.
- **013 and 019** each cover several models in one METR report. They pass under EVA-3, which has no one-model rule.

## Problems
None that stopped the check. The Wayback availability API rate-limited (HTTP 429) on the first pass; a second pass succeeded. Disk was 92-96% full: the checker's DB copy and raw downloads were deleted. Small text copies remain in the scratchpad folder `chk-third/`.
