// Follow the big debates (Monday prompt of 7 Dec 2026, Phase 10 B-E; docs/DEBATES.md; migration 383).
//
//   bill         Bills step by step (AI Law & Standards Database; also in the AI Policy Pipeline Observatory)
//   compare_row  Compare proposals (a view of the AI Law & Standards Database, linked from the Frontier AI & Commitments Observatory)
//   debate       Where the debates stand (AI Policy Pipeline Observatory; switch: at least 4 complete pages that passed the balance check)
//   key_text     Key texts explained (cards on the bill, comparison and debate pages)
//
// Everything is written by Claude Code during research and checked by an independent checker; the platform's AI stays off.
// DECISION P: an item whose own check is "passed" (or "not_sampled") in a file that passed the 10% gate (CHECK.md) is
// published with the label "not yet reviewed by a person"; anything else is held for the owner. Within a published item,
// parts the checker held (a comparison row, a position with a held reason) are left out of the public view.
// aipolicy takes no side in any debate: rows and events are ordered by date, never by preference; no score or rank.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../../db.js';

export const RESEARCH_DIR = fileURLToPath(new URL('../../../data/research-2026-12/phase10/', import.meta.url));
export const FILES = { bill: 'bills.jsonl', compare_row: 'compare.jsonl', debate: 'debates.jsonl', key_text: 'key-texts.jsonl' } as const;
export type Kind = keyof typeof FILES;
export const LABEL_NOT_REVIEWED = 'Not yet reviewed by a person';
export const DEBATES_NEEDED = 4;

/** The seven stages of a bill, in order (Phase 10 B). Other steps the official record lists are shown in the timeline but are not stages. */
export const STAGES = [
  { key: 'introduced', label: 'Introduced' },
  { key: 'in_committee', label: 'In committee' },
  { key: 'passed_first_chamber', label: 'Passed the first chamber' },
  { key: 'passed_second_chamber', label: 'Passed the second chamber' },
  { key: 'final_text_agreed', label: 'Final text agreed' },
  { key: 'signed_or_enacted', label: 'Signed or enacted' },
  { key: 'in_force', label: 'In force' },
] as const;
export type StageKey = typeof STAGES[number]['key'];
export const SIDE_STATES = { attached: 'Attached to another bill', dropped: 'Dropped or expired' } as const;
export const FINISHED: StageKey[] = ['signed_or_enacted', 'in_force'];
const STAGE_BY_LABEL: Record<string, StageKey> = Object.fromEntries(STAGES.flatMap((s) => [[s.label.toLowerCase(), s.key], [s.key.replace(/_/g, ' '), s.key]]));
export const stageRank = (k: string | null | undefined) => STAGES.findIndex((s) => s.key === k);
export const stageKey = (label: unknown): StageKey | null => (typeof label === 'string' ? STAGE_BY_LABEL[label.trim().toLowerCase()] ?? null : null);

/** The fixed questions of "Compare proposals" (Phase 10 C), in order. */
export const COLUMNS = [
  { key: 'who_it_covers', label: 'Who it covers (the threshold)' },
  { key: 'risk_assessment_required', label: 'Risk assessment required' },
  { key: 'outside_testing_or_audit', label: 'Outside testing or audit' },
  { key: 'evaluators_with_inside_access', label: 'Evaluators with inside access' },
  { key: 'incident_reporting', label: 'Incident reporting' },
  { key: 'government_can_stop_release_or_training', label: 'The government can stop a release or a training run' },
  { key: 'limit_on_pace_or_ai_improving_ai', label: 'A limit on the pace, or on AI improving AI' },
  { key: 'relation_to_state_or_local_rules', label: 'Relation to state or local rules' },
  { key: 'liability_kept_or_changed', label: 'Liability kept or changed' },
  { key: 'who_enforces', label: 'Who enforces' },
  { key: 'status_and_date', label: 'Status and date' },
] as const;
export const CELL_VALUES = ['Yes', 'Partly', 'No', 'Not addressed'] as const;
/** A cell nobody has researched yet (or whose source could not be read) is NOT a finding: never shown as "Not addressed". */
export const NOT_RESEARCHED = 'not_researched';
export const ROW_KINDS: Record<string, string> = {
  'law in force': 'Law in force', bill: 'Bill', 'government recommendation': 'Government recommendation', 'proposal by a company or person': 'Proposal by a company or person',
};

