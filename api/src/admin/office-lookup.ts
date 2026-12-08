// Admin: the office lookup (Monday prompt of 7 Dec 2026, Phase 9 A.5; docs/OFFICE-LOOKUP.md) and chart embeds (Phase 9 B).
// Mounted at /admin/api/office-lookup (area hub: the Global Algorithm Register's team).
//   GET   /                       go-live status, counts, coverage notes, letter templates with their check status
//   POST  /build                  rebuild the institution index from the register now
//   GET   /bodies?q=&country=     the institutions (alphabetical)
//   GET   /bodies/:id             one institution with its written forms, aliases and change log
//   PATCH /bodies/:id             fix name, abbreviations, parent, official website, official contact page (logged)
//   GET   /merges?kind=&status=   automatic merges and proposed variants
//   POST  /merges/:id             a person's check of a merge: checked_same | checked_different | unclear (logged)
//   PUT   /coverage/:country      the factual note and the dated checks behind "does not publish"
//   POST  /templates/:id/offline  take a letter template offline (reason required); going live needs both checks
//   GET   /embeds                 embed loads per chart, embedding domain and month
// Every change is written to ofl_changes (never deleted) and to the audit log.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { buildIndex, countryLabel } from '../algorithms/office-lookup/build.js';
import { liveStatus } from '../algorithms/office-lookup/live.js';
import { loadsReport } from '../modules/embeds/index.js';
import { norm } from '../algorithms/merge.js';

const httpsUrl = z.string().trim().max(500).regex(/^https:\/\/[^\s@]+$/, 'an https address of the office itself (no e-mail address)');

