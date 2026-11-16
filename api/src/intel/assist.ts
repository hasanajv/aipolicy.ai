// Ask Intelligence Hub (retrieval-augmented answers), AI briefings, and research reports.
// All three work only from published, verified records and the documents behind them, and every factual statement
// carries citations that are checked against the sources actually supplied.
import { z } from 'zod';
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import { loadPrompt } from '../ai/llm.js';
import { numbersOf } from '../ai/grounding.js';
import { retrieveRecords, retrievePassages, type Filters } from './search.js';
import { statusesFor, type Kind, SUBTYPES, SECTORS, GROUPS } from './taxonomy.js';
import { compareCountries, METHODOLOGY } from './stats.js';

const PUB = `r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`;
const RECORD_FACTS = `r.id, r.kind, r.subtype, r.country, c.name AS country_name, c.slug, r.title, r.original_title, r.status, r.ai_relation, r.binding, r.announced_on, r.introduced_on, r.adopted_on,
  r.published_on, r.in_force_on, r.applicable_on, r.scope, r.main_obligations, r.transparency, r.human_oversight, r.risk_classification, r.penalties, r.objectives, r.speaker, r.position_type,
  r.main_positions, r.summary, r.official_url, r.last_verified_at, r.verification, r.sectors, r.themes`;

async function recordsFor(db: Db, ids: string[]) {
  if (!ids.length) return [];
  const rows = (await db.query<any>(`SELECT ${RECORD_FACTS} FROM intel_records r LEFT JOIN countries c ON c.code = r.country WHERE r.id = ANY($1::uuid[]) AND ${PUB}`, [ids])).rows;
  const ev = (await db.query<any>(`SELECT record_id, field, quote, url, publisher, grade FROM intel_evidence WHERE record_id = ANY($1::uuid[]) AND quote IS NOT NULL ORDER BY grade NULLS LAST, id LIMIT 200`, [ids])).rows;
  return ids.map((id) => rows.find((r) => r.id === id)).filter(Boolean).map((r) => ({ ...r, evidence: ev.filter((e) => e.record_id === r.id).slice(0, 6) }));
}
const statusLabel = (r: any) => (r.status ? (statusesFor(r.kind as Kind) as Record<string, string>)[r.status] ?? r.status : null);
const typeLabel = (r: any) => (SUBTYPES as any)[r.kind]?.[r.subtype] ?? r.subtype;

// ---------------------------------------------------------------- Ask
const answerSchema = z.object({
  paragraphs: z.array(z.object({ kind: z.enum(['fact', 'analysis']), text: z.string().max(1500), cites: z.array(z.string().max(6)).max(10) })).max(10),
  gaps: z.array(z.string().max(300)).max(6),
  followups: z.array(z.string().max(200)).max(3),
});

