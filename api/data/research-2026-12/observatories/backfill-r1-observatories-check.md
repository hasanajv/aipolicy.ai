# Check: backfill-r1-observatories.jsonl (Track B1, observatories)

Checked on 8 December 2026 by an independent checker. All 1,137 lines were checked, with no sampling. Each line now has `check_result` (pass or fail) and a `check` object (`status`, `fields` set to agree or unconfirmed as rule C8 requires, `quote_on_page`, `source_reopened`, and `reason` or `note`). Apart from these two keys, no researcher value was changed. A copy of the file as it was before the check is at `/dev/shm/chk/original-before-check.jsonl`.

## Gate: **HELD**

99 of 1,137 lines failed (8.7%). Counting only filled values, 97 of 1,033 failed (9.4%). Both are above the 5% limit, so the whole batch is HELD for the judge panel (DEEP-RESEARCH-PLAN, owner decision 17).

| Result | Lines |
|---|---|
| pass | 1,038 |
| fail | 99 |
| verified_via_proxy | 0 |

### By dataset

| Dataset | pass | fail |
|---|---|---|
| commitments-tracker | 439 | 19 |
| socioeconomic-indicators | 34 | 72 |
| public-opinion-ai | 75 | 0 |
| ai-models | 246 | 6 |
| safety-commitments | 100 | 0 |
| observatory-developments | 35 | 0 |
| ai-risk-register | 40 | 0 |
| safety-frameworks | 25 | 0 |
| ai-security-incidents | 32 | 1 |
| ai-risk-assessments | 12 | 1 |

## How the check was done

- **Fetching the sources.** I fetched all 138 source URLs again myself (live, 8 Dec 2026). I did not use the researcher's cache. 136 opened directly. The other two are on ai.meta.com, which returned HTTP 400 to curl. I opened both official pages with the WebFetch tool: the framework PDF was downloaded and converted to text, and the blog sentences came back word for word. These lines count as pass, not proxy, because the official page itself was read.
- **Quotes.** Every quote is on its page. 949 match exactly. 4 match once whitespace, PDF hyphenation, a footnote mark or capitalisation is ignored. 184 lines have no quote: URL fields, "stated by" fields and missing-value codes.
- **Values.**
  - Eurostat: geo, years and latest value were recomputed from the live JSON-stat for all 106 series, and all match.
  - Pew: each percentage was read from the Q30/Q31 topline table, and all 75 match.
  - Commitments: all 155 distinct promise summaries were read against their quote and its sentence.
  - Every other value was read against its quote. Numbers and names were cross-checked against the page text.
  - Missing-value codes were checked by searching the page for the missing item.
- **Archive URLs.** All 27 stored snapshot URLs match the archive.org availability API. Checking the "not saved" URLs was mostly blocked by HTTP 429 (rate limit), but three now have snapshots: both Meta URLs and cohere.com/blog/transcribe-2 (20261208113856).

## Fails (99)

1. **Socioeconomic indicators, 72 lines (SX summaries for the two `isoc_ai_iaiu` series, 36 each).** The template cuts the Eurostat indicator label at the colon. The series "Use of generative AI tools: in the last 3 months" and "Use of generative AI tools: for professional (work) purposes" both come out as "Use of generative AI tools". So for each country there are two word-for-word identical summaries with different values, for example Hungary 29.56 and 14.86. The work-purpose summary therefore reads as general use. The numbers themselves are correct.
   - Fix: keep the qualifier after the colon.
   - The 34 enterprise summaries only drop a list of technology codes, so they pass.
2. **Commitments tracker, 19 lines (Frontier AI Safety Commitments item "Keep applying current best practices…", one per signatory, for example CT-A44CF370).** The phrase "mirroring the 2023 US voluntary commitments" is an interpretation. It is not in the source.
3. **AI models, 6 summaries (MD-B6C99DEE, MD-065B607D, MD-047860F5, MD-55D09AD5, MD-C09584A3, MD-4C71F4E6).** Shell expansion of `$` corrupted the prices: "/bin/bash.10 per hour", "priced at .00 … and 0.00", "about 5 (2.7) and 0 (Flash)", "priced at  per 1M". The pages give the prices with a $ sign, for example "$0.10 per hour of audio".
4. **SI-444426F6 activity_date.** It is coded not_stated, but the report says: "The earliest article we identified was published in July 2025, and the latest in October 2026."
5. **RA-0E79351D licence_stated.** It is coded not_stated, but the page says: "All content is available under OGL v3.0, except where otherwise stated. © 2026 Crown copyright".

## Passes with a note (worth fixing, not failures)

- **36 Anthropic RSP v3.4 commitment lines.** The quotes are fragments cut by the PDF's drop-cap layout (for example "employees (at least 200)"). The sentence each fragment sits in supports the value. Quote the full sentence next time.
- **32 US Voluntary Commitments lines (items 6 and 7).** The quote is the body of the commitment, while the heading of the same item carries "every significant release" or "bias, discrimination". Quote the heading.
- **7 Apple commitment lines.** Apple is not named in the cited instrument. I confirmed its sign-on in the White House fact sheet of 26 July 2024, which should be added as a source.
- **75 Pew summaries.** The fieldwork dates are not in the topline. They are stated on the Pew report page for the same survey (8 Jan to 26 Apr 2025; U.S. 9 to 15 June 2025).
- **RSP version labels 2.0, 2.1 and 2.2.** These were confirmed on anthropic.com/rsp-updates.
- **Developer names.** The pages do not name Alibaba (Qwen) or Zhipu AI (GLM).
- **Bilateral developments.** Three are coded GB. The partner country could also go in other_countries.
- **xAI and Apertus benchmark_results not_stated.** These are correct for the release note or press release that was read. The linked announcement or model card was not read.

## Researcher flags (backfill-r1-observatories-flags.jsonl)

These are not part of this gate. Where my reading touched them it agrees with them: the pages name the developer SpaceXSI and the model Bienenelfe.
