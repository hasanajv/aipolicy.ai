// Collection of Safety Frameworks (docs/OBSERVATORIES.md §25). One registered source, int-obs-safety-framework-documents:
// the developers' own framework documents of the curated list (frameworks.ts), each read again every month through the
// platform's HTTP client (robots.txt honoured). A version becomes a CANDIDATE only when every quoted word is still in its
// document (and the date line on the developer's page where the document has none). Risk domains: written keyword rules
// over the quoted words (domainsOf). A document whose words changed is noted for a person — usually a new version — and is
// never guessed. Nothing is published; no AI. SCHEDULE: only inside the monthly cycle (queued by jobs/observatories-collect.ts).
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
import { SAFETY_FRAMEWORKS } from './definition.js';
import { FRAMEWORKS, domainsOf } from './frameworks.js';

export const FRAMEWORK_SOURCE = 'int-obs-safety-framework-documents';
const BY = { name: `safety-frameworks collection (${FRAMEWORK_SOURCE})`, kind: 'system' as const };

export const frameworkConnector: Connector = {
  id: 'obs-safety-framework-documents', label: 'Developers\' frontier safety framework documents (curated list; every quote checked word for word)', family: 'pdf', methods: ['pdf_documents'], rowGuard: false,
  appliesTo: (s: ConnectorSource) => s.id === FRAMEWORK_SOURCE,
  async collect(_src, ctx) {
    const items: CollectedItem[] = [], documents: FetchedDocument[] = [], notes: string[] = [];
    const pages = new Map<string, FetchedText>();
    const get = async (u: string) => {
      if (!pages.has(u)) {
        const p = await fetchText(ctx.http, u, { maxBytes: 80_000_000 });
        pages.set(u, p);
        if (p.ok && p.retrieval) documents.push({ url: u, retrieval: p.retrieval, role: 'item', title: null });
      }
      return pages.get(u)!;
    };
    for (const f of FRAMEWORKS) {
      const doc = f.not_read ? null : await get(f.url);
      const landing = f.landing ? await get(f.landing) : null;
      const dated = f.dateOn === 'landing' ? landing : doc;
      if (doc && !doc.ok) { notes.push(`${f.key}: document not read (${doc.error})`); continue; }
      if (!dated?.ok) { notes.push(`${f.key}: page with the date not read (${dated?.error ?? 'no page'})`); continue; }
      const miss = [...missingQuotes(dated, [f.date_quote]), ...(doc ? missingQuotes(doc, [...f.domain_quotes, ...f.thresholds]) : [])];
      if (miss.length) { notes.push(`${f.key}: ${miss.length} quote(s) no longer found — the document changed (a new version?): a person checks`); continue; }
      // a date not stated in the document: the PDF's own CreationDate (to the month), or the developer's file name
      let evidence: string | null = null;
      if (f.dateBasis === 'document_metadata') {
        const created = doc?.retrieval ? await pdfCreationDate(doc.retrieval.body) : null;
        if (!created || !created.startsWith(f.dateEvidence ?? '')) { notes.push(`${f.key}: PDF CreationDate ${created ?? 'not readable'} does not match ${f.dateEvidence}: a person checks`); continue; }
        evidence = `PDF metadata: CreationDate ${created.slice(0, 4)}-${created.slice(4, 6)}-${created.slice(6, 8)} (kept to the month)`;
      } else if (f.dateBasis === 'file_name') {
        if (!f.dateEvidence || !f.url.includes(f.dateEvidence)) { notes.push(`${f.key}: the file name no longer carries ${f.dateEvidence}: a person checks`); continue; }
        evidence = `file name ${f.dateEvidence} (the document states no date)`;
      }
      notes.push(`${f.key}: every quote found`);
      items.push({ url: f.url, title: `${f.developer} — ${f.name}, ${f.version}`, published: f.published_on, key: `framework:${f.key}`, fields: { framework: f.key, date_evidence: evidence } });
    }
    return { items, documents, notes };
  },
};
registerConnector(frameworkConnector);

/** The PDF's own CreationDate as YYYYMMDD… (null when not readable). */
export async function pdfCreationDate(body: Buffer): Promise<string | null> {
  try {
    const { getDocumentProxy, getMeta } = await import('unpdf');
    const m = await getMeta(await getDocumentProxy(new Uint8Array(body)));
    const d = String((m.info as Record<string, unknown>)?.CreationDate ?? '').replace(/^D:/, '');
    return /^\d{8}/.test(d) ? d : null;
  } catch { return null; }
}

export type FrameworkStats = { source_id: string; ok: boolean; error: string | null; error_class: string | null; items: number; created: number; existing: number; refused: number; documents: number; notes: string[] };

