# Inclusion rules: the four observatories (Field Developments, AI Models, Risk Register, Strategic Measures, Safety Frameworks)

Version 1, 8 Dec 2026. Read `COMMON.md` first. **Status: draft, not yet tested.** On 8 Dec 2026 only judge A had started
this group (47 of 223 items); judge B had not. There are no paired decisions to measure, so the tests below are written
from the codebooks, the search rules and judge A's decisions, and must be tested (`tests/run_test.py observatories`)
once both judges have finished. Sources: `docs/OBSERVATORIES.md`, `api/data/research-2026-12/p3-observatories/SEARCH-RULES.md`,
`docs/codebooks/observatory-*.md`, `docs/codebooks/ai-risk-register.md`, `docs/codebooks/strategic-measures.md`,
`docs/codebooks/safety-frameworks.md`, `docs/codebooks/safety-commitments.md`, `docs/codebooks/research-publications.md`.

## Definition: what counts as a record

One record = one **dated development stated on the actor's or public body's own page**, in the observatory whose topic it
belongs to: a model release, a compute or capacity commitment, a policy or consultation step, an official assessment or
incident report, a safety framework or commitment, a public AI investment, a survey or statistic release, a research
publication, or a major field event (conference) with date and place. Instruments themselves (laws, export controls,
thresholds) are Law & Standards records; observatories show them as developments that link back.

## Tests, in order (stop at the first "no")

| # | Question | If no |
|---|---|---|
| O1 | Is there **no** published record of the same development (same actor, same act, same date), in this or the target dataset (AI Models, Strategic Measures, Commitments, Incident Map, Evaluations)? If the same event belongs to another dataset's unit (an evaluation, an incident, a promise), it goes there and is linked. | `DUPLICATE` / `MERGE_AS_UPDATE` |
| O2 | Is the source the **actor's or public body's own page**, opened (C2)? Other trackers, compilations, news and opinion pieces are leads only. | `SOURCE_NOT_OPENED` / `LEAD_ONLY` |
| O3 | Is it a **development of the observatory's topic**: a release of a named model; new capacity, compute or supply commitments with stated size, place or partners; a government programme or investment with an amount; an official risk statement, assessment or incident report; a safety framework or its new version; a survey or statistic with fieldwork stated; a peer-reviewed or institutional research publication; a field conference with date and place? **No** for: product features of a cloud or developer platform (monitoring, routing, cluster tools); vendor customer stories and profiles; a company's self-reported benchmark results; marketing of a desk-side or developer product; internal tooling posts that announce no external act. | `NOT_A_DEVELOPMENT` (final) |
| O4 | Is every field (date, actor, amount, model name, risk category) stated by the opened source? A page's "modified" date is not the release date; a mapping to a risk category must be a fair reading of the source's own heading. | fix, else `STATUS_UNSUPPORTED` |
| O5 | A named company whose conduct is criticised: is its position given, or "no public statement found"? A private individual named: name removed (C6). | fix, never reject |

## Boundary cases (judge A's decisions, 8 Dec 2026; to be confirmed when judge B finishes)

| Case | Decision under these rules |
|---|---|
| NVIDIA and AWS blog posts on platform features, customer stories, a desk-side developer kit, an executive profile (OD-4F8998E2, OD-303682D5, OD-23DD5C36, OD-159EC03D) | O3: not developments. Reject `NOT_A_DEVELOPMENT`. |
| NVIDIA MLPerf results for its own hardware (OD-0F1011AB) | O3: self-reported benchmark. Reject. (A third-party evaluation would go to Evaluations.) |
| NVIDIA release on AI factories in Israel with more than 200,000 GPUs (OD-3D3CA147); supply agreements for substrate capacity (OD-D584284C) | O3: capacity commitments with size and partners. Publish. |
| AISI incident report of 4 Aug 2026 (OD-035E9578) | O1: the same event is also an Evaluation candidate (EV-6DB321A2, rejected there as a merge) and an Incident Map candidate; the observatory may show it as a development that links to the Incident Map case. |

## Reason codes added by this dataset

| Code | Test | Re-admit? |
|---|---|---|
| `NOT_A_DEVELOPMENT` | O3 | no |
| `LEAD_ONLY` | O2 | yes, when the primary source is opened |