// ------------------------------------------------------------------ the gate (CHECK.md)
export type Gate = 'passed' | 'failed' | 'none';
/** Reads the gate of each file from the table in CHECK.md ("| file.jsonl | … | passed |" or "GATE FAILED"). */
export function readGates(dir = RESEARCH_DIR): Record<string, Gate> {
  const out: Record<string, Gate> = {};
  const f = path.join(dir, 'CHECK.md');
  if (!fs.existsSync(f)) return out;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const m = /^\|\s*([a-z0-9-]+\.jsonl)\s*\|(.*)\|\s*$/.exec(line.trim());
    if (!m) continue;
    const last = m[2]!.split('|').map((x) => x.trim()).pop() ?? '';
    out[m[1]!] = /gate failed|\bfailed\b/i.test(last) ? 'failed' : /\bpassed\b/i.test(last) ? 'passed' : 'none';
  }
  return out;
}

const checkOf = (r: any): 'passed' | 'not_sampled' | 'uncertain' | 'failed' | 'none' => {
  const s = String(r?.check?.status ?? '').toLowerCase();
  return s === 'passed' || s === 'not_sampled' || s === 'uncertain' || s === 'failed' ? s : 'none';
};
const passed = (r: any) => ['passed', 'not_sampled'].includes(checkOf(r));
const firstUrl = (r: any): string | null => (Array.isArray(r?.sources) ? r.sources.find((s: any) => typeof s?.url === 'string')?.url ?? null : null);
const slugOf = (key: string, kind: Kind) => key.replace({ bill: /^p10-bill-/, compare_row: /^p10-cmp-/, debate: /^p10-debate-/, key_text: /^p10-kt-/ }[kind], '');
const src = (s: any) => ({ url: String(s.url), retrieved: s.retrieved ?? null, quote: untag(s.quote ?? null) });

// ------------------------------------------------------------------ mapping a research line to its record
export interface Item { key: string; kind: Kind; slug: string; state: 'published' | 'held'; held_reason: string | null; check_status: ReturnType<typeof checkOf>; gate: Gate; data: Record<string, any> }

export function mapBill(r: any) {
  const steps = (r.steps ?? []).map((s: any) => {
    const k = stageKey(s.stage);
    return { stage: k ?? String(s.stage), label: k ? STAGES[stageRank(k)]!.label : String(s.stage), main: k != null, date: s.date ?? null, body: s.body ?? null,
      quote: untag(s.quote ?? null), url: firstUrl(s), sources: (s.sources ?? []).map(src), checked: passed(s) || !s.check };
  }).filter((s: any) => s.checked);
  // newest first, as the official record lists them (stable for the same date: the higher stage first)
  steps.sort((a: any, b: any) => String(b.date ?? '').localeCompare(String(a.date ?? '')) || stageRank(b.stage) - stageRank(a.stage));
  const main = steps.filter((s: any) => s.main);
  const reached = main.reduce((best: any, s: any) => (stageRank(s.stage) > stageRank(best?.stage) ? s : best), null);
  const sides = (r.side_states ?? []).filter((x: any) => x.confirmed !== false).map((x: any) => ({
    state: /attach/i.test(String(x.state)) ? 'attached' : 'dropped', what: x.what ?? null, date: x.date ?? null, to: x.to ?? x.attached_to ?? null, url: firstUrl(x), sources: (x.sources ?? []).map(src),
  }));
  const official = r.official_page ?? firstUrl(r) ?? main[0]?.url ?? null;
  return { jurisdiction: r.jurisdiction ?? null, bill_number: r.bill_number ?? null, congress: r.congress ?? null, short_title: r.short_title ?? null,
    stage_reached: reached?.stage ?? null, stage_reached_date: reached?.date ?? null, stage_note: r.current_stage ?? null,
    procedure_status_quote: r.procedure_status_quote ?? null, official_page: official, steps, side_states: sides, sources: (r.sources ?? []).map(src) };
}

export function mapCompare(r: any) {
  const cells: Record<string, any> = {};
  for (const c of COLUMNS) {
    const v = r.cells?.[c.key];
    if (!v) { cells[c.key] = { value: NOT_RESEARCHED }; continue; }
    const raw = String(v.value ?? '').trim();
    const nr = /^not researched$|^source not read$/i.test(raw) || !passed(v);
    const value = nr ? NOT_RESEARCHED : c.key === 'status_and_date' ? raw : (CELL_VALUES as readonly string[]).find((x) => x.toLowerCase() === raw.toLowerCase()) ?? NOT_RESEARCHED;
    // "Not addressed" quotes nothing (there is nothing to quote): it links to the text that was read in full
    cells[c.key] = value === NOT_RESEARCHED ? { value } : { value, quote: (v.quotes ?? [])[0] ?? null, quotes: v.quotes ?? [], url: firstUrl(v) ?? (value === 'Not addressed' ? firstUrl(r) : null),
      missing: v.missing ?? null, note: v.note ?? null, sources: (v.sources ?? []).map(src) };
  }
  return { name: r.name ?? null, kind: r.kind ?? null, kind_label: ROW_KINDS[String(r.kind ?? '').toLowerCase()] ?? null, date: r.date ?? null, cells,
    disclosure: r.disclosure ?? null, sources: (r.sources ?? []).map(src) };
}

