// Public: "In numbers" of every database and observatory, and the risk profiles (Monday prompt of 7 Dec 2026, Phase 8 A
// and A2; docs/IN-NUMBERS.md).
//
//   GET /v1/numbers/:key                    the block (figures, charts, base, data date, complete-back-to), labelled
//   GET /v1/numbers/:key/:chart.csv         one chart's numbers as CSV
//   GET /v1/risk-profiles                   the live risk profiles only (what does not qualify is not listed)
//   GET /v1/risk-profiles/:risk             one live profile (404 while it does not qualify)
// Computed from published records at the request (cached 10 minutes). A database hidden until it goes live answers 404,
// the Bias Registry always.
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import type { Db } from '../db.js';
import { computeNumbers, type NumbersBlock } from '../modules/numbers/index.js';
import { profilePublic, profilesPublicList } from '../modules/numbers/risk-profiles.js';
import { seriesPublic } from '../modules/series/index.js';
import { IN_CHART_ID, type EmbedResult } from '../modules/embeds/index.js';
import { TOPIC_INDEX } from '../modules/observatories/taxonomy.js';
import { HARM_TYPES, SECTORS, STATUS_GROUPS } from '../incidents/constants.js';
import { LEVELS, POLICY_AREAS } from '../algorithms/constants.js';
import { THEMES } from '../modules/datasets/law-provisions/codebook.js';
import { DUTY_TYPES } from '../modules/datasets/state-duties/codebook.js';
import { ENFORCEMENT } from '../modules/datasets/enforcement/index.js';
import { EVALUATIONS } from '../modules/datasets/evaluations/definition.js';
import { ACCOUNTABILITY, REMEDY_TYPES } from '../modules/datasets/accountability/definition.js';
import { WHERE_TO_TURN } from '../modules/datasets/where-to-turn/definition.js';
import { COMMITMENTS_TRACKER } from '../modules/datasets/commitments-tracker/definition.js';
import { PUBLIC_PROCUREMENT } from '../modules/datasets/public-procurement/definition.js';

const vocab = (def: { fields: readonly { name: string; vocab?: Record<string, { label: string }> }[] }, field: string) =>
  Object.fromEntries(Object.entries(def.fields.find((f) => f.name === field)?.vocab ?? {}).map(([k, v]) => [k, v.label]));
const plain = (m: Record<string, { label: string }>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.label]));

/** Plain labels of the codes in each chart (wording: docs/WORDING-PACK-MONDAY.md "Phase 8"). */
const COMMON: Record<string, string> = { not_recorded: 'Not recorded', not_stated: 'Not stated', other: 'Other' };
export const CHART_LABELS: Record<string, Record<string, Record<string, string>>> = {
  'law-and-standards': {
    law_status: { proposed: 'Proposed', adopted: 'Adopted, not yet in force', in_force: 'In force', ended: 'Ended (repealed, withdrawn, rejected or lapsed)' },
    provisions_by_theme: Object.fromEntries(THEMES.map((t) => [t.key, t.label])),
  },
  'rules-in-practice': {
    delivery_status: { done: 'Done by the deadline', done_after_deadline: 'Done after the deadline', partly: 'Partly done', as_reported_by_commission: 'As reported by the European Commission',
      no_official_notice_found: 'No official notice found', not_yet_due: 'Not yet due', not_assessed: 'Not yet checked by aipolicy' },
    duties_by_type: Object.fromEntries(DUTY_TYPES.map((t) => [t.key, t.label])),
  },
  'algorithm-register': { by_policy_area: POLICY_AREAS, by_level: LEVELS },
  evaluations: { by_type: vocab(EVALUATIONS, 'evaluation_type'), by_category: vocab(EVALUATIONS, 'category') },
  'incident-map': { by_harm: plain(HARM_TYPES), by_sector: plain(SECTORS), by_status_group: Object.fromEntries(STATUS_GROUPS.map((g) => [g.code, g.label])) },
  enforcement: { by_outcome: vocab(ENFORCEMENT, 'finding') },
  accountability: { by_remedy: plain(REMEDY_TYPES), by_type: vocab(ACCOUNTABILITY, 'mechanism_type') },
  'where-to-turn': { by_authority: vocab(WHERE_TO_TURN, 'authority_type') },
  'commitments-tracker': { by_status: vocab(COMMITMENTS_TRACKER, 'status') },
  'public-procurement': { by_buyer_level: vocab(PUBLIC_PROCUREMENT, 'buyer_level') },
};
/** Charts whose codes are jurisdictions (labelled from the countries list). */
const COUNTRY_CHARTS = new Set(['by_jurisdiction']);

