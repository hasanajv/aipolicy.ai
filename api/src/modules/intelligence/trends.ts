// Time series of published records by database and year (M5.6; brief §9), optionally for one jurisdiction or one sector.
// The year is the record's OWN year (when the incident happened, the instrument was adopted, the system was introduced …;
// each database's rule is in the provenance), not the year aipolicy published it. Records without a year are counted
// apart ("no year recorded"), never spread over years.
//
// THE CAVEAT, carried by every response and shown with every chart: a change in coverage is not a change in prevalence.
// The Bias Registry has no time series here (aggregate only); Governance observations are per indicator and are not counted.
import type { Db } from '../../db.js';
import { ADAPTERS, provenanceOf, publicAdapters, publicDatasets } from './datasets.js';
import { sectorOf } from './sectors.js';
import { NOTES, WORDING } from './notes.js';
import { jurisdiction } from './countries.js';

export const FIRST_YEAR = 1950;   // years before this (or after next year) are kept with "no year recorded": a date-entry slip, not a series point

export async function trends(db: Db, o: { dataset?: string | null; jurisdiction?: string | null; sector?: string | null } = {}) {
  const at = new Date().toISOString();
  const j = o.jurisdiction ? await jurisdiction(db, o.jurisdiction) : null;
  if (o.jurisdiction && !j) return { error: 'unknown_jurisdiction' as const };
  const s = o.sector ? sectorOf(o.sector) : null;
  if (o.sector && !s) return { error: 'unknown_sector' as const };
  const ids = new Set((await publicDatasets(db)).map((d) => d.id));
  if (o.dataset && !ADAPTERS.some((a) => a.id === o.dataset && ids.has(a.id))) return { error: 'unknown_dataset' as const };
  const names = new Map((await publicDatasets(db)).map((d) => [d.id, d]));
  const last = new Date().getUTCFullYear() + 1;
  const series = [];
  for (const a of (await publicAdapters(db)).filter((x) => ids.has(x.id) && (!o.dataset || x.id === o.dataset))) {   // the completeness rule: no hidden sector or year field
    const codes = s ? s.codes[a.id] ?? [] : null;
    if (s && (!a.sectorExpr || !codes!.length)) continue;   // this database has no code for the sector
    const p: unknown[] = [];
    let w = a.where;
    if (j) { p.push(j.code); w += ` AND ${a.countryExpr} = $${p.length}`; }
    if (codes) { p.push(codes); w += ` AND (${a.sectorExpr}) && $${p.length}::text[]`; }
    const rows = (await db.query<any>(`SELECT CASE WHEN ${a.yearExpr} BETWEEN ${FIRST_YEAR} AND ${last} THEN ${a.yearExpr} END AS y, count(*)::int AS n FROM ${a.from} WHERE ${w} GROUP BY 1 ORDER BY 1`, p)).rows;
    const d = names.get(a.id)!;
    series.push({
      dataset: a.id, name: d.name, short_name: d.short_name,
      points: rows.filter((r) => r.y != null).map((r) => ({ year: Number(r.y), published: Number(r.n) })),
      no_year_recorded: Number(rows.find((r) => r.y == null)?.n ?? 0),
      total: rows.reduce((t, r) => t + Number(r.n), 0),
      provenance: provenanceOf(a, at),
    });
  }
  const years = series.flatMap((x) => x.points.map((p) => p.year));
  return {
    wording: WORDING, generated_at: at, caveat: NOTES.coverage_change,
    notes: { coverage_change: NOTES.coverage_change, absence: NOTES.absence, not_ranking: NOTES.not_ranking, published_only: NOTES.published_only, bias_registry: NOTES.bias_registry },
    filters: { dataset: o.dataset ?? null, jurisdiction: j, sector: s ? { code: s.code, label: s.label } : null },
    years: years.length ? { from: Math.min(...years), to: Math.max(...years) } : null,
    series,
  };
}
