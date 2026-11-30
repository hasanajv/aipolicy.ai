// The deduplication engine (M4.9; docs/DEDUPLICATION.md; migration 095). One engine for every dataset and for the
// canonical entities:
//
//   1. load      each dataset's records in one shape (sources.ts)
//   2. block     records meet only when they share a blocking key: an official identifier, an address (both dataset-wide),
//                or a rare word of their normalised titles within the same jurisdiction (words found in more than
//                MAX_BLOCK records of a jurisdiction are not used to block)
//   3. score     fixed, explained rules (REASONS): identifiers, addresses, titles (multilingual normalisation, trigram
//                and word overlap), organisations (canonical entities and their aliases, names without legal form),
//                jurisdiction, dates, kind; each reason carries its weight and what it compared
//   4. store     pairs at or above THRESHOLD in dd_candidates (entities: ent_match_candidates) with score, band and
//                reasons. A pair a person decided is never touched again ("different" is remembered); an open pair that
//                the rules no longer propose is marked superseded.
//
// No AI, no network, nothing merged: the decisions are a person's (decide.ts).
import type { Db } from '../../db.js';
import { datasetSources, type DatasetSource, type DedupRecord } from './sources.js';
import { acronymOf, blockingTokens, dateDistanceDays, foldText, hostOf, nameKey, titleKey, tokenJaccard, trigramSim } from './normalise.js';

export const RULES_VERSION = 1;
/** Pairs scoring at least this are proposed. */
export const THRESHOLD = 0.55;
/** A title word shared by more records than this in one jurisdiction does not block (too common to mean anything). */
export const MAX_BLOCK = 60;
/** An address or identifier shared by more records than this is a dataset-level address, not a record's own. */
export const MAX_SHARED_KEY = 3;

export interface Reason { code: string; label: string; weight: number; detail?: Record<string, unknown> }
export const bandOf = (s: number): 'high' | 'medium' | 'low' => (s >= 0.85 ? 'high' : s >= 0.7 ? 'medium' : 'low');
const r3 = (x: number) => Math.round(x * 1000) / 1000;

// ------------------------------------------------------------------ scoring of two records

interface Prepared extends DedupRecord { tkeys: string[]; okey: string | null }
const prepare = (r: DedupRecord): Prepared => ({ ...r, tkeys: [...new Set([r.title, ...r.titles].map(titleKey).filter((k) => k.length > 0))], okey: r.org ? nameKey(r.org) : null });

