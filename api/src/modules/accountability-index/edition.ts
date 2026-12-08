// Editions of the aipolicy AI Accountability Index (Monday prompt of 7 Dec 2026, Phase 6; migration 381;
// docs/ACCOUNTABILITY-INDEX.md). Computes an edition from PUBLISHED records only (indicators.ts), keeps it as a dated,
// versioned edition, compares it with the last published one ("what changed and why": the records that moved each
// score), publishes it (the first public edition only with the owner's OK; later ones by themselves under decision P,
// unless the owner withholds one) and writes the scores of published editions to ts_points (an index time series per
// jurisdiction). Never deletes anything. No AI.
import ExcelJS from 'exceljs';
import type { Db } from '../../db.js';
import { INDICATORS, PILLARS, METHOD_VERSION, INDEX_NAME, INDEX_QUESTION, THRESHOLD, US_SUBNATIONAL, type PillarId } from './indicators.js';
import { scoreUnit, robustness, rankRange, type Values, type PillarScore, type Robustness } from './compute.js';

export const SERIES_KEY = 'accountability-index';
/** SQL condition on ts_points.snapshot_id: points of editions that are or were public (finding 15). */
export const PUBLIC_SNAPSHOT = `snapshot_id IN (SELECT 'accountability-index@' || id FROM aai_editions WHERE status = 'published' OR (status = 'superseded' AND published_at IS NOT NULL))`;
/** Evidence links kept per indicator and unit (the count says how many records there are in all). */
export const MAX_REFS = 25;
const UNIT_RE = /^([A-Z]{2}|EU|US-[A-Z]{2})$/;

/** An evidence link; `quote` is the passage of the source behind it (null: no quote recorded), `via` "EU law" where an EU
 *  regulation counts for a member state. */
export interface Ref { dataset: string; id: string; title: string; page: string; official_url: string | null; quote?: string | null; via?: string | null }
/** United States: state laws shown beside the federal-only score (owner decision, 8 Dec 2026). */
export interface Subnational { note: string; count: number; states: number; laws: { id: string; title: string; unit: string | null; place: string; status: string; page: string; official_url: string | null }[] }
export interface IndicatorValue { value: number | null; n: number; evidence: Ref[]; sources: string[] }
export interface UnitData {
  code: string; kind: 'country' | 'us_state'; name: string;
  indicators: Record<string, IndicatorValue>;
  pillars: Record<PillarId, PillarScore>;
  scored: boolean; score: number | null; gap: number | null;
  rank: number | null; rank_low: number | null; rank_high: number | null; rank_text: string | null;
  missing: { pillar: PillarId; indicators: string[] }[];
  /** only on US: state laws beside the federal-only score */
  subnational?: Subnational;
}
export interface EditionData {
  index: string; question: string; method_version: string; label: string; threshold: number;
  units: UnitData[];
  robustness: { country: Robustness | null; us_state: Robustness | null };
  sources_not_used: { indicator: string; source: string; reason: string }[];
  /** Phase 6 check, finding 3: per source, the rows returned, the rows used and the rows dropped (with their unit text) */
  source_report?: { indicator: string; source: string; returned: number; used: number; dropped: number; dropped_units: string[] }[];
  incidents_note: string;
  /** per indicator, the number of jurisdictions with a recorded value in this edition ("data today"; findings 20, 29) */
  indicator_coverage?: Record<string, number>;
}
export interface Change { unit: string; indicator?: string; from: number | null; to: number | null; added: Ref[]; removed: Ref[]; why: string }

const keyOf = (r: Ref) => `${r.dataset}:${r.id}`;
const fmtV = (v: number | null) => (v == null ? 'not recorded' : String(Math.round(v * 100) / 100));

async function tableExists(db: Pick<Db, 'query'>, t: string) {
  return !!(await db.query<{ r: string | null }>(`SELECT to_regclass($1) AS r`, [t])).rows[0]?.r;
}

