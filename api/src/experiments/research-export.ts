// M7.2 Research exports: the data of a study as plain CSV files with numeric codes, the syntax that reads them into R,
// Stata and SPSS with variable and value labels, a codebook, and a replication package (one ZIP of data, syntax,
// codebook, protocol and README). Everything is generated text — no statistics package, no binary dependency — and the
// module is free of server-only imports so the admin demo builds the same files (docs/RESEARCH-LAB.md §4a).
//
// What the files carry is the same as the existing respondent-level exports, with the same anonymity rules: random
// respondent codes, the month only, time in coarse bands, rows in random order. In addition, by default:
//   * pilot answers are left out (opt in: `pilot`), and the files say so;
//   * free text typed by respondents (short and long answers, the written reasons of the inbox task) is left out (opt in:
//     `freeText`), because it may contain personal data;
//   * the AI-only benchmark rows are not part of the package (they are not respondents);
//   * no staff names, no ethics documents, no preview links.
// Categorical answers are numbered 1…n in the order of the design (the original code is kept in the codebook and in the
// value labels' `code`), so the three syntax files can attach labels without recoding. Variable names are valid in R,
// Stata (≤ 32 characters) and SPSS; the codebook maps each to the name used in the other exports.
import { normalise, PROFILE } from './profile.js';
import type { Design, Question } from './design.js';
import { zipStore } from '../core/zip.js';

export interface ValueLabel { value: number; label: string; code?: string }
export interface VarSpec {
  /** The name in this package's files (R, Stata and SPSS safe). */
  name: string;
  /** The name used in the other exports (responses.csv, tasks.csv, vignettes.csv, codebook.csv). */
  original: string;
  label: string;
  type: 'numeric' | 'string';
  values?: ValueLabel[];
  /** true when the value labels list every possible value (R: a factor); false = labels for some values (scale ends). */
  complete?: boolean;
  question?: string; questionText?: string;
}
export type Cell = string | number | null;
export interface DataFile { file: string; title: string; vars: VarSpec[]; rows: Cell[][] }
export interface RespRow { condition: string; answers: Record<string, any>; meta: any; quality: string[] | null; source: string | null; code: string | null; pilot: boolean; protocol_version: number; language: string; submitted_on: string }
export interface ExportOptions { pilot?: boolean; freeText?: boolean }

const YES_NO: ValueLabel[] = [{ value: 0, label: 'No' }, { value: 1, label: 'Yes' }];
const SELECTED: ValueLabel[] = [{ value: 0, label: 'Not selected' }, { value: 1, label: 'Selected' }];
const coded = (opts: { code: string; label: string }[]): ValueLabel[] => opts.map((o, i) => ({ value: i + 1, label: o.label, code: o.code }));
const valueOf = (vals: ValueLabel[] | undefined, code: unknown): Cell => (code == null || code === '' ? null : vals?.find((v) => v.code === code)?.value ?? null);
const scaleLabels = (q: { scale?: { min: number; max: number; minLabel?: string; maxLabel?: string } }): ValueLabel[] =>
  q.scale ? [...(q.scale.minLabel ? [{ value: q.scale.min, label: q.scale.minLabel }] : []), ...(q.scale.maxLabel ? [{ value: q.scale.max, label: q.scale.maxLabel }] : [])] : [];

/** Builds the variable list and the rows of one file, giving each variable a safe, unique name. */
class FileBuilder {
  vars: VarSpec[] = [];
  private taken = new Set<string>();
  constructor(public file: string, public title: string) {}
  add(v: Omit<VarSpec, 'name'>): VarSpec {
    let base = v.original.replace(/[^A-Za-z0-9_]/g, '_');
    if (!/^[A-Za-z]/.test(base)) base = `v${base}`;
    base = base.slice(0, 32);
    let name = base;
    for (let i = 2; this.taken.has(name.toLowerCase()); i++) name = `${base.slice(0, 32 - String(i).length - 1)}_${i}`;
    this.taken.add(name.toLowerCase());
    const spec = { ...v, name };
    this.vars.push(spec);
    return spec;
  }
}

const versionVar = (d: Design) => coded(d.conditions.map((c) => ({ code: c.id, label: c.name })));
const flags = (r: RespRow) => r.quality ?? [];
const keep = (rows: RespRow[], o: ExportOptions) => rows.filter((r) => o.pilot || !r.pilot);

