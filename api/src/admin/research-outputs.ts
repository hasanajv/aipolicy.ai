// Research → Research outputs (M7.3). Mounted at /admin/api/research-outputs; capability experiments:view / experiments:edit
// (Research Lab: administrators, Research Analysts, Researchers — admin/permissions.ts). Moved here from the AIPolicy Weekly
// area (/admin/api/newsletter/research-outputs, until 23 Nov 2026): the records, their rules and the public Research library
// are unchanged; only who manages them moved (editors no longer, researchers now). The Weekly still reads the outputs
// classified for it (weekly/collect.ts), as before.
//
// New: links from an output to records of the AI System Evaluation & Audit Observatory (migration 161). A link is proposed
// by a person or by a fixed rule (the output's address or DOI is a source address of the record; no AI) and confirmed or
// rejected by a person, who is recorded with the date. Links are internal: no public page shows them.
//
// Rights inside the area (unchanged from the Weekly): classifying an output Public (or Public with approval), publishing to
// and removing from the library are for administrators.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { scan } from '../weekly/confidential.js';

const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const day = (d: unknown) => (d == null ? null : (d instanceof Date ? d.toISOString() : String(d)).slice(0, 10));
const uuid = /^[0-9a-f-]{36}$/i;
const RECORD_ID = /^[A-Z]{2}-[0-9A-F]{8,12}$/;

export const LINK_RELATIONS = { discusses: 'Discusses the evaluation', cites: 'Cites the evaluation report', evaluates: 'Evaluates the same system', replicates: 'Replicates or re-tests it', uses_data: 'Uses its data' } as const;

/** The address as compared by the link rule: lower-case host without www, no fragment, no trailing slash. */
export function comparableUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    const x = new URL(u.trim());
    return `${x.host.toLowerCase().replace(/^www\./, '')}${x.pathname.replace(/\/+$/, '')}${x.search}`;
  } catch { return null; }
}

