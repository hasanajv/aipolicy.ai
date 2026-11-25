// M6.5 — universal admin search with saved searches (brief §14.6; docs/ADMIN-CONTROL-CENTRE.md §9).
//
//   GET    /search                ?q=&scopes=a,b&dataset=&limit=&saved=<id>   one box over every dataset
//   GET    /search/saved          the person's own saved searches
//   POST   /search/saved          { name, q, scopes?, dataset? }               save (same name: replaced); at most 50
//   DELETE /search/saved/:id      delete one of the person's own saved searches
//
// Scopes, each shown only to holders of its capability (permissions.ts can(); nothing is counted for a scope or a
// dataset the person cannot open):
//   published   the public search index (search_documents, migration 061): every published record of every dataset,
//               countries, news, newsletter editions, research outputs — same matching as /v1/search (word beginnings over
//               folded text, aliases, ids); each result type needs its dataset's area (hub, incidents, news, newsletter,
//               observatories)
//   records     records that are NOT public, read from each dataset's own table: Law & Standards records and
//               institutions not published, Incident Map cases not published, Register entries hidden or withdrawn,
//               observatory records not published, Governance Implementation indicators (title and id only)
//   entities    canonical entities and their aliases (sources:view)
//   sources     the source registry (sources:view)
//   tasks       open review tasks, limited to the person's areas exactly as the review list is (dashboard:view)
//   changes     change-detection suggestions of the datasets the person's areas open (sources:view)
//   documents   stored source documents: title, address and publisher only, never their text (sources:view)
//   news        AIPolicy News articles in every state (news:view)
// Never searched: Bias Registry reports, Advisory, enquiries, research data, internal notes or document text.
// Saved searches store the query only; running one applies the person's capabilities at that moment. Saving needs
// dashboard:edit (the read-only reviewer can search but not save: that role holds no write capability).
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, areasFor, isAdminRole, type AdminEnv } from './auth.js';
import { can, type Capability } from './permissions.js';
import { tsPrefix } from '../routes/search.js';
import { OBSERVATORY_DEFS } from '../modules/datasets/index.js';
import { areaOfDataset } from '../modules/dedup/decide.js';

type Db = Deps['db'];
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
const like = (q: string) => `%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;

export const SCOPES = {
  published: { label: 'Published (search index)', caps: ['hub:view', 'incidents:view', 'news:view', 'newsletter:view', 'observatories:view'] },
  records: { label: 'Records not public', caps: ['hub:view', 'incidents:view', 'observatories:view'] },
  entities: { label: 'Entities', caps: ['sources:view'] },
  sources: { label: 'Sources', caps: ['sources:view'] },
  tasks: { label: 'Review tasks', caps: ['dashboard:view'] },
  changes: { label: 'Change suggestions', caps: ['sources:view'] },
  documents: { label: 'Documents (title and metadata)', caps: ['sources:view'] },
  news: { label: 'AI Policy News articles (every state)', caps: ['news:view'] },
} as const satisfies Record<string, { label: string; caps: Capability[] }>;
export type ScopeId = keyof typeof SCOPES;

/** Capability needed for each type of the public index. */
const TYPE_CAP: Record<string, Capability> = { record: 'hub:view', institution: 'hub:view', country: 'hub:view', algorithm: 'hub:view', incident: 'incidents:view',
  news: 'news:view', newsletter: 'newsletter:view', research: 'experiments:view', ...Object.fromEntries(OBSERVATORY_DEFS.map((d) => [d.dataset, `${d.area}:view` as Capability])) };
const TYPE_LABEL: Record<string, string> = { record: 'Law & Standards record', institution: 'Institution', country: 'Country', algorithm: 'Algorithm Register entry', incident: 'Incident Map case',
  news: 'News article', newsletter: 'Newsletter edition', research: 'Research output', ...Object.fromEntries(OBSERVATORY_DEFS.map((d) => [d.dataset, d.label])) };
const SLUG = new Map(OBSERVATORY_DEFS.map((d) => [d.dataset, d.slug]));
/** Where the admin opens a published document. */
const adminLink = (t: string, id: string) => ({ record: `#/hub/records/${id}`, institution: '#/hub/directory', country: `#/hub/countries?c=${id}`, algorithm: '#/hub/register',
  incident: `#/incident-map/case/${id}`, news: `#/aipolicy-news/articles/${id}`, newsletter: '#/newsletter', research: '#/research-outputs' } as Record<string, string>)[t]
  ?? (SLUG.has(t) ? `#/observatory/${SLUG.get(t)}/record/${id}` : '#/');

