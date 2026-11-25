// Phase 6 remainder: M6.3 dataset workspaces, M6.4 source health dashboard, M6.5 universal admin search with saved
// searches (docs/ADMIN-CONTROL-CENTRE.md §7–§9). Both engines. Every figure is seeded here and read back through the
// admin API with the roles' own sessions.
import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hmac } from '../src/crypto.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
async function person(ctx: Ctx, role: string, name = `Test ${role}`) {
  const id = (await ctx.db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password, totp_enabled) VALUES ($1,$2,$3,'x',false,true) RETURNING id`,
    [`${role}-${crypto.randomBytes(4).toString('hex')}@staff.test`, name, role])).rows[0]!.id;
  const token = crypto.randomBytes(24).toString('base64url');
  await ctx.db.query(`INSERT INTO staff_sessions (token_hash, user_id, stage, expires_at) VALUES ($1,$2,'full', now() + interval '1 hour')`, [hmac(ctx.cfg.hashSecret, `staff-session|${token}`), id]);
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await ctx.app.request('/admin/api' + path, { method, headers: { 'content-type': 'application/json', 'x-admin-request': '1', cookie: `aip_admin=${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) as any };
  };
  return { id, name, call };
}
const q = (ctx: Ctx, sql: string, p: unknown[] = []) => ctx.db.query<any>(sql, p);
const hex = () => crypto.randomBytes(4).toString('hex').toUpperCase();
async function obsRecord(ctx: Ctx, title: string, state = 'candidate', dataset = 'enforcement', type = 'enf_actions', prefix = 'EN') {
  const id = `${prefix}-${hex()}`;
  await q(ctx, `INSERT INTO obs_records (id, dataset, record_type, key, title, state, origin, created_by, created_by_kind) VALUES ($1,$2,$3,$4,$5,$6,'manual','test','person')`, [id, dataset, type, `manual:${crypto.randomUUID()}`, title, state]);
  return id;
}
async function source(ctx: Ctx, id: string, o: Record<string, unknown> = {}) {
  const v = { name: `Source ${id}`, category: 'regulator', authority_tier: 1, authority_basis: 'manual', connector: 'rss', origin: 'registry', added_by: 'test', datasets: ['enforcement'], access: 'public', enabled: true, collection: 'automatic', connector_config: {}, ...o };
  const cols = ['id', ...Object.keys(v)];
  await q(ctx, `INSERT INTO src_sources (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')})`, [id, ...Object.values(v).map((x) => (x && typeof x === 'object' && !Array.isArray(x) ? JSON.stringify(x) : x))]);
}