/** Score one pair with its reasons. `shared` says which identifier / address keys count (not dataset-level ones). */
export function scorePair(a: Prepared, b: Prepared, keyCount: (k: string) => number = () => 1): { score: number; reasons: Reason[] } {
  const reasons: Reason[] = [];
  const add = (code: string, label: string, weight: number, detail?: Record<string, unknown>) => reasons.push({ code, label, weight: r3(weight), ...(detail ? { detail } : {}) });
  // Official identifiers
  const sameIds = a.identifiers.filter((x) => b.identifiers.some((y) => y.scheme === x.scheme && y.value === x.value) && keyCount(`id:${x.scheme}:${x.value}`) <= MAX_SHARED_KEY);
  if (sameIds.length) add('same_identifier', 'Same official identifier', 0.6, { identifiers: sameIds.map((x) => `${x.scheme} ${x.value}`) });
  else {
    const conflict = a.identifiers.find((x) => b.identifiers.some((y) => y.scheme === x.scheme) && !b.identifiers.some((y) => y.scheme === x.scheme && y.value === x.value));
    if (conflict) add('different_identifier', 'Different official identifiers of the same kind', -0.4, { scheme: conflict.scheme, left: conflict.value, right: b.identifiers.find((y) => y.scheme === conflict.scheme)!.value });
  }
  // Addresses
  const sameUrls = a.urls.filter((u) => b.urls.includes(u) && keyCount(`url:${u}`) <= MAX_SHARED_KEY);
  if (sameUrls.length) add('same_url', a.subject_type === 'im_cases' || a.subject_type === 'obs_records' ? 'Same source document' : 'Same address', 0.4, { urls: sameUrls.slice(0, 3) });
  // Titles
  let best = 0, bl = '', br = '';
  for (const x of a.tkeys) for (const y of b.tkeys) {
    const s = x === y ? 1 : Math.max(trigramSim(x, y), tokenJaccard(x, y));
    if (s > best) { best = s; bl = x; br = y; }
  }
  if (best === 1) add('same_title', 'Same title once normalised (case, accents, punctuation and function words of 13 languages ignored)', 0.5, { title: bl });
  else if (best >= 0.45) add('similar_title', 'Similar titles', 0.5 * best, { similarity: r3(best), left: bl, right: br });
  else if (a.tkeys.length && b.tkeys.length) add('different_title', 'Titles differ', -0.1, { similarity: r3(best) });
  // Organisations: the same canonical entity (aliases included), else the same name without legal form and word order
  const sameEnt = a.entities.filter((e) => b.entities.includes(e));
  if (sameEnt.length) add('same_entity', 'Names the same organisation (canonical entity, all its names and aliases)', 0.15, { entities: sameEnt.slice(0, 3) });
  else if (a.okey && b.okey) {
    if (a.okey === b.okey) add('same_org_name', 'Same organisation name (legal form, word order and function words ignored)', 0.12, { left: a.org, right: b.org });
    else if (Math.max(trigramSim(a.okey, b.okey), tokenJaccard(a.okey, b.okey)) < 0.3) add('different_org', 'Different organisations', -0.25, { left: a.org, right: b.org });
  }
  // Jurisdiction
  if (a.jurisdiction && b.jurisdiction) {
    if (a.jurisdiction === b.jurisdiction) add('same_jurisdiction', 'Same jurisdiction', 0.05, { jurisdiction: a.jurisdiction });
    else add('different_jurisdiction', 'Different jurisdictions', -0.2, { left: a.jurisdiction, right: b.jurisdiction });
  }
  // Dates
  const dd = dateDistanceDays(a.date, b.date);
  if (dd !== null) {
    if (dd <= 31) add('close_dates', 'Dates within a month of each other', 0.1, { left: a.date, right: b.date });
    else if (dd <= 366) add('near_dates', 'Dates within a year of each other', 0.05, { left: a.date, right: b.date });
    else if (dd > 3 * 365) add('distant_dates', 'Dates more than three years apart', -0.15, { left: a.date, right: b.date });
  }
  // Kind of record
  if (a.kind && b.kind && a.kind !== b.kind) add('different_kind', 'Different kinds of record', -0.25, { left: a.kind, right: b.kind });
  // Register: source-level entries
  if (a.source && b.source) {
    if (a.source !== b.source) add('different_sources', 'Listed by two different sources', 0.05, { left: a.source, right: b.source });
    else add('same_source', 'The same source lists both as separate entries', -0.2, { source: a.source });
  }
  if ((a.flagged_with && a.flagged_with === b.id) || (b.flagged_with && b.flagged_with === a.id)) add('register_rule', 'Flagged by the Register\'s own rule (same country, body and name in two sources)', 0.1);
  const score = Math.max(0, Math.min(1, reasons.reduce((s, x) => s + x.weight, 0)));
  return { score: r3(score), reasons };
}

// ------------------------------------------------------------------ candidate generation (blocking)

export interface Pair { left: string; right: string; score: number; band: string; reasons: Reason[]; block: string }
export interface GenStats { records: number; blocks: number; compared: number; proposed: number }

/**
 * Candidate pairs of a set of records. `cross` (aipolicy 2.0 WP2.4, modules/dedup/cross.ts): only pairs of records of two
 * DIFFERENT datasets are counted and scored (the within-dataset pairs are the daily run's).
 */
