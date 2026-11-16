// The Intelligence Hub source registry: the newsroom's sources table, extended (one registry, one place to manage it).
//   - official sources of news-sources.json (governments, regulators, parliaments, courts, multilateral and standards
//     bodies) are monitored by the hub crawler too;
//   - hub-sources.json adds official sources the newsroom does not need (legislation feeds, parliaments, AI offices);
//   - a source edited in the admin panel (managed_in_admin) is never overwritten by these files.
import fs from 'node:fs';
import type { Db } from '../db.js';
import { syncSources, loadSources } from '../news/ingest.js';
import { gradeOf } from './taxonomy.js';

const OFFICIAL = ['government', 'regulator', 'parliament', 'court', 'gazette', 'multilateral', 'standards'];
interface HubSource { id: string; name: string; homepage: string; crawlMethod: string; feed: string | null; startUrls: string[]; country: string; category: string; language: string; aiOnly: boolean; frequencyHours: number; priority: number }

export function loadHubSources(file = new URL('../../hub-sources.json', import.meta.url)): HubSource[] {
  return JSON.parse(fs.readFileSync(file, 'utf8')).sources;
}

export async function syncHubSources(db: Db) {
  await syncSources(db, loadSources());
  for (const s of loadHubSources()) {
    await db.query(`INSERT INTO news_sources (id, name, homepage, kind, feed_url, jurisdiction, country, ai_only, active, category, region, tier, purpose, language, hub, crawl_method, start_urls, frequency_hours, priority, grade, languages, to_newsroom)
      VALUES ($1,$2,$3,'rss',$4,$5,$5,$6,true,$7,NULL,1,'hub',$8,true,$9,$10,$11,$12,$13,ARRAY[$8],false)
      ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, homepage = EXCLUDED.homepage, feed_url = EXCLUDED.feed_url, country = EXCLUDED.country, ai_only = EXCLUDED.ai_only, category = EXCLUDED.category,
        language = EXCLUDED.language, crawl_method = EXCLUDED.crawl_method, start_urls = EXCLUDED.start_urls, frequency_hours = EXCLUDED.frequency_hours, priority = EXCLUDED.priority, grade = EXCLUDED.grade, hub = true
      WHERE NOT news_sources.managed_in_admin`,
      [s.id, s.name, s.homepage, s.feed, s.country, s.aiOnly, s.category, s.language, s.crawlMethod, s.startUrls, s.frequencyHours, s.priority, gradeOf(s.category)]);
    if (/^[A-Z]{2}$|^EU$|^INT$/.test(s.country)) await db.query('INSERT INTO intel_source_countries (source_id, country) VALUES ($1,$2) ON CONFLICT DO NOTHING', [s.id, s.country]);
  }
  // Official newsroom sources join the hub once (afterwards their hub settings belong to the admin panel).
  const done = (await db.query(`SELECT 1 FROM settings WHERE key = 'intel.sources_seeded'`)).rows.length;
  if (!done) {
    await db.query(`UPDATE news_sources SET hub = true, grade = coalesce(grade, CASE WHEN category IN ('multilateral','standards') THEN 'B' ELSE 'A' END),
        crawl_method = CASE kind WHEN 'federal_register' THEN 'api' WHEN 'gdelt' THEN 'search' WHEN 'page' THEN 'html_listing' ELSE 'feed' END,
        start_urls = CASE WHEN kind = 'page' AND newsroom_url IS NOT NULL THEN ARRAY[newsroom_url] ELSE start_urls END,
        frequency_hours = CASE WHEN category IN ('government','regulator') THEN 24 ELSE 48 END
      WHERE category = ANY($1::text[]) AND purpose <> 'hub' AND NOT managed_in_admin`, [OFFICIAL]);
    await db.query(`INSERT INTO intel_source_countries (source_id, country) SELECT s.id, s.country FROM news_sources s JOIN countries c ON c.code = s.country WHERE s.hub ON CONFLICT DO NOTHING`);
    await db.query(`INSERT INTO settings (key, value, updated_by) VALUES ('intel.sources_seeded', 'true'::jsonb, 'migration') ON CONFLICT (key) DO NOTHING`);
  }
}
