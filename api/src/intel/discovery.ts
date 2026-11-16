// Country-specific source discovery, so every country is monitored through its own institutions, press and civil society,
// in its own languages — not only through a hand-made list.
//
//   1. Wikidata (CC0 open data): for each country, its parliament, government, the ministries and agencies whose remit
//      touches AI (digital, data protection, telecoms, competition, consumer, cyber, science, innovation), its most
//      prominent newspapers (by number of Wikipedia editions), and organisations whose field of work is AI. Each becomes a
//      monitored source in the country's official language(s); a site without a feed is read as a listing page.
//   2. GDELT (open research index of world news, searchable across ~65 languages): per country, one search for AI
//      regulation news, one for parliamentary and political debate, and for EU members one for national implementation
//      of the EU AI Act — restricted to outlets published in that country.
//   3. Promotion: an outlet, NGO or institution that keeps appearing in a country's results becomes a source of its own.
//
// Discovered sources are ordinary registry entries (admins can edit, pause or delete them; an edited source is never
// overwritten). Sources that never work are switched off automatically after three failed crawls.
import type { Db } from '../db.js';
import type { Fetcher } from '../news/ingest.js';
import { HUB_UA, domainOf } from './fetch.js';
import { EU, gradeOf } from './taxonomy.js';
import { log, type Job } from './queue.js';

const WDQS = 'https://query.wikidata.org/sparql';
const OFFICIAL_DOMAIN = /(\.gov(\.[a-z]{2})?$|\.gouv\.[a-z]{2}$|\.gob\.[a-z]{2}$|\.go\.[a-z]{2}$|\.gc\.ca$|\.admin\.ch$|\.europa\.eu$|\.bund\.de$|\.gv\.at$|\.govt\.nz$|\.gov\.uk$|\.public\.lu$|\.overheid\.nl$|parlament|parliament|assembly|congress|senate|\.int$)/i;
// Remit keywords (English labels on Wikidata) that make a ministry or agency relevant to AI governance.
const REMIT = /(digital|data|privacy|information|telecom|communication|media|competition|consumer|cyber|innovation|science|technolog|research|standard|economy|justice|interior|public administration|e-?government|artificial intelligence|\bai\b)/i;

