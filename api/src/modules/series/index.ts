// Monthly series of every database and observatory (Monday prompt of 7 Dec 2026, Phase 4 item 5; migration 380;
// docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §9; docs/HOW-MONTHLY-UPDATES-WORK.md).
//
// Two kinds, kept apart and labelled everywhere:
//   (a) "When it happened"  — counted by the date of the event AS THE SOURCE STATES IT (decision date, contract date …).
//       Can reach into past years, never estimated: a record without a stated date is not counted. Recounted in full at
//       every count, so a rejected (unpublished) record drops out at the next count.
//   (b) "What our record shows each month" — counted from the monthly snapshot (taken just before, same step). Starts at the
//       first snapshot, never backfilled; a month that has ended is never rewritten (database trigger, migration 380).
// Counted from PUBLISHED records only. Nothing here changes a record.
import type { Db } from '../../db.js';
import { OBSERVATORIES, placeOf } from '../datasets/grouping.js';
import { HEADLINE_LABELS, headlinePoints, numbersDef } from '../numbers/index.js';   // Phase 8 A4: headline figures of "In numbers"
import { riskMeasureLabel, riskPoints } from '../numbers/risk-profiles.js';          // Phase 8 A2: risk profiles over time

export type SeriesKind = 'a' | 'b';
export const KIND_LABEL: Record<SeriesKind, string> = { a: 'When it happened', b: 'What our record shows each month' };
export const KIND_NOTE: Record<SeriesKind, string> = {
  a: 'Counted by the date the official source gives for the event. Records without a stated date are not counted. Recounted every month from published records, so a record withdrawn after review drops out.',
  b: 'Counted from our published records at each monthly snapshot. Starts with the first snapshot and is never backfilled; a past month keeps the count it had.',
};
/** The minimum number of monthly points before a public "Over time" chart is shown (rule: only show what operates). */
export const MIN_POINTS = 3;

/** A month from a text date 'YYYY-MM…' (never a year alone: a year is not a month, so it is not counted). */
// A month only from a date the source states in full (YYYY-MM, month 01-12): "1997-00" and similar are not counted.
const month = (e: string) => `(CASE WHEN (${e})::text ~ '^[12]\\d{3}-(0[1-9]|1[0-2])' THEN (substr((${e})::text, 1, 7) || '-01')::date END)`;
const NR = (e: string) => `coalesce(nullif(btrim(${e}::text), ''), 'not recorded')`;

interface Dim { name: string; expr: string; join?: string }
export interface MeasureDef {
  measure: string; label: string; kind: SeriesKind;
  /** FROM … WHERE …, published records only, aliases as used by `period`, dims and value */
  from: string;
  /** kind a: the month expression (NULL rows are not counted) */
  period?: string;
  dims: Dim[];
  /** count by default */
  value?: string;
  /** the unit of each row; for amounts, the currency (then there is no total: amounts in different currencies are never added) */
  unit?: string;
  noTotal?: boolean;
}
export interface SeriesDef {
  key: string; name: string; type: 'database' | 'observatory' | 'part';
  /** ds_datasets ids behind it (for "is it public", snapshots, notes) */
  members: string[];
  /** hidden until its feature goes live (the API answers 404 while every member is non-public) */
  hiddenUntilPublic?: boolean;
  measures: MeasureDef[];
  /** why something the prompt names is not counted (shown in admin) */
  notCounted?: string[];
}

const OBS = (ds: string, table: string) => `FROM obs_records o JOIN ${table} x ON x.id = o.id WHERE o.dataset = '${ds}' AND o.state = 'published'`;
const country = (e = 'o.country'): Dim => ({ name: 'country', expr: NR(e) });

