// aipolicy Monthly (formerly the Weekly) — the edition workflow and distribution. Editions made before 24 Nov 2026 keep
// cadence 'weekly' and their published form in the archive; new editions are monthly (migration 245; monthly.ts drafts
// one automatically after each monthly update run).
//   prepare     DRAFT → DATA CHECK (collect, classify, scan) → selection → AI GENERATION → QUALITY + CONFIDENTIALITY
//               REVIEW → AWAITING APPROVAL (or BLOCKED, with the reason) → PDF rendered → admins notified
//   approve     an authorised admin approves one exact version (its content hash). Any later change makes a new version
//               and removes the approval. Saving, previewing or generating never counts as approval.
//   send        only an approved edition whose current version is the approved one; to the chosen group; resumable;
//               one-click unsubscribe headers; every delivery recorded. A test send goes to staff only, after approval.
import dns from 'node:dns/promises';
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import type { Mailer } from '../mailer.js';
import type { Config } from '../config.js';
import { unsubscribeToken } from '../routes/subscriptions.js';
import { collectCandidates } from './collect.js';
import { publicGate } from './public-gate.js';
import { selectForEdition } from './select.js';
import { generateEdition, type Edition } from './generate.js';
import { renderContext, renderEmail, renderText, renderWeb, renderPdf } from './render.js';
import { weeklySettings } from './settings.js';
import { hmac } from '../crypto.js';
import { log } from '../core/log.js';

const ymd = (d: Date) => d.toISOString().slice(0, 10);
/** The reporting window ending the day before `now` (UTC). */
export function period(now = new Date(), days = 7) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
  const start = new Date(end); start.setUTCDate(end.getUTCDate() - (days - 1));
  return { start: ymd(start), end: ymd(end) };
}

/**
 * The period of a monthly edition ending on `end` (inclusive): from the day after the previous monthly edition's period
 * (archived editions do not count), otherwise the calendar month of `end` — or, when `end` falls in the first seven days
 * of a month, the previous calendar month up to `end`, so an update run early in the month covers the month before.
 */
