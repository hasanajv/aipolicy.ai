// Web push for the website and the installed app: opt-in on the device, no account. Two topics: "breaking"
// (stories marked breaking) and "briefing" (the Daily Briefing). Keys from VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY /
// VAPID_SUBJECT; without them push is reported as not configured and nothing is sent.
import webpush from 'web-push';
import type { Db } from '../db.js';

export const pushConfigured = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT);
export const TOPICS = ['breaking', 'briefing'] as const;

export async function subscribe(db: Db, sub: { endpoint: string; keys: { p256dh: string; auth: string } }, topics: string[], platform: 'web' | 'app') {
  const t = topics.filter((x) => (TOPICS as readonly string[]).includes(x));
  await db.query(`INSERT INTO push_subscriptions (endpoint, keys, topics, platform) VALUES ($1,$2::jsonb,$3,$4)
    ON CONFLICT (endpoint) DO UPDATE SET keys = EXCLUDED.keys, topics = EXCLUDED.topics, failures = 0`, [sub.endpoint, JSON.stringify(sub.keys), t.length ? t : ['breaking'], platform]);
}
export const unsubscribe = (db: Db, endpoint: string) => db.query(`DELETE FROM push_subscriptions WHERE endpoint = $1`, [endpoint]);

/** Sends a notification to every device subscribed to `topic`. Expired subscriptions (404/410) are removed. */
export async function notify(db: Db, topic: string, payload: { title: string; body: string; url: string; storyId?: string }, by: string) {
  if (!pushConfigured()) return { configured: false, sent: 0, failed: 0 };
  webpush.setVapidDetails(process.env.VAPID_SUBJECT!, process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  const subs = (await db.query<{ id: number; endpoint: string; keys: any }>(`SELECT id, endpoint, keys FROM push_subscriptions WHERE $1 = ANY(topics)`, [topic])).rows;
  let sent = 0, failed = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload), { TTL: 6 * 3600 });
      sent++;
      await db.query(`UPDATE push_subscriptions SET last_sent_at = now(), failures = 0 WHERE id = $1`, [s.id]);
    } catch (e: any) {
      failed++;
      if (e?.statusCode === 404 || e?.statusCode === 410) await db.query(`DELETE FROM push_subscriptions WHERE id = $1`, [s.id]);
      else await db.query(`UPDATE push_subscriptions SET failures = failures + 1 WHERE id = $1`, [s.id]);
    }
  }
  await db.query(`INSERT INTO push_sends (story_id, topic, title, sent, failed, sent_by) VALUES ($1,$2,$3,$4,$5,$6)`, [payload.storyId ?? null, topic, payload.title.slice(0, 200), sent, failed, by]);
  return { configured: true, sent, failed };
}