export async function ask(db: Db, ai: Ai | null, question: string, filters: Filters = {}) {
  if (!ai) return { error: 'unavailable' as const };
  const ids = await retrieveRecords(db, ai, question, filters, 10);
  const recs = await recordsFor(db, ids);
  const passages = await retrievePassages(db, ai, question, ids, 6);
  const sources = [
    ...recs.map((r, i) => ({ id: `R${i + 1}`, type: 'record', record_id: r.id, title: r.title, country: r.country_name ?? 'International', kind: typeLabel(r), status: statusLabel(r),
      dates: Object.fromEntries(['announced_on', 'introduced_on', 'adopted_on', 'published_on', 'in_force_on', 'applicable_on'].filter((k) => r[k]).map((k) => [k, r[k]])),
      facts: Object.fromEntries(['scope', 'main_obligations', 'transparency', 'human_oversight', 'risk_classification', 'penalties', 'objectives', 'speaker', 'position_type', 'main_positions'].filter((k) => r[k]).map((k) => [k, r[k]])),
      summary: r.summary, verified: r.last_verified_at ? new Date(r.last_verified_at).toISOString().slice(0, 10) : null, evidence: r.evidence.map((e: any) => e.quote) })),
    ...passages.map((p, i) => ({ id: `P${i + 1}`, type: 'passage', record_id: p.record_id, title: p.title, text: p.text.slice(0, 1600) })),
  ];
  if (!recs.length) return { paragraphs: [], gaps: ['No verified records match this question yet. The Hub only answers from verified records; coverage is still being built.'], followups: [], sources: [], checks: { dropped: 0, unknownNumbers: [] } };
  const res = await ai.json({ task: 'intel.ask', prompt: loadPrompt('intel-assistant'), schema: answerSchema, maxTokens: 3000, effort: 'medium', providers: ['openai'], input: { question, filters, sources } });
  const known = new Set(sources.map((s) => s.id));
  const sourceText = sources.map((s) => JSON.stringify(s)).join(' ');
  const srcNums = new Set(numbersOf(sourceText));
  let dropped = 0;
  const paragraphs = res.data.paragraphs.map((p) => ({ ...p, cites: p.cites.filter((c) => known.has(c)) })).filter((p) => { if (p.kind === 'fact' && !p.cites.length) { dropped++; return false; } return true; });
  const unknownNumbers = paragraphs.flatMap((p) => numbersOf(p.text)).filter((n) => !srcNums.has(n));
  const gaps = [...res.data.gaps, ...(dropped ? [`${dropped} statement(s) without a citation were removed.`] : [])];
  return {
    paragraphs, gaps, followups: res.data.followups, model: res.model,
    sources: sources.map((s) => {
      const r = recs.find((x) => x.id === s.record_id);
      return { id: s.id, type: s.type, record_id: s.record_id, title: s.title, country: r?.country_name ?? null, slug: r?.slug ?? null, status: r ? statusLabel(r) : null,
        url: s.type === 'passage' ? passages[Number(s.id.slice(1)) - 1]!.url : r?.official_url ?? null, verified: r?.last_verified_at ? new Date(r.last_verified_at).toISOString().slice(0, 10) : null,
        verification: r?.verification ?? null, excerpt: s.type === 'passage' ? (s as any).text.slice(0, 400) : undefined };
    }),
    checks: { dropped, unknownNumbers },
  };
}

// ---------------------------------------------------------------- briefings (country and global)
const briefingSchema = z.object({
  title: z.string().max(200),
  sections: z.array(z.object({ heading: z.string().max(120), paragraphs: z.array(z.object({ kind: z.enum(['fact', 'analysis']), text: z.string().max(1500), cites: z.array(z.string().max(6)).max(10) })).max(6) })).max(9),
  gaps: z.array(z.string().max(300)).max(8),
});

