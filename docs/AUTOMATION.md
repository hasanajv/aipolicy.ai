# Automation: operating modes, schedules and the monthly cycle (aipolicy 2.0 Phase 4, WP4.1 + WP4.2)

Status: **in build** (30 Nov 2026). AI stays OFF: nothing here switches AI on, adds a key or contacts a provider.
Brief: *AIPOLICY 2.0 — Master Implementation Prompt*, Part IV (three operating modes), Part V 5.2–5.4 (activation,
scheduling, schedule-change approval), Part VI (cost controls), with the owner's amendments of 30 Nov 2026 (operational
AI cap US$40: daily news 20, monthly cycle 14, newsletter 1, manual 3 — docs/COST-CONTROLS.md).

This file is the contract for the other Phase 4 packages (WP4.3 daily news, WP4.4 agent and approval centres): table
names, columns and admin API routes are listed here and kept up to date.

---

## 0. In plain words (for the owner)

* **Three modes.** Mode A = daily AI news (WP4.3). Mode B = the **monthly cycle**: one coordinated run that collects,
  processes, verifies, refreshes the Knowledge Engine, search and analysis, drafts aipolicy Monthly and writes a report.
  Mode C = Ask aipolicy (paying subscribers). Everything else is **manual** (started by a person) or **housekeeping**
  (no AI, no network cost: reconciliations, retention, health checks).
* **No AI between cycles.** The AI gateway refuses every mode-B AI task unless a monthly cycle has its AI window open.
  The window opens at the start of the cycle (only if AI is on, a provider is configured and the budget check passes)
  and closes at its shutdown, which also releases the cycle's budget reservation.
* **Collectors no longer run on their own timers.** The source collectors (Hub schedules, law monitor, source registry,
  source discovery, the database collectors) run only as stages of the monthly cycle, unless an administrator sets a
  more frequent schedule for them and a Super Administrator confirms it.
* **Schedules.** Every database, observatory, source, agent, collector job and analytical workflow has a frequency:
  manual, monthly (= inside the monthly cycle; the default for everything that is not daily news), biweekly, weekly,
  daily or custom (every N days). A change that runs something **more often** (or costs more) is only *proposed* by an
  Administrator; the screen shows current and proposed frequency, extra runs, estimated AI / external / infrastructure
  cost, the projected month, the remaining budget and whether it fits. A **Super Administrator** must confirm it. A change
  that does not fit the remaining budget is **refused** and cannot be confirmed. Lowering a frequency applies at once.
* **The cycle is off until you turn it on.** Settings → Automation → Monthly cycle: day of the month, hour (UTC),
  on/off (default **off**). Turning it on is itself a confirmation step for a Super Administrator. "Start a cycle now"
  is available to Administrators.
* **Nothing publishes by itself.** Collected items are candidates; the monthly approval gate
  (modules/publishing/monthly-gate.ts) holds everything a run brought in until you approve the database or the item.
  aipolicy Monthly is **drafted** automatically; you read, edit and publish it in the admin (never sent automatically).

---

## 1. Modes of every job and AI task

* AI tasks: `ai_tasks.mode` (migration 268): `A`, `B`, `C`, `manual`. Unchanged here.
* Worker jobs (api/src/worker.ts `JOB_MODE`): `A` (news jobs), `B` (collectors and the cycle), `manual`, `housekeeping`.
  Exposed in `GET /admin/api/automation/modes`.

The gateway rule (api/src/ai/llm.ts, `gate()`): a task whose registry row has `mode = 'B'` is refused with
`AiUnavailable` ("runs only inside an open monthly cycle") unless a cycle has `ai_state = 'open'`; in an *interim*
cycle limited to some agents, only those agents' tasks pass. Mode-B requests of workflow `monthly_update` draw their
reservation from the cycle's hold (§3).

## 2. Schedules (WP4.1)

### Tables (migration 296_automation_schedules.sql)

`auto_schedules` — one row per target whose schedule differs from the default or that has run (missing row = default):