/** Turn checked items into candidates (also used by tests with items in hand). */
export async function frameworkCandidates(db: Db, items: CollectedItem[], stats: FrameworkStats, now = new Date()) {
  for (const it of items) {
    const f = FRAMEWORKS.find((x) => x.key === (it.fields as any)?.framework);
    if (!f) continue;
    const domains = domainsOf([...f.domain_quotes, ...f.thresholds]);
    const day = now.toISOString().slice(0, 10);
    const input = { key: `framework:${f.key}`, origin: `collector:${FRAMEWORK_SOURCE}`, origin_ref: f.url,
      fields: { title: `${f.developer} — ${f.name}, ${f.version}`, country: f.country, developer_name: f.developer, framework_name: f.name, version_label: f.version, published_on: f.published_on,
        date_quote: f.date_quote, document_url: f.url,
        date_basis: f.dateBasis ?? (f.dateOn === 'landing' ? 'developer_page' : 'stated_in_document'), date_evidence: (it.fields as any)?.date_evidence ?? null,
        needs_person: f.dateBasis ? `the date comes from the ${f.dateBasis === 'file_name' ? 'file name' : 'PDF metadata'}, not from the document's words: check the developer's own announcement` : null, landing_url: f.landing ?? null, risk_domains: domains, domains_basis: domains.length ? 'keyword_rule' : null,
        domain_quotes: f.domain_quotes, thresholds_stated: f.thresholds, not_read_note: f.not_read ?? null,
        selection_basis: `curated framework list (frameworks.ts, checked ${f.checked_on}); every quote found again on ${day}`,
        review_note: `Open ${f.url}${f.landing ? ` (and ${f.landing})` : ''}: check the version and date ("${f.date_quote}") and the quoted words. Domains by keyword rule: ${domains.join(', ') || 'none'}.` },
      sources: [
        { url: f.not_read && f.landing ? f.landing : f.url, title: `${f.name} (${f.version})`, publisher: f.developer, source_type: f.not_read ? 'developer_page' : 'developer_document', role: 'establishes_status', date: f.published_on, source_id: FRAMEWORK_SOURCE, origin: `collector:${FRAMEWORK_SOURCE}`, quote: f.dateOn === 'landing' ? (f.domain_quotes[0] ?? f.thresholds[0] ?? null) : f.date_quote, supports: 'the version, its date and its words' },
        ...(f.landing && !f.not_read ? [{ url: f.landing, title: `${f.developer}: ${f.name}`, publisher: f.developer, source_type: 'developer_page', role: 'supports', date: f.published_on, source_id: FRAMEWORK_SOURCE, origin: `collector:${FRAMEWORK_SOURCE}`, quote: f.date_quote, supports: 'the date' }] : []),
      ] };
    try {
      const r = await createRecord(db, SAFETY_FRAMEWORKS, input as any, BY);
      if (r.created) stats.created++; else stats.existing++;
    } catch (e) { stats.refused++; stats.notes.push(`refused ${f.key}: ${(e as Error).message.slice(0, 160)}`); }
  }
}

export async function collectFrameworks(db: Db, o: { fetcher?: Fetcher; jobId?: number | null; now?: Date } = {}): Promise<FrameworkStats> {
  const link = (await db.query<any>(`SELECT l.collect, s.access FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id WHERE l.dataset = 'safety-frameworks' AND l.source_id = $1`, [FRAMEWORK_SOURCE])).rows[0];
  if (!link) throw new NotCollectableError(`${FRAMEWORK_SOURCE} is not a source of Safety Frameworks`);
  if (!link.collect || !collectable(link.access)) throw new NotCollectableError(`${FRAMEWORK_SOURCE}: not collected`);
  const r = await collectSource(db, FRAMEWORK_SOURCE, { fetcher: o.fetcher, jobId: o.jobId ?? null, actor: 'safety-frameworks collection', keepItems: true });
  const stats: FrameworkStats = { source_id: FRAMEWORK_SOURCE, ok: r.ok, error: r.error ?? null, error_class: r.error_class ?? null, items: r.items, created: 0, existing: 0, refused: 0, documents: r.documents, notes: r.notes };
  if (r.ok) await frameworkCandidates(db, r.all ?? [], stats, o.now);
  return stats;
}

export const FRAMEWORKS_COLLECT = defineJob<z.ZodObject<{ source_id: z.ZodString }>, { fetcher?: Fetcher }>({
  type: 'safety_frameworks_collect_source', label: 'Safety Frameworks: check the curated framework documents into the review queue (candidates only; monthly cycle)', queue: 'collect', dataset: 'safety-frameworks', area: 'observatories', class: 'A',
  payload: z.object({ source_id: z.string().min(1).max(200) }), leaseMinutes: 30, maxAttempts: 3, priority: 7,
  idempotencyKey: (p) => `safety-frameworks-collect:${p.source_id}:${new Date().toISOString().slice(0, 7)}`,
  concurrencyKey: (p) => `source:${p.source_id}`,
  run: async (ctx, p) => {
    if (p.source_id !== FRAMEWORK_SOURCE) throw new PermanentJobError(`${p.source_id} is not a source of Safety Frameworks`, 'validation');
    let r;
    try { r = await collectFrameworks(ctx.db, { fetcher: ctx.deps?.fetcher, jobId: ctx.job.id }); }
    catch (e) { if (e instanceof NotCollectableError) throw new PermanentJobError(e.message, 'validation'); throw e; }
    await ctx.log(r.ok ? 'info' : 'warn', r.ok ? `${r.items} versions found, ${r.created} new candidates` : `${r.error_class}: ${r.error}`);
    if (!r.ok && ['network', 'http_5xx'].includes(r.error_class ?? '')) throw Object.assign(new Error(r.error ?? 'collection failed'), { errorClass: r.error_class });
    return r;
  },
});

export async function frameworkSourcesToCollect(db: Db) {
  return (await db.query<{ id: string }>(`SELECT s.id FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = 'safety-frameworks' AND l.collect AND s.enabled AND s.access IN ('public','free_registration') ORDER BY s.id`)).rows.map((r) => r.id);
}

/** Link the dataset's source (idempotent). */
export async function linkFrameworkSources(db: Db, by = 'safety-frameworks sources') {
  return linkSources(db, 'safety-frameworks', [{ id: FRAMEWORK_SOURCE, collect: true, note: 'the developers\' own framework documents of the curated list (frameworks.ts)' }], by);
}
