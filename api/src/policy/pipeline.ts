// Intelligence Hub — the living country database of AI policy instruments.
//
// Daily, per country:
//   1. gather    new items about that country from every source: official feeds and pages (governments, regulators,
//                parliaments, multilateral bodies), the press, and the per-country discovery searches
//   2. read      article/page text (robots.txt honoured)
//   3. extract   the policy-extractor prompt proposes new instruments or changes to known ones, field by field,
//                each field with a verbatim quote
//   4. verify    quotes must be found word for word; a field whose quote fails is emptied; a date must be backed by a
//                quote containing its year; a proposal seen only in non-official sources is marked "needs official source"
//   5. review    proposals wait on the Policy desk. Nothing changes in the database until a person approves.
// Weekly, per published instrument: re-read its official page; if the text changed, propose an update.
import crypto from 'node:crypto';
import { z } from 'zod';
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import { loadPrompt } from '../ai/llm.js';
import { quoteIn } from '../ai/grounding.js';
import { textOf, NEWS_TOPICS } from '../news/pipeline.js';
import { politeGet, robotsAllowed, articleText } from '../news/web.js';
import type { Fetcher } from '../news/ingest.js';
import { DOC_TYPES, STAGES } from '../routes/hub.js';
import { COUNTRY_BY_CODE } from '../countries.js';

const OFFICIAL = new Set(['government', 'regulator', 'parliament', 'court', 'multilateral', 'standards']);
const date = z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/).nullable();
const FIELDS = ['title', 'original_title', 'doc_type', 'stage', 'binding', 'topics', 'authority', 'introduced_on', 'adopted_on', 'effective_on', 'next_milestone', 'next_milestone_on', 'summary'] as const;
type Field = (typeof FIELDS)[number];

export const extractionSchema = z.object({
  proposals: z.array(z.object({
    action: z.enum(['new', 'update']),
    instrument_id: z.string().nullable(),
    fields: z.object({
      title: z.string().max(300).nullable(), original_title: z.string().max(300).nullable(),
      doc_type: z.enum(DOC_TYPES).nullable(), stage: z.enum(STAGES).nullable(), binding: z.boolean().nullable(),
      topics: z.array(z.enum(NEWS_TOPICS)).max(8).nullable(), authority: z.string().max(200).nullable(),
      introduced_on: date, adopted_on: date, effective_on: date,
      next_milestone: z.string().max(200).nullable(), next_milestone_on: date,
      summary: z.string().max(900).nullable(),
    }),
    change_note: z.string().max(300).nullable(),
    evidence: z.array(z.object({ field: z.enum(FIELDS), quote: z.string().max(400), source: z.number().int().min(0) })).max(30),
    needs_official_source: z.boolean(),
    confidence: z.enum(['high', 'medium', 'low']),
  })).max(10),
});
export type Extraction = z.infer<typeof extractionSchema>;

interface Doc { index: number; id: string; url: string; publisher: string; official: boolean; text: string }

/** Keeps only fields whose evidence is found word for word; dates also need their year inside a verified quote. */
export function verifyProposal(p: Extraction['proposals'][number], docs: Doc[]) {
  const issues: string[] = [];
  const evidence = p.evidence.map((e) => ({ ...e, verified: quoteIn(e.quote, docs[e.source]?.text), url: docs[e.source]?.url, publisher: docs[e.source]?.publisher, official: !!docs[e.source]?.official }));
  const fields: Record<string, unknown> = {};
  for (const f of FIELDS) {
    const v = (p.fields as Record<string, unknown>)[f];
    if (v == null || (Array.isArray(v) && !v.length)) continue;
    const ok = evidence.filter((e) => e.field === f && e.verified);
    if (!ok.length) { issues.push(`“${f}” removed: no verified quote`); continue; }
    if (f.endsWith('_on') && typeof v === 'string' && !ok.some((e) => e.quote.includes(v.slice(0, 4)))) { issues.push(`“${f}” removed: the quote does not state the year`); continue; }
    fields[f] = v;
  }
  const official = evidence.some((e) => e.verified && e.official);
  return { fields, evidence, issues, needsOfficial: !official || p.needs_official_source };
}

async function knownFor(db: Db, country: string) {
  return (await db.query<any>(`SELECT id, title, doc_type, stage, introduced_on, adopted_on, effective_on FROM hub_documents WHERE country = $1 ORDER BY updated_at DESC LIMIT 80`, [country])).rows;
}

