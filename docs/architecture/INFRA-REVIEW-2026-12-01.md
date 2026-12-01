# Technical backbone review — 1 Dec 2026 (advisory)

## Executive summary

The base is strong: one polite HTTP client that honours robots.txt, idempotent resumable queue runs, publication rules enforced by database constraints, an audit chain, and encrypted off-server backups. The weak point is that the list of datasets and trackers is hard-coded in at least 9 places, and those copies have already drifted into real bugs.

Top 10 actions, in order:

1. **Stop PGlite corruption (S, now).** `pgliteDb()` takes no lock (`api/src/db-pglite.ts:91-94`). Add an exclusive lock file (`openSync 'wx'`, pid, stale-pid recovery). PGlite folders get one owner. Golden copies become read-only with a manifest. Shared copies run on a local `postgres:17`.
2. **Migration checksums and freeze rule (S–M).** `schema_migrations` stores only file names (`migrate.ts:31-37`), so the post-apply edits to 311/318/319 are invisible. Add a checksum column, refuse a mismatch in prod, refuse out-of-order files, and add a `manifest.json` plus a CI lint. Drafts get a number only at merge (always max+1, no back-filling gaps). Rebuild the scratch copies from zero.
3. **Fix a live collector bug (S).** `OBS_COLLECT_TYPES` (`monthly-update.ts:209`) omits `ai_risk_collect_source` and `socioeconomic_collect_source`. Those jobs are enqueued but not worked, not waited for and not counted by the step. Also: Safety Commitments, Safety Frameworks and Strategic Measures have no admin workspace (`admin/src/databases.js`).
4. **Gate items by stamped run, not by time (M).** The monthly gate picks the run by comparing `created_at` with the run's time window (`monthly-gate.ts:32-36`). Items that arrive after the run finishes escape the owner's approval. Stamp `run_id` on every collected row, fail closed when it is missing, and add a database trigger on publish. Cover Provision Matrix cells and `lpm_threshold_values`.
5. **Close the AI-approval loophole (M), Critical.** First-release AI approvals are recorded as `actor kind 'person'` (`law-provisions-approve-first-release.ts:56`). Nothing stops that account from approving monthly items. Add `approval_basis`, `actor_kind 'ai_check'` and a per-target `first_release_open` flag with a database check. Build one first-release job for the trackers too.
6. **Store verification verdicts in the database (M).** Replace the dated scripts and JSON verdict files with `aip_verify_campaigns` + `aip_verdicts` (append-only). Run program checks first, then Fable 5.2 inside the monthly AI window. Store precision with confidence intervals, and set thresholds that block release when missed.
7. **One Target Registry (M–L).** Derive DATABASE_IDS, RUN_DATASETS, GATED_DATASETS, collect types, OBSERVATORIES and the admin DATABASES list from it. Register the Provision Matrix re-check: today it is in none of these lists, which breaks the owner's 1 Dec rule.
8. **Real "last updated" and staleness (M).** A target-status view feeding the public API, the admin and System health. Add `target:stale` and `source:broken` alerts. Derive the public frequency label from `auto_schedules`, not from `ds_datasets.update_frequency`, which is a hand-edited label that is never synced to the real schedule.
9. **Parity and reproducibility (M).** CI runs tests on PGlite only, so add a `postgres:17` CI job with a schema snapshot diff. Also, the 1 Dec data (Provision Matrix import, tracker collections, 355 moves) exists only on scratch copies, not in `first-data.sh`. Make it a data-release manifest that `first-data.sh` replays.
10. **Record contract plus guards (L, start in warn mode).** Stable platform ids. One evidence table with `retrieved_at` and a hash of the source text. One date-basis enum with precision generated from the date. Delete guards, and RESTRICT instead of CASCADE from records to history and evidence (currently `066:88-154`, `341:75,118`). Replace the regex-patched shared CHECK lists with foreign keys.

Then, later: image rollback (`update.sh` prunes old images, so there is no rollback today), an automated weekly restore drill and worker heartbeat, point-in-time recovery, 8 GB of RAM before weekly runs, concurrent per-target runs, review-load tooling, growth lists, and admin tabs per target. The first thing to break at 10× data is human review capacity, not the server.

