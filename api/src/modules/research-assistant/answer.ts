// "Ask aipolicy" answers (Phase 5; docs/RESEARCH-ASSISTANT.md §5 and §8). ONE assistant for the Research arm, the question
// boxes of the other arms and the former Intelligence Hub "Ask" (POST /v1/intel/ask is an alias of the same code).
//
//   question → deterministic retrieval over PUBLISHED records (evidence.ts: search + structured filters; never a Bias
//   Registry report, never an internal note) → then EITHER
//     * evidence-only mode (no AI; what runs while AI is off): the retrieved records themselves, each with its record key,
//       link, date (or "undated") and evidence class, and what the question was read as; nothing is composed;
//     * AI mode: ai.json({ task: 'ask_aipolicy' }) composes short statements from the retrieved records only; every
//       statement must cite one (an uncited or invented citation is removed), numbers not found in the sources are
//       reported, and the evidence class of each cited record is shown.
//
// The AI mode runs ONLY through the central gateway (ai/llm.ts: AI switched on, the owner's pause, the model's CONFIRMED
// price, the task's row, then the Ask ledger of ai/budget.ts: the account's US$3 a month and the revenue-backed
// allocation, reserved before the call and settled after it). `aiAvailability` reads the same controls; it never
// switches anything on. No model escalation: the task's model, else the gateway's routine model (claude-haiku-5-5).
import { z } from 'zod';
import type { Db } from '../../db.js';
import type { Ai } from '../../ai/llm.js';
import { loadPrompt } from '../../ai/llm.js';
import { readAiControl } from '../../ai/control.js';
import { readAiTasks, taskFor, taskRefusal } from '../../ai/tasks.js';
import { numbersOf } from '../../ai/grounding.js';
import { NOTES } from '../intelligence/notes.js';
import { understand, retrieveEvidence, MAX_EVIDENCE, type Evidence, type EvidenceRecord } from './evidence.js';

export const ASK_TASK = 'ask_aipolicy';
export const MAX_SOURCES = MAX_EVIDENCE;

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

export class AnswerUnavailable extends Error { constructor(public state: AiState) { super(state); } }

export interface AskInput { question: string; history?: string[]; datasets?: string[]; jurisdictions?: string[]; siteUrl: string }

/** The retrieval of a question (shared by both modes). */
export async function evidenceFor(db: Db, i: AskInput): Promise<Evidence> {
  const u = await understand(db, i.question, { datasets: i.datasets, jurisdictions: i.jurisdictions });
  return retrieveEvidence(db, u, { siteUrl: i.siteUrl });
}

/** What every answer carries besides its statements: the reading of the question, the records and the notes. */
function frame(ev: Evidence) {
  const u = ev.understood;
  return {
    understood: { jurisdictions: u.jurisdictions.map(({ code, name }) => ({ code, name })), regions: u.regions.map((r) => ({ id: r.id, term: r.term, countries: r.countries.length, as_of: r.as_of })),
      years: u.years, binding: u.binding, datasets: u.datasets, words: u.words, words_relaxed: ev.words_relaxed },
    evidence: ev.records.map(pub), counts: ev.counts, empty: ev.empty,
    notes: { published_only: NOTES.published_only, absence: NOTES.absence, not_ranking: NOTES.not_ranking },
  };
}
const pub = (r: EvidenceRecord) => ({ id: r.id, key: r.key, dataset: r.dataset, title: r.title, country: r.country, date: r.date, dated: r.dated, url: r.url,
  summary: r.summary.length > 320 ? `${r.summary.slice(0, 319).replace(/\s+\S*$/, '')}…` : r.summary, evidence_class: r.evidence_class, evidence_class_label: r.evidence_class_label, binding: r.binding });

/** Evidence-only mode: the published records that answer the question, without any AI. */
export function evidenceAnswer(ev: Evidence, state: AiState | "allowance_exhausted" | "failed" | "refused") {
  return { mode: 'evidence_only' as const, ai_state: state, ...frame(ev), statements: [] as never[], limits: [] as string[], insufficient: !ev.records.length, sources: ev.records.map(pub),
    checks: { dropped: 0, unknown_numbers: [] as string[] }, model: null };
}

/** AI mode: composes from the retrieved records only. Throws AnswerUnavailable when the AI mode cannot run now. */
export async function answer(db: Db, ai: Ai | null | undefined, startPaused: boolean, i: AskInput, pre?: Evidence) {
  const st = await aiAvailability(db, ai, startPaused);
  if (!st.available || !ai) throw new AnswerUnavailable(st.state);
  const ev = pre ?? await evidenceFor(db, i);
  if (!ev.records.length) return { mode: 'ai' as const, ai_state: st.state, ...frame(ev), statements: [], limits: [], insufficient: true, sources: [], checks: { dropped: 0, unknown_numbers: [] as string[] }, model: null };
  const sources = ev.records.map((r) => ({ id: r.id, key: r.key, dataset: r.dataset, title: r.title, country: r.country, date: r.date, evidence_class: r.evidence_class, binding: r.binding, summary: r.summary }));
  const res = await ai.json({ task: ASK_TASK, prompt: loadPrompt('ask-aipolicy'), schema, maxTokens: 2500, effort: 'medium',
    input: { question: i.question, earlier_questions: (i.history ?? []).slice(-6), understood: frame(ev).understood, sources } });
  const known = new Set(sources.map((s) => s.id));
  let dropped = 0;
  const statements = res.data.statements.map((s) => ({ ...s, cites: [...new Set(s.cites.filter((c) => known.has(c)))] })).filter((s) => (s.cites.length ? true : (dropped++, false)));
  const srcNums = new Set(numbersOf(JSON.stringify(sources)));
  const unknown_numbers = [...new Set(statements.flatMap((s) => numbersOf(s.text)).filter((n) => !srcNums.has(n)))];
  const cited = new Set(statements.flatMap((s) => s.cites));
  return { mode: 'ai' as const, ai_state: st.state, ...frame(ev), statements, limits: res.data.limits, insufficient: res.data.insufficient || !statements.length,
    sources: ev.records.filter((s) => cited.has(s.id)).map(pub), checks: { dropped, unknown_numbers }, model: res.model };
}
