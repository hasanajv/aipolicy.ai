// Document processing: one retrieved document → classification, structured extraction, checks, matching, proposals.
//
//   identify    doc_class, language, relevance (model), after a cheap multilingual AI-term pre-filter
//   extract     records (laws, strategies, debates …), institutions, milestones, provisions, relationships, a development
//   check       every factual field needs a verbatim quote found in the document text; a date's quote must contain the
//               date; a field that fails is emptied and listed in `checks.dropped`; the model never supplies URLs —
//               the document's own address is the evidence URL
//   match       known record (model's match_id from the list we gave it, same official URL, similar title in the same
//               country, or close embedding) → an update proposal with only the fields that change (change detection);
//               nothing new → the document is attached as additional evidence
//   confidence  transparent rules (see confidenceOf); legal status from a non-official source always needs review
//   queue       proposals wait in the verification workspace; an admin can enable automatic publication rules
import { z } from 'zod';
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import { loadPrompt } from '../ai/llm.js';
import { quoteIn, numbersOf } from '../ai/grounding.js';
import type { Fetcher } from '../news/ingest.js';
import { fetchDoc, extract, sha256 } from './fetch.js';
import { KINDS, ALL_SUBTYPES, ALL_STATUSES, SECTORS, THEMES, DEVELOPMENT_CATEGORIES, INSTITUTION_TYPES, LEGAL_STATUSES, mentionsAi, guessLanguage, statusesFor, SUBTYPES } from './taxonomy.js';
import { applyProposal, autoRules, passesAutoRules } from './records.js';
import { enqueue, log, type Job } from './queue.js';
import { DATE_SHAPE } from '../modules/quality/validate.js';
import { jobStamp } from '../modules/jobs/context.js';

const MAX_INPUT = 60_000;
const nstr = (n: number) => z.string().max(n).nullable();
const date = z.string().regex(DATE_SHAPE).nullable();   // the shared date shape (modules/quality, M1.14)
const YN = z.enum(['yes', 'no', 'unknown']);
const REL_TYPES = ['amends', 'implements', 'replaces', 'supersedes', 'refers_to', 'implements_agreement', 'updates', 'consultation_for', 'enforces', 'interprets', 'related'] as const;
const FACT_FIELDS = ['status', 'binding', 'announced_on', 'introduced_on', 'adopted_on', 'published_on', 'in_force_on', 'applicable_on', 'enforcement_on', 'ends_on', 'institution',
  'scope', 'regulated_entities', 'technologies', 'risk_classification', 'main_obligations', 'transparency', 'human_oversight', 'data_governance', 'accountability', 'rights_implications', 'penalties',
  'objectives', 'budget', 'responsibilities', 'speaker', 'position_type', 'main_positions', 'original_title'] as const;
const DATE_FIELDS = ['announced_on', 'introduced_on', 'adopted_on', 'published_on', 'in_force_on', 'applicable_on', 'enforcement_on', 'ends_on'] as const;
const FLAG_FIELDS = { risk_based: 'risk_classification', transparency: 'transparency', human_oversight: 'human_oversight', data_governance: 'data_governance', accountability: 'accountability', rights: 'rights_implications', penalties: 'penalties', public_sector: 'scope', sandbox: 'main_obligations' } as const;

const evidence = z.array(z.object({ field: z.string().max(40), quote: z.string().max(600) })).max(40);
const recordSchema = z.object({
  match_id: z.string().nullable(),
  kind: z.enum(KINDS), subtype: z.string().max(40), title_en: z.string().max(400), original_title: nstr(400),
  status: nstr(30), ai_relation: z.enum(['ai_specific', 'ai_provisions', 'indirect']), binding: z.boolean().nullable(),
  announced_on: date, introduced_on: date, adopted_on: date, published_on: date, in_force_on: date, applicable_on: date, enforcement_on: date, ends_on: date,
  institution: z.object({ name: z.string().max(200), original_name: nstr(200), type: z.string().max(40) }).nullable(),
  scope: nstr(1500), regulated_entities: z.array(z.string().max(120)).max(12), technologies: z.array(z.string().max(120)).max(12), risk_classification: nstr(800),
  main_obligations: nstr(2000), transparency: nstr(1000), human_oversight: nstr(1000), data_governance: nstr(1000), accountability: nstr(1000), rights_implications: nstr(1000), penalties: nstr(1000),
  flags: z.object({ risk_based: YN, transparency: YN, human_oversight: YN, data_governance: YN, accountability: YN, rights: YN, penalties: YN, public_sector: YN, sandbox: YN }),
  objectives: nstr(2000), budget: nstr(300), responsibilities: nstr(1000), speaker: nstr(200),
  position_type: z.enum(['official_government', 'regulator', 'parliamentary', 'political', 'stakeholder', 'media', 'academic']).nullable(), main_positions: nstr(1500),
  summary: z.string().max(900), summary_detail: nstr(2500), key_provisions: nstr(2000), implications: nstr(1200),
  sectors: z.array(z.string().max(40)).max(8), themes: z.array(z.string().max(40)).max(10),
  provisions: z.array(z.object({ ref: z.string().max(60), heading: nstr(200), quote: z.string().max(1200), obligation_type: nstr(40) })).max(8),
  milestones: z.array(z.object({ kind: z.string().max(40), title: z.string().max(200), due_on: z.string().max(10), quote: z.string().max(600) })).max(8),
  relationships: z.array(z.object({ type: z.enum(REL_TYPES), target_title: z.string().max(300), target_id: z.string().nullable() })).max(6),
  development: z.object({ category: z.string().max(40), headline: z.string().max(200), event_on: date, significance: z.number().int().min(1).max(3), summary: z.string().max(500) }).nullable(),
  evidence,
});
const extractionSchema = z.object({
  relevant: z.boolean(), relevance: z.number().min(0).max(1),
  ai_relation: z.enum(['ai_specific', 'ai_provisions', 'indirect', 'none']),
  relevance_tags: z.array(z.enum(['ai', 'automated_decisions', 'algorithmic_governance', 'machine_learning', 'generative_ai', 'ai_safety', 'ai_ethics', 'data_governance', 'digital_regulation'])).max(9),
  doc_class: z.enum(['legislation', 'draft_legislation', 'strategy', 'policy', 'guidance', 'debate', 'consultation', 'announcement', 'report', 'court_decision', 'enforcement', 'research', 'news', 'other']),
  language: z.string().max(5), title_original: z.string().max(400), title_en: z.string().max(400),
  country: z.string().max(3).nullable(),
  records: z.array(recordSchema).max(3),
  institutions: z.array(z.object({ name: z.string().max(200), original_name: nstr(200), type: z.string().max(40), mandate: nstr(1200), established_on: date, supervisory_powers: YN, enforcement_powers: YN, evidence })).max(5),
});
type Extraction = z.infer<typeof extractionSchema>;
type ExtractedRecord = Extraction['records'][number];

