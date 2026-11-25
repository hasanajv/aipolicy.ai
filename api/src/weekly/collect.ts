// aipolicy Monthly (formerly the Weekly) — the unified dataset of an edition's period. One query per module, using each module's own publication state;
// nothing is crawled. Each record is classified by rule, scanned, and stored as a candidate of the edition with the
// minimum fields the newsletter needs. Event date, publication date and discovery date are kept apart, so an old
// development the crawler found this week is not presented as new.
//
//   AIPolicy News     articles published in the period                                    → public
//   Intelligence Hub  verified developments and newly verified records in the period;       → public
//                     milestones due in the 30 days after the period ("what to watch")
//   Research          research outputs, by the classification staff gave them;              → as classified
//                     studies open to the public; study results published in the period    → public
//   Registry          the published, aggregated Registry figures (never individual reports) → public
//   Databases (M7.7)  records newly published in the period in every other listed database:   → public
//                     Incident Map cases, observatory records, approved Governance indicators;
//                     Algorithm Register entries grouped per register jurisdiction; correction
//                     notes published in the period (corr_public_history; records still public)
//   Monthly (245)     records published BEFORE the period whose public content changed in it (Law & Standards and
//                     Incident Map: rec_versions while published; observatories: their public update date), and one
//                     "figures" item per listed database: published records now and before the period, newly published,
//                     updated, corrections, jurisdictions with published records and the first ones of the period.
//                     Counted live under each database's own public rule; never a pipeline figure.
// Every candidate then passes the public gate (public-gate.ts) before selection, at approval and before sending.
import type { Db } from '../db.js';
import { ADAPTERS, publicDatasets } from '../modules/intelligence/datasets.js';
import { resolveSubject } from '../modules/corrections/subjects.js';
import { regionOf } from '../news/stages.js';
import { scan, eligibility, type Classification } from './confidential.js';

interface Candidate {
  ref: string; module: 'news' | 'hub' | 'research' | 'registry' | 'datasets'; title: string; summary: string | null; country: string | null; region: string | null; topic: string | null; dev_type: string | null;
  status_label: string | null; event_date: string | null; published_date: string | null; url: string | null; internal_url: string | null; classification: Classification; verification: string | null; links: string[];
}
const d10 = (v: unknown) => (v == null ? null : new Date(v as string).toISOString().slice(0, 10));

