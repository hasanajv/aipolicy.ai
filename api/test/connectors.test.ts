// M4.3 (connector interface, generic connectors, free-public-sources guard) and M4.4 (raw document storage,
// versions by checksum, text extraction, language detection, storage report). No network: fake fetchers.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import type { Db } from '../src/db.js';
import { collectSource, connectorFor, loadSource, NotCollectableError, refusal, submitDocument } from '../src/modules/connectors/registry.js';
import { COLLECT_SOURCE, scheduleDueCollections } from '../src/jobs/collect.js';
import { runRegisteredQueue } from '../src/modules/jobs/registry.js';
import { storagePolicy, storageReport, rawPath, sha256 } from '../src/modules/documents/store.js';
import { detectLanguage } from '../src/modules/documents/language.js';
import { extractDocument, kindOf } from '../src/modules/documents/extract.js';

let root = '';
const prevRoot = process.env.HUB_STORAGE_DIR;
beforeAll(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'aip-docs-')); process.env.HUB_STORAGE_DIR = root; });
afterAll(() => { if (prevRoot === undefined) delete process.env.HUB_STORAGE_DIR; else process.env.HUB_STORAGE_DIR = prevRoot; fs.rmSync(root, { recursive: true, force: true }); });

type Src = Partial<Record<string, unknown>> & { id: string; connector: string };
async function addSource(db: Db, s: Src) {
  const v = { name: `Source ${s.id}`, category: 'government', authority_tier: 1, authority_basis: 'manual', origin: 'registry', added_by: 'test', collection: 'automatic', access: 'public', enabled: true, datasets: ['enforcement'], connector_config: {}, ...s };
  const keys = Object.keys(v);
  await db.query(`INSERT INTO src_sources (${keys.join(', ')}) VALUES (${keys.map((k, i) => (k === 'connector_config' ? `$${i + 1}::jsonb` : `$${i + 1}`)).join(', ')})`,
    keys.map((k) => (k === 'connector_config' ? JSON.stringify((v as any)[k]) : (v as any)[k])));
}
/** A fake web: a map of address → response factory; robots.txt allows everything unless given. Counts requests. */
function web(routes: Record<string, (init: RequestInit) => Response>) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetcher = async (url: string, init: RequestInit) => {
    calls.push({ url, headers: (init.headers ?? {}) as Record<string, string> });
    const r = routes[url] ?? (url.endsWith('/robots.txt') ? () => new Response('User-agent: *\nAllow: /') : () => new Response('not here', { status: 404 }));
    return r(init);
  };
  return { fetcher, calls };
}
const csvBody = (n: number, extra = '') => ['id;title;link;date', ...Array.from({ length: n }, (_, i) => `${i + 1};Contract ${i + 1}${extra};/notice/${i + 1};2026-11-${String((i % 28) + 1).padStart(2, '0')}`)].join('\n');
const opts = (fetcher: any) => ({ fetcher, root, gapMs: 0, retryDelayMs: 1 });