// ---------------------------------------------------------------- checks (pure; unit-tested)
interface Checked {
  fields: Record<string, unknown>; extras: { milestones: any[]; provisions: any[]; relationships: any[]; development: any | null; institution: any | null };
  evidence: { field: string; quote: string; quote_found: boolean }[]; dropped: { field: string; why: string }[]; unknownNumbers: string[];
}
const MONTHS: string[][] = [
  ['jan', 'janv', 'jän', 'ene', 'gen', 'sty', 'янв', 'січ'], ['feb', 'fév', 'févr', 'febr', 'fev', 'lut', 'фев', 'лют'], ['mar', 'mär', 'mars', 'marz', 'mrt', 'мар', 'бер'], ['apr', 'avr', 'abr', 'kwi', 'апр', 'кві'],
  ['may', 'mai', 'mayo', 'mag', 'mei', 'maj', 'мая', 'май', 'тра'], ['jun', 'juin', 'giu', 'cze', 'июн', 'чер'], ['jul', 'juil', 'lug', 'lip', 'июл', 'лип'], ['aug', 'août', 'ago', 'sie', 'авг', 'сер'],
  ['sep', 'sept', 'set', 'wrz', 'сен', 'вер'], ['oct', 'okt', 'ott', 'out', 'paź', 'окт', 'жов'], ['nov', 'lis', 'ноя', 'лис'], ['dec', 'déc', 'dez', 'dic', 'dic', 'gru', 'дек', 'гру']];
/** Does a quote state this date (YYYY, YYYY-MM or YYYY-MM-DD) in any common written form? */
export function quoteHasDate(q: string, d: string): boolean {
  const low = q.toLowerCase(), [y, m, day] = d.split('-');
  if (!low.includes(y!)) return false;
  if (!m) return true;
  const mi = Number(m) - 1, dd = day ? String(Number(day)) : null;
  const numeric = new RegExp(`(^|\\D)(${y}[-./]0?${Number(m)}([-./]0?${dd ?? '\\d{1,2}'})?|${dd ? `0?${dd}[-./ ]0?${Number(m)}[-./ ]${y}` : `0?${Number(m)}[-./]${y}`})(\\D|$)`);
  if (numeric.test(low)) return true;
  if (/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(q) && new RegExp(`${y}\\s*[年년]\\s*0?${Number(m)}\\s*[月월]${dd ? `\\s*0?${dd}\\s*[日일]` : ''}`).test(q)) return true;
  if (!MONTHS[mi]!.some((n) => low.includes(n))) return false;
  return !dd || new RegExp(`(^|\\D)0?${dd}(\\D|$)`).test(low);
}
const sameNum = (q: string, d: string) => quoteHasDate(q, d);