export interface Hit { scope: ScopeId; type: string; type_label: string; id: string; title: string; detail: string | null; state: string | null; dataset: string | null; link: string; date: string | null }
interface Ctx { db: Db; role: string; admin: boolean; q: string; pattern: string; idq: string; dataset: string | null; limit: number }
interface Group { scope: ScopeId; label: string; count: number; items: Hit[] }

const has = (ctx: Ctx, cap: Capability) => can(ctx.role, cap);
/** Folded partial match against $1 (the LIKE pattern, folded once with aip_fold). aip_fold is costly per row, so it runs
 *  only on texts that contain a non-ASCII character; for ASCII texts lower() gives the same result. */
export const FOLD_MATCH = (e: string) => `(lower(${e}) LIKE $1::text OR (${e} ~ '[^\\x01-\\x7f]' AND aip_fold(${e}) LIKE $1::text))`;
const total = (rows: any[]) => rows[0]?.total ?? 0;

async function published(ctx: Ctx): Promise<Omit<Group, 'label'>> {
  const types = Object.keys(TYPE_CAP).filter((t) => has(ctx, TYPE_CAP[t]!) && (!ctx.dataset || (SLUG.has(t) ? t === ctx.dataset : ({ record: 'law-and-standards', institution: 'law-and-standards', algorithm: 'algorithm-register', incident: 'incident-map' } as Record<string, string>)[t] === ctx.dataset)));
  const pre = tsPrefix(ctx.q);
  if (!types.length || !pre) return { scope: 'published', count: 0, items: [] };
  const f = (await ctx.db.query<{ p: string; qf: string }>(`SELECT aip_search_fold($1::text) AS p, btrim(regexp_replace(aip_search_fold($2::text), '\\s+', ' ', 'g')) AS qf`, [pre, ctx.q])).rows[0]!;
  const rows = (await ctx.db.query<any>(`SELECT d.doc_type, d.doc_id, d.title, d.summary, d.country, d.date, d.dataset, count(*) OVER()::int AS total,
      CASE WHEN $3::text = ANY(d.names_list) OR d.ids @> ARRAY[upper($4::text)] THEN 0 ELSE 1 END AS tier
    FROM search_documents d WHERE d.doc_type = ANY($1::text[]) AND (d.tsv @@ to_tsquery('simple', $2::text) OR d.ids @> ARRAY[upper($4::text)])
    ORDER BY tier, ts_rank(d.tsv, to_tsquery('simple', $2::text)) DESC, d.doc_id LIMIT ${ctx.limit}`, [types, f.p, f.qf, ctx.idq])).rows;
  return { scope: 'published', count: total(rows), items: rows.map((r: any) => ({ scope: 'published', type: r.doc_type, type_label: TYPE_LABEL[r.doc_type] ?? r.doc_type, id: r.doc_id, title: r.title,
    detail: r.summary ? String(r.summary).slice(0, 180) : null, state: 'published', dataset: r.dataset, link: adminLink(r.doc_type, r.doc_id), date: r.date ?? null })) };
}

