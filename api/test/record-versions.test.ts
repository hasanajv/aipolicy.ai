// M1.11 — record versions and publication states: version 1 for every existing record (backfill); every change made
// through the existing write functions (Law & Standards updates and state changes, institution edits, Incident Map
// edits, publication, unpublication and deletion, Register hide/unhide/note) recorded with snapshot, field diff, who,
// why and the publication state at that version; publication-state changes as events; changes made without a hook
// detected as unattributed; idempotence and reconciliation; the shared vocabulary mapped from each dataset's states
// without changing them, and in agreement with what each public route shows; the admin history view and its roles.
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { syncVersions, recordVersion, PUB_STATES } from '../src/modules/publishing/versions.js';
import { OBSERVATORY_DEFS } from '../src/modules/datasets/index.js';
/** One count per record type: the four legacy tables, then every scaffold dataset of the Target Registry (derived, so a
 *  newly registered dataset does not break the expectations; no test record is created for them here: 0). */
const counts = (legacy: Record<string, number>) => ({ intel_records: 0, intel_institutions: 0, im_cases: 0, algo_systems: 0, ...legacy, ...Object.fromEntries(OBSERVATORY_DEFS.map((d) => [d.recordType, 0])) });
import { updateRecord, setRecordState } from '../src/intel/records.js';
import { publishCase, moveCase, setFields, addHistory } from '../src/incidents/store.js';

type Ctx = Awaited<ReturnType<typeof setup>>;