export const SERIES: readonly SeriesDef[] = [
  { key: 'law-and-standards', name: 'AI Law & Standards Database', type: 'database', members: ['law-and-standards'], measures: [
    { measure: 'laws_adopted', label: 'Laws and standards adopted', kind: 'a', from: `FROM intel_records r WHERE r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`, period: month('r.adopted_on'), dims: [country('r.country')] },
    { measure: 'laws_in_force', label: 'Laws and standards entering into force', kind: 'a', from: `FROM intel_records r WHERE r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`, period: month('r.in_force_on'), dims: [country('r.country')] },
    { measure: 'records', label: 'Published records', kind: 'b', from: `FROM intel_records r WHERE r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`, dims: [country('r.country'), { name: 'status', expr: NR('r.status') }] },
    // Phase 10 B (Monday prompt, 7 Dec 2026): bills step by step (migration 383; published, current versions only)
    { measure: 'bill_stage_dates', label: 'Bill stages reached (date of the step)', kind: 'a', from: `FROM p10_bill_steps s WHERE s.stage IS NOT NULL`, period: month('s.stage_date'),
      dims: [{ name: 'stage', expr: NR('s.stage') }, { name: 'jurisdiction', expr: NR('s.jurisdiction') }] },
    { measure: 'bills_by_stage', label: 'Bills by stage', kind: 'b', from: `FROM p10_bills b WHERE b.stage IS NOT NULL`, dims: [{ name: 'stage', expr: NR('b.stage') }, { name: 'jurisdiction', expr: NR('b.jurisdiction') }] },
  ] },
  { key: 'rules-in-practice', name: 'Rules in Practice Tracker', type: 'database', members: ['governance-implementation', 'standards-implementation', 'state-duties'],
    notCounted: ['Deadlines "met or missed": the duties on the state record the deadline, not yet whether it was met; only deadlines falling due are counted.'], measures: [
    { measure: 'deadlines_due', label: 'Deadlines on the state falling due', kind: 'a', from: `FROM sd_duties d WHERE d.state = 'published'`, period: month('d.deadline_on'), dims: [{ name: 'duty_type', expr: NR('d.duty_type') }] },
    { measure: 'regulators_designated', label: 'Competent authorities for AI designated in law', kind: 'a', from: `FROM gov_observations g WHERE g.review_state = 'confirmed' AND g.indicator_id = 'GOV-INS-01' AND g.value_code = 'yes'`, period: month('g.value_date'), dims: [country('g.jurisdiction')] },
    { measure: 'standards_effective', label: 'Standards adopted or recognised (effective date)', kind: 'a', from: OBS('standards-implementation', 'std_adoptions'), period: month('x.effective_on'), dims: [country(), { name: 'adoption_status', expr: NR('x.adoption_status') }] },
    { measure: 'designated_jurisdictions', label: 'Jurisdictions with a competent authority designated in law', kind: 'b', from: `FROM gov_observations g WHERE g.review_state = 'confirmed' AND g.indicator_id = 'GOV-INS-01' AND g.value_code = 'yes'`, value: 'count(DISTINCT g.jurisdiction)', dims: [] },
    { measure: 'standards_adoptions', label: 'Standards adoptions recorded', kind: 'b', from: OBS('standards-implementation', 'std_adoptions'), dims: [{ name: 'adoption_status', expr: NR('x.adoption_status') }] },
    { measure: 'duties', label: 'Duties on the state recorded', kind: 'b', from: `FROM sd_duties d WHERE d.state = 'published'`, dims: [{ name: 'duty_type', expr: NR('d.duty_type') }] },
  ] },
  { key: 'algorithm-register', name: 'Global Algorithm Register', type: 'database', members: ['algorithm-register', 'impact-assessments'], measures: [
    { measure: 'systems_started', label: 'Systems put into use (start date stated by the register)', kind: 'a', from: `FROM algo_systems r WHERE r.hidden_at IS NULL AND r.withdrawn_at IS NULL`, period: month('r.start_date'), dims: [country('r.jurisdiction'), { name: 'sector', expr: NR('r.policy_area') }] },
    { measure: 'assessments_published', label: 'Impact assessments published', kind: 'a', from: OBS('impact-assessments', 'ia_assessments'), period: month('x.published_on'), dims: [country()] },
    { measure: 'systems_listed', label: 'Systems listed', kind: 'b', from: `FROM algo_systems r WHERE r.hidden_at IS NULL AND r.withdrawn_at IS NULL`, dims: [country('r.jurisdiction'), { name: 'sector', expr: NR('r.policy_area') }] },
    { measure: 'systems_withdrawn', label: 'Systems withdrawn by their register', kind: 'b', from: `FROM algo_systems r WHERE r.hidden_at IS NULL AND r.withdrawn_at IS NOT NULL`, dims: [country('r.jurisdiction')] },
  ] },
  { key: 'evaluations', name: 'AI Evaluation & Audit Database', type: 'database', members: ['evaluations'], measures: [
    { measure: 'evaluations_published', label: 'Evaluations published', kind: 'a', from: OBS('evaluations', 'evo_evaluations'), period: month('x.published_on'), dims: [{ name: 'type', expr: NR('x.evaluation_type') }] },
    { measure: 'evaluations', label: 'Evaluations recorded', kind: 'b', from: OBS('evaluations', 'evo_evaluations'), dims: [{ name: 'type', expr: NR('x.evaluation_type') }] },
  ] },
  { key: 'incident-map', name: 'AI Incident Map', type: 'database', members: ['incident-map'], measures: [
    { measure: 'cases', label: 'Documented cases', kind: 'a', from: `FROM im_cases c WHERE c.state = 'published' AND c.merged_into IS NULL`, period: month('coalesce(c.date_key, c.date_start)'),
      dims: [{ name: 'sector', expr: NR('c.sector') }, { name: 'harm_type', expr: NR('h.v'), join: 'CROSS JOIN LATERAL unnest(c.harm_types) AS h(v)' }] },
    { measure: 'cases_recorded', label: 'Cases recorded', kind: 'b', from: `FROM im_cases c WHERE c.state = 'published' AND c.merged_into IS NULL`, dims: [{ name: 'sector', expr: NR('c.sector') }] },
  ] },
  { key: 'bias-registry', name: 'aipolicy Bias Registry', type: 'database', members: ['bias-registry'], hiddenUntilPublic: true, measures: [],
    notCounted: ['Not counted: the Bias Registry is hidden until it operates, and its statistics count reviewed reports only (anonymous counts with a cell minimum).'] },
  { key: 'enforcement', name: 'AI Enforcement & Litigation Tracker', type: 'database', members: ['enforcement'], measures: [
    { measure: 'decisions', label: 'Decisions', kind: 'a', from: OBS('enforcement', 'enf_actions'), period: month('x.decided_on'),
      dims: [country(), { name: 'authority_type', expr: NR('x.action_type') }, { name: 'outcome', expr: NR('coalesce(x.final_status, x.procedural_status)') }] },
    { measure: 'fines', label: 'Decisions with a fine', kind: 'a', from: `${OBS('enforcement', 'enf_actions')} AND x.sanction_amount > 0`, period: month('x.decided_on'), dims: [country()] },
    { measure: 'fines_amount', label: 'Fines (amount as stated)', kind: 'a', from: `${OBS('enforcement', 'enf_actions')} AND x.sanction_amount > 0 AND x.sanction_currency ~ '^[A-Z]{3}$'`, period: month('x.decided_on'),
      value: 'sum(x.sanction_amount)', unit: 'x.sanction_currency', noTotal: true, dims: [{ name: 'currency', expr: 'x.sanction_currency' }] },
    { measure: 'actions', label: 'Actions recorded', kind: 'b', from: OBS('enforcement', 'enf_actions'), dims: [country()] },
  ] },
  { key: 'accountability', name: 'AI Remedy Database', type: 'database', members: ['accountability'],
    notCounted: ['"When it happened" is not counted: remedy records state no single event date.'], measures: [
    { measure: 'remedies', label: 'Remedy routes by the outcome they can give', kind: 'b', from: OBS('accountability', 'acc_mechanisms'), dims: [{ name: 'remedy_type', expr: NR('t.v'), join: 'CROSS JOIN LATERAL unnest(x.remedy_types) AS t(v)' }] },
  ] },
  { key: 'where-to-turn', name: 'Where to turn', type: 'database', members: ['where-to-turn'], hiddenUntilPublic: true, measures: [
    { measure: 'routes', label: 'Routes', kind: 'b', from: OBS('where-to-turn', 'wtt_routes'), dims: [country()] },
  ] },
  { key: 'public-procurement', name: 'Public AI Procurement Database', type: 'database', members: ['public-procurement'], hiddenUntilPublic: true, measures: [
    { measure: 'contracts', label: 'Contracts and tenders', kind: 'a', from: OBS('public-procurement', 'ppr_contracts'), period: month('coalesce(x.award_date, x.notice_date)'), dims: [country()] },
    { measure: 'contract_value', label: 'Contract value (as stated)', kind: 'a', from: `${OBS('public-procurement', 'ppr_contracts')} AND x.value_amount > 0 AND x.value_currency IS NOT NULL`,
      period: month('coalesce(x.award_date, x.notice_date)'), value: 'sum(x.value_amount)', unit: 'x.value_currency', noTotal: true, dims: [{ name: 'currency', expr: 'x.value_currency' }] },
    { measure: 'contracts_recorded', label: 'Contracts and tenders recorded', kind: 'b', from: OBS('public-procurement', 'ppr_contracts'), dims: [country()] },
  ] },
  { key: 'commitments-tracker', name: 'Commitments Tracker', type: 'part', members: ['commitments-tracker'], hiddenUntilPublic: true, measures: [
    { measure: 'promises_made', label: 'Promises made (date of the instrument)', kind: 'a', from: OBS('commitments-tracker', 'ctr_promises'), period: month('x.instrument_date'), dims: [] },
    { measure: 'promises_by_status', label: 'Promises by status', kind: 'b', from: OBS('commitments-tracker', 'ctr_promises'), dims: [{ name: 'status', expr: NR('x.status') }] },
  ] },
  // The observatories: their records, per tracker, recorded monthly (kind b only: the trackers state no common event date).
  ...OBSERVATORIES.map((o): SeriesDef => ({ key: o.key, name: o.name, type: 'observatory', members: [o.row], measures: [] })),
  // Phase 8 A2 (Monday prompt, 7 Dec 2026): the risk profiles' records per chain step (kind b). Not public through
  // /v1/series: each risk page shows its own lines only while the page is live (modules/numbers/risk-profiles.ts).
  { key: 'risk-profiles', name: 'Risk profiles (AI Safety & Risk Observatory)', type: 'part', members: ['ai-safety-observatory'], measures: [] },
];
export const seriesDef = (key: string) => SERIES.find((s) => s.key === key) ?? null;

