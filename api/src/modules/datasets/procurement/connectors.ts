// Dataset connectors of the AI Procurement & Vendor Database (M3.6/M3.7) on the shared connector interface
// (modules/connectors/types.ts) and the one HTTP client (core/http.ts: SSRF guard with DNS pinning, robots.txt, per-host
// politeness, size limits, retries). Each claims the registered sources whose connector_config.adapter names it:
//
//   ted-search-v3       EU TED, the public Search API v3 (POST /v3/notices/search; anonymous, no key). A date window
//                       and a full-text pre-filter on AI terms are sent; pagination by page number.
//   ocds-releases       OCDS release packages from a publisher's public API (UK Contracts Finder, UK Find a Tender, any
//                       other OCDS publisher with a date-window API): GET with the date window in the configured query
//                       parameters, then `links.next` (cursor) up to max_pages.
//   usaspending-awards  US USAspending.gov API (POST /api/v2/search/spending_by_award/; free, no key): contract awards
//                       found by keyword in a date window, page by page while hasNext.
//
// Each returns the source's own documents (stored by the runner by their licence, M4.4) and one item per notice, with
// the notice normalised in `fields.notice` (normalise.ts reads only what the notice states). Contact points of OCDS
// parties (names, e-mails, telephones of officials) are never read. No AI; nothing is written by a connector.
import { z } from 'zod';
import { createRequire } from 'node:module';
import type { CollectedItem, CollectionOutput, Connector, ConnectorContext, ConnectorSource, FetchedDocument } from '../../connectors/types.js';
import { registerConnector } from '../../connectors/registry.js';
import { STRONG_TERMS } from './selection.js';

const require = createRequire(import.meta.url);
const iso3: { alpha3ToAlpha2(c: string): string | undefined } = require('i18n-iso-countries');
/** Country names some publishers put where a code belongs (only exact names; anything else stays unknown). */
const NAMES: Record<string, string> = { 'UNITED KINGDOM': 'GB', 'UNITED STATES': 'US', AUSTRALIA: 'AU', CANADA: 'CA', IRELAND: 'IE' };

/** A notice as the source states it (only stated values; nothing inferred). */
export interface Notice {
  key: string; url: string | null; title: string | null; description: string | null; language: string | null;
  country: string | null; authority: string | null; procuring_org: string | null;
  procurement_id: string | null; notice_id: string | null; contract_id: string | null;
  stage: 'planning' | 'tender' | 'award' | 'contract'; stage_note?: string | null;
  tender_status: string | null; contract_status: string | null;
  suppliers: string[]; value: { amount: number; currency: string; type: string } | null;
  codes: string[]; category: string | null; method: string | null;
  published: string | null; deadline: string | null; award_date: string | null; contract_start: string | null; contract_end: string | null;
  renewal: string | null; source_type: 'prior_notice' | 'tender_notice' | 'award_notice' | 'official_register'; publisher: string | null;
}

const BASE = z.object({ adapter: z.string(), url: z.string().url().optional(), lookback_days: z.number().int().min(1).max(366).default(8), max_pages: z.number().int().min(1).max(50).default(5),
  limit: z.number().int().min(1).max(250).default(100), timeout_ms: z.number().int().min(1000).max(180_000).default(60_000) }).passthrough();
