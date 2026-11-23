// Admin API of the AI Governance Implementation Observatory (migration 145; docs/GOVERNANCE-IMPLEMENTATION.md), mounted at
// /admin/api/governance. Guards (permission table, admin/permissions.ts):
//   /governance/approval/…  observatories:approve_indicators — researchers and the Super Administrator: the codebook as it
//                           stands and the decisions (approve / withdraw an indicator version, approve a scoring methodology)
//   /governance/…           observatories:view / observatories:edit — the workspace (codebook editing, observations,
//                           proposals); prepare and derive: administrators (checked here)
//
//   GET  /                               counts by status, layer, dimension; observation states; scoring status
//   GET  /indicators                     the codebook (?status, dimension, layer)
//   POST /indicators                     a new draft indicator
//   GET  /indicators/:id                 one entry with versions and decisions
//   PUT  /indicators/:id                 edit (a new version; an approved entry becomes a draft again)
//   GET  /observations                   list (?indicator, jurisdiction, review_state, origin, page)
//   POST /observations                   a person records an observation (value with source and evidence, or a missing state)
//   POST /observations/:id/decide        confirm or reject a proposal (reject needs a reason)
//   POST /observations/:id/withdraw      withdraw (with a reason)
//   GET  /jurisdictions                  the jurisdictions in scope (for the form)
//   GET  /methodologies                  scoring methodology records and the scoring status (nothing computes)
//   POST /methodologies                  record a draft methodology
//   POST /prepare                        admins: write the draft codebook (never overwriting) and propose values
//   POST /derive                         admins: propose values from the platform's published data again
//   GET  /approval                       researchers: entries awaiting a decision and the decided ones, scoring status
//   GET  /approval/indicators/:id        researchers: one entry as it stands, with versions and decisions
//   POST /approval/indicators/:id        researchers: { decision: approve | withdraw, methodology_ref, note, version }
//   POST /approval/methodologies/:id     researchers: { decision: approve | withdraw, reference }
// Every change writes the activity log. No AI.
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { audit, isAdminRole, type AdminEnv } from './auth.js';
import { can } from './permissions.js';
import {
  GovError, createIndicator, decideIndicator, decideMethodology, decideObservation, getIndicator, listIndicators, listMethodologies, listObservations, overview, prepareGovernance,
  recordMethodology, recordObservation, scoringStatus, updateIndicator, withdrawObservation, deriveProposals, RULES, LAYERS, VALUE_STATUSES, type Actor,
} from '../modules/datasets/governance-implementation/index.js';

const CONSTRAINTS: Record<string, string> = {
  gov_indicator_approved_by_a_person: 'Only a researcher approves an indicator, with the date and the methodology reference.',
  gov_indicator_complete_when_approved: 'An approved indicator needs every codebook field.',
  gov_indicator_categorical_has_values: 'A categorical indicator needs its list of values, each with a definition.',
  gov_indicator_not_composite: 'An indicator is never a score, an index, a rank or a composite: each indicator is observed on its own.',
  gov_indicator_approved_is_frozen: 'An approved indicator is frozen: a change makes a new version, which is a draft until a researcher approves it.',
  gov_obs_value_with_source_and_evidence: 'A value needs its source and the evidence (a quotation or the published records it rests on).',
  gov_obs_missing_has_no_value: 'A missing-data state (not collected, not applicable, no evidence found) carries no value.',
  gov_obs_no_evidence_found_documented: '"No evidence found" needs what was searched and the date of the search.',
  gov_obs_not_applicable_explained: '"Not applicable" needs the reason in the coding note.',
  gov_obs_confirmed_by_a_person: 'Only a person confirms an observation.',
  gov_obs_derived_states_a_value: 'A derivation proposes only values, never a missing-data state.',
  gov_observation_matches_indicator: 'The value does not have the indicator\'s type (a code of its list, a whole count, an amount with its currency, a date or a text).',
  gov_methodology_approved_by_a_person: 'Only a researcher approves a methodology, with its reference.',
};