/** Roles whose positions are shown: offices, office-holders and organisations speaking officially ("organisation's official
 *  voice", as the research files write it, counts; fixed 8 Dec 2026: it had been left out by an exact-match list). */
export const PUBLIC_ROLE = /^(office|office[-_ ]holder|organi[sz]ation)(\b|'s official voice$)/i;

/** A quote taken from an official XML status file keeps its words but not its markup (<vote_result_text>…). */
const untag = (q: string | null) => (typeof q === 'string' ? q.replace(/<\/?[a-zA-Z_][\w.-]*>/g, '').trim() : q);

export function mapDebate(r: any) {
  const ev = (x: any) => ({ date: x.date ?? null, what: x.what ?? null, quote: untag((x.quotes ?? [])[0] ?? null), url: firstUrl(x), status: x.status ?? null, sources: (x.sources ?? []).map(src) });
  const happened = (r.happened ?? []).filter(passed).map(ev).sort((a: any, b: any) => String(a.date).localeCompare(String(b.date)));
  // positions: named organisations and office-holders only; a position the checker held (disputed context, not an official voice) is left out
  const positions = (r.positions ?? []).filter((p: any) => passed(p) && !p.held_reason && PUBLIC_ROLE.test(String(p.role ?? '').trim()))
    .map((p: any) => ({ who: p.who, role: p.role, side: p.side ?? null, date: p.date ?? null, quote: (p.quotes ?? []).join(' … ') || null, url: firstUrl(p), note: p.note ?? null, sources: (p.sources ?? []).map(src) }))
    .sort((a: any, b: any) => String(a.date).localeCompare(String(b.date)));
  const heldPositions = (r.positions ?? []).filter((p: any) => !(passed(p) && !p.held_reason)).length;
  const next = (r.whats_next ?? []).filter(passed).map(ev).sort((a: any, b: any) => String(a.date).localeCompare(String(b.date)));
  return { question: r.question ?? null, happened, positions, held_positions: heldPositions, sides_without_statement: r.sides_without_statement ?? [], whats_next: next,
    complete: r.complete === true, balance_check: r.balance_check ?? null, note: r.note ?? 'aipolicy takes no side in this debate.', sources: (r.sources ?? []).map(src) };
}

export function mapKeyText(r: any) {
  const sentences = (xs: any[]) => (xs ?? []).filter(passed).map((s: any) => ({ sentence: s.sentence, quote: (s.quotes ?? [])[0] ?? null, url: firstUrl(s) }));
  return { title: r.title ?? null, author: r.author ?? null, date: r.date ?? null, original_url: r.original_url ?? null,
    what_it_proposes: sentences(r.what_it_proposes), what_is_new: sentences(r.what_is_new), what_has_been_done: sentences(r.what_has_been_done),
    figures_to_get_right: r.figures_to_get_right ?? [], footer: r.footer ?? 'Summary by aipolicy. The original text is the authority.' };
}

/** Decision P for one research line. */
export function decide(kind: Kind, r: any, gate: Gate): Pick<Item, 'state' | 'held_reason' | 'check_status' | 'gate'> {
  const cs = checkOf(r);
  const why: string[] = [];
  if (gate !== 'passed') why.push(gate === 'failed' ? 'its file failed the 10% check gate' : 'no check gate recorded for its file');
  if (!['passed', 'not_sampled'].includes(cs)) why.push(`independent check: ${cs === 'none' ? 'not recorded' : cs}`);
  if (r.held_reason) why.push(String(r.held_reason));
  if (kind === 'bill' && !(r.steps ?? []).length) why.push('no step with an official link');
  return { state: why.length ? 'held' : 'published', held_reason: why.length ? why.join('; ').slice(0, 1000) : null, check_status: cs, gate };
}

export function mapLine(kind: Kind, r: any, gate: Gate): Item {
  const key = String(r.id);
  if (!/^p10-[a-z0-9-]+$/.test(key)) throw new Error(`bad research id: ${key}`);
  const data = kind === 'bill' ? mapBill(r) : kind === 'compare_row' ? mapCompare(r) : kind === 'debate' ? mapDebate(r) : mapKeyText(r);
  return { key, kind, slug: slugOf(key, kind), ...decide(kind, r, gate), data };
}

export function loadFiles(dir = RESEARCH_DIR): Item[] {
  const gates = readGates(dir);
  const out: Item[] = [];
  for (const [kind, file] of Object.entries(FILES) as [Kind, string][]) {
    const f = path.join(dir, file);
    if (!fs.existsSync(f)) continue;
    for (const line of fs.readFileSync(f, 'utf8').split('\n')) if (line.trim()) out.push(mapLine(kind, JSON.parse(line), gates[file] ?? 'none'));
  }
  return out;
}

// ------------------------------------------------------------------ the database (versions, never deleted)
/** A hash of the data that does not depend on key order (jsonb stores keys in its own order). */
const canon = (v: unknown): unknown => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, canon((v as any)[k])])) : v;
export const hashOf = (d: unknown) => crypto.createHash('sha256').update(JSON.stringify(canon(d))).digest('hex');
export interface Current { item_key: string; kind: Kind; version: number; state: string; held_reason: string | null; human_review: string; check_status: string; gate: string; data: any; data_hash: string; created_at: string }

