// Advisory → engagements (roles: admin, advisor) and the firewall register (roles: admin, analyst).
//
// The website's methodology makes three promises this module enforces:
//   1. The firewall — Advisory is never given advance notice of an investigation touching its clients.
//      Advisors cannot read the firewall register. An engagement that matches it is simply "waiting for an
//      independence review", which is also what every new engagement shows until the check has run.
//   2. Recusal — no engagement with an organisation under open investigation or examined by Research.
//      A match puts the engagement on hold; only an admin can decline it or clear it, with a written reason.
//   3. No client veto — an engagement cannot start until the contract is confirmed to contain no veto over findings.
// Work on an active engagement follows the Advisory method on the website: Scope → Data audit → Measure → Remediate → Certify.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, requireArea, type AdminEnv } from './auth.js';

export const SERVICES = ['Bias audit', 'EU AI Act conformity assessment', 'ISO/IEC 42001 readiness', 'Expert report', 'Workshop'];
export const STEPS = ['Scope', 'Data audit', 'Measure', 'Remediate', 'Certify'] as const;
const STAGES = ['enquiry', 'scoping', 'proposal', 'active', 'delivered', 'closed', 'declined'] as const;
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());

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

export function advisoryAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const isAdmin = (c: { get: (k: 'staff') => { role: string } }) => c.get('staff').role === 'admin';
  const log = (id: string, actor: string, action: string, note?: string | null) =>
    db.query('INSERT INTO engagement_events (engagement_id, actor, action, note) VALUES ($1,$2,$3,$4)', [id, actor, action, note ?? null]);

  /** Returns the open firewall entry an organisation matches, if any. */
  async function conflictFor(org: string) {
    const { rows } = await db.query<{ id: number; organisation: string; aliases: string[]; reason: string }>('SELECT id, organisation, aliases, reason FROM firewall_entries WHERE closed_at IS NULL');
    return rows.find((f) => [f.organisation, ...f.aliases].some((n) => sameOrg(org, n))) ?? null;
  }
  /** Runs the independence check for one engagement and records the result. */
  async function check(id: string, org: string, actor: string) {
    const hit = await conflictFor(org);
    const cur = (await db.query<{ independence: string }>('SELECT independence FROM engagements WHERE id = $1', [id])).rows[0]!;
    if (hit && !['held', 'declined'].includes(cur.independence)) {
      await db.query(`UPDATE engagements SET independence = 'held', independence_note = $2, updated_at = now() WHERE id = $1`, [id, `Matches firewall entry #${hit.id} (${hit.organisation}, ${hit.reason === 'research_study' ? 'Research study' : 'Registry investigation'})`]);
      await log(id, 'system', 'independence review needed');
      await audit(deps, null, 'firewall hold on an engagement', org);
    } else if (!hit && cur.independence === 'pending') {
      await db.query(`UPDATE engagements SET independence = 'clear', updated_at = now() WHERE id = $1`, [id]);
      await log(id, 'system', 'independence check clear');
    }
    void actor;
  }
  /** What an advisor may see about independence: never the register, never the reason. */
  const shown = (e: any, admin: boolean) => {
    const out: any = { ...e, created_at: iso(e.created_at), updated_at: iso(e.updated_at) };
    if (!admin) {
      delete out.independence_note;
      if (['held', 'pending'].includes(out.independence)) out.independence = 'review';
    }
    return out;
  };

  // ---------------------------------------------------------------- engagements
  const eng = new Hono<AdminEnv>();
  eng.use('*', requireArea('advisory'));

  eng.get('/', async (c) => {
    const { rows } = await db.query<any>(`SELECT e.id, e.client_org, e.service, e.stage, e.step, e.independence, e.independence_note, e.no_veto_confirmed, e.value_chf, e.due_on::text AS due_on,
        e.created_at, e.updated_at, u.name AS owner FROM engagements e LEFT JOIN staff_users u ON u.id = e.owner_id ORDER BY e.updated_at DESC`);
    return c.json({ items: rows.map((e) => shown(e, isAdmin(c))), services: SERVICES, steps: STEPS });
  });

  const engSchema = z.object({
    client_org: z.string().trim().min(2).max(200), contact_name: z.string().trim().max(120).optional().default(''), contact_email: z.union([z.email().max(254), z.literal('')]).optional().default(''),
    service: z.string().trim().min(2).max(80), system_desc: z.string().trim().max(3000).optional().default(''), value_chf: z.number().int().min(0).max(100_000_000).nullable().optional(),
    due_on: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal('')]).nullable().optional(), enquiry_id: z.number().int().nullable().optional(), notes: z.string().trim().max(5000).optional(),
  }).strict();

  eng.post('/', async (c) => {
    const body = engSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const d = body.data, s = c.get('staff');
    const { rows } = await db.query<{ id: string }>(`INSERT INTO engagements (client_org, contact_name, contact_email, service, system_desc, value_chf, due_on, enquiry_id, notes, owner_id, created_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [d.client_org, d.contact_name || null, d.contact_email || null, d.service, d.system_desc, d.value_chf ?? null, d.due_on || null, d.enquiry_id ?? null, d.notes ?? '', s.id, s.name]);
    const id = rows[0]!.id;
    await log(id, s.name, 'created');
    if (d.enquiry_id) await db.query('UPDATE contact_enquiries SET handled_at = COALESCE(handled_at, now()), handled_by = COALESCE(handled_by, $2) WHERE id = $1', [d.enquiry_id, s.name]);
    await check(id, d.client_org, s.name);
    await audit(deps, s, 'opened an engagement', d.client_org);
    return c.json({ id }, 201);
  });

  const load = async (id: string) => (/^[0-9a-f-]{36}$/i.test(id) ? (await db.query<any>('SELECT e.*, e.due_on::text AS due_on, u.name AS owner FROM engagements e LEFT JOIN staff_users u ON u.id = e.owner_id WHERE e.id = $1', [id])).rows[0] ?? null : null);

  eng.get('/:id', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const events = (await db.query<any>('SELECT actor, action, note, at FROM engagement_events WHERE engagement_id = $1 ORDER BY at DESC, id DESC', [e.id])).rows
      .filter((x) => isAdmin(c) || !/independence (review|cleared|declined)/.test(x.action) || x.action === 'independence check clear')
      .map((x) => ({ ...x, at: iso(x.at), note: isAdmin(c) ? x.note : null }));
    return c.json({ ...shown(e, isAdmin(c)), events, services: SERVICES, steps: STEPS });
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
    if (d.client_org && d.client_org !== e.client_org) {
      // A new client name must be checked again from scratch.
      await db.query(`UPDATE engagements SET independence = 'pending', independence_note = NULL WHERE id = $1 AND independence IN ('clear','pending')`, [e.id]);
      await check(e.id, d.client_org as string, c.get('staff').name);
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

  eng.post('/:id/stage', async (c) => {
    const body = z.object({ stage: z.enum(STAGES), step: z.enum(STEPS).nullable().optional(), note: z.string().trim().max(2000).optional() }).strict().safeParse(await readJson(c));
    const e = await load(c.req.param('id'));
    if (!body.success || !e) return c.json({ error: 'invalid' }, 400);
    const { stage, note } = body.data;
    const step = stage === 'active' ? (body.data.step ?? e.step ?? 'Scope') : null;
    const independent = ['clear', 'cleared_by_director'].includes(e.independence);
    if (['proposal', 'active', 'delivered'].includes(stage) && !independent) return c.json({ error: 'independence_review' }, 409);
    if (stage === 'active' && !e.no_veto_confirmed) return c.json({ error: 'no_veto_required' }, 409);
    if (stage === 'declined' && !note) return c.json({ error: 'reason_required' }, 400);
    await db.query('UPDATE engagements SET stage = $2, step = $3, updated_at = now() WHERE id = $1', [e.id, stage, step]);
    await log(e.id, c.get('staff').name, stage === 'active' && e.stage === 'active' ? `step: ${step}` : `moved to ${stage}${step ? ` (${step})` : ''}`, note);
    await audit(deps, c.get('staff'), `moved an engagement to ${stage}${step ? ` · ${step}` : ''}`, e.client_org);
    return c.json({ ok: true });
  });

  // Admin only: decide a firewall hold.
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
    await audit(deps, s, body.data.decision === 'clear' ? 'cleared a firewall hold' : 'declined an engagement (firewall)', e.client_org);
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
    }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const d = body.data, s = c.get('staff');
    const { rows } = await db.query<{ id: number }>('INSERT INTO firewall_entries (organisation, aliases, reason, note, report_ref, opened_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
      [d.organisation, d.aliases, d.reason, d.note ?? null, d.report_ref || null, s.name]);
    // Re-check every engagement that is not finished: a new entry can put an existing one on hold.
    const open = (await db.query<{ id: string; client_org: string }>(`SELECT id, client_org FROM engagements WHERE stage NOT IN ('closed','declined')`)).rows;
    let holds = 0;
    for (const e of open) {
      const before = (await db.query<{ independence: string }>('SELECT independence FROM engagements WHERE id = $1', [e.id])).rows[0]!.independence;
      if (sameOrg(e.client_org, d.organisation) || d.aliases.some((a) => sameOrg(e.client_org, a))) {
        if (before !== 'held' && before !== 'declined') await db.query(`UPDATE engagements SET independence = 'pending' WHERE id = $1`, [e.id]);
        await check(e.id, e.client_org, s.name);
        if ((await db.query<{ independence: string }>('SELECT independence FROM engagements WHERE id = $1', [e.id])).rows[0]!.independence === 'held' && before !== 'held') holds++;
      }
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