export function governanceAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const actor = (c: any): Actor => { const s = c.get('staff'); return { name: s.name, staffId: s.id, role: s.accountRole ?? s.role }; };
  const body = async (c: any) => (await c.req.json().catch(() => null)) ?? {};
  const fail = (c: any, e: unknown) => {
    if (e instanceof GovError) return c.json({ error: e.code, ...(e.detail ? { detail: e.detail } : {}) }, e.status);
    const pg = e as { code?: string; constraint?: string; message?: string };
    if (pg.code === '23514' || pg.code === '23505' || pg.code === '23503') {
      const name = pg.constraint ?? Object.keys(CONSTRAINTS).find((k) => pg.message?.includes(k)) ?? '';
      if (pg.code === '23505') return c.json({ error: 'observation_exists', message: 'A confirmed observation for this indicator, jurisdiction and period exists.' }, 409);
      if (pg.code === '23503') return c.json({ error: 'invalid', message: 'Unknown jurisdiction or indicator.' }, 400);
      return c.json({ error: 'invalid', message: CONSTRAINTS[name] ?? 'A value breaks a rule of the observatory.', constraint: name || null }, 400);
    }
    throw e;
  };
  const vocab = { layers: LAYERS, value_states: VALUE_STATUSES, rules: Object.fromEntries(Object.values(RULES).map((r) => [r.id, r.label])) };

  // ---------------------------------------------------------------- researchers' approval (observatories:approve_indicators)
  app.get('/approval', async (c) => {
    const items = await listIndicators(db);
    return c.json({ awaiting: items.filter((i) => i.status === 'draft'), approved: items.filter((i) => i.status === 'approved'), withdrawn: items.filter((i) => i.status === 'withdrawn'),
      methodologies: await listMethodologies(db), scoring: await scoringStatus(db), vocab });
  });
  app.get('/approval/indicators/:id', async (c) => {
    const i = await getIndicator(db, c.req.param('id'));
    return i ? c.json({ indicator: i, vocab }) : c.json({ error: 'not_found' }, 404);
  });
  app.post('/approval/indicators/:id', async (c) => {
    try {
      const b = await body(c);
      const r = await decideIndicator(db, c.req.param('id'), b, actor(c));
      await audit(deps, c.get('staff'), `${b.decision === 'approve' ? 'approved' : 'withdrew'} a governance indicator (version ${r.version})`, r.id, { methodology_ref: String(b.methodology_ref ?? '').slice(0, 200) });
      return c.json({ indicator: r });
    } catch (e) { return fail(c, e); }
  });
  app.post('/approval/methodologies/:id', async (c) => {
    try {
      const b = await body(c);
      const r = await decideMethodology(db, c.req.param('id'), b, actor(c));
      await audit(deps, c.get('staff'), `${b.decision === 'approve' ? 'approved' : 'withdrew'} a scoring methodology record (nothing is computed)`, r.id);
      return c.json({ methodology: r, scoring: await scoringStatus(db) });
    } catch (e) { return fail(c, e); }
  });

  // ---------------------------------------------------------------- workspace (observatories)
  app.get('/', async (c) => c.json({ ...(await overview(db)), vocab, can: { prepare: isAdminRole(c.get('staff').role), approve: can(c.get('staff').accountRole, 'observatories:approve_indicators') } }));
  app.get('/indicators', async (c) => c.json({ items: await listIndicators(db, { status: c.req.query('status') || undefined, dimension: c.req.query('dimension') || undefined, layer: c.req.query('layer') || undefined }), vocab }));
  app.post('/indicators', async (c) => {
    try {
      const r = await createIndicator(db, await body(c), actor(c));
      await audit(deps, c.get('staff'), 'created a draft governance indicator', r.id);
      return c.json({ indicator: r }, 201);
    } catch (e) { return fail(c, e); }
  });
  app.get('/indicators/:id', async (c) => {
    const i = await getIndicator(db, c.req.param('id'));
    return i ? c.json({ indicator: i, vocab }) : c.json({ error: 'not_found' }, 404);
  });
  app.put('/indicators/:id', async (c) => {
    try {
      const r = await updateIndicator(db, c.req.param('id'), await body(c), actor(c));
      if (r.new_version) await audit(deps, c.get('staff'), `edited a governance indicator (version ${r.indicator.version}${r.was_approved ? ', approval needed again' : ''})`, r.indicator.id, { changed: r.changed });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });
  app.get('/observations', async (c) => {
    const q = (k: string) => c.req.query(k) || undefined;
    return c.json(await listObservations(db, { indicator: q('indicator'), jurisdiction: q('jurisdiction'), review_state: q('review_state'), origin: q('origin'), page: Number(q('page') ?? 1) || 1 }));
  });
  app.post('/observations', async (c) => {
    try {
      const r = await recordObservation(db, await body(c), actor(c));
      await audit(deps, c.get('staff'), `recorded a governance observation (${r.value_status})`, `${r.indicator_id}:${r.jurisdiction}:${r.period}`);
      return c.json({ observation: r }, 201);
    } catch (e) { return fail(c, e); }
  });
  app.post('/observations/:id{[0-9]+}/decide', async (c) => {
    try {
      const b = await body(c);
      const r = await decideObservation(db, Number(c.req.param('id')), b, actor(c));
      await audit(deps, c.get('staff'), `${b.decision === 'confirm' ? 'confirmed' : 'rejected'} a proposed governance observation`, `${r.indicator_id}:${r.jurisdiction}:${r.period}`, b.note ? { note: String(b.note).slice(0, 300) } : undefined);
      return c.json({ observation: r });
    } catch (e) { return fail(c, e); }
  });
  app.post('/observations/:id{[0-9]+}/withdraw', async (c) => {
    try {
      const b = await body(c);
      const r = await withdrawObservation(db, Number(c.req.param('id')), b.reason, actor(c));
      await audit(deps, c.get('staff'), 'withdrew a governance observation', `${r.indicator_id}:${r.jurisdiction}:${r.period}`, { reason: String(b.reason).slice(0, 300) });
      return c.json({ observation: r });
    } catch (e) { return fail(c, e); }
  });
  app.get('/jurisdictions', async (c) => c.json({ items: (await db.query(`SELECT code, name, kind FROM countries ORDER BY name`)).rows }));
  app.get('/methodologies', async (c) => c.json({ items: await listMethodologies(db), scoring: await scoringStatus(db) }));
  app.post('/methodologies', async (c) => {
    try {
      const r = await recordMethodology(db, await body(c), actor(c));
      await audit(deps, c.get('staff'), 'recorded a draft scoring methodology (nothing is computed)', r.id);
      return c.json({ methodology: r }, 201);
    } catch (e) { return fail(c, e); }
  });
  app.post('/prepare', async (c) => {
    if (!isAdminRole(c.get('staff').role)) return c.json({ error: 'not_allowed' }, 403);
    const r = await prepareGovernance(db, `prepare by ${c.get('staff').name}`);
    await audit(deps, c.get('staff'), 'wrote the draft governance codebook and proposed values from the platform\'s published data', 'governance-implementation', { created: r.codebook.created });
    return c.json(r);
  });
  app.post('/derive', async (c) => {
    if (!isAdminRole(c.get('staff').role)) return c.json({ error: 'not_allowed' }, 403);
    const r = await deriveProposals(db, `derive by ${c.get('staff').name}`);
    await audit(deps, c.get('staff'), 'proposed governance values from the platform\'s published data', 'governance-implementation');
    return c.json({ derivation: r });
  });
  return app;
}