async function records(ctx: Ctx): Promise<Omit<Group, 'label'>> {
  const parts: string[] = [];
  const want = (ds: string) => !ctx.dataset || ctx.dataset === ds;
  // $1 = folded LIKE pattern, $2 = the query as an id (upper case). Each part: type, id, title, state, dataset, date.
  const M = FOLD_MATCH;
  if (has(ctx, 'hub:view') && want('law-and-standards')) {
    parts.push(`SELECT 'intel_records' AS type, r.id::text AS id, r.title, CASE WHEN r.deleted_at IS NOT NULL THEN 'deleted' WHEN r.merged_into IS NOT NULL THEN 'merged' ELSE r.state END AS state, 'law-and-standards' AS dataset, r.updated_at AS at
      FROM intel_records r WHERE NOT (r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL) AND (${M(`r.title || ' ' || coalesce(r.original_title, '')`)} OR r.id::text = lower($2::text))`);
    parts.push(`SELECT 'intel_institutions', i.id::text, i.name, CASE WHEN i.deleted_at IS NOT NULL THEN 'deleted' ELSE i.state END, 'law-and-standards', i.updated_at
      FROM intel_institutions i WHERE NOT (i.state = 'published' AND i.deleted_at IS NULL) AND (${M(`i.name || ' ' || coalesce(i.original_name, '')`)} OR i.id::text = lower($2::text))`);
  }
  if (has(ctx, 'hub:view') && want('algorithm-register'))
    parts.push(`SELECT 'algo_systems', a.id, coalesce(a.name_en, a.name_original), CASE WHEN a.hidden_at IS NOT NULL THEN 'hidden' ELSE 'withdrawn by its source' END, 'algorithm-register', a.updated_at
      FROM algo_systems a WHERE (a.hidden_at IS NOT NULL OR a.withdrawn_at IS NOT NULL) AND (${M(`coalesce(a.name_en, '') || ' ' || coalesce(a.name_original, '')`)} OR a.id = $2::text)`);
  if (has(ctx, 'incidents:view') && want('incident-map'))
    parts.push(`SELECT 'im_cases', c.id, c.title, c.state || CASE WHEN c.hold_reason IS NOT NULL THEN ' (held)' ELSE '' END, 'incident-map', c.updated_at
      FROM im_cases c WHERE c.state <> 'published' AND (${M(`c.title || ' ' || coalesce(c.case_name, '')`)} OR c.id = $2::text)`);
  const obs = OBSERVATORY_DEFS.filter((d) => has(ctx, `${d.area}:view` as Capability) && want(d.dataset)).map((d) => d.dataset);
  if (obs.length) parts.push(`SELECT 'obs_records', o.id, o.title, o.state, o.dataset, o.updated_at FROM obs_records o
      WHERE o.state <> 'published' AND o.dataset IN (${obs.map((d) => `'${d.replace(/'/g, '')}'`).join(',')}) AND (${M('o.title')} OR o.id = $2::text)`);
  if (has(ctx, 'observatories:view') && want('governance-implementation'))
    parts.push(`SELECT 'gov_indicators', g.id, g.name, g.status, 'governance-implementation', g.updated_at FROM gov_indicators g WHERE ${M('g.name')} OR g.id = $2::text`);
  if (!parts.length) return { scope: 'records', count: 0, items: [] };
  const rows = (await ctx.db.query<any>(`SELECT x.*, count(*) OVER()::int AS total FROM (${parts.join(' UNION ALL ')}) x ORDER BY x.at DESC NULLS LAST, x.id LIMIT ${ctx.limit}`, [ctx.pattern, ctx.idq])).rows;
  const LABEL: Record<string, string> = { intel_records: 'Law & Standards record', intel_institutions: 'Institution', algo_systems: 'Algorithm Register entry', im_cases: 'Incident Map case', gov_indicators: 'Governance indicator' };
  const link = (r: any) => r.type === 'intel_records' ? `#/hub/records/${r.id}` : r.type === 'intel_institutions' ? '#/hub/directory' : r.type === 'algo_systems' ? '#/hub/register'
    : r.type === 'im_cases' ? `#/incident-map/case/${r.id}` : r.type === 'gov_indicators' ? `#/governance/indicator/${r.id}` : `#/observatory/${SLUG.get(r.dataset)}/record/${r.id}`;
  return { scope: 'records', count: total(rows), items: rows.map((r: any) => ({ scope: 'records', type: r.type, type_label: r.type === 'obs_records' ? (TYPE_LABEL[r.dataset] ?? 'Observatory record') : LABEL[r.type]!,
    id: r.id, title: r.title, detail: null, state: r.state, dataset: r.dataset, link: link(r), date: iso(r.at) })) };
}