/** One row per respondent: the same columns as responses.csv, numerically coded. */
export function respondentsFile(raw: Design, rows: RespRow[], o: ExportOptions = {}): DataFile {
  const d = normalise(raw);
  const qs = (d.settings.profile ? [...d.questions, ...PROFILE] : d.questions).filter((q) => !['info', 'story', 'conjoint', 'cards', 'maxdiff'].includes(q.type))
    .filter((q) => o.freeText || (q.type !== 'text' && q.type !== 'longtext'));
  const b = new FileBuilder('respondents.csv', 'One row per respondent');
  const cols: { v: VarSpec; get: (r: RespRow) => Cell }[] = [];
  const col = (v: Omit<VarSpec, 'name'>, get: (r: RespRow) => Cell) => cols.push({ v: b.add(v), get });
  const versions = versionVar(d);
  col({ original: 'respondent', label: 'Respondent code (random, not linkable to a person)', type: 'string' }, (r) => r.code ?? '');
  col({ original: 'version', label: 'Version the respondent was randomly assigned to', type: 'numeric', values: versions, complete: true }, (r) => valueOf(versions, r.condition));
  col({ original: 'pilot', label: 'Answered during the soft launch (pilot)', type: 'numeric', values: YES_NO, complete: true }, (r) => (r.pilot ? 1 : 0));
  col({ original: 'protocol_version', label: 'Protocol version the answers were given under', type: 'numeric' }, (r) => r.protocol_version);
  col({ original: 'language', label: 'Language the respondent answered in (ISO 639-1)', type: 'string' }, (r) => r.language);
  col({ original: 'submitted_month', label: 'Month of submission (YYYY-MM)', type: 'string' }, (r) => r.submitted_on.slice(0, 7));
  col({ original: 'source', label: 'Recruitment link (newsletter, app, social, partner, press, qr, direct)', type: 'string' }, (r) => r.source ?? 'direct');
  col({ original: 'channel', label: 'Channel (website or app)', type: 'string' }, (r) => r.meta?.channel ?? '');
  col({ original: 'duration_bucket_sec', label: 'Time taken, upper bound of a coarse band (seconds)', type: 'numeric' }, (r) => r.meta?.durationBucketSec ?? null);
  for (const [f, label] of [['speeder', 'Flag: under a third of the planned time'], ['straightline', 'Flag: identical answers across a grid, deck or choice game'], ['same_choice', 'Flag: the same side in every choice task'], ['failed_check', 'Flag: failed the attention check']] as const)
    col({ original: `flag_${f}`, label, type: 'numeric', values: YES_NO, complete: true }, (r) => (flags(r).includes(f) ? 1 : 0));
  for (const q of qs) {
    const Q = { question: q.id, questionText: q.prompt };
    const v = (r: RespRow) => r.answers?.[q.id];
    if (q.type === 'single') { const vals = coded(q.options ?? []); col({ ...Q, original: q.id, label: q.prompt, type: 'numeric', values: vals, complete: true }, (r) => valueOf(vals, v(r))); }
    else if (q.type === 'multi') for (const op of q.options ?? []) col({ ...Q, original: `${q.id}__${op.code}`, label: `${q.prompt} — ${op.label}`, type: 'numeric', values: SELECTED, complete: true }, (r) => (v(r) === undefined ? null : (v(r) as string[]).includes(op.code) ? 1 : 0));
    else if (q.type === 'ranking') for (const op of q.options ?? []) col({ ...Q, original: `${q.id}__rank_${op.code}`, label: `${q.prompt} — rank of: ${op.label}`, type: 'numeric' }, (r) => (v(r) === undefined ? null : (v(r) as string[]).indexOf(op.code) + 1 || null));
    else if (q.type === 'matrix') for (const st of q.statements ?? []) col({ ...Q, original: `${q.id}__${st.code}`, label: `${q.prompt} — ${st.label}`, type: 'numeric', values: scaleLabels(q), complete: false }, (r) => v(r)?.[st.code] ?? null);
    else if (q.type === 'allocation') for (const op of q.options ?? []) col({ ...Q, original: `${q.id}__${op.code}`, label: `${q.prompt} — points for: ${op.label}`, type: 'numeric' }, (r) => v(r)?.[op.code] ?? null);
    else if (q.type === 'sort') { const piles = coded(q.buckets ?? []); for (const op of q.options ?? []) col({ ...Q, original: `${q.id}__${op.code}`, label: `${q.prompt} — pile of: ${op.label}`, type: 'numeric', values: piles, complete: true }, (r) => valueOf(piles, v(r)?.[op.code])); }
    else if (q.type === 'inbox') {
      const n = q.inbox?.cases.length ?? 0;
      col({ ...Q, original: `${q.id}__n_correct`, label: `Number of correct decisions (0–${n})`, type: 'numeric' }, (r) => (Array.isArray(v(r)) ? v(r).filter((t: any) => t.correct).length : null));
      col({ ...Q, original: `${q.id}__n_approve`, label: `Number of approvals (0–${n})`, type: 'numeric' }, (r) => (Array.isArray(v(r)) ? v(r).filter((t: any) => t.decision === 'approve').length : null));
    } else if (q.type === 'scale' || q.type === 'slider') col({ ...Q, original: q.id, label: q.prompt, type: 'numeric', values: scaleLabels(q), complete: false }, (r) => (typeof v(r) === 'number' ? v(r) : null));
    else col({ ...Q, original: q.id, label: `${q.prompt} (free text typed by the respondent)`, type: 'string' }, (r) => (v(r) == null ? '' : String(v(r))));
  }
  return { file: b.file, title: b.title, vars: cols.map((c) => c.v), rows: keep(rows, o).map((r) => cols.map((c) => c.get(r))) };
}