---

# Full report: aipolicy technical backbone review

Date 1 Dec 2026. Migration 355 was added while I was reviewing.

Risk ratings:
- **Critical**: credibility or data loss is likely if not fixed before launch.
- **High**: an owner rule is broken, or there is a single point of failure.
- **Medium**: drift or a scaling risk.
- **Low**: hygiene.

## 0. Verdict

The platform already has a lot that many projects lack:
- one HTTP client with robots.txt, SSRF protection with DNS pinning, per-host gaps and concurrency, retries only on 5xx and timeouts, and size limits (`src/core/http.ts:1-27`);
- idempotent queue jobs with leases, a dead letter and a resumable monthly run (crash recovery is tested);
- publication rules enforced in the database;
- an audit chain;
- encrypted off-server backups with a restore drill, and a mandatory backup before each update;
- a separate runtime database role.

There are four structural weaknesses:
1. The list of targets is hard-coded in at least 9 places, and the copies have drifted (§2.1).
2. There is no common provenance contract (§1).
3. The monthly gate finds an item's run by its timestamp (§2.3).
4. Migrations are not checksummed, and numbers are used in parallel (§3).

## 1. Data-model integrity

### Findings

**D1 — High. Several storage families, five of them unified.**
- The families are:
  - `intel_records` / `intel_proposals` (uuid ids);
  - `im_cases` (`IM-…`);
  - `algo_systems`;
  - `obs_records` plus 17 per-dataset tables (`XX-HEX` ids, `066:32`);
  - `gov_observations`;
  - `lpm_laws` (slug) and `lpm_cells` (bigserial) (`341:52-101`);
  - `lpm_threshold_values` (bigserial, `355`).
- `ke_records` unifies only five of these (KNOWLEDGE-ENGINE.md §1). The Provision Matrix tables and the threshold values are outside it.

**D2 — High. Date basis is recorded inconsistently.**

| Table | How the date basis is stored |
|---|---|
| `osf_frameworks.date_basis` | enum (`312:23`) |
| `arr_statements.source_date_basis` | free text (`315:42`) |
| `asi_incidents.date_basis` | free text that mixes basis and precision (`316:37`) |
| `ara_assessments` | free text (`317:21`) |
| `aim_models.announced_basis` | a different enum (`336`) |
| `lpm_threshold_values` | free text (`355`) |
| `obd_developments`, `osc_commitments`, `ogm_measures`, `sev_studies`, `sei_series`, `spo_findings`, `obs_records.date_key` | not stored at all |

Precision is implied by a regex on the date text. `sei_series.release_date` uses a different regex (`319:29`).

**D3 — High. You cannot re-prove from the database that a quote was found word for word.**
- `obs_sources` has a quote but no `retrieved_at` and no hash of the document text (`066:86-108`).
- `source_version` covers only the main source.
- `lpm_cells` has only `coded_on`, with no retrieval time and no text hash.

**D4 — High. Verdicts are not data.**
- `ev_verification.subject_type` is a CHECK list (`048:13`). Each migration extends it by regex-rewriting the constraint (`310:90-110`, repeated in 135, 140, 290, 312, 316, 318).
- The Fable verdicts are in JSON files passed on the command line (`law-provisions-approve-first-release.ts:26-49`), in `jsonb` blobs (`355`), and in `data/snapshot-2026-11/verification/*.json` (`initial-collections-2026-11.ts:29`).
- Only summaries reach the audit log.

**D5 — Critical. AI first-release approvals are recorded as a person.**
- The approval actor is `kind 'person'` (`law-provisions-approve-first-release.ts:56`).
- `lpm_cell_history.actor_kind` allows only `person|system` (`341:121`).
- The constraints are named `*_published_by_a_person` (`066:79`, `341:110`).
- Nothing stops the AI-checked account from approving later monthly items, which breaks the owner's rule.