export function officeLookupAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const by = (c: any) => `admin: ${c.get('staff').name}`;

  app.get('/', async (c) => {
    const status = await liveStatus(db);
    const counts = (await db.query(`SELECT (SELECT count(*)::int FROM ofl_bodies WHERE gone_at IS NULL) AS offices, (SELECT count(*)::int FROM ofl_bodies WHERE gone_at IS NOT NULL) AS gone,
        (SELECT count(DISTINCT jurisdiction)::int FROM ofl_bodies WHERE gone_at IS NULL) AS countries,
        (SELECT count(*)::int FROM ofl_merges WHERE kind = 'proposed' AND status = 'unchecked') AS proposals,
        (SELECT count(*)::int FROM ofl_bodies WHERE link_status = 'broken') AS broken_links,
        (SELECT max(built_at)::text FROM ofl_bodies) AS built_at`)).rows[0];
    const coverage = (await db.query<any>(`SELECT jurisdiction, levels, sources, note, checks, updated_at::text AS updated_at, updated_by FROM ofl_coverage ORDER BY jurisdiction`)).rows
      .map((r) => ({ ...r, country_name: countryLabel(r.jurisdiction) }));
    const templates = (await db.query<any>(`SELECT id, jurisdictions, levels, regions, law, articles, law_url, version_date, check_law, check_translation, status, status_reason, updated_at::text AS updated_at,
        (SELECT count(*)::int FROM jsonb_array_elements(languages) l, jsonb_array_elements(l->'sentences') s) AS sentences,
        (SELECT string_agg(l->>'lang', ', ') FROM jsonb_array_elements(languages) l) AS languages FROM ofl_letter_templates ORDER BY id`)).rows;
    return c.json({ status, counts, coverage, templates });
  });

  app.post('/build', async (c) => {
    const r = await buildIndex(db, { by: by(c) });
    await audit(deps, c.get('staff'), 'office_lookup.build', null, { ...r });
    return c.json(r);
  });

  app.get('/bodies', async (c) => {
    const q = (c.req.query('q') ?? '').trim().slice(0, 100), country = (c.req.query('country') ?? '').trim().toUpperCase().slice(0, 3);
    const page = Math.max(1, Number(c.req.query('page') ?? 1) || 1);
    const where: string[] = [], params: unknown[] = [];
    if (country) { params.push(country); where.push(`b.jurisdiction = $${params.length}`); }
    if (q) { params.push(`%${norm(q)}%`); where.push(`(b.key_norm LIKE $${params.length} OR EXISTS (SELECT 1 FROM ofl_aliases a WHERE a.body_id = b.id AND a.alias_norm LIKE $${params.length}))`); }
    const sql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ofl_bodies b ${sql}`, params)).rows[0]!.n;
    params.push((page - 1) * 50);
    const items = (await db.query(`SELECT b.id, b.jurisdiction, b.level, b.region, b.name, b.abbreviations, b.parent, b.website, b.systems, b.withdrawn, b.link_status, b.gone_at::text AS gone_at,
        jsonb_array_length(b.names)::int AS forms FROM ofl_bodies b ${sql} ORDER BY b.jurisdiction, b.level, b.region, lower(b.name) LIMIT 50 OFFSET $${params.length}`, params)).rows;
    return c.json({ items, total, page });
  });

  app.get('/bodies/:id', async (c) => {
    const id = c.req.param('id');
    const b = (await db.query(`SELECT *, built_at::text AS built_at, gone_at::text AS gone_at, created_at::text AS created_at FROM ofl_bodies WHERE id = $1`, [id])).rows[0];
    if (!b) return c.json({ error: 'not_found' }, 404);
    const aliases = (await db.query(`SELECT alias, kind FROM ofl_aliases WHERE body_id = $1 ORDER BY kind, alias`, [id])).rows;
    const changes = (await db.query(`SELECT field, old, new, by, note, at::text AS at FROM ofl_changes WHERE body_id = $1 ORDER BY at DESC, id DESC LIMIT 200`, [id])).rows;
    const merges = (await db.query(`SELECT id, variant_a, variant_b, kind, status, checked_by, checked_at::text AS checked_at, note FROM ofl_merges WHERE body_id = $1 ORDER BY id`, [id])).rows;
    return c.json({ body: b, aliases, changes, merges });
  });

  const Patch = z.object({
    name: z.string().trim().min(2).max(300).optional(),
    abbreviations: z.array(z.string().trim().min(1).max(20)).max(20).optional(),
    parent: z.string().trim().max(300).nullable().optional(),
    website: httpsUrl.nullable().optional(),
    contact_page: httpsUrl.nullable().optional(),
    note: z.string().trim().max(1000).optional(),
  }).strict();
  app.patch('/bodies/:id', async (c) => {
    const id = c.req.param('id');
    const p = Patch.safeParse(await readJson(c));
    if (!p.success) return c.json({ error: 'invalid', message: p.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') }, 400);
    const b = (await db.query<Record<string, any>>(`SELECT * FROM ofl_bodies WHERE id = $1`, [id])).rows[0];
    if (!b) return c.json({ error: 'not_found' }, 404);
    const { note, ...fields } = p.data;
    const edited = { ...(b.edited ?? {}) };
    for (const [k, v] of Object.entries(fields)) {
      if (JSON.stringify(b[k] ?? null) === JSON.stringify(v ?? null)) continue;
      await db.query(`UPDATE ofl_bodies SET ${k} = $2 WHERE id = $1`, [id, k === 'abbreviations' ? v : v ?? null]);
      await db.query(`INSERT INTO ofl_changes (body_id, field, old, new, by, note) VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6)`, [id, k, JSON.stringify(b[k] ?? null), JSON.stringify(v ?? null), by(c), note ?? null]);
      edited[k] = v ?? null;
      if (k === 'abbreviations') for (const a of v as string[]) await db.query(`INSERT INTO ofl_aliases (body_id, alias, alias_norm, kind) VALUES ($1,$2,$3,'staff') ON CONFLICT DO NOTHING`, [id, a, norm(a)]);
    }
    await db.query(`UPDATE ofl_bodies SET edited = $2::jsonb WHERE id = $1`, [id, JSON.stringify(edited)]);
    await audit(deps, c.get('staff'), 'office_lookup.edit', id, fields);
    return c.json({ ok: true });
  });

  app.get('/merges', async (c) => {
    const kind = c.req.query('kind'), status = c.req.query('status');
    const params: unknown[] = [], where: string[] = [];
    if (kind && ['auto_same_norm', 'proposed', 'staff'].includes(kind)) { params.push(kind); where.push(`kind = $${params.length}`); }
    if (status && ['unchecked', 'checked_same', 'checked_different', 'unclear'].includes(status)) { params.push(status); where.push(`status = $${params.length}`); }
    const items = (await db.query(`SELECT id, jurisdiction, body_id, variant_a, variant_b, kind, status, checked_by, checked_at::text AS checked_at, note FROM ofl_merges ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY jurisdiction, variant_a, variant_b LIMIT 500`, params)).rows;
    return c.json({ items });
  });
  app.post('/merges/:id', async (c) => {
    const p = z.object({ status: z.enum(['checked_same', 'checked_different', 'unclear']), note: z.string().trim().max(1000).optional() }).safeParse(await readJson(c));
    if (!p.success) return c.json({ error: 'invalid' }, 400);
    const r = (await db.query(`UPDATE ofl_merges SET status = $2, note = coalesce($3, note), checked_by = $4, checked_at = now() WHERE id = $1 RETURNING body_id, variant_a, variant_b, kind`, [Number(c.req.param('id')), p.data.status, p.data.note ?? null, by(c)])).rows[0] as any;
    if (!r) return c.json({ error: 'not_found' }, 404);
    await db.query(`INSERT INTO ofl_changes (body_id, field, old, new, by, note) VALUES ($1, 'merge', $2::jsonb, $3::jsonb, $4, $5)`, [r.body_id, JSON.stringify({ a: r.variant_a, b: r.variant_b, kind: r.kind }), JSON.stringify({ status: p.data.status }), by(c), p.data.note ?? null]);
    await audit(deps, c.get('staff'), 'office_lookup.merge_check', String(c.req.param('id')), p.data);
    return c.json({ ok: true, note: p.data.status === 'checked_same' || r.kind !== 'auto_same_norm' ? null : 'The two written forms are kept apart from the next rebuild.' });
  });

  app.put('/coverage/:country', async (c) => {
    const p = z.object({
      note: z.string().trim().max(1000).nullable().optional(),
      checks: z.array(z.object({ claim: z.string().regex(/^no_list:(national|regional|local)$/), url: httpsUrl, checked_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), by: z.string().max(100).optional() })).max(50).optional(),
    }).strict().safeParse(await readJson(c));
    if (!p.success) return c.json({ error: 'invalid' }, 400);
    const j = c.req.param('country').toUpperCase();
    const prev = (await db.query(`SELECT note, checks FROM ofl_coverage WHERE jurisdiction = $1`, [j])).rows[0];
    if (!prev) return c.json({ error: 'not_found' }, 404);
    await db.query(`UPDATE ofl_coverage SET note = CASE WHEN $2 THEN $3 ELSE note END, checks = coalesce($4::jsonb, checks), updated_at = now(), updated_by = $5 WHERE jurisdiction = $1`,
      [j, p.data.note !== undefined, p.data.note ?? null, p.data.checks ? JSON.stringify(p.data.checks) : null, by(c)]);
    await db.query(`INSERT INTO ofl_changes (body_id, field, old, new, by) VALUES (NULL, $1, $2::jsonb, $3::jsonb, $4)`, [`coverage:${j}`, JSON.stringify(prev), JSON.stringify(p.data), by(c)]);
    await audit(deps, c.get('staff'), 'office_lookup.coverage', j, p.data);
    return c.json({ ok: true });
  });

  app.post('/templates/:id/offline', async (c) => {
    const p = z.object({ reason: z.string().trim().min(3).max(1000) }).safeParse(await readJson(c));
    if (!p.success) return c.json({ error: 'reason_required' }, 400);
    const r = await db.query(`UPDATE ofl_letter_templates SET status = 'offline', status_reason = $2, updated_at = now() WHERE id = $1 RETURNING id`, [c.req.param('id'), `taken offline by ${c.get('staff').name}: ${p.data.reason}`]);
    if (!r.rows.length) return c.json({ error: 'not_found' }, 404);
    await db.query(`INSERT INTO ofl_changes (body_id, field, old, new, by, note) VALUES (NULL, $1, NULL, '"offline"'::jsonb, $2, $3)`, [`template:${c.req.param('id')}`, by(c), p.data.reason]);
    await audit(deps, c.get('staff'), 'office_lookup.template_offline', c.req.param('id'), p.data);
    return c.json({ ok: true });
  });

  app.get('/embeds', async (c) => c.json({ items: await loadsReport(db) }));
  return app;
}
