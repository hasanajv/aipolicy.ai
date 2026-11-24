// M2.5 brief legal status, M2.2 Incident Map brief fields, M2.10 Register provenance values, M5.7 search synonyms and
// cross-dataset facets, M1.10 public verification dimensions behind their publication switches (migrations 190, 191,
// 193, 194). Every public addition is off by default: the public responses are unchanged until a Super Administrator
// switches them on (their wording is a DRAFT awaiting the owner).
import { describe, it, expect, beforeAll } from 'vitest';
import { setup, staffCaller, ticketFor } from './helpers.js';
import { suggestBriefStatus } from '../src/intel/review.js';
import { syncStatusBriefs } from '../src/intel/status-brief.js';
import { syncReview } from '../src/modules/review/sync.js';
import { syncVerification } from '../src/modules/evidence/verification.js';
import { setSetting } from '../src/modules/config/store.js';
import { expandQuery, clearSynonymCache } from '../src/modules/search/synonyms.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
let ctx: Ctx;
let editor: Awaited<ReturnType<typeof staffCaller>>, admin: Awaited<ReturnType<typeof staffCaller>>;
const ids: Record<string, string> = {};
const json = async (r: Response | Promise<Response>) => { const x = await r; return { status: x.status, data: await x.json().catch(() => null) as any }; };
const actor = { id: null, name: 'Test super administrator' };

beforeAll(async () => {
  ctx = await setup();
  const db = ctx.db;
  const rec = async (title: string, kind: string, subtype: string, status: string | null, o: { binding?: boolean | null; in_force_on?: string | null; state?: string } = {}) => (await db.query<{ id: string }>(
    `INSERT INTO intel_records (kind, subtype, country, title, status, binding, in_force_on, summary, state, verification, verified_by, analysis_origin, published_at) VALUES ($1,$2,'NL',$3,$4,$5,$6,'Sample summary.',$7,'human','Some editor','ai', now()) RETURNING id::text AS id`,
    [kind, subtype, title, status, o.binding === undefined ? true : o.binding, o.in_force_on ?? null, o.state ?? 'published'])).rows[0]!.id;
  ids.inforce = await rec('General Data Protection Regulation (sample)', 'legal', 'regulation', 'in_force');
  ids.adoptedPast = await rec('Act on Algorithmic Accountability (sample)', 'legal', 'law', 'adopted', { in_force_on: '2025-03-01' });
  ids.noStatus = await rec('Instrument without a status (sample)', 'legal', 'law', null);
  ids.heldAmbiguous = await rec('Held record (sample)', 'legal', 'law', 'adopted', { in_force_on: '2024-01-01', state: 'awaiting_verification' });
  ids.strategy = await rec('National AI strategy (sample)', 'policy', 'national_ai_strategy', 'adopted', { binding: false });
  await db.query(`INSERT INTO im_cases (id, key, title, summary, what_the_system_did, country, state, published_at, first_published_at, deployer) VALUES
    ('IM-ABC123','brief-1','Sample published case','Sample summary.','Sample.','NL','published', now(), now(), 'Sample deployer')`);
  await db.query(`INSERT INTO ent_entities (id, type, name, country, origin, created_by) VALUES ('E-AUTH-ABCDEF1234','AUTH','Sample Data Protection Authority','NL','admin','test')`);
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now())`);
  await db.query(`INSERT INTO algo_sources (id, name, kind, url, ingested, refresh_mode) VALUES ('nl-reg','Sample register','official_register','https://register.example.org',true,'automatic')`);
  await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, first_seen, last_seen, content_hash)
    VALUES ('AR-1','system','nl-reg','AR-1','https://register.example.org/e#AR-1', now(),'NL','national','Body','System','s1','s1','h1'),
           ('AR-00A1B2','system','nl-reg','AR-00A1B2','https://register.example.org/e#AR-00A1B2', now(),'NL','national','Body','Second system','s1','s1','h3')`);
  editor = await staffCaller(ctx, 'editor', 'Test editor');
  admin = await staffCaller(ctx, 'admin', 'Test administrator');
});

