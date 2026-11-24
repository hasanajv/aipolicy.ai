// Readers & API → Reader accounts (finishing package item 6, 24 Nov 2026): the free reader accounts of the website and
// the app, in COUNTS ONLY. Mounted at /admin/api/readers; area `audience` (Super Administrators, Administrators,
// Editors), ROUTE_CAPABILITIES row /readers. Read-only.
//
//   GET /readers   accounts (open, closed, with an e-mail address, with a phone number, new and signed in within 30 days,
//                  signed in now), sign-ups per week (12 weeks), update e-mails (frequency, sent in 30 days), followed
//                  countries and topics (top 10, with how many readers follow each), saved items by kind, bulk downloads in
//                  30 days by database and format, research assistant saved sessions.
//
// Privacy: addresses and numbers are stored encrypted (migrations 026, 040) and are never read here; no row is listed per
// reader and nothing allows staff to act as a reader. Self-service deletion removes an account at once (ON DELETE CASCADE).
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import type { AdminEnv } from './auth.js';

export function readersAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  app.get('/', async (c) => {
    const rows = async (sql: string) => (await db.query<any>(sql)).rows;
    const [a] = await rows(`SELECT
        count(*) FILTER (WHERE deleted_at IS NULL)::int AS open,
        count(*) FILTER (WHERE deleted_at IS NOT NULL)::int AS closed,
        count(*) FILTER (WHERE deleted_at IS NULL AND email_hash IS NOT NULL)::int AS with_email,
        count(*) FILTER (WHERE deleted_at IS NULL AND phone_hash IS NOT NULL)::int AS with_phone,
        count(*) FILTER (WHERE deleted_at IS NULL AND email_hash IS NOT NULL AND phone_hash IS NOT NULL)::int AS with_both,
        count(*) FILTER (WHERE deleted_at IS NULL AND created_at > now() - interval '30 days')::int AS new_30d,
        count(*) FILTER (WHERE deleted_at IS NULL AND last_login_at > now() - interval '30 days')::int AS signed_in_30d,
        min(created_at) AS first_at
      FROM reader_users`);
    const [live] = await rows(`SELECT count(DISTINCT user_id)::int AS n FROM reader_sessions WHERE expires_at > now()`);
    const weeks = await rows(`SELECT to_char(w, 'YYYY-MM-DD') AS week, (SELECT count(*)::int FROM reader_users u WHERE u.created_at >= w AND u.created_at < w + interval '7 days') AS n
      FROM generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') w ORDER BY w`);
    const frequency = await rows(`SELECT alert_frequency AS k, count(*)::int AS n FROM reader_users WHERE deleted_at IS NULL GROUP BY 1 ORDER BY 2 DESC`);
    const [sent] = await rows(`SELECT count(*)::int AS emails, count(DISTINCT user_id)::int AS readers FROM reader_alert_log WHERE sent_at > now() - interval '30 days'`);
    const follows = await rows(`SELECT kind, ref AS k, count(*)::int AS n FROM reader_follows GROUP BY 1, 2 ORDER BY 3 DESC, 2 LIMIT 20`);
    const [followers] = await rows(`SELECT count(DISTINCT user_id)::int AS n FROM reader_follows`);
    const saved = await rows(`SELECT kind AS k, count(*)::int AS n FROM reader_saved GROUP BY 1 ORDER BY 2 DESC`);
    const downloads = await rows(`SELECT database, format, count(*)::int AS n, count(DISTINCT user_id)::int AS readers FROM reader_downloads WHERE downloaded_at > now() - interval '30 days' GROUP BY 1, 2 ORDER BY 3 DESC, 1, 2`);
    const [dlReaders] = await rows(`SELECT count(DISTINCT user_id)::int AS n FROM reader_downloads WHERE downloaded_at > now() - interval '30 days'`);
    const [ra] = await rows(`SELECT count(*)::int AS n, count(DISTINCT user_id)::int AS readers FROM ra_sessions`);
    return c.json({
      accounts: { ...a, first_at: a.first_at ? new Date(a.first_at).toISOString() : null, signed_in_now: live.n },
      weeks,
      updates: { frequency, sent_30d: sent.emails, readers_sent_30d: sent.readers },
      follows: { readers: followers.n, countries: follows.filter((f) => f.kind === 'country').slice(0, 10).map(({ k, n }) => ({ k, n })), topics: follows.filter((f) => f.kind === 'topic').slice(0, 10).map(({ k, n }) => ({ k, n })) },
      saved,
      downloads: { days: 30, total: downloads.reduce((t, r) => t + r.n, 0), readers: dlReaders.n, rows: downloads },
      research_assistant: { saved_sessions: ra.n, readers: ra.readers },
      privacy: 'Counts only. Addresses and phone numbers are stored encrypted and are never shown here; nobody on the team can see who a reader is or sign in as one.',
    });
  });
  return app;
}