export function researchOutputsAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const by = (c: any) => c.get('staff').name as string;
  const admin = (c: any) => c.get('staff').role === 'admin';

  // ---------------------------------------------------------------- the outputs (as in the Weekly area before)
  const roSchema = z.object({ kind: z.enum(['publication', 'working_paper', 'preprint', 'report', 'dataset', 'project_update', 'finding', 'event', 'partnership', 'resource', 'methodology', 'debate']),
    title: z.string().trim().min(3).max(300), authors: z.string().max(400).nullable().optional(), institution: z.string().max(200).nullable().optional(), published_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    topic: z.string().max(80).nullable().optional(), summary: z.string().max(2000).nullable().optional(), key_findings: z.string().max(1500).nullable().optional(), url: z.string().url().max(500).nullable().optional(),
    peer_review: z.enum(['peer_reviewed', 'submitted', 'preprint', 'working_paper', 'not_peer_reviewed', 'not_applicable']).optional(), status: z.enum(['planned', 'in_progress', 'published', 'completed', 'cancelled']).optional(),
    classification: z.enum(['public', 'public_with_approval', 'internal', 'confidential', 'restricted']).optional(),
    // Research library (migration 027): what the public page shows besides the fields above.
    abstract: z.string().max(6000).nullable().optional(), doi: z.string().trim().regex(/^10\.\d{4,9}\/\S+$/).max(200).nullable().optional(), publisher: z.string().max(200).nullable().optional(),
    countries: z.array(z.string().regex(/^[A-Z]{2}$/)).max(40).optional(), topics: z.array(z.string().trim().toLowerCase().min(2).max(60)).max(12).optional(),
    related_record_ids: z.array(z.string().uuid()).max(20).optional(), ai_summary: z.boolean().optional(), updated_note: z.string().max(1000).nullable().optional() }).strict();
  /** On the website? The same rule as the public API (LIBRARY in routes/research.ts). */
  const roLive = isLive;
  const roScan = outputScan;
  /** Linked Hub records must exist (a mistyped id would silently show nothing). */
  const unknownRecords = async (ids?: string[]) => {
    if (!ids?.length) return [];
    const found = new Set((await db.query<{ id: string }>(`SELECT id FROM intel_records WHERE id = ANY($1::uuid[])`, [ids])).rows.map((r) => r.id));
    return ids.filter((i) => !found.has(i.toLowerCase()));
  };
  const noRecord = (c: any, ids: string[]) => c.json({ error: 'unknown_record', message: `No Intelligence Hub record has this id: ${ids.join(', ')}` }, 400);

  app.get('/', async (c) => {
    const rows = (await db.query<any>(`SELECT o.*,
        (SELECT count(*)::int FROM research_output_links l WHERE l.output_id = o.id AND l.state = 'proposed') AS links_proposed,
        (SELECT count(*)::int FROM research_output_links l WHERE l.output_id = o.id AND l.state = 'confirmed') AS links_confirmed
      FROM research_outputs o ORDER BY coalesce(o.published_on, o.created_at::date) DESC LIMIT 200`)).rows;
    return c.json({ items: rows.map((r) => ({ ...r, published_on: day(r.published_on), created_at: iso(r.created_at), updated_at: iso(r.updated_at), classified_at: iso(r.classified_at),
      published_at: iso(r.published_at), reviewed_at: iso(r.reviewed_at), live: roLive(r), scan: roScan(r) })), relations: LINK_RELATIONS });
  });
  app.post('/', async (c) => {
    const b = roSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    const d = b.data;
    if (d.classification && ['public', 'public_with_approval'].includes(d.classification) && !admin(c)) return c.json({ error: 'forbidden', message: 'Only admins classify a record as public.' }, 403);
    const missing = await unknownRecords(d.related_record_ids);
    if (missing.length) return noRecord(c, missing);
    const r = await db.query<{ id: string }>(`INSERT INTO research_outputs (kind, title, authors, institution, published_on, topic, summary, key_findings, url, peer_review, status, classification, classified_by, classified_at, created_by,
        abstract, doi, publisher, countries, topics, related_record_ids, ai_summary, updated_note)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::text[],$20::text[],$21::uuid[],$22,$23) RETURNING id`,
      [d.kind, d.title, d.authors ?? null, d.institution ?? null, d.published_on ?? null, d.topic ?? null, d.summary ?? null, d.key_findings ?? null, d.url ?? null, d.peer_review ?? 'not_applicable', d.status ?? 'planned',
        d.classification ?? 'internal', d.classification ? by(c) : null, d.classification ? new Date() : null, by(c),
        d.abstract ?? null, d.doi ?? null, d.publisher ?? null, d.countries ?? [], d.topics ?? [], d.related_record_ids ?? [], d.ai_summary ?? false, d.updated_note ?? null]);
    await audit(deps, c.get('staff'), 'added a research output', d.title.slice(0, 120), { classification: d.classification ?? 'internal' });
    return c.json({ id: r.rows[0]!.id }, 201);
  });
  app.put('/:id', async (c) => {
    const b = roSchema.partial().safeParse(await readJson(c));
    if (!b.success || !uuid.test(c.req.param('id'))) return c.json({ error: 'invalid' }, 400);
    const d: any = { ...b.data };
    if (d.classification) { if (['public', 'public_with_approval'].includes(d.classification) && !admin(c)) return c.json({ error: 'forbidden', message: 'Only admins classify a record as public.' }, 403); d.classified_by = by(c); d.classified_at = new Date(); }
    const missing = await unknownRecords(d.related_record_ids);
    if (missing.length) return noRecord(c, missing);
    const cols = Object.keys(d);
    if (!cols.length) return c.json({ ok: true });
    const cast: Record<string, string> = { countries: '::text[]', topics: '::text[]', related_record_ids: '::uuid[]' };
    const r = await db.query(`UPDATE research_outputs SET ${cols.map((k, i) => `${k} = $${i + 2}${cast[k] ?? ''}`).join(', ')}, updated_at = now() WHERE id = $1 RETURNING id`, [c.req.param('id'), ...cols.map((k) => d[k])]);
    if (!r.rows.length) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'edited a research output', c.req.param('id'), { fields: cols, classification: d.classification ?? null });
    return c.json({ ok: true });
  });
  // Research library: an admin puts a Public, published/completed output on the website, or takes it off again.
  // Publishing is the editorial review: it records who reviewed the entry (never shown publicly) and when. The same
  // path (publishOutput / unpublishOutput below) is used by Research drafts (admin/research-drafts.ts) after the owner's approval.
  app.post('/:id/publish', async (c) => {
    if (!admin(c)) return c.json({ error: 'forbidden', message: 'Only admins publish to the Research library.' }, 403);
    if (!uuid.test(c.req.param('id'))) return c.json({ error: 'invalid' }, 400);
    const r = await publishOutput(db, c.req.param('id'), by(c));
    if ('error' in r) return c.json({ error: r.error, ...(r.message ? { message: r.message } : {}) }, r.status);
    await audit(deps, c.get('staff'), 'published a research output to the library', c.req.param('id'), { slug: r.slug });
    return c.json({ ok: true, slug: r.slug, path: r.path });
  });
  app.post('/:id/unpublish', async (c) => {
    if (!admin(c)) return c.json({ error: 'forbidden', message: 'Only admins remove an output from the Research library.' }, 403);
    if (!uuid.test(c.req.param('id'))) return c.json({ error: 'invalid' }, 400);
    const r = await unpublishOutput(db, c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'removed a research output from the library', c.req.param('id'), { slug: r.slug });
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- links to Evaluation observatory records
  const output = async (id: string) => (uuid.test(id) ? (await db.query<any>(`SELECT id, title, url, doi FROM research_outputs WHERE id = $1`, [id])).rows[0] ?? null : null);
  const shapeLink = (l: any) => ({ ...l, id: Number(l.id), proposed_at: iso(l.proposed_at), decided_at: iso(l.decided_at) });
  const linksOf = async (outputId: string) => (await db.query<any>(`SELECT l.*, r.title AS record_title, r.country AS record_country, r.date_key AS record_date, r.state AS record_state
      FROM research_output_links l JOIN obs_records r ON r.id = l.record_id WHERE l.output_id = $1 ORDER BY (l.state = 'proposed') DESC, l.proposed_at DESC, l.id DESC`, [outputId])).rows.map(shapeLink);

  /** Evaluation records to choose from (search by id, title or country). Rejected and archived candidates are not offered. */
  app.get('/evaluation-records', async (c) => {
    const q = (c.req.query('q') ?? '').trim().slice(0, 100);
    const like = `%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
    const rows = (await db.query<any>(`SELECT id, title, country, date_key, state FROM obs_records WHERE dataset = 'evaluations' AND state NOT IN ('rejected','archived')
        AND ($1 = '' OR id ILIKE $2 OR aip_fold(title) LIKE aip_fold($2) OR country = upper($1)) ORDER BY (state = 'published') DESC, date_key DESC NULLS LAST, id LIMIT 30`, [q, like])).rows;
    return c.json({ items: rows });
  });
  app.get('/:id/links', async (c) => {
    const o = await output(c.req.param('id'));
    if (!o) return c.json({ error: 'not_found' }, 404);
    return c.json({ output: o, items: await linksOf(o.id), relations: LINK_RELATIONS });
  });
  const proposeSchema = z.object({ record_id: z.string().regex(RECORD_ID), relation: z.enum(Object.keys(LINK_RELATIONS) as [keyof typeof LINK_RELATIONS]).default('discusses'), note: z.string().trim().max(1000).nullable().optional() }).strict();
  /** A person proposes a link. It stays proposed until a person confirms it (the proposer may, after checking the record). */
  app.post('/:id/links', async (c) => {
    const o = await output(c.req.param('id'));
    if (!o) return c.json({ error: 'not_found' }, 404);
    const b = proposeSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    const rec = (await db.query<any>(`SELECT id, dataset, state FROM obs_records WHERE id = $1`, [b.data.record_id])).rows[0];
    if (!rec || rec.dataset !== 'evaluations') return c.json({ error: 'not_an_evaluation', message: 'Only records of the Evaluation observatory can be linked.' }, 400);
    const r = (await db.query<{ id: string }>(`INSERT INTO research_output_links (output_id, record_id, relation, origin, note, proposed_by) VALUES ($1,$2,$3,'person',$4,$5)
      ON CONFLICT (output_id, record_id) DO NOTHING RETURNING id`, [o.id, rec.id, b.data.relation, b.data.note ?? null, by(c)])).rows[0];
    if (!r) return c.json({ error: 'already_linked', message: 'This output already has a link to that record.' }, 409);
    await audit(deps, c.get('staff'), 'proposed a link from a research output to an evaluation record', `${o.title.slice(0, 80)} → ${rec.id}`, { relation: b.data.relation });
    return c.json({ id: Number(r.id), state: 'proposed' }, 201);
  });
  /** The fixed rule: an evaluation record that cites the output's own address or its DOI among its sources. Proposals only. */
  app.post('/:id/links/suggest', async (c) => {
    const o = await output(c.req.param('id'));
    if (!o) return c.json({ error: 'not_found' }, 404);
    const target = comparableUrl(o.url), doi = o.doi ? String(o.doi).toLowerCase() : null;
    if (!target && !doi) return c.json({ ok: true, proposed: 0, message: 'The output has no address or DOI to look for.' });
    const cands = (await db.query<any>(`SELECT s.record_id, s.url FROM obs_sources s JOIN obs_records r ON r.id = s.record_id
      WHERE r.dataset = 'evaluations' AND r.state NOT IN ('rejected','archived') AND NOT EXISTS (SELECT 1 FROM research_output_links l WHERE l.output_id = $1 AND l.record_id = s.record_id)
      ORDER BY s.record_id, s.position`, [o.id])).rows;
    const matched = new Map<string, string>();
    for (const s of cands) {
      if (matched.has(s.record_id)) continue;
      if (target && comparableUrl(s.url) === target) matched.set(s.record_id, `same address: ${s.url}`);
      else if (doi && String(s.url).toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, '') === doi) matched.set(s.record_id, `same DOI: ${o.doi}`);
    }
    for (const [record, rule] of matched) await db.query(`INSERT INTO research_output_links (output_id, record_id, relation, origin, rule, proposed_by) VALUES ($1,$2,'discusses','rule',$3,'rule') ON CONFLICT (output_id, record_id) DO NOTHING`, [o.id, record, rule]);
    if (matched.size) await audit(deps, c.get('staff'), 'ran the link rule for a research output', o.title.slice(0, 120), { proposed: matched.size });
    return c.json({ ok: true, proposed: matched.size });
  });
  const decideSchema = z.object({ note: z.string().trim().max(1000).nullable().optional(), relation: z.enum(Object.keys(LINK_RELATIONS) as [keyof typeof LINK_RELATIONS]).optional() }).strict();
  for (const [act, state, verb] of [['confirm', 'confirmed', 'confirmed'], ['reject', 'rejected', 'rejected']] as const) {
    app.post(`/:id/links/:lid/${act}`, async (c) => {
      const o = await output(c.req.param('id'));
      const lid = Number(c.req.param('lid'));
      if (!o || !Number.isInteger(lid)) return c.json({ error: 'not_found' }, 404);
      const b = decideSchema.safeParse(await readJson(c));
      if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
      if (act === 'reject' && !b.data.note) return c.json({ error: 'reason_required', message: 'Say why the link is rejected.' }, 400);
      const r = (await db.query<any>(`UPDATE research_output_links SET state = $3, decided_by = $4, decided_at = now(), decision_note = $5, relation = coalesce($6, relation)
        WHERE id = $1 AND output_id = $2 AND state = 'proposed' RETURNING record_id, relation`, [lid, o.id, state, by(c), b.data.note ?? null, b.data.relation ?? null])).rows[0];
      if (!r) return c.json({ error: 'not_proposed', message: 'Only a proposed link can be confirmed or rejected.' }, 409);
      await audit(deps, c.get('staff'), `${verb} a link from a research output to an evaluation record`, `${o.title.slice(0, 80)} → ${r.record_id}`, { relation: r.relation, note: b.data.note ?? null });
      return c.json({ ok: true, state });
    });
  }
  /** A confirmed or rejected link goes back to proposed (e.g. a mistaken decision); the earlier decision stays in the activity log. */
  app.post('/:id/links/:lid/reopen', async (c) => {
    const o = await output(c.req.param('id'));
    const lid = Number(c.req.param('lid'));
    if (!o || !Number.isInteger(lid)) return c.json({ error: 'not_found' }, 404);
    const r = (await db.query<any>(`UPDATE research_output_links SET state = 'proposed', decided_by = NULL, decided_at = NULL, decision_note = NULL WHERE id = $1 AND output_id = $2 AND state <> 'proposed' RETURNING record_id`, [lid, o.id])).rows[0];
    if (!r) return c.json({ error: 'not_decided' }, 409);
    await audit(deps, c.get('staff'), 'reopened a link from a research output to an evaluation record', `${o.title.slice(0, 80)} → ${r.record_id}`);
    return c.json({ ok: true, state: 'proposed' });
  });

  return app;
}

// ---------------------------------------------------------------- the library's publication path (shared with Research drafts)
/** On the website? The same rule as the public API (LIBRARY in routes/research.ts). */
const isLive = (r: any) => !!r.published_at && !!r.slug && r.classification === 'public' && ['published', 'completed'].includes(r.status);
export const outputScan = (r: { title?: string | null; abstract?: string | null; summary?: string | null; key_findings?: string | null; updated_note?: string | null }) =>
  scan([r.title, r.abstract, r.summary, r.key_findings, r.updated_note].filter(Boolean).join(' '));
async function freeSlug(db: Deps['db'], title: string, id: string) {
  const base = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80).replace(/-$/, '') || 'output';
  for (let i = 0; ; i++) {
    const slug = i ? `${base}-${i + 1}` : base;
    if (!(await db.query(`SELECT 1 FROM research_outputs WHERE slug = $1 AND id <> $2`, [slug, id])).rows.length) return slug;
  }
}
/** Puts a Public, published/completed output in the library (the checks of the library rule and the confidentiality scan). */
export async function publishOutput(db: Deps['db'], id: string, by: string): Promise<{ slug: string; path: string } | { error: string; status: 404 | 409; message?: string }> {
  const r = (await db.query<any>(`SELECT * FROM research_outputs WHERE id = $1`, [id])).rows[0];
  if (!r) return { error: 'not_found', status: 404 };
  if (r.classification !== 'public') return { error: 'not_public', status: 409, message: 'Only an output classified Public can be shown on the website.' };
  if (!['published', 'completed'].includes(r.status)) return { error: 'not_ready', status: 409, message: 'Set the status to Published or Completed first.' };
  const found = outputScan(r);
  if (found.length) return { error: 'scan', status: 409, message: `The text contains personal or internal details (${found.join(', ')}). Fix the text first.` };
  const slug = r.slug ?? await freeSlug(db, r.title, r.id);
  await db.query(`UPDATE research_outputs SET slug = $2, published_at = coalesce(published_at, now()), reviewed_by = $3, reviewed_at = now(), updated_at = now() WHERE id = $1`, [r.id, slug, by]);
  return { slug, path: `/research/output/?slug=${slug}` };
}
/** Takes an output off the library. The slug is kept, so the address stays the same if it is published again. */
export async function unpublishOutput(db: Deps['db'], id: string): Promise<{ slug: string | null } | null> {
  const r = await db.query<{ slug: string | null }>(`UPDATE research_outputs SET published_at = NULL, updated_at = now() WHERE id = $1 RETURNING slug`, [id]);
  return r.rows[0] ?? null;
}
export { isLive as outputLive };