| column | type | meaning |
|---|---|---|
| `target_type` | text | `database`, `observatory`, `source`, `agent`, `job`, `workflow` |
| `target_id` | text | dataset id, observatory id, `src_sources.id`, agent name (`ai_tasks.agent`), worker job name, workflow key |
| `frequency` | text | `manual`, `monthly`, `biweekly`, `weekly`, `daily`, `custom` |
| `custom_days` | int | for `custom`: every N days (1–366) |
| `last_run_at` | timestamptz | last interim run started for this target (the monthly cycle itself is in `mb_cycles`) |
| `updated_by`, `updated_at` | | who applied the current frequency |
| PK | | (`target_type`, `target_id`) |

`auto_schedule_changes` — every proposed change, with the estimate shown at the time:

| column | type | meaning |
|---|---|---|
| `id` | bigserial | |
| `target_type`, `target_id`, `target_label` | text | |
| `current_frequency`, `current_custom_days` | text, int | |
| `proposed_frequency`, `proposed_custom_days` | text, int | |
| `increase` | boolean | runs more often or costs more → needs a Super Administrator's confirmation |
| `estimate` | jsonb | see "Estimate" below |
| `permitted` | boolean | the projected month fits the applicable budget |
| `status` | text | `applied` (decrease, applied at once), `awaiting_confirmation`, `confirmed` (applied), `refused` (over budget), `cancelled`, `superseded` |
| `reason` | text | required |
| `proposed_by`, `proposed_by_id`, `proposed_at` | | |
| `decided_by`, `decided_by_id`, `decided_at`, `decision_note` | | |

Estimate (`estimate` jsonb and the API): `{ currentRunsPerMonth, proposedRunsPerMonth, additionalRuns, perRun: { aiUsd,
externalUsd, infraUsd, basis }, additional: { aiUsd, externalUsd, infraUsd, totalUsd }, share, shareLimitUsd,
plannedShareUsd, projectedMonthlyUsd, remainingBudgetUsd, operationalRemainingUsd, permitted, reasons[] }`.

* Runs a month: daily 30, weekly 4, biweekly 2, monthly 1, manual 0, custom ⌈30 / N⌉.
* Per-run AI estimate: the larger of the recorded average AI cost per cycle of the target (ledger entries of the last
  three months) and a **planning figure** (api/src/modules/automation/targets.ts `DEFAULT_AGENT_ESTIMATES`). Only
  agents carry AI cost; databases, observatories, sources and jobs collect without AI between cycles (AI runs only in a
  cycle), so their AI estimate is 0. External data: 0 (the connector guard allows free/public sources only).
  Infrastructure: 0 (fixed-price server). Every figure is labelled *Projection, not a measurement*.
* Permitted when (a) the planned monthly spend of the agent's share (all agents of that share at their frequencies,
  after the change) is within the share (`ai.budget.shares`), and (b) the additional cost fits what remains this month
  of both the share and the operational ledger (cap − safety margin − spent − reserved).
* Locked targets (cannot be changed here): `workflow:daily-news` (mode A, WP4.3), `workflow:monthly-cycle` (set by the
  cycle settings), `workflow:newsletter` (inside the cycle; owner rule: drafted, never sent automatically).

### Execution between cycles ("interim" runs; nothing more frequent than monthly is the default)

