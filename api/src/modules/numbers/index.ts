// "In numbers" (Monday prompt of 7 Dec 2026, Phase 8 A; docs/IN-NUMBERS.md): the 3–6 figures and 2–4 charts that answer
// each database's and observatory's key question, computed from the PUBLISHED records by the API at the moment of the
// request. Nothing is typed in, nothing is sample data, nothing is estimated.
//
// Honesty rules (binding, Phase 8 A2):
//   * every figure says what it counts and the data date ("Records in our database, as of …"); counts describe our record,
//     never the world;
//   * a percentage only when its base is at least MIN_BASE (20) records; below that the counts ("7 of 12"); the base is
//     always returned (n);
//   * money in the original currency only (never converted or added across currencies);
//   * records "published, awaiting review" (decision P) are counted, and the block says so where they are more than 10%
//     of the base;
//   * where a field cannot be counted honestly it is not counted, and `not_counted` says why;
//   * "complete back to <date>" (Phase 3, Honest charts) is returned with every block whose research has a stored date,
//     and a counts-by-year chart says when no date is recorded yet.
// Shared module (R4): reads the dataset tables in SQL only; labels of codes are added by the route (routes/numbers.ts).
import type { Db } from '../../db.js';
import { OBSERVATORIES } from '../datasets/grouping.js';
import { drawSql, lensSql } from '../observatories/draws.js';
import { TOPIC_INDEX, type ObservatoryKey } from '../observatories/taxonomy.js';

export const MIN_BASE = 20;
/** Share of "published, awaiting review" above which the block says so (decision P). */
export const AWAITING_NOTE_SHARE = 0.1;

export interface Figure {
  id: string; label: string;
  kind: 'count' | 'share' | 'median' | 'max' | 'sum';
  value: number | null;
  /** share: the numerator and the base; pct only when base >= MIN_BASE */
  n?: number; base?: number; pct?: number | null;
  unit: string; currency?: string;
  /** a headline figure is written to ts_points by the monthly update (measure n_<id>, kind b) */
  headline?: boolean;
  note?: string;
}
export interface ChartRow { code: string; n: number; label?: string; extra?: Record<string, number | string | null> }
export interface Chart {
  id: string; title: string; form: 'bars' | 'years' | 'seg' | 'table';
  unit: string; rows: ChartRow[]; base: number;
  /** percentages may be shown (base >= MIN_BASE and the rows are parts of one whole) */
  percent: boolean;
  /** records left out of a counts-by-year chart because the source states no year */
  undated?: number;
  /** table form: the extra columns, in order */
  columns?: { key: string; label: string }[];
  /** a list field: one record can count in several rows, so the rows do not add up to the base */
  multi?: boolean;
  note?: string;
}
export interface NumbersBlock {
  key: string; name: string; as_of: string;
  base: { label: string; records: number; awaiting_review: number | null; awaiting_share: number | null; awaiting_note: boolean };
  complete_back_to: { date: string | null; research_key: string | null } | null;
  figures: Figure[]; charts: Chart[]; not_counted: string[];
}

// ------------------------------------------------------------------ helpers
const YEAR = (e: string) => `(CASE WHEN (${e})::text ~ '^[12][0-9]{3}' THEN substr((${e})::text, 1, 4)::int END)`;
const NR = (e: string) => `coalesce(nullif(btrim((${e})::text), ''), 'not_recorded')`;
const has = async (db: Db, t: string) => (await db.query<{ t: string | null }>(`SELECT to_regclass($1)::text AS t`, [t])).rows[0]?.t != null;
async function one(db: Db, sql: string, params: unknown[] = []): Promise<number> {
  const r = (await db.query<{ n: string | number | null }>(sql, params)).rows[0];
  return r?.n == null ? 0 : Number(r.n);
}
async function grouped(db: Db, sql: string, params: unknown[] = []): Promise<ChartRow[]> {
  return (await db.query<{ code: string | number | null; n: string | number }>(sql, params)).rows.map((r) => ({ code: String(r.code ?? 'not_recorded'), n: Number(r.n) }));
}
export const pctOf = (n: number, base: number) => (base >= MIN_BASE ? Math.floor((n / base) * 100 + 0.5) : null);
const count = (id: string, label: string, value: number, o: Partial<Figure> = {}): Figure => ({ id, label, kind: 'count', value, unit: 'records', ...o });
const share = (id: string, label: string, n: number, base: number, o: Partial<Figure> = {}): Figure => ({ id, label, kind: 'share', value: n, n, base, pct: pctOf(n, base), unit: 'records', ...o });
/** A counts-by-year chart: rows per year (ascending), the undated count kept apart. */
async function years(db: Db, id: string, title: string, from: string, dateExpr: string, unit = 'records', note?: string): Promise<Chart> {
  const rows = await grouped(db, `SELECT ${YEAR(dateExpr)} AS code, count(*) AS n ${from} GROUP BY 1 ORDER BY 1`);
  const dated = rows.filter((r) => r.code !== 'not_recorded');
  const undated = rows.find((r) => r.code === 'not_recorded')?.n ?? 0;
  return { id, title, form: 'years', unit, rows: dated, base: dated.reduce((a, r) => a + r.n, 0) + undated, undated, percent: false, ...(note ? { note } : {}) };
}
async function bars(db: Db, id: string, title: string, from: string, expr: string, o: Partial<Chart> & { join?: string } = {}): Promise<Chart> {
  const f = o.join ? from.replace(/\bWHERE\b/, `${o.join} WHERE`) : from;
  const rows = await grouped(db, `SELECT ${NR(expr)} AS code, count(*) AS n ${f} GROUP BY 1 ORDER BY 2 DESC, 1`);
  const base = o.base ?? rows.reduce((a, r) => a + r.n, 0);
  const { join: _j, ...rest } = o;
  return { id, title, form: 'bars', unit: 'records', rows, base, percent: !o.multi && base >= MIN_BASE, ...rest, ...(o.multi ? { percent: false } : {}) };
}
function seg(id: string, title: string, order: string[], rows: ChartRow[], o: Partial<Chart> = {}): Chart {
  const by = new Map(rows.map((r) => [r.code, r.n]));
  const extra = rows.filter((r) => !order.includes(r.code));
  const out = [...order.map((c) => ({ code: c, n: by.get(c) ?? 0 })), ...extra];
  const base = out.reduce((a, r) => a + r.n, 0);
  return { id, title, form: 'seg', unit: 'records', rows: out, base, percent: base >= MIN_BASE, ...o };
}
const today = (now: Date) => now.toISOString().slice(0, 10);

