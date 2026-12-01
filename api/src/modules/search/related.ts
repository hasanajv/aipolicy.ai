// "Related records" on each search hit (WP2.3; docs/SEARCH.md §9): the hit's public neighbours in the knowledge graph
// (docs/KNOWLEDGE-ENGINE.md §3), read in one batch for a page of hits. Same publication rule as the graph API
// (modules/knowledge/graph.ts): a stated edge only when the record that states it and both ends are public; a
// relationship only when a person confirmed it and both ends are public; proposals never. No AI, no score: neighbours
// are ordered by kind (records, then organisations and other entities, then countries), relation and key — never by
// importance. Each neighbour carries the relation's label (draft wording, as in the graph API) and, where the website
// has a page for it, its address.
import type { Db } from '../../db.js';
import { publicKeys } from '../knowledge/graph.js';

export interface RelatedItem {
  key: string; kind: 'entity' | 'record'; type: string; id: string; title: string | null; category: string | null; dataset: string | null;
  relation: string; label: string; direction: 'outgoing' | 'incoming'; basis: 'stated' | 'confirmed'; url_path: string | null; api: string;
}
export interface Related { total: number; more: boolean; items: RelatedItem[]; graph: string }

/** Edges read per hit and direction before the publication filter (an entity such as a technology can have thousands). */
const CAP = 400;
const apiOf = (type: string, id: string) => (type === 'ent_entities' ? `/v1/graph/entities/${encodeURIComponent(id)}` : `/v1/graph/records/${type}/${encodeURIComponent(id)}`);
const split = (k: string) => { const i = k.indexOf(':'); return [k.slice(0, i), k.slice(i + 1)] as const; };

