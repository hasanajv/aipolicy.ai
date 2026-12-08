// Settings → Monthly update, Phase 4 additions (Monday prompt of 7 Dec 2026, items 1, 2 and 5; docs/MONTHLY-UPDATE.md §9).
// Mounted inside /admin/api/monthly-update (Super Administrators and Administrators read; the OWNER decides).
//
//   GET  /datasets               the 14 entries (8 databases, the 2 new ones, the 4 observatories): how each is updated,
//                                its sources (automatic, research run, failing), new / held / changed records, next-round scope
//   GET  /review                 "Published, not yet reviewed by a person" (until 8 Dec 2026 "Published, awaiting your
//                                review"; owner decision 17: information, not a request): every record published under decision P/Q and not yet
//                                reviewed by a person, across the datasets, SORTED BY RISK (money and legal outcomes first),
//                                with a counter of how many are left. Nothing expires: review across several months.
//   POST /review/:id/accept      { note? }      marks it reviewed by a person (it may then show as Verified)
//   POST /review/:id/reject      { reason }     unpublishes it, never deletes it; the reason is kept
//   POST /review/:id/fix         { fields, note? }   the person's correction, then Accept
//   GET  /series                 every dataset's monthly series: this month vs last month
//   GET  /series/:key            one dataset's series in full (all breakdowns, whatever the number of points)
// Records of the datasets with their own review screens (Law & Standards, Incident Map, Register, Governance values) are
// counted here and linked to their screen. Every decision is in the activity log. No AI.
import { z } from 'zod';
import type { Hono } from 'hono';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import '../modules/datasets/index.js';
import { observatory } from '../modules/observatory/registry.js';
import { acceptOwnerDecisionRecord, moveRecord, updateRecord, NOT_DECIDED_BY_JUDGES, ObservatoryError, type Actor } from '../modules/observatory/store.js';
import { DATABASES, OBSERVATORIES, placeOf } from '../modules/datasets/grouping.js';
import { TARGETS } from '../modules/targets/registry.js';
import { groupingCounts } from './grouping-counts.js';
import { PHASE2_METHOD, sourcesOfDatasets } from '../modules/sources/phase2.js';
import { readSeries, seriesOverview, seriesDef } from '../modules/series/index.js';
import { reviewQueue as wttQueue } from './where-to-turn.js';
import { reviewQueue as ctrQueue } from './commitments-tracker.js';
import { reviewQueue as pprQueue } from './public-procurement.js';

type Db = Deps['db'];
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

/** The 14 entries of the Monthly update page, in the order of the admin menu. */
export function monthlyEntries() {
  const dbs = DATABASES.map((d) => ({ key: d.key, name: d.name, type: 'database' as const, members: d.members.map((m) => m.id) }));
  const fresh = [
    { key: 'where-to-turn', name: 'Where to turn', type: 'database' as const, members: ['where-to-turn'] },
    { key: 'public-procurement', name: 'Public AI Procurement Database', type: 'database' as const, members: ['public-procurement'] },
  ];
  const obs = OBSERVATORIES.map((o) => ({ key: o.key, name: o.name, type: 'observatory' as const,
    members: TARGETS.filter((t) => t.kind !== 'observatory_view' && t.id !== 'procurement' && placeOf(t.id) === o.key).map((t) => t.id) }));
  return [...dbs, ...fresh, ...obs];
}