export function checkRecord(r: ExtractedRecord, text: string): Checked {
  const ev = new Map<string, string[]>();
  for (const e of r.evidence) if (quoteIn(e.quote, text)) (ev.get(e.field) ?? ev.set(e.field, []).get(e.field)!).push(e.quote);
  const evidenceOut = r.evidence.map((e) => ({ field: e.field, quote: e.quote, quote_found: quoteIn(e.quote, text) }));
  const dropped: Checked['dropped'] = [];
  const has = (f: string) => (ev.get(f)?.length ?? 0) > 0;
  const fields: Record<string, unknown> = {
    kind: r.kind, subtype: ALL_SUBTYPES.includes(r.subtype) ? r.subtype : Object.keys(SUBTYPES[r.kind])[0], title: r.title_en, ai_relation: r.ai_relation,
    summary: r.summary, summary_detail: r.summary_detail, key_provisions: r.key_provisions, implications: r.implications,
    sectors: r.sectors.filter((s) => SECTORS.some(([c]) => c === s)), themes: r.themes.filter((t) => THEMES.some(([c]) => c === t)),
    regulated_entities: [], technologies: [],
  };
  if (!(r.subtype in SUBTYPES[r.kind])) dropped.push({ field: 'subtype', why: `"${r.subtype}" is not a ${r.kind} subtype` });
  for (const f of FACT_FIELDS) {
    const v = f === 'institution' ? r.institution : (r as any)[f];
    if (v == null || (Array.isArray(v) && !v.length)) continue;
    if (f === 'status' && !(statusesFor(r.kind) as Record<string, string>)[v as string]) { dropped.push({ field: f, why: `"${v}" is not a status for ${r.kind}` }); continue; }
    if ((DATE_FIELDS as readonly string[]).includes(f)) {
      // A date is supported by any verified quote that states it (the model often files the quote under "status").
      const pool = [...[...ev.values()].flat(), ...r.milestones.map((m) => m.quote).filter((q) => quoteIn(q, text))];
      if (!pool.some((q) => sameNum(q, v as string))) { dropped.push({ field: f, why: 'no verbatim quote in the document states this date' }); continue; }
      fields[f] = v; continue;
    }
    if (!has(f)) { dropped.push({ field: f, why: 'no verbatim quote found in the document' }); continue; }
    if (f === 'institution') continue;
    fields[f] = v;
  }
  if (r.original_title && !fields.original_title && quoteIn(r.original_title, text)) fields.original_title = r.original_title;   // the title itself is its own evidence
  for (const [flag, field] of Object.entries(FLAG_FIELDS)) {
    const v = r.flags[flag as keyof typeof r.flags];
    if (v === 'unknown') continue;
    if (has(`f_${flag}`) || has(flag) || has(field)) fields[`f_${flag}`] = v; else dropped.push({ field: `f_${flag}`, why: 'flag without a supporting quote' });
  }
  const MK: Record<string, string> = { application: 'applicability', applicable: 'applicability', entry_into_force: 'entry_into_force', in_force: 'entry_into_force', deadline: 'compliance_deadline', consultation: 'consultation_close' };
  const milestones = r.milestones.map((m) => ({ ...m, kind: MK[m.kind] ?? m.kind })).filter((m) => {
    const ok = quoteIn(m.quote, text) && DATE_SHAPE.test(m.due_on) && sameNum(m.quote, m.due_on);
    if (!ok) dropped.push({ field: `milestone: ${m.title}`, why: 'quote missing or does not contain the date' });
    return ok;
  });
  const provisions = r.provisions.filter((p) => { const ok = quoteIn(p.quote, text); if (!ok) dropped.push({ field: `provision ${p.ref}`, why: 'text not found in the document' }); return ok; });
  let development = r.development;
  if (development) {
    if (!(development.category in DEVELOPMENT_CATEGORIES)) development = { ...development, category: 'government_announcement' };
    if (development.event_on && !r.evidence.concat(r.milestones.map((m) => ({ field: 'm', quote: m.quote }))).some((e) => quoteIn(e.quote, text) && sameNum(e.quote, development!.event_on!))) { dropped.push({ field: 'development.event_on', why: 'no quote with the date' }); development = { ...development, event_on: null }; }
  }
  const institution = r.institution && has('institution') ? { ...r.institution, type: r.institution.type in INSTITUTION_TYPES ? r.institution.type : 'other' } : null;
  const analysis = [r.summary, r.summary_detail, r.key_provisions, r.implications].filter(Boolean).join(' ');
  const docNums = new Set(numbersOf(text));
  const unknownNumbers = numbersOf(analysis).filter((n) => !docNums.has(n));
  return { fields, extras: { milestones, provisions, relationships: r.relationships, development, institution }, evidence: evidenceOut, dropped, unknownNumbers };
}

/** Transparent confidence: the grade of the source and how much of the extraction survived the checks. */
export function confidenceOf(grade: string, c: Checked): 'high' | 'medium' | 'low' {
  const facts = Object.keys(c.fields).filter((f) => (FACT_FIELDS as readonly string[]).includes(f) || f.startsWith('f_')).length;
  const droppedFacts = c.dropped.length;
  if ((grade === 'A' || grade === 'B') && droppedFacts === 0 && !c.unknownNumbers.length && facts >= 1) return 'high';
  if (grade === 'E' || facts === 0 || droppedFacts > facts) return 'low';
  return 'medium';
}

/** Why a person must look at it (high-impact legal claims, status changes, uncertainty). Empty = eligible for automatic rules. */
export function reviewReasons(kind: string, action: 'create' | 'update', changed: string[], grade: string, c: Checked, confidence: string): string[] {
  const out: string[] = [];
  if (kind === 'legal' && action === 'create') out.push('New legal instrument');
  if (changed.includes('status')) out.push('Change of status');
  if (changed.some((f) => ['in_force_on', 'applicable_on', 'adopted_on', 'binding'].includes(f))) out.push('Change to legal dates or bindingness');
  if (c.fields.status && grade !== 'A' && grade !== 'B') out.push('Status from a non-official source');
  if (confidence !== 'high') out.push(`Confidence ${confidence}`);
  if (c.dropped.length) out.push(`${c.dropped.length} unsupported value(s) removed`);
  if (c.unknownNumbers.length) out.push(`Numbers in the summary not found in the document: ${c.unknownNumbers.slice(0, 4).join(', ')}`);
  return out;
}