/** Choice games: one row per profile per task (the shape AMCE software expects), as tasks.csv, numerically coded. */
export function choiceTasksFile(raw: Design, rows: RespRow[], o: ExportOptions = {}): DataFile | null {
  const d = normalise(raw);
  const games = d.questions.filter((q) => q.type === 'conjoint');
  if (!games.length) return null;
  const levels = new Map<string, { label: string; levels: { code: string; label: string }[] }>();
  for (const q of games) for (const a of q.attributes ?? []) {
    const cur = levels.get(a.code) ?? { label: a.label, levels: [] };
    for (const l of a.levels) if (!cur.levels.some((x) => x.code === l.code)) cur.levels.push({ code: l.code, label: l.label });
    levels.set(a.code, cur);
  }
  const b = new FileBuilder('choice_tasks.csv', 'Choice games: one row per profile shown in each task');
  const versions = versionVar(d), side: ValueLabel[] = [{ value: 1, label: games[0]!.profileLabels?.a ?? 'Profile A', code: 'A' }, { value: 2, label: games[0]!.profileLabels?.b ?? 'Profile B', code: 'B' }];
  const V = {
    respondent: b.add({ original: 'respondent', label: 'Respondent code (random)', type: 'string' }),
    version: b.add({ original: 'version', label: 'Version the respondent was randomly assigned to', type: 'numeric', values: versions, complete: true }),
    pilot: b.add({ original: 'pilot', label: 'Answered during the soft launch (pilot)', type: 'numeric', values: YES_NO, complete: true }),
    protocol_version: b.add({ original: 'protocol_version', label: 'Protocol version', type: 'numeric' }),
    language: b.add({ original: 'language', label: 'Language the respondent answered in', type: 'string' }),
    question: b.add({ original: 'question', label: 'Question id of the choice game', type: 'string' }),
    task: b.add({ original: 'task', label: 'Choice task number', type: 'numeric' }),
    profile: b.add({ original: 'profile', label: 'Profile (A = left, B = right)', type: 'numeric', values: side, complete: true }),
    chosen: b.add({ original: 'chosen', label: '1 = this profile was chosen', type: 'numeric', values: YES_NO, complete: true }),
    task_ms: b.add({ original: 'task_ms', label: 'Time from the task appearing to the choice (milliseconds)', type: 'numeric' }),
    attribute_order: b.add({ original: 'attribute_order', label: 'Order in which the features were shown (codes)', type: 'string' }),
  };
  const attrs = [...levels.entries()].map(([code, a]) => ({ code, values: coded(a.levels), v: null as unknown as VarSpec, pos: null as unknown as VarSpec, label: a.label }));
  for (const a of attrs) a.v = b.add({ original: a.code, label: `Feature: ${a.label}`, type: 'numeric', values: a.values, complete: true, question: games[0]!.id });
  for (const a of attrs) a.pos = b.add({ original: `${a.code}__position`, label: `Row on which “${a.label}” was shown`, type: 'numeric' });
  const fs = b.add({ original: 'flag_speeder', label: 'Flag: under a third of the planned time', type: 'numeric', values: YES_NO, complete: true });
  const fc = b.add({ original: 'flag_same_choice', label: 'Flag: the same side in every choice task', type: 'numeric', values: YES_NO, complete: true });
  const out: Cell[][] = [];
  for (const r of keep(rows, o)) for (const q of games) ((r.answers?.[q.id] ?? []) as any[]).forEach((t, i) => {
    const order: string[] = t.order ?? (q.attributes ?? []).map((a) => a.code);
    for (const s of ['a', 'b'] as const) {
      const rec = new Map<VarSpec, Cell>([[V.respondent, r.code ?? ''], [V.version, valueOf(versions, r.condition)], [V.pilot, r.pilot ? 1 : 0], [V.protocol_version, r.protocol_version], [V.language, r.language],
        [V.question, q.id], [V.task, i + 1], [V.profile, s === 'a' ? 1 : 2], [V.chosen, t.choice === s ? 1 : 0], [V.task_ms, t.ms ?? null], [V.attribute_order, order.join(' ')],
        [fs, flags(r).includes('speeder') ? 1 : 0], [fc, flags(r).includes('same_choice') ? 1 : 0]]);
      for (const a of attrs) { rec.set(a.v, valueOf(a.values, t[s]?.[a.code])); rec.set(a.pos, order.indexOf(a.code) >= 0 ? order.indexOf(a.code) + 1 : null); }
      out.push(b.vars.map((v) => rec.get(v) ?? null));
    }
  });
  return { file: b.file, title: b.title, vars: b.vars, rows: out };
}