async function gather(db: Db, start: string, end: string, site: string): Promise<Candidate[]> {
  const out: Candidate[] = [];
  const range = [start, end];
  // ---------------------------------------------------------------- AIPolicy News
  for (const r of (await db.query<any>(`SELECT s.id, s.slug, s.headline, s.dek, s.body, s.category, s.jurisdictions, s.event_date, s.published_at, s.confidence,
      (SELECT i.url FROM news_items i JOIN news_sources x ON x.id = i.source_id WHERE i.story_id = s.id ORDER BY x.tier, i.published_at LIMIT 1) AS source_url,
      (SELECT array_agg(kind || ':' || ref) FROM news_story_links l WHERE l.story_id = s.id AND l.kind IN ('record','development')) AS links
    FROM news_stories s WHERE s.status = 'published' AND s.published_at >= $1::date AND s.published_at < $2::date + 1 ORDER BY s.published_at`, range)).rows) {
    const c = r.jurisdictions?.[0] ?? null;
    out.push({ ref: `news:${r.id}`, module: 'news', title: r.headline, summary: [r.dek, (r.body ?? '').split('\n\n')[0]].filter(Boolean).join(' '), country: (r.jurisdictions ?? []).join(',') || null, region: c ? regionOf(c) : null,
      topic: r.category, dev_type: 'news_article', status_label: null, event_date: d10(r.event_date), published_date: d10(r.published_at), url: r.source_url, internal_url: `${site}/news/${r.slug}/`,
      classification: 'public', verification: r.confidence ? `confidence ${r.confidence}; published after review` : 'published', links: (r.links ?? []).map((l: string) => l.replace(/^development:/, 'hub_dev:').replace(/^record:/, 'hub_record:')) });
  }
  // ---------------------------------------------------------------- Intelligence Hub
  for (const r of (await db.query<any>(`SELECT d.id, d.headline, d.summary, d.country, d.category, d.status_after, d.event_on, d.published_at, d.source_url, d.record_id, d.grade, d.confidence, c.slug
    FROM intel_public_developments d LEFT JOIN countries c ON c.code = d.country WHERE d.state = 'published' AND d.published_at >= $1::date AND d.published_at < $2::date + 1`, range)).rows) {
    out.push({ ref: `hub_dev:${r.id}`, module: 'hub', title: r.headline, summary: r.summary, country: r.country, region: r.country ? regionOf(r.country) : null, topic: r.category, dev_type: r.category,
      status_label: r.status_after, event_date: d10(r.event_on), published_date: d10(r.published_at), url: r.source_url, internal_url: r.slug ? `${site}/intelligence-hub/countries/${r.slug}/` : null,
      classification: 'public', verification: `verified; source grade ${r.grade ?? '?'}`, links: r.record_id ? [`hub_record:${r.record_id}`] : [] });
  }
  for (const r of (await db.query<any>(`SELECT r.id, r.title, r.kind, r.subtype, r.status, r.country, r.summary, r.official_url, r.published_at, c.slug FROM intel_records r LEFT JOIN countries c ON c.code = r.country
    WHERE r.state = 'published' AND r.deleted_at IS NULL AND r.published_at >= $1::date AND r.published_at < $2::date + 1`, range)).rows) {
    out.push({ ref: `hub_record:${r.id}`, module: 'hub', title: r.title, summary: r.summary, country: r.country, region: r.country ? regionOf(r.country) : null, topic: r.kind, dev_type: `${r.kind}:${r.subtype ?? ''}`,
      status_label: r.status, event_date: null, published_date: d10(r.published_at), url: r.official_url, internal_url: `${site}/intelligence-hub/record/?id=${r.id}`, classification: 'public', verification: 'verified record', links: [] });
  }
  for (const r of (await db.query<any>(`SELECT m.id, m.title, m.due_on, m.source_url, r.id AS record_id, r.title AS record_title, r.status, r.country FROM intel_milestones m JOIN intel_records r ON r.id = m.record_id
    WHERE m.state = 'published' AND r.state = 'published' AND m.due_on > $1 AND m.due_on <= to_char($1::date + 30, 'YYYY-MM-DD') ORDER BY m.due_on LIMIT 30`, [end])).rows) {
    out.push({ ref: `milestone:${r.id}`, module: 'hub', title: `${r.record_title}: ${r.title}`, summary: null, country: r.country, region: r.country ? regionOf(r.country) : null, topic: 'milestone', dev_type: 'upcoming_milestone',
      status_label: r.status, event_date: String(r.due_on).slice(0, 10), published_date: null, url: r.source_url, internal_url: `${site}/intelligence-hub/record/?id=${r.record_id}`, classification: 'public', verification: 'verified record', links: [`hub_record:${r.record_id}`] });
  }
  // ---------------------------------------------------------------- Research
  for (const r of (await db.query<any>(`SELECT * FROM research_outputs WHERE (published_on BETWEEN $1::date AND $2::date) OR (updated_at >= $1::date AND updated_at < $2::date + 1)`, range)).rows) {
    out.push({ ref: `research:${r.id}`, module: 'research', title: r.title, summary: [r.summary, r.key_findings ? `Key findings: ${r.key_findings}` : null].filter(Boolean).join(' '), country: null, region: null, topic: r.topic, dev_type: r.kind,
      status_label: `${r.status}; ${r.peer_review.replace(/_/g, ' ')}`, event_date: null, published_date: d10(r.published_on), url: r.url, internal_url: null, classification: r.classification, verification: r.classified_by ? `classified by ${r.classified_by}` : 'not classified', links: [] });
  }
  for (const r of (await db.query<any>(`SELECT id, slug, title, summary, status, launched_at, results_published_at FROM experiments
    WHERE (status = 'live' AND launched_at IS NOT NULL) OR (results_published_at >= $1::date AND results_published_at < $2::date + 1)`, range)).rows) {
    const results = r.results_published_at && d10(r.results_published_at)! >= start;
    out.push({ ref: `study:${r.id}`, module: 'research', title: results ? `Results published: ${r.title}` : `Open study: ${r.title}`, summary: r.summary, country: null, region: null, topic: 'study', dev_type: results ? 'study_results' : 'open_study',
      status_label: r.status, event_date: null, published_date: d10(results ? r.results_published_at : r.launched_at), url: `${site}/experiments/${r.slug}/`, internal_url: `${site}/experiments/${r.slug}/`, classification: 'public', verification: 'pre-registered study', links: [] });
  }
  // ---------------------------------------------------------------- Databases (M7.7): newly published records
  // Law & Standards records come in above as 'hub'. Only listed databases; each by its own public rule (the intelligence
  // adapters, the same rule as the database's public route). The Bias Registry has no adapter: aggregates only, below.
  const listed = new Set((await publicDatasets(db)).map((d) => d.id));
  for (const a of ADAPTERS) {
    if (!listed.has(a.id) || a.id === 'law-and-standards') continue;
    if (a.id === 'algorithm-register') {
      for (const g of (await db.query<any>(`SELECT coalesce(${a.countryExpr}, 'none') AS country, count(*)::int AS n, min(r.created_at) AS first, max(r.created_at) AS last FROM ${a.from}
          WHERE ${a.where} AND r.created_at >= $1::date AND r.created_at < $2::date + 1 GROUP BY 1 ORDER BY 2 DESC LIMIT 30`, range)).rows) {
        out.push({ ref: `dataset:algorithm-register:group:${g.country}`, module: 'datasets', title: `${g.n} new ${g.n === 1 ? 'entry' : 'entries'} in the Algorithm Register${g.country !== 'none' ? ` (${g.country})` : ''}`,
          summary: `Entries newly taken from the official algorithm register${g.country !== 'none' ? ` of ${g.country}` : ''} in the period, as the register publishes them.`, country: g.country !== 'none' ? g.country : null,
          region: g.country !== 'none' ? regionOf(g.country) : null, topic: 'algorithm-register', dev_type: 'register_entries', status_label: 'listed from the official register', event_date: null, published_date: d10(g.last),
          url: null, internal_url: `${site}/intelligence-hub/algorithm-register/`, classification: 'public', verification: 'official register entries (not verified individually by aipolicy)', links: [] });
      }
      continue;
    }
    for (const r of (await db.query<any>(`SELECT ${a.idExpr} AS id, ${a.titleExpr} AS title, ${a.countryExpr} AS country, ${a.publishedExpr} AS at, to_jsonb(r)->>'summary' AS summary FROM ${a.from}
        WHERE ${a.where} AND ${a.publishedExpr} >= $1::date AND ${a.publishedExpr} < $2::date + 1 ORDER BY ${a.publishedExpr} LIMIT 60`, range)).rows) {
      out.push({ ref: `dataset:${a.id}:${r.id}`, module: 'datasets', title: String(r.title ?? r.id), summary: r.summary || null, country: r.country, region: r.country ? regionOf(r.country) : null,
        topic: a.id, dev_type: `${a.id}_record`, status_label: 'published after review', event_date: null, published_date: d10(r.at), url: null, internal_url: `${site}${a.page(String(r.id))}`,
        classification: 'public', verification: 'checked against its sources and published by a person', links: [] });
    }
  }
  if (listed.has('governance-implementation')) {
    for (const r of (await db.query<any>(`SELECT id, name, operational_definition, approved_at FROM gov_indicators WHERE status = 'approved' AND approved_at >= $1::date AND approved_at < $2::date + 1`, range)).rows) {
      out.push({ ref: `dataset:governance-implementation:${r.id}`, module: 'datasets', title: `Indicator approved: ${r.name}`, summary: r.operational_definition || null, country: null, region: null,
        topic: 'governance-implementation', dev_type: 'governance_indicator', status_label: 'approved by a researcher', event_date: null, published_date: d10(r.approved_at), url: null,
        internal_url: `${site}/governance-implementation/indicator/?id=${encodeURIComponent(r.id)}`, classification: 'public', verification: 'codebook entry approved by a researcher', links: [] });
    }
  }
  // ---------------------------------------------------------------- Monthly (migration 245): updated records and figures
  const fresh = new Set(out.map((c) => c.ref));
  const changed: Record<string, number> = {};
  const nameOf = new Map((await publicDatasets(db)).map((d) => [d.id, d.name]));
  for (const a of ADAPTERS) {
    if (!listed.has(a.id) || a.id === 'algorithm-register') continue;
    const versioned = a.recordType === 'im_cases' || a.recordType === 'intel_records';
    for (const r of (await db.query<any>(versioned
      ? `SELECT ${a.idExpr} AS id, ${a.titleExpr} AS title, ${a.countryExpr} AS country, max(v.at) AS at, to_jsonb(r)->>'summary' AS summary FROM ${a.from}
           JOIN rec_versions v ON v.subject_type = '${a.recordType}' AND v.subject_id = ${a.idExpr} AND v.version > 1 AND v.pub_state = 'published' AND v.changes <> '{}'::jsonb
             AND v.at >= $1::date AND v.at < $2::date + 1
         WHERE ${a.where} AND ${a.publishedExpr} < $1::date GROUP BY 1, 2, 3, 5 ORDER BY 4 LIMIT 60`
      : `SELECT ${a.idExpr} AS id, ${a.titleExpr} AS title, ${a.countryExpr} AS country, ${a.updatedExpr} AS at, to_jsonb(r)->>'summary' AS summary FROM ${a.from}
         WHERE ${a.where} AND ${a.publishedExpr} < $1::date AND ${a.updatedExpr} >= $1::date AND ${a.updatedExpr} < $2::date + 1 ORDER BY 4 LIMIT 60`, range)).rows) {
      const ref = a.id === 'law-and-standards' ? `hub_record:${r.id}` : `dataset:${a.id}:${r.id}`;
      if (fresh.has(ref)) continue;
      changed[a.id] = (changed[a.id] ?? 0) + 1;
      out.push({ ref, module: a.id === 'law-and-standards' ? 'hub' : 'datasets', title: String(r.title ?? r.id), summary: r.summary || null, country: r.country, region: r.country ? regionOf(r.country) : null,
        topic: a.id, dev_type: `${a.id}_changed`, status_label: 'published record, updated after review', event_date: null, published_date: d10(r.at), url: null, internal_url: `${site}${a.page(String(r.id))}`,
        classification: 'public', verification: 'checked against its sources; the update was published by a person', links: [] });
    }
  }
  const corrections = (await db.query<any>(`SELECT entry_id, dataset, subject_type, subject_id, kind, date, text, published_at FROM corr_public_history WHERE state = 'published' AND date >= $1::date AND date <= $2::date ORDER BY date LIMIT 40`, range)).rows;
  const corrSubjects = new Map<string, Awaited<ReturnType<typeof resolveSubject>>>();
  for (const e of corrections) corrSubjects.set(e.entry_id, await resolveSubject(db, e.dataset, e.subject_id, e.subject_type));
  for (const a of ADAPTERS) {
    if (!listed.has(a.id)) continue;
    const reg = a.id === 'algorithm-register';
    const pub = reg ? 'r.created_at' : a.publishedExpr;
    const f = (await db.query<any>(`SELECT count(*)::int AS total, count(*) FILTER (WHERE ${pub} < $1::date)::int AS before,
        count(*) FILTER (WHERE ${pub} >= $1::date AND ${pub} < $2::date + 1)::int AS fresh,
        count(DISTINCT ${a.countryExpr})::int AS jur, count(DISTINCT ${a.countryExpr}) FILTER (WHERE ${pub} < $1::date)::int AS jur_before,
        coalesce(array_agg(DISTINCT ${a.countryExpr}) FILTER (WHERE ${pub} >= $1::date AND ${pub} < $2::date + 1 AND ${a.countryExpr} IS NOT NULL), '{}') AS jur_period,
        coalesce(array_agg(DISTINCT ${a.countryExpr}) FILTER (WHERE ${pub} < $1::date AND ${a.countryExpr} IS NOT NULL), '{}') AS jur_old
      FROM ${a.from} WHERE ${a.where}`, range)).rows[0];
    if (!f || !f.total) continue;
    const upd = reg ? (await db.query<{ n: number }>(`SELECT count(DISTINCT v.subject_id)::int AS n FROM rec_versions v JOIN algo_systems r ON r.id = v.subject_id
        WHERE v.subject_type = 'algo_systems' AND v.version > 1 AND v.changes <> '{}'::jsonb AND v.at >= $1::date AND v.at < $2::date + 1 AND r.hidden_at IS NULL AND r.withdrawn_at IS NULL AND r.created_at < $1::date`, range)).rows[0]!.n : (changed[a.id] ?? 0);
    const corr = corrections.filter((e) => e.dataset === a.id && corrSubjects.get(e.entry_id)).length;
    const old = new Set<string>(f.jur_old);
    const first = (f.jur_period as string[]).filter((c) => !old.has(c)).sort();
    const summary = [`Published records now: ${f.total}, in ${f.jur} jurisdictions.`, `Published before the period and still public: ${f.before}, in ${f.jur_before} jurisdictions.`,
      `Newly published in the period: ${f.fresh}.`, `Updated in the period: ${upd}.`, `Corrections published in the period: ${corr}.`,
      first.length ? `First published records for: ${first.join(', ')}.` : 'No jurisdiction received its first published record in the period.'].join(' ');
    const name = nameOf.get(a.id) ?? a.id;
    out.push({ ref: `figures:${a.id}`, module: 'datasets', title: `${name}: figures for the period`, summary, country: null, region: null, topic: a.id, dev_type: 'dataset_figures',
      status_label: 'counted live from the published records', event_date: null, published_date: end, url: null, internal_url: `${site}${(await db.query<{ page_url: string | null }>(`SELECT page_url FROM ds_datasets WHERE id = $1`, [a.id])).rows[0]?.page_url ?? '/'}`,
      classification: 'public', verification: 'counted under the database\'s own public rule', links: [] });
  }
  // Correction notes published in the period, about records that are still public.
  for (const e of corrections) {
    const s = corrSubjects.get(e.entry_id);
    if (!s) continue;
    out.push({ ref: `correction:${e.entry_id}`, module: 'datasets', title: `${e.kind === 'update' ? 'Update' : e.kind === 'clarification' ? 'Clarification' : 'Correction'}: ${s.title}`, summary: e.text, country: s.country,
      region: s.country ? regionOf(s.country) : null, topic: 'corrections', dev_type: 'correction', status_label: 'published correction note', event_date: null, published_date: d10(e.date), url: null,
      internal_url: `${site}${s.page_url}`, classification: 'public', verification: 'written and published by a person', links: [] });
  }
  // ---------------------------------------------------------------- Registry: published aggregate figures only
  const pulse = (await db.query<any>(`SELECT id, period_start, period_end, data FROM registry_pulse WHERE created_at >= $1::date AND created_at < $2::date + 1 ORDER BY created_at DESC LIMIT 1`, range)).rows[0];
  if (pulse && pulse.data?.live) {
    out.push({ ref: `registry:pulse:${pulse.id}`, module: 'registry', title: 'Registry figures for the last two weeks', summary: JSON.stringify(pulse.data.facts ?? pulse.data).slice(0, 700), country: null, region: null, topic: 'registry',
      dev_type: 'registry_statistics', status_label: 'published aggregate', event_date: null, published_date: d10(pulse.period_end), url: `${site}/registry/`, internal_url: `${site}/registry/`, classification: 'public', verification: 'aggregated; small groups suppressed', links: [] });
  }
  return out;
}

