// The source-discovery run (M4.10; worker job "source-discovery", CLI `npm run sources:discover`). Deterministic, no AI.
//
//   1. legacy     import the earlier suggestion streams into src_suggestions (the Hub's intel_source_suggestions, the
//                 newsroom's "Suggested" press domains) and keep decisions taken in the older screens in step
//   2. documents  addresses of registers, regulators, legislative, procurement and standards portals named in documents
//                 collected from official sources (stored text; no network)
//   3. probe      registered official sites without a feed, and pending suggestions: robots.txt (and its sitemaps), the
//                 home page (RSS autodiscovery, publication pages by fixed patterns, terms and licence, paywall or sign-in
//                 signs) through the one HTTP client (SSRF guard, robots.txt, politeness)
//   4. catalogues free CKAN and Socrata catalogue search APIs for "algorithm register", "AI inventory", procurement, …
// Steps 3 and 4 use the network and can be switched off in settings "discovery.settings" (network: false). Each target
// is its own try: one failed site never stops the run. Nothing is registered, enabled or trusted here.
import fs from 'node:fs';
import path from 'node:path';
import type { Db } from '../../db.js';
import { createHttpClient, realFetcher, type Fetcher, type HttpClient } from '../../core/http.js';
import { storageRoot } from '../../core/storage.js';
import { recordSuggestion, registryIndex, type RegistryIndex, type SuggestionInput } from './suggestions.js';
import { classifyAddress, feedLinks, publicationPages, termsLinks, licenceIn, accessSignals, pageFacts, urlsInText, hostOf,
  ckanHits, socrataHits, freePublic, DEFAULT_CATALOGUES, CATALOGUE_QUERIES, type Catalogue } from './rules.js';

export interface DiscoverySettings { network: boolean; probe_limit: number; probe_every_days: number; catalogues_every_days: number; documents_limit: number; catalogues: Catalogue[] }
export const DEFAULT_SETTINGS: DiscoverySettings = { network: true, probe_limit: 40, probe_every_days: 30, catalogues_every_days: 7, documents_limit: 500, catalogues: DEFAULT_CATALOGUES };
export async function discoverySettings(db: Db): Promise<DiscoverySettings> {
  const v = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'discovery.settings'`)).rows[0]?.value ?? {};
  return { ...DEFAULT_SETTINGS, ...v, catalogues: Array.isArray(v.catalogues) ? v.catalogues : DEFAULT_CATALOGUES };
}

type Stats = Record<string, number>;
const bump = (st: Stats, k: string, n = 1) => { st[k] = (st[k] ?? 0) + n; };
async function record(db: Db, idx: RegistryIndex, st: Stats, s: SuggestionInput) {
  const r = await recordSuggestion(db, s, idx);
  if ('skipped' in r) bump(st, `skipped_${r.skipped}`);
  else bump(st, r.created ? 'created' : 'seen_again');
  return r;
}

// ------------------------------------------------------------------ 1. legacy streams

export async function importLegacy(db: Db, idx: RegistryIndex, st: Stats) {
  for (const r of (await db.query<any>(`SELECT * FROM intel_source_suggestions ORDER BY id`)).rows) {
    const ref = `intel_source_suggestions:${r.id}`;
    const cur = (await db.query<any>(`SELECT id, status FROM src_suggestions WHERE $1 = ANY(origin_refs)`, [ref])).rows[0];
    if (!cur && r.status === 'pending') {
      await record(db, idx, st, { url: r.url, name: r.name, country: r.country, method: 'hub_link', rule: 'official_host_link', datasets: ['law-and-standards'], origin_ref: ref,
        evidence: { found_on: null, text: r.name, detail: `${r.reason} (seen ${r.seen} time(s); imported from the Hub's suggestion list)` } });
      // A finding seen before the registry knew the site may now be skipped as already registered: nothing to import then.
    } else if (cur && cur.status === 'pending' && r.status !== 'pending') {
      // Decided in the Hub's older Sources page: the same decision here.
      if (r.status === 'dismissed') {
        await db.query(`UPDATE src_suggestions SET status = 'rejected', decided_by = $2, decided_at = now(), decision_note = 'dismissed on the Hub Sources page' WHERE id = $1`, [cur.id, r.decided_by ?? 'Hub Sources page']);
        bump(st, 'legacy_rejected');
      } else {
        const src = (await db.query<{ id: string }>(`SELECT id FROM src_sources WHERE website ILIKE $1 OR website ILIKE $2 ORDER BY id LIMIT 1`, [`%://${r.domain}%`, `%://www.${r.domain}%`])).rows[0];
        if (src) {
          await db.query(`UPDATE src_suggestions SET status = 'accepted', decided_by = $2, decided_at = now(), decision_note = 'added on the Hub Sources page', source_id = $3 WHERE id = $1`, [cur.id, r.decided_by ?? 'Hub Sources page', src.id]);
          bump(st, 'legacy_accepted');
        }
      }
    }
  }
  // The newsroom marks press domains that keep reporting assessed stories ("Suggested: …"); they are registered rows,
  // switched off. The suggestion is to take one up (merge with that switched-off row after review).
  for (const r of (await db.query<any>(`SELECT n.id, n.name, n.homepage, n.notes, n.registry_id FROM news_sources n WHERE n.id LIKE 'web-%' AND NOT n.active AND n.notes LIKE 'Suggested:%' AND n.registry_id IS NOT NULL`)).rows) {
    await record(db, idx, st, { url: r.homepage, name: r.name, method: 'news_discovery', rule: 'news:assessed_stories', datasets: ['news'], category: 'media', official: false,
      registeredId: r.registry_id, origin_ref: `news_sources:${r.id}`, evidence: { found_on: null, text: r.name, detail: r.notes } });
  }
}

