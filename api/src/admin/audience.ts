// Audience (admin, editor): who uses the website and the app, week by week, and what they read.
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import type { AdminEnv } from './auth.js';

export function audienceAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  app.get('/', async (c) => {
    const rows = async (sql: string, p: unknown[] = []) => (await db.query<any>(sql, p)).rows;
    const one = async (sql: string, p: unknown[] = []) => (await rows(sql, p))[0];
    const weeks = await rows(`SELECT to_char(w, 'YYYY-MM-DD') AS week,
        (SELECT count(*)::int FROM visitors_weekly v WHERE v.week = w) AS visitors,
        (SELECT count(*)::int FROM visitors_weekly v WHERE v.week = w AND v.platform = 'app') AS app_visitors,
        (SELECT count(*)::int FROM page_views p WHERE p.at >= w AND p.at < w + interval '7 days') AS views,
        (SELECT count(*)::int FROM subscriptions s WHERE s.confirmed_at >= w AND s.confirmed_at < w + interval '7 days') AS new_subscribers,
        (SELECT count(*)::int FROM reports r WHERE r.submitted_on >= w::date AND r.submitted_on < (w + interval '7 days')::date) AS reports,
        (SELECT count(*)::int FROM experiment_responses e WHERE e.submitted_on >= w::date AND e.submitted_on < (w + interval '7 days')::date) AS responses
      FROM generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') w ORDER BY w`);
    const days = await rows(`SELECT to_char(d, 'YYYY-MM-DD') AS day, (SELECT count(*)::int FROM visitors_daily v WHERE v.day = d::date) AS visitors,
        (SELECT count(*)::int FROM page_views p WHERE p.at >= d AND p.at < d + interval '1 day') AS views
      FROM generate_series(date_trunc('day', now()) - interval '27 days', date_trunc('day', now()), interval '1 day') d ORDER BY d`);
    const since = `now() - interval '7 days'`;
    const topPages = await rows(`SELECT path AS k, count(*)::int AS n FROM page_views WHERE at > ${since} GROUP BY 1 ORDER BY 2 DESC LIMIT 12`);
    const topStories = await rows(`SELECT s.headline AS k, s.id, count(*)::int AS n FROM page_views p JOIN news_stories s ON s.id = p.story_id WHERE p.at > ${since} GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 8`);
    const referrers = await rows(`SELECT coalesce(referrer, 'Direct or unknown') AS k, count(*)::int AS n FROM page_views WHERE at > ${since} GROUP BY 1 ORDER BY 2 DESC LIMIT 10`);
    const devices = await rows(`SELECT device AS k, count(*)::int AS n FROM page_views WHERE at > ${since} GROUP BY 1 ORDER BY 2 DESC`);
    const platforms = await rows(`SELECT platform AS k, count(*)::int AS n FROM page_views WHERE at > ${since} GROUP BY 1 ORDER BY 2 DESC`);
    const totals = await one(`SELECT (SELECT count(*)::int FROM subscriptions WHERE status = 'confirmed') AS subscribers,
        (SELECT count(*)::int FROM subscriptions WHERE status = 'pending') AS pending,
        (SELECT count(*)::int FROM suppressions) AS unsubscribed,
        (SELECT count(*)::int FROM reports) AS reports, (SELECT count(*)::int FROM experiment_responses) AS responses,
        (SELECT count(*)::int FROM news_stories WHERE status = 'published') AS stories,
        (SELECT min(at) FROM page_views) AS counting_since`);
    return c.json({ weeks, days, topPages, topStories, referrers, devices, platforms, totals: { ...totals, counting_since: totals.counting_since ? new Date(totals.counting_since).toISOString() : null },
      // There is no paid plan. Free reader accounts exist (counts: GET /readers, Readers & API → Reader accounts).
      paid: { available: false, note: 'No paid plans exist yet. The Intelligence Hub subscription is not on sale (pre-launch). Free reader accounts are counted under Readers & API → Reader accounts.' } });
  });
  return app;
}
