# Admin control centre: Home action queue, review workspace, system health, dataset workspaces, source health, admin search (M6.1–M6.5, M6.8)

Milestones M6.1, M6.2 and M6.8 of `docs/architecture/migration-plan.md` (brief §14.1, §14.5, §14.10). Built
18 November 2026. Migrations `100_review_workspace.sql` and `101_system_health.sql`. M6.3 dataset workspaces, M6.4 source
health dashboard and M6.5 universal admin search with saved searches (brief §14.2, §14.3, §14.6): built 23 November 2026,
migration `150_admin_saved_searches.sql` (sections 7–10 below). Roles and the configuration
centre (M6.6, M6.7) are in `docs/ROLES-AND-CONFIG.md`; the review list itself (M1.12) in `docs/REVIEW-TASKS.md`.

## In plain words

- **Home** now starts with one list, **Needs you now**: everything that waits for a person, most urgent first —
  security alerts, review tasks per queue (with how many are high risk, past their review time, assigned to you or
  deferred), change suggestions, suggested sources, failed jobs and the dead letter, failing sources, published
  records whose periodic review falls in the next 14 days, Advisory deadlines, reporters waiting for a reply, open
  enquiries. Each line opens the screen where it is dealt with. Each person sees only what their role may open; nothing
  is counted for an area they cannot see. Every number is counted in the database when the page opens.
- **Review** can now take the simple decisions itself: **approve**, **reject** or **request changes**, always with a
  written reason. The decision is not made by the Review page: it is handed to the dataset's own screen logic, so the
  same rules, checks, version history and activity-log line apply as when the button is pressed there. Where a decision
  needs the whole record on screen (a checklist, a four-eyes approval, a version-bound Weekly approval, a merge, sealed
  Registry or Advisory data) the task still opens its own screen and nothing can be approved from the list.
- Tasks can be **assigned** to a colleague (only someone who can decide in that area) and **deferred** until a date
  (with a reason; at most three months). Each task shows how long it has waited and whether it is past its **review
  time** (Settings → Configuration: 3 / 14 / 60 days by priority band — proposed defaults, changeable).
- **Batches** are only for genuinely low-risk work: dismissing suggestions and intake candidates (nothing published,
  no public record changed), assigning and deferring. Never an approval, never a high-risk task, and at most the number
  set in Settings → Configuration → *Largest batch decision* (25).
- **Settings → System health** (administrators) shows, read live: the database, the worker (last job started), the job
  queue (depth, lag, lost leases, dead letter), the last successful run of every job, storage use, the network circuit
  breaker of the link checks, the activity-log chain, backups (**not known** — the application does not record them),
  AI (**paused**), e-mail (not configured), the review mirror and the search index.
- **Alerts:** every 15 minutes the job `system-health` runs the same checks. A new problem opens one alert, which closes
  when the check passes again. It is e-mailed **once**, and only if the configuration centre says so: job and platform
  problems to the active Administrators when *E-mail when a job fails* is on; security problems to the addresses in
  *Security alerts go to*. Both are off / empty by default, so nothing is sent until an administrator switches them on
  (and without an e-mail service the mail is only logged).

## 1. Home action queue (M6.1)

`GET /admin/api/dashboard/actions` (`admin/control.ts actionQueue`), capability `dashboard:view`; each entry is
additionally filtered by the capability named below (`permissions.ts can()`).

