// The Phase 2 sources in the source registry (Monday prompt of 7 Dec 2026, Phase 4 item 1; migration 380).
//
// The procurement portals and the legal text behind the complaint routes are registered by migration 380 with
// collection 'manual': they are searched in the monthly RESEARCH RUN (docs/prompts/MONTHLY-RESEARCH.md) with the written,
// versioned search rules, because a record needs the source's own words quoted and the independent check.
// What CAN be collected automatically is registered here, from the published records, every month: the official pages
// behind them (a route's complaint page, a commitment's instrument). The monthly step "registry-collect" re-reads them and
// change detection turns a changed page into a lead for the next research run. Nothing is published by this.
import type { Db } from '../../db.js';
import { originOf } from '../../core/url.js';

export const PHASE2_DATASETS = ['where-to-turn', 'commitments-tracker', 'public-procurement'] as const;
/** How each new dataset is updated (shown on the Monthly update page). */
export const PHASE2_METHOD: Record<string, string> = {
  'where-to-turn': 'Research run (new jurisdictions and routes); the complaint pages of published routes are re-read automatically for changes.',
  'commitments-tracker': 'Research run (statuses and evidence); the instruments of published promises are re-read automatically for changes.',
  'public-procurement': 'Research run with the written search rules (UK-2, EU-1, US-1); the portals are searched newest first.',
};

const slug = (s: string) => s.toLowerCase().replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const isHttp = (u: unknown): u is string => typeof u === 'string' && /^https:\/\/[^\s]+$/.test(u) && u.length < 1000;

/** Register (idempotently) the official pages of published Where to turn routes and Commitments for change detection. */
export async function registerPhase2Sources(db: Db, by = 'monthly update') {
  const has = async (t: string) => (await db.query<{ t: string | null }>(`SELECT to_regclass($1)::text AS t`, [t])).rows[0]?.t != null;
  const pages: { url: string; name: string; dataset: string; country: string | null }[] = [];
  if (await has('wtt_routes')) {
    for (const r of (await db.query<any>(`SELECT DISTINCT ON (x.complaint_page_url) x.complaint_page_url AS url, coalesce(x.authority_name, o.title) AS name, o.country FROM obs_records o JOIN wtt_routes x ON x.id = o.id
        WHERE o.dataset = 'where-to-turn' AND o.state = 'published' AND x.complaint_page_url IS NOT NULL ORDER BY x.complaint_page_url, o.id`)).rows)
      if (isHttp(r.url)) pages.push({ url: r.url, name: `Complaint page: ${r.name}`.slice(0, 200), dataset: 'where-to-turn', country: /^[A-Z]{2}$/.test(r.country ?? '') ? r.country : null });
  }
  if (await has('ctr_promises')) {
    for (const r of (await db.query<any>(`SELECT DISTINCT ON (x.instrument_url) x.instrument_url AS url, coalesce(x.instrument_name, o.title) AS name FROM obs_records o JOIN ctr_promises x ON x.id = o.id
        WHERE o.dataset = 'commitments-tracker' AND o.state = 'published' AND x.instrument_url IS NOT NULL ORDER BY x.instrument_url, o.id`)).rows)
      if (isHttp(r.url)) pages.push({ url: r.url, name: `Commitment instrument: ${r.name}`.slice(0, 200), dataset: 'commitments-tracker', country: null });
  }
  let added = 0, kept = 0;
  for (const p of pages) {
    const known = (await db.query<{ id: string; datasets: string[] }>(`SELECT id, datasets FROM src_sources WHERE website = $1 OR data_url = $1 LIMIT 1`, [p.url])).rows[0];
    if (known) {
      if (!known.datasets.includes(p.dataset)) await db.query(`UPDATE src_sources SET datasets = array_append(datasets, $2), updated_at = now() WHERE id = $1`, [known.id, p.dataset]);
      kept++; continue;
    }
    const id = `p2-${p.dataset === 'where-to-turn' ? 'wtt' : 'ctr'}-${slug(p.url)}`;
    const ins = await db.query(`INSERT INTO src_sources (id, name, country, jurisdiction, category, official, authority_tier, authority_basis, website, data_url, languages, datasets, connector, connector_config,
        collection, access, priority, enabled, trusted, notes, origin, managed_in_registry, added_by, raw_storage)
      VALUES ($1,$2,$3,$3,$4,true,1,$5,$6,$7,'{}',ARRAY[$8]::text[],$9,$10::jsonb,'automatic','public',6,true,true,$11,'registry',true,$12,'metadata_only') ON CONFLICT (id) DO NOTHING RETURNING id`,
      [id, p.name, p.country, p.dataset === 'where-to-turn' ? 'regulator' : 'company', p.dataset === 'where-to-turn' ? 'category:regulator' : 'category:company',
        originOf(p.url) ?? p.url, p.url, p.dataset, /\.pdf($|\?)/i.test(p.url) ? 'pdf' : 'html_page', JSON.stringify({ method: 'change_detection', from: 'published records' }),
        'Registered from a published record (Phase 4): re-read monthly for changes; a change is a lead for the research run.', by]);
    if (ins.rows.length) added++;
  }
  return { pages: pages.length, added, already_registered: kept };
}

/** Every source of the 14 datasets' entries (counts and the first names), for the Monthly update page. */
export async function sourcesOfDatasets(db: Db, ids: string[]) {
  const rows = (await db.query<{ id: string; name: string; collection: string; enabled: boolean; last_status: string | null; consecutive_failures: number; connector: string }>(
    `SELECT id, name, collection, enabled, last_status, consecutive_failures, connector FROM src_sources WHERE datasets && $1::text[] ORDER BY priority, name`, [ids])).rows;
  return {
    total: rows.length,
    automatic: rows.filter((r) => r.collection === 'automatic' && r.enabled).length,
    research_run: rows.filter((r) => r.collection === 'manual').length,
    failing: rows.filter((r) => r.consecutive_failures > 0).map((r) => ({ id: r.id, name: r.name, last_status: r.last_status, failures: r.consecutive_failures })).slice(0, 20),
    names: rows.slice(0, 12).map((r) => r.name),
  };
}
