# Monthly update: the owner's "Run monthly update"

Owner decision of 24 November 2026 (`docs/architecture/DECISIONS.md`, finishing package item 7): *a monthly update
system the owner starts on request ("Run monthly update" in admin): runs every collector, change detection,
deduplication, verification and coverage, and reports what is new for review; nothing is published without a person.*
Built 24 November 2026. Migration `210_monthly_update.sql`. This page replaces `docs/HUB-MONTHLY.md` as the description
of how the datasets are updated; that page still describes the Law & Standards country cycle and its archive, which
keep their own page (Intelligence Hub → Monthly run).

Code: `api/src/jobs/monthly-update.ts` (plan, steps, run, tick, CLI), `api/src/jobs/monthly-update-report.ts` (report,
e-mail notice), `api/src/admin/monthly-update.ts` (admin API, Excel), `api/src/worker.ts` (job `monthly-update`, the
collector switch), `admin/src/pages/core/MonthlyUpdate.jsx`, `admin/src/demo-monthly-update.js` (demo).
Tests: `api/test/monthly-update.test.ts` (both engines).

## 1. In plain words (for the owner)

- **Settings → Monthly update** (also **Home → Monthly update**) has one button: **Run monthly update**. Super
  Administrators and Administrators can press it; nobody else sees the page.
- The update reads the official sources of **all eleven datasets** and then runs, in order, document change detection,
  the verification re-checks, deduplication, the relationship rules, the data-quality report, coverage, the search,
  version and review reconciliations and the dataset snapshots. The list of steps is shown before you start.
- **You approve each database.** When an update has finished, the run page lists the databases one by one with what the
  update brought in. Nothing from the update can be published until you press **Approve** for that database; you can
  approve one and leave the others, or **Decline** (§4c).
- **Nothing is published by the update itself.** Everything new or changed waits in the review list of its dataset. The
  Algorithm Register is **compared only**: its changes would become public with a refresh, so the update lists them
  and you apply the refresh yourself (Settings → Databases: updates → Global Algorithm Register → Run now).
- **AI stays paused.** The three AI steps are listed as "waiting for the AI switch" and do not run.
- The page shows the progress live (steps finished, what is working now) and lets you **cancel**. Only one update runs
  at a time; pressing the button again shows the one that runs. If the server restarts, the update continues where it
  was.
- At the end you get a **report** in plain English, per dataset: sources tried, read and failed (with the reason),
  new candidates, proposed changes, possible duplicates, items waiting for review and errors, with links into the
  review lists. It downloads as **Excel**. You get an e-mail notice once an e-mail service is configured; until then
  the notice is written to the server log.
- **Updates happen when you ask.** The configuration centre has a new switch, **Run collectors only through the monthly
  update** (Settings → Configuration → Automation), **on** by default: the scheduled collectors no longer start on
  their own. Maintenance that collects nothing keeps its schedule (retention, system health, the activity-log anchor,
  the nightly syncs, deduplication, data quality, coverage), and so do AI Policy News and the newsletter (aipolicy
  Monthly), which are publications, not datasets. Switch it off and every schedule runs as before.

- **After the update: the aipolicy Monthly draft.** When a run finishes (completed, or finished with problems), the
  newsletter drafts the month's edition by itself within a minute: what each database actually **published** in the
  period, the corrections and coverage figures, and the AI Policy News articles of the month, every item linked. While
  AI is paused the draft uses fixed sentences and the records' own published text only. You are told in the newsletter
  centre (with a link back to this run) and by e-mail once an e-mail service is configured. **Nothing is sent** until an
  administrator approves one exact version (Newsletter → the edition → Approve and send). Details: `docs/AIPOLICY-MONTHLY.md` §0.

## 2. The steps, in order

One run is a plan of 33 steps in 12 phases (`STEPS` in `jobs/monthly-update.ts`; the admin page shows the same list).
A phase starts when every step of the earlier phases has finished. Inside a phase the steps run one after the other;
a step that waits for its sources (retries, the Hub queue) does not hold the next step of its phase back.

