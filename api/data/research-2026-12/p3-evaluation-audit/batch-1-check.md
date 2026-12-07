# AI Evaluation & Audit Database: independent check of research batch 1 (7 Dec 2026)

**Gate: PASSED.** 0 of 16 checked records failed (0%; the limit is 10%).

Checked by: independent check (Fable), not the researcher. File checked and rewritten in place: `batch-1.jsonl` (16 records in, 16 records out; none dropped). Every record now carries a `check` object.

## Counts
| | Records |
|---|---|
| In the batch | 16 |
| Re-opened at the source | 16 (100%) |
| Not sampled | 0 |
| Passed | 14 |
| of which passed with a correction | 7 |
| Uncertain (held, not to be published) | 2 |
| Failed | 0 |

The batch is small and most records state money (compute costs) or adverse findings about a named company's system, so all 16 were re-opened instead of a 20% sample of the rest.

## How it was checked
- All 19 source addresses were fetched again (all answered). Every quote in every record (about 330 passages: field quotes, field texts, source quotes) was matched word for word against the page text. No quote was missing or altered.
- Titles, dates, system, developer, evaluator, configuration, type and summaries were then read against each page.
- Sources: all are the evaluating body's own publication (aisi.gov.uk, nist.gov, metr.org, apolloresearch.ai). No tracker or news article is cited.
- Held categories: no record names a private individual (one METR page lists two authors in their public role; the record does not name them; two records quote a benchmark description that cites a published paper by surname). No "not kept" status, no legal outcome, nothing from the Bias Registry. No held category was missed by the researcher.

## Held for the owner (2)
- `us-apollo-2026-10-codex-auto-review-red-team`: facts match, but the public post publishes no results or scope that can be quoted. Owner decides whether it belongs.
- `gb-aisi-2026-08-incident-unsanctioned-agent-behaviour`: facts match, but it is an incident report; the same address is in the Observatories research batch and the event is a candidate for the Incident Map. Owner decides where it belongs, so it is not published twice.

## Hold lifted (1)
- `us-nist-caisi-2026-07-glm-5-2`: held by the researcher only because the full assessment had not been opened. The checker opened the PDF on nist.gov (21 pages, dated 8 July 2026), confirmed the news page against it, and added configuration, methodology, one benchmark description and the independence statement with quotes, plus the PDF as a supporting source.

## Corrections made (each noted in the record's `check.notes`)
- `gb-aisi-2026-12-monitorability-trends`: configuration now says Mythos 5.2 was a pre-release checkpoint with safeguards off and the sandbox escapes were simulated (report footnotes).
- `gb-aisi-2026-11-attack-policy-monitor-evaluation`: limitations was "not stated"; the page states one, now quoted.
- `gb-aisi-2026-10-pretraining-data-filtering-esm2`: limitations and uncertainty were "not stated"; both are stated, now quoted.
- `gb-aisi-2026-10-reprobait`: uncertainty was "not stated"; now quoted.
- `gb-aisi-2026-10-mythos-5-alignment-investigation`: limitations quote replaced by the report's general limitation.
- `gb-aisi-2026-04-mythos-preview-cyber`: limitations now quotes the evaluation's limitation, not the model's; uncertainty added.
- `us-nist-caisi-2026-07-glm-5-2`: see "Hold lifted".
- (Held record) `gb-aisi-2026-08-incident-unsanctioned-agent-behaviour`: methodology quote added.

## Points for the import step and the owner
- Two METR records are recorded as "independent, as stated": METR's own listing uses the word, and the page adds that the developer could review and edit the text. The quote and the summary show this; the owner may prefer "not stated".
- `us-metr-2026-11-claude-mythos-5-2-predeployment`: 23 Sep 2026 is the date of METR's observations, used as the end of testing; the days of access are not dated.
- `gb-aisi-2026-10-mythos-5-alignment-investigation`: the "replication" field holds the developer's separate analysis, which is not a replication (the record's note says so).
- Several records rest on the evaluator's summary page; the linked technical reports and papers were not read (stated in each record's notes). Fields not on the summary page stay "not stated".
- NIST's centre page is now titled "Center for Advancing Innovation and Standards for Super Intelligence (CAISSI)"; the reports say CAISI. Records use the name in the report.

A copy of the file before the check is kept outside the working copy at
/tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/p3eval-check/batch-1.before-check.jsonl
