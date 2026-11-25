// Reporter-facing lookup, messages and deletion of a Bias Registry report: they need only the claim code. Reports are
// submitted through POST /v2/reports (routes/reports-v2.ts); the first free-form intake (POST /v1/reports) was removed
// on 26 Nov 2026. Reports stored through it stay readable here.
import { Hono } from 'hono';
import { z } from 'zod';
import { guard, readJson, type Deps, type Env } from '../app.js';
import { encrypt, decrypt, verifySecret, dummyVerify, parseClaimCode } from '../crypto.js';
import { toBuffer } from '../db.js';

const s = (max: number) => z.string().trim().max(max);

const codeSchema = z.object({ claimCode: z.string().max(80) }).strict();
const messageSchema = z.object({ claimCode: z.string().max(80), body: s(5_000).min(1) }).strict();

// What a reporter may see about their own report. Internal statuses are collapsed into plain stages.
const PUBLIC_STATUS: Record<string, string> = {
  received: 'received', screening: 'in_review', triage: 'in_review', in_review: 'in_review', verifying: 'in_review',
  published: 'published', held: 'held', merged: 'merged', rejected: 'declined',
};

export function reportRoutes(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<Env>();

  /** Look up a report by claim code; constant-ish time whether or not the reference exists. */
  async function authenticate(claimCode: string) {
    const parsed = parseClaimCode(claimCode);
    if (!parsed) { await dummyVerify('x'); return null; }
    const { rows } = await db.query<{ id: string; ref: string; claim_hash: string; status: string; submitted_on: string }>(
      'SELECT id, ref, claim_hash, status, submitted_on::text AS submitted_on FROM reports WHERE ref = $1', [parsed.ref]);
    const row = rows[0];
    if (!row) { await dummyVerify(parsed.secret); return null; }
    return (await verifySecret(row.claim_hash, parsed.secret)) ? row : null;
  }

  // POST /v1/reports/lookup — status and message thread for the holder of the claim code.
  app.post('/lookup', async (c) => {
    const body = codeSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const blocked = await guard(c, deps, 'lookup', 10, 60);
    if (blocked) return blocked;
    const row = await authenticate(body.data.claimCode);
    if (!row) return c.json({ error: 'not_found' }, 404);
    const { rows } = await db.query<{ id: string; direction: string; body_enc: unknown; sent_at: string }>(
      'SELECT id, direction, body_enc, sent_at FROM report_messages WHERE report_id = $1 ORDER BY sent_at, id', [row.id]);
    await db.query(`UPDATE report_messages SET read_at = now() WHERE report_id = $1 AND direction = 'outbound' AND read_at IS NULL`, [row.id]);
    return c.json({
      reference: row.ref,
      status: PUBLIC_STATUS[row.status] ?? 'in_review',
      submittedOn: row.submitted_on,
      messages: rows.map((m) => ({
        from: m.direction === 'inbound' ? 'you' : 'aipolicy',
        body: decrypt(cfg.reportKeys, toBuffer(m.body_enc)!, `${row.ref}|message`),
        sentAt: new Date(m.sent_at).toISOString(),
      })),
    });
  });

  // POST /v1/reports/messages — reporter writes to the analyst. Anonymous inbox, no e-mail.
  app.post('/messages', async (c) => {
    const body = messageSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const blocked = await guard(c, deps, 'message', 10, 60);
    if (blocked) return blocked;
    const row = await authenticate(body.data.claimCode);
    if (!row) return c.json({ error: 'not_found' }, 404);
    await db.query('INSERT INTO report_messages (report_id, direction, body_enc) VALUES ($1, $2, $3)',
      [row.id, 'inbound', encrypt(cfg.reportKeys, body.data.body, `${row.ref}|message`)]);
    return c.json({ ok: true }, 201);
  });

  // DELETE /v1/reports — self-service erasure (GDPR Art. 17). The claim code is the proof; no identity needed.
  app.delete('/', async (c) => {
    const body = codeSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const blocked = await guard(c, deps, 'delete', 10, 60);
    if (blocked) return blocked;
    const row = await authenticate(body.data.claimCode);
    if (!row) return c.json({ error: 'not_found' }, 404);
    await db.query('DELETE FROM reports WHERE id = $1', [row.id]); // events and messages cascade
    return c.body(null, 204);
  });

  return app;
}
