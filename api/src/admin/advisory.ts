// Advisory → engagements (roles: admin, advisor) and the firewall register (roles: admin, analyst).
//
// The website's methodology makes three promises this module enforces:
//   1. The firewall — Advisory is never given advance notice of an investigation touching its clients.
//      Advisors cannot read the firewall register. An engagement that matches it is simply "waiting for an
//      independence review", which is also what every new engagement shows until the check has run.
//   2. Recusal — no engagement with an organisation under open investigation or examined by Research.
//      A match puts the engagement on hold; only an admin can decline it or clear it, with a written reason.
//   3. No client veto — work cannot start until the contract is confirmed to contain no veto over findings.
//
// Lifecycle (brief §12, milestone M7.4; migration 050 mapped the earlier stages):
//   ENQUIRY → SCREENING → CONFLICT CHECK → SCOPING → PROPOSAL → APPROVAL → ENGAGEMENT → DELIVERY → REPORT → CLOSE
// enforced here, on the server: one step forward at a time (each with its own condition), one step back with a note,
// "declined" from any open stage with a reason. The conflict check is mandatory before scoping. The move from APPROVAL
// to ENGAGEMENT is only possible through a documented approval (admin, with a reason, stored in engagement_approvals).
// Work during DELIVERY follows the Advisory method on the website: Scope → Data audit → Measure → Remediate → Report.
// aipolicy does not certify systems (owner decision 18 Nov 2026): there is no certification step.
//
// Advisors never reach Registry reports or unpublished research: this module only reads the firewall register's names
// (to match them) and never returns them to an advisor; the admin route inventory test proves the area guards.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, requireArea, type AdminEnv } from './auth.js';

export const SERVICES = ['Bias audit', 'EU AI Act conformity assessment', 'ISO/IEC 42001 readiness', 'Expert report', 'Workshop'];
/** The Advisory method on the website (site/src/content/arms/advisory.json "steps"). */
export const STEPS = ['Scope', 'Data audit', 'Measure', 'Remediate', 'Report'] as const;
/** Work steps inside DELIVERY; the fifth step ("Report") is the REPORT stage itself. */
const WORK_STEPS = ['Scope', 'Data audit', 'Measure', 'Remediate'] as const;
export const LIFECYCLE = ['enquiry', 'screening', 'conflict_check', 'scoping', 'proposal', 'approval', 'engagement', 'delivery', 'report', 'closed'] as const;
export const STAGES = [...LIFECYCLE, 'declined'] as const;
export type Stage = (typeof STAGES)[number];
const OPEN = LIFECYCLE.filter((s) => s !== 'closed') as Stage[];
/** Stages that need a clear independence result (the firewall). */
const NEEDS_INDEPENDENCE: Stage[] = ['scoping', 'proposal', 'approval', 'engagement', 'delivery', 'report'];
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());

export type TransitionCheck = { ok: true } | { ok: false; status: 400 | 409; error: string };
/**
 * Whether an engagement may move from its stage to `to`. Pure: the route supplies the facts.
 * Forward moves go one stage at a time; backward moves one stage with a note; closing early and declining need a reason.
 */