describe('M2.5 brief legal status', () => {
  it('derives every current record without changing a native value; ambiguous published ones become review tasks', async () => {
    const before = (await ctx.db.query(`SELECT id, status, binding, in_force_on FROM intel_records ORDER BY id`)).rows;
    const r = await syncStatusBriefs(ctx.db);
    expect(r).toMatchObject({ records: 5, created: 5, ambiguous: 3 });
    expect(r.reconciliation.every((x) => x.ok)).toBe(true);
    expect((await ctx.db.query(`SELECT id, status, binding, in_force_on FROM intel_records ORDER BY id`)).rows).toEqual(before);   // no native value changed
    expect((await syncStatusBriefs(ctx.db))).toMatchObject({ created: 0, updated: 0, unchanged: 5 });                            // idempotent
    const v = new Map((await ctx.db.query<any>(`SELECT record_id::text AS id, legal_status_brief, basis, awaiting_person FROM intel_legal_status_brief`)).rows.map((x) => [x.id, x]));
    expect(v.get(ids.inforce)).toMatchObject({ legal_status_brief: 'in_force', basis: 'rule', awaiting_person: false });
    expect(v.get(ids.adoptedPast)).toMatchObject({ legal_status_brief: 'in_force', awaiting_person: true });
    expect(v.get(ids.noStatus)).toMatchObject({ legal_status_brief: null, awaiting_person: true });
    expect(v.get(ids.strategy)).toMatchObject({ legal_status_brief: 'strategy_policy', awaiting_person: false });
    // the mapping per native value is the tested suggestBriefStatus (law-review.test.ts); spot checks
    expect(suggestBriefStatus({ kind: 'legal', status: 'repealed' })).toMatchObject({ suggested: 'repealed', ambiguous: false });
    const sync = await syncReview(ctx.db);
    expect(sync.stats.legal_status_brief).toMatchObject({ open: 2 });   // published only: the held record is not a task
  });

  it('a person maps an ambiguous record with a note; the task closes; a later status change reopens it', async () => {
    expect((await editor('POST', `/intel/legal-status/${ids.adoptedPast}/mapping`, { brief_status: 'in_force' })).status).toBe(400);
    const ok = await editor('POST', `/intel/legal-status/${ids.adoptedPast}/mapping`, { brief_status: 'in_force', note: 'Entered into force on 1 March 2025 per the gazette.' });
    expect(ok.status).toBe(200);
    const list = await json(editor('GET', '/intel/legal-status?awaiting=0'));
    expect(list.status).toBe(200);
    expect(list.data.summary).toMatchObject({ total: 5, awaiting_published: 1 });
    expect(list.data.items.find((i: any) => i.id === ids.adoptedPast)).toMatchObject({ basis: 'person', legal_status_brief: 'in_force', mapped_by: 'Test editor' });
    expect((await syncReview(ctx.db)).stats.legal_status_brief).toMatchObject({ open: 1, resolved: 1 });
    await ctx.db.query(`UPDATE intel_records SET status = 'published' WHERE id = $1`, [ids.adoptedPast]);
    await syncStatusBriefs(ctx.db);
    const v = (await ctx.db.query<any>(`SELECT basis, awaiting_person, mapping_stale FROM intel_legal_status_brief WHERE record_id = $1`, [ids.adoptedPast])).rows[0];
    expect(v).toMatchObject({ basis: 'rule', awaiting_person: true, mapping_stale: true });
    await ctx.db.query(`UPDATE intel_records SET status = 'adopted' WHERE id = $1`, [ids.adoptedPast]);
    await syncStatusBriefs(ctx.db);
    expect((await ctx.db.query<any>(`SELECT basis FROM intel_legal_status_brief WHERE record_id = $1`, [ids.adoptedPast])).rows[0].basis).toBe('person');
  });

  it('the switches are on (owner approval 24 Nov 2026, migration 200); off: no brief status and no dimensions; on: codes only', async () => {
    await syncVerification(ctx.db, 'test');
    expect((await ctx.db.query<any>(`SELECT key, value, updated_by FROM cfg_values WHERE key IN ('publication.legal_status_brief_public','publication.public_verification_dimensions','publication.incident_brief_fields_public','publication.register_provenance_public') ORDER BY key`)).rows
      .map((r: any) => [r.value, r.updated_by])).toEqual([[true, 'migration 200'], [true, 'migration 200'], [true, 'migration 200'], [true, 'migration 200']]);
    await setSetting(ctx.db, 'publication.legal_status_brief_public', false, actor, 'test');
    await setSetting(ctx.db, 'publication.public_verification_dimensions', false, actor, 'test');
    const off = await json(ctx.app.request(`/v1/intel/records/${ids.inforce}`));
    expect(off.status).toBe(200);
    expect(off.data.legal_status_brief).toBeUndefined();
    expect(off.data.verification_dimensions).toBeUndefined();
    await setSetting(ctx.db, 'publication.legal_status_brief_public', true, actor, 'test');
    await setSetting(ctx.db, 'publication.public_verification_dimensions', true, actor, 'test');
    const on = await json(ctx.app.request(`/v1/intel/records/${ids.inforce}`));
    expect(on.data.legal_status_brief).toEqual({ code: 'in_force', basis: 'rule', awaiting_review: false });
    expect(on.data.verification_dimensions.length).toBe(8);
    for (const d of on.data.verification_dimensions) expect(Object.keys(d).sort()).toEqual(['dimension', 'value']);   // never the internal basis
    const amb = await json(ctx.app.request(`/v1/intel/records/${ids.noStatus}`));
    expect(amb.data.legal_status_brief).toEqual({ code: null, basis: null, awaiting_review: true });
    await setSetting(ctx.db, 'publication.legal_status_brief_public', false, actor, 'test');
    await setSetting(ctx.db, 'publication.public_verification_dimensions', false, actor, 'test');
  });
});