describe('connectors: free public sources only', () => {
  it('refuses paid, not-collected and manual sources before any request', async () => {
    const { db } = await setup();
    const { fetcher, calls } = web({});
    await addSource(db, { id: 'paid', connector: 'csv', data_url: 'https://paid.example/x.csv', access: 'not_collected_paid', enabled: false, collection: 'none' });
    await addSource(db, { id: 'terms', connector: 'rss', feed_url: 'https://t.example/feed', access: 'not_collected_terms', enabled: false });
    await addSource(db, { id: 'none', connector: 'rss', feed_url: 'https://n.example/feed', collection: 'none' });
    await addSource(db, { id: 'hand', connector: 'manual', collection: 'manual' });
    for (const id of ['paid', 'terms', 'none', 'hand']) await expect(collectSource(db, id, opts(fetcher))).rejects.toBeInstanceOf(NotCollectableError);
    expect(refusal({ access: 'not_collected_paid', collection: 'none', connector: 'csv' })).toMatch(/paid access/);
    expect(calls).toEqual([]);
    expect((await db.query(`SELECT count(*)::int AS n FROM src_attempts`)).rows[0]).toEqual({ n: 0 });
    // through the queue: a permanent error (dead letter), never retried
    await COLLECT_SOURCE.enqueue(db, { source_id: 'paid' });
    await runRegisteredQueue(db, { fetcher }, { types: ['collect_source'], maxJobs: 1 });
    expect((await db.query<any>(`SELECT status, dead_at IS NOT NULL AS dead, last_error_class FROM intel_jobs WHERE type = 'collect_source'`)).rows[0]).toEqual({ status: 'failed', dead: true, last_error_class: 'validation' });
  });

  it('picks a dataset connector for the sources it claims, else the generic one of the method', async () => {
    const { db } = await setup();
    await addSource(db, { id: 'g-csv', connector: 'csv', data_url: 'https://d.example/a.csv' });
    await addSource(db, { id: 'reg-nl', connector: 'csv', origin: 'algo_sources', legacy_table: 'algo_sources', legacy_id: 'nl-algoritmeregister', datasets: ['algorithm-register'] });
    await addSource(db, { id: 'im-x', connector: 'rss', origin: 'im_feeds', legacy_table: 'im_feeds', legacy_id: 'x', datasets: ['incident-map'] });
    await addSource(db, { id: 'news-x', connector: 'rss', origin: 'news_sources', legacy_table: 'news_sources', legacy_id: 'x', datasets: ['news'] });
    await addSource(db, { id: 'odd', connector: 'browser' });
    expect(connectorFor((await loadSource(db, 'g-csv'))!)?.id).toBe('generic-dataset');
    expect(connectorFor((await loadSource(db, 'reg-nl'))!)?.id).toBe('register-adapter');
    expect(connectorFor((await loadSource(db, 'im-x'))!)?.id).toBe('incident-feed');
    expect(connectorFor((await loadSource(db, 'news-x'))!)?.id).toBe('news-source');
    expect(connectorFor((await loadSource(db, 'odd'))!)).toBeNull();
  });
});