| Entry | Read from | Shown to holders of | Priority | Link |
|---|---|---|---|---|
| Security alerts | `modules/health/report.ts securityChecks` (chain broken / not verified in 48 h, locked accounts, failed sign-ins in 24 h, staff without two-step sign-in, secrets under an old key version or no key) | per check: `activity:view`, `team:view`, `config:view` | critical 1, warning 3 | Activity, Team, Configuration |
| Review tasks, one per queue | `rev_tasks` via `queueSummary` (already scoped to the person's areas; admin-only tasks to administrators) | `dashboard:view` | the queue's most urgent priority, one higher when a task is past its review time | `#/review?queue=<queue>` |
| Change suggestions | queue `source_change` | as above | as above | as above |
| Suggested sources | queues `source_suggestion`, `hub_source` | as above | as above | as above |
| Failed jobs, dead letter | `admin/jobs.ts jobsAttention` (jobs of the person's areas) | `jobs:view` | failed 2, partial 4 | `#/jobs/<kind>/<name>` |
| Failing sources | `src_sources` with the registry's own "Failing" rule | `sources:view` | 4 | `#/sources?health=failing` |
| Due soon | `im_cases` next periodic review in 14 days; `obs_records` review date in 14 days or passed (per observatory); `engagements` due in 14 days (count only) | `incidents:view`; the observatory's area; `advisory:view` | 6 / 6 / 4 | the dataset screen |
| Reporters waiting, reports assigned to you | `report_messages` unread inbound (count only); `reports.assignee_id` | `reports:view` | 2 / 3 | Inbox, Reports |
| Enquiries | `contact_enquiries` open, with the same advisory/research split as the Enquiries page | `enquiries:view` | 5 | Enquiries |

Not in the list yet (brief §14.1 items without a source table today): AI spend (always 0 while AI is paused; on the
health page), pending corrections and organisation responses (M7.5), upcoming jobs (on the automation centre).

## 2. Review workspace decisions (M6.2)

Routes (`admin/review.ts`, all below `/admin/api/review`): `GET /` (adds `actions`, SLA fields and the workspace
rules to the M1.12 list), `GET /staff`, `GET /tasks/:id/history`, `POST /decide`, `POST /assign`, `POST /defer`,
`POST /sync`. Reading needs `dashboard:view`, every POST `dashboard:edit` (the read-only reviewer can do none of it).

### Decisions are carried out by the dataset's own route

`modules/review/workspace.ts NATIVE_DECISIONS` names, per queue and decision, the dataset's existing admin route and
body. `POST /review/decide` forwards the request **inside the admin application with the person's own session**
(`app.request`), so the target route's capability (`ROUTE_CAPABILITIES`), its module guards (e.g. administrators only
for suggested sources), its validation (e.g. a contradicted source check needs a note) and its activity-log line apply
unchanged. The workspace records each decision in `rev_decisions` (append-only by trigger) with the reason, the person,
the native route, its HTTP answer and the outcome (`done`, `refused`, `failed`), writes one activity-log line of its
own, and mirrors the queues again so that decided items leave the list.

| Queue | Approve | Reject | Request changes | Batch |
|---|---|---|---|---|
| Law & Standards proposals | approve and publish (`/intel/proposals/:id/approve`, the reason as note) | `/reject` | send back for research (`/research`) | no |
| Suggested sources (Hub list) | add as a source (`/intel/suggestions/:id`) | dismiss | — | dismiss |
| Suggested sources (all paths) | accept, registered switched off (`/sources/suggestions/:id/accept`; administrators) | reject (`/reject`; administrators) | — | reject |
| Incident Map intake candidates | — (a person creates the case in the Incident Map) | dismiss (`/incidents/candidates/decide`) | — | dismiss |
| Incident Map periodic review due | mark reviewed (`/incidents/cases/:id/reviewed`, the reason as note) | — | — | no |
| Every other queue (cases in review, primary-source review, entity and record duplicates, Registry triage, Advisory, Lab approvals, news drafts, Weekly editions, change suggestions, observatory candidates) | in its own screen | in its own screen | in its own screen | — |

A decision the native route refuses (for example because the item was decided in its own screen in the meantime) is
reported back and recorded as `refused`; nothing else happens.

### Assignment, deferral, SLA ageing

- Columns `ws_assignee_*`, `deferred_until`, `defer_reason`, `deferred_by` on `rev_tasks` (migration 100). The sync
  job never writes them, so they survive every mirror run. The native assignee (Advisory owner, Incident Map reviewer)
  is still shown when no workspace assignment exists.
- Assigning checks that the person holds the edit capability of the task's area (and is an administrator for
  admin-only tasks). `GET /review/staff` lists the possible assignees.