| # | Phase | Step | Dataset | What it calls (unchanged code) |
|---|---|---|---|---|
| 1 | 1 Collection | Re-read the official addresses of published records and institutions; read the official legislative listings | Law & Standards | `syncWatches`, `runWatches` (all due addresses), one `law_listing` job per gazette/parliament source, `routeChanges` |
| 2 | 1 | Crawl the official sources of every jurisdiction (Hub sources) | Law & Standards | `syncHubSources`, one `crawl_source` job per active Hub source (worked by this step and by the Hub queue) |
| 3 | 1 | Import the OECD.AI and STIP Compass indexes (internal reference) | Law & Standards | `import_external` job |
| 4 | 1 | Download every official register again and **compare** | Algorithm Register | `runRefresh(…, { dryRun: true })`: nothing written |
| 5 | 1 | Read the official feeds, re-check source links, flag old statuses, snapshot | Incident Map | an `im_runs` check (`queueRun` + `executeNextRun` under the Incident Map lock) |
| 6–10 | 1 | Link sources, candidates from our own data, collect every linked source | Enforcement, Impact Assessments, Evaluations, Standards Implementation | `prepare*` of the dataset, then one `*_collect_source` job per collectable linked source |
| 11 | 1 | Candidates from institution pages, Law & Standards and the official legal texts; related records | Accountability & Remedy | `prepareAccountability(…, { legalTexts: true })` |
| 12 | 1 | Collect every source added in the registry (generic connectors) | platform | one `collect_source` job per registry source |
| 13 | 1 | Source discovery (rules, catalogues, each country's institutions) | platform | `runSourceDiscovery`, `scheduleDiscovery` (`discover_sources` jobs) |
| 14 | 1 | **AI** extraction of new and changed documents | Law & Standards | not run: waiting for the AI switch |
| 15 | 2 Verification re-checks | Re-read the official page of every published record | Law & Standards | `recheck` job; waits until the Hub queue has re-read each page once |
| 16 | 2 | **AI** assessment of verification re-checks | Law & Standards | not run: waiting for the AI switch |
| 17–19 | 3 Shared layers | Source registry, evidence, entities | platform | `runSourcesSync`, `runEvidenceSync`, `runEntitiesSync` |
| 20 | 4 Change detection | Compare new document versions, suggest changes | all | `runChangeDetection` |
| 21–22 | 5 Verification | Verification dimensions; brief legal status | all; Law & Standards | `runVerificationSync`, `syncStatusBriefs` |
| 23 | 6 Deduplication | Possible duplicates in every dataset and among entities | all | `runDedup` |
| 24–25 | 7 Relationships | Relationship rules and canonical Register systems; Governance indicator values from published data | all; Governance Implementation | `runRelationshipsJob`, `prepareGovernance` |
| 26 | 7 | **AI** classification, summaries, suggestions | platform | not run: waiting for the AI switch |
| 27 | 8 Data quality | Data-quality report | all | `runQualityReport` |
| 28 | 9 Coverage | Coverage matrix and population report; Law & Standards coverage snapshot | all | `runCoverage`, `snapshotCoverage` |
| 29–31 | 10 Reconciliations | Search index, record versions, review list | all | `runSearchSync`, `runVersionsSync`, `runReviewSync` |
| 32 | 11 Snapshots | A versioned snapshot of each public dataset whose published records changed | all | `snapshotAll` (records what is already public) |
| 33 | 12 Report | The run report and the e-mail notice | — | `buildReport`, `sendNotice` |

The **Bias Registry** has no update step: its reports come only from people. It is in the report for its review queue.
The Law & Standards **country cycle and archive** (`hub-monthly`, `docs/HUB-MONTHLY.md`) is not a step: it repeats the
crawl, discovery and verification per jurisdiction over several days and produces the archive workbook. It keeps its
own page and "Start now"; with the switch on, its scheduled start is held like the other collectors.

## 3. How a run works (shared queue, one at a time, resumable)

- **Start** (`POST /admin/api/monthly-update/start`, or `npm run monthly:update -- start`): one row in `mu_runs` and the
  plan in `mu_steps`, written at once. A unique index allows **one open run** (queued, running or cancelling); a second
  start returns it (HTTP 200 instead of 201). The run records whether AI was paused (AI steps: `waiting_for_ai`) and a
  baseline (published records and open review tasks per dataset).
- **Steps are queue jobs.** Each step is a job of the shared queue (`intel_jobs`, type `monthly_update_step`, queue
  `monthly`, class A) with the idempotency key `monthly-update:<run>:<step>:<check>` and the concurrency key
  `monthly-update:<run>` (one step job at a time). The type is owned by the run (`runBy: 'owner'`): the worker job
  **`monthly-update`** (every minute, 30-minute lock with heartbeat) advances the run and works its step jobs for up to
  25 minutes per tick. Leases (60 minutes with heartbeat), retries (3 attempts) and the dead letter are the queue's.
- **Sub-jobs are ordinary jobs.** A collector step enqueues the dataset's own job type (one per source) with the key
  `monthly-update:<run>:<type>:<source>` and the run in its payload, works them itself and waits for the rest
  (retries with the queue's backoff, the Hub queue). Their failures are the source's facts, not the step's: the step
  succeeds and lists the source as failed with its reason.
- **Waiting.** A step that waits is checked again every one to fifteen minutes and gives up at its limit (6–24 hours;
  `timed_out`): what was still waiting is listed and finishes in the background (its results reach the review queues
  later).
- **Restart.** Everything is in the database: the plan, each step's state (what it started), the sub-jobs. A worker
  that stops in the middle of a step loses its lease; the step job is reclaimed and runs again, and finds what it
  started by its keys (no source is read twice into the same run, no candidate is created twice — tested).
- **Cancel** (`POST …/runs/:id/cancel`): the run becomes `cancelling`; its queued step jobs and sub-jobs are cancelled
  at once; a step that is working stops at its next source; the next tick closes the run as `cancelled` and writes the
  report of what was done.
- **Final status:** `completed`; `partial` (a step failed, stopped waiting or was cancelled); `failed` (the report failed
  or every collection step failed); `cancelled`.

## 4. The report

Written by the last step into `mu_runs.report` (shown on the page; `GET …/runs/:id/report.xlsx` downloads it; for a
run still in progress the download is a provisional report). Per dataset (the eleven, in the order of the arms):

**Every target a run works is in the report (1 Dec 2026, release verification).** After the databases, the report lists
every other run target of the Target Registry (`REGISTRY_REPORT_TARGETS` in `jobs/monthly-update-report.ts`, derived from
`modules/targets/registry.ts`, never typed again): the observatories' trackers and the two Provision Matrix targets,
each with the outcome of its own collector jobs of the run, its new candidates, its review queue and its published
count. A collector job type that feeds several trackers is listed under each of them (the note says so); the totals
count every job once. Before this change the report listed ten databases while the run worked twenty-five targets.

| Figure | Read from |
|---|---|
| Sources tried / read / failed (with reasons) / still waiting | the steps' results (each collector job's outcome; the crawler's "page not readable" counts as failed; watched addresses that answered 404/410 or could not be judged) |
| Linked sources not collected automatically | why: read by a person, switched off, paid access, needs a login, waiting for its free key |
| New candidates | `intel_proposals` (create), `im_candidates`, `obs_records` (candidate), `gov_observations` (proposed) created during the run; Register: new entries found by the comparison |
| Proposed changes | `intel_proposals` (update) and open `chg_suggestions` created during the run; Register: changed, withdrawn and returning entries found by the comparison (not applied) |
| Relationships proposed | `rel_relationships` and `obs_links` proposed during the run |
| Possible duplicates | `dd_candidates` first seen during the run, open |
| Waiting for review | open `rev_tasks` of the dataset after the review reconciliation (and how many are new) |
| Published at the start / now | the public counts; the run changes none (a person may have published something meanwhile) |
| Errors | step errors and steps that stopped waiting |

Links: the dataset's review list (`#/review?dataset=<id>`) and its own screen (Verify, Incident Map candidates, the
observatory, Governance proposals, Databases: updates for the Register, duplicates and relationships when there are
some). The Excel file has the sheets About (the plain-English report), Datasets, Source failures, Not collected, Steps.

**E-mail notice:** when `SMTP_URL` is set, one e-mail to the person who started the run (their staff address, never
stored in the run): counts and a link to the report only. Otherwise one log line ("e-mail notice not sent: no e-mail
service configured"). The run records `{ channel, sent, at, reason }`, never the address.

## 4b. The newsletter draft after a run (aipolicy Monthly, migration 245)

The run itself is unchanged and publishes nothing. The newsletter's worker job (`weekly`, every minute) reads `mu_runs`:
a run that finished `completed` or `partial` and has no row in `newsletter_auto_drafts` gets a draft edition
(`newsletter_editions.mu_run_id` = the run; period since the previous monthly edition, or the calendar month), built and
checked as described in `docs/AIPOLICY-MONTHLY.md` §0, then left **awaiting approval**. A cancelled or failed run gets
no draft. An open monthly draft is extended instead of creating a second one; an approved or scheduled edition is not
touched (the reason is shown). The owner sees the outcome in Newsletter → "Drafts after monthly updates" and on the
edition ("Drafted automatically after monthly update #N"), and can press "Draft again". No hook was added to
`jobs/monthly-update*.ts`.

## 4c. The owner's approval per database (migration 258, 24 Nov 2026)

Owner, 24 Nov 2026: "once monthly updates come, I should be able to approve the new changes for each database"
(`docs/architecture/DECISIONS.md`). Before this, a run's items waited in the review lists and any editor could publish them
one by one; nothing let the owner approve one database's changes as a whole. Now:

- **The gate.** An item a run brought in (created while the run was open, the same window the report counts) cannot be
  published until the owner has approved its database for that run. The check sits inside the publication functions
  themselves (`api/src/modules/publishing/monthly-gate.ts`, called by `observatory/store.ts` `publishRecord` and
  `publishByOwnerDecision`, Governance `decideObservation` and `confirmObservationByOwnerDecision`, Law & Standards
  `intel/records.ts` `applyProposal`), so no screen, batch or automatic rule can go round it; the refusal names the run
  (`monthly_approval_required`, HTTP 409). Gated databases: Law & Standards, the five observatories and the Governance Implementation Observatory.
- **Approve** (Settings → Monthly update → the run → "Your approval, database by database"; `POST
  /admin/api/monthly-update/runs/:id/approvals/:dataset` `{ decision: 'approve', note }`). Super Administrator only, after
  the run has finished. The decision is stored first (`mu_dataset_approvals`: run, database, decision, person, role, note,
  time, outcome), then the run's items of that database go through the **normal publication path as the owner's own
  approval**: observatory records are sent to review and published by `publishRecord` (the server checklist still blocks;
  its warnings count as acknowledged by the approval), Governance proposals are confirmed by `decideObservation`. Items
  the checklist refuses, and items held by a source check, stay in review and are listed with the reason. Law & Standards:
  approving releases the gate; each proposal is still decided in Verify (the brief's mandatory per-item review of legal
  instruments).
- **Decline** publishes nothing; the items stay in review and stay unpublishable for that run. A declined database can be
  approved later; an approval is final.
- **Not gated**, listed for information: the Incident Map (intake candidates become cases only through a person), the
  Algorithm Register (its refresh is applied by hand in Databases: updates) and the Bias Registry (collects nothing).
- **A retired database** (`ds_datasets.status = 'retired'`; none today: the AI Procurement & Vendor Database, retired by
  migration 256, was removed with its code on 26 Nov 2026) is not collected: its step is written
  as "skipped" when the run is planned (`startRun`, `jobs/monthly-update.ts`), it is not offered for approval,
  and its observatory review queue lists nothing (`modules/observatory/registry.ts`), so the admin Review list and Home
  count nothing for it.
- Every decision is in the activity log. Code: `api/src/jobs/monthly-update-approve.ts`, `api/src/admin/monthly-update.ts`,
  `admin/src/pages/core/MonthlyUpdate.jsx` (and the demo backend). Tests: `api/test/publication-holds-approvals.test.ts`
  (a run's item refused before the approval, only the owner decides, another database's approval does not release it,
  decline keeps it in review, approve publishes it as the owner's approval; a Governance proposal of a run is gated too).

## 4d. An update of one database, on demand, and the owner's decision item by item (25 Nov 2026, migration 264)

Owner, 25 Nov 2026: "I need to fully fully update these datasets whenever I want." Each database's **Updates** tab has
**Run an update now** (`POST /admin/api/workspaces/:id/update-run`, Super Administrators and Administrators: automation:edit).
It is the same run as above (`startRun` in `jobs/monthly-update.ts`) with a dataset filter stored in `mu_runs.options.datasets`:
- the plan is the same; the steps of the other databases and the two steps that collect for every database at once
  (`registry-collect`, `discovery`) are written as **skipped** ("Not part of this update: it was started for … only"); the
  shared, rule-based steps (reconciliations, change detection, duplicates, relationships, quality, coverage, snapshots,
  report) still run; AI steps wait for the AI switch;
- one run at a time, as before (a second start returns the open run);
- the report lists that database only (`report.scope`); the approvals (§4c) concern that database only; the gate ignores a run
  started for other databases (an item of another database created meanwhile is not held by it);
- the newsletter's automatic draft follows only updates of all databases (a per-database update reaches the next edition
  through what it published).

**Item by item.** In a database's **Approvals** tab the owner can approve or reject single items of a finished update, or a
selection (`POST /admin/api/workspaces/:id/approvals/decide`, `jobs/monthly-update-approve.ts` `decideItems`): the decision is
recorded first in `mu_item_approvals` (run, database, item, decision, person, note), the gate then lets the item through,
and it goes through the database's normal publication path (observatory submit + publish with the checklist; Governance
confirm; Law & Standards: released for Verify). Reject requires a reason and uses the database's own reject function. Items
decided one by one are no longer counted as waiting for the run's database approval. Test: `api/test/owner-workflow.test.ts`.

## 5. The switch "Run collectors only through the monthly update"

Configuration centre setting `automation.collectors_only_via_monthly_update` (group Automation, boolean, default
**on**, Administrators may change it; history and activity log as for every typed setting).

| While on | Jobs |
|---|---|
| Held (do not start on their schedule) | `hub-schedule`, `hub-recheck`, `hub-oecd`, `hub-discovery`, `law-monitor`, `collect-sources`, `source-discovery`, `enforcement-collect`, `impact-assessments-collect`, `evaluations-collect`, `standards-collect` (`COLLECTOR_JOBS` in `worker.ts`) |
| Run, but start no scheduled run | `hub-monthly`, `register-monthly`, `incidents-monthly`: they still advance or carry out runs a person asked for (Run now, Start now) |
| Unchanged | everything else: `retention`, `system-health`, `audit-anchor`, the syncs, `change-detect`, `dedup`, `relationships`, `quality-report`, `coverage`, `hub-coverage`, `review-sync`, the queues (`hub`, `queue`), News, the newsletter (job `weekly`: aipolicy Monthly), reader alerts, invitations, pulse, `monthly-update` |

A job started by hand (automation centre "Run now", `npm run job -- <name>`, "Queue collection" on a dataset page) is
never held. The automation centre shows held jobs without a next run. Switched off, every schedule is as before.

## 6. Running it on the server

- Admin: Settings → Monthly update → Run monthly update.
- Command line (same rules): `docker compose -f deploy/docker-compose.yml exec worker node dist/jobs/monthly-update.js start --by "Valon Hasanaj"`
  (locally `npm run monthly:update -- start`); `… status` prints the latest run step by step; `… drive 60` works the run
  in that process for up to 60 minutes (for a trial without the worker).
- The worker must run (service `worker`), and the `monthly-update` job must not be paused (AI & automation). For the
  Law & Standards crawl and re-check to finish quickly, the `hub` job and the Hub crawler should not be paused either
  (the step waits for them, then stops waiting at its limit).
- A full run reads every source once. Expect hours, mostly the Law & Standards crawl and the country discovery.

## 6b. The intro film after a run (Phase 7, 8 Dec 2026)

After the monthly run, before the site is rebuilt: `cd site && npm run film` (= `bash ../design/film/render-all.sh --if-changed`).
It rebuilds `design/film/source/film-data.json` from the site's content files and feature switches and re-renders the
film, its 60-second cut, loop, poster and captions only when that data (or the film page) changed (stored checksum
`design/film/.render-sum`); otherwise it stops at once. It needs Playwright's Chromium and ffmpeg, so it runs where the
site is built, not in the API worker. The replaced files are kept in `design/film/archive/<date>/`. A check failure
(text outside its box or overlapping) stops it and the old film stays. Scene index: `design/film/source/SCENES.md`.

## 7. Tests (`api/test/monthly-update.test.ts`, both engines)

- The whole update offline with fixtures (a fake fetcher; a small imported register whose official file has one entry
  more; one Incident Map feed that answers and one that does not; an enforcement source with one matching item and one
  whose page is gone; the Hub sources and the trackers' own sources answering 404): every step ends done, waiting for
  AI or stopped waiting; every step ran as a queue job with its key; **the public state is identical before and after**
  (published counts of every dataset, the register rows and snapshots, Incident Map cases, observatory records outside
  candidate, approved proposals, confirmed relationships and Governance observations); the candidates wait for review;
  no AI host was called; the report per dataset (sources with the failing one and its reason, new candidates, the
  Register's new entry not applied, the AI steps waiting, "Nothing was published"), the notice logged, the Excel file.
- One run at a time (second start returns the first), cancel (queued work cancelled, report written), roles (an
  analyst gets 403), a new run after a closed one.
- A worker that dies in the middle of a step: the lease expires, the step runs again, nothing is created twice.
- The switch: on by default, collectors held and maintenance started by the scheduler, held jobs without a next run,
  the monthly trio starts no scheduled run but carries out a requested one; switched off in the configuration centre,
  the collectors start again.

## 8. Not done

- The Law & Standards country cycle and archive is not a step (§2).
- The Register's refresh is not applied by the update (owner rule: nothing public without a person).
- The run is not in the automation centre's `automation_runs` view (its step jobs and the worker job's ticks are).
- No full run against the live sources has been made from this sandbox (no outbound network here); the first one
  happens on the server.

## 9. Phase 4 (Monday prompt, 7 Dec 2026): 14 datasets, owner review, series, update articles
- **Sources.** Migration 380 registers the Phase 2 sources: the 5 procurement portals (TED, Contracts Finder, Find a Tender,
  SAM.gov, USAspending) and the GDPR text as `collection = 'manual'` with `connector_config.method = 'research_run'` and their
  search rules (a record needs the notice's own AI words and the independent check, so they are searched in the research
  run, docs/prompts/MONTHLY-RESEARCH.md); the Seoul and 2023 voluntary-commitment texts as automatic sources. The new
  step **new-dataset-sources** (phase 1) registers the complaint pages of published Where to turn routes and the instruments
  of published Commitments as automatic sources (`api/src/modules/sources/phase2.ts`), re-read by registry-collect.
- **Admin page** (`api/src/admin/monthly-review.ts`, `admin/src/pages/core/MonthlyReview.jsx`): "The 14 datasets and their
  sources" (method, sources automatic / research run, new waiting, held, changed in 31 days, failing sources, next round),
  "Published, awaiting your review" (risk order: enforcement and money first; Accept / Reject with reason / Fix = correct
  then accept; owner only; counter) and "Over time: this month vs last month".
- **Series.** Step **time-series** (phase 11) fills `ts_points` (module `api/src/modules/series`). After every approval the
  snapshots of all datasets and the kind (b) count run again (`monthly-update-approve.ts`).
- **Round-up.** When the last approval is decided and at least one was approved, the "New in our records this month"
  article is written (`api/src/news/update-articles.ts`); `POST /admin/api/monthly-update/runs/:id/roundup` writes it by hand.
- **Test run, 7 Dec 2026** on a copy of the preview database: 8 registry sources; `ts_points` filled for every dataset with
  published records (kind a for law, rules in practice, register, evaluations, incident map, enforcement; kind b for all
  with records; the Bias Registry is not counted by rule; the three new datasets have no published records yet); 349
  records in "Published, awaiting your review"; the November round-up was written, checked (172 words) and published.