describe('generic connectors: collected by configuration', () => {
  it('CSV with a field mapping: rows → items; stored once by checksum; a new version only when the content changes; half-rows guard', async () => {
    const { db } = await setup();
    let body = csvBody(12);
    const { fetcher, calls } = web({ 'https://tenders.example/data.csv': () => new Response(body, { headers: { 'content-type': 'text/csv; charset=utf-8', etag: '"a"' } }) });
    await addSource(db, { id: 'fr-tenders', connector: 'csv', data_url: 'https://tenders.example/data.csv', licence: 'Licence Ouverte / Etalab 2.0',
      connector_config: { mapping: { key: 'id', title: 'title', url: 'link', published: 'date', notice: 'id' } } });
    const r1 = await collectSource(db, 'fr-tenders', opts(fetcher));
    expect(r1).toMatchObject({ ok: true, connector: 'generic-dataset', items: 12, rows_total: 12, documents: 1, new_documents: 1, changed: 1, raw_stored: 1, metadata_only: 0 });
    expect(r1.sample[0]).toEqual({ url: 'https://tenders.example/notice/1', title: 'Contract 1', published: '2026-11-01', summary: null, key: '1', fields: { notice: '1' } });
    const hash = sha256(Buffer.from(body));
    expect(fs.readFileSync(path.join(root, rawPath(hash)), 'utf8')).toBe(body);
    const v = (await db.query<any>(`SELECT v.version_no, v.storage_policy, v.storage_basis, v.storage_path, v.text_path, v.checksum_sha256, v.mime, v.http_status, v.etag, v.rows_extracted, v.request_url,
        v.connector, v.http_headers->>'content-type' AS ct, d.collection_method, d.source_id, d.content_versions FROM doc_versions v JOIN doc_documents d ON d.id = v.document_id`)).rows;
    expect(v).toEqual([{ version_no: 1, storage_policy: 'raw_stored', storage_basis: 'licence: Licence Ouverte / Etalab 2.0', storage_path: rawPath(hash), text_path: `text/${hash}.txt`, checksum_sha256: hash, mime: 'text/csv',
      http_status: 200, etag: '"a"', rows_extracted: 12, request_url: 'https://tenders.example/data.csv', connector: 'csv', ct: 'text/csv; charset=utf-8', collection_method: 'connector', source_id: 'fr-tenders', content_versions: 1 }]);
    // the same content again: no new version, no second file
    const r2 = await collectSource(db, 'fr-tenders', opts(fetcher));
    expect(r2).toMatchObject({ ok: true, changed: 0, unchanged: 1, new_documents: 0 });
    expect((await db.query(`SELECT count(*)::int AS n FROM doc_versions`)).rows[0]).toEqual({ n: 1 });
    expect((await db.query(`SELECT count(*)::int AS n FROM doc_raw_files`)).rows[0]).toEqual({ n: 1 });
    // changed content: version 2, the previous version kept
    body = csvBody(13);
    expect(await collectSource(db, 'fr-tenders', opts(fetcher))).toMatchObject({ ok: true, changed: 1, items: 13 });
    expect((await db.query<any>(`SELECT version_no FROM doc_versions ORDER BY version_no`)).rows.map((x) => x.version_no)).toEqual([1, 2]);
    // a format change that loses most rows: refused, recorded, nothing used
    body = csvBody(3);
    const bad = await collectSource(db, 'fr-tenders', opts(fetcher));
    expect(bad).toMatchObject({ ok: false, error_class: 'validation' });
    expect(bad.error).toMatch(/fewer than half of the 13/);
    const attempts = (await db.query<any>(`SELECT ok, found, new_docs, changed, error_class FROM src_attempts WHERE source_id = 'fr-tenders' ORDER BY id`)).rows;
    expect(attempts).toEqual([{ ok: true, found: 12, new_docs: 1, changed: 1, error_class: null }, { ok: true, found: 12, new_docs: 0, changed: 0, error_class: null },
      { ok: true, found: 13, new_docs: 0, changed: 1, error_class: null }, { ok: false, found: null, new_docs: 0, changed: 1, error_class: 'validation' }]);
    expect((await db.query<any>(`SELECT last_status, consecutive_failures, attempts_total, failures_total, reliability FROM src_sources WHERE id = 'fr-tenders'`)).rows[0])
      .toEqual({ last_status: 'validation', consecutive_failures: 1, attempts_total: 4, failures_total: 1, reliability: 0.75 });
    expect(calls.filter((c) => c.url.endsWith('/robots.txt'))).toHaveLength(4);   // one client per collection: robots.txt read each time
  });

  it('licence unknown: metadata and checksum only (no copy, no text), language still detected', async () => {
    const { db } = await setup();
    const html = `<html lang="de"><head><title>Pressemitteilung</title></head><body><main><h1>Die Behörde veröffentlicht Leitlinien</h1><p>Die Datenschutzbehörde hat heute neue Leitlinien zur Nutzung von künstlicher Intelligenz in der öffentlichen Verwaltung veröffentlicht. Die Leitlinien gelten für alle Behörden des Bundes und der Länder.</p></main></body></html>`;
    const { fetcher } = web({ 'https://dpa.example.de/presse/1': () => new Response(html, { headers: { 'content-type': 'text/html' } }) });
    await addSource(db, { id: 'de-dpa', connector: 'html_page', website: 'https://dpa.example.de/presse/1' });
    expect(await collectSource(db, 'de-dpa', opts(fetcher))).toMatchObject({ ok: true, metadata_only: 1, raw_stored: 0 });
    const v = (await db.query<any>(`SELECT storage_policy, storage_basis, storage_path, text_path, checksum_sha256, language, language_method, page_title, extraction_status FROM doc_versions`)).rows[0];
    expect(v).toEqual({ storage_policy: 'metadata_only', storage_basis: 'licence and terms unknown', storage_path: null, text_path: null, checksum_sha256: sha256(Buffer.from(html)),
      language: 'de', language_method: 'franc 6.2.0', page_title: 'Pressemitteilung', extraction_status: 'ok (text not stored)' });
    expect(fs.existsSync(path.join(root, 'raw', v.checksum_sha256.slice(0, 2), v.checksum_sha256))).toBe(false);
    expect((await db.query(`SELECT count(*)::int AS n FROM doc_raw_files`)).rows[0]).toEqual({ n: 0 });
  });

  it('RSS with conditional requests: a 304 is read from the stored copy; listed pages fetched as documents when asked', async () => {
    const { db } = await setup();
    const feed = `<?xml version="1.0"?><rss><channel><title>Notices</title><item><title>Ministry publishes AI procurement guidance</title><link>https://min.example/n/1</link><pubDate>Mon, 16 Nov 2026 10:00:00 GMT</pubDate><description>Guidance for buyers.</description></item>
      <item><title>Second notice about algorithms</title><link>https://min.example/n/2</link><pubDate>Tue, 17 Nov 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
    const { fetcher, calls } = web({
      'https://min.example/feed.xml': (init) => ((init.headers as any)['If-None-Match'] === '"f1"' ? new Response(null, { status: 304 }) : new Response(feed, { headers: { 'content-type': 'application/rss+xml', etag: '"f1"' } })),
      'https://min.example/n/1': () => new Response('<html><body><p>Guidance text that is long enough to be a paragraph of a public notice page.</p></body></html>', { headers: { 'content-type': 'text/html' } }),
      'https://min.example/n/2': () => new Response('gone', { status: 410 }),
    });
    await addSource(db, { id: 'min-feed', connector: 'rss', feed_url: 'https://min.example/feed.xml', terms_note: 'Re-use is free under the open data policy.', connector_config: { fetch_items: true } });
    const r1 = await collectSource(db, 'min-feed', opts(fetcher));
    expect(r1).toMatchObject({ ok: true, items: 2, documents: 2, raw_stored: 2 });
    expect(r1.notes.some((n) => /n\/2: HTTP 410/.test(n))).toBe(true);
    expect(r1.sample.map((i) => i.title)).toEqual(['Ministry publishes AI procurement guidance', 'Second notice about algorithms']);
    const r2 = await collectSource(db, 'min-feed', opts(fetcher));
    expect(r2).toMatchObject({ ok: true, items: 2, not_modified: 1 });
    expect(calls.filter((c) => c.url === 'https://min.example/feed.xml').map((c) => c.headers['If-None-Match'] ?? null)).toEqual([null, '"f1"']);
    expect((await db.query<any>(`SELECT content_versions, last_retrieved_at IS NOT NULL AS seen FROM doc_documents WHERE url = 'https://min.example/feed.xml'`)).rows[0]).toEqual({ content_versions: 1, seen: true });
  });

  it('JSON API with rowsPath, mapping and pagination; XLSX dataset by sheet; search endpoint with {query}', async () => {
    const { db } = await setup();
    const pageOf = (p: number) => JSON.stringify({ meta: { page: p }, data: { results: p <= 2 ? [{ ref: `T-${p}a`, name: { en: `Tender ${p}a` }, url: `https://api.example/t/${p}a` }, { ref: `T-${p}b`, name: { en: `Tender ${p}b` } }] : [] } });
    const ExcelJS = (await import('exceljs')).default;
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet('Notes').addRow(['ignore me']);
    const ws = wb.addWorksheet('Register');
    ws.addRow(['System', 'Body', 'Link']); ws.addRow(['Chatbot', 'City of Example', 'https://x.example/1']); ws.addRow(['Risk scoring', 'Tax office', 'https://x.example/2']);
    const xlsx = Buffer.from(await wb.xlsx.writeBuffer());
    const { fetcher } = web({
      'https://api.example/v1/tenders?q=ai&page=1': () => new Response(pageOf(1), { headers: { 'content-type': 'application/json' } }),
      'https://api.example/v1/tenders?q=ai&page=2': () => new Response(pageOf(2), { headers: { 'content-type': 'application/json' } }),
      'https://api.example/v1/tenders?q=ai&page=3': () => new Response(pageOf(3), { headers: { 'content-type': 'application/json' } }),
      'https://x.example/register.xlsx': () => new Response(xlsx, { headers: { 'content-type': 'application/octet-stream' } }),
      'https://search.example/api?q=artificial%20intelligence': () => new Response(JSON.stringify({ hits: [{ title: 'AI act guidance', link: 'https://search.example/doc/9' }] }), { headers: { 'content-type': 'application/json' } }),
    });
    await addSource(db, { id: 'api', connector: 'api_json', api_url: 'https://api.example/v1/tenders', licence: 'CC BY 4.0',
      connector_config: { params: { q: 'ai' }, pagination: { param: 'page', start: 1, max_pages: 5 }, rowsPath: 'data.results', mapping: { key: 'ref', title: ['name.en', 'name'], url: 'url' } } });
    const a = await collectSource(db, 'api', opts(fetcher));
    expect(a).toMatchObject({ ok: true, items: 4, documents: 3 });
    expect(a.sample.map((i) => [i.key, i.title, i.url])).toEqual([['T-1a', 'Tender 1a', 'https://api.example/t/1a'], ['T-1b', 'Tender 1b', null], ['T-2a', 'Tender 2a', 'https://api.example/t/2a'], ['T-2b', 'Tender 2b', null]]);
    await addSource(db, { id: 'xl', connector: 'xlsx', data_url: 'https://x.example/register.xlsx', raw_storage: 'permitted', connector_config: { sheet: 'Register', mapping: { title: 'System', url: 'Link', body: 'Body' } } });
    const x = await collectSource(db, 'xl', opts(fetcher));
    expect(x).toMatchObject({ ok: true, items: 2, raw_stored: 1 });
    expect(x.sample).toEqual([{ url: 'https://x.example/1', title: 'Chatbot', published: null, summary: null, key: null, fields: { body: 'City of Example' } },
      { url: 'https://x.example/2', title: 'Risk scoring', published: null, summary: null, key: null, fields: { body: 'Tax office' } }]);
    await addSource(db, { id: 'srch', connector: 'search_api', connector_config: { url: 'https://search.example/api?q={query}', queries: ['artificial intelligence'], rowsPath: 'hits' } });
    expect((await collectSource(db, 'srch', opts(fetcher))).sample).toEqual([{ url: 'https://search.example/doc/9', title: 'AI act guidance', published: null, summary: null, key: null, fields: { title: 'AI act guidance', link: 'https://search.example/doc/9', query: 'artificial intelligence' } }]);
    // a bad configuration is a validation failure, recorded, without a request
    await addSource(db, { id: 'badcfg', connector: 'csv', data_url: 'https://x.example/a.csv', connector_config: { max_items: -1 } });
    expect(await collectSource(db, 'badcfg', opts(fetcher))).toMatchObject({ ok: false, error_class: 'validation' });
    await addSource(db, { id: 'keyed', connector: 'api_json', api_url: 'https://api.example/v1/tenders', auth_secret_name: 'EXAMPLE_KEY' });
    expect((await collectSource(db, 'keyed', opts(fetcher))).error).toMatch(/needs a key/);
  });

  it('HTML listing and PDF index: links filtered; robots.txt refusal recorded as such', async () => {
    const { db } = await setup();
    const listing = `<html><body><a href="/decisions/2026/ai-decision-one">Decision on automated credit scoring by the authority</a><a href="/about">About us and our mission statement page</a>
      <a href="/files/report.pdf">Annual report on algorithms (PDF)</a><a href="https://other.example/x/y">An external link with a long enough text</a></body></html>`;
    const { fetcher } = web({
      'https://auth.example/decisions': () => new Response(listing, { headers: { 'content-type': 'text/html' } }),
      'https://auth.example/files/report.pdf': () => new Response(minimalPdf('Annual report on the use of algorithms by public bodies in the year 2026.') as BodyInit, { headers: { 'content-type': 'application/pdf' } }),
      'https://closed.example/robots.txt': () => new Response('', { status: 403 }),
    });
    await addSource(db, { id: 'listing', connector: 'html_listing', website: 'https://auth.example/decisions' });
    expect((await collectSource(db, 'listing', opts(fetcher))).sample.map((i) => i.url)).toEqual(['https://auth.example/decisions/2026/ai-decision-one', 'https://auth.example/files/report.pdf']);
    await addSource(db, { id: 'pdfs', connector: 'pdf_index', website: 'https://auth.example/decisions', licence: 'Public domain' });
    const p = await collectSource(db, 'pdfs', opts(fetcher));
    expect(p).toMatchObject({ ok: true, items: 1, documents: 2 });
    const pdfV = (await db.query<any>(`SELECT v.mime, v.extraction_method, v.extraction_status, v.language, v.text_path FROM doc_versions v JOIN doc_documents d ON d.id = v.document_id WHERE d.url LIKE '%.pdf'`)).rows[0];
    expect(pdfV).toMatchObject({ mime: 'application/pdf', extraction_method: 'unpdf', language: 'en' });
    expect(fs.readFileSync(path.join(root, pdfV.text_path), 'utf8')).toMatch(/Annual report on the use of algorithms/);
    await addSource(db, { id: 'closed', connector: 'html_page', website: 'https://closed.example/page' });
    expect(await collectSource(db, 'closed', opts(fetcher))).toMatchObject({ ok: false, error_class: 'robots' });
  });
});