- Review time per priority band: `review.sla_days_urgent` (priority 1–2, default 3), `review.sla_days_normal` (3–5,
  default 14), `review.sla_days_low` (6–9, default 60), configuration centre (Administrators). Age counts from the
  moment the item entered its native queue (else from its first mirror). A deferred task is never overdue.
- Filters: assigned to me, unassigned, past the review time, deferred; the reviewer group uses the workspace assignee.

## 3. System health and alerts (M6.8)

`GET /admin/api/system-health` (area `health`: Super Administrators and Administrators), `POST /system-health/check`
(`health:edit`) runs the checks and the alert e-mails at once. Code: `modules/health/report.ts`, `jobs/system-health.ts`.

| Section | Read from | Rule |
|---|---|---|
| Database | `SELECT 1`, `server_version`, `pg_database_size` | answer time |
| Worker | `max(job_runs.started_at)`, `job_locks` | no job started for 5 minutes = stopped (jobs run every minute) |
| Job queue | `intel_jobs` (queued, ready, running, paused, expired leases), `dead_letter` | lag = age of the oldest ready job; warning after 30 minutes |
| Jobs | `automation_jobs` + `automation_runs` | last run, last status, last successful run, failures in 7 days |
| Storage | `pg_database_size`, `doc_raw_files`, the storage folder (walk capped) | sizes |
| Network circuit breaker | latest run of `algo_runs`, `im_runs`, `intel_verification_runs` (error starting "network:") | `net-health.ts` thresholds |
| Activity-log chain | `settings.audit.chain.verification` (written by the daily anchor job and "Verify the chain now") | not verified within 48 hours = warning; broken = critical |
| Backups | nothing in the database | shown as **not known**, with where to check |
| AI | `ai.control`, `ai_runs` | shown as paused while paused; spend today and this month |
| E-mail | `SMTP_URL` set or not | — |

`sys_alerts` (migration 101): one row per problem key; opened, refreshed, closed when the check passes, reopened if it
returns; `notified_at`/`notified_count` (no addresses stored). The e-mail names the problem only (no staff names, no
error text, no record content).

## 4. Results on a copy of the preview database (18 Nov 2026)

`scratchpad/p6b-pg` (copy of `p6a-pg`, PGlite): migrations 100–101 applied in 2.4 s; review-sync 0.8 s, every
reconciliation passed, second run 0 changes. Action queue for a Super Administrator: Law & Standards proposals 23 (13
high risk, priority 2), Incident Map case in review 1 (held, high), primary-source review 366, entity duplicates 619;
none past its review time (all entered their queue recently); security: the activity-log chain has never been verified
in that copy. Health report in 0.27 s: database 320 MB, worker never ran in the copy, queue empty, no dead letter, 0
stored source documents, AI paused, backups not known; 38 of the worker jobs have no successful run in the copy.

## 5. Tests

`test/control-centre.test.ts` (both engines): a dismissal forwarded to the Incident Map's own route (its state, its
activity-log line, the workspace line, `rev_decisions`, the task resolved, append-only); a reason required; a decision
not offered for a queue refused; batches only for low-risk dismissals, never with a high-risk task, limited by the
configured batch size; area scoping (an analyst cannot decide Law & Standards tasks), the read-only reviewer refused,
a native refusal recorded as refused, administrators-only module rule respected; assignment only to people with the
area's edit right, "assigned to me", SLA ageing following the configured days, deferral (reason, three-month limit, not
overdue while deferred), the mirror keeping workspace columns; the Home action queue for four roles from seeded rows;
the health report from seeded runs, queue rows, a dead letter and a tripped breaker; alerts opened once, e-mailed only
as configured, not repeated, closed when the job succeeds. The route inventory (`admin-routes.test.ts`) covers the new
routes for all seven roles.

