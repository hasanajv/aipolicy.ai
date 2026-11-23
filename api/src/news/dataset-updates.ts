// AIPolicy News — dataset updates as newsroom candidates (M7.6; docs/AIPOLICY-NEWS.md §11; migration 186).
//
// A fixed rule, no AI: every record that became PUBLIC in a listed database after the feature was switched on
// (settings news.dataset_updates.since) is offered to the editors once — Incident Map cases, Law & Standards records,
// observatory records, approved Governance indicators; the Algorithm Register's entries, which arrive by the hundred from
// official registers, as one candidate per register jurisdiction and day. The public rule of each database is the one of
// its own public route (modules/intelligence/datasets.ts). Not every database update is news: an editor decides.
//
//   refresh   find new candidates; mark candidates whose record stopped being public as 'withdrawn' (never offered)
//   offer     an editor adds a candidate to the stories: a 'discovered' story whose source item is the record's public
//             page on aipolicy (source "aipolicy databases", never crawled). From there the newsroom's usual rules apply —
//             nothing is drafted while AI is off, and nothing is ever published without an editor's approval.
//   dismiss   an editor sets it aside, with a reason.
import type { Db } from '../db.js';
import { ADAPTERS, publicDatasets } from '../modules/intelligence/datasets.js';
import { isPublic } from '../modules/corrections/subjects.js';
import { canonicalUrl, itemId } from './ingest.js';

export const DATASETS_SOURCE = 'aipolicy-datasets';
const SITE = 'https://aipolicy.ai';
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

async function since(db: Db): Promise<string> {
  const v = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'news.dataset_updates'`)).rows[0]?.value;
  return typeof v?.since === 'string' ? v.since : new Date().toISOString();
}

/** Find newly published records and record them as candidates (idempotent). */
export async function refreshDatasetUpdates(db: Db) {
  const from = await since(db);
  const listed = new Set((await publicDatasets(db)).map((d) => d.id));
  const out = { created: 0, grouped: 0, withdrawn: 0 };
  for (const a of ADAPTERS) {
    if (!listed.has(a.id)) continue;
    if (a.id === 'algorithm-register') {
      // One candidate per register jurisdiction and day of arrival (entries listed, not hidden or withdrawn).
      const groups = (await db.query<any>(`SELECT ${a.countryExpr} AS country, to_char(r.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, array_agg(r.id ORDER BY r.id) AS ids, min(r.created_at) AS at
        FROM ${a.from} WHERE ${a.where} AND r.created_at > $1::timestamptz GROUP BY 1, 2`, [from])).rows;
      for (const g of groups) {
        const key = `algorithm-register:${g.country ?? 'none'}:${g.day}`;
        const title = `${g.ids.length} new Algorithm Register ${g.ids.length === 1 ? 'entry' : 'entries'} from the official register${g.country ? ` (${g.country})` : ''}, ${g.day}`;
        const r = await db.query(`INSERT INTO news_dataset_updates (key, dataset, record_ids, item_count, title, country, page_url, published_at)
          VALUES ($1, 'algorithm-register', $2::text[], $3, $4, $5, $6, $7)
          ON CONFLICT (key) DO UPDATE SET record_ids = EXCLUDED.record_ids, item_count = EXCLUDED.item_count, title = EXCLUDED.title, updated_at = now()
            WHERE news_dataset_updates.state = 'new' AND news_dataset_updates.record_ids <> EXCLUDED.record_ids RETURNING (xmax = 0) AS inserted`,
          [key, g.ids, g.ids.length, title, g.country, `/intelligence-hub/algorithm-register/${g.country ? `?country=${encodeURIComponent(g.country)}` : ''}`, g.at]);
        if ((r.rows[0] as any)?.inserted) out.grouped++;
      }
      continue;
    }
    const rows = (await db.query<any>(`SELECT ${a.idExpr} AS id, ${a.titleExpr} AS title, ${a.countryExpr} AS country, ${a.publishedExpr} AS at FROM ${a.from}
      WHERE ${a.where} AND ${a.publishedExpr} > $1::timestamptz ORDER BY ${a.publishedExpr} LIMIT 500`, [from])).rows;
    for (const r of rows) {
      const ins = await db.query(`INSERT INTO news_dataset_updates (key, dataset, subject_type, subject_id, record_ids, title, country, page_url, published_at)
        VALUES ($1,$2,$3,$4,ARRAY[$4]::text[],$5,$6,$7,$8) ON CONFLICT (key) DO NOTHING RETURNING id`,
        [`${a.id}:${r.id}`, a.id, a.recordType === 'obs_records' ? 'obs_records' : a.recordType, String(r.id), String(r.title ?? r.id).slice(0, 400), r.country, a.page(String(r.id)), r.at]);
      out.created += ins.rows.length;
    }
  }
  if (listed.has('governance-implementation')) {
    for (const r of (await db.query<any>(`SELECT i.id, i.name, i.approved_at FROM gov_indicators i WHERE i.status = 'approved' AND i.approved_at > $1::timestamptz LIMIT 200`, [from])).rows) {
      const ins = await db.query(`INSERT INTO news_dataset_updates (key, dataset, subject_type, subject_id, record_ids, title, page_url, published_at)
        VALUES ($1, 'governance-implementation', 'gov_indicators', $2, ARRAY[$2]::text[], $3, $4, $5) ON CONFLICT (key) DO NOTHING RETURNING id`,
        [`governance-implementation:${r.id}`, r.id, `Governance indicator approved: ${r.name}`.slice(0, 400), `/governance-implementation/indicator/?id=${encodeURIComponent(r.id)}`, r.approved_at]);
      out.created += ins.rows.length;
    }
  }
  // A candidate whose record is no longer public is never offered.
  for (const c of (await db.query<any>(`SELECT id, dataset, subject_type, subject_id, record_ids FROM news_dataset_updates WHERE state = 'new'`)).rows) {
    let still: boolean;
    if (c.dataset === 'algorithm-register') {
      const a = ADAPTERS.find((x) => x.id === 'algorithm-register')!;
      still = listed.has(c.dataset) && Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${a.from} WHERE ${a.where} AND r.id = ANY($1::text[])`, [c.record_ids])).rows[0]!.n) > 0;
    } else still = listed.has(c.dataset) && await isPublic(db, { dataset: c.dataset, subject_type: c.subject_type === 'obs_records' ? (await obsType(db, c.subject_id)) : c.subject_type, subject_id: c.subject_id });
    if (!still) { await db.query(`UPDATE news_dataset_updates SET state = 'withdrawn', reason = 'The record is no longer public', updated_at = now() WHERE id = $1 AND state = 'new'`, [c.id]); out.withdrawn++; }
  }
  return out;
}
const obsType = async (db: Db, id: string) => (await db.query<{ t: string }>(`SELECT record_type AS t FROM obs_records WHERE id = $1`, [id])).rows[0]?.t ?? 'obs_records';

