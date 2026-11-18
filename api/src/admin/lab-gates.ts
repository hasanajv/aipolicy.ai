// Research → Experiments: the lifecycle gates (milestone M7.1). Mounted inside experimentsAdmin, so it sits behind the
// same area guard (experiments: admins and analysts; never advisors or editors — the firewall).
//
//   GET  /settings/gates                          the three switches (anyone in the area)
//   PUT  /settings/gates                          change them (admin only; logged)
//   GET  /:id/lifecycle                           stage, steps, ethics records, gate records, what blocks a launch
//   POST /:id/ethics                              record an ethics decision for the CURRENT protocol version/fingerprint
//   POST /:id/ethics/:eid/documents?name=…        upload a document (raw body, Content-Type = the file's type, ≤ 10 MB)
//   GET  /:id/ethics/:eid/documents/:did          download it (logged)
//   POST /:id/second-review                       the review after the pilot (four-eyes: not the person who started the pilot)
//   POST /:id/archive · /:id/unarchive            admin only; a label, public pages unchanged
//
// The ethics approver is not decided yet (owner, 18 Nov 2026): the approving body is free text, and the gate that makes a
// record mandatory before a launch is OFF by default.
import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import type { Db } from '../db.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { protocolHash } from '../experiments/design.js';
import { languageStatus } from '../experiments/i18n.js';
import { ETHICS_DECISIONS, currentEthics, ethicsClears, labLifecycle, parseGates, secondReviewDone, unreviewedLanguages, type GateSettings } from '../experiments/lifecycle.js';

export const ETHICS_DOC_MAX = 10 * 1024 * 1024;
const DOC_TYPES: Record<string, string> = {
  'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'text/plain': 'txt',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx', 'application/msword': 'doc', 'application/vnd.oasis.opendocument.text': 'odt',
};
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const DECISION_LABEL: Record<string, string> = { approved: 'approved', approved_with_conditions: 'approved with conditions', not_approved: 'not approved', exempt: 'exempt' };

export async function readGates(db: Db): Promise<GateSettings> {
  return parseGates((await db.query<{ value: unknown }>(`SELECT value FROM settings WHERE key = 'lab.gates'`)).rows[0]?.value);
}

/** Everything the lifecycle needs about one study (the full experiments row). */
export async function gateState(db: Db, e: any) {
  const fingerprint = protocolHash(e);
  const ethics = (await db.query<any>(`SELECT id, protocol_version, protocol_fingerprint, approving_body, decision, exempt_reason, decided_on::text AS decided_on, reference, conditions, note, recorded_by, recorded_at
    FROM experiment_ethics WHERE experiment_id = $1 ORDER BY recorded_at DESC, id DESC`, [e.id])).rows;
  const docs = (await db.query<any>('SELECT id, ethics_id, filename, mime, bytes, sha256, uploaded_by, uploaded_at FROM experiment_ethics_documents WHERE experiment_id = $1 ORDER BY id', [e.id])).rows;
  const gates = (await db.query<any>('SELECT gate, decision, note, protocol_version, protocol_fingerprint, recorded_by, recorded_at FROM experiment_gate_records WHERE experiment_id = $1 ORDER BY recorded_at DESC, id DESC', [e.id])).rows;
  const settings = await readGates(db);
  const current = currentEthics(ethics, fingerprint);
  const unreviewed = unreviewedLanguages(languageStatus(e));
  const soft = ['live', 'paused'].includes(e.status) && e.phase === 'soft';
  // During the pilot the second review must cover the current protocol; once fully launched any approved one is shown as done.
  const secondReview = soft ? secondReviewDone(gates, fingerprint, e.soft_launched_at)
    : gates.some((g) => g.gate === 'second_review' && g.decision === 'approved' && (!e.soft_launched_at || new Date(g.recorded_at) >= new Date(e.soft_launched_at)));
  const life = labLifecycle({ status: e.status, phase: e.phase, results_public: !!e.results_public, archived_at: e.archived_at, full_launched_at: e.full_launched_at, soft_launched_at: e.soft_launched_at,
    ethicsOk: ethicsClears(current), translationsOk: unreviewed.length === 0, secondReview });
  return {
    fingerprint, protocolVersion: e.protocol_version, settings, ...life,
    // Ids are numbers on both engines (PostgreSQL returns int8 as a string).
    ethics: ethics.map((r) => ({ ...r, id: Number(r.id), recorded_at: iso(r.recorded_at), current: r.protocol_fingerprint === fingerprint,
      documents: docs.filter((d) => String(d.ethics_id) === String(r.id)).map((d) => ({ ...d, id: Number(d.id), ethics_id: Number(d.ethics_id), uploaded_at: iso(d.uploaded_at) })) })),
    currentEthics: current ? { id: Number(current.id), decision: current.decision, approving_body: current.approving_body, reference: current.reference, decided_on: current.decided_on } : null,
    ethicsOk: ethicsClears(current), unreviewedLanguages: unreviewed.map((l) => l.code), secondReview,
    gates: gates.map((g) => ({ ...g, recorded_at: iso(g.recorded_at) })),
  };
}