async function propose(db: Db, ai: Ai, country: string, docs: Doc[], itemIds: string[]) {
  const known = await knownFor(db, country);
  const r = await ai.json({
    task: 'policy.extract', prompt: loadPrompt('policy-extractor'), schema: extractionSchema, maxTokens: 8000,
    input: { country, country_name: COUNTRY_BY_CODE.get(country)?.name ?? country, today: new Date().toISOString().slice(0, 10), known,
      documents: docs.map((d) => ({ index: d.index, publisher: d.publisher, official: d.official, url: d.url, text: d.text.slice(0, 10_000) })) },
  });
  let created = 0, discarded = 0;
  for (const p of r.data.proposals) {
    const v = verifyProposal(p, docs);
    const knownIds = new Set(known.map((k) => k.id));
    const isUpdate = p.action === 'update' && p.instrument_id && knownIds.has(p.instrument_id);
    if (!Object.keys(v.fields).length || (!isUpdate && !v.fields.title)) { discarded++; continue; }   // nothing verifiable left
    await db.query(`INSERT INTO policy_proposals (country, action, document_id, fields, change_note, evidence, grounding, needs_official_source, confidence, ai_provider, ai_model, prompt_version, item_ids)
      VALUES ($1,$2,$3,$4::jsonb,$5,$6::jsonb,$7::jsonb,$8,$9,$10,$11,$12,$13)`,
      [country, isUpdate ? 'update' : 'new', isUpdate ? p.instrument_id : null, JSON.stringify(v.fields), p.change_note, JSON.stringify(v.evidence),
        JSON.stringify({ ok: !v.issues.length, issues: v.issues }), v.needsOfficial, p.confidence, r.provider, r.model, r.promptVersion, itemIds]);
    created++;
  }
  return { created, discarded };
}

const countryOf = (code: string) => (code === 'UK' ? 'GB' : code);

/** One daily pass. `countries` limits the run (the Policy desk's "Check now"); otherwise every country with new items. */
export async function runPolicyPipeline(db: Db, ai: Ai | null, fetcher: Fetcher = fetch, opts: { countries?: string[]; perCountry?: number } = {}) {
  const items = (await db.query<any>(`SELECT n.id, n.url, n.title, n.summary, n.jurisdictions, s.name AS publisher, s.category, s.tier, s.country AS source_country
    FROM news_items n JOIN news_sources s ON s.id = n.source_id
    WHERE n.policy_checked_at IS NULL AND n.fetched_at > now() - interval '10 days'
      AND (n.topics && ARRAY['legislation','enforcement','guidance','standards']::text[] OR s.purpose IN ('policy','both'))
    ORDER BY s.tier, n.published_at DESC LIMIT 3000`)).rows;
  const byCountry = new Map<string, any[]>();
  for (const it of items) {
    const codes = new Set<string>([...(it.source_country ? [it.source_country] : []), ...it.jurisdictions].map(countryOf).filter((c: string) => COUNTRY_BY_CODE.has(c)));
    for (const c of codes) { const a = byCountry.get(c) ?? []; a.push(it); byCountry.set(c, a); }
  }
  const out = { countries: 0, proposals: 0, discarded: 0, failed: 0, waiting: 0 };
  const wanted = opts.countries ? new Set(opts.countries) : null;
  for (const [country, list] of byCountry) {
    if (wanted && !wanted.has(country)) continue;
    if (!ai) { out.waiting += list.length; continue; }
    const pick = list.sort((a, b) => Number(OFFICIAL.has(b.category)) - Number(OFFICIAL.has(a.category)) || a.tier - b.tier).slice(0, opts.perCountry ?? 8);
    const docs: Doc[] = [];
    for (const it of pick) {
      const body = await textOf(db, it, fetcher);
      docs.push({ index: docs.length, id: it.id, url: it.url, publisher: it.publisher, official: OFFICIAL.has(it.category), text: [it.title, it.summary ?? '', body].filter(Boolean).join('\n\n') });
    }
    try {
      const r = await propose(db, ai, country, docs, pick.map((p) => p.id));
      out.countries++; out.proposals += r.created; out.discarded += r.discarded;
      await db.query('UPDATE news_items SET policy_checked_at = now() WHERE id = ANY($1::text[])', [pick.map((p) => p.id)]);
    } catch { out.failed++; }
  }
  return out;
}

/** Weekly: re-read each published instrument's official page. Unchanged → stamp as verified; changed → propose. */
export async function reverifyInstruments(db: Db, ai: Ai | null, fetcher: Fetcher = fetch, opts: { limit?: number } = {}) {
  const docs = (await db.query<any>(`SELECT id, country, title, source_url, source_hash FROM hub_documents
    WHERE published AND source_url IS NOT NULL AND (last_verified_at IS NULL OR last_verified_at < now() - interval '7 days') ORDER BY last_verified_at NULLS FIRST LIMIT $1`, [opts.limit ?? 100])).rows;
  const out = { checked: 0, unchanged: 0, changed: 0, unreachable: 0 };
  for (const d of docs) {
    out.checked++;
    try {
      if (!(await robotsAllowed(d.source_url, fetcher))) { out.unreachable++; continue; }
      const { res, body } = await politeGet(d.source_url, fetcher, 'text/html,application/xhtml+xml,application/pdf');
      if (!res.ok) {
        out.unreachable++;
        await db.query(`INSERT INTO hub_document_events (document_id, actor, action, note) VALUES ($1,'system','source check',$2)`, [d.id, `Official page returned ${res.status}`]);
        continue;
      }
      const text = articleText(body) || body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 20_000);
      const hash = crypto.createHash('sha256').update(text).digest('hex');
      if (d.source_hash && d.source_hash !== hash && ai) {
        out.changed++;
        await propose(db, ai, d.country, [{ index: 0, id: d.id, url: d.source_url, publisher: 'Official source (re-check)', official: true, text }], []);
      } else out.unchanged++;
      await db.query('UPDATE hub_documents SET source_hash = $2, last_verified_at = now() WHERE id = $1', [d.id, hash]);
    } catch { out.unreachable++; }
  }
  return out;
}
