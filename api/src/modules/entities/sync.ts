// The sync step of the canonical entities (M1.7): seeds and keeps ent_* in step with the dataset tables, which stay
// authoritative for their datasets. Idempotent: a second run creates nothing and changes nothing.
//
//   1. countries            → one CTRY (197 states) or JUR (EU, INT) entity per row; identifiers aipolicy:country and,
//                             for assigned ISO codes, iso3166-1 alpha-2/alpha-3/numeric; translated names from the
//                             runtime's ISO/CLDR tables (Intl.DisplayNames, the same source as the English names).
//   2. Register sub-national units → JUR candidates under their country.
//   3. intel_institutions    → AUTH or INST entities (dataset_ref institutions:<id>).
//   4. intel_records (legal) → LAW or STD entities (dataset_ref legal:<id>).
//   5. mentions: Register public bodies (Agency — unit → AUTH + DEPT), Register developers (external/mixed only),
//      Incident Map deployers and developers, Law DB issuing institutions. A name that folds to the same text as an
//      existing entity in the same scope (type group + country) is that entity; otherwise a new candidate is created.
//      Nothing else is merged automatically.
//   6. duplicate-review items: same folded name across scopes, same "loose" name, trigram similarity (pg_trgm only).
//   7. reconciliation: every source row is accounted for; a mismatch throws and rolls the run back.
//
// Reads the dataset tables in SQL only (scripts/check-boundaries.mjs R4).
import { createRequire } from 'node:module';
import type { Db } from '../../db.js';
import { extensions } from '../../core/extensions.js';
import { GROUP, newEntityId, notAName, seededStatus, splitBody, splitNames, trailingAbbreviation, type AliasKind, type EntityType } from './vocab.js';

/** The record types whose mentions this sync derives from their own fields. */
const SYNC_SUBJECTS = ['algo_systems', 'intel_records', 'im_cases'];
const require = createRequire(import.meta.url);
const iso: { isValid(c: string): boolean; alpha2ToAlpha3(c: string): string | undefined; alpha2ToNumeric(c: string): string | undefined } = require('i18n-iso-countries');

/** Languages of the translated country names (UN official languages and the main languages of the sources in scope). */
export const COUNTRY_NAME_LANGUAGES = ['fr', 'es', 'ar', 'zh', 'ru', 'de', 'it', 'nl', 'pt'];

/** Law & Standards institution types that are public authorities; the others are INST (status not coded). */
const AUTHORITY_TYPES = new Set(['ministry', 'ai_regulator', 'data_protection_authority', 'digital_regulator', 'national_ai_office', 'parliamentary_committee', 'task_force',
  'oversight_body', 'independent_agency', 'court']);

/** Similarity from which two names become a duplicate-review item (pg_trgm). */
export const TRGM_THRESHOLD = 0.75;

interface NewEntity {
  id: string; type: EntityType; name: string; name_original: string | null; language: string | null; country: string | null; jurisdiction: string | null; parent_id: string | null;
  attributes: Record<string, unknown>; status: string; confidence: 'high' | 'medium' | 'low'; dataset_ref: string | null; origin: string;
}
interface Alias { entity_id: string; alias: string; language: string | null; kind: AliasKind; source: string }
interface Mention { entity_id: string | null; subject_type: string; subject_id: string; field: string; ordinal: number; raw_value: string; name: string; role: string;
  country_scope: string | null; match: string; confidence: 'high' | 'medium' | 'low'; signals: Record<string, unknown> }

export interface EntitySyncStats {
  entities_created: Record<string, number>; entities_updated: number;
  mentions_created: number; mentions_updated: number; mentions_unchanged: number; mentions_gone: number;
  candidates_created: number;
}
export interface EntityReconciliation { check: string; expected: number; actual: number; ok: boolean }
export interface EntitySyncResult { stats: EntitySyncStats; reconciliation: EntityReconciliation[]; totals: { entities_by_type: Record<string, number>; entities_by_status: Record<string, number>; mentions: Record<string, number>; open_review_items: number; trigram: boolean } }

export class EntityReconciliationError extends Error {
  constructor(public readonly reconciliation: EntityReconciliation[]) { super(`entity reconciliation failed: ${reconciliation.filter((r) => !r.ok).map((r) => r.check).join(', ')}`); }
}

/** JSON with sorted keys (jsonb does not keep key order). */
const stable = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const chunk = <T>(a: T[], n = 500) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

