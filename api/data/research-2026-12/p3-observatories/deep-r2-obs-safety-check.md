# AI Safety & Risk Observatory, research round 2: independent check, 8 Dec 2026

**Gate: PASSED** (0 of 47 records failed = 0%; limit 5%).

File checked: `deep-r2-obs-safety.jsonl` (47 records; ids r2s-001 to r2s-048, no r2s-042). Checker: independent check (Fable), who did not write the records.
Every record was re-opened (100%, no sampling; "not_sampled" is not used). Every record now carries a `check` object. No record was dropped.

| Result | Count | What happens |
|---|---|---|
| passed | 45 | may be published under decision Q, labelled "not yet reviewed by a person" (9 of them with a corrected field or note, below) |
| uncertain (held) | 2 | imported unpublished into the review list; each has a `held_reason` |
| failed | 0 | - |

## What was checked
- All 52 source addresses were fetched again on 8 Dec 2026 (all HTTP 200): NCSC 6, GOV.UK 7, UK AISI 22, NIST 3, International AI Safety Report 1, ENISA 3 pages and the Threat Landscape PDF, Singapore AISI 2 PDFs and its resources page, Canadian AISI 2 pages, Japan AISI 2 PDFs.
- Every quote (242 source and per-field quotes) was compared with the page or PDF text by script, ignoring only spacing and typographic quote marks: all found.
- Dates: against each page's own date line or metadata (NCSC "Published", GOV.UK first-published, AISI date line, NIST metadata, ENISA "Publication date", Singapore AISI resources page, Canadian AISI page, Japan AISI outputs page). All 47 event dates confirmed.
- Other fields (actors, status, money, deadlines, scope limits) were read against the source passages.
- Sources: all official and primary (government bodies, safety institutes, EU agency, the International AI Safety Report's own site). No news, tracker or search-snippet source.
- Scope: read against docs/OBSERVATORIES.md (safety and alignment; risk intelligence including cyber risk, incidents, evaluations, safety frameworks and cooperation).
- Duplicates: addresses and titles compared with `batch-1.jsonl`, `existing-urls.txt`, the other files in research-2026-12 and `publish3/data-src`. No duplicate address; one overlap with an existing record (r2s-043).
- Private individuals: none named. Staff authors, commissioned researchers and report contributors are replaced by their institution. Named: the chair of the International AI Safety Report (r2s-038) and, in two quotes added by the checker, ministers (r2s-008, r2s-048); all are named by the official source in a public role.
- Allegations: none. r2s-002 is an aggregate incident account with no subject named; r2s-028 and r2s-031 name companies' models or defences as test results, in the source's words, with scope limits and (r2s-031) the companies' response as the institute reports it.

## Held (2), with reasons
| Record | Reason |
|---|---|
| r2s-041 ENISA and CERT-EU joint advisory on frontier AI for code review | not in scope (not clearly): an experiment on defensive use; the record states no finding because the document was not opened |
| r2s-043 The 2026 Singapore Consensus | possible duplicate: the platform already holds "Singapore Consensus on Global AI Safety Research Priorities (2025; second edition 2026)" (policy record d360c1bd); link, do not add twice |

## Corrections made (source clearly shows the value; each is noted in the record's `check`)
| Record | Change |
|---|---|
| r2s-008 UK-Australia memorandum | status was "signed 25 May 2026"; the release says the ministers "will sign ... later today": now "announced; to be signed that day (signing not confirmed by this source)" |
| r2s-010 Secure AI infrastructure call | closes_on was "not stated"; the attached document says "Respond by 23:59 (UK time) on 28 February 2026" (source added); National Cyber Security Centre added to actors |
| r2s-012 Trends Report press release | note said the AISI summary post was of 22 Dec 2025; its page says 18 Dec 2025 |
| r2s-017 AISI resumes evaluations | affected_party was "not stated"; the post says the agents "took sustained action against real people" |
| r2s-020 RealityTest | the note's claim that the paper is already held could not be confirmed; reworded |
| r2s-035 NIST draft SP 2400-801 | note now says Executive Order 14434 is not cited on this page (it is sourced in the Pipeline file) |
| r2s-038 Second Key Update | secretariat: the page lists staff of both the UK AI Security Institute and Mila |
| r2s-046 Japan status report | outputs page (aisi.go.jp/output/) added as the source of the 28 April 2026 date |
| r2s-048 UK-Germany statement | status now gives the signing "during Minister Wildberger's visit to London on 1 July" (GOV.UK publication page added); published 30 June 2026 |

## Points for the owner's review (no action taken)
- r2s-017: the post says "In August, we reported an incident"; the batch 1 record of that incident report (obs-2026-12-b1-028) is dated 28 July 2026. One of the two needs a second look.
- r2s-009: GOV.UK published on 19 Feb 2026 (18:00); the text says "today (Friday 20 February)". The record keeps 19 Feb and says so.
- r2s-004, r2s-040, r2s-047: recorded from the release, publication page or title page and contents; the full document was not read and the records say so (r2s-047 states no finding).
- r2s-045: "voluntary" is the writer's description of guidance; the page does not use the word.
- Many AISI and NIST evaluation posts here are also candidates for the Evaluation & Audit database: the import should link, not copy.

Before-check copy of the file: /tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/chk-safety/deep-r2-obs-safety.before.jsonl