function selectRows(m: MeasureDef, periodParam: string): string {
  const per = m.kind === 'a' ? m.period! : periodParam;
  const value = m.value ?? 'count(*)';
  const unit = m.unit ?? `'records'`;
  const parts: string[] = [];
  if (!m.noTotal) parts.push(`SELECT ${per} AS period, 'total' AS bd, '' AS bv, ${value} AS value, ${unit} AS unit ${m.from} GROUP BY 1, 5`);
  for (const d of m.dims) {
    const from = d.join ? m.from.replace(/\bWHERE\b/, `${d.join} WHERE`) : m.from;
    parts.push(`SELECT ${per} AS period, '${d.name}' AS bd, ${d.expr} AS bv, ${value} AS value, ${unit} AS unit ${from} GROUP BY 1, 3, 5`);
  }
  return `SELECT * FROM (${parts.join(' UNION ALL ')}) q WHERE q.period IS NOT NULL AND q.value IS NOT NULL`;
}

const has = async (db: Db, t: string) => (await db.query<{ t: string | null }>(`SELECT to_regclass($1)::text AS t`, [t])).rows[0]?.t != null;
const thisMonth = (now: Date) => `${now.toISOString().slice(0, 7)}-01`;

/** The snapshot id kind (b) points are counted with: the latest snapshot version of each member dataset. */
async function snapshotIdOf(db: Db, def: SeriesDef, run: number | null, now: Date): Promise<string> {
  const rows = (await db.query<{ dataset: string; version: string }>(`SELECT DISTINCT ON (dataset) dataset, version FROM ds_snapshots WHERE dataset = ANY($1::text[]) ORDER BY dataset, created_at DESC`, [def.members])).rows;
  return rows.length ? rows.map((r) => `${r.dataset}@${r.version}`).join(',') : `count@${now.toISOString().slice(0, 10)}${run ? `:run-${run}` : ''}`;
}