| target | what a due interim run does |
|---|---|
| `job` (collector) | the worker runs the job at its frequency (it no longer runs on its old timer). With the configuration switch "Run collectors only through the monthly update" **off** (owner's explicit choice), the old timers apply again, as before Phase 4 |
| `database` | an interim cycle with a monthly update limited to that database (collection, rule-based steps, approval gate); **no AI** unless an agent is also due |
| `observatory` | an interim cycle for its record datasets (`ai-models`, `research-publications`) |
| `source` | its collection job (generic registry connectors only) |
| `agent` | an interim cycle whose AI window admits only that agent's tasks (budget check, hold and shutdown as in the monthly cycle) |
| `workflow:analysis-refresh` | the analysis refresh (no AI; recomputes only what changed) |

`manual` targets are left out of the monthly cycle (a database set to manual is not collected; an agent set to manual
does not run in the cycle).

## 3. The monthly cycle (WP4.2)

### Tables (migration 297_monthly_cycle.sql)

`mb_cycles`:

| column | type | meaning |
|---|---|---|
| `id` | bigserial | |
| `kind` | text | `monthly`, `interim` |
| `period` | text | `YYYY-MM` (UTC) the cycle belongs to |
| `trigger` | text | `schedule`, `manual` |
| `status` | text | `running`, `completed`, `partial`, `failed`, `cancelled` (one `running` at a time, unique index) |
| `scope` | jsonb | `{ datasets?: string[], agents?: string[] }` (interim cycles; `{}` = everything) |
| `current_stage` | text | key of the stage working now (costs are attributed to it) |
| `ai_state` | text | `not_opened`, `open`, `closed` — the gateway admits mode-B tasks only while `open` |
| `ai_opened_at`, `ai_closed_at` | timestamptz | |
| `ai_postponed`, `ai_postponed_reason` | boolean, text | budget check failed: AI stages postponed, administrators informed |
| `estimate_usd` | numeric | the cycle's AI estimate (planning figure) |
| `hold_entry_id`, `hold_usd` | bigint, numeric | the ONE cycle-level reservation (an `ai_ledger_entries` row in state `held`) |
| `checks` | jsonb | stage 1 results (budget, providers, sources, incomplete jobs, approvals, capacity) |
| `mu_run_id` | bigint | the monthly update run (`mu_runs`) that does stages 2–5 |
| `report` | jsonb | stage 9 admin report |
| `next_cycle_at` | timestamptz | stage 10: when the next scheduled cycle is due |
| `requested_by`, `requested_by_id`, `started_at`, `finished_at`, `last_tick_at`, `cancel_requested_by`, `error` | | |

`mb_cycle_stages` (PK `cycle_id`, `key`): `seq`, `stage` (1–10), `label`, `ai` (boolean), `status` (`pending`,
`running`, `waiting`, `succeeded`, `failed`, `skipped`, `postponed`, `cancelled`), `started_at`, `finished_at`,
`result` jsonb (`summary`, `counts`, `notes`, `errors`), `cost_usd`.

Stage keys in order: `initiation` (1), `collection` (2), `processing` (3), `verification` (4), `integration` (5),
`knowledge-sync` (6), `search-sync` (6), `analysis` (7), `newsletter` (8), `report` (9), `shutdown` (10),
`site-rebuild` (10).

`ai_ledger_entries` (migration 296): new state `held` (the cycle hold: never expired, never settled by a request) and
columns `cycle_id`, `cycle_stage` (attribution of every request made during a cycle).

Settings: `automation.cycle` = `{ enabled: false, day: 1, hour: 2, minute: 0, rebuildHookUrl: '' }`.

### Stages

1. **Initiation** — checks: budget (operational ledger level, global switches, postponement, share left vs. the cycle
   estimate), provider availability (AI switch, configured provider), data sources (enabled collectable sources),
   previous incomplete jobs (open runs, dead-letter jobs), current database status (retired databases), pending
   approvals (review list, monthly approvals), system capacity (queue backlog). AI on + provider + budget OK → the
   **hold** is reserved (one conditional update of the operational counters) and the AI window opens. Budget check
   fails → AI stages **postponed**, administrators e-mailed and an alert opened; the rule-based stages still run.
2. **Collection** — a monthly update run (`mu_runs`) with every collector, the observatories' tracker datasets (`ai-models`, `observatory-developments`,
   `research-publications`: `prepareObservatories` + `scheduleObservatoryCollection`) and source discovery.
3. **Processing** — inside that run: AI extraction of new/changed documents (only with the window open), change
   detection, entities, duplicates, relationships.
4. **Verification** — inside that run: verification dimensions, legal-status briefs, AI-assisted re-checks (window
   open), data-quality report. Low confidence always goes to review; nothing is accepted automatically by the cycle.
5. **Integration** — the monthly approval gate: everything the run brought in waits for the owner's approval per
   database/item. The stage reports what waits.
