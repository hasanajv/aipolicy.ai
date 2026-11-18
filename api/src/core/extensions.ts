// Which optional PostgreSQL extensions this database offers (migrations/041_extensions.sql creates them where it can).
// Callers use the answer to choose between the extension and its documented fallback, never to fail.
import type { Db } from '../db.js';

export interface Extensions { pg_trgm: boolean; unaccent: boolean; vector: boolean }

const cache = new WeakMap<Db, Promise<Extensions>>();

export function extensions(db: Db): Promise<Extensions> {
  let p = cache.get(db);
  if (!p) {
    p = db.query<{ extname: string }>(`SELECT extname FROM pg_extension WHERE extname IN ('pg_trgm','unaccent','vector')`)
      .then(({ rows }) => {
        const has = new Set(rows.map((r) => r.extname));
        return { pg_trgm: has.has('pg_trgm'), unaccent: has.has('unaccent'), vector: has.has('vector') };
      });
    cache.set(db, p);
    p.catch(() => cache.delete(db));
  }
  return p;
}

/**
 * A SQL condition "column matches the search term", using trigram similarity when pg_trgm exists and folded ILIKE
 * otherwise. `param` is the placeholder of the (unfolded) search term, e.g. '$1'.
 */
export function fuzzyMatchSql(ext: Extensions, column: string, param: string): string {
  const folded = `aip_fold(${column})`;
  const term = `aip_fold(${param})`;
  const like = `${folded} LIKE '%' || replace(replace(replace(${term}, '\\', '\\\\'), '%', '\\%'), '_', '\\_') || '%'`;
  return ext.pg_trgm ? `(${like} OR similarity(${folded}, ${term}) > 0.35)` : `(${like})`;
}
