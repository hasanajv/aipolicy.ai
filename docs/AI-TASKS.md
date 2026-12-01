# AI task registry and AI operations (M4.7)

Built 23 November 2026 (migration `192_ai_task_registry.sql`). **AI stays paused**: nothing here switches it on or
changes the master control (pause, daily ceiling US$1.50, monthly ceiling US$45 for all AI together).

## In plain words

Every AI call the platform could make has a name (for example `news.write`, `intel.extract`). The registry lists those
names. For each one an administrator can switch that one task off, choose a cheaper OpenAI model for it, cap the
length of its answers, or give it its own daily or monthly budget or a daily number of calls. These task limits can
only make AI do **less**: the owner's master control still applies first. Anything AI produces that is meant to become
part of a record is kept in a separate list (AI operations) until a person accepts or rejects it; accepting never
writes into a record by itself.

## Tables

| Table | What it holds |
|---|---|
| `ai_tasks` | one row per task name: area, label, automation class, `enabled`, `openai_model`, `max_output_tokens`, `daily_usd`, `monthly_usd`, `max_calls_per_day`, note, who changed it. Seeded with the 17 task names the code uses plus two reserved for later milestones (`incidents.draft` M2.4, `register.suggest` M2.10), **all without a limit** (behaviour unchanged). A name matches its row exactly or by prefix at a dot (`intel.embed` covers `intel.embed.records`). |
| `ai_task_history` | every change (previous and new values, reason, person). Append-only (trigger; runtime role insert-only). |
| `ai_operations` | AI outputs kept apart from records: task, dataset, subject, field, output (never edited — trigger), prompt version, provider, model, `ai_runs` row, cost; state suggested → accepted / rejected by a person with a note (final, never deleted). |

## Where it is applied

`ai/llm.ts` gate (the only way any code reaches a provider): AI switched on in the environment → owner's pause →
model priced → master daily and monthly ceiling → **the task's row** (`ai/tasks.ts taskRefusal`): switched off, daily
calls, daily and monthly spend of that task (its name and every name below it, from `ai_runs`). A refusal is
`AiUnavailable` ("ai_unavailable"); every other task and all non-AI (class A) work continue. `json()` also applies the
task's OpenAI model (it must have a price, as every model) and output-token cap.

## Admin

Settings → **AI tasks** (`#/ai-tasks`, area `automation`: administrators). API below `/admin/api/automation/ai/`
(covered by the route table's `/automation` row): `GET tasks` (rows, spend today/this month, master control read-only,
history), `PUT tasks/:task` (limits + required reason; a model without a price is refused; the master switch is not a
field here), `GET operations`, `POST operations/:id/decision`. Every change is in the activity log.

## Tests

`api/test/ai-tasks.test.ts`: seed changes nothing (master control default and paused); a switched-off task and a task
at its daily calls / daily spend / monthly spend limit are refused while other tasks run; prefix rows; model override
and token cap reach the provider; history append-only; AI operations output fixed, decisions final, never deleted;
admin page access, validation and audit. The tests switch AI on only inside their own throw-away databases.

## `ask_aipolicy` (24 Nov 2026, migration 221)

The "Ask aipolicy" AI answering mode (`docs/RESEARCH-ASSISTANT.md` §5) has its own row, area `assistant`, **seeded switched off**
(`enabled = false`) with every limit unset. It is the only seeded task that is off. Switching it on needs AI unpaused by the
owner first and then this row switched on (reason required). The gate and the master control are unchanged.

## aipolicy 2.0 (30 Nov 2026)

Every task now also has a mode (A daily news, B monthly cycle, C Ask aipolicy, manual; migration 268), a cost ledger,
workflow, agent and pillar (274), a model assignment and complexity for routing (280). Only modes A and B start switched
on. Budgets, the model catalogue, limits and the global switches: docs/COST-CONTROLS.md (Cost Control Centre).
