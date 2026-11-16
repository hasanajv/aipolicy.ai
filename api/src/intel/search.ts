// Search: PostgreSQL full-text search everywhere, plus semantic search when an embedding model is configured.
//   - records, institutions and documents are split into chunks and embedded in the background (job "embed");
//   - with pgvector installed the vector column and HNSW index are used; otherwise real[] embeddings are ranked in code
//     after a full-text and recency pre-selection (fine for tens of thousands of chunks; install pgvector beyond that);
//   - English queries find records published in other languages through their English titles and summaries, and through
//     the embeddings, which are multilingual.
// Only published records (and the documents behind them) are ever returned to the public.
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';

let vectorCol: boolean | null = null;
async function hasVector(db: Db) {
  if (vectorCol === null) vectorCol = (await db.query(`SELECT 1 FROM information_schema.columns WHERE table_name = 'intel_chunks' AND column_name = 'embedding_v'`)).rows.length > 0;
  return vectorCol;
}

export function chunk(text: string, size = 1400, max = 24): string[] {
  const parts = text.split(/\n{2,}|(?<=[.!?。])\s+(?=[A-ZÄÖÜÀ-ÝЀ-ӿ一-鿿])/u), out: string[] = [];
  let cur = '';
  for (const p of parts) {
    if ((cur + ' ' + p).length > size && cur) { out.push(cur.trim()); cur = ''; if (out.length >= max) break; }
    cur += ' ' + p;
  }
  if (cur.trim() && out.length < max) out.push(cur.trim());
  return out.flatMap((c) => (c.length > size * 1.5 ? c.match(new RegExp(`[\\s\\S]{1,${size}}`, 'g'))! : [c]));
}

async function store(db: Db, ai: Ai, owner: 'record' | 'document' | 'institution', id: string, texts: string[]) {
  if (!texts.length) return 0;
  const { vectors, model } = await ai.embed!({ task: `intel.embed.${owner}`, texts });
  const vec = await hasVector(db);
  await db.query('DELETE FROM intel_chunks WHERE owner_type = $1 AND owner_id = $2', [owner, id]);
  for (const [i, t] of texts.entries()) {
    const v = vectors[i]!;
    await db.query(`INSERT INTO intel_chunks (owner_type, owner_id, chunk_no, text, embedding, model${vec && v.length === 1536 ? ', embedding_v' : ''}) VALUES ($1,$2,$3,$4,$5,$6${vec && v.length === 1536 ? ', $7::vector' : ''})`,
      vec && v.length === 1536 ? [owner, id, i, t, v, model, `[${v.join(',')}]`] : [owner, id, i, t, v, model]);
  }
  return texts.length;
}

export function recordText(r: any) {
  return [r.title, r.original_title, r.summary, r.summary_detail, r.scope, r.main_obligations, r.transparency, r.human_oversight, r.risk_classification, r.penalties, r.objectives, r.main_positions, r.key_provisions]
    .filter(Boolean).join('\n\n');
}

/** Job "embed": (re)embed one record, institution or document. No-op when no embedding model is configured. */
export async function embedJob(db: Db, ai: Ai | null, job: { record_id: string | null; document_id: string | null }) {
  if (!ai?.embed) return { skipped: 'no embedding model configured' };
  if (job.record_id) {
    const r = (await db.query<any>('SELECT * FROM intel_records WHERE id = $1', [job.record_id])).rows[0];
    if (!r) return { skipped: 'gone' };
    return { chunks: await store(db, ai, 'record', r.id, chunk(recordText(r), 1400, 6)) };
  }
  if (job.document_id) {
    const d = (await db.query<any>(`SELECT id, title, title_en, text, state FROM intel_documents WHERE id = $1`, [job.document_id])).rows[0];
    if (!d?.text || ['irrelevant', 'duplicate', 'failed'].includes(d.state)) return { skipped: 'no text' };
    return { chunks: await store(db, ai, 'document', d.id, chunk(`${d.title_en ?? d.title ?? ''}\n\n${d.text}`)) };
  }
  return { skipped: 'nothing to embed' };
}

