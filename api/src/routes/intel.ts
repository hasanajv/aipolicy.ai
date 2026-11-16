// Public Intelligence Hub API (/v1/intel). Read-only except Ask and report generation; only published, verified
// records are ever returned. Responses are cacheable for a few minutes.
import { Hono } from 'hono';
import { z } from 'zod';
import { diffWords } from 'diff';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import { KINDS, SUBTYPES, LEGAL_STATUSES, POLICY_STATUSES, CONSULTATION_STATUSES, CASE_STATUSES, AGREEMENT_STATUSES, SECTORS, THEMES, GROUPS, COMPARE_REGIONS, DEVELOPMENT_CATEGORIES,
  INSTITUTION_TYPES, FINDINGS, DIMENSIONS, GRADES, LANGUAGES, flagOf, statusesFor, type Kind } from '../intel/taxonomy.js';
import { overview, countryFeatures, coverage, compareCountries, compareRegions, convergence, trends, graph, calendar, implementationTracker, METHODOLOGY, STAGES } from '../intel/stats.js';
import { searchAll, type Filters } from '../intel/search.js';
import { ask, buildReport, reportDocx, recordsCsv } from '../intel/assist.js';

const PUB = `r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`;
const PAGE = 25;
const codes = (s?: string) => (s ? s.split(',').map((x) => x.trim().toUpperCase()).filter((x) => /^([A-Z]{2}|EU|INT)$/.test(x)).slice(0, 40) : []);
const list = (s?: string, re = /^[a-z_]{2,40}$/) => (s ? s.split(',').map((x) => x.trim()).filter((x) => re.test(x)).slice(0, 20) : []);
const isDate = (s?: string) => (s && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(s) ? s : undefined);
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const LIST_COLS = `r.id, r.kind, r.subtype, r.country, c.name AS country_name, c.slug AS country_slug, r.title, r.original_title, r.original_language, r.status, r.ai_relation, r.binding,
  r.announced_on, r.introduced_on, r.adopted_on, r.published_on, r.in_force_on, r.applicable_on, r.summary, r.sectors, r.themes, r.evidence_grade, r.confidence, r.verification, r.last_verified_at, r.updated_at,
  i.name AS institution_name`;

