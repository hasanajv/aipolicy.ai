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
health page), upcoming jobs (on the automation centre). Pending corrections and organisation responses (M7.5) reach the
list through the review queue `correction_request` (checked 24 Nov 2026).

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

## 11. The menu, the owner's guide and the feature inventory (finishing package item 6, 24 Nov 2026)

Owner's request (`docs/architecture/DECISIONS.md`, 24 Nov finishing package item 6): "a proper professional admin panel
that lets me manage flawlessly all the platform features". Code: `admin/src/sections.jsx` (the menu, its groups and each
section's tabs), `admin/src/main.jsx` (routes), `admin/src/pages/Readers.jsx`, `api/src/admin/readers.ts`,
`api/scripts/admin-click-through.mts`. No migration.

### 11.1 Owner's guide (in plain words)

- **Start at Home.** *Needs you now* lists everything that waits for a person, most urgent first; each line opens the
  screen where it is dealt with. If Home says nothing is waiting, nothing is.
- **The menu follows the website.** Under **AI Bias**: Bias Registry, Incident Map, Evaluations, Accountability & Remedy.
  Under **Intelligence Hub**: Law & Standards, Algorithm Register, Enforcement & Litigation, Procurement & Vendors,
  Impact Assessments, Standards Implementation, Governance Implementation. Each database opens on its own list; a record
  opens its own page with its sources, checklist, history and the buttons to send it to review, publish, reject or
  unpublish (always with a reason).
- **Review** holds every decision list that runs across databases: the review list (all queues), corrections and
  organisation responses, possible duplicates, duplicate names, proposed links between records, changed sources and
  suggested sources. Nothing in it is decided automatically.
- **Sources & data** shows what the databases are built from: one overview page per database, all sources and their
  health, entities, evidence, data quality, coverage, dataset descriptions with versioned snapshots, search synonyms.
- **News & Monthly**: the newsroom (story ideas, dataset updates, articles) and aipolicy Monthly (editions, subscribers).
  Nothing is sent to subscribers until an administrator approves one exact version.
- **Research & Advisory**: Research Lab studies (with their ethics approval, which you record as Super Administrator),
  research outputs, the research data export, Advisory engagements and the independence register, enquiries.
- **Readers & API**: Audience (visits, counted without cookies), Reader accounts (counts only — nobody on the team can
  see who a reader is), Public API (keys, limits, usage).
- **Settings**: Team & roles, Configuration (settings and write-only secrets), AI & automation (AI is paused; AI tasks,
  research assistant — in build —, jobs, database updates), Monthly update (one button; publishes nothing), System
  health, Activity log.
- **Every page** starts with the section bar (what the section is for, its tabs), then the page title and its buttons.
  Anything that removes something public or cannot be undone asks first. A page that cannot load says so and offers
  *Try again*. Old bookmarks still work: every earlier address opens the same screen, now under its new menu item.
- **Demo build** (`npm run build:demo`): sample data only, a red "Demo — sample data only" bar on every page, signed in as
  Valon Hasanaj (Super Administrator); nothing is saved.

### 11.2 Menu tree

(25 Nov 2026: the database items now open a workspace with the same tabs for every database, and the screens listed
below sit in their "More in this database" row; Procurement was removed on 26 Nov 2026; Research Lab gained Drafts. See §12.)

| Group | Menu item | Tabs (address) |
|---|---|---|
| — | Home | Needs you now (`#/`) |
| — | Search | `#/search` |
| — | Review | Review list `#/review` · Corrections and responses `#/corrections` · Possible duplicates `#/duplicates` · Duplicate names (entities) `#/entity-review` · Links between records `#/relationships` · Changed sources `#/changes` · Suggested sources `#/source-suggestions` |
| — | Sources & data | Database overviews `#/workspaces` · All sources `#/sources` · Source health `#/source-health` · Entities `#/entities` · Evidence `#/evidence` · Data quality `#/data-quality` · Coverage `#/coverage` · Datasets and snapshots `#/datasets` · Search synonyms `#/search-synonyms` · All observatories `#/observatory` |
| AI Bias | Bias Registry | Cases `#/reports` · Overview `#/reports-overview` · Messages from reporters `#/inbox` · Public summary `#/registry-public` |
| AI Bias | Incident Map | `#/incident-map` (its own tabs: overview, review queue and cases, candidates, feeds and settings) |
| AI Bias | Evaluations · Accountability & Remedy | `#/observatory/evaluations` · `#/observatory/accountability` (records, sources) |
| Intelligence Hub | Law & Standards | Overview · Proposals to verify · Primary-source review · Legal status · Source checks · Records · Documents · Countries · Institutions & more · Hub sources · Crawler · Monthly run · Data & verification archive · OECD index · AI briefings · AI & costs · Analytics · Audit trail (`#/hub/<part>`) |
| Intelligence Hub | Algorithm Register | Overview and refresh `#/hub/register` · Codes to check `#/hub/register-codes` (new address; also still on the Register page) · Canonical systems `#/register-systems` |
| Intelligence Hub | Enforcement & Litigation · Procurement & Vendors · Impact Assessments · Standards Implementation | `#/observatory/<slug>` (records, sources) |
| Intelligence Hub | Governance Implementation | `#/governance` (also shown to Researchers, who approve indicators) |
| News & Monthly | AIPolicy News | Dashboard · Control centre · Story ideas · Dataset updates · Articles · Calendar · Images · News sources · Prompts · AI costs · Settings (`#/aipolicy-news/<part>`) |
| News & Monthly | aipolicy Monthly | Editions · Subscribers · Settings and prompts · Deliverability (`#/newsletter/<part>`) |
| Research & Advisory | Research Lab | Studies `#/experiments` · Research outputs `#/research-outputs` · Research data export `#/research` |
| Research & Advisory | Advisory · Enquiries | Engagements `#/engagements` · Independence register `#/firewall` · `#/enquiries` |
| Readers & API | Audience · Reader accounts · Public API | `#/audience` · `#/readers` (new) · `#/api-access` |
| Settings | Team & roles · Configuration · AI & automation · Monthly update · System health · Activity log | `#/team` · `#/config` · AI & schedule `#/automation`, AI tasks `#/ai-tasks`, Research assistant `#/research-assistant`, Jobs `#/jobs`, Database updates `#/databases` · `#/monthly-update` · `#/system-health` · `#/activity` |