const cos = (a: number[], b: number[]) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i]! * b[i]!; x += a[i]! ** 2; y += b[i]! ** 2; } return d / (Math.sqrt(x * y) || 1); };
const tsQuery = (q: string) => q.replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim().split(/\s+/).filter((w) => w.length > 1).slice(0, 12).map((w) => `${w}:*`).join(' | ');

export interface Filters { country?: string[]; kind?: string[]; sector?: string; since?: string; until?: string; status?: string[] }
function recordWhere(f: Filters, params: unknown[], alias = 'r') {
  const w = [`${alias}.state = 'published'`, `${alias}.deleted_at IS NULL`, `${alias}.merged_into IS NULL`];
  if (f.country?.length) { params.push(f.country); w.push(`(${alias}.country = ANY($${params.length}::text[]) OR ${alias}.country = 'EU' AND EXISTS (SELECT 1 FROM intel_group_members g WHERE g.group_code = 'eu' AND g.country = ANY($${params.length}::text[])))`); }
  if (f.kind?.length) { params.push(f.kind); w.push(`${alias}.kind = ANY($${params.length}::text[])`); }
  if (f.status?.length) { params.push(f.status); w.push(`${alias}.status = ANY($${params.length}::text[])`); }
  if (f.sector) { params.push(f.sector); w.push(`$${params.length} = ANY(${alias}.sectors)`); }
  if (f.since) { params.push(f.since); w.push(`coalesce(${alias}.adopted_on, ${alias}.published_on, ${alias}.introduced_on, ${alias}.announced_on, to_char(${alias}.created_at, 'YYYY-MM-DD')) >= $${params.length}`); }
  if (f.until) { params.push(f.until); w.push(`coalesce(${alias}.adopted_on, ${alias}.published_on, ${alias}.introduced_on, ${alias}.announced_on, to_char(${alias}.created_at, 'YYYY-MM-DD')) <= $${params.length}`); }
  return w.join(' AND ');
}

/** Hybrid retrieval of published records: full-text rank and, if available, semantic similarity, merged by reciprocal rank. */
export async function retrieveRecords(db: Db, ai: Ai | null, q: string, f: Filters = {}, k = 12) {
  const params: unknown[] = [];
  const where = recordWhere(f, params);
  const ts = tsQuery(q);
  const ranked = new Map<string, number>();
  if (ts) {
    params.push(ts);
    const { rows } = await db.query<{ id: string }>(`SELECT r.id FROM intel_records r WHERE ${where} AND r.search @@ to_tsquery('simple', $${params.length})
      ORDER BY ts_rank(r.search, to_tsquery('simple', $${params.length})) DESC LIMIT 40`, params);
    rows.forEach((r, i) => ranked.set(r.id, (ranked.get(r.id) ?? 0) + 1 / (60 + i)));
    params.pop();
  }
  if (ai?.embed && q.trim().length > 3) {
    try {
      const { vectors: [qv] } = await ai.embed({ task: 'intel.search', texts: [q.slice(0, 2000)] });
      let sims: { id: string; s: number }[];
      if (await hasVector(db) && qv!.length === 1536) {
        params.push(`[${qv!.join(',')}]`);
        sims = (await db.query<{ id: string; s: number }>(`SELECT r.id, max(1 - (c.embedding_v <=> $${params.length}::vector)) AS s FROM intel_chunks c JOIN intel_records r ON r.id::text = c.owner_id
          WHERE c.owner_type = 'record' AND ${where} GROUP BY r.id ORDER BY s DESC LIMIT 40`, params)).rows;
        params.pop();
      } else {
        const rows = (await db.query<{ id: string; embedding: number[] }>(`SELECT r.id, c.embedding FROM intel_chunks c JOIN intel_records r ON r.id::text = c.owner_id
          WHERE c.owner_type = 'record' AND c.embedding IS NOT NULL AND ${where} ORDER BY r.updated_at DESC LIMIT 5000`, params)).rows;
        const best = new Map<string, number>();
        for (const r of rows) if (r.embedding.length === qv!.length) best.set(r.id, Math.max(best.get(r.id) ?? -1, cos(qv!, r.embedding)));
        sims = [...best].map(([id, s]) => ({ id, s })).sort((a, b) => b.s - a.s).slice(0, 40);
      }
      sims.filter((x) => x.s > 0.2).forEach((r, i) => ranked.set(r.id, (ranked.get(r.id) ?? 0) + 1 / (60 + i)));
    } catch { /* embeddings unavailable: full-text only */ }
  }
  if (!ranked.size && !ts) {
    const { rows } = await db.query<{ id: string }>(`SELECT r.id FROM intel_records r WHERE ${where} ORDER BY r.updated_at DESC LIMIT ${k}`, params);
    rows.forEach((r, i) => ranked.set(r.id, 1 / (60 + i)));
  }
  return [...ranked].sort((a, b) => b[1] - a[1]).slice(0, k).map(([id]) => id);
}