**D6 — High. "No data loss" is only a convention.**
- `obs_records` has no `deleted_at` and no delete guard.
- Children cascade: `obs_sources`, `obs_events`, `obs_links`, `obs_history` and `obs_changes` (`066:88-154`), and `lpm_laws` → `lpm_cells` → `lpm_cell_history` (`341:75,118`).
- Delete guards exist only on the audit and commerce tables (`045`, `301`, `303`, `304`).

**D7 — Medium.** `UNIQUE (law_id, provision_key)` (`341:101`) blocks codebook versions from coexisting.

**D8 — Medium. The dividing rule is enforced after the fact.** It was fixed by migration 355, which moved instruments that 313 had placed in an observatory. Its backup tables (`*_backup_355`) were left in `public`. Nothing prevents the same mistake again.

**D9 — High. Two sources of truth for frequency.** `ds_datasets.update_frequency` (hand-patched in `345`) and `auto_schedules` (`296`) are separate. Move a target to weekly and the public label still says monthly.

**D10 — High.** No record stores which run or collector job created it (see §2.3).

**D11 — Medium.** There is no global id across families. Links use `(target_type, target_id)` with a CHECK list (`066:126`).

**D12 — Low.** A correction is not tied to the evidence row it supersedes.

### Record contract (spec)

This applies to every public fact-bearing row: records, cells, values, observations and series points.

**A. Identity**
1. `pid`: immutable and globally unique (`<PREFIX>-<id>`). Prefixes are registered in `aip_record_types(code, family_table, id_prefix, dataset_id, is_database, is_observatory_view)`. A merge sets `merged_into`; the pid never changes.
2. `origin_key`: the stable natural key from the source, unique per type. It doubles as the collector idempotency key.

**B. State and no-loss**
3. The shared state vocabulary and `pub_state`.
4. Archive only. A BEFORE DELETE trigger raises unless `current_setting('aip.allow_hard_delete')` names a migration. Child foreign keys become RESTRICT.
5. `merged_into` with a public redirect.