export function canMove(e: { stage: string; independent: boolean; noVeto: boolean; checkedForCurrentName: boolean; screeningNote: string | null }, to: Stage, note: string | undefined, viaApproval = false): TransitionCheck {
  const from = e.stage as Stage;
  if (!OPEN.includes(from)) return { ok: false, status: 409, error: 'finished' };
  if (to === 'declined') return note ? { ok: true } : { ok: false, status: 400, error: 'reason_required' };
  if (to === 'closed') return from === 'report' || note ? { ok: true } : { ok: false, status: 400, error: 'reason_required' };
  const i = LIFECYCLE.indexOf(from as (typeof LIFECYCLE)[number]), j = LIFECYCLE.indexOf(to as (typeof LIFECYCLE)[number]);
  if (j === i) return to === 'delivery' ? { ok: true } : { ok: false, status: 409, error: 'same_stage' };   // a step change inside delivery
  if (j === i - 1) {
    if (to === 'engagement' || from === 'engagement') return { ok: false, status: 409, error: 'not_allowed_back' };   // an approved engagement is not un-approved by moving it
    return note ? { ok: true } : { ok: false, status: 400, error: 'reason_required' };
  }
  if (j !== i + 1) return { ok: false, status: 409, error: 'skip_not_allowed' };
  if (to === 'conflict_check' && !(note || e.screeningNote)) return { ok: false, status: 400, error: 'screening_note_required' };
  if (to === 'scoping' && !e.checkedForCurrentName) return { ok: false, status: 409, error: 'conflict_check_required' };
  if (NEEDS_INDEPENDENCE.includes(to) && !e.independent) return { ok: false, status: 409, error: 'independence_review' };
  if (to === 'engagement' && !viaApproval) return { ok: false, status: 409, error: 'approval_required' };
  if ((to === 'engagement' || to === 'delivery') && !e.noVeto) return { ok: false, status: 409, error: 'no_veto_required' };
  return { ok: true };
}

const SUFFIXES = new Set(['gmbh', 'ag', 'sa', 'sarl', 'sas', 'inc', 'incorporated', 'ltd', 'limited', 'llc', 'llp', 'plc', 'corp', 'corporation', 'co', 'company', 'bv', 'nv', 'se', 'spa', 'srl', 'kg', 'oy', 'ab', 'as', 'asa', 'holding', 'holdings', 'group', 'the']);
/** "Example Insurer AG" → "example insurer"; accents and punctuation removed. */
export const normaliseOrg = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ')
  .split(' ').filter((w) => w && !SUFFIXES.has(w)).join(' ');
