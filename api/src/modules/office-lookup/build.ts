// The public office index (Monday prompt of 7 Dec 2026, Phase 9 A.1; docs/OFFICE-LOOKUP.md §2; migration 382).
// Built only from the Global Algorithm Register's own rows (algo_systems.public_body), never researched or written by AI.
//
// Grouping: one body per (country, level of government, region, normalised name). The normalisation is the register's
// existing one (merge.ts norm = body_norm, docs/DEDUPLICATION.md): letter case, accents and punctuation are ignored.
// Two written forms that only this normalisation makes equal are an AUTOMATIC MERGE: each is logged in ofl_merges as
// 'auto_same_norm' and counts as checked only after the independent checker marks it; a form the checker marks
// "different" or "unclear" is split back into its own body on the next build (unclear merges stay separate, never
// guessed). Likely variants the normalisation does NOT make equal (a name with and without its abbreviation in
// brackets, an abbreviation used alone) are only PROPOSED ('proposed'), never merged by the rules.
// A body with no live system any more is kept and marked gone_at (never deleted). Fields a person set in admin
// (ofl_bodies.edited) win over the rebuild.
import crypto from 'node:crypto';
import type { Db } from '../../db.js';
import { norm } from '../../algorithms/merge.js';
import { countryName } from '../../algorithms/constants.js';

export const LEVEL_KEYS = ['supranational', 'national', 'regional', 'local', 'other_public'] as const;
export const EDITABLE = ['name', 'abbreviations', 'parent', 'website', 'contact_page', 'level', 'region'] as const;

export const bodyId = (jurisdiction: string, level: string, region: string, key: string) =>
  'PO-' + crypto.createHash('sha256').update(`${jurisdiction}\u001f${level}\u001f${region}\u001f${key}`).digest('hex').slice(0, 10).toUpperCase();

/** Abbreviations a written form states itself: a short all-capital word in brackets, or the whole form when it is one. */
export function abbreviationsOf(name: string): string[] {
  const out = new Set<string>();
  for (const m of name.matchAll(/[(\[]\s*([A-ZÄÖÜÉÈ][A-ZÄÖÜÉÈ0-9&.-]{1,9})\s*[)\]]/g)) out.add(m[1]!.replace(/\.$/, ''));
  const whole = name.trim();
  if (/^[A-ZÄÖÜÉÈ][A-ZÄÖÜÉÈ0-9&-]{1,9}$/.test(whole)) out.add(whole);
  return [...out];
}
/** The form without its bracketed abbreviation ("Steueramt (KStA)" → "steueramt"). */
const withoutBrackets = (name: string) => norm(name.replace(/[(\[][^)\]]{1,12}[)\]]/g, ' '));

interface Row { id: string; jurisdiction: string; level: string; subnational_unit: string | null; public_body: string; public_body_type: string | null; language: string | null;
  source_id: string; first_seen: string; withdrawn_at: string | null; body_norm: string }

export interface BuildResult { bodies: number; added: number; gone: number; returned: number; auto_merges: number; auto_unchecked: number; proposals: number; countries: number }