export function generatePairs(records: DedupRecord[], o: { threshold?: number; cross?: boolean } = {}): { pairs: Pair[]; stats: GenStats } {
  const recs = records.map(prepare);
  const byId = new Map(recs.map((r) => [r.id, r]));
  const index = new Map<string, string[]>();
  const put = (k: string, id: string) => { const l = index.get(k); if (!l) index.set(k, [id]); else if (l[l.length - 1] !== id) l.push(id); };
  for (const r of recs) {
    for (const x of r.identifiers) put(`id:${x.scheme}:${x.value}`, r.id);
    for (const u of r.urls) put(`url:${u}`, r.id);
    const j = r.jurisdiction ?? '-';
    for (const t of new Set(r.tkeys.flatMap(blockingTokens))) put(`t:${j}:${t}`, r.id);
    if (r.flagged_with && byId.has(r.flagged_with)) { put(`flag:${[r.id, r.flagged_with].sort().join('|')}`, r.id); put(`flag:${[r.id, r.flagged_with].sort().join('|')}`, r.flagged_with); }
  }
  const keyCount = (k: string) => index.get(k)?.length ?? 0;
  // Count the title words two records share; identifier, address and Register-flag blocks bring a pair in on their own.
  const shared = new Map<string, { n: number; strong: string | null }>();
  let blocks = 0;
  for (const [k, ids] of index) {
    if (ids.length < 2) continue;
    const strong = !k.startsWith('t:');
    if (ids.length > (strong ? MAX_SHARED_KEY : MAX_BLOCK)) continue;
    blocks++;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const [l, r] = ids[i]! < ids[j]! ? [ids[i]!, ids[j]!] : [ids[j]!, ids[i]!];
      if (l === r) continue;
      if (o.cross && byId.get(l)!.dataset === byId.get(r)!.dataset) continue;
      const key = `${l}\u0001${r}`;
      const s = shared.get(key) ?? { n: 0, strong: null };
      if (strong) s.strong = s.strong ?? k.split(':')[0]!; else s.n++;
      shared.set(key, s);
    }
  }
  const pairs: Pair[] = [];
  let compared = 0;
  for (const [key, s] of shared) {
    const [l, r] = key.split('\u0001') as [string, string];
    const a = byId.get(l)!, b = byId.get(r)!;
    const shortest = Math.min(...[a, b].map((x) => Math.max(1, ...x.tkeys.map((t) => blockingTokens(t).length))));
    if (!s.strong && s.n < Math.min(2, shortest)) continue;
    compared++;
    const { score, reasons } = scorePair(a, b, keyCount);
    if (score >= (o.threshold ?? THRESHOLD)) pairs.push({ left: l, right: r, score, band: bandOf(score), reasons, block: s.strong ?? `title words (${s.n})` });
  }
  return { pairs, stats: { records: recs.length, blocks, compared, proposed: pairs.length } };
}

// ------------------------------------------------------------------ the run

export interface DatasetRun extends GenStats { dataset: string; created: number; updated: number; superseded: number; open: number; decided_kept: number; ms: number }

async function storePairs(db: Db, src: DatasetSource, pairs: Pair[], runId: number) {
  let created = 0, updated = 0;
  for (let i = 0; i < pairs.length; i += 500) {
    const part = pairs.slice(i, i + 500);
    const rows = (await db.query<{ ins: boolean }>(`INSERT INTO dd_candidates AS c (dataset, subject_type, left_id, right_id, score, band, reasons, block, rules_version, last_run_id)
        SELECT $1, $2, x.l, x.r, x.score, x.band, x.reasons, x.block, $3, $4 FROM jsonb_to_recordset($5::jsonb) AS x(l text, r text, score real, band text, reasons jsonb, block text)
      ON CONFLICT (subject_type, left_id, right_id) DO UPDATE SET score = EXCLUDED.score, band = EXCLUDED.band, reasons = EXCLUDED.reasons, block = EXCLUDED.block,
          rules_version = EXCLUDED.rules_version, last_run_id = EXCLUDED.last_run_id, last_seen_at = now(),
          state = CASE WHEN c.state = 'superseded' THEN 'open' ELSE c.state END, superseded_reason = CASE WHEN c.state = 'superseded' THEN NULL ELSE c.superseded_reason END
        WHERE c.state IN ('open','deferred','superseded')
      RETURNING (xmax = 0) AS ins`,
      [src.dataset, src.subject_type, RULES_VERSION, runId, JSON.stringify(part.map((p) => ({ l: p.left, r: p.right, score: p.score, band: p.band, reasons: p.reasons, block: p.block })))])).rows;
    for (const r of rows) if (r.ins) created++; else updated++;
  }
  // An open pair that this run did not propose (a record changed, was removed, merged or rejected elsewhere) is superseded.
  const sup = (await db.query(`UPDATE dd_candidates SET state = 'superseded', superseded_reason = 'No longer proposed by the rules (a record changed, was removed, merged or rejected)', last_run_id = $3
      WHERE dataset = $1 AND subject_type = $2 AND state IN ('open','deferred') AND last_run_id IS DISTINCT FROM $3 RETURNING id`, [src.dataset, src.subject_type, runId])).rows.length;
  // A superseded pair proposed again is reopened by the upsert above (counted as updated).
  return { created, updated, superseded: sup };
}

