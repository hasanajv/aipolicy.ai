// Risk profiles of the AI Safety & Risk Observatory (Monday prompt of 7 Dec 2026, Phase 8 A2; migration 384;
// docs/IN-NUMBERS.md §4). One profile per risk category of the taxonomy (observatories/taxonomy.ts, "ai-risk"); each follows
// the risk through the accountability chain with EXISTING published records only (no new database, no new research):
//   harm         documented cases (AI Incident Map)                     thresholds  developers' stated risks (AI models)
//   rules        laws and standards (AI Law & Standards)                 applied     Rules in Practice records
//   testing      evaluations and audits (AI Evaluation & Audit)
//   enforcement  regulators and courts (Enforcement & Litigation)        remedy      remedy routes (AI Remedy)
//
// How a record is linked to a risk (a judgement, so the rule is written down and every link says which rule made it):
//   1. a person's decision on the record (obsv_risk_decisions) wins;
//   2. the observatory's own draws (draws.ts: Incident Map harm types, enforcement keyword rules, model-stated risks,
//      bias evaluations);
//   3. the taxonomy's written keyword rule for the category, over the record's title and description.
// Links a checker marked "wrong" or "unclear" are left out (rp_link_checks). No AI, no score, no ranking between risks.
//
// Publication gate (binding): a page is public only when (a) at least two steps of its chain have records, (b) at least
// 20% of its links have been checked and (c) fewer than 10% of the checked links are wrong. The gap summary additionally
// needs every link behind it checked, and counts only jurisdictions in the scope of every database in the chain.
import type { Db } from '../../db.js';
import { lensSql } from '../observatories/draws.js';
import { EU_MEMBERS, RISK_CATEGORIES, RISK_EVIDENCE, RISK_LABELS, TOPIC_INDEX, topicRegex } from '../observatories/taxonomy.js';

export const STEPS = ['harm', 'thresholds', 'rules', 'applied', 'testing', 'enforcement', 'remedy'] as const;
export type Step = (typeof STEPS)[number];
/** The chain as the page shows it: five steps after the definition (thresholds count with harm, applied with rules). */
export const CHAIN: { key: string; steps: Step[] }[] = [
  { key: 'harm', steps: ['harm', 'thresholds'] }, { key: 'rules', steps: ['rules', 'applied'] }, { key: 'testing', steps: ['testing'] },
  { key: 'enforcement', steps: ['enforcement'] }, { key: 'remedy', steps: ['remedy'] },
];
/** The steps a speculative or potential risk shows (no harm or enforcement chain by nature). */
export const POTENTIAL_STEPS: Step[] = ['thresholds', 'rules', 'applied', 'testing'];
export const STEP_DATASETS: Record<Step, string[]> = {
  harm: ['incident-map'], thresholds: ['ai-models'], rules: ['law-and-standards'], applied: ['governance-implementation', 'standards-implementation', 'state-duties'],
  testing: ['evaluations'], enforcement: ['enforcement'], remedy: ['accountability'],
};
/** Databases in the chain whose coverage decides which jurisdictions a gap figure may count. */
export const GAP_DATASETS = ['incident-map', 'law-and-standards', 'enforcement', 'accountability'];
export const SAMPLE_SHARE = 0.2;
export const MAX_ERROR = 0.1;
const STEP_SHORT: Record<Step, string> = { harm: 'harm', thresholds: 'thr', rules: 'rules', applied: 'appl', testing: 'test', enforcement: 'enf', remedy: 'rem' };
export const measureOf = (risk: string, step: Step | 'total') => `rp_${risk}_${step === 'total' ? 'all' : STEP_SHORT[step]}`;

export interface Link { risk: string; step: Step; record_key: string; dataset: string; public_id: string; title: string; country: string | null; date: string | null; basis: string; verdict: string | null }

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;
const TEXT = `coalesce(k.title, '') || ' ' || coalesce(k.description, '')`;