async function simple(ctx: Ctx, scope: ScopeId, sql: string, params: unknown[], shape: (r: any) => Omit<Hit, 'scope'>): Promise<Omit<Group, 'label'>> {
  const rows = (await ctx.db.query<any>(`SELECT x.*, count(*) OVER()::int AS total FROM (${sql}) x LIMIT ${ctx.limit}`, params)).rows;
  return { scope, count: total(rows), items: rows.map((r: any) => ({ scope, ...shape(r) })) };
}

/** The datasets whose change suggestions the person may see (the same rule as admin/changes.ts). */
const changeDatasets = (role: string) => ['law-and-standards', 'algorithm-register', 'incident-map', ...OBSERVATORY_DEFS.map((d) => d.dataset)]
  .filter((d) => can(role, `${areaOfDataset(d)}:view` as Capability));

const RUN: Record<ScopeId, (ctx: Ctx) => Promise<Omit<Group, 'label'>>> = {
  published,
  records,
  entities: (ctx) => simple(ctx, 'entities', `SELECT e.id, e.name, e.type, e.status, e.country FROM ent_entities e WHERE e.merged_into IS NULL
      AND (e.name_fold LIKE $1::text OR ${FOLD_MATCH(`coalesce(e.name_original, '')`)} OR e.id = $2::text
        OR EXISTS (SELECT 1 FROM ent_aliases a WHERE a.entity_id = e.id AND a.alias_fold LIKE $1::text))
      ORDER BY (e.name_fold = aip_fold($3::text)) DESC, e.name`, [ctx.pattern, ctx.idq, ctx.q],
    (r) => ({ type: r.type, type_label: `Entity (${String(r.type).replace(/_/g, ' ')})`, id: r.id, title: r.name, detail: r.country, state: r.status, dataset: null, link: `#/entities/${encodeURIComponent(r.id)}`, date: null })),
  sources: (ctx) => simple(ctx, 'sources', `SELECT s.id, s.name, s.country, s.access, s.enabled, s.datasets, s.last_success_at FROM src_sources s
      WHERE ${FOLD_MATCH(`s.name || ' ' || s.id || ' ' || coalesce(s.institution, '') || ' ' || coalesce(s.website, '')`)}
        AND ($2::text IS NULL OR $2::text = ANY(s.datasets)) ORDER BY lower(s.name), s.id`, [ctx.pattern, ctx.dataset],
    (r) => ({ type: 'source', type_label: 'Source', id: r.id, title: r.name, detail: [r.country, (r.datasets ?? []).join(', ')].filter(Boolean).join(' · ') || null,
      state: r.access !== 'public' && r.access !== 'free_registration' ? 'not collected' : r.enabled ? 'on' : 'off', dataset: null, link: `#/sources/${encodeURIComponent(r.id)}`, date: iso(r.last_success_at) })),
  tasks: (ctx) => simple(ctx, 'tasks', `SELECT t.id::int AS id, t.title, t.queue, t.dataset, t.state, t.link, t.opened_at FROM rev_tasks t
      WHERE t.state <> 'resolved' AND t.area = ANY($2::text[]) AND ($3::boolean OR NOT t.admin_only) AND ${FOLD_MATCH('t.title')}
        AND ($4::text IS NULL OR t.dataset = $4::text) ORDER BY t.priority, t.opened_at NULLS LAST, t.id`, [ctx.pattern, areasFor(ctx.role as never) as string[], ctx.admin, ctx.dataset],
    (r) => ({ type: 'task', type_label: 'Review task', id: String(r.id), title: r.title, detail: r.queue, state: r.state, dataset: r.dataset, link: r.link, date: iso(r.opened_at) })),
  changes: (ctx) => {
    const ds = changeDatasets(ctx.role).filter((d) => !ctx.dataset || d === ctx.dataset);
    return simple(ctx, 'changes', `SELECT s.id, s.change_id, s.dataset, s.subject_id, s.field, s.state, s.kind, s.created_at, d.title AS doc_title, d.url FROM chg_suggestions s
        JOIN chg_changes c ON c.id = s.change_id LEFT JOIN doc_documents d ON d.id = c.document_id
        WHERE s.dataset = ANY($2::text[]) AND ${FOLD_MATCH(`coalesce(d.title, '') || ' ' || coalesce(d.url, '') || ' ' || coalesce(s.subject_id, '') || ' ' || coalesce(s.field, '')`)}
        ORDER BY (s.state = 'open') DESC, s.created_at DESC, s.id`, [ctx.pattern, ds],
      (r) => ({ type: 'change_suggestion', type_label: 'Change suggestion', id: String(r.id), title: `${r.field ?? r.kind} of ${r.subject_id}`, detail: r.doc_title ?? r.url, state: r.state, dataset: r.dataset,
        link: `#/changes/${r.change_id}`, date: iso(r.created_at) }));
  },
  documents: (ctx) => simple(ctx, 'documents', `SELECT d.id, d.title, d.url, d.publisher, d.retrieval_state, d.last_retrieved_at FROM doc_documents d
      WHERE ${FOLD_MATCH(`coalesce(d.title, '') || ' ' || d.url || ' ' || coalesce(d.publisher, '')`)} ORDER BY d.last_retrieved_at DESC NULLS LAST, d.id`, [ctx.pattern],
    (r) => ({ type: 'document', type_label: 'Document', id: String(r.id), title: r.title ?? r.url, detail: [r.publisher, r.url].filter(Boolean).join(' · '), state: r.retrieval_state, dataset: null,
      link: `#/evidence/${encodeURIComponent(r.id)}`, date: iso(r.last_retrieved_at) })),
  news: (ctx) => simple(ctx, 'news', `SELECT n.id, n.headline, n.status, n.dek, coalesce(n.published_at, n.updated_at) AS at FROM news_stories n
      WHERE ${FOLD_MATCH(`coalesce(n.headline, '') || ' ' || coalesce(n.dek, '')`)} ORDER BY coalesce(n.published_at, n.updated_at) DESC NULLS LAST, n.id`, [ctx.pattern],
    (r) => ({ type: 'news', type_label: 'News article', id: String(r.id), title: r.headline ?? '(no headline yet)', detail: r.dek ? String(r.dek).slice(0, 180) : null, state: r.status, dataset: 'news',
      link: `#/aipolicy-news/articles/${r.id}`, date: iso(r.at) })),
};

