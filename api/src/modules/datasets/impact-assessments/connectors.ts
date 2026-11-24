// Dataset connector of the AI Impact Assessment Registry (M3.10) on the shared connector interface
// (modules/connectors/types.ts) and the one HTTP client (core/http.ts: SSRF guard, robots.txt, per-host politeness,
// size limits, retries). It claims the registered sources whose connector_config.adapter is 'ckan-aia':
//
//   ckan-aia   Canada's Open Government Portal (CKAN `package_search`, free, no key, Open Government Licence – Canada):
//              the datasets of the portal's "aia" collection, in which federal institutions publish the results of their
//              Algorithmic Impact Assessments under the Directive on Automated Decision-Making. One item per dataset.
//
// What is read is the catalogue metadata only: the dataset page, title, publishing institution, publication date,
// licence, description and the list of its files. The assessment documents themselves are not downloaded, and the
// JSON questionnaire files are never read (they hold the answers, the respondent's name and job title, and no stated
// level: computing a level from the answers would be inference). Contact e-mails of the catalogue entry are never read.
// No AI; nothing is written by a connector.
import { z } from 'zod';
import type { CollectedItem, CollectionOutput, Connector, ConnectorContext, ConnectorSource, FetchedDocument } from '../../connectors/types.js';
import { registerConnector } from '../../connectors/registry.js';

/** One published assessment as the catalogue states it (only stated values; nothing inferred). */
export interface PublishedAssessment {
  key: string; url: string; title: string | null; title_fr: string | null; authority: string | null; published: string | null; modified: string | null;
  description: string | null; licence: string | null; collection: string | null; program_page: string | null;
  /** The English assessment document (PDF, Word or web page) as the catalogue lists it; null when there is none. */
  document: { url: string; title: string | null; format: string | null; language: string | null } | null;
  /** Other files of the dataset by kind (peer review, plain-language summary …), names only. */
  other_files: string[];
  /** Why the dataset is not an assessment of a system (the AIA questionnaire itself), else null. */
  excluded: string | null;
}

