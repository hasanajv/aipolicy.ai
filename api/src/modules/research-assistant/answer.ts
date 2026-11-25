// "Ask aipolicy" AI answering mode — BUILT, SWITCHED OFF (docs/RESEARCH-ASSISTANT.md §5; brief §10).
//
//   question → retrieval over PUBLISHED records only (search_documents, record databases that are listed publicly; no
//   news, no newsletter, no research outputs, never a Bias Registry report or an internal note: none of them is a record of
//   these databases, and the index holds published rows only) → ai.json({ task: 'ask_aipolicy' }) → every statement must
//   cite a retrieved record (an uncited statement is removed), numbers not found in the sources are reported → the answer
//   distinguishes facts, allegations, findings and interpretation and states its limits.
//
// It runs ONLY through the existing AI gate (ai/llm.ts: AI switched on, owner's pause, model price, daily and monthly
// ceiling for all AI, then the task's own row in the AI task registry). The task `ask_aipolicy` is seeded switched off
// (migration 221) with no budget of its own. `aiAvailability` reads the same controls so the page can show the guided mode
// only while AI is paused; it never switches anything on.
import { z } from 'zod';
import type { Db } from '../../db.js';
import type { Ai } from '../../ai/llm.js';
import { loadPrompt } from '../../ai/llm.js';
import { readAiControl } from '../../ai/control.js';
import { readAiTasks, taskFor, taskRefusal } from '../../ai/tasks.js';
import { numbersOf } from '../../ai/grounding.js';
import { publicDatasets, adapterOf } from '../intelligence/datasets.js';
import { SEARCH_DOC_TYPE } from './query.js';
import { fold, STOPWORDS } from './rules.js';

export const ASK_TASK = 'ask_aipolicy';
export const MAX_SOURCES = 10;

export type AiState = 'available' | 'not_configured' | 'paused' | 'task_off' | 'limit_reached';
/** Whether the AI answering mode could run now. Reads the controls only; changes nothing. */
export async function aiAvailability(db: Db, ai: Ai | null | undefined, startPaused: boolean): Promise<{ available: boolean; state: AiState }> {
  if (!ai || !ai.status().enabled) return { available: false, state: 'not_configured' };
  if ((await readAiControl(db, startPaused)).paused) return { available: false, state: 'paused' };
  const t = taskFor(await readAiTasks(db), ASK_TASK);
  if (!t || !t.enabled) return { available: false, state: 'task_off' };
  if (await taskRefusal(db, t)) return { available: false, state: 'limit_reached' };
  return { available: true, state: 'available' };
}

const schema = z.object({
  statements: z.array(z.object({ kind: z.enum(['fact', 'allegation', 'finding', 'interpretation']), text: z.string().max(1200), cites: z.array(z.string().max(6)).max(8) })).max(12),
  limits: z.array(z.string().max(300)).max(6),
  insufficient: z.boolean(),
});

/** Published records of listed databases that match the question's words (any word; the best matches of the index). */
export async function retrieve(db: Db, question: string, o: { datasets?: string[]; jurisdictions?: string[] } = {}) {
  const listed = (await publicDatasets(db)).map((d) => d.id).filter((id) => adapterOf(id));
  const ids = o.datasets?.length ? listed.filter((d) => o.datasets!.includes(d)) : listed;
  const types = ids.map((d) => SEARCH_DOC_TYPE[d]).filter(Boolean) as string[];
  const words = [...new Set(fold(question).split(' ').filter((w) => w.length >= 3 && !STOPWORDS.has(w)))].slice(0, 12);
  if (!types.length || !words.length) return [];
  const folded = (await db.query<{ f: string }>(`SELECT aip_search_fold($1::text) AS f`, [words.join(' ')])).rows[0]!.f ?? '';
  const ts = folded.replace(/[^\p{L}\p{N}\s]+/gu, ' ').split(/\s+/).filter((w) => w.length >= 2).map((w) => `${w}:*`).join(' | ');
  if (!ts) return [];
  const p: unknown[] = [types, ts];
  let w = `d.doc_type = ANY($1::text[]) AND d.pub_state = 'published' AND d.tsv @@ to_tsquery('simple', $2::text)`;
  if (o.jurisdictions?.length) { p.push(o.jurisdictions); w += ` AND (d.country = ANY($3::text[]) OR d.countries && $3::text[])`; }
  // Retrieval order (internal only, never shown): full-text rank, then id. The answer lists its sources by number.
  const rows = (await db.query<any>(`SELECT d.doc_type, d.doc_id, d.dataset, d.title, d.country, d.date, d.url_path, left(coalesce(d.summary, ''), 1200) AS summary
      FROM search_documents d WHERE ${w} ORDER BY ts_rank(d.tsv, to_tsquery('simple', $2::text)) DESC, d.doc_id LIMIT ${MAX_SOURCES}`, p)).rows;
  return rows.map((r, i) => ({ id: `S${i + 1}`, dataset: String(r.dataset), record_id: String(r.doc_id), title: String(r.title), country: r.country ?? null, date: r.date ?? null, url_path: String(r.url_path), summary: String(r.summary) }));
}

export class AnswerUnavailable extends Error { constructor(public state: AiState) { super(state); } }

/** One answer. Throws AnswerUnavailable when the AI mode cannot run (the guided mode is unaffected). */
export async function answer(db: Db, ai: Ai | null | undefined, startPaused: boolean, question: string, o: { datasets?: string[]; jurisdictions?: string[]; siteUrl: string }) {
  const st = await aiAvailability(db, ai, startPaused);
  if (!st.available || !ai) throw new AnswerUnavailable(st.state);
  const sources = await retrieve(db, question, o);
  const out = (s: typeof sources) => s.map((x) => ({ id: x.id, dataset: x.dataset, record_id: x.record_id, title: x.title, country: x.country, date: x.date, url: `${o.siteUrl.replace(/\/$/, '')}${x.url_path}` }));
  if (!sources.length) return { statements: [], limits: [], insufficient: true, sources: [], checks: { dropped: 0, unknown_numbers: [] as string[] }, model: null };
  const res = await ai.json({ task: ASK_TASK, prompt: loadPrompt('ask-aipolicy'), schema, maxTokens: 2500, effort: 'medium',
    input: { question, filters: { datasets: o.datasets ?? [], jurisdictions: o.jurisdictions ?? [] }, sources: sources.map(({ url_path: _u, ...s }) => s) } });
  const known = new Set(sources.map((s) => s.id));
  let dropped = 0;
  const statements = res.data.statements.map((s) => ({ ...s, cites: [...new Set(s.cites.filter((c) => known.has(c)))] })).filter((s) => (s.cites.length ? true : (dropped++, false)));
  const srcNums = new Set(numbersOf(JSON.stringify(sources)));
  const unknown_numbers = [...new Set(statements.flatMap((s) => numbersOf(s.text)).filter((n) => !srcNums.has(n)))];
  const cited = new Set(statements.flatMap((s) => s.cites));
  return { statements, limits: res.data.limits, insufficient: res.data.insufficient || !statements.length, sources: out(sources.filter((s) => cited.has(s.id))),
    checks: { dropped, unknown_numbers }, model: res.model };
}