// ------------------------------------------------------------------ 2. addresses in collected official documents

/** One document's stored text → suggestions for the registers, regulators and portals it names. */
export async function mineText(db: Db, idx: RegistryIndex, st: Stats, text: string, doc: { url: string; country: string | null; title?: string | null }) {
  const own = hostOf(doc.url);
  for (const u of urlsInText(text)) {
    const host = hostOf(u.url);
    if (!host || host === own) continue;
    const cls = classifyAddress(u.url, u.before);   // the words just before the address (a sentence naming it)
    if (!cls) continue;
    let origin = u.url;
    try { const x = new URL(u.url); origin = x.pathname.length > 1 && cls.category === 'register' ? u.url : `${x.origin}/`; } catch { continue; }
    bump(st, 'document_links');
    await record(db, idx, st, { url: origin, category: cls.category, datasets: cls.datasets, method: 'document_link', rule: cls.rule, country: null,
      kind: origin === u.url && cls.category === 'register' ? 'publication_page' : 'website',
      evidence: { found_on: doc.url, text: u.context, detail: doc.title ? `named in "${doc.title.slice(0, 120)}"` : 'named in a collected document' } });
  }
}

export async function mineDocuments(db: Db, idx: RegistryIndex, st: Stats, limit: number, root = storageRoot()) {
  const state = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'discovery.state'`)).rows[0]?.value ?? {};
  // (a) Hub crawler documents from official sources (grade A), newer than the last run.
  const hub = (await db.query<any>(`SELECT d.id, d.url, d.title, d.country, d.text, d.first_seen_at FROM intel_documents d
      WHERE d.grade = 'A' AND d.text IS NOT NULL AND d.state NOT IN ('failed','duplicate') AND d.first_seen_at > coalesce($1::timestamptz, '-infinity') ORDER BY d.first_seen_at LIMIT $2`,
    [state.hub_docs_after ?? null, limit])).rows;
  for (const d of hub) { bump(st, 'documents_read'); await mineText(db, idx, st, d.text, d); }
  // (b) Connector documents from registered official sources, whose extracted text is stored (M4.4).
  const docs = (await db.query<any>(`SELECT v.id, v.text_path, d.url, d.title, s.country FROM doc_versions v JOIN doc_documents d ON d.id = v.document_id JOIN src_sources s ON s.id = d.source_id
      WHERE s.official AND v.text_path IS NOT NULL AND v.id > $1 ORDER BY v.id LIMIT $2`, [Number(state.doc_version_after ?? 0), limit])).rows;
  for (const d of docs) {
    const file = path.resolve(root, d.text_path);
    if (!file.startsWith(path.resolve(root) + path.sep)) continue;
    let text = '';
    try { text = fs.readFileSync(file, 'utf8').slice(0, 2_000_000); } catch { bump(st, 'document_text_missing'); continue; }
    bump(st, 'documents_read');
    await mineText(db, idx, st, text, d);
  }
  const next = { ...state, hub_docs_after: hub.length ? new Date(hub[hub.length - 1].first_seen_at).toISOString() : state.hub_docs_after ?? null,
    doc_version_after: docs.length ? Number(docs[docs.length - 1].id) : Number(state.doc_version_after ?? 0) };
  await db.query(`INSERT INTO settings (key, value, updated_by) VALUES ('discovery.state', $1::jsonb, 'source-discovery') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify(next)]);
}