describe('M2.2 Incident Map brief fields', () => {
  it('editor writes them with history; the authority needs a role and an existing entity', async () => {
    const put = (fields: Record<string, unknown>) => json(admin('PUT', '/incidents/cases/IM-ABC123', { fields }));
    expect((await put({ authority_entity_id: 'E-AUTH-ABCDEF1234' })).status).toBe(400);
    expect((await put({ authority_entity_id: 'E-AUTH-000000FFFF', authority_role: 'regulator' })).status).toBe(400);
    expect((await put({ investigation_date: '2025-13-01' })).status).toBe(400);
    const ok = await put({ region: 'Noord-Holland', city: 'Amsterdam', investigation_date: '2025-02', proceeding: 'Sample file 2025/001', subject_position_date: '2025-03-04',
      authority_entity_id: 'E-AUTH-ABCDEF1234', authority_role: 'regulator' });
    expect(ok.status).toBe(200);
    const h = (await ctx.db.query<any>(`SELECT fields FROM im_history WHERE case_id = 'IM-ABC123' ORDER BY id DESC LIMIT 1`)).rows[0];
    expect(h.fields.map((f: any) => f.field).sort()).toEqual(['authority_entity_id', 'authority_role', 'city', 'investigation_date', 'proceeding', 'region', 'subject_position_date']);
  });

  it('public case and CSV unchanged while the switch is off; additive (columns at the end) when on', async () => {
    await setSetting(ctx.db, 'publication.incident_brief_fields_public', false, actor, 'test');
    const off = await json(ctx.app.request('/v1/incidents/cases/IM-ABC123'));
    expect(off.status).toBe(200);
    expect(off.data.brief).toBeUndefined();
    const call = async (_m: string, p: string) => ctx.callAnon('GET', await ticketFor(ctx, p));
    const csvOff = await (await call('GET', '/v1/incidents/export.csv')).text();
    const headOff = csvOff.split(/\r?\n/)[0]!;
    expect(headOff.startsWith('Case ID') || headOff.includes('Title')).toBe(true);
    await setSetting(ctx.db, 'publication.incident_brief_fields_public', true, actor, 'test');
    const on = await json(ctx.app.request('/v1/incidents/cases/IM-ABC123'));
    expect(on.data.brief).toEqual({ region: 'Noord-Holland', city: 'Amsterdam', investigation_date: '2025-02', proceeding: 'Sample file 2025/001', subject_position_date: '2025-03-04',
      authority: { entity_id: 'E-AUTH-ABCDEF1234', name: 'Sample Data Protection Authority', role: 'regulator' } });
    const csvOn = (await (await call('GET', '/v1/incidents/export.csv')).text()).split(/\r?\n/);
    expect(csvOn[0]!.startsWith(headOff)).toBe(true);
    expect(csvOn[0]!.slice(headOff.length)).toBe(',region,city,investigation_date,proceeding,subject_position_date,authority_name,authority_entity_id,authority_role');
    expect(csvOn[1]).toContain('Sample Data Protection Authority');
    await setSetting(ctx.db, 'publication.incident_brief_fields_public', false, actor, 'test');
  });
});