// ---------------------------------------------------------------- matching (duplicates across sources and languages)
const norm = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const STOP = new Set(['the', 'of', 'on', 'and', 'for', 'a', 'an', 'to', 'in', 'law', 'act', 'regulation', 'de', 'la', 'le', 'des', 'du', 'der', 'die', 'das', 'und', 'zur', 'il', 'di', 'per']);
export function titleSimilarity(a: string, b: string): number {
  const ta = new Set(norm(a).split(' ').filter((w) => w.length > 1 && !STOP.has(w))), tb = new Set(norm(b).split(' ').filter((w) => w.length > 1 && !STOP.has(w)));
  if (!ta.size || !tb.size) return 0;
  let inter = 0; for (const w of ta) if (tb.has(w)) inter++;
  return inter / (ta.size + tb.size - inter);
}
// Identifiers like "2024/1689", "S.B. 1047", "No. 12-2023" are strong signals that two titles name the same instrument.
const ids = (s: string) => new Set([...s.matchAll(/\b(\d{4}\/\d{1,5}|\d{1,5}\/\d{4}|[A-Z]{1,3}\.?\s?[A-Z]?\.?\s?\d{2,5})\b/g)].map((m) => m[1]!.replace(/[\s.]/g, '')));

async function matchRecord(db: Db, country: string | null, r: { kind: string; title: string; original_title?: string | null; match_id?: string | null }, docUrl: string, knownIds: Set<string>) {
  if (r.match_id && knownIds.has(r.match_id)) return { id: r.match_id, how: 'model' };
  const byUrl = (await db.query<{ id: string }>(`SELECT id FROM intel_records WHERE official_url = $1 AND deleted_at IS NULL AND merged_into IS NULL AND state <> 'rejected' LIMIT 1`, [docUrl])).rows[0];
  if (byUrl) return { id: byUrl.id, how: 'official_url' };
  const { rows } = await db.query<{ id: string; title: string; original_title: string | null }>(`SELECT id, title, original_title FROM intel_records
    WHERE coalesce(country,'INT') = coalesce($1,'INT') AND kind = $2 AND deleted_at IS NULL AND merged_into IS NULL AND state <> 'rejected'`, [country, r.kind]);
  let best: { id: string; s: number } | null = null;
  const idsR = new Set([...ids(r.title), ...ids(r.original_title ?? '')]);
  for (const x of rows) {
    const idsX = new Set([...ids(x.title), ...ids(x.original_title ?? '')]);
    if ([...idsR].some((i) => idsX.has(i))) return { id: x.id, how: 'identifier' };
    const s = Math.max(titleSimilarity(r.title, x.title), r.original_title && x.original_title ? titleSimilarity(r.original_title, x.original_title) : 0);
    if (s >= 0.72 && (!best || s > best.s)) best = { id: x.id, s };
  }
  return best ? { id: best.id, how: `title ${Math.round(best.s * 100)}%` } : null;
}

const RECORD_COLS = ['kind', 'subtype', 'title', 'original_title', 'status', 'ai_relation', 'binding', ...DATE_FIELDS, 'scope', 'regulated_entities', 'technologies', 'risk_classification', 'main_obligations',
  'transparency', 'human_oversight', 'data_governance', 'accountability', 'rights_implications', 'penalties', 'f_risk_based', 'f_transparency', 'f_human_oversight', 'f_data_governance', 'f_accountability',
  'f_rights', 'f_penalties', 'f_public_sector', 'f_sandbox', 'objectives', 'budget', 'responsibilities', 'speaker', 'position_type', 'main_positions', 'summary', 'summary_detail', 'key_provisions', 'implications', 'sectors', 'themes'] as const;
const ANALYSIS_FIELDS = new Set(['summary', 'summary_detail', 'key_provisions', 'implications']);
/** For an update: only factual fields whose new value differs (analysis fields are not overwritten on an existing record). */
export function diffFields(current: Record<string, any>, proposed: Record<string, unknown>) {
  const changed: Record<string, unknown> = {}, previous: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(proposed)) {
    if (!(RECORD_COLS as readonly string[]).includes(k) || ANALYSIS_FIELDS.has(k) || k === 'kind' || k === 'title') continue;
    if (v == null || (Array.isArray(v) && !v.length)) continue;
    if (k.startsWith('f_') && v === 'unknown') continue;
    if (k === 'sectors' || k === 'themes') { const add = (v as string[]).filter((x) => !(current[k] ?? []).includes(x)); if (add.length) { changed[k] = [...new Set([...(current[k] ?? []), ...add])]; previous[k] = current[k]; } continue; }
    if (k === 'status' && current.kind === 'legal' && current.status && LEGAL_STATUSES[current.status]?.group !== 'ended' && LEGAL_STATUSES[v as string] && LEGAL_STATUSES[v as string]!.order < LEGAL_STATUSES[current.status]!.order) {
      continue;   // an older document reporting an earlier stage is not a change
    }
    if (JSON.stringify(current[k] ?? null) !== JSON.stringify(v)) { changed[k] = v; previous[k] = current[k] ?? null; }
  }
  return { changed, previous };
}