export interface CountResult { key: string; a: number; b: number; skipped?: string }

/**
 * Count the series. kinds: which kinds to write (the monthly step writes both after the snapshots; an approval writes b).
 * Kind a of a dataset is replaced as a whole; kind b writes the current month only (a past month is frozen).
 */
export async function countSeries(db: Db, o: { runId?: number | null; now?: Date; kinds?: SeriesKind[]; keys?: string[] } = {}): Promise<CountResult[]> {
  const now = o.now ?? new Date();
  const kinds = o.kinds ?? ['a', 'b'];
  const period = thisMonth(now);
  const out: CountResult[] = [];
  for (const def of SERIES) {
    if (o.keys && !o.keys.includes(def.key)) continue;
    const r: CountResult = { key: def.key, a: 0, b: 0 };
    if (def.notCounted && !def.measures.length && def.type !== 'observatory') { r.skipped = def.notCounted.join(' '); out.push(r); continue; }
    const snap = kinds.includes('b') ? await snapshotIdOf(db, def, o.runId ?? null, now) : null;
    await db.transaction(async (tx) => {
      if (kinds.includes('a') && def.measures.some((m) => m.kind === 'a')) await tx.query(`DELETE FROM ts_points WHERE dataset = $1 AND kind = 'a'`, [def.key]);
      const write = async (m: { measure: string; kind: SeriesKind }, rows: { period: string; bd: string; bv: string; value: string | number; unit: string }[]) => {
        for (const x of rows) {
          const p = typeof x.period === 'string' ? x.period.slice(0, 10) : new Date(x.period as unknown as string).toISOString().slice(0, 10);
          // "When it happened" never counts a month that has not come yet (a law entering into force next year is scheduled, not happened)
          if (m.kind === 'a' && p > period) continue;
          await tx.query(`INSERT INTO ts_points (dataset, measure, breakdown, breakdown_value, period, value, unit, kind, snapshot_id, run_id) VALUES ($1,$2,$3,$4,$5::date,$6,$7,$8,$9,$10)
            ON CONFLICT (dataset, measure, breakdown, breakdown_value, period, kind) DO UPDATE SET value = EXCLUDED.value, unit = EXCLUDED.unit, snapshot_id = EXCLUDED.snapshot_id, run_id = EXCLUDED.run_id, counted_at = now()
              WHERE ts_points.kind = 'a' OR ts_points.period >= date_trunc('month', now())::date`,
            [def.key, m.measure, x.bd, String(x.bv).slice(0, 200), p, Number(x.value), x.unit, m.kind, m.kind === 'b' ? snap : null, o.runId ?? null]);
          if (m.kind === 'a') r.a++; else r.b++;
        }
      };
      for (const m of def.measures) {
        if (!kinds.includes(m.kind)) continue;
        const tables = [...m.from.matchAll(/\b(?:FROM|JOIN)\s+([a-z_]+)\s/g)].map((x) => x[1]!);
        let ok = true;
        for (const t of tables) if (!(await has(tx, t))) ok = false;
        if (!ok) continue;
        await write(m, (await tx.query<any>(selectRows(m, `$1::date`), m.kind === 'b' ? [period] : [])).rows);
      }
      // Phase 8 A4: every headline figure of the key's "In numbers" block (measure n_<figure>, kind b, this month only)
      if (kinds.includes('b') && numbersDef(def.key)) {
        const pts = await headlinePoints(tx, def.key, now);
        for (const x of pts) await write({ measure: x.measure, kind: 'b' }, [{ period, bd: 'total', bv: '', value: x.value, unit: x.unit }]);
      }
      if (kinds.includes('b') && def.key === 'risk-profiles' && (await has(tx, 'rp_link_checks'))) {
        for (const x of await riskPoints(tx)) await write({ measure: x.measure, kind: 'b' }, [{ period, bd: 'total', bv: '', value: x.value, unit: 'records' }]);
      }
      if (def.type === 'observatory' && kinds.includes('b')) {
        // the observatory's own records, per tracker dataset (published only), placed as the public pages place them
        const rows = (await tx.query<{ dataset: string; n: number }>(`SELECT dataset, count(*)::int AS n FROM obs_records WHERE state = 'published' GROUP BY 1`)).rows
          .filter((x) => x.dataset !== 'observatory-developments' && placeOf(x.dataset) === def.key);
        if (rows.length) {
          const total = rows.reduce((n, x) => n + x.n, 0);
          await write({ measure: 'records', kind: 'b' }, [{ period, bd: 'total', bv: '', value: total, unit: 'records' }, ...rows.map((x) => ({ period, bd: 'tracker', bv: x.dataset, value: x.n, unit: 'records' }))]);
        }
      }
    });
    out.push(r);
  }
  return out;
}