describe('dataset connectors through the interface', () => {
  it('the Incident Map feed connector applies the intake keyword rules and stores the feed; no candidate is created', async () => {
    const { db } = await setup();
    const now = new Date();
    const rss = `<rss><channel><item><title>Regulator fines company over facial recognition algorithm</title><link>https://dpa.example.fr/d/1</link><pubDate>${now.toUTCString()}</pubDate></item>
      <item><title>Office closed on Monday</title><link>https://dpa.example.fr/d/2</link><pubDate>${now.toUTCString()}</pubDate></item></channel></rss>`;
    const { fetcher } = web({ 'https://dpa.example.fr/rss': () => new Response(rss, { headers: { 'content-type': 'application/rss+xml' } }) });
    await addSource(db, { id: 'fr-dpa', connector: 'rss', feed_url: 'https://dpa.example.fr/rss', origin: 'im_feeds', legacy_table: 'im_feeds', legacy_id: 'fr-dpa', datasets: ['incident-map'], connector_config: { kind: 'rss' } });
    const r = await collectSource(db, 'fr-dpa', opts(fetcher));
    expect(r).toMatchObject({ ok: true, connector: 'incident-feed', items: 1, documents: 1 });
    expect(r.sample[0]).toMatchObject({ url: 'https://dpa.example.fr/d/1', fields: { matched_keywords: expect.arrayContaining(['algorithm']) } });
    expect((await db.query(`SELECT count(*)::int AS n FROM im_candidates`)).rows[0]).toEqual({ n: 0 });
    // a legacy-backed source's health stays its collector's (mirrored by sources-sync)
    expect((await db.query<any>(`SELECT attempts_total, last_status FROM src_sources WHERE id = 'fr-dpa'`)).rows[0]).toEqual({ attempts_total: 0, last_status: null });
  });
});