describe('M6.3 dataset workspaces', () => {
  it('lists only the datasets of the person’s areas and reads every figure from the tables', async () => {
    const ctx = await setup();
    const admin = await person(ctx, 'admin'), editor = await person(ctx, 'editor'), analyst = await person(ctx, 'analyst'), researcher = await person(ctx, 'researcher'), reviewer = await person(ctx, 'reviewer');
    const a = await obsRecord(ctx, 'Workspace candidate one');
    await obsRecord(ctx, 'Workspace candidate two');
    await obsRecord(ctx, 'Workspace candidate three', 'in_review');
    // Data quality: one run with two findings on one record of the tracker.
    const run = (await q(ctx, `INSERT INTO qa_runs (run_by, finished_at) VALUES ('test', now()) RETURNING id`)).rows[0].id;
    for (const f of ['title', 'country']) await q(ctx, `INSERT INTO qa_issues (run_id, dataset, subject_type, subject_id, check_id, field, detail, severity) VALUES ($1,'enforcement','enf_actions',$2,'missing_required',$3,'missing','error')`, [run, a, f]);
    // Duplicates: one open pair, one decided pair (not counted).
    const [l, r] = [a, `EN-${hex()}`].sort();
    await q(ctx, `INSERT INTO dd_candidates (dataset, subject_type, left_id, right_id, score, band, rules_version) VALUES ('enforcement','enf_actions',$1,$2,0.9,'high',1)`, [l, r]);
    await q(ctx, `INSERT INTO dd_candidates (dataset, subject_type, left_id, right_id, score, band, rules_version, state) VALUES ('enforcement','enf_actions',$1,$2,0.5,'low',1,'different')`, [`EN-00000000`, `EN-00000001`]);
    // Collection: one source with three attempts in 30 days (two succeeded) and one older attempt (not counted).
    await source(ctx, 'ws-test-feed', { last_success_at: new Date().toISOString() });
    for (const [ok, days] of [[true, 1], [true, 2], [false, 3], [false, 40]] as const) await q(ctx, `INSERT INTO src_attempts (source_id, kind, ok, started_at) VALUES ('ws-test-feed','collection',$1, now() - make_interval(days => $2))`, [ok, days]);

    const list = await editor.call('GET', '/workspaces');
    expect(list.status).toBe(200);
    const ids = list.body.items.map((x: any) => x.id);
    expect(ids).toEqual(expect.arrayContaining(['law-and-standards', 'algorithm-register', 'enforcement', 'accountability', 'governance-implementation']));
    expect(ids).not.toContain('incident-map');            // editors have no Incident Map
    expect(ids).not.toContain('bias-registry');           // sealed: no workspace
    const aIds = (await analyst.call('GET', '/workspaces')).body.items.map((x: any) => x.id);
    expect(aIds).toContain('incident-map');
    expect(aIds).not.toContain('law-and-standards');      // analysts have no Law & Standards
    expect((await researcher.call('GET', '/workspaces')).status).toBe(403);   // no datasets area
    expect((await reviewer.call('GET', '/workspaces')).status).toBe(200);
    expect((await analyst.call('GET', '/workspaces/law-and-standards')).status).toBe(404);
    const e = list.body.items.find((x: any) => x.id === 'enforcement');
    expect(e).toMatchObject({ records: { total: 3, published: 0 }, quality: { errors: 2 }, duplicates: 1, sources: { registered: 1 } });

    const w = (await admin.call('GET', '/workspaces/enforcement')).body;
    expect(w.records.by_pub_state.find((s: any) => s.state === 'draft').n).toBe(2);
    expect(w.records.by_pub_state.find((s: any) => s.state === 'in_review').n).toBe(1);
    expect(w.collection).toMatchObject({ sources_registered: 1, attempts_30d: 3, attempts_ok_30d: 2 });
    expect(w.collection.success_rate_30d).toBeCloseTo(0.667, 2);
    expect(w.quality).toMatchObject({ errors: 2, records_with_findings: 1 });
    expect(w.duplicates).toMatchObject({ open_pairs: 1, high: 1, low: 0 });
    expect(w.coverage.restricted).toBe(false);            // administrators: the coverage summary (no run yet here)
    expect(w.coverage.day).toBeNull();
    expect(Array.isArray(w.jobs)).toBe(true);
    expect(w.links).toMatchObject({ queue: '#/review?dataset=enforcement', records: '#/observatory/enforcement', sources: '#/sources?dataset=enforcement' });
    expect(w.links.methodology).toMatch(/^https:\/\/aipolicy\.ai\/enforcement\/methodology\/$/);
    expect(w.links.exports.map((x: any) => x.href)).toContain('/v1/enforcement/export.csv');
    // Editors read the workspace, but not the administrators' coverage report; reviewers do not see job details' controls.
    const we = (await editor.call('GET', '/workspaces/enforcement')).body;
    expect(we.coverage).toMatchObject({ restricted: true });
    expect(we.links.coverage).toBeNull();
    // Governance Implementation has its own vocabulary (indicators and observations).
    const g = (await admin.call('GET', '/workspaces/governance-implementation')).body;
    expect(g.records.by_native_state.every((s: any) => ['gov_indicators', 'gov_observations'].includes(s.type))).toBe(true);
  });
});