/**
 * Whether a launch may go ahead under the gates that are switched on. `kind`: 'soft' | 'full' (from approved) | 'go-full'
 * (from the pilot). Returns the refusal, or null. A switched-on gate is never overridden, not even by an admin.
 */
export function launchRefusal(st: Awaited<ReturnType<typeof gateState>>, kind: 'soft' | 'full' | 'go-full'): { error: string; message: string; languages?: string[] } | null {
  if (st.settings.ethicsRequired && !st.ethicsOk) return { error: 'ethics_approval_required', message: `No approved ethics record for protocol version ${st.protocolVersion} (its current fingerprint). Record the ethics decision first.` };
  if (st.settings.translationReviewRequired && st.unreviewedLanguages.length) return { error: 'translation_review_required', message: `Offered languages not reviewed: ${st.unreviewedLanguages.join(', ')}.`, languages: st.unreviewedLanguages };
  if (kind === 'go-full' && st.settings.secondReviewRequired && !st.secondReview) return { error: 'second_review_required', message: 'The second review after the pilot is not recorded for the current protocol.' };
  return null;
}
/** The warning the launch screens show while the ethics gate is off. */
export const ethicsWarning = (st: Awaited<ReturnType<typeof gateState>>) => (st.ethicsOk ? null
  : `No ethics approval is recorded for protocol version ${st.protocolVersion}.${st.settings.ethicsRequired ? ' The ethics gate is on: launching is refused until one is recorded.' : ' The ethics gate is switched off, so launching is not blocked — the owner decides who approves studies.'}`);