export interface SeriesPoint { period: string; value: number }
export interface SeriesOut {
  measure: string; label: string; kind: SeriesKind; kind_label: string; kind_note: string; unit: string; breakdown: string; breakdown_value: string;
  points: SeriesPoint[]; months: number; shown: boolean;
}

/** The series of one key. `publicOnly`: the totals (and per-currency amounts) with at least MIN_POINTS months only. */
export async function readSeries(db: Db, key: string, o: { publicOnly?: boolean; breakdowns?: boolean } = {}) {
  const def = seriesDef(key);
  if (!def) return null;
  const rows = (await db.query<{ measure: string; breakdown: string; breakdown_value: string; period: string; value: string; unit: string; kind: SeriesKind }>(
    `SELECT measure, breakdown, breakdown_value, period::text AS period, value::text AS value, unit, kind FROM ts_points WHERE dataset = $1 ${o.breakdowns ? '' : `AND (breakdown = 'total' OR breakdown = 'currency')`} ORDER BY measure, kind, breakdown, breakdown_value, period`, [key])).rows;
  const groups = new Map<string, SeriesOut>();
  const label = (m: string) => def.measures.find((x) => x.measure === m)?.label ?? HEADLINE_LABELS[key]?.[m.slice(2)] ?? riskMeasureLabel(m) ?? (m === 'records' ? 'Published records, per tracker' : m);
  for (const r of rows) {
    const k = `${r.measure}|${r.kind}|${r.breakdown}|${r.breakdown_value}`;
    let g = groups.get(k);
    if (!g) groups.set(k, g = { measure: r.measure, label: label(r.measure), kind: r.kind, kind_label: KIND_LABEL[r.kind], kind_note: KIND_NOTE[r.kind], unit: r.unit, breakdown: r.breakdown, breakdown_value: r.breakdown_value, points: [], months: 0, shown: false });
    g.points.push({ period: r.period.slice(0, 7), value: Number(r.value) });
  }
  const series = [...groups.values()].map((g) => ({ ...g, months: g.points.length, shown: g.points.length >= MIN_POINTS }));
  const notes = await correctionNotes(db, def);
  return { key: def.key, name: def.name, type: def.type, min_points: MIN_POINTS, series: o.publicOnly ? series.filter((s) => s.shown) : series, notes, not_counted: def.notCounted ?? [] };
}