export async function generateBriefing(db: Db, ai: Ai, scope: 'country' | 'global', country: string | null, by: string) {
  const asOf = new Date();
  let recs: any[] = [], devs: any[] = [], name = 'Global';
  if (scope === 'country') {
    const c = (await db.query<{ name: string; code: string }>('SELECT code, name FROM countries WHERE code = $1', [country])).rows[0];
    if (!c) throw Object.assign(new Error('unknown country'), { code: 'invalid' });
    name = c.name;
    const ids = (await db.query<{ id: string }>(`SELECT r.id FROM intel_records r WHERE ${PUB} AND (r.country = $1 OR r.country = 'EU' AND EXISTS (SELECT 1 FROM intel_group_members g WHERE g.group_code = 'eu' AND g.country = $1)) ORDER BY r.updated_at DESC LIMIT 40`, [country])).rows.map((r) => r.id);
    recs = await recordsFor(db, ids);
    devs = (await db.query<any>(`SELECT id, headline, category, event_on, summary, record_id FROM intel_developments WHERE state = 'published' AND country = $1 ORDER BY coalesce(event_on, published_on) DESC LIMIT 15`, [country])).rows;
    const inst = (await db.query<any>(`SELECT name, type, mandate FROM intel_institutions WHERE country = $1 AND state = 'published' AND deleted_at IS NULL`, [country])).rows;
    if (inst.length) recs.push(...inst.map((i: any) => ({ id: null, kind: 'institution', title: i.name, summary: i.mandate, subtype: i.type, evidence: [] })));
  } else {
    devs = (await db.query<any>(`SELECT d.id, d.headline, d.category, d.event_on, d.summary, d.record_id, c.name AS country FROM intel_developments d LEFT JOIN countries c ON c.code = d.country
      WHERE d.state = 'published' AND coalesce(d.event_on, d.published_on) >= to_char(now() - interval '30 days', 'YYYY-MM-DD') ORDER BY d.significance DESC, coalesce(d.event_on, d.published_on) DESC LIMIT 30`)).rows;
    recs = await recordsFor(db, [...new Set(devs.map((d) => d.record_id).filter(Boolean))]);
  }
  if (!recs.length && !devs.length) throw Object.assign(new Error('No verified records to brief on yet'), { code: 'empty' });
  const sources = [
    ...recs.map((r, i) => ({ id: `R${i + 1}`, record_id: r.id, title: r.title, country: r.country_name ?? null, type: r.kind === 'institution' ? 'Institution' : typeLabel(r), status: r.kind === 'institution' ? null : statusLabel(r),
      dates: Object.fromEntries(['introduced_on', 'adopted_on', 'published_on', 'in_force_on', 'applicable_on'].filter((k) => r[k]).map((k) => [k, r[k]])), summary: r.summary, facts: r.evidence?.map((e: any) => e.quote) ?? [] })),
    ...devs.map((d, i) => ({ id: `D${i + 1}`, development_id: d.id, record_id: d.record_id, headline: d.headline, country: d.country ?? null, category: d.category, date: d.event_on, summary: d.summary })),
  ];
  const res = await ai.json({ task: `intel.briefing.${scope}`, prompt: loadPrompt('intel-briefing'), schema: briefingSchema, maxTokens: 5000, effort: 'medium',
    input: { scope: scope === 'country' ? name : 'global', as_of: asOf.toISOString().slice(0, 10), sources } });
  const known = new Set(sources.map((s) => s.id));
  const srcNums = new Set(numbersOf(JSON.stringify(sources)));
  let dropped = 0;
  const sections = res.data.sections.map((s) => ({ ...s, paragraphs: s.paragraphs.map((p) => ({ ...p, cites: p.cites.filter((c) => known.has(c)) })).filter((p) => (p.cites.length ? true : (dropped++, false))) })).filter((s) => s.paragraphs.length);
  const unknownNumbers = sections.flatMap((s) => s.paragraphs.flatMap((p) => numbersOf(p.text))).filter((n) => !srcNums.has(n));
  const content = { sections, gaps: res.data.gaps, sources: sources.map((s: any) => ({ id: s.id, record_id: s.record_id ?? null, development_id: s.development_id ?? null, title: s.title ?? s.headline })) };
  const { rows } = await db.query<{ id: string }>(`INSERT INTO intel_briefings (scope, country, title, content, data_cutoff, checks, ai_provider, ai_model, prompt_version, created_by) VALUES ($1,$2,$3,$4::jsonb,$5,$6::jsonb,$7,$8,$9,$10) RETURNING id`,
    [scope, scope === 'country' ? country : null, res.data.title, JSON.stringify(content), asOf, JSON.stringify({ dropped, unknownNumbers }), res.provider, res.model, res.promptVersion, by]);
  return { id: rows[0]!.id, dropped, unknownNumbers };
}

