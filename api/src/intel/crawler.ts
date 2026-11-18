// The Intelligence Hub crawler: one job = one source.
//
//   1. list     candidate URLs by the source's crawl method — feed, public API or search, XML sitemap (from the source or its
//               robots.txt), listing page (links), document repository (PDF links), or a JavaScript page (optional browser)
//   2. filter   keep what is likely about AI governance: multilingual AI terms in the title, link text or address, or the
//               source's include patterns; sources that publish only on AI keep everything
//   3. fetch    incremental: unchanged documents (ETag / Last-Modified / same text hash) are not processed again;
//               a changed document keeps its previous text as a version and is processed again (change detection)
//   4. dedupe   the same text under another address is marked as a duplicate of the first copy
//   5. queue    each new or changed document gets a processing job (AI extraction → verification queue)
//   6. learn    official sites cited by the documents become source suggestions for administrators (source discovery)
//
// Every run updates the source's health (last success, failures, robots status) and writes a crawl event.
import type { Db } from '../db.js';
import type { Fetcher } from '../news/ingest.js';
import { parseFeed, requestFor, parseApi } from '../news/ingest.js';
import { findFeeds } from '../news/web.js';
import { fetchDoc, extract, canonical, domainOf, parseSitemap, robotsCheck, sha256, isPdf, isBoilerplate } from './fetch.js';
import { mentionsAi, gradeOf } from './taxonomy.js';
import { enqueue, log, isCancelled, type Job } from './queue.js';
import { recordSuggestion } from '../modules/discovery/suggestions.js';

interface Source {
  id: string; name: string; homepage: string; kind: string | null; feed_url: string | null; query: string | null; jurisdiction: string | null; country: string | null;
  ai_only: boolean; etag: string | null; last_modified: string | null; newsroom_url: string | null; discover: boolean; category: string | null; tier: number;
  crawl_method: string; start_urls: string[]; include_patterns: string[]; last_success_at: string | null; grade: string | null;
}
interface Candidate { url: string; title: string; published?: string | null; via: string; text?: string }

const LIMIT = { incremental: 40, full: 300 };
const OFFICIAL_DOMAIN = /(\.gov(\.[a-z]{2})?$|\.gouv\.[a-z]{2}$|\.gob\.[a-z]{2}$|\.go\.[a-z]{2}$|\.gc\.ca$|\.admin\.ch$|\.europa\.eu$|\.bund\.de$|\.gv\.at$|\.parliament\.|parlament|parliament|assembly|congress|senate|\.govt\.nz$|\.gov\.uk$|\.public\.lu$|\.overheid\.nl$|\.riigikogu\.ee$|legislation|gazette|\.int$)/i;
const isDate = (s: string | null | undefined) => !!s && /^\d{4}-\d{2}-\d{2}/.test(s);