async function sparql(fetcher: Fetcher, query: string, timeoutMs = 60_000): Promise<any[]> {
  const res = await fetcher(`${WDQS}?query=${encodeURIComponent(query)}`, { headers: { 'User-Agent': HUB_UA, Accept: 'application/sparql-results+json' }, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`Wikidata HTTP ${res.status}`);
  return ((await res.json()) as any).results.bindings;
}
const v = (b: any, k: string) => b[k]?.value as string | undefined;
const qid = (uri?: string) => uri?.split('/').pop() ?? '';

export interface Found { role: string; qid: string; name: string; site: string; sitelinks: number }

/** The Wikidata queries for one country. Large countries time out on broad queries, so each is retried stricter. */
export async function wikidataCountry(fetcher: Fetcher, cc: string): Promise<{ found: Found[]; languages: string[]; errors: string[] }> {
  const C = `?c wdt:P297 "${cc}".`;
  const lbl = `OPTIONAL { ?item rdfs:label ?l FILTER(lang(?l) = "en") }`;
  const alive = `FILTER NOT EXISTS { ?item wdt:P576 ?gone }`;
  const queries: { role: string; q: (min: number) => string; mins: number[] }[] = [
    { role: 'parliament', mins: [0], q: () => `SELECT ?item ?l ?site ?sl WHERE { ${C} ?c wdt:P194 ?item. ?item wdt:P856 ?site. OPTIONAL { ?item wikibase:sitelinks ?sl } ${lbl} }` },
    { role: 'government', mins: [0], q: () => `SELECT ?item ?l ?site ?sl WHERE { ${C} ?c wdt:P208 ?item. ?item wdt:P856 ?site. OPTIONAL { ?item wikibase:sitelinks ?sl } ${lbl} }` },
    { role: 'newspaper', mins: [2, 8, 20], q: (m) => `SELECT ?item ?l ?site ?sl WHERE { ${C} VALUES ?t { wd:Q11032 wd:Q1110794 wd:Q1153191 } ?item wdt:P31 ?t; wdt:P17 ?c; wikibase:sitelinks ?sl. FILTER(?sl >= ${m}) ?item wdt:P856 ?site. ${alive} ${lbl} } LIMIT 60` },
    { role: 'ministry', mins: [0, 4, 10], q: (m) => `SELECT ?item ?l ?site ?sl WHERE { ${C} ?item wdt:P31 wd:Q192350; wdt:P17 ?c; wikibase:sitelinks ?sl. FILTER(?sl >= ${m}) ?item wdt:P856 ?site. ${alive} ${lbl} } LIMIT 120` },
    { role: 'regulator', mins: [0, 4, 10], q: (m) => `SELECT ?item ?l ?site ?sl WHERE { ${C} VALUES ?t { wd:Q327333 wd:Q1639780 } ?item wdt:P31 ?t; wdt:P17 ?c; wikibase:sitelinks ?sl. FILTER(?sl >= ${m}) ?item wdt:P856 ?site. ${alive} ${lbl} } LIMIT 200` },
    { role: 'ai_org', mins: [0], q: () => `SELECT ?item ?l ?site ?sl WHERE { ${C} ?item wdt:P101 wd:Q11660; wdt:P17 ?c; wdt:P856 ?site. OPTIONAL { ?item wikibase:sitelinks ?sl } ${alive} ${lbl} } LIMIT 60` },
  ];
  const found: Found[] = [], errors: string[] = [];
  for (const def of queries) {
    let rows: any[] | null = null;
    for (const m of def.mins) {
      try { rows = await sparql(fetcher, def.q(m)); break; } catch (e) { errors.push(`${def.role} (≥${m}): ${(e as Error).message.slice(0, 80)}`); }
    }
    for (const b of rows ?? []) found.push({ role: def.role, qid: qid(v(b, 'item')), name: v(b, 'l') ?? '', site: v(b, 'site') ?? '', sitelinks: Number(v(b, 'sl') ?? 0) });
  }
  let languages: string[] = [];
  try {
    languages = [...new Set((await sparql(fetcher, `SELECT ?code WHERE { ${C} ?c wdt:P37 ?lang. ?lang wdt:P218 ?code. }`)).map((b) => v(b, 'code')!).filter(Boolean))].slice(0, 4);
  } catch (e) { errors.push(`languages: ${(e as Error).message.slice(0, 80)}`); }
  return { found, languages, errors };
}

/** Choose what to monitor from what Wikidata returned: one site per item, the strongest newspapers, AI-relevant remits. */
export function selectSources(found: Found[]) {
  const byItem = new Map<string, Found>();
  for (const f of found) {
    if (!f.site || !/^https?:\/\//.test(f.site)) continue;
    const prev = byItem.get(`${f.role}:${f.qid}`);
    // Prefer the bare home page over language sub-paths of the same site.
    if (!prev || new URL(f.site).pathname.length < new URL(prev.site).pathname.length) byItem.set(`${f.role}:${f.qid}`, f);
  }
  const all = [...byItem.values()];
  const seenDomain = new Set<string>();
  const pick = (fs: Found[]) => fs.filter((f) => { const d = domainOf(f.site); if (!d || seenDomain.has(d)) return false; seenDomain.add(d); return true; });
  return [
    ...pick(all.filter((f) => f.role === 'parliament' || f.role === 'government')),
    ...pick(all.filter((f) => f.role === 'ministry' && REMIT.test(f.name)).sort((a, b) => b.sitelinks - a.sitelinks).slice(0, 8)),
    ...pick(all.filter((f) => f.role === 'regulator' && REMIT.test(f.name)).sort((a, b) => b.sitelinks - a.sitelinks).slice(0, 10)),
    ...pick(all.filter((f) => f.role === 'newspaper').sort((a, b) => b.sitelinks - a.sitelinks).slice(0, 6)),
    ...pick(all.filter((f) => f.role === 'ai_org').sort((a, b) => b.sitelinks - a.sitelinks).slice(0, 10)),
  ];
}

const CATEGORY: Record<string, string> = { parliament: 'parliament', government: 'government', ministry: 'government', regulator: 'regulator', newspaper: 'media', ai_org: 'research', press: 'media' };
async function upsertSource(db: Db, s: { id: string; name: string; homepage: string; country: string; role: string; languages: string[]; wikidata?: string; by: string; priority: number }) {
  const category = s.role === 'press' && OFFICIAL_DOMAIN.test(domainOf(s.homepage)) ? 'government' : CATEGORY[s.role] ?? 'media';
  const official = ['parliament', 'government', 'regulator'].includes(category);
  // An existing source on the same site (from the files or the admin panel) is linked to the country instead of duplicated.
  const dup = (await db.query<{ id: string }>(`SELECT id FROM news_sources WHERE deleted_at IS NULL AND id <> $1 AND (homepage ILIKE $2 OR homepage ILIKE $3)`, [s.id, `%://${domainOf(s.homepage)}%`, `%://www.${domainOf(s.homepage)}%`])).rows[0];
  if (dup) { await db.query(`INSERT INTO intel_source_countries (source_id, country) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [dup.id, s.country]); return 'linked'; }
  const r = await db.query<{ inserted: boolean }>(`INSERT INTO news_sources (id, name, homepage, kind, active, purpose, hub, crawl_method, start_urls, country, jurisdiction, category, grade, language, languages,
      frequency_hours, priority, discover, added_by, discovery_role, wikidata_id, tier, to_newsroom)
    VALUES ($1,$2,$3,'rss',true,'hub',true,'feed','{}',$4,$4,$5,$6,$7,$8,$9,$10,true,$11,$12,$13,$14,false)
    ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, homepage = EXCLUDED.homepage, languages = EXCLUDED.languages, discovery_role = EXCLUDED.discovery_role
      WHERE NOT news_sources.managed_in_admin RETURNING (xmax = 0) AS inserted`,
    [s.id, s.name.slice(0, 200) || domainOf(s.homepage), s.homepage, s.country, category, gradeOf(category), s.languages[0] ?? 'en', s.languages, official ? 48 : 24, Math.min(9, s.priority + (official ? 0 : 1)),
      s.by, s.role, s.wikidata ?? null, official ? 1 : 2]);
  await db.query(`INSERT INTO intel_source_countries (source_id, country) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [s.id, s.country]);
  return r.rows[0]?.inserted ? 'added' : 'updated';
}

// GDELT names countries by its own list; most are the English name without spaces. Exceptions:
const GDELT_NAME: Record<string, string> = { GB: 'unitedkingdom', US: 'unitedstates', KR: 'southkorea', KP: 'northkorea', CZ: 'czechrepublic', TR: 'turkey', CI: 'ivorycoast', CD: 'democraticrepublicofthecongo',
  CG: 'republicofthecongo', MK: 'macedonia', RU: 'russia', VN: 'vietnam', LA: 'laos', SY: 'syria', IR: 'iran', TZ: 'tanzania', BO: 'bolivia', VE: 'venezuela', MD: 'moldova', BN: 'brunei', FM: 'micronesia',
  CV: 'capeverde', SZ: 'swaziland', TL: 'easttimor', PS: 'westbank', VA: 'vaticancity', MM: 'burma', XK: 'kosovo', TW: 'taiwan' };
export const gdeltCountry = (code: string, name: string) => GDELT_NAME[code] ?? name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const AI = '("artificial intelligence" OR "AI act" OR "AI law" OR "AI regulation" OR "AI bill" OR "AI strategy" OR "algorithmic")';
export function searchQueries(code: string, name: string) {
  const sc = `sourcecountry:${gdeltCountry(code, name)}`;
  const out = [
    { role: 'search_policy', label: 'AI regulation and policy news', query: `${AI} (law OR regulation OR bill OR ministry OR regulator OR authority OR strategy OR guidelines) ${sc}` },
    { role: 'search_debate', label: 'AI policy debate', query: `("artificial intelligence" OR "AI") (parliament OR debate OR minister OR opposition OR committee OR hearing OR consultation OR NGO) ${sc}` },
  ];
  if (EU.includes(code)) out.push({ role: 'search_eu', label: 'national implementation of the EU AI Act', query: `("AI Act" OR "artificial intelligence act") (national OR authority OR implementation OR supervisory OR sandbox OR ministry) ${sc}` });
  return out;
}

/** GDELT search sources for every country (idempotent; admin-edited ones are left alone). */
export async function syncSearchSources(db: Db) {
  const countries = (await db.query<{ code: string; name: string; priority: number; languages: string[] }>(`SELECT code, name, priority, languages FROM countries WHERE kind = 'country'`)).rows;
  let n = 0;
  for (const c of countries) for (const s of searchQueries(c.code, c.name)) {
    const id = `gdelt-${c.code.toLowerCase()}-${s.role.replace('search_', '')}`;
    await db.query(`INSERT INTO news_sources (id, name, homepage, kind, query, active, purpose, hub, crawl_method, country, jurisdiction, category, grade, language, languages, frequency_hours, priority, ai_only, added_by, discovery_role, tier, to_newsroom)
      VALUES ($1,$2,'https://www.gdeltproject.org','gdelt',$3,true,'hub',true,'search',$4,$4,'search','D','en',$5,24,$6,true,'discovery:gdelt',$7,3,false)
      ON CONFLICT (id) DO UPDATE SET query = EXCLUDED.query, name = EXCLUDED.name, languages = EXCLUDED.languages WHERE NOT news_sources.managed_in_admin`,
      [id, `${c.name}: ${s.label} (press search)`, s.query, c.code, c.languages, Math.min(9, c.priority + 3), s.role]);
    await db.query(`INSERT INTO intel_source_countries (source_id, country) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [id, c.code]);
    n++;
  }
  // The earlier English-only GDELT searches are replaced by these.
  await db.query(`UPDATE news_sources SET hub = false WHERE id LIKE 'policy-search-%' AND hub AND NOT managed_in_admin`);
  return n;
}

/** Job "discover_sources" for one country: Wikidata institutions, press and AI organisations → monitored sources. */
export async function discoverCountry(db: Db, job: Job, fetcher: Fetcher = fetch) {
  const c = (await db.query<{ code: string; name: string; priority: number; kind: string }>(`SELECT code, name, priority, kind FROM countries WHERE code = $1`, [job.country])).rows[0];
  if (!c || c.kind !== 'country') return { skipped: 'not a country' };
  const { found, languages, errors } = await wikidataCountry(fetcher, c.code);
  for (const e of errors) await log(db, job.id, 'warn', `Wikidata ${e}`);
  if (!found.length && errors.length >= 6) throw new Error('Wikidata unavailable');
  if (languages.length) await db.query(`UPDATE countries SET languages = $2 WHERE code = $1`, [c.code, languages]);
  const chosen = selectSources(found);
  const stats: Record<string, number> = { found: found.length, chosen: chosen.length, added: 0, updated: 0, linked: 0 };
  for (const f of chosen) {
    const r = await upsertSource(db, { id: `wd-${c.code.toLowerCase()}-${f.qid.toLowerCase()}`, name: f.name, homepage: f.site, country: c.code, role: f.role, languages, wikidata: f.qid, by: 'discovery:wikidata', priority: c.priority });
    stats[r] = (stats[r] ?? 0) + 1;
  }
  await db.query(`UPDATE countries SET discovered_at = now() WHERE code = $1`, [c.code]);
  await log(db, job.id, 'info', `${c.name}: ${chosen.length} sources chosen from ${found.length} Wikidata entries (${stats.added} new, ${stats.linked} already monitored); languages ${languages.join(', ') || 'unknown'}`);
  return stats;
}

/** Outlets, NGOs and institutions that keep covering a country's AI policy become sources of their own. */
export async function promoteDomains(db: Db, opts: { minDocs?: number; days?: number } = {}) {
  const rows = (await db.query<{ country: string; url: string; n: number }>(`SELECT d.country, min(d.url) AS url, count(*)::int AS n FROM intel_documents d JOIN news_sources s ON s.id = d.source_id
    WHERE s.crawl_method = 'search' AND d.country IS NOT NULL AND d.state NOT IN ('irrelevant','failed','duplicate') AND d.first_seen_at > now() - ($1 || ' days')::interval
    GROUP BY d.country, substring(d.canonical_url from '^https?://([^/]+)') HAVING count(*) >= $2`, [String(opts.days ?? 60), opts.minDocs ?? 3])).rows;
  let added = 0;
  for (const r of rows) {
    const d = domainOf(r.url);
    if (!d) continue;
    const c = (await db.query<{ priority: number; languages: string[] }>(`SELECT priority, languages FROM countries WHERE code = $1`, [r.country])).rows[0];
    if (!c) continue;
    const res = await upsertSource(db, { id: `press-${r.country.toLowerCase()}-${d.replace(/[^a-z0-9]+/g, '-').slice(0, 50)}`, name: d, homepage: `https://${d}/`, country: r.country, role: 'press', languages: c.languages, by: 'discovery:press', priority: c.priority });
    if (res === 'added') added++;
  }
  return { candidates: rows.length, added };
}

/** Queue discovery for every country not discovered in the last 30 days (priority countries first). */
export async function scheduleDiscovery(db: Db, by = 'scheduler', limit = 400) {
  const { enqueue } = await import('./queue.js');
  const due = (await db.query<{ code: string; priority: number }>(`SELECT code, priority FROM countries WHERE kind = 'country' AND (discovered_at IS NULL OR discovered_at < now() - interval '30 days') ORDER BY priority, code LIMIT $1`, [limit])).rows;
  let n = 0;
  for (const c of due) if (await enqueue(db, { type: 'discover_sources', country: c.code, priority: 3 + c.priority, requested_by: by })) n++;
  return n;
}
