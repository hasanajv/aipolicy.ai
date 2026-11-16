// POST /v2/reports — the Report AI bias form (codebook v3, coded answers). Reporter-facing lookup, messages and deletion
// stay on /v1/reports: they only need the claim code, which works for reports from either version.
import { Hono } from 'hono';
import { guard, readJson, type Deps, type Env } from '../app.js';
import { encrypt, encryptOpt, hashSecret, newReference, hmac } from '../crypto.js';
import { reportV2Schema, label, consentTextHash, instrument, normaliseStory } from '../instrument.js';
import { triage, orgKey } from '../registry/triage.js';

export function reportV2Routes(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<Env>();

  app.post('/', async (c) => {
    const parsed = reportV2Schema.safeParse(await readJson(c));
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

    const r = parsed.data, a = r.answers, t = r.text as Record<string, string | undefined>;
    const story = t.story!; // required by the schema
    const multi = (id: string) => ((a as Record<string, string[] | undefined>)[id] ?? []).map((code) => label(id, code));
    const one = (id: string) => { const v = (a as Record<string, string | undefined>)[id]; return v ? label(id, v) : null; };
    const fingerprint = hmac(cfg.hashSecret, `story|${normaliseStory(story)}`);
    const tri = triage(a as Record<string, string | string[] | undefined>, { wantHelp: r.wantHelp, texts: [story, t.additional_notes] });

    for (let attempt = 0; attempt < 5; attempt++) {
      const { ref, secret, claimCode } = newReference();
      const aad = (field: string) => `${ref}|${field}`;
      // Legacy label columns stay populated so v1 dashboards and the analyst queue keep working.
      const inserted = await db.query(
        `INSERT INTO reports (ref, claim_hash, sector, decision_outcome, country, timing, ai_involvement, confidence,
           reporter_role, age_band, gender, people_affected, human_review, severity, bias_basis, evidence_types,
           desired_outcomes, org_enc, system_enc, link_enc, story_enc, notes_enc, want_help, consent_research,
           consent_publish, consent_contact, consent_version, expires_on,
           instrument_version, answers, meta, consent_share, consent_quote, consent_text_hash, story_fingerprint, priority, flags, org_key)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,
           (current_date + make_interval(months => $28::int))::date, $29, $30::jsonb, $31::jsonb, $32, $33, $34, $35, $36, $37, $38)
         ON CONFLICT (ref) DO NOTHING RETURNING id`,
        [ref, await hashSecret(secret), one('sector'), one('decision_outcome'), one('country'), one('timing'), one('ai_involvement'),
          one('confidence'), one('role'), one('age'), one('gender'), one('people_affected'), one('human_review'),
          Number(a.severity), multi('bias_basis'), multi('evidence'), multi('desired_outcomes'),
          encryptOpt(cfg.reportKeys, t.org, aad('org')), encryptOpt(cfg.reportKeys, t.system, aad('system')),
          encryptOpt(cfg.reportKeys, t.link, aad('link')), encrypt(cfg.reportKeys, story, aad('story')),
          encryptOpt(cfg.reportKeys, t.additional_notes, aad('notes')), r.wantHelp, r.consents.research,
          r.consents.publish, false, cfg.consentVersion, cfg.reportRetentionMonths,
          instrument.version, JSON.stringify(a), JSON.stringify(r.meta),
          r.consents.share, r.consents.quote, consentTextHash, fingerprint, tri.priority, tri.flags, orgKey(cfg.hashSecret, t.org)],
      );
      const id = (inserted.rows[0] as { id?: string } | undefined)?.id;
      if (!id) continue;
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

  return app;
}
