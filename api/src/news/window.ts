// AI Policy News — Mode A, the daily AI window (aipolicy 2.0 Phase 4, WP4.3; docs/NEWS-DAILY.md; brief Part IV Mode A,
// Part III 6.1 and 6.3, Part VI 6.3).
//
// Crawling, the rules, clustering and the pre-score stay frequent and free (the `news` job, no AI). Every AI call of
// the newsroom's daily work — assessment, selection, writing, the second review — happens here, in ONE window a day:
//
//   1. claim the day        one row in news_daily_runs per UTC day (primary key): a second call the same day does nothing
//   2. AI switched off?     no provider, AI_ENABLED=0, the owner's pause, or the Cost Control Centre switches → the day is
//                           recorded with no articles and the reason "AI switched off"; nothing else runs
//   3. free stages          dates, normalise (headline embeddings are the only AI here), cluster, repeats, pre-score
//   4. repeats across days  a candidate that repeats a story already published, in review, or REJECTED (lookback 60 days)
//                           is set aside before any money is spent on it, and again after assessment (English headline)
//   5. assess               the bounded batch assessment (news.assess)
//   6. select               at most five a day, counting what was already selected or published today; never below the
//                           minimum score or confidence (no fabricated quota)
//   7. write                one story at a time (news.write, news.verify when risky). Each request goes through the
//                           central gateway (ai/llm.ts), which reserves its estimated cost in the daily-news share of the
//                           operational ledger (ai/budget.ts) BEFORE the provider is contacted. When the budget refuses,
//                           the window stops: fewer articles, never more spend. Unwritten selections go back to the pool.
//   8. record               articles produced, held, cost, and — when fewer than five — every reason that applied.
//
// Editorial review is unchanged: every draft waits in "awaiting verification" for an editor (owner decision of 24 Nov
// 2026, `news.editor_approves_every_article`); this module never approves or publishes anything.
// This module starts no other observatory, database or agent work.
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import { AiUnavailable, BudgetRefused, LimitExceeded } from '../ai/errors.js';
import { readAiControl } from '../ai/control.js';
import { readBudget, ledgerStatus } from '../ai/budget.js';
import type { Fetcher } from './ingest.js';
import { newsSettings, newsSpend, BudgetExceeded, type NewsSettings } from './config.js';
import { dateUndated, normaliseItems, clusterItems, markRepeats, preScoreStories, tokens, similarity } from './stages.js';
import { assessStories, selectStories } from './assess.js';
import { writeStory } from './write.js';
import { NEWS_SOURCE_WHERE, hubCandidates } from './jobs.js';
import { buildDailyDigest } from './digest.js';

/** The owner's daily maximum (brief Part III 6.1: "up to five verified AI news articles per day"). No setting exceeds it. */
export const DAILY_MAX = 5;
export const SHORTFALL = ['ai_off', 'budget', 'not_enough_verified', 'duplicates', 'source_failures'] as const;
export type Shortfall = (typeof SHORTFALL)[number];
export const SHORTFALL_TEXT: Record<Shortfall, string> = {
  ai_off: 'AI switched off',
  budget: 'the daily-news budget ran short',
  not_enough_verified: 'not enough stories passed the checks',
  duplicates: 'candidates repeated stories already published or rejected',
  source_failures: 'sources could not be read',
};

