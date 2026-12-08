# Monthly research files

The monthly research session (docs/prompts/MONTHLY-RESEARCH.md) puts the records it researched and had checked here,
one folder per month, and commits them. On the server, `bash deploy/update.sh` pulls them and loads every file not yet
loaded (`bash deploy/monthly-import.sh`, which runs `api/src/jobs/monthly-import.ts`). How it works for the owner:
docs/HOW-MONTHLY-UPDATES-WORK.md.

```
api/data/monthly/2027-01/
  manifest.json                     the files of the month, in the order they are loaded
  enforcement/batch-1.jsonl         one record per line, in the research importer's format
  enforcement/batch-1-check.md      the independent check of the batch (gate), beside its file
  enforcement/batch-1-check.jsonl   per-record verdicts (optional)
  commitments/batch-1.jsonl …
```

`manifest.json`:

```json
{ "month": "2027-01",
  "steps": [
    { "id": "enforcement-1", "importer": "research", "dataset": "enforcement", "file": "enforcement/batch-1.jsonl" },
    { "id": "commitments-1", "importer": "commitments-tracker", "file": "commitments/batch-1.jsonl" },
    { "id": "where-to-turn-1", "importer": "where-to-turn", "file": "where-to-turn/batch-1.jsonl" },
    { "id": "procurement-1", "importer": "public-procurement", "file": "procurement/batch-1.jsonl" } ] }
```

- `importer`: `research` (with `dataset`: enforcement, incidents, algorithm-register, remedy, law-standards,
  rules-in-practice, evaluation-audit, observatories), `commitments-tracker`, `where-to-turn` or `public-procurement`.
- A step is loaded once. Never rename a step's `id` after it was committed. A corrected file may be committed again
  under the same `id`: only its new lines arrive (lines already held are skipped by their stable key).
- Never put a password, an API key or a private person's details in these files. The session needs no database access.
- Decision P is applied by the importers: checked records are published as "not yet reviewed by a person"; uncertain
  and sensitive ones are held for the owner; contradicted ones are dropped and reported.

## aipolicy update articles (importer `update-article`)

Short "aipolicy update" articles about the session's own work (docs/AIPOLICY-NEWS.md §11.2) are committed here too, one JSON
file each, and written by the same monthly import (no database password, no AI, nothing e-mailed):

```json
{ "kind": "launch", "subject_key": "launch:bills-step-by-step", "publish_at": "2026-12-10T08:40:00Z", "hold": null,
  "facts": { "name": "…", "path": "/…/", "one_line": "…", "records": 11, "jurisdictions": 2 } }
```

- `kind`: launch, index_edition, promise_status, bill_stage or correction (the round-up is written when the owner approves
  the update, never from a file). `facts`: what the kind's template needs (`npm run news:update-article -- templates`),
  read from the published records.
- The text is built from the fixed template and checked against `facts`. Passed: published, or **scheduled** when
  `publish_at` is still ahead (the news publisher releases it then); `hold` (a reason), a held kind or a failed check:
  waits for the owner in AIPolicy News → aipolicy updates.
- Limits: one article per launch; the other kinds together at most 3 in any 7 days around the date they appear. A file the
  limit refuses is recorded with that reason; commit it again under a new `id` with a later `publish_at`.
- 2026-12: the three articles of the Monday prompt (Phase 5 step 4b).

