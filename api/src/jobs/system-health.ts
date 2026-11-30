// Worker job "system-health" (M6.8; docs/ADMIN-CONTROL-CENTRE.md §3): runs the health checks, keeps sys_alerts in step
// (a problem opens one alert, which closes when the check passes again) and e-mails a NEW alert once, as the
// configuration centre says:
//   * jobs and platform alerts (failed job, dead letter, worker stopped, queue lag, network outage) → the active
//     Administrators and Super Administrators, only when "E-mail when a job fails" (notifications.failed_job_alerts) is on;
//   * security alerts (activity-log chain, locked accounts, failed sign-ins, two-step sign-in, secrets) → the addresses
//     in "Security alerts go to" (notifications.security_alert_recipients), when any are set.
// The e-mail names the problem only (no staff names, no record content) and links to the panel. Without an e-mail
// service (SMTP_URL) the mailer logs instead of sending. No network, no AI; nothing is changed except sys_alerts.
import type { Db } from '../db.js';
import type { Config } from '../config.js';
import type { Mailer } from '../mailer.js';
import { platformChecks, securityChecks, type Check } from '../modules/health/report.js';
import { getSetting } from '../modules/config/store.js';

export async function runSystemHealth(db: Db, cfg: Config, mail: Mailer | null) {
  const checks: Check[] = [...(await platformChecks(db)), ...(await securityChecks(db, cfg))];
  const opened: Check[] = [];
  for (const c of checks) {
    const cur = (await db.query<{ resolved_at: unknown }>(`SELECT resolved_at FROM sys_alerts WHERE key = $1`, [c.key])).rows[0];
    if (!cur) { await db.query(`INSERT INTO sys_alerts (key, category, severity, title, detail) VALUES ($1,$2,$3,$4,$5)`, [c.key, c.category, c.severity, c.title, c.detail]); opened.push(c); }
    else if (cur.resolved_at) {
      await db.query(`UPDATE sys_alerts SET category = $2, severity = $3, title = $4, detail = $5, first_seen_at = now(), last_seen_at = now(), resolved_at = NULL, notified_at = NULL, notified_count = 0 WHERE key = $1`,
        [c.key, c.category, c.severity, c.title, c.detail]);
      opened.push(c);
    } else await db.query(`UPDATE sys_alerts SET severity = $2, title = $3, detail = $4, last_seen_at = now() WHERE key = $1`, [c.key, c.severity, c.title, c.detail]);
  }
  const closed = (await db.query(`UPDATE sys_alerts SET resolved_at = now() WHERE resolved_at IS NULL AND NOT (key = ANY($1::text[])) RETURNING key`, [checks.map((c) => c.key)])).rows.length;

  // E-mails for alerts that are open and not yet notified (also those a previous run could not send).
  const pending = (await db.query<{ key: string; category: string; severity: string; title: string }>(`SELECT key, category, severity, title FROM sys_alerts WHERE resolved_at IS NULL AND notified_at IS NULL ORDER BY severity, key`)).rows;
  const jobsOn = await getSetting<boolean>(db, 'notifications.failed_job_alerts').catch(() => false);
  const securityTo = await getSetting<string[]>(db, 'notifications.security_alert_recipients').catch(() => [] as string[]);
  const adminsTo = jobsOn ? (await db.query<{ email: string }>(`SELECT email FROM staff_users WHERE active AND role IN ('admin','super_admin') ORDER BY email`)).rows.map((r) => r.email) : [];
  // Budget thresholds (aipolicy 2.0 Phase 1): always to the Super, Platform and Finance Administrators.
  const financeTo = (await db.query<{ email: string }>(`SELECT email FROM staff_users WHERE active AND role IN ('admin','super_admin','finance_admin') ORDER BY email`)).rows.map((r) => r.email);
  let sent = 0;
  for (const [group, to] of [['security', securityTo], ['budget', financeTo], ['other', adminsTo]] as const) {
    const items = pending.filter((p) => (group === 'security' || group === 'budget' ? p.category === group : p.category !== 'security' && p.category !== 'budget'));
    if (!items.length || !to.length || !mail) continue;
    const text = ['The aipolicy platform found the following new problem(s):', '', ...items.map((i) => `- [${i.severity}] ${i.title}`), '',
      'Details: the admin panel, Settings → System health.', '', 'You receive this because of the notification settings in Settings → Configuration.'].join('\n');
    let ok = 0;
    for (const addr of to) { try { await mail({ to: addr, subject: `aipolicy: ${items.length} new ${group === 'security' ? 'security ' : group === 'budget' ? 'AI budget ' : ''}alert${items.length === 1 ? '' : 's'}`, text }); ok++; } catch { /* the next run tries again */ } }
    if (ok) { await db.query(`UPDATE sys_alerts SET notified_at = now(), notified_count = $2 WHERE key = ANY($1::text[])`, [items.map((i) => i.key), ok]); sent += ok; }
  }
  return { checks: checks.length, opened: opened.length, closed, open: (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM sys_alerts WHERE resolved_at IS NULL`)).rows[0]!.n, emails_sent: sent };
}