describe('queue, scheduler and admin', () => {
  it('the scheduler queues due registry sources once per hour; the job collects; admin Collect now, storage report and manual submission', async () => {
    const page = '<html><head><title>Notice</title></head><body><main><p>The ministry has opened a public consultation on the use of artificial intelligence in public services.</p></main></body></html>';
    const { fetcher } = web({ 'https://min.example/page': () => new Response(page, { headers: { 'content-type': 'text/html' } }),
      'https://cited.example/doc': () => new Response('<html><body><p>Un document public cité par une fiche, au sujet des algorithmes publics et de leur transparence.</p></body></html>', { headers: { 'content-type': 'text/html' } }) });
    const ctx = await setup({}, { newsFetcher: fetcher as never });
    const { db } = ctx;
    await addSource(db, { id: 'due', connector: 'html_page', website: 'https://min.example/page', licence: 'CC0 1.0' });
    await addSource(db, { id: 'later', connector: 'html_page', website: 'https://min.example/page', next_run_at: new Date(Date.now() + 864e5).toISOString() });
    await addSource(db, { id: 'untrusted', connector: 'html_page', website: 'https://min.example/page', trusted: false });
    await addSource(db, { id: 'off', connector: 'html_page', website: 'https://min.example/page', enabled: false });
    // the registry's own automatic sources (e.g. migration 380's commitment texts) are not part of this test: not due now
    await db.query(`UPDATE src_sources SET next_run_at = now() + interval '1 day' WHERE id NOT IN ('due','later','untrusted','off')`);
    expect(await scheduleDueCollections(db)).toEqual({ due: 1, queued: 1 });
    expect(await scheduleDueCollections(db)).toEqual({ due: 1, queued: 0 });   // idempotent within the hour
    expect(await runRegisteredQueue(db, { fetcher }, { types: ['collect_source'] })).toMatchObject({ jobs: 1, done: { collect_source: 1 } });
    expect((await db.query<any>(`SELECT last_status, next_run_at > now() AS later FROM src_sources WHERE id = 'due'`)).rows[0]).toEqual({ last_status: 'ok', later: true });
    expect(await scheduleDueCollections(db)).toEqual({ due: 0, queued: 0 });
    const admin = await staffCaller(ctx, 'admin');
    const q = await admin('POST', '/sources/later/collect');
    expect(q.status).toBe(200);
    expect(await q.json()).toMatchObject({ queued: true, connector: { id: 'generic-html-page', family: 'html' } });
    await addSource(db, { id: 'paid2', connector: 'html_page', website: 'https://min.example/page', access: 'not_collected_paid', enabled: false });
    expect((await admin('POST', '/sources/paid2/collect')).status).toBe(400);
    const sub = await admin('POST', '/evidence/submit', { url: 'https://cited.example/doc' });
    expect(sub.status).toBe(200);
    expect(await sub.json()).toMatchObject({ changed: true, storage: 'metadata_only', language: 'fr', version_no: 1 });
    expect((await db.query<any>(`SELECT collection_method FROM doc_documents WHERE url = 'https://cited.example/doc'`)).rows[0]).toEqual({ collection_method: 'manual' });
    const rep = await (await admin('GET', '/evidence/storage')).json() as any;
    expect(rep).toMatchObject({ raw: { files: 1 }, versions: { raw_stored: 1, metadata_only: 1, connector: 2 } });
    expect(rep.disk.map((d: any) => d.dir)).toEqual(expect.arrayContaining(['raw']));
    expect(rep.retention).toMatch(/No time limit/);
    expect((await admin('POST', '/evidence/submit', { url: 'http://10.0.0.5/x' })).status).toBe(400);
    const analyst = await staffCaller(ctx, 'advisor');
    expect((await analyst('GET', '/evidence/storage')).status).toBe(403);
  });

  it('the source registry accepts connector settings and raw-storage decisions, and switches on registry sources a generic connector can read', async () => {
    const ctx = await setup();
    const admin = await staffCaller(ctx, 'admin');
    const created = await admin('POST', '/sources', { name: 'Example tender portal', country: 'FR', category: 'procurement_portal', datasets: ['enforcement'], connector: 'csv',
      data_url: 'https://tenders.example/data.csv', licence: 'Licence Ouverte', raw_storage: 'auto', connector_config: { mapping: { title: 'objet' } } });
    expect(created.status).toBe(201);
    const { id } = await created.json() as any;
    expect((await ctx.db.query<any>(`SELECT collection, enabled, connector_config, raw_storage FROM src_sources WHERE id = $1`, [id])).rows[0]).toEqual({ collection: 'automatic', enabled: false, connector_config: { mapping: { title: 'objet' } }, raw_storage: 'auto' });
    expect((await admin('POST', `/sources/${id}/enable`, { enabled: true })).status).toBe(200);
    expect((await admin('PUT', `/sources/${id}`, { connector_config: { rowsPath: 'x', max_items: 0 } })).status).toBe(400);
    expect((await admin('PUT', `/sources/${id}`, { raw_storage: 'metadata_only', connector_config: { delimiter: ';' } })).status).toBe(200);
    expect((await admin('PUT', `/sources/${id}`, { connector: 'browser' })).status).toBe(200);   // no generic connector: collection none, switched off
    expect((await ctx.db.query<any>(`SELECT collection, enabled, raw_storage, connector_config FROM src_sources WHERE id = $1`, [id])).rows[0]).toEqual({ collection: 'none', enabled: false, raw_storage: 'metadata_only', connector_config: { delimiter: ';' } });
    const meta = await (await admin('GET', '/sources/meta')).json() as any;
    expect(meta.configurable_connectors).toEqual(expect.arrayContaining(['rss', 'csv', 'xlsx', 'json', 'xml', 'api_json', 'html_page', 'pdf', 'search_api']));
    expect(meta.raw_storage).toHaveProperty('metadata_only');
  });
});