export interface WindowSettings { hour: number; minute: number; maxArticles: number; lookbackDays: number }
export const WINDOW_DEFAULTS: WindowSettings = { hour: 5, minute: 41, maxArticles: DAILY_MAX, lookbackDays: 60 };
const int = (v: unknown, lo: number, hi: number, d: number) => { const x = Math.floor(Number(v)); return v == null || !Number.isFinite(x) ? d : Math.max(lo, Math.min(hi, x)); };
export function cleanWindow(v: any): WindowSettings {
  return { hour: int(v?.hour, 0, 23, WINDOW_DEFAULTS.hour), minute: int(v?.minute, 0, 59, WINDOW_DEFAULTS.minute),
    maxArticles: int(v?.maxArticles, 0, DAILY_MAX, WINDOW_DEFAULTS.maxArticles), lookbackDays: int(v?.lookbackDays, 7, 365, WINDOW_DEFAULTS.lookbackDays) };
}
export async function windowSettings(db: Db): Promise<WindowSettings> {
  return cleanWindow((await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'news.window'`)).rows[0]?.value);
}
export async function setWindowSettings(db: Db, v: Partial<WindowSettings>, by: string) {
  const next = cleanWindow({ ...(await windowSettings(db)), ...v });
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('news.window', $1::jsonb, $2, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify(next), by]);
  return next;
}
const pad = (n: number) => String(n).padStart(2, '0');
export const windowLabel = (w: WindowSettings) => `${pad(w.hour)}:${pad(w.minute)} UTC`;
const dayOf = (d: Date) => d.toISOString().slice(0, 10);

/** Is AI switched off for daily news? Returns the reason in plain words, or null when calls may be attempted. */
export async function aiOffReason(db: Db, ai: Ai | null, startPaused = true): Promise<string | null> {
  if (!ai) return 'AI switched off: no AI provider is configured';
  if (!ai.status().enabled) return 'AI switched off on the server (AI_ENABLED=0)';
  if ((await readAiControl(db, startPaused, true)).paused) return 'AI switched off: paused until the owner switches AI on';
  const c = (await readBudget(db, true)).controls;
  if (c.operationalOff) return 'AI switched off: all operational AI is off in the Cost Control Centre';
  if (c.dailyNewsOff) return 'AI switched off: daily news generation is off in the Cost Control Centre';
  return null;
}

/** What a refused or failed AI call means for the day. */
function classify(e: unknown): 'budget' | 'ai_off' | 'failed' {
  if (e instanceof BudgetExceeded) return 'budget';
  if (e instanceof BudgetRefused) return e.code === 'switched_off' || e.code === 'manual_approval' ? 'ai_off' : 'budget';
  if (e instanceof LimitExceeded) return 'failed';
  if (e instanceof AiUnavailable) return /limit|budget|ceiling/i.test(e.message) ? 'budget' : 'ai_off';
  return 'failed';
}

/**
 * Stories still open as candidates that repeat a story the desk already handled on an earlier day — published, in
 * review, scheduled or REJECTED — are set aside as duplicates (pointing at the earlier story) before any AI call is made
 * for them. Same canonical address, or strongly overlapping headlines (the rule of stages.ts markRepeats, which looks
 * only 7 days back and not at rejected stories).
 */
export async function setAsideRepeats(db: Db, lookbackDays = WINDOW_DEFAULTS.lookbackDays) {
  const cands = (await db.query<{ id: string; headline: string | null; en: string | null }>(`SELECT id, headline, assessment->>'headline_en' AS en FROM news_stories
    WHERE status IN ('discovered','assessed') AND filter_reason IS NULL AND first_seen_at > now() - interval '5 days'`)).rows;
  if (!cands.length) return 0;
  const prev = (await db.query<{ id: string; headline: string | null; en: string | null; titles: string[] | null; urls: string[] | null }>(`SELECT s.id, s.headline, s.assessment->>'headline_en' AS en,
      (SELECT array_agg(i.title) FROM news_items i WHERE i.story_id = s.id) AS titles, (SELECT array_agg(i.url) FROM news_items i WHERE i.story_id = s.id) AS urls
    FROM news_stories s WHERE s.status IN ('published','scheduled','approved','awaiting_verification','generated','rejected','archived')
      AND coalesce(s.published_at, s.updated_at) > now() - make_interval(days => $1)`, [lookbackDays])).rows
    .map((p) => ({ id: p.id, heads: [p.headline, p.en, ...(p.titles ?? [])].filter(Boolean).map((t) => tokens(t!)), urls: new Set(p.urls ?? []) }));
  if (!prev.length) return 0;
  let n = 0;
  for (const c of cands) {
    const items = (await db.query<{ title: string; url: string }>(`SELECT title, url FROM news_items WHERE story_id = $1`, [c.id])).rows;
    const mine = [c.headline, c.en, ...items.map((i) => i.title)].filter(Boolean).map((t) => tokens(t!));
    const hit = prev.find((p) => p.id !== c.id && (items.some((i) => p.urls.has(i.url)) || mine.some((m) => p.heads.some((h) => similarity(m, h) >= 0.6))));
    if (!hit) continue;
    const r = await db.query(`UPDATE news_stories SET status = 'duplicate', duplicate_of = $2, reject_reason = coalesce(reject_reason, 'repeats an earlier story (daily window)'), updated_at = now()
      WHERE id = $1 AND status IN ('discovered','assessed') RETURNING id`, [c.id, hit.id]);
    n += r.rows.length;
  }
  return n;
}

/** Settings for selection inside the window: the day's limit is a hard maximum (no breaking-news extras above five). */
export function windowSelection(s: NewsSettings, limit: number): NewsSettings {
  const cap = Math.max(0, Math.min(DAILY_MAX, limit));
  return { ...s, edition: { target: Math.min(cap, s.edition.target), max: cap, breakingMax: 0 } };
}

export interface WindowOptions {
  fetcher?: Fetcher;
  /** The clock (tests). */
  now?: Date;
  /** Started by a person (admin "run today's window now"): the configured hour is not waited for; still once a day. */
  manual?: boolean;
  by?: string;
  /** How the server treats a missing master control (AI_START_PAUSED); paused when unknown. */
  startPaused?: boolean;
}
export type WindowResult =
  | { status: 'waiting'; until: string }
  | { status: 'already_ran'; day: string; run: DailyRun }
  | { status: 'skipped' | 'completed' | 'failed'; day: string; run: DailyRun };

export interface DailyRun {
  day: string; status: string; window_label: string; started_at: string; finished_at: string | null; triggered_by: string; target: number; produced: number; held: number;
  selected: number; assessed: number; candidates: number; duplicates: number; source_failures: number; shortfall: Shortfall[]; reason: string | null; ai_calls: number;
  cost_usd: number; budget_usd: number | null; stories: string[]; detail: Record<string, unknown>;
}
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
export const runOut = (r: any): DailyRun => ({ ...r, day: typeof r.day === 'string' ? r.day.slice(0, 10) : iso(r.day)!.slice(0, 10), started_at: iso(r.started_at)!, finished_at: iso(r.finished_at),
  cost_usd: Number(r.cost_usd ?? 0), budget_usd: r.budget_usd == null ? null : Number(r.budget_usd), shortfall: r.shortfall ?? [], stories: r.stories ?? [] });

export async function dailyRuns(db: Db, limit = 30): Promise<DailyRun[]> {
  // A window that never reported back (the process stopped) is shown as failed after three hours.
  return (await db.query<any>(`SELECT *, CASE WHEN status = 'running' AND started_at < now() - interval '3 hours' THEN 'failed' ELSE status END AS status
    FROM news_daily_runs ORDER BY day DESC LIMIT $1`, [limit])).rows.map(runOut);
}

/** The reason line for the admin page, from the shortfall codes. */
export function reasonText(produced: number, target: number, codes: Shortfall[], aiOff: string | null) {
  if (aiOff) return `${aiOff}. No articles were written.`;
  if (produced >= target) return null;
  const parts = codes.map((c) => SHORTFALL_TEXT[c]);
  return `${produced} of ${target}: ${parts.length ? parts.join('; ') : SHORTFALL_TEXT.not_enough_verified}.`;
}

/**
 * Mode A: the day's one AI window. Called by the worker (job `news-daily`, see docs/NEWS-DAILY.md "Hand-offs to
 * worker.ts") every few minutes; before the configured time it only answers "waiting", afterwards it claims the day once.
 */
export async function runDailyNewsWindow(db: Db, ai: Ai | null, opts: WindowOptions = {}): Promise<WindowResult> {
  const now = opts.now ?? new Date();
  const w = await windowSettings(db);
  const day = dayOf(now);
  const at = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), w.hour, w.minute));
  const existing = (await db.query<any>(`SELECT * FROM news_daily_runs WHERE day = $1`, [day])).rows[0];
  if (existing) return { status: 'already_ran', day, run: runOut(existing) };
  if (!opts.manual && now < at) return { status: 'waiting', until: at.toISOString() };

  // 1. claim the day (one window a day, also against two workers at once)
  const target = Math.min(DAILY_MAX, w.maxArticles);
  const claimed = (await db.query<any>(`INSERT INTO news_daily_runs (day, window_label, triggered_by, target, started_at) VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (day) DO NOTHING RETURNING *`, [day, opts.manual ? `${windowLabel(w)} (started by hand)` : windowLabel(w), opts.by ?? 'scheduler', target, now.toISOString()])).rows[0];
  if (!claimed) return { status: 'already_ran', day, run: runOut((await db.query<any>(`SELECT * FROM news_daily_runs WHERE day = $1`, [day])).rows[0]) };
  const t0 = new Date();   // ai_runs are stamped with the database clock: count the window's calls from here

  const finish = async (status: 'completed' | 'skipped' | 'failed', f: Partial<DailyRun> & { shortfall: Shortfall[]; reason: string | null }) => {
    const cost = (await db.query<{ usd: string | null; n: number }>(`SELECT sum(cost_usd) AS usd, count(*)::int AS n FROM ai_runs WHERE task LIKE 'news.%' AND at >= $1`, [t0.toISOString()])).rows[0]!;
    const row = (await db.query<any>(`UPDATE news_daily_runs SET status = $2, finished_at = now(), produced = $3, held = $4, selected = $5, assessed = $6, candidates = $7, duplicates = $8,
        source_failures = $9, shortfall = $10, reason = $11, ai_calls = $12, cost_usd = $13, budget_usd = $14, stories = $15, detail = $16::jsonb WHERE day = $1 RETURNING *`,
      [day, status, f.produced ?? 0, f.held ?? 0, f.selected ?? 0, f.assessed ?? 0, f.candidates ?? 0, f.duplicates ?? 0, f.source_failures ?? 0, f.shortfall, f.reason, cost.n,
        Number(cost.usd ?? 0), f.budget_usd ?? null, f.stories ?? [], JSON.stringify(f.detail ?? {})])).rows[0];
    return { status, day, run: runOut(row) } as WindowResult;
  };

  // 1b. the daily "Top 5 in AI" digest (digest.ts): selected by written rules from the stories the crawler already
  //     clustered, with NO AI call, whether AI is on or off. It waits for an editor's approval (auto-publish is off).
  let digest: Record<string, unknown>;
  try { const d = await buildDailyDigest(db, { now, by: opts.manual ? (opts.by ?? 'by hand') : 'daily window' }); digest = { status: d.status, items: (d as any).picked ?? null, shortfall: d.digest.shortfall }; }
  catch (e) { digest = { error: (e as Error).message.slice(0, 200) }; }

  // 2. AI switched off: the day is recorded, nothing else runs, no AI call is attempted
  const off = await aiOffReason(db, ai, opts.startPaused ?? true);
  if (off || !ai) return finish('skipped', { shortfall: ['ai_off'], reason: reasonText(0, target, ['ai_off'], off ?? 'AI switched off'), detail: { digest } });

  try {
    const s = await newsSettings(db);
    const fetcher = opts.fetcher ?? fetch;
    const codes = new Set<Shortfall>();
    const detail: Record<string, unknown> = { digest };
    // What the window may spend at its start: the news daily limit left today and the daily-news share left this month.
    const spend = await newsSpend(db);
    const share = (await ledgerStatus(db)).shares.find((x) => x.key === 'dailyNews');
    const caps = [s.budget.dailyUsd != null ? Math.max(0, s.budget.dailyUsd - spend.dayUsd) : null, share ? share.remainingUsd : null].filter((x): x is number => x != null);
    const budgetUsd = caps.length ? Math.min(...caps) : null;

    // 3. free stages (the same as the frequent cycle; only the headline embeddings may call the gateway)
    detail.dates = await dateUndated(db, fetcher);
    detail.normalise = await normaliseItems(db, s.thresholds.maxAgeHours, ai).catch((e) => ({ error: (e as Error).message.slice(0, 200) }));
    detail.hub = await hubCandidates(db);
    detail.cluster = await clusterItems(db);
    detail.repeats7d = await markRepeats(db);
    detail.prescore = await preScoreStories(db, s.thresholds.preScore);

    // 4. repeats of earlier days, before any money is spent on them
    let duplicates = await setAsideRepeats(db, w.lookbackDays);

    // 5. assess
    let assessed = 0, stopped: 'budget' | 'ai_off' | null = null;
    try {
      const a = await assessStories(db, ai, s);
      assessed = a.assessed;
    } catch (e) {
      const k = classify(e);
      if (k === 'failed') detail.assessError = (e as Error).message.slice(0, 300);
      else { stopped = k; detail.assessRefused = (e as Error).message.slice(0, 300); }
    }
    duplicates += await setAsideRepeats(db, w.lookbackDays);   // English headlines from the assessment match better
    const candidates = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM news_stories WHERE status = 'assessed' AND editorial_score IS NOT NULL AND assessed_at > now() - interval '48 hours'`)).rows[0]!.n;

    // 6. select (at most five a day, counting what is already selected or published today)
    const sel = stopped ? { selected: [] as string[], alreadyToday: 0, candidates } : await selectStories(db, windowSelection(s, target), 'daily window');
    detail.alreadyToday = sel.alreadyToday;

    // 7. write, one story at a time; a budget refusal stops the window
    let produced = 0, held = 0, sourceFailures = 0;
    const written: string[] = [];
    const writeErrors: string[] = [];
    detail.writeErrors = writeErrors;
    for (const id of sel.selected) {
      if (stopped) break;
      await db.query(`UPDATE news_stories SET status = 'awaiting_generation' WHERE id = $1 AND status = 'selected'`, [id]);
      try {
        const r: any = await writeStory(db, ai, id, fetcher);
        written.push(id);
        const st = (await db.query<{ status: string; ok: boolean | null }>(`SELECT status, (quality->>'ok')::boolean AS ok FROM news_stories WHERE id = $1`, [id])).rows[0];
        if (!r.held && st?.ok === true && ['awaiting_verification', 'approved'].includes(st.status)) produced++;
        else held++;
      } catch (e) {
        const k = classify(e);
        if (k === 'failed') {
          if (/no sources|fetch|HTTP|robots|ENOTFOUND|ECONN/i.test((e as Error).message)) sourceFailures++;
          writeErrors.push((e as Error).message.slice(0, 200));
        } else { stopped = k; detail.writeRefused = (e as Error).message.slice(0, 300); }
      }
    }
    // Selections left unwritten (budget, or a failure) go back to the pool, so nothing is written outside the window.
    const back = await db.query(`UPDATE news_stories SET status = 'assessed', selected_at = NULL, selected_by = NULL, updated_at = now()
      WHERE id = ANY($1::uuid[]) AND status IN ('selected','awaiting_generation') RETURNING id`, [sel.selected]);
    detail.returnedToPool = back.rows.length;

    // 8. why fewer than the target
    if (stopped === 'budget') codes.add('budget');
    if (stopped === 'ai_off') codes.add('ai_off');
    if (produced < target) {
      if (duplicates > 0) codes.add('duplicates');
      if (sourceFailures > 0) codes.add('source_failures');
      else {
        const src = (await db.query<{ active: number; failing: number }>(`SELECT count(*)::int AS active,
            count(*) FILTER (WHERE last_status IS NOT NULL AND last_status NOT IN ('ok','not_modified'))::int AS failing FROM news_sources WHERE active AND ${NEWS_SOURCE_WHERE}`)).rows[0]!;
        detail.sources = src;
        if (src.active > 0 && src.failing / src.active >= 0.25) { codes.add('source_failures'); sourceFailures = src.failing; }
      }
      if (!stopped && (held > 0 || sel.selected.length + sel.alreadyToday < target)) codes.add('not_enough_verified');
      if (!codes.size) codes.add('not_enough_verified');
    }
    const shortfall = SHORTFALL.filter((c) => codes.has(c));
    return finish('completed', { produced, held, selected: sel.selected.length, assessed, candidates, duplicates, source_failures: sourceFailures, shortfall,
      reason: reasonText(produced, target, shortfall, null), budget_usd: budgetUsd, stories: written, detail });
  } catch (e) {
    return finish('failed', { shortfall: [], reason: `The window failed: ${(e as Error).message.slice(0, 300)}` });
  }
}