/** The scopes this role may search. */
export const scopesFor = (role: string) => (Object.keys(SCOPES) as ScopeId[]).filter((s) => SCOPES[s].caps.some((c) => can(role, c)));

export async function adminSearch(db: Db, role: string, adminRole: boolean, o: { q: string; scopes?: string[]; dataset?: string | null; limit?: number }) {
  const allowed = scopesFor(role);
  const scopes = (o.scopes?.length ? allowed.filter((s) => o.scopes!.includes(s)) : allowed);
  const q = o.q.replace(/\s+/g, ' ').trim();
  const pattern = (await db.query<{ p: string }>(`SELECT aip_fold($1::text) AS p`, [like(q)])).rows[0]!.p;
  const ctx: Ctx = { db, role, admin: adminRole, q, pattern, idq: q.toUpperCase(), dataset: o.dataset ?? null, limit: Math.max(1, Math.min(25, o.limit ?? 8)) };
  const groups: Group[] = [];
  for (const s of scopes) groups.push({ label: SCOPES[s].label, ...(await RUN[s](ctx)) });
  return { q, scopes, dataset: ctx.dataset, total: groups.reduce((a, g) => a + g.count, 0), groups };
}

const savedSchema = z.object({ name: z.string().trim().min(1).max(80), q: z.string().trim().min(2).max(120), scopes: z.array(z.enum(Object.keys(SCOPES) as [ScopeId, ...ScopeId[]])).max(8).optional(),
  dataset: z.string().trim().regex(/^[a-z-]{2,40}$/).nullable().optional() }).strict();
