// Admin API for the Verification centre (/admin/api/intel/verification). Area "hub", like the rest of the Hub admin.
//
// What a reviewer can do here: see the runs, find the subjects that need attention, open one and read every source check
// with its quotes, ask for a recheck, record a check of their own, and mark a subject resolved or unresolved. None of
// this approves or publishes anything: approval stays in the Verify queue (intel.ts, applyProposal). Every action is audited.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import type { AdminEnv } from './auth.js';
import { audit } from './auth.js';
import { createRun, runVerification, recordManualCheck, resolveSubject, loadSubjects, runStats, ENGINE, type Scope } from '../intel/verify.js';
import { readEvidence, verifierFetcher, openBrowser } from '../intel/verify-fetch.js';
import { tierOfLink } from '../intel/oecd.js';

const uuid = /^[0-9a-f-]{36}$/;
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const PAGE = 50;
const page = (v?: string) => Math.max(1, Math.min(1000, Number(v) || 1));
const TYPES = { proposal: { table: 'intel_proposals', col: 'proposal_id' }, record: { table: 'intel_records', col: 'record_id' }, institution: { table: 'intel_institutions', col: 'institution_id' } } as const;
type SubjectType = keyof typeof TYPES;
const isType = (t: string | undefined): t is SubjectType => !!t && t in TYPES;

// The filters of the centre, as conditions on the subject (s) and its latest decision (v, may be null).
export const FILTERS: Record<string, { label: string; where: string }> = {
  unverified: { label: 'Unverified', where: `v.id IS NULL` },
  needs_review: { label: 'Needs human review', where: `v.needs_human_review` },
  contradicted: { label: 'Contradicted', where: `v.outcome = 'contradicted'` },
  outdated: { label: 'Outdated', where: `v.outcome = 'outdated'` },
  partially_verified: { label: 'Partially verified', where: `v.outcome = 'partially_verified'` },
  primary_missing: { label: 'Primary source missing', where: `v.id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM intel_source_checks k WHERE k.id = ANY(v.check_ids) AND k.source_tier = 1 AND k.content_retrieved)` },
  secondary_only: { label: 'Secondary source only', where: `v.outcome = 'secondary_only'` },
  access_blocked: { label: 'Access blocked', where: `v.outcome = 'access_blocked'` },
  broken_link: { label: 'Broken link', where: `v.outcome = 'broken_link'` },
  unable_to_verify: { label: 'Unable to verify', where: `v.outcome = 'unable_to_verify'` },
  verified: { label: 'Verified', where: `v.outcome IN ('verified_primary','verified_multiple')` },
  recent: { label: 'Recently rechecked', where: `v.created_at > now() - interval '7 days'` },
};
const latest = (col: string) => `LEFT JOIN LATERAL (SELECT * FROM intel_record_verifications x WHERE x.${col} = s.id ORDER BY x.created_at DESC, x.id DESC LIMIT 1) v ON true`;
// "Proposals awaiting approval" means exactly that: a proposal that was approved (it is a record or an institution now,
// listed under those tabs with the same verification history) or rejected is no longer shown here.
const scopeOf = (type: SubjectType) => (type === 'proposal' ? `s.action = 'create' AND s.status IN ('pending','needs_research')` : `s.deleted_at IS NULL`);