async function list(db: Db, src: Source, job: Job, fetcher: Fetcher, persist = true): Promise<{ items: Candidate[]; note: string }> {
  let method = src.crawl_method || 'feed';
  if (method === 'feed' || method === 'api' || method === 'search') {
    let s = src;
    if (method === 'feed' && !s.feed_url) {
      // Feed autodiscovery on the newsroom page; remembered for next time.
      const page = s.newsroom_url || s.homepage;
      const f = await fetchDoc(page, fetcher);
      if (f.body) {
        const feeds = findFeeds(f.body.toString('utf8'), f.finalUrl);
        if (feeds[0]) { if (persist) await db.query(`UPDATE news_sources SET feed_url = $2, kind = 'rss', feed_found_at = now() WHERE id = $1`, [s.id, feeds[0]]); s = { ...s, feed_url: feeds[0], kind: 'rss' }; }
        else {
          // No feed: read the newsroom page as a listing from now on.
          if (persist) await db.query(`UPDATE news_sources SET crawl_method = 'html_listing', start_urls = CASE WHEN cardinality(start_urls) = 0 THEN ARRAY[$2] ELSE start_urls END WHERE id = $1`, [s.id, page]);
          const r = await list(db, { ...s, crawl_method: 'html_listing', start_urls: s.start_urls.length ? s.start_urls : [page] }, job, fetcher, persist);
          return { items: r.items, note: `No feed on the newsroom page; read it as a listing page instead. ${r.note}` };
        }
      } else return { items: [], note: `Newsroom page not readable (${f.blocked ?? f.status}).` };
    }
    const url = requestFor({ ...s, kind: method === 'feed' ? 'rss' : s.kind ?? 'rss' } as any);
    if (!url) return { items: [], note: 'No feed, API or query configured.' };
    const f = await fetchDoc(url, fetcher, { etag: job.mode === 'full' ? null : s.etag, lastModified: job.mode === 'full' ? null : s.last_modified, accept: 'application/rss+xml,application/atom+xml,application/xml,application/json;q=0.9,*/*;q=0.5' });
    if (f.notModified) return { items: [], note: 'Feed unchanged since last crawl (304).' };
    if (!f.body) throw new Error(f.blocked ? `blocked (${f.blocked})` : `HTTP ${f.status}`);
    if (persist) await db.query('UPDATE news_sources SET etag = $2, last_modified = $3 WHERE id = $1', [s.id, f.etag, f.lastModified]);
    const body = f.body.toString('utf8');
    const items = (s.kind && ['gdelt', 'federal_register'].includes(s.kind) ? parseApi(s.kind, body) : parseFeed(body, url))
      .map((i) => ({ url: i.url, title: i.title, published: i.published.toISOString().slice(0, 10), via: method, text: i.summary }));
    return { items, note: `${items.length} entries in the ${method === 'feed' ? 'feed' : 'API response'}` };
  }
  if (method === 'sitemap') {
    let maps = src.start_urls.filter((u) => /sitemap|\.xml/i.test(u));
    if (!maps.length) maps = (await robotsCheck(src.homepage, fetcher)).sitemaps;
    if (!maps.length) maps = [new URL('/sitemap.xml', src.homepage).toString()];
    const out: Candidate[] = [];
    const since = job.mode === 'incremental' && src.last_success_at ? new Date(src.last_success_at).getTime() - 86_400_000 : 0;
    for (const m of maps.slice(0, 3)) {
      const f = await fetchDoc(m, fetcher, { accept: 'application/xml,text/xml' });
      if (!f.body) { await log(db, job.id, 'warn', `Sitemap ${m}: ${f.blocked ?? f.status}`); continue; }
      let entries = parseSitemap(f.body.toString('utf8'));
      if (entries[0]?.index) {   // a sitemap index: read the most recently changed child sitemaps
        const kids = entries.sort((a, b) => (b.lastmod ?? '').localeCompare(a.lastmod ?? '')).slice(0, 4);
        entries = [];
        for (const k of kids) { const g = await fetchDoc(k.url, fetcher, { accept: 'application/xml' }); if (g.body) entries.push(...parseSitemap(g.body.toString('utf8'))); }
      }
      for (const e of entries) if (!since || !e.lastmod || new Date(e.lastmod).getTime() >= since) out.push({ url: e.url, title: decodeURIComponent(e.url.split('/').filter(Boolean).pop() ?? '').replace(/[-_]+/g, ' '), published: e.lastmod?.slice(0, 10) ?? null, via: 'sitemap' });
    }
    return { items: out, note: `${out.length} sitemap entries${since ? ' changed since the last crawl' : ''}` };
  }
  if (method === 'html_listing' || method === 'pdf_index' || method === 'browser') {
    const pages = src.start_urls.length ? src.start_urls : [src.newsroom_url || src.homepage];
    const out: Candidate[] = [];
    for (const p of pages.slice(0, 10)) {
      let html: string | null = null, base = p;
      if (method === 'browser') html = await renderWithBrowser(p, fetcher);
      else { const f = await fetchDoc(p, fetcher); if (f.body) { html = f.body.toString('utf8'); base = f.finalUrl; } else await log(db, job.id, 'warn', `Listing ${p}: ${f.blocked ?? f.status}`); }
      if (!html) continue;
      const ex = await extract({ url: p, finalUrl: base, status: 200, notModified: false, mime: 'text/html', bytes: html.length, body: Buffer.from(html), etag: null, lastModified: null });
      if (method !== 'pdf_index' && mentionsAi(`${ex.title} ${ex.text.slice(0, 3000)}`)) out.push({ url: base, title: ex.title, via: 'start' });
      const home = domainOf(base);
      for (const l of ex.links) {
        if (isBoilerplate(l.url)) continue;
        const sameSite = domainOf(l.url) === home || domainOf(l.url).endsWith('.' + home);
        if (!sameSite && !(method === 'pdf_index' && isPdf('', l.url))) continue;
        if (method === 'pdf_index' && !isPdf('', l.url)) continue;
        out.push({ url: l.url, title: l.text, via: 'link' });
      }
    }
    return { items: out, note: `${out.length} links on ${pages.length} listing page(s)` };
  }
  return { items: [], note: `Unknown crawl method "${method}"` };
}

