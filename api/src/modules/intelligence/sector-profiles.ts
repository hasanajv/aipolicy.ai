// Sector profiles and sector comparisons (M5.5, M5.6), from published data only, through the open table of correspondences
// in sectors.ts. Only databases that carry a sector field take part (the Enforcement tracker, the Bias Registry and the
// Governance observatory do not). Algorithm Register counts are split by how the sector was assigned (stated by the source
// register / confirmed by a person); a sector from a keyword rule alone is not counted (owner, 24 Nov 2026). Jurisdictions are listed by name.
import type { Db } from '../../db.js';
import { iso, provenanceOf, publicAdapters, publicDatasets, type Adapter } from './datasets.js';
import { crosswalk, SECTORS, sectorOf, type SectorDef } from './sectors.js';
import { NOTES, WORDING } from './notes.js';
import { jurisdiction } from './countries.js';
import { NO_RECORDS_PUBLISHED } from '../coverage/public.js';

const sectorAdapters = async (db: Db) => {
  const ids = new Set((await publicDatasets(db)).map((d) => d.id));
  return (await publicAdapters(db)).filter((a) => a.sectorExpr && ids.has(a.id));   // the completeness rule: no hidden sector field
};
const dsName = (ds: { id: string; name: string; short_name: string | null }[], id: string) => { const d = ds.find((x) => x.id === id); return { name: d?.name ?? id, short_name: d?.short_name ?? null }; };
const codesFor = (s: SectorDef, a: Adapter) => s.codes[a.id] ?? [];

/** Published records of one database in one sector (optionally one jurisdiction): total, by basis (Register), latest update. */
async function sectorCount(db: Db, a: Adapter, codes: string[], j: string | null) {
  if (!codes.length) return null;   // this database has no code for the sector
  const p: unknown[] = [codes];
  let w = `${a.where} AND (${a.sectorExpr}) && $1::text[]`;
  if (j) { p.push(j); w += ` AND ${a.countryExpr} = $2`; }
  // Register: keyword_rule stays in the answer and is 0 since 24 Nov 2026 (a rule-coded sector is not counted until a person checks it).
  const basis = a.sectorBasisExpr ? `, count(*) FILTER (WHERE ${a.sectorBasisExpr} IN ('source_field','extracted'))::int AS stated, count(*) FILTER (WHERE ${a.sectorBasisExpr} = 'rule')::int AS rule,
    count(*) FILTER (WHERE ${a.sectorBasisExpr} = 'human_confirmed')::int AS person` : '';
  const r = (await db.query<any>(`SELECT count(*)::int AS n, max(${a.updatedExpr}) AS u ${basis} FROM ${a.from} WHERE ${w}`, p)).rows[0];
  return { published: Number(r.n), latest_update: iso(r.u), ...(a.sectorBasisExpr ? { by_basis: { stated_by_source: Number(r.stated), confirmed_by_person: Number(r.person), keyword_rule: Number(r.rule) } } : {}) };
}

/** Published records with no sector a profile counts (no code, or other / not stated / not coded …). */
async function withoutSector(db: Db, a: Adapter, j: string | null) {
  const all = [...new Set(SECTORS.flatMap((s) => codesFor(s, a)))];
  const p: unknown[] = [all];
  let w = `${a.where} AND NOT ((${a.sectorExpr}) && $1::text[])`;
  if (j) { p.push(j); w += ` AND ${a.countryExpr} = $2`; }
  return Number((await db.query<any>(`SELECT count(*)::int AS n FROM ${a.from} WHERE ${w}`, p)).rows[0].n);
}

export async function sectorList(db: Db) {
  const at = new Date().toISOString();
  const adapters = await sectorAdapters(db);
  const items = [];
  for (const s of SECTORS) {
    const per: Record<string, unknown> = {};
    for (const a of adapters) per[a.id] = await sectorCount(db, a, codesFor(s, a), null);
    items.push({ code: s.code, label: s.label, datasets: per, profile: `/v1/intelligence/sectors/${s.code}` });
  }
  const none: Record<string, number> = {};
  for (const a of adapters) none[a.id] = await withoutSector(db, a, null);
  return { wording: WORDING, generated_at: at, order: 'sectors by name', notes: { sectors: NOTES.sectors, register_basis: NOTES.register_basis, not_ranking: NOTES.not_ranking, absence: NOTES.absence },
    datasets: await Promise.all(adapters.map(async (a) => ({ id: a.id, ...dsName(await publicDatasets(db), a.id), provenance: provenanceOf(a, at) }))), items, without_sector: none, crosswalk: crosswalk(adapters.map((a) => a.id)), no_records_label: NO_RECORDS_PUBLISHED };
}