/** Codes every indicator for every unit from the published records. */
export async function collect(db: Db) {
  const values = new Map<string, Record<string, IndicatorValue>>();
  const notUsed: EditionData['sources_not_used'] = [];
  const report: NonNullable<EditionData['source_report']> = [];
  const pub = new Map((await db.query<{ id: string; public: boolean }>(`SELECT id, public FROM ds_datasets`)).rows.map((r) => [r.id, r.public]));
  for (const ind of INDICATORS) {
    for (const s of ind.sources) {
      if (!(await tableExists(db, s.needs))) { notUsed.push({ indicator: ind.id, source: s.label, reason: `table ${s.needs} does not exist on this database` }); continue; }
      if (s.dataset && !s.gate && !pub.has(s.dataset)) { notUsed.push({ indicator: ind.id, source: s.label, reason: `${s.dataset} is not a known database (ds_datasets)` }); continue; }   // finding 16
      if (s.dataset && pub.has(s.dataset) && !pub.get(s.dataset)) { notUsed.push({ indicator: ind.id, source: s.label, reason: `the public pages of ${s.dataset} are not live yet` }); continue; }
      if (s.gate && !(await db.query<{ ok: boolean }>(s.gate).then((r) => r.rows[0]?.ok === true, () => false))) { notUsed.push({ indicator: ind.id, source: s.label, reason: 'its public pages are not live yet (public switch off)' }); continue; }
      let rows: { j: string; level: string | number | null; n: number; refs: Ref[] }[];
      try { rows = (await db.query<any>(s.sql)).rows; } catch (e) { notUsed.push({ indicator: ind.id, source: s.label, reason: `query failed: ${String((e as Error).message).slice(0, 160)}` }); continue; }
      let used = 0; const dropped: string[] = [];
      for (const r of rows) {
        if (r.level == null) continue;
        if (!r.j || !UNIT_RE.test(r.j)) { dropped.push(String(r.j ?? '(none)')); continue; }
        used++;
        const lvl = Math.max(0, Math.min(1, Number(r.level)));
        const u = values.get(r.j) ?? {};
        const cur = u[ind.id];
        const refs = (Array.isArray(r.refs) ? r.refs : []) as Ref[];
        if (!cur || cur.value == null || lvl > cur.value) u[ind.id] = { value: lvl, n: Number(r.n) || refs.length, evidence: refs.slice(0, MAX_REFS), sources: [s.label] };
        else if (lvl === cur.value) { cur.n += Number(r.n) || refs.length; cur.evidence = [...cur.evidence, ...refs].slice(0, MAX_REFS); if (!cur.sources.includes(s.label)) cur.sources.push(s.label); }
        values.set(r.j, u);
      }
      report.push({ indicator: ind.id, source: s.label, returned: rows.length, used, dropped: dropped.length, dropped_units: [...new Set(dropped)].slice(0, 20) });
      // a source that gives nothing usable is not silent: it is listed with the reason (finding 3)
      if (!used) notUsed.push({ indicator: ind.id, source: s.label, reason: rows.length ? `${rows.length} rows returned, none usable (unit not recognised: ${[...new Set(dropped)].slice(0, 5).join(', ') || 'no level'})` : 'no published record gives a value yet' });
    }
  }
  return { values, notUsed, report };
}