export function labGatesAdmin(deps: Deps, load: (id: string) => Promise<any>, log: (id: string, actor: string, action: string, note?: string | null) => Promise<unknown>) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const isAdmin = (c: { get: (k: 'staff') => { role: string } }) => c.get('staff').role === 'admin';

  app.get('/settings/gates', async (c) => c.json(await readGates(db)));
  app.put('/settings/gates', async (c) => {
    if (!isAdmin(c)) return c.json({ error: 'not_allowed' }, 403);
    const body = z.object({ ethicsRequired: z.boolean(), translationReviewRequired: z.boolean(), secondReviewRequired: z.boolean() }).partial().strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const next = { ...(await readGates(db)), ...body.data }, s = c.get('staff');
    await db.query(`INSERT INTO settings (key, value, updated_by) VALUES ('lab.gates', $1::jsonb, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify(next), s.name]);
    await audit(deps, s, 'changed the Research Lab gate settings', null, next);
    return c.json(next);
  });

  app.get('/:id/lifecycle', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const st = await gateState(db, e);
    return c.json({ ...st, warning: ethicsWarning(st), refusals: { soft: launchRefusal(st, 'soft'), full: launchRefusal(st, 'full'), goFull: launchRefusal(st, 'go-full') } });
  });

  const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)), 'not a date');
  const ethicsSchema = z.object({
    approving_body: z.string().trim().min(2).max(300), decision: z.enum(ETHICS_DECISIONS), exempt_reason: z.string().trim().max(2000).optional(),
    decided_on: day.nullable().optional(), reference: z.string().trim().max(120).optional(), conditions: z.string().trim().max(4000).optional(), note: z.string().trim().max(2000).optional(),
  }).strict();
  app.post('/:id/ethics', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const body = ethicsSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const d = body.data, s = c.get('staff');
    if (d.decision === 'exempt' && !d.exempt_reason) return c.json({ error: 'invalid', fields: ['exempt_reason'], message: 'An exemption needs its reason.' }, 400);
    if (d.decision === 'approved_with_conditions' && !d.conditions) return c.json({ error: 'invalid', fields: ['conditions'], message: 'List the conditions.' }, 400);
    const fp = protocolHash(e);
    const { rows } = await db.query<{ id: string }>(`INSERT INTO experiment_ethics (experiment_id, protocol_version, protocol_fingerprint, approving_body, decision, exempt_reason, decided_on, reference, conditions, note, recorded_by, recorded_by_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [e.id, e.protocol_version, fp, d.approving_body, d.decision, d.decision === 'exempt' ? d.exempt_reason : null, d.decided_on ?? null, d.reference || null, d.conditions || null, d.note || null, s.name, s.id]);
    await log(e.id, s.name, 'ethics', `Ethics decision recorded for protocol version ${e.protocol_version}: ${DECISION_LABEL[d.decision]} (${d.approving_body}${d.reference ? `, ref. ${d.reference}` : ''})`);
    await audit(deps, s, 'recorded an ethics decision for an experiment', e.title, { decision: d.decision, protocol_version: e.protocol_version });
    return c.json({ id: Number(rows[0]!.id) }, 201);
  });

  const ethicsRow = async (expId: string, eid: string) => (/^\d+$/.test(eid) ? (await db.query<any>('SELECT id FROM experiment_ethics WHERE id = $1 AND experiment_id = $2', [eid, expId])).rows[0] ?? null : null);
  app.post('/:id/ethics/:eid/documents', async (c) => {
    const e = await load(c.req.param('id'));
    const r = e && await ethicsRow(e.id, c.req.param('eid'));
    if (!e || !r) return c.json({ error: 'not_found' }, 404);
    const mime = (c.req.header('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
    if (!DOC_TYPES[mime]) return c.json({ error: 'unsupported_type', allowed: Object.keys(DOC_TYPES) }, 415);
    const data = new Uint8Array(await c.req.arrayBuffer());
    if (!data.length) return c.json({ error: 'empty' }, 400);
    if (data.length > ETHICS_DOC_MAX) return c.json({ error: 'payload_too_large' }, 413);
    const raw = (c.req.query('name') ?? '').normalize('NFKC').replace(/[^\p{L}\p{N} ._()-]+/gu, '_').trim().slice(0, 120);
    const filename = (raw || 'document').replace(/\.[a-z0-9]{1,5}$/i, '') + '.' + DOC_TYPES[mime];
    const sha = crypto.createHash('sha256').update(data).digest('hex'), s = c.get('staff');
    const { rows } = await db.query<{ id: string }>('INSERT INTO experiment_ethics_documents (ethics_id, experiment_id, filename, mime, bytes, sha256, data, uploaded_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',
      [r.id, e.id, filename, mime, data.length, sha, data, s.name]);
    await log(e.id, s.name, 'ethics', `Ethics document added: ${filename}`);
    await audit(deps, s, 'added an ethics document to an experiment', e.title, { filename, bytes: data.length });
    return c.json({ id: Number(rows[0]!.id), filename, bytes: data.length, sha256: sha }, 201);
  });
  app.get('/:id/ethics/:eid/documents/:did', async (c) => {
    const e = await load(c.req.param('id'));
    const did = c.req.param('did');
    if (!e || !/^\d+$/.test(did) || !/^\d+$/.test(c.req.param('eid'))) return c.json({ error: 'not_found' }, 404);
    const d = (await db.query<{ filename: string; mime: string; data: Uint8Array }>('SELECT filename, mime, data FROM experiment_ethics_documents WHERE id = $1 AND ethics_id = $2 AND experiment_id = $3', [did, c.req.param('eid'), e.id])).rows[0];
    if (!d) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'downloaded an ethics document', `${e.title} · ${d.filename}`);
    return c.body(new Uint8Array(d.data), 200, { 'Content-Type': d.mime, 'Content-Disposition': `attachment; filename="${d.filename.replace(/"/g, '')}"`, 'X-Content-Type-Options': 'nosniff' });
  });

  /** The review after the pilot: by someone other than the person who started the pilot (an admin may do it anyway; noted). */
  app.post('/:id/second-review', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    if (!(['live', 'paused'].includes(e.status) && e.phase === 'soft')) return c.json({ error: 'wrong_status', status: e.status }, 409);
    const body = z.object({ decision: z.enum(['approved', 'changes_requested']), note: z.string().trim().min(5).max(2000) }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'reason_required' }, 400);
    const s = c.get('staff');
    const starter = (await db.query<{ actor: string }>(`SELECT actor FROM experiment_events WHERE experiment_id = $1 AND action = 'launch' AND note LIKE 'Soft launch%' ORDER BY at DESC, id DESC LIMIT 1`, [e.id])).rows[0]?.actor;
    if (starter === s.name && !isAdmin(c)) return c.json({ error: 'second_person_required' }, 403);
    await db.query(`INSERT INTO experiment_gate_records (experiment_id, gate, decision, note, protocol_version, protocol_fingerprint, recorded_by) VALUES ($1,'second_review',$2,$3,$4,$5,$6)`,
      [e.id, body.data.decision, body.data.note, e.protocol_version, protocolHash(e), s.name]);
    await log(e.id, s.name, 'second-review', `${body.data.decision === 'approved' ? 'Second review after the pilot: ready for the full launch' : 'Second review after the pilot: changes requested'} — ${body.data.note}${starter === s.name ? ' (recorded by the person who started the pilot; admin)' : ''}`);
    await audit(deps, s, 'recorded the second review of an experiment', e.title, { decision: body.data.decision });
    return c.json({ ok: true });
  });

  for (const [action, gate] of [['archive', 'archive'], ['unarchive', 'unarchive']] as const) {
    app.post(`/:id/${action}`, async (c) => {
      if (!isAdmin(c)) return c.json({ error: 'not_allowed' }, 403);
      const e = await load(c.req.param('id'));
      if (!e) return c.json({ error: 'not_found' }, 404);
      if (e.status !== 'closed' || (action === 'archive') === !!e.archived_at) return c.json({ error: 'wrong_status', status: e.status }, 409);
      const note = ((await readJson(c)) as { note?: string } | undefined)?.note?.toString().trim().slice(0, 2000) || null;
      const s = c.get('staff');
      await db.query(`UPDATE experiments SET archived_at = ${action === 'archive' ? 'now()' : 'NULL'}, updated_at = now() WHERE id = $1`, [e.id]);
      await db.query(`INSERT INTO experiment_gate_records (experiment_id, gate, decision, note, protocol_version, protocol_fingerprint, recorded_by) VALUES ($1,$2,'recorded',$3,$4,$5,$6)`,
        [e.id, gate, note, e.protocol_version, protocolHash(e), s.name]);
      await log(e.id, s.name, action, note);
      await audit(deps, s, action === 'archive' ? 'archived an experiment' : 'took an experiment out of the archive', e.title);
      return c.json({ ok: true });
    });
  }
  return app;
}