/** What the next research round covers (newest first, backwards in time; docs/prompts/MONTHLY-RESEARCH.md). */
const NEXT_ROUND: Record<string, string> = {
  'law-and-standards': 'New laws, bills and standards since the last run; then the jurisdictions in scope with the fewest records.',
  'rules-in-practice': 'Deadlines falling due in the next 60 days; regulators designated since the last run; governance indicators that keep jurisdictions "not yet scored".',
  'algorithm-register': 'Every official register re-downloaded; registers not yet connected, by size.',
  evaluations: 'Evaluations published since the last run; then earlier years, newest first.',
  'incident-map': 'Cases documented since the last run; status re-checks of open cases.',
  'bias-registry': 'Reports come from people; nothing is researched.',
  enforcement: 'Decisions since the last run; then earlier years, newest first.',
  accountability: 'Outcomes for the people affected since the last run.',
  'where-to-turn': 'Jurisdictions with fewer than two checked routes; re-checks of complaint pages that changed.',
  'public-procurement': 'Notices since the last search per portal (rules UK-2, EU-2, US-1); then the next jurisdiction.',
  'frontier-ai-commitments': 'Commitments Tracker: evidence for promises "not yet assessed", check-by dates passed; new model releases.',
  'policy-pipeline': 'Strategies, consultations and deadlines since the last run.',
  'safety-risk': 'Safety frameworks and risk records since the last run.',
  'ai-society': 'Socioeconomic evidence and indicators published since the last run.',
};
const METHOD: Record<string, string> = {
  'bias-registry': 'Reports from people (no collection).',
  ...PHASE2_METHOD,
};

// ---------------------------------------------------------------- "Published, awaiting your review" (across datasets)
export interface PendingItem {
  id: string; dataset: string; entry: string; title: string; country: string | null; published_at: string | null;
  risk: 'high' | 'medium' | 'low'; risk_rank: number; risk_reasons: string[]; money: number | null; currency: string | null; page: string | null;
}
/** Base risk of a dataset (money and legal outcomes first). Lower is reviewed earlier. */
const DATASET_RISK: Record<string, number> = { enforcement: 0, 'public-procurement': 1, accountability: 2, 'where-to-turn': 3, 'commitments-tracker': 4, 'impact-assessments': 5, evaluations: 6, 'standards-implementation': 7 };
const LEVEL = (rank: number): PendingItem['risk'] => (rank <= 2 ? 'high' : rank <= 5 ? 'medium' : 'low');

export async function pendingReview(db: Db): Promise<PendingItem[]> {
  const items: PendingItem[] = [];
  const fromQueue = (dataset: string, q: { id: string; title: string; queue: string; risk: PendingItem['risk']; risk_rank: number; risk_reasons: string[]; published_at: string | null }[], money?: (id: string) => { amount: number | null; currency: string | null }) => {
    for (const x of q.filter((i) => i.queue === 'awaiting_review' || i.queue === 'not_kept')) {
      const m = money?.(x.id) ?? { amount: null, currency: null };
      items.push({ id: x.id, dataset, entry: placeOf(dataset), title: x.title, country: null, published_at: x.published_at, risk: x.risk,
        risk_rank: (DATASET_RISK[dataset] ?? 8) * 10 + x.risk_rank, risk_reasons: x.queue === 'not_kept' ? ['"not kept" waits for your acceptance', ...x.risk_reasons] : x.risk_reasons, money: m.amount, currency: m.currency, page: null });
    }
  };
  const has = async (t: string) => (await db.query<{ t: string | null }>(`SELECT to_regclass($1)::text AS t`, [t])).rows[0]?.t != null;
  if (await has('wtt_routes')) fromQueue('where-to-turn', await wttQueue(db));
  if (await has('ctr_promises')) fromQueue('commitments-tracker', await ctrQueue(db));
  if (await has('ppr_contracts')) {
    const vals = new Map((await db.query<{ id: string; v: string | null; c: string | null }>(`SELECT id, value_amount::text AS v, value_currency AS c FROM ppr_contracts`)).rows.map((r) => [r.id, r]));
    fromQueue('public-procurement', await pprQueue(db), (id) => ({ amount: vals.get(id)?.v != null ? Number(vals.get(id)!.v) : null, currency: vals.get(id)?.c ?? null }));
  }
  // every other dataset on the shared record scaffold: published by decision P, not yet reviewed (a record decided by the
  // independent judges under owner decision 17 is final and no longer waits for the owner)
  const rows = (await db.query<any>(`SELECT o.id, o.dataset, o.title, o.country, o.published_at, e.sanction_amount::text AS amount, e.sanction_currency AS currency, e.decided_on
      FROM obs_records o LEFT JOIN enf_actions e ON e.id = o.id
      WHERE o.state = 'published' AND o.approval_basis = 'owner_decision' AND ${NOT_DECIDED_BY_JUDGES('o')} AND o.dataset NOT IN ('where-to-turn','commitments-tracker','public-procurement')`)).rows;
  for (const r of rows) {
    const amount = r.amount != null ? Number(r.amount) : null;
    const reasons = [...(amount ? [`fine of ${amount.toLocaleString('en')} ${r.currency ?? ''}`.trim()] : []), ...(r.dataset === 'enforcement' ? ['a legal outcome'] : [])];
    const rank = (DATASET_RISK[r.dataset] ?? 8) * 10 + (amount ? 0 : 5);
    items.push({ id: r.id, dataset: r.dataset, entry: placeOf(r.dataset), title: r.title, country: r.country, published_at: iso(r.published_at), risk: LEVEL(Math.floor(rank / 10)),
      risk_rank: rank, risk_reasons: reasons.length ? reasons : ['published under decision P, not yet reviewed by a person'], money: amount, currency: r.currency ?? null, page: null });
  }
  return items.sort((a, b) => a.risk_rank - b.risk_rank || (b.money ?? 0) - (a.money ?? 0) || String(a.published_at).localeCompare(String(b.published_at)) || a.id.localeCompare(b.id));
}