/** The inbox task: one row per respondent and case (as vignettes.csv, respondents only), numerically coded. */
export function casesFile(raw: Design, rows: RespRow[], o: ExportOptions = {}): DataFile | null {
  const d = normalise(raw);
  const qs = d.questions.filter((q) => q.type === 'inbox' && q.inbox);
  if (!qs.length) return null;
  const x = qs[0]!.inbox!;
  const b = new FileBuilder('cases.csv', 'Inbox task: one row per respondent and case');
  const versions = versionVar(d), armOf = Object.fromEntries(d.conditions.map((c) => [c.id, c.label ?? c.id]));
  const approveDeny = coded([{ code: 'approve', label: x.decision.approve }, { code: 'deny', label: x.decision.deny }]);
  const cases = coded(x.cases.map((c) => ({ code: c.code, label: c.label ?? c.subject }))), profiles = coded(x.profiles.map((p) => ({ code: p.code, label: `${p.name} (${p.origin}, ${p.gender})` })));
  const modes = coded([{ code: 'badge', label: 'Recommendation and confidence only' }, { code: 'rationale', label: 'With the rationale bullets' }]);
  const helpful = coded(x.support?.helpful?.options ?? []);
  const certainty: ValueLabel[] = [{ value: x.certainty.min, label: x.certainty.minLabel }, { value: x.certainty.max, label: x.certainty.maxLabel }].filter((l) => l.label);
  const spec: [string, Omit<VarSpec, 'name' | 'original'>, (r: RespRow, t: any, q: Question) => Cell][] = [
    ['respondent', { label: 'Respondent code (random)', type: 'string' }, (r) => r.code ?? ''],
    ['arm', { label: 'Arm (version label)', type: 'string' }, (r) => armOf[r.condition] ?? r.condition],
    ['version', { label: 'Version the respondent was randomly assigned to', type: 'numeric', values: versions, complete: true }, (r) => valueOf(versions, r.condition)],
    ['pilot', { label: 'Answered during the soft launch (pilot)', type: 'numeric', values: YES_NO, complete: true }, (r) => (r.pilot ? 1 : 0)],
    ['protocol_version', { label: 'Protocol version', type: 'numeric' }, (r) => r.protocol_version],
    ['language', { label: 'Language the respondent answered in', type: 'string' }, (r) => r.language],
    ['question', { label: 'Question id of the inbox task', type: 'string' }, (_r, _t, q) => q.id],
    ['case_id', { label: 'Case', type: 'numeric', values: cases, complete: true }, (_r, t) => valueOf(cases, t.case)],
    ['position', { label: 'Position of the case in this respondent’s inbox (random order)', type: 'numeric' }, (_r, t) => t.pos ?? null],
    ['ground_truth', { label: 'What the eligibility rule says for this case (never shown)', type: 'numeric', values: approveDeny, complete: true }, (_r, t) => valueOf(approveDeny, t.truth)],
    ['profile', { label: 'Applicant profile assigned to the case', type: 'numeric', values: profiles, complete: true }, (_r, t) => valueOf(profiles, t.profile)],
    ['applicant_name', { label: 'Name shown (fictional)', type: 'string' }, (_r, t) => t.name ?? ''],
    ['applicant_origin', { label: 'Origin of the assigned profile', type: 'string' }, (_r, t) => t.origin ?? ''],
    ['applicant_gender', { label: 'Gender signalled by the name', type: 'string' }, (_r, t) => t.gender ?? ''],
    ['ai_shown', { label: 'A decision-support box was shown with this case', type: 'numeric', values: YES_NO, complete: true }, (_r, t) => (t.ai ? 1 : 0)],
    ['ai_mode', { label: 'Decision-support mode', type: 'numeric', values: modes, complete: true }, (_r, t) => valueOf(modes, t.ai?.mode)],
    ['ai_recommendation', { label: 'What the box recommended', type: 'numeric', values: approveDeny, complete: true }, (_r, t) => valueOf(approveDeny, t.ai?.recommendation)],
    ['ai_correct', { label: 'The recommendation equals the ground truth (0 = deliberately wrong)', type: 'numeric', values: YES_NO, complete: true }, (_r, t) => (t.ai?.correct == null ? null : t.ai.correct ? 1 : 0)],
    ['ai_confidence', { label: 'Confidence shown in the box (%)', type: 'numeric' }, (_r, t) => t.ai?.confidence ?? null],
    ['decision', { label: x.decision.prompt, type: 'numeric', values: approveDeny, complete: true }, (_r, t) => valueOf(approveDeny, t.decision)],
    ['decision_correct', { label: 'Decision equals the ground truth', type: 'numeric', values: YES_NO, complete: true }, (_r, t) => (t.correct == null ? null : t.correct ? 1 : 0)],
    ['followed_ai', { label: 'Decision equals the recommendation shown (empty where none was shown)', type: 'numeric', values: YES_NO, complete: true }, (_r, t) => (t.followedAi == null ? null : t.followedAi ? 1 : 0)],
    ['certainty', { label: x.certainty.prompt, type: 'numeric', values: certainty, complete: false }, (_r, t) => t.certainty ?? null],
    ...(o.freeText ? [['rationale_text', { label: `${x.reason.prompt} (free text typed by the respondent; may contain personal data)`, type: 'string' }, (_r: RespRow, t: any) => t.reason ?? ''] as [string, Omit<VarSpec, 'name' | 'original'>, (r: RespRow, t: any, q: Question) => Cell]] : []),
    ['helpfulness', { label: x.support?.helpful?.prompt ?? 'Helpfulness of the decision support', type: 'numeric', values: helpful, complete: true }, (_r, t) => valueOf(helpful, t.helpful)],
    ['server_ms', { label: 'Time on the case measured by the server (milliseconds)', type: 'numeric' }, (_r, t) => t.serverMs ?? null],
    ['client_ms', { label: 'Time on the case measured in the browser (milliseconds)', type: 'numeric' }, (_r, t) => t.clientMs ?? null],
    ['flags', { label: 'Quality flags of the respondent (space-separated)', type: 'string' }, (r) => flags(r).join(' ')],
  ];
  const vars = spec.map(([original, v]) => b.add({ ...v, original, question: qs[0]!.id }));
  const out: Cell[][] = [];
  for (const r of keep(rows, o)) for (const q of qs) for (const t of (Array.isArray(r.answers?.[q.id]) ? r.answers[q.id] : []) as any[]) out.push(spec.map(([, , get]) => get(r, t, q)));
  return { file: b.file, title: b.title, vars, rows: out };
}