async function seed(ctx: Ctx) {
  const db = ctx.db;
  const law = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, status, summary, state, verification, verified_by)
    VALUES ('legal','law','NL','Sample Register Act','in_force','A sample act.','published','human','Snapshot 2026-11 publication') RETURNING id::text AS id`)).rows[0]!.id;
  const inst = (await db.query<{ id: string }>(`INSERT INTO intel_institutions (country, name, type, state) VALUES ('NL','Sample Authority','ai_regulator','published') RETURNING id::text AS id`)).rows[0]!.id;
  await db.query(`INSERT INTO im_cases (id, key, title, country, state) VALUES ('IM-AAAAAA','k1','Sample case','NL','in_review'), ('IM-CCCCCC','k3','Started case','NL','candidate')`);
  await db.query(`INSERT INTO im_sources (case_id, position, url, type, supports) VALUES ('IM-AAAAAA',1,'https://court.example.org/r','court_ruling','Ruling.')`);
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now())`);
  await db.query(`INSERT INTO algo_sources (id, name, owner, kind, url, ingested, refresh_mode) VALUES ('nl-reg','Sample register','Sample government','official_register','https://register.example.org',true,'automatic')`);
  await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, first_seen, last_seen)
    VALUES ('AR-0000000001','system','nl-reg','1','https://register.example.org/e#record=1','2026-11-17T19:00:00Z','NL','national','Sample body','Sample system','s1','s1')`);
  return { law, inst };
}
const versions = async (ctx: Ctx, t: string, id: string) => (await ctx.db.query<any>(`SELECT version, changes, pub_state, native_state, changed_by, reason, origin, snapshot IS NULL AS deleted FROM rec_versions
  WHERE subject_type = $1 AND subject_id = $2 ORDER BY version`, [t, id])).rows;

describe('record versions', () => {
  it('maps each dataset\'s own states onto the shared vocabulary, in agreement with the public routes', async () => {
    const ctx = await setup();
    const q = async (t: string, r: object) => (await ctx.db.query<{ s: string }>(`SELECT aip_pub_state($1, $2::jsonb) AS s`, [t, JSON.stringify(r)])).rows[0]!.s;
    const law: Record<string, string> = { discovered: 'draft', retrieved: 'draft', processing: 'draft', classified: 'draft', awaiting_verification: 'in_review', verified: 'in_review', published: 'published', rejected: 'archived', archived: 'archived' };
    for (const [st, exp] of Object.entries(law)) expect(await q('intel_records', { state: st })).toBe(exp);
    expect(await q('intel_records', { state: 'published', deleted_at: '2026-11-18', published_at: '2026-11-01' })).toBe('withdrawn');
    expect(await q('intel_records', { state: 'verified', deleted_at: '2026-11-18' })).toBe('archived');
    const im: Record<string, string> = { candidate: 'draft', in_review: 'in_review', published: 'published', unpublished: 'unpublished', rejected: 'archived' };
    for (const [st, exp] of Object.entries(im)) expect(await q('im_cases', { state: st })).toBe(exp);
    expect(await q('algo_systems', {})).toBe('published');
    expect(await q('algo_systems', { hidden_at: '2026-11-18' })).toBe('unpublished');
    expect(await q('algo_systems', { withdrawn_at: '2026-11-18' })).toBe('archived');
    expect(await q('algo_systems', { hidden_at: '2026-11-18', withdrawn_at: '2026-11-18' })).toBe('unpublished');
    expect(Object.keys(PUB_STATES)).toEqual(['draft', 'in_review', 'published', 'unpublished', 'withdrawn', 'archived']);

    // Every dataset's public routes show exactly the records mapped to "published".
    const { law: lawId } = await seed(ctx);
    const draft = (await ctx.db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, state) VALUES ('legal','law','FR','Draft','verified') RETURNING id::text AS id`)).rows[0]!.id;
    await ctx.db.query(`UPDATE im_cases SET state = 'published' WHERE id = 'IM-AAAAAA'`);
    await ctx.db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, first_seen, last_seen, hidden_at, hidden_by, hidden_reason)
      VALUES ('AR-0000000002','system','nl-reg','2','https://register.example.org/e#record=2','2026-11-17T19:00:00Z','NL','national','Sample body','Hidden system','s1','s1', now(), 'x', 'complaint')`);
    const states = Object.fromEntries((await ctx.db.query<any>(`SELECT subject_id, pub_state FROM pub_states`)).rows.map((r) => [r.subject_id, r.pub_state]));
    const status = async (p: string) => (await ctx.app.request(p)).status;
    for (const [id, path] of [[lawId, `/v1/intel/records/${lawId}`], [draft, `/v1/intel/records/${draft}`], ['IM-AAAAAA', '/v1/incidents/cases/IM-AAAAAA'], ['IM-CCCCCC', '/v1/incidents/cases/IM-CCCCCC'],
      ['AR-0000000001', '/v1/algorithms/systems/AR-0000000001'], ['AR-0000000002', '/v1/algorithms/systems/AR-0000000002']] as const) {
      expect([id, await status(path) === 200]).toEqual([id, states[id] === 'published']);
    }
  });

  it('backfills version 1 of every record, idempotently, and leaves the records and their own history unchanged', async () => {
    const ctx = await setup();
    const { law, inst } = await seed(ctx);
    const before = JSON.stringify((await ctx.db.query(`SELECT * FROM intel_records ORDER BY id`)).rows) + JSON.stringify((await ctx.db.query(`SELECT * FROM intel_record_versions`)).rows);
    const r = await syncVersions(ctx.db, 'test');
    expect(r.reconciliation.filter((x) => !x.ok)).toEqual([]);
    expect(r.stats.backfilled).toEqual(counts({ intel_records: 1, intel_institutions: 1, im_cases: 2, algo_systems: 1 }));   // + observatories (M3.0, M3.5), the observatories' record datasets (aipolicy 2.0)
    expect(r.stats.unattributed).toEqual(counts({}));
    expect(JSON.stringify((await ctx.db.query(`SELECT * FROM intel_records ORDER BY id`)).rows) + JSON.stringify((await ctx.db.query(`SELECT * FROM intel_record_versions`)).rows)).toBe(before);
    const v1 = (await versions(ctx, 'intel_records', law))[0];
    expect(v1).toMatchObject({ version: 1, changes: {}, pub_state: 'published', native_state: 'published', changed_by: 'backfill (M1.11)', origin: 'backfill' });
    expect(v1.reason).toMatch(/intel_record_versions/);
    expect((await versions(ctx, 'intel_institutions', inst))[0].pub_state).toBe('published');
    expect((await versions(ctx, 'im_cases', 'IM-CCCCCC'))[0].pub_state).toBe('draft');
    // The snapshot leaves volatile columns out and carries a case's sources.
    const snap = (await ctx.db.query<any>(`SELECT snapshot FROM rec_versions WHERE subject_id = 'IM-AAAAAA'`)).rows[0].snapshot;
    expect(snap).not.toHaveProperty('search');
    expect(snap).not.toHaveProperty('updated_at');
    expect(snap.sources).toEqual([{ url: 'https://court.example.org/r', title: null, publisher: null, type: 'court_ruling', date: null, language: null, supports: 'Ruling.', quote: null }]);
    const again = await syncVersions(ctx.db, 'test');
    expect(again.stats.backfilled).toEqual(counts({}));
    expect(Number((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM rec_versions`)).rows[0].n)).toBe(5);
    // Calling the hook without a change writes nothing.
    expect(await recordVersion(ctx.db, 'intel_records', law, { by: 'x', origin: 'test' })).toBe(0);
  });

  it('records every change made through the existing write paths, with diff, actor, reason and publication state', async () => {
    const ctx = await setup();
    const { law, inst } = await seed(ctx);
    await syncVersions(ctx.db, 'test');
    // Law & Standards: a versioned edit and a state change.
    await updateRecord(ctx.db, law, { summary: 'A corrected summary.' }, { actor: 'A. Editor', reason: 'Typo in the summary', editor: true });
    await setRecordState(ctx.db, law, 'archived', 'A. Editor', 'Superseded instrument');
    const lv = await versions(ctx, 'intel_records', law);
    expect(lv.map((v) => [v.version, v.pub_state, v.changed_by, v.reason])).toEqual([[1, 'published', 'backfill (M1.11)', expect.any(String)], [2, 'published', 'A. Editor', 'Typo in the summary'], [3, 'archived', 'A. Editor', 'Superseded instrument']]);
    expect(lv[1].changes.summary).toEqual({ from: 'A sample act.', to: 'A corrected summary.' });
    expect(Object.keys(lv[2].changes)).toEqual(['state']);
    // Institutions through the admin.
    const editor = await staffCaller(ctx, 'editor', 'B. Editor');
    expect((await editor('PUT', `/intel/institutions/${inst}`, { mandate: 'Supervises AI.' })).status).toBe(200);
    const iv = await versions(ctx, 'intel_institutions', inst);
    expect(iv[1]).toMatchObject({ version: 2, changed_by: 'B. Editor', origin: 'admin.intel.institutions' });
    expect(iv[1].changes.mandate).toEqual({ from: null, to: 'Supervises AI.' });
    // Incident Map: publish (checklist overridden by an admin), unpublish.
    await publishCase(ctx.db, 'IM-AAAAAA', { by: 'C. Admin', anyway: true, canOverride: true });
    await moveCase(ctx.db, 'IM-AAAAAA', 'unpublished', { by: 'C. Admin', reason: 'Source withdrawn' });
    const cv = await versions(ctx, 'im_cases', 'IM-AAAAAA');
    expect(cv.map((v) => [v.pub_state, v.changed_by, v.origin])).toEqual([['in_review', 'backfill (M1.11)', 'backfill'], ['published', 'C. Admin', 'incidents.published_anyway'], ['unpublished', 'C. Admin', 'incidents.unpublished']]);
    expect(cv[2].reason).toBe('Source withdrawn');
    // Deleting a never-published case leaves a final "deleted" version.
    const admin = await staffCaller(ctx, 'admin', 'C. Admin');
    expect((await admin('DELETE', '/incidents/cases/IM-CCCCCC')).status).toBe(200);
    expect((await versions(ctx, 'im_cases', 'IM-CCCCCC')).at(-1)).toMatchObject({ version: 2, deleted: true, pub_state: null, changed_by: 'C. Admin' });
    // Register: hide, unhide, note.
    expect((await editor('POST', '/intel/register/systems/AR-0000000001/hide', { reason: 'After a complaint' })).status).toBe(200);
    expect((await editor('POST', '/intel/register/systems/AR-0000000001/unhide', {})).status).toBe(200);
    const rv = await versions(ctx, 'algo_systems', 'AR-0000000001');
    expect(rv.map((v) => [v.pub_state, v.native_state, v.reason])).toEqual([['published', 'listed', expect.any(String)], ['unpublished', 'hidden', 'After a complaint'], ['published', 'listed', 'Unhidden']]);
    // Publication-state changes are events.
    const ev = (await ctx.db.query<any>(`SELECT subject_type, version, from_state, to_state FROM pub_events ORDER BY id`)).rows;
    expect(ev).toEqual([
      { subject_type: 'intel_records', version: 3, from_state: 'published', to_state: 'archived' },
      { subject_type: 'im_cases', version: 2, from_state: 'in_review', to_state: 'published' },
      { subject_type: 'im_cases', version: 3, from_state: 'published', to_state: 'unpublished' },
      { subject_type: 'im_cases', version: 2, from_state: 'draft', to_state: null },
      { subject_type: 'algo_systems', version: 2, from_state: 'published', to_state: 'unpublished' },
      { subject_type: 'algo_systems', version: 3, from_state: 'unpublished', to_state: 'published' },
    ]);
    // A change through a path without a hook is caught by the sweep and marked unattributed.
    await ctx.db.query(`UPDATE algo_systems SET description_original = 'Changed directly' WHERE id = 'AR-0000000001'`);
    const s = await syncVersions(ctx.db, 'test');
    expect(s.reconciliation.filter((x) => !x.ok)).toEqual([]);
    expect(s.stats.unattributed.algo_systems).toBe(1);
    expect((await versions(ctx, 'algo_systems', 'AR-0000000001')).at(-1)).toMatchObject({ version: 4, origin: 'sweep', changed_by: 'unattributed (detected by test)' });
    // A routine re-check date is an observation, not a version.
    await ctx.db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s2','refresh', now())`);
    await ctx.db.query(`UPDATE algo_systems SET last_seen = 's2', retrieved_at = now() WHERE id = 'AR-0000000001'`);
    expect(await recordVersion(ctx.db, 'algo_systems', 'AR-0000000001', { by: 'x', origin: 'test' })).toBe(0);
    // Inside a transaction the version is written with the change, and rolled back with it.
    await ctx.db.transaction(async (tx) => {
      await setFields(tx, 'IM-AAAAAA', { title: 'Inside a failed transaction' });
      await addHistory(tx, 'IM-AAAAAA', 'C. Admin', 'edited', [], null);
      throw new Error('rollback');
    }).catch(() => {});
    expect((await versions(ctx, 'im_cases', 'IM-AAAAAA')).length).toBe(3);
  });

  it('shows the history with diffs to the roles of the record only', async () => {
    const ctx = await setup();
    const { law } = await seed(ctx);
    await syncVersions(ctx.db, 'test');
    await updateRecord(ctx.db, law, { title: 'Sample Register Act (amended)' }, { actor: 'A. Editor', reason: 'Official title', editor: true });
    const editor = await staffCaller(ctx, 'editor'), analyst = await staffCaller(ctx, 'analyst'), advisor = await staffCaller(ctx, 'advisor');
    const r = await editor('GET', `/intel/record-info/intel_records/${law}`);
    expect(r.status).toBe(200);
    const h = (await r.json() as any).history;
    expect(h.current).toEqual({ native_state: 'published', pub_state: 'published' });
    expect(h.versions[0]).toMatchObject({ version: 2, changed_by: 'A. Editor', reason: 'Official title', changes: [{ field: 'title', from: 'Sample Register Act', to: 'Sample Register Act (amended)' }] });
    const v1 = await editor('GET', `/intel/record-info/intel_records/${law}/versions/1`);
    expect(((await v1.json()) as any).snapshot.title).toBe('Sample Register Act');
    expect((await analyst('GET', `/intel/record-info/intel_records/${law}`)).status).toBe(403);
    expect((await advisor('GET', `/intel/record-info/intel_records/${law}`)).status).toBe(403);
    expect((await analyst('GET', `/incidents/record-info/im_cases/IM-AAAAAA`)).status).toBe(200);
  });
});
