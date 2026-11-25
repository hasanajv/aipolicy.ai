// Fixes of the final data and link audit of 25 November 2026 (reports/FINAL-DATA-LINK-AUDIT-2026-11-25.md).
// Reproducible and idempotent: run it again and nothing changes. No record is deleted, held or unpublished here.
//
//   npx tsx scripts/final-audit-fixes-2026-11-25.mts --db <DATABASE_URL> [--dry-run]
//
// What it does, and only this:
//   1. Dead links that the record itself had already replaced. The Law & Standards source repair of 24 November 2026 gave
//      four records a working official address, but three copies of the old, now dead address stayed public:
//      the record's entry under "Developments" (intel_developments.source_url), the evidence list of the Governance
//      observations derived from the record (gov_observations.evidence_refs[].official_url), and, for Singapore, the
//      country-level source attached to two institutions (intel_evidence.url). Each is set to the address in MOVED below:
//      the publisher's own address, already the record's official source, opened on 25 November 2026 (HTTP 200).
//   2. The coverage matrix (GET /v1/coverage, "Coverage by jurisdiction") is recomputed: it was last computed on
//      24 November 2026 09:07 UTC, before the observatories were published, and showed 0 published records for six
//      databases that GET /v1/datasets reports as populated.
//   3. The search index and the versioned dataset snapshots follow, as after every publication step.
// A fresh import needs none of step 1 for records and observations (the seed already carries the working official
// addresses; developments and derived observations are created from them); the one seed line behind the institution
// link is corrected in data/snapshot-2026-11/east_asia_pacific.json (test/seed-reproduces-audits.test.ts).
import { openDb } from '../src/open-db.js';
import { runCoverage } from '../src/jobs/coverage.js';
import { syncSearch } from '../src/modules/search/sync.js';
import { snapshotAll } from '../src/jobs/dataset-snapshots.js';

const BY = 'final-audit-fixes-2026-11-25';
/** old (dead) address → the publisher's working address, with what the audit saw on 25 November 2026. */
export const MOVED: { from: string; to: string; evidence: string; institutions?: boolean }[] = [
  { from: 'https://www.gov.cn/zhengceku/202310/content_6908045.htm', to: 'https://www.gov.cn/zhengce/zhengceku/202310/content_6908045.htm',
    evidence: 'Old address HTTP 404. New address HTTP 200 on the same site with the same document number (content_6908045), page title "关于印发《科技伦理审查办法（试行）》的通知"; it is the record\'s official source since the repair of 24 Nov 2026.' },
  { from: 'https://www.smartnation.gov.sg/nais/', to: 'https://www.smartnation.gov.sg/initiatives/national-ai-strategy/', institutions: true,
    evidence: 'Old address HTTP 404. New address HTTP 200 on the same site, page title "National AI Strategy | Smart Nation Singapore"; it is the record\'s official source since the repair of 24 Nov 2026.' },
  { from: 'https://www.pdpc.gov.sg/guidelines-and-consultation/2024/02/advisory-guidelines-on-use-of-personal-data-in-ai-recommendation-and-decision-systems',
    to: 'https://www.pdpc.gov.sg/-/media/files/pdpc/pdf-files/advisory-guidelines/advisory-guidelines-on-the-use-of-personal-data-in-ai-recommendation-and-decision-systems.pdf',
    evidence: 'Old address (the announcement page) HTTP 404. New address HTTP 200 on the same site: the guidelines themselves (PDF); it is the record\'s official source since the repair of 24 Nov 2026.' },
  { from: 'https://www.srbija.gov.rs/tekst/en/151323/strategy-for-the-development-of-artificial-intelligence-in-the-republic-of-serbia-for-the-period-2020-2025.php',
    to: 'https://ai.gov.rs/vest/en/1296/serbia-adopts-strategy-for-the-development-of-artificial-intelligence-for-the-period-20252030.php',
    evidence: 'Old address redirects to the government home page (and was the 2020-2025 strategy, not the 2025-2030 strategy the entry is about). New address HTTP 200, the Serbian government\'s AI portal, page title "Serbia Adopts Strategy for the Development of Artificial Intelligence for the Period 2025–2030"; it is the record\'s official source since the repair of 24 Nov 2026. Applied to the record\'s development and derived observation only, not to the institution that cites the 2020-2025 text.' },
];