export function intelVerifyAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const body = async (c: any) => c.req.json().catch(() => null);
  const errOut = (c: any, e: any) => c.json({ error: e.code ?? 'failed', message: e.message }, e.code === 'not_found' ? 404 : 400);
  const fetcher = () => verifierFetcher(deps.newsFetcher ?? fetch);
  // The browser is only started for real runs (never in tests) and only for the pages that need it.
  const withBrowser = async <T>(fn: (browser: Awaited<ReturnType<typeof openBrowser>>) => Promise<T>) => {
    const b = deps.cfg.env === 'test' || process.env.HUB_VERIFY_BROWSER === '0' ? null : await openBrowser().catch(() => null);
    try { return await fn(b); } finally { await b?.close(); }
  };

  // ---------------------------------------------------------------- runs
  app.get('/runs', async (c) => {
    const rows = (await db.query<any>(`SELECT r.id, r.kind, r.label, r.period, r.status, r.scope, r.progress, r.stats, r.error, r.requested_by, r.engine, r.created_at, r.started_at, r.finished_at,
      (SELECT count(*)::int FROM intel_record_verifications v WHERE v.run_id = r.id) AS decisions, (SELECT count(*)::int FROM intel_source_checks k WHERE k.run_id = r.id) AS checks
      FROM intel_verification_runs r ORDER BY r.created_at DESC LIMIT 100`)).rows;
    return c.json({ engine: ENGINE, ai: deps.ai?.status() ?? { enabled: false, providers: [] }, items: rows.map((r) => ({ ...r, created_at: iso(r.created_at), started_at: iso(r.started_at), finished_at: iso(r.finished_at) })) });
  });
  app.get('/runs/:id', async (c) => {
    const id = c.req.param('id');
    if (!uuid.test(id)) return c.json({ error: 'invalid' }, 400);
    const r = (await db.query<any>(`SELECT * FROM intel_verification_runs WHERE id = $1`, [id])).rows[0];
    if (!r) return c.json({ error: 'not_found' }, 404);
    return c.json({ run: { ...r, created_at: iso(r.created_at), started_at: iso(r.started_at), finished_at: iso(r.finished_at) }, stats: await runStats(db, id) });
  });

  // ---------------------------------------------------------------- subjects
  app.get('/summary', async (c) => {
    const type = isType(c.req.query('type')) ? c.req.query('type') as SubjectType : 'proposal';
    const t = TYPES[type];
    const row = (await db.query<any>(`SELECT count(*)::int AS total, ${Object.entries(FILTERS).map(([k, f]) => `count(*) FILTER (WHERE ${f.where})::int AS ${k}`).join(', ')}
      FROM ${t.table} s ${latest(t.col)} WHERE ${scopeOf(type)}`)).rows[0];
    return c.json({ type, total: row.total, filters: Object.entries(FILTERS).map(([key, f]) => ({ key, label: f.label, n: row[key] })) });
  });
  app.get('/subjects', async (c) => {
    const q = c.req.query();
    const type = isType(q.type) ? q.type : 'proposal';
    const t = TYPES[type];
    const params: unknown[] = [], w = [scopeOf(type)];
    if (q.filter && FILTERS[q.filter]) w.push(FILTERS[q.filter]!.where);
    if (q.country && /^([A-Z]{2}|EU|INT)$/.test(q.country)) { params.push(q.country); w.push(`coalesce(s.country, 'INT') = $${params.length}`); }
    if (type === 'proposal' && (q.target === 'record' || q.target === 'institution')) { params.push(q.target); w.push(`s.target_type = $${params.length}`); }
    if (q.q?.trim()) { params.push(`%${q.q.trim().slice(0, 100)}%`); w.push(`${type === 'institution' ? 's.name' : 's.title'} ILIKE $${params.length}`); }
    const title = type === 'institution' ? 's.name' : 's.title';
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${t.table} s ${latest(t.col)} WHERE ${w.join(' AND ')}`, params)).rows[0]!.n;
    const rows = (await db.query<any>(`SELECT s.id, ${title} AS title, s.country, co.name AS country_name, ${type === 'proposal' ? 's.target_type, s.kind, s.status AS proposal_status' : type === 'record' ? `'record' AS target_type, s.kind, s.state AS proposal_status` : `'institution' AS target_type, 'institution' AS kind, s.status AS proposal_status`},
        v.outcome, v.confidence_existence, v.confidence_status, v.confidence_implementation, v.needs_human_review, v.summary, v.decided_by, v.created_at AS verified_at, cardinality(v.check_ids) AS checks,
        jsonb_array_length(coalesce(v.contradictions, '[]'::jsonb)) AS contradictions
      FROM ${t.table} s LEFT JOIN countries co ON co.code = s.country ${latest(t.col)} WHERE ${w.join(' AND ')}
      ORDER BY v.needs_human_review DESC NULLS FIRST, s.country NULLS LAST, ${title} LIMIT ${PAGE} OFFSET ${(page(q.page) - 1) * PAGE}`, params)).rows;
    return c.json({ type, items: rows.map((r) => ({ ...r, verified_at: iso(r.verified_at) })), total, page: page(q.page), pageSize: PAGE });
  });
  app.get('/subjects/:type/:id', async (c) => {
    const type = c.req.param('type'), id = c.req.param('id');
    if (!isType(type) || !uuid.test(id)) return c.json({ error: 'invalid' }, 400);
    const t = TYPES[type];
    const s = (await db.query<any>(`SELECT s.*, co.name AS country_name FROM ${t.table} s LEFT JOIN countries co ON co.code = s.country WHERE s.id = $1`, [id])).rows[0];
    if (!s) return c.json({ error: 'not_found' }, 404);
    delete s.search;
    const subject = (await loadSubjects(db, (type === 'proposal' ? { proposal_ids: [id] } : type === 'record' ? { record_ids: [id] } : { institution_ids: [id] }) as Scope))[0] ?? null;
    const checks = (await db.query<any>(`SELECT k.*, r.label AS run_label, r.kind AS run_kind FROM intel_source_checks k JOIN intel_verification_runs r ON r.id = k.run_id WHERE k.${t.col} = $1 ORDER BY k.checked_at DESC, k.id DESC LIMIT 300`, [id])).rows;
    const history = (await db.query<any>(`SELECT v.*, r.label AS run_label, r.kind AS run_kind FROM intel_record_verifications v JOIN intel_verification_runs r ON r.id = v.run_id WHERE v.${t.col} = $1 ORDER BY v.created_at DESC, v.id DESC LIMIT 100`, [id])).rows;
    return c.json({
      type, subject: { id: s.id, title: s.title ?? s.name, country: s.country, country_name: s.country_name, kind: s.kind ?? 'institution', target_type: s.target_type ?? type, status: s.status, state: s.state ?? null,
        fields: type === 'proposal' ? s.fields : Object.fromEntries(Object.entries(s).filter(([k, v]) => v != null && !['id', 'fields', 'extras', 'evidence', 'checks'].includes(k))), snapshot: s.extras?.snapshot ?? null, review_reasons: s.review_reasons ?? [],
        verification_outcome: s.verification_outcome, verification_at: iso(s.verification_at) },
      claims: subject?.claims ?? [], sources: (subject?.sources ?? []).map((x) => ({ ...x, tier: tierOfLink(x.url) })),
      latest: history[0] ? { ...history[0], id: Number(history[0].id), check_ids: (history[0].check_ids ?? []).map(Number), created_at: iso(history[0].created_at) } : null,
      history: history.map((v) => ({ ...v, id: Number(v.id), check_ids: (v.check_ids ?? []).map(Number), created_at: iso(v.created_at) })),
      checks: checks.map((k) => ({ ...k, id: Number(k.id), checked_at: iso(k.checked_at) })),
    });
  });
  // The stored text of one check, so the reviewer can read the quotes in context. Internal: never served publicly.
  app.get('/checks/:id/evidence', async (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id)) return c.json({ error: 'invalid' }, 400);
    const k = (await db.query<any>(`SELECT id, url, final_url, evidence_path, sha256, text_chars, claims FROM intel_source_checks WHERE id = $1`, [id])).rows[0];
    if (!k) return c.json({ error: 'not_found' }, 404);
    const text = readEvidence(k.evidence_path);
    return c.json({ id, url: k.url, final_url: k.final_url, sha256: k.sha256, available: text != null, text: text?.slice(0, 200_000) ?? null, quotes: (k.claims ?? []).map((x: any) => x.quote).filter(Boolean) });
  });

  // ---------------------------------------------------------------- actions
  const ids = z.array(z.string().regex(uuid)).max(500);
  const recheckSchema = z.object({ proposal_ids: ids.optional(), record_ids: ids.optional(), institution_ids: ids.optional(), countries: z.array(z.string().regex(/^([A-Z]{2}|EU|INT)$/)).max(60).optional(), label: z.string().trim().max(120).optional() }).strict();
  app.post('/recheck', async (c) => {
    const b = recheckSchema.safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const { label, ...scope } = b.data;
    if (!Object.values(scope).some((v) => v?.length)) return c.json({ error: 'invalid', message: 'Choose records or countries to recheck.' }, 400);
    // "Recheck all of a country" covers what the country has: its published records and institutions as well as the
    // proposals still waiting (the engine's country scope alone only reads waiting proposals).
    if (scope.countries?.length) {
      const idsOf = async (table: string) => (await db.query<{ id: string }>(`SELECT id FROM ${table} WHERE coalesce(country, 'INT') = ANY($1::text[]) AND state = 'published' AND deleted_at IS NULL ORDER BY id LIMIT 500`, [scope.countries])).rows.map((r) => r.id);
      scope.record_ids = [...new Set([...(scope.record_ids ?? []), ...(await idsOf('intel_records'))])].slice(0, 500);
      scope.institution_ids = [...new Set([...(scope.institution_ids ?? []), ...(await idsOf('intel_institutions'))])].slice(0, 500);
    }
    const subjects = (await loadSubjects(db, scope)).length;
    if (!subjects) return c.json({ error: 'invalid', message: 'Nothing to recheck in that selection.' }, 400);
    const s = c.get('staff');
    const id = await createRun(db, { kind: 'recheck', label: label || `Recheck ${new Date().toISOString().slice(0, 10)}`, scope, by: s.name });
    await audit(deps, s, 'started a Hub verification recheck', `run ${id}`, { subjects, scope });
    // Small rechecks run in this process, after the response. Larger ones stay queued for the worker (job "hub-verify").
    const inline = subjects <= Number(process.env.HUB_VERIFY_INLINE_MAX ?? 25);
    if (inline) void withBrowser((browser) => runVerification(db, deps.ai ?? null, id, { fetcher: fetcher(), browser: browser?.fetch ?? null }))
      .catch(async (e) => { await db.query(`UPDATE intel_verification_runs SET status = 'failed', error = $2, finished_at = now() WHERE id = $1`, [id, String((e as Error).message).slice(0, 500)]).catch(() => {}); });
    return c.json({ id, subjects, started: inline }, 202);
  });

  const subjectRef = z.object({ type: z.enum(['proposal', 'record', 'institution']), id: z.string().regex(uuid) });
  const manualSchema = z.object({
    subject: subjectRef, url: z.string().trim().url().max(2000), note: z.string().trim().min(5).max(2000), document_identified: z.boolean().optional(),
    claims: z.array(z.object({ field: z.string().trim().min(1).max(60), verdict: z.enum(['supported', 'contradicted', 'not_stated']), quote: z.string().max(600).nullable().optional(), found: z.string().max(300).nullable().optional() })).max(20).optional(),
  }).strict();
  app.post('/manual-check', async (c) => {
    const b = manualSchema.safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid', message: 'A source address and a note of at least five characters are required.' }, 400);
    const s = c.get('staff');
    try {
      const r = await withBrowser((browser) => recordManualCheck(db, { subject: b.data.subject, url: b.data.url, reviewer: s.name, note: b.data.note, documentIdentified: b.data.document_identified, claims: b.data.claims }, { fetcher: fetcher(), browser: browser?.fetch ?? null }));
      await audit(deps, s, 'recorded a manual source check (Hub verification)', `${b.data.subject.type} ${b.data.subject.id}`, { url: b.data.url, outcome: r.outcome, check: r.check_id, discarded: r.discarded });
      return c.json(r);
    } catch (e) { return errOut(c, e); }
  });
  const resolveSchema = z.object({ subject: subjectRef, resolved: z.boolean(), note: z.string().trim().min(5).max(2000) }).strict();
  app.post('/resolve', async (c) => {
    const b = resolveSchema.safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid', message: 'A note of at least five characters is required.' }, 400);
    const s = c.get('staff');
    try {
      const r = await resolveSubject(db, { subject: b.data.subject, reviewer: s.name, note: b.data.note, resolved: b.data.resolved });
      await audit(deps, s, b.data.resolved ? 'marked a Hub verification resolved' : 'marked a Hub verification unresolved', `${b.data.subject.type} ${b.data.subject.id}`, { note: b.data.note, outcome: r.outcome });
      return c.json(r);
    } catch (e) { return errOut(c, e); }
  });

  return app;
}
