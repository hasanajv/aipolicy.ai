import { Hono } from 'hono';
import { z } from 'zod';
import { guard, readJson, type Deps, type Env } from '../app.js';
import { encrypt, encryptOpt, decrypt, hashSecret, verifySecret, dummyVerify, newReference, parseClaimCode, hmac } from '../crypto.js';
import { toBuffer } from '../db.js';

const s = (max: number) => z.string().trim().max(max);
const labels = z.array(s(80)).max(20).default([]);

export const reportSchema = z.object({
  sector: s(120).min(1),
  decisionOutcome: s(200).min(1),
  country: s(80).min(1),
  timing: s(60).optional(),
  aiInvolvement: s(200).min(1),
  confidence: s(40).optional(),
  role: s(120).optional(),
  age: s(30).optional(),
  gender: s(40).optional(),
  org: s(200).optional(),
  system: s(200).optional(),
  link: s(500).optional(),
  peopleAffected: s(40).optional(),
  humanReview: s(60).optional(),
  biasBasis: labels.refine((a) => a.length > 0, 'at least one basis'),
  severity: z.number().int().min(1).max(5),
  evidence: labels,
  desiredOutcomes: labels,
  story: s(10_000).min(1),
  additionalNotes: s(5_000).optional(),
  wantHelp: z.boolean().default(false),
  consentResearch: z.boolean().default(false),
  consentPublish: z.boolean().default(false),
  consentContact: z.boolean().default(false),
  captchaToken: z.string().max(4096).optional(),
}).strict();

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

  // POST /v1/reports — anonymous submission. Returns the claim code exactly once.
  app.post('/', async (c) => {
    const parsed = reportSchema.safeParse(await readJson(c));
    if (!parsed.success) return c.json({ error: 'invalid', fields: parsed.error.issues.map((i) => i.path.join('.')) }, 400);
    const blocked = await guard(c, deps, 'report', 5, 60, parsed.data.captchaToken);
    if (blocked) return blocked;

    const idem = c.req.header('idempotency-key');
    const idemHash = idem ? hmac(cfg.hashSecret, `idem|${idem}`) : null;
    if (idemHash) {
      const { rows } = await db.query('INSERT INTO idempotency_keys (key_hash) VALUES ($1) ON CONFLICT DO NOTHING RETURNING key_hash', [idemHash]);
      if (!rows.length) return c.json({ error: 'duplicate_submission' }, 409);
    }
    try {

    const r = parsed.data;
    for (let attempt = 0; attempt < 5; attempt++) {
      const { ref, secret, claimCode } = newReference();
      const aad = (field: string) => `${ref}|${field}`;
      const inserted = await db.query(
        `INSERT INTO reports (ref, claim_hash, sector, decision_outcome, country, timing, ai_involvement, confidence,
           reporter_role, age_band, gender, people_affected, human_review, severity, bias_basis, evidence_types,
           desired_outcomes, org_enc, system_enc, link_enc, story_enc, notes_enc, want_help, consent_research,
           consent_publish, consent_contact, consent_version, expires_on)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,
           (current_date + make_interval(months => $28::int))::date)
         ON CONFLICT (ref) DO NOTHING RETURNING id`,
        [ref, await hashSecret(secret), r.sector, r.decisionOutcome, r.country, r.timing ?? null, r.aiInvolvement,
          r.confidence ?? null, r.role ?? null, r.age ?? null, r.gender ?? null, r.peopleAffected ?? null,
          r.humanReview ?? null, r.severity, r.biasBasis, r.evidence, r.desiredOutcomes,
          encryptOpt(cfg.reportKeys, r.org, aad('org')), encryptOpt(cfg.reportKeys, r.system, aad('system')),
          encryptOpt(cfg.reportKeys, r.link, aad('link')), encrypt(cfg.reportKeys, r.story, aad('story')),
          encryptOpt(cfg.reportKeys, r.additionalNotes, aad('notes')), r.wantHelp, r.consentResearch,
          r.consentPublish, r.consentContact, cfg.consentVersion, cfg.reportRetentionMonths],
      );
      const id = (inserted.rows[0] as { id?: string } | undefined)?.id;
      if (!id) continue; // reference collision: try again
      await db.query('UPDATE reports SET priority = GREATEST(severity - 1, 0) WHERE id = $1', [id]);   // legacy form: severity only
      await db.query(`INSERT INTO report_events (report_id, actor, action, to_status) VALUES ($1, 'system', 'received', 'received')`, [id]);
      return c.json({ referenceId: claimCode, status: 'received' }, 201);
    }
    throw new Error('could not allocate a reference');
    } catch (err) {
      // Nothing was stored: free the key so the reporter's retry is accepted instead of answered "duplicate".
      if (idemHash) await db.query('DELETE FROM idempotency_keys WHERE key_hash = $1', [idemHash]).catch(() => {});
      throw err;
    }
  });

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