// ---------------------------------------------------------------- the job
export async function processDocument(db: Db, ai: Ai | null, job: Job, fetcher: Fetcher = fetch) {
  const doc = (await db.query<any>(`SELECT d.*, s.name AS publisher, s.country AS source_country FROM intel_documents d LEFT JOIN news_sources s ON s.id = d.source_id WHERE d.id = $1`, [job.document_id])).rows[0];
  if (!doc) throw new Error('document not found');
  if (['duplicate', 'rejected', 'archived'].includes(doc.state)) return { skipped: doc.state };
  // A document brought in from the newsroom has no text yet, and a re-check asks for a fresh copy: read it now.
  if (!doc.text || doc.state === 'discovered') {
    const f = await fetchDoc(doc.url, fetcher);
    if (!f.body) { await db.query(`UPDATE intel_documents SET state = 'failed', error = $2, http_status = $3, attempts = attempts + 1 WHERE id = $1`, [doc.id, f.blocked ? `blocked: ${f.blocked}` : `HTTP ${f.status}`, f.status]); return { failed: f.blocked ?? f.status }; }
    const ex = await extract(f);
    const hash = sha256(ex.text.replace(/\s+/g, ' ').trim());
    if (doc.content_hash && doc.content_hash === hash) {
      await db.query(`UPDATE intel_documents SET state = CASE WHEN record_id IS NOT NULL THEN 'published' ELSE 'classified' END, fetched_at = now() WHERE id = $1`, [doc.id]);
      if (doc.record_id) await db.query(`UPDATE intel_records SET last_verified_at = now() WHERE id = $1 AND state = 'published'`, [doc.record_id]);
      return { unchanged: true };
    }
    if (doc.content_hash && doc.text) await db.query('INSERT INTO intel_document_versions (document_id, content_hash, text) VALUES ($1,$2,$3)', [doc.id, doc.content_hash, doc.text]);
    doc.text = ex.text; doc.language = ex.lang ?? doc.language; doc.content_hash = hash;
    await db.query(`UPDATE intel_documents SET text = $2, content_hash = $3, mime = $4, bytes = $5, pages = $6, needs_ocr = $7, http_status = $8, fetched_at = now(), changed_at = CASE WHEN content_hash IS NOT NULL THEN now() ELSE changed_at END, title = coalesce(nullif($9,''), title), language = coalesce(language, $10) WHERE id = $1`,
      [doc.id, ex.text, hash, f.mime, f.bytes, ex.pages ?? null, ex.needsOcr, f.status, ex.title.slice(0, 500), ex.lang ?? null]);
  }
  const text: string = doc.text ?? '';
  const lang = doc.language || guessLanguage(text);
  if (text.length < 200) { await db.query(`UPDATE intel_documents SET state = $2, error = $3, processed_at = now() WHERE id = $1`, [doc.id, doc.needs_ocr ? 'failed' : 'irrelevant', doc.needs_ocr ? 'Scanned document: needs OCR (not configured)' : 'Too little text']); return { skipped: 'no_text' }; }
  if (!mentionsAi(`${doc.title ?? ''} ${text.slice(0, 30_000)}`)) { await db.query(`UPDATE intel_documents SET state = 'irrelevant', relevance = 0, language = $2, processed_at = now() WHERE id = $1`, [doc.id, lang]); return { irrelevant: true }; }
  if (!ai) throw new Error('No AI provider is configured (set OPENAI_API_KEY or ANTHROPIC_API_KEY)');
  // Processing limit (settings "intel.limits"): stop for the day rather than overspend; the job waits until tomorrow.
  const lim = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'intel.limits'`)).rows[0]?.value ?? {};
  const maxPerDay = Number(lim.extractionsPerDay ?? 300);
  const today = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ai_runs WHERE task = 'intel.extract' AND at >= date_trunc('day', now())`)).rows[0]!.n;
  if (today >= maxPerDay) {
    await db.query(`UPDATE intel_jobs SET status = 'queued', attempts = greatest(attempts - 1, 0), run_after = date_trunc('day', now()) + interval '1 day', locked_until = NULL WHERE id = $1`, [job.id]);
    await log(db, job.id, 'warn', `Daily processing limit reached (${maxPerDay} documents); postponed to tomorrow`);
    throw Object.assign(new Error('postponed: daily processing limit'), { postponed: true });
  }
  await db.query(`UPDATE intel_documents SET state = 'processing', attempts = attempts + 1 WHERE id = $1`, [doc.id]);

  const country = doc.country ?? (doc.source_country && /^([A-Z]{2}|EU|INT)$/.test(doc.source_country) ? doc.source_country : null);
  const known = country ? (await db.query<any>(`SELECT id, kind, title, original_title, status, adopted_on, in_force_on FROM intel_records WHERE country = $1 AND deleted_at IS NULL AND merged_into IS NULL AND state <> 'rejected' ORDER BY updated_at DESC LIMIT 60`, [country])).rows : [];
  const knownInst = country ? (await db.query<{ name: string }>(`SELECT name FROM intel_institutions WHERE country = $1 AND deleted_at IS NULL LIMIT 60`, [country])).rows.map((r) => r.name) : [];
  const codes = (await db.query<{ code: string }>('SELECT code FROM countries')).rows.map((r) => r.code);
  const prompt = loadPrompt('intel-extractor');
  const res = await ai.json({
    task: 'intel.extract', prompt, schema: extractionSchema, maxTokens: 12_000, effort: 'medium',
    input: {
      document: { title: doc.title, publisher: doc.publisher, grade: doc.grade, published_on: doc.published_on, language_hint: lang, text: text.slice(0, MAX_INPUT) },
      country_hint: country, countries: codes, known_records: known, known_institutions: knownInst,
      taxonomy: { kinds: KINDS, subtypes: SUBTYPES, statuses: { legal: Object.keys(LEGAL_STATUSES), other: ALL_STATUSES }, sectors: SECTORS.map(([c]) => c), themes: THEMES.map(([c]) => c),
        development_categories: Object.keys(DEVELOPMENT_CATEGORIES), institution_types: Object.keys(INSTITUTION_TYPES), relationship_types: REL_TYPES },
    },
  });
  const x = res.data;
  const recCountry = x.country && codes.includes(x.country) ? x.country : country;
  const checkedText = text.slice(0, MAX_INPUT);
  const base = { title_en: x.title_en.slice(0, 500), language: (x.language || lang || '').slice(0, 5) || null, doc_class: x.doc_class, relevance: x.relevance, relevance_tags: x.relevance_tags, ai_model: res.model, prompt_version: res.promptVersion };
  if (!x.relevant || x.ai_relation === 'none' || !x.records.length && !x.institutions.length) {
    await db.query(`UPDATE intel_documents SET state = 'irrelevant', title_en = $2, language = $3, doc_class = $4, relevance = $5, relevance_tags = $6, ai_model = $7, prompt_version = $8, extraction = $9::jsonb, processed_at = now(), country = coalesce(country, $10) WHERE id = $1`,
      [doc.id, base.title_en, base.language, base.doc_class, base.relevance, base.relevance_tags, base.ai_model, base.prompt_version, JSON.stringify(x), recCountry]);
    return { irrelevant: true };
  }
  const knownIds = new Set(known.map((k: any) => k.id));
  const rules = await autoRules(db);
  const out = { proposals: 0, updates: 0, attached: 0, institutions: 0, auto: 0, dropped: 0 };
  const allChecks: any[] = [];
  let mainRecord: string | null = null;
  for (const r of x.records) {
    const c = checkRecord(r, checkedText);
    out.dropped += c.dropped.length;
    const confidence = confidenceOf(doc.grade ?? 'E', c);
    const evidence = c.evidence.filter((e) => e.quote_found).map((e) => ({ ...e, url: doc.url, document_id: doc.id, source_title: doc.title, publisher: doc.publisher, grade: doc.grade, published_on: doc.published_on, doc_hash: doc.content_hash }));
    const m = await matchRecord(db, recCountry, { kind: r.kind, title: r.title_en, original_title: r.original_title, match_id: r.match_id }, doc.canonical_url, knownIds);
    allChecks.push({ title: r.title_en, match: m?.how ?? null, dropped: c.dropped, unknownNumbers: c.unknownNumbers, confidence });
    if (m) {
      const cur = (await db.query<any>('SELECT * FROM intel_records WHERE id = $1', [m.id])).rows[0];
      mainRecord ??= m.id;
      const { changed, previous } = diffFields(cur, c.fields);
      const hasExtras = c.extras.milestones.length || c.extras.provisions.length || c.extras.relationships.length || c.extras.development;
      if (!Object.keys(changed).length && !hasExtras) {
        // Same instrument, nothing new: this document becomes another source for it (unverified evidence).
        for (const e of evidence.slice(0, 6)) await db.query(`INSERT INTO intel_evidence (record_id, document_id, field, quote, url, source_title, publisher, grade, published_on, retrieved_at, doc_hash, quote_found)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,now(),$10,true)`, [m.id, doc.id, e.field, e.quote, e.url, e.source_title, e.publisher, e.grade, e.published_on, e.doc_hash]);
        if (!evidence.length) await db.query(`INSERT INTO intel_evidence (record_id, document_id, field, url, source_title, publisher, grade, published_on, retrieved_at, doc_hash) VALUES ($1,$2,'record',$3,$4,$5,$6,$7,now(),$8)`,
          [m.id, doc.id, doc.url, doc.title, doc.publisher, doc.grade, doc.published_on, doc.content_hash]);
        out.attached++;
        continue;
      }
      const reasons = reviewReasons(cur.kind, 'update', Object.keys(changed), doc.grade, c, confidence);
      const id = await insertProposal(db, { target_type: 'record', action: 'update', target_id: m.id, country: recCountry, kind: cur.kind, title: cur.title, fields: changed, previous, extras: c.extras, evidence, checks: { ...c, match: m.how }, confidence, reasons, doc, res });
      out.updates++;
      if (rules.enabled && passesAutoRules(rules, { confidence, grade: doc.grade, reasons })) { await applyProposal(db, id, { actor: 'automatic rule', automatic: true, publish: true }); out.auto++; }
    } else {
      if (!c.fields.official_url && (doc.grade === 'A' || doc.grade === 'B')) c.fields.official_url = doc.canonical_url;   // the address is the evidence, never the model's
      c.fields.original_language = base.language;
      c.fields.title_machine_translated = !!(r.original_title && base.language && base.language !== 'en' && r.original_title !== r.title_en);
      const reasons = reviewReasons(r.kind, 'create', [], doc.grade, c, confidence);
      // The same instrument may already wait for review (found on another page or in another language): add this
      // document's evidence and any values it was missing to that proposal instead of opening a second one.
      const twin = await pendingTwin(db, recCountry, r.kind, r.title_en, r.original_title);
      if (twin) { await mergeIntoProposal(db, twin, c, evidence, doc.id); out.attached++; continue; }
      const id = await insertProposal(db, { target_type: 'record', action: 'create', target_id: null, country: recCountry, kind: r.kind, title: r.title_en, fields: c.fields, previous: null, extras: c.extras, evidence, checks: c, confidence, reasons, doc, res });
      out.proposals++;
      if (rules.enabled && passesAutoRules(rules, { confidence, grade: doc.grade, reasons })) { const rid = await applyProposal(db, id, { actor: 'automatic rule', automatic: true, publish: true }); mainRecord ??= rid; out.auto++; }
    }
  }
  for (const inst of x.institutions) {
    const ev = inst.evidence.map((e) => ({ ...e, quote_found: quoteIn(e.quote, checkedText) })).filter((e) => e.quote_found);
    if (!ev.length || !quoteIn(inst.original_name ?? inst.name, checkedText) && !ev.some((e) => e.field === 'name')) continue;
    const names = [...(await db.query<{ n: string }>(`SELECT name AS n FROM intel_institutions WHERE coalesce(country,'INT') = coalesce($1,'INT') AND deleted_at IS NULL
        UNION ALL SELECT coalesce(original_name,'') FROM intel_institutions WHERE coalesce(country,'INT') = coalesce($1,'INT') AND deleted_at IS NULL
        UNION ALL SELECT title FROM intel_proposals WHERE target_type = 'institution' AND status IN ('pending','needs_research') AND coalesce(country,'INT') = coalesce($1,'INT')`, [recCountry])).rows.map((r) => r.n)];
    if (names.some((n) => sameInstitution(n, inst.name) || (inst.original_name && sameInstitution(n, inst.original_name)))) continue;
    const fields: Record<string, unknown> = { name: inst.name, original_name: inst.original_name, type: inst.type in INSTITUTION_TYPES ? inst.type : 'other' };
    const has = (f: string) => ev.some((e) => e.field === f);
    if (inst.mandate && has('mandate')) fields.mandate = inst.mandate;
    if (inst.established_on && has('established_on') && ev.some((e) => e.field === 'established_on' && e.quote.includes(inst.established_on!.slice(0, 4)))) fields.established_on = inst.established_on;
    if (inst.supervisory_powers !== 'unknown' && has('supervisory_powers')) fields.supervisory_powers = inst.supervisory_powers;
    if (inst.enforcement_powers !== 'unknown' && has('enforcement_powers')) fields.enforcement_powers = inst.enforcement_powers;
    await insertProposal(db, { target_type: 'institution', action: 'create', target_id: null, country: recCountry, kind: 'institution', title: inst.name, fields, previous: null, extras: {},
      evidence: ev.map((e) => ({ ...e, url: doc.url, document_id: doc.id, source_title: doc.title, publisher: doc.publisher, grade: doc.grade })), checks: {}, confidence: doc.grade === 'A' ? 'high' : 'medium', reasons: ['New institution'], doc, res });
    out.institutions++;
  }
  const state = out.proposals + out.updates + out.institutions > out.auto ? 'awaiting_verification' : out.auto ? 'published' : 'classified';
  await db.query(`UPDATE intel_documents SET state = $2, title_en = $3, language = $4, doc_class = $5, relevance = $6, relevance_tags = $7, ai_model = $8, prompt_version = $9,
      extraction = $10::jsonb, checks = $11::jsonb, confidence = $12, country = coalesce(country, $13), record_id = coalesce($14, record_id), processed_at = now(), error = NULL WHERE id = $1`,
    [doc.id, state, base.title_en, base.language, base.doc_class, base.relevance, base.relevance_tags, base.ai_model, base.prompt_version, JSON.stringify(x), JSON.stringify(allChecks),
      allChecks[0]?.confidence ?? null, recCountry, mainRecord]);
  await enqueue(db, { type: 'embed', document_id: doc.id, priority: 8 });
  await log(db, job.id, 'info', `${doc.title ?? doc.url}: ${x.records.length} record(s), ${out.proposals} new, ${out.updates} update(s), ${out.attached} attached as evidence, ${out.institutions} institution(s), ${out.dropped} unsupported value(s) removed${out.auto ? `, ${out.auto} published by rule` : ''}`);
  return out;
}

