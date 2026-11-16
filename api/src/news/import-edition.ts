// Loads an edition file (api/editions/YYYY-MM-DD.json) onto the News desk as drafts for editors to check.
// Nothing is published: every story arrives as "proposed" (or "rejected", with its reason).
// Usage: npm run news:import -- editions/2026-11-15.json
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';

type Src = [title: string, publisher: string, tier: number, category: string, url: string];
interface Story { status: 'proposed' | 'awaiting_verification' | 'rejected'; kind?: string; jurisdictions?: string[]; topics?: string[]; significance?: number; headline: string | null; dek?: string; why_it_matters?: string;
  sources: Src[]; editor_note?: string; reject_reason?: string; raw?: string }

export async function importEdition(db: Db, file: string) {
  const ed = JSON.parse(fs.readFileSync(file, 'utf8')) as { date: string; stories: Story[] };
  let n = 0;
  for (const s of ed.stories) {
    const sid = (await db.query<{ id: string }>(`INSERT INTO news_stories (status, headline, dek, why_it_matters, kind, jurisdictions, topics, significance, grounding, reject_reason, rejected_by_ai, drafted_at, first_seen_at)
      VALUES (CASE WHEN $1 = 'proposed' THEN 'awaiting_verification' ELSE $1 END,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,false,now(),now()) RETURNING id`,
      [s.status, s.headline, s.dek ?? null, s.why_it_matters || null, s.kind ?? null, s.jurisdictions ?? [], s.topics ?? [], s.significance ?? null,
        JSON.stringify({ ok: false, issues: ['Gathered by web search: check against the full article before publishing', ...(s.editor_note ? [s.editor_note] : [])] }), s.reject_reason ?? null])).rows[0]!.id;
    let primary: string | null = null;
    for (const [title, publisher, tier, category, url] of s.sources) {
      const host = new URL(url).hostname;
      const srcId = 'edition-' + host.replace(/[^a-z0-9]+/g, '-').slice(0, 40);
      await db.query(`INSERT INTO news_sources (id, name, homepage, kind, active, ai_only, category, tier, purpose, managed_in_admin) VALUES ($1,$2,$3,'rss',false,false,$4,$5,'news',true) ON CONFLICT (id) DO NOTHING`,
        [srcId, publisher, `https://${host}`, category, tier]);
      const id = crypto.createHash('sha256').update(url).digest('hex').slice(0, 32);
      await db.query(`INSERT INTO news_items (id, source_id, title, url, published_at, story_id) VALUES ($1,$2,$3,$4,$5::date,$6) ON CONFLICT (id) DO UPDATE SET story_id = EXCLUDED.story_id`,
        [id, srcId, title, url, ed.date, sid]);
      primary ??= id;
    }
    await db.query('UPDATE news_stories SET primary_item = $2 WHERE id = $1', [sid, primary]);
    n++;
  }
  return n;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const db = await openDb(loadConfig().databaseUrl);
  console.log(`Loaded ${await importEdition(db, path.resolve(process.argv[2] ?? 'editions/2026-11-15.json'))} stories onto the News desk.`);
  await db.close();
}