/** Run the engine over one dataset (one transaction). */
export async function runDataset(outer: Db, src: DatasetSource, runId: number): Promise<DatasetRun> {
  const t = Date.now();
  return outer.transaction(async (db) => {
    const records = await src.load(db);
    const { pairs, stats } = generatePairs(records);
    // Pairs a person already decided stay as decided: they are filtered by the upsert (WHERE state IN open/deferred/superseded).
    const decided = new Set((await db.query<{ k: string }>(`SELECT left_id || '|' || right_id AS k FROM dd_candidates WHERE subject_type = $1 AND dataset = $2 AND state IN ('same','different','related')`, [src.subject_type, src.dataset])).rows.map((r) => r.k));
    const fresh = pairs.filter((p) => !decided.has(`${p.left}|${p.right}`));
    const w = await storePairs(db, src, fresh, runId);
    const open = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM dd_candidates WHERE dataset = $1 AND subject_type = $2 AND state IN ('open','deferred')`, [src.dataset, src.subject_type])).rows[0]!.n;
    return { dataset: src.dataset, ...stats, ...w, open, decided_kept: pairs.length - fresh.length, ms: Date.now() - t };
  });
}

// ------------------------------------------------------------------ canonical entities (same engine, ent_match_candidates)

const ENTITY_TYPES = ['AUTH', 'INST', 'DEPT', 'ORG', 'CO'];
const PUBLIC = new Set(['AUTH', 'INST', 'DEPT']);

interface EntRow { id: string; type: string; name: string; country: string | null; parent_id: string | null; names: string[]; abbreviations: string[]; hosts: string[] }

/** Score two canonical entities with explained reasons (names in every language and form, abbreviations, websites). */
export function scoreEntities(a: EntRow, b: EntRow, hostCount: (h: string) => number = () => 1): { score: number; reasons: Reason[] } {
  const reasons: Reason[] = [];
  const add = (code: string, label: string, weight: number, detail?: Record<string, unknown>) => reasons.push({ code, label, weight: r3(weight), ...(detail ? { detail } : {}) });
  const ka = a.names.map(nameKey).filter(Boolean), kb = b.names.map(nameKey).filter(Boolean);
  const same = ka.find((k) => kb.includes(k));
  if (same) add('same_name_key', 'Same name once legal form, word order, accents, script and function words are ignored (any of their names, translations and aliases)', 0.6, { key: same });
  else {
    let best = 0, l = '', r = '';
    for (const x of ka) for (const y of kb) { const s = Math.max(trigramSim(x, y), tokenJaccard(x, y)); if (s > best) { best = s; l = x; r = y; } }
    if (best >= 0.6) add('similar_name', 'Similar names', 0.55 * best, { similarity: r3(best), left: l, right: r });
  }
  const shortA = new Set([...a.abbreviations, ...a.names.filter((n) => foldText(n).replace(/ /g, '').length <= 8 && !/ /.test(foldText(n)))].map((x) => foldText(x).replace(/ /g, '')));
  const shortB = new Set([...b.abbreviations, ...b.names.filter((n) => foldText(n).replace(/ /g, '').length <= 8 && !/ /.test(foldText(n)))].map((x) => foldText(x).replace(/ /g, '')));
  const acA = a.names.map(acronymOf).filter((x): x is string => !!x), acB = b.names.map(acronymOf).filter((x): x is string => !!x);
  const acr = acA.find((x) => shortB.has(x)) ?? acB.find((x) => shortA.has(x));
  if (acr && !same) add('acronym', 'One name is the initials of the other', 0.5, { acronym: acr });
  const host = a.hosts.find((h) => b.hosts.includes(h) && hostCount(h) <= MAX_SHARED_KEY);
  if (host) add('same_website', 'Same website', 0.4, { host });
  if (a.country && b.country) {
    if (a.country === b.country) add('same_country', 'Same country', 0.05, { country: a.country });
    else add('different_country', 'Different countries', -0.3, { left: a.country, right: b.country });
  }
  if (PUBLIC.has(a.type) !== PUBLIC.has(b.type)) add('public_and_private', 'One is recorded as a public body, the other as an organisation or company', -0.1, { left: a.type, right: b.type });
  const score = Math.max(0, Math.min(1, reasons.reduce((s, x) => s + x.weight, 0)));
  return { score: r3(score), reasons };
}

export async function runEntities(outer: Db): Promise<DatasetRun> {
  const t = Date.now();
  return outer.transaction(async (db) => {
    const rows = (await db.query<any>(`SELECT e.id, e.type, e.name, e.country, e.parent_id, e.attributes,
        coalesce((SELECT array_agg(a.alias) FROM ent_aliases a WHERE a.entity_id = e.id AND a.kind <> 'abbreviation'), '{}') AS names,
        coalesce((SELECT array_agg(a.alias) FROM ent_aliases a WHERE a.entity_id = e.id AND a.kind = 'abbreviation'), '{}') AS abbreviations,
        coalesce((SELECT array_agg(DISTINCT m.signals->>'url') FROM ent_mentions m WHERE m.entity_id = e.id AND m.signals ? 'url'), '{}') AS urls
      FROM ent_entities e WHERE e.status IN ('candidate','active','historical') AND e.type = ANY($1::text[]) ORDER BY e.id`, [ENTITY_TYPES])).rows;
    const ents: EntRow[] = rows.map((r) => ({ id: r.id, type: r.type, name: r.name, country: r.country ?? null, parent_id: r.parent_id ?? null, names: [...new Set([r.name, ...(r.names ?? [])])],
      abbreviations: r.abbreviations ?? [], hosts: [...new Set([r.attributes?.website, ...(r.urls ?? [])].map((u: string | null) => hostOf(u)).filter((h): h is string => !!h))] }));
    const scope = (e: EntRow) => (PUBLIC.has(e.type) ? `p:${e.country ?? '-'}` : 'o');
    const index = new Map<string, string[]>();
    const put = (k: string, id: string) => { const l = index.get(k); if (!l) index.set(k, [id]); else if (l[l.length - 1] !== id) l.push(id); };
    for (const e of ents) {
      const s = scope(e);
      for (const n of e.names) { const k = nameKey(n); if (k) put(`nk:${k}`, e.id); for (const w of blockingTokens(k)) put(`t:${s}:${w}`, e.id); const ac = acronymOf(n); if (ac) put(`ab:${s}:${ac}`, e.id); }
      for (const a of [...e.abbreviations, ...e.names.filter((n) => !/ /.test(foldText(n)) && foldText(n).length <= 8)]) put(`ab:${s}:${foldText(a).replace(/ /g, '')}`, e.id);
      for (const h of e.hosts) put(`host:${h}`, e.id);
    }
    const byId = new Map(ents.map((e) => [e.id, e]));
    const hostCount = (h: string) => index.get(`host:${h}`)?.length ?? 0;
    const seen = new Map<string, { n: number; strong: string | null }>();
    let blocks = 0;
    for (const [k, ids] of index) {
      if (ids.length < 2) continue;
      const strong = !k.startsWith('t:');
      if (ids.length > (strong ? (k.startsWith('host:') ? MAX_SHARED_KEY : 25) : MAX_BLOCK)) continue;
      blocks++;
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
        const [l, r] = ids[i]! < ids[j]! ? [ids[i]!, ids[j]!] : [ids[j]!, ids[i]!];
        if (l === r) continue;
        const key = `${l}\u0001${r}`;
        const s = seen.get(key) ?? { n: 0, strong: null };
        if (strong) s.strong = s.strong ?? k.split(':')[0]!; else s.n++;
        seen.set(key, s);
      }
    }
    const pairs: Pair[] = [];
    let compared = 0;
    for (const [key, s] of seen) {
      const [l, r] = key.split('\u0001') as [string, string];
      const a = byId.get(l)!, b = byId.get(r)!;
      if (!s.strong && s.n < 2) continue;
      if ((a.type === 'DEPT' || b.type === 'DEPT') && a.parent_id !== b.parent_id) continue;   // departments only within one authority
      if (PUBLIC.has(a.type) && PUBLIC.has(b.type) && a.country !== b.country) continue;       // public bodies only within one country
      compared++;
      const { score, reasons } = scoreEntities(a, b, hostCount);
      if (score >= THRESHOLD) pairs.push({ left: l, right: r, score, band: bandOf(score), reasons, block: s.strong ?? `name words (${s.n})` });
    }
    let created = 0, updated = 0;
    for (let i = 0; i < pairs.length; i += 500) {
      const part = pairs.slice(i, i + 500);
      const res = (await db.query<{ ins: boolean }>(`INSERT INTO ent_match_candidates AS c (left_id, right_id, score, signals, reasons)
          SELECT x.l, x.r, x.score, jsonb_build_object('method', 'dedup_engine', 'rules_version', $1::int, 'reasons', (SELECT jsonb_agg(y->>'code') FROM jsonb_array_elements(x.reasons) y)), x.reasons
          FROM jsonb_to_recordset($2::jsonb) AS x(l text, r text, score real, reasons jsonb)
        ON CONFLICT (left_id, right_id) DO UPDATE SET reasons = EXCLUDED.reasons, score = GREATEST(c.score, EXCLUDED.score)
          WHERE c.state IN ('open','deferred') AND c.reasons IS DISTINCT FROM EXCLUDED.reasons
        RETURNING (xmax = 0) AS ins`, [RULES_VERSION, JSON.stringify(part.map((p) => ({ l: p.left, r: p.right, score: p.score, reasons: p.reasons })))])).rows;
      for (const r of res) if (r.ins) created++; else updated++;
    }
    // Pairs proposed by the entity sync (M1.7) without reasons: their signals explained in the same vocabulary.
    await db.query(`UPDATE ent_match_candidates SET reasons = jsonb_build_array(jsonb_build_object('code', coalesce(signals->>'method', 'entity_sync'),
        'label', CASE signals->>'method' WHEN 'same_name' THEN 'Same name (case and accents ignored) in another scope' WHEN 'loose_name' THEN 'Same name once brackets, punctuation and legal-form words are ignored'
          WHEN 'name_trgm' THEN 'Similar spelling (trigram similarity ' || coalesce(signals->>'similarity', '') || ')' ELSE 'Proposed by the entity sync' END,
        'weight', score, 'detail', signals)) WHERE reasons IS NULL`);
    const open = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ent_match_candidates WHERE state IN ('open','deferred')`)).rows[0]!.n;
    return { dataset: 'entities', records: ents.length, blocks, compared, proposed: pairs.length, created, updated, superseded: 0, open, decided_kept: 0, ms: Date.now() - t };
  });
}

/** The daily run: every dataset, then the canonical entities. One dd_runs row; each dataset in its own transaction. */
export async function runDedup(db: Db, o: { by?: string; datasets?: string[]; entities?: boolean } = {}) {
  const runId = Number((await db.query<{ id: string }>(`INSERT INTO dd_runs (run_by, rules_version) VALUES ($1, $2) RETURNING id`, [o.by ?? 'dedup', RULES_VERSION])).rows[0]!.id);
  const results: DatasetRun[] = [];
  try {
    for (const src of await datasetSources(db)) {
      if (o.datasets && !o.datasets.includes(src.dataset)) continue;
      results.push(await runDataset(db, src, runId));
    }
    if (o.entities !== false && (!o.datasets || o.datasets.includes('entities'))) results.push(await runEntities(db));
    await db.query(`UPDATE dd_runs SET finished_at = now(), stats = $2::jsonb WHERE id = $1`, [runId, JSON.stringify(results)]);
    return { run_id: runId, datasets: results };
  } catch (e) {
    await db.query(`UPDATE dd_runs SET finished_at = now(), error = $2, stats = $3::jsonb WHERE id = $1`, [runId, (e as Error).message.slice(0, 2000), JSON.stringify(results)]);
    throw e;
  }
}