const CONFIG = z.object({ adapter: z.literal('ckan-aia'), url: z.string().url().optional(), fq: z.string().max(200).default('collection:aia'), rows: z.number().int().min(1).max(1000).default(100),
  max_pages: z.number().int().min(1).max(20).default(5), timeout_ms: z.number().int().min(1000).max(120_000).default(60_000),
  site: z.string().url().default('https://open.canada.ca'), dataset_path: z.string().max(80).default('/data/en/dataset/') }).passthrough();
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim() : null);
const date10 = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const en = (o: unknown) => (o && typeof o === 'object' ? text((o as Record<string, unknown>).en) : text(o));
const fr = (o: unknown) => (o && typeof o === 'object' ? text((o as Record<string, unknown>).fr) : null);
/** "Canada Border Services Agency | Agence des services frontaliers du Canada" → the English part. */
const englishOrg = (t: unknown) => text(String(t ?? '').split(' | ')[0]);
const fold = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** The AIA questionnaire itself (Treasury Board's tool), not an assessment of a system. */
const TOOL_TITLES = new Set(['algorithmic impact assessment', 'algorithmic impact assessment tool', 'evaluation de l incidence algorithmique']);
const DOC_FORMATS = ['PDF', 'DOCX', 'DOC', 'HTML'];

export function publishedAssessment(p: any, o: { site: string; datasetPath: string } = { site: 'https://open.canada.ca', datasetPath: '/data/en/dataset/' }): PublishedAssessment | null {
  const id = text(p?.id);
  if (!id || !/^[0-9a-f-]{8,64}$/i.test(id)) return null;
  const title = en(p.title_translated) ?? text(p.title);
  const abs = (u: unknown) => { const s = text(u); if (!s) return null; try { return new URL(s, o.site).toString(); } catch { return null; } };
  const files: any[] = Array.isArray(p.resources) ? p.resources : [];
  const english = files.filter((r) => (Array.isArray(r.language) ? r.language : []).includes('en') && DOC_FORMATS.includes(String(r.format ?? '').toUpperCase()));
  // The assessment document: an English file whose name speaks of the assessment, else the first English document.
  const named = english.find((r) => /impact assessment|\baia\b|assessment results/i.test(`${en(r.name_translated) ?? r.name ?? ''}`)) ?? english[0] ?? null;
  const docUrl = named ? abs(named.url) : null;
  const excluded = title && TOOL_TITLES.has(fold(title)) ? 'the AIA questionnaire itself (the tool), not an assessment of a system' : null;
  return {
    key: `ckan:${id}`, url: `${o.site}${o.datasetPath}${id}`, title, title_fr: fr(p.title_translated), authority: englishOrg(en(p.org_title_at_publication) ?? p.organization?.title),
    published: date10(p.date_published) ?? date10(p.metadata_created), modified: date10(p.metadata_modified),
    description: en(p.notes_translated) ?? text(p.notes), licence: text(p.license_title), collection: text(p.collection), program_page: abs(en(p.program_page_url)),
    document: docUrl ? { url: docUrl, title: en(named.name_translated) ?? text(named.name), format: text(named.format), language: 'en' } : null,
    other_files: english.filter((r) => r !== named).map((r) => en(r.name_translated) ?? text(r.name)).filter((x): x is string => !!x).slice(0, 10),
    excluded,
  };
}

const item = (a: PublishedAssessment): CollectedItem => ({ url: a.url, title: a.title, published: a.published, summary: a.description?.slice(0, 1500) ?? null, key: a.key, fields: { assessment: a } });

const METADATA_ONLY = 'catalogue responses carry functional contact e-mails (owner decision B6, 24 Nov 2026)';
async function send(ctx: ConnectorContext, url: string, timeoutMs: number): Promise<{ doc: FetchedDocument; json: any }> {
  const res = await ctx.http.request(url, { method: 'GET', accept: 'application/json', timeoutMs });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} from ${url}`), { status: res.status, errorClass: res.status >= 500 ? 'http_5xx' : 'http_4xx' });
  let json: any;
  try { json = JSON.parse(res.body.toString('utf8')); } catch { throw Object.assign(new Error(`not JSON: ${url}`), { errorClass: 'validation' }); }
  if (json?.success !== true || !json.result) throw Object.assign(new Error(`the portal did not return a search result: ${url}`), { errorClass: 'validation' });
  // Owner decision B6 (24 Nov 2026): the catalogue's responses carry its functional contact e-mails, so only metadata and
  // the checksum are kept, never a copy (the contact e-mails were never read into a record either).
  return { doc: { url, role: 'response', retrieval: { ...res, notModified: false }, metadataOnly: METADATA_ONLY }, json };
}

export const ckanAiaConnector: Connector = {
  id: 'impact-assessments-ckan-aia', label: 'Canada Open Government Portal: published Algorithmic Impact Assessments (CKAN)', family: 'api', methods: ['ckan', 'api_json'], configSchema: CONFIG, rowGuard: false,
  appliesTo: (src: ConnectorSource) => src.connector_config?.adapter === 'ckan-aia',
  async collect(src, ctx) {
    const r = CONFIG.safeParse(src.connector_config ?? {});
    if (!r.success) throw Object.assign(new Error(`connector_config: ${r.error.issues.map((i) => `${i.path.map(String).join('.')}: ${i.message}`).join('; ')}`), { errorClass: 'validation' });
    const c = r.data;
    const base = c.url ?? src.api_url ?? 'https://open.canada.ca/data/api/3/action/package_search';
    const out: CollectionOutput = { items: [], documents: [], notes: [`fq=${c.fq}`] };
    let total = 0;
    for (let page = 0; page < c.max_pages; page++) {
      const u = new URL(base);
      u.searchParams.set('fq', c.fq); u.searchParams.set('rows', String(c.rows)); u.searchParams.set('start', String(page * c.rows)); u.searchParams.set('sort', 'metadata_created asc');
      const { doc, json } = await send(ctx, u.toString(), c.timeout_ms);
      out.documents.push(doc);
      total = typeof json.result.count === 'number' ? json.result.count : total;
      const rows: any[] = Array.isArray(json.result.results) ? json.result.results : [];
      for (const p of rows) { const a = publishedAssessment(p, { site: c.site, datasetPath: c.dataset_path }); if (a) out.items.push(item(a)); }
      if (rows.length < c.rows || (page + 1) * c.rows >= total) break;
      if (page + 1 === c.max_pages) out.notes.push(`stopped after ${c.max_pages} pages (max_pages)`);
    }
    out.rows_total = total || out.items.length;
    return out;
  },
};

export const IMPACT_ASSESSMENT_CONNECTORS = [ckanAiaConnector];
for (const c of IMPACT_ASSESSMENT_CONNECTORS) registerConnector(c);