/** Optional: render a JavaScript-only page with Playwright when it is installed (it is not a dependency). */
async function renderWithBrowser(url: string, fetcher: Fetcher): Promise<string | null> {
  if (!(await robotsCheck(url, fetcher)).allowed) return null;
  let pw: any;
  try { pw = await import(/* @vite-ignore */ 'playwright' as string); } catch { throw new Error('crawl method "browser" needs Playwright installed on the worker'); }
  const b = await pw.chromium.launch();
  try { const p = await b.newPage({ userAgent: 'aipolicy-intelligence-hub/1.0' }); await p.goto(url, { waitUntil: 'networkidle', timeout: 30_000 }); return await p.content(); } finally { await b.close(); }
}

function keep(src: Source, c: Candidate): boolean {
  if (src.include_patterns.length) {
    const hit = src.include_patterns.some((p) => { try { return new RegExp(p, 'i').test(c.url); } catch { return c.url.includes(p); } });
    if (hit) return true;
  }
  // A feed or API from a source that publishes only on AI is taken whole; links on a page must mention AI themselves.
  if (src.ai_only && !['html_listing', 'pdf_index', 'browser', 'sitemap'].includes(src.crawl_method)) return true;
  if (c.via === 'link' && isBoilerplate(c.url)) return false;
  return mentionsAi(`${c.title} ${c.text ?? ''} ${decodeURIComponent(c.url).replace(/[-_/]+/g, ' ')}`);
}