## 6. Not done here (deferred)

- Decisions for the queues listed as "in its own screen" stay there by design; adding one is a row in
  `NATIVE_DECISIONS` once its native route takes a reason and needs nothing more on screen.
- Merge and escalate (brief §14.5) are not workspace actions: merges are decided in the duplicate review
  (M4.9, other engineers' module); escalation is covered by assignment for now.
- Home: AI spend, pending corrections and organisation responses (M7.5), upcoming jobs.
- Alerts by push notification or chat; alerts on e-mail delivery failures (no e-mail service chosen yet).
- M6.3, M6.4 and M6.5: built 23 November 2026, sections 7–10.

## 7. Dataset workspaces (M6.3)

**In plain words.** *Sources & datasets → Workspaces* lists every dataset you may open, and each has one page built the
same way: how many records it holds in each publication state (and in its own vocabulary), what waits in its review
queues (high risk, past the review time, deferred), how its sources are collected (registered, switched on, failing, last
success, collection attempts and success rate in 30 days, the dataset's jobs), the findings of the latest data-quality
run, unresolved possible duplicates, the summary of the latest coverage run with its known gaps, buttons to its queue,
records, sources, source health, quality, duplicates, coverage, the public methodology page and its downloads, and the
latest recorded changes. Every number is counted in the database when the page opens; where something never ran, the
page says so. Nothing on the page changes anything: each action happens in the screen the button opens.

Datasets: Law & Standards, the Algorithm Register, the Incident Map, and every observatory — Enforcement & Litigation,
Procurement & Vendors, Impact Assessments, Evaluations, Standards Implementation, Accountability & Remedy and Governance
Implementation. The Bias Registry (sealed), AIPolicy News and the Weekly have their own screens and no workspace.

Routes (`admin/workspaces.ts`): `GET /admin/api/workspaces`, `GET /admin/api/workspaces/:id`. Capability `datasets:view`
at the route; inside, each dataset also needs the view capability of its own area (Law & Standards and the Register:
`hub`; the Incident Map: `incidents`; observatories and Governance: `observatories`) — a dataset outside the role is not
listed and answers 404. The job list needs `jobs:view`, the coverage summary `coverage:view` (administrators); others see
"administrators only" instead.

| Part | Read from |
|---|---|
| Records by state | view `pub_states` (shared vocabulary draft / in review / published / unpublished / withdrawn / archived, and the dataset's own state); Governance: `gov_indicators.status`, `gov_observations.review_state`, `gov_public_observations` |
| Review backlog | `rev_tasks` through `queueSummary` (the person's areas, admin-only tasks to administrators, SLA from the configuration centre) |
| Collection | `src_sources` whose `datasets` contain the dataset; `src_attempts` (`kind = collection`, last 30 days); `automation_jobs` + `automation_runs` of the dataset |
| Data quality | latest finished `qa_runs`, its `qa_issues` for the dataset by check and severity |
| Duplicates | `dd_candidates` open or deferred, by band; Register entries carrying `possible_duplicate_of` |
| Coverage | latest `cov_dataset_days` row of the dataset (the daily job `coverage`) |
| Links | hash routes of the existing screens; `ds_datasets.methodology_url` / `page_url` on `PUBLIC_SITE_URL`; the dataset's public CSV / Excel downloads (reader account) and admin archives |
| Recent activity | `rec_versions` (Law & Standards, Register, Incident Map), `obs_history` (observatories), `gov_indicator_versions`, `gov_indicator_approvals`, confirmed `gov_observations` (Governance) |

## 8. Source health dashboard (M6.4)

**In plain words.** *Sources & datasets → Source health* shows every registered source with one health state, its last
attempt and last success, its collection attempts and success rate over the last 30 days, failures in a row, what is
recorded about robots.txt, terms and licence, the network circuit breaker of the collector that reads it, the key it
needs, and — in words — why it is not collected. Above the list, the same figures summed per dataset. Filters: dataset,
health, access, "waiting for a key", text, sort (most urgent first, success rate, last attempt, name). Each row opens
the source record.

Route (`admin/source-health.ts`): `GET /admin/api/source-health`, capability `sources:view`. Read-only. Health state,
first rule that applies:

| State | Rule |
|---|---|
| Not collected | `access` is not `public` / `free_registration` (paid, terms, robots.txt, login, technical, scope); the reason is the access label and its note |
| Waiting for a key or account | the source names a key (`connector_config.secret` or `auth_secret_name`) that is neither stored in the configuration centre nor set in the environment, or it is `free_registration` without a wired key (e.g. SAM.gov until the api.data.gov key is stored; CourtListener, Congress.gov, EUR-Lex web service, OpenAlex) |
| Read by a person | `collection` is `manual` or `none` |
| Switched off | not enabled |
| Failing | consecutive failures, a last error or a last status error/failed (the registry's own "Failing" rule) |
| No success yet | switched on, `last_success_at` empty |
| Overdue | last success older than three times `frequency_hours` |
| Healthy | everything else |

Robots.txt: "refused" when the access is `not_collected_robots` or the last attempt failed with `error_class = robots`,
"recorded" when the registry holds a robots note. Terms: "refused" for `not_collected_terms`, else recorded / not recorded.
Circuit breaker: the run-level breaker of `net-health.ts` applies to the Register refresh (`algo_runs`), the Incident Map
link check (`im_runs`) and the Law & Standards verification (`intel_verification_runs`); a source of those datasets shows
"tripped" when the collector's latest run was stopped as a network outage, else "closed"; other collections run one queue
job per source and their failures count on the source itself ("per source"). Keys: only the status from
`secretStatus` (available or not) — never a value.

## 9. Universal admin search and saved searches (M6.5)

**In plain words.** *Search* (in the menu for everybody) is one box over the records of every dataset — published ones
from the public search index, the others (drafts, candidates, in review, rejected, hidden, withdrawn) from each dataset's
own table —, entities and their other names, sources, open review tasks, change suggestions, documents (title, address,
publisher; never their text) and AIPolicy News articles in every state. You can limit it to some of these parts. Each
part, and each dataset inside a part, appears only if your role may open it; Bias Registry reports, Advisory,
enquiries, research data, internal notes and document texts are never searched. You can save a search under a name;
saved searches are yours only, keep only the words and the parts chosen, and run again with the rights you have at that
moment.

Routes (`admin/admin-search.ts`): `GET /admin/api/search?q=&scopes=&dataset=&limit=&saved=`, `GET /search/saved`,
`POST /search/saved` (`{name, q, scopes?, dataset?}`; same name replaces; at most 50 per person), `DELETE /search/saved/:id`
(own only, else 404). Reading needs `dashboard:view`; saving and deleting `dashboard:edit`, so the read-only reviewer can
search but not save (that role holds no write capability). Saving and deleting are in the activity log (the id only, not
the words).

| Scope | Shown to | Matching |
|---|---|---|
| Published (search index) | per result type: `hub:view` (Law & Standards records and institutions, countries, Register entries), `incidents:view`, `news:view`, `newsletter:view` (Weekly), `experiments:view` (research outputs, since M7.3 on 23 Nov 2026), `observatories:view` (observatory records) | `search_documents` as `/v1/search`: word beginnings over folded text, aliases, ids; exact names first |
| Records not public | `hub:view`, `incidents:view`, `observatories:view` per dataset | title (and original title / case name) anywhere, accents ignored; exact id |
| Entities, Sources, Change suggestions, Documents | `sources:view` (change suggestions: only the datasets the role opens, as on Change detection) | name / alias, name / id / institution / address, document title / address / record id / field, title / address / publisher |
| Review tasks | `dashboard:view`, limited to the person's areas; admin-only tasks to administrators | task title |
| News | `news:view` | headline and standfirst |

Accent folding: the query is folded once with `aip_fold`; a row's text is folded only when it contains a non-ASCII
character (for ASCII text `lower()` gives the same result), which keeps the search under a second on PGlite. Saved
searches: table `adm_saved_searches` (migration 150; `staff_id`, `name`, `query` jsonb, `created_at`, `last_used_at`;
unique per person and name; deleted with the person's account).

## 10. Results on a copy of the preview database, tests, deferred (23 Nov 2026)

Copy `scratchpad/p6c-pg` (from `p3g-pg`; migrations 146 — another engineer's — and 150 applied in 1.2 s; the coverage job
run once, 1.0 s, 2,662 cells), PGlite, the admin API called in process as a Super Administrator:

| Request | Time | Figures |
|---|---|---|
| Workspaces list | 0.11 s | Incident Map 185 records (184 published), 1 task, 184 quality warnings; Law & Standards 366 (366 published), 389 tasks (13 high risk, 13 past review time), 2 errors; Register 9,821, 2 Register duplicate flags; Impact Assessments 273 candidates / 2,426 errors; Enforcement 133 / 729; Evaluations 16 / 304; Accountability 33 / 330; Procurement, Standards Implementation and Governance Implementation 0 records |
| One workspace | 0.03–0.12 s | e.g. Enforcement: 39 sources (24 on, 1 not collected), 11 collection attempts in 30 days, 0 succeeded (the copy's machine has no DNS) |
| Source health | 0.05 s | 13 healthy, 225 no success yet, 0 failing, 5 waiting for a key or account (SAM.gov: api.data.gov key not stored), 54 not collected, 73 read by a person, 4 off |
| Search "uber" (all scopes) | 0.68 s | 39 published (incl. the Uber deactivation case; "über" folds to "uber", as on `/v1/search`), others in the remaining scopes |
| Search "sao paulo" (records, tasks, documents) | 0.56 s | 2 Enforcement candidates "… São Paulo …" |

Tests: `test/admin-workspaces.test.ts` (both engines): workspace lists per role (editor without the Incident Map, analyst
without Law & Standards, researcher refused, reviewer allowed, a dataset outside the role 404), every figure from seeded
rows (states, quality, open vs decided pairs, 30-day attempts and rate, coverage only for administrators, links and
exports, Governance vocabulary); source health classification (failing, healthy, overdue, paid with its note, robots
refused, waiting for the api.data.gov key with no value in the answer, test attempts not counted, per-dataset sums,
filters); search scopes per role (records, sources, tasks limited to areas and admin-only, accents, exact id, the
published index, nothing for areas the role lacks), saved searches (own only, replace by name, run by id with
`last_used_at`, 404 for another person, reviewer may not save, rights applied at run time, activity log). The route
inventory covers the new routes for all seven roles. Full runs on 23 Nov 2026: PGlite 71 files / 682 passed; PostgreSQL 16
71 files, 681 passed, 1 skipped; `tsc --noEmit --noUnusedLocals` and `check:boundaries` clean; admin builds (normal and demo,
the demo clearly sample data) clean and ASCII-only, no horizontal overflow at 390 px.

Deferred:
- Workspace actions beyond links (bulk edit, archive, restore, trigger updates from the workspace page): they stay in
  each dataset's own screens. "Missing fields" and "outdated" are shown as the data-quality checks (`missing_required`,
  `outdated`, `never_checked`), not as separate counters; "next update" is the dataset's stated frequency and its jobs.
- Source health history charts (attempts per day) and alerts on a source's health are not added (failing sources already
  reach Home and the system health alerts). The newsroom and Hub crawler still do not write `src_attempts`, so their
  30-day rate stays empty; their reliability is shown from the registry.
- Search: no synonyms table (M5.7); no search inside documents' text or internal notes (by design); research outputs
  that are not public and Research Lab studies are not searched; a saved search cannot be shared with a colleague.
- Per-staff saved filters of other pages (brief §22 "saved filters") are not modelled.