export async function monthlyPeriod(db: Db, end: string, exceptId: string | null = null) {
  const prev = (await db.query<{ d: string | null }>(`SELECT to_char(max(period_end), 'YYYY-MM-DD') AS d FROM newsletter_editions
    WHERE cadence = 'monthly' AND status <> 'archived' AND period_end < $1::date AND ($2::uuid IS NULL OR id <> $2::uuid)`, [end, exceptId])).rows[0]?.d;
  if (prev) { const d = new Date(`${prev}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return { start: ymd(d), end }; }
  const e = new Date(`${end}T00:00:00Z`);
  const start = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth() - (e.getUTCDate() <= 7 ? 1 : 0), 1));
  return { start: ymd(start), end };
}

export async function createEdition(db: Db, by: string, o: { start?: string; end?: string; targetPages?: number; language?: string; categories?: string[]; note?: string | null; cadence?: 'weekly' | 'monthly'; muRunId?: number | null } = {}) {
  const s = await weeklySettings(db);
  const p = o.start && o.end ? { start: o.start, end: o.end } : await monthlyPeriod(db, period(new Date(), 1).end);
  const r = await db.query<{ id: string }>(`INSERT INTO newsletter_editions (period_start, period_end, target_pages, language, categories, editorial_note, created_by, cadence, mu_run_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [p.start, p.end, o.targetPages ?? s.schedule.targetPages, o.language ?? s.schedule.language, o.categories ?? ['policy', 'research', 'society', 'watch'], o.note ?? null, by, o.cadence ?? 'monthly', o.muRunId ?? null]);
  return r.rows[0]!.id;
}

/** "aipolicy Monthly", or "aipolicy Weekly" for an edition of the Weekly archive. */
export const publicationName = (cadence: string | null | undefined) => (cadence === 'weekly' ? 'aipolicy Weekly' : 'aipolicy Monthly');

export async function current(db: Db, id: string) {
  const ed = (await db.query<any>(`SELECT * FROM newsletter_editions WHERE id = $1`, [id])).rows[0];
  if (!ed) return null;
  const v = ed.current_version ? (await db.query<any>(`SELECT * FROM newsletter_versions WHERE edition_id = $1 AND version = $2`, [id, ed.current_version])).rows[0] : null;
  return { ed, v, content: (v?.content ?? null) as Edition | null };
}

/** Steps 1–8 of the preparation with AI writing (the AI path; with AI paused a monthly edition is drafted by monthly.ts). Each step records its outcome on the edition; a failure says what to do. */
export async function prepare(db: Db, ai: Ai | null, id: string, cfg: Config, by: string, opts: { generate?: boolean } = {}) {
  const ed = (await db.query<any>(`SELECT * FROM newsletter_editions WHERE id = $1`, [id])).rows[0];
  if (!ed) throw new Error('not found');
  if (['sending', 'distributed', 'archived'].includes(ed.status)) throw Object.assign(new Error(`edition is ${ed.status}`), { code: 'wrong_status' });
  const site = cfg.publicSiteUrl.replace(/\/$/, '');
  await db.query(`UPDATE newsletter_editions SET status = 'data_check', updated_at = now() WHERE id = $1`, [id]);
  const start = String(ed.period_start instanceof Date ? ymd(ed.period_start) : ed.period_start).slice(0, 10), end = String(ed.period_end instanceof Date ? ymd(ed.period_end) : ed.period_end).slice(0, 10);
  const collected = await collectCandidates(db, id, start, end, site);
  await publicGate(db, id, 'collection');   // M7.7: every candidate still public in its own dataset, before selection
  const selection = await selectForEdition(db, ai, id);
  if (opts.generate === false) { await db.query(`UPDATE newsletter_editions SET status = 'draft' WHERE id = $1`, [id]); return { collected, selection }; }
  if (!ai) { await db.query(`UPDATE newsletter_editions SET status = 'failed', block_reason = 'No AI provider is configured: the selection is ready, but the edition was not written.' WHERE id = $1`, [id]); return { collected, selection, written: false }; }
  if (!selection.included) { await db.query(`UPDATE newsletter_editions SET status = 'blocked', block_reason = 'No eligible development was selected for this period. Nothing is invented to fill an edition: widen the period, include records, or skip this period.' WHERE id = $1`, [id]); return { collected, selection, written: false }; }
  try {
    const r = await generateEdition(db, ai, id, by);
    const pdf = await renderPdfFor(db, id, cfg);
    return { collected, selection, version: r.version, checks: r.checks, pages: pdf?.pages ?? null };
  } catch (e: any) {
    await db.query(`UPDATE newsletter_editions SET status = 'failed', block_reason = $2 WHERE id = $1`, [id, `Writing failed: ${e.message}`.slice(0, 500)]);
    throw e;
  }
}

/** Render the current version to PDF and store it with its measured page count. */
export async function renderPdfFor(db: Db, id: string, cfg: Config) {
  const c = await current(db, id);
  if (!c?.content) return null;
  const ctx = await renderContext(db, id, cfg.publicSiteUrl.replace(/\/$/, ''), {}, cfg.publicApiUrl);
  const r = await renderPdf(renderWeb(c.content, ctx, { forPdf: true }));
  if (!r) return null;
  await db.query(`UPDATE newsletter_editions SET pdf = $2, pages = $3, pdf_version = $4 WHERE id = $1`, [id, r.pdf, r.pages, c.ed.current_version]);
  return { pages: r.pages };
}

export async function approve(db: Db, id: string, version: number, by: string) {
  const c = await current(db, id);
  if (!c?.v) throw Object.assign(new Error('nothing to approve'), { code: 'no_version' });
  if (c.ed.current_version !== version) throw Object.assign(new Error(`version ${version} is not the current version (${c.ed.current_version})`), { code: 'stale_version' });
  if (!['awaiting_approval', 'approved', 'scheduled'].includes(c.ed.status)) throw Object.assign(new Error(`cannot approve an edition that is ${c.ed.status}${c.ed.block_reason ? `: ${c.ed.block_reason}` : ''}`), { code: 'wrong_status' });
  if (!c.v.checks?.ok) throw Object.assign(new Error('blocking checks have failed'), { code: 'checks_failed' });
  const pending = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM newsletter_candidates WHERE edition_id = $1 AND included AND classification = 'public_with_approval' AND approved_by IS NULL`, [id])).rows[0]!.n;
  if (pending) throw Object.assign(new Error(`${pending} included record(s) still need approval for publication`), { code: 'records_pending' });
  // M7.7: nothing the edition cites may have stopped being public since it was written.
  const gate = await publicGate(db, id, 'approval');
  const gone = gate.removed.filter((r) => r.included);
  if (gone.length) throw Object.assign(new Error(`${gone.length} included record(s) are no longer public in their dataset: ${gone.map((g) => g.title).join('; ').slice(0, 300)}. Write the edition again without them.`), { code: 'no_longer_public' });
  await db.query(`UPDATE newsletter_editions SET status = 'approved', approved_version = $2, approved_hash = $3, approved_by = $4, approved_at = now(), updated_at = now() WHERE id = $1`, [id, version, c.v.content_hash, by]);
  return { approvedVersion: version, hash: c.v.content_hash };
}

/** True only when the edition is approved and the content about to go out is exactly the approved content. */
export async function approvalHolds(db: Db, id: string) {
  const c = await current(db, id);
  // Versions are never changed in place; the hash was computed from the exact content when the version was saved.
  return !!(c?.v && c.ed.approved_version === c.ed.current_version && c.ed.approved_hash === c.v.content_hash && ['approved', 'scheduled', 'sending'].includes(c.ed.status));
}

export async function schedule(db: Db, id: string, at: Date, segment: 'all' | 'test' | 'topics') {
  if (!(await approvalHolds(db, id))) throw Object.assign(new Error('only an approved edition can be scheduled'), { code: 'not_approved' });
  await db.query(`UPDATE newsletter_editions SET status = 'scheduled', scheduled_for = $2, segment = $3, updated_at = now() WHERE id = $1`, [id, at, segment]);
}

const recipientsSql = (segment: string) => `SELECT s.id, s.email FROM subscriptions s WHERE s.status = 'confirmed' AND s.frequency IN ('monthly','weekly')
  AND NOT EXISTS (SELECT 1 FROM suppressions x WHERE x.email_hash = s.email_hash)
  ${segment === 'test' ? `AND 'test' = ANY(s.segments)` : segment === 'topics' ? `AND (cardinality(s.topics) = 0 OR s.topics && (SELECT categories FROM newsletter_editions WHERE id = $1))` : ''}
  AND NOT EXISTS (SELECT 1 FROM newsletter_deliveries d WHERE d.edition_id = $1 AND d.subscription_id = s.id AND d.kind = 'subscriber' AND (d.status = 'sent' OR d.attempts >= 3)) ORDER BY s.id`;

/** Send to subscribers. Refuses unless the approval still covers the current version. Resumable. */
export async function sendEdition(db: Db, mail: Mailer, cfg: Config, id: string) {
  const c = (await current(db, id))!;
  if (!(await approvalHolds(db, id))) throw Object.assign(new Error('not approved, or changed after approval'), { code: 'not_approved' });
  await holdIfNoLongerPublic(db, id);
  // One step: the approval must still cover exactly the version read above (c), and no other run may be sending it.
  // What is sent below is c.content, so an edit saved meanwhile can never go out unapproved.
  const lease = () => db.query(`UPDATE newsletter_editions SET status = 'sending', send_lease_until = now() + interval '10 minutes', updated_at = now()
    WHERE id = $1 AND current_version = $2 AND approved_version = $2 AND approved_hash = $3 AND status IN ('approved','scheduled','sending')
      AND (send_lease_until IS NULL OR send_lease_until < now()) RETURNING id`, [id, c.ed.current_version, c.v.content_hash]);
  if (!(await lease()).rows.length) {
    if (await approvalHolds(db, id)) return { sent: 0, failed: 0, total: 0, retrying: 0, busy: true };
    throw Object.assign(new Error('not approved, or changed after approval'), { code: 'not_approved' });
  }
  if (!c.ed.number) await db.query(`UPDATE newsletter_editions SET number = (SELECT coalesce(max(number), 0) + 1 FROM newsletter_editions) WHERE id = $1 AND number IS NULL`, [id]);
  const site = cfg.publicSiteUrl.replace(/\/$/, '');
  const subs = (await db.query<{ id: number; email: string }>(recipientsSql(c.ed.segment), [id])).rows;
  let sent = 0, failed = 0;
  for (const [i, s] of subs.entries()) {
    if (i > 0 && i % 25 === 0) await db.query(`UPDATE newsletter_editions SET send_lease_until = now() + interval '10 minutes' WHERE id = $1`, [id]);
    const token = unsubscribeToken(cfg.hashSecret, s.email);
    const links = { unsubscribe: `${site}/newsletter/unsubscribe/?token=${encodeURIComponent(token)}`, preferences: `${site}/newsletter/preferences/?token=${encodeURIComponent(token)}` };
    const ctx = await renderContext(db, id, site, links, cfg.publicApiUrl);
    const oneClick = `${cfg.publicApiUrl}/v1/subscriptions/unsubscribe?token=${encodeURIComponent(token)}`;
    try {
      await mail({ to: s.email, subject: `${publicationName(c.ed.cadence)} No. ${ctx.number}: ${c.content!.headline}`, text: renderText(c.content!, ctx), html: renderEmail(c.content!, ctx),
        headers: { 'List-Unsubscribe': `<${oneClick}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click', 'List-Id': c.ed.cadence === 'weekly' ? 'aipolicy Weekly <weekly.aipolicy.ai>' : 'aipolicy Monthly <monthly.aipolicy.ai>' } });
      await db.query(`INSERT INTO newsletter_deliveries (edition_id, subscription_id, version, status) VALUES ($1,$2,$3,'sent') ON CONFLICT (edition_id, subscription_id, kind) DO UPDATE SET status = 'sent', error = NULL, attempts = newsletter_deliveries.attempts + 1, at = now()`, [id, s.id, c.ed.current_version]);
      await db.query(`UPDATE subscriptions SET last_sent_at = now() WHERE id = $1`, [s.id]);
      sent++;
    } catch (e) {
      await db.query(`INSERT INTO newsletter_deliveries (edition_id, subscription_id, version, status, error) VALUES ($1,$2,$3,'failed',$4) ON CONFLICT (edition_id, subscription_id, kind) DO UPDATE SET status = 'failed', error = EXCLUDED.error, attempts = newsletter_deliveries.attempts + 1, at = now()`,
        [id, s.id, c.ed.current_version, (e as Error).message.slice(0, 200)]);
      failed++;
    }
  }
  const t = (await db.query<{ ok: number; bad: number }>(`SELECT count(*) FILTER (WHERE status = 'sent')::int AS ok, count(*) FILTER (WHERE status = 'failed' AND attempts < 3)::int AS bad FROM newsletter_deliveries WHERE edition_id = $1 AND kind = 'subscriber'`, [id])).rows[0]!;
  await db.query(`UPDATE newsletter_editions SET status = $2, distributed_at = CASE WHEN $2 = 'distributed' THEN now() ELSE distributed_at END, recipients = $3, failures = $4, send_lease_until = NULL, updated_at = now() WHERE id = $1`, [id, t.bad ? 'sending' : 'distributed', t.ok, t.bad]);
  if (!t.bad) await renderPdfFor(db, id, cfg).catch(() => null);   // the archived PDF carries the edition number
  return { sent, failed, total: t.ok, retrying: t.bad };
}