/** Every candidate link (before the checker's verdicts are applied), public records only. */
export async function candidateLinks(db: Db, only?: string): Promise<Link[]> {
  const risks = only ? [only] : RISK_CATEGORIES;
  const out = new Map<string, Link>();
  const day = (d: unknown) => (d == null ? null : d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));
  const add = (l: Omit<Link, 'verdict'>) => { const k = `${l.risk}|${l.record_key}`; if (!out.has(k)) out.set(k, { ...l, date: day(l.date), verdict: null }); };
  // 1 + 2: the observatory's own lens (a person's decision wins over the draws' rules)
  const lens = (await db.query<any>(`SELECT g.record_key, g.dataset, g.public_id, g.title, g.country, g.date, g.categories, g.evidence_basis_final AS basis FROM (${lensSql('ai-risk', true)}) g
    WHERE g.dataset IN ('incident-map', 'enforcement', 'ai-models', 'evaluations')`)).rows;
  const stepOf: Record<string, Step> = { 'incident-map': 'harm', enforcement: 'enforcement', 'ai-models': 'thresholds', evaluations: 'testing' };
  for (const r of lens) for (const c of (r.categories ?? []) as string[]) if (risks.includes(c)) {
    add({ risk: c, step: stepOf[r.dataset]!, record_key: r.record_key, dataset: r.dataset, public_id: r.public_id, title: r.title, country: r.country, date: r.date ?? null, basis: String(r.basis ?? 'observatory rule') });
  }
  // 3: the written keyword rule of the category over the other chain databases (and incidents/evaluations not drawn above)
  for (const risk of risks) {
    const re = topicRegex(risk);
    if (!re) continue;
    for (const step of ['harm', 'rules', 'applied', 'testing', 'remedy'] as Step[]) {
      const ds = STEP_DATASETS[step];
      const rows = (await db.query<any>(`SELECT k.record_key, k.dataset, k.public_id, k.title, k.country, coalesce(k.published_on, k.adopted_on, k.in_force_on) AS date FROM ke_records k
        WHERE k.is_public AND k.dataset = ANY($1::text[]) ${step === 'rules' ? `AND k.subject_type = 'intel_records'` : ''} AND (${TEXT}) ~* ${lit(re)}`, [ds])).rows;
      for (const r of rows) add({ risk, step, record_key: r.record_key, dataset: r.dataset, public_id: r.public_id, title: r.title, country: r.country, date: r.date ?? null,
        basis: `keyword rule of the taxonomy (v2): "${TOPIC_INDEX.get(risk)!.label}"` });
    }
  }
  return [...out.values()];
}

/** The latest verdict per (risk, record). */
async function verdicts(db: Db, only?: string) {
  const rows = (await db.query<{ risk: string; record_key: string; verdict: string }>(`SELECT DISTINCT ON (risk, record_key) risk, record_key, verdict FROM rp_link_checks ${only ? 'WHERE risk = $1' : ''} ORDER BY risk, record_key, id DESC`, only ? [only] : [])).rows;
  return new Map(rows.map((r) => [`${r.risk}|${r.record_key}`, r.verdict]));
}

export interface ProfileStatus {
  risk: string; label: string; definition: string;
  evidence_level: 'documented_event' | 'potential_risk' | 'not_recorded';
  links: number; checked: number; wrong: number; unclear: number; error_rate: number | null; sample_needed: number;
  sample_ok: boolean; error_ok: boolean; steps_with_records: number; eligible: boolean; live: boolean;
  gap_ready: boolean; reasons: string[];
  per_step: Record<Step, number>;
}