export function intelRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  const cache = (c: any, s = 300) => c.header('Cache-Control', `public, max-age=${s}`);
  const countryBySlug = async (slug: string) => (await db.query<any>(`SELECT code, name, slug, region, subregion, kind, priority, research_note FROM countries WHERE slug = $1 OR code = upper($1)`, [slug])).rows[0];
  const shape = (r: any) => ({ ...r, last_verified_at: iso(r.last_verified_at), updated_at: iso(r.updated_at), status_label: r.status ? (statusesFor(r.kind as Kind) as Record<string, string>)[r.status] ?? r.status : null, type_label: (SUBTYPES as any)[r.kind]?.[r.subtype] ?? r.subtype });

  app.get('/meta', (c) => { cache(c, 3600); return c.json({
    kinds: KINDS, subtypes: SUBTYPES, statuses: { legal: Object.fromEntries(Object.entries(LEGAL_STATUSES).map(([k, v]) => [k, v.label])), policy: POLICY_STATUSES, research: POLICY_STATUSES, consultation: CONSULTATION_STATUSES, enforcement: CASE_STATUSES, court: CASE_STATUSES, agreement: AGREEMENT_STATUSES, discussion: {} },
    sectors: SECTORS.map(([code, name]) => ({ code, name })), themes: THEMES.map(([code, name, description]) => ({ code, name, description })),
    groups: GROUPS.map((g) => ({ code: g.code, name: g.name, kind: g.kind })), compareRegions: COMPARE_REGIONS, developmentCategories: DEVELOPMENT_CATEGORIES, institutionTypes: INSTITUTION_TYPES,
    findings: FINDINGS, dimensions: DIMENSIONS, grades: GRADES, stages: STAGES, languages: Object.fromEntries(Object.entries(LANGUAGES).map(([k, v]) => [k, v.name])),
  }); });

  app.get('/methodology', (c) => { cache(c, 3600); return c.json({ ...METHODOLOGY, legalStatuses: LEGAL_STATUSES, grades: GRADES, findings: FINDINGS, groups: GROUPS.map((g) => ({ code: g.code, name: g.name, kind: g.kind, definition: g.definition, members: g.members.length, sourceUrl: g.sourceUrl ?? null })) }); });

  app.get('/overview', async (c) => {
    const o = await overview(db);
    const devs = (await db.query<any>(`SELECT d.id, d.headline, d.country, c.name AS country_name, c.slug, d.category, d.event_on, d.published_on, d.summary, d.significance, d.status_after, d.record_id, d.source_url, d.institution_name, d.grade, d.confidence
      FROM intel_developments d LEFT JOIN countries c ON c.code = d.country WHERE d.state = 'published' ORDER BY coalesce(d.event_on, d.published_on) DESC NULLS LAST, d.created_at DESC LIMIT 12`)).rows;
    const upcoming = await calendar(db, { to: new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10) });
    cache(c, 120);
    return c.json({ ...o, latest: devs, upcoming: upcoming.slice(0, 10) });
  });

  // Highlights: rule-based observations from the database, each linked to the records that support it.
  app.get('/highlights', async (c) => {
    const out: { text: string; kind: string; records: { id: string; title: string; country: string | null }[] }[] = [];
    const recent = (await db.query<any>(`SELECT d.headline, d.category, d.record_id, d.country, r.title FROM intel_developments d LEFT JOIN intel_records r ON r.id = d.record_id
      WHERE d.state = 'published' AND d.significance >= 2 AND coalesce(d.event_on, d.published_on) >= to_char(now() - interval '60 days', 'YYYY-MM-DD') ORDER BY d.significance DESC, coalesce(d.event_on, d.published_on) DESC LIMIT 30`)).rows;
    const byCat = (cat: string[]) => recent.filter((d) => cat.includes(d.category) && d.record_id);
    const law = byCat(['new_legislation', 'legislative_proposal', 'status_change']);
    if (law.length) out.push({ kind: 'legislation', text: `${new Set(law.map((d) => d.country)).size} countr${new Set(law.map((d) => d.country)).size === 1 ? 'y' : 'ies'} with new or advancing AI legislation in the last 60 days.`, records: law.slice(0, 6).map((d) => ({ id: d.record_id, title: d.title, country: d.country })) });
    const strat = byCat(['strategy']);
    if (strat.length) out.push({ kind: 'strategy', text: `${strat.length} national AI strateg${strat.length === 1 ? 'y' : 'ies'} or action plans recorded in the last 60 days.`, records: strat.slice(0, 6).map((d) => ({ id: d.record_id, title: d.title, country: d.country })) });
    const soon = (await calendar(db, { to: new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10) })).filter((m) => m.record_id);
    if (soon.length) out.push({ kind: 'deadline', text: `${soon.length} regulatory milestone${soon.length === 1 ? '' : 's'} due in the next 90 days.`, records: soon.slice(0, 6).map((m) => ({ id: m.record_id, title: `${m.due_on}: ${m.title}`, country: m.country })) });
    const overdue = (await db.query<any>(`SELECT m.record_id, m.title, m.due_on, m.country FROM intel_milestones m WHERE m.state = 'published' AND m.status = 'scheduled' AND m.due_on < to_char(now(), 'YYYY-MM-DD') AND m.record_id IS NOT NULL ORDER BY m.due_on DESC LIMIT 6`)).rows;
    if (overdue.length) out.push({ kind: 'delay', text: `${overdue.length} milestone${overdue.length === 1 ? ' has' : 's have'} passed without a confirmed outcome — possible implementation delays to check.`, records: overdue.map((m) => ({ id: m.record_id, title: `${m.due_on}: ${m.title}`, country: m.country })) });
    cache(c, 300);
    return c.json({ items: out, note: 'Generated automatically from published records by fixed rules; each links to the records behind it.' });
  });

  app.get('/countries', async (c) => { cache(c); return c.json({ items: (await countryFeatures(db)).map((f) => ({ ...f, flag: flagOf(f.code) })) }); });

  app.get('/countries/:slug', async (c) => {
    const country = await countryBySlug(c.req.param('slug'));
    if (!country) return c.json({ error: 'not_found' }, 404);
    const code = country.code;
    const feats = (await countryFeatures(db)).find((f) => f.code === code)!;
    const recs = (await db.query<any>(`SELECT ${LIST_COLS}, r.position_type, r.speaker, r.objectives, r.budget FROM intel_records r LEFT JOIN countries c ON c.code = r.country LEFT JOIN intel_institutions i ON i.id = r.institution_id
      WHERE ${PUB} AND r.country = $1 ORDER BY coalesce(r.in_force_on, r.adopted_on, r.published_on, r.introduced_on, r.announced_on) DESC NULLS LAST`, [code])).rows.map(shape);
    const euRecs = feats.groups.includes('eu') ? (await db.query<any>(`SELECT ${LIST_COLS} FROM intel_records r LEFT JOIN countries c ON c.code = r.country LEFT JOIN intel_institutions i ON i.id = r.institution_id
      WHERE ${PUB} AND r.country = 'EU' AND r.kind = 'legal' AND r.binding IS NOT FALSE ORDER BY r.adopted_on DESC NULLS LAST LIMIT 20`)).rows.map(shape) : [];
    // EU members: the member state's own measures linked to EU law (national implementing acts, designated authorities,
    // sandboxes, debates) — national records, shown next to (never merged into) the EU law that applies directly.
    const euNational = feats.groups.includes('eu') ? (await db.query<any>(`SELECT DISTINCT ${LIST_COLS}, x.type AS relation, e.title AS eu_title, e.id AS eu_id FROM intel_records r
      JOIN intel_relationships x ON x.from_id = r.id AND x.state = 'published' JOIN intel_records e ON e.id = x.to_id AND e.country = 'EU' AND e.state = 'published'
      LEFT JOIN countries c ON c.code = r.country LEFT JOIN intel_institutions i ON i.id = r.institution_id
      WHERE ${PUB} AND r.country = $1 ORDER BY r.title`, [code])).rows.map(shape) : [];
    const institutions = (await db.query<any>(`SELECT id, name, original_name, type, mandate, supervisory_powers, enforcement_powers, website, established_on, status, last_verified_at FROM intel_institutions WHERE country = $1 AND state = 'published' AND deleted_at IS NULL ORDER BY name`, [code])).rows;
    const commitments = (await db.query<any>(`SELECT framework, role, signed_on, ratified_on, status, note, source_url, agreement_id FROM intel_commitments WHERE country = $1 AND state = 'published' ORDER BY framework`, [code])).rows;
    const developments = (await db.query<any>(`SELECT id, headline, category, event_on, published_on, summary, significance, status_after, record_id, source_url, sectors FROM intel_developments WHERE country = $1 AND state = 'published' ORDER BY coalesce(event_on, published_on) DESC NULLS LAST LIMIT 200`, [code])).rows;
    const briefing = (await db.query<any>(`SELECT id, title, content, data_cutoff, published_at, ai_model FROM intel_briefings WHERE scope = 'country' AND country = $1 AND status = 'published' ORDER BY published_at DESC LIMIT 1`, [code])).rows[0] ?? null;
    const cov = (await coverage(db)).find((x) => x.code === code);
    const findings = (await db.query<any>(`SELECT dimension, finding, note, source_url, decided_at FROM intel_findings WHERE country = $1`, [code])).rows;
    const groups = (await db.query<any>(`SELECT g.code, g.name, g.kind FROM intel_group_members m JOIN intel_groups g ON g.code = m.group_code WHERE m.country = $1 ORDER BY g.kind, g.name`, [code])).rows;
    const by = (fn: (r: any) => boolean) => recs.filter(fn);
    cache(c);
    return c.json({
      country: { ...country, flag: flagOf(code), groups }, features: feats,
      counts: { legal: by((r) => r.kind === 'legal').length, policies: by((r) => r.kind === 'policy').length, proposals: by((r) => r.kind === 'legal' && LEGAL_STATUSES[r.status]?.group === 'pre').length,
        institutions: institutions.length, consultations: by((r) => r.kind === 'consultation' && ['open', 'upcoming'].includes(r.status)).length, discussions: by((r) => r.kind === 'discussion').length },
      lastVerified: recs.map((r) => r.last_verified_at).filter(Boolean).sort().pop() ?? null,
      briefing: briefing && { ...briefing, data_cutoff: iso(briefing.data_cutoff), published_at: iso(briefing.published_at) },
      sections: {
        legal: by((r) => r.kind === 'legal'), policy: by((r) => r.kind === 'policy'), research: by((r) => r.kind === 'research'), discussion: by((r) => r.kind === 'discussion'),
        consultation: by((r) => r.kind === 'consultation'), enforcement: by((r) => r.kind === 'enforcement' || r.kind === 'court'), eu: euRecs, euNational,
      },
      institutions, commitments, developments, implementation: await implementationTracker(db, { country: code }),
      coverage: cov ? { score: cov.score, parts: cov.parts, gaps: cov.gaps, sources: cov.sources, official: cov.official, last_document: cov.last_document } : null,
      findings,
    });
  });

  // The state of regulation at a past date, reconstructed from each record's recorded milestone dates.
  app.get('/countries/:slug/at', async (c) => {
    const country = await countryBySlug(c.req.param('slug'));
    const date = isDate(c.req.query('date'));
    if (!country || !date) return c.json({ error: 'invalid' }, 400);
    const recs = (await db.query<any>(`SELECT r.id, r.kind, r.subtype, r.title, r.status, r.announced_on, r.introduced_on, r.adopted_on, r.published_on, r.in_force_on, r.applicable_on, r.ends_on FROM intel_records r WHERE ${PUB} AND r.country = $1 AND r.kind IN ('legal','policy')`, [country.code])).rows;
    const steps: [string, string][] = [['announced_on', 'announced'], ['introduced_on', 'introduced'], ['adopted_on', 'adopted'], ['published_on', 'published'], ['in_force_on', 'in_force'], ['applicable_on', 'fully_applicable']];
    const items = recs.map((r) => {
      const reached = steps.filter(([k]) => r[k] && r[k] <= date);
      const known = steps.filter(([k]) => r[k]);
      const at = reached.length ? reached[reached.length - 1]![1] : null;
      const ended = r.ends_on && r.ends_on <= date && ['repealed', 'withdrawn', 'superseded'].includes(r.status) ? r.status : null;
      return { id: r.id, kind: r.kind, title: r.title, current: r.status, at: ended ?? (r.kind === 'legal' ? at : at ? 'adopted' : null), basis: reached.map(([k]) => ({ field: k, date: r[k] })), unknown: !known.length };
    });
    cache(c);
    return c.json({ date, items, note: 'Reconstructed from the dates recorded for each instrument. Records without dates cannot be placed in time and are listed as unknown.' });
  });

  app.get('/records', async (c) => {
    const q = c.req.query();
    const params: unknown[] = [];
    const w = [PUB];
    const add = (sql: (n: number) => string, v: unknown) => { params.push(v); w.push(sql(params.length)); };
    const cs = codes(q.country);
    if (cs.length) add((n) => `r.country = ANY($${n}::text[])`, cs);
    if (q.group && /^[a-z_]+$/.test(q.group)) add((n) => `r.country IN (SELECT country FROM intel_group_members WHERE group_code = $${n})`, q.group);
    const kinds = list(q.kind).filter((k) => (KINDS as readonly string[]).includes(k));
    if (kinds.length) add((n) => `r.kind = ANY($${n}::text[])`, kinds);
    if (list(q.subtype).length) add((n) => `r.subtype = ANY($${n}::text[])`, list(q.subtype));
    if (list(q.status).length) add((n) => `r.status = ANY($${n}::text[])`, list(q.status));
    if (q.sector && /^[a-z_]+$/.test(q.sector)) add((n) => `$${n} = ANY(r.sectors)`, q.sector);
    if (q.theme && /^[a-z_]+$/.test(q.theme)) add((n) => `$${n} = ANY(r.themes)`, q.theme);
    if (q.lang && /^[a-z]{2,3}$/.test(q.lang)) add((n) => `r.original_language = $${n}`, q.lang);
    if (q.grade && /^[A-E]$/.test(q.grade)) add((n) => `r.evidence_grade <= $${n}`, q.grade);
    if (q.ai && ['ai_specific', 'ai_provisions', 'indirect'].includes(q.ai)) add((n) => `r.ai_relation = $${n}`, q.ai);
    if (q.verification && ['human', 'automatic'].includes(q.verification)) add((n) => `r.verification = $${n}`, q.verification);
    if (q.institution && /^[0-9a-f-]{36}$/.test(q.institution)) add((n) => `r.institution_id = $${n}::uuid`, q.institution);
    const d = `coalesce(r.adopted_on, r.published_on, r.introduced_on, r.announced_on)`;
    if (isDate(q.since)) add((n) => `${d} >= $${n}`, q.since);
    if (isDate(q.until)) add((n) => `${d} <= $${n}`, q.until);
    if (q.q && q.q.trim().length >= 2) {
      const ts = q.q.replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim().split(/\s+/).filter((x) => x.length > 1).slice(0, 10).map((x) => `${x}:*`).join(' & ');
      if (ts) add((n) => `r.search @@ to_tsquery('simple', $${n})`, ts);
    }
    const sort = q.sort === 'updated' ? 'r.updated_at DESC' : q.sort === 'title' ? 'r.title' : `${d} DESC NULLS LAST, r.updated_at DESC`;
    const page = Math.max(1, Math.min(400, Number(q.page) || 1));
    const where = w.join(' AND ');
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_records r WHERE ${where}`, params)).rows[0]!.n;
    const rows = (await db.query<any>(`SELECT ${LIST_COLS} FROM intel_records r LEFT JOIN countries c ON c.code = r.country LEFT JOIN intel_institutions i ON i.id = r.institution_id WHERE ${where} ORDER BY ${sort} LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, params)).rows;
    cache(c, 120);
    return c.json({ items: rows.map(shape), total, page, pageSize: PAGE });
  });

  app.get('/records/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: 'invalid' }, 400);
    const r = (await db.query<any>(`SELECT r.*, c.name AS country_name, c.slug AS country_slug, i.name AS institution_name, i.id AS institution_ref FROM intel_records r LEFT JOIN countries c ON c.code = r.country
      LEFT JOIN intel_institutions i ON i.id = r.institution_id WHERE r.id = $1 AND r.deleted_at IS NULL`, [id])).rows[0];
    if (!r || (r.state !== 'published' && !r.merged_into)) return c.json({ error: 'not_found' }, 404);
    if (r.merged_into) return c.json({ merged_into: r.merged_into }, 301);
    delete r.search; delete r.created_by; delete r.verified_by; // staff names stay internal
    const evidence = (await db.query<any>(`SELECT e.id, e.field, e.claim, e.quote, e.url, e.source_title, e.publisher, e.grade, e.published_on, e.retrieved_at, e.page, e.section, e.doc_hash, e.quote_found, e.human_verified, e.document_id
      FROM intel_evidence e WHERE e.record_id = $1 ORDER BY e.grade NULLS LAST, e.field, e.id`, [id])).rows.map((e) => ({ ...e, retrieved_at: iso(e.retrieved_at) }));
    const versions = (await db.query<any>(`SELECT version, changes, reason, actor, verification, at FROM intel_record_versions WHERE record_id = $1 ORDER BY version DESC`, [id])).rows.map((v) => ({ ...v, actor: /automatic|pipeline/.test(v.actor) ? v.actor : 'aipolicy editor', at: iso(v.at) }));
    const relationships = (await db.query<any>(`SELECT x.type, x.from_id, x.to_id, x.note, a.title AS from_title, b.title AS to_title, a.country AS from_country, b.country AS to_country FROM intel_relationships x
      JOIN intel_records a ON a.id = x.from_id JOIN intel_records b ON b.id = x.to_id WHERE (x.from_id = $1 OR x.to_id = $1) AND x.state = 'published' AND a.state = 'published' AND b.state = 'published'`, [id])).rows;
    const provisions = (await db.query<any>(`SELECT ref, heading, text_original, text_en, machine_translated, obligation_type, page, url FROM intel_provisions WHERE record_id = $1 ORDER BY sort`, [id])).rows;
    const targets = (await db.query<any>(`SELECT target, indicator, deadline, status, progress, source_url FROM intel_targets WHERE record_id = $1 ORDER BY deadline NULLS LAST`, [id])).rows;
    const milestones = (await db.query<any>(`SELECT kind, title, due_on, status, note, source_url FROM intel_milestones WHERE record_id = $1 AND state = 'published' ORDER BY due_on`, [id])).rows;
    const implementation = (await db.query<any>(`SELECT kind, title, happened_on, summary, source_url, related_record_id FROM intel_implementation WHERE record_id = $1 AND state = 'published' ORDER BY happened_on`, [id])).rows;
    const developments = (await db.query<any>(`SELECT headline, category, event_on, summary, source_url FROM intel_developments WHERE record_id = $1 AND state = 'published' ORDER BY coalesce(event_on, published_on) DESC`, [id])).rows;
    const documents = (await db.query<any>(`SELECT DISTINCT d.id, d.url, d.title, d.title_en, d.language, d.mime, d.pages, d.published_on, d.fetched_at, d.grade, s.name AS publisher,
        (SELECT count(*)::int FROM intel_document_versions v WHERE v.document_id = d.id) AS versions FROM intel_documents d LEFT JOIN news_sources s ON s.id = d.source_id
      WHERE d.record_id = $1 OR d.id IN (SELECT document_id FROM intel_evidence WHERE record_id = $1)`, [id])).rows.map((d) => ({ ...d, fetched_at: iso(d.fetched_at) }));
    const institutions = (await db.query<any>(`SELECT i.id, i.name, i.type, x.role FROM intel_record_institutions x JOIN intel_institutions i ON i.id = x.institution_id WHERE x.record_id = $1 AND i.state = 'published'`, [id])).rows;
    cache(c, 120);
    return c.json({ record: shape({ ...r, published_at: iso(r.published_at), created_at: iso(r.created_at) }), evidence, versions, relationships, provisions, targets, milestones, implementation, developments, documents, institutions });
  });

  // Policy diff tool: compare two versions of a record (fields) or two retrieved versions of a source document (text).
  app.get('/records/:id/diff', async (c) => {
    const id = c.req.param('id');
    if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: 'invalid' }, 400);
    const ok = (await db.query(`SELECT 1 FROM intel_records r WHERE r.id = $1 AND ${PUB}`, [id])).rows.length;
    if (!ok) return c.json({ error: 'not_found' }, 404);
    const docId = c.req.query('document');
    if (docId) {
      if (!/^[0-9a-f-]{36}$/.test(docId)) return c.json({ error: 'invalid' }, 400);
      const linked = (await db.query(`SELECT 1 FROM intel_documents d WHERE d.id = $1 AND (d.record_id = $2 OR d.id IN (SELECT document_id FROM intel_evidence WHERE record_id = $2))`, [docId, id])).rows.length;
      if (!linked) return c.json({ error: 'not_found' }, 404);
      const vs = (await db.query<{ id: number; text: string; fetched_at: string }>(`SELECT id, text, fetched_at FROM intel_document_versions WHERE document_id = $1 ORDER BY fetched_at`, [docId])).rows;
      const cur = (await db.query<{ text: string; fetched_at: string }>(`SELECT text, fetched_at FROM intel_documents WHERE id = $1`, [docId])).rows[0]!;
      const all = [...vs.map((v) => ({ id: String(v.id), text: v.text ?? '', at: iso(v.fetched_at) })), { id: 'current', text: cur.text ?? '', at: iso(cur.fetched_at) }];
      const a = all.find((v) => v.id === c.req.query('from')) ?? all[Math.max(0, all.length - 2)]!, b = all.find((v) => v.id === c.req.query('to')) ?? all[all.length - 1]!;
      const parts = diffWords(a.text.slice(0, 120_000), b.text.slice(0, 120_000)).map((p) => ({ t: p.added ? '+' : p.removed ? '-' : '=', v: p.value }));
      const summary = { added: parts.filter((p) => p.t === '+').reduce((n, p) => n + p.v.split(/\s+/).length, 0), removed: parts.filter((p) => p.t === '-').reduce((n, p) => n + p.v.split(/\s+/).length, 0) };
      return c.json({ type: 'document', versions: all.map(({ id, at }) => ({ id, at })), from: { id: a.id, at: a.at }, to: { id: b.id, at: b.at }, parts: compact(parts), summary,
        datesChanged: [...new Set((b.text.match(/\b(19|20)\d{2}-\d{2}-\d{2}\b|\b\d{1,2} [A-Z][a-z]+ (19|20)\d{2}\b/g) ?? []))].filter((d) => !a.text.includes(d)).slice(0, 20) });
    }
    const vs = (await db.query<any>(`SELECT version, snapshot, changes, reason, at FROM intel_record_versions WHERE record_id = $1 ORDER BY version`, [id])).rows;
    const from = Number(c.req.query('from')) || vs[Math.max(0, vs.length - 2)]?.version, to = Number(c.req.query('to')) || vs[vs.length - 1]?.version;
    const A = vs.find((v) => v.version === from)?.snapshot ?? {}, B = vs.find((v) => v.version === to)?.snapshot ?? {};
    const skip = new Set(['version', 'updated_at', 'state', 'last_verified_at', 'verified_by', 'published_at', 'created_at', 'id', 'created_by', 'verification']);
    const fields = [...new Set([...Object.keys(A), ...Object.keys(B)])].filter((k) => !skip.has(k) && JSON.stringify(A[k] ?? null) !== JSON.stringify(B[k] ?? null))
      .map((k) => ({ field: k, from: A[k] ?? null, to: B[k] ?? null, words: typeof A[k] === 'string' && typeof B[k] === 'string' && (A[k].length > 60 || B[k].length > 60) ? compact(diffWords(A[k], B[k]).map((p) => ({ t: p.added ? '+' : p.removed ? '-' : '=', v: p.value }))) : null }));
    return c.json({ type: 'record', versions: vs.map((v) => ({ version: v.version, reason: v.reason, at: iso(v.at) })), from, to, fields });
  });

  app.get('/institutions', async (c) => {
    const q = c.req.query();
    const params: unknown[] = [];
    const w = [`i.state = 'published'`, 'i.deleted_at IS NULL'];
    if (codes(q.country).length) { params.push(codes(q.country)); w.push(`i.country = ANY($${params.length}::text[])`); }
    if (q.type && q.type in INSTITUTION_TYPES) { params.push(q.type); w.push(`i.type = $${params.length}`); }
    if (q.q && q.q.trim().length >= 2) { params.push(`%${q.q.trim().slice(0, 80).replace(/[%_\\]/g, (m) => '\\' + m)}%`); w.push(`(i.name ILIKE $${params.length} OR i.original_name ILIKE $${params.length} OR i.mandate ILIKE $${params.length})`); }
    const rows = (await db.query<any>(`SELECT i.id, i.name, i.original_name, i.type, i.country, c.name AS country_name, c.slug AS country_slug, i.mandate, i.supervisory_powers, i.enforcement_powers, i.website, i.established_on, i.status, i.last_verified_at,
      (SELECT count(*)::int FROM intel_record_institutions x JOIN intel_records r ON r.id = x.record_id WHERE x.institution_id = i.id AND ${PUB}) AS records
      FROM intel_institutions i LEFT JOIN countries c ON c.code = i.country WHERE ${w.join(' AND ')} ORDER BY c.name NULLS FIRST, i.name LIMIT 500`, params)).rows;
    cache(c);
    return c.json({ items: rows.map((r) => ({ ...r, last_verified_at: iso(r.last_verified_at), type_label: INSTITUTION_TYPES[r.type] ?? r.type })) });
  });

  app.get('/institutions/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: 'invalid' }, 400);
    const i = (await db.query<any>(`SELECT i.*, c.name AS country_name, c.slug AS country_slug FROM intel_institutions i LEFT JOIN countries c ON c.code = i.country WHERE i.id = $1 AND i.state = 'published' AND i.deleted_at IS NULL`, [id])).rows[0];
    if (!i) return c.json({ error: 'not_found' }, 404);
    delete i.search;
    const records = (await db.query<any>(`SELECT ${LIST_COLS}, x.role FROM intel_record_institutions x JOIN intel_records r ON r.id = x.record_id LEFT JOIN countries c ON c.code = r.country LEFT JOIN intel_institutions i ON i.id = r.institution_id WHERE x.institution_id = $1 AND ${PUB}`, [id])).rows.map(shape);
    const evidence = (await db.query<any>(`SELECT field, quote, url, publisher, grade, retrieved_at FROM intel_evidence WHERE institution_id = $1`, [id])).rows;
    cache(c);
    return c.json({ institution: { ...i, type_label: INSTITUTION_TYPES[i.type] ?? i.type, last_verified_at: iso(i.last_verified_at) }, records, evidence });
  });

  app.get('/developments', async (c) => {
    const q = c.req.query();
    const params: unknown[] = [];
    const w = [`d.state = 'published'`];
    if (codes(q.country).length) { params.push(codes(q.country)); w.push(`d.country = ANY($${params.length}::text[])`); }
    if (q.group && /^[a-z_]+$/.test(q.group)) { params.push(q.group); w.push(`d.country IN (SELECT country FROM intel_group_members WHERE group_code = $${params.length})`); }
    if (q.region && /^[A-Za-z ]+$/.test(q.region)) { params.push(q.region); w.push(`d.country IN (SELECT code FROM countries WHERE region = $${params.length})`); }
    if (list(q.category).length) { params.push(list(q.category)); w.push(`d.category = ANY($${params.length}::text[])`); }
    if (q.sector && /^[a-z_]+$/.test(q.sector)) { params.push(q.sector); w.push(`$${params.length} = ANY(d.sectors)`); }
    if (q.institution && /^[0-9a-f-]{36}$/.test(q.institution)) { params.push(q.institution); w.push(`d.institution_id = $${params.length}::uuid`); }
    if (isDate(q.since)) { params.push(q.since); w.push(`coalesce(d.event_on, d.published_on) >= $${params.length}`); }
    if (isDate(q.until)) { params.push(q.until); w.push(`coalesce(d.event_on, d.published_on) <= $${params.length}`); }
    if (q.q && q.q.trim().length >= 2) { params.push(`%${q.q.trim().slice(0, 80).replace(/[%_\\]/g, (m) => '\\' + m)}%`); w.push(`(d.headline ILIKE $${params.length} OR d.summary ILIKE $${params.length})`); }
    const page = Math.max(1, Math.min(400, Number(q.page) || 1));
    const where = w.join(' AND ');
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_developments d WHERE ${where}`, params)).rows[0]!.n;
    const rows = (await db.query<any>(`SELECT d.id, d.headline, d.country, c.name AS country_name, c.slug AS country_slug, c.region, d.category, d.institution_name, ii.name AS institution, d.event_on, d.published_on, d.summary,
        d.significance, d.status_after, d.record_id, r.title AS record_title, d.source_url, d.source_title, d.grade, d.confidence, d.verified_by IS NOT NULL AS verified, d.last_checked_at, d.sectors
      FROM intel_developments d LEFT JOIN countries c ON c.code = d.country LEFT JOIN intel_records r ON r.id = d.record_id LEFT JOIN intel_institutions ii ON ii.id = d.institution_id
      WHERE ${where} ORDER BY coalesce(d.event_on, d.published_on) DESC NULLS LAST, d.created_at DESC LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, params)).rows;
    cache(c, 120);
    return c.json({ items: rows.map((r) => ({ ...r, last_checked_at: iso(r.last_checked_at), category_label: DEVELOPMENT_CATEGORIES[r.category] ?? r.category })), total, page, pageSize: PAGE });
  });

  app.get('/calendar', async (c) => { cache(c); return c.json({ items: await calendar(db, { from: isDate(c.req.query('from')), to: isDate(c.req.query('to')), country: codes(c.req.query('country'))[0] }) }); });
  app.get('/implementation', async (c) => { cache(c); return c.json({ items: await implementationTracker(db, { country: codes(c.req.query('country'))[0] }) }); });

  app.get('/international', async (c) => {
    const agreements = (await db.query<any>(`SELECT ${LIST_COLS} FROM intel_records r LEFT JOIN countries c ON c.code = r.country LEFT JOIN intel_institutions i ON i.id = r.institution_id WHERE ${PUB} AND r.kind = 'agreement' ORDER BY r.adopted_on DESC NULLS LAST`)).rows.map(shape);
    const commitments = (await db.query<any>(`SELECT m.country, c.name AS country_name, c.slug, m.framework, m.role, m.status, m.signed_on, m.ratified_on, m.agreement_id, m.source_url FROM intel_commitments m JOIN countries c ON c.code = m.country WHERE m.state = 'published' ORDER BY m.framework, c.name`)).rows;
    const groups = (await db.query<any>(`SELECT g.code, g.name, g.kind, g.definition, g.source_url, count(m.country)::int AS members FROM intel_groups g LEFT JOIN intel_group_members m ON m.group_code = g.code WHERE g.kind = 'organisation' GROUP BY g.code ORDER BY g.name`)).rows;
    cache(c);
    return c.json({ agreements, commitments, organisations: groups });
  });

  app.get('/sectors', async (c) => {
    const rows = (await db.query<any>(`SELECT s.code, s.name, (SELECT count(*)::int FROM intel_records r WHERE ${PUB} AND s.code = ANY(r.sectors)) AS records,
      (SELECT count(DISTINCT r.country)::int FROM intel_records r WHERE ${PUB} AND s.code = ANY(r.sectors)) AS countries,
      (SELECT count(*)::int FROM intel_developments d WHERE d.state = 'published' AND s.code = ANY(d.sectors)) AS developments FROM intel_sectors s ORDER BY s.sort`)).rows;
    cache(c);
    return c.json({ items: rows });
  });
  app.get('/sectors/:code', async (c) => {
    const s = (await db.query<any>(`SELECT code, name, description FROM intel_sectors WHERE code = $1`, [c.req.param('code')])).rows[0];
    if (!s) return c.json({ error: 'not_found' }, 404);
    const records = (await db.query<any>(`SELECT ${LIST_COLS} FROM intel_records r LEFT JOIN countries c ON c.code = r.country LEFT JOIN intel_institutions i ON i.id = r.institution_id WHERE ${PUB} AND $1 = ANY(r.sectors) ORDER BY c.name NULLS FIRST, r.kind`, [s.code])).rows.map(shape);
    const developments = (await db.query<any>(`SELECT d.id, d.headline, d.country, d.category, d.event_on, d.record_id FROM intel_developments d WHERE d.state = 'published' AND $1 = ANY(d.sectors) ORDER BY coalesce(d.event_on, d.published_on) DESC LIMIT 50`, [s.code])).rows;
    const institutions = (await db.query<any>(`SELECT DISTINCT i.id, i.name, i.type, i.country FROM intel_institutions i JOIN intel_record_institutions x ON x.institution_id = i.id JOIN intel_records r ON r.id = x.record_id WHERE ${PUB} AND $1 = ANY(r.sectors) AND i.state = 'published'`, [s.code])).rows;
    cache(c);
    return c.json({ sector: s, records, developments, institutions, controversies: records.filter((r) => ['court', 'enforcement'].includes(r.kind)) });
  });

  app.get('/compare', async (c) => {
    const cs = codes(c.req.query('countries')).slice(0, 12);
    const gs = list(c.req.query('groups')).filter((g) => GROUPS.some((x) => x.code === g)).slice(0, 8);
    if (!cs.length && !gs.length) return c.json({ error: 'invalid', hint: 'countries=AL,RS or groups=western_balkans,eu' }, 400);
    cache(c);
    return c.json({ ...(cs.length ? await compareCountries(db, cs) : { countries: [], dimensions: {} }), ...(gs.length ? await compareRegions(db, gs) : {}) });
  });
  app.get('/convergence', async (c) => { cache(c, 600); return c.json(await convergence(db)); });
  app.get('/trends', async (c) => { cache(c, 600); return c.json(await trends(db)); });
  app.get('/graph', async (c) => { cache(c, 300); return c.json(await graph(db, { country: codes(c.req.query('country'))[0] })); });

  app.get('/search', async (c) => {
    const q = (c.req.query('q') ?? '').trim().slice(0, 200);
    if (q.length < 2) return c.json({ records: [], institutions: [], countries: [], developments: [] });
    if (!(await hit(db, deps.cfg.hashSecret, 'intel-search', c.get('clientKey'), 120, 10))) return c.json({ error: 'rate_limited' }, 429);
    const f: Filters = { country: codes(c.req.query('country')), kind: list(c.req.query('kind')), sector: c.req.query('sector') || undefined };
    cache(c, 60);
    return c.json(await searchAll(db, deps.ai ?? null, q, f));
  });

  const askSchema = z.object({ question: z.string().trim().min(8).max(500), filters: z.object({ country: z.array(z.string()).max(20).optional(), kind: z.array(z.string()).max(8).optional(), sector: z.string().max(40).optional(), since: z.string().max(10).optional(), until: z.string().max(10).optional() }).strict().optional() }).strict();
  app.post('/ask', async (c) => {
    const body = askSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, deps.cfg.hashSecret, 'intel-ask', c.get('clientKey'), 20, 60))) return c.json({ error: 'rate_limited' }, 429);
    // A ceiling for everyone together (the per-visitor limit alone can be spread over many addresses): AI calls cost money.
    const today = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ai_runs WHERE task = 'intel.ask' AND at >= date_trunc('day', now())`)).rows[0]!.n;
    if (today >= Number(process.env.INTEL_ASK_DAILY_MAX ?? 300)) return c.json({ error: 'rate_limited' }, 429);
    const f = body.data.filters ?? {};
    const r = await ask(db, deps.ai ?? null, body.data.question, { country: codes(f.country?.join(',')), kind: (f.kind ?? []).filter((k) => (KINDS as readonly string[]).includes(k)), sector: f.sector, since: isDate(f.since), until: isDate(f.until) }).catch((e) => ({ error: 'failed', message: (e as Error).message }));
    if ('error' in r) return c.json({ error: r.error }, r.error === 'unavailable' ? 503 : 502);
    return c.json(r);
  });

  const reportSchema = z.object({ title: z.string().max(200).optional(), countries: z.array(z.string()).max(60).optional(), groups: z.array(z.string()).max(8).optional(), sectors: z.array(z.string()).max(8).optional(),
    kinds: z.array(z.string()).max(8).optional(), from: z.string().max(10).optional(), to: z.string().max(10).optional(), format: z.enum(['json', 'docx']).optional() }).strict();
  app.post('/reports', async (c) => {
    const body = reportSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, deps.cfg.hashSecret, 'intel-report', c.get('clientKey'), 30, 60))) return c.json({ error: 'rate_limited' }, 429);
    const b = body.data;
    try {
      const rep = await buildReport(db, { ...b, countries: codes(b.countries?.join(',')), groups: (b.groups ?? []).filter((g) => GROUPS.some((x) => x.code === g)), sectors: (b.sectors ?? []).filter((s) => SECTORS.some(([x]) => x === s)), from: isDate(b.from), to: isDate(b.to) });
      if (b.format === 'docx') {
        const buf = await reportDocx(rep);
        return new Response(new Uint8Array(buf), { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'Content-Disposition': `attachment; filename="aipolicy-intelligence-report-${rep.extracted_at.slice(0, 10)}.docx"` } });
      }
      return c.json(rep);
    } catch (e) { return c.json({ error: (e as any).code ?? 'failed', message: (e as Error).message }, 400); }
  });

  const exportRecords = (fmt: 'csv' | 'json') => async (c: any) => {
    const cs = codes(c.req.query('country'));
    const kinds = list(c.req.query('kind')).filter((k) => (KINDS as readonly string[]).includes(k));
    const params: unknown[] = [];
    const w = [PUB];
    if (cs.length) { params.push(cs); w.push(`r.country = ANY($${params.length}::text[])`); }
    if (kinds.length) { params.push(kinds); w.push(`r.kind = ANY($${params.length}::text[])`); }
    const rows = (await db.query<any>(`SELECT r.id, r.country, r.kind, r.subtype, r.title, r.original_title, r.original_language, r.status, r.ai_relation, r.binding, r.announced_on, r.introduced_on, r.adopted_on, r.published_on, r.in_force_on, r.applicable_on,
        r.official_url, r.sectors, r.themes, r.summary, r.analysis_origin, r.confidence, r.evidence_grade, r.verification, r.last_verified_at,
        (SELECT array_agg(DISTINCT e.url) FROM intel_evidence e WHERE e.record_id = r.id) AS sources
      FROM intel_records r WHERE ${w.join(' AND ')} ORDER BY r.country, r.kind, r.title LIMIT 20000`, params)).rows;
    const meta = { source: 'aipolicy Intelligence Hub', extracted_at: new Date().toISOString(), licence_note: 'Records are verified facts with their sources; summaries marked analysis_origin = ai are machine-drafted and edited. Methodology: /intelligence-hub/methodology/', filters: { country: cs, kind: kinds }, count: rows.length };
    c.header('Content-Disposition', `attachment; filename="aipolicy-intelligence-hub-${meta.extracted_at.slice(0, 10)}.${fmt}"`);
    cache(c, 300);
    if (fmt === 'json') return c.json({ meta, records: rows.map((r) => ({ ...r, last_verified_at: iso(r.last_verified_at) })) });
    return c.body(recordsCsv(rows), 200, { 'Content-Type': 'text/csv; charset=utf-8' });
  };
  app.get('/export.csv', exportRecords('csv'));
  app.get('/export.json', exportRecords('json'));

  app.get('/briefings', async (c) => {
    const code = codes(c.req.query('country'))[0];
    const b = (await db.query<any>(`SELECT id, scope, country, title, content, data_cutoff, published_at, ai_model FROM intel_briefings WHERE status = 'published' AND scope = $1 ${code ? 'AND country = $2' : ''} ORDER BY published_at DESC LIMIT 1`, code ? ['country', code] : ['global'])).rows[0];
    cache(c);
    return c.json({ briefing: b ? { ...b, data_cutoff: iso(b.data_cutoff), published_at: iso(b.published_at) } : null });
  });

  return app;
}

/** Merge runs of the same type and cap very long unchanged runs, so a diff stays small. */
function compact(parts: { t: string; v: string }[]) {
  const out: { t: string; v: string }[] = [];
  for (const p of parts) { const last = out[out.length - 1]; if (last && last.t === p.t) last.v += p.v; else out.push({ ...p }); }
  return out.map((p) => (p.t === '=' && p.v.length > 600 ? { t: '=', v: `${p.v.slice(0, 250)} … ${p.v.slice(-250)}` } : p));
}