/** The public search box: records, institutions, developments and countries. */
export async function searchAll(db: Db, ai: Ai | null, q: string, f: Filters = {}) {
  const ids = await retrieveRecords(db, ai, q, f, 30);
  const records = ids.length ? (await db.query<any>(`SELECT r.id, r.kind, r.subtype, r.title, r.original_title, r.country, c.name AS country_name, c.slug, r.status, r.summary, r.adopted_on, r.in_force_on, r.updated_at
    FROM intel_records r LEFT JOIN countries c ON c.code = r.country WHERE r.id = ANY($1::uuid[])`, [ids])).rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)) : [];
  const ts = tsQuery(q);
  const institutions = ts ? (await db.query<any>(`SELECT i.id, i.name, i.original_name, i.type, i.country, c.name AS country_name FROM intel_institutions i LEFT JOIN countries c ON c.code = i.country
    WHERE i.state = 'published' AND i.deleted_at IS NULL AND i.search @@ to_tsquery('simple', $1) ORDER BY ts_rank(i.search, to_tsquery('simple', $1)) DESC LIMIT 10`, [ts])).rows : [];
  const like = `%${q.trim().slice(0, 80).replace(/[%_\\]/g, (m) => '\\' + m)}%`;
  const countries = q.trim().length >= 2 ? (await db.query<any>(`SELECT code, name, slug, region FROM countries WHERE name ILIKE $1 OR code = upper($2) ORDER BY name LIMIT 8`, [like, q.trim()])).rows : [];
  const developments = q.trim().length >= 3 ? (await db.query<any>(`SELECT d.id, d.headline, d.country, d.category, d.event_on, d.record_id FROM intel_developments d
    WHERE d.state = 'published' AND (d.headline ILIKE $1 OR d.summary ILIKE $1) ORDER BY coalesce(d.event_on, d.published_on) DESC LIMIT 10`, [like])).rows : [];
  return { records, institutions, countries, developments, semantic: !!ai?.embed };
}

/** Evidence passages for the research assistant: the record facts plus the best-matching document chunks. */
export async function retrievePassages(db: Db, ai: Ai | null, q: string, recordIds: string[], k = 8) {
  if (!recordIds.length) return [];
  const docs = (await db.query<{ id: string; record_id: string; url: string; title: string | null }>(`SELECT DISTINCT d.id, d.record_id, d.url, d.title FROM intel_documents d
    WHERE d.record_id = ANY($1::uuid[]) UNION SELECT DISTINCT d.id, e.record_id, d.url, d.title FROM intel_evidence e JOIN intel_documents d ON d.id = e.document_id WHERE e.record_id = ANY($1::uuid[])`, [recordIds])).rows;
  if (!docs.length) return [];
  const rows = (await db.query<{ owner_id: string; text: string; embedding: number[] | null }>(`SELECT owner_id, text, embedding FROM intel_chunks WHERE owner_type = 'document' AND owner_id = ANY($1::text[])`, [docs.map((d) => d.id)])).rows;
  let scored: { owner_id: string; text: string; s: number }[];
  if (ai?.embed && rows.some((r) => r.embedding)) {
    const { vectors: [qv] } = await ai.embed({ task: 'intel.ask', texts: [q] });
    scored = rows.filter((r) => r.embedding?.length === qv!.length).map((r) => ({ ...r, s: cos(qv!, r.embedding!) }));
  } else {
    const words = q.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
    scored = rows.map((r) => ({ ...r, s: words.filter((w) => r.text.toLowerCase().includes(w)).length }));
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, k).map((r) => { const d = docs.find((x) => x.id === r.owner_id)!; return { record_id: d.record_id, document_id: d.id, url: d.url, title: d.title, text: r.text }; });
}