/** Links with verdicts applied, and the publication status of each risk. */
export async function profiles(db: Db, only?: string) {
  const all = await candidateLinks(db, only);
  const v = await verdicts(db, only);
  for (const l of all) l.verdict = v.get(`${l.risk}|${l.record_key}`) ?? null;
  const statuses: ProfileStatus[] = [];
  for (const risk of only ? [only] : RISK_CATEGORIES) {
    const mine = all.filter((l) => l.risk === risk);
    const kept = mine.filter((l) => l.verdict !== 'wrong' && l.verdict !== 'unclear');
    const checked = mine.filter((l) => l.verdict != null);
    const wrong = checked.filter((l) => l.verdict === 'wrong').length;
    const per_step = Object.fromEntries(STEPS.map((s) => [s, kept.filter((l) => l.step === s).length])) as Record<Step, number>;
    const documented = per_step.harm + per_step.enforcement > 0;
    const evidence_level = documented ? 'documented_event' : per_step.thresholds + per_step.testing > 0 ? 'potential_risk' : 'not_recorded';
    const steps_with_records = CHAIN.filter((c) => c.steps.some((s) => per_step[s] > 0)).length;
    const sample_needed = Math.ceil(mine.length * SAMPLE_SHARE);
    const sample_ok = mine.length > 0 && checked.length >= sample_needed;
    const error_rate = checked.length ? wrong / checked.length : null;
    const error_ok = error_rate != null && error_rate < MAX_ERROR;
    const eligible = steps_with_records >= 2;
    const gapLinks = mine.filter((l) => ['harm', 'rules', 'enforcement', 'remedy'].includes(l.step));
    const gap_ready = documented && gapLinks.length > 0 && gapLinks.every((l) => l.verdict != null);
    const reasons: string[] = [];
    if (!eligible) reasons.push(`Only ${steps_with_records} step${steps_with_records === 1 ? '' : 's'} of the chain ${steps_with_records === 1 ? 'has' : 'have'} records (at least 2 needed).`);
    if (!sample_ok) reasons.push(`${checked.length} of ${mine.length} links checked; at least ${sample_needed} (20%) needed.`);
    else if (!error_ok) reasons.push(`Error rate of the checked links ${Math.round((error_rate ?? 0) * 1000) / 10}% (must be under 10%).`);
    const t = TOPIC_INDEX.get(risk)!;
    statuses.push({ risk, label: RISK_LABELS[risk]!, definition: t.definition, evidence_level, links: mine.length, checked: checked.length, wrong,
      unclear: checked.filter((l) => l.verdict === 'unclear').length, error_rate: error_rate == null ? null : Math.round(error_rate * 1000) / 1000, sample_needed,
      sample_ok, error_ok, steps_with_records, eligible, live: eligible && sample_ok && error_ok, gap_ready, reasons, per_step });
  }
  return { links: all, statuses };
}

/** Jurisdictions in the scope of every database in the chain (the coverage report: a registered source or a published record). */
async function coveredEverywhere(db: Db): Promise<Set<string>> {
  const rows = (await db.query<{ jurisdiction: string }>(`SELECT jurisdiction FROM cov_cells WHERE dataset = ANY($1::text[]) AND (coalesce(sources_registered, 0) > 0 OR coalesce(published, 0) > 0)
    GROUP BY jurisdiction HAVING count(DISTINCT dataset) = $2`, [GAP_DATASETS, GAP_DATASETS.length])).rows;
  return new Set(rows.map((r) => r.jurisdiction));
}
/** A law of the EU counts for each member state; otherwise the record's own country. */
const appliesIn = (country: string | null, j: string) => country === j || (country === 'EU' && EU_MEMBERS.includes(j));

