// Interface translations of the respondent runner for languages without built-in strings (migration 052).
// Stored flat (key → text); served nested, merged over English by the runner (a missing key shows the English word).
import type { Db } from '../db.js';
import { RUNNER_INTERFACE } from './runner-interface.js';
import type { InterfaceState } from './i18n.js';

export interface InterfaceRow { lang: string; texts: Record<string, string>; review: string; reviewed_by: string | null; reviewed_at: string | Date | null; updated_by: string; updated_at: string | Date }
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());

export const interfaceMissing = (texts: Record<string, string>) => RUNNER_INTERFACE.required.filter((k) => !(texts[k] ?? '').trim());
export const stateOf = (r: InterfaceRow): InterfaceState => ({ missing: interfaceMissing(r.texts ?? {}), review: r.review, reviewed: r.review === 'reviewed', reviewed_by: r.reviewed_by, reviewed_at: iso(r.reviewed_at) });

export async function interfaceRows(db: Db): Promise<InterfaceRow[]> {
  return (await db.query<InterfaceRow>('SELECT lang, texts, review, reviewed_by, reviewed_at, updated_by, updated_at FROM lab_interface_translations ORDER BY lang')).rows;
}
/** All interface states, for languageStatus(). */
export async function interfaceStates(db: Db): Promise<Record<string, InterfaceState>> {
  return Object.fromEntries((await interfaceRows(db)).map((r) => [r.lang, stateOf(r)]));
}
/** The study row with the interface states attached (what languageStatus() and offeredLanguages() read). */
export async function withInterfaces<T extends object | null>(db: Db, e: T): Promise<T> {
  return e ? ({ ...e, interfaces: await interfaceStates(db) }) : e;
}
/** "formats.survey" → { formats: { survey } }: the shape of experiment-runner.json, which the runner merges over English. */
export function nested(texts: Record<string, string>): Record<string, unknown> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(texts)) {
    if (!(k in RUNNER_INTERFACE.en) || !v.trim()) continue;
    const parts = k.split('.'); let o = out;
    for (const p of parts.slice(0, -1)) o = (o[p] ??= {});
    o[parts.at(-1)!] = v;
  }
  return out;
}
/** Interface strings to send with a study, for the offered languages that have no built-in strings. */
export async function uiFor(db: Db, langs: string[]): Promise<Record<string, Record<string, unknown>>> {
  if (!langs.length) return {};
  const rows = (await db.query<{ lang: string; texts: Record<string, string> }>('SELECT lang, texts FROM lab_interface_translations WHERE lang = ANY($1::text[])', [langs])).rows;
  return Object.fromEntries(rows.map((r) => [r.lang, nested(r.texts ?? {})]));
}