const day = (d: Date) => d.toISOString().slice(0, 10);
const date10 = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const uniq = (a: (string | null | undefined)[]) => [...new Set(a.filter((x): x is string => !!x && !!x.trim()).map((x) => x.trim()))];
const firstOf = (o: unknown, prefer = ['eng']): string | null => {
  if (!o || typeof o !== 'object') return text(o);
  const m = o as Record<string, unknown>;
  for (const k of [...prefer, ...Object.keys(m)]) { const v = m[k]; const t = Array.isArray(v) ? text(v[0]) : text(v); if (t) return t; }
  return null;
};
const allOf = (o: unknown): string[] => (!o || typeof o !== 'object' ? [] : uniq(Object.values(o as Record<string, unknown>).flatMap((v) => (Array.isArray(v) ? v.map(text) : [text(v)]))));
const firstLang = (o: unknown) => (o && typeof o === 'object' ? Object.keys(o as object)[0] ?? null : null);
export const alpha2 = (c: unknown): string | null => {
  const s = text(c)?.toUpperCase();
  if (!s) return null;
  if (/^[A-Z]{2}$/.test(s)) return s === 'UK' ? 'GB' : s;
  if (/^[A-Z]{3}$/.test(s)) return iso3.alpha3ToAlpha2(s) ?? null;
  return NAMES[s] ?? null;
};
const cfgOf = <T extends z.ZodTypeAny>(schema: T, src: ConnectorSource): z.infer<T> => {
  const r = schema.safeParse(src.connector_config ?? {});
  if (!r.success) throw Object.assign(new Error(`connector_config: ${r.error.issues.map((i) => `${i.path.map(String).join('.')}: ${i.message}`).join('; ')}`), { errorClass: 'validation' });
  if (src.auth_secret_name) throw Object.assign(new Error(`this source needs a key (${src.auth_secret_name}); keys cannot be configured yet (configuration centre, M6.7)`), { errorClass: 'validation' });
  return r.data;
};
const METADATA_ONLY = 'procurement responses can carry officials\' contact points (owner decision B7, 24 Nov 2026)';
async function send(ctx: ConnectorContext, url: string, o: { method?: 'GET' | 'POST'; body?: unknown; timeoutMs: number }): Promise<{ doc: FetchedDocument; json: any }> {
  const res = await ctx.http.request(url, { method: o.method ?? 'GET', body: o.body != null ? JSON.stringify(o.body) : undefined, accept: 'application/json', timeoutMs: o.timeoutMs });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} from ${url}`), { status: res.status, errorClass: res.status >= 500 ? 'http_5xx' : 'http_4xx' });
  let json: any;
  try { json = JSON.parse(res.body.toString('utf8')); } catch { throw Object.assign(new Error(`not JSON: ${url}`), { errorClass: 'validation' }); }
  // Owner decision B7 (24 Nov 2026): procurement responses can carry officials' contact points, so only metadata and the
  // checksum are kept, never a copy (contact points were never read into a record either).
  return { doc: { url, role: 'response', retrieval: { ...res, notModified: false }, metadataOnly: METADATA_ONLY }, json };
}
const item = (n: Notice): CollectedItem => ({ url: n.url, title: n.title, published: n.published, summary: n.description?.slice(0, 1500) ?? null, key: n.key, fields: { notice: n } });

// ------------------------------------------------------------------ TED (EU)
const TED_CONFIG = BASE.extend({ terms: z.array(z.string().min(2).max(80)).max(60).optional(), scope: z.enum(['ACTIVE', 'LATEST', 'ALL']).default('ALL') });
export const TED_FIELDS = ['publication-number', 'notice-type', 'notice-title', 'title-proc', 'description-proc', 'buyer-name', 'buyer-country', 'classification-cpv', 'publication-date',
  'procedure-type', 'contract-nature', 'total-value', 'total-value-cur', 'winner-name', 'procedure-identifier', 'contract-identifier'];
/** The full-text pre-filter sent to TED: the strong terms of selection.ts that are phrases (the local rule decides). */
export const tedQuery = (terms: string[], from: Date) => `(${terms.filter((t) => !/^[A-Z.]{2,4}$/.test(t)).map((t) => `FT~"${t.replace(/"/g, '')}"`).join(' OR ')}) AND publication-date>=${day(from).replace(/-/g, '')}`;
const TED_METHOD: Record<string, string> = { open: 'open', restricted: 'selective', 'neg-w-call': 'limited', 'neg-wo-call': 'limited', 'comp-dial': 'other', innovation: 'other', 'oth-single': 'other', 'oth-mult': 'other', comp_tend: 'other' };
export function tedNotice(n: any): Notice | null {
  const pub = text(n['publication-number']);
  if (!pub) return null;
  const type = String(n['notice-type'] ?? '');
  const stage = type.startsWith('can') ? 'award' : type.startsWith('pin') || type === 'pmc' ? 'planning' : 'tender';
  const award = stage === 'award';
  const natures = uniq((n['contract-nature'] ?? []).map((x: unknown) => (String(x) === 'supplies' ? 'goods' : String(x)))).filter((x) => ['goods', 'services', 'works'].includes(x));
  const total = typeof n['total-value'] === 'number' ? n['total-value'] : null;
  const cur = Array.isArray(n['total-value-cur']) ? text(n['total-value-cur'][0]) : text(n['total-value-cur']);
  return {
    key: `ted:${pub}`, url: `https://ted.europa.eu/en/notice/-/detail/${pub}`,
    title: firstOf(n['title-proc'], []) ?? firstOf(n['notice-title']), description: firstOf(n['description-proc'], []), language: firstLang(n['description-proc']) ?? firstLang(n['title-proc']),
    country: alpha2(Array.isArray(n['buyer-country']) ? n['buyer-country'][0] : n['buyer-country']), authority: firstOf(n['buyer-name'], []), procuring_org: null,
    procurement_id: text(n['procedure-identifier']), notice_id: pub, contract_id: award ? text(Array.isArray(n['contract-identifier']) ? n['contract-identifier'][0] : n['contract-identifier']) : null,
    stage, stage_note: /^(cn|can|pin)/.test(type) ? null : `TED notice type "${type}": check the stage`,
    tender_status: stage === 'tender' ? 'active' : stage === 'award' ? 'complete' : 'planned', contract_status: award ? 'not_stated' : null,
    suppliers: award ? allOf(n['winner-name']) : [],
    value: total != null && cur ? { amount: total, currency: cur.toUpperCase(), type: award ? 'awarded' : 'estimated' } : null,
    codes: uniq((n['classification-cpv'] ?? []).map((c: unknown) => `CPV:${c}`)), category: natures.length === 1 ? natures[0]! : natures.length > 1 ? 'mixed' : null,
    method: TED_METHOD[String(n['procedure-type'] ?? '')] ?? (n['procedure-type'] ? 'other' : null),
    published: date10(n['publication-date']), deadline: null, award_date: null, contract_start: null, contract_end: null, renewal: null,
    source_type: award ? 'award_notice' : stage === 'planning' ? 'prior_notice' : 'tender_notice', publisher: 'Publications Office of the European Union (TED)',
  };
}
export const tedConnector: Connector = {
  id: 'procurement-ted', label: 'EU TED Search API v3 (procurement notices)', family: 'api', methods: ['api_json'], configSchema: TED_CONFIG, rowGuard: false,
  appliesTo: (src) => src.connector_config?.adapter === 'ted-search-v3',
  async collect(src, ctx) {
    const c = cfgOf(TED_CONFIG, src);
    const url = c.url ?? src.api_url ?? 'https://api.ted.europa.eu/v3/notices/search';
    const from = new Date(ctx.now.getTime() - c.lookback_days * 86_400_000);
    const query = tedQuery(c.terms ?? STRONG_TERMS, from);
    const out: CollectionOutput = { items: [], documents: [], notes: [`query: ${query.slice(0, 300)}${query.length > 300 ? '…' : ''}`] };
    for (let page = 1; page <= c.max_pages; page++) {
      const { doc, json } = await send(ctx, url, { method: 'POST', timeoutMs: c.timeout_ms, body: { query, fields: TED_FIELDS, page, limit: c.limit, scope: c.scope, paginationMode: 'PAGE_NUMBER' } });
      out.documents.push(doc);
      const notices: any[] = Array.isArray(json?.notices) ? json.notices : [];
      for (const n of notices) { const x = tedNotice(n); if (x) out.items.push(item(x)); }
      out.rows_total = typeof json?.totalNoticeCount === 'number' ? json.totalNoticeCount : out.items.length;
      if (notices.length < c.limit) break;
    }
    return out;
  },
};