export interface Gap { harm_jurisdictions: number; covered: number; not_covered: string[]; law: number; enforcement: number; remedy: number; jurisdictions: { code: string; law: boolean; enforcement: boolean; remedy: boolean }[] }
export async function gapSummary(db: Db, kept: Link[]): Promise<Gap> {
  const harmJ = [...new Set(kept.filter((l) => l.step === 'harm' && l.country).map((l) => l.country!))].sort();
  const cov = await coveredEverywhere(db);
  const covered = harmJ.filter((j) => cov.has(j));
  const by = (step: Step) => kept.filter((l) => l.step === step);
  const rows = covered.map((j) => ({ code: j, law: by('rules').some((l) => appliesIn(l.country, j)), enforcement: by('enforcement').some((l) => appliesIn(l.country, j)), remedy: by('remedy').some((l) => appliesIn(l.country, j)) }));
  return { harm_jurisdictions: harmJ.length, covered: covered.length, not_covered: harmJ.filter((j) => !cov.has(j)), law: rows.filter((r) => r.law).length,
    enforcement: rows.filter((r) => r.enforcement).length, remedy: rows.filter((r) => r.remedy).length, jurisdictions: rows };
}

/** The public view of one risk profile, or null when it is not live. */
export async function profilePublic(db: Db, risk: string, now = new Date()) {
  if (!RISK_CATEGORIES.includes(risk)) return null;
  const { links, statuses } = await profiles(db, risk);
  const s = statuses[0]!;
  if (!s.live) return null;
  const kept = links.filter((l) => l.verdict !== 'wrong' && l.verdict !== 'unclear');
  const potential = s.evidence_level !== 'documented_event';
  const shownSteps = potential ? POTENTIAL_STEPS : [...STEPS];
  const steps = shownSteps.map((step) => {
    const xs = kept.filter((l) => l.step === step);
    return { step, n: xs.length, jurisdictions: new Set(xs.map((l) => l.country).filter(Boolean)).size,
      records: xs.sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')) || a.title.localeCompare(b.title)).slice(0, 25)
        .map((l) => ({ record_key: l.record_key, dataset: l.dataset, public_id: l.public_id, title: l.title, country: l.country, date: l.date, basis: l.basis, checked: l.verdict === 'ok' })) };
  });
  const gap = !potential && s.gap_ready ? await gapSummary(db, kept) : null;
  const series = await overTime(db, risk);
  const awaiting = kept.filter((l) => l.verdict == null).length;
  return {
    risk, label: s.label, definition: s.definition, as_of: now.toISOString().slice(0, 10),
    evidence_level: s.evidence_level, evidence_label: s.evidence_level === 'not_recorded' ? 'Not recorded' : RISK_EVIDENCE[s.evidence_level].label,
    evidence_definition: s.evidence_level === 'not_recorded' ? null : RISK_EVIDENCE[s.evidence_level].definition,
    potential, steps, gap, gap_waiting: !potential && !s.gap_ready,
    check: { links: s.links, checked: s.checked, error_rate: s.error_rate, unchecked_shown: awaiting },
    series,
  };
}

/** Public list: the live risk profiles only (what does not qualify is not shown). */
export async function profilesPublicList(db: Db) {
  const { statuses } = await profiles(db);
  return statuses.filter((s) => s.live).map((s) => ({ risk: s.risk, label: s.label, evidence_level: s.evidence_level, per_step: s.per_step, steps_with_records: s.steps_with_records }));
}

