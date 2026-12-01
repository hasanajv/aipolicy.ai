# AI agents and Update approvals (aipolicy 2.0 Phase 4, WP4.4)

Status: **in build** (30 Nov 2026). AI stays OFF: nothing here switches AI on, adds a key or contacts a provider.
Brief: Part VII 7.5 (Agent Management), 7.7 (Update Approval Centre), Part IV (modes), Part VI 6.5 (no automatic model
escalation), with the owner's amendments of 30 Nov 2026 (US$40 operational cap; AI off until "switch AI on").

---

## 0. In plain words (for the owner)

* **Settings → AI agents** (`#/agents`) lists every AI agent of the platform — one row per AI task of the registry
  (news, the monthly cycle's extraction and verification, aipolicy Monthly, the six observatory summaries, the analysis
  summary, Ask aipolicy, …): whether it is on or off, its mode (A daily news, B monthly cycle, C Ask aipolicy, manual),
  the model it would use, its prompt version, what it cost this month against its share of the US$40, how often it
  succeeds, when it last ran and its last error. Each agent has a page with its recent runs, outputs, errors, the
  history of every change and (news agents) the daily news runs: articles per day, shortfall reason and cost.
* **Only you switch an agent on or change its model** (Super Administrator), and only after the page has shown the
  cost estimate. **While AI is off for the whole platform, no agent can be switched on** — the page refuses it. The
  page never switches AI on; that stays your own "switch AI on". Any Administrator may switch an agent **off**.
* Models are never changed automatically. A model can be chosen only if its price is confirmed in the model catalogue
  (Cost Control Centre); today no Claude price is confirmed, so no Claude model can be assigned by name yet.
* **Update approvals** (`#/update-approvals`, at the top of the menu) shows everything that waits for a person, from
  the monthly cycle and every other pipeline, in one place: each database's Approvals, the observatories (each points
  to the database that decides its records), your per-database decision of finished monthly updates, news articles,
  aipolicy Monthly drafts, possible duplicates across databases and AI outputs. Grouped **by cycle** or **by
  database**, with counts and how long each item has waited.
* You can tick many items and **approve or reject them together**, with one reason. This is **not a shortcut**: each
  item is decided one by one through its own database's approval, with its checks and your permissions, exactly as if
  you clicked it there. An item that fails a check is not published and is listed with the reason. Newsletter
  editions, correction requests, the approval of held records and Law & Standards proposals are always decided on
  their own screens (the page links to them). **Nothing is published without a person's decision.**

## 1. Agent Management centre

API `api/src/admin/agents.ts`, mounted at `/admin/api/agents`; page `admin/src/pages/agents/Agents.jsx`.

| method | route | who | what |
|---|---|---|---|
| GET | `/agents` | `automation:view` (Super Administrators, Administrators) | every agent; AI switch; open cycle; routing; shares; logical agents; counts |
| GET | `/agents/:task` | `automation:view` | the agent, recent runs (`ai_runs`), outputs (`ai_operations`), ledger errors, history (`ai_task_history`), model catalogue, cost estimate, daily news runs (news agents: `news_daily_runs`) |
| GET | `/agents/:task/estimate?model=` | `automation:view` | the estimate of running the agent with a model |
| PUT | `/agents/:task` | switching **off**: `automation:edit`; switching **on** and **model** changes: `ai:switch_on` (Super Administrator) | `{ enabled?, model?, reason, confirm? }` |

