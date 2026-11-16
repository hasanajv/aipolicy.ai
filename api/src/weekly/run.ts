// AIPolicy Weekly in the worker: the weekly preparation (on the configured day and time), the admin panel's queued
// requests (prepare, select, rewrite a section), and sending approved editions whose time has come.
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import type { Mailer } from '../mailer.js';
import type { Config } from '../config.js';
import { createEdition, prepare, sendEdition, approvalHolds, notifyAdmins, renderPdfFor, period } from './editions.js';
import { regenerateSection, SECTION_IDS } from './generate.js';
import { weeklySettings } from './settings.js';

/** Due on the configured weekday at or after the preparation time, once per reporting period. */
export async function weeklyPrepareDue(db: Db, now = new Date()) {
  const s = await weeklySettings(db);
  const [h, m] = s.schedule.prepareAt.split(':').map(Number);
  if (now.getUTCDay() !== s.schedule.weekday || now.getUTCHours() * 60 + now.getUTCMinutes() < h! * 60 + m!) return null;
  const p = period(now, s.schedule.windowDays);
  const exists = (await db.query(`SELECT 1 FROM newsletter_editions WHERE period_start = $1 AND period_end = $2 AND status <> 'archived'`, [p.start, p.end])).rows.length;
  return exists ? null : p;
}

export async function weeklyTick(db: Db, ai: Ai | null, mail: Mailer, cfg: Config, now = new Date()) {
  const out: Record<string, unknown> = {};
  const s = await weeklySettings(db);
  // 1. The scheduled weekly preparation.
  const p = await weeklyPrepareDue(db, now);
  if (p) {
    const id = await createEdition(db, 'schedule', { start: p.start, end: p.end });
    await db.query(`UPDATE newsletter_editions SET request = 'prepare', request_by = 'schedule', requested_at = now() WHERE id = $1`, [id]);
    out.created = id;
  }
  // 2. Requests from the admin panel (and the one above), oldest first.
  const reqs = (await db.query<any>(`SELECT id, request, request_arg, request_by FROM newsletter_editions WHERE request IS NOT NULL ORDER BY requested_at LIMIT 3`)).rows;
  for (const r of reqs) {
    await db.query(`UPDATE newsletter_editions SET request = NULL, last_error = NULL WHERE id = $1`, [r.id]);
    try {
      if (r.request === 'prepare' || r.request === 'select') {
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
  const due = (await db.query<{ id: string }>(`SELECT id FROM newsletter_editions WHERE (status = 'scheduled' AND scheduled_for <= now()) OR (status = 'sending' AND failures > 0)`)).rows;
  for (const d of due) {
    if (!(await approvalHolds(db, d.id))) {
      await db.query(`UPDATE newsletter_editions SET status = 'awaiting_approval', scheduled_for = NULL, last_error = 'Held back: the content changed after approval. Approve the current version to send it.' WHERE id = $1 AND status = 'scheduled'`, [d.id]);
      continue;
    }
    out[`sent:${d.id}`] = await sendEdition(db, mail, cfg, d.id);
  }
  return out;
}