/** M7.7: right before sending, the public gate again. An approved edition citing a record that stopped being public is
 *  held back (blocked, with the reason) — the approval no longer covers what is true. */
async function holdIfNoLongerPublic(db: Db, id: string) {
  const gate = await publicGate(db, id, 'sending');
  const gone = gate.removed.filter((r) => r.included);
  if (!gone.length) return;
  const reason = `Held back: ${gone.length} included record(s) are no longer public in their dataset (${gone.map((g) => g.title).join('; ')}). Write the edition again without them.`.slice(0, 500);
  await db.query(`UPDATE newsletter_editions SET status = 'blocked', block_reason = $2, send_lease_until = NULL, updated_at = now() WHERE id = $1 AND status IN ('approved','scheduled','sending')`, [id, reason]);
  throw Object.assign(new Error(reason), { code: 'no_longer_public' });
}

/** A test send to staff members (never to an outside address), after approval. */
export async function testSend(db: Db, mail: Mailer, cfg: Config, id: string, staffIds: string[], by: string) {
  if (!(await approvalHolds(db, id))) throw Object.assign(new Error('test sends are for approved editions'), { code: 'not_approved' });
  await holdIfNoLongerPublic(db, id);
  const c = (await current(db, id))!;
  const staff = (await db.query<{ id: string; email: string; name: string }>(`SELECT id, email, name FROM staff_users WHERE id = ANY($1::uuid[]) AND active`, [staffIds])).rows;
  const site = cfg.publicSiteUrl.replace(/\/$/, '');
  const ctx = await renderContext(db, id, site, {}, cfg.publicApiUrl);
  const out = [];
  for (const s of staff) {
    try {
      await mail({ to: s.email, subject: `[Test] ${publicationName(c.ed.cadence)} No. ${ctx.number}: ${c.content!.headline}`, text: renderText(c.content!, ctx), html: renderEmail(c.content!, ctx) });
      await db.query(`INSERT INTO newsletter_test_sends (edition_id, version, to_staff, sent_by, ok) VALUES ($1,$2,$3,$4,true)`, [id, c.ed.current_version, s.name, by]);
      out.push({ to: s.name, ok: true });
    } catch (e) {
      await db.query(`INSERT INTO newsletter_test_sends (edition_id, version, to_staff, sent_by, ok, error) VALUES ($1,$2,$3,$4,false,$5)`, [id, c.ed.current_version, s.name, by, (e as Error).message.slice(0, 200)]);
      out.push({ to: s.name, ok: false });
    }
  }
  return out;
}