6. **Knowledge Engine** — `knowledge-sync`, then `search-sync`.
7. **Analysis** — `ANALYSIS_REFRESH` for the month (recomputes only outputs whose inputs changed).
8. **Newsletter** — aipolicy Monthly is drafted (AI path while the window is open, template otherwise). If the owner
   has not yet decided the run's databases, the draft waits (existing rule of 25 Nov 2026) and is drafted later by the
   newsletter job with the template (AI is refused outside a cycle). Never sent automatically.
9. **Report** — what was collected, sources checked and failed, new/updated records, duplicates, items awaiting
   verification and approval, knowledge-graph and analysis changes, newsletter status, AI cost per stage, non-AI cost
   (0: free sources), failed and postponed stages.
10. **Shutdown** — the AI window closes, the hold is released, any reservation of the cycle still open is reported,
    final costs recorded, the report archived, the next cycle date computed. **Site rebuild**: if
    `automation.cycle.rebuildHookUrl` is set (https only), one POST; empty (default) → no call.

### Budget mechanics (the hold)

* The hold is reserved through `ai/budget.ts reserve()` (workflow `monthly_update`: share monthlyCycle, the cap, the
  thresholds, the global switches and a postponement in the Cost Control Centre all apply), then marked `held` (it does
  not occupy a concurrency slot and is never expired by the single-request rule). The Cost Control Centre shows it as
  *reserved*.
* A mode-B request of workflow `monthly_update` inside the window first moves its estimate out of the hold
  (`modules/automation/window.ts drawFromHold`), then reserves as usual; an exhausted hold refuses the request
  (`BudgetRefused('cycle_hold')`). Newsletter tasks (workflow `newsletter`) and embeddings (workflow `search`) use their
  own shares but still need the open window.
