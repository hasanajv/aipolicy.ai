# AI Policy News — Mode A: the daily AI window

aipolicy 2.0, Phase 4, work package WP4.3 (30 Nov 2026). Brief: Part IV Mode A, Part III 6.1 and 6.3, Part VI 6.3.
Code: `api/src/news/window.ts` (the window), `api/src/news/daily-admin.ts` (admin API), `api/src/news/jobs.ts` (the
frequent cycle, now without AI), `api/src/news/daily.ts` (Daily Briefing, off). Migration `298_news_daily_runs.sql`.
Admin page: AI Policy News → Daily runs (`#/aipolicy-news/daily-runs`). Tests: `api/test/news-daily.test.ts`.

## In plain words (for the owner)

- The newsroom now uses AI **once a day**, in one window (default **05:41 UTC**, changeable by an administrator).
  In that window it assesses the day's candidate stories, picks the best and writes **up to five** articles. Five is
  a ceiling, never a quota: a weak story is never written to fill a slot.
- Reading the news sources, the rules that drop weak items, and grouping reports of the same event keep running all
  day, **without AI** (they cost nothing).
- The window pays from the **daily-news share (US$20 a month)** of the US$40 operational AI budget, through the one
  central AI gateway. Each AI request's cost is reserved before it is sent. When the money runs short, the window
  writes **fewer** articles and stops; it never spends more.
- Every day gets a line on the Daily runs page: date, window, articles written, cost, and — if fewer than five — why:
  *AI switched off*, *the daily-news budget ran short*, *not enough stories passed the checks*, *candidates repeated
  stories already published or rejected*, *sources could not be read*.
- A story already **published or rejected** on an earlier day (last 60 days) is never picked again: reports of the same
  event are set aside before any money is spent on them.
- **Nothing is published by the window.** Every draft waits for an editor exactly as before (your decision of 24 Nov:
  an editor approves every article).
- The **Daily Briefing** (a second daily AI summary) stays **off**.
- While AI is off (it is, until you say "switch AI on"), each day is recorded with no articles and the reason
  "AI switched off". Nothing else happens.

## 1. How the window runs (`runDailyNewsWindow(db, ai, opts)`)

| Step | What | AI |
|---|---|---|
| 0 | Before the configured time: returns `waiting` and records nothing | no |
| 1 | Claims the UTC day: one row in `news_daily_runs` (primary key = day). If the row exists, returns `already_ran` — a second call the same day does nothing, whoever starts it | no |
| 1b | The daily top AI stories without AI (`digest.ts`, docs/NEWS-DIGEST.md): up to five stories by a written rule, waiting for an editor's approval — built whether AI is on or off | no |
| 2 | AI switched off? No provider, `AI_ENABLED=0`, the owner's pause, Cost Control Centre "all operational AI off" or "daily news off" → the day is recorded `skipped`, 0 articles, shortfall `ai_off` | no call attempted |
| 3 | Free stages: dates, normalise, Hub candidates, cluster, 7-day repeats, pre-score | only headline embeddings (`news.embed`) |
| 4 | Cross-day repeats (`setAsideRepeats`): open candidates that match a story published, scheduled, approved, in review or **rejected** in the last `lookbackDays` (60) — same address or overlapping headlines (overlap ≥ 0.6, the rule of `markRepeats`) — become `duplicate`, pointing at the earlier story | no |
| 5 | Assessment (`news.assess`, batched, bounded by `assessPerCycle`) | yes |
| 4b | Cross-day repeats again (the English headline from the assessment matches better) | no |
| 6 | Selection: at most `min(maxArticles, 5)` a day **including** what was already selected or published today; no breaking-news extras above five; never below the minimum score or confidence | no |
| 7 | Writing, one story at a time (`news.write`; `news.verify` for risky drafts). A budget refusal stops the window; selections not written go back to the pool (`assessed`), so nothing is written later outside the window | yes |
| 8 | Record: produced (drafts that passed the automatic checks), held (writer declined or a blocking check failed — also waits for an editor), selected, assessed, candidates, duplicates, source failures, shortfall codes, reason, AI calls, cost, the budget available at the start | no |

**Costs.** Every request goes through `api/src/ai/llm.ts`; `news.assess`, `news.write`, `news.verify`, `news.embed`
carry `workflow = 'daily_news'` (migration 274), so `api/src/ai/budget.ts` reserves them in the `share:dailyNews`
counter (US$20) and the global operational counter (US$40) before the provider is contacted. The news budget
(`news.budget`: US$0.70 a day, never above the share) is checked as well. The run's `cost_usd` is the sum of
`ai_runs.cost_usd` of `news.*` tasks from the window's start; an editor's own AI action in the same minutes would be
counted too (rare; noted here so the figure is read correctly).