// ------------------------------------------------------------------ OCDS release packages (UK and other publishers)
const OCDS_CONFIG = BASE.extend({ from_param: z.string().max(60), to_param: z.string().max(60).optional(), limit_param: z.string().max(60).default('limit'),
  date_format: z.enum(['datetime', 'date']).default('datetime'), country: z.string().length(2).optional(), publisher: z.string().max(200).optional(), params: z.record(z.string(), z.union([z.string(), z.number()])).optional() });
const OCDS_TENDER_STATUS: Record<string, string> = { planning: 'planned', planned: 'planned', active: 'active', complete: 'complete', cancelled: 'cancelled', unsuccessful: 'unsuccessful', withdrawn: 'withdrawn' };
const OCDS_CONTRACT_STATUS: Record<string, string> = { pending: 'pending', active: 'active', cancelled: 'cancelled', unsuccessful: 'cancelled', terminated: 'terminated' };
const OCDS_METHOD: Record<string, string> = { open: 'open', selective: 'selective', limited: 'limited', direct: 'direct' };
const classes = (x: any) => [x?.classification, ...(x?.additionalClassifications ?? [])].filter((k) => k?.id).map((k) => `${String(k.scheme ?? 'X').toUpperCase()}:${k.id}`);
export function ocdsNotice(r: any, o: { country?: string | null; publisher?: string | null } = {}): Notice | null {
  if (!r?.ocid) return null;
  const tags: string[] = Array.isArray(r.tag) ? r.tag : [];
  const stage = tags.some((t) => t.startsWith('contract')) ? 'contract' : tags.some((t) => t.startsWith('award')) ? 'award' : tags.some((t) => t.startsWith('tender')) ? 'tender' : tags.includes('planning') ? 'planning' : null;
  if (!stage) return null;
  const award = stage === 'award' || stage === 'contract';
  const t = r.tender ?? {}, aw: any[] = Array.isArray(r.awards) ? r.awards : [], ct: any[] = Array.isArray(r.contracts) ? r.contracts : [];
  const parties: any[] = Array.isArray(r.parties) ? r.parties : [];   // contactPoint is never read
  const role = (x: string) => parties.filter((p) => (p.roles ?? []).includes(x)).map((p) => text(p.name));
  const buyer = text(r.buyer?.name) ?? role('buyer')[0] ?? null;
  const procuring = role('procuringEntity').find((n) => n && n !== buyer) ?? null;
  const buyerParty = parties.find((p) => (p.roles ?? []).includes('buyer')) ?? parties.find((p) => p.id === r.buyer?.id);
  const country = alpha2(buyerParty?.address?.country) ?? alpha2(buyerParty?.address?.countryName) ?? o.country ?? null;
  const pickValue = () => {
    if (award) {
      const v = ct.find((x) => x?.value?.amount != null)?.value ?? aw.find((x) => x?.value?.amount != null)?.value;
      if (v?.currency) return { amount: Number(v.amount), currency: String(v.currency).toUpperCase(), type: ct.some((x) => x?.value?.amount != null) ? 'contract_total' : 'awarded' };
      return null;
    }
    return t.value?.amount != null && t.value?.currency ? { amount: Number(t.value.amount), currency: String(t.value.currency).toUpperCase(), type: 'estimated' } : null;
  };
  const docs: any[] = [...aw.flatMap((a) => a.documents ?? []), ...ct.flatMap((c) => c.documents ?? []), ...(t.documents ?? [])];
  const noticeDoc = docs.find((d) => /Notice$/i.test(d.documentType ?? '') && /^https?:/.test(d.url ?? '')) ?? docs.find((d) => /^https?:/.test(d.url ?? ''));
  const period = ct.find((c) => c.period)?.period ?? aw.find((a) => a.contractPeriod)?.contractPeriod ?? t.contractPeriod ?? null;
  const method = t.procurementMethod ? (/framework/i.test(t.procurementMethodDetails ?? '') ? 'framework_call_off' : OCDS_METHOD[t.procurementMethod] ?? 'other') : null;
  const cat = text(t.mainProcurementCategory) ?? text(aw.find((a) => a.mainProcurementCategory)?.mainProcurementCategory);
  return {
    key: `ocds:${r.ocid}:${r.id ?? stage}`, url: text(noticeDoc?.url), title: text(t.title) ?? text(ct[0]?.title) ?? text(aw[0]?.title), description: text(t.description) ?? text(ct[0]?.description) ?? text(aw[0]?.description),
    language: text(r.language)?.toLowerCase() ?? null, country, authority: buyer, procuring_org: procuring,
    procurement_id: String(r.ocid), notice_id: text(r.id), contract_id: award ? text(ct[0]?.id) ?? text(aw[0]?.id) : null,
    stage, tender_status: OCDS_TENDER_STATUS[t.status] ?? (t.status ? 'not_stated' : null),
    contract_status: award ? OCDS_CONTRACT_STATUS[ct[0]?.status ?? aw[0]?.status] ?? 'not_stated' : null,
    suppliers: award ? uniq(aw.flatMap((a) => (a.suppliers ?? []).map((s: any) => text(s.name)))) : [],
    value: pickValue(),
    codes: uniq([...classes(t), ...(t.items ?? []).flatMap(classes), ...aw.flatMap((a) => (a.items ?? []).flatMap(classes)), ...ct.flatMap((c) => (c.items ?? []).flatMap(classes))]),
    category: cat && ['goods', 'services', 'works'].includes(cat) ? cat : null, method,
    published: date10(t.datePublished) ?? date10(r.date), deadline: date10(t.tenderPeriod?.endDate),
    award_date: award ? date10(aw.find((a) => a.date)?.date) : null, contract_start: date10(period?.startDate), contract_end: date10(period?.endDate),
    renewal: award ? text(aw.find((a) => a.renewal?.description)?.renewal?.description) : null,
    source_type: award ? 'award_notice' : stage === 'planning' ? 'prior_notice' : 'tender_notice', publisher: o.publisher ?? text(r.publisher?.name) ?? null,
  };
}
export const ocdsConnector: Connector = {
  id: 'procurement-ocds', label: 'OCDS release packages (public procurement API)', family: 'api', methods: ['api_json'], configSchema: OCDS_CONFIG, rowGuard: false,
  appliesTo: (src) => src.connector_config?.adapter === 'ocds-releases',
  async collect(src, ctx) {
    const c = cfgOf(OCDS_CONFIG, src);
    const base = c.url ?? src.api_url;
    if (!base) throw Object.assign(new Error('no address to read: set connector_config.url or api_url'), { errorClass: 'validation' });
    const fmt = (d: Date) => (c.date_format === 'date' ? day(d) : `${day(d)}T00:00:00`);
    const u = new URL(base);
    for (const [k, v] of Object.entries(c.params ?? {})) u.searchParams.set(k, String(v));
    u.searchParams.set(c.from_param, fmt(new Date(ctx.now.getTime() - c.lookback_days * 86_400_000)));
    if (c.to_param) u.searchParams.set(c.to_param, fmt(new Date(ctx.now.getTime() + 86_400_000)));
    u.searchParams.set(c.limit_param, String(c.limit));
    const out: CollectionOutput = { items: [], documents: [], notes: [] };
    let next: string | null = u.toString(), pages = 0, rows = 0;
    const host = u.host;
    while (next && pages < c.max_pages) {
      const { doc, json } = await send(ctx, next, { timeoutMs: c.timeout_ms });
      out.documents.push(doc); pages++;
      const releases: any[] = Array.isArray(json?.releases) ? json.releases : [];
      rows += releases.length;
      for (const r of releases) { const x = ocdsNotice(r, { country: c.country ?? src.country, publisher: c.publisher ?? src.institution }); if (x) out.items.push(item(x)); }
      const n = text(json?.links?.next);
      // Only the publisher's own host is followed (a next link elsewhere is a note, not a request).
      next = n && (() => { try { return new URL(n).host === host; } catch { return false; } })() ? n : null;
      if (n && !next) out.notes.push(`next link to another host not followed: ${n.slice(0, 120)}`);
      if (!releases.length) break;
    }
    if (next) out.notes.push(`stopped after ${pages} pages (max_pages)`);
    out.rows_total = rows;
    return out;
  },
};