async function insertProposal(db: Db, p: { target_type: string; action: string; target_id: string | null; country: string | null; kind: string; title: string; fields: any; previous: any; extras: any; evidence: any[]; checks: any; confidence: string; reasons: string[]; doc: any; res: { provider: string; model: string; promptVersion: string } }) {
  const impact = p.reasons.some((r) => /legal instrument|status|legal dates/i.test(r)) ? 'high' : 'normal';
  // An older pending proposal for the same record is superseded only when the new one covers every field it changes
  // (the newest evidence wins review); otherwise both stay, so no proposed change disappears unseen.
  if (p.target_id) await db.query(`UPDATE intel_proposals SET status = 'superseded', decided_at = now(), decision_note = 'A newer proposal for this record arrived'
    WHERE target_id = $1 AND status = 'pending' AND NOT EXISTS (SELECT 1 FROM jsonb_object_keys(fields) k WHERE NOT (k = ANY($2::text[])))`, [p.target_id, Object.keys(p.fields)]);
  const { rows } = await db.query<{ id: string }>(`INSERT INTO intel_proposals (target_type, action, target_id, country, kind, title, fields, previous, extras, evidence, checks, confidence, impact, review_reasons, document_id, ai_provider, ai_model, prompt_version, origin, run_id, collector_job_id)
    VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::jsonb,$10::jsonb,$11::jsonb,$12,$13,$14,$15,$16,$17,$18,'collector:document',$19,$20) RETURNING id`,
    [p.target_type, p.action, p.target_id, p.country, p.kind, p.title.slice(0, 500), JSON.stringify(p.fields), p.previous ? JSON.stringify(p.previous) : null, JSON.stringify(p.extras), JSON.stringify(p.evidence), JSON.stringify(p.checks),
      p.confidence, impact, p.reasons, p.doc.id, p.res.provider, p.res.model, p.res.promptVersion, jobStamp().runId, jobStamp().jobId]);
  return rows[0]!.id;
}