/** SPF, DKIM and DMARC records of the sender's domain, looked up now (DNS). */
export async function deliverability(cfg: Config) {
  const from = cfg.mail.from ?? '';
  const domain = (from.match(/@([^>\s]+)/)?.[1] ?? '').toLowerCase();
  if (!domain) return { domain: null, note: 'No sender address configured (MAIL_FROM).' };
  const txt = async (name: string) => { try { return (await dns.resolveTxt(name)).map((r) => r.join('')); } catch { return []; } };
  const spf = (await txt(domain)).find((r) => r.startsWith('v=spf1')) ?? null;
  const dmarc = (await txt(`_dmarc.${domain}`)).find((r) => r.startsWith('v=DMARC1')) ?? null;
  const selector = process.env.MAIL_DKIM_SELECTOR ?? null;
  const dkim = selector ? (await txt(`${selector}._domainkey.${domain}`)).find((r) => /v=DKIM1|k=rsa|p=/.test(r)) ?? null : null;
  return { domain, spf, dmarc, dkim: selector ? dkim : undefined, dkimSelector: selector, smtp: !!cfg.mail.smtpUrl, checkedAt: new Date().toISOString(),
    note: selector ? null : 'Set MAIL_DKIM_SELECTOR to the selector your mail provider uses, so the DKIM record can be checked.' };
}