// ------------------------------------------------------------------ USAspending.gov (US)
const USA_CONFIG = BASE.extend({ keywords: z.array(z.string().min(2).max(80)).max(30).default(['artificial intelligence', 'machine learning']),
  award_type_codes: z.array(z.string().max(4)).default(['A', 'B', 'C', 'D']) });
const USA_FIELDS = ['Award ID', 'Recipient Name', 'Award Amount', 'Description', 'Awarding Agency', 'Awarding Sub Agency', 'Start Date', 'End Date', 'Contract Award Type', 'generated_internal_id', 'NAICS', 'PSC'];
export function usaNotice(a: any): Notice | null {
  const id = text(a?.generated_internal_id);
  if (!id) return null;
  const amount = typeof a['Award Amount'] === 'number' ? a['Award Amount'] : null;
  const code = (x: any, scheme: string) => (x?.code ? `${scheme}:${x.code}` : typeof x === 'string' && x ? `${scheme}:${x}` : null);
  const desc = text(a.Description);
  return {
    key: `usaspending:${id}`, url: `https://www.usaspending.gov/award/${encodeURIComponent(id)}`, title: desc ? desc.slice(0, 300) : text(a['Award ID']), description: desc, language: 'en',
    country: 'US', authority: text(a['Awarding Agency']), procuring_org: text(a['Awarding Sub Agency']), procurement_id: text(a['Award ID']), notice_id: id, contract_id: text(a['Award ID']),
    stage: 'contract', tender_status: null, contract_status: 'not_stated', suppliers: uniq([text(a['Recipient Name'])]),
    value: amount != null ? { amount, currency: 'USD', type: 'obligated' } : null, codes: uniq([code(a.NAICS, 'NAICS'), code(a.PSC, 'PSC')]), category: null,
    method: null, published: null, deadline: null, award_date: null, contract_start: date10(a['Start Date']), contract_end: date10(a['End Date']), renewal: null,
    source_type: 'official_register', publisher: 'USAspending.gov (U.S. Department of the Treasury)',
  };
}
export const usaspendingConnector: Connector = {
  id: 'procurement-usaspending', label: 'USAspending.gov awards search (US federal contracts)', family: 'api', methods: ['api_json'], configSchema: USA_CONFIG, rowGuard: false,
  appliesTo: (src) => src.connector_config?.adapter === 'usaspending-awards',
  async collect(src, ctx) {
    const c = cfgOf(USA_CONFIG, src);
    const url = c.url ?? src.api_url ?? 'https://api.usaspending.gov/api/v2/search/spending_by_award/';
    const from = new Date(ctx.now.getTime() - c.lookback_days * 86_400_000);
    const out: CollectionOutput = { items: [], documents: [], notes: [] };
    for (let page = 1; page <= c.max_pages; page++) {
      const { doc, json } = await send(ctx, url, { method: 'POST', timeoutMs: c.timeout_ms, body: {
        filters: { keywords: c.keywords, award_type_codes: c.award_type_codes, time_period: [{ start_date: day(from), end_date: day(ctx.now) }] },
        fields: USA_FIELDS, page, limit: c.limit, sort: 'Award Amount', order: 'desc' } });
      out.documents.push(doc);
      for (const a of Array.isArray(json?.results) ? json.results : []) { const x = usaNotice(a); if (x) out.items.push(item(x)); }
      if (!json?.page_metadata?.hasNext) break;
    }
    out.rows_total = out.items.length;
    return out;
  },
};

