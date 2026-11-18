// M6.7 — configuration centre, mounted at /admin/api/config (area 'config': Administrators and Super Administrators).
//
//   GET    /config                              typed settings (value, default, who may change, last change), where every
//                                               other setting lives, AI status (read-only: AI stays paused)
//   GET    /config/settings/:key/history        change history with the previous values
//   PUT    /config/settings/:key                { value, reason? }  config:edit, or config:restricted for restricted ones
//   DELETE /config/settings/:key                back to the default (same rights)
//   GET    /config/secrets                      set / not set, by whom, when, key version, environment override; NEVER a value
//   GET    /config/secrets/:name/history        set / cleared / re-encrypted events (no values)
//   PUT    /config/secrets/:name                { value }  config:secrets (Super Administrators); refused without CONFIG_SECRETS_KEY
//   DELETE /config/secrets/:name                config:secrets
//   POST   /config/secrets/rotate               re-encrypt every stored secret with the current key version (config:secrets)
//
// The route table (admin/permissions.ts) already requires config:view / config:edit / config:secrets per route; the
// restricted-setting check is the only finer one and is done here. Every change writes cfg_history and admin_audit.
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import type { AdminEnv } from './auth.js';
import { can } from './permissions.js';
import { ELSEWHERE, settingDef, secretDef } from '../modules/config/registry.js';
import { whatsAppState } from '../account/whatsapp.js';
import { ConfigError, listSettings, setSetting, resetSetting, changeHistory, secretStatus, setSecret, clearSecret, rotateSecrets, type Actor } from '../modules/config/store.js';
import { readAiControl } from '../ai/control.js';

export function configAdmin(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<AdminEnv>();
  const actor = (c: Context<AdminEnv>): Actor => ({ id: c.get('staff').id, name: c.get('staff').name });
  const mayEdit = (c: Context<AdminEnv>, editBy: 'admin' | 'super_admin') => can(c.get('staff').accountRole, editBy === 'super_admin' ? 'config:restricted' : 'config:edit');
  const fail = (c: Context<AdminEnv>, e: unknown) => {
    if (e instanceof ConfigError) return c.json({ error: e.code, message: e.message !== e.code ? e.message : undefined }, e.status);
    throw e;
  };
  const reason = z.string().trim().max(300).optional();

  app.get('/', async (c) => {
    const ai = await readAiControl(db, cfg.ai.startPaused ?? true);
    const settings = (await listSettings(db)).map((s) => ({ ...s, canEdit: mayEdit(c, s.editBy) }));
    return c.json({ settings, elsewhere: ELSEWHERE, ai: { paused: ai.paused, note: 'AI is controlled only in Settings → AI & automation; the configuration centre does not change it.' },
      canSecrets: can(c.get('staff').accountRole, 'config:secrets'),
      // WhatsApp sign-in: on/off and which of its values are present (never a value; docs/WHATSAPP-SETUP.md).
      whatsapp: await whatsAppState(db, cfg) });
  });

  app.get('/settings/:key/history', async (c) => {
    if (!settingDef(c.req.param('key'))) return c.json({ error: 'not_found' }, 404);
    return c.json({ items: await changeHistory(db, 'setting', c.req.param('key')) });
  });
  app.put('/settings/:key', async (c) => {
    const def = settingDef(c.req.param('key'));
    if (!def) return c.json({ error: 'not_found' }, 404);
    if (!mayEdit(c, def.editBy)) return c.json({ error: 'super_admin_only', message: 'Only a Super Administrator changes this setting.' }, 403);
    const b = z.object({ value: z.unknown(), reason }).strict().safeParse(await readJson(c));
    if (!b.success || !('value' in (b.data as object))) return c.json({ error: 'invalid' }, 400);
    try { return c.json({ ok: true, ...(await setSetting(db, def.key, b.data.value, actor(c), b.data.reason)) }); } catch (e) { return fail(c, e); }
  });
  app.delete('/settings/:key', async (c) => {
    const def = settingDef(c.req.param('key'));
    if (!def) return c.json({ error: 'not_found' }, 404);
    if (!mayEdit(c, def.editBy)) return c.json({ error: 'super_admin_only', message: 'Only a Super Administrator changes this setting.' }, 403);
    try { return c.json({ ok: true, ...(await resetSetting(db, def.key, actor(c))) }); } catch (e) { return fail(c, e); }
  });

  // ---------------------------------------------------------------- write-only secrets
  app.get('/secrets', async (c) => c.json(await secretStatus(db, cfg)));
  app.get('/secrets/:name/history', async (c) => {
    if (!secretDef(c.req.param('name'))) return c.json({ error: 'not_found' }, 404);
    return c.json({ items: await changeHistory(db, 'secret', c.req.param('name')) });
  });
  app.post('/secrets/rotate', async (c) => {
    try { return c.json({ ok: true, ...(await rotateSecrets(db, cfg, actor(c))) }); } catch (e) { return fail(c, e); }
  });
  app.put('/secrets/:name', async (c) => {
    if (!secretDef(c.req.param('name'))) return c.json({ error: 'not_found' }, 404);
    const b = z.object({ value: z.string().max(4096) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    // The answer never echoes the value.
    try { return c.json(await setSecret(db, cfg, c.req.param('name'), b.data.value, actor(c))); } catch (e) { return fail(c, e); }
  });
  app.delete('/secrets/:name', async (c) => {
    try { return c.json(await clearSecret(db, c.req.param('name'), actor(c))); } catch (e) { return fail(c, e); }
  });

  return app;
}