describe('M6.4 source health dashboard', () => {
  it('classifies each source, counts 30-day attempts and lists the sources waiting for a key', async () => {
    const ctx = await setup();
    const editor = await person(ctx, 'editor'), advisor = await person(ctx, 'advisor');
    await source(ctx, 'sh-failing', { consecutive_failures: 3, last_error: 'HTTP 503', last_attempt_at: new Date().toISOString() });
    await source(ctx, 'sh-ok', { last_success_at: new Date().toISOString(), frequency_hours: 24 });
    await source(ctx, 'sh-overdue', { last_success_at: new Date(Date.now() - 10 * 86400e3).toISOString(), frequency_hours: 24 });
    await source(ctx, 'sh-paid', { access: 'not_collected_paid', enabled: false, collection: 'none', access_note: 'subscription only' });
    await source(ctx, 'sh-robots', { access: 'not_collected_robots', enabled: false, collection: 'none' });
    await source(ctx, 'sh-key', { access: 'free_registration', connector_config: { secret: 'api_data_gov_key' }, datasets: ['impact-assessments'] });
    for (const ok of [true, false, false, false]) await q(ctx, `INSERT INTO src_attempts (source_id, kind, ok, error_class) VALUES ('sh-failing','collection',$1,$2)`, [ok, ok ? null : 'http_5xx']);
    await q(ctx, `INSERT INTO src_attempts (source_id, kind, ok) VALUES ('sh-failing','test',true)`);   // a connectivity test is not a collection

    expect((await advisor.call('GET', '/source-health')).status).toBe(403);
    const all = (await editor.call('GET', '/source-health?dataset=enforcement')).body;
    const by = Object.fromEntries(all.items.map((x: any) => [x.id, x]));
    expect(by['sh-failing']).toMatchObject({ health: 'failing', consecutive_failures: 3, attempts_30d: 4, ok_30d: 1, success_rate_30d: 0.25, link: '#/sources/sh-failing' });
    expect(by['sh-ok'].health).toBe('ok');
    expect(by['sh-overdue'].health).toBe('overdue');
    expect(by['sh-paid']).toMatchObject({ health: 'not_collected' });
    expect(by['sh-paid'].not_collected_reason).toMatch(/paid access.*subscription only/i);
    expect(by['sh-robots'].robots.state).toBe('refused');
    expect(all.items[0].id).toBe('sh-failing');            // most urgent first
    expect(all.items.some((x: any) => x.id === 'sh-key')).toBe(false);   // other dataset
    const ds = all.datasets.find((d: any) => d.dataset === 'enforcement');
    expect(ds).toMatchObject({ sources: 5, failing: 1, ok: 1, overdue: 1, not_collected: 2, attempts_30d: 4, ok_30d: 1 });

    const waiting = (await editor.call('GET', '/source-health?key=waiting')).body;
    expect(waiting.items.map((x: any) => x.id)).toContain('sh-key');
    const k = waiting.items.find((x: any) => x.id === 'sh-key');
    expect(k).toMatchObject({ health: 'waiting_for_key', key: { state: 'missing', name: 'api_data_gov_key' } });
    expect(k.not_collected_reason).toMatch(/nothing is requested until it is stored/);
    expect(JSON.stringify(waiting)).not.toMatch(/"value"/);   // key status only, never a value
    expect(waiting.keys.find((x: any) => x.name === 'api_data_gov_key')).toMatchObject({ available: false });
    const failing = (await editor.call('GET', '/source-health?health=failing')).body;
    expect(failing.items.map((x: any) => x.id)).toEqual(['sh-failing']);
    expect(failing.summary.failing).toBe(1);
  });
});