* Shutdown releases what is left; any request reservation still open is reported (it expires and is charged in full by
  the ledger's normal rule).

## 4. Admin API (all under `/admin/api`, guard row `/automation(/|$)`: read `automation:view`, write `automation:edit`)

| method | route | who | what |
|---|---|---|---|
| GET | `/automation/modes` | view | worker jobs and AI tasks with their mode |
| GET | `/automation/schedules?type=` | view | targets with frequency, runs a month, per-run estimate, last run, next due; budget summary; pending changes |
| POST | `/automation/schedules/estimate` | view* | `{targetType, targetId, frequency, customDays?}` → the estimate, no change (*POST, so `automation:edit`) |
| POST | `/automation/schedules/changes` | Administrator | `{targetType, targetId, frequency, customDays?, reason}` → 200 `applied` (decrease) / 202 `awaiting_confirmation` / 409 `refused` (over budget, recorded) / 409 `locked` |
| GET | `/automation/schedules/changes?status=` | view | change history |
| POST | `/automation/schedules/changes/:id/confirm` | **Super Administrator** (`automation:confirm_cost_increase`) | `{confirm: "confirm cost increase", note?}`; the estimate is recomputed; refused (409) if it no longer fits |
| POST | `/automation/schedules/changes/:id/cancel` | Administrator | `{note?}` |
| GET | `/automation/cycle` | view | settings, next scheduled date, open cycle with stages, last 12 cycles, the cycle estimate |
| PUT | `/automation/cycle/settings` | Administrator; turning the schedule **on** needs a Super Administrator and `confirm: "confirm cost increase"` | `{enabled, day, hour, minute?, rebuildHookUrl?, reason}` |
| POST | `/automation/cycle/start` | Administrator | `{reason}` → starts a cycle now (409 if one is open) |
| POST | `/automation/cycle/:id/cancel` | Administrator | `{reason}` |
| GET | `/automation/cycle/:id` | view | one cycle: stages, checks, report, costs per stage |

Every write is written to the activity log.

## 5. Menu rows for sections.jsx

(WP4.4 owns `admin/src/sections.jsx`; these are the rows this package needs, in the Settings → "AI & automation" group.
**Done by WP4.4 on 30 Nov 2026** as tabs `#/automation/cycle` "Monthly cycle" and `#/automation/schedules` "Schedules & modes".)

```js
{ id: 'automation-cycle', label: 'Monthly cycle', path: '#/automation/cycle', area: 'automation' },
{ id: 'automation-schedules', label: 'Schedules & modes', path: '#/automation/schedules', area: 'automation' },
```

Routes registered in `admin/src/main.jsx`: `automation/cycle`, `automation/cycle/:id`, `automation/schedules`.

## 6. Hand-offs

* **WP4.3 (daily news, api/src/news/**)**: `workflow:daily-news` is listed read-only (mode A, daily). The daily
  window and its reservation are WP4.3's. News AI tasks are mode A and are not affected by the cycle rule.
* **WP4.4 (agent and approval centres)**: agent pages can read an agent's schedule from
  `GET /automation/schedules?type=agent` and its cycle costs from `ai_ledger_entries` (`cycle_id`, `cycle_stage`,
  `agent`). The Update Approval Centre can link each cycle to its run: `mb_cycles.mu_run_id` → `mu_dataset_approvals`.
* **System health (modules/health/report.ts)**: a postponed cycle opens an alert (`sys_alerts`, category `budget`, key
  `budget:cycle:<id>:postponed`) and e-mails administrators once; the health job closes alerts it does not itself
  compute, so a later check in `platformChecks` for "open cycle postponed" would keep it visible. Not done here (shared
  file).

* **Cost Control Centre**: the cycle's hold appears as *reserved* on the operational ledger and the monthly-cycle share
  while a cycle runs. `ai_ledger_entries.state = 'held'` is new; screens that list states may want a label for it.
* **Approval sources (WP4.4 update-approvals.ts)**: the cycle has **no approval route of its own**. Everything a cycle
  brings in is approved through the existing monthly-update approvals of its run (`mb_cycles.mu_run_id` →
  `/admin/api/monthly-update/runs/:id/...`, `mu_dataset_approvals`, `mu_item_approvals`). The schedule changes awaiting
  a Super Administrator (`auto_schedule_changes.status = 'awaiting_confirmation'`) could be listed as a second source.

## 7. Files

* API: `api/src/modules/automation/{targets,schedules,settings,window}.ts`, `api/src/jobs/monthly-update-cycle.ts`
  (CLI `npm run monthly:cycle -- status | start | drive`), `api/src/admin/automation-schedules.ts`; changed
  `api/src/worker.ts`, `api/src/jobs/monthly-update.ts`, `api/src/weekly/monthly.ts`, `api/src/ai/llm.ts` (gate),
  `api/src/ai/errors.ts` (`cycle_hold`), `api/src/admin/{routes,permissions}.ts` (mount, `automation:confirm_cost_increase`).
* Migrations 296, 297. Tests `api/test/automation.test.ts`.
* Admin: `admin/src/pages/automation/{Cycle,Schedules}.jsx`, `admin/src/demo-automation.js` (sample data, labelled).

## 8. Decisions for the owner

1. **Turn the monthly schedule on** (Settings → AI & automation → Monthly cycle) and choose the day and hour (default
   day 1, 02:00 UTC). Until then cycles start only by hand. AI stays off regardless until "switch AI on".
2. **Planning figures** per agent (US$6 extraction, 3 verification, 2 analysis, 1 newsletter, 0.50 embeddings per
   cycle) are placeholders within the shares, used until real costs are recorded; they decide whether a schedule change
   fits. Confirm or change them (code: `targets.ts DEFAULT_AGENT_ESTIMATES`).
3. **Admin-started AI outside a cycle**: the Verification centre's AI re-checks (`intel.verify`) and any other mode-B
   task are now refused between cycles; they run in the next cycle. If you want an on-demand exception, it would be a
   new "manual" mode for that task (with the manual share).
4. **The newsletter draft** still waits for your approval of every database of the run (rule of 25 Nov 2026); when the
   approvals come after the cycle, it is drafted from the template (no AI). Alternative: draft with AI inside the cycle
   before approvals (only already-published material is used either way).
5. **Site rebuild hook**: empty by default; set an https address only when hosting has one.