export async function crawlSource(db: Db, job: Job, fetcher: Fetcher = fetch) {
  const src = (await db.query<Source>(`SELECT id, name, homepage, kind, feed_url, query, jurisdiction, country, ai_only, etag, last_modified, newsroom_url, discover, category, tier,
      crawl_method, start_urls, include_patterns, last_success_at, grade FROM news_sources WHERE id = $1 AND deleted_at IS NULL`, [job.source_id])).rows[0];
  if (!src) throw new Error('source not found');
  const stats = { listed: 0, candidates: 0, retrieved: 0, new: 0, changed: 0, unchanged: 0, duplicates: 0, blocked: 0, errors: 0, suggestions: 0 };
  const robots = await robotsCheck(src.homepage, fetcher);
  await db.query('UPDATE news_sources SET robots_status = $2, robots_checked_at = now() WHERE id = $1', [src.id, robots.status]);
  const grade = src.grade || gradeOf(src.category, src.tier);
  const countries = (await db.query<{ country: string }>('SELECT country FROM intel_source_countries WHERE source_id = $1', [src.id])).rows.map((r) => r.country);
  const country = src.country && /^([A-Z]{2}|EU|INT)$/.test(src.country) ? src.country : countries.length === 1 ? countries[0]! : null;
  try {
    const { items, note } = await list(db, src, job, fetcher);
    stats.listed = items.length;
    await log(db, job.id, 'info', `${src.name}: ${note}`);
    const seen = new Set<string>();
    const cands = items.map((c) => ({ ...c, url: canonical(c.url) ?? '' })).filter((c) => c.url && !seen.has(c.url) && seen.add(c.url) && keep(src, c));
    stats.candidates = cands.length;
    const officialLinks = new Map<string, { url: string; text: string; page?: string }>();
    for (const c of cands.slice(0, LIMIT[job.mode])) {
      if (await isCancelled(db, job.id)) { await log(db, job.id, 'warn', 'Cancelled by an administrator'); break; }
      const existing = (await db.query<{ id: string; content_hash: string | null; etag: string | null; last_modified: string | null; fetched_at: string | null; text: string | null; state: string }>(
        'SELECT id, content_hash, etag, last_modified, fetched_at, text, state FROM intel_documents WHERE canonical_url = $1', [c.url])).rows[0];
      // Incremental: a document fetched in the last day is not fetched again.
      if (existing && job.mode === 'incremental' && existing.fetched_at && Date.now() - new Date(existing.fetched_at).getTime() < 86_400_000) { stats.unchanged++; continue; }
      try {
        const f = await fetchDoc(c.url, fetcher, { etag: existing?.etag, lastModified: existing?.last_modified });
        if (f.blocked) { stats.blocked++; if (!existing) await db.query(`INSERT INTO intel_documents (source_id, url, canonical_url, title, state, error, discovered_via, country, grade, http_status)
            VALUES ($1,$2,$3,$4,'failed',$5,$6,$7,$8,$9) ON CONFLICT (canonical_url) DO NOTHING`, [src.id, c.url, c.url, c.title.slice(0, 500), `blocked: ${f.blocked}`, c.via, country, grade, f.status]); continue; }
        if (f.notModified) { stats.unchanged++; await db.query('UPDATE intel_documents SET fetched_at = now() WHERE id = $1', [existing!.id]); continue; }
        if (!f.body) { stats.errors++; continue; }
        stats.retrieved++;
        const ex = await extract(f);
        const text = ex.text || c.text || '';
        const hash = sha256(text.replace(/\s+/g, ' ').trim());
        for (const l of ex.links) {
          const d = domainOf(l.url);
          if (d && d !== domainOf(src.homepage) && OFFICIAL_DOMAIN.test(d) && !officialLinks.has(d)) officialLinks.set(d, { ...l, page: c.url });
        }
        if (existing) {
          if (existing.content_hash === hash) { stats.unchanged++; await db.query('UPDATE intel_documents SET fetched_at = now(), etag = $2, last_modified = $3 WHERE id = $1', [existing.id, f.etag, f.lastModified]); continue; }
          // Changed: keep the previous text as a version, then process again.
          if (existing.content_hash) await db.query('INSERT INTO intel_document_versions (document_id, content_hash, text) VALUES ($1,$2,$3)', [existing.id, existing.content_hash, existing.text]);
          await db.query(`UPDATE intel_documents SET text = $2, content_hash = $3, title = coalesce(nullif($4,''), title), mime = $5, bytes = $6, pages = $7, needs_ocr = $8, http_status = $9,
              etag = $10, last_modified = $11, fetched_at = now(), changed_at = now(), state = 'retrieved', error = NULL WHERE id = $1`,
            [existing.id, text, hash, (ex.title || c.title).slice(0, 500), f.mime, f.bytes, ex.pages ?? null, ex.needsOcr, f.status, f.etag, f.lastModified]);
          stats.changed++;
          await enqueue(db, { type: 'process_document', document_id: existing.id, priority: 3 });
          continue;
        }
        // A press search finds articles on many sites: their grade comes from the site that published them.
        const dgrade = src.crawl_method === 'search' ? (OFFICIAL_DOMAIN.test(domainOf(c.url)) ? 'A' : 'D') : grade;
        const dup = (await db.query<{ id: string }>(`SELECT id FROM intel_documents WHERE content_hash = $1 AND duplicate_of IS NULL LIMIT 1`, [hash])).rows[0];
        const { rows } = await db.query<{ id: string }>(`INSERT INTO intel_documents (source_id, url, canonical_url, title, language, mime, bytes, pages, content_hash, text, needs_ocr, http_status, etag, last_modified,
            published_on, discovered_via, state, country, grade, duplicate_of, fetched_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20, now()) ON CONFLICT (canonical_url) DO NOTHING RETURNING id`,
          [src.id, f.finalUrl, c.url, (ex.title || c.title).slice(0, 500), ex.lang ?? null, f.mime, f.bytes, ex.pages ?? null, hash, text, ex.needsOcr, f.status, f.etag, f.lastModified,
            isDate(ex.published) ? ex.published : isDate(c.published) ? c.published!.slice(0, 10) : null, c.via, dup ? 'duplicate' : 'retrieved', country, dgrade, dup?.id ?? null]);
        if (!rows[0]) continue;
        if (dup) { stats.duplicates++; continue; }
        stats.new++;
        await enqueue(db, { type: 'process_document', document_id: rows[0].id, priority: dgrade === 'A' ? 3 : 5 });
      } catch (e) {
        stats.errors++;
        await log(db, job.id, 'warn', `${c.url}: ${(e as Error).message.slice(0, 200)}`);
      }
    }
    // Source discovery: official sites cited in what we read, not yet in the registry.
    for (const [domain, l] of officialLinks) {
      const known = (await db.query('SELECT 1 FROM news_sources WHERE homepage ILIKE $1 OR feed_url ILIKE $1 LIMIT 1', [`%${domain}%`])).rows.length;
      if (known) continue;
      const r = await db.query(`INSERT INTO intel_source_suggestions (url, domain, country, name, reason) VALUES ($1,$2,$3,$4,$5)
        ON CONFLICT (domain) DO UPDATE SET seen = intel_source_suggestions.seen + 1 RETURNING (xmax = 0) AS inserted`,
        [`https://${domain}/`, domain, country, l.text.slice(0, 200) || domain, `Official-looking site linked from ${src.name}`]);
      if ((r.rows[0] as any)?.inserted) stats.suggestions++;
      // M4.10: the same finding in the unified suggestion list, with its evidence (the page and the link text).
      await recordSuggestion(db, { url: `https://${domain}/`, name: l.text.slice(0, 200) || domain, country, method: 'hub_link', rule: 'official_host_link',
        datasets: ['law-and-standards'], evidence: { found_on: l.page ?? src.homepage, text: l.text, detail: `linked from ${src.name}` } });
    }
    await db.query(`UPDATE news_sources SET last_fetched_at = now(), last_success_at = now(), hub_crawls = hub_crawls + 1, last_status = 'ok', last_error = NULL,
        last_change_at = CASE WHEN $2 > 0 THEN now() ELSE last_change_at END WHERE id = $1`, [src.id, stats.new + stats.changed]);
    await db.query('INSERT INTO intel_source_events (source_id, job_id, ok, message, found, new_docs, changed) VALUES ($1,$2,true,$3,$4,$5,$6)',
      [src.id, job.id, `${stats.candidates} relevant of ${stats.listed}; ${stats.new} new, ${stats.changed} changed, ${stats.unchanged} unchanged, ${stats.duplicates} duplicates, ${stats.blocked} blocked`, stats.listed, stats.new, stats.changed]);
    return stats;
  } catch (e) {
    const msg = (e as Error).message.slice(0, 300);
    await db.query(`UPDATE news_sources SET last_fetched_at = now(), hub_crawls = hub_crawls + 1, hub_failures = hub_failures + 1, last_status = 'error', last_error = $2 WHERE id = $1`, [src.id, msg]);
    await db.query('INSERT INTO intel_source_events (source_id, job_id, ok, message) VALUES ($1,$2,false,$3)', [src.id, job.id, msg]);
    // A discovered source that has never worked is switched off after three failures (an admin can switch it back on).
    await db.query(`UPDATE news_sources SET active = false, notes = concat_ws(' ', notes, 'Switched off automatically after 3 failed crawls (' || to_char(now(), 'YYYY-MM-DD') || ').')
      WHERE id = $1 AND hub_failures >= 3 AND last_success_at IS NULL AND added_by LIKE 'discovery:%' AND NOT managed_in_admin`, [src.id]);
    throw e;
  }
}

