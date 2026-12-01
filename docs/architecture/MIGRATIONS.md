# Migrations — the freeze rule

Technical backbone review of 1 Dec 2026, §3 (findings M1–M5). Applies to every file in `api/migrations/`.

## The rule

1. **A migration is frozen once it is merged.** Never edit, rename or remove a merged file. A correction is a new file.
2. **Numbers are assigned at merge, always max+1.** Drafts live in `api/migrations/_draft/` (the runner and the lint ignore
   that folder). Gaps in the numbering are never back-filled: a file numbered below the highest applied one would run in a
   different order on a fresh database than on an upgraded one.
3. **Data migrations are separate files (or jobs)**: idempotent, with a move ledger, and their backups go to the `archive`
   schema (`archive.<table>_backup_<NNN>`), never to `public`. Migration 356 moved the two backups of 355 there.
4. **Expand, then migrate, then contract.** Add columns and tables first, move data second, remove old structures last
   (never data: no record is deleted).

## How it is checked

| Where | What |
|---|---|
| `schema_migrations` | `checksum` (sha256 of the normalised file: line endings and trailing whitespace do not count), `baseline`, `applied_by_release` (`AIPOLICY_RELEASE` or `GIT_SHA`). Rows applied before checksums existed were **baselined** with the file as it stood the first time the new runner ran; each baseline is recorded in `schema_migration_events`. |
| `migrate()` at every start-up (`api/src/migrate.ts`) | **Checksum mismatch** (an applied file changed): refuses to start when `NODE_ENV=production` or `MIGRATIONS_STRICT=1`; elsewhere a warning (`MIGRATIONS_QUIET=1` silences it). **Out of order** (a pending file numbered below the highest applied one): refused everywhere unless the file is listed in the environment variable `ALLOW_OUT_OF_ORDER` (comma-separated) or in `manifest.json` `allow_out_of_order`. |
| `npm run migrate -- --rebaseline <file> [--reason "…"]` | After a person has reviewed a changed applied file: asks to type `rebaseline <file>`, records the new checksum, a `schema_migration_events` row and an activity-log (`admin_audit`) row. |
| `api/migrations/manifest.json` + `npm run check:migrations` (CI and `test/migrations-hygiene.test.ts`) | Every file is listed with its sha256; numbers unique and increasing; listed hashes unchanged; a new file must be above the highest listed number (and, when `origin/main` is available, above main's highest). `npm run check:migrations -- --write` adds new files when they are ready to merge; it never rewrites an existing entry. |
| System health | `migrations:checksum_mismatch` (warning) and `migrations:out_of_order` (critical) alerts, and the `migrations` block of the health report. |
| CI `api-postgres` job | The suite on `postgres:17`, and `npm run schema:snapshot -- --check`: the schema migrated from zero compared with the committed `api/schema.sql`. |

## Known exception

`268_ai_task_modes.sql` was merged after `269_public_developments.sql` had been applied to the golden copy `pg-final-v4`
(found by the new guard on 1 Dec 2026). The two touch unrelated tables, so 268 is listed in `allow_out_of_order`.

## Numbers used on 1 Dec 2026

Files 310–355 were created in parallel on 1 Dec 2026 and are frozen as they stood when the manifest was first written.
The technical backbone work used **356–362**:

| File | Purpose |
|---|---|
| 356_archive_schema.sql | `archive` schema; the backups of 355 moved there |
| 357_target_registry.sql | `aip_targets` (seeded from `api/src/modules/targets/registry.ts`), first-release flag that can only be closed |
| 358_run_stamp_gate.sql | `run_id` / `collector_job_id` stamps, the gate rule in SQL, publish triggers, backfill by the old window |
| 359_first_release_guard.sql | `approval_basis`, `account_kind 'ai_check'`, `actor_kind 'ai_check'`, the first-release guard |
| 360_verification_store.sql | `aip_verify_campaigns`, append-only `aip_verdicts`, `aip_quality_metrics` |
| 361_target_status.sql | `aip_target_status` (last updated, stale, public frequency from the schedule) |
| 362_record_contract_warn.sql | `aip_record_types`, `aip_date_basis` (record contract in warn mode) |

## PGlite folders

A PGlite folder has one owner: opening it takes `<dir>/.aipolicy.lock` (pid, host, start time). A second process is
refused while the holder is alive; a lock left by a dead process on the same host is recovered; the lock is released on
close and at exit (`api/src/db-pglite.ts`, `test/pglite-lock.test.ts`). Copy a folder only while it is unlocked; golden
copies are read-only — clone them before use. Shared or long-lived copies belong on a local `postgres:17`.