/** "AI Office" = "European AI Office" = "the AI Office": one name contained in the other, or nearly the same words. */
export function sameInstitution(a: string, b: string) {
  const x = norm(a).replace(/^the /, ''), y = norm(b).replace(/^the /, '');
  if (!x || !y) return false;
  if (x === y || (x.length > 5 && y.includes(x)) || (y.length > 5 && x.includes(y))) return true;
  return titleSimilarity(a, b) >= 0.8;
}

async function pendingTwin(db: Db, country: string | null, kind: string, title: string, original: string | null) {
  const rows = (await db.query<{ id: string; title: string; fields: any }>(`SELECT id, title, fields FROM intel_proposals WHERE target_type = 'record' AND action = 'create' AND status IN ('pending','needs_research')
    AND coalesce(country,'INT') = coalesce($1,'INT') AND kind = $2`, [country, kind])).rows;
  const idsR = new Set([...ids(title), ...ids(original ?? '')]);
  for (const r of rows) {
    const idsX = new Set([...ids(r.title), ...ids(r.fields?.original_title ?? '')]);
    if ([...idsR].some((i) => idsX.has(i))) return r.id;
    if (titleSimilarity(title, r.title) >= 0.72 || (original && r.fields?.original_title && titleSimilarity(original, r.fields.original_title) >= 0.72)) return r.id;
  }
  return null;
}