const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
const url = arg('--db') ?? process.env.DATABASE_URL;
if (!url) { console.error('Give the database with --db or DATABASE_URL.'); process.exit(2); }
const dry = process.argv.includes('--dry-run');
const db = await openDb(url);
try {
  let changed = 0;
  const log = async (action: string, target: string, detail: Record<string, unknown>) => {
    if (!dry) await db.query(`INSERT INTO admin_audit (actor_id, actor_name, action, target, detail) VALUES (NULL, $1, $2, $3, $4::jsonb)`, [BY, action, target, JSON.stringify(detail)]);
  };
  for (const m of MOVED) {
    // 1a. Developments: only where the development belongs to a published record whose official address is the new one.
    const devs = (await db.query<{ id: string; headline: string }>(`SELECT d.id, d.headline FROM intel_developments d JOIN intel_records r ON r.id = d.record_id
      WHERE d.source_url = $1 AND r.official_url = $2`, [m.from, m.to])).rows;
    for (const d of devs) {
      if (!dry) await db.query(`UPDATE intel_developments SET source_url = $2, last_checked_at = now() WHERE id = $1`, [d.id, m.to]);
      await log('replaced a dead source address of a development (final audit 25 Nov 2026)', d.id, { headline: d.headline, from: m.from, to: m.to, evidence: m.evidence });
      console.log(`development · ${d.headline.slice(0, 70)} · ${m.from} → ${m.to}`); changed++;
    }
    // 1b. Governance observations: the copy of the record's official address kept in the evidence list.
    const obs = (await db.query<{ id: number; indicator_id: string; jurisdiction: string; evidence_refs: any[] }>(`SELECT id, indicator_id, jurisdiction, evidence_refs FROM gov_observations
      WHERE jsonb_typeof(evidence_refs) = 'array' AND evidence_refs @> $1::jsonb`, [JSON.stringify([{ official_url: m.from }])])).rows;
    for (const o of obs) {
      const refs = [];
      for (const ref of o.evidence_refs) {
        if (ref?.official_url !== m.from || ref?.type !== 'intel_records') { refs.push(ref); continue; }
        const now = (await db.query<{ official_url: string | null }>(`SELECT official_url FROM intel_records WHERE id::text = $1 AND state = 'published'`, [String(ref.id)])).rows[0];
        refs.push(now?.official_url === m.to ? { ...ref, official_url: m.to } : ref);
      }
      if (JSON.stringify(refs) === JSON.stringify(o.evidence_refs)) continue;
      if (!dry) await db.query(`UPDATE gov_observations SET evidence_refs = $2::jsonb, updated_at = now(),
        decision_note = left(concat_ws(' ', decision_note, $3::text), 2000) WHERE id = $1`, [o.id, JSON.stringify(refs),
        `Final audit 25 Nov 2026: the address of an evidence record was brought in line with the record's current official address (${m.to}); the value is unchanged.`]);
      await log('replaced a dead evidence address of a governance observation (final audit 25 Nov 2026)', String(o.id), { indicator: o.indicator_id, jurisdiction: o.jurisdiction, from: m.from, to: m.to, evidence: m.evidence });
      console.log(`governance observation ${o.id} · ${o.indicator_id} ${o.jurisdiction} · ${m.from} → ${m.to}`); changed++;
    }
    // 1c. Institutions: the country-level source (same publisher, same page moved).
    if (m.institutions) {
      const ev = (await db.query<{ id: string; name: string }>(`SELECT e.id, i.name FROM intel_evidence e JOIN intel_institutions i ON i.id = e.institution_id WHERE e.url = $1`, [m.from])).rows;
      for (const e of ev) {
        if (!dry) await db.query(`UPDATE intel_evidence SET url = $2, source_title = coalesce(nullif(source_title, ''), 'National AI Strategy') WHERE id = $1`, [e.id, m.to]);
        await log('replaced a dead source address of an institution (final audit 25 Nov 2026)', String(e.id), { institution: e.name, from: m.from, to: m.to, evidence: m.evidence });
        console.log(`institution source · ${e.name} · ${m.from} → ${m.to}`); changed++;
      }
    }
  }
  console.log(`${dry ? 'Would change' : 'Changed'}: ${changed} address(es).`);
  if (!dry) {
    // 2. Coverage: only when the last run is older than the last publication of an observatory record or observation.
    const stale = (await db.query<{ stale: boolean }>(`SELECT coalesce((SELECT max(started_at) FROM cov_runs WHERE ok), 'epoch'::timestamptz)
      < greatest(coalesce((SELECT max(published_at) FROM obs_records WHERE state = 'published'), 'epoch'::timestamptz),
                 coalesce((SELECT max(confirmed_at) FROM gov_observations WHERE review_state = 'confirmed'), 'epoch'::timestamptz)) AS stale`)).rows[0]!.stale;
    if (stale) { const r = await runCoverage(db, BY); console.log(`Coverage recomputed (${r.cells} cells).`); } else console.log('Coverage is up to date.');
    // 3. Public views follow.
    if (changed || stale) {
      await syncSearch(db, BY);
      const cfg = { registryPublicMin: Number(process.env.REGISTRY_PUBLIC_MIN ?? 50), registryCellMin: Number(process.env.REGISTRY_CELL_MIN ?? 10) };
      const snaps = await snapshotAll(db, cfg, [], BY);
      for (const s of snaps) if (s.created) console.log(`snapshot · ${s.dataset} · ${s.version}`);
    }
  }
} finally { await db.close(); }