export const SAVED_MAX = 50;

export function adminSearchApi(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const available = (role: string) => scopesFor(role).map((s) => ({ id: s, label: SCOPES[s].label }));

  app.get('/', async (c) => {
    const s = c.get('staff');
    let q = (c.req.query('q') ?? '').trim();
    let scopes = (c.req.query('scopes') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
    let dataset: string | null = c.req.query('dataset')?.trim() || null;
    const saved = c.req.query('saved');
    if (saved) {
      const r = (await db.query<any>(`UPDATE adm_saved_searches SET last_used_at = now() WHERE id = $1 AND staff_id = $2 RETURNING query`, [Number(saved) || 0, s.id])).rows[0];
      if (!r) return c.json({ error: 'not_found' }, 404);
      q = r.query.q ?? ''; scopes = r.query.scopes ?? []; dataset = r.query.dataset ?? null;
    }
    if (dataset && !/^[a-z-]{2,40}$/.test(dataset)) dataset = null;
    if (q.length < 2) return c.json({ q, scopes: scopesFor(s.accountRole), dataset, total: 0, groups: [], available: available(s.accountRole), note: 'Type at least two characters.' });
    if (q.length > 120) return c.json({ error: 'invalid' }, 400);
    const r = await adminSearch(db, s.accountRole, isAdminRole(s.role), { q, scopes, dataset, limit: Number(c.req.query('limit')) || 8 });
    return c.json({ ...r, available: available(s.accountRole) });
  });

  app.get('/saved', async (c) => {
    const rows = (await db.query<any>(`SELECT id::int AS id, name, query, created_at, last_used_at FROM adm_saved_searches WHERE staff_id = $1 ORDER BY lower(name)`, [c.get('staff').id])).rows;
    return c.json({ items: rows.map((r: any) => ({ ...r, created_at: iso(r.created_at), last_used_at: iso(r.last_used_at) })), max: SAVED_MAX, can_save: can(c.get('staff').accountRole, 'dashboard:edit') });
  });

  app.post('/saved', async (c) => {
    const s = c.get('staff');
    const b = savedSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const n = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM adm_saved_searches WHERE staff_id = $1 AND name <> $2`, [s.id, b.data.name])).rows[0]!.n;
    if (n >= SAVED_MAX) return c.json({ error: 'invalid', message: `At most ${SAVED_MAX} saved searches per person.` }, 409);
    const query = { q: b.data.q, scopes: (b.data.scopes ?? []).filter((x) => scopesFor(s.accountRole).includes(x)), dataset: b.data.dataset ?? null };
    const r = (await db.query<{ id: number }>(`INSERT INTO adm_saved_searches (staff_id, name, query) VALUES ($1,$2,$3::jsonb)
      ON CONFLICT (staff_id, name) DO UPDATE SET query = EXCLUDED.query RETURNING id::int AS id`, [s.id, b.data.name, JSON.stringify(query)])).rows[0]!;
    await audit(deps, s, 'saved a search', String(r.id));
    return c.json({ ok: true, id: r.id });
  });

  app.delete('/saved/:id', async (c) => {
    const s = c.get('staff');
    const r = await db.query(`DELETE FROM adm_saved_searches WHERE id = $1 AND staff_id = $2 RETURNING id`, [Number(c.req.param('id')) || 0, s.id]);
    if (!r.rows.length) return c.json({ error: 'not_found' }, 404);
    await audit(deps, s, 'deleted a saved search', c.req.param('id'));
    return c.json({ ok: true });
  });
  return app;
}