export function monthlyReviewRoutes(app: Hono<AdminEnv>, deps: Deps) {
  const { db } = deps;
  const owner = (c: any) => c.get('staff').accountRole === 'super_admin';

  app.get('/datasets', async (c) => {
    const counts = await groupingCounts(db);
    const items = [];
    for (const e of monthlyEntries()) {
      const sum = (k: 'awaiting_review' | 'held') => e.members.reduce((n, m) => n + (counts[m]?.[k] ?? 0), 0);
      const changed = e.members.length ? Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = ANY($1::text[]) AND state = 'published' AND record_version > 1 AND updated_at > now() - interval '31 days'`, [e.members])).rows[0]!.n) : 0;
      const steps = TARGETS.filter((t) => e.members.includes(t.id) && (t.collector.kind === 'jobs' || t.collector.kind === 'step')).map((t) => (t.collector as { step: string }).step);
      const research = e.members.some((m) => m in PHASE2_METHOD) || e.key === 'frontier-ai-commitments';
      items.push({ key: e.key, name: e.name, type: e.type, members: e.members,
        method: METHOD[e.key] ?? (steps.length ? `Collectors of the monthly update${research ? ' and the research run' : ''}` : research ? 'Research run' : 'Derived from the databases\' records'),
        steps: [...new Set(steps)], sources: await sourcesOfDatasets(db, e.members),
        new_awaiting_review: sum('awaiting_review'), held: sum('held'), changed_last_31_days: changed, next_round: NEXT_ROUND[e.key] ?? null });
    }
    return c.json({ items, count: items.length });
  });

  app.get('/review', async (c) => {
    const items = await pendingReview(db);
    const per: Record<string, number> = {};
    for (const i of items) per[i.dataset] = (per[i.dataset] ?? 0) + 1;
    const others = await groupingCounts(db);
    // datasets reviewed on their own screens (counted, linked)
    const ownScreens = [
      { dataset: 'law-and-standards', label: 'Law & Standards', href: '#/hub/law-review' },
      { dataset: 'incident-map', label: 'Incident Map', href: '#/incident-map/cases' },
      { dataset: 'algorithm-register', label: 'Algorithm Register', href: '#/hub/register' },
    ].map((x) => ({ ...x, awaiting_review: others[x.dataset]?.awaiting_review ?? 0 }));
    return c.json({ items, left: items.length, per_dataset: per, own_screens: ownScreens, can_decide: owner(c),
      rules: ['For information: these records are public under an owner decision (P or Q: the independent check passed) and carry the label "not yet reviewed by a person". Nothing here waits for you (owner decision 17 of 8 Dec 2026); records still undecided go to the independent judges.', 'Sorted by risk: money and legal outcomes first.', 'If you want to, Accept marks a record reviewed by a person (it may then show as Verified); Reject unpublishes it and keeps it, with your reason. A public record\'s substantive change also gets a dated entry on the Corrections page.'] });
  });

  app.post('/review/:id/:action', async (c) => {
    if (!owner(c)) return c.json({ error: 'owner_only', message: 'Only the owner (a Super Administrator) accepts or rejects published records.' }, 403);
    const id = c.req.param('id'), action = c.req.param('action');
    const rec = (await db.query<{ dataset: string; state: string; approval_basis: string }>(`SELECT dataset, state, approval_basis FROM obs_records WHERE id = $1`, [id])).rows[0];
    if (!rec) return c.json({ error: 'not_found' }, 404);
    const d = observatory(rec.dataset);
    if (!d) return c.json({ error: 'not_found' }, 404);
    const s = c.get('staff');
    const me: Actor = { name: s.name, kind: 'person', staffId: s.id };
    const body = (await readJson(c)) ?? {};
    try {
      if (action === 'accept') {
        const b = z.object({ note: z.string().max(1000).optional() }).strict().safeParse(body);
        if (!b.success) return c.json({ error: 'invalid' }, 400);
        if (rec.dataset === 'commitments-tracker') return c.json({ error: 'use_dataset_screen', message: 'Commitments: accept in the Commitments Tracker review (a "not kept" status needs its own acceptance).', href: '#/commitments-tracker' }, 409);
        const r = await acceptOwnerDecisionRecord(db, d, id, me, { note: b.data.note });
        await audit(deps, s, 'monthly_review.accept', id, { dataset: rec.dataset });
        return c.json(r);
      }
      if (action === 'reject') {
        const b = z.object({ reason: z.string().trim().min(3).max(1000) }).strict().safeParse(body);
        if (!b.success) return c.json({ error: 'reason_required' }, 400);
        const r = await moveRecord(db, d, id, rec.state === 'published' ? 'unpublished' : 'rejected', me, b.data.reason);
        await db.query(`UPDATE pub_holds SET state = 'rejected', decided_by = $2, decided_by_staff = $3::uuid, decided_at = now(), decision_note = $4 WHERE subject_type = 'obs_records' AND subject_id = $1 AND state = 'held'`, [id, s.name, s.id, b.data.reason]);
        await audit(deps, s, 'monthly_review.reject', id, { dataset: rec.dataset, reason: b.data.reason, was: rec.state });
        return c.json({ ...r, was: rec.state, correction_suggested: rec.state === 'published' });
      }
      if (action === 'fix') {
        const b = z.object({ fields: z.record(z.string(), z.unknown()).default({}), note: z.string().max(1000).optional() }).strict().safeParse(body);
        if (!b.success) return c.json({ error: 'invalid' }, 400);
        await updateRecord(db, d, id, { fields: b.data.fields }, me, { note: b.data.note ?? 'Fixed in the owner\'s review (Monthly update).' });
        const st = (await db.query<{ state: string; approval_basis: string }>(`SELECT state, approval_basis FROM obs_records WHERE id = $1`, [id])).rows[0]!;
        const r = st.state === 'published' && st.approval_basis === 'owner_decision' && rec.dataset !== 'commitments-tracker'
          ? await acceptOwnerDecisionRecord(db, d, id, me, { note: b.data.note ?? 'Fixed and accepted.' }) : { id, state: st.state };
        await audit(deps, s, 'monthly_review.fix', id, { dataset: rec.dataset, fields: Object.keys(b.data.fields) });
        return c.json(r);
      }
      return c.json({ error: 'not_found' }, 404);
    } catch (e) {
      if (e instanceof ObservatoryError) return c.json({ error: e.code, ...e.extra }, e.status as 400);
      if ((e as { code?: string }).code === '23514') return c.json({ error: 'rule', message: (e as Error).message }, 400);
      throw e;
    }
  });

  app.get('/series', async (c) => c.json({ items: await seriesOverview(db) }));
  app.get('/series/:key', async (c) => {
    if (!seriesDef(c.req.param('key'))) return c.json({ error: 'not_found' }, 404);
    return c.json(await readSeries(db, c.req.param('key'), { breakdowns: true }));
  });
}