// ------------------------------------------------------------------ 3. probing sites (network)

const OFFICIAL_CATS = ['government', 'regulator', 'parliament', 'court', 'gazette', 'register', 'procurement_portal', 'standards_body', 'igo'];

/** Probes one site: robots.txt, its sitemaps, the home page (feeds, publication pages, terms, licence, access signs). */
export async function probeSite(db: Db, http: HttpClient, idx: RegistryIndex, st: Stats, t: { url: string; country: string | null; datasets: string[]; languages: string[]; name: string | null;
  category: string | null; suggestionId?: number; sourceId?: string }) {
  const found = { feeds: 0, pages: 0, sitemaps: 0 };
  const base = { country: t.country, datasets: t.datasets, languages: t.languages };
  const robots = await http.robots(t.url);
  const robotsStatus = robots.status === 'refused' ? 'error' : robots.status;
  for (const sm of robots.sitemaps.filter((u) => /^https?:\/\//i.test(u)).slice(0, 5)) {
    const r = await record(db, idx, st, { ...base, url: sm, kind: 'sitemap', connector: 'sitemap', name: t.name ? `${t.name}: sitemap` : null, category: t.category, method: 'sitemap', rule: 'robots:sitemap',
      registeredId: null, evidence: { found_on: new URL('/robots.txt', t.url).toString(), text: `Sitemap: ${sm}`, detail: 'declared in robots.txt' } });
    if (!('skipped' in r)) found.sitemaps++;
  }
  let status: number | null = null, html = '';
  if (robots.allowed) {
    try {
      const res = await http.request(t.url, { accept: 'text/html,application/xhtml+xml', maxBytes: 3_000_000, bodyOnError: true });
      status = res.status;
      html = res.ok && /html|xml/.test(res.mime || 'text/html') ? res.body.toString('utf8') : '';
    } catch (e) { status = (e as { status?: number }).status ?? null; if (status == null) throw e; }
  }
  for (const f of html ? feedLinks(html, t.url) : []) {
    const r = await record(db, idx, st, { ...base, url: f.url, kind: 'feed', connector: 'rss', feed_url: f.url, name: [t.name, f.title].filter(Boolean).join(': ') || null, category: t.category,
      method: 'rss_autodiscovery', rule: 'html:link-rel-alternate', evidence: { found_on: t.url, text: f.title || f.url, detail: '<link rel="alternate" type="application/rss+xml"> in the page head' } });
    if (!('skipped' in r)) found.feeds++;
  }
  for (const p of html ? publicationPages(html, t.url) : []) {
    const r = await record(db, idx, st, { ...base, url: p.url, kind: 'publication_page', connector: 'html_listing', name: [t.name, p.text].filter(Boolean).join(': ') || null, category: t.category,
      method: 'url_pattern', rule: p.rule, evidence: { found_on: t.url, text: p.text, detail: `${p.kind} page (fixed pattern)` } });
    if (!('skipped' in r)) found.pages++;
  }
  // Findings about a suggested site itself: robots, terms, licence, free and public, language, name.
  if (t.suggestionId) {
    const sig = html ? accessSignals(html) : { paid: false, login: false, basis: null };
    const facts = html ? pageFacts(html) : { title: null, language: null };
    const terms = html ? termsLinks(html, t.url)[0] ?? null : null;
    let lic = html ? licenceIn(html) : { licence: null, restrictive: false, basis: null };
    if (terms && !lic.licence && robots.allowed) {
      try {
        const tr = await http.request(terms.url, { accept: 'text/html', maxBytes: 2_000_000 });
        if (tr.ok) { const l2 = licenceIn(tr.body.toString('utf8')); if (l2.licence || l2.restrictive) lic = { ...l2, basis: `${l2.basis} on ${terms.url}` }; }
      } catch { /* the terms page could not be read: recorded as unknown */ }
    }
    const fp = freePublic({ http_status: status, paid: sig.paid, login: sig.login, robots: robotsStatus });
    await db.query(`UPDATE src_suggestions SET robots_status = $2, robots_checked_at = now(), terms_url = coalesce($3, terms_url), licence = coalesce(licence, $4), licence_basis = coalesce(licence_basis, $5),
        terms_note = CASE WHEN $6 THEN coalesce(terms_note, 'Restrictive notice found: ' || $5) ELSE terms_note END, free_public = $7, free_public_basis = $8, access = $9,
        name = coalesce(name, $10), languages = CASE WHEN $11::text IS NOT NULL AND NOT ($11 = ANY(languages)) THEN array_append(languages, $11) ELSE languages END,
        probe_status = 'probed', probe_error = NULL, probed_at = now(), updated_at = now() WHERE id = $1`,
      [t.suggestionId, robotsStatus, terms?.url ?? null, lic.licence, lic.basis, lic.restrictive, fp.value, fp.basis, fp.access, facts.title, facts.language]);
  }
  return { status, robots: robotsStatus, ...found };
}

export async function probeTargets(db: Db, http: HttpClient, idx: RegistryIndex, st: Stats, s: DiscoverySettings) {
  const every = `${Math.max(1, s.probe_every_days)} days`;
  const sources = (await db.query<any>(`SELECT s.id, s.name, s.website, s.country, s.datasets, s.languages, s.category FROM src_sources s
      LEFT JOIN src_discovery_probes p ON p.target = 'src:' || s.id
      WHERE s.official AND s.category = ANY($1::text[]) AND s.website IS NOT NULL AND s.feed_url IS NULL AND s.access IN ('public','free_registration')
        AND (p.probed_at IS NULL OR p.probed_at < now() - $2::interval) ORDER BY p.probed_at NULLS FIRST, s.priority, s.id LIMIT $3`, [OFFICIAL_CATS, every, s.probe_limit])).rows;
  const sugg = (await db.query<any>(`SELECT id, name, url, country, datasets, languages, category FROM src_suggestions WHERE status = 'pending' AND probe_status = 'not_probed' AND kind IN ('website','publication_page')
      ORDER BY coalesce(official, false) DESC, seen DESC, id LIMIT $1`, [s.probe_limit])).rows;
  type Target = Parameters<typeof probeSite>[4];
  const targets: { key: string; t: Target }[] = [
    ...sources.map((r) => ({ key: `src:${r.id}`, t: { url: r.website, country: r.country, datasets: r.datasets, languages: r.languages, name: r.name, category: r.category, sourceId: r.id } })),
    ...sugg.map((r) => ({ key: `sg:${r.id}`, t: { url: r.url, country: r.country, datasets: r.datasets, languages: r.languages, name: r.name, category: r.category, suggestionId: Number(r.id) } })),
  ];
  for (const { key, t } of targets) {
    try {
      const r = await probeSite(db, http, idx, st, t);
      bump(st, 'probed');
      await db.query(`INSERT INTO src_discovery_probes (target, probed_at, ok, found, message) VALUES ($1, now(), true, $2, $3) ON CONFLICT (target) DO UPDATE SET probed_at = now(), ok = true, found = EXCLUDED.found, message = EXCLUDED.message`,
        [key, r.feeds + r.pages + r.sitemaps, `HTTP ${r.status ?? '—'}; robots ${r.robots}; ${r.feeds} feeds, ${r.pages} publication pages, ${r.sitemaps} sitemaps`]);
    } catch (e) {
      bump(st, 'probe_failed');
      const msg = (e as Error).message.slice(0, 300);
      await db.query(`INSERT INTO src_discovery_probes (target, probed_at, ok, message) VALUES ($1, now(), false, $2) ON CONFLICT (target) DO UPDATE SET probed_at = now(), ok = false, found = 0, message = EXCLUDED.message`, [key, msg]);
      if (t.suggestionId) await db.query(`UPDATE src_suggestions SET probe_status = 'failed', probe_error = $2, probed_at = now() WHERE id = $1`, [t.suggestionId, msg]);
    }
  }
}

// ------------------------------------------------------------------ 4. open-data catalogues (network)

export async function searchCatalogues(db: Db, http: HttpClient, idx: RegistryIndex, st: Stats, s: DiscoverySettings) {
  for (const c of s.catalogues) {
    const key = `catalogue:${c.id}`;
    const last = (await db.query<{ probed_at: string }>(`SELECT probed_at FROM src_discovery_probes WHERE target = $1`, [key])).rows[0]?.probed_at;
    if (last && Date.now() - new Date(last).getTime() < s.catalogues_every_days * 86_400_000) { bump(st, 'catalogues_not_due'); continue; }
    let hits = 0, errors = 0;
    for (const q of CATALOGUE_QUERIES) {
      const url = c.kind === 'ckan' ? `${c.api}?q=${encodeURIComponent(`"${q.q}"`)}&rows=20` : `${c.api}?q=${encodeURIComponent(q.q)}&only=dataset&limit=20`;
      try {
        const res = await http.request(url, { accept: 'application/json', maxBytes: 5_000_000 });
        if (!res.ok) { errors++; continue; }
        const json = JSON.parse(res.body.toString('utf8'));
        for (const h of c.kind === 'ckan' ? ckanHits(json, c) : socrataHits(json, c)) {
          const lic = h.licence ? licenceIn(h.licence) : { licence: null, basis: null };
          const r = await record(db, idx, st, { url: h.url, kind: 'dataset', data_url: h.data_url, connector: h.format && ['csv', 'json', 'xlsx', 'xml'].includes(h.format) ? h.format : null,
            name: h.publisher ? `${h.name} (${h.publisher})` : h.name, country: h.country, category: 'register', datasets: q.datasets, official: true, official_basis: `catalogue:${c.id}`,
            licence: lic.licence ?? h.licence, licence_basis: h.licence ? `catalogue metadata: ${h.licence}` : null, method: 'open_data_catalogue', rule: `${c.kind}:${c.id}:"${q.q}"`,
            evidence: { found_on: url, text: h.name, detail: `${c.name}${h.publisher ? `; publisher ${h.publisher}` : ''}` } });
          if (!('skipped' in r)) { hits++; await db.query(`UPDATE src_suggestions SET free_public = 'yes', free_public_basis = 'listed in a free public open-data catalogue', access = 'public' WHERE id = $1 AND free_public = 'unknown'`, [r.id]); }
        }
      } catch { errors++; }
    }
    bump(st, 'catalogue_hits', hits);
    await db.query(`INSERT INTO src_discovery_probes (target, probed_at, ok, found, message) VALUES ($1, now(), $2, $3, $4) ON CONFLICT (target) DO UPDATE SET probed_at = now(), ok = EXCLUDED.ok, found = EXCLUDED.found, message = EXCLUDED.message`,
      [key, errors < CATALOGUE_QUERIES.length, hits, `${hits} datasets suggested; ${errors} of ${CATALOGUE_QUERIES.length} searches failed`]);
  }
}

// ------------------------------------------------------------------ the run

export async function runDiscovery(db: Db, o: { fetcher?: Fetcher | null; network?: boolean; by?: string } = {}) {
  const s = await discoverySettings(db);
  const st: Stats = {};
  const idx = await registryIndex(db);
  await importLegacy(db, idx, st);
  await mineDocuments(db, idx, st, s.documents_limit);
  const network = o.network ?? s.network;
  if (network) {
    const http = createHttpClient({ purpose: 'collector', fetcher: realFetcher(o.fetcher ?? null), timeoutMs: 20_000, retries: 0 });
    await probeTargets(db, http, idx, st, s);
    await searchCatalogues(db, http, idx, st, s);
  } else bump(st, 'network_off');
  const pending = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM src_suggestions WHERE status = 'pending'`)).rows[0]!.n;
  return { ...st, pending };
}

