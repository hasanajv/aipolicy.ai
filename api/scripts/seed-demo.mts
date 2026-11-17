// Fills a DEMONSTRATION database so the whole platform can be seen populated. Never for a real database.
//
//   DEMO_SEED=1 DATABASE_URL=pglite://<empty folder> npx tsx scripts/seed-demo.mts [--copy-from <pglite folder>]
//
// What it does, and how each part is labelled:
//   - Intelligence Hub: imports the 2026-11 research snapshot (data/snapshot-2026-11) into the review queue, then
//     approves every proposal as "Demonstration seed". In a real database these stay in the queue until an editor has
//     checked each one against the primary text; here they are published so the public pages can be inspected.
//     The records are real instruments with their sources, but NOT verified. Build the site with PUBLIC_DEMO=1 so
//     every page carries the demonstration notice.
//   - Research library: a few real, well-known public documents, entered as external resources with their publishers
//     and links. No authors, DOIs or findings are invented.
//   - News and Weekly (optional, --copy-from): copies articles and editions from another local database in which the
//     real pipeline ran (sourced, AI-assisted, checked). Without it those sections show their designed empty states.
// It refuses to run unless DEMO_SEED=1 and the database is a local PGlite folder.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../src/open-db.ts';
import { migrate } from '../src/migrate.ts';
import { importSnapshot } from '../src/intel/snapshot.ts';
import { applyProposal } from '../src/intel/records.ts';
import { approve as approveEdition } from '../src/weekly/editions.ts';

const url = process.env.DATABASE_URL ?? '';
if (process.env.DEMO_SEED !== '1' || !url.startsWith('pglite://')) {
  console.error('Refusing to run: set DEMO_SEED=1 and DATABASE_URL=pglite://<folder>. This script publishes unverified records and is for demonstration databases only.');
  process.exit(1);
}
const here = path.dirname(fileURLToPath(import.meta.url));
const db = await openDb(url);
await migrate(db);
await db.query(`INSERT INTO settings (key, value) VALUES ('demo.database', '{"demo": true}'::jsonb) ON CONFLICT (key) DO NOTHING`);

// ------------------------------------------------------------------ Intelligence Hub
const imported = await importSnapshot(db, path.join(here, '../data/snapshot-2026-11'), { log: () => {} });
const pending = (await db.query<{ id: string; target_type: string }>(`SELECT id, target_type FROM intel_proposals WHERE status = 'pending' ORDER BY (target_type = 'institution') DESC, created_at`)).rows;
let approved = 0; const failed: Record<string, number> = {};
for (const p of pending) {
  try { await applyProposal(db, p.id, { actor: 'Demonstration seed', publish: true, note: 'Demonstration database: not verified against the primary text.' }); approved++; }
  catch (e) { const m = (e as Error).message.slice(0, 70); failed[m] = (failed[m] ?? 0) + 1; }
}

// ------------------------------------------------------------------ Research library (real public documents, as external resources)
const RESOURCES: [string, string, string, string, string, string, string[]][] = [
  ['report', 'Recommendation of the Council on Artificial Intelligence (OECD AI Principles)', 'OECD', '2019-05-22',
    'The first intergovernmental standard on AI, adopted in 2019 and revised in 2024. It sets five values-based principles and five recommendations for national policies.', 'https://legalinstruments.oecd.org/en/instruments/OECD-LEGAL-0449', ['institutions', 'accountability']],
  ['report', 'Recommendation on the Ethics of Artificial Intelligence', 'UNESCO', '2021-11-23',
    'A global standard on AI ethics adopted by UNESCO member states in November 2021, with policy action areas and a Readiness Assessment Methodology for countries.', 'https://www.unesco.org/en/artificial-intelligence/recommendation-ethics', ['human_oversight', 'accountability']],
  ['resource', 'Artificial Intelligence Risk Management Framework (AI RMF 1.0)', 'National Institute of Standards and Technology (NIST)', '2023-01-26',
    'A voluntary framework for managing AI risks, organised around four functions: Govern, Map, Measure and Manage.', 'https://www.nist.gov/itl/ai-risk-management-framework', ['risk_based', 'standards']],
  ['report', 'International AI Safety Report', 'International AI Safety Report (chaired by Yoshua Bengio)', '2025-01-29',
    'A scientific assessment of the capabilities and risks of general-purpose AI, written by an international panel of independent experts for the AI summit series.', 'https://internationalaisafetyreport.org/', ['ai_safety', 'generative_ai']],
  ['report', 'AI Index Report', 'Stanford Institute for Human-Centered AI (HAI)', '',   // annual; no exact day entered
    'An annual report tracking AI research, technical performance, the economy, and policy and governance, including counts of AI-related laws by country.', 'https://hai.stanford.edu/ai-index', ['innovation', 'institutions']],
  ['dataset', 'OECD.AI Policy Navigator', 'OECD', '2025-07-10',
    'A database of national AI policies and initiatives maintained by the OECD with national contact points, searchable by country, policy instrument and theme.', 'https://oecd.ai/en/dashboards/overview', ['institutions', 'innovation']],
];
let research = 0;
for (const [kind, title, institution, published, summary, link, topics] of RESOURCES) {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
  const day = published || null;
  const r = await db.query(`INSERT INTO research_outputs (kind, title, institution, publisher, published_on, summary, url, peer_review, status, classification, classified_by, created_by, slug, published_at, topics, reviewed_by, reviewed_at)
    SELECT $1,$2,$3,$3,$4::date,$5,$6,'not_applicable','published','public','Demonstration seed','Demonstration seed',$7, now(), $8::text[], 'Demonstration seed', now()
    WHERE NOT EXISTS (SELECT 1 FROM research_outputs WHERE slug = $7) RETURNING id`, [kind, title, institution, day, summary, link, slug, topics]);
  research += r.rows.length;
}

