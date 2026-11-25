// aipolicy Monthly in the worker (job "weekly", name kept so its pause and history stay): the automatic draft after each
// finished monthly update run (monthly.ts), the optional preparation on a fixed day of the month, the admin panel's
// queued requests (prepare, select, rewrite a section, draft again), and sending approved editions whose time has come.
// Sending always needs the existing version-bound approval: given by a person, or — for an automatic draft whose review
// window has passed — by the owner's standing decision of 25 Nov 2026 (auto-send.ts).
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import type { Mailer } from '../mailer.js';
import type { Config } from '../config.js';
import { createEdition, prepare, sendEdition, approvalHolds, notifyAdmins, renderPdfFor } from './editions.js';
import { regenerateSection, SECTION_IDS } from './generate.js';
import { weeklySettings } from './settings.js';
import { autoDraftAfterRuns, draftMonthly, monthDayDue, runsWaitingForApprovals } from './monthly.js';
import { autoSendTick, registerAutoSend } from './auto-send.js';

/** True on the live server while no e-mail service is set up (SMTP_URL): the mailer then sends nothing. */
export const noMailService = (cfg: Pick<Config, 'env' | 'mail'>) => cfg.env === 'production' && !cfg.mail.smtpUrl;
export const NO_MAIL_MESSAGE = 'Not sent: no e-mail service is set up on the server yet (SMTP_URL, launch checklist phase 6). The edition stays approved; schedule it again once e-mail works.';

export async function weeklyTick(db: Db, ai: Ai | null, mail: Mailer, cfg: Config, now = new Date()) {
  const out: Record<string, unknown> = {};
  const s = await weeklySettings(db);
  // 1. The automatic draft after a finished monthly update run.
  const auto = await autoDraftAfterRuns(db);
  if (auto) out.autoDraft = auto;
  // 1b. The optional calendar preparation (a day of the month; off by default).
  // (on the calendar day too, the draft waits while the owner still has databases of a finished update to decide)
  const p = await monthDayDue(db, now);
  if (p && !(await runsWaitingForApprovals(db)).length) {
    const id = await createEdition(db, 'schedule', { start: p.start, end: p.end, cadence: 'monthly' });
    await db.query(`UPDATE newsletter_editions SET request = 'regenerate', request_by = 'schedule', requested_at = now() WHERE id = $1`, [id]);
    out.created = id;
  }
  // 2. Requests from the admin panel (and the one above), oldest first.
  const reqs = (await db.query<any>(`SELECT id, request, request_arg, request_by, cadence FROM newsletter_editions WHERE request IS NOT NULL ORDER BY requested_at LIMIT 3`)).rows;
  for (const r of reqs) {
    await db.query(`UPDATE newsletter_editions SET request = NULL, last_error = NULL WHERE id = $1`, [r.id]);
    try {
      // A monthly edition is drafted by the template while AI is paused, by the AI path when AI is on (draftMonthly).
      if (r.request === 'regenerate' || (r.request === 'prepare' && r.cadence === 'monthly')) {
        out[r.id] = await draftMonthly(db, ai, r.id, cfg, r.request_by ?? 'schedule');
        // An automatic draft (after a monthly update, or the calendar day) is sent automatically after its review window.
        if (/^(monthly update #\d+|schedule)$/.test(r.request_by ?? 'schedule')) {
          const run = (await db.query<{ mu_run_id: string | null }>(`SELECT mu_run_id FROM newsletter_editions WHERE id = $1`, [r.id])).rows[0]?.mu_run_id;
          await registerAutoSend(db, r.id, run == null ? null : Number(run));
        }
        if (s.schedule.notify) await notifyAdmins(db, mail, cfg, r.id);
      } else if (r.request === 'prepare' || r.request === 'select') {
        out[r.id] = await prepare(db, ai, r.id, cfg, r.request_by ?? 'schedule', { generate: r.request === 'prepare' });
        if (r.request === 'prepare' && s.schedule.notify) await notifyAdmins(db, mail, cfg, r.id);
      } else if (r.request === 'section' && ai && SECTION_IDS.includes(r.request_arg?.section)) {
        out[r.id] = await regenerateSection(db, ai, r.id, r.request_arg.section, String(r.request_arg.instruction ?? 'Rewrite this section'), r.request_by ?? 'editor');
        await renderPdfFor(db, r.id, cfg);
      }
    } catch (e) {
      await db.query(`UPDATE newsletter_editions SET last_error = $2 WHERE id = $1`, [r.id, (e as Error).message.slice(0, 500)]);
      out[r.id] = { error: (e as Error).message };
    }
  }
  // 3. Sending: approved and due, and the approval still covers the content (otherwise it is held back, with a reason).
  const due = (await db.query<{ id: string }>(`SELECT id FROM newsletter_editions WHERE (status = 'scheduled' AND scheduled_for <= now()) OR status = 'sending'`)).rows;
  for (const d of due) {
    if (!(await approvalHolds(db, d.id))) {
      await db.query(`UPDATE newsletter_editions SET status = 'awaiting_approval', scheduled_for = NULL, last_error = 'Held back: the content changed after approval. Approve the current version to send it.' WHERE id = $1 AND status = 'scheduled'`, [d.id]);
      continue;
    }
    // No e-mail service on the live server: sending would "succeed" without a single e-mail leaving, and the edition
    // would be recorded as distributed and shown in the public archive. Hold it instead, with the reason.
    if (noMailService(cfg)) {
      await db.query(`UPDATE newsletter_editions SET status = 'approved', scheduled_for = NULL, send_lease_until = NULL, last_error = $2 WHERE id = $1 AND status IN ('scheduled','sending')`, [d.id, NO_MAIL_MESSAGE]);
      out[`held:${d.id}`] = 'no e-mail service configured';
      continue;
    }
    out[`sent:${d.id}`] = await sendEdition(db, mail, cfg, d.id);
  }
  // 4. The automatic send (owner decision of 25 Nov 2026), after the review window, at the configured send time.
  const sentAuto = await autoSendTick(db, mail, cfg, now);
  if (Object.keys(sentAuto).length) out.autoSend = sentAuto;
  return out;
}
