// Reader accounts: the e-mail update for followed countries and topics.
//
// For each reader whose daily or weekly update is due, this collects what was PUBLISHED since their last update:
// AIPolicy News articles, Intelligence Hub records and Hub developments that match a country or topic they follow.
// One plain e-mail with titles and links to the public site; nothing is sent when there is nothing new. No AI is
// involved, and only published, public material can appear (the same conditions as the public API).
import type { Db } from '../db.js';
import type { Config } from '../config.js';
import type { Mailer } from '../mailer.js';
import { decrypt, hmac } from '../crypto.js';
import { log } from '../core/log.js';

/** Binds the encrypted address to its account, so it cannot be copied into another row. */
export const readerEmailAad = (userId: string) => `reader|${userId}|email`;
export const readerEmail = (cfg: Config, userId: string, enc: unknown) =>
  decrypt(cfg.reportKeys, Buffer.from(enc as Uint8Array), readerEmailAad(userId));
/** The same for the mobile number of an account that signs in by WhatsApp. */
export const readerPhoneAad = (userId: string) => `reader|${userId}|phone`;
export const readerPhone = (cfg: Config, userId: string, enc: unknown) =>
  decrypt(cfg.reportKeys, Buffer.from(enc as Uint8Array), readerPhoneAad(userId));

/** Token for the "stop these e-mails" link: derived (not stored), valid for this account only. */
export const alertsOffToken = (hashSecret: Buffer, userId: string) => `${userId}.${hmac(hashSecret, `reader-alerts-off|${userId}`)}`;

interface Item { title: string; url: string }
const MAX_PER_SECTION = 15;

/** Published items newer than `since` for the followed countries and topics. */
async function alertItems(db: Db, cfg: Config, countries: string[], topics: string[], since: Date | string, until: Date | string) {
  const base = cfg.publicSiteUrl.replace(/\/$/, '');
  const args = [countries, topics, since, until, MAX_PER_SECTION];
  const news = (await db.query<{ slug: string; headline: string }>(
    `SELECT s.slug, s.headline FROM news_stories s
      WHERE s.status = 'published' AND s.slug IS NOT NULL AND s.headline IS NOT NULL AND s.published_at > $3 AND s.published_at <= $4
        AND (s.jurisdictions && $1::text[] OR s.category = ANY($2::text[]))
      ORDER BY s.published_at DESC LIMIT $5`, args)).rows;
  const records = (await db.query<{ id: string; title: string }>(
    `SELECT r.id, r.title FROM intel_records r
      WHERE r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL AND r.published_at > $3 AND r.published_at <= $4
        AND (r.country = ANY($1::text[]) OR r.themes && $2::text[])
      ORDER BY r.published_at DESC LIMIT $5`, args)).rows;
  // A development links to its record when that record is public, otherwise to the country's page.
  const developments = (await db.query<{ headline: string; record_id: string | null; slug: string | null }>(
    `SELECT d.headline, r.id AS record_id, c.slug FROM intel_developments d
       LEFT JOIN intel_records r ON r.id = d.record_id AND r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL
       LEFT JOIN countries c ON c.code = d.country
      WHERE d.state = 'published' AND d.published_at > $3 AND d.published_at <= $4
        AND (d.country = ANY($1::text[]) OR r.themes && $2::text[])
      ORDER BY d.published_at DESC LIMIT $5`, args)).rows;
  return {
    news: news.map((n): Item => ({ title: n.headline, url: `${base}/news/${n.slug}/` })),
    records: records.map((r): Item => ({ title: r.title, url: `${base}/intelligence-hub/record/?id=${r.id}` })),
    developments: developments.map((d): Item => ({
      title: d.headline,
      url: d.record_id ? `${base}/intelligence-hub/record/?id=${d.record_id}` : d.slug ? `${base}/intelligence-hub/countries/${d.slug}/` : `${base}/intelligence-hub/developments/`,
    })),
  };
}

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
const section = (title: string, items: Item[]) => (items.length ? `${title}\n${items.map((i) => `- ${oneLine(i.title)}\n  ${i.url}`).join('\n')}\n\n` : '');

export async function sendReaderAlerts(db: Db, mail: Mailer, cfg: Config, limit = 200) {
  // Housekeeping for sign-in: links and sessions that have expired are of no further use.
  await db.query(`DELETE FROM reader_login_tokens WHERE expires_at < now() - interval '1 day'`);
  await db.query(`DELETE FROM reader_sessions WHERE expires_at < now()`);
  await db.query(`DELETE FROM reader_phone_codes WHERE expires_at < now() - interval '1 day'`);

  const base = cfg.publicSiteUrl.replace(/\/$/, '');
  const now = (await db.query<{ now: string }>('SELECT now() AS now')).rows[0]!.now;
  const due = (await db.query<{ id: string; email_enc: unknown; alert_frequency: string; alert_checked_at: string }>(
    `SELECT u.id, u.email_enc, u.alert_frequency, u.alert_checked_at FROM reader_users u
      WHERE u.deleted_at IS NULL AND u.alert_frequency <> 'off' AND u.email_enc IS NOT NULL   -- an account opened by WhatsApp alone has no address to write to
        AND u.alert_checked_at <= now() - CASE u.alert_frequency WHEN 'daily' THEN interval '1 day' ELSE interval '7 days' END
        AND EXISTS (SELECT 1 FROM reader_follows f WHERE f.user_id = u.id)
      ORDER BY u.alert_checked_at LIMIT $1`, [limit])).rows;

  let sent = 0, failed = 0;
  for (const u of due) {
    const follows = (await db.query<{ kind: string; ref: string }>('SELECT kind, ref FROM reader_follows WHERE user_id = $1', [u.id])).rows;
    const countries = follows.filter((f) => f.kind === 'country').map((f) => f.ref);
    const topics = follows.filter((f) => f.kind === 'topic').map((f) => f.ref);
    const found = await alertItems(db, cfg, countries, topics, u.alert_checked_at, now);
    const items = found.news.length + found.records.length + found.developments.length;
    if (items) {
      const off = `${base}/account/?alerts_off=${alertsOffToken(cfg.hashSecret, u.id)}`;
      const text = `New on aipolicy for the countries and topics you follow (${u.alert_frequency} update).\n\n`
        + section('AI Policy News', found.news)
        + section('Intelligence Hub: new records', found.records)
        + section('Intelligence Hub: developments', found.developments)
        + `Change what you follow or how often we write: ${base}/account/\nStop these e-mails: ${off}\n`;
      try {
        await mail({
          to: readerEmail(cfg, u.id, u.email_enc),
          subject: `aipolicy: ${items} new ${items === 1 ? 'item' : 'items'} for what you follow`,
          text,
          headers: { 'List-Unsubscribe': `<${cfg.publicApiUrl}/v1/account/alerts-off?token=${alertsOffToken(cfg.hashSecret, u.id)}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
        });
      } catch (e) {
        failed++;   // tried again at the next run; the address is never logged
        log('error', 'reader alert not sent', { component: 'reader-alerts', error: (e as Error).name });
        continue;
      }
      await db.query('INSERT INTO reader_alert_log (user_id, items) VALUES ($1, $2)', [u.id, items]);
      sent++;
    }
    // Move the mark forward whether or not there was news, so nothing is ever listed twice.
    await db.query('UPDATE reader_users SET alert_checked_at = $2 WHERE id = $1', [u.id, now]);
  }
  return { due: due.length, sent, failed };
}