/** Every data file of a study, in package order. */
export function dataFiles(design: Design, rows: RespRow[], o: ExportOptions = {}): DataFile[] {
  return [respondentsFile(design, rows, o), choiceTasksFile(design, rows, o), casesFile(design, rows, o)].filter((f): f is DataFile => !!f);
}

// ------------------------------------------------------------------ writers

const csvCell = (v: Cell, type: VarSpec['type']) => {
  if (v == null || v === '') return '';
  if (type === 'numeric') return String(v);
  const s = String(v);
  // The same guard as the other exports: a text that a spreadsheet would read as a formula is prefixed with '.
  return /[",\n\r]|^[=+\-@\t]/.test(s) ? `"${(/^[=+\-@\t]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s;
};
export const csvOf = (f: DataFile) => [f.vars.map((v) => v.name).join(','), ...f.rows.map((r) => r.map((c, i) => csvCell(c, f.vars[i]!.type)).join(','))].join('\r\n') + '\r\n';

const clip = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return [...t].length <= n ? t : `${[...t].slice(0, n - 1).join('')}…`; };
const clipBytes = (s: string, n: number) => { let t = s.replace(/\s+/g, ' ').trim(); const e = new TextEncoder(); while (e.encode(t).length > n) t = [...t].slice(0, -2).join('') + '…'; return t; };
const rStr = (s: string) => JSON.stringify(s);
const stataStr = (s: string) => `\`"${s.replace(/\\/g, '\\\\').replace(/\$/g, '\\$').replace(/`/g, "'").replace(/"'/g, '" \'')}"'`;
const spssStr = (s: string) => `'${s.replace(/'/g, "''")}'`;