/** A bounce or complaint reported by the mail provider: the address is removed and suppressed. */
export async function mailEvent(db: Db, cfg: Config, kind: 'bounce' | 'complaint', email: string, permanent: boolean, detail: string | null) {
  const h = hmac(cfg.hashSecret, `email|${email.trim().toLowerCase()}`);
  if (kind === 'complaint' || permanent) {
    await db.query(`DELETE FROM subscriptions WHERE email_hash = $1`, [h]);
    await db.query(`INSERT INTO suppressions (email_hash) VALUES ($1) ON CONFLICT DO NOTHING`, [h]);
  }
  await db.query(`INSERT INTO newsletter_events (email_hash, kind, detail) VALUES ($1,$2,$3)`, [h, kind === 'bounce' ? 'bounced' : 'complained', (detail ?? (permanent ? 'permanent' : 'temporary')).slice(0, 200)]);
}

/**
 * Tell the admins (and the person who started the monthly update behind an automatic draft) that a draft is ready.
 * In the admin panel the draft is always shown (newsletter centre, review list). E-mail only when an e-mail service is
 * configured (SMTP_URL); otherwise one log line. Returns how many e-mails were sent.
 */
export async function notifyAdmins(db: Db, mail: Mailer, cfg: Config, id: string) {
  const c = await current(db, id);
  if (!c) return 0;
  if (!cfg.mail?.smtpUrl && c.ed.cadence !== 'weekly') {
    log('info', 'newsletter draft ready; e-mail notice not sent: no e-mail service configured (SMTP_URL)', { component: 'newsletter', edition: id, status: c.ed.status });
    return 0;
  }
  const to = new Set((await db.query<{ email: string }>(`SELECT email FROM staff_users WHERE role IN ('super_admin','admin') AND active`)).rows.map((r) => r.email));
  if (c.ed.mu_run_id) for (const r of (await db.query<{ email: string }>(`SELECT s.email FROM mu_runs r JOIN staff_users s ON s.id = r.requested_by_id WHERE r.id = $1 AND s.active`, [c.ed.mu_run_id])).rows) to.add(r.email);
  const link = `${cfg.publicApiUrl}/admin/#/newsletter/${id}`;
  const name = publicationName(c.ed.cadence);
  const failed = (c.v?.checks?.items ?? []).filter((x: any) => !x.ok && x.severity !== 'info');
  const from = c.ed.mu_run_id ? `It was drafted automatically after monthly update #${c.ed.mu_run_id} (${cfg.publicApiUrl}/admin/#/monthly-update/${c.ed.mu_run_id}).\n\n` : '';
  for (const a of to) await mail({ to: a, subject: `${name} draft ready for review (${c.ed.status.replace(/_/g, ' ')})`,
    text: `The ${name} draft for ${String(c.ed.period_start instanceof Date ? ymd(c.ed.period_start) : c.ed.period_start).slice(0, 10)} to ${String(c.ed.period_end instanceof Date ? ymd(c.ed.period_end) : c.ed.period_end).slice(0, 10)} is ${c.ed.status.replace(/_/g, ' ')}.\n\n${from}${c.ed.block_reason ? `Blocked: ${c.ed.block_reason}\n\n` : ''}${failed.length ? `Checks to look at:\n- ${failed.map((x: any) => `${x.label}${x.detail ? `: ${x.detail}` : ''}`).join('\n- ')}\n\n` : 'All checks passed.\n\n'}Nothing is sent without your approval: ${link}` });
  return to.size;
}