export async function current(db: Pick<Db, 'query'>, kind?: Kind): Promise<Current[]> {
  return (await db.query<Current>(`SELECT item_key, kind, version, state, held_reason, human_review, check_status, gate, data, data_hash, created_at FROM p10_items WHERE is_current ${kind ? 'AND kind = $1' : ''} ORDER BY kind, item_key`, kind ? [kind] : [])).rows;
}

async function history(db: Pick<Db, 'query'>, h: { key: string; kind: string; change: string; from?: string | null; to?: string | null; date?: string | null; url?: string | null; note?: string | null; runId?: number | null; by: string }) {
  await db.query(`INSERT INTO p10_history (item_key, kind, change, from_value, to_value, change_date, source_url, note, run_id, recorded_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [h.key, h.kind, h.change, h.from ?? null, h.to ?? null, h.date && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(h.date) ? h.date : null, h.url && /^https?:\/\//.test(h.url) ? h.url : null, h.note ?? null, h.runId ?? null, h.by]);
}

/** Writes the next version of an item (the old one is kept, is_current = false). */
export async function writeVersion(db: Db, it: { key: string; kind: Kind; state: 'published' | 'held' | 'unpublished'; held_reason?: string | null; unpublished_reason?: string | null;
  human_review?: string; check_status: string; gate: string; data: any; source_file?: string | null; note?: string | null; by: string }, prev: Current | null) {
  const version = (prev?.version ?? 0) + 1;
  await db.transaction(async (tx) => {
    if (prev) await tx.query(`UPDATE p10_items SET is_current = false WHERE item_key = $1 AND version = $2`, [it.key, prev.version]);
    await tx.query(`INSERT INTO p10_items (item_key, kind, version, is_current, state, held_reason, unpublished_reason, human_review, check_status, gate, data, data_hash, source_file, change_note, created_by)
      VALUES ($1,$2,$3,true,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14)`,
      [it.key, it.kind, version, it.state, it.held_reason ?? null, it.unpublished_reason ?? null, it.human_review ?? prev?.human_review ?? 'not_individually_reviewed', it.check_status, it.gate,
        JSON.stringify(it.data), hashOf(it.data), it.source_file ?? null, it.note ?? null, it.by]);
  });
  return version;
}

/**
 * Imports the checked research (idempotent). A new item is version 1 (published or held by decision P); a changed item is
 * a new version (a bill whose stage moved on gets a "stage_changed" history entry). An unpublished item stays unpublished
 * (the owner's decision is never undone by an import). Nothing is deleted.
 */
export async function importItems(db: Db, items: Item[], o: { by?: string; dryRun?: boolean } = {}) {
  const by = o.by ?? 'phase 10 research import';
  const now = new Map((await current(db)).map((c) => [c.item_key, c]));
  const counts = { created: 0, versioned: 0, unchanged: 0, published: 0, held: 0, stage_changed: 0 };
  for (const it of items) {
    const prev = now.get(it.key) ?? null;
    const data: Record<string, any> = { ...it.data, slug: it.slug };
    if (prev && prev.data_hash === hashOf(data) && (prev.state === it.state || prev.state === 'unpublished')) { counts.unchanged++; continue; }
    if (o.dryRun) { prev ? counts.versioned++ : counts.created++; continue; }
    const state = prev?.state === 'unpublished' ? 'unpublished' : it.state;
    await writeVersion(db, { key: it.key, kind: it.kind, state, held_reason: state === 'held' ? it.held_reason : null, unpublished_reason: state === 'unpublished' ? 'unpublished by the owner earlier; kept unpublished' : null,
      check_status: it.check_status, gate: it.gate, data, source_file: FILES[it.kind], note: prev ? 'research update' : null, by }, prev);
    if (!prev) { counts.created++; await history(db, { key: it.key, kind: it.kind, change: 'created', to: state, by }); }
    else { counts.versioned++; await history(db, { key: it.key, kind: it.kind, change: 'version', from: String(prev.version), to: String(prev.version + 1), by }); }
    if (state !== prev?.state && state !== 'unpublished') await history(db, { key: it.key, kind: it.kind, change: state === 'published' ? 'published' : 'held', note: state === 'held' ? it.held_reason : `decision P: ${LABEL_NOT_REVIEWED}`, by });
    if (it.kind === 'bill' && prev && prev.data?.stage_reached !== data.stage_reached) {
      counts.stage_changed++;
      await history(db, { key: it.key, kind: it.kind, change: 'stage_changed', from: prev.data?.stage_reached ?? null, to: data.stage_reached, date: data.stage_reached_date, url: data.steps?.[0]?.url ?? null, by });
    }
    if (state === 'published') counts.published++; else if (state === 'held') counts.held++;
  }
  return counts;
}

export async function itemHistory(db: Pick<Db, 'query'>, key: string) {
  return (await db.query<any>(`SELECT id::int, change, from_value, to_value, change_date, source_url, note, run_id, recorded_by, recorded_at FROM p10_history WHERE item_key = $1 ORDER BY id`, [key])).rows
    .map((r: any) => ({ ...r, recorded_at: new Date(r.recorded_at).toISOString() }));
}

// ------------------------------------------------------------------ what the site shows (site/src/content/debates-live.json)
/** Bill numbers named in a text ("S. 2937", "H.R. 5388", "2025/0359(COD)", "Regulation (EU) 2026/1744"), for linked mentions. */
export function mentions(text: string, bills: { slug: string; bill_number: string | null; short_title: string | null }[]): string[] {
  const out = new Set<string>();
  const norm = (s: string) => s.replace(/\s+/g, ' ');
  const t = norm(text);
  for (const b of bills) {
    const names = [b.bill_number, ...(String(b.short_title ?? '').match(/Regulation \(EU\) \d{4}\/\d+|[A-Z][A-Za-z ]+ Act\b/g) ?? [])].filter(Boolean) as string[];
    for (const n of names) {
      const esc = norm(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (n.length >= 4 && new RegExp(`(^|[^A-Za-z0-9])${esc}(?![0-9])`).test(t)) { out.add(b.slug); break; }
    }
  }
  return [...out];
}

export interface LiveInput { key: string; kind: Kind; state: string; human_review: string; data: any }
export function buildLive(rows: LiveInput[], o: { generatedAt?: string; source: string }) {
  const pub = rows.filter((r) => r.state === 'published');
  const review = (r: LiveInput) => (r.human_review === 'individually_reviewed' ? null : LABEL_NOT_REVIEWED);
  const bills = pub.filter((r) => r.kind === 'bill').map((r) => ({ key: r.key, slug: r.data.slug, review: review(r), ...strip(r.data) }))
    .sort((a, b) => String(a.jurisdiction).localeCompare(String(b.jurisdiction)) || String(b.stage_reached_date ?? '').localeCompare(String(a.stage_reached_date ?? '')));
  const billRefs = bills.map((b) => ({ slug: b.slug, bill_number: b.bill_number, short_title: b.short_title }));
  const textOf = (d: any) => JSON.stringify(d);
  const keyTexts = pub.filter((r) => r.kind === 'key_text').map((r) => ({ key: r.key, slug: r.data.slug, review: review(r), ...strip(r.data), bills: mentions(`${r.data.title} ${textOf(r.data.what_it_proposes)}`, billRefs) }))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  // rows ordered by date, never by preference (Phase 10 C)
  const rowsOut = pub.filter((r) => r.kind === 'compare_row').map((r) => ({ key: r.key, slug: r.data.slug, review: review(r), ...strip(r.data), bills: mentions(String(r.data.name ?? ''), billRefs) }))
    .sort((a, b) => String(a.date ?? '').localeCompare(String(b.date ?? '')) || String(a.name).localeCompare(String(b.name)));
  const debatesAll = rows.filter((r) => r.kind === 'debate');
  const ready = debatesAll.filter((r) => r.state === 'published' && r.data.complete === true && r.data.balance_check?.status === 'passed');
  const debates = ready.length >= DEBATES_NEEDED ? ready.map((r) => ({ key: r.key, slug: r.data.slug, review: review(r), ...strip(r.data), bills: mentions(textOf(r.data.happened), billRefs) })) : [];
  return {
    _note: 'Written by `npm run debates:live` (api/src/jobs/debates-import.ts) from the published records only (decision P; Monday prompt Phase 10 B-E). Do not edit by hand. An empty list hides its pages (features.json onWhenData).',
    generated_at: o.generatedAt ?? new Date().toISOString(), source: o.source,
    stages: STAGES, side_states: SIDE_STATES, columns: COLUMNS, cell_values: CELL_VALUES,
    bills, compare: rowsOut, keyTexts, debates,
    debatesStatus: { total: debatesAll.length, published: debatesAll.filter((r) => r.state === 'published').length, complete: debatesAll.filter((r) => r.data.complete === true).length,
      balanceChecked: debatesAll.filter((r) => r.data.balance_check?.status === 'passed').length, needed: DEBATES_NEEDED, shown: debates.length },
  };
}
/** Keeps the public fields: the internal research sources stay on the steps/cells that carry them. */
function strip(d: any) { const { slug: _s, ...rest } = d; return rest; }

export async function liveFromDb(db: Pick<Db, 'query'>) {
  const rows = (await current(db)).map((c) => ({ key: c.item_key, kind: c.kind, state: c.state, human_review: c.human_review, data: c.data }));
  return buildLive(rows, { source: 'database (p10_items, current published versions)' });
}
export function liveFromFiles(dir = RESEARCH_DIR) {
  const rows = loadFiles(dir).map((i) => ({ key: i.key, kind: i.kind, state: i.state, human_review: 'not_individually_reviewed', data: { ...i.data, slug: i.slug } }));
  return buildLive(rows, { source: 'checked research files (api/data/research-2026-12/phase10), decision P applied as the import does' });
}

export function compareCsv(live: ReturnType<typeof buildLive>): string {
  const esc = (v: unknown) => { const s = String(v ?? ''); const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
  const head = ['row', 'kind', 'date', ...COLUMNS.flatMap((c) => [c.label, `${c.label}: quote`, `${c.label}: link`, `${c.label}: what is missing`]), 'review'];
  const lines = [head.map(esc).join(',')];
  for (const r of live.compare) {
    lines.push([r.name, r.kind_label ?? r.kind, r.date, ...COLUMNS.flatMap((c) => { const x = r.cells[c.key] ?? { value: NOT_RESEARCHED }; return x.value === NOT_RESEARCHED ? ['not yet researched', '', '', ''] : [x.value, x.quote, x.url, x.missing]; }), r.review ?? 'reviewed by a person'].map(esc).join(','));
  }
  return lines.join('\n') + '\n';
}

// ------------------------------------------------------------------ admin actions
export async function setState(db: Db, key: string, to: 'unpublished' | 'published', o: { by: string; reason: string }) {
  const prev = (await db.query<Current>(`SELECT item_key, kind, version, state, held_reason, human_review, check_status, gate, data, data_hash, created_at FROM p10_items WHERE item_key = $1 AND is_current`, [key])).rows[0];
  if (!prev) return null;
  if (to === 'published' && !(['passed', 'not_sampled'].includes(prev.check_status) && prev.gate === 'passed')) {
    // a held item is published only after a person reviewed it (the database allows this only with individually_reviewed)
    await writeVersion(db, { key, kind: prev.kind, state: 'published', human_review: 'individually_reviewed', check_status: prev.check_status, gate: prev.gate, data: prev.data, note: o.reason, by: o.by }, prev);
  } else {
    await writeVersion(db, { key, kind: prev.kind, state: to, unpublished_reason: to === 'unpublished' ? o.reason : null, check_status: prev.check_status, gate: prev.gate, data: prev.data, note: o.reason, by: o.by }, prev);
  }
  await history(db, { key, kind: prev.kind, change: to, note: o.reason, by: o.by });
  return true;
}
export async function markReviewed(db: Db, key: string, o: { by: string; note?: string | null }) {
  const prev = (await db.query<Current>(`SELECT item_key, kind, version, state, held_reason, human_review, check_status, gate, data, data_hash, created_at FROM p10_items WHERE item_key = $1 AND is_current`, [key])).rows[0];
  if (!prev || prev.state !== 'published') return null;
  await writeVersion(db, { key, kind: prev.kind, state: 'published', human_review: 'individually_reviewed', check_status: prev.check_status, gate: prev.gate, data: prev.data, note: o.note ?? 'accepted by the owner', by: o.by }, prev);
  await history(db, { key, kind: prev.kind, change: 'reviewed', note: o.note ?? null, by: o.by });
  return true;
}
/** Records the balance check of a debate page (Phase 10 D: loaded words, one-sidedness, order by preference). */
export async function recordBalance(db: Db, key: string, o: { by: string; status: 'passed' | 'failed'; note?: string | null; complete?: boolean }) {
  const prev = (await db.query<Current>(`SELECT item_key, kind, version, state, held_reason, human_review, check_status, gate, data, data_hash, created_at FROM p10_items WHERE item_key = $1 AND is_current AND kind = 'debate'`, [key])).rows[0];
  if (!prev) return null;
  const data = { ...prev.data, balance_check: { status: o.status, note: o.note ?? null, by: o.by, date: new Date().toISOString().slice(0, 10) }, ...(o.complete != null ? { complete: o.complete } : {}) };
  await writeVersion(db, { key, kind: 'debate', state: prev.state as any, held_reason: prev.held_reason, unpublished_reason: prev.state === 'unpublished' ? 'kept unpublished' : null, check_status: prev.check_status, gate: prev.gate, data, note: `balance check ${o.status}`, by: o.by }, prev);
  return true;
}

// ------------------------------------------------------------------ monthly re-check of bill stages (Phase 10 B)
export type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>;
const RULES: { re: RegExp; stage: StageKey | 'passage' }[] = [
  { re: /Became Public Law|Signed by (the )?President/i, stage: 'signed_or_enacted' },
  { re: /Resolving differences|agree(d)? to the (Senate|House) amendment|conference report (was )?agreed to/i, stage: 'final_text_agreed' },
  { re: /Passed (the )?(Senate|House)|On passage Passed|Passed\/agreed to in (Senate|House)/i, stage: 'passage' },
  { re: /Referred to|Committee on|Ordered to be Reported|Reported (\(Amended\) )?by|Subcommittee Hearings|Hearings held/i, stage: 'in_committee' },
  { re: /Introduced in (the )?(House|Senate)|^Introduced/i, stage: 'introduced' },
];
const xmlText = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

/** The stage an official US bill status file (govinfo BILLSTATUS XML) shows: the highest stage of its actions, with date and words. */
export function stageFromBillStatus(xml: string, _billNumber = ''): { stage: StageKey; date: string; quote: string } | null {
  const block = /<actions>([\s\S]*?)<\/actions>/.exec(xml)?.[1] ?? '';
  const items = [...block.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => ({ date: /<actionDate>([^<]+)<\/actionDate>/.exec(m[1]!)?.[1] ?? '', text: xmlText(/<text>([\s\S]*?)<\/text>/.exec(m[1]!)?.[1] ?? '') }))
    .filter((a) => /^\d{4}-\d{2}-\d{2}$/.test(a.date) && a.text).sort((a, b) => a.date.localeCompare(b.date));
  let best: { stage: StageKey; date: string; quote: string } | null = null;
  const passed = new Set<string>();
  for (const a of items) {
    const rule = RULES.find((r) => r.re.test(a.text));
    if (!rule) continue;
    let stage: StageKey;
    if (rule.stage === 'passage') {
      const chamber = /Senate/i.test(a.text) ? 'senate' : 'house';
      passed.add(chamber);
      stage = passed.size >= 2 ? 'passed_second_chamber' : 'passed_first_chamber';
    } else stage = rule.stage;
    if (!best || stageRank(stage) > stageRank(best.stage)) best = { stage, date: a.date, quote: a.text.slice(0, 500) };
  }
  return best;
}

/**
 * Re-checks the stage of every published bill that is not finished (signed, in force, or dropped): reads its official
 * status file again; a stage further on is written as a new version with the step, its date and the official link, and a
 * dated "stage_changed" history entry. A failed read is reported, never guessed. EU and other procedure files without a
 * machine-readable status are listed as "checked by the research run".
 */
export async function recheckBills(db: Db, fetcher: Fetcher | null, o: { runId?: number | null; by?: string } = {}) {
  const by = o.by ?? (o.runId ? `monthly update #${o.runId}` : 'monthly update');
  const bills = (await current(db, 'bill')).filter((b) => b.state === 'published');
  const out = { checked: 0, moved: [] as { key: string; from: string | null; to: string; date: string }[], failed: [] as { key: string; reason: string }[], finished: 0, manual: [] as string[] };
  for (const b of bills) {
    const d = b.data;
    if (FINISHED.includes(d.stage_reached) || (d.side_states ?? []).some((s: any) => s.state === 'dropped')) { out.finished++; continue; }
    const url = [d.official_page, ...(d.steps ?? []).map((s: any) => s.url)].find((u: unknown) => typeof u === 'string' && /govinfo\.gov\/bulkdata\/BILLSTATUS\//.test(u));
    if (!url) { out.manual.push(b.item_key); continue; }
    if (!fetcher) { out.failed.push({ key: b.item_key, reason: 'no network in this run' }); continue; }
    try {
      const r = await fetcher(url);
      if (!r.ok) { out.failed.push({ key: b.item_key, reason: `HTTP ${r.status}` }); continue; }
      out.checked++;
      const s = stageFromBillStatus(await r.text(), String(d.bill_number ?? ''));
      if (!s || stageRank(s.stage) <= stageRank(d.stage_reached)) continue;
      const label = STAGES[stageRank(s.stage)]!.label;
      const step = { stage: s.stage, label, main: true, date: s.date, body: 'Official status file (monthly re-check)', quote: s.quote, url, sources: [{ url, retrieved: new Date().toISOString().slice(0, 10), quote: s.quote }], checked: true };
      const data = { ...d, steps: [step, ...(d.steps ?? [])], stage_reached: s.stage, stage_reached_date: s.date, stage_note: `${label} (${s.date}); found by the monthly re-check` };
      await writeVersion(db, { key: b.item_key, kind: 'bill', state: 'published', check_status: b.check_status, gate: b.gate, data, note: `stage moved on: ${d.stage_reached} → ${s.stage}`, by }, b);
      await history(db, { key: b.item_key, kind: 'bill', change: 'stage_changed', from: d.stage_reached, to: s.stage, date: s.date, url, note: s.quote, runId: o.runId ?? null, by });
      out.moved.push({ key: b.item_key, from: d.stage_reached, to: s.stage, date: s.date });
    } catch (e) { out.failed.push({ key: b.item_key, reason: (e as Error).message.slice(0, 200) }); }
  }
  return out;
}

// ------------------------------------------------------------------ the embed page of "Compare proposals" (Phase 9 B Embed button)
const escH = (x: unknown) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
/** Plain HTML, no script, no cookie (served by /v1/embeds/page/compare-proposals with the embed CSP): always the current version. */
export function compareEmbedHtml(live: ReturnType<typeof buildLive>, back: string): string {
  const style = `:root{color-scheme:light dark;--bg:#fff;--fg:#161A22;--m:#4A4F5C;--l:#DCD6C8}@media (prefers-color-scheme:dark){:root{--bg:#14171D;--fg:#ECE8DF;--m:#B5B0A6;--l:#3A3F49}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:13px/1.45 system-ui,sans-serif}main{padding:10px 12px;min-width:300px}h1{font-size:15px;margin:0 0 4px}
.m{color:var(--m);font-size:12px}.w{overflow:auto;max-height:520px;border:1px solid var(--l)}table{border-collapse:collapse}th,td{border-bottom:1px solid var(--l);padding:5px 7px;text-align:left;vertical-align:top;min-width:110px}
thead th{position:sticky;top:0;background:var(--bg)}a{color:var(--fg)}`;
  if (!live.compare.length) return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>No longer published — aipolicy</title><style>${style}</style></head><body><main><h1>This table is no longer published.</h1><p><a href="${escH(back)}" target="_blank" rel="noopener">aipolicy</a></p></main></body></html>`;
  const head = `<tr><th scope="col">Proposal</th>${live.columns.map((c) => `<th scope="col">${escH(c.label)}</th>`).join('')}</tr>`;
  const rows = live.compare.map((r: any) => `<tr><th scope="row">${escH(r.name)}<div class="m">${escH(r.kind_label ?? r.kind)} · ${escH(r.date ?? '')}</div></th>${live.columns.map((c) => {
    const x = r.cells[c.key] ?? { value: NOT_RESEARCHED };
    if (x.value === NOT_RESEARCHED) return '<td class="m">Not yet researched</td>';
    return `<td>${escH(x.value)}${x.url ? ` <a href="${escH(x.url)}" target="_blank" rel="noopener" title="${escH(x.quote ?? 'Official text')}">source</a>` : ''}</td>`;
  }).join('')}</tr>`).join('');
  const date = live.generated_at.slice(0, 10);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>Compare proposals — aipolicy</title><style>${style}</style></head><body><main>`
    + `<h1>Compare proposals</h1><p class="m">Rows in order of date, not of preference; no score. "Not yet researched" is not a finding. Not yet reviewed by a person.</p>`
    + `<div class="w"><table><thead>${head}</thead><tbody>${rows}</tbody></table></div>`
    + `<p class="m">Source: AIPolicy (aipolicy.ai), AI Law &amp; Standards Database, data as of ${escH(date)}, CC BY 4.0 · <a href="${escH(back)}" target="_blank" rel="noopener">Open on aipolicy</a></p></main></body></html>`;
}
