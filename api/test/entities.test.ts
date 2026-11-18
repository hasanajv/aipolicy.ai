// M1.7 — canonical entities: seeding from countries, institutions, legal records, Register bodies and developers and
// Incident Map organisations; folded-name deduplication only within one scope; duplicate-review items for everything
// uncertain (never merged automatically); idempotent re-runs with reconciliation; admin search, detail, names,
// identifiers, merge with confirmation (reversible), split, review decisions; role checks.
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { syncEntities } from '../src/modules/entities/sync.js';
import { notAName, seededStatus, splitBody, splitNames, trailingAbbreviation } from '../src/modules/entities/vocab.js';

type Ctx = Awaited<ReturnType<typeof setup>>;

async function seed(ctx: Ctx) {
  const db = ctx.db;
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now())`);
  await db.query(`INSERT INTO algo_sources (id, name, kind) VALUES ('nl-reg','Sample NL register','official_register'), ('us-inv','Sample US inventory','official_survey')`);
  const sys = (id: string, src: string, j: string, body: string, dev: string | null, devType: string | null, unit: string | null = null, level = 'national') =>
    db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, subnational_unit, public_body, name_original, developer, developer_type, language, first_seen, last_seen)
      VALUES ($1,'system',$2,$1,$3, now(), $4, $5, $6, $7, 'Sample system ' || $1, $8, $9, 'en', 's1','s1')`, [id, src, `https://register.example.org/${src}.csv#record=${id}`, j, level, unit, body, dev, devType]);
  await sys('AR-1', 'nl-reg', 'NL', 'Gemeente Voorbeeld', 'Microsoft', 'external', 'Voorbeeld', 'local');
  await sys('AR-2', 'nl-reg', 'NL', 'gemeente voorbeeld', 'Microsoft Corporation', 'external', 'Voorbeeld', 'local');
  await sys('AR-3', 'nl-reg', 'NL', 'Data Protection Authority', 'n/a', 'external');
  await sys('AR-4', 'us-inv', 'US', 'Department of Energy — Office of Science', 'Sample Vendor LLC; Another Sample Vendor', 'mixed');
  await sys('AR-5', 'us-inv', 'US', 'Department of Energy', 'Python', 'in_house');
  await sys('AR-6', 'us-inv', 'BE', 'Gemeente Voorbeeld', null, 'not_stated');
  // Law & Standards: an institution whose folded name equals a Register body in the same country, and a legal record.
  const inst = (await db.query<{ id: string }>(`INSERT INTO intel_institutions (country, name, type, state, verified_by, created_by) VALUES ('NL','Data protection authority','data_protection_authority','published','Snapshot 2026-11 publication','Snapshot 2026-11 publication') RETURNING id::text AS id`)).rows[0]!.id;
  await db.query(`INSERT INTO intel_institutions (country, name, type, state, verified_by, created_by) VALUES ('CN','Sample AI association','other','published','A reviewer','editor')`);
  const law = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, state, verification, verified_by, institution_id) VALUES ('legal','law','NL','Sample Algorithm Act','published','human','Snapshot 2026-11 publication',$1) RETURNING id::text AS id`, [inst])).rows[0]!.id;
  await db.query(`INSERT INTO intel_records (kind, subtype, country, title, state) VALUES ('legal','standard','INT','Sample management-system standard','published'), ('policy','guideline','NL','Sample guideline (not a law)','published')`);
  // Incident Map: a company deployer, a public-body deployer and developers.
  await db.query(`INSERT INTO im_cases (id, key, title, country, deployer, deployer_type, developer, state) VALUES
    ('IM-1','k1','Sample case one','US','Sample Vendor LLC','company','Sample Vendor LLC','published'),
    ('IM-2','k2','Sample case two','NL','Gemeente Voorbeeld; Sample Agency','public_body',NULL,'published'),
    ('IM-3','k3','Sample case three','GB','A local user of the tool (unnamed)','other','Unknown','in_review')`);
  return { inst, law };
}

describe('entities: seeding and the sync', () => {
  it('seeds countries one-to-one with identifiers and translated names, and a re-run changes nothing', async () => {
    const ctx = await setup();
    const r = await syncEntities(ctx.db, 'test');
    const countries = (await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM countries`)).rows[0]!.n;
    expect(r.reconciliation.find((x) => x.check === 'countries → entities')).toMatchObject({ expected: countries, actual: countries, ok: true });
    expect(r.totals.entities_by_type.CTRY! + r.totals.entities_by_type.JUR!).toBe(countries);
    const de = (await ctx.db.query<any>(`SELECT e.id, e.type, e.status, e.confidence FROM ent_identifiers i JOIN ent_entities e ON e.id = i.entity_id WHERE i.scheme = 'iso3166-1-alpha2' AND i.value = 'DE'`)).rows[0];
    expect(de).toMatchObject({ type: 'CTRY', status: 'active', confidence: 'high' });
    expect(de.id).toMatch(/^E-CTRY-[0-9A-F]{10}$/);
    const ids = (await ctx.db.query<any>(`SELECT scheme, value FROM ent_identifiers WHERE entity_id = $1 ORDER BY scheme`, [de.id])).rows;
    expect(ids).toEqual([{ scheme: 'aipolicy:country', value: 'DE' }, { scheme: 'iso3166-1-alpha2', value: 'DE' }, { scheme: 'iso3166-1-alpha3', value: 'DEU' }, { scheme: 'iso3166-1-numeric', value: '276' }]);
    const fr = (await ctx.db.query<any>(`SELECT alias, language, kind FROM ent_aliases WHERE entity_id = $1 AND language = 'fr'`, [de.id])).rows;
    expect(fr).toEqual([{ alias: 'Allemagne', language: 'fr', kind: 'translation' }]);
    // EU is not an assigned ISO 3166-1 code: no ISO identifier is invented for it.
    const eu = (await ctx.db.query<any>(`SELECT e.type, (SELECT count(*)::int FROM ent_identifiers x WHERE x.entity_id = e.id AND x.scheme LIKE 'iso%') AS iso FROM ent_identifiers i JOIN ent_entities e ON e.id = i.entity_id WHERE i.scheme = 'aipolicy:country' AND i.value = 'EU'`)).rows[0];
    expect(eu).toEqual({ type: 'JUR', iso: 0 });
    const again = await syncEntities(ctx.db, 'test');
    expect(again.stats).toEqual({ entities_created: {}, entities_updated: 0, mentions_created: 0, mentions_updated: 0, mentions_unchanged: 0, mentions_gone: 0, candidates_created: 0 });
  });

  it('deduplicates only folded-equal names in the same scope and queues the uncertain ones for review', async () => {
    const ctx = await setup();
    const { inst, law } = await seed(ctx);
    const r = await syncEntities(ctx.db, 'test');
    expect(r.reconciliation.every((x) => x.ok)).toBe(true);
    const ent = async (name: string, country: string | null = null) => (await ctx.db.query<any>(`SELECT * FROM ent_entities WHERE name_fold = aip_fold($1) AND country IS NOT DISTINCT FROM $2 AND status <> 'merged'`, [name, country])).rows;
    // "Gemeente Voorbeeld" and "gemeente voorbeeld" in NL (Register and Incident Map): one entity; the same name in BE: another.
    const nl = await ent('Gemeente Voorbeeld', 'NL');
    expect(nl).toHaveLength(1);
    expect(nl[0]).toMatchObject({ type: 'AUTH', status: 'candidate', confidence: 'medium' });
    expect((await ent('Gemeente Voorbeeld', 'BE'))).toHaveLength(1);
    const nlMentions = (await ctx.db.query<any>(`SELECT subject_type, subject_id, role FROM ent_mentions WHERE entity_id = $1 ORDER BY subject_id`, [nl[0].id])).rows;
    expect(nlMentions).toEqual([{ subject_type: 'algo_systems', subject_id: 'AR-1', role: 'public_body' }, { subject_type: 'algo_systems', subject_id: 'AR-2', role: 'public_body' },
      { subject_type: 'im_cases', subject_id: 'IM-2', role: 'deployer' }]);
    // The Register body "Data Protection Authority" is the Law & Standards institution of the same name in NL (folded-equal).
    const dpa = (await ctx.db.query<any>(`SELECT e.*, (SELECT count(*)::int FROM ent_mentions m WHERE m.entity_id = e.id) AS mentions FROM ent_entities e WHERE dataset_ref = $1`, [`institutions:${inst}`])).rows[0];
    expect(dpa).toMatchObject({ type: 'AUTH', status: 'candidate', confidence: 'high', mentions: 2 });   // bulk-published: candidate, not active
    expect((await ctx.db.query<any>(`SELECT status, type FROM ent_entities WHERE name = 'Sample AI association'`)).rows[0]).toEqual({ status: 'active', type: 'INST' });
    // Agency — unit: an authority and its department.
    const doe = (await ent('Department of Energy', 'US'))[0];
    const unit = (await ctx.db.query<any>(`SELECT * FROM ent_entities WHERE parent_id = $1`, [doe.id])).rows;
    expect(unit).toHaveLength(1);
    expect(unit[0]).toMatchObject({ type: 'DEPT', name: 'Office of Science' });
    // Legal records: LAW and STD, linked to their record; policies are not laws.
    expect((await ctx.db.query<any>(`SELECT type FROM ent_entities WHERE dataset_ref = $1`, [`legal:${law}`])).rows[0]).toEqual({ type: 'LAW' });
    expect((await ctx.db.query<any>(`SELECT type FROM ent_entities WHERE name = 'Sample management-system standard'`)).rows[0]).toEqual({ type: 'STD' });
    expect((await ctx.db.query(`SELECT 1 FROM ent_entities WHERE name = 'Sample guideline (not a law)'`)).rows).toHaveLength(0);
    // Developers: in-house values are not organisations; 'n/a' is not a name; a ';' list gives two mentions.
    expect((await ctx.db.query(`SELECT 1 FROM ent_entities WHERE name = 'Python'`)).rows).toHaveLength(0);
    expect((await ctx.db.query<any>(`SELECT match, entity_id FROM ent_mentions WHERE subject_id = 'AR-3' AND field = 'developer'`)).rows).toEqual([{ match: 'not_a_name', entity_id: null }]);
    expect((await ctx.db.query<any>(`SELECT ordinal, name FROM ent_mentions WHERE subject_id = 'AR-4' AND field = 'developer' ORDER BY ordinal`)).rows)
      .toEqual([{ ordinal: 0, name: 'Sample Vendor LLC' }, { ordinal: 1, name: 'Another Sample Vendor' }]);
    // The incident's company deployer and the Register developer of the same name are one organisation entity (no country).
    const vendor = await ent('Sample Vendor LLC');
    expect(vendor).toHaveLength(1);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM ent_mentions WHERE entity_id = $1`, [vendor[0].id])).rows[0]).toEqual({ n: 3 });
    // "Microsoft" and "Microsoft Corporation": two entities and an open review item, never merged automatically.
    const ms = await ent('Microsoft'), msc = await ent('Microsoft Corporation');
    expect(ms).toHaveLength(1); expect(msc).toHaveLength(1);
    const pair = (await ctx.db.query<any>(`SELECT state, signals FROM ent_match_candidates WHERE left_id = LEAST($1, $2) AND right_id = GREATEST($1, $2)`, [ms[0].id, msc[0].id])).rows[0];
    expect(pair.state).toBe('open');
    expect(['loose_name', 'name_trgm']).toContain(pair.signals.method);
    // Re-run: nothing new.
    const again = await syncEntities(ctx.db, 'test');
    expect(again.stats.mentions_created + again.stats.candidates_created + Object.keys(again.stats.entities_created).length + again.stats.entities_updated).toBe(0);
    // A changed source field re-resolves its mention; a removed row leaves its mention marked gone.
    await ctx.db.query(`UPDATE algo_systems SET public_body = 'Sample Water Board' WHERE id = 'AR-2'`);
    await ctx.db.query(`DELETE FROM im_cases WHERE id = 'IM-3'`);
    const third = await syncEntities(ctx.db, 'test');
    expect(third.stats.mentions_updated).toBe(1);
    expect(third.stats.mentions_gone).toBe(2);
    expect(third.reconciliation.every((x) => x.ok)).toBe(true);
  });
});

describe('entities: vocabulary', () => {
  it('splits lists and bodies, strips addresses, and recognises non-names', () => {
    expect(splitNames('Oribi B.V. – https://www.oribi.nl; Sopra Steria')).toEqual([{ name: 'Oribi B.V.', url: 'https://www.oribi.nl' }, { name: 'Sopra Steria', url: null }]);
    expect(splitBody('Department of State — CA')).toEqual({ authority: 'Department of State', unit: 'CA' });
    expect(splitBody('Fisheries and Oceans Canada / Pêches et Océans Canada')).toEqual({ authority: 'Fisheries and Oceans Canada / Pêches et Océans Canada', unit: null });
    for (const v of ['n/a', 'In-house', 'Niet van toepassing', 'https://example.org', 'Various', '—']) expect(notAName(v)).toBe(true);
    expect(notAName('Centric Netherlands BV')).toBe(false);
    expect(trailingAbbreviation('State Board of Elections (SBE)')).toBe('SBE');
    expect(seededStatus(true, 'Snapshot 2026-11 publication')).toBe('candidate');
    expect(seededStatus(true, 'import (preview)')).toBe('candidate');
    expect(seededStatus(true, 'A reviewer')).toBe('active');
    expect(seededStatus(false, 'A reviewer')).toBe('candidate');
  });
});

describe('entities: admin', () => {
  it('searches, shows detail, edits names, merges only with confirmation, undoes a merge exactly, and splits', async () => {
    const ctx = await setup();
    await seed(ctx);
    await syncEntities(ctx.db, 'test');
    const editor = await staffCaller(ctx, 'editor');
    const list = await (await editor('GET', '/entities?q=microsoft')).json() as any;
    expect(list.items.map((e: any) => e.name).sort()).toEqual(['Microsoft', 'Microsoft Corporation']);
    const ms = list.items.find((e: any) => e.name === 'Microsoft'), msc = list.items.find((e: any) => e.name === 'Microsoft Corporation');
    const queue = await (await editor('GET', '/entities/review')).json() as any;
    const item = queue.items.find((i: any) => [i.left.id, i.right.id].sort().join() === [ms.id, msc.id].sort().join());
    expect(item).toBeTruthy();
    // No merge without confirmation.
    expect((await editor('POST', `/entities/review/${item.id}`, { decision: 'merge', keep: msc.id, reason: 'same company' })).status).toBe(400);
    const merged = await editor('POST', `/entities/review/${item.id}`, { decision: 'merge', keep: msc.id, reason: 'same company', confirm: true });
    expect(merged.status).toBe(200);
    const after = await (await editor('GET', `/entities/${msc.id}`)).json() as any;
    expect(after.aliases.map((a: any) => [a.alias, a.kind])).toEqual(expect.arrayContaining([['Microsoft Corporation', 'name'], ['Microsoft', 'alias']]));
    expect(after.mentions.total).toBe(2);
    const gone = await (await editor('GET', `/entities/${ms.id}`)).json() as any;
    expect(gone.entity).toMatchObject({ status: 'merged', merged_into: msc.id });
    // The sync respects the merge (no new candidate, the mention stays with the kept entity).
    const r = await syncEntities(ctx.db, 'test');
    expect(Object.keys(r.stats.entities_created)).toHaveLength(0);
    // Undo: everything goes back.
    const mergeId = after.merges[0].id;
    expect((await editor('POST', `/entities/merges/${mergeId}/undo`, { reason: 'different units after all' })).status).toBe(200);
    const back = await (await editor('GET', `/entities/${ms.id}`)).json() as any;
    expect(back.entity.status).toBe('candidate');
    expect(back.aliases.map((a: any) => [a.alias, a.kind])).toEqual([['Microsoft', 'name']]);
    expect(back.mentions.total).toBe(1);
    expect((await ctx.db.query<any>(`SELECT state FROM ent_match_candidates WHERE id = $1`, [item.id])).rows[0]).toEqual({ state: 'open' });
    expect((await editor('POST', `/entities/merges/${mergeId}/undo`, { reason: 'twice' })).status).toBe(409);
    // Names: add, remove; a removed name is not added back by the sync.
    const vlist = await (await editor('GET', '/entities?q=Gemeente%20Voorbeeld&country=NL')).json() as any;
    const gv = vlist.items[0];
    const add = await editor('POST', `/entities/${gv.id}/aliases`, { alias: 'Municipality of Voorbeeld', language: 'en', kind: 'translation' });
    expect(add.status).toBe(201);
    const aid = (await add.json() as any).id;
    expect((await editor('DELETE', `/entities/${gv.id}/aliases/${aid}`)).status).toBe(200);
    // Split: the incident's mention moves to a new entity; the two are recorded as distinct; the sync keeps the person's choice.
    const detail = await (await editor('GET', `/entities/${gv.id}`)).json() as any;
    const im = detail.mentions.items.find((m: any) => m.subject_type === 'im_cases');
    expect((await editor('POST', `/entities/${gv.id}/split`, { name: 'Gemeente Voorbeeld (case two)', mention_ids: [im.id], reason: 'a different body of the same name' })).status).toBe(400);   // confirm missing
    const sp = await editor('POST', `/entities/${gv.id}/split`, { name: 'Gemeente Voorbeeld (case two)', mention_ids: [im.id], reason: 'a different body of the same name', confirm: true });
    expect(sp.status).toBe(201);
    const nid = (await sp.json() as any).id;
    await syncEntities(ctx.db, 'test');
    expect((await ctx.db.query<any>(`SELECT entity_id, match FROM ent_mentions WHERE id = $1`, [im.id])).rows[0]).toEqual({ entity_id: nid, match: 'person' });
    expect((await ctx.db.query<any>(`SELECT state FROM ent_match_candidates WHERE left_id = LEAST($1, $2) AND right_id = GREATEST($1, $2)`, [gv.id, nid])).rows[0]).toEqual({ state: 'distinct' });
    // Edit: a person's name sticks.
    expect((await editor('PUT', `/entities/${gv.id}`, { name: 'Gemeente Voorbeeld (NL)', status: 'active', reason: 'checked the register' })).status).toBe(200);
    await syncEntities(ctx.db, 'test');
    expect((await ctx.db.query<any>(`SELECT name, status, managed_by_person FROM ent_entities WHERE id = $1`, [gv.id])).rows[0]).toEqual({ name: 'Gemeente Voorbeeld (NL)', status: 'active', managed_by_person: true });
    // Everything is in the activity log and the history.
    const log = (await ctx.db.query<any>(`SELECT action FROM admin_audit ORDER BY id`)).rows.map((r) => r.action);
    expect(log).toEqual(expect.arrayContaining(['merged two entities (duplicate review)', 'undid an entity merge', 'added a name to an entity', 'removed a name from an entity', 'split an entity', 'edited an entity']));
    expect((await ctx.db.query<any>(`SELECT action FROM ent_changes WHERE entity_id = $1 ORDER BY id`, [gv.id])).rows.map((r) => r.action)).toEqual(expect.arrayContaining(['created', 'alias_added', 'alias_removed', 'split', 'edited']));
  });

  it('is closed to advisors and signed-out callers; an identifier is unique across entities', async () => {
    const ctx = await setup();
    await syncEntities(ctx.db, 'test');
    const advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/entities')).status).toBe(403);
    expect((await advisor('GET', '/evidence')).status).toBe(403);
    expect((await ctx.app.request('/admin/api/entities')).status).toBe(401);
    const analyst = await staffCaller(ctx, 'analyst');
    const de = (await (await analyst('GET', '/entities?q=DEU')).json() as any).items[0];
    expect(de.type).toBe('CTRY');
    const detail = await (await analyst('GET', `/entities/${de.id}`)).json() as any;
    expect(detail.records.map((r: any) => r.dataset)).toContain('Algorithm Register');
    const fr = (await (await analyst('GET', '/entities?q=FRA')).json() as any).items[0];
    expect((await analyst('POST', `/entities/${fr.id}/identifiers`, { scheme: 'iso3166-1-alpha3', value: 'DEU' })).status).toBe(409);
    expect((await analyst('POST', `/entities/${fr.id}/identifiers`, { scheme: 'wikidata', value: 'Q142' })).status).toBe(201);
    expect((await ctx.db.query<any>(`SELECT verified, source FROM ent_identifiers WHERE scheme = 'wikidata'`)).rows[0]).toEqual({ verified: true, source: 'admin' });
  });
});
