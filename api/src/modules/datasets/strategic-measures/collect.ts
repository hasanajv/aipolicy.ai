// Collection of Strategic Measures (docs/OBSERVATORIES.md §26). Two registered sources, read only inside the monthly cycle:
//   * us-federal-register-bis — the Federal Register API (documents.json; robots.txt allows /api/ — checked 1 Dec 2026):
//     the rules of the Bureau of Industry and Security found by two written term queries ("advanced computing",
//     "artificial intelligence"). INCLUSION: a final or interim final rule (type RULE) whose title or abstract names advanced
//     computing, AI, semiconductors, integrated circuits, supercomputers, data centres or model weights; EXCLUDED by rule:
//     procedural notices (public briefings, access procedures, comment-period extensions, corrections, meeting notices) and
//     unrelated controls (missile, nuclear). An entity listing
//     counts only when its own abstract names one of those terms. The source's words are the first two sentences of
//     the Federal Register's own abstract. Window: the last 120 days (the first run reads back to October 2022, the first
//     advanced-computing rule). One candidate per document number (unique), so a rule is never queued twice.
//   * int-obs-geopolitics-official-pages — the official pages of the curated list (curated.ts): thresholds, export controls
//     outside the Federal Register and public investments; an entry is a candidate only when every quote is still there.
// A measure links to its instrument's Law & Standards record where one exists (a link only). Nothing is published; no AI.
import { z } from 'zod';
import type { Db } from '../../../db.js';
import type { Fetcher } from '../../../core/http.js';
import { collectSource, NotCollectableError, registerConnector } from '../../connectors/registry.js';
import type { CollectedItem, Connector, ConnectorSource, FetchedDocument } from '../../connectors/types.js';
import { defineJob } from '../../jobs/registry.js';
import { PermanentJobError } from '../../jobs/queue.js';
import { collectable } from '../../sources/vocab.js';
import { createRecord } from '../../observatory/store.js';
import { fetchText, missingQuotes, type FetchedText } from '../../observatories/quoted.js';
import { linkSources } from '../../observatories/link-sources.js';
import { STRATEGIC_MEASURES } from './definition.js';
import { CURATED_MEASURES, FR_STATUS } from './curated.js';

export const FR_SOURCE = 'us-federal-register-bis';
export const PAGES_SOURCE = 'int-obs-geopolitics-official-pages';
const FR_API = 'https://www.federalregister.gov/api/v1/documents.json';
export const FR_TERMS = ['"advanced computing"', '"artificial intelligence"'];
export const FR_FIRST = '2022-10-01';
export const FR_WINDOW_DAYS = 120;
/** Written relevance rule over a rule's title and abstract. */
export const FR_RELEVANT = /advanced computing|artificial intelligence|\bAI\b|semiconductor|supercomput|integrated circuit|model weights|data cent(er|re)/i;
/** Written exclusion rule over the title (procedural notices, unrelated controls). */
export const FR_EXCLUDED = /public briefing|procedures for access|missile|nuclear|advisory committee/i;
/** Written exclusion rule over the abstract: procedural notices — a comment-period extension, a correction notice, a meeting
 *  notice — are not export-control measures (the rule they concern is its own item). Only when the document itself is the
 *  extension or correction ("This document extends …"): a rule that also extends a comment period is kept. */
export const FR_PROCEDURAL = /\bthis (document|notification|notice|action) (extends|corrects|contains corrections|announces a (public )?meeting)\b/i;
/** Law & Standards records of Federal Register rules (a link only; a person adds lines). */
export const FR_LS: Record<string, string> = { '2026-00789': '0cede388-0b53-4754-a20c-58a06e214f79' };

const typeOf = (title: string) => (/^(additions|additions and (modifications|revisions)) to the entity list|^entity list additions/i.test(title) ? 'entity_listing' : /licen[cs]e review policy|validated end.user|favorable treatment/i.test(title) ? 'licence_policy'
  : /semiconductor manufacturing items?$|semiconductor manufacturing equipment/i.test(title) && !/advanced computing/i.test(title) ? 'equipment_control' : 'export_rule');