**Shortfall codes** (`news_daily_runs.shortfall`, several may apply): `ai_off`, `budget`, `not_enough_verified`
(fewer selectable stories than the target, or drafts held), `duplicates` (repeats were set aside this window),
`source_failures` (a draft could not get its sources, or ≥ 25 % of active news sources are failing).

A window that stops without reporting (process killed) is shown as `failed` after three hours. Records are never
deleted.

## 2. What changed in the existing pipeline

- **`news_cycle` (every ≤ 20 min, job `news`)**: a cycle started by the **scheduler** makes no AI call — no embeddings,
  no assessment, no selection, no re-queueing of writes. A cycle a **person** starts ("Run a cycle now" in the control
  centre) is a manual action and may assess and select as before; its selection is capped at five a day too.
- **Selection** (`selectStories`) is called with `windowSelection(s, 5)` everywhere: the settings `edition.max`
  (8) and `breakingMax` (2) can no longer lift the day above five.
- **Daily Briefing** (`makeDailyBriefing`): runs only when the setting `news.briefing` is `{"enabled": true}`
  (default false, migration 298); its AI task `news.daily` is also switched off in the registry (migration 268). The
  worker job and the admin button now answer "switched off".
- **Editorial review: unchanged.** Drafts go to `awaiting_verification`; automatic publication stays off while
  `news.editor_approves_every_article` is on; approve/schedule/publish are the editor's actions as before.
- Manual editor actions that call AI (re-assess a story, redraft, research) are unchanged and charged to the same
  daily-news share.

## 3. Settings and data

- `settings 'news.window'` = `{ hour: 5, minute: 41, maxArticles: 5, lookbackDays: 60 }` (UTC; `maxArticles` ≤ 5 by
  code: `DAILY_MAX`). Changed on the Daily runs page (administrators) or `PUT /admin/api/news/daily-runs/window`.
- `settings 'news.briefing'` = `{ enabled: false }`.
- Table `news_daily_runs` (migration 298): one row per UTC day.

## 4. Admin API (area `news`; covered by the existing `/news` row of `ROUTE_CAPABILITIES`)

| Route | Who | What |
|---|---|---|
| `GET /admin/api/news/daily-runs` | news area (read) | window, `aiOff` reason, Daily Briefing switch, last 30 runs, totals |
| `PUT /admin/api/news/daily-runs/window` | administrators | `{ hour, minute, maxArticles ≤ 5 }` |
| `POST /admin/api/news/daily-runs/run` | administrators | run today's window now, if it has not run today (still once a day) |

The demo backend (`admin/src/demo-news.js`) answers these with seven labelled sample runs.

## 5. Hand-offs

### Hand-offs to worker.ts (WP4.1/4.2 own `api/src/worker.ts`)

Replace the `news-daily` job (today: the Daily Briefing at 19:40 UTC) with the Mode A window. The window reads its own
time from `news.window`, so the job only needs to be checked often:

```ts
import { runDailyNewsWindow } from './news/window.js';
// remove: import { makeDailyBriefing } from './news/daily.js';   (the briefing is off; the admin button still calls it)

  'news-daily': {
    label: 'AI Policy News: the daily AI window (Mode A: up to five articles, one window a day)',
    schedule: 'Checked every 10 minutes; runs once a UTC day at the configured time (default 05:41 UTC; Newsroom → Daily runs)',
    due: every(10), minutes: 30, heartbeat: true,
    run: ({ db, ai, fetcher, cfg }) => runDailyNewsWindow(db, ai, { fetcher, startPaused: cfg.ai.startPaused ?? true }),
  },
```

and, for accuracy, the `news` job's label: "AI Policy News: crawl, rules and clustering (no AI outside the daily
window)". Mode mapping: `news-daily` = Mode A (the only daily AI job). With AI off the job records a skipped day and
returns; it calls nothing. Until this hand-off lands, the old job is harmless: it now returns "switched off".

### Hand-off to WP4.4 (`admin/src/sections.jsx`)

Add a tab to the `news` section, after `dashboard`: `['daily-runs', 'Daily runs']` (route `#/aipolicy-news/daily-runs`,
area `news`). The page is already reachable from a link on the Newsroom dashboard.

## 6. Owner decisions needed

1. **Window time**: default 05:41 UTC (06:41 Zurich), chosen off the hour. Confirm or give another time.
2. **Manual AI actions outside the window** (an editor's "Run a cycle now", re-assess, redraft) still call AI and are
   charged to the daily-news share. Keep them, or restrict all newsroom AI to the window?
3. **A day skipped while AI was off is not run again that day** (strict one window a day), even after "switch AI on".
   Alternative: allow one re-run of a day that was skipped only because AI was off.
4. **Held drafts count against the five** (a draft the writer declined or that failed a check still used a slot);
   no replacement story is written the same day. Keep, or allow up to two replacements within the budget?
5. **Repeat lookback**: 60 days against published and rejected stories. Confirm.
6. The **Daily Briefing** stays off and its code is kept; say if it should be removed from the admin altogether.
