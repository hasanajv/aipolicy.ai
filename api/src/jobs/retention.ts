// Retention schedule. Run daily (cron / scheduled job): npm run purge
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { correctionsRetention } from '../modules/corrections/store.js';

export async function runRetention(db: Db) {
  const q = async (sql: string) => (await db.query(sql)).rows.length;
  return {
    // Reports past their retention date: keep the coded research fields, destroy narrative and free text.
    reportsRedacted: await q(`UPDATE reports SET story_enc = NULL, notes_enc = NULL, org_enc = NULL, system_enc = NULL,
        link_enc = NULL, contact_enc = NULL, story_fingerprint = NULL, org_key = NULL, redacted_at = now() WHERE expires_on <= current_date AND redacted_at IS NULL RETURNING id`),
    // The analyst's summary and the inbox go with the narrative.
    summariesDeleted: await q(`UPDATE report_coding c SET summary_enc = NULL FROM reports r WHERE c.report_id = r.id
        AND r.redacted_at IS NOT NULL AND c.summary_enc IS NOT NULL RETURNING c.report_id`),
    // Internal notes can describe the person; they go with the narrative (status changes and their reasons stay as the record of handling).
    notesDeleted: await q(`DELETE FROM report_events e USING reports r WHERE e.report_id = r.id AND r.redacted_at IS NOT NULL AND e.action = 'note' RETURNING e.id`),
    messagesDeleted: await q(`DELETE FROM report_messages m USING reports r WHERE m.report_id = r.id
        AND r.redacted_at IS NOT NULL RETURNING m.id`),
    rateLimitRowsDeleted: await q(`DELETE FROM rate_limits WHERE window_start < now() - interval '24 hours' RETURNING bucket`),
    idempotencyKeysDeleted: await q(`DELETE FROM idempotency_keys WHERE created_at < now() - interval '24 hours' RETURNING key_hash`),
    unconfirmedSubscriptionsDeleted: await q(`DELETE FROM subscriptions WHERE status = 'pending'
        AND created_at < now() - interval '7 days' RETURNING id`),
    // M7.5 correction requests: contact details 90 days after a decision (36 months if never decided), spam emptied after 30 days.
    ...(await correctionsRetention(db)),
    contactEnquiriesDeleted: await q(`DELETE FROM contact_enquiries WHERE created_at < now() - interval '36 months' RETURNING id`),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const db = await openDb(loadConfig().databaseUrl);
  console.log(await runRetention(db));
  await db.close();
}
