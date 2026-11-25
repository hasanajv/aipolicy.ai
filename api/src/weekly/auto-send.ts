// aipolicy Monthly, sent automatically (owner decision of 25 Nov 2026: "make sure it is 100% automated with monthly
// updates that occur within the databases and news section in this platform"; migration 265; docs/AIPOLICY-MONTHLY.md
// §0.5).
//
//   1. A monthly update finishes and the owner has decided every database of it (monthly.ts autoDraftAfterRuns), or the
//      calendar day comes with no decision outstanding: the edition is drafted from PUBLISHED records and the month's
//      PUBLISHED AI Policy News articles (template, no AI while AI is off) and checked (the existing checks and public gate).
//   2. registerAutoSend: the draft gets a row here; the review window starts (schedule.reviewHours, default 48 hours).
//   3. autoSendTick (worker, every minute): when the window has passed and the send time has come (schedule.sendAt UTC, on
//      schedule.sendDay if set), the CURRENT version is approved by the existing approval function (blocking checks,
//      records needing approval, the public gate) on the owner's standing decision, and sent with the existing sender
//      (the public gate again; confirmed subscribers only; unsubscribe headers).
//   The owner can pause, resume or cancel during the window (admin/weekly.ts); "Send automatically" can be switched off.
//   Never sent without an e-mail service: the row is held with the reason, a log line is written and the admin shows the
//   notice (Newsletter page and Home). Nothing unpublished can be included: the draft lists published items only, and the
//   public gate runs at approval and again right before sending.
import type { Db } from '../db.js';
import type { Mailer } from '../mailer.js';
import type { Config } from '../config.js';
import { log } from '../core/log.js';
import { approve, sendEdition } from './editions.js';
import { weeklySettings, type WeeklySettings } from './settings.js';

import { AUTO_APPROVER } from './render.js';
/** Who the automatic approval is recorded as (never a person's review). */
export { AUTO_APPROVER };
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

/** When an edition drafted at `draftedAt` is sent: the first send time at or after the end of the review window. */
export function dueAt(draftedAt: Date | string, s: Pick<WeeklySettings['schedule'], 'reviewHours' | 'sendAt' | 'sendDay'>): Date {
  const start = new Date(new Date(draftedAt).getTime() + s.reviewHours * 3_600_000);
  const [h, m] = (s.sendAt || '08:00').split(':').map(Number);
  const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate(), h!, m!));
  if (d < start) d.setUTCDate(d.getUTCDate() + 1);
  if (s.sendDay) for (let i = 0; i < 62 && d.getUTCDate() !== s.sendDay; i++) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}

/** The draft is ready: its review window starts now (once per edition). */
export async function registerAutoSend(db: Db, editionId: string, runId: number | null) {
  await db.query(`INSERT INTO newsletter_auto_sends (edition_id, run_id) VALUES ($1, $2) ON CONFLICT (edition_id) DO NOTHING`, [editionId, runId]);
}

/** The automatic sending of one edition, for the admin (state, countdown, what the owner can do). */
export async function autoSendState(db: Db, editionId: string, s?: WeeklySettings) {
  const r = (await db.query<any>(`SELECT a.*, e.status AS edition_status, e.block_reason, e.current_version FROM newsletter_auto_sends a JOIN newsletter_editions e ON e.id = a.edition_id WHERE a.edition_id = $1`, [editionId])).rows[0];
  if (!r) return null;
  const sch = (s ?? await weeklySettings(db)).schedule;
  const due = dueAt(r.drafted_at, sch);
  return { edition_id: editionId, run_id: r.run_id == null ? null : Number(r.run_id), state: r.state as string, drafted_at: iso(r.drafted_at), review_until: iso(new Date(new Date(r.drafted_at).getTime() + sch.reviewHours * 3_600_000)),
    due_at: due.toISOString(), auto_send_on: sch.autoSend, note: r.note, changed_by: r.changed_by, changed_at: iso(r.changed_at), sent_at: iso(r.sent_at), outcome: r.outcome ?? {},
    edition_status: r.edition_status, version: r.current_version };
}

/** The next automatic send (the newest waiting, paused or held row), for the newsletter page and Home. */
export async function nextAutoSend(db: Db) {
  const r = (await db.query<{ edition_id: string }>(`SELECT edition_id FROM newsletter_auto_sends WHERE state IN ('waiting','paused','held') ORDER BY drafted_at DESC LIMIT 1`)).rows[0];
  return r ? autoSendState(db, r.edition_id) : null;
}

export class AutoSendError extends Error { constructor(public code: string, message: string) { super(message); } }

