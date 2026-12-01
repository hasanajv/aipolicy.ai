// Admin: the AI Law Provision Matrix (docs/LAW-PROVISION-MATRIX.md). Mounted at /admin/api/law-provisions behind the
// Law & Standards area ('hub'): the people who maintain the law records review the cells coded from them.
//
//   GET  /                           codebook, laws, coverage, cells awaiting review, re-check and routine re-check counts
//   GET  /laws/:id                   one law with every cell (all states)
//   GET  /cells/:id/history          the trail of one cell
//   PUT  /cells/:id { …fields, reason? }             a person corrects a cell (value, article, quotation, note, structured values)
//   POST /cells/decide { ids, decision, reason? }    approve | reject | unpublish | reopen | recheck_done (one or many cells)
//   POST /import                     administrators: load the coded release in api/data/law-provisions/ as candidates
//   PUT  /public-api { on }          Super Administrator: the public API switch
//   GET  /thresholds                 threshold values of the threshold provision (migration 355)
//   POST /thresholds/decide { ids, decision, reason? }   approve | reject | unpublish (a person)
import fs from 'node:fs';
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, isAdminRole, type AdminEnv } from './auth.js';
import { decideThresholdValues, thresholdValues } from '../modules/datasets/law-provisions/thresholds.js';
import { LpmError, adminLaw, adminOverview, cellHistory, decideCells, importRelease, setPublicApi, updateCell, type Actor, type Decision, type Release } from '../modules/datasets/law-provisions/store.js';

export const RELEASE_FILE = new URL('../../data/law-provisions/release-1.json', import.meta.url);

export function lawProvisionAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const fail = (c: any, e: unknown) => {
    if (e instanceof LpmError) return c.json({ error: e.code, message: e.message }, e.status);
    const pg = e as { code?: string; constraint?: string; message?: string };
    if (pg?.code === '23514') return c.json({ error: 'invalid', message: `The database refused the cell (${pg.constraint ?? 'a rule of the matrix'}).` }, 400);
    throw e;
  };
  const actorOf = (c: any): Actor => { const s = c.get('staff'); return { kind: 'person', name: s.name, staffId: s.id }; };

  app.get('/', async (c) => {
    const s = c.get('staff');
    return c.json({ ...(await adminOverview(db)), can: { review: true, import: isAdminRole(s.role), switch: s.superAdmin === true }, sample: false });
  });

  app.get('/laws/:id', async (c) => { try { return c.json(await adminLaw(db, c.req.param('id'))); } catch (e) { return fail(c, e); } });

  app.get('/cells/:id/history', async (c) => /^\d+$/.test(c.req.param('id')) ? c.json({ history: await cellHistory(db, c.req.param('id')) }) : c.json({ error: 'not_found' }, 404));

  app.put('/cells/:id', async (c) => {
    const b = await readJson(c);
    if (!/^\d+$/.test(c.req.param('id')) || !b || typeof b !== 'object' || Array.isArray(b)) return c.json({ error: 'invalid', message: 'an object of fields is required' }, 400);
    try {
      const { reason, ...patch } = b as Record<string, unknown>;
      const r = await updateCell(db, c.req.param('id'), patch, actorOf(c), typeof reason === 'string' ? reason : undefined);
      if (r.changed) await audit(deps, c.get('staff'), 'corrected a cell of the AI Law Provision Matrix', `${r.cell.law_id}/${r.cell.provision_key}`, { version: r.cell.version });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });

  app.post('/cells/decide', async (c) => {
    const b = (await readJson(c)) as { ids?: unknown; decision?: unknown; reason?: unknown } | undefined;
    if (!b || !Array.isArray(b.ids) || typeof b.decision !== 'string') return c.json({ error: 'invalid', message: '{ ids: [...], decision } is required' }, 400);
    try {
      const r = await decideCells(db, b.ids as (string | number)[], b.decision as Decision, actorOf(c), typeof b.reason === 'string' ? b.reason : undefined);
      await audit(deps, c.get('staff'), `AI Law Provision Matrix: ${b.decision} (${r.done} cell${r.done === 1 ? '' : 's'})`, 'law-provisions', { ids: (b.ids as unknown[]).slice(0, 200), reason: b.reason ?? null });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });

  app.get('/thresholds', async (c) => c.json(await thresholdValues(db, { state: c.req.query('state') || undefined })));

  app.post('/thresholds/decide', async (c) => {
    const b = (await readJson(c)) as { ids?: unknown; decision?: unknown; reason?: unknown } | undefined;
    if (!b || !Array.isArray(b.ids) || !['approve', 'reject', 'unpublish'].includes(String(b.decision))) return c.json({ error: 'invalid', message: '{ ids: [...], decision: approve | reject | unpublish } is required' }, 400);
    try {
      const r = await decideThresholdValues(db, b.ids as (string | number)[], b.decision as 'approve', actorOf(c), typeof b.reason === 'string' ? b.reason : undefined);
      await audit(deps, c.get('staff'), `AI Law Provision Matrix thresholds: ${b.decision} (${r.done})`, 'law-provisions', { ids: (b.ids as unknown[]).slice(0, 200), reason: b.reason ?? null });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });

  app.post('/import', async (c) => {
    const s = c.get('staff');
    if (!isAdminRole(s.role)) return c.json({ error: 'forbidden', message: 'Administrators only' }, 403);
    try {
      const rel = JSON.parse(fs.readFileSync(RELEASE_FILE, 'utf8')) as Release;
      // The import is a system step on purpose: imported cells are candidates, whoever presses the button.
      const r = await importRelease(db, rel, { kind: 'system', name: `import ${rel.release} (started by ${s.name})` });
      await audit(deps, s, 'imported a coded release into the AI Law Provision Matrix', rel.release, { laws_added: r.laws_added, cells_added: r.cells_added, skipped: r.laws_skipped });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });

  app.put('/public-api', async (c) => {
    const s = c.get('staff');
    if (!s.superAdmin) return c.json({ error: 'super_admin_only', message: 'Only a Super Administrator (the owner) switches the public API of the matrix.' }, 403);
    const b = (await readJson(c)) as { on?: unknown } | undefined;
    if (!b || typeof b.on !== 'boolean') return c.json({ error: 'invalid', message: '{ on: true | false } is required' }, 400);
    await setPublicApi(db, b.on, s.name);
    await audit(deps, s, `switched the public API of the AI Law Provision Matrix ${b.on ? 'on' : 'off'}`, 'law-provisions', { on: b.on });
    return c.json({ public_api: b.on });
  });
  return app;
}