// ---------------------------------------------------------------- research reports (from database records only; no AI)
export interface ReportRequest { title?: string; countries?: string[]; groups?: string[]; sectors?: string[]; from?: string; to?: string; kinds?: string[] }
export async function buildReport(db: Db, req: ReportRequest) {
  const codes = new Set(req.countries ?? []);
  for (const g of req.groups ?? []) for (const c of (await db.query<{ country: string }>('SELECT country FROM intel_group_members WHERE group_code = $1', [g])).rows) codes.add(c.country);
  const list = [...codes].slice(0, 60);
  if (!list.length && !req.sectors?.length) throw Object.assign(new Error('choose countries, a region or a sector'), { code: 'invalid' });
  const params: unknown[] = [];
  const w = [PUB];
  if (list.length) { params.push(list); w.push(`r.country = ANY($${params.length}::text[])`); }
  if (req.sectors?.length) { params.push(req.sectors); w.push(`r.sectors && $${params.length}::text[]`); }
  if (req.kinds?.length) { params.push(req.kinds); w.push(`r.kind = ANY($${params.length}::text[])`); }
  const date = `coalesce(r.adopted_on, r.published_on, r.introduced_on, r.announced_on)`;
  if (req.from) { params.push(req.from); w.push(`(${date} >= $${params.length} OR ${date} IS NULL)`); }
  if (req.to) { params.push(req.to); w.push(`(${date} <= $${params.length} OR ${date} IS NULL)`); }
  const recs = (await db.query<any>(`SELECT ${RECORD_FACTS}, r.summary_detail, r.analysis_origin FROM intel_records r LEFT JOIN countries c ON c.code = r.country WHERE ${w.join(' AND ')} ORDER BY c.name NULLS LAST, r.kind, ${date} DESC NULLS LAST LIMIT 1000`, params)).rows;
  const ev = recs.length ? (await db.query<any>(`SELECT DISTINCT ON (record_id, url) record_id, url, source_title, publisher, grade, published_on, retrieved_at FROM intel_evidence WHERE record_id = ANY($1::uuid[]) ORDER BY record_id, url, grade`, [recs.map((r) => r.id)])).rows : [];
  const refs: { n: number; url: string; title: string | null; publisher: string | null; grade: string | null; published_on: string | null; retrieved_at: string | null }[] = [];
  const refOf = (url: string, e: any) => { let r = refs.find((x) => x.url === url); if (!r) { r = { n: refs.length + 1, url, title: e?.source_title ?? null, publisher: e?.publisher ?? null, grade: e?.grade ?? null, published_on: e?.published_on ?? null, retrieved_at: e?.retrieved_at ? new Date(e.retrieved_at).toISOString().slice(0, 10) : null }; refs.push(r); } return r.n; };
  const countries = (await db.query<{ code: string; name: string; slug: string }>(`SELECT code, name, slug FROM countries WHERE code = ANY($1::text[]) ORDER BY name`, [list])).rows;
  const devParams: unknown[] = [list.length ? list : null, req.from ?? '0000', req.to ?? '9999'];
  const developments = (await db.query<any>(`SELECT d.headline, d.country, d.category, d.event_on, d.summary, d.source_url FROM intel_developments d WHERE d.state = 'published'
    AND ($1::text[] IS NULL OR d.country = ANY($1::text[])) AND coalesce(d.event_on, d.published_on) BETWEEN $2 AND $3 ORDER BY coalesce(d.event_on, d.published_on) DESC LIMIT 200`, devParams)).rows;
  const sections = countries.map((c) => ({
    country: c, records: recs.filter((r) => r.country === c.code).map((r) => ({
      id: r.id, title: r.title, original_title: r.original_title, type: typeLabel(r), kind: r.kind, status: statusLabel(r), ai_relation: r.ai_relation,
      dates: Object.fromEntries(['introduced_on', 'adopted_on', 'published_on', 'in_force_on', 'applicable_on'].filter((k) => r[k]).map((k) => [k, r[k]])),
      summary: r.summary, summary_origin: r.analysis_origin, verified: r.last_verified_at ? new Date(r.last_verified_at).toISOString().slice(0, 10) : null,
      refs: ev.filter((e) => e.record_id === r.id).map((e) => refOf(e.url, e)).concat(r.official_url ? [refOf(r.official_url, null)] : []).filter((v, i, a) => a.indexOf(v) === i),
    })),
  }));
  const empty = sections.filter((s) => !s.records.length).map((s) => s.country.name);
  const comparison = list.length >= 2 && list.length <= 12 ? await compareCountries(db, list) : null;
  return {
    title: req.title?.trim() || defaultTitle(req, countries),
    extracted_at: new Date().toISOString(),
    scope: { countries: countries.map((c) => c.name), groups: (req.groups ?? []).map((g) => GROUPS.find((x) => x.code === g)?.name ?? g), sectors: (req.sectors ?? []).map((s) => SECTORS.find(([c]) => c === s)?.[1] ?? s), from: req.from ?? null, to: req.to ?? null },
    methodology: 'Generated automatically from verified, published records of the aipolicy Intelligence Hub at the extraction time stated. Each record lists its legal or implementation status as recorded, its key dates, and numbered references to the sources behind it. Summaries marked "AI" were drafted by a language model from the source documents and checked by an editor; they are not the legal text. Indicator definitions: aipolicy.ai/intelligence-hub/methodology/.',
    limitations: [
      'Coverage is incomplete and uneven between countries; see each country\'s coverage score.',
      ...(empty.length ? [`No verified records yet for: ${empty.join(', ')}. This is not a finding that these countries have no AI governance.`] : []),
      'Machine translations are labelled; the original-language text is authoritative.',
    ],
    sections, comparison, developments, references: refs, indicators: METHODOLOGY.indicators,
  };
}
function defaultTitle(r: ReportRequest, countries: { name: string }[]) {
  const where = r.groups?.length ? r.groups.map((g) => GROUPS.find((x) => x.code === g)?.name ?? g).join(', ') : countries.length <= 3 ? countries.map((c) => c.name).join(', ') : `${countries.length} countries`;
  const what = r.sectors?.length ? `AI governance in ${r.sectors.map((s) => SECTORS.find(([c]) => c === s)?.[1] ?? s).join(', ').toLowerCase()}` : 'AI governance';
  return `${what[0]!.toUpperCase()}${what.slice(1)}: ${where}${r.from || r.to ? ` (${r.from ?? '…'} – ${r.to ?? 'today'})` : ''}`;
}