export async function buildIndex(db: Db, o: { by?: string } = {}): Promise<BuildResult> {
  const by = o.by ?? 'build';
  const rows = (await db.query<Row>(`SELECT id, jurisdiction, level, subnational_unit, public_body, public_body_type, language, source_id, first_seen, withdrawn_at::text AS withdrawn_at, body_norm
    FROM algo_systems WHERE hidden_at IS NULL AND btrim(public_body) <> ''`)).rows;
  // written forms a checker (or a person) said are NOT the same body as the other form: they keep their own group
  const split = new Set((await db.query<{ jurisdiction: string; variant_b: string }>(`SELECT jurisdiction, variant_b FROM ofl_merges WHERE kind = 'auto_same_norm' AND status IN ('checked_different','unclear')`)).rows
    .map((r) => `${r.jurisdiction}\u001f${r.variant_b}`));
  const groups = new Map<string, { jurisdiction: string; level: string; region: string; key: string; rows: Row[] }>();
  for (const r of rows) {
    const region = (r.subnational_unit ?? '').trim();
    const base = r.body_norm || norm(r.public_body);
    const key = split.has(`${r.jurisdiction}\u001f${r.public_body.trim()}`) ? `${base} # ${r.public_body.trim()}` : base;
    const k = `${r.jurisdiction}\u001f${r.level}\u001f${region}\u001f${key}`;
    let g = groups.get(k);
    if (!g) groups.set(k, g = { jurisdiction: r.jurisdiction, level: r.level, region, key, rows: [] });
    g.rows.push(r);
  }
  const existing = new Map((await db.query<{ id: string; edited: Record<string, unknown>; gone_at: string | null }>(`SELECT id, edited, gone_at::text AS gone_at FROM ofl_bodies`)).rows.map((r) => [r.id, r]));
  let added = 0, returned = 0, autoMerges = 0;
  const seen = new Set<string>();
  for (const g of groups.values()) {
    const id = bodyId(g.jurisdiction, g.level, g.region, g.key);
    seen.add(id);
    const live = g.rows.filter((r) => !r.withdrawn_at);
    const forms = new Map<string, { name: string; language: string | null; systems: number }>();
    for (const r of g.rows) {
      const f = r.public_body.trim();
      const x = forms.get(f) ?? { name: f, language: r.language, systems: 0 };
      if (!r.withdrawn_at) x.systems++;
      forms.set(f, x);
    }
    const names = [...forms.values()].sort((a, b) => b.systems - a.systems || a.name.localeCompare(b.name));
    const types = new Map<string, number>();
    for (const r of g.rows) if (r.public_body_type) types.set(r.public_body_type, (types.get(r.public_body_type) ?? 0) + 1);
    const bodyType = [...types.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
    const abbreviations = [...new Set(names.flatMap((n) => abbreviationsOf(n.name)))].sort();
    const firstSeen = g.rows.map((r) => r.first_seen).sort()[0] ?? null;
    const sources = [...new Set(g.rows.map((r) => r.source_id))].sort();
    const prev = existing.get(id);
    const edited = (prev?.edited ?? {}) as Record<string, any>;
    if (!prev) added++;
    else if (prev.gone_at && live.length) returned++;
    await db.query(`INSERT INTO ofl_bodies (id, jurisdiction, level, region, key_norm, name, names, abbreviations, body_type, systems, withdrawn, sources, first_seen, built_at, gone_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::text[],$9,$10,$11,$12::text[],$13, now(), CASE WHEN $10 = 0 THEN now() END)
      ON CONFLICT (id) DO UPDATE SET name = CASE WHEN ofl_bodies.edited ? 'name' THEN ofl_bodies.name ELSE excluded.name END, names = excluded.names,
        abbreviations = CASE WHEN ofl_bodies.edited ? 'abbreviations' THEN ofl_bodies.abbreviations ELSE excluded.abbreviations END,
        body_type = excluded.body_type, systems = excluded.systems, withdrawn = excluded.withdrawn, sources = excluded.sources, first_seen = coalesce(ofl_bodies.first_seen, excluded.first_seen),
        built_at = now(), gone_at = CASE WHEN excluded.systems = 0 THEN coalesce(ofl_bodies.gone_at, now()) ELSE NULL END`,
      [id, g.jurisdiction, g.level, g.region, g.key, edited.name ?? names[0]!.name, JSON.stringify(names), edited.abbreviations ?? abbreviations, bodyType, live.length, g.rows.length - live.length, sources, firstSeen]);
    // aliases: every written form and abbreviation (a person's own aliases, kind 'staff', are kept)
    await db.query(`DELETE FROM ofl_aliases WHERE body_id = $1 AND kind <> 'staff'`, [id]);
    for (const n of names) await db.query(`INSERT INTO ofl_aliases (body_id, alias, alias_norm, kind) VALUES ($1,$2,$3,'name') ON CONFLICT DO NOTHING`, [id, n.name, norm(n.name)]);
    for (const a of abbreviations) await db.query(`INSERT INTO ofl_aliases (body_id, alias, alias_norm, kind) VALUES ($1,$2,$3,'abbreviation') ON CONFLICT DO NOTHING`, [id, a, norm(a)]);
    // automatic merges: the first (most used) form with every other written form of the group
    for (const n of names.slice(1)) {
      const r = await db.query(`INSERT INTO ofl_merges (jurisdiction, body_id, variant_a, variant_b, kind) VALUES ($1,$2,$3,$4,'auto_same_norm') ON CONFLICT (jurisdiction, variant_a, variant_b) DO UPDATE SET body_id = excluded.body_id RETURNING (xmax = 0) AS inserted`,
        [g.jurisdiction, id, names[0]!.name, n.name]);
      if ((r.rows[0] as { inserted?: boolean } | undefined)?.inserted) autoMerges++;
    }
  }
  // bodies no longer in the register at all: kept, marked gone
  let gone = 0;
  for (const [id, prev] of existing) if (!seen.has(id) && !prev.gone_at) {
    await db.query(`UPDATE ofl_bodies SET gone_at = now(), systems = 0, built_at = now() WHERE id = $1`, [id]);
    await db.query(`INSERT INTO ofl_changes (body_id, field, old, new, by, note) VALUES ($1, 'gone_at', NULL, to_jsonb(now()::text), $2, 'no live system in the register any more (kept, marked)')`, [id, by]);
    gone++;
  }
  const proposals = await proposeVariants(db);
  await buildCoverage(db);
  const counts = (await db.query<{ bodies: number; countries: number; unchecked: number }>(`SELECT (SELECT count(*)::int FROM ofl_bodies WHERE gone_at IS NULL) AS bodies,
      (SELECT count(DISTINCT jurisdiction)::int FROM ofl_bodies WHERE gone_at IS NULL) AS countries,
      (SELECT count(*)::int FROM ofl_merges WHERE kind = 'auto_same_norm' AND status = 'unchecked') AS unchecked`)).rows[0]!;
  return { bodies: counts.bodies, added, gone, returned, auto_merges: autoMerges, auto_unchecked: counts.unchecked, proposals, countries: counts.countries };
}

/** Likely variants that the normalisation does not join: proposed for a check, never merged by the rules. */
async function proposeVariants(db: Db): Promise<number> {
  const bodies = (await db.query<{ id: string; jurisdiction: string; level: string; region: string; name: string; abbreviations: string[] }>(
    `SELECT id, jurisdiction, level, region, name, abbreviations FROM ofl_bodies WHERE gone_at IS NULL ORDER BY jurisdiction, level, region, name`)).rows;
  const byPlace = new Map<string, typeof bodies>();
  for (const b of bodies) { const k = `${b.jurisdiction}|${b.level}|${b.region}`; (byPlace.get(k) ?? byPlace.set(k, []).get(k)!).push(b); }
  let n = 0;
  for (const list of byPlace.values()) {
    if (list.length < 2) continue;
    const stripped = new Map<string, typeof list>();
    for (const b of list) { const k = withoutBrackets(b.name); (stripped.get(k) ?? stripped.set(k, []).get(k)!).push(b); }
    const pairs: [typeof list[0], typeof list[0]][] = [];
    for (const same of stripped.values()) for (let i = 1; i < same.length; i++) pairs.push([same[0]!, same[i]!]);
    const abbr = new Map<string, typeof list[0]>();
    for (const b of list) for (const a of b.abbreviations) if (norm(a) !== norm(b.name)) abbr.set(norm(a), b);
    for (const b of list) { const x = abbr.get(norm(b.name)); if (x && x.id !== b.id) pairs.push([x, b]); }
    for (const [a, b] of pairs) {
      const r = await db.query(`INSERT INTO ofl_merges (jurisdiction, body_id, variant_a, variant_b, kind, note) VALUES ($1,$2,$3,$4,'proposed','likely the same office: not merged until checked') ON CONFLICT (jurisdiction, variant_a, variant_b) DO NOTHING RETURNING id`,
        [a.jurisdiction, a.id, a.name, b.name]);
      n += r.rows.length;
    }
  }
  return n;
}

/** The computed part of each country's coverage note: the registers and the levels of government they cover. */
export async function buildCoverage(db: Db) {
  const rows = (await db.query<{ jurisdiction: string; levels: string[]; sources: { id: string; name: string; url: string | null }[] }>(
    `SELECT s.jurisdiction, array_agg(DISTINCT s.level ORDER BY s.level) AS levels,
       jsonb_agg(DISTINCT jsonb_build_object('id', src.id, 'name', src.name, 'url', src.url)) AS sources
     FROM algo_systems s JOIN algo_sources src ON src.id = s.source_id WHERE s.hidden_at IS NULL AND s.withdrawn_at IS NULL GROUP BY s.jurisdiction`)).rows;
  for (const r of rows) {
    await db.query(`INSERT INTO ofl_coverage (jurisdiction, levels, sources, updated_at, updated_by) VALUES ($1, $2::text[], $3::jsonb, now(), 'build')
      ON CONFLICT (jurisdiction) DO UPDATE SET levels = excluded.levels, sources = excluded.sources, updated_at = now()`, [r.jurisdiction, r.levels, JSON.stringify(r.sources)]);
  }
  return rows.length;
}

/** ts_points (kind b): indexed offices and published systems per country, by level of government, this month. */
export async function writeSeries(db: Db, o: { runId?: number | null; now?: Date } = {}) {
  const now = o.now ?? new Date();
  const period = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`;
  const snap = (await db.query<{ id: string }>(`SELECT id FROM algo_snapshots ORDER BY id DESC LIMIT 1`).catch(() => ({ rows: [] as { id: string }[] }))).rows[0]?.id ?? period.slice(0, 7);
  const rows = (await db.query<{ jurisdiction: string; level: string; offices: number; systems: number }>(
    `SELECT jurisdiction, level, count(*)::int AS offices, sum(systems)::int AS systems FROM ofl_bodies WHERE gone_at IS NULL GROUP BY 1, 2 ORDER BY 1, 2`)).rows;
  let n = 0;
  const put = async (measure: string, breakdown: string, value: string, v: number) => {
    await db.query(`INSERT INTO ts_points (dataset, measure, breakdown, breakdown_value, period, value, unit, kind, snapshot_id, run_id)
      VALUES ('office-lookup', $1, $2, $3, $4::date, $5, 'records', 'b', $6, $7)
      ON CONFLICT (dataset, measure, breakdown, breakdown_value, period, kind) DO UPDATE SET value = excluded.value, snapshot_id = excluded.snapshot_id, run_id = excluded.run_id, counted_at = now()`,
      [measure, breakdown, value, period, v, `algorithm-register@${snap}`, o.runId ?? null]);
    n++;
  };
  for (const r of rows) { await put('offices', 'country_level', `${r.jurisdiction}:${r.level}`, r.offices); await put('systems', 'country_level', `${r.jurisdiction}:${r.level}`, r.systems); }
  await put('offices', 'total', '', rows.reduce((a, r) => a + r.offices, 0));
  await put('systems', 'total', '', rows.reduce((a, r) => a + r.systems, 0));
  return n;
}

export const countryLabel = (code: string) => (code === 'EU' ? 'European Union institutions' : countryName(code));