A menu item is shown when the person may open at least one of its tabs (`permissions.ts` area map, plus
`observatories:approve_indicators` for Governance); its link goes to the first such tab. The section of a page is the
longest matching address prefix. Older addresses `#/newsroom`, `#/desk` and `#/briefings` still redirect.

### 11.3 Feature inventory (checked 24 Nov 2026)

| Feature | Where | Status |
|---|---|---|
| 11 datasets: Law & Standards, Algorithm Register, Incident Map, Bias Registry, Enforcement, Procurement, Impact Assessments, Evaluations, Standards Implementation, Accountability, Governance | one menu item each (before: Hub, Observatories, Bias Reports) | was reachable; **moved** to their own menu items |
| Review lists (all queues), decisions, assignment, deferral | Review | was reachable |
| Sources, source health, suggested sources | Sources & data, Review | was reachable |
| Duplicates, duplicate entities, relationships, change detection | Review | was reachable (under Sources & datasets); **moved** to Review |
| Coverage, data quality, evidence, entities, workspaces, search synonyms | Sources & data | was reachable |
| Register "Codes to check" | Algorithm Register | was reachable only as a card at the foot of the Register page; **fixed**: own tab `#/hub/register-codes` |
| Law legal-status review | Law & Standards → Legal status | was reachable |
| Corrections and responses | Review → Corrections and responses (and in Home through the review queue `correction_request`) | was reachable; its status filter was a `javascript:` link (blocked by the panel's CSP), **fixed** as buttons |
| News, dataset updates | AIPolicy News | was reachable; dataset-updates filter **fixed** like corrections; "Editorial intelligence" renamed "Story ideas" |
| Monthly editions, subscribers (formerly Weekly) | aipolicy Monthly | was reachable |
| Research Lab studies, ethics approval by the owner, research outputs, research exports | Research Lab (ethics in each study's lifecycle panel) | was reachable; "Take results offline", "Remove from the library" and "Switch preview link off" **now ask first** |
| Advisory, independence register, enquiries | Research & Advisory | was reachable |
| Bias Registry cases, messages | Bias Registry | was reachable |
| **Reader accounts** | Readers & API → Reader accounts | **missing — added**: `GET /admin/api/readers` (counts only) and `#/readers` |
| API keys and usage | Readers & API → Public API | was reachable (under Settings) |
| Audience | Readers & API → Audience | was reachable; its "No paid plans or user accounts exist yet" was wrong since reader accounts exist, **fixed** |
| Team & roles, configuration & secrets | Settings | was reachable; clearing a secret **now asks first** |
| AI tasks (paused), research assistant settings, jobs, database updates | Settings → AI & automation | was reachable |
| Monthly update, system health, activity log | Settings | was reachable |
| Snapshots / downloads | Sources & data → Datasets and snapshots; download counts on Reader accounts and Database updates | was reachable; tab renamed |
| Law & Standards record links, milestones, implementation steps, targets | Law & Standards → Records → a record | removing one **now asks first** |
| Pages that fail to load | every page using "Could not load …" | **now** explain and offer *Try again* |

Route check: every `#/…` address written anywhere in the panel or the API opens a routed screen (no dead links).

### 11.4 Reader accounts (`GET /admin/api/readers`)

Area `audience` (Super Administrators, Administrators, Editors); new `ROUTE_CAPABILITIES` row `/readers`; read-only.
Counts from `reader_users` (open, closed, with e-mail, with phone, both, new and signed in within 30 days, first
account), `reader_sessions` (valid sessions now), sign-ups per week (12), `reader_alert_log` (30 days), `reader_follows`
(top 10 countries and topics), `reader_saved` (by kind), `reader_downloads` (30 days by database and format, distinct
readers), `ra_sessions` (saved research assistant sessions). Never an address, number, hash or account id; no action on
an account (readers manage and delete their own). Test: `test/readers-admin.test.ts` (both engines).

### 11.5 Click-through (`api/scripts/admin-click-through.mts`)

Builds are made to a scratch folder first (`npx vite build --outDir <scratch>/admin`, and with `VITE_DEMO=1` to
`<scratch>/demo`); then `npx tsx scripts/admin-click-through.mts --admin <scratch>/admin --demo <scratch>/demo`. It starts
its own in-process test server (PGlite in memory, migrated, AI paused, one account and session per role, a few test rows)
on an ephemeral 127.0.0.1 port, and drives Chrome through every screen (96 addresses) for each of the seven roles —
permitted screens without page error, error boundary, "not found", refusal or 5xx; forbidden screens refused; every menu
and tab link permitted; no horizontal overflow at 1440 px (Super Administrator also 1024 and 390 px); old addresses
redirect — and then the demo build as Valon Hasanaj. Results of 24 Nov 2026: see 11.6.

### 11.6 Results (24 Nov 2026)

- Click-through, full run (seven roles at 1440 px, Super Administrator also at 1024 and 390 px, demo build): every
  screen permitted by `permissions.ts` opened without page error, error boundary, "not found" or 5xx; every forbidden
  screen was refused; every menu and tab link pointed to a permitted screen; old addresses redirected. Screens permitted /
  refused: Super Administrator 96/0, Administrator 96/0, Research Analyst 46/50, Editor 72/24, Researcher 9/87, Advisor
  7/89, Read-only reviewer 72/24. No 403 answers inside permitted screens. Demo: 96 screens as Valon Hasanaj, demo bar
  present. The first run found and this change fixed: two `javascript:` filter links (CSP), 16 horizontal overflows
  (long page-header buttons on the observatory screens at 1024 px; filter labels, a wide select, a small table and card
  headers at 390 px), six detail pages whose "back" link was broken (`back="#/…"` instead of `{href, label}`).
- After the rename to aipolicy Monthly: a second click-through of the Super Administrator (1440 and 390 px), the
  Researcher, the Read-only reviewer and the demo build passed (one reviewer attempt was lost to an out-of-memory kill
  of the browser by the machine, logged in `dmesg`; the script now reports such a crash as a failure and goes on).
- Tests (the machine was short on memory, so files ran one at a time with `--maxWorkers=2`): `readers-admin`,
  `admin-routes` (route inventory, seven-role sweep), `roles-config`, `audience` on PGlite and PostgreSQL 16;
  `control-centre`, `admin-workspaces` on PGlite — all passed. A full PGlite run was attempted first: 37 test files were
  killed by the operating system (SIGKILL, out of memory, while other engineers' suites ran) and 4 files timed out in
  their set-up hook; no assertion of the changed code failed; `seo-eligibility.test.ts` (another engineer's new file)
  failed once. Full suites are left to integration.
- `tsc --noEmit --noUnusedLocals` and `check:boundaries` clean; the click-through script type-checks on its own;
  `npm run roles:sync-demo` run (the demo matrix is unchanged: the new route uses an existing capability); admin builds
  (normal and demo) to scratch, ASCII-only, removed afterwards.

### 11.7 Not done (deferred)

- Reader accounts are counts only by design: no per-reader list, look-up or action (a reader's own account page handles
  deletion). A support look-up by exact e-mail address would need an owner decision on privacy.
- The Incident Map and observatory screens keep their own inner tabs (overview / cases / candidates / feeds; records /
  sources); they are not repeated in the section bar.
- Section-bar texts and page titles were aligned in plain English for the admin only; no public site copy was changed.

## 12. A workspace per database, feature workspaces and research drafts (25 Nov 2026)

Owner, 25 Nov 2026: "make sure that you organize admin panel well, that I have space to manage separately each feature,
each database separately, etc. Admin panel should give me a lot of freedom how to work with the platform. Also, the
Research in the admin panel should give me the option to produce or upload a paper or report draft in the future."
Code: `admin/src/databases.js` (which databases, which tabs), `admin/src/sections.jsx` (menu, tabs, the "More in this
database" row), `admin/src/pages/core/DatabaseWorkspace.jsx`, `admin/src/pages/lab/ResearchDrafts.jsx`,
`api/src/admin/database-workspace.ts`, `api/src/admin/research-drafts.ts`. Migrations `261_research_drafts.sql`,
`262_dataset_text_changes.sql` (263 and 264 not used).

### 12.1 Owner's guide: how to work in a database workspace

- **Open the database from the menu.** Under *AI Bias*: Bias Registry, Incident Map, Evaluations, Accountability &
  Remedy. Under *Intelligence Hub*: Law & Standards, Algorithm Register, Enforcement & Litigation, Impact Assessments,
  Standards Implementation, Governance Implementation. Each opens on its **Overview**. (The Procurement & Vendor
  Database was removed on 26 Nov 2026 with all its screens.)
- **The tabs are the same in every database** (only the ones that apply are shown):
  - **Overview** — what is published, what is held, candidates and records in review, open review tasks, open
    corrections, when the database last changed, and its monthly update (running now, the last one with your decision,
    when the next is due). Below: the health of the database (collection, data quality, duplicates, coverage, recent
    activity). Buttons: *Open the records*, *Add a record* (where records are entered by hand).
  - **Records** — the database's own list (unchanged): search, filter by any state, open a record, edit it, send it to
    review, publish, unpublish or reject (always with a reason), and *New record*. For the Bias Registry this is the
    case queue; for the Register, the entries and the refresh; for Governance, indicators and values.
  - **Held for review** — the records the independent source check held back, only this database's. Approve and
    publish, edit then publish, keep held, or reject; each goes through the database's normal checklist and is recorded
    as your own review (observatories and Governance only: the other databases have no held records).
  - **Monthly updates** — every recent monthly update as it concerns this database: what was read, what is new, what
    waits. For the databases that need your approval, **Approve this database** (publishes the items that pass the
    checklist, as your approval) or **Decline** (publishes nothing). It is the same approval as in Settings → Monthly
    update, recorded the same way.
  - **Sources** — this database's sources and their health (failing, waiting for a key, never succeeded, healthy).
  - **Fields & visibility** — each public field, how many published records fill it, and whether the completeness rule
    shows or hides it. The threshold is in Settings → Configuration.
  - **Corrections** — correction requests and organisation responses about this database's records.
  - **Downloads** — the public downloads, downloads by readers in the last 30 days (counts only), and snapshots (take one
    here).
  - **Texts & settings** — the database's public texts kept in the database: description, coverage note, how it is
    updated, limitations, how to cite (what `GET /v1/datasets` and the website's dataset descriptions read). Edit, press
    **Preview the change** (before/after and the public answer), write the **changelog note** (required), then **Save
    and publish the texts**. Every change is kept with your note; mark it "written" once the dated entry is in the
    website's Changelog (CLAUDE.md rule 7). Only you (Super Administrator) can save; others read.
- **"More in this database"** (the second row of the bar) keeps each database's specialised screens: Law & Standards'
  proposals, primary-source review, legal status, crawler, archive and the rest; the Register's codes to check and
  canonical systems; the Incident Map's candidates and feeds; the Bias Registry's statistics, messages, public summary
  and research export.
- **Old addresses still work.** `#/workspaces/<database>` now opens `#/db/<database>`; every earlier screen address is
  unchanged. *Sources & data → Database overviews* still lists all databases side by side.
- **Nothing here goes round the rules.** Publishing still happens only through each database's publication functions
  (checklist, monthly gate, history, activity log); the workspace links or embeds the existing screens.

### 12.2 Owner's guide: how to write or upload a research draft

- **Research Lab → Drafts (papers and reports)** → **New draft**: type (paper, working paper, report, brief, dataset
  note), title, authors.
- **Write** in the draft: institution, topics, countries, review status, DOI and publisher if any, a link to where the
  final text is published (optional), abstract, key findings, and the text in Markdown — a line starting with `## `
  starts a section (*Add a section* inserts one), `### ` a sub-heading, `- ` a list, `**bold**`, `*italic*`,
  `[link](https://…)`. **Save a new version** keeps every earlier version (with an optional note); *Read* or *Restore*
  any version. If a colleague saved in between, you are asked to reload first, so nothing is overwritten.
- **Upload** a draft file (PDF or Word .docx, up to 10 MB) or attachments. The type is checked from the file itself (not
  its name); files with macros, scripts, launch actions or embedded objects are refused. Files are stored privately in
  the database (like the ethics documents of a study), only ever downloaded (never opened in the panel), and each
  download is in the activity log.
- **Preview as in the library** shows the entry with the website's own labels (type, review status), the abstract, key
  findings and the sections. Tick **Specimen** for sample or illustrative content: every section is then labelled
  "Specimen — section N", and a specimen is never published.
- **Publish** (you only): *Approve for the Research library* lists the checks (title, authors, an abstract, not a
  specimen, the review status supported, the confidentiality scan); tick "I have read version N and approve it", and
  for a peer-reviewed text also "This is the peer-reviewed version" (only possible with its DOI and journal). The draft
  becomes a research output through the library's existing publication path (classification Public, status Published,
  the scan, the address); your approval is recorded with name, date and version. The library shows the entry (title,
  authors, type, review status, abstract, key findings, link); the text you wrote stays in the admin. *Take off the
  library…* (with a reason) removes the entry; approving again updates the same entry at the same address.
- **Who:** the Research Lab's people (Super Administrators, Administrators, Research Analysts, Researchers) write and
  upload; Advisors never see drafts (the firewall); only the Super Administrator approves publication. No AI: AI is off
  and there is no AI step (the "Draft with AI" hook was not added: the AI task framework would need a new registered
  task and its tests, which is not trivial).

### 12.3 Feature workspaces (checked 25 Nov 2026)

| Feature | Its own menu item(s) | Was anything important only elsewhere? |
|---|---|---|
| AI Policy News | AI Policy News (11 tabs) | no |
| aipolicy Monthly | aipolicy Monthly (editions, subscribers, settings, deliverability) | no |
| Research Lab | Research Lab: studies, research outputs, **drafts (new)**, research data export | drafts did not exist |
| Advisory | Advisory (engagements, independence register), Enquiries | no |
| Readers & API | Audience, Reader accounts, Public API | no |
| Settings | Team & roles, Configuration, AI & automation, Monthly update, System health, Activity log | no |
| Each database | its workspace (12.1) | held records (only in Review), the monthly approval (only in Settings → Monthly update), dataset texts (not editable anywhere), snapshots and field visibility (only in Sources & data): **now also in each database's workspace**; the cross-database screens stay |

Home pinning: no pin or feature mechanism for home-page items exists, so none was added (no new public-site feature).

### 12.4 Technical notes

- Routes (all under the existing `/workspaces` row of `ROUTE_CAPABILITIES`, `datasets:view` / `datasets:edit`; inside,
  the database's own area, else 404): `GET /workspaces/:id/summary`, `GET /workspaces/:id/monthly`,
  `GET /workspaces/:id/texts`, `POST /workspaces/:id/texts/preview`, `PUT /workspaces/:id/texts` (Super Administrator),
  `POST /workspaces/:id/texts/changes/:cid/changelog` (Super Administrator), `GET /workspaces/:id/downloads`;
  `GET /datasets/fields?dataset=` (new filter). The Bias Registry has a summary (counts by status only, area `reports`).
- Research drafts (under the existing `/research-outputs` row, `experiments:view` / `experiments:edit`):
  `GET|POST /research-outputs/drafts`, `GET|PUT /research-outputs/drafts/:id`, `GET /:id/versions/:v`,
  `POST /:id/versions/:v/restore`, `GET /:id/preview`, `POST /:id/files` (raw body; the 10 MB limit of the ethics
  documents, `app.ts`), `GET|DELETE /:id/files/:fid`, `POST /:id/publish` and `POST /:id/withdraw` (Super Administrator).
  Draft texts up to 1 MB per save. `research-outputs.ts` now exports `publishOutput` / `unpublishOutput`, the one
  library path both screens use.
- Tables: `research_drafts`, `research_draft_versions` (append-only by use), `research_draft_files` (bytea, removal
  recorded, never deleted by the panel), `ds_text_changes`. A peer-reviewed draft needs a DOI and a publisher (CHECK).
- The Procurement & Vendor Database (retired by migration 256) was removed for good on 26 Nov 2026 (owner decision of 25 Nov 2026, `docs/architecture/DECISIONS.md`: code, tests and sources deleted; migration 273 drops its table); the
  panel has no screen for it any more.
- Demo build: every workspace tab with sample figures and sample texts, and one sample draft titled "SAMPLE DRAFT (demo)",
  marked Specimen, with a sample file; nothing is saved or published.
- Tests: `api/test/database-workspace.test.ts` (summary counts and roles incl. the sealed Bias Registry, the monthly tab
  and the owner's approval, texts preview / owner-only edit / changelog note / history / `GET /v1/datasets`, downloads,
  fields filter) and `api/test/research-drafts.test.ts` (sections and file checks, create / versions / conflict / restore
  / preview with Specimen labels, roles incl. the Advisor firewall, upload type / size / active content / private
  download / removal, publication only by the owner of the exact version with every check, peer-review confirmation,
  withdraw and re-approve to the same entry). The click-through script visits every new screen for every role.
- Results (25 Nov 2026): `tsc --noEmit --noUnusedLocals` and `check:boundaries` clean; `roles:sync-demo` run (no new
  capability: the new routes use existing rows); full suites PGlite 93 files, 858 passed / 1 skipped, PostgreSQL 16 93
  files, 858 passed / 1 skipped; admin builds normal and demo (ASCII-only); click-through 179 screens, every role at 1440
  and 390 px plus the demo build: all checks passed (Super Administrator and Administrator 179 permitted; Research Analyst
  115 / 64 refused; Editor 142 / 37; Researcher 12 / 167; Advisor 7 / 172; Read-only reviewer 149 / 30).

## 13. Working in the admin panel — a tour (25 Nov 2026)

Owner, 25 Nov 2026: "this has to be fully reshuffled. I mean, I really need the panel of Bias reports to show me separate
sections for each dataset, approvals, updates, rejections, etc. Same for intelligence hub. I need to fully fully update these
datasets whenever I want. make sure that this is super intuitive and user friendly UX because I will be working in the admin
a lot. make sure that aipolicy weekly is done aipolicy monthly newsletter. make sure it is 100% automated with monthly updates
that occur within the databases and news section in this platform. in the admin panel, make sure I see where the Research
Assistant is and if he is feeding itself with platform databases, too. make sure that the admin panel is addressing in
backscene all what the platform offers." Later the same day: "make sure that admin has a specific section which will help
me manage the app version."

### 13.1 The menu, by arm

The left menu follows the platform's arms. Each item opens a section with the same header: **breadcrumbs** (Home › arm ›
section › part), a one-line "what is this", and the section's **tabs**. A **search box** at the top of every page searches
the whole admin (every database you may open, cases, sources, people and organisations, documents, news).

| Group | Items |
|---|---|
| (top) | **Today** (Home) · **Everything to review** (all databases' review list, corrections, duplicates, links, changed documents, suggested sources) · **Platform map** |
| AI BIAS | Bias Registry reports · AI Incident Map · Evaluations · Accountability |
| INTELLIGENCE HUB | Law & Standards · Enforcement · Algorithm Register · Impact Assessments · Standards Implementation · Governance Implementation |
| NEWS & NEWSLETTER | AI Policy News · aipolicy Monthly |
| RESEARCH | Research Lab studies · Drafts & library (drafts, the Research library, research data export) · Research Assistant |
| ADVISORY | Engagements (and the independence register) · Enquiries |
| READERS & API | Audience · Reader accounts · Public API |
| aipolicy APP | App versions |
| SETTINGS | Team · Configuration · AI & automation · Monthly update schedule · Sources & data quality · System health · Activity log |

You see only what your role may open (`permissions.ts`); a count on a menu item says how much waits there.

### 13.2 Today (Home)

Three cards, then the details:
- **What needs you** — per database and feature, how many items wait, each a link straight to the queue (a database's
  Approvals tab, the Bias Registry's incoming reports and messages, articles waiting for an editor, editions to look at,
  studies to approve, the databases of a finished update still waiting for your decision). Red numbers are urgent.
- **Scheduled next** — the next monthly update of all databases (due a month after the last one) and **aipolicy Monthly's
  next edition** (being drafted, or drafted and waiting for you; it is sent only when you publish it). When a draft is ready,
  "What needs you" shows **"aipolicy Monthly draft ready — read, edit and publish"**, linking to the edition.
- **What changed (7 days)** — what each database published, news articles published, editions sent, reports received, and
  the latest entries of the activity log.
Below: **Everything waiting, most urgent first** (the prioritised list of every queue, security alerts and failed jobs) and
each arm at a glance.

### 13.3 One database: the same tabs, always in the same order

Every records database (Incident Map, Evaluations, Accountability, Law & Standards, Enforcement, Algorithm Register, Impact
Assessments, Standards Implementation, Governance Implementation) has these tabs:

1. **Overview** — published, waiting, held, in review, open corrections, when it last changed, its updates; its health.
2. **Approvals** — ONE list of everything waiting for a person in this database:
   - *From an update* — new records an update brought in. Only you (the owner) approve them; editors see them.
   - *Held by the source check* — records the independent source check held back (the "Held" view opens the held-record
     screen: approve and publish, edit then publish, keep held, reject).
   - *Waiting for review* — records added or sent to review by a person or a rule.
   - *Correction request* — from the public or an organisation (opens the correction).
   Filter by kind or by words. For each item: **Approve** (published through the database's own checklist, as your
   approval; an item the checklist refuses stays with the reason), **Edit, then approve** (opens the record), **Reject**
   (a reason is required). Tick several and use **Approve selected** / **Reject selected**: a confirmation lists them first.
   Law & Standards proposals are still decided one by one against the official text in "Proposals to verify" (approve here
   only *releases* an update's proposal); Incident Map candidates and the Register's refresh open their own screens.
3. **Updates** — **Run an update now**: updates THIS database on demand (its sources only, then the shared checks). It
   publishes nothing: what it finds waits in Approvals. While it runs you see a progress bar (steps done, what is running);
   the page refreshes itself. Below, the **history** of every update that concerned this database (all-database monthly
   updates and its own), with what each read, found, published and its errors, and **Approve all of this update** /
   **Decide one by one** / **Decline**. One update runs at a time.
4. **Rejected & withdrawn** — everything rejected, taken off the public site, held then rejected, or declined (corrections),
   with the reason and date. **Reopen** (with a reason) sends an observatory record back to review; nothing is published.
5. **Records** — the database's own screen (search, filter, open, edit, add, publish, withdraw).
6. **Sources** · 7. **Fields & visibility** · 8. **Texts & settings** · 9. **Downloads** — as described in §12.1.

Old addresses keep working: `#/db/<id>/held` → Approvals (held), `#/db/<id>/monthly` → Updates, `#/db/<id>/corrections` →
Approvals (corrections); every earlier screen address is unchanged.

### 13.4 The Bias Registry (reports from people)

Overview · **Incoming reports** (the case queue with its views) · **In review** (screening, triage, review, verification) ·
**Approved for public statistics** · **Rejected / closed** (held, combined, declined) · **Messages with reporters** · **Public
summary preview**; more tools: case statistics, research data export, downloads, texts & settings. These are the existing
registry screens; a case still opens at `#/reports/<id>`. Reports are never published one by one: only aggregate figures.

### 13.5 aipolicy Monthly: drafted automatically, published by you

Owner, 25 Nov 2026 (replacing the automatic sending planned earlier that day): "newsletter can be produced automatically after
the dataset updates, but I need to be able to read and edit and then publish it from admin". After a monthly update of all
databases has finished **and you have decided every database of it** (approve or decline, whole or item by item), the
edition is drafted by itself from what was published — each database's new and updated records and the month's AI Policy
News articles — with fixed sentences (AI is off), and checked (citations, the public check of every item). Today and the top
of the newsletter page then say **"aipolicy Monthly draft ready — read, edit and publish"**. The edition's page leads you
through three steps: **1 · Read** (the e-mail, web and text previews), **2 · Edit** (every save is a new version, checked
again), **3 · Publish** ("Publish: send version N to subscribers" asks you to confirm, naming the version and how many
confirmed subscribers receive it; you can also approve only and schedule a time). **Nothing is ever sent by itself.** Only
published content can be in it: the check runs again right before sending and stops the send if anything was unpublished
meanwhile. Without an e-mail service on the server sending is refused. Every edition keeps the original footer ("read and
approved by an editor before it is sent"). No "Weekly" remains in the admin; editions of the
earlier format are shown as "Earlier format (before Nov 2026)".

### 13.6 Research Assistant

Research → **Research Assistant**: what it is and where it is on the website (`/research-assistant/`, in build), its status
(guided mode on; AI answers off and why), **Data it uses** — every platform database it reads with the number of published
records it can see now (counted live), the filters it can apply, the search index behind its word search and when it was last
refreshed — and its usage (counts only). It reads published records only: records in review, held, rejected or withdrawn,
Bias Registry reports, drafts and reader data are never seen.

Since 25 Nov 2026 (owner: "integrate it as a major feature in the Research arm. But only if you make it fully fullyyy smart")
the page also shows: **What it understands** — the kinds of question (list, count, which jurisdictions, compare, over time,
breakdown by a field, one record, overview, definition) and the number of written rules behind them, counted from the rules
themselves; **What was asked** per kind of question (asked, answered); **What it could not answer** — counts per kind of
question and fixed reason (no record matches, words in no record, a field that is not published, nothing matched …); the
words of a question are never kept, so there is no list of the questions themselves; and **AI answers: built, switched off**
— what the model would be given (the guided answer only), the look-ups it may ask for, the grounding check and the cost
control. Nothing on this page switches AI on. See `docs/RESEARCH-ASSISTANT.md`.

### 13.7 aipolicy App

aipolicy APP → **App versions**: **Upload a new version** (version number, platforms, release notes, the file — or the https
address where it is hosted), **Preview** (as the download page shows it), **Make current** (with a confirmation; the previous
version is retired), **Retire**, and the download count of each version (a number only). The page shows the QR code the
website's download page uses: it opens `https://aipolicy.ai/get-app/`, so it never changes between versions. Files: ZIP,
Windows installer (.exe, .msi), macOS disk image (.dmg), Linux AppImage or .tar.gz, up to `APP_RELEASE_MAX_MB` (200 MB); the
type is read from the file itself; nothing uploaded is opened or run on the server. Owner and administrators only.

### 13.8 Settings → Monthly update schedule

The update of all databases at once (Settings → Monthly update schedule), unchanged (`docs/MONTHLY-UPDATE.md`); each
database's Updates tab starts an update of that database only (§13.3).

### 13.9 Backstage for everything: which admin page manages which public feature

The same table is live in the admin (**Platform map**, with a figure per feature; `GET /admin/api/dashboard/platform`).

| Public feature (website, app, API) | Where it is public | Managed or monitored in the admin |
|---|---|---|
| Bias Registry: report form, status page, published aggregates | /registry/, /report-bias/, /report-bias/status/, POST /v1/reports, /v2/reports, /v1/registry | AI Bias → Bias Registry reports (managed) |
| AI Incident Map | /registry/incident-map/, /v1/incidents | AI Bias → AI Incident Map |
| Evaluations · Accountability & Remedy | /evaluations/, /accountability/, /v1/… | AI Bias → Evaluations, Accountability |
| Law & Standards: records, countries, institutions, calendar, compare, atlas, developments, sectors, search, ask (in build) | /intelligence-hub/…, /v1/intel | Intelligence Hub → Law & Standards (and its tools) |
| Enforcement · Algorithm Register · Impact Assessments · Standards Implementation · Governance Implementation | their pages, /v1/… | Intelligence Hub → each database |
| Coverage, profiles, comparisons (intelligence layer) | /intelligence-hub/coverage/, /v1/coverage, /v1/intelligence | Settings → Sources & data quality → Coverage (monitored) |
| AI Policy News: articles, sections, regions, search, saved articles, briefing | /news/…, /newsroom/, /v1/news | News & Newsletter → AI Policy News |
| aipolicy Monthly: sign-up, confirmation, preferences, unsubscribe, archive | /newsletter/…, /v1/subscriptions, /v1/newsletter | News & Newsletter → aipolicy Monthly (editions: read, edit, publish; subscribers, settings, e-mail delivery) |
| Research Lab studies (experiments, protocol, results, preview) | /experiments/, /app/experiments/, /v1/experiments, /v1/collect | Research → Research Lab studies |
| Research library | /research/, /research/library/, /research/output/, /v1/research | Research → Drafts & library |
| Ask aipolicy research assistant (in build) | /research-assistant/, /v1/research-assistant | Research → Research Assistant (monitored; page switch) |
| Advisory, services, contact | /advisory/, /services/, /contact/, /v1/contact | Advisory → Engagements, Enquiries |
| Corrections: requests, organisation responses, public history | /corrections/, /v1/corrections | Everything to review → Corrections; each database's Approvals |
| Data requests (GDPR / FADP) and report deletion | /data-request/ (by e-mail), /registry/delete/, DELETE /v1/reports | Outside the admin (e-mail to info@aipolicy.ai); deletions appear in Settings → Activity log and the case history |
| Reader accounts: sign-in, follows, saved items, alerts, downloads | /account/, /auth/, /v1/account | Readers & API → Reader accounts (monitored, counts only) |
| Downloads (CSV, Excel, JSON, R), snapshots, data dictionaries | every database page, /v1/datasets, /v1/…/dictionary.json | each database → Downloads; Settings → Sources & data quality → Datasets and snapshots |
| Public API v1 and v2: description, keys, limits, usage | /api-docs/, /v1/openapi.json, /v1/…, /v2/reports | Readers & API → Public API |
| Audience (visits, most read; no cookies) | every page | Readers & API → Audience (monitored) |
| The aipolicy app (download page, versions, downloads) | /get-app/, /app/…, /v1/app/latest, /v1/app/download | aipolicy APP → App versions (**new**) |
| Search engines (indexing feed), public search | /v1/seo, /search/, /v1/search | Settings → System health; Sources & data quality → Search synonyms (monitored) |
| Dataset descriptions (texts read by /v1/datasets) | every database page, /v1/datasets | each database → Texts & settings |
| Website pages (home, about, press, imprint, privacy, methodology, alignment, changelog, in the news, get-app texts) | / … | Outside the admin: content files, changed only with the owner's approval (CLAUDE.md working rule) |

Added for this: the Platform map (read-only monitor of every feature with a live figure) and App versions (the one feature
that had no home). Everything else already had a screen; it is now found by arm.

### 13.10 Technical notes

- API (all in the route table, `permissions.ts`): `GET /workspaces/:id/approvals`, `POST /workspaces/:id/approvals/decide`,
  `GET /workspaces/:id/rejected`, `POST /workspaces/:id/rejected/reopen` (`admin/database-approvals.ts`, under the
  `/workspaces` row: datasets:view / datasets:edit, then the database's own area inside); `POST /workspaces/:id/update-run`
  (its own row: automation:edit) → `startRun({ datasets: [id] })`; `GET /dashboard/today`, `GET /dashboard/platform`
  (`admin/today.ts`, dashboard); `GET /automation/research-assistant/sources`; `GET|POST /app-releases`, `PUT /app-releases/:id`,
  `POST|GET /app-releases/:id/file`, `POST /app-releases/:id/publish|retire` (`admin/app-releases.ts`, config); newsletter:
  `GET /newsletter/overview` (`draftReady`, `waitingForApprovals`), `GET /newsletter/editions/:id` (`recipients`); registry queue views
  `review`, `approved`, `declined`. Public: `GET /v1/app/latest`, `GET /v1/app/download` (`routes/app.ts`).
- Migrations: `264_owner_item_approvals.sql` (`mu_item_approvals`: the owner's decision on single items of an update; the
  monthly gate accepts the database approval or the item's), `265_newsletter_draft_not_sent.sql` (replaces the never deployed `265_newsletter_auto_send.sql`: drops `newsletter_auto_sends` where it ran),
  `266_app_releases.sql` (`app_releases`, at most one current). 267–269 not used.
- The monthly gate (`modules/publishing/monthly-gate.ts`) now receives the item id (observatory `publishRecord` and
  `publishByOwnerDecision`, Governance `decideObservation` and `confirmObservationByOwnerDecision`, Law & Standards
  `applyProposal`) and ignores runs started for other databases (`mu_runs.options.datasets`).
- Admin: `admin/src/sections.jsx` (menu, breadcrumbs), `databases.js` (tab order, Bias Registry sections, old tab
  redirects), `pages/core/DbOwner.jsx` (Approvals, Run now, Rejected), `DatabaseWorkspace.jsx`, `pages/Dashboard.jsx`
  (Today), `pages/core/Platform.jsx`, `pages/core/AppReleases.jsx`, `pages/core/ResearchAssistant.jsx`,
  `pages/weekly/Overview.jsx` (`DraftReady`), `pages/weekly/Workspace.jsx` (`Flow`: Read → Edit → Publish), `pages/Reports.jsx` (`base`, `stage`), `ui.jsx` (`Confirm`, `Countdown`,
  `Chips`, `Pill`), `styles.css`. Demo: `demo-owner.js`, `demo-weekly.js`, `demo-registry.js`.
- Tests: `api/test/owner-workflow.test.ts` (per-database run offline with a fixture fetcher, scoped report, approvals and
  gate; the Approvals list and its decisions with roles; Rejected & reopen; Today, platform map; Research Assistant data;
  app versions and the public endpoints), `api/test/newsletter-draft-publish.test.ts` (draft only after the approvals, published items
  only, Today's "draft ready"; nothing sent by itself even a year later and no automatic-send setting; read → edit → approve
  → send to confirmed subscribers with the original footer; a record unpublished after approval stops the send). The click-through visits every new screen
  for every role at 1440 and 390 px and the demo build.
- Results (25 Nov 2026): `tsc --noEmit --noUnusedLocals` and `check:boundaries` clean; `roles:sync-demo` run (no new
  capability: the new routes use existing ones); full suites PGlite 96 files, 877 passed / 1 skipped, PostgreSQL 16 96 files,
  877 passed / 1 skipped; admin builds normal (scratch) and demo (`admin/demo-dist`), ASCII-only, no "Weekly" in either
  bundle; click-through 190 screens, every role at 1440 and 390 px plus the demo build, all checks passed (Super Administrator
  and Administrator 190 permitted; Research Analyst 123 / 67 refused; Editor 145 / 45; Researcher 13 / 177; Advisor 8 / 182;
  Read-only reviewer 153 / 37). Site: `astro build` to scratch; /get-app/ checked with and without a current version.