/** Kind (b) is never rewritten: a record unpublished after review is noted, the earlier months keep their counts. */
async function correctionNotes(db: Db, def: SeriesDef) {
  const sources = def.type === 'observatory'
    ? (await db.query<{ dataset: string }>(`SELECT DISTINCT dataset FROM obs_records`)).rows.map((r) => r.dataset).filter((d) => placeOf(d) === def.key)
    : [...def.members];
  const rows = (await db.query<{ month: string; n: number }>(`SELECT to_char(date_trunc('month', unpublished_at), 'YYYY-MM') AS month, count(*)::int AS n FROM ts_notes WHERE source_dataset = ANY($1::text[]) GROUP BY 1 ORDER BY 1`, [sources])).rows;
  return rows.map((r) => ({ month: r.month, withdrawn: r.n, text: `${r.n} ${r.n === 1 ? 'record' : 'records'} counted in earlier months ${r.n === 1 ? 'was' : 'were'} withdrawn after review in ${r.month}. "When it happened" no longer counts ${r.n === 1 ? 'it' : 'them'}; the monthly record keeps the earlier counts as they were.` }));
}

/** Is a key's series public? Hidden until its database is listed (the three new ones), never for the Bias Registry. */
export async function seriesPublic(db: Db, key: string): Promise<boolean> {
  const def = seriesDef(key);
  if (!def) return false;
  if (def.key === 'bias-registry') return false;
  if (def.key === 'risk-profiles') return false;   // shown per live risk page only (Phase 8 A2)
  if (!def.hiddenUntilPublic) return true;
  return (await db.query(`SELECT 1 FROM ds_datasets WHERE id = ANY($1::text[]) AND public`, [def.members])).rows.length > 0;
}