/** Store the candidates of an edition with their classification, scan result and eligibility. */
export async function collectCandidates(db: Db, editionId: string, start: string, end: string, site: string) {
  const before = (await db.query<{ ref: string; approved_by: string | null; cite: string }>(`SELECT ref, approved_by, cite FROM newsletter_candidates WHERE edition_id = $1`, [editionId])).rows;
  const prev = new Map(before.map((r) => [r.ref, r.approved_by]));
  // An item keeps its citation label (N3, H1…) when the candidates are collected again: text already written cites it.
  const prevCite = new Map(before.map((r) => [r.ref, r.cite]));
  const cands = await gather(db, start, end, site);
  await db.query(`DELETE FROM newsletter_candidates WHERE edition_id = $1`, [editionId]);
  const prefix: Record<string, string> = { news: 'N', hub: 'H', research: 'R', registry: 'G', datasets: 'D' };
  const counters: Record<string, number> = {};
  for (const r of before) { const m = /^([A-Z])(\d+)$/.exec(r.cite); if (m) { const mod = Object.keys(prefix).find((k) => prefix[k] === m[1]); if (mod) counters[mod] = Math.max(counters[mod] ?? 0, Number(m[2])); } }
  const stats = { total: 0, eligible: 0, excluded: 0, needsApproval: 0, blockedByScan: 0 };
  for (const c of cands) {
    const pii = scan([c.title, c.summary].filter(Boolean).join(' '));
    const approvedBy = prev.get(c.ref) ?? null;
    const e = eligibility(c.classification, approvedBy, pii);
    const cite = prevCite.get(c.ref) ?? `${prefix[c.module]}${(counters[c.module] = (counters[c.module] ?? 0) + 1)}`;
    await db.query(`INSERT INTO newsletter_candidates (edition_id, ref, module, cite, title, summary, country, region, topic, dev_type, status_label, event_date, published_date, url, internal_url, classification, eligible, eligibility_reason, approved_by, verification, pii, cluster)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)`,
      [editionId, c.ref, c.module, cite, c.title.slice(0, 400), c.summary?.slice(0, 2000) ?? null, c.country, c.region, c.topic, c.dev_type, c.status_label, c.event_date, c.published_date, c.url, c.internal_url,
        c.classification, e.eligible, e.reason, approvedBy, c.verification, pii, c.links.length ? JSON.stringify(c.links) : null]);
    stats.total++;
    if (e.eligible) stats.eligible++; else stats.excluded++;
    if (c.classification === 'public_with_approval' && !approvedBy) stats.needsApproval++;
    if (pii.length) stats.blockedByScan++;
  }
  return stats;
}