/** ts_points rows for the monthly count (kind b): per risk, its records per step and in total (kept links). */
export async function riskPoints(db: Db) {
  const { links } = await profiles(db);
  const kept = links.filter((l) => l.verdict !== 'wrong' && l.verdict !== 'unclear');
  const out: { measure: string; value: number }[] = [];
  for (const risk of RISK_CATEGORIES) {
    const mine = kept.filter((l) => l.risk === risk);
    out.push({ measure: measureOf(risk, 'total'), value: mine.length });
    for (const s of STEPS) out.push({ measure: measureOf(risk, s), value: mine.filter((l) => l.step === s).length });
  }
  return out;
}
export const riskMeasureLabel = (measure: string): string | null => {
  const m = /^rp_([a-z_]+)_(all|harm|thr|rules|appl|test|enf|rem)$/.exec(measure);
  if (!m || !RISK_LABELS[m[1]!]) return null;
  const step = Object.entries(STEP_SHORT).find(([, v]) => v === m[2])?.[0];
  return `${RISK_LABELS[m[1]!]}: ${step ? STEP_LABEL[step as Step] : 'records linked'}`;
};
export const STEP_LABEL: Record<Step, string> = {
  harm: 'documented cases', thresholds: 'risks stated by developers', rules: 'laws and standards', applied: 'rules in practice', testing: 'evaluations and audits',
  enforcement: 'enforcement and court actions', remedy: 'remedy routes',
};
/** The risk's monthly series (kind b, at least 3 points), from ts_points. */
async function overTime(db: Db, risk: string) {
  const rows = (await db.query<{ measure: string; period: string; value: string }>(`SELECT measure, period::text AS period, value::text AS value FROM ts_points
    WHERE dataset = 'risk-profiles' AND kind = 'b' AND breakdown = 'total' AND measure LIKE $1 ORDER BY measure, period`, [`rp_${risk}_%`])).rows;
  const g = new Map<string, { measure: string; label: string; points: { period: string; value: number }[] }>();
  for (const r of rows) {
    if (!g.has(r.measure)) g.set(r.measure, { measure: r.measure, label: riskMeasureLabel(r.measure) ?? r.measure, points: [] });
    g.get(r.measure)!.points.push({ period: r.period.slice(0, 7), value: Number(r.value) });
  }
  return [...g.values()].filter((s) => s.points.length >= 3);
}

export class LinkCheckError extends Error { constructor(public readonly field: string, m: string) { super(m); } }
/** Record a verdict on one link (a person, or the independent checker via the import). */
export async function recordCheck(db: Db, b: { risk: string; record_key: string; verdict: string; note?: string | null }, by: { name: string; kind: 'person' | 'independent_check'; staffId?: string | null }) {
  if (!RISK_CATEGORIES.includes(b.risk)) throw new LinkCheckError('risk', 'unknown risk category');
  if (!['ok', 'wrong', 'unclear'].includes(b.verdict)) throw new LinkCheckError('verdict', 'ok, wrong or unclear');
  const link = (await candidateLinks(db, b.risk)).find((l) => l.record_key === b.record_key);
  if (!link) throw new LinkCheckError('record_key', 'not a current link of this risk');
  const row = (await db.query<{ id: number }>(`INSERT INTO rp_link_checks (risk, record_key, step, verdict, note, checker, checker_kind, checked_by_staff) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id::int AS id`,
    [b.risk, b.record_key, link.step, b.verdict, b.note?.trim() || null, by.name, by.kind, by.staffId ?? null])).rows[0]!;
  return { id: row.id, step: link.step };
}

/** The checker's sample: at least 20% of each risk's links (spread over the steps) plus every link behind a gap figure. */
export async function checkSample(db: Db) {
  const { links } = await profiles(db);
  const out: Link[] = [];
  for (const risk of RISK_CATEGORIES) {
    const mine = links.filter((l) => l.risk === risk && l.verdict == null);
    if (!mine.length) continue;
    const gap = mine.filter((l) => ['harm', 'rules', 'enforcement', 'remedy'].includes(l.step));
    const need = Math.ceil(links.filter((l) => l.risk === risk).length * SAMPLE_SHARE);
    const rest = mine.filter((l) => !gap.includes(l)).sort((a, b) => a.record_key.localeCompare(b.record_key));
    // every nth record of each step, so the sample is spread and repeatable (no randomness)
    const chosen = [...gap];
    for (const s of STEPS) {
      const xs = rest.filter((l) => l.step === s);
      const k = Math.max(1, Math.ceil(xs.length * SAMPLE_SHARE));
      const every = Math.max(1, Math.floor(xs.length / k));
      for (let i = 0; i < xs.length && chosen.length < Math.max(need, gap.length + 1) + 50; i += every) chosen.push(xs[i]!);
    }
    out.push(...chosen);
  }
  return out;
}