/** Word export of a report (PDF: the report page prints to PDF from the browser). */
export async function reportDocx(rep: Awaited<ReturnType<typeof buildReport>>): Promise<Buffer> {
  const { Document, Packer, Paragraph, HeadingLevel, TextRun, ExternalHyperlink } = await import('docx');
  const P = (text: string, o: any = {}) => new Paragraph({ children: [new TextRun({ text, ...o })] });
  const children: any[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(rep.title)] }),
    P(`aipolicy Intelligence Hub · data extracted ${rep.extracted_at.slice(0, 16).replace('T', ' ')} UTC`, { italics: true }),
    new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun('Methodology and limitations')] }), P(rep.methodology), ...rep.limitations.map((l) => new Paragraph({ bullet: { level: 0 }, children: [new TextRun(l)] })),
  ];
  for (const s of rep.sections) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(s.country.name)] }));
    if (!s.records.length) children.push(P('No verified records yet (no information found — not a finding of no regulation).', { italics: true }));
    for (const r of s.records) {
      children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(r.title)] }));
      if (r.original_title && r.original_title !== r.title) children.push(P(r.original_title, { italics: true }));
      children.push(P([r.type, r.status, ...Object.entries(r.dates).map(([k, v]) => `${k.replace('_on', '').replace('_', ' ')} ${v}`)].filter(Boolean).join(' · ')));
      if (r.summary) children.push(P(`${r.summary} [${r.summary_origin === 'ai' ? 'AI summary' : 'Editor summary'}]`));
      if (r.refs.length) children.push(P(`Sources: ${r.refs.map((n) => `[${n}]`).join(' ')}${r.verified ? ` · verified ${r.verified}` : ''}`, { size: 18 }));
    }
  }
  if (rep.developments.length) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun('Developments in the period')] }));
    for (const d of rep.developments) children.push(new Paragraph({ bullet: { level: 0 }, children: [new TextRun(`${d.event_on ?? ''} ${d.country ?? ''} — ${d.headline}`)] }));
  }
  children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun('References')] }));
  for (const r of rep.references) children.push(new Paragraph({ children: [new TextRun(`[${r.n}] ${[r.publisher, r.title].filter(Boolean).join(': ')} `), new ExternalHyperlink({ link: r.url, children: [new TextRun({ text: r.url, style: 'Hyperlink' })] }), new TextRun(` ${[r.grade && `grade ${r.grade}`, r.retrieved_at && `retrieved ${r.retrieved_at}`].filter(Boolean).join(', ')}`)] }));
  return Buffer.from(await Packer.toBuffer(new Document({ creator: 'aipolicy Intelligence Hub', title: rep.title, sections: [{ children }] })));
}

export function recordsCsv(rows: any[]) {
  const cols = ['id', 'country', 'kind', 'subtype', 'title', 'original_title', 'status', 'ai_relation', 'binding', 'announced_on', 'introduced_on', 'adopted_on', 'published_on', 'in_force_on', 'applicable_on', 'official_url', 'sectors', 'themes', 'confidence', 'verification', 'last_verified_at', 'sources'];
  const esc = (v: unknown) => { const s = v == null ? '' : Array.isArray(v) ? v.join('; ') : v instanceof Date ? v.toISOString() : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : /^[=+\-@]/.test(s) ? `'${s}` : s; };
  return '﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\r\n');
}