describe('M6.5 universal admin search and saved searches', () => {
  it('searches every scope the role may open, and nothing else', async () => {
    const ctx = await setup();
    const editor = await person(ctx, 'editor'), analyst = await person(ctx, 'analyst'), advisor = await person(ctx, 'advisor'), reviewer = await person(ctx, 'reviewer');
    const id = await obsRecord(ctx, 'Zyxwvu investigation of São Paulo metro cameras');
    await source(ctx, 'zyxwvu-feed', { name: 'Zyxwvu regulator feed' });
    await q(ctx, `INSERT INTO rev_tasks (queue, dataset, area, kind, title, automation_class, link, legacy_table, legacy_id, content_hash) VALUES
      ('hub_proposal','law-and-standards','hub','new_record','Zyxwvu proposal for review','B','#/hub/verify','intel_proposals','zz1','h'),
      ('advisory_independence','advisory','advisory','independence','Zyxwvu independence hold','C','#/engagements','engagements','zz2','h')`);
    await q(ctx, `UPDATE rev_tasks SET admin_only = true WHERE legacy_id = 'zz2'`);

    const e = (await editor.call('GET', '/search?q=zyxwvu')).body;
    const groups = Object.fromEntries(e.groups.map((g: any) => [g.scope, g]));
    expect(groups.records.items.map((h: any) => h.id)).toContain(id);
    expect(groups.records.items.find((h: any) => h.id === id)).toMatchObject({ state: 'candidate', link: `#/observatory/enforcement/record/${id}` });
    expect(groups.sources.items.map((h: any) => h.id)).toEqual(['zyxwvu-feed']);
    expect(groups.tasks.items.map((h: any) => h.title)).toEqual(['Zyxwvu proposal for review']);   // the advisory hold is not the editor's
    // Accents are ignored in the admin scopes.
    expect((await editor.call('GET', '/search?q=sao paulo&scopes=records')).body.groups[0].items.map((h: any) => h.id)).toContain(id);
    // Exact id.
    expect((await editor.call('GET', `/search?q=${id}&scopes=records`)).body.groups[0].count).toBe(1);
    // The published index: a country is found by its name (Law & Standards area).
    const pub = (await editor.call('GET', '/search?q=germany&scopes=published')).body.groups[0];
    expect(pub.items.map((h: any) => h.id)).toContain('DE');
    // An analyst has no Law & Standards: no country, no hub task; an advisor has neither records nor sources.
    const an = (await analyst.call('GET', '/search?q=germany&scopes=published')).body.groups[0];
    expect(an.items.map((h: any) => h.id)).not.toContain('DE');
    const an2 = (await analyst.call('GET', '/search?q=zyxwvu&scopes=tasks')).body.groups[0];
    expect(an2.count).toBe(0);
    const ad = (await advisor.call('GET', '/search?q=zyxwvu')).body;
    expect(ad.scopes).toEqual(['tasks']);
    expect(ad.groups[0].count).toBe(0);                    // the independence hold is admin-only
    expect(ad.available.map((s: any) => s.id)).toEqual(['tasks']);
    // Nothing ever searches Bias Registry reports, Advisory or enquiries.
    expect(e.available.map((s: any) => s.id)).toEqual(['published', 'records', 'entities', 'sources', 'tasks', 'changes', 'documents', 'news']);
    // The reviewer may search.
    expect((await reviewer.call('GET', '/search?q=zyxwvu')).status).toBe(200);
    // Too short: no search, the scopes are listed.
    expect((await editor.call('GET', '/search?q=z')).body).toMatchObject({ total: 0, groups: [] });
  });

  it('keeps saved searches per staff member and runs them with the current rights', async () => {
    const ctx = await setup();
    const editor = await person(ctx, 'editor'), other = await person(ctx, 'editor', 'Other editor'), reviewer = await person(ctx, 'reviewer');
    await obsRecord(ctx, 'Qwertzu enforcement candidate');
    const s = await editor.call('POST', '/search/saved', { name: 'Candidates', q: 'qwertzu', scopes: ['records'] });
    expect(s.status).toBe(200);
    expect((await editor.call('POST', '/search/saved', { name: 'Candidates', q: 'qwertzu enforcement', scopes: ['records'] })).body.id).toBe(s.body.id);   // same name: replaced
    expect((await editor.call('POST', '/search/saved', { name: '', q: 'x' })).status).toBe(400);
    const mine = (await editor.call('GET', '/search/saved')).body;
    expect(mine.items).toHaveLength(1);
    expect(mine.items[0]).toMatchObject({ name: 'Candidates', query: { q: 'qwertzu enforcement', scopes: ['records'] } });
    expect((await other.call('GET', '/search/saved')).body.items).toHaveLength(0);
    const run = (await editor.call('GET', `/search?saved=${s.body.id}`)).body;
    expect(run.q).toBe('qwertzu enforcement');
    expect(run.groups[0].count).toBe(1);
    expect((await q(ctx, `SELECT last_used_at FROM adm_saved_searches WHERE id = $1`, [s.body.id])).rows[0].last_used_at).not.toBeNull();
    expect((await other.call('GET', `/search?saved=${s.body.id}`)).status).toBe(404);   // not theirs
    expect((await other.call('DELETE', `/search/saved/${s.body.id}`)).status).toBe(404);
    // The read-only reviewer may search but not save.
    expect((await reviewer.call('POST', '/search/saved', { name: 'x', q: 'qwertzu' })).status).toBe(403);
    expect((await reviewer.call('GET', '/search/saved')).body.can_save).toBe(false);
    // Rights apply when it runs: the same saved query by a person without the observatories finds nothing in records.
    await q(ctx, `UPDATE staff_users SET role = 'advisor' WHERE id = $1`, [editor.id]);
    const after = (await editor.call('GET', `/search?saved=${s.body.id}`)).body;
    expect(after.groups.find((g: any) => g.scope === 'records')).toBeUndefined();
    await q(ctx, `UPDATE staff_users SET role = 'editor' WHERE id = $1`, [editor.id]);
    expect((await editor.call('DELETE', `/search/saved/${s.body.id}`)).status).toBe(200);
    expect((await q(ctx, `SELECT action FROM admin_audit ORDER BY seq`)).rows.map((x) => x.action)).toEqual(expect.arrayContaining(['saved a search', 'deleted a saved search']));
  });
});
