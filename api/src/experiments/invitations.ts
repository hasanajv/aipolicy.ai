// E-mail invitations to take part in a study, sent once per study to confirmed newsletter subscribers who have
// not switched study invitations off. Queued at full launch; the worker ("invite" job) sends them in batches.
import type { Db } from '../db.js';
import type { Config } from '../config.js';
import type { Mailer } from '../mailer.js';
import { unsubscribeToken } from '../routes/subscriptions.js';

const BATCH = 200;
const FORMAT_LINE: Record<string, string> = {
  survey: 'a short survey', experiment: 'a short experiment', conjoint: 'a short choice game', cards: 'a quick card game',
  poll: 'a one-question poll', mixed: 'a short interactive study',
};

export async function queueInvitation(db: Db, experimentId: string, by: string) {
  await db.query(`INSERT INTO experiment_invitations (experiment_id, created_by) VALUES ($1,$2) ON CONFLICT (experiment_id) DO NOTHING`, [experimentId, by]);
}

export function invitationEmail(cfg: Pick<Config, 'publicSiteUrl' | 'publicApiUrl'>, e: { slug: string; title: string; summary: string; minutes: number; design: { format?: string } }, token: string) {
  const site = cfg.publicSiteUrl.replace(/\/$/, '');
  const link = `${site}/experiments/?s=${e.slug}&src=email`;
  const stop = `${site}/newsletter/unsubscribe/?token=${encodeURIComponent(token)}&scope=studies`;
  const leave = `${site}/newsletter/unsubscribe/?token=${encodeURIComponent(token)}`;
  const what = FORMAT_LINE[e.design?.format ?? 'survey'] ?? 'a short study';
  const subject = `Take part: ${e.title}`;
  const text = [`aipolicy Research has opened ${what}: ${e.title}.`, '', e.summary, '', `It takes about ${e.minutes} minute${e.minutes === 1 ? '' : 's'} and is anonymous: we do not ask for your name or e-mail address.`, '',
    `Take part: ${link}`, '', '—', 'You receive this because you subscribe to the aipolicy Weekly Newsletter.', `Stop study invitations (keep the newsletter): ${stop}`, `Unsubscribe from everything: ${leave}`].join('\n');
  const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
  const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ESC[ch] ?? ch);
  const html = `<!doctype html><html><body style="margin:0;background:#F6F3EC;font-family:Arial,sans-serif;color:#161A22">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #DCD6C8">
<tr><td style="background:#161A22;color:#F6F3EC;padding:18px 24px;font-size:13px;letter-spacing:.12em;text-transform:uppercase;font-weight:bold">aipolicy Research · New study</td></tr>
<tr><td style="padding:26px 24px 8px"><h1 style="margin:0 0 12px;font-size:24px;line-height:1.2">${esc(e.title)}</h1>
<p style="margin:0 0 14px;font-size:16px;line-height:1.55">${esc(e.summary)}</p>
<p style="margin:0 0 22px;font-size:14px;color:#4A4F5C">About ${e.minutes} minute${e.minutes === 1 ? '' : 's'} · anonymous · ${esc(what)}</p>
<a href="${esc(link)}" style="display:inline-block;background:#B23B2E;color:#fff;text-decoration:none;font-weight:bold;padding:14px 24px;border-radius:4px">Take part</a></td></tr>
<tr><td style="padding:22px 24px;font-size:12px;line-height:1.6;color:#4A4F5C">You receive this because you subscribe to the aipolicy Weekly Newsletter.<br>
<a href="${esc(stop)}" style="color:#8E2E24">Stop study invitations</a> (keep the newsletter) · <a href="${esc(leave)}" style="color:#8E2E24">Unsubscribe from everything</a></td></tr>
</table></td></tr></table></body></html>`;
  return { subject, text, html, oneClick: `${cfg.publicApiUrl}/v1/subscriptions/unsubscribe?token=${encodeURIComponent(token)}` };
}

/** Sends the next batch of every queued invitation. Safe to run again: each subscriber gets one e-mail per study. */
export async function sendInvitations(db: Db, mail: Mailer, cfg: Config) {
  const queue = (await db.query<any>(`SELECT i.experiment_id, e.slug, e.title, e.summary, e.minutes, e.design, e.status FROM experiment_invitations i
    JOIN experiments e ON e.id = i.experiment_id WHERE i.status IN ('queued','sending') ORDER BY i.created_at`)).rows;
  let sent = 0, failed = 0;
  for (const e of queue) {
    if (e.status !== 'live') { await db.query(`UPDATE experiment_invitations SET status = 'failed', finished_at = now() WHERE experiment_id = $1`, [e.experiment_id]); continue; }   // study closed before sending
    await db.query(`UPDATE experiment_invitations SET status = 'sending' WHERE experiment_id = $1`, [e.experiment_id]);
    const subs = (await db.query<{ id: number; email: string }>(`SELECT s.id, s.email FROM subscriptions s WHERE s.status = 'confirmed' AND s.study_invites
      AND NOT EXISTS (SELECT 1 FROM experiment_invite_deliveries d WHERE d.experiment_id = $1 AND d.subscription_id = s.id) ORDER BY s.id LIMIT ${BATCH}`, [e.experiment_id])).rows;
    for (const s of subs) {
      const m = invitationEmail(cfg, e, unsubscribeToken(cfg.hashSecret, s.email));
      try {
        await mail({ to: s.email, subject: m.subject, text: m.text, html: m.html, headers: { 'List-Unsubscribe': `<${m.oneClick}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } });
        await db.query(`INSERT INTO experiment_invite_deliveries (experiment_id, subscription_id, status) VALUES ($1,$2,'sent') ON CONFLICT DO NOTHING`, [e.experiment_id, s.id]);
        sent++;
      } catch (err) {
        await db.query(`INSERT INTO experiment_invite_deliveries (experiment_id, subscription_id, status, error) VALUES ($1,$2,'failed',$3) ON CONFLICT DO NOTHING`, [e.experiment_id, s.id, (err as Error).message.slice(0, 300)]);
        failed++;
      }
    }
    const t = (await db.query<{ ok: number; bad: number }>(`SELECT count(*) FILTER (WHERE status = 'sent')::int AS ok, count(*) FILTER (WHERE status = 'failed')::int AS bad FROM experiment_invite_deliveries WHERE experiment_id = $1`, [e.experiment_id])).rows[0]!;
    const done = subs.length < BATCH;
    await db.query(`UPDATE experiment_invitations SET recipients = $2, failures = $3, status = $4, finished_at = CASE WHEN $4 = 'sent' THEN now() ELSE finished_at END WHERE experiment_id = $1`,
      [e.experiment_id, t.ok, t.bad, done ? 'sent' : 'sending']);
  }
  return { sent, failed };
}