export async function sectorProfile(db: Db, s: SectorDef, o: { jurisdiction?: string | null } = {}) {
  const at = new Date().toISOString();
  const j = o.jurisdiction ? await jurisdiction(db, o.jurisdiction) : null;
  if (o.jurisdiction && !j) return null;
  const adapters = await sectorAdapters(db);
  const names = new Map((await publicDatasets(db)).map((d) => [d.id, d]));
  const blocks = [];
  const byJur = new Map<string, Record<string, number>>();
  for (const a of adapters) {
    const codes = codesFor(s, a);
    const c = await sectorCount(db, a, codes, j?.code ?? null);
    let latest: any[] = [];
    if (c && c.published) {
      const p: unknown[] = [codes];
      let w = `${a.where} AND (${a.sectorExpr}) && $1::text[]`;
      if (j) { p.push(j.code); w += ` AND ${a.countryExpr} = $2`; }
      latest = (await db.query<any>(`SELECT ${a.idExpr} AS id, ${a.titleExpr} AS title, ${a.countryExpr} AS country, ${a.publishedExpr} AS p FROM ${a.from} WHERE ${w}
        ORDER BY ${a.publishedExpr} DESC NULLS LAST, ${a.idExpr} LIMIT 5`, p)).rows.map((r) => ({ id: String(r.id), title: r.title, country: r.country, url: a.page(String(r.id)), published_at: iso(r.p) }));
      if (!j) for (const r of (await db.query<any>(`SELECT ${a.countryExpr} AS j, count(*)::int AS n FROM ${a.from} WHERE ${w} GROUP BY 1`, p)).rows)
        if (r.j) byJur.set(r.j, { ...(byJur.get(r.j) ?? {}), [a.id]: Number(r.n) });
    }
    const d = names.get(a.id)!;
    blocks.push({ dataset: a.id, name: d.name, short_name: d.short_name, page_url: d.page_url, codes: codes.map((x) => x), counted: !!codes.length,
      ...(c ?? { published: null }), label: c && !c.published ? NO_RECORDS_PUBLISHED : null, latest_records: latest, provenance: provenanceOf(a, at) });
  }
  const jnames = byJur.size ? new Map((await db.query<any>(`SELECT code, name FROM countries WHERE code = ANY($1::text[])`, [[...byJur.keys()]])).rows.map((r) => [r.code, r.name])) : new Map();
  return {
    wording: WORDING, generated_at: at, sector: { code: s.code, label: s.label, note: s.note ?? null }, jurisdiction: j,
    notes: { sectors: NOTES.sectors, register_basis: NOTES.register_basis, not_ranking: NOTES.not_ranking, absence: NOTES.absence, published_only: NOTES.published_only },
    datasets: blocks,
    jurisdictions: j ? null : [...byJur.entries()].map(([code, per]) => ({ code, name: jnames.get(code) ?? code, published: per }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en') || a.code.localeCompare(b.code)),
    crosswalk: crosswalk(adapters.map((a) => a.id)).filter((x) => x.code === s.code),
  };
}

/** Side by side: 2–6 sectors (by name), optionally in one jurisdiction; per database, published records. */
export async function compareSectors(db: Db, codes: string[], o: { jurisdiction?: string | null } = {}) {
  const at = new Date().toISOString();
  const j = o.jurisdiction ? await jurisdiction(db, o.jurisdiction) : null;
  const ss = [...new Set(codes)].map(sectorOf).filter((x): x is SectorDef => !!x).sort((a, b) => a.label.localeCompare(b.label, 'en'));
  const adapters = await sectorAdapters(db);
  const names = new Map((await publicDatasets(db)).map((d) => [d.id, d]));
  const rows = [];
  for (const a of adapters) {
    const cells: Record<string, unknown> = {};
    for (const s of ss) cells[s.code] = await sectorCount(db, a, codesFor(s, a), j?.code ?? null);
    rows.push({ dataset: a.id, name: names.get(a.id)!.name, short_name: names.get(a.id)!.short_name, cells, provenance: provenanceOf(a, at) });
  }
  return { wording: WORDING, generated_at: at, order: 'sectors by name', jurisdiction: j, sectors: ss.map((s) => ({ code: s.code, label: s.label, note: s.note ?? null })), datasets: rows,
    notes: { sectors: NOTES.sectors, register_basis: NOTES.register_basis, not_ranking: NOTES.not_ranking, absence: NOTES.absence }, crosswalk: crosswalk(adapters.map((a) => a.id)).filter((x) => ss.some((s) => s.code === x.code)) };
}