/** Abbreviations that end in a full stop without ending a sentence (written list). */
const ABBREV = ['U.S.', 'U.K.', 'E.U.', 'U.N.', 'Inc.', 'Corp.', 'Co.', 'Ltd.', 'No.', 'Nos.', 'e.g.', 'i.e.', 'etc.', 'Dr.', 'Mr.', 'Ms.', 'St.', 'Jan.', 'Feb.', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.', 'Fed.', 'Reg.', 'Sec.', 'vs.'];
/** The source's words: the abstract's first two sentences (the Federal Register's own text, unchanged), at most 900
 *  characters, cut at a sentence end. A sentence ends at . ! or ? (optionally followed by a closing quote or bracket) before
 *  a space and a capital, never inside one of the ABBREV abbreviations. */
export function firstSentences(s: string, n = 2): string {
  const text = s.replace(/\s+/g, ' ').trim();
  const ends: number[] = [];
  const re = /[.!?]["”')]?(?=\s+["“(]?[A-Z0-9])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const upto = text.slice(0, m.index + 1);
    if (ABBREV.some((a) => upto.endsWith(a) && (upto.length === a.length || /[\s("“]/.test(upto[upto.length - a.length - 1]!)))) continue;
    ends.push(m.index + m[0].length);
  }
  if (/[.!?]["”')]?$/.test(text)) ends.push(text.length);   // the text's own last sentence
  // n sentences; fewer when n would pass 900 characters (never fewer than one whole sentence)
  const within = ends.slice(0, n).filter((e) => e <= 900);
  const cut = within.at(-1) ?? ends[0] ?? text.length;
  return text.slice(0, cut).trim().slice(0, 1600);
}

export const frConnector: Connector = {
  id: 'obs-federal-register-bis', label: 'Federal Register API: BIS rules on advanced computing and AI (written inclusion rule)', family: 'api', methods: ['api_json'], rowGuard: false,
  appliesTo: (s: ConnectorSource) => s.id === FR_SOURCE,
  async collect(_src, ctx) {
    const items: CollectedItem[] = [], documents: FetchedDocument[] = [], notes: string[] = [];
    const have = (await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ogm_measures WHERE fr_document_number IS NOT NULL`)).rows[0]!.n;
    const since = have ? new Date(ctx.now.getTime() - FR_WINDOW_DAYS * 864e5).toISOString().slice(0, 10) : FR_FIRST;
    const seen = new Set<string>();
    let listed = 0, irrelevant = 0, excluded = 0;
    for (const term of FR_TERMS) {
      const qs = new URLSearchParams({ 'conditions[agencies][]': 'industry-and-security-bureau', 'conditions[type][]': 'RULE', 'conditions[term]': term, 'conditions[publication_date][gte]': since, per_page: '100', order: 'oldest' });
      ['title', 'abstract', 'document_number', 'html_url', 'pdf_url', 'publication_date', 'type', 'effective_on'].forEach((f) => qs.append('fields[]', f));
      const url = `${FR_API}?${qs.toString()}`;
      const res = await ctx.http.request(url, { accept: 'application/json', maxBytes: 5_000_000 });
      if (!res.ok) { notes.push(`${term}: HTTP ${res.status}`); continue; }
      documents.push({ url, retrieval: res, role: 'response', title: `Federal Register API, BIS rules, ${term}` });
      const data = JSON.parse(res.body.toString('utf8')) as { count: number; results: any[] };
      if (data.count > 100) notes.push(`${term}: ${data.count} documents; the first 100 read (the next run continues from the window)`);
      for (const r of data.results ?? []) {
        if (seen.has(r.document_number)) continue;
        seen.add(r.document_number); listed++;
        const text = `${r.title} ${r.abstract ?? ''}`;
        if (FR_EXCLUDED.test(r.title) || FR_PROCEDURAL.test(r.abstract ?? '')) { excluded++; continue; }
        if (!FR_RELEVANT.test(text) || !r.abstract) { irrelevant++; continue; }
        items.push({ url: r.html_url, title: r.title, published: r.publication_date, key: `fr:${r.document_number}`,
          fields: { fr: r.document_number, abstract: r.abstract, pdf_url: r.pdf_url, effective_on: r.effective_on ?? null, measure_type: typeOf(String(r.title)) } });
      }
    }
    notes.push(`Federal Register since ${since}: ${listed} BIS rules listed, ${items.length} met the inclusion rule, ${irrelevant} without an AI/chip term in title or abstract, ${excluded} procedural or unrelated (excluded by the title or abstract rule)`);
    return { items, documents, notes };
  },
};
registerConnector(frConnector);

export const pagesConnector: Connector = {
  id: 'obs-geopolitics-official-pages', label: 'Official pages of the curated strategic measures (every quote checked word for word)', family: 'html', methods: ['html_listing'], rowGuard: false,
  appliesTo: (s: ConnectorSource) => s.id === PAGES_SOURCE,
  async collect(_src, ctx) {
    const items: CollectedItem[] = [], documents: FetchedDocument[] = [], notes: string[] = [];
    const pages = new Map<string, FetchedText>();
    const get = async (u: string) => {
      if (!pages.has(u)) { const p = await fetchText(ctx.http, u); pages.set(u, p); if (p.ok && p.retrieval) documents.push({ url: u, retrieval: p.retrieval, role: 'page', title: null }); }
      return pages.get(u)!;
    };
    for (const m of CURATED_MEASURES) {
      const page = await get(m.check_url ?? m.source_url);
      if (!page.ok) { notes.push(`${m.key}: page not read (${page.error})`); continue; }
      const st = m.status_url ? await get(m.status_url) : null;
      const miss = [...missingQuotes(page, [m.source_quote, ...(m.extra_quotes ?? [])]), ...(st ? (st.ok ? missingQuotes(st, [m.status_quote]) : [m.status_quote ?? '']) : [])];
      if (miss.length) { notes.push(`${m.key}: ${miss.length} quote(s) no longer found — the page changed: a person checks`); continue; }
      items.push({ url: m.source_url, title: m.title, published: m.event_date, key: `measure:${m.key}`, fields: { measure: m.key } });
    }
    notes.push(`curated list: ${items.length} of ${CURATED_MEASURES.length} entries with every quote found`);
    return { items, documents, notes };
  },
};
registerConnector(pagesConnector);

export type MeasureStats = { source_id: string; ok: boolean; error: string | null; error_class: string | null; items: number; created: number; existing: number; refused: number; documents: number; notes: string[] };
const BY = (id: string) => ({ name: `strategic-measures collection (${id})`, kind: 'system' as const });

export async function measureCandidates(db: Db, sourceId: string, items: CollectedItem[], stats: MeasureStats, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  for (const it of items) {
    const f = (it.fields ?? {}) as Record<string, any>;
    // The dividing rule (migration 355): thresholds and export controls are Law & Standards items (governance-feed.ts);
    // Strategic Measures keeps only the observatory's own track, public AI investments.
    if (sourceId === FR_SOURCE || CURATED_MEASURES.find((x) => x.key === f.measure)?.track !== 'investment') continue;
    let input;
    if (sourceId === FR_SOURCE) {
      const quote = firstSentences(String(f.abstract));
      const st = FR_STATUS[f.fr];
      input = { key: `fr:${f.fr}`, origin: `collector:${FR_SOURCE}`, origin_ref: it.url,
        fields: { title: `United States — BIS rule: ${String(it.title).slice(0, 220)}`, country: 'US', track: 'export_control', jurisdiction: 'US', measure_type: typeOf(String(it.title)),
          instrument_title: it.title, issuing_body: 'Bureau of Industry and Security (US Department of Commerce)', event_date: it.published, effective_date: f.effective_on ?? null,
          status: st?.status ?? null, status_quote: st?.status_quote ?? null, status_url: st?.status_url ?? null, ls_record_id: FR_LS[f.fr] ?? null,
          source_url: it.url, source_publisher: 'Federal Register', source_quote: quote, evidence_status: 'official_record', fr_document_number: f.fr,
          selection_basis: `Federal Register API, BIS rules; title or abstract matched the written rule (${(FR_RELEVANT.exec(`${it.title} ${f.abstract}`) ?? [''])[0]}); ${day}`,
          review_note: `Federal Register ${f.fr} (${it.published}). Check that it concerns AI chips, advanced computing or chip-making equipment; reject it otherwise.${st ? ` Status proposed from ${st.status_url}.` : ''}` },
        sources: [{ url: it.url, title: String(it.title).slice(0, 500), publisher: 'Federal Register', source_type: 'official_record', role: 'establishes_status', date: it.published, source_id: FR_SOURCE, origin: `collector:${FR_SOURCE}`, quote, supports: 'the rule (the Federal Register\'s abstract)' },
          ...(f.pdf_url ? [{ url: f.pdf_url, title: `${it.title} (PDF, govinfo.gov)`, publisher: 'Federal Register (govinfo.gov)', source_type: 'official_record', role: 'supports', date: it.published, source_id: FR_SOURCE, origin: `collector:${FR_SOURCE}`, quote: null, supports: 'the official text' }] : [])] };
    } else {
      const m = CURATED_MEASURES.find((x) => x.key === f.measure);
      if (!m) continue;
      input = { key: `measure:${m.key}`, origin: `collector:${PAGES_SOURCE}`, origin_ref: m.source_url,
        fields: { title: m.title, country: m.jurisdiction === 'EU' ? null : m.jurisdiction, track: m.track, jurisdiction: m.jurisdiction, measure_type: m.measure_type, instrument_title: m.instrument_title, issuing_body: m.issuing_body,
          event_date: m.event_date, effective_date: m.effective_date ?? null, status: m.status ?? null, status_quote: m.status_quote ?? null, status_url: m.status_url ?? null,
          threshold_text: m.threshold_text ?? null, threshold_log10: m.threshold_log10 ?? null, threshold_unit: m.threshold_unit ?? null, threshold_triggers: m.threshold_triggers ?? null, article: m.article ?? null,
          amount_text: m.amount_text ?? null, amount_value: m.amount_value ?? null, currency: m.currency ?? null, purpose: m.purpose ?? null, ls_record_id: m.ls_record_id ?? null,
          source_url: m.source_url, source_publisher: m.source_publisher, source_quote: m.source_quote, evidence_status: m.evidence_status,
          selection_basis: `curated list (curated.ts, checked ${m.checked_on}); every quote found again on ${day}`,
          review_note: `Open ${m.source_url}: check the quoted words${m.status_url ? ` and the status on ${m.status_url}` : ''}.${m.track === 'investment' ? ' The amount is shown as stated, in its own currency.' : ''}` },
        sources: [{ url: m.source_url, title: m.instrument_title, publisher: m.source_publisher, source_type: m.evidence_status === 'official_record' ? 'official_record' : 'official_page', role: 'establishes_status', date: m.event_date, source_id: PAGES_SOURCE, origin: `collector:${PAGES_SOURCE}`, quote: m.source_quote, supports: m.track === 'threshold' ? 'the threshold' : m.track === 'investment' ? 'the amount and its purpose' : 'the measure' },
          ...(m.status_url && m.status_url !== m.source_url ? [{ url: m.status_url, title: 'Status', publisher: null, source_type: 'official_record', role: 'supports', date: null, source_id: PAGES_SOURCE, origin: `collector:${PAGES_SOURCE}`, quote: m.status_quote ?? null, supports: 'the status' }] : [])] };
    }
    try {
      const r = await createRecord(db, STRATEGIC_MEASURES, input as any, BY(sourceId));
      if (r.created) stats.created++; else stats.existing++;
    } catch (e) { stats.refused++; stats.notes.push(`refused ${it.key}: ${(e as Error).message.slice(0, 160)}`); }
  }
}

export async function collectMeasures(db: Db, sourceId: string, o: { fetcher?: Fetcher; jobId?: number | null; now?: Date } = {}): Promise<MeasureStats> {
  const link = (await db.query<any>(`SELECT l.collect, s.access FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id WHERE l.dataset = 'strategic-measures' AND l.source_id = $1`, [sourceId])).rows[0];
  if (!link) throw new NotCollectableError(`${sourceId} is not a source of Strategic Measures`);
  if (!link.collect || !collectable(link.access)) throw new NotCollectableError(`${sourceId}: not collected`);
  const r = await collectSource(db, sourceId, { fetcher: o.fetcher, jobId: o.jobId ?? null, actor: 'strategic-measures collection', keepItems: true });
  const stats: MeasureStats = { source_id: sourceId, ok: r.ok, error: r.error ?? null, error_class: r.error_class ?? null, items: r.items, created: 0, existing: 0, refused: 0, documents: r.documents, notes: r.notes };
  if (r.ok) await measureCandidates(db, sourceId, r.all ?? [], stats, o.now);
  return stats;
}

export const MEASURES_COLLECT = defineJob<z.ZodObject<{ source_id: z.ZodString }>, { fetcher?: Fetcher }>({
  type: 'strategic_measures_collect_source', label: 'Strategic Measures: collect one source into the review queue (candidates only; monthly cycle)', queue: 'collect', dataset: 'strategic-measures', area: 'observatories', class: 'A',
  payload: z.object({ source_id: z.string().min(1).max(200) }), leaseMinutes: 20, maxAttempts: 3, priority: 7,
  idempotencyKey: (p) => `strategic-measures-collect:${p.source_id}:${new Date().toISOString().slice(0, 7)}`,
  concurrencyKey: (p) => `source:${p.source_id}`,
  run: async (ctx, p) => {
    let r;
    try { r = await collectMeasures(ctx.db, p.source_id, { fetcher: ctx.deps?.fetcher, jobId: ctx.job.id }); }
    catch (e) { if (e instanceof NotCollectableError) throw new PermanentJobError(e.message, 'validation'); throw e; }
    await ctx.log(r.ok ? 'info' : 'warn', r.ok ? `${r.items} items, ${r.created} new candidates` : `${r.error_class}: ${r.error}`);
    if (!r.ok && ['network', 'http_5xx'].includes(r.error_class ?? '')) throw Object.assign(new Error(r.error ?? 'collection failed'), { errorClass: r.error_class });
    return r;
  },
});

export async function measureSourcesToCollect(db: Db) {
  return (await db.query<{ id: string }>(`SELECT s.id FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = 'strategic-measures' AND l.collect AND s.enabled AND s.access IN ('public','free_registration') ORDER BY s.id`)).rows.map((r) => r.id);
}
export const linkMeasureSources = (db: Db) => linkSources(db, 'strategic-measures', [
  { id: FR_SOURCE, collect: false, note: 'moved to the Law & Standards governance feed (migration 355): BIS rules are Law & Standards candidates' },
  { id: PAGES_SOURCE, collect: true, note: 'official pages of the curated public AI investments (curated.ts); thresholds and chip measures from the same pages feed Law & Standards' },
], 'strategic-measures sources');
