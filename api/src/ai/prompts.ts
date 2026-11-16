// Editable prompts: an admin can write a new version in the panel; the active version is used from the next call.
// Without a saved version the file in api/prompts/<name>.md is used. Every output records the version it came from.
import type { Db } from '../db.js';
import { loadPrompt, type Prompt } from './llm.js';

export async function getPrompt(db: Db, name: string): Promise<Prompt & { source: 'file' | 'admin'; number?: number }> {
  const r = (await db.query<{ text: string; version: number }>(`SELECT text, version FROM prompt_versions WHERE name = $1 AND active`, [name])).rows[0];
  if (r) return { name, text: r.text, version: `v${r.version}`, source: 'admin', number: r.version };
  return { ...loadPrompt(name), source: 'file' };
}

export async function promptHistory(db: Db, name: string) {
  const versions = (await db.query<any>(`SELECT version, text, note, active, created_by, created_at FROM prompt_versions WHERE name = $1 ORDER BY version DESC`, [name])).rows;
  const file = loadPrompt(name);
  return { name, file: { version: file.version, text: file.text }, versions: versions.map((v) => ({ ...v, created_at: new Date(v.created_at).toISOString() })), active: versions.find((v) => v.active)?.version ?? null };
}

/** Saves a new version and makes it the active one. */
export async function savePrompt(db: Db, name: string, text: string, note: string | null, by: string) {
  const n = ((await db.query<{ n: number | null }>(`SELECT max(version) AS n FROM prompt_versions WHERE name = $1`, [name])).rows[0]?.n ?? 0) + 1;
  await db.query(`UPDATE prompt_versions SET active = false WHERE name = $1 AND active`, [name]);
  await db.query(`INSERT INTO prompt_versions (name, version, text, note, active, created_by) VALUES ($1,$2,$3,$4,true,$5)`, [name, n, text, note, by]);
  return n;
}
/** Activates an earlier version (or, with null, goes back to the file). */
export async function activatePrompt(db: Db, name: string, version: number | null) {
  await db.query(`UPDATE prompt_versions SET active = false WHERE name = $1 AND active`, [name]);
  if (version != null) {
    const r = await db.query(`UPDATE prompt_versions SET active = true WHERE name = $1 AND version = $2 RETURNING id`, [name, version]);
    if (!r.rows.length) throw new Error('no such version');
  }
}