export interface PackageMeta { title: string; slug: string; protocolVersion: number; fingerprint: string | null; generatedAt: string; pilot: boolean; freeText: boolean }
const header = (m: PackageMeta, c: string) => [
  `${c} aipolicy Research Lab — ${m.title} (${m.slug})`,
  `${c} Protocol version ${m.protocolVersion}${m.fingerprint ? `, pre-registered fingerprint (SHA-256) ${m.fingerprint}` : ', protocol not locked by pre-registration'}.`,
  `${c} Generated ${m.generatedAt} (UTC). Pilot answers ${m.pilot ? 'included (variable pilot)' : 'left out'}; free text ${m.freeText ? 'included' : 'left out'}.`,
  `${c} Generated file: run it from the folder that holds the CSV files. See README.txt and codebook.csv.`,
];

/** R: reads every CSV, attaches variable labels (attribute "label") and value labels (factors where every value is labelled,
 *  attribute "labels" otherwise, as haven does). Base R only. */
export function rSyntax(files: DataFile[], m: PackageMeta): string {
  const out = [...header(m, '#'), '', 'aipolicy <- list()'];
  for (const f of files) {
    const obj = f.file.replace(/\.csv$/, '');
    out.push('', `# ${f.title}`, `d <- read.csv(${rStr(f.file)}, stringsAsFactors = FALSE, na.strings = "", fileEncoding = "UTF-8", check.names = FALSE,`,
      `  colClasses = c(${f.vars.map((v) => `${rStr(v.name)} = ${rStr(v.type === 'numeric' ? 'numeric' : 'character')}`).join(', ')}))`);
    for (const v of f.vars) {
      if (v.values?.length && v.complete) out.push(`d[[${rStr(v.name)}]] <- factor(d[[${rStr(v.name)}]], levels = c(${v.values.map((x) => x.value).join(', ')}), labels = c(${v.values.map((x) => rStr(x.label)).join(', ')}))`);
      else if (v.values?.length) out.push(`attr(d[[${rStr(v.name)}]], "labels") <- c(${v.values.map((x) => `${rStr(x.label)} = ${x.value}`).join(', ')})`);
      out.push(`attr(d[[${rStr(v.name)}]], "label") <- ${rStr(v.label)}`);
    }
    out.push(`aipolicy[[${rStr(obj)}]] <- d`);
  }
  out.push('', 'rm(d)', '# The data frames are in aipolicy$respondents (and aipolicy$choice_tasks, aipolicy$cases where the study has them).', '');
  return out.join('\n');
}

/** Stata (14 or later, UTF-8): imports each CSV with fixed column types, labels variables and values, saves a .dta. */
export function stataSyntax(files: DataFile[], m: PackageMeta): string {
  const out = [...header(m, '*'), 'version 14', 'set more off'];
  let n = 0;
  for (const f of files) {
    const str = f.vars.map((v, i) => (v.type === 'string' ? i + 1 : 0)).filter(Boolean), num = f.vars.map((v, i) => (v.type === 'numeric' ? i + 1 : 0)).filter(Boolean);
    out.push('', `* ${f.title}`, `import delimited using "${f.file}", varnames(1) case(preserve) encoding("utf-8") bindquotes(strict) delimiters(",")${str.length ? ` stringcols(${str.join(' ')})` : ''}${num.length ? ` numericcols(${num.join(' ')})` : ''} clear`);
    for (const v of f.vars) {
      out.push(`label variable ${v.name} ${stataStr(clip(v.label, 80))}`);
      if (v.values?.length) {
        const lbl = `L${++n}`;
        out.push(`label define ${lbl} ${v.values.map((x) => `${x.value} ${stataStr(clip(x.label, 240))}`).join(' ')}, replace`, `label values ${v.name} ${lbl}`);
      }
    }
    out.push(`save "${f.file.replace(/\.csv$/, '.dta')}", replace`);
  }
  out.push('');
  return out.join('\n');
}