// ------------------------------------------------------------------ SAM.gov contract opportunities (US)
// Owner decision of 18 Nov 2026, evening: included once the owner stores the free api.data.gov key in the configuration
// centre. The key comes from the caller (collect.ts samKey → resolveSecret; ctx.secret), is sent in the X-Api-Key
// header and never appears in an address that is stored or logged. Without it the connector requests nothing.
// GET /opportunities/v2/search with postedFrom/postedTo (MM/dd/yyyy) and a title keyword, offset pages. Points of
// contact (names, e-mails, telephones of officials) are never read.
const SAM_CONFIG = BASE.extend({ secret: z.string().max(80).optional(), keywords: z.array(z.string().min(2).max(80)).max(10).default(['artificial intelligence']) });
const usDate = (d: Date) => `${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}/${d.getUTCFullYear()}`;
const SAM_STAGE = (type: string): Notice['stage'] => (/award/i.test(type) ? 'award' : /presolicitation|sources sought|special notice|intent/i.test(type) ? 'planning' : 'tender');
export function samNotice(o: any): Notice | null {
  const id = text(o?.noticeId);
  if (!id) return null;
  const type = String(o.type ?? o.baseType ?? '');
  const stage = SAM_STAGE(type), award = stage === 'award';
  const path = (text(o.fullParentPathName) ?? '').split('.').map((x) => x.trim()).filter(Boolean);
  const amount = award && o.award?.amount != null && Number.isFinite(Number(o.award.amount)) ? Number(o.award.amount) : null;
  return {
    key: `sam:${id}`, url: text(o.uiLink) ?? `https://sam.gov/opp/${encodeURIComponent(id)}/view`, title: text(o.title), description: null, language: 'en',
    country: 'US', authority: path[0] ?? null, procuring_org: path.length > 1 ? path[path.length - 1]! : null,
    procurement_id: text(o.solicitationNumber), notice_id: id, contract_id: award ? text(o.award?.number) : null,
    stage, stage_note: type ? null : 'SAM.gov notice without a type: check the stage',
    tender_status: stage === 'tender' ? (o.active === 'Yes' ? 'active' : 'not_stated') : stage === 'award' ? 'complete' : 'planned', contract_status: award ? 'not_stated' : null,
    suppliers: award ? uniq([text(o.award?.awardee?.name)]) : [],
    value: amount != null ? { amount, currency: 'USD', type: 'awarded' } : null,
    codes: uniq([o.naicsCode ? `NAICS:${o.naicsCode}` : null, o.classificationCode ? `PSC:${o.classificationCode}` : null]), category: null, method: null,
    published: date10(o.postedDate), deadline: stage === 'tender' ? date10(o.responseDeadLine) : null, award_date: award ? date10(o.award?.date) : null,
    contract_start: null, contract_end: null, renewal: null,
    source_type: award ? 'award_notice' : stage === 'planning' ? 'prior_notice' : 'tender_notice', publisher: 'SAM.gov (U.S. General Services Administration)',
  };
}
export const samConnector: Connector = {
  id: 'procurement-sam', label: 'SAM.gov contract opportunities (US federal notices; api.data.gov key)', family: 'api', methods: ['api_json'], configSchema: SAM_CONFIG, rowGuard: false,
  appliesTo: (src) => src.connector_config?.adapter === 'sam-opportunities',
  async collect(src, ctx) {
    const c = cfgOf(SAM_CONFIG, src);
    if (!ctx.secret) throw Object.assign(new Error('switched off: no api.data.gov key stored in the configuration centre'), { errorClass: 'validation' });
    const base = c.url ?? src.api_url ?? 'https://api.sam.gov/opportunities/v2/search';
    const from = new Date(ctx.now.getTime() - c.lookback_days * 86_400_000);
    const out: CollectionOutput = { items: [], documents: [], notes: [] };
    const seen = new Set<string>();
    for (const kw of c.keywords) {
      for (let page = 0; page < c.max_pages; page++) {
        const u = new URL(base);
        u.searchParams.set('postedFrom', usDate(from)); u.searchParams.set('postedTo', usDate(ctx.now));
        u.searchParams.set('title', kw); u.searchParams.set('limit', String(c.limit)); u.searchParams.set('offset', String(page * c.limit));
        const res = await ctx.http.request(u.toString(), { accept: 'application/json', headers: { 'X-Api-Key': ctx.secret }, timeoutMs: c.timeout_ms });
        if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} from ${u.origin}${u.pathname}`), { status: res.status, errorClass: res.status >= 500 ? 'http_5xx' : 'http_4xx' });
        let json: any;
        try { json = JSON.parse(res.body.toString('utf8')); } catch { throw Object.assign(new Error(`not JSON: ${u.origin}${u.pathname}`), { errorClass: 'validation' }); }
        out.documents.push({ url: u.toString(), role: 'response', retrieval: { ...res, notModified: false }, metadataOnly: METADATA_ONLY });
        const rows: any[] = Array.isArray(json?.opportunitiesData) ? json.opportunitiesData : [];
        for (const o of rows) { const x = samNotice(o); if (x && !seen.has(x.key)) { seen.add(x.key); out.items.push(item(x)); } }
        if (rows.length < c.limit) break;
      }
    }
    out.rows_total = out.items.length;
    return out;
  },
};

export const PROCUREMENT_CONNECTORS = [tedConnector, ocdsConnector, usaspendingConnector, samConnector];
for (const c of PROCUREMENT_CONNECTORS) registerConnector(c);
