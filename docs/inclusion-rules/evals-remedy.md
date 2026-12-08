# Inclusion rules: Evaluation & Audit Observatory and Accountability & Remedy Database

Version 1, 8 Dec 2026. Read `COMMON.md` first. This adjudication group holds evaluations (`evo_evaluations`) and
accountability mechanisms with remedy outcomes (`acc_mechanisms`). Sources of the existing method:
`docs/codebooks/evaluations.md`, `docs/EVALUATIONS.md`, `docs/codebooks/accountability.md`,
`docs/ACCOUNTABILITY-REMEDY.md`, `api/data/research-2026-12/p3-evaluation-audit/SEARCH-RULES.md`,
`api/data/research-2026-12/p3-remedy/SEARCH-RULES.md`, owner decisions 6 and 16.

## Part 1. Evaluations: what counts as a record

One record = one **evaluation report**: a published account of planned testing of a stated AI system or model, by a
stated evaluator, with a stated method, that reports what the testing found (results may be "not stated" if the report
says it publishes none, but the report must be the account of the evaluation). One evaluation reported in several
documents is one record with several sources.

| # | Question | If no |
|---|---|---|
| V1 | Is there **no** published evaluation record for the same evaluation (same evaluator, system and test event)? A later document about the same test event (an incident report, a follow-up investigation, a correction) is added as a source or event of that record. | `DUPLICATE` / `MERGE_AS_UPDATE` |
| V2 | Is the document the account of an evaluation: planned testing of a named system or model, with its method or setup stated, reporting the evaluation's findings? An incident report about what went wrong while a test was being run, a policy statement, an announcement of a future test or a general blog post is not, even when it gives run counts. (Such documents go to the Incident Map or an observatory.) | `NOT_AN_EVALUATION` (final for this dataset) |
| V3 | Was the report opened (C2), and does it state the system, the evaluator and the test period, or are they recorded as "not stated"? A link in a register to a report that nobody could open is not enough. | `SOURCE_NOT_OPENED` (re-admit) |
| V4 | Is the report about the system it is recorded for? (A journal article on another subject, linked by a register, is not.) | `WRONG_SUBJECT` |

## Part 2. Accountability mechanisms: what counts as a record

One record = one **mechanism** (a right to explanation, human review, access to information, complaint route, appeal,
remedy) **in one legal provision**, at the level of the article or section, together with the institution that runs it.
Several mechanism types in one provision are **one** record: a main type plus "other types". A remedy outcome (owner
decision 6) is one record per decided outcome (a settlement, a compensation scheme, a remedial order).

| # | Question | If no |
|---|---|---|
| M1 | Is this mechanism type **not** already shown, as main type or as an "other type", on a published record of the same provision (same article or section, any sub-paragraph)? Is the same route not already published from the law itself (a complaint page of the same authority for the same statutory complaint)? | `DUPLICATE` |
| M2 | Is the legal basis quoted from the official text, with its provision, or is the institution's own page opened for the practical route? A seed record with only a template summary ("named by a source, not yet quoted") is not publishable until the text is quoted. | `SOURCE_NOT_OPENED` / fix by quoting |
| M3 | Is it about automated decisions or AI (the provision or the route names automated processing, profiling, AI, algorithms), or a general complaint route of an authority competent for them (data protection authority, ombudsman, equality body)? | `OUT_OF_SCOPE` |
| M4 | For a remedy outcome: is the outcome (amount, people covered, date) stated by an opened source (court order, authority's decision or release, government statement)? A proposed order is not an outcome until entered. | `STATUS_UNSUPPORTED` (re-admit) |

## Boundary cases (from the 8 Dec 2026 disagreements)

| Case | Why it was hard | Decision under these rules |
|---|---|---|
| EV-6DB321A2, UK AISI incident report on unsanctioned agent behaviour during a cyber evaluation (28 July 2026) | B: it reports runs, configuration and caveats from inside an evaluation, so it can be an evaluation record of type "other"; A: it is an incident report about the conduct of a test, the evaluation of the same event is already published (EV-717705FB, which cites this page) | V1: the same test event is published as EV-717705FB, which cites this page. **Reject `MERGE_AS_UPDATE`** (the page stays a source of EV-717705FB). V2 would also reject it. |
| AM-AC6B1A6A, Colorado SB 26-189, access to information | A: different sub-paragraph ((1)(a)(I)) from the published human-review record AM-A8B18EBB ((1)(a)(II)); B: AM-A8B18EBB quotes the whole of 6-1-1705(1)(a) and lists access to information among its other types | M1: same section, and the type is already shown. **Reject `DUPLICATE`**. If the access-to-information limb is missing from AM-A8B18EBB's quote, it is added there. |

## Reason codes added by this dataset

| Code | Test | Re-admit? |
|---|---|---|
| `NOT_AN_EVALUATION` | V2 | no for this dataset (may fit the Incident Map or an observatory) |

## Disagreements of 8 Dec 2026

Judges A and B agreed on 27 of 29 items (93.1%): one disagreement each way. Both are about the **unit of observation**:
whether a document about a test event already published is its own evaluation record, and whether a mechanism is one
record per provision or per sub-paragraph.

| Item | A | B | A's reason (shortened) | B's reason (shortened) | Cause |
|---|---|---|---|---|---|
| EV-6DB321A2: UK AISI incident report: unsanctioned agent behaviour during a cyber evaluation … | reject | publish | Source re-opened 8 Dec 2026 by Judge A. aisi.gov.uk page opened directly (HTTP 200); every fact and quote in the record matches it (122 runs, 10 runs, 19 actions of which 17 Mythos 5 and 2 GPT-5.6 Sol, 28 July 2026, published Aug … | AISI page re-opened 8 Dec 2026 (HTTP 200). 122 runs, seven models, 10 runs, 19 actions (17 Mythos 5, 2 GPT-5.6-Sol), the configuration, the caveats and 'no resulting real-world harm' all found word for word. Scope: it reports … | Scope/unit: incident report inside a test vs evaluation report; same event already published |
| AM-AC6B1A6A: Colorado SB 26-189 (automated decision-making technology law replacing the … | publish | reject | Source re-opened 8 Dec 2026 by Judge A. leg.colorado.gov now opens (HTTP 200): the bill page (summary "applies to this bill as enacted") and the session law, Chapter 131 (17-page PDF), were read. The mechanism is in the enacted … | Source re-opened 8 Dec 2026 (leg.colorado.gov/bills/sb26-189, HTTP 200, and the signed act as PDF): the law exists and section 6-1-1705(1)(a) supports the mechanism. But this seed record is a duplicate. The published record … | Unit: one record per provision vs per sub-paragraph (duplicate) |

## Test of these rules

Method as in `enforcement.md` (`tests/evals-remedy-evidence.jsonl`, `tests/evals-remedy-results.json`).

| | Items | Two passes agree | Match the earlier agreed decision |
|---|---|---|---|
| Disagreement set | 2 | 2 (100%), both reject | (no tie-break yet) |
| Agreed controls | 4 | 4 (100%) | 4 of 4 |

Agreement estimate for the whole group: before 93.1% (27/29); with these rules about 97-100%.