// ------------------------------------------------------------------ News and Weekly, copied from a database where the real pipeline ran
const from = process.argv.includes('--copy-from') ? process.argv[process.argv.indexOf('--copy-from') + 1] : null;
const copied: Record<string, number> = {};
if (from) {
  const src = await openDb(from.startsWith('pglite://') ? from : `pglite://${from}`);
  await migrate(src);   // bring the source to the same schema, so rows fit
  await db.exec(`SET session_replication_role = replica`);
  const tables = ['news_sources', 'news_categories', 'news_tags', 'news_stories', 'news_items', 'news_item_texts', 'news_story_versions', 'news_story_links', 'news_image_assets', 'news_image_variants', 'news_briefings',
    'newsletter_editions', 'newsletter_versions', 'newsletter_candidates'];
  for (const t of tables) {
    const n = (await src.query<{ n: number }>(`SELECT count(*)::int AS n FROM "${t}"`)).rows[0]!.n;
    let done = 0;
    for (let off = 0; off < n; off += 200) {
      const rows = (await src.query<{ j: unknown }>(`SELECT to_jsonb(x) AS j FROM (SELECT * FROM "${t}" ORDER BY 1 OFFSET ${off} LIMIT 200) x`)).rows.map((r) => r.j);
      const r = await db.query(`INSERT INTO "${t}" SELECT * FROM jsonb_populate_recordset(NULL::"${t}", $1::jsonb) ON CONFLICT DO NOTHING RETURNING 1`, [JSON.stringify(rows)]);
      done += r.rows.length;
    }
    copied[t] = done;
  }
  await db.exec(`SET session_replication_role = DEFAULT`);
  await src.close();
}

// Weekly: so the public archive shows an edition, the fullest copied edition that passed every check is approved
// through the normal approval function and marked as distributed (to nobody: no e-mail is sent by this script).
let weeklyShown = 0;
const ed = (await db.query<{ id: string; current_version: number }>(`SELECT e.id, e.current_version FROM newsletter_editions e JOIN newsletter_versions v ON v.edition_id = e.id AND v.version = e.current_version
  WHERE e.status = 'awaiting_approval' AND (v.checks->>'ok') = 'true' ORDER BY length(v.content::text) DESC LIMIT 1`)).rows[0];
if (ed) {
  try {
    await approveEdition(db, ed.id, ed.current_version, 'Demonstration seed');
    await db.query(`UPDATE newsletter_editions SET status = 'distributed', number = coalesce(number, (SELECT coalesce(max(number), 0) + 1 FROM newsletter_editions)), distributed_at = now(), recipients = 0 WHERE id = $1`, [ed.id]);
    weeklyShown = 1;
  } catch (e) { console.error('weekly edition not shown:', (e as Error).message); }
}

const count = async (sql: string) => (await db.query<{ n: number }>(sql)).rows[0]!.n;
console.log(JSON.stringify({
  hub: { proposals_imported: imported.created, approved_for_demo: approved, could_not_be_applied: failed,
    records_published: await count(`SELECT count(*)::int AS n FROM intel_records WHERE state = 'published'`),
    institutions_published: await count(`SELECT count(*)::int AS n FROM intel_institutions WHERE state = 'published'`),
    countries_with_records: await count(`SELECT count(DISTINCT country)::int AS n FROM intel_records WHERE state = 'published' AND country IS NOT NULL`) },
  research_resources_added: research,
  news_published: await count(`SELECT count(*)::int AS n FROM news_stories WHERE status = 'published'`),
  weekly_editions_in_archive: weeklyShown,
  copied,
}, null, 1));
await db.close();
