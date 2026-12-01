# Monthly cycle: dry run on the integrated database — 1 Dec 2026

Release verification, checklist `docs/INTEGRATION-CHECKLIST-2026-12-01.md` section D ("Dry run of a full monthly update
across every target"). Run by the release verification engineer.

**Result: the cycle completed.** Every registered run target was worked, AI stayed off and cost nothing, 37 items came
in and every one carries its run stamp, nothing was published and the gate refused every attempt to publish a run item
without approval, the per-target "last run" and status moved, and the report was produced. The run itself ended
`partial`, as it must when sources fail. Two defects were found and fixed (§6); four observations stay open (§7).

## 1. What was run

| | |
|---|---|
| Database | a copy of the integrated PGlite folder `pg-integrated` (698 MB), taken while it was unlocked (no `.aipolicy.lock`, no process on it). One process only on the copy. The copy is deleted after verification. |
| Code | the frozen copy of the tree taken at 12:31 UTC, plus the fix of §6.1 (without it the cycle cannot be started from its own command line) |
| Entry | `startCycle` + `driveCycle` of `api/src/jobs/monthly-update-cycle.ts` (the code behind `npm run monthly:cycle -- start` / `drive`), trigger `manual`, scope: everything |
| AI | off: `AI_ENABLED=0`, `AI_START_PAUSED=1`, no provider key in the environment |
| Mail | no e-mail service: the notice goes to the log |
| Fetching | **Phase A, 8 minutes, live**: real requests to the official sources, through the platform's own client (robots.txt, 1.5 s per host, size limits). This sandbox resolves no DNS, so the requests left through the session's HTTPS proxy (a transport shim in the driver script; the platform code path is unchanged). **Phase B, the rest**: the network is closed for the run (every request fails at once) and the clock moves 30 minutes per tick so that retries come due. This is what makes the run finish in bounded time and what exercises the partial-failure handling on every collector. The job has no `--no-live` option of its own. |
| Wall time | 39 minutes, 44 ticks. Started 13:17:15 UTC, finished 13:56:07 UTC. |

Requests: 231 live (185 answered below 400, 26 HTTP errors, 20 connection failures) to 93 hosts; 833 of all requests
were for `robots.txt`; 10,772 refused at once in phase B.

A first attempt (12:54–13:16) was stopped by the engineer because it kept the polite 1.5 s pause per host in phase B
and would not have finished in the time available; it was discarded with its database copy. Nothing from it is
reported here.

## 2. The cycle, stage by stage

Cycle #1: **completed**. AI window: `not_opened` ("AI is switched off on the server (AI_ENABLED=0)"). Hold: none.
Failed stages: none. Postponed stages: none.

| Stage | Key | Status | Result |
|---|---|---|---|
| 1 | initiation | succeeded | AI stages not run: AI is switched off on the server. Budget check passed (estimate US$9 of a US$14 share), 104 Hub sources and 249 registry sources enabled, no incomplete job, no open run. |
| 2 | collection | succeeded | 13 steps of monthly update #1: 11 finished, 2 failed |
| 3 | processing (AI) | succeeded | 9 steps finished; the AI step waits for the AI switch |
| 4 | verification (AI) | succeeded | 6 steps finished; the AI step waits for the AI switch |
| 5 | integration | succeeded | 4 databases with items waiting for the owner's approval (37 items). Nothing is published without a person. |
| 6 | knowledge-sync | succeeded | 33,902 current edges; 32 new cross-database duplicate candidates for review (nothing merged) |
| 6 | search-sync | succeeded | search index reconciled |
| 7 | analysis | succeeded | 8 outputs recomputed for 2026-12 |
| 8 | newsletter (AI) | succeeded | no draft: it waits until the owner has decided every database of the run |
| 9 | report | succeeded | report written |
| 10 | shutdown | succeeded | AI window closed; US$0.00 released; final AI cost US$0.00; the monthly schedule is off |
| 10 | site-rebuild | skipped | no rebuild hook configured: no call made |

One run at a time: a second `startCycle` while the first ran returned the running cycle (`created: false`).

## 3. The monthly update run inside it (34 steps)

Run #1: **partial** (finished with problems). 29 steps succeeded, 2 failed, 3 are `waiting_for_ai`.

| # | Step | Target | Status | Summary |
|---|---|---|---|---|
| 1 | law-monitor | law-and-standards | succeeded | 322 official addresses re-read (97 changed, 5 read for the first time, 220 not judged); 21 legislative listings: 0 read, 21 failed |
| 2 | law-crawl | law-and-standards | succeeded | 104 sources tried: 0 read, 104 failed |
| 3 | law-oecd | law-and-standards | succeeded | "Import failed: oecd_ai: fetch failed; oecd_stip: fetch failed" (see §7.2) |
| 4 | register-compare | algorithm-register | **failed** | network: 12 of 12 hosts could not be reached; nothing was written, the previous statuses are kept |
| 5 | incident-map-check | incident-map | **failed** | 15 feeds tried, 15 failed; network: 297 of 297 hosts could not be reached; nothing about links was written |
| 6 | enforcement-collect | enforcement | succeeded | 11 sources tried: 0 read, 11 failed; 28 linked sources not collected automatically |
| 7 | impact-assessments-collect | impact-assessments | succeeded | 1 tried, 1 failed |
| 8 | evaluations-collect | evaluations | succeeded | 2 tried, 2 failed |
| 9 | standards-collect | standards-implementation | succeeded | 1 tried, 1 failed |
| 10 | observatory-datasets-collect | the 12 trackers and thresholds | succeeded | 45 sources tried: 6 read, 39 failed; 0 new candidates |
| 11 | accountability-collect | accountability | succeeded | 2 official acts considered (0 read); candidates from institution pages and Law & Standards |
| 12 | registry-collect | (all) | succeeded | 0 sources tried |
| 13 | discovery | (all) | succeeded | 197 countries searched for institutions (0 done); 0 suggestions |
| 14 | ai-extraction | law-and-standards | waiting_for_ai | Waiting for the AI switch (AI is paused) |
| 15 | law-recheck | law-and-standards | succeeded | 179 official pages queued for re-reading; 0 re-read, 179 waiting for the Hub queue (see §7.3) |
| 16 | ai-verification | law-and-standards | waiting_for_ai | Waiting for the AI switch (AI is paused) |
| 17 | provision-matrix-recheck | law-provision-matrix | succeeded | 0 cells flagged; 6 threshold values waiting for review |
| 18–26 | sources-sync, evidence-sync, entities-sync, change-detect, verification-sync, legal-status-brief, dedup, relationships, governance-derive | shared / governance | succeeded | 4,524 documents and 44,274 claims reconciled; 498 new possible duplicate pairs; 12,949 relationship proposals (none confirmed automatically); governance values proposed |
| 27 | ai-classification | (all) | waiting_for_ai | Waiting for the AI switch (AI is paused) |
| 28–33 | quality-report, coverage, search-sync, versions-sync, review-sync, snapshots | shared | succeeded | 3,921 quality issues listed; 5,055 coverage cells; 6 new snapshots of what was already public |
| 34 | report | — | succeeded | Report written (partial). E-mail notice logged (no e-mail service configured). |

## 4. What was checked, and the result

| Check | Result | Evidence |
|---|---|---|
| **Every target is worked** | **Yes.** All 25 targets on a monthly schedule (10 databases with a collector, 12 trackers, 2 Provision Matrix targets and the Algorithm Register's compare) have `last_run_at` = the run; the 6 observatory views follow their datasets; `bias-registry`, `procurement` (retired), `news` and `weekly` are `not_scheduled` by design. | `aip_target_status` before/after: `not_started` 23 → 0, `ok` 6 → 29, `not_scheduled` 4 → 4; 33 registry targets, 23 run targets (`RUN_DATASETS`), 34 steps |
| **Every target is counted** | **Not in the run report as it stood; fixed (§6.2).** The report listed 10 databases; the 12 trackers and the 2 matrix targets were inside one platform step, and their 45 sources were missing from the report's totals (478 against the cycle report's 720, which also counts the 197 discovery searches). With the fix the same run reports 24 targets and 523 sources (table in §5). | `mu_runs.report` of the run; `buildReport` re-run on the same database with the fixed code |
| **Items are run-stamped** | **Yes.** 37 rows created by collectors, all with `run_id = 1` and a `collector_job_id`: 33 `gov_observations`, 2 `intel_proposals`, 1 `obs_records` (accountability), 1 `obs_records` (impact-assessments). No collector row created since the start is without a stamp. | counts per table before/after; unstamped query: 0 rows |
| **Nothing is published without approval** | **Yes.** Published counts identical before and after for every dataset (Law & Standards 285, Incident Map 183, Algorithm Register 9,821, Enforcement 75, Impact Assessments 192, and every tracker). `pub_states` and `obs_records` changed only by two new candidates (drafts). `mu_dataset_approvals`: no row. | `publishedCounts` before = after; `pub_states` diff = +1 draft `acc_mechanisms`, +1 draft `ia_assessments` |
| **The gate holds** | **Yes.** An attempt to publish a run item directly in SQL was refused by the publish trigger for each kind of run item: `monthly_approval_required:1:accountability`, `monthly_approval_required:1:impact-assessments`, `monthly_approval_required:1:governance-implementation` (each tried in a transaction that was rolled back either way). | driver script, `gate.json` |
| **Mode-B AI steps skip cleanly** | **Yes.** The three AI steps are `waiting_for_ai` from the first tick and hold nothing back; the cycle's AI stages finish; no hold was reserved; `ai_ledger_entries`: 0 rows before and after; AI cost US$0.00; no request left the machine towards an AI provider (no key is configured). The newsletter stage drafts nothing and says why. | cycle stages, ledger count |
| **Staleness and last-updated update** | **Yes.** `last_run_at` is set on every run target, `status` moves from `not_started` to `ok`, `stale` is false everywhere. `last_updated` did **not** move, which is correct: it is the later of the last published change and the last approval, and this run published and approved nothing. Review queues moved where items came in (governance 31 → 59, impact assessments 81 → 82, accountability 5 → 6, Law & Standards 45 → 47). | `aip_target_status` before/after |
| **The report is produced** | **Yes.** Run report in `mu_runs.report` (status `partial`, per target, plain-English text, source failures with reasons); cycle report in `mb_cycles.report` (collected, approvals pending, costs per stage, failed and postponed stages, non-AI cost); the notice was logged because no e-mail service is configured. | both reports read back |
| **Partial failures are handled** | **Yes.** 612 source failures did not stop the run: each collector step recorded its failures with the reason and finished; two steps failed outright on the network circuit breaker and wrote nothing ("the previous statuses are kept"); later phases ran; the run ended `partial`, not `failed`; the cycle still completed and shut down cleanly; 0 open reservations at shutdown; no dead worker, no stuck job other than §7.3. | steps table, job counts per type |
| **One process per database** | Yes: the folder lock was taken by the driver and released at its exit; the source folder was copied only while unlocked. | `.aipolicy.lock` |

Collector jobs of the run, by type and outcome: `crawl_source` 104 failed · `discover_sources` 197 failed ·
`law_listing` 21 failed · `incident_feed` 15 failed · `incident_links` 295 succeeded · `ai_models_collect_source` 17
failed · `observatory_developments_collect_source` 12 failed · `enforcement_collect_source` 11 failed ·
`ai_risk_collect_source` 1 succeeded, 5 failed · `socioeconomic_collect_source` 1 succeeded, 2 failed ·
`research_publications_collect_source` 2 failed · `evaluation_collect_source` 2 failed ·
`law_standards_governance_feed` 1 succeeded, 1 failed · `safety_commitments_collect_source` 1 succeeded ·
`safety_frameworks_collect_source` 1 succeeded · `strategic_measures_collect_source` 1 succeeded ·
`impact_assessment_collect_source` 1 failed · `standards_collect_source` 1 failed · `import_external` 1 failed ·
`monthly_update_step` 82 succeeded · `analysis_refresh` 1 succeeded · `process_document` 179 queued (§7.3).

## 5. The report per target (same run, with the fix of §6.2)

523 sources tried across the 24 databases and trackers: 108 read, 415 failed. 35 new candidates and 116 proposed
changes. Nothing was published.

| Target | Sources tried | Read | Failed | New candidates | Proposed changes | Waiting for review | Published at start → now | Errors |
|---|---|---|---|---|---|---|---|---|
| bias-registry | 0 | 0 | 0 | 0 | 0 | 0 | 0 → 0 | 0 |
| incident-map | 15 | 0 | 15 | 0 | 0 | 2 | 183 → 183 | 1 |
| evaluations | 2 | 0 | 2 | 0 | 0 | 4 | 14 → 14 | 0 |
| accountability | 0 | 0 | 0 | 1 | 13 | 12 | 28 → 28 | 0 |
| law-and-standards | 448 | 102 | 346 | 0 | 102 | 418 | 285 → 285 | 0 |
| enforcement | 11 | 0 | 11 | 0 | 0 | 58 | 75 → 75 | 0 |
| standards-implementation | 1 | 0 | 1 | 0 | 1 | 5 | 40 → 40 | 0 |
| algorithm-register | 0 | 0 | 0 | 0 | 0 | 14 | 9,821 → 9,821 | 1 |
| impact-assessments | 1 | 0 | 1 | 1 | 0 | 296 | 192 → 192 | 0 |
| governance-implementation | 0 | 0 | 0 | 33 | 0 | 56 | 76 → 76 | 0 |
| law-provision-matrix | 0 | 0 | 0 | 0 | 0 | 0 | not counted here | 0 |
| law-thresholds | 2 | 1 | 1 | 0 | 0 | 0 | not counted here | 0 |
| ai-models | 17 | 0 | 17 | 0 | 0 | 155 | 10 → 10 | 0 |
| research-publications | 2 | 0 | 2 | 0 | 0 | 161 | 0 → 0 | 0 |
| observatory-developments | 12 | 0 | 12 | 0 | 0 | 72 | 22 → 22 | 0 |
| safety-commitments | 1 | 1 | 0 | 0 | 0 | 23 | 38 → 38 | 0 |
| safety-frameworks | 1 | 1 | 0 | 0 | 0 | 20 | 25 → 25 | 0 |
| strategic-measures | 1 | 1 | 0 | 0 | 0 | 3 | 0 → 0 | 0 |
| ai-risk-register | 6 | 1 | 5 | 0 | 0 | 27 | 34 → 34 | 0 |
| ai-security-incidents | 6 | 1 | 5 | 0 | 0 | 111 | 12 → 12 | 0 |
| ai-risk-assessments | 6 | 1 | 5 | 0 | 0 | 1 | 9 → 9 | 0 |
| socioeconomic-evidence | 3 | 1 | 2 | 0 | 0 | 16 | 0 → 0 | 0 |
| socioeconomic-indicators | 3 | 1 | 2 | 0 | 0 | 0 | 106 → 106 | 0 |
| public-opinion-ai | 3 | 1 | 2 | 0 | 0 | 25 | 75 → 75 | 0 |

The three AI risk trackers share one collector job type, and so do the three socioeconomic trackers: each lists the
same sources (the report's note says so) and the totals count every job once (45 tracker jobs, not 71).

Items waiting for the owner's approval of this run: governance-implementation 33, law-and-standards 2,
accountability 1, impact-assessments 1.

## 6. Defects found by the dry run, and fixed

### 6.1 `npm run monthly:cycle` could not start (import cycle)

Started from its own command line, the cycle stopped before doing anything:
`ReferenceError: Cannot access 'CYCLE_JOB' before initialization` (`api/src/worker.ts`). `worker.ts` and
`jobs/monthly-update-cycle.ts` import each other through the admin routes; `worker.ts` uses the job name while it
loads. The worker process and the tests load `worker.ts` first, so only the documented command (`docs/AUTOMATION.md` §7:
`npm run monthly:cycle -- status | start | drive`) was broken.

Fix: the constant lives in `api/src/modules/automation/settings.ts` (a module without run-time imports);
`monthly-update-cycle.ts` re-exports it; `worker.ts` imports it from there. Checked: `status` runs on an empty database;
every command-line entry of `api/package.json` (51 files) was loaded first in its own process and none fails on import
order any more.

### 6.2 The run report did not list the trackers

`api/src/jobs/monthly-update-report.ts` held a typed list of ten databases. The run works 25 targets. Fix: the report
adds every other run target of the Target Registry (`REGISTRY_REPORT_TARGETS`, derived, never typed again) with the
outcome of its own collector jobs of the run; the totals count every tracker job once; the text says "across the N
databases and trackers". The Excel download and the admin page render the list as it comes, so they show the new rows
without a change. Test: `api/test/monthly-update.test.ts` now requires every run target of the registry in the report,
each once, and the totals to equal the databases' sources plus the tracker jobs. Documented in
`docs/MONTHLY-UPDATE.md` §4.

## 7. Open observations (not fixed here)

1. **97 of the 102 official addresses read live were judged "changed"** on this first re-read (5 were read for the
   first time, none unchanged). That is not plausible as real change in a few days; the likely cause is that the stored
   baseline of each address was taken by a different path than the monthly re-read (other transport, other
   normalisation of the page text), so the first comparison differs. They went to change detection as 102 proposed
   changes for Law & Standards and nothing was edited or published, so the gate held, but the first real cycle would
   put about a hundred false changes in front of the reviewer. To check before the first real cycle: compare one stored
   baseline with a fresh read of the same address. Code: the watched addresses in
   `api/src/intel/change-monitor.ts` and change detection in `api/src/modules/changes/`.
2. **A step can say "succeeded" with a summary that says "Import failed"** (`law-oecd`: both imports failed, the step is
   `succeeded` and its source row is `failed`). The source failure is counted in the report, so nothing is lost, but
   the step list reads wrong. Suggested: status `failed` (or a neutral "finished") when every source of a step failed.
3. **179 `process_document` jobs stay queued after the cycle has completed** (step 15 queues the re-reading of every
   published record's official page "for the Hub queue"). The cycle and the run are finished and reported while that
   work is still waiting for the Hub worker. This is as designed for a server where the Hub worker runs, but the
   report does not mention the 179 pages again, and with collectors gated to the monthly update it should be confirmed
   that the Hub queue is worked between cycles.
4. **Taking a run up again after a stopped worker was not repeated on the integrated database.** It is covered by
   `test/monthly-update.test.ts` ("is taken up again after the worker stopped in the middle of a step: nothing is done
   twice", passing on both engines). A step's lease is 20 minutes of real time, which did not fit this session.

Not a defect, for the record: the live phase could reach only what answers within 8 minutes at 1.5 s per host, so the
"read" counts above say nothing about how many sources work; the offline phase fails everything on purpose.

## 8. How to repeat it

The driver is a scratch script (not committed): it imports the platform's own `startCycle`, `driveCycle`, `stepsOf`,
`buildReport`, `publishedCounts` and `targetStatus`, records the public state before and after, and tries the publish
gate in SQL. On a server with real DNS no shim is needed: `npm run monthly:cycle -- start`, then
`npm run monthly:cycle -- drive 60`, on a copy of the database, with `AI_ENABLED=0`.