/** The owner's controls during the review window: pause, resume (also after a hold, once the cause is fixed) or cancel. */
export async function changeAutoSend(db: Db, editionId: string, action: 'pause' | 'resume' | 'cancel', by: string, note: string | null) {
  const cur = (await db.query<{ state: string }>(`SELECT state FROM newsletter_auto_sends WHERE edition_id = $1`, [editionId])).rows[0];
  if (!cur) throw new AutoSendError('not_found', 'This edition is not sent automatically.');
  const from: Record<string, string[]> = { pause: ['waiting'], resume: ['paused', 'held'], cancel: ['waiting', 'paused', 'held'] };
  if (!from[action]!.includes(cur.state)) throw new AutoSendError('wrong_state', `The automatic send is ${cur.state}: it cannot be ${action === 'pause' ? 'paused' : action === 'resume' ? 'resumed' : 'cancelled'} now.`);
  const to = action === 'pause' ? 'paused' : action === 'resume' ? 'waiting' : 'cancelled';
  await db.query(`UPDATE newsletter_auto_sends SET state = $2, note = $3, changed_by = $4, changed_at = now() WHERE edition_id = $1`, [editionId, to, note, by]);
  return autoSendState(db, editionId);
}

async function hold(db: Db, editionId: string, note: string, outcome: Record<string, unknown> = {}) {
  await db.query(`UPDATE newsletter_auto_sends SET state = 'held', note = $2, changed_by = 'automatic send', changed_at = now(), outcome = $3::jsonb WHERE edition_id = $1`, [editionId, note.slice(0, 600), JSON.stringify(outcome)]);
  log('warn', 'aipolicy Monthly: automatic send held', { component: 'newsletter', edition: editionId, reason: note.slice(0, 200) });
}

/** Worker step: send the editions whose review window has passed and whose send time has come. */
export async function autoSendTick(db: Db, mail: Mailer, cfg: Config, now = new Date()) {
  const s = await weeklySettings(db);
  const rows = (await db.query<any>(`SELECT a.edition_id, a.drafted_at, e.status, e.current_version, e.block_reason FROM newsletter_auto_sends a JOIN newsletter_editions e ON e.id = a.edition_id WHERE a.state = 'waiting' ORDER BY a.drafted_at`)).rows;
  const out: Record<string, unknown> = {};
  for (const r of rows) {
    const id = r.edition_id as string;
    if (r.status === 'distributed') { await db.query(`UPDATE newsletter_auto_sends SET state = 'sent', sent_at = coalesce(sent_at, now()), note = 'Sent (by a person or earlier).' WHERE edition_id = $1`, [id]); continue; }
    if (r.status === 'archived') { await db.query(`UPDATE newsletter_auto_sends SET state = 'cancelled', note = 'The edition was archived.', changed_by = 'automatic send', changed_at = now() WHERE edition_id = $1`, [id]); continue; }
    if (!s.schedule.autoSend) continue;   // switched off: the edition waits for a manual approval
    if (now < dueAt(r.drafted_at, s.schedule)) continue;
    if (!cfg.mail?.smtpUrl) {
      await hold(db, id, 'Not sent automatically: no e-mail service is set up on the server (SMTP_URL). Nothing was sent. Once e-mail works, press "Send automatically again" or approve and send it yourself.', { reason: 'no_mail_service' });
      out[id] = 'held: no e-mail service'; continue;
    }
    if (['sending', 'scheduled'].includes(r.status)) continue;   // a person scheduled it; the normal sender takes it
    if (!['awaiting_approval', 'approved'].includes(r.status)) {
      await hold(db, id, `Not sent automatically: the edition is ${String(r.status).replace(/_/g, ' ')}${r.block_reason ? ` (${r.block_reason})` : ''}. Open it, fix it, then press "Send automatically again".`, { reason: r.status });
      out[id] = `held: ${r.status}`; continue;
    }
    try {
      if (r.status === 'awaiting_approval') await approve(db, id, Number(r.current_version), AUTO_APPROVER);
      const sent = await sendEdition(db, mail, cfg, id);
      await db.query(`UPDATE newsletter_auto_sends SET state = 'sent', sent_at = now(), note = $2, outcome = $3::jsonb WHERE edition_id = $1`,
        [id, `Sent automatically to ${sent.total} confirmed subscriber${sent.total === 1 ? '' : 's'}${sent.retrying ? ` (${sent.retrying} to retry)` : ''}.`, JSON.stringify(sent)]);
      log('info', 'aipolicy Monthly: sent automatically', { component: 'newsletter', edition: id, total: sent.total });
      out[id] = sent;
    } catch (e: any) {
      await hold(db, id, `Not sent automatically: ${e.message}`.slice(0, 600), { reason: e.code ?? 'failed' });
      out[id] = `held: ${e.code ?? e.message}`;
    }
  }
  return out;
}