describe('M2.10 Register provenance values', () => {
  it('basis columns accept only the six values; a person confirms a code apart from the entry, stale when it changes', async () => {
    await expect(ctx.db.query(`UPDATE algo_systems SET function_basis = 'guess' WHERE id = 'AR-1'`)).rejects.toThrow(/function_basis_values/);
    const before = (await ctx.db.query<any>(`SELECT * FROM algo_systems WHERE id = 'AR-1'`)).rows[0];
    expect((await editor('POST', '/intel/register-coding/AR-1/confirm', { field: 'function', code: 'no_such_code', note: 'x y z' })).status).toBe(400);
    const r = await json(editor('POST', '/intel/register-coding/AR-1/confirm', { field: 'technology', code: 'rule_based', note: 'The source describes fixed rules.' }));
    expect(r.status).toBe(200);
    expect((await ctx.db.query<any>(`SELECT * FROM algo_systems WHERE id = 'AR-1'`)).rows[0]).toEqual(before);   // entry not edited
    const p = await json(editor('GET', '/intel/register-coding/AR-1'));
    expect(p.data.fields.find((f: any) => f.field === 'technology')).toMatchObject({ code: 'rule_based', basis: 'human_confirmed', stored_basis: 'not_coded', confirmation_stale: false });
    // public (owner approval 24 Nov 2026, switch on by migration 200): field, code and basis only — never who confirmed it or the note
    expect((await editor('POST', '/intel/register-coding/AR-00A1B2/confirm', { field: 'technology', code: 'rule_based', note: 'The source describes fixed rules.' })).status).toBe(200);
    const pub = await json(ctx.app.request('/v1/algorithms/systems/AR-00A1B2'));
    expect(pub.status).toBe(200);
    expect(pub.data.coding_provenance.find((f: any) => f.field === 'technology')).toEqual({ field: 'technology', code: 'rule_based', basis: 'human_confirmed' });
    expect(JSON.stringify(pub.data.coding_provenance)).not.toMatch(/Test editor|fixed rules/);
    await setSetting(ctx.db, 'publication.register_provenance_public', false, actor, 'test');
    expect((await json(ctx.app.request('/v1/algorithms/systems/AR-00A1B2'))).data.coding_provenance).toBeUndefined();
    await setSetting(ctx.db, 'publication.register_provenance_public', true, actor, 'test');
    // Re-derived codes alone (content_hash changes, the source's text does not) keep a confirmation (migration 205);
    // a change of the source's own text makes it stale.
    await ctx.db.query(`UPDATE algo_systems SET content_hash = 'h2' WHERE id = 'AR-1'`);
    expect((await json(editor('GET', '/intel/register-coding/AR-1'))).data.fields.find((f: any) => f.field === 'technology')).toMatchObject({ basis: 'human_confirmed', confirmation_stale: false });
    await ctx.db.query(`UPDATE algo_systems SET description_original = coalesce(description_original, '') || ' (changed)' WHERE id = 'AR-1'`);
    const s = await json(editor('GET', '/intel/register-coding/AR-1'));
    expect(s.data.fields.find((f: any) => f.field === 'technology')).toMatchObject({ basis: 'not_coded', confirmation_stale: true });
    const t = await json(editor('GET', '/intel/register-coding'));
    expect(t.data.ai_suggestions).toBe(0);    // AI is off: no suggestion exists
  });
});

describe('M5.7 search synonyms and facets', () => {
  it('expansion is exact when nothing matches; phrases for multi-word expressions', () => {
    const none = expandQuery(['data', 'act'], new Map());
    expect(none).toEqual({ prefix: 'data:* & act:*', whole: 'data & act', expanded: [] });
    const m = new Map([['gdpr', ['general data protection regulation']], ['ai act', ['artificial intelligence act']]]);
    expect(expandQuery(['gdpr'], m).prefix).toBe('(gdpr:* | (general:* <-> data:* <-> protection:* <-> regulation:*))');
    expect(expandQuery(['the', 'ai', 'act'], m)).toMatchObject({ whole: 'the & ((ai & act) | (artificial <-> intelligence <-> act))', expanded: ['ai act'] });
  });

  it('a proposed synonym changes nothing; an approved one widens /v1/search; facets by year and type are added', async () => {
    clearSynonymCache();
    const q = async () => json(ctx.app.request('/v1/search?q=gdpr'));
    expect((await q()).data.total).toBe(0);
    const list = await json(admin('GET', '/datasets/search-synonyms'));
    const gdpr = list.data.items.find((i: any) => i.term === 'GDPR');
    expect(gdpr.state).toBe('proposed');
    const advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('POST', `/datasets/search-synonyms/${gdpr.id}/state`, { state: 'approved', note: 'ok' })).status).toBe(403);   // needs datasets:edit
    expect((await admin('POST', `/datasets/search-synonyms/${gdpr.id}/state`, { state: 'approved', note: 'Common abbreviation' })).status).toBe(200);
    const r = await q();
    expect(r.data.counts.record).toBe(1);
    expect(r.data.synonyms_applied).toEqual(['gdpr']);
    const plain = await json(ctx.app.request('/v1/search?q=regulation'));
    expect(plain.data.synonyms_applied).toBeUndefined();
    expect(plain.data.facets.type).toEqual([{ type: 'record', dataset: 'law-and-standards', count: 1 }]);
    expect(Array.isArray(plain.data.facets.year)).toBe(true);
    await expect(ctx.db.query(`DELETE FROM search_synonym_history`)).rejects.toThrow(/append-only/);
    clearSynonymCache();
  });
});
