# Inclusion rules: AI Incident Map

Version 1, 8 Dec 2026. Read `COMMON.md` first. Sources of the existing method: `docs/codebooks/incident-map.md`
(`METHODOLOGY.inclusion`), `docs/INCIDENT-MAP.md`, `api/data/research-2026-12/p3-incidents/SEARCH-RULES.md`, owner
decision 17.

## Definition: what counts as a record

One record = one **case**: one automated or AI system, one organisation that operated it, one course of events in which
the system's output **harmed people, or is alleged in legal proceedings to have harmed them, or was found by a test of the
system as deployed to err against people**. A later ruling, fine or settlement in the same course of events is an update
of the case, not a new case.

## Tests, in order (stop at the first "no")

| # | Question | If no |
|---|---|---|
| I1 | Is there **no** published case for the same system, organisation and course of events? (Same events reported by a different regulator or court, or a later step, is an update.) | `DUPLICATE` / `MERGE_AS_UPDATE` |
| I2 | Is the system automated decision-making, algorithmic scoring or profiling, AI or machine learning, biometric recognition, or generative AI? (A rule-based system counts when it made decisions about people at scale; it is marked rule-based automation.) | `NOT_AI` |
| I3 | Did an **output of that system** (a score, flag, match, ranking, automated decision, generated text, image or voice) cause or inform the act at issue? If the act at issue was done or decided by a person and the system only provided the setting (for example a human proctor who asks for a webcam room scan on a proctoring platform), the answer is no. Copying generated output into a document that informed a decision counts as yes. | `NOT_AI_ACT` |
| I4 | Does an opened source document **one** of: (a) harm to identified people or a described group (discrimination, wrongful denial, wrongful arrest, financial loss, privacy violation through automated processing or biometric surveillance, physical harm, loss of work, and similar); (b) a credible allegation of such harm in a filed lawsuit, complaint or regulator's proceeding; (c) a **measured** error or disparity in a system **in real use**, stated as a result in the test report itself or in the operator's or regulator's own statement of the result? Words such as "potential risks", "possible bias", "suggestive, not conclusive" or a precautionary pause are not (c). A test result known only through press accounts of a report nobody opened is not (c). | `RISK_ONLY` (re-admit when the result is documented as in (c)) |
| I5 | Evidence grade: does the case rest on an official document (grade A), an official act known through secondary sources or a study (B), or at least two independent press or civil-society sources or one in-depth investigation with documents (C)? A vendor or party to the case is not independent. Records copied from other incident databases do not count. | `SOURCE_NOT_OPENED` / `THIN_SOURCE` (re-admit) |
| I6 | Is the current legal status supported by an opened source? If the ruling the case rests on was later vacated or reversed, the record states that status, never the earlier finding; if nothing else establishes I4, the case is rejected. | fix, else `STATUS_UNSUPPORTED` (re-admit) |
| I7 | Is every statement (summary, numbers, dates, outcome) supported by a listed source? Unsupported statements are removed; private individuals are not named (C6). | fix, never reject |

Publish when I1 to I6 pass.

## Source requirements

As the codebook: court rulings, regulator decisions, official inquiries and audits, the organisation's own statements,
peer-reviewed studies, and press or civil-society reporting, all opened and read. Two independent press or civil-society
sources, or one in-depth investigation with documents, at minimum (grade C). Owner decision 11 proxies support facts
with the standing note.

## Boundary cases (from the 8 Dec 2026 disagreements)

| Case | Why it was hard | Decision under these rules |
|---|---|---|
| IM-775930, Cleveland State remote-exam room scan | A: appeal outcome now known (judgment vacated after the student's death), publish as "not upheld"; B: reject, the scan was requested by a human proctor and the ruling was vacated | I3: the act at issue (room scan) was requested by a person; no output of the proctoring software caused or informed it. **Reject `NOT_AI_ACT`**. |
| IM-A9EF22, Essex Police pause live facial recognition | A: the only official source speaks of "potential" risks; B: two press reports describe a commissioned Cambridge study (188 volunteers at a real deployment) that found a differential, called "suggestive" | I4: (a) and (b) are absent; (c) needs the study or the force's or regulator's own statement of a measured result; the study and essex.police.uk were not opened, and the regulator says "potential". **Reject `RISK_ONLY`**, re-admit when the study or the force's results page is opened and states a measured result. Contrast IM-724C3B (UK Police National Database), published by both judges: the National Physical Laboratory test report itself, opened on GOV.UK, states the measured differential of a system in national use. |

## Reason codes added by this dataset

| Code | Test | Re-admit? |
|---|---|---|
| `NOT_AI` | I2 | no |
| `NOT_AI_ACT` | I3 | no |
| `RISK_ONLY` | I4 | yes, when a measured result or harm is documented |
| `THIN_SOURCE` | I5 | yes |

## Disagreements of 8 Dec 2026

Judges A and B agreed on 13 of 15 items (86.7%): one disagreement each way. Causes: what counts as an AI act when an AI
tool is only the setting (1), and harm versus risk when a test result is known only through press (1).

| Item | A | B | A's reason (shortened) | B's reason (shortened) | Cause |
|---|---|---|---|---|---|
| IM-775930: Cleveland State remote-exam room scan: district court held it an unreasonable … | publish | reject | The appeal outcome was retrieved, so the hold reason is resolved, and the case must be reclassified: on 4 December 2023 the Sixth Circuit vacated the district court's judgment after the plaintiff's death (February 2023), … | Reject (keep unpublished, not deleted). (1) Appeal outcome now retrieved and it removes the record's basis: on 4 December 2023 the Sixth Circuit granted the university's motion to vacate the district court judgment, dismissed the … | "AI system" definition: AI tool present but the act at issue was a person's; plus a vacated ruling (status) |
| IM-A9EF22: Essex Police paused live facial recognition after identifying possible accuracy … | reject | publish | Not publishable as it stands. The only source read (ICO blog, 17 March 2026, re-opened, HTTP 200) supports one sentence: the force 'had paused its live facial recognition deployments after identifying potential accuracy and bias … | Publish, but only with the rewrite below; as exported the record is too thin and the earlier 'not in scope' check was right about it. Re-opening more sources changes the picture: this is not a hypothetical risk but a measured … | Harm vs risk: a precautionary pause and a test result known only through press |

## Test of these rules

Method as in `enforcement.md` (`tests/incidents-evidence.jsonl`, `tests/incidents-results.json`).

| | Items | Two passes agree | Match the earlier agreed decision |
|---|---|---|---|
| Disagreement set | 2 | 2 (100%): both reject (`NOT_AI_ACT` at I3; `RISK_ONLY` at I4) | (no tie-break yet) |
| Agreed controls | 4 | 4 (100%) | 4 of 4 |

Agreement estimate for the whole group: before 86.7% (13/15); with these rules about 95-100%. The group is small, so one
item moves the rate by 6.7 points. Residual risk: I3 for systems where a person acts on a machine output without saying
so, and I4(c) for tests of systems in pilots rather than full use.