export async function syncEntities(outer: Db, actor = 'entities-sync'): Promise<EntitySyncResult> {
  const ext = await extensions(outer);
  return outer.transaction(async (db) => {
    const stats: EntitySyncStats = { entities_created: {}, entities_updated: 0, mentions_created: 0, mentions_updated: 0, mentions_unchanged: 0, mentions_gone: 0, candidates_created: 0 };

    // ---------------------------------------------------------------- folding (the same aip_fold() as the generated columns)
    const foldCache = new Map<string, string>();
    async function foldAll(values: string[]) {
      const todo = [...new Set(values.filter((v) => !foldCache.has(v)))];
      for (const part of chunk(todo, 2000)) {
        for (const r of (await db.query<{ v: string; f: string }>(`SELECT v, aip_fold(v) AS f FROM unnest($1::text[]) AS v`, [part])).rows) foldCache.set(r.v, r.f);
      }
    }
    const fold = (v: string) => foldCache.get(v) ?? v.toLowerCase();

    // ---------------------------------------------------------------- the resolution index: group|scope|fold → entity ids
    const ents = new Map<string, { id: string; type: EntityType; country: string | null; parent_id: string | null; status: string; merged_into: string | null; dataset_ref: string | null; managed: boolean; name: string }>();
    for (const e of (await db.query<any>(`SELECT id, type, country, parent_id, status, merged_into, dataset_ref, managed_by_person, name FROM ent_entities`)).rows) {
      ents.set(e.id, { id: e.id, type: e.type, country: e.country, parent_id: e.parent_id, status: e.status, merged_into: e.merged_into, dataset_ref: e.dataset_ref, managed: e.managed_by_person, name: e.name });
    }
    const live = (id: string): string => { let cur = ents.get(id); const seen = new Set<string>(); while (cur?.merged_into && !seen.has(cur.id)) { seen.add(cur.id); cur = ents.get(cur.merged_into); } return cur?.id ?? id; };
    const scopeOf = (type: EntityType, country: string | null, parent: string | null) => (GROUP[type] === 'dept' ? parent ?? '' : GROUP[type] === 'org' ? '' : country ?? '');
    const keyOf = (type: EntityType, country: string | null, parent: string | null, f: string) => `${GROUP[type]}|${scopeOf(type, country, parent)}|${f}`;
    const index = new Map<string, Set<string>>();
    const addIndex = (key: string, id: string) => { let s = index.get(key); if (!s) index.set(key, (s = new Set())); s.add(id); };
    for (const a of (await db.query<{ entity_id: string; alias_fold: string }>(`SELECT entity_id, alias_fold FROM ent_aliases`)).rows) {
      const e = ents.get(a.entity_id);
      if (!e || e.status === 'merged' || GROUP[e.type] === 'law') continue;
      addIndex(keyOf(e.type, e.country, e.parent_id, a.alias_fold), e.id);
    }
    const removed = new Set((await db.query<{ k: string }>(`SELECT entity_id || '|' || (changes->>'alias_fold') AS k FROM ent_changes WHERE action = 'alias_removed'`)).rows.map((r) => r.k));

    // ---------------------------------------------------------------- buffered writes
    const pendE: NewEntity[] = [], pendA: Alias[] = [], pendC: { entity_id: string; action: string; changes: Record<string, unknown>; note: string | null }[] = [];
    const aliasSeen = new Set<string>();
    function addAlias(a: Alias) {
      const k = `${a.entity_id}|${fold(a.alias)}|${a.kind}`;
      if (aliasSeen.has(k) || removed.has(`${a.entity_id}|${fold(a.alias)}`)) return;
      aliasSeen.add(k);
      pendA.push(a);
      const e = ents.get(a.entity_id);
      if (e && GROUP[e.type] !== 'law') addIndex(keyOf(e.type, e.country, e.parent_id, fold(a.alias)), e.id);
    }
    function create(e: Omit<NewEntity, 'id'>, source: string, note: string): string {
      const id = newEntityId(e.type);
      pendE.push({ ...e, id });
      ents.set(id, { id, type: e.type, country: e.country, parent_id: e.parent_id, status: e.status, merged_into: null, dataset_ref: e.dataset_ref, managed: false, name: e.name });
      addAlias({ entity_id: id, alias: e.name, language: e.language, kind: 'name', source });
      if (e.name_original && e.name_original !== e.name) addAlias({ entity_id: id, alias: e.name_original, language: e.language, kind: 'alias', source });
      const ab = trailingAbbreviation(e.name);
      if (ab) addAlias({ entity_id: id, alias: ab, language: e.language, kind: 'abbreviation', source: `${source} (trailing brackets)` });
      pendC.push({ entity_id: id, action: 'created', changes: {}, note });
      stats.entities_created[e.type] = (stats.entities_created[e.type] ?? 0) + 1;
      return id;
    }
    async function flush() {
      for (const part of chunk(pendE.splice(0))) {
        await db.query(`INSERT INTO ent_entities (id, type, name, name_original, language, country, jurisdiction, parent_id, attributes, status, confidence, dataset_ref, origin, created_by, synced_at)
          SELECT x.id, x.type, x.name, x.name_original, x.language, x.country, x.jurisdiction, x.parent_id, x.attributes::jsonb, x.status, x.confidence, x.dataset_ref, x.origin, $14, now()
          FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[], $10::text[], $11::text[], $12::text[], $13::text[])
            AS x(id, type, name, name_original, language, country, jurisdiction, parent_id, attributes, status, confidence, dataset_ref, origin)`,
          [part.map((e) => e.id), part.map((e) => e.type), part.map((e) => e.name), part.map((e) => e.name_original), part.map((e) => e.language), part.map((e) => e.country),
            part.map((e) => e.jurisdiction), part.map((e) => e.parent_id), part.map((e) => JSON.stringify(e.attributes)), part.map((e) => e.status), part.map((e) => e.confidence),
            part.map((e) => e.dataset_ref), part.map((e) => e.origin), actor]);
      }
      for (const part of chunk(pendA.splice(0))) {
        await db.query(`INSERT INTO ent_aliases (entity_id, alias, language, kind, source, created_by)
          SELECT * , $6 FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[]) ON CONFLICT (entity_id, alias_fold, kind) DO NOTHING`,
          [part.map((a) => a.entity_id), part.map((a) => a.alias), part.map((a) => a.language), part.map((a) => a.kind), part.map((a) => a.source), actor]);
      }
      for (const part of chunk(pendC.splice(0))) {
        await db.query(`INSERT INTO ent_changes (entity_id, actor, action, changes, note) SELECT x.e, $5, x.a, x.c::jsonb, x.n FROM unnest($1::text[], $2::text[], $3::text[], $4::text[]) AS x(e, a, c, n)`,
          [part.map((c) => c.entity_id), part.map((c) => c.action), part.map((c) => JSON.stringify(c.changes)), part.map((c) => c.note), actor]);
      }
    }
    async function identifier(scheme: string, value: string, entity: string, source: string) {
      await db.query(`INSERT INTO ent_identifiers (scheme, value, entity_id, source, created_by) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (scheme, value) DO NOTHING`, [scheme, value, entity, source, actor]);
    }
    /** Mirror the dataset-owned fields of a dataset-record entity (unless a person manages it). */
    async function mirror(id: string, next: { name: string; country: string | null; attributes: Record<string, unknown>; status?: string }) {
      const cur = (await db.query<any>(`SELECT name, country, attributes, status, managed_by_person FROM ent_entities WHERE id = $1`, [id])).rows[0];
      if (!cur || cur.managed_by_person) return;
      const changes: Record<string, [unknown, unknown]> = {};
      if (cur.name !== next.name) changes.name = [cur.name, next.name];
      if ((cur.country ?? null) !== next.country) changes.country = [cur.country, next.country];
      if (stable(cur.attributes) !== stable(next.attributes)) changes.attributes = [cur.attributes, next.attributes];
      if (next.status && cur.status !== next.status && cur.status !== 'merged' && cur.status !== 'rejected') changes.status = [cur.status, next.status];
      if (!Object.keys(changes).length) return;
      await db.query(`UPDATE ent_entities SET name = $2, country = $3, attributes = $4::jsonb, status = $5, updated_at = now(), synced_at = now() WHERE id = $1`,
        [id, next.name, next.country, JSON.stringify(next.attributes), changes.status ? next.status : cur.status]);
      if (changes.name) {
        await db.query(`DELETE FROM ent_aliases WHERE entity_id = $1 AND kind = 'name'`, [id]);
        await db.query(`INSERT INTO ent_aliases (entity_id, alias, kind, source, created_by) VALUES ($1,$2,'name','sync',$3) ON CONFLICT (entity_id, alias_fold, kind) DO NOTHING`, [id, next.name, actor]);
        await db.query(`INSERT INTO ent_aliases (entity_id, alias, kind, source, created_by) VALUES ($1,$2,'historical','sync (earlier name in the dataset)',$3) ON CONFLICT (entity_id, alias_fold, kind) DO NOTHING`, [id, cur.name, actor]);
      }
      await db.query(`INSERT INTO ent_changes (entity_id, actor, action, changes, note) VALUES ($1,$2,'synced',$3::jsonb,'changed in its dataset')`, [id, actor, JSON.stringify(changes)]);
      stats.entities_updated++;
    }

    // ================================================================ 1. countries
    const countries = (await db.query<any>(`SELECT code, name, kind, region, subregion, slug FROM countries ORDER BY code`)).rows;
    const ctryIds = new Map((await db.query<{ value: string; entity_id: string }>(`SELECT value, entity_id FROM ent_identifiers WHERE scheme = 'aipolicy:country'`)).rows.map((r) => [r.value, r.entity_id]));
    const displayNames = Object.fromEntries(COUNTRY_NAME_LANGUAGES.map((l) => [l, new Intl.DisplayNames([l], { type: 'region', fallback: 'none' })]));
    await foldAll(countries.flatMap((c) => [c.name, ...(c.kind === 'country' ? COUNTRY_NAME_LANGUAGES.map((l) => displayNames[l]!.of(c.code) ?? '').filter(Boolean) : [])]));
    for (const c of countries) {
      const attributes = { kind: c.kind, region: c.region ?? null, subregion: c.subregion ?? null, slug: c.slug ?? null };
      const have = ctryIds.get(c.code);
      if (have) { await mirror(have, { name: c.name, country: c.code, attributes }); continue; }
      const id = create({ type: c.kind === 'country' ? 'CTRY' : 'JUR', name: c.name, name_original: null, language: 'en', country: c.code, jurisdiction: c.code, parent_id: null,
        attributes, status: 'active', confidence: 'high', dataset_ref: null, origin: 'countries' }, 'countries.name', `from the countries reference list (${c.code})`);
      ctryIds.set(c.code, id);
      if (c.kind === 'country') for (const l of COUNTRY_NAME_LANGUAGES) {
        const n = displayNames[l]!.of(c.code);
        if (n && fold(n) !== fold(c.name)) addAlias({ entity_id: id, alias: n, language: l, kind: 'translation', source: `Intl.DisplayNames(${l})` });
      }
      await flush();
      await identifier('aipolicy:country', c.code, id, 'countries.code');
      if (c.kind === 'country' && iso.isValid(c.code)) {
        await identifier('iso3166-1-alpha2', c.code, id, 'countries.code');
        const a3 = iso.alpha2ToAlpha3(c.code), n3 = iso.alpha2ToNumeric(c.code);
        if (a3) await identifier('iso3166-1-alpha3', a3, id, 'i18n-iso-countries (ISO 3166-1 table)');
        if (n3) await identifier('iso3166-1-numeric', n3, id, 'i18n-iso-countries (ISO 3166-1 table)');
      }
    }
    await flush();

    // ================================================================ mention bookkeeping
    const existing = new Map<string, { id: number; name: string; entity_id: string | null; match: string; gone: boolean }>();
    // Only the mentions this sync derives (the observatories keep their own mentions, written by their record functions).
    for (const m of (await db.query<any>(`SELECT id, subject_type, subject_id, field, ordinal, name, entity_id, match, gone_at FROM ent_mentions WHERE subject_type = ANY($1::text[])`, [SYNC_SUBJECTS])).rows) {
      existing.set(`${m.subject_type}|${m.subject_id}|${m.field}|${m.ordinal}`, { id: Number(m.id), name: m.name, entity_id: m.entity_id, match: m.match, gone: !!m.gone_at });
    }
    const seenMentions = new Set<string>();
    const expected: Record<string, number> = {};
    const pendM: Mention[] = [];
    /** Record a mention; `resolve` is only called when the mention is new or its name changed. */
    async function mention(m: Omit<Mention, 'entity_id' | 'match' | 'signals' | 'confidence'>, resolve: () => { entity_id: string | null; match: string; confidence: 'high' | 'medium' | 'low'; signals?: Record<string, unknown> }) {
      const k = `${m.subject_type}|${m.subject_id}|${m.field}|${m.ordinal}`;
      seenMentions.add(k);
      expected[`${m.subject_type}.${m.field}`] = (expected[`${m.subject_type}.${m.field}`] ?? 0) + 1;
      const cur = existing.get(k);
      if (cur && (cur.match === 'person' || (cur.name === m.name && !cur.gone))) { stats.mentions_unchanged++; return; }
      const r = resolve();
      if (cur) {
        await flush();   // the entity it now points at may have just been created
        await db.query(`UPDATE ent_mentions SET entity_id = $2, raw_value = $3, name = $4, match = $5, confidence = $6, signals = $7::jsonb, country_scope = $8, gone_at = NULL, updated_at = now() WHERE id = $1`,
          [cur.id, r.entity_id, m.raw_value, m.name, r.match, r.confidence, JSON.stringify(r.signals ?? {}), m.country_scope]);
        stats.mentions_updated++;
      } else { pendM.push({ ...m, ...r, signals: r.signals ?? {} }); stats.mentions_created++; }
    }
    async function flushMentions() {
      await flush();
      for (const part of chunk(pendM.splice(0), 1000)) {
        await db.query(`INSERT INTO ent_mentions (entity_id, subject_type, subject_id, field, ordinal, raw_value, name, role, country_scope, match, confidence, signals)
          SELECT x.e, x.st, x.si, x.f, x.o, x.r, x.n, x.ro, x.c, x.m, x.cf, x.s::jsonb
          FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::int[], $6::text[], $7::text[], $8::text[], $9::text[], $10::text[], $11::text[], $12::text[]) AS x(e, st, si, f, o, r, n, ro, c, m, cf, s)`,
          [part.map((m) => m.entity_id), part.map((m) => m.subject_type), part.map((m) => m.subject_id), part.map((m) => m.field), part.map((m) => m.ordinal), part.map((m) => m.raw_value),
            part.map((m) => m.name), part.map((m) => m.role), part.map((m) => m.country_scope), part.map((m) => m.match), part.map((m) => m.confidence), part.map((m) => JSON.stringify(m.signals))]);
      }
    }

    /** Find the one entity with this name in this scope, or create a candidate. */
    function findOrCreate(type: EntityType, name: string, country: string | null, parent: string | null, e: Partial<NewEntity> & { origin: string; source: string; confidence: 'high' | 'medium' | 'low' }):
      { entity_id: string | null; match: string; candidates?: string[] } {
      const hits = [...(index.get(keyOf(type, country, parent, fold(name))) ?? [])].map(live).filter((id, i, a) => a.indexOf(id) === i && ents.get(id)?.status !== 'merged');
      if (hits.length === 1) return { entity_id: hits[0]!, match: 'same_name' };
      if (hits.length > 1) return { entity_id: null, match: 'ambiguous', candidates: hits };
      const id = create({ type, name, name_original: e.name_original ?? null, language: e.language ?? null, country: GROUP[type] === 'org' ? null : country, jurisdiction: e.jurisdiction ?? null,
        parent_id: parent, attributes: e.attributes ?? {}, status: 'candidate', confidence: e.confidence, dataset_ref: null, origin: e.origin }, e.source, `first named in ${e.source}`);
      return { entity_id: id, match: 'created' };
    }

    // ================================================================ 2. Register sub-national units
    const units = (await db.query<any>(`SELECT id, jurisdiction, subnational_unit, level, language FROM algo_systems WHERE subnational_unit IS NOT NULL AND btrim(subnational_unit) <> '' ORDER BY id`)).rows;
    await foldAll(units.map((u) => u.subnational_unit));
    for (const u of units) {
      const country = u.jurisdiction ?? null;
      await mention({ subject_type: 'algo_systems', subject_id: u.id, field: 'subnational_unit', ordinal: 0, raw_value: u.subnational_unit, name: u.subnational_unit.trim(), role: 'subnational_unit', country_scope: country }, () => {
        const r = findOrCreate('JUR', u.subnational_unit.trim(), country, null, { origin: 'algo_systems', source: 'algo_systems.subnational_unit', confidence: 'medium', jurisdiction: u.subnational_unit.trim(),
          attributes: { level: u.level ?? null, parent_country: country } });
        if (r.match === 'created' && country && ctryIds.has(country)) { const pe = pendE.find((x) => x.id === r.entity_id); if (pe) pe.parent_id = ctryIds.get(country)!; }
        return { ...r, confidence: 'medium', signals: r.candidates ? { candidates: r.candidates } : {} };
      });
    }
    await flushMentions();

    // ================================================================ 3. Law & Standards institutions
    const insts = (await db.query<any>(`SELECT id::text AS id, country, name, original_name, type, state, status, verified_by, website, established_on, deleted_at FROM intel_institutions ORDER BY id`)).rows;
    await foldAll(insts.flatMap((i) => [i.name, i.original_name].filter(Boolean)));
    const instIds = new Map((await db.query<{ dataset_ref: string; id: string }>(`SELECT dataset_ref, id FROM ent_entities WHERE dataset_ref LIKE 'institutions:%'`)).rows.map((r) => [r.dataset_ref, r.id]));
    for (const i of insts) {
      const ref = `institutions:${i.id}`;
      const type: EntityType = AUTHORITY_TYPES.has(i.type) ? 'AUTH' : 'INST';
      const attributes = { native_type: i.type ?? null, institution_status: i.status ?? null, website: i.website ?? null, established_on: i.established_on ?? null, ...(i.deleted_at ? { deleted_in_dataset: true } : {}) };
      const status = seededStatus(i.state === 'published', i.verified_by);
      const have = instIds.get(ref);
      if (have) { await mirror(have, { name: i.name, country: i.country ?? null, attributes }); continue; }
      // A Register body or Incident Map deployer with the same folded name in the same country is this institution.
      const hits = [...(index.get(keyOf(type, i.country ?? null, null, fold(i.name))) ?? [])].map(live).filter((id) => !ents.get(id)?.dataset_ref && ents.get(id)?.status !== 'merged');
      let id: string;
      if (hits.length === 1) {
        id = hits[0]!;
        await flush();
        await db.query(`UPDATE ent_entities SET dataset_ref = $2, confidence = 'high', attributes = attributes || $3::jsonb, updated_at = now() WHERE id = $1`, [id, ref, JSON.stringify(attributes)]);
        await db.query(`INSERT INTO ent_changes (entity_id, actor, action, changes, note) VALUES ($1,$2,'synced',$3::jsonb,'same name as a Law & Standards institution in the same country: linked to it')`,
          [id, actor, JSON.stringify({ dataset_ref: [null, ref] })]);
        ents.get(id)!.dataset_ref = ref;
        stats.entities_updated++;
      } else {
        id = create({ type, name: i.name, name_original: i.original_name ?? null, language: null, country: i.country ?? null, jurisdiction: i.country ?? null, parent_id: null, attributes, status,
          confidence: 'high', dataset_ref: ref, origin: 'intel_institutions' }, 'intel_institutions.name', 'from the Law & Standards institutions');
      }
      instIds.set(ref, id);
      await flush();
      await identifier('aipolicy:institution', i.id, id, 'intel_institutions.id');
    }
    await flush();

    // ================================================================ 4. Law & Standards legal records
    const laws = (await db.query<any>(`SELECT id::text AS id, subtype, country, title, original_title, original_language, state, status, verified_by, binding FROM intel_records
      WHERE kind = 'legal' AND deleted_at IS NULL AND merged_into IS NULL ORDER BY id`)).rows;
    const lawIds = new Map((await db.query<{ dataset_ref: string; id: string }>(`SELECT dataset_ref, id FROM ent_entities WHERE dataset_ref LIKE 'legal:%'`)).rows.map((r) => [r.dataset_ref, r.id]));
    for (const l of laws) {
      const ref = `legal:${l.id}`;
      const attributes = { subtype: l.subtype ?? null, legal_status: l.status ?? null, binding: l.binding ?? null };
      const have = lawIds.get(ref);
      if (have) { await mirror(have, { name: l.title, country: l.country ?? null, attributes }); continue; }
      const id = create({ type: l.subtype === 'standard' ? 'STD' : 'LAW', name: l.title, name_original: l.original_title ?? null, language: l.original_language ?? null, country: l.country ?? null,
        jurisdiction: l.country ?? null, parent_id: null, attributes, status: seededStatus(l.state === 'published', l.verified_by), confidence: 'high', dataset_ref: ref, origin: 'intel_records' },
        'intel_records.title', 'from the Law & Standards legal records');
      lawIds.set(ref, id);
      await flush();
      await identifier('aipolicy:law-record', l.id, id, 'intel_records.id');
    }
    await flush();

    // ================================================================ 5. mentions
    // 5a. issuing institution of Law & Standards records (a foreign key: the record names the institution)
    for (const r of (await db.query<any>(`SELECT r.id::text AS id, r.institution_id::text AS inst, i.name FROM intel_records r JOIN intel_institutions i ON i.id = r.institution_id
        WHERE r.deleted_at IS NULL ORDER BY r.id`)).rows) {
      await mention({ subject_type: 'intel_records', subject_id: r.id, field: 'institution_id', ordinal: 0, raw_value: r.inst, name: r.name, role: 'issuing_institution', country_scope: null },
        () => ({ entity_id: instIds.has(`institutions:${r.inst}`) ? live(instIds.get(`institutions:${r.inst}`)!) : null, match: 'dataset_ref', confidence: 'high' }));
    }
    // 5b. Register public bodies and developers
    const algo = (await db.query<any>(`SELECT id, jurisdiction, public_body, public_body_type, developer, developer_type, language FROM algo_systems ORDER BY id`)).rows;
    await foldAll(algo.flatMap((a) => {
      const b = splitBody(a.public_body ?? '');
      return [b.authority, b.unit ?? '', ...(a.developer ? splitNames(a.developer).map((p) => p.name) : [])];
    }));
    for (const a of algo) {
      if (a.public_body && a.public_body.trim()) {
        const { authority, unit } = splitBody(a.public_body);
        await mention({ subject_type: 'algo_systems', subject_id: a.id, field: 'public_body', ordinal: 0, raw_value: a.public_body, name: unit ? `${authority} — ${unit}` : authority, role: 'public_body', country_scope: a.jurisdiction ?? null }, () => {
          const auth = findOrCreate('AUTH', authority, a.jurisdiction ?? null, null, { origin: 'algo_systems', source: 'algo_systems.public_body', confidence: 'medium', language: a.language ?? null,
            jurisdiction: a.jurisdiction ?? null, attributes: { register_body_type: a.public_body_type ?? null } });
          if (!unit) return { entity_id: auth.entity_id, match: auth.match, confidence: 'medium', signals: auth.candidates ? { candidates: auth.candidates } : {} };
          if (!auth.entity_id) return { entity_id: null, match: 'ambiguous', confidence: 'medium', signals: { authority_candidates: auth.candidates } };
          const dept = findOrCreate('DEPT', unit, a.jurisdiction ?? null, auth.entity_id, { origin: 'algo_systems', source: 'algo_systems.public_body (unit after " — ")', confidence: 'medium', language: a.language ?? null,
            jurisdiction: a.jurisdiction ?? null });
          if (dept.match === 'created') addAlias({ entity_id: dept.entity_id!, alias: `${authority} — ${unit}`, language: a.language ?? null, kind: 'alias', source: 'algo_systems.public_body' });
          return { entity_id: dept.entity_id, match: dept.match, confidence: 'medium', signals: { authority: auth.entity_id, ...(dept.candidates ? { candidates: dept.candidates } : {}) } };
        });
      }
      if (a.developer && a.developer.trim() && (a.developer_type === 'external' || a.developer_type === 'mixed')) {
        let ord = 0;
        for (const p of splitNames(a.developer)) {
          await mention({ subject_type: 'algo_systems', subject_id: a.id, field: 'developer', ordinal: ord++, raw_value: a.developer, name: p.name, role: 'developer', country_scope: null }, () => {
            if (notAName(p.name)) return { entity_id: null, match: 'not_a_name', confidence: 'low' };
            const r = findOrCreate('ORG', p.name, null, null, { origin: 'algo_systems', source: 'algo_systems.developer', confidence: 'low', language: a.language ?? null, attributes: {} });
            return { entity_id: r.entity_id, match: r.match, confidence: 'low', signals: { ...(p.url ? { url: p.url } : {}), developer_type: a.developer_type, ...(r.candidates ? { candidates: r.candidates } : {}) } };
          });
        }
      }
    }
    await flushMentions();
    // 5c. Incident Map deployers and developers
    const cases = (await db.query<any>(`SELECT id, country, deployer, deployer_type, developer FROM im_cases ORDER BY id`)).rows;
    await foldAll(cases.flatMap((c) => [...(c.deployer ? splitNames(c.deployer) : []), ...(c.developer ? splitNames(c.developer) : [])].map((p) => p.name)));
    for (const c of cases) {
      for (const [field, raw] of [['deployer', c.deployer], ['developer', c.developer]] as const) {
        if (!raw || !raw.trim()) continue;
        let ord = 0;
        for (const p of splitNames(raw)) {
          const publicBody = field === 'deployer' && (c.deployer_type === 'public_body' || c.deployer_type === 'police_or_justice');
          const type: EntityType = publicBody ? 'AUTH' : field === 'deployer' && c.deployer_type === 'company' ? 'CO' : 'ORG';
          const scope = publicBody ? c.country ?? null : null;
          await mention({ subject_type: 'im_cases', subject_id: c.id, field, ordinal: ord++, raw_value: raw, name: p.name, role: field, country_scope: scope }, () => {
            if (notAName(p.name)) return { entity_id: null, match: 'not_a_name', confidence: 'low' };
            const r = findOrCreate(type, p.name, scope, null, { origin: 'im_cases', source: `im_cases.${field}`, confidence: 'low', jurisdiction: scope,
              attributes: field === 'deployer' ? { stated_deployer_type: c.deployer_type ?? null } : {} });
            return { entity_id: r.entity_id, match: r.match, confidence: 'low', signals: { case_country: c.country ?? null, ...(p.url ? { url: p.url } : {}), ...(r.candidates ? { candidates: r.candidates } : {}) } };
          });
        }
      }
    }
    await flushMentions();
    // 5d. mentions whose record or name disappeared: kept, marked gone
    for (const [k, m] of existing) {
      if (seenMentions.has(k) || m.gone || m.match === 'person') continue;
      await db.query(`UPDATE ent_mentions SET gone_at = now(), updated_at = now() WHERE id = $1`, [m.id]);
      stats.mentions_gone++;
    }

    // ================================================================ 6. duplicate-review items (never merged automatically)
    await db.exec(`ANALYZE ent_entities; ANALYZE ent_aliases`);   // fresh statistics after bulk inserts: the trigram join then uses its index
    const LIVE = `status IN ('candidate','active','historical')`;
    const SCOPE = `(GREATEST(ea.type, eb.type) IN ('ORG','CO') OR LEAST(ea.type, eb.type) IN ('ORG','CO') OR ea.country IS NOT DISTINCT FROM eb.country)
      AND NOT (ea.type IN ('CTRY','JUR') OR eb.type IN ('CTRY','JUR'))
      AND NOT ((ea.type = 'DEPT' OR eb.type = 'DEPT') AND ea.parent_id IS DISTINCT FROM eb.parent_id)
      AND ((ea.type IN ('LAW','STD')) = (eb.type IN ('LAW','STD')))`;
    const insertPairs = async (sql: string, params: unknown[] = []) => {
      const r = await db.query(`INSERT INTO ent_match_candidates (left_id, right_id, score, signals)
        SELECT DISTINCT ON (l, r) l, r, score, signals FROM (${sql}) p ORDER BY l, r, score DESC
        ON CONFLICT (left_id, right_id) DO NOTHING RETURNING id`, params);
      stats.candidates_created += r.rows.length;
    };
    // (a) the same folded name on entities in different scopes (or two dataset records with the same name)
    await insertPairs(`SELECT ea.id AS l, eb.id AS r, 0.95::real AS score, jsonb_build_object('method','same_name','name',a.alias,'same_country', ea.country IS NOT DISTINCT FROM eb.country) AS signals
      FROM ent_aliases a JOIN ent_aliases b ON b.alias_fold = a.alias_fold AND b.entity_id > a.entity_id
      JOIN ent_entities ea ON ea.id = a.entity_id AND ea.${LIVE} JOIN ent_entities eb ON eb.id = b.entity_id AND eb.${LIVE}
      WHERE ${SCOPE}`);
    // (b) the same name once brackets, punctuation and legal-form words are ignored
    await insertPairs(`SELECT ea.id AS l, eb.id AS r, 0.9::real AS score, jsonb_build_object('method','loose_name','left',a.alias,'right',b.alias,'same_country', ea.country IS NOT DISTINCT FROM eb.country) AS signals
      FROM ent_aliases a JOIN ent_aliases b ON b.alias_loose = a.alias_loose AND b.entity_id > a.entity_id AND b.alias_fold <> a.alias_fold
      JOIN ent_entities ea ON ea.id = a.entity_id AND ea.${LIVE} JOIN ent_entities eb ON eb.id = b.entity_id AND eb.${LIVE}
      WHERE length(a.alias_loose) >= 3 AND ${SCOPE}`);
    // (c) trigram similarity of the names (pg_trgm only): public bodies within a country, organisations and companies among
    // themselves. Pairs whose folded names differ in length by more than half are skipped before similarity() is computed
    // (they cannot reach the threshold except through punctuation); the pair loop is bucketed by scope, not index-driven,
    // because the trigram index is slower than a scoped hash join for whole-table self-matching.
    if (ext.pg_trgm) {
      const near = `CASE WHEN abs(length(ea.name_fold) - length(eb.name_fold)) * 2 <= greatest(length(ea.name_fold), length(eb.name_fold)) THEN similarity(ea.name_fold, eb.name_fold) >= ${TRGM_THRESHOLD} ELSE false END`;
      const pairSql = (join: string, types: string) => `SELECT ea.id AS l, eb.id AS r, similarity(ea.name_fold, eb.name_fold)::real AS score,
          jsonb_build_object('method','name_trgm','left',ea.name,'right',eb.name,'similarity', round(similarity(ea.name_fold, eb.name_fold)::numeric, 3),'same_country', ea.country IS NOT DISTINCT FROM eb.country) AS signals
        FROM ent_entities ea JOIN ent_entities eb ON eb.id > ea.id ${join}
        WHERE ea.${LIVE} AND eb.${LIVE} AND ea.type IN (${types}) AND eb.type IN (${types}) AND eb.name_fold <> ea.name_fold AND ${near}`;
      await insertPairs(pairSql(`AND eb.country = ea.country`, `'AUTH','INST'`));
      await insertPairs(pairSql('', `'ORG','CO'`));
    }

    // ================================================================ 7. reconciliation
    const one = async (sql: string, p: unknown[] = []) => (await db.query<{ n: number }>(sql, p)).rows[0]!.n;
    const rec: EntityReconciliation[] = [];
    const push = (check: string, exp: number, act: number) => rec.push({ check, expected: exp, actual: act, ok: exp === act });
    push('countries → entities', countries.length, await one(`SELECT count(*)::int AS n FROM ent_identifiers i JOIN countries c ON c.code = i.value JOIN ent_entities e ON e.id = i.entity_id WHERE i.scheme = 'aipolicy:country'`));
    push('intel_institutions → entities', insts.length, await one(`SELECT count(*)::int AS n FROM ent_entities WHERE dataset_ref LIKE 'institutions:%' AND substr(dataset_ref, 14) IN (SELECT id::text FROM intel_institutions)`));
    push('intel_records (legal) → entities', laws.length, await one(`SELECT count(*)::int AS n FROM ent_entities e JOIN intel_records r ON 'legal:' || r.id::text = e.dataset_ref WHERE r.kind = 'legal' AND r.deleted_at IS NULL AND r.merged_into IS NULL`));
    const live2 = (await db.query<{ k: string; n: number }>(`SELECT subject_type || '.' || field AS k, count(*)::int AS n FROM ent_mentions WHERE gone_at IS NULL AND subject_type = ANY($1::text[]) GROUP BY 1`, [SYNC_SUBJECTS])).rows;
    for (const k of new Set([...Object.keys(expected), ...live2.map((r) => r.k)])) push(`mentions ${k}`, expected[k] ?? 0, live2.find((r) => r.k === k)?.n ?? 0);
    push('mentions without entity are ambiguous or not a name', 0, await one(`SELECT count(*)::int AS n FROM ent_mentions WHERE entity_id IS NULL AND match NOT IN ('ambiguous','not_a_name') AND gone_at IS NULL`));
    push('every entity not merged has exactly one preferred name', 0, await one(`SELECT count(*)::int AS n FROM ent_entities e WHERE e.status <> 'merged' AND (SELECT count(*) FROM ent_aliases a WHERE a.entity_id = e.id AND a.kind = 'name') <> 1`));
    if (rec.some((r) => !r.ok)) throw new EntityReconciliationError(rec);

    const byType = Object.fromEntries((await db.query<any>(`SELECT type, count(*)::int AS n FROM ent_entities GROUP BY 1 ORDER BY 1`)).rows.map((r) => [r.type, r.n]));
    const byStatus = Object.fromEntries((await db.query<any>(`SELECT status, count(*)::int AS n FROM ent_entities GROUP BY 1 ORDER BY 1`)).rows.map((r) => [r.status, r.n]));
    const mentions = Object.fromEntries((await db.query<any>(`SELECT match, count(*)::int AS n FROM ent_mentions WHERE gone_at IS NULL GROUP BY 1 ORDER BY 1`)).rows.map((r) => [r.match, r.n]));
    const open = await one(`SELECT count(*)::int AS n FROM ent_match_candidates WHERE state = 'open'`);
    return { stats, reconciliation: rec, totals: { entities_by_type: byType, entities_by_status: byStatus, mentions, open_review_items: open, trigram: ext.pg_trgm } };
  });
}