**C. Provenance per value.** One `aip_evidence` row per (record, field or claim, source):
6. `source_url`, `source_id`, `document_id` / `document_version_sha256`.
7. `quote`, `quote_lang`, `quote_translation` (marked as aipolicy's own working translation), and a `locator` (article, section, page or table cell).
8. `retrieved_at NOT NULL` and `http_status`.
9. `supports`: which field or claim the quote supports.

**D. Dates.** Every date field `X` has:
10. `X` itself, in a shared partial-date domain (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`).
11. `X_precision`, a generated column (year, month or day).
12. `X_basis`, from one enum `aip_date_basis`: `stated_in_document`, `official_announcement`, `publication_metadata`, `page_modified`, `repository_created`, `file_name`, `registry_entry`, `person_entered`. It is required whenever `X` is set.

**E. Verification and approval**
13. Verdicts live in `aip_verdicts`, never in blobs.
14. Approvals store `approved_by_staff`, `approved_at` and an `approval_basis` from: `person_review`, `owner_decision_batch`, `first_release_ai_checked`, `migration_carry_over`.
    - A database check allows `first_release_ai_checked` only when `first_published_at` is null, `run_id` is null, and the target's `first_release_open` is true.
    - `actor_kind` gains `ai_check`.
15. `run_id` and `collector_job_id` are set at creation and never changed.

**F. Versioning and rules**
16. `version` is bumped on every change by one shared trigger, which also writes a history row with the snapshot and the field diff.
17. `rule_version` on the row: the codebook, taxonomy, relevance or inclusion-rule version (several of these already exist in code).
18. `last_checked_at`, and `next_review_at` computed from the type's `staleAfterDays`.

**G. Dividing rule**
19. Legal or official instruments may only be stored in `is_database` types. Observatories reference them through links or views.

**Migration path (additive, no data loss).**
- Backfill `aip_evidence` from `obs_sources`, `lpm_cells`, `lpm_threshold_values` and the intel evidence tables. Use `retrieved_at = coalesce(last_checked, created_at)` and flag those rows `retrieved_at_estimated`.
- Map the free-text date bases to the enum. Anything that cannot be mapped becomes NULL plus a review task; never invent a basis.
- Replace the regex-patched CHECK lists with foreign keys to `aip_record_types`.

### Contract tests (`test/record-contract.test.ts`, run on both engines)
1. Every catalog table with `state` plus `published_at` / `approved_at` is registered in `aip_record_types`.
2. The required columns exist with the right types. Every `*_on`, `*_date` and `date_key` column has `_precision` and `_basis` siblings.
3. Zero published rows lack an establishing evidence row with quote, `retrieved_at` and URL, apart from a declared allow-list with reasons.
4. `DELETE` raises on every family table, and no CASCADE runs from a family table into history or evidence tables.
5. An AI approval is refused for a run item, an already-published item, and after `first_release_open=false`.
6. The gate works by `run_id` regardless of `created_at`. Every publish path in `PUBLISH_PATHS` is gated, and a grep finds no other writers of `published`.
7. The dividing rule holds (no legal subtypes in observatory types; observatory views of database types are SQL views).
8. Every `*_basis` column uses the enum type (a catalog check, not a regex).
9. Every `*_precision` column is generated.
10. An update writes exactly one history row with a diff and a snapshot, through the trigger.

## 2. Update pipeline

### 2.1 Registry drift (the root cause)

The list of targets is hard-coded in all of these places:
- `targets.ts:43` (`DATABASE_IDS`) and `:48` (`OBSERVATORIES`);
- `monthly-update.ts:530` (`RUN_DATASETS`), `:209` (`OBS_COLLECT_TYPES`) and `:211` (the step's dataset list);
- `monthly-gate.ts:11` (`GATED_DATASETS`);
- `observatories-collect.ts:40-65, 94-96` (including SQL literal lists);
- `datasets/index.ts:35` (`OBSERVATORY_DEFS`);
- `admin/src/databases.js:11-41` (`DATABASES`);
- the `ds_datasets` rows, plus the regex-patched CHECK lists on shared tables.

The drift is already causing real bugs:

**P1 — High. Two tracker job types are not handled by their step.**
- `OBS_COLLECT_TYPES` omits `ai_risk_collect_source` and `socioeconomic_collect_source`. Both are enqueued at `observatories-collect.ts:60-62`.
- So the step does not work them, wait for them, or count them in its report. The generic queue job runs them later.
- Rows they create after the run has closed escape the gate (see §2.3).
- The current tests only check membership of `GATED_DATASETS` and `RUN_DATASETS` (`test/observatory-risk-socio.test.ts:33-34`), so they do not catch this.

**P2 — Medium.** Safety Commitments, Safety Frameworks and Strategic Measures have no admin workspace.

**P2b — High (owner rule).** The Provision Matrix re-check and `lpm_threshold_values` are in none of the lists. The matrix is only a tool link at `sections.jsx:79`. The re-check triggers in migration 342 flag cells, but no step reports them, no schedule owns them and no gate covers them.

**P2c — Medium. Docs drift too.** AUTOMATION.md §2 says observatory interim runs cover only ai-models and research-publications. MONTHLY-UPDATE.md says "eleven datasets"; there are 21.

**Recommendation.** One `aip_targets` table, seeded from `modules/targets/registry.ts` and verified at start-up. Each entry:

`{ id, kind: database | observatory_view | tracker | matrix | workflow, record_types[], collector: { jobTypes, prepare, schedule } | admin_entry | derived, gated, review_queue, admin_tabs, default_frequency, sla_days, expected_items_per_run, min_precision, first_release_open, growth_list }`

Every list above is then derived from it.

### 2.2 Is frequency hard-wired?

Mostly not. `auto_schedules` supports manual, monthly, biweekly, weekly, daily and custom, with a cost estimate and Super Administrator confirmation. What is still hard-wired:
- **D9 above.** The public "Updates" label and `ds_datasets.update_frequency` do not follow the schedule.
- **Only one open `mu_run` at a time** (a unique index). Several targets moving to weekly would queue behind the multi-hour monthly run. This is the throughput single point of failure for "more frequent next year".

Fix (M): per-target locks so runs with disjoint scopes can run concurrently, keeping one all-datasets run at a time. The shared rule-based steps (dedup, search, versions) become debounced follow-ups. Derive the public label and "last updated" from the registry, `auto_schedules` and the last approved run.

### 2.3 Gate correctness — High

`pendingMonthlyApproval` (`monthly-gate.ts:29-37`) assigns an item to a run when its `created_at` falls inside `[requested_at, finished_at]`. This fails in two ways:
- Items created after `finished_at` escape the owner's approval and can be published through normal review. That covers steps that time out and "finish in the background", the P1 jobs, and interim collectors.
- A manual edit made during a run window is held by that run.

The gate also depends on each publish function calling it; `lpm` cells and threshold values do not.

Fix:
- Stamp `run_id` at creation. The collector's idempotency key already carries `:run-<id>`.
- Fail closed: a row with `origin collector:*` and no `run_id` needs an approved run.
- Add a database trigger on the transition to `published`.

### 2.4 Idempotency, retries, robots, failures

Strong (see §0).

Gaps:
- **G1 — Medium. Per-host politeness is per process.** The API, the worker and CLI runs each keep their own limits, so a CLI run during a cycle doubles the load on a host. Fix: host leases in `job_concurrency` for all collector traffic.
- **G2 — Medium. No alert for broken sources.** `src_sources.consecutive_failures` and `last_success_at` exist (`043:51-55`), but `health/report.ts:163-181` alerts only on jobs, dead letters, queue lag and network outages. Fix: an alert when an establishing source has failed twice in a row, plus an automatic growth-list item.
- **G3 — High. No dataset-level staleness.** `staleAfterDays` is per record, and the Provision Matrix has its own `STALE` rule (`law-provisions/store.ts:186`). Fix: an `aip_target_status` view with frequency, last run, last approval, last published change, sources ok/failed, queue size and stale + reason. Feed it to System health, the workspace Overview and `/v1/datasets`.
- **G4 — Medium.** Partial or cancelled runs leave items gated with no carry-forward. Fix: the next run's plan includes "sources still open from run N".
- **G5 — Low.** There are two monthly concepts (`hub-monthly` and `monthly-update`, audit R8), and dated one-off jobs sit next to the pipeline. Fold `hub-monthly` into a step and move the one-offs to `jobs/oneoff/`.
- **G6 — Medium. Unbounded growth.** `retention.ts` does not cover `intel_jobs`, `job_runs`, document versions or step payloads.

### 2.5 Review queue: the real first bottleneck

- AI Models stage-1 precision was about 14 % (4/29) before the significance rule (OBSERVATORIES.md:654).
- The Knowledge Engine has 572 relationship proposals and 0 confirmed. Only 2 of 10,857 public records are "verified" (KNOWLEDGE-ENGINE.md §7).

Fixes:
- Record the expected items per run for each target and alert above 2×.
- Apply versioned inclusion rules before review. Store rejected candidates as `rejected_by_rule` and sample them.
- Batch approval by a person over pre-verified diffs (quote found, date found, source reachable, no conflict), with a random 10 % full read. Record which sample items were actually opened. A person still approves.

### 2.6 First-release vs monthly approval

- The first-release path exists only for the Provision Matrix, as a CLI with JSON inputs.
- Build one generic job that reads `aip_verdicts`.
- Set `first_release_open=false` after each target's first release.
- Audit rows must store the verdict ids, not only counts.

### 2.7 Dev/prod database safety

**Dev.** PGlite runs in a single process. `pgliteDb` takes no lock (`db-pglite.ts:91-94`), and `wrapPglite` serialises access only inside one process. Two processes on one folder (for example `npm run dev` plus a CLI, or two agents on the same copy) corrupt it. Fix:
- A lock file `<dir>/.aipolicy.lock` opened with `wx`, holding pid, host and start time. Refuse to open when the holder is alive; recover the lock only when the pid is dead; release on close and on exit. Add a test.
- Each folder has one owner. Copy a folder only while it is unlocked.
- Shared or long-lived copies run on a local `postgres:17`.
- Golden copies (`pg-final-v4`, `obs-step1/pg`, …) are read-only, with a manifest of migrations and checksums, row counts and a dump sha256. Clone them before use.

**Prod.** Prod uses PostgreSQL only (PGlite is pruned from the image), so it is safe from this failure mode. The prod risk is parity: CI tests PGlite only (`ci.yml:41`), and `test:pg` is not in CI.

## 3. Migrations

### Findings
- **M1 — Critical. No checksum.** `schema_migrations` records only `(version, applied_at)` (`migrate.ts:31,37`). That is why the edits to 311/318/319 made after they were applied went unseen.
- **M2 — High. Apply order differs between fresh and upgraded databases.** Files run in lexical order, skipping applied ones (`migrate.ts:34-35`). The numbers in use have gaps (314, 320–334, 337–339, 343–344, 346–354). A later `314` would run after 355 on an existing database but before 315 on a fresh one. Data migrations like 355 depend on order.
- **M3 — Medium.** The regex-rewritten CHECK lists (repeated in seven migrations) are fragile across PG versions and conflict when branches run in parallel.
- **M4 — Medium.** All pending migrations run in one start-up transaction. That is good for atomicity, but heavy data migrations at 10× data will hold locks, and `CREATE INDEX CONCURRENTLY` is impossible.
- **M5 — Low/Medium.** Rollback exists only as comments, and backup tables are left in `public` (`355:28-34`).

### Rule
1. A migration is frozen once it is merged. Corrections are new files.
2. Drafts live in `migrations/_draft/` (ignored by the runner). The integration lead assigns max+1 at merge. Gaps are never back-filled.
3. Data migrations are separate files or jobs. They must be idempotent, keep a move ledger, and put backups in an `archive` schema.
4. Expand, then migrate, then contract.

### Check
- Add `checksum` (sha256 of the normalised file) and `applied_by_release` to `schema_migrations`. Baseline them now.
- In `migrate.ts`:
  - a checksum mismatch stops prod from starting. In dev it warns, and `migrate --rebaseline <file>` fixes it with a typed confirmation and an audit row;
  - a pending file below the highest applied version is refused unless it is listed in `ALLOW_OUT_OF_ORDER`.
- A committed `migrations/manifest.json`. CI fails if a hash changes, a new number is not above the max on main, numbers are duplicated, or the folder and manifest disagree.
- System health (admin only) shows `checksum_mismatch` and `out_of_order`.
- Replace the CHECK lists with foreign keys to `aip_record_types`.
- A PG17 CI job migrates from zero and diffs `pg_dump -s` against a committed `schema.sql`.

## 4. Operations

**Backups.** Nightly encrypted `pg_dump`, off-server with checks, pre-update backup, manual monthly drill.
- RPO is 24 h, and the drill is manual.
- Fix: the backup container runs the drill weekly into a throwaway database, compares row totals and writes the result to the status file, and System health alerts on failure.
- Later: WAL archiving with wal-g or pgBackRest for about 5-minute RPO.

**Monitoring.**
- There is `/v1/health`, `/v1/ready`, and `sys_alerts` by e-mail.
- Missing: staleness, broken sources, Docker volume and host disk, memory. The uptime monitor account is still an owner to-do.
- Add a dead-man's switch: the worker pings an external heartbeat URL every 5 minutes, and the cycle pings at start and end.

**Deploy and rollback.** `update.sh` does `git pull`, builds on the server, backs up, starts, then runs `docker image prune`. There is no rollback. Fix:
- build images in CI, tagged by git sha;
- keep the last 3;
- `deploy/rollback.sh <sha>`: redeploy the image only when no newer migration was applied; otherwise restore the pre-update backup with a typed confirmation.

**Secrets.** Versioned keys and public-key backup encryption are good. Add a `chmod 600` check on `.env` and a health warning if it is world-readable.

**Parity.**
- PG17 CI.
- The 1 Dec data (Provision Matrix import and first release, tracker step-1/step-2 collections and backfill, the 355 moves) is not reproducible. `first-data.sh` has only 7 steps. Fix: a versioned data-release manifest that `first-data.sh` replays, plus a CI run that compares row counts.

**Capacity.** One box with 2 vCPU and 4 GB runs PostgreSQL (512 MB shared_buffers), the API, the worker with Chromium, Caddy and the backup (`docker-compose.yml:24`). At 10× data (about 110k records, 330k edges), things break in this order:
1. Human review capacity.
2. Memory during the cycle (Chromium, worker, PG and API peak together). Fix: memory limits per service, swap, Chromium only in its step, and **8 GB before weekly runs**.
3. Read-time views (`ke_records`, edge publication decided at read time, graph node paging in memory, `graph.ts:279-320`). Fix: materialise them in the knowledge-sync stage.
4. Run wall-clock time (one step at a time; the Law crawl takes hours). Fix: per-target runs and parallel collection across hosts.
5. Table and backup growth. Fix: retention and PITR.

## 5. Quality system

### Findings
- Precision is recorded in prose: "22/22", "44/44", "65/65" (OBSERVATORIES.md:584, 587, 799) and "≈14 %" (:654).
- The Fable check is a pattern of dated scripts and JSON files, not a job.
- `ev_verification` does not cover `lpm_*`.
- `qa_issues` checks completeness, not accuracy.
- Growth lists exist only as prose (e.g. OBSERVATORIES.md:832).

### Design
Two tables:
- `aip_verify_campaigns(target_id, kind: first_release | monthly_sample | recheck | precision_sample, rule_version, sampler, n, seed, checker: program | ai:<model> | person, status, cost_usd)`
- `aip_verdicts(campaign_id, pid, field, verdict: confirmed | corrected | not_found | contradicted | unreachable | out_of_scope, expected, found, source_url, quote_found, quote_offset, document_sha256, retrieved_at, note)`, append-only.

The job runs in mode B (inside the cycle's AI window):
1. Draw a deterministic sample.
2. Run the program check (fetch through the shared client, find the quote with `quoted.ts`, check date and locator).
3. Send only undecided items to Fable 5.2.
4. Store the verdicts.
5. Compute metrics.

The same job serves the first release (all items), monthly post-approval audits (a sample), and rule precision (a sample that includes rule-rejected candidates).

The view `aip_quality_metrics` gives precision, field accuracy, quote-found rate and reachability, with Wilson confidence intervals. The thresholds `min_precision` and `min_sample_n` sit in the registry. Falling below them raises an alert, flags "rule review needed", and blocks the first release.

**Growth lists.** `aip_growth_items(target_id, kind: coverage_gap | source_not_read | blocked_source | new_official_source | rule_change, status, wave, …)`:
- fed automatically from broken sources, discovery, coverage gaps and `not_found` verdicts;
- also editable in the admin;
- a `rule_change` item needs a precision campaign before it can be marked done.

## 6. Admin organisation

**Existing.** Workspace tabs are Overview, Approvals, Updates, Rejected, Records, Sources, Fields, Texts & settings and Downloads (`admin/src/databases.js:48-62`).

**Missing.**
- Three tracker workspaces.
- A Provision Matrix workspace (today it is only a Hub tool).
- Per-target Schedule, Quality, Coverage, Growth and Staleness tabs.
- Observatory pages are lenses with only Trackers.

**Target structure.**
- Each database and tracker (and the Provision Matrix) gets: Overview (status, stale flag, alerts) · Review & approvals (including first-release status) · Records · Sources (health) · Schedule (filtered automation) · Quality (campaigns and precision trend) · Coverage · Growth list · Fields/texts · Downloads/snapshots · History.
- Each observatory gets: Overview (its key questions plus a status/stale/precision row per tracker) · Trackers/charts · Method (rule versions) · Growth (aggregate of its trackers).
- Generate `databases.js` from the registry, and test the tabs and routes.

## 7. Prioritised plan

**I** = during integration. **L8** = later.

| # | Action | Effort | When | Depends on |
|---|---|---|---|---|
| 1 | PGlite lock and single-owner policy | S | I, first | — |
| 2 | Migration freeze, checksum, out-of-order guard, manifest, CI lint; rebuild scratch copies | S–M | I | — |
| 3 | Fix P1 plus a test; add the three admin workspaces | S | I | — |
| 4 | `run_id` stamp, fail-closed gate, publish trigger; cover `lpm` | M | I | 3 |
| 5 | AI first-release guard; generic tracker first-release job | M | I (before any prod first release) | 6 |
| 6 | Verification campaigns and verdicts; import the existing JSON verdicts | M | I | — |
| 7 | Target Registry (core), Provision Matrix registered | M–L | I core / L8 admin generation | 3 |
| 8 | Target status/staleness view; public label from schedule; stale and broken-source alerts | M | I | 7 |
| 9 | PG17 CI with schema snapshot | S–M | I | 2 |
| 10 | Data-release manifest replayed by `first-data.sh` | M | I | 5, 6 |
| 11 | Record contract: types, evidence, date enum, guards, history triggers; tests in warn mode, then enforce | L | start I, enforce L8 | 7 |
| 12 | CI images, `rollback.sh`, `.env` permission check, memory limits and swap | S–M | I rollback / L8 rest | — |
| 13 | Automated restore drill and heartbeat | S | L8 | — |
| 14 | Growth lists | S–M | L8 | 7, 8 |
| 15 | Admin restructure generated from the registry | M | L8 | 7, 8, 14 |
| 16 | Review-load tools | M | L8, before weekly | 6, 7 |
| 17 | Concurrent scoped runs | M–L | L8, before weekly | 7 |
| 18 | PITR | S–M | L8, at launch | — |
| 19 | Retention; materialise KE views | M | L8 | — |
| 20 | Codebook versioning: unique key includes `codebook_version`, plus a current view | S–M | L8 | 11 |

Order during integration: 1 → 2 → 3 → 9 → 6 → 4 → 5 → 7 → 8 → 10 → 11 (warn mode) → 12 (rollback).

## 8. Enforcement tests to add
- **record-contract**: the 10 tests in §1.
- **target-registry**: `ds_datasets` matches the registry both ways. Every collector job type is registered and is worked and counted by its step. The gated, run, schedule and admin lists equal the registry-derived lists. The Provision Matrix re-check is a target.
- **gate-by-stamp**: an item created after the run finished but with `run_id` is refused. A collector item without `run_id` fails closed. Every entry in `PUBLISH_PATHS` is gated, and a grep finds no other writers.
- **first-release-guard**.
- **frequency-not-hardwired**: setting weekly triggers an interim run after 7 days, and the label and stale flag follow. A lint checks that no `'monthly'` literals appear in the collectors.
- **staleness**: the stale flag shows in System health and `/v1/datasets`.
- **source-broken-alert**.
- **host-politeness-shared**: two clients respect the database host lease.
- **migrations-hygiene**: the manifest matches, numbers are unique and increasing, hashes are unchanged, a checksum mismatch is refused in prod mode, out-of-order files are refused. Plus the PG17 schema-snapshot CI job.
- **pglite-lock**: a second open throws; a stale lock is recovered.
- **backup-drill-status**: a missing or failed drill older than 8 days is a critical alert.
- `deploy/` shellcheck plus a `rollback.sh` dry run.
- **verify-campaign**: deterministic sample, append-only verdicts, precision with confidence interval, a threshold breach blocks.
- **admin-workspaces**: every registry target has all mandatory tabs, and its routes answer in the demo backend.

## 9. Keep these
- The shared HTTP client.
- The resumable idempotent runs.
- Constraint-enforced publication rules (`obs_published_by_a_person`, `lpm_evidence_required`, `aim_stated_with_source`, `aim_never_ranks`).
- The re-check triggers in migration 342. Generalise them to every derived view, including the Law & Standards views from 355.
- The audit chain, the separate database roles, public-key backup encryption and the mandatory pre-update backup.
- The no-loss method of 355 (archive, move ledger, backups). Move its backups to an `archive` schema.