// Follow-up to private-names-apply-2026-12-08.mts (final review, 8 Dec 2026). The entity register (ent_entities) took
// some organisation names verbatim from a record field; when that field carried a private individual's name, the
// entity name carried it too, and the knowledge graph shows it. This renames such an entity to the corrected field text
// (entities/store.ts editEntity: the entity's own change history and the managed_by_person flag are kept), removes the
// earlier name from its other names (removeAlias), writes an activity-log line (admin_audit, "private_names.removed") and
// sets the record field's mention (ent_mentions raw value and name, which feed the graph edge's provenance) to the
// corrected field text, as the scheduled entity sync would, then refreshes the knowledge graph (syncGraph).
//
//   npx tsx scripts/private-names-entities-2026-12-08.mts --db <DATABASE_URL> --plan <local plan.json> [--dry]
//
// The plan is the same LOCAL file as for the apply script (never committed: it holds the names). An entity is renamed only
// when its current name equals the `from` of a plan edit exactly; the new name is that edit's `to`. Idempotent.
import fs from 'node:fs';
import { openDb } from '../src/open-db.js';
import { audit } from '../src/admin/auth.js';
import { editEntity, removeAlias } from '../src/modules/entities/store.js';

const ACTOR = 'system: private-names correction 2026-12-08 (owner rule: private individuals are never named)';
const REASON = "private individual's name removed, owner rule";
const STAFF = { id: null as unknown as string, name: ACTOR };
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const plan = JSON.parse(fs.readFileSync(arg('--plan')!, 'utf8'));
const dry = process.argv.includes('--dry');
const names = [...new Set(Object.values(plan.names).flat() as string[])].filter((n) => n.length >= 4);
const nameRe = new RegExp(`\\b(${names.map(esc).join('|')})\\b`, 'i');
const renames = new Map<string, string>();
for (const r of Object.values(plan.records) as any[]) for (const e of r.edits) if (typeof e.from === 'string' && !/url$/.test(e.path) && nameRe.test(e.from)) renames.set(e.from, e.to);

const db = await openDb(arg('--db') ?? process.env.DATABASE_URL!);
try {
  // An entity still under its old name, or one renamed by an earlier interrupted run whose old name is still an alias.
  const newNames = new Set(renames.values());
  const all = (await db.query<any>(`SELECT e.id, e.name, (SELECT count(*)::int FROM ent_aliases a WHERE a.entity_id = e.id AND a.kind <> 'name' AND a.alias = ANY($1::text[])) AS old_alias
    FROM ent_entities e WHERE e.status <> 'merged'`, [[...renames.keys()]])).rows;
  const ents = all.filter((e) => renames.has(e.name) || (newNames.has(e.name) && e.old_alias > 0));
  const done: any[] = [];
  for (const e of ents) {
    const to = renames.get(e.name) ?? e.name;
    if (!dry) {
      if (to !== e.name) await editEntity(db, e.id, { name: to, reason: REASON }, { name: ACTOR });
      const al = (await db.query<any>(`SELECT id::int AS id, alias FROM ent_aliases WHERE entity_id = $1 AND kind <> 'name'`, [e.id])).rows.filter((a) => nameRe.test(a.alias));
      for (const a of al) await removeAlias(db, e.id, a.id, { name: ACTOR }, REASON);
      await audit({ db }, STAFF, 'private_names.removed', `ent_entities:${e.id}`, { reason: REASON, fields: ['name', ...al.map(() => 'alias')], date: '2026-12-08' });
    }
    done.push(e.id);
  }
  // The mention row of the record field (its raw value feeds the graph edge's provenance): set to the corrected field text,
  // the same update the scheduled entity sync makes (entities/sync.ts), without running the full sync here.
  const ms = (await db.query<any>(`SELECT id::int AS id, entity_id, subject_id, raw_value, name FROM ent_mentions WHERE gone_at IS NULL AND (raw_value = ANY($1::text[]) OR name = ANY($1::text[]))`, [[...renames.keys()]])).rows;
  if (!dry) for (const m of ms) {
    await db.query(`UPDATE ent_mentions SET raw_value = $2, name = $3, updated_at = now() WHERE id = $1`, [m.id, renames.get(m.raw_value) ?? m.raw_value, renames.get(m.name) ?? m.name]);
    await audit({ db }, STAFF, 'private_names.removed', `ent_mentions:${m.id}`, { reason: REASON, entity: m.entity_id, record: m.subject_id, fields: ['raw_value', 'name'], date: '2026-12-08' });
  }
  if (!dry && (done.length || ms.length)) {
    const { syncGraph } = await import('../src/modules/knowledge/graph.js'); await syncGraph(db, { by: 'private-names-entities' });
  }
  const left = [
    ...(await db.query<any>(`SELECT 'entity' AS t, id AS id, name AS v FROM ent_entities WHERE status <> 'merged'`)).rows,
    ...(await db.query<any>(`SELECT 'alias' AS t, entity_id AS id, alias AS v FROM ent_aliases`)).rows,
    ...(await db.query<any>(`SELECT 'mention' AS t, entity_id AS id, coalesce(name,'') || ' ' || coalesce(raw_value,'') AS v FROM ent_mentions WHERE gone_at IS NULL`)).rows,
  ].filter((r) => [...renames.keys()].some((k) => r.v.includes(k)));
  console.log(JSON.stringify({ dry, renamed: done, mentions_updated: ms.map((m) => m.id), still_carrying_an_old_value: left.map((r) => `${r.t}:${r.id}`) }));
  if (left.length && !dry) process.exitCode = 2;
} finally { await db.close?.(); }