export async function listDatasetUpdates(db: Db, o: { state?: string; dataset?: string | null; limit?: number } = {}) {
  const rows = (await db.query<any>(`SELECT u.*, s.status AS story_status FROM news_dataset_updates u LEFT JOIN news_stories s ON s.id = u.story_id
    WHERE ($1::text = 'all' OR u.state = $1) AND ($2::text IS NULL OR u.dataset = $2) ORDER BY u.published_at DESC LIMIT $3`, [o.state ?? 'new', o.dataset ?? null, Math.min(o.limit ?? 200, 500)])).rows;
  const counts = (await db.query<any>(`SELECT state, count(*)::int AS n FROM news_dataset_updates GROUP BY 1`)).rows;
  return { items: rows.map((r) => ({ ...r, published_at: iso(r.published_at), decided_at: iso(r.decided_at), created_at: iso(r.created_at), updated_at: iso(r.updated_at) })),
    counts: Object.fromEntries(counts.map((c) => [c.state, c.n])), since: await since(db) };
}

export class UpdateError extends Error { constructor(public code: string, message: string, public status = 409) { super(message); } }

/** An editor adds the candidate to the stories (status 'discovered'). Nothing is drafted or published by this. */
export async function offerToNewsroom(db: Db, id: string, by: string) {
  return db.transaction(async (tx) => {
    const u = (await tx.query<any>(`SELECT * FROM news_dataset_updates WHERE id = $1 FOR UPDATE`, [id])).rows[0];
    if (!u) throw new UpdateError('not_found', 'No such candidate.', 404);
    if (u.state !== 'new') throw new UpdateError('wrong_state', `The candidate is ${u.state}.`);
    const stillPublic = u.dataset === 'algorithm-register' ? true : await isPublic(tx, { dataset: u.dataset, subject_type: u.subject_type === 'obs_records' ? await obsType(tx, u.subject_id) : u.subject_type, subject_id: u.subject_id });
    if (!stillPublic) throw new UpdateError('not_public', 'The record is no longer public.');
    await tx.query(`INSERT INTO news_sources (id, name, homepage, kind, category, tier, purpose, active, language, grade, editorial_relevance)
      VALUES ($1, 'aipolicy databases (newly published records)', 'https://aipolicy.ai/', 'page', 'hub', 1, 'news', false, 'en', 'A', 5) ON CONFLICT (id) DO NOTHING`, [DATASETS_SOURCE]);
    const url = canonicalUrl(`${SITE}${u.page_url ?? '/'}`, SITE) ?? `${SITE}${u.page_url ?? '/'}`;
    const sid = (await tx.query<{ id: string }>(`INSERT INTO news_stories (status, jurisdictions) VALUES ('discovered', $1) RETURNING id`, [u.country ? [u.country] : []])).rows[0]!.id;
    await tx.query(`INSERT INTO news_items (id, source_id, title, url, summary, published_at, story_id, normalised_at, language) VALUES ($1,$2,$3,$4,$5,$6,$7,now(),'en')
      ON CONFLICT (id) DO UPDATE SET story_id = coalesce(news_items.story_id, EXCLUDED.story_id)`,
      [itemId(url), DATASETS_SOURCE, u.title, url, `Newly published in the aipolicy ${u.dataset} database.`, u.published_at, sid]);
    if (u.dataset === 'law-and-standards' && u.subject_id) await tx.query(`INSERT INTO news_story_links (story_id, kind, ref, label, added_by) VALUES ($1,'record',$2,$3,$4) ON CONFLICT DO NOTHING`, [sid, u.subject_id, u.title, by]);
    await tx.query(`UPDATE news_dataset_updates SET state = 'offered', story_id = $2, decided_by = $3, decided_at = now(), updated_at = now() WHERE id = $1`, [id, sid, by]);
    return { story_id: sid };
  });
}

export async function dismissUpdate(db: Db, id: string, reason: string, by: string) {
  if (!reason?.trim() || reason.trim().length < 3) throw new UpdateError('reason_required', 'Say why it is set aside.', 400);
  const n = (await db.query(`UPDATE news_dataset_updates SET state = 'dismissed', reason = $2, decided_by = $3, decided_at = now(), updated_at = now() WHERE id = $1 AND state = 'new' RETURNING id`, [id, reason.trim(), by])).rows.length;
  if (!n) throw new UpdateError('wrong_state', 'Only a new candidate is dismissed.');
}
