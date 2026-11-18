// M1.13 and M1.3 — activity-log chain status for admins, and the Super Administrator's security tools.
//
//   GET  /activity/chain              chain status: head, entry count, last verification, last anchor   (activity area)
//   POST /activity/chain/verify       recompute the whole chain now; reports the first broken link        (activity area)
//   GET  /security/sessions           every live staff session (person, device, started, last active)      (super admins)
//   POST /security/sessions/revoke-all  sign every other staff session out at once                         (super admins)
//   POST /security/anchor             write an anchor of the chain to the archive storage now              (super admins)
//
// Nobody can edit or delete an activity-log entry: there is no such route, and the database refuses it (migration 045).
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { requireArea, audit, sessionHashOf, type AdminEnv } from './auth.js';
import { verifyChain, anchorChain, readAnchors, saveVerification, lastVerification, reasonText, type ChainReport } from '../modules/audit/chain.js';
import { storageRoot } from '../intel/archive.js';

const describe = (r: ChainReport) => r.firstBreak ? { ...r.firstBreak, text: reasonText(r.firstBreak.reason) } : null;

export function securityAdmin(deps: Deps, root: () => string = () => storageRoot()) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();

  app.use('/activity/chain', requireArea('activity'));
  app.use('/activity/chain/*', requireArea('activity'));
  app.get('/activity/chain', async (c) => {
    const head = (await db.query<{ seq: string; hash: string; updated_at: unknown }>('SELECT seq::text, hash, updated_at FROM audit_chain_head WHERE id = 1')).rows[0];
    const count = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM admin_audit')).rows[0]!.n;
    const last = await lastVerification(db);
    const anchors = readAnchors(root());
    const lastAnchor = anchors.at(-1) ?? null;
    const lastRun = (await db.query<{ started_at: unknown; ok: boolean | null; error: string | null }>(`SELECT started_at, ok, error FROM job_runs WHERE job = 'audit-anchor' ORDER BY started_at DESC LIMIT 1`)).rows[0];
    return c.json({
      head: head ? { seq: Number(head.seq), hash: head.hash, updatedAt: new Date(head.updated_at as string).toISOString() } : null,
      count,
      lastVerification: last && { ok: last.ok, count: last.count, checkedAt: last.checkedAt, by: last.by, firstBreak: describe(last), anchorsChecked: last.anchorsChecked },
      lastAnchor, anchors: anchors.length,
      anchorJob: lastRun ? { at: new Date(lastRun.started_at as string).toISOString(), ok: lastRun.ok, error: lastRun.error } : null,
      retention: 'kept without a time limit (owner decision, 18 Nov 2026)',
    });
  });
  app.post('/activity/chain/verify', async (c) => {
    const s = c.get('staff');
    const report = await verifyChain(db, { anchors: readAnchors(root()) });
    await saveVerification(db, report, s.name);
    await audit(deps, s, report.ok ? 'verified the activity log chain (intact)' : 'verified the activity log chain (BROKEN)', null,
      { count: report.count, headSeq: report.head?.seq ?? null, firstBreak: report.firstBreak });
    return c.json({ ...report, firstBreak: describe(report) });
  });

  app.use('/security/*', requireArea('security'));
  app.get('/security/sessions', async (c) => {
    const { rows } = await db.query<any>(`SELECT s.id, u.name, u.email, u.role, s.stage, s.device, s.signed_in_with, s.created_at, s.last_seen_at, s.token_hash
        FROM staff_sessions s JOIN staff_users u ON u.id = s.user_id
       WHERE s.expires_at > now() AND (s.stage = 'totp' OR s.last_seen_at > now() - interval '120 minutes') ORDER BY s.last_seen_at DESC LIMIT 500`);
    const mine = sessionHashOf(c);
    return c.json({ items: rows.map((r) => ({ id: r.id, name: r.name, email: r.email, role: r.role, waitingForCode: r.stage === 'totp', device: r.device ?? 'Unknown device',
      signedInWith: r.signed_in_with, createdAt: new Date(r.created_at).toISOString(), lastSeenAt: new Date(r.last_seen_at).toISOString(), current: r.token_hash === mine })) });
  });
  app.post('/security/sessions/revoke-all', async (c) => {
    const { rows } = await db.query('DELETE FROM staff_sessions WHERE token_hash <> $1 RETURNING id', [sessionHashOf(c)]);
    await audit(deps, c.get('staff'), 'signed every other staff session out', null, { sessionsEnded: rows.length });
    return c.json({ ok: true, ended: rows.length });
  });
  app.post('/security/anchor', async (c) => {
    const { report, anchor, file } = await anchorChain(db, root());
    await saveVerification(db, report, c.get('staff').name);
    await audit(deps, c.get('staff'), 'anchored the activity log chain', file, { seq: anchor.seq, ok: report.ok });
    return c.json({ anchor, file, ok: report.ok, firstBreak: describe(report) });
  });

  return app;
}
