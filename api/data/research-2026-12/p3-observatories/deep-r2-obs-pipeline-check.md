# AI Policy Pipeline Observatory, research round 2: independent check, 8 Dec 2026

**Gate: PASSED.** 0 of 23 records failed (0%; the limit is 5%).

**File checked:** `deep-r2-obs-pipeline.jsonl` (23 records, `obs-2026-12-r2p-001` to `-023`), rewritten in place. No record was dropped. Every record now has a `check` object by "independent check (Fable)".

**Method:** the source of every record was opened again on 8 Dec 2026 (100%, no sampling). Every quote was matched by script against the page as fetched again, then each date, status, title and note was read against the source passage. Duplicates were looked for in this folder's earlier files, the other research folders and the published data (`publish3/data-src`).

## Counts

| Result | Records |
|---|---|
| Passed | 21 (10 of them with a correction, listed below) |
| Uncertain (held) | 2 |
| Failed | 0 |
| Not sampled | 0 |

- Held, reason "possible duplicate": 2 (r2p-006, r2p-014). The facts in both are correct; they repeat what an existing record already says.
- Held, reason "not in scope": 0. Scope was doubtful for two records and was settled by opening the text (r2p-005, r2p-019).
- Private individuals named: 0. Members of parliament, ministers and ambassadors appear by office only.
- Sources: all 23 are official and primary (parliaments' own registers and data services, ministries, the UN, ITU, APEC, the G20 presidency's site). One is second-hand for the event it reports (r2p-017, see below).

## Held as possible duplicates

- **r2p-006** Canada, Bill C-34 second reading. The existing record "Bill C-34, Safe Social Media Act" (id c422f41e-6662-4ac1-a981-41c617739e33) already states second reading on 29 October 2026 and the committee stage, from the same source.
- **r2p-014** UN, first Global Dialogue on AI Governance (Geneva, 6-7 July 2026). The existing record "Global Dialogue on AI Governance" (id 964416a2-e3ad-4598-97c8-471f077aae69) already states this. The only new fact comes from a programme (what was planned), not from an outcome document.

## Corrections made (the source clearly showed the right value)

- **r2p-015** UN, second Global Dialogue. The record said no consultation dates were published. The page lists two: 19 November 2026 (Member States) and **17 December 2026** (stakeholders, virtual, registration by 15 December). Title, upcoming date, quotes and note corrected.
- **r2p-023** Norway, AI glasses proposal. The record said no committee date was stated. The official record holds **19.01.2027** (code AVGFRIST) and **02.02.2027** (code PLBEHS). The export gives codes without labels; they are read as the committee's deadline and the provisional plenary date and are marked provisional.
- **r2p-017** GPAI plenary. Status "under way" was not in any source; the Egyptian ministry's item of 6 December says "to be held on December 8-9". Status and title now attribute the dates to the ministry; the item's own page was opened and added as a source. The organiser (www.oecd.org) could not be reached, so the meeting itself is not confirmed.
- **r2p-008** Luxembourg, bill 8476. The page does date the Council of State opinion (10.07.2026); the note said it did not.
- **r2p-020** Japan. Title changed from "discusses" to "agenda lists": the page is an agenda and the minutes are not yet published.
- **r2p-021** Canada, AI strategy consultation. Note now quotes this page ("More than 11,300 Canadians ..."), in place of a figure from a page that was not opened again.
- **r2p-012** ITU. "Newly elected officials" changed to "elected officials" (two of the five were re-elected).
- **r2p-011** Kenya. One clause of the note (a "July 2026" label on the ministry's home page) could not be confirmed and was removed.
- **r2p-005** Canada, Bill C-297. Scope confirmed from the bill text (its definition names artificial intelligence and machine-learning models); source and quote added.
- **r2p-019** Australia, privacy reform. Scope confirmed from the consultation paper (AI-drawn inferences count as collection); source and quote added. It stays labelled as a general privacy reform.
- r2p-004 (Canada, Bill C-277): scope confirmed from the bill text; note updated, no field changed.

## Limits

- r2p-023: the meaning of the two step codes is the checker's reading; the Storting's public page loads the labels by script and could not be read.
- r2p-017: the plenary is reported by a participating government only.
- r2p-010: the source is the government's consultation listing; the consultation has no page of its own.
- www.admin.ch answered a plain request this time (it is listed as blocked in `../BLOCKED.md`).