Rules of `PUT` (tested in `api/test/agents-approvals.test.ts`):
1. Switching on or changing the model without `ai:switch_on` → 403 `{capability: 'ai:switch_on'}`.
2. Switching on while the global AI switch (`settings 'ai.control'.paused`) is on pause → 409 `ai_paused`; nothing changes.
3. A model that is not in the catalogue with a confirmed price, available and not disabled → 400 `unpriced` (the
   gateway's own rule, `ai/catalogue.ts usable()`).
4. Switching on when the estimate does not fit (more than what is left of the operational cap or of the agent's
   share) → 409 `over_budget`; switching on an agent whose model has no confirmed price → 409 `unpriced`.
5. Switching on or a model change without `confirm: true` → 409 `confirm_estimate` with the estimate; nothing is saved.
6. Every change: `ai_task_history` row (previous, next, reason, person) and an activity-log line.

**Estimate** (`Estimate` in agents.ts): tokens per run = average of successful runs of the last 90 days, else an
assumption (4 000 in, the task's output cap or 1 500 out); runs a month = runs of the last 30 days, else an assumption
by mode (A 150, B 20, manual 5, C 0 — Ask runs on subscribers' questions and its own ledger); price = the model
catalogue. Labelled as an estimate with its basis. The gateway still reserves every request against the ledgers.

**Model shown**: assigned by name (`ai_tasks.model`), else the gateway's routing (`settings 'ai.routing'`: routine →
`claude-haiku-5-5`, complex → `claude-sonnet-5-5`) for the primary provider (AI_PROVIDER_ORDER, Anthropic first).

**Schedule**: the plain-words label (`ai_tasks.schedule`, migration 307) and the frequency of the logical agent from
the automation core (`auto_schedules`, target_type `agent`, docs/AUTOMATION.md §2; no row = the default of its mode).
Frequencies are changed in Schedules & modes (WP4.1), not here.

Migration **307_agent_profiles.sql**: `ai_tasks.purpose`, `prompt_name`, `schedule` (additive, seeded for every
registered task; no task switched on or off, no model changed). Rollback in the file.

## 2. Update Approval Centre

API `api/src/admin/update-approvals.ts`, mounted at `/admin/api/update-approvals`; page
`admin/src/pages/approvals/UpdateApprovals.jsx`. Route capability: read `dashboard:view`, batch `dashboard:edit`
(every role with Home; the read-only reviewer reads only).

| method | route | what |
|---|---|---|
| GET | `/update-approvals` | items, sources (with "not part of your role"), observatories, groups by cycle and by database, totals (waiting, batchable, oldest, older than 14 days) |
| POST | `/update-approvals/batch` | `{ decision: approve\|reject, reason (≥ 3), items: [{ source, database?, id, kind?, run_id? }] }` (1–100 items) |
| GET | `/update-approvals/batches` | recorded batches (all for roles with the activity log; otherwise only one's own) |

**Read through the existing routes, with the person's own session** (the same forwarding as the review workspace,
`admin/review.ts`): so each list is already filtered to what the role may open.

| source | read from | batch approve | batch reject |
|---|---|---|---|
| `database` (update / review items) | `GET /workspaces/:id/approvals` per database | `POST /workspaces/:id/approvals/decide` (one item) | same |
| `database` (correction) | same | own screen | own screen |
| `held` | same (kind `held`) | own screen (corrections to review) | `POST /held/:id/reject {keep:false}` |
| observatories (lens) | same, listed as "decided in AI Models / Research Publications" | — | — |
| `cycle` (owner's per-database decision) | `GET /monthly-update/runs/:id` of the last finished runs | `POST /monthly-update/runs/:id/approvals/:dataset {approve}` | `… {decline}` |
| `news` | `GET /news/articles?status=awaiting_verification\|generated` | `POST /news/articles/:id/approve` (publishes now if the newsroom's checks pass) | `POST /news/articles/:id/archive` |
| `newsletter` | `GET /newsletter/editions` (draft … awaiting approval) | own screen | own screen |
| `knowledge` | `GET /knowledge/cross-duplicates?state=open` | own screen ("same" one by one) | `POST /knowledge/cross-duplicates/:id/decide {different}` |
| `ai_output` | `GET /automation/ai/operations?state=suggested` | `POST …/operations/:id/decision {accepted}` | `{rejected}` |

A batch is a loop: one forwarded request per item, with the person's cookie; the route's capability
(`permissions.ts`), its module checks (publication checklist, monthly gate, owner-only rule, both-databases rule) and
its own activity-log line apply unchanged. A refusal is recorded for that item (`refused` + message; the database
Approvals route answers 200 with a per-item `refused` list, which is read too). Items that must be decided on their own
screen are recorded `not_batchable` and never sent.

**Grouping by cycle**: an item's `run_id` (monthly update run, `mu_runs`); a run started by a monthly cycle is
labelled by its cycle (`mb_cycles.mu_run_id`, docs/AUTOMATION.md §3). Other groups: Daily news (Mode A), Knowledge
Engine sync, AI outputs, aipolicy Monthly, "not from an update".

Migration **308_update_approval_batches.sql**: `ua_batches` (decision, reason, person, counts) and `ua_batch_items`
(source, database, item, run, the route used, its HTTP answer, outcome, message). Append-only (trigger refuses update
and delete).

## 3. Menu rows (admin/src/sections.jsx, owned by WP4.4)

* Top: **Update approvals** (`#/update-approvals`, area dashboard).
* Settings: **AI agents** (`#/agents`, area automation), after AI & automation.
* AI & automation tabs (WP4.1, docs/AUTOMATION.md §5): **Monthly cycle** `#/automation/cycle`, **Schedules & modes**
  `#/automation/schedules`.
* AI Policy News tabs (WP4.3, docs/NEWS-DAILY.md): **Daily runs** `#/aipolicy-news/daily-runs`, after Dashboard.

Routes in `admin/src/main.jsx`: `agents`, `agents/<task>`, `update-approvals`. Demo: `admin/src/demo-agents.js`
(labelled sample data, wired in `backend-demo.js`). Admin click-through: `#/agents`, `#/agents/news.write`,
`#/update-approvals` added to `api/scripts/admin-click-through.mts`.

## 4. Tests

`api/test/agents-approvals.test.ts` (7 tests): agent list contents and roles; switching on refused while AI is
paused (and refused for an Administrator); switching off with reason and history; model change Super Administrator
only, priced models only, estimate before confirmation; the gate with AI on in a throw-away database (confirmation,
over-budget refusal); the approval centre's contents, groups, ages and role filtering; a batch through the per-item
routes with their refusals (owner-only update items, capability of another area, own-screen items), the owner's
reject of update / held / AI output items, the owner's cycle decision, append-only batch records.
`api/test/admin-routes.test.ts` covers both new route rows for every role.

## 5. Owner decisions (open)

1. **Cost Control Centre overlap.** `PUT /admin/api/cost-control/tasks/:task` and `/agents/:agent` (Phase 1b) still let
   an Administrator or Finance Administrator switch a task on or assign a model, while AI is paused. The Agent
   Management centre is stricter (Super Administrator, AI on, estimate). Recommendation: apply the same rule there
   (owner of `cost-control.ts`), or keep it as the finance team's tool. Not changed here (not this package's file).
2. **Capability.** Switching agents on and model changes reuse `ai:switch_on` (Super Administrator). If an "AI Agent
   Manager" role (brief 7.9) is wanted, a separate capability can be added to `permissions.ts` (and
   `npm run roles:sync-demo`).
3. **Batch publishing of news.** Batch "approve" of a news article publishes it at once if the newsroom's checks pass
   (the existing article approve). If you prefer news to be approved one by one only, the `news` source can be set to
   own-screen.

## 6. Hand-offs

* **WP4.1/4.2**: read `mb_cycles` (labels) and `auto_schedules` (agent frequency) directly, both with a fallback when
  the table is absent. "Re-run failed tasks / schedule a new attempt" (brief 7.7) stays with the cycle page
  (`#/automation/cycle`); the approval centre links each run to `#/monthly-update/<id>`. When the cycle gets its own
  approval route, add it as a source in `update-approvals.ts` (table in §2).
* **WP4.3**: daily runs shown on the news agents' pages from `news_daily_runs`; the Daily runs tab is in the menu.
* **docs/API.md** documents the public API only; the admin routes are documented here.