async function mergeIntoProposal(db: Db, id: string, c: Checked, evidence: any[], documentId: string) {
  const p = (await db.query<any>('SELECT fields, extras, evidence, review_reasons FROM intel_proposals WHERE id = $1', [id])).rows[0];
  const fields = { ...p.fields };
  const filled: string[] = [];
  for (const [k, v] of Object.entries(c.fields)) if ((fields[k] == null || (Array.isArray(fields[k]) && !fields[k].length) || fields[k] === 'unknown') && v != null && !(Array.isArray(v) && !v.length)) { fields[k] = v; filled.push(k); }
  // Disagreement between sources is flagged for the reviewer, never resolved silently.
  const conflicts = Object.entries(c.fields).filter(([k, v]) => (FACT_FIELDS as readonly string[]).includes(k) && p.fields[k] != null && v != null && JSON.stringify(p.fields[k]) !== JSON.stringify(v)).map(([k, v]) => `${k}: "${p.fields[k]}" vs "${v}"`);
  const extras = { ...p.extras, documents: [...new Set([...(p.extras?.documents ?? []), documentId])], milestones: [...(p.extras?.milestones ?? []), ...c.extras.milestones.filter((m: any) => !(p.extras?.milestones ?? []).some((x: any) => x.due_on === m.due_on && x.kind === m.kind))] };
  const reasons = [...new Set([...p.review_reasons, ...(conflicts.length ? [`Sources disagree — ${conflicts.slice(0, 3).join('; ')}`] : [])])];
  await db.query(`UPDATE intel_proposals SET fields = $2::jsonb, extras = $3::jsonb, evidence = evidence || $4::jsonb, review_reasons = $5, impact = CASE WHEN $6 THEN 'high' ELSE impact END WHERE id = $1`,
    [id, JSON.stringify(fields), JSON.stringify(extras), JSON.stringify(evidence), reasons, conflicts.length > 0]);
  return filled;
}