/** Admin: every key, its total per measure for this month and last month (kind b) or the latest two months (kind a). */
export async function seriesOverview(db: Db, now = new Date()) {
  const cur = thisMonth(now);
  const prevD = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const prev = prevD.toISOString().slice(0, 10);
  const rows = (await db.query<{ dataset: string; measure: string; kind: SeriesKind; unit: string; bv: string; period: string; value: string }>(
    `SELECT dataset, measure, kind, unit, breakdown_value AS bv, period::text AS period, value::text AS value FROM ts_points WHERE (breakdown = 'total' OR breakdown = 'currency') AND period IN ($1::date, $2::date)`, [cur, prev])).rows;
  const months = (await db.query<{ dataset: string; measure: string; kind: SeriesKind; n: number }>(`SELECT dataset, measure, kind, count(DISTINCT period)::int AS n FROM ts_points WHERE breakdown IN ('total','currency') GROUP BY 1, 2, 3`)).rows;
  return SERIES.map((def) => ({
    key: def.key, name: def.name, type: def.type, not_counted: def.notCounted ?? [],
    measures: [...new Set([...def.measures.map((m) => `${m.measure}|${m.kind}`), ...(def.type === 'observatory' ? ['records|b'] : [])])].map((mk) => {
      const [measure, kind] = mk.split('|') as [string, SeriesKind];
      const pick = (p: string) => rows.filter((r) => r.dataset === def.key && r.measure === measure && r.kind === kind && r.period.startsWith(p.slice(0, 7)));
      const sum = (xs: typeof rows) => (xs.length ? xs.reduce((n, x) => n + Number(x.value), 0) : null);
      const c = pick(cur), p = pick(prev);
      const perUnit = c.some((x) => x.unit !== 'records') || p.some((x) => x.unit !== 'records');
      return { measure, kind, kind_label: KIND_LABEL[kind], label: def.measures.find((m) => m.measure === measure)?.label ?? HEADLINE_LABELS[def.key]?.[measure.slice(2)] ?? 'Published records, per tracker',
        this_month: perUnit ? null : sum(c), last_month: perUnit ? null : sum(p), per_currency: perUnit ? { this_month: Object.fromEntries(c.map((x) => [x.bv, Number(x.value)])), last_month: Object.fromEntries(p.map((x) => [x.bv, Number(x.value)])) } : null,
        months: months.find((x) => x.dataset === def.key && x.measure === measure && x.kind === kind)?.n ?? 0 };
    }),
  }));
}

/** CSV of one key's public series (totals and per-currency amounts): one line per series and month. */
export function seriesCsv(s: NonNullable<Awaited<ReturnType<typeof readSeries>>>): string {
  const esc = (v: unknown) => { const t = String(v ?? ''); return /[",\n\r]/.test(t) || /^[=+\-@]/.test(t) ? `"${t.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : t; };
  const lines = ['dataset,measure,label,kind,kind_label,unit,month,value'];
  for (const x of s.series) for (const p of x.points) lines.push([s.key, x.measure, x.label, x.kind, x.kind_label, x.breakdown === 'currency' ? x.breakdown_value : x.unit, p.period, p.value].map(esc).join(','));
  return lines.join('\n') + '\n';
}

/** Rules in Practice and Commitments: the dated status history of one item (public: published items, public status only). */
export async function statusHistory(db: Db, dataset: string, id: string) {
  if (dataset === 'commitments-tracker') {
    if (!(await db.query(`SELECT 1 FROM obs_records WHERE id = $1 AND dataset = 'commitments-tracker' AND state = 'published'`, [id])).rows.length) return null;
    const rows = (await db.query<any>(`SELECT status, changed_at FROM ctr_status_history WHERE promise_id = $1 ORDER BY id`, [id])).rows;
    // the PUBLIC status only (a "not kept" not yet accepted shows as "not yet assessed"); repeated public statuses collapse
    const out: { status: string; at: string }[] = [];
    for (const r of rows) if (out[out.length - 1]?.status !== r.status) out.push({ status: r.status, at: new Date(r.changed_at).toISOString() });
    return { dataset, id, items: out };
  }
  if (dataset === 'standards-implementation') {
    if (!(await db.query(`SELECT 1 FROM obs_records WHERE id = $1 AND dataset = 'standards-implementation' AND state = 'published'`, [id])).rows.length) return null;
  } else if (dataset !== 'governance-implementation') return null;
  const rows = (await db.query<any>(`SELECT from_status, to_status, evidence_url, evidence_date, changed_at FROM rip_status_history WHERE dataset = $1 AND record_id = $2 ORDER BY id`, [dataset, id])).rows;
  if (dataset === 'governance-implementation' && !rows.length) return null;
  return { dataset, id, items: rows.map((r: any) => ({ from: r.from_status, status: r.to_status, evidence_url: r.evidence_url, evidence_date: r.evidence_date, at: new Date(r.changed_at).toISOString() })) };
}