describe('documents: licence rule, extraction and language', () => {
  it('keeps a copy only when the licence or terms permit it', () => {
    expect(storagePolicy(null).policy).toBe('metadata_only');
    expect(storagePolicy({ licence: null, terms_note: null })).toEqual({ policy: 'metadata_only', basis: 'licence and terms unknown' });
    for (const l of ['CC BY 4.0', 'CC0', 'Open Government Licence v3.0', 'Licence Ouverte 2.0', 'ODbL', 'Public domain (official texts)', 'dl-de/by-2-0']) expect(storagePolicy({ licence: l }).policy).toBe('raw_stored');
    expect(storagePolicy({ licence: '© All rights reserved' }).policy).toBe('metadata_only');
    expect(storagePolicy({ licence: 'CC BY 4.0', terms_note: 'Copies may not be stored or redistributed.' }).policy).toBe('metadata_only');
    expect(storagePolicy({ licence: 'Headlines and links only' }).policy).toBe('metadata_only');
    expect(storagePolicy({ terms_note: 'Reuse is permitted with attribution.' }).policy).toBe('raw_stored');
    expect(storagePolicy({ licence: 'CC BY 4.0', raw_storage: 'metadata_only' }).policy).toBe('metadata_only');
    expect(storagePolicy({ raw_storage: 'permitted' }).policy).toBe('raw_stored');
  });

  it('extracts text from HTML, CSV, JSON and XML, and detects the language without any service', async () => {
    const t = (s: string) => Buffer.from(s);
    expect(kindOf('', 'https://x/a.csv', t('a,b'))).toBe('csv');
    expect(kindOf('application/octet-stream', 'https://x/a', t('%PDF-1.4'))).toBe('pdf');
    expect(kindOf('', 'https://x/feed', t('<?xml version="1.0"?><rss></rss>'))).toBe('xml');
    const csv = await extractDocument(t('name;body\nChatbot;City\nTriage;Hospital'), 'text/csv', 'https://x/a.csv');
    expect(csv).toMatchObject({ kind: 'csv', status: 'ok', rows: [{ name: 'Chatbot', body: 'City' }, { name: 'Triage', body: 'Hospital' }] });
    const json = await extractDocument(t('{"results":[{"a":1},{"a":2}]}'), 'application/json', 'https://x/a.json');
    expect(json.rows).toEqual([{ a: 1 }, { a: 2 }]);
    const xml = await extractDocument(t('<?xml version="1.0"?><list xml:lang="nl"><entry><naam>Algoritme A</naam></entry><entry><naam>Algoritme B</naam></entry></list>'), 'application/xml', 'https://x/a.xml', { rowsPath: 'list.entry' });
    expect(xml).toMatchObject({ kind: 'xml', rows: [{ naam: 'Algoritme A' }, { naam: 'Algoritme B' }], declaredLanguage: 'nl' });
    expect(detectLanguage('La Commission a présenté aujourd\'hui une proposition de règlement sur l\'intelligence artificielle afin de protéger les droits fondamentaux.')).toMatchObject({ language: 'fr', method: 'franc 6.2.0' });
    expect(detectLanguage('Komisja przedstawiła dziś wniosek dotyczący rozporządzenia w sprawie sztucznej inteligencji, aby chronić prawa podstawowe obywateli.').language).toBe('pl');
    expect(detectLanguage('Η Επιτροπή παρουσίασε σήμερα πρόταση κανονισμού για την τεχνητή νοημοσύνη με σκοπό την προστασία των θεμελιωδών δικαιωμάτων.').language).toBe('el');
    expect(detectLanguage('人工智能法草案已提交全国人大常委会审议，草案规定了高风险系统的义务和监督要求。').language).toBe('zh');
    expect(detectLanguage('Short.', 'mt-MT')).toEqual({ language: 'mt', confidence: null, method: 'declared by the document' });
    expect(detectLanguage('')).toEqual({ language: null, confidence: null, method: null });
  });
});

/** A one-page PDF with a text layer (Helvetica, one line), built with correct cross-reference offsets. */
function minimalPdf(line: string): Buffer {
  const stream = `BT /F1 12 Tf 40 700 Td (${line.replace(/[()\\]/g, '\\$&')}) Tj ET`;
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

describe('storage report', () => {
  it('reports an empty store honestly', async () => {
    const { db } = await setup();
    const r = await storageReport(db, fs.mkdtempSync(path.join(os.tmpdir(), 'aip-empty-')));
    expect(r).toMatchObject({ raw: { files: 0, bytes: '0' }, versions: { connector: 0 }, by_source: [], disk: [] });
    expect(await submitDocument(db, { url: 'https://gone.nxdomain-test/x', actor: 't' }).catch((e) => e.message)).toMatch(/could not be resolved|refused/);
  });
});