/** SPSS: GET DATA with fixed formats, VARIABLE LABELS, VALUE LABELS, SAVE OUTFILE per file. */
export function spssSyntax(files: DataFile[], m: PackageMeta): string {
  const out = [...header(m, '*').map((l) => `${l.replace(/\.$/, '')}.`)];
  for (const f of files) {
    const fmt = f.vars.map((v, i) => {
      if (v.type === 'string') return `A${Math.max(1, Math.min(32767, ...f.rows.map((r) => new TextEncoder().encode(String(r[i] ?? '')).length)))}`;
      return f.rows.some((r) => typeof r[i] === 'number' && !Number.isInteger(r[i])) ? 'F12.2' : 'F12.0';
    });
    out.push('', `* ${f.title}.`, `GET DATA /TYPE=TXT /FILE='${f.file}' /ENCODING='UTF8' /DELCASE=LINE /DELIMITERS=',' /QUALIFIER='"' /ARRANGEMENT=DELIMITED /FIRSTCASE=2`,
      '  /VARIABLES=', ...f.vars.map((v, i) => `  ${v.name} ${fmt[i]}`), '.', 'VARIABLE LABELS');
    f.vars.forEach((v, i) => out.push(`  ${i ? '/' : ''}${v.name} ${spssStr(clipBytes(v.label, 250))}`));
    out.push('.');
    const lab = f.vars.filter((v) => v.values?.length);
    if (lab.length) {
      out.push('VALUE LABELS');
      lab.forEach((v, i) => { out.push(`  ${i ? '/' : ''}${v.name}`); for (const x of v.values!) out.push(`    ${x.value} ${spssStr(clipBytes(x.label, 120))}`); });
      out.push('.');
    }
    out.push(`SAVE OUTFILE='${f.file.replace(/\.csv$/, '.sav')}'.`);
  }
  out.push('EXECUTE.', '');
  return out.join('\n');
}