async function countryNames(db: Db) {
  return new Map((await db.query<{ code: string; name: string }>(`SELECT code, name FROM countries`)).rows.map((r) => [r.code, r.name]));
}
/** Adds the label of every chart row (a code without a label keeps a readable form of its code). */
export async function labelled(db: Db, b: NumbersBlock): Promise<NumbersBlock> {
  const names = b.charts.some((c) => COUNTRY_CHARTS.has(c.id)) ? await countryNames(db) : null;
  const pretty = (c: string) => c.replace(/_/g, ' ').replace(/^./, (x) => x.toUpperCase());
  return { ...b, charts: b.charts.map((ch) => ({ ...ch, rows: ch.rows.map((r) => ({ ...r, label:
    COMMON[r.code] ?? CHART_LABELS[b.key]?.[ch.id]?.[r.code] ?? (names && COUNTRY_CHARTS.has(ch.id) ? names.get(r.code) ?? r.code : null) ?? (ch.id === 'by_topic' ? TOPIC_INDEX.get(r.code)?.label : null) ?? (ch.form === 'years' ? r.code : pretty(r.code)) })) })) };
}
export async function numbersFor(db: Db, key: string) {
  const b = await computeNumbers(db, key);
  return b ? labelled(db, b) : null;
}

const csvEsc = (v: unknown) => { const t = String(v ?? ''); return /[",\n\r]/.test(t) || /^[=+\-@]/.test(t) ? `"${t.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : t; };
export function chartCsv(b: NumbersBlock, chartId: string): string | null {
  const ch = b.charts.find((c) => c.id === chartId);
  if (!ch) return null;
  const extra = ch.columns ?? [];
  const lines = [['dataset', 'chart', 'code', 'label', ch.unit, ...extra.map((x) => x.key), 'base', 'as_of'].join(',')];
  for (const r of ch.rows) lines.push([b.key, ch.id, r.code, r.label ?? r.code, r.n, ...extra.map((x) => r.extra?.[x.key] ?? ''), ch.base, b.as_of].map(csvEsc).join(','));
  if (ch.undated) lines.push([b.key, ch.id, 'not_recorded', 'No year stated', ch.undated, ...extra.map(() => ''), ch.base, b.as_of].map(csvEsc).join(','));
  return lines.join('\n') + '\n';
}

export function numbersRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono();
  const cache = (c: any) => c.header('Cache-Control', 'public, max-age=600');
  app.get('/:key/:chart', async (c) => {
    const key = c.req.param('key'), raw = c.req.param('chart');
    if (!/^[a-z-]{3,40}$/.test(key) || !/^[a-z_]{2,40}\.csv$/.test(raw) || !(await seriesPublic(db, key))) return c.json({ error: 'not_found' }, 404);
    const b = await numbersFor(db, key);
    const csv = b ? chartCsv(b, raw.slice(0, -4)) : null;
    if (!csv) return c.json({ error: 'not_found' }, 404);
    return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="aipolicy-${key}-${raw.slice(0, -4)}-${b!.as_of}.csv"`, 'Cache-Control': 'public, max-age=600' } });
  });
  app.get('/:key', async (c) => {
    const key = c.req.param('key');
    if (!/^[a-z-]{3,40}$/.test(key) || !(await seriesPublic(db, key))) return c.json({ error: 'not_found' }, 404);
    const b = await numbersFor(db, key);
    if (!b) return c.json({ error: 'not_found' }, 404);
    cache(c);
    return c.json(b);
  });
  return app;
}

export function riskProfileRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono();
  app.get('/', async (c) => { c.header('Cache-Control', 'public, max-age=600'); return c.json({ items: await profilesPublicList(db) }); });
  app.get('/:risk', async (c) => {
    const risk = c.req.param('risk');
    if (!/^[a-z_]{3,40}$/.test(risk)) return c.json({ error: 'not_found' }, 404);
    const p = await profilePublic(db, risk);
    if (!p) return c.json({ error: 'not_found' }, 404);
    c.header('Cache-Control', 'public, max-age=600');
    return c.json(p);
  });
  return app;
}

/** An "In numbers" chart as an embed (Phase 8 A7): in.<key>.<chart>; "always latest" only (computed live, never stored). */
export async function inNumbersEmbed(db: Db, id: string, edition: string | null): Promise<EmbedResult | { error: 'fixed_not_available' }> {
  const m = IN_CHART_ID.exec(id);
  if (!m) return { published: false, id, reason: 'unknown_chart' };
  if (edition) return { error: 'fixed_not_available' };
  if (!(await seriesPublic(db, m[1]!))) return { published: false, id, reason: 'not_published' };
  const b = await numbersFor(db, m[1]!);
  const ch = b?.charts.find((c) => c.id === m[2] && c.form !== 'table');
  if (!b || !ch || !ch.rows.some((r) => r.n > 0)) return { published: false, id, reason: 'not_published' };
  const notes = [ch.note, ch.undated ? `${ch.undated} records state no year and are not shown.` : null, b.complete_back_to && !b.complete_back_to.date && ch.form === 'years' ? 'Our research of earlier years is not complete yet: counts of earlier years describe our record, not every year.' : null,
    b.complete_back_to?.date ? `Research complete back to ${b.complete_back_to.date}.` : null].filter(Boolean) as string[];
  return { published: true, id, mode: 'latest', edition: null, title: ch.title, dataset: b.name, counts: `Published records in our database, as of ${b.as_of}. Counts describe our record, not the world.`,
    kind_label: 'In numbers', unit: ch.unit, data_date: b.as_of, points: ch.rows.map((r) => ({ period: String(r.label ?? r.code), value: r.n })), fixed_available: false, notes, form: 'bars' };
}