export async function relatedOf(db: Db, keys: string[], per = 5): Promise<Map<string, Related>> {
  const out = new Map<string, Related>();
  const uniq = [...new Set(keys.filter((k) => k && k.includes(':')))];
  if (!uniq.length || (await db.query(`SELECT to_regclass('ke_edges') IS NOT NULL AS ok`)).rows[0]?.ok !== true) return out;
  const ts = uniq.map((k) => split(k)[0]), is = uniq.map((k) => split(k)[1]);
  const stated = (await db.query<any>(`SELECT k.t || ':' || k.i AS hit, e.* FROM unnest($1::text[], $2::text[]) AS k(t, i) CROSS JOIN LATERAL (
      (SELECT x.relation, 'outgoing' AS dir, x.to_type AS ot, x.to_id AS oi, x.subject_type AS st, x.subject_id AS si, 'stated' AS basis FROM ke_edges x
        WHERE x.gone_at IS NULL AND x.from_type = k.t AND x.from_id = k.i ORDER BY x.relation, x.to_type, x.to_id LIMIT ${CAP})
      UNION ALL
      (SELECT x.relation, 'incoming', x.from_type, x.from_id, x.subject_type, x.subject_id, 'stated' FROM ke_edges x
        WHERE x.gone_at IS NULL AND x.to_type = k.t AND x.to_id = k.i ORDER BY x.relation, x.from_type, x.from_id LIMIT ${CAP})) e`, [ts, is])).rows;
  const confirmed = (await db.query<any>(`SELECT CASE WHEN a.from_type || ':' || a.from_id = ANY($1::text[]) THEN a.from_type || ':' || a.from_id ELSE a.to_type || ':' || a.to_id END AS hit,
      a.relation, CASE WHEN a.from_type || ':' || a.from_id = ANY($1::text[]) THEN 'outgoing' ELSE 'incoming' END AS dir,
      CASE WHEN a.from_type || ':' || a.from_id = ANY($1::text[]) THEN a.to_type ELSE a.from_type END AS ot,
      CASE WHEN a.from_type || ':' || a.from_id = ANY($1::text[]) THEN a.to_id ELSE a.from_id END AS oi, NULL AS st, NULL AS si, 'confirmed' AS basis
    FROM rel_all a WHERE a.status = 'confirmed' AND NOT a.gone AND (a.from_type || ':' || a.from_id = ANY($1::text[]) OR a.to_type || ':' || a.to_id = ANY($1::text[]))`, [uniq])).rows;
  const capped = new Set<string>();
  const perHit = new Map<string, number>();
  for (const r of stated) perHit.set(`${r.hit}|${r.dir}`, (perHit.get(`${r.hit}|${r.dir}`) ?? 0) + 1);
  for (const [k, n] of perHit) if (n >= CAP) capped.add(k.split('|')[0]!);
  const rows = [...stated, ...confirmed].filter((r) => `${r.ot}:${r.oi}` !== r.hit);
  const pub = await publicKeys(db, [...uniq, ...rows.map((r) => `${r.ot}:${r.oi}`), ...rows.filter((r) => r.st).map((r) => `${r.st}:${r.si}`)]);
  const ok = rows.filter((r) => pub.has(r.hit) && pub.has(`${r.ot}:${r.oi}`) && (r.basis === 'confirmed' || pub.has(`${r.st}:${r.si}`)));
  // One neighbour per relation, direction and other end (the graph API groups the same way).
  const grouped = new Map<string, Map<string, any>>();
  for (const r of ok) {
    const g = grouped.get(r.hit) ?? grouped.set(r.hit, new Map()).get(r.hit)!;
    const k = `${r.relation}|${r.dir}|${r.ot}:${r.oi}`;
    if (!g.has(k) || r.basis === 'confirmed') g.set(k, r);
  }
  // Countries are entities of type CTRY: they go last (nearly every record names one).
  const otherEnts = [...new Set(ok.filter((r) => r.ot === 'ent_entities').map((r) => r.oi))];
  const ctry = new Map((otherEnts.length ? (await db.query<{ id: string; code: string | null }>(`SELECT e.id, (SELECT i.value FROM ent_identifiers i WHERE i.entity_id = e.id AND i.scheme = 'aipolicy:country' ORDER BY i.value LIMIT 1) AS code
    FROM ent_entities e WHERE e.id = ANY($1::text[]) AND e.type = 'CTRY'`, [otherEnts])).rows : []).map((r) => [r.id, r.code]));
  const rank = (r: any) => (r.ot !== 'ent_entities' ? 0 : ctry.has(r.oi) ? 2 : 1);
  const chosen = new Map<string, any[]>();
  for (const [hit, g] of grouped) {
    const list = [...g.values()].sort((a, b) => rank(a) - rank(b) || a.relation.localeCompare(b.relation) || a.dir.localeCompare(b.dir) || `${a.ot}:${a.oi}`.localeCompare(`${b.ot}:${b.oi}`));
    chosen.set(hit, list.slice(0, per));
  }
  // Names, categories and addresses of the chosen neighbours only.
  const pick = [...chosen.values()].flat();
  const nodes = new Map<string, any>();
  const ents = [...new Set(pick.filter((r) => r.ot === 'ent_entities').map((r) => r.oi))];
  if (ents.length) for (const n of (await db.query<any>(`SELECT * FROM ke_nodes WHERE kind = 'entity' AND node_id = ANY($1::text[])`, [ents])).rows) nodes.set(n.node_key, n);
  const recTypes = new Map<string, string[]>();
  for (const r of pick.filter((x) => x.ot !== 'ent_entities')) (recTypes.get(r.ot) ?? recTypes.set(r.ot, []).get(r.ot)!).push(r.oi);
  for (const [t, ids] of recTypes) for (const n of (await db.query<any>(`SELECT * FROM ke_nodes WHERE kind = 'record' AND node_type = $1 AND node_id = ANY($2::text[])`, [t, [...new Set(ids)]])).rows) nodes.set(n.node_key, n);
  const docKeys = [...recTypes.entries()].flatMap(([t, ids]) => ids.map((i) => `${t}:${i}`));
  const codes = [...new Set(pick.map((r) => ctry.get(r.oi)).filter(Boolean))] as string[];
  const addr = new Map<string, string>();
  if (docKeys.length) for (const d of (await db.query<any>(`SELECT record_key, url_path FROM search_documents WHERE record_key = ANY($1::text[])`, [docKeys])).rows) addr.set(d.record_key, d.url_path);
  if (codes.length) for (const d of (await db.query<any>(`SELECT doc_id, url_path FROM search_documents WHERE doc_type = 'country' AND doc_id = ANY($1::text[])`, [codes])).rows) addr.set(`country:${d.doc_id}`, d.url_path);
  const labels = new Map((await db.query<any>(`SELECT code, label, inverse_label FROM rel_types`)).rows.map((r) => [r.code, r]));
  for (const hit of uniq) {
    if (!pub.has(hit)) continue;
    const [t, i] = split(hit);
    const list = chosen.get(hit) ?? [];
    out.set(hit, {
      total: grouped.get(hit)?.size ?? 0, more: capped.has(hit), graph: apiOf(t, i),
      items: list.map((r) => {
        const key = `${r.ot}:${r.oi}`, n = nodes.get(key), l = labels.get(r.relation);
        const url = r.ot === 'ent_entities' ? (ctry.has(r.oi) ? addr.get(`country:${ctry.get(r.oi)}`) ?? null : null) : addr.get(key) ?? null;
        return { key, kind: r.ot === 'ent_entities' ? 'entity' : 'record', type: r.ot, id: r.oi, title: n?.title ?? null, category: n?.category ?? null, dataset: n?.dataset ?? null,
          relation: r.relation, label: (r.dir === 'outgoing' ? l?.label : l?.inverse_label) ?? r.relation, direction: r.dir, basis: r.basis, url_path: url, api: apiOf(r.ot, r.oi) } as RelatedItem;
      }),
    });
  }
  return out;
}