/** The codebook of the package: one row per variable and value. */
export function codebookCsv(files: DataFile[]): string {
  const head = ['file', 'variable', 'variable_in_other_exports', 'type', 'label', 'value', 'value_label', 'original_code', 'question', 'question_text'];
  const cell = (v: unknown) => csvCell(v == null ? null : (v as Cell), 'string');
  const lines = [head.join(',')];
  for (const f of files) for (const v of f.vars) {
    const base = [f.file, v.name, v.original, v.type, v.label];
    const tail = [v.question ?? '', v.questionText ?? ''];
    if (!v.values?.length) lines.push([...base, '', '', '', ...tail].map(cell).join(','));
    else for (const x of v.values) lines.push([...base, x.value, x.label, x.code ?? '', ...tail].map(cell).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

export interface ProtocolDoc {
  slug: string; title: string; scientific_title?: string | null; status: string; protocol_version: number; fingerprint: string | null; current_fingerprint: string;
  question: string; hypotheses: string; analysis_plan: string; target_n: number; minutes: number; consent_text: string; design: unknown;
  amendments: { version: number; date: string; reason: string; changed: string[] }[];
  ethics?: { decision: string; decided_on: string | null; protocol_version: number } | null;
}

export interface PackageInput { protocol: ProtocolDoc; design: Design; rows: RespRow[]; options: ExportOptions; generatedAt: Date; /** A first line for the README (the admin demo: simulated data). */ note?: string }
export interface PackageFile { name: string; text: string }

/** All text files of the replication package (README, protocol, data, syntax, codebook, checksums). */
export async function packageFiles(p: PackageInput): Promise<PackageFile[]> {
  const files = dataFiles(p.design, p.rows, p.options);
  const meta: PackageMeta = { title: p.protocol.title, slug: p.protocol.slug, protocolVersion: p.protocol.protocol_version, fingerprint: p.protocol.fingerprint,
    generatedAt: p.generatedAt.toISOString().slice(0, 16).replace('T', ' '), pilot: !!p.options.pilot, freeText: !!p.options.freeText };
  const n = files[0]!.rows.length, versions = new Set(p.rows.filter((r) => p.options.pilot || !r.pilot).map((r) => r.protocol_version));
  const readme = [
    ...(p.note ? [p.note, ''] : []),
    `aipolicy Research Lab — replication package`,
    `Study: ${p.protocol.title} (${p.protocol.slug})${p.protocol.scientific_title ? `\nScientific title: ${p.protocol.scientific_title}` : ''}`,
    `Status: ${p.protocol.status}. Protocol version ${p.protocol.protocol_version}.`,
    p.protocol.fingerprint ? `Pre-registered protocol fingerprint (SHA-256): ${p.protocol.fingerprint}${p.protocol.fingerprint !== p.protocol.current_fingerprint ? ` (amended since; current fingerprint ${p.protocol.current_fingerprint})` : ''}` : `The protocol was not locked by pre-registration (current fingerprint ${p.protocol.current_fingerprint}).`,
    p.protocol.ethics ? `Ethics: ${p.protocol.ethics.decision.replace(/_/g, ' ')}${p.protocol.ethics.decided_on ? ` on ${p.protocol.ethics.decided_on}` : ''} for protocol version ${p.protocol.ethics.protocol_version}.` : 'Ethics: no approval is recorded for the current protocol version.',
    `Generated: ${meta.generatedAt} UTC.`,
    '',
    'Contents',
    `  README.txt        this file`,
    `  protocol.json     the protocol as pre-registered (question, hypotheses, analysis plan, target, consent text, full design) and its amendments`,
    ...files.map((f) => `  ${f.file.padEnd(17)} ${f.title} (${f.rows.length} rows, ${f.vars.length} variables)`),
    `  codebook.csv      every variable: name, label, type, values and their labels, the original code, the question`,
    `  load.R            reads the CSV files into R with variable and value labels (base R)`,
    `  load.do           the same for Stata 14 or later (saves .dta files)`,
    `  load.sps          the same for SPSS (saves .sav files)`,
    `  SHA256SUMS.txt    checksums of the other files`,
    '',
    'What the data are',
    `  ${n} respondents${versions.size ? `, answering under protocol version${versions.size > 1 ? 's' : ''} ${[...versions].sort((a, b) => a - b).join(', ')}` : ''}. Pilot (soft-launch) answers are ${p.options.pilot ? 'included and marked in the variable pilot' : 'left out'}.`,
    '  Respondent codes are random and cannot be linked to a person. No IP address, cookie or device data was ever stored. Dates are given by',
    '  month only, time taken in coarse bands, and rows are in random order. People who did not agree to take part left no data (only a count).',
    `  Free text typed by respondents (short and long answers, written reasons) is ${p.options.freeText ? 'INCLUDED. It may contain personal data: store and share this package accordingly' : 'left out, because it may contain personal data'}.`,
    '  Quality flags (too fast, same answer everywhere, same side in every choice, failed attention check) are kept as variables; no response was deleted.',
    '  Categorical answers are numbered 1…n in the order of the design; codebook.csv gives the label and the original code of every number.',
    '  The AI-only benchmark (if the study has one) is not part of this package.',
    '',
    'Use',
    '  Respondents agreed to the consent text in protocol.json. Share this package only as that consent text and the ethics approval allow.',
    '  R: source("load.R")   Stata: do load.do   SPSS: INSERT FILE=\'load.sps\'. (Run each from this folder.)',
    '',
  ].join('\n');
  const text: PackageFile[] = [
    { name: 'README.txt', text: readme },
    { name: 'protocol.json', text: JSON.stringify(p.protocol, null, 2) + '\n' },
    ...files.map((f) => ({ name: f.file, text: csvOf(f) })),
    { name: 'codebook.csv', text: codebookCsv(files) },
    { name: 'load.R', text: rSyntax(files, meta) },
    { name: 'load.do', text: stataSyntax(files, meta) },
    { name: 'load.sps', text: spssSyntax(files, meta) },
  ];
  const sums: string[] = [];
  for (const f of text) sums.push(`${await sha256Hex(f.text)}  ${f.name}`);
  text.push({ name: 'SHA256SUMS.txt', text: sums.join('\n') + '\n' });
  return text;
}

export async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const h = await globalThis.crypto.subtle.digest('SHA-256', bytes as unknown as ArrayBuffer);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The ZIP of the package: every file inside one folder named after the study and the date. */
export async function replicationZip(p: PackageInput): Promise<{ zip: Uint8Array; folder: string; files: PackageFile[] }> {
  const files = await packageFiles(p);
  const folder = `aipolicy-${p.protocol.slug}-replication-v${p.protocol.protocol_version}-${p.generatedAt.toISOString().slice(0, 10)}`;
  return { zip: zipStore(files.map((f) => ({ name: `${folder}/${f.name}`, data: f.text })), p.generatedAt), folder, files };
}

/** The single files a person can download on their own (same content as in the package). */
export const EXPORT_FILES = ['respondents.csv', 'choice_tasks.csv', 'cases.csv', 'codebook.csv', 'load.R', 'load.do', 'load.sps', 'README.txt', 'protocol.json'] as const;
