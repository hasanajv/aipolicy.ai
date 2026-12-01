// M6.6 (seven roles, one permission table) and M6.7 (configuration centre: typed settings, write-only secrets).
import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hmac } from '../src/crypto.js';
import { loadConfig } from '../src/config.js';
import { AREAS, areasFor } from '../src/admin/auth.js';
import { ROLES, ROLE_CAPABILITIES, ALL_CAPABILITIES, AREA_KEYS, can, capabilitiesOf, matrix, type Role } from '../src/admin/permissions.js';
import { SETTINGS, SECRETS } from '../src/modules/config/registry.js';
import { resolveSecret, rotateSecrets, getSetting } from '../src/modules/config/store.js';
// The demo panel's copy of the matrix (admin/src/demo-roles.js) must be the same table.
// @ts-expect-error plain JavaScript module of the admin panel
import * as demoRoles from '../../admin/src/demo-roles.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const key32 = () => crypto.randomBytes(32).toString('base64');

/** A signed-in person of a role (session written directly, as in the route sweep). */
async function as(ctx: Ctx, role: Role, email = `${role}@roles.test`) {
  const id = (await ctx.db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,'x',false) RETURNING id`,
    [email, `Test ${role}`, role])).rows[0]!.id;
  const token = crypto.randomBytes(24).toString('base64url');
  await ctx.db.query(`INSERT INTO staff_sessions (token_hash, user_id, stage, expires_at) VALUES ($1,$2,'full', now() + interval '1 hour')`, [hmac(ctx.cfg.hashSecret, `staff-session|${token}`), id]);
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await ctx.app.request('/admin/api' + path, { method, headers: { 'content-type': 'application/json', 'x-admin-request': '1', cookie: `aip_admin=${token}` },
      body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, body: json, text };
  };
  return { id, call };
}
const actions = async (ctx: Ctx) => (await ctx.db.query<{ action: string; detail: any; target: string | null }>('SELECT action, detail, target FROM admin_audit ORDER BY seq')).rows;

// The areas of the five stored roles before M6.6 (auth.ts AREAS on 18 Nov 2026). Nobody gains or loses access.
const BEFORE: Record<string, string[]> = {
  super_admin: ['dashboard', 'audience', 'reports', 'experiments', 'research', 'firewall', 'hub', 'news', 'advisory', 'enquiries', 'newsletter', 'datasets', 'observatories', 'sources', 'team', 'automation', 'jobs', 'activity', 'security'],
  admin: ['dashboard', 'audience', 'reports', 'experiments', 'research', 'firewall', 'hub', 'news', 'advisory', 'enquiries', 'newsletter', 'datasets', 'observatories', 'sources', 'team', 'automation', 'jobs', 'activity'],
  analyst: ['dashboard', 'reports', 'experiments', 'research', 'firewall', 'enquiries', 'datasets', 'observatories', 'sources', 'jobs'],
  editor: ['dashboard', 'audience', 'hub', 'news', 'enquiries', 'newsletter', 'datasets', 'observatories', 'sources', 'jobs'],
  advisor: ['dashboard', 'advisory', 'enquiries'],
};
/** Areas split out of an old one in M6.6 (same people), and the new area. */
const SPLIT: Record<string, string> = { incidents: 'reports', subscribers: 'newsletter' };

describe('M6.6 permission matrix', () => {
  it('seven roles; the table is the only source; existing roles keep exactly their access', () => {
    expect(ROLES).toHaveLength(8);   // the seven of M6.6 plus the Finance Administrator (aipolicy 2.0 Phase 1, migration 278; tested in cost-controls.test.ts)
    for (const r of ROLES) for (const cap of ROLE_CAPABILITIES[r]) expect(ALL_CAPABILITIES).toContain(cap);
    for (const [role, before] of Object.entries(BEFORE)) {
      // Only the areas that existed before M6.6 (and the two split out of them); later areas have their own tests.
      const known = new Set([...BEFORE.super_admin!, ...Object.keys(SPLIT)]);
      const now = areasFor(role as Role).filter((a) => known.has(a));
      const expected = [...before, ...Object.entries(SPLIT).filter(([, from]) => before.includes(from)).map(([a]) => a)];
      expect(new Set(now), role).toEqual(new Set(expected));
    }
    // The configuration centre: administrators; secrets and restricted settings: Super Administrators only.
    expect(rolesHolding('config:view')).toEqual(['super_admin', 'admin']);
    expect(rolesHolding('config:secrets')).toEqual(['super_admin']);
    expect(rolesHolding('config:restricted')).toEqual(['super_admin']);
    expect(rolesHolding('team:assign_roles')).toEqual(['super_admin']);
    expect(rolesHolding('security:view')).toEqual(['super_admin']);
    // A super admin holds everything an admin holds.
    for (const cap of ROLE_CAPABILITIES.admin) expect(can('super_admin', cap)).toBe(true);
    // AREAS is derived from the table.
    for (const a of AREA_KEYS) expect([...AREAS[a]]).toEqual(rolesHolding(`${a}:view`));
    expect(can('nobody', 'dashboard:view')).toBe(false);
  });

  it('least privilege for the new roles: the reviewer only reads; the researcher has no Registry, Advisory or subscribers', () => {
    expect(capabilitiesOf('reviewer').every((c) => c.endsWith(':view'))).toBe(true);
    for (const cap of ['reports:view', 'research:view', 'experiments:view', 'advisory:view', 'firewall:view', 'subscribers:view', 'enquiries:view', 'audience:view', 'team:view', 'activity:view', 'config:view'] as const)
      expect(can('reviewer', cap), cap).toBe(false);
    for (const cap of ['incidents:view', 'hub:view', 'news:view', 'newsletter:view', 'observatories:view', 'sources:view', 'datasets:view', 'jobs:view'] as const) expect(can('reviewer', cap), cap).toBe(true);
    expect(areasFor('researcher')).toEqual(['dashboard', 'experiments', 'firewall']);
    for (const cap of ['reports:view', 'incidents:view', 'research:view', 'advisory:view', 'enquiries:view'] as const) expect(can('researcher', cap), cap).toBe(false);
    // Advisors stay outside the firewall.
    for (const cap of ['reports:view', 'incidents:view', 'experiments:view', 'research:view', 'firewall:view', 'sources:view', 'observatories:view'] as const) expect(can('advisor', cap), cap).toBe(false);
  });

  it('the demo panel shows the same matrix', () => {
    expect(demoRoles.ROLE_CAPABILITIES).toEqual(Object.fromEntries(ROLES.map((r) => [r, [...ROLE_CAPABILITIES[r]]])));
    expect(demoRoles.AREAS).toEqual(Object.fromEntries(AREA_KEYS.map((a) => [a, [...AREAS[a]]])));
    expect(demoRoles.MATRIX).toEqual(JSON.parse(JSON.stringify(matrix())));
  });

  it('server-side: the reviewer reads but changes nothing; the researcher reaches the Lab only', async () => {
    const ctx = await setup();
    const rev = await as(ctx, 'reviewer');
    expect((await rev.call('GET', '/auth/me')).body).toMatchObject({ accountRole: 'reviewer', areas: areasFor('reviewer'), capabilities: capabilitiesOf('reviewer') });
    expect((await rev.call('GET', '/intel/records')).status).toBe(200);
    expect((await rev.call('GET', '/review')).status).toBe(200);
    expect((await rev.call('GET', '/reports')).status).toBe(403);
    expect((await rev.call('GET', '/subscribers')).status).toBe(403);
    const w = await rev.call('POST', '/review/sync');
    expect(w.status).toBe(403);
    expect(w.body).toMatchObject({ error: 'not_allowed', capability: 'dashboard:edit' });
    const res = await as(ctx, 'researcher');
    expect((await res.call('GET', '/experiments')).status).toBe(200);
    expect((await res.call('GET', '/firewall')).status).toBe(200);
    for (const p of ['/reports', '/research/exports', '/incidents/cases', '/engagements', '/enquiries', '/intel/records']) expect((await res.call('GET', p)).status, p).toBe(403);
  });

  it('roles are assigned only by a Super Administrator, always in the activity log; the last one stays', async () => {
    const ctx = await setup();
    const owner = await as(ctx, 'super_admin', 'owner@roles.test');
    const adm = await as(ctx, 'admin', 'adm@roles.test');
    const ed = await as(ctx, 'editor', 'ed@roles.test');
    // The matrix, read-only.
    const m = await adm.call('GET', '/roles');
    expect(m.status).toBe(200);
    expect(m.body.roles.map((r: any) => r.label)).toEqual(['Super Administrator', 'Administrator', 'Research Analyst', 'Editor', 'Researcher', 'Advisor', 'Read-only reviewer', 'Finance Administrator']);
    expect(m.body.canAssign).toBe(false);
    expect((await owner.call('GET', '/roles')).body.canAssign).toBe(true);
    expect((await ed.call('GET', '/roles')).status).toBe(403);
    // An administrator cannot change a role, and may add a person only as a Read-only reviewer.
    const denied = await adm.call('POST', `/team/${ed.id}`, { role: 'analyst' });
    expect(denied.status).toBe(403);
    expect(denied.body.error).toBe('super_admin_only');
    expect((await adm.call('POST', '/team', { email: 'new@roles.test', name: 'New Person', role: 'editor' })).status).toBe(403);
    const added = await adm.call('POST', '/team', { email: 'new@roles.test', name: 'New Person', role: 'reviewer' });
    expect(added.status).toBe(201);
    // Other team work stays with administrators (a name change, no role change).
    expect((await adm.call('POST', `/team/${ed.id}`, { name: 'Edith' })).status).toBe(200);
    expect((await adm.call('POST', `/team/${ed.id}`, { role: 'editor' })).status).toBe(200);   // same role: no change
    // The Super Administrator assigns the role; the person is signed out; the change is in the chained log.
    const ch = await owner.call('POST', `/team/${added.body.id}`, { role: 'researcher' });
    expect(ch.status).toBe(200);
    expect((await ctx.db.query<{ role: string }>('SELECT role FROM staff_users WHERE id = $1', [added.body.id])).rows[0]!.role).toBe('researcher');
    const log = await actions(ctx);
    const entry = log.find((r) => r.action === 'changed the role of a team member to researcher');
    expect(entry?.detail).toMatchObject({ role: 'researcher', previousRole: 'reviewer' });
    expect(log.some((r) => r.action === 'added team member (reviewer)')).toBe(true);
    expect((await owner.call('POST', `/team/${ed.id}`, { role: 'reviewer' })).status).toBe(200);
    expect((await ed.call('GET', '/dashboard')).status).toBe(401);   // signed out by the role change
    // A Super Administrator never changes their own role; another one may change theirs (the guard against removing the
    // last active Super Administrator stays as a second line: it cannot be reached through the panel).
    const second = await as(ctx, 'super_admin', 'second@roles.test');
    expect((await second.call('POST', `/team/${second.id}`, { role: 'admin' })).body.error).toBe('not_on_yourself');
    expect((await owner.call('POST', `/team/${second.id}`, { role: 'admin' })).status).toBe(200);
    expect((await ctx.db.query(`SELECT 1 FROM staff_users WHERE role = 'super_admin' AND active`)).rows).toHaveLength(1);
  });
});

const rolesHolding = (cap: Parameters<typeof can>[1]) => ROLES.filter((r) => can(r, cap));

describe('M6.7 typed settings', () => {
  it('schema, defaults, validation, who may change each, history with the previous value, audit entry', async () => {
    const ctx = await setup();
    const owner = await as(ctx, 'super_admin', 'owner@cfg.test');
    const adm = await as(ctx, 'admin', 'adm@cfg.test');
    const an = await as(ctx, 'analyst', 'an@cfg.test');
    expect((await an.call('GET', '/config')).status).toBe(403);
    const list = await adm.call('GET', '/config');
    expect(list.status).toBe(200);
    expect(list.body.settings.map((s: any) => s.key)).toEqual(SETTINGS.map((s) => s.key));
    // Every setting is at its default, except the four publication switches migration 200 wrote (owner approval 24 Nov 2026, A5.1).
    const M200 = ['publication.public_verification_dimensions', 'publication.legal_status_brief_public', 'publication.incident_brief_fields_public', 'publication.register_provenance_public'];
    expect(list.body.settings.filter((s: any) => !s.isDefault).map((s: any) => s.key).sort()).toEqual([...M200].sort());
    expect(list.body.settings.filter((s: any) => M200.includes(s.key)).every((s: any) => s.value === true && s.updatedBy === 'migration 200')).toBe(true);
    expect(list.body.ai.paused).toBe(true);   // read-only; AI stays paused
    const batch = list.body.settings.find((s: any) => s.key === 'publication.batch_max_low_risk');
    expect(batch).toMatchObject({ value: 25, canEdit: true, editBy: 'admin' });
    expect(list.body.settings.find((s: any) => s.key === 'retention.contact_enquiries')).toMatchObject({ canEdit: false, editBy: 'super_admin' });
    // Validation.
    for (const v of [0, 101, 2.5, '30', null]) expect((await adm.call('PUT', '/config/settings/publication.batch_max_low_risk', { value: v })).status, String(v)).toBe(400);
    expect((await adm.call('PUT', '/config/settings/no.such.key', { value: 1 })).status).toBe(404);
    // A change: value, history (previous value), audit entry.
    expect((await adm.call('PUT', '/config/settings/publication.batch_max_low_risk', { value: 10, reason: 'Start small' })).body).toMatchObject({ ok: true, changed: true, previous: 25, value: 10 });
    expect((await adm.call('PUT', '/config/settings/publication.batch_max_low_risk', { value: 12 })).body).toMatchObject({ previous: 10, value: 12 });
    expect(await getSetting(ctx.db, 'publication.batch_max_low_risk')).toBe(12);
    const h = (await adm.call('GET', '/config/settings/publication.batch_max_low_risk/history')).body.items;
    expect(h.map((x: any) => [x.action, x.previous, x.next, x.by])).toEqual([['set', 10, 12, 'Test admin'], ['set', 25, 10, 'Test admin']]);
    expect(h[1].reason).toBe('Start small');
    expect((await actions(ctx)).filter((r) => r.action === 'changed setting publication.batch_max_low_risk').map((r) => r.detail)).toEqual([
      { previous: 25, value: 10, reason: 'Start small' }, { previous: 10, value: 12 }]);
    // Restricted settings: Super Administrators only.
    const r = await adm.call('PUT', '/config/settings/retention.contact_enquiries', { value: 'months_36' });
    expect(r.status).toBe(403);
    expect(r.body.error).toBe('super_admin_only');
    expect((await owner.call('PUT', '/config/settings/retention.contact_enquiries', { value: 'months_36' })).status).toBe(200);
    expect((await owner.call('PUT', '/config/settings/retention.audit_log', { value: 'months_36' })).status).toBe(400);   // only "no limit" exists
    expect((await owner.call('PUT', '/config/settings/notifications.security_alert_recipients', { value: ['Owner@Example.org', 'owner@example.org'] })).body.value).toEqual(['owner@example.org']);
    expect((await owner.call('PUT', '/config/settings/notifications.security_alert_recipients', { value: ['not an address'] })).status).toBe(400);
    // Reset to the default: history keeps both values.
    expect((await owner.call('DELETE', '/config/settings/retention.contact_enquiries')).body).toMatchObject({ changed: true, previous: 'months_36', value: 'no_limit' });
    expect(await getSetting(ctx.db, 'retention.contact_enquiries')).toBe('no_limit');
    // The history is append-only for every role.
    await expect(ctx.db.query(`UPDATE cfg_history SET next = '1'::jsonb`)).rejects.toThrow(/append-only/);
    await expect(ctx.db.query(`DELETE FROM cfg_history`)).rejects.toThrow(/append-only/);
    // Nothing in the configuration centre touched AI.
    expect((await ctx.db.query(`SELECT 1 FROM settings WHERE key = 'ai.control' AND updated_by NOT LIKE 'first start%'`)).rows).toHaveLength(0);
  });
});

describe('M6.7 write-only secrets', () => {
  const SECRET = 'sk-test-' + crypto.randomBytes(18).toString('hex');

  it('refuses secret writes without CONFIG_SECRETS_KEY; status still answers', async () => {
    const ctx = await setup();
    const owner = await as(ctx, 'super_admin');
    const st = await owner.call('GET', '/config/secrets');
    expect(st.body.keyConfigured).toBe(false);
    expect(st.body.items.map((s: any) => s.name)).toEqual(SECRETS.map((s) => s.name));
    const w = await owner.call('PUT', '/config/secrets/openai_api_key', { value: SECRET });
    expect(w.status).toBe(409);
    expect(w.body.error).toBe('secrets_key_missing');
    expect((await owner.call('POST', '/config/secrets/rotate')).body.error).toBe('secrets_key_missing');
    expect((await ctx.db.query('SELECT 1 FROM cfg_secrets')).rows).toHaveLength(0);
  });

  it('encrypted at rest, never returned, Super Administrators only, history without values, rotation, env wins', async () => {
    const k1 = key32(), k2 = key32();
    const ctx = await setup({ CONFIG_SECRETS_KEY: `1:${k1}` });
    const owner = await as(ctx, 'super_admin');
    const adm = await as(ctx, 'admin');
    // Admins see the status, cannot write.
    expect((await adm.call('GET', '/config/secrets')).status).toBe(200);
    expect((await adm.call('PUT', '/config/secrets/openai_api_key', { value: SECRET })).status).toBe(403);
    expect((await adm.call('DELETE', '/config/secrets/openai_api_key')).status).toBe(403);
    expect((await adm.call('POST', '/config/secrets/rotate')).status).toBe(403);
    // Validation: too short, newline, bad SMTP shape.
    expect((await owner.call('PUT', '/config/secrets/openai_api_key', { value: 'short' })).status).toBe(400);
    expect((await owner.call('PUT', '/config/secrets/openai_api_key', { value: SECRET + '\nX' })).status).toBe(400);
    expect((await owner.call('PUT', '/config/secrets/smtp_url', { value: 'https://not-smtp.example.org' })).status).toBe(400);
    expect((await owner.call('PUT', '/config/secrets/no_such', { value: SECRET })).status).toBe(404);
    const set = await owner.call('PUT', '/config/secrets/openai_api_key', { value: SECRET });
    expect(set.status).toBe(200);
    expect(set.text).not.toContain(SECRET);
    // At rest: ciphertext only.
    const row = (await ctx.db.query<{ ciphertext: unknown; key_version: number }>(`SELECT ciphertext, key_version FROM cfg_secrets WHERE name = 'openai_api_key'`)).rows[0]!;
    expect(Buffer.from(row.ciphertext as Uint8Array).toString('latin1')).not.toContain(SECRET);
    expect(row.key_version).toBe(1);
    // Never returned: status, history, audit, the whole config page.
    for (const p of ['/config/secrets', '/config/secrets/openai_api_key/history', '/config', '/activity']) {
      const r = await owner.call('GET', p);
      expect(r.status, p).toBe(200);
      expect(r.text, p).not.toContain(SECRET);
      expect(r.text, p).not.toContain(SECRET.slice(-4) + '"');
    }
    const st = (await owner.call('GET', '/config/secrets')).body.items.find((s: any) => s.name === 'openai_api_key');
    expect(st).toMatchObject({ stored: true, setBy: 'Test super_admin', keyVersion: 1, needsRotation: false, envSet: false, effective: 'stored' });
    expect(Object.keys(st)).not.toContain('value');
    const log = await actions(ctx);
    expect(JSON.stringify(log)).not.toContain(SECRET);
    expect(log.some((r) => r.action === 'set secret openai_api_key')).toBe(true);
    // Server-side consumers get it (environment wins when set); a ciphertext moved to another name does not open.
    expect(await resolveSecret(ctx.db, ctx.cfg, 'openai_api_key', {})).toBe(SECRET);
    expect(await resolveSecret(ctx.db, ctx.cfg, 'openai_api_key', { OPENAI_API_KEY: 'from-env-value' })).toBe('from-env-value');
    await ctx.db.query(`INSERT INTO cfg_secrets (name, ciphertext, key_version, set_by) SELECT 'anthropic_api_key', ciphertext, key_version, 'copy' FROM cfg_secrets WHERE name = 'openai_api_key'`);
    expect(await resolveSecret(ctx.db, ctx.cfg, 'anthropic_api_key', {})).toBeUndefined();
    await ctx.db.query(`DELETE FROM cfg_secrets WHERE name = 'anthropic_api_key'`);
    // Replace, then rotate to a new key version.
    expect((await owner.call('PUT', '/config/secrets/openai_api_key', { value: SECRET + 'b' })).body.replaced).toBe(true);
    const cfg2 = loadConfig({ ...process.env, NODE_ENV: 'test', DATABASE_URL: 'x', HASH_SECRET: ctx.cfg.hashSecret.toString('base64'),
      REPORT_ENCRYPTION_KEYS: `1:${[...ctx.cfg.reportKeys.values()][0]!.toString('base64')}`, CONFIG_SECRETS_KEY: `1:${k1},2:${k2}` });
    const rot = await rotateSecrets(ctx.db, cfg2, { id: null, name: 'test' });
    expect(rot).toMatchObject({ secrets: 1, rotated: 1, unreadable: [], keyVersion: 2 });
    expect((await ctx.db.query<{ key_version: number }>(`SELECT key_version FROM cfg_secrets`)).rows[0]!.key_version).toBe(2);
    const onlyNew = loadConfig({ NODE_ENV: 'test', DATABASE_URL: 'x', HASH_SECRET: ctx.cfg.hashSecret.toString('base64'),
      REPORT_ENCRYPTION_KEYS: `1:${[...ctx.cfg.reportKeys.values()][0]!.toString('base64')}`, CONFIG_SECRETS_KEY: `2:${k2}` });
    expect(await resolveSecret(ctx.db, onlyNew, 'openai_api_key', {})).toBe(SECRET + 'b');
    // The old key (version 1 only) can no longer read it: needs rotation is reported by the running server.
    expect((await owner.call('GET', '/config/secrets')).body.items.find((s: any) => s.name === 'openai_api_key').needsRotation).toBe(true);
    // History: events, never values.
    const h = (await owner.call('GET', '/config/secrets/openai_api_key/history')).body.items;
    expect(h.map((x: any) => x.action)).toEqual(['rotated', 'set', 'set']);
    expect(JSON.stringify(h)).not.toContain(SECRET);
    // Clear.
    expect((await owner.call('DELETE', '/config/secrets/openai_api_key')).body.cleared).toBe(true);
    expect((await owner.call('GET', '/config/secrets')).body.items.find((s: any) => s.name === 'openai_api_key')).toMatchObject({ stored: false, effective: 'none' });
  });

  it('CONFIG_SECRETS_KEY must not reuse a report or two-step key', () => {
    const k = key32();
    expect(() => loadConfig({ NODE_ENV: 'test', DATABASE_URL: 'x', HASH_SECRET: key32(), REPORT_ENCRYPTION_KEYS: `1:${k}`, CONFIG_SECRETS_KEY: `1:${k}` })).toThrow(/must not reuse/);
    const t = key32();
    expect(() => loadConfig({ NODE_ENV: 'test', DATABASE_URL: 'x', HASH_SECRET: key32(), REPORT_ENCRYPTION_KEYS: `1:${key32()}`, STAFF_TOTP_KEYS: `1:${t}`, CONFIG_SECRETS_KEY: `1:${t}` })).toThrow(/must not reuse/);
    expect(() => loadConfig({ NODE_ENV: 'test', DATABASE_URL: 'x', HASH_SECRET: key32(), REPORT_ENCRYPTION_KEYS: `1:${key32()}`, CONFIG_SECRETS_KEY: '1:short' })).toThrow(/32 bytes/);
  });
});