/** Test a source without storing anything: robots, reachability, method, how many entries and how many look relevant. */
export async function testSource(db: Db, sourceId: string, fetcher: Fetcher = fetch) {
  const src = (await db.query<Source>(`SELECT id, name, homepage, kind, feed_url, query, jurisdiction, country, ai_only, etag, last_modified, newsroom_url, discover, category, tier,
      crawl_method, start_urls, include_patterns, last_success_at, grade FROM news_sources WHERE id = $1`, [sourceId])).rows[0];
  if (!src) return null;
  const robots = await robotsCheck(src.homepage, fetcher);
  try {
    const { items, note } = await list(db, { ...src, etag: null, last_modified: null }, { id: 0, mode: 'full' } as Job, fetcher, false);
    const relevant = items.filter((c) => keep(src, c));
    return { ok: true, robots: robots.status, note, listed: items.length, relevant: relevant.length, sample: relevant.slice(0, 10).map((c) => ({ title: c.title, url: c.url, published: c.published ?? null })) };
  } catch (e) {
    return { ok: false, robots: robots.status, note: (e as Error).message, listed: 0, relevant: 0, sample: [] };
  }
}

/** Bring AI-policy news the newsroom already collected into the Hub as secondary documents (grade from the source). */
export async function bridgeNews(db: Db, opts: { days?: number; limit?: number } = {}) {
  const { rows } = await db.query<{ id: string; url: string; title: string; summary: string | null; source_id: string; category: string | null; tier: number; country: string | null; published_at: string }>(
    `SELECT i.id, i.url, i.title, i.summary, i.source_id, s.category, s.tier, s.country, i.published_at FROM news_items i JOIN news_sources s ON s.id = i.source_id
     WHERE i.published_at > now() - ($1 || ' days')::interval AND NOT i.hidden AND cardinality(i.topics) > 0
       AND NOT EXISTS (SELECT 1 FROM intel_documents d WHERE d.url = i.url) ORDER BY i.published_at DESC LIMIT $2`, [String(opts.days ?? 7), opts.limit ?? 200]);
  let n = 0;
  for (const r of rows) {
    if (!mentionsAi(`${r.title} ${r.summary ?? ''}`)) continue;
    const c = canonical(r.url);
    if (!c) continue;
    const ins = await db.query<{ id: string }>(`INSERT INTO intel_documents (source_id, url, canonical_url, title, discovered_via, state, country, grade, published_on)
      VALUES ($1,$2,$3,$4,'news','discovered',$5,$6,$7) ON CONFLICT (canonical_url) DO NOTHING RETURNING id`,
      [r.source_id, r.url, c, r.title.slice(0, 500), r.country && /^([A-Z]{2}|EU|INT)$/.test(r.country) ? r.country : null, gradeOf(r.category, r.tier), new Date(r.published_at).toISOString().slice(0, 10)]);
    if (ins.rows[0]) { n++; await enqueue(db, { type: 'process_document', document_id: ins.rows[0].id, priority: 6 }); }
  }
  return { bridged: n };
}