/** Same organisation if the normalised names are equal, or one contains the other as whole words (min. 4 letters). */
export function sameOrg(a: string, b: string) {
  const x = normaliseOrg(a), y = normaliseOrg(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.replace(/ /g, '').length >= 4 && ` ${long} `.includes(` ${short} `);
}

// ------------------------------------------------------------------ conflict check: name match + entity hook
export type FirewallRow = { id: number; organisation: string; aliases: string[]; reason: string; entity_ref: string | null; opened_at: string | Date };
export type ConflictMatch = { firewall_entry_id: number; via: 'name' | 'alias' | 'entity'; organisation: string; reason: string; ref?: string };
/**
 * Entity-based matching hook. Today: an engagement's `client_entity_ref` equals a firewall entry's `entity_ref`
 * (both free text, e.g. a canonical entity id once those exist). When canonical entities are available (migrations
 * 046–049, built in parallel), install a matcher that resolves aliases, parents and subsidiaries with setEntityMatcher();
 * nothing else in this module has to change. The name match always runs as well.
 */
export type EntityMatcher = (client: { client_org: string; client_entity_ref: string | null }, entries: FirewallRow[]) => Promise<ConflictMatch[]> | ConflictMatch[];
const refKey = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();
export const sameRefMatcher: EntityMatcher = (client, entries) => (refKey(client.client_entity_ref)
  ? entries.filter((f) => refKey(f.entity_ref) && refKey(f.entity_ref) === refKey(client.client_entity_ref))
    .map((f) => ({ firewall_entry_id: f.id, via: 'entity' as const, organisation: f.organisation, reason: f.reason, ref: f.entity_ref! }))
  : []);
let entityMatcher: EntityMatcher = sameRefMatcher;
export function setEntityMatcher(m: EntityMatcher | null) { entityMatcher = m ?? sameRefMatcher; }

export async function conflictMatches(client: { client_org: string; client_entity_ref: string | null }, entries: FirewallRow[]): Promise<ConflictMatch[]> {
  const out: ConflictMatch[] = [];
  for (const f of entries) {
    if (sameOrg(client.client_org, f.organisation)) out.push({ firewall_entry_id: f.id, via: 'name', organisation: f.organisation, reason: f.reason });
    else if (f.aliases.some((a) => sameOrg(client.client_org, a))) out.push({ firewall_entry_id: f.id, via: 'alias', organisation: f.organisation, reason: f.reason });
  }
  for (const m of await entityMatcher(client, entries)) if (!out.some((x) => x.firewall_entry_id === m.firewall_entry_id)) out.push(m);
  return out;
}

export function advisoryAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const isAdmin = (c: { get: (k: 'staff') => { role: string } }) => c.get('staff').role === 'admin';
  const log = (id: string, actor: string, action: string, note?: string | null) =>
    db.query('INSERT INTO engagement_events (engagement_id, actor, action, note) VALUES ($1,$2,$3,$4)', [id, actor, action, note ?? null]);
  const reasonLabel = (r: string) => (r === 'research_study' ? 'Research study' : 'Registry investigation');

  /**
   * Runs the conflict check for one engagement and records it (engagement_conflict_checks). A match puts the engagement
   * on hold unless it is already held or declined; an engagement a director cleared is held again only by a firewall
   * entry opened after that decision. No match turns a pending check clear; a hold stays until an admin decides.
   */
  async function runCheck(id: string, actor: string): Promise<'clear' | 'match'> {
    const cur = (await db.query<{ independence: string; client_org: string; client_entity_ref: string | null }>('SELECT independence, client_org, client_entity_ref FROM engagements WHERE id = $1', [id])).rows[0]!;
    const entries = (await db.query<FirewallRow>('SELECT id, organisation, aliases, reason, entity_ref, opened_at FROM firewall_entries WHERE closed_at IS NULL ORDER BY id')).rows;
    let hits = await conflictMatches(cur, entries);
    const method = cur.client_entity_ref || entries.some((f) => f.entity_ref) ? 'name+entity' : 'name';
    await db.query('INSERT INTO engagement_conflict_checks (engagement_id, client_org, client_entity_ref, method, result, matches, checked_by) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7)',
      [id, cur.client_org, cur.client_entity_ref, method, hits.length ? 'match' : 'clear', JSON.stringify(hits), actor]);
    await db.query('UPDATE engagements SET conflict_checked_at = now(), conflict_checked_org = client_org WHERE id = $1', [id]);
    if (cur.independence === 'cleared_by_director' && hits.length) {
      const cleared = (await db.query<{ at: string }>(`SELECT max(at) AS at FROM engagement_approvals WHERE engagement_id = $1 AND kind = 'independence' AND decision = 'cleared'`, [id])).rows[0]?.at;
      const opened = new Map(entries.map((f) => [f.id, new Date(f.opened_at).getTime()]));
      if (cleared) hits = hits.filter((h) => (opened.get(h.firewall_entry_id) ?? 0) >= new Date(cleared).getTime());
    }
    const hit = hits[0];
    if (hit && !['held', 'declined'].includes(cur.independence)) {
      await db.query(`UPDATE engagements SET independence = 'held', independence_note = $2, updated_at = now() WHERE id = $1`,
        [id, `Matches firewall entry #${hit.firewall_entry_id} (${hit.organisation}, ${reasonLabel(hit.reason)}${hit.via === 'entity' ? `, same entity reference ${hit.ref}` : hit.via === 'alias' ? ', by another name' : ''})`]);
      await log(id, 'system', 'independence review needed');
      await audit(deps, null, 'firewall hold on an engagement', cur.client_org);
    } else if (!hit && cur.independence === 'pending') {
      await db.query(`UPDATE engagements SET independence = 'clear', updated_at = now() WHERE id = $1`, [id]);
    }
    if (!hit && cur.independence !== 'held') await log(id, 'system', 'independence check clear');
    return hits.length ? 'match' : 'clear';
  }

  /** What an advisor may see about independence: never the register, never the reason. */
  const shown = (e: any, admin: boolean) => {
    const out: any = { ...e, created_at: iso(e.created_at), updated_at: iso(e.updated_at), conflict_checked_at: iso(e.conflict_checked_at) };
    if (!admin) {
      delete out.independence_note;
      if (['held', 'pending'].includes(out.independence)) out.independence = 'review';
    }
    return out;
  };
  const facts = (e: any) => ({ stage: e.stage, independent: ['clear', 'cleared_by_director'].includes(e.independence), noVeto: !!e.no_veto_confirmed,
    checkedForCurrentName: !!e.conflict_checked_at && e.conflict_checked_org === e.client_org, screeningNote: e.screening_note ?? null });

  // ---------------------------------------------------------------- engagements
  const eng = new Hono<AdminEnv>();
  eng.use('*', requireArea('advisory'));

  eng.get('/', async (c) => {
    const { rows } = await db.query<any>(`SELECT e.id, e.client_org, e.service, e.stage, e.step, e.independence, e.independence_note, e.no_veto_confirmed, e.value_chf, e.due_on::text AS due_on,
        e.conflict_checked_at, e.conflict_checked_org, e.created_at, e.updated_at, u.name AS owner FROM engagements e LEFT JOIN staff_users u ON u.id = e.owner_id ORDER BY e.updated_at DESC`);
    return c.json({ items: rows.map((e) => shown(e, isAdmin(c))), services: SERVICES, steps: STEPS, lifecycle: LIFECYCLE });
  });

  const engSchema = z.object({
    client_org: z.string().trim().min(2).max(200), contact_name: z.string().trim().max(120).optional().default(''), contact_email: z.union([z.email().max(254), z.literal('')]).optional().default(''),
    service: z.string().trim().min(2).max(80), system_desc: z.string().trim().max(3000).optional().default(''), value_chf: z.number().int().min(0).max(100_000_000).nullable().optional(),
    due_on: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal('')]).nullable().optional(), enquiry_id: z.number().int().nullable().optional(), notes: z.string().trim().max(5000).optional(),
    client_entity_ref: z.string().trim().max(200).nullable().optional(),
  }).strict();

  eng.post('/', async (c) => {
    const body = engSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const d = body.data, s = c.get('staff');
    const { rows } = await db.query<{ id: string }>(`INSERT INTO engagements (client_org, contact_name, contact_email, service, system_desc, value_chf, due_on, enquiry_id, notes, owner_id, created_by, client_entity_ref)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [d.client_org, d.contact_name || null, d.contact_email || null, d.service, d.system_desc, d.value_chf ?? null, d.due_on || null, d.enquiry_id ?? null, d.notes ?? '', s.id, s.name, d.client_entity_ref || null]);
    const id = rows[0]!.id;
    await log(id, s.name, 'created');
    if (d.enquiry_id) await db.query('UPDATE contact_enquiries SET handled_at = COALESCE(handled_at, now()), handled_by = COALESCE(handled_by, $2) WHERE id = $1', [d.enquiry_id, s.name]);
    // The firewall check runs at once (an early hold), and again when the engagement reaches the conflict-check stage.
    await runCheck(id, 'system');
    await audit(deps, s, 'opened an engagement', d.client_org);
    return c.json({ id }, 201);
  });

  const load = async (id: string) => (/^[0-9a-f-]{36}$/i.test(id) ? (await db.query<any>('SELECT e.*, e.due_on::text AS due_on, u.name AS owner FROM engagements e LEFT JOIN staff_users u ON u.id = e.owner_id WHERE e.id = $1', [id])).rows[0] ?? null : null);

  eng.get('/:id', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const admin = isAdmin(c);
    const events = (await db.query<any>('SELECT actor, action, note, at FROM engagement_events WHERE engagement_id = $1 ORDER BY at DESC, id DESC', [e.id])).rows
      .filter((x) => admin || !/independence (review|cleared|declined)/.test(x.action) || x.action === 'independence check clear')
      .map((x) => ({ ...x, at: iso(x.at), note: admin || !/^independence/.test(x.action) ? x.note : null }));
    const checks = (await db.query<any>('SELECT client_org, client_entity_ref, method, result, matches, checked_by, checked_at FROM engagement_conflict_checks WHERE engagement_id = $1 ORDER BY checked_at DESC, id DESC LIMIT 20', [e.id])).rows
      .map((x) => (admin ? { ...x, checked_at: iso(x.checked_at) } : { client_org: x.client_org, checked_by: x.checked_by, checked_at: iso(x.checked_at), result: x.result === 'clear' ? 'clear' : 'review' }));
    const approvals = (await db.query<any>('SELECT kind, decision, reason, approver_name, approver_role, stage, at FROM engagement_approvals WHERE engagement_id = $1 ORDER BY at DESC, id DESC', [e.id])).rows
      .filter((a) => admin || a.kind === 'proposal').map((a) => ({ ...a, at: iso(a.at) }));
    const nextStage = LIFECYCLE[LIFECYCLE.indexOf(e.stage) + 1] ?? null;
    const next = nextStage && OPEN.includes(e.stage) ? { stage: nextStage, ...canMove(facts(e), nextStage, undefined, nextStage === 'engagement' && admin) } : null;
    return c.json({ ...shown(e, admin), events, conflictChecks: checks, approvals, next, services: SERVICES, steps: STEPS, lifecycle: LIFECYCLE });
  });

  eng.put('/:id', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const raw = await readJson(c);
    const body = engSchema.partial().safeParse(raw);
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    // Only the fields the client sent: the schema's defaults ('') must not overwrite fields that were not edited.
    const sent = new Set(Object.keys((raw ?? {}) as object));
    const d = Object.fromEntries(Object.entries(body.data).filter(([k]) => sent.has(k))) as Record<string, unknown>;
    const cols = Object.keys(d).filter((k) => k !== 'enquiry_id');
    if (cols.length) await db.query(`UPDATE engagements SET ${cols.map((k, i) => `${k} = $${i + 2}`).join(', ')}, updated_at = now() WHERE id = $1`, [e.id, ...cols.map((k) => (d[k] === '' ? null : d[k]))]);
    const renamed = (d.client_org && d.client_org !== e.client_org) || ('client_entity_ref' in d && (d.client_entity_ref || null) !== (e.client_entity_ref || null));
    if (renamed) {
      // A new client name (or entity reference) must be checked again from scratch.
      await db.query(`UPDATE engagements SET independence = 'pending', independence_note = NULL WHERE id = $1 AND independence IN ('clear','pending')`, [e.id]);
      await runCheck(e.id, c.get('staff').name);
    }
    await log(e.id, c.get('staff').name, 'edited');
    return c.json({ ok: true });
  });

  eng.post('/:id/no-veto', async (c) => {
    const body = z.object({ confirmed: z.boolean() }).strict().safeParse(await readJson(c));
    const e = await load(c.req.param('id'));
    if (!body.success || !e) return c.json({ error: 'invalid' }, 400);
    await db.query('UPDATE engagements SET no_veto_confirmed = $2, updated_at = now() WHERE id = $1', [e.id, body.data.confirmed]);
    await log(e.id, c.get('staff').name, body.data.confirmed ? 'confirmed the contract has no client veto' : 'withdrew the no-veto confirmation');
    return c.json({ ok: true });
  });

  /** Run the conflict check again (any time before the engagement is finished). */
  eng.post('/:id/conflict-check', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    if (!OPEN.includes(e.stage)) return c.json({ error: 'finished' }, 409);
    const result = await runCheck(e.id, c.get('staff').name);
    await audit(deps, c.get('staff'), 'ran the conflict check of an engagement', e.client_org);
    const now = (await load(e.id))!;
    return c.json({ ok: true, result: isAdmin(c) ? result : ['clear', 'cleared_by_director'].includes(now.independence) ? 'clear' : 'review' });
  });

  eng.post('/:id/stage', async (c) => {
    const body = z.object({ stage: z.enum(STAGES), step: z.enum(STEPS).nullable().optional(), note: z.string().trim().max(2000).optional() }).strict().safeParse(await readJson(c));
    const e = await load(c.req.param('id'));
    if (!body.success || !e) return c.json({ error: 'invalid' }, 400);
    const { stage, note } = body.data;
    const verdict = canMove(facts(e), stage, note || undefined);
    if (!verdict.ok) return c.json({ error: verdict.error }, verdict.status);
    if (stage === 'delivery' && body.data.step === 'Report') return c.json({ error: 'invalid', fields: ['step'] }, 400);
    const step = stage === 'delivery' ? (body.data.step ?? (WORK_STEPS as readonly string[]).find((x) => x === e.step) ?? 'Scope') : stage === 'report' ? 'Report' : null;
    const s = c.get('staff');
    await db.query(`UPDATE engagements SET stage = $2, step = $3, screening_note = CASE WHEN $2 = 'conflict_check' AND $4::text IS NOT NULL THEN $4 ELSE screening_note END, updated_at = now() WHERE id = $1`, [e.id, stage, step, note || null]);
    const back = LIFECYCLE.indexOf(stage as (typeof LIFECYCLE)[number]) < LIFECYCLE.indexOf(e.stage);
    await log(e.id, s.name, stage === e.stage ? `step: ${step}` : `${back ? 'moved back' : 'moved'} to ${stage}${step ? ` (${step})` : ''}`, note);
    if (stage === 'conflict_check' && e.stage !== 'conflict_check') await runCheck(e.id, 'system');
    await audit(deps, s, `moved an engagement to ${stage}${step ? ` · ${step}` : ''}`, e.client_org);
    return c.json({ ok: true });
  });

  /** Admin only: the documented approval of a proposal (APPROVAL → ENGAGEMENT, or back to PROPOSAL). */
  eng.post('/:id/approval', async (c) => {
    if (!isAdmin(c)) return c.json({ error: 'not_allowed' }, 403);
    const body = z.object({ decision: z.enum(['approve', 'reject']), reason: z.string().trim().min(5).max(2000) }).strict().safeParse(await readJson(c));
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    if (!body.success) return c.json({ error: 'reason_required' }, 400);
    if (e.stage !== 'approval') return c.json({ error: 'wrong_stage', stage: e.stage }, 409);
    const s = c.get('staff'), approve = body.data.decision === 'approve';
    if (approve) { const v = canMove(facts(e), 'engagement', undefined, true); if (!v.ok) return c.json({ error: v.error }, v.status); }
    await db.query(`INSERT INTO engagement_approvals (engagement_id, kind, decision, reason, approver_id, approver_name, approver_role, stage) VALUES ($1,'proposal',$2,$3,$4,$5,$6,$7)`,
      [e.id, approve ? 'approved' : 'rejected', body.data.reason, s.id, s.name, s.accountRole ?? s.role, e.stage]);
    await db.query('UPDATE engagements SET stage = $2, updated_at = now() WHERE id = $1', [e.id, approve ? 'engagement' : 'proposal']);
    await log(e.id, s.name, approve ? 'approved the proposal (moved to engagement)' : 'sent the proposal back', body.data.reason);
    await audit(deps, s, approve ? 'approved an engagement proposal' : 'sent an engagement proposal back', e.client_org, { reason: body.data.reason });
    return c.json({ ok: true });
  });

  // Admin only: decide a firewall hold. The decision is a documented approval (approver, role, reason).
  eng.post('/:id/independence', async (c) => {
    if (!isAdmin(c)) return c.json({ error: 'not_allowed' }, 403);
    const body = z.object({ decision: z.enum(['clear', 'decline']), note: z.string().trim().min(5).max(2000) }).strict().safeParse(await readJson(c));
    const e = await load(c.req.param('id'));
    if (!body.success || !e) return c.json({ error: body.success ? 'not_found' : 'reason_required' }, body.success ? 404 : 400);
    if (e.independence !== 'held') return c.json({ error: 'wrong_status' }, 409);
    const s = c.get('staff');
    if (body.data.decision === 'clear') {
      await db.query(`UPDATE engagements SET independence = 'cleared_by_director', independence_note = independence_note || ' — cleared: ' || $2, updated_at = now() WHERE id = $1`, [e.id, body.data.note]);
      await log(e.id, s.name, 'independence cleared', body.data.note);
    } else {
      await db.query(`UPDATE engagements SET independence = 'declined', stage = 'declined', independence_note = independence_note || ' — declined: ' || $2, updated_at = now() WHERE id = $1`, [e.id, body.data.note]);
      await log(e.id, s.name, 'independence declined', body.data.note);
    }
    await db.query(`INSERT INTO engagement_approvals (engagement_id, kind, decision, reason, approver_id, approver_name, approver_role, stage) VALUES ($1,'independence',$2,$3,$4,$5,$6,$7)`,
      [e.id, body.data.decision === 'clear' ? 'cleared' : 'declined', body.data.note, s.id, s.name, s.accountRole ?? s.role, e.stage]);
    await audit(deps, s, body.data.decision === 'clear' ? 'cleared a firewall hold' : 'declined an engagement (firewall)', e.client_org, { reason: body.data.note });
    return c.json({ ok: true });
  });

  app.route('/engagements', eng);

  // ---------------------------------------------------------------- firewall register
  const fw = new Hono<AdminEnv>();
  fw.use('*', requireArea('firewall'));
  fw.get('/', async (c) => {
    const { rows } = await db.query<any>('SELECT * FROM firewall_entries ORDER BY closed_at IS NOT NULL, opened_at DESC');
    const held = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM engagements WHERE independence = 'held'`)).rows[0]!.n;
    return c.json({ items: rows.map((r) => ({ ...r, opened_at: iso(r.opened_at), closed_at: iso(r.closed_at) })), holds: held });
  });
  fw.post('/', async (c) => {
    const body = z.object({
      organisation: z.string().trim().min(2).max(200), aliases: z.array(z.string().trim().min(2).max(200)).max(10).default([]),
      reason: z.enum(['registry_investigation', 'research_study']), note: z.string().trim().max(1000).optional(), report_ref: z.string().trim().max(20).optional(),
      entity_ref: z.string().trim().max(200).optional(),
    }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const d = body.data, s = c.get('staff');
    const { rows } = await db.query<{ id: number; opened_at: string }>('INSERT INTO firewall_entries (organisation, aliases, reason, note, report_ref, opened_by, entity_ref) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, opened_at',
      [d.organisation, d.aliases, d.reason, d.note ?? null, d.report_ref || null, s.name, d.entity_ref || null]);
    const entry: FirewallRow = { id: rows[0]!.id, organisation: d.organisation, aliases: d.aliases, reason: d.reason, entity_ref: d.entity_ref || null, opened_at: rows[0]!.opened_at };
    // Re-check every engagement that is not finished: a new entry can put an existing one on hold.
    const open = (await db.query<{ id: string; client_org: string; client_entity_ref: string | null; independence: string }>(`SELECT id, client_org, client_entity_ref, independence FROM engagements WHERE stage NOT IN ('closed','declined')`)).rows;
    let holds = 0;
    for (const e of open) {
      if (!(await conflictMatches(e, [entry])).length) continue;
      await runCheck(e.id, s.name);
      if ((await db.query<{ independence: string }>('SELECT independence FROM engagements WHERE id = $1', [e.id])).rows[0]!.independence === 'held' && e.independence !== 'held') holds++;
    }
    await audit(deps, s, 'added an organisation to the firewall register', d.organisation, { holds });
    return c.json({ id: rows[0]!.id, holds }, 201);
  });
  fw.post('/:id/close', async (c) => {
    const id = Number(c.req.param('id'));
    const { rows } = await db.query<{ organisation: string }>('UPDATE firewall_entries SET closed_at = now(), closed_by = $2 WHERE id = $1 AND closed_at IS NULL RETURNING organisation', [id, c.get('staff').name]);
    if (!rows[0]) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'closed a firewall entry', rows[0].organisation);
    return c.json({ ok: true });
  });
  app.route('/firewall', fw);

  return app;
}
