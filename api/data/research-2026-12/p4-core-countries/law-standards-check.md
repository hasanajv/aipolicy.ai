# Core countries, Law & Standards: check pass of 8 Dec 2026

GATE PASSED: 0 of 11 records failed (0%; the limit is 5%).

File checked: `law-standards.jsonl` (11 records). Per-record results: `law-standards-check.jsonl` (the importer reads them by id;
the `check` object in the research lines stays "pending" and is not rewritten). Every source of every record was re-opened
(100%, no sampling) and every quote was matched word for word against the re-fetched text (whitespace and quote marks
normalised), then read in context; dates, numbers and status were compared with the source.

| Result | Records |
|---|---|
| passed | 7: MX-001, JP-001, BR-001, VN-002, SG-001, AR-001, AU-001 |
| uncertain (held for a person) | 4: CO-001, PE-001, VN-001, KE-001 |
| failed | 0 |

Why held: CO-001, PE-001 and VN-001 repeat instruments already in the database as records awaiting verification
(ids in `possible_duplicate_of`); these lines are the primary-source versions and should update those records rather than
add second ones. KE-001 repeats a pending proposal, and that proposal's adjudication cites a news report (not confirmed from
an official page) that a Senate committee rejected the bill on 16 Oct 2026, so its status may be out of date.

Limits: the check was run by Claude in a separate pass after the research. KE-001 was researched in the same session as the
check (restart of 8 Dec 2026), so it is held in any case. Transient HTTP/2 resets on planalto.gov.br and infrastructure.gov.au
were retried until HTTP 200; no source was replaced by another. No record names a private individual.