/** Computes the edition's data (not stored). */
export async function computeData(db: Db): Promise<EditionData> {
  const { values, notUsed, report } = await collect(db);
  const names = new Map((await db.query<{ code: string; name: string }>(`SELECT code, name FROM countries`)).rows.map((r) => [r.code, r.name]));
  const units: UnitData[] = [];
  for (const [code, ind] of [...values.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const v: Values = Object.fromEntries(INDICATORS.map((i) => [i.id, ind[i.id]?.value ?? null]));
    const s = scoreUnit(v);
    const indicators = Object.fromEntries(INDICATORS.map((i) => [i.id, ind[i.id] ?? { value: null, n: 0, evidence: [], sources: [] }]));
    units.push({ code, kind: code.startsWith('US-') ? 'us_state' : 'country', name: names.get(code) ?? (code.startsWith('US-') ? `United States: ${code.slice(3)}` : code), indicators,
      pillars: s.pillars, scored: s.scored, score: s.score, gap: s.gap, rank: null, rank_low: null, rank_high: null, rank_text: null, missing: s.missing });
  }
  const us = units.find((u) => u.code === 'US');
  if (us) {
    const laws = (await db.query<any>(US_SUBNATIONAL).catch(() => ({ rows: [] }))).rows;
    us.subnational = { note: 'The United States score uses federal measures only. State and local laws bind only their state or city, so they do not raise the national score; they are listed here as subnational activity. A state law counts for its state in the US-states table; a local law (such as a New York City law) counts for no unit.',
      count: laws.length, states: new Set(laws.map((l: any) => l.unit).filter(Boolean)).size, laws };
  }
  const rob: EditionData['robustness'] = { country: null, us_state: null };
  for (const kind of ['country', 'us_state'] as const) {
    const scored = units.filter((u) => u.kind === kind && u.scored);
    if (!scored.length) continue;
    const r = robustness(new Map(scored.map((u) => [u.code, { pillars: u.pillars, values: Object.fromEntries(INDICATORS.map((i) => [i.id, u.indicators[i.id]!.value])) }])));
    rob[kind] = r;
    for (const u of scored) { const x = r.ranks[u.code]!; Object.assign(u, { rank: x.central, rank_low: x.low, rank_high: x.high, rank_text: rankRange(x.low, x.high) }); }
  }
  const indicator_coverage = Object.fromEntries(INDICATORS.map((i) => [i.id, units.filter((u) => u.indicators[i.id]!.value != null).length]));
  return { index: INDEX_NAME, question: INDEX_QUESTION, method_version: METHOD_VERSION, label: 'Pilot edition', threshold: THRESHOLD, units, robustness: rob, sources_not_used: notUsed, source_report: report, indicator_coverage,
    incidents_note: 'Incidents are context, never part of the score: more documented incidents often reflect more transparency, so no jurisdiction is marked down for them.' };
}

/** What changed between two editions, and why (the records that moved each value). */
export function diff(prev: EditionData | null, cur: EditionData): Change[] {
  if (!prev) return [];
  const out: Change[] = [];
  const pu = new Map(prev.units.map((u) => [u.code, u]));
  for (const u of cur.units) {
    const p = pu.get(u.code);
    for (const i of INDICATORS) {
      const a = p?.indicators[i.id], b = u.indicators[i.id]!;
      if ((a?.value ?? null) === b.value) continue;
      const ak = new Set((a?.evidence ?? []).map(keyOf)), bk = new Set(b.evidence.map(keyOf));
      const added = b.evidence.filter((r) => !ak.has(keyOf(r))), removed = (a?.evidence ?? []).filter((r) => !bk.has(keyOf(r)));
      const why = removed.length && !added.length ? 'A record behind it is no longer published (for example, rejected after review); the value was recomputed.'
        : added.length ? 'New or changed published records.' : 'The records behind it changed.';
      out.push({ unit: u.code, indicator: i.id, from: a?.value ?? null, to: b.value, added, removed, why });
    }
    if ((p?.score ?? null) !== u.score) out.push({ unit: u.code, from: p?.score ?? null, to: u.score, added: [], removed: [],
      why: !p?.scored && u.scored ? 'Now scored: every pillar reaches the data threshold.' : p?.scored && !u.scored ? 'No longer scored: a pillar fell below the data threshold.' : 'Score moved with the indicator changes listed.' });
  }
  for (const p of prev.units) if (!cur.units.some((u) => u.code === p.code)) out.push({ unit: p.code, from: p.score, to: null, added: [], removed: [], why: 'No published record codes any indicator for this jurisdiction any more.' });
  return out;
}

export interface EditionRow { id: number; edition: string; version: number; method_version: string; status: string; label: string; computed_at: string; computed_by: string; run_id: number | null;
  data: EditionData; summary: any; changes: Change[]; published_at: string | null; published_by: string | null; withheld_at: string | null; withheld_by: string | null; withheld_reason: string | null }
const COLS = `id::int AS id, edition::text AS edition, version, method_version, status, label, computed_at, computed_by, run_id::int AS run_id, data, summary, changes, published_at, published_by, withheld_at, withheld_by, withheld_reason`;
const LIST_COLS = `id::int AS id, edition::text AS edition, version, method_version, status, label, computed_at, computed_by, summary, published_at, published_by, withheld_at, withheld_by, withheld_reason`;

export const latestPublished = async (db: Pick<Db, 'query'>) => (await db.query<EditionRow>(`SELECT ${COLS} FROM aai_editions WHERE status = 'published' ORDER BY edition DESC, version DESC LIMIT 1`)).rows[0] ?? null;
export const latestAny = async (db: Pick<Db, 'query'>) => (await db.query<EditionRow>(`SELECT ${COLS} FROM aai_editions WHERE status <> 'superseded' ORDER BY id DESC LIMIT 1`)).rows[0] ?? null;
export const getEdition = async (db: Pick<Db, 'query'>, id: number) => (await db.query<EditionRow>(`SELECT ${COLS} FROM aai_editions WHERE id = $1`, [id])).rows[0] ?? null;
export const listEditions = async (db: Pick<Db, 'query'>, publicOnly = false) =>
  (await db.query<Omit<EditionRow, 'data' | 'changes'>>(`SELECT ${LIST_COLS} FROM aai_editions ${publicOnly ? `WHERE status = 'published' OR (status = 'superseded' AND published_at IS NOT NULL)` : ''} ORDER BY edition DESC, version DESC`)).rows;
export const settings = async (db: Pick<Db, 'query'>) => (await db.query<{ first_edition_ok: boolean; first_edition_id: number | null; ok_by: string | null; ok_at: string | null; auto_publish: boolean }>(
  `SELECT first_edition_ok, first_edition_id::int AS first_edition_id, ok_by, ok_at, auto_publish FROM aai_settings LIMIT 1`)).rows[0] ?? { first_edition_ok: false, first_edition_id: null, ok_by: null, ok_at: null, auto_publish: true };

const summaryOf = (d: EditionData) => {
  const c = d.units.filter((u) => u.kind === 'country'), s = d.units.filter((u) => u.kind === 'us_state');
  return { units: d.units.length, countries: c.length, countries_scored: c.filter((u) => u.scored).length, us_states: s.length, us_states_scored: s.filter((u) => u.scored).length,
    indicator_values: d.units.reduce((a, u) => a + Object.values(u.indicators).filter((v) => v.value != null).length, 0) };
};
const monthOf = (now: Date) => `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`;

/** Computes and stores a new draft edition of this month (earlier drafts of the month are superseded). */
export async function computeEdition(db: Db, o: { by: string; runId?: number | null; now?: Date } = { by: 'system' }): Promise<EditionRow> {
  const data = await computeData(db);
  const prev = await latestPublished(db) ?? await latestAny(db);
  const changes = diff(prev?.data ?? null, data);
  const month = monthOf(o.now ?? new Date());
  return db.transaction(async (tx) => {
    await tx.query(`UPDATE aai_editions SET status = 'superseded' WHERE status = 'draft'`);
    const v = (await tx.query<{ v: number }>(`SELECT coalesce(max(version), 0)::int + 1 AS v FROM aai_editions WHERE edition = $1::date`, [month])).rows[0]!.v;
    const id = (await tx.query<{ id: number }>(`INSERT INTO aai_editions (edition, version, method_version, computed_by, run_id, data, summary, changes)
      VALUES ($1::date, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb) RETURNING id::int AS id`,
      [month, v, METHOD_VERSION, o.by, o.runId ?? null, JSON.stringify(data), JSON.stringify(summaryOf(data)), JSON.stringify(changes)])).rows[0]!.id;
    return (await getEdition(tx, id))!;
  });
}

export class IndexError extends Error { constructor(public code: string, public status: 400 | 403 | 404 | 409, message: string) { super(message); } }
export interface Staff { name: string; role: string }

/** Publishes an edition. The FIRST public edition needs the owner (a Super Administrator) and `ownerOk: true` — that
 *  is the owner's OK of the ASK; later editions may be published by the owner or automatically (decision P). */
export async function publishEdition(db: Db, id: number, who: Staff | 'auto', o: { ownerOk?: boolean } = {}) {
  const e = await getEdition(db, id);
  if (!e) throw new IndexError('not_found', 404, 'No such edition.');
  if (e.status !== 'draft') throw new IndexError('not_draft', 409, `This edition is ${e.status}: only a draft can be published.`);
  const st = await settings(db);
  if (!st.first_edition_ok) {
    if (who === 'auto') throw new IndexError('first_edition_needs_owner', 409, 'The first public edition waits for the owner\'s OK.');
    if (who.role !== 'super_admin' || !o.ownerOk) throw new IndexError('first_edition_needs_owner', 403, 'The first public edition is published only by the owner, after reading the method, the scored jurisdictions, the top and bottom five and the robustness results.');
  } else if (who === 'auto' ? !st.auto_publish : who.role !== 'super_admin') throw new IndexError('owner_only', 403, 'Only the owner publishes an edition by hand.');
  const by = who === 'auto' ? 'decision P (monthly, automatic)' : who.name;
  await db.transaction(async (tx) => {
    await tx.query(`UPDATE aai_editions SET status = 'superseded' WHERE status = 'published' AND edition = $1::date`, [e.edition]);
    await tx.query(`UPDATE aai_editions SET status = 'published', published_at = now(), published_by = $2 WHERE id = $1`, [id, by]);
    if (!st.first_edition_ok) await tx.query(`UPDATE aai_settings SET first_edition_ok = true, first_edition_id = $1, ok_by = $2, ok_at = now(), updated_at = now()`, [id, by]);
    await writeSeries(tx, e);
  });
  return (await getEdition(db, id))!;
}

/** The owner withholds an edition (a draft, or a published one): it is kept, never shown. */
export async function withholdEdition(db: Db, id: number, who: Staff, reason: string) {
  if (who.role !== 'super_admin') throw new IndexError('owner_only', 403, 'Only the owner withholds an edition.');
  if (!reason || reason.trim().length < 3) throw new IndexError('reason_required', 400, 'Say why the edition is withheld.');
  const e = await getEdition(db, id);
  if (!e) throw new IndexError('not_found', 404, 'No such edition.');
  if (!['draft', 'published'].includes(e.status)) throw new IndexError('not_open', 409, `This edition is ${e.status}.`);
  await db.query(`UPDATE aai_editions SET status = 'withheld', withheld_at = now(), withheld_by = $2, withheld_reason = $3 WHERE id = $1`, [id, who.name, reason.trim()]);
  // Phase 6 check, finding 15: nothing is deleted. The points of a withheld edition stay in ts_points and are no longer
  // shown: the public series reads only points whose snapshot is a published (or published, then superseded) edition.
  return (await getEdition(db, id))!;
}

/** The scores of a published edition as ts_points (kind b: what our record shows each month), scored units only. */
async function writeSeries(db: Pick<Db, 'query'>, e: EditionRow) {
  const snap = `${SERIES_KEY}@${e.id}`;
  for (const u of e.data.units.filter((x) => x.scored)) {
    const pts: [string, number][] = [['score', u.score!], ...PILLARS.map((p) => [`pillar_${p.id}`, u.pillars[p.id].score!] as [string, number])];
    for (const [measure, value] of pts) {
      await db.query(`INSERT INTO ts_points (dataset, measure, breakdown, breakdown_value, period, value, unit, kind, snapshot_id, run_id) VALUES ($1,$2,'jurisdiction',$3,$4::date,$5,'points','b',$6,$7)
        ON CONFLICT (dataset, measure, breakdown, breakdown_value, period, kind) DO UPDATE SET value = EXCLUDED.value, snapshot_id = EXCLUDED.snapshot_id, run_id = EXCLUDED.run_id, counted_at = now()`,
        [SERIES_KEY, measure, u.code, e.edition, value, snap, e.run_id]);
    }
  }
}

/** The monthly step: recompute after the owner's approvals; publish by itself once the first edition had the owner's OK. */
export async function monthlyIndex(db: Db, o: { runId?: number | null; now?: Date; publish?: boolean } = {}) {
  const e = await computeEdition(db, { by: o.runId ? `monthly update #${o.runId}` : 'monthly update', runId: o.runId ?? null, now: o.now });
  const st = await settings(db);
  let published = false;
  if (o.publish !== false && st.first_edition_ok && st.auto_publish) { await publishEdition(db, e.id, 'auto'); published = true; }
  const s = e.summary;
  return { edition_id: e.id, edition: e.edition, version: e.version, published, scored: s.countries_scored + s.us_states_scored, units: s.units, changes: e.changes.length,
    summary: `Index edition ${e.edition.slice(0, 7)} v${e.version} computed from published records: ${s.countries_scored} of ${s.countries} countries and ${s.us_states_scored} of ${s.us_states} US states reach the data threshold; ${e.changes.length} changes since the last edition. ${published ? 'Published automatically (decision P).' : o.publish === false ? 'A draft: it is recomputed and published after the owner approves the databases.' : st.first_edition_ok ? 'Automatic publication is off: waits for the owner.' : 'Not public: the first edition waits for the owner\'s OK.'}` };
}

// ---------------------------------------------------------------- challenges and corrections
export async function logChallenge(db: Pick<Db, 'query'>, c: { enquiryId?: number | null; unit?: string | null; indicator?: string | null; message: string }) {
  return (await db.query<{ id: number }>(`INSERT INTO aai_challenges (enquiry_id, unit, indicator_id, message) VALUES ($1,$2,$3,$4) RETURNING id::int AS id`,
    [c.enquiryId ?? null, c.unit?.slice(0, 80) ?? null, c.indicator?.slice(0, 10) ?? null, c.message.slice(0, 4000)])).rows[0]!.id;
}
export const listChallenges = async (db: Pick<Db, 'query'>) => (await db.query<any>(`SELECT id::int AS id, enquiry_id::int AS enquiry_id, unit, indicator_id, message, received_at, status, decision_note, decided_by, decided_at FROM aai_challenges ORDER BY id DESC`)).rows;
export const listCorrections = async (db: Pick<Db, 'query'>) => (await db.query<any>(`SELECT corrected_on::text AS corrected_on, unit, indicator_id, what FROM aai_corrections ORDER BY corrected_on DESC, id DESC`)).rows;

/** Accept (a public, dated correction follows; the next edition recomputes from the corrected records) or reject. */
export async function decideChallenge(db: Db, id: number, who: Staff, d: { decision: 'accepted' | 'rejected'; note: string; correction?: string | null }) {
  if (!d.note || d.note.trim().length < 3) throw new IndexError('note_required', 400, 'Say what was decided and why.');
  const c = (await db.query<any>(`SELECT id, unit, indicator_id, status FROM aai_challenges WHERE id = $1`, [id])).rows[0];
  if (!c) throw new IndexError('not_found', 404, 'No such challenge.');
  if (c.status !== 'received') throw new IndexError('decided', 409, 'This challenge is already decided.');
  if (d.decision === 'accepted' && (!d.correction || d.correction.trim().length < 10)) throw new IndexError('correction_required', 400, 'An accepted challenge needs the public correction text (what was corrected and why).');
  await db.transaction(async (tx) => {
    await tx.query(`UPDATE aai_challenges SET status = $2, decision_note = $3, decided_by = $4, decided_at = now() WHERE id = $1`, [id, d.decision, d.note.trim(), who.name]);
    if (d.decision === 'accepted') await tx.query(`INSERT INTO aai_corrections (unit, indicator_id, challenge_id, what, created_by) VALUES ($1,$2,$3,$4,$5)`, [c.unit ?? 'not stated', c.indicator_id, id, d.correction!.trim(), who.name]);
  });
}

// ---------------------------------------------------------------- downloads (CSV and Excel of all indicators and scores)
const csvCell = (v: unknown) => { let s = v == null ? '' : String(v); if (/^[=+\-@]/.test(s)) s = `'${s}`; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function rows(e: EditionRow) {
  const head = ['edition', 'version', 'jurisdiction', 'name', 'table', 'scored', 'score', 'central_rank_see_range', 'rank_range', 'paper_vs_practice_gap', ...PILLARS.map((p) => `pillar_${p.n}_${p.id}`),
    ...INDICATORS.map((i) => i.id), 'missing'];
  const body = e.data.units.map((u) => [e.edition.slice(0, 7), e.version, u.code, u.name, u.kind === 'us_state' ? 'US states' : 'countries', u.scored ? 'yes' : 'not yet scored', u.score, u.rank, u.rank_text, u.gap,
    ...PILLARS.map((p) => u.pillars[p.id].score), ...INDICATORS.map((i) => (u.indicators[i.id]!.value == null ? 'not recorded' : u.indicators[i.id]!.value)),
    u.missing.map((m) => `${m.pillar}: ${m.indicators.join(' ')}`).join('; ')]);
  return { head, body };
}
export function editionCsv(e: EditionRow) {
  const { head, body } = rows(e);
  return '﻿' + [head, ...body].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
export function evidenceRows(e: EditionRow) {
  const out: (string | number | null)[][] = [];
  for (const u of e.data.units) for (const i of INDICATORS) { const v = u.indicators[i.id]!; for (const r of v.evidence) out.push([u.code, i.id, fmtV(v.value), r.dataset, r.id, r.title, `https://aipolicy.ai${r.page}`, r.official_url, r.quote ?? 'no quote recorded', r.via ?? '']); }
  return out;
}
export async function editionXlsx(e: EditionRow): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'aipolicy';
  const rm = wb.addWorksheet('Read me');
  rm.addRows([[INDEX_NAME], [`${e.label}, ${e.edition.slice(0, 7)} (version ${e.version}). Method ${e.method_version}.`], [INDEX_QUESTION],
    ['Computed only from aipolicy\'s own published records; every value links to the records behind it (sheet Evidence).'],
    ['"not recorded" is missing data, never 0: no evidence means not recorded. A jurisdiction is scored only when at least 80% of the indicators of every pillar are recorded; the others are "not enough evidence to score yet".'],
    ['EU regulations count for every EU member state (via EU law). The United States score uses federal measures only; state laws are listed as subnational activity.'],
    ['Built for peer review. Method: https://aipolicy.ai/research/index/method/']]);
  const s = wb.addWorksheet('Scores'); const { head, body } = rows(e);
  s.addRow(head); for (const r of body) s.addRow(r.map((x) => (typeof x === 'string' && /^[=+\-@]/.test(x) ? `'${x}` : x)));
  const ind = wb.addWorksheet('Indicators');
  ind.addRow(['id', 'pillar', 'name', 'question', 'coding rule', 'source database', 'not recorded']);
  for (const i of INDICATORS) ind.addRow([i.id, i.pillar, i.name, i.question, i.rule, i.database, i.notRecorded]);
  const ev = wb.addWorksheet('Evidence');
  ev.addRow(['jurisdiction', 'indicator', 'value', 'dataset', 'record', 'title', 'aipolicy page', 'official source', 'quote', 'via']);
  for (const r of evidenceRows(e)) ev.addRow(r.map((x) => (typeof x === 'string' && /^[=+\-@]/.test(x) ? `'${x}` : x)));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** The public view of an edition (no internal notes). */
export function publicEdition(e: EditionRow) {
  return { id: e.id, edition: e.edition.slice(0, 7), version: e.version, label: e.label, method_version: e.method_version, published_at: e.published_at,
    index: e.data.index, question: e.data.question, threshold: e.data.threshold, incidents_note: e.data.incidents_note,
    pillars: PILLARS.map((p) => ({ id: p.id, n: p.n, name: p.name, measures: p.measures })),
    units: e.data.units.map((u) => ({ code: u.code, kind: u.kind, name: u.name, scored: u.scored, score: u.score, gap: u.gap, rank: u.rank, rank_low: u.rank_low, rank_high: u.rank_high, rank_text: u.rank_text,
      pillars: Object.fromEntries(PILLARS.map((p) => [p.id, { score: u.scored ? u.pillars[p.id].score : null, recorded: u.pillars[p.id].recorded, of: u.pillars[p.id].of, needed: u.pillars[p.id].needed }])),
      missing: u.missing, ...(u.subnational ? { subnational: u.subnational } : {}) })),
    counts: { units: e.data.units.length, scored: e.data.units.filter((u) => u.scored).length, countries: e.data.units.filter((u) => u.kind === 'country').length, countries_scored: e.data.units.filter((u) => u.kind === 'country' && u.scored).length },
    indicator_coverage: e.data.indicator_coverage ?? null,
    robustness: { scenarios: e.data.robustness.country?.scenarios ?? e.data.robustness.us_state?.scenarios ?? [], consistency: { country: e.data.robustness.country?.consistency ?? null, us_state: e.data.robustness.us_state?.consistency ?? null } },
    changes: e.changes.map((c) => ({ unit: c.unit, indicator: c.indicator ?? null, from: c.from, to: c.to, why: c.why, added: c.added.length, removed: c.removed.length })) };
}