/** "complete back to <date>" per research dataset (settings research.complete_back_to; written by the research import). */
export async function completeBackTo(db: Db): Promise<Record<string, string>> {
  const v = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'research.complete_back_to'`)).rows[0]?.value;
  const o = typeof v === 'string' ? JSON.parse(v) : v ?? {};
  return Object.fromEntries(Object.entries(o).filter(([, x]: any) => x && typeof x.date === 'string').map(([k, x]: any) => [k, x.date]));
}
/** The research dataset name behind a numbers key (Phase 3 import names). */
export const RESEARCH_KEY: Record<string, string> = {
  'law-and-standards': 'law-standards', 'rules-in-practice': 'rules-in-practice', 'algorithm-register': 'algorithm-register', evaluations: 'evaluation-audit',
  'incident-map': 'incidents', enforcement: 'enforcement', accountability: 'remedy',
  'frontier-ai-commitments': 'observatories', 'policy-pipeline': 'observatories', 'safety-risk': 'observatories', 'ai-society': 'observatories',
};

// ------------------------------------------------------------------ the record sets (published only)
export const SETS = {
  law: `FROM intel_records r WHERE r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`,
  lawAwaiting: `EXISTS (SELECT 1 FROM law_reviews lr WHERE lr.record_id = r.id AND lr.state <> 'reviewed')`,
  duties: `FROM sd_duties d WHERE d.state = 'published'`,
  delivery: `FROM sd_delivery v JOIN sd_duties d ON d.id = v.duty_id WHERE v.state = 'published' AND d.state = 'published'`,
  algo: `FROM algo_systems a WHERE a.hidden_at IS NULL AND a.withdrawn_at IS NULL`,
  incidents: `FROM im_cases c WHERE c.state = 'published' AND c.merged_into IS NULL`,
  obs: (ds: string, table: string) => `FROM obs_records o JOIN ${table} x ON x.id = o.id WHERE o.dataset = '${ds}' AND o.state = 'published'`,
  obsAwaiting: `o.approval_basis = 'owner_decision'`,
} as const;

/** The legal status groups of AI Law & Standards (intel/taxonomy.ts LEGAL_STATUSES `group`; a test keeps them equal). */
export const LAW_STATUS_GROUPS: Record<'proposed' | 'adopted' | 'in_force' | 'ended', string[]> = {
  proposed: ['announced', 'under_consultation', 'drafted', 'introduced', 'under_review'],
  adopted: ['adopted', 'published'],
  in_force: ['in_force', 'partially_applicable', 'fully_applicable', 'amended'],
  ended: ['repealed', 'withdrawn', 'superseded', 'vetoed', 'rejected', 'lapsed'],
};
/** The seven bill stages of Phase 10 B, in order (debates/index.ts STAGES; a test keeps them equal). */
export const BILL_STAGES = ['introduced', 'in_committee', 'passed_first_chamber', 'passed_second_chamber', 'final_text_agreed', 'signed_or_enacted', 'in_force'];
const BILL_STAGE_LABELS: Record<string, string> = { introduced: 'Introduced', in_committee: 'In committee', passed_first_chamber: 'Passed the first chamber',
  passed_second_chamber: 'Passed the second chamber', final_text_agreed: 'Final text agreed', signed_or_enacted: 'Signed or enacted', in_force: 'In force' };
const inList = (xs: string[]) => `(${xs.map((x) => `'${x}'`).join(',')})`;
const LAW_GROUP = `(CASE ${Object.entries(LAW_STATUS_GROUPS).map(([g, xs]) => `WHEN r.status IN ${inList(xs)} THEN '${g}'`).join(' ')} ELSE 'not_recorded' END)`;
/** An evaluation "with published results" (the database's own rule, evaluations/definition.ts hasResult). */
export const EVAL_HAS_RESULT = `(coalesce(btrim(x.outcome_stated), '') <> '' OR x.results_status = 'stated' OR x.findings_status = 'stated')`;
/** The PUBLIC status of a Commitments promise: "not kept" shows as "not yet assessed" until the owner accepts it. */
export const CTR_PUBLIC_STATUS = `(CASE WHEN x.status = 'not_kept' AND x.not_kept_accepted_at IS NULL THEN 'not_yet_assessed' ELSE coalesce(x.status, 'not_yet_assessed') END)`;

type Def = { key: string; name: string; hidden?: boolean; compute: (db: Db, now: Date) => Promise<Omit<NumbersBlock, 'key' | 'name' | 'as_of' | 'complete_back_to'>> };

async function baseOf(db: Db, from: string, awaiting: string | null, label = 'Published records') {
  const r = (await db.query<{ n: number; a: number | null }>(`SELECT count(*)::int AS n, ${awaiting ? `count(*) FILTER (WHERE ${awaiting})::int` : 'NULL::int'} AS a ${from}`)).rows[0]!;
  const n = Number(r.n), a = r.a == null ? null : Number(r.a);
  const s = a == null || !n ? null : a / n;
  return { label, records: n, awaiting_review: a, awaiting_share: s == null ? null : Math.round(s * 1000) / 1000, awaiting_note: s != null && s > AWAITING_NOTE_SHARE };
}

// ------------------------------------------------------------------ the definitions
export const NUMBERS: readonly Def[] = [
  { key: 'law-and-standards', name: 'AI Law & Standards Database', async compute(db) {
    const L = SETS.law, legal = `${L} AND r.kind = 'legal'`;
    const base = await baseOf(db, L, SETS.lawAwaiting);
    const groups = await grouped(db, `SELECT ${LAW_GROUP} AS code, count(*) AS n ${legal} GROUP BY 1`);
    const g = (k: string) => groups.find((x) => x.code === k)?.n ?? 0;
    const figures: Figure[] = [
      count('records', 'Records in our database', base.records, { headline: true }),
      count('jurisdictions', 'Jurisdictions with at least one record', await one(db, `SELECT count(DISTINCT r.country) AS n ${L} AND r.country IS NOT NULL`), { unit: 'jurisdictions', headline: true }),
      count('laws_in_force', 'Laws in force', g('in_force'), { headline: true, note: 'Laws (legal instruments) whose recorded status is in force, partly or fully applicable, or amended.' }),
      count('laws_adopted', 'Laws adopted, not yet in force', g('adopted'), { headline: true }),
      count('laws_proposed', 'Laws proposed (announced to under review)', g('proposed'), { headline: true }),
    ];
    const charts: Chart[] = [
      seg('law_status', 'Laws by status', ['proposed', 'adopted', 'in_force', 'ended'], groups.filter((x) => x.code !== 'not_recorded').concat(groups.filter((x) => x.code === 'not_recorded'))),
      await years(db, 'laws_per_year', 'Laws adopted per year', legal, 'r.adopted_on'),
      await bars(db, 'records_by_region', 'Records by region', `FROM intel_records r LEFT JOIN countries k ON k.code = r.country WHERE r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`, 'k.region'),
    ];
    const notCounted: string[] = [];
    if (await has(db, 'lpm_cells')) {
      const lawsCoded = await one(db, `SELECT count(DISTINCT c.law_id) AS n FROM lpm_cells c WHERE c.state = 'published'`);
      if (lawsCoded > 0) {
        const rows = await grouped(db, `SELECT p.theme AS code, count(DISTINCT c.law_id) AS n FROM lpm_cells c JOIN lpm_provisions p ON p.key = c.provision_key AND p.codebook_version = c.codebook_version
          WHERE c.state = 'published' AND c.value IN ('present', 'partial') GROUP BY 1 ORDER BY 2 DESC, 1`);
        charts.push({ id: 'provisions_by_theme', title: 'Laws with provisions on each theme (provision matrix)', form: 'bars', unit: 'laws', rows, base: lawsCoded, percent: false, multi: true,
          note: `Of the ${lawsCoded} laws coded in the provision matrix: how many contain at least one provision of the theme, fully or partly. One law can count under several themes.` });
      } else notCounted.push('Provisions by topic: no law of the provision matrix is published yet.');
    }
    // Phase 10 B (prompt "In numbers": bills by stage and jurisdiction): the bills followed step by step, current
    // published version only, counted by the highest of the seven stages their checked steps reach.
    if (await has(db, 'p10_items')) {
      const B = `FROM p10_items b WHERE b.kind = 'bill' AND b.is_current AND b.state = 'published'`;
      const bills = await one(db, `SELECT count(*) AS n ${B}`);
      if (bills > 0) {
        const cells = (await db.query<{ j: string; s: string; n: number }>(
          `SELECT ${NR("b.data->>'jurisdiction'")} AS j, ${NR("b.data->>'stage_reached'")} AS s, count(*)::int AS n ${B} GROUP BY 1, 2 ORDER BY 1, 2`)).rows;
        const byJ = new Map<string, Record<string, number>>();
        for (const c of cells) { const m = byJ.get(c.j) ?? {}; m[c.s] = Number(c.n); byJ.set(c.j, m); }
        const stages = BILL_STAGES.filter((k) => cells.some((c) => c.s === k));
        if (cells.some((c) => c.s === 'not_recorded')) stages.push('not_recorded');
        figures.push(count('bills_followed', 'Bills followed step by step', bills, { unit: 'bills', headline: true }));
        charts.push({ id: 'bills_by_stage', title: 'Bills followed step by step, by stage reached and jurisdiction', form: 'table', unit: 'bills', base: bills, percent: false,
          rows: [...byJ.entries()].map(([j, m]) => ({ code: j, label: j, n: Object.values(m).reduce((a, x) => a + x, 0), extra: Object.fromEntries(stages.map((k) => [k, m[k] ?? 0])) }))
            .sort((a, b) => b.n - a.n || a.code.localeCompare(b.code)),
          columns: stages.map((k) => ({ key: k, label: BILL_STAGE_LABELS[k] ?? 'Stage not recorded' })),
          note: 'Each bill counts once, under the furthest of the seven stages its official record shows. Only the bills we follow step by step, not every bill.' });
      }
    }
    return { base, figures, charts, not_counted: notCounted };
  } },

  { key: 'rules-in-practice', name: 'Rules in Practice Tracker', async compute(db, now) {
    const base = await baseOf(db, SETS.duties, null, 'Duties on the state (published)');
    const delivery = await grouped(db, `SELECT v.status AS code, count(*) AS n ${SETS.delivery} GROUP BY 1`);
    const dn = delivery.reduce((a, r) => a + r.n, 0);
    const d = (k: string) => delivery.find((x) => x.code === k)?.n ?? 0;
    const assessed = dn - d('not_yet_due') - d('not_assessed');
    const figures: Figure[] = [
      count('duties', 'Duties on the state in our database', base.records, { headline: true }),
      count('delivery_checks', 'Delivery checks recorded (duty × jurisdiction or body)', dn, { headline: true }),
      share('done', 'Checks showing the duty done (on time or late)', d('done') + d('done_after_deadline'), assessed, { note: 'Base: checks with an assessed status (not "not yet due" and not "not assessed").' }),
      count('deadlines_ahead', 'Deadlines in the next 12 months', await one(db, `SELECT count(*) AS n ${SETS.duties} AND d.deadline_on ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND d.deadline_on::date BETWEEN $1::date AND ($1::date + interval '12 months')`, [today(now)]), { headline: true }),
    ];
    // Phase 8 B #7: with no confirmed observation of GOV-INS-01 at all, a 0 would be an empty field shown as a finding:
    // the figure is then not shown and is listed under "Not counted, and why".
    const insObs = await one(db, `SELECT count(*) AS n FROM gov_observations g WHERE g.review_state = 'confirmed' AND g.indicator_id = 'GOV-INS-01'`);
    if (insObs > 0) figures.push(count('designated', 'Jurisdictions with a competent authority for AI designated in law', await one(db, `SELECT count(DISTINCT g.jurisdiction) AS n FROM gov_observations g WHERE g.review_state = 'confirmed' AND g.indicator_id = 'GOV-INS-01' AND g.value_code = 'yes'`), { unit: 'jurisdictions', headline: true }));
    const charts: Chart[] = [
      seg('delivery_status', 'Delivery checks by status', ['done', 'done_after_deadline', 'partly', 'as_reported_by_commission', 'no_official_notice_found', 'not_yet_due', 'not_assessed'], delivery),
      await years(db, 'deadlines_per_year', 'Deadlines on the state falling due, per year', SETS.duties, 'd.deadline_on'),
      await bars(db, 'duties_by_type', 'Duties by kind', SETS.duties, 'd.duty_type'),
    ];
    return { base, figures, charts, not_counted: [
      ...(insObs > 0 ? [] : ['Jurisdictions with a competent authority for AI designated in law: no confirmed observation of this indicator is recorded yet, so a count would show an empty field as 0.']),
      '"Missed" is not counted as such: a check without an official notice says "no official notice found", which is not proof that a deadline was missed.',
      'Guidance issued per year: guidance is not recorded with a common date field yet.',
    ] };
  } },

  { key: 'algorithm-register', name: 'Global Algorithm Register', async compute(db) {
    const A = SETS.algo;
    const base = await baseOf(db, A, null, 'Systems listed (not withdrawn)');
    const ia = await one(db, `SELECT count(*) AS n ${A} AND a.impact_assessment = 'yes'`);
    const iaStated = await one(db, `SELECT count(*) AS n ${A} AND a.impact_assessment IN ('yes', 'no')`);
    const figures: Figure[] = [
      count('systems', 'Systems listed in our database', base.records, { headline: true }),
      count('jurisdictions', 'Jurisdictions with listed systems', await one(db, `SELECT count(DISTINCT a.jurisdiction) AS n ${A}`), { unit: 'jurisdictions', headline: true }),
      share('impact_assessment', 'Systems whose register states an impact assessment', ia, base.records, { note: `The register states "yes" for ${ia}, "no" for ${iaStated - ia}; the others do not say.` }),
      count('public_bodies', 'Public bodies named', await one(db, `SELECT count(DISTINCT a.jurisdiction || ':' || lower(a.public_body)) AS n ${A} AND coalesce(btrim(a.public_body), '') <> ''`), { unit: 'bodies' }),
    ];
    const charts: Chart[] = [
      await bars(db, 'by_policy_area', 'Systems by policy area', A, 'a.policy_area'),
      seg('by_level', 'Systems by level of government', ['national', 'regional', 'local', 'supranational', 'other_public'], await grouped(db, `SELECT ${NR('a.level')} AS code, count(*) AS n ${A} GROUP BY 1`)),
      await years(db, 'per_year', 'Systems put into use per year (start date stated by the register)', A, 'a.start_date'),
    ];
    return { base, figures, charts, not_counted: ['"Added per year" counts the start year the register states, not when we added the system.'] };
  } },

  { key: 'evaluations', name: 'AI Evaluation & Audit Database', async compute(db) {
    const E = SETS.obs('evaluations', 'evo_evaluations');
    const base = await baseOf(db, E, SETS.obsAwaiting);
    const figures: Figure[] = [
      count('evaluations', 'Evaluations and audits in our database', base.records, { headline: true }),
      share('with_results', 'With published results or findings', await one(db, `SELECT count(*) AS n ${E} AND ${EVAL_HAS_RESULT}`), base.records),
      share('independent', 'Carried out by an evaluator independent of the developer (as stated)', await one(db, `SELECT count(*) AS n ${E} AND x.independence = 'independent_stated'`), base.records),
    ];
    const charts: Chart[] = [
      await years(db, 'per_year', 'Evaluations published per year', E, 'x.published_on'),
      await bars(db, 'by_type', 'Evaluations by kind', E, 'x.evaluation_type'),
      await bars(db, 'by_category', 'Evaluations by main category', E, 'x.category'),
    ];
    return { base, figures, charts, not_counted: ['Findings by type: findings are recorded as text, not coded by type.'] };
  } },

  { key: 'incident-map', name: 'AI Incident Map', async compute(db) {
    const I = SETS.incidents;
    const base = await baseOf(db, I, null, 'Published cases');
    const figures: Figure[] = [
      count('cases', 'Documented cases in our database', base.records, { headline: true }),
      count('jurisdictions', 'Jurisdictions with a documented case', await one(db, `SELECT count(DISTINCT c.country) AS n ${I} AND c.country IS NOT NULL`), { unit: 'jurisdictions', headline: true }),
      share('established', 'Cases with an established outcome (court, regulator, official inquiry or the operator)', await one(db, `SELECT count(*) AS n ${I} AND c.status_group = 'established'`), base.records),
    ];
    const charts: Chart[] = [
      await bars(db, 'by_harm', 'Cases by type of harm', I, 'h.v', { join: 'CROSS JOIN LATERAL unnest(c.harm_types) AS h(v)', multi: true, base: base.records, note: 'One case can record several types of harm.' }),
      await bars(db, 'by_sector', 'Cases by sector', I, 'c.sector'),
      await years(db, 'per_year', 'Cases per year (year of the case)', I, 'c.year'),
      seg('by_status_group', 'Cases by legal status', ['established', 'alleged_or_pending', 'reported', 'not_upheld'], await grouped(db, `SELECT ${NR('c.status_group')} AS code, count(*) AS n ${I} GROUP BY 1`)),
    ];
    return { base, figures, charts, not_counted: [] };
  } },

  { key: 'enforcement', name: 'AI Enforcement & Litigation Tracker', async compute(db) {
    const E = SETS.obs('enforcement', 'enf_actions');
    const base = await baseOf(db, E, SETS.obsAwaiting);
    const fines = (await db.query<{ currency: string; n: number; median: string; max: string; sum: string }>(
      `SELECT x.sanction_currency AS currency, count(*)::int AS n, percentile_cont(0.5) WITHIN GROUP (ORDER BY x.sanction_amount)::text AS median, max(x.sanction_amount)::text AS max, sum(x.sanction_amount)::text AS sum
       ${E} AND x.sanction_amount > 0 AND x.sanction_currency ~ '^[A-Z]{3}$' GROUP BY 1 ORDER BY 2 DESC, 1`)).rows;
    const nFines = fines.reduce((a, f) => a + Number(f.n), 0);
    const figures: Figure[] = [
      count('actions', 'Decisions, judgments and open matters in our database', base.records, { headline: true }),
      count('jurisdictions', 'Jurisdictions with a recorded action', await one(db, `SELECT count(DISTINCT o.country) AS n ${E} AND o.country IS NOT NULL`), { unit: 'jurisdictions', headline: true }),
      count('decided', 'Decided (final or under appeal)', await one(db, `SELECT count(*) AS n ${E} AND x.procedural_status IN ('final_decision', 'under_appeal')`), { headline: true }),
      count('fines', 'Decisions with a fine', nFines, { headline: true }),
    ];
    const top = fines[0];
    if (top) {
      figures.push({ id: 'largest_fine', label: `Largest fine in ${top.currency}`, kind: 'max', value: Number(top.max), unit: top.currency, currency: top.currency, n: Number(top.n),
        note: 'In the currency the decision states; never converted.' });
    }
    const charts: Chart[] = [
      await years(db, 'per_year', 'Decisions and judgments per year (decision date)', E, 'x.decided_on'),
      await bars(db, 'by_jurisdiction', 'Actions by jurisdiction', E, 'o.country'),
      await bars(db, 'by_outcome', 'Actions by finding', E, 'x.finding'),
      { id: 'fines_by_currency', title: 'Fines by currency (count, median, largest)', form: 'table', unit: 'decisions', base: nFines, percent: false,
        rows: fines.map((f) => ({ code: f.currency, n: Number(f.n), extra: { median: Math.round(Number(f.median)), max: Number(f.max) } })),
        columns: [{ key: 'median', label: 'Median' }, { key: 'max', label: 'Largest' }],
        note: 'Each currency apart, as the decisions state it; amounts in different currencies are never converted or added.' },
    ];
    return { base, figures, charts, not_counted: ['Fines by legal basis: legal bases are recorded as cited ("GDPR Art. 22"), not coded consistently, so they are not grouped.'] };
  } },

  { key: 'accountability', name: 'AI Remedy Database', async compute(db) {
    const R = SETS.obs('accountability', 'acc_mechanisms');
    const base = await baseOf(db, R, SETS.obsAwaiting, 'Published remedy routes');
    const figures: Figure[] = [
      count('routes', 'Remedy routes in our database', base.records, { headline: true }),
      count('jurisdictions', 'Jurisdictions with a recorded route', await one(db, `SELECT count(DISTINCT o.country) AS n ${R} AND o.country IS NOT NULL`), { unit: 'jurisdictions', headline: true }),
      share('use_stated', 'Routes with published figures on their use', await one(db, `SELECT count(*) AS n ${R} AND x.use_status = 'stated'`), base.records),
      share('human_review', 'Routes whose rules state a human review', await one(db, `SELECT count(*) AS n ${R} AND x.human_review_status = 'stated'`), base.records),
    ];
    const charts: Chart[] = [
      await bars(db, 'by_remedy', 'Routes by the remedy they can give', R, 't.v', { join: 'CROSS JOIN LATERAL unnest(x.remedy_types) AS t(v)', multi: true, base: base.records, note: 'One route can give several kinds of remedy.' }),
      await bars(db, 'by_type', 'Routes by kind of mechanism', R, 'x.mechanism_type'),
    ];
    return { base, figures, charts, not_counted: [
      'Share of cases where the affected people got a remedy: the database records the routes, not the outcome of each case.',
      'Time from harm to remedy: not recorded.',
    ] };
  } },

  { key: 'where-to-turn', name: 'Where to turn', hidden: true, async compute(db) {
    const W = SETS.obs('where-to-turn', 'wtt_routes');
    const base = await baseOf(db, W, SETS.obsAwaiting, 'Published routes');
    return { base, figures: [
      count('routes', 'Routes in our database', base.records, { headline: true }),
      count('jurisdictions', 'Jurisdictions with a route', await one(db, `SELECT count(DISTINCT o.country) AS n ${W} AND o.country IS NOT NULL`), { unit: 'jurisdictions', headline: true }),
    ], charts: [
      await bars(db, 'by_jurisdiction', 'Routes per jurisdiction', W, 'o.country'),
      await bars(db, 'by_authority', 'Routes by kind of authority', W, 'x.authority_type'),
    ], not_counted: [] };
  } },

  { key: 'commitments-tracker', name: 'Commitments Tracker', hidden: true, async compute(db, now) {
    const C = SETS.obs('commitments-tracker', 'ctr_promises');
    const base = await baseOf(db, C, SETS.obsAwaiting, 'Published promises');
    return { base, figures: [
      count('promises', 'Promises in our database', base.records, { headline: true }),
      count('organisations', 'Organisations', await one(db, `SELECT count(DISTINCT lower(x.organisation_name)) AS n ${C}`), { unit: 'organisations', headline: true }),
      count('due_60', 'Check-by dates in the next 60 days', await one(db, `SELECT count(*) AS n ${C} AND coalesce(x.check_by_date, x.due_date)::text ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        AND coalesce(x.check_by_date, x.due_date)::text::date BETWEEN $1::date AND ($1::date + 60)`, [today(now)]), { headline: true }),
    ], charts: [
      seg('by_status', 'Promises by status', ['kept', 'partly_kept', 'not_kept', 'extended', 'withdrawn', 'not_yet_due', 'not_yet_assessed'], await grouped(db, `SELECT ${CTR_PUBLIC_STATUS} AS code, count(*) AS n ${C} GROUP BY 1`),
        { note: '"Not kept" is shown only after a person has accepted it; until then the promise counts as "not yet assessed".' }),
      await bars(db, 'by_organisation', 'Promises by organisation', C, 'x.organisation_name'),
      await years(db, 'per_year', 'Promises per year (date of the instrument)', C, 'x.instrument_date'),
    ], not_counted: [] };
  } },

  { key: 'public-procurement', name: 'Public AI Procurement Database', hidden: true, async compute(db) {
    const P = SETS.obs('public-procurement', 'ppr_contracts');
    const base = await baseOf(db, P, SETS.obsAwaiting, 'Published contracts and tenders');
    const values = (await db.query<{ currency: string; n: number; sum: string }>(`SELECT x.value_currency AS currency, count(*)::int AS n, sum(x.value_amount)::text AS sum ${P} AND x.value_amount > 0 AND x.value_currency ~ '^[A-Z]{3}$' GROUP BY 1 ORDER BY 2 DESC, 1`)).rows;
    return { base, figures: [
      count('contracts', 'Contracts and tenders in our database', base.records, { headline: true }),
      count('buyers', 'Public buyers named', await one(db, `SELECT count(DISTINCT lower(x.buyer_name)) AS n ${P} AND coalesce(btrim(x.buyer_name), '') <> ''`), { unit: 'buyers' }),
    ], charts: [
      await years(db, 'per_year', 'Contracts and tenders per year (award or notice date)', P, 'coalesce(x.award_date, x.notice_date)'),
      await bars(db, 'by_buyer_level', 'By level of the buyer', P, 'x.buyer_level'),
      { id: 'value_by_currency', title: 'Stated value by currency', form: 'table', unit: 'contracts', base: values.reduce((a, v) => a + Number(v.n), 0), percent: false,
        rows: values.map((v) => ({ code: v.currency, n: Number(v.n), extra: { sum: Number(v.sum) } })), columns: [{ key: 'sum', label: 'Total stated value' }],
        note: 'Each currency apart, as the notices state it; never converted or added across currencies.' },
    ], not_counted: ['Supplier type: suppliers are recorded by name, not coded by type.'] };
  } },

  // The four observatories: records per topic (the taxonomy's written rules and the observatory's draws), published only.
  ...OBSERVATORIES.map((o): Def => ({ key: o.key, name: o.name, async compute(db) {
    const parts: string[] = [];
    for (const p of o.parts as readonly any[]) {
      for (const s of (p.slugs ?? []) as ObservatoryKey[]) parts.push(`SELECT g.record_key, ${s === 'ai-risk' ? 'g.categories' : 'g.topics'} AS topics FROM (${lensSql(s, true)}) g`);
      for (const d of (p.draws ?? []) as { slug: ObservatoryKey; draw: string }[]) parts.push(`SELECT d.record_key, d.topics FROM (${drawSql(d.slug, d.draw)}) d WHERE d.is_public`);
    }
    if (!parts.length) return { base: { label: 'Records', records: 0, awaiting_review: null, awaiting_share: null, awaiting_note: false }, figures: [], charts: [], not_counted: ['This observatory draws no records yet.'] };
    const U = `FROM (${parts.join(' UNION ALL ')}) u`;
    const records = await one(db, `SELECT count(DISTINCT u.record_key) AS n ${U}`);
    const rows = (await grouped(db, `SELECT t AS code, count(DISTINCT u.record_key) AS n ${U} CROSS JOIN LATERAL unnest(u.topics) t GROUP BY 1 ORDER BY 2 DESC, 1`))
      .filter((r) => TOPIC_INDEX.has(r.code));
    const own = await one(db, `SELECT count(*) AS n FROM obs_records WHERE state = 'published' AND dataset = ANY($1::text[])`, [OWN_TRACKERS[o.key] ?? []]);
    return {
      base: { label: 'Records drawn from the databases', records, awaiting_review: null, awaiting_share: null, awaiting_note: false },
      figures: [
        count('records', 'Records this observatory follows', records, { headline: true }),
        count('topics', 'Topics with at least one record', rows.length, { unit: 'topics' }),
        ...(own ? [count('tracker_records', 'Records of its own trackers', own, { headline: true })] : []),
      ],
      charts: [{ id: 'by_topic', title: 'Records per topic', form: 'bars', unit: 'records', rows, base: records, percent: false, multi: true, note: 'By the taxonomy\'s written keyword rules and each database\'s own fields. One record can fall under several topics.' }],
      not_counted: [],
    };
  } })),
];
/** The observatories' own tracker datasets (obs_records), as placed by datasets/grouping.ts. */
const OWN_TRACKERS: Record<string, string[]> = {
  'frontier-ai-commitments': ['ai-models'], 'safety-risk': ['safety-commitments', 'safety-frameworks', 'ai-risk-register', 'ai-security-incidents', 'ai-risk-assessments'],
  'ai-society': ['socioeconomic-evidence', 'socioeconomic-indicators', 'public-opinion-ai'],
};
export const numbersDef = (key: string) => NUMBERS.find((d) => d.key === key) ?? null;

/** The "In numbers" block of one key (codes only; the route adds labels). */
export async function computeNumbers(db: Db, key: string, now = new Date()): Promise<NumbersBlock | null> {
  const def = numbersDef(key);
  if (!def) return null;
  const r = await def.compute(db, now);
  const rk = RESEARCH_KEY[key] ?? null;
  const cbt = rk ? (await completeBackTo(db))[rk] ?? null : null;
  return { key: def.key, name: def.name, as_of: today(now), complete_back_to: rk ? { date: cbt, research_key: rk } : null, ...r };
}

/** Headline figures as ts_points rows (measure n_<figure id>, total), for the monthly update's kind (b) count. */
export async function headlinePoints(db: Db, key: string, now = new Date()) {
  const b = await computeNumbers(db, key, now);
  if (!b) return [];
  return b.figures.filter((f) => f.headline && f.value != null && f.kind === 'count').map((f) => ({ measure: `n_${f.id}`, label: f.label, value: f.value!, unit: f.unit }));
}
export async function headlineLabel(key: string, measure: string): Promise<string | null> {
  if (!measure.startsWith('n_')) return null;
  return HEADLINE_LABELS[key]?.[measure.slice(2)] ?? null;
}
/** Labels of the headline figures (kept with the definitions; the series reads them for "Over time"). */
export const HEADLINE_LABELS: Record<string, Record<string, string>> = {
  'law-and-standards': { records: 'Records in our database', jurisdictions: 'Jurisdictions with at least one record', laws_in_force: 'Laws in force', laws_adopted: 'Laws adopted, not yet in force', laws_proposed: 'Laws proposed (announced to under review)', bills_followed: 'Bills followed step by step' },
  'rules-in-practice': { duties: 'Duties on the state in our database', delivery_checks: 'Delivery checks recorded', deadlines_ahead: 'Deadlines in the next 12 months', designated: 'Jurisdictions with a competent authority for AI designated in law' },
  'algorithm-register': { systems: 'Systems listed in our database', jurisdictions: 'Jurisdictions with listed systems' },
  evaluations: { evaluations: 'Evaluations and audits in our database' },
  'incident-map': { cases: 'Documented cases in our database', jurisdictions: 'Jurisdictions with a documented case' },
  enforcement: { actions: 'Decisions, judgments and open matters in our database', jurisdictions: 'Jurisdictions with a recorded action', decided: 'Decided (final or under appeal)', fines: 'Decisions with a fine' },
  accountability: { routes: 'Remedy routes in our database', jurisdictions: 'Jurisdictions with a recorded route' },
  'where-to-turn': { routes: 'Routes in our database', jurisdictions: 'Jurisdictions with a route' },
  'commitments-tracker': { promises: 'Promises in our database', organisations: 'Organisations', due_60: 'Check-by dates in the next 60 days' },
  'public-procurement': { contracts: 'Contracts and tenders in our database' },
  ...Object.fromEntries(OBSERVATORIES.map((o) => [o.key, { records: 'Records this observatory follows', tracker_records: 'Records of its own trackers' }])),
};
