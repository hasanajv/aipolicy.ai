// Admin: Research → Index (the aipolicy AI Accountability Index; Monday prompt of 7 Dec 2026, Phase 6;
// docs/ACCOUNTABILITY-INDEX.md). Mounted at /admin/api/accountability-index (area experiments: Research).
//
//   GET  /                         the current edition (the newest that is not superseded) with coverage per
//                                  jurisdiction and pillar, what changed since the last edition and why, robustness,
//                                  the top and bottom five with their evidence (for the owner's OK), the settings,
//                                  the version history and the challenges received
//   POST /compute                  compute a new draft edition now from the published records
//   POST /editions/:id/publish     { owner_ok }   "Publish this month's index" (owner only; the first public edition
//                                  needs owner_ok: true — the owner's OK of the ASK)
//   POST /editions/:id/withhold    { reason }     the owner withholds an edition (kept, never shown)
//   GET  /editions/:id.csv         all indicators and scores of any edition
//   POST /challenges/:id/decide    { decision: accepted|rejected, note, correction? }   an accepted challenge becomes a
//                                  dated public correction; the next edition recomputes from the corrected records
// Every decision is in the activity log. No AI.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { PILLARS, INDICATORS } from '../modules/accountability-index/indicators.js';
import { computeEdition, publishEdition, withholdEdition, latestAny, getEdition, listEditions, settings, listChallenges, listCorrections, decideChallenge, editionCsv, IndexError, type EditionRow } from '../modules/accountability-index/edition.js';

/** The owner's view of an edition: coverage, changes, robustness, top and bottom five with evidence. */
export function adminView(e: EditionRow) {
  const units = e.data.units;
  const scored = units.filter((u) => u.kind === 'country' && u.scored).sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0) || a.code.localeCompare(b.code));
  const withEvidence = (u: typeof units[number]) => ({ code: u.code, name: u.name, score: u.score, rank_text: u.rank_text, gap: u.gap,
    evidence: INDICATORS.map((i) => ({ indicator: i.id, value: u.indicators[i.id]!.value, records: u.indicators[i.id]!.evidence.slice(0, 3) })) });
  return {
    id: e.id, edition: e.edition.slice(0, 7), version: e.version, status: e.status, label: e.label, method_version: e.method_version, computed_at: e.computed_at, computed_by: e.computed_by,
    published_at: e.published_at, published_by: e.published_by, withheld_reason: e.withheld_reason, summary: e.summary,
    coverage: units.map((u) => ({ code: u.code, name: u.name, kind: u.kind, scored: u.scored, score: u.score, gap: u.gap, rank_text: u.rank_text,
      pillars: Object.fromEntries(PILLARS.map((p) => [p.id, { recorded: u.pillars[p.id].recorded, of: u.pillars[p.id].of, needed: u.pillars[p.id].needed, complete: u.pillars[p.id].complete, score: u.pillars[p.id].score }])) })),
    changes: e.changes, robustness: e.data.robustness, sources_not_used: e.data.sources_not_used,
    top5: scored.slice(0, 5).map(withEvidence), bottom5: scored.slice(-5).reverse().map(withEvidence),
  };
}

export function accountabilityIndexAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const who = (c: any) => { const s = c.get('staff'); return { name: s.name, role: s.accountRole }; };
  const fail = (c: any, e: unknown) => { if (e instanceof IndexError) return c.json({ error: e.code, message: e.message }, e.status); throw e; };
  app.get('/', async (c) => {
    const e = await latestAny(db);
    return c.json({ settings: await settings(db), edition: e ? adminView(e) : null, editions: await listEditions(db), challenges: await listChallenges(db), corrections: await listCorrections(db),
      pillars: PILLARS, indicators: INDICATORS.map((i) => ({ id: i.id, pillar: i.pillar, name: i.name })) });
  });
  app.post('/compute', async (c) => {
    const s = c.get('staff');
    const e = await computeEdition(db, { by: `admin: ${s.name}` });
    await audit(deps, s, 'accountability_index.compute', String(e.id), { edition: e.edition, version: e.version });
    return c.json(adminView(e));
  });
  app.post('/editions/:id/publish', async (c) => {
    const b = z.object({ owner_ok: z.boolean().optional() }).safeParse((await readJson(c)) ?? {});
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    try {
      const e = await publishEdition(db, Number(c.req.param('id')), who(c), { ownerOk: b.data.owner_ok });
      await audit(deps, c.get('staff'), 'accountability_index.publish', String(e.id), { edition: e.edition, version: e.version, owner_ok: !!b.data.owner_ok });
      return c.json(adminView(e));
    } catch (e) { return fail(c, e); }
  });
  app.post('/editions/:id/withhold', async (c) => {
    const b = z.object({ reason: z.string().trim().min(3).max(2000) }).safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'reason_required', message: 'Say why the edition is withheld.' }, 400);
    try {
      const e = await withholdEdition(db, Number(c.req.param('id')), who(c), b.data.reason);
      await audit(deps, c.get('staff'), 'accountability_index.withhold', String(e.id), { reason: b.data.reason });
      return c.json(adminView(e));
    } catch (e) { return fail(c, e); }
  });
  app.get('/editions/:file', async (c) => {
    const m = /^(\d+)\.csv$/.exec(c.req.param('file'));
    const e = m ? await getEdition(db, Number(m[1])) : null;
    if (!e) return c.json({ error: 'not_found' }, 404);
    return new Response(editionCsv(e), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="accountability-index-${e.edition.slice(0, 7)}-v${e.version}-${e.status}.csv"` } });
  });
  app.post('/challenges/:id/decide', async (c) => {
    const b = z.object({ decision: z.enum(['accepted', 'rejected']), note: z.string().trim().min(3).max(4000), correction: z.string().trim().max(2000).optional().nullable() }).safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', message: 'A decision and a note are needed.' }, 400);
    try {
      await decideChallenge(db, Number(c.req.param('id')), who(c), b.data);
      await audit(deps, c.get('staff'), `accountability_index.challenge_${b.data.decision}`, c.req.param('id'), { note: b.data.note });
      return c.json({ ok: true, challenges: await listChallenges(db), corrections: await listCorrections(db) });
    } catch (e) { return fail(c, e); }
  });
  return app;
}
