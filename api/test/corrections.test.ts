// M7.5 corrections and organisation responses, M7.6 dataset updates for the newsroom and article correction history,
// M7.7 the Weekly's dataset sections and public gate (migrations 185–187; docs/CORRECTIONS.md).
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { syncReview } from '../src/modules/review/sync.js';
import { runRetention } from '../src/jobs/retention.js';
import { editStory } from '../src/news/publish.js';
import { refreshDatasetUpdates } from '../src/news/dataset-updates.js';
import { createEdition, prepare, approve, sendEdition } from '../src/weekly/editions.js';
import { publicGate, stillPublic } from '../src/weekly/public-gate.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const json = async (r: Response) => (await r.json()) as any;
const ask = (over: Record<string, unknown> = {}) => ({ kind: 'correction', dataset: 'incident-map', record_id: 'IM-AAAAA1', message: 'The date of the decision is wrong: it was 3 May 2024, not 2023.', ...over });

async function seed(ctx: Ctx) {
  const q = (sql: string, p: unknown[] = []) => ctx.db.query(sql, p);
  await q(`INSERT INTO im_cases (id, key, title, summary, country, state, published_at, first_published_at) VALUES
    ('IM-AAAAA1','k1','Sample published case','Sample.','GB','published', now(), now()), ('IM-BBBBB2','k2','Sample case in review','Sample.','DE','in_review', NULL, NULL)`);
  const rec = (await ctx.db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, state, published_at) VALUES ('legal','law','FR','Sample law','published', now()) RETURNING id::text AS id`)).rows[0]!.id;
  const staff = (await ctx.db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('seed@staff.test','Seed Editor','editor','x',false) RETURNING id`)).rows[0]!.id;
  await q(`INSERT INTO obs_records (id, dataset, record_type, key, title, country, state, origin, created_by, created_by_kind, approved_by_staff, published_by_staff, approved_at, published_at, first_published_at)
    VALUES ('EN-00000001','enforcement','enf_actions','manual:1','Sample enforcement action','IE','published','manual','Test','person', $1, $1, now(), now(), now())`, [staff]);
  return { rec };
}

describe('M7.5 migrations keep every value of the shared lists', () => {
  it('rev_tasks.kind and newsletter_candidates.module', async () => {
    const ctx = await setup();
    const def = async (t: string, like: string) => (await ctx.db.query<{ d: string }>(`SELECT pg_get_constraintdef(c.oid) AS d FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid WHERE t.relname = $1 AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE $2`, [t, like])).rows.map((r) => r.d).join(' ');
    const kinds = await def('rev_tasks', '%kind%');
    for (const k of ['new_record', 'update', 'editorial_review', 'held', 'candidate', 'duplicate', 'source_trust', 'triage', 'approval', 'independence', 'source_change', 'source_unavailable', 'correction', 'organisation_response']) expect(kinds).toContain(`'${k}'`);
    const mods = await def('newsletter_candidates', '%module%');
    for (const m of ['news', 'hub', 'research', 'registry', 'datasets']) expect(mods).toContain(`'${m}'`);
  });
});

describe('M7.5 public correction requests', () => {
  it('stores a request about a public record only, with minimal data, and never reveals unpublished records', async () => {
    const ctx = await setup();
    await seed(ctx);
    const meta = await json(await ctx.call('GET', '/v1/corrections/meta'));
    expect(meta).toMatchObject({ intake_open: true, wording: 'approved' });
    expect(meta.datasets).toEqual(expect.arrayContaining(['incident-map', 'law-and-standards', 'algorithm-register', 'enforcement', 'governance-implementation', 'news']));
    const ok = await ctx.call('POST', '/v1/corrections/requests', ask());
    expect(ok.status).toBe(201);
    const { reference } = await json(ok);
    expect(reference).toMatch(/^CR-[0-9A-F]{8}$/);
    // in review, unknown, wrong dataset: one answer
    for (const b of [ask({ record_id: 'IM-BBBBB2' }), ask({ record_id: 'IM-CCCCC3' }), ask({ dataset: 'bias-registry' }), ask({ dataset: 'weekly' })]) expect((await ctx.call('POST', '/v1/corrections/requests', b)).status).toBe(404);
    await ctx.db.query(`DELETE FROM rate_limits`);   // the limit itself is tested below
    // the same message again within 24 hours: the first reference, nothing stored twice
    expect((await json(await ctx.call('POST', '/v1/corrections/requests', ask()))).reference).toBe(reference);
    // honeypot: answered as usual, nothing stored
    expect((await ctx.call('POST', '/v1/corrections/requests', ask({ message: 'Another message that a bot wrote here.', website: 'http://spam.example' }))).status).toBe(201);
    // too many links; organisation response without the organisation; unknown fields
    expect((await ctx.call('POST', '/v1/corrections/requests', ask({ message: 'see https://a.example https://b.example https://c.example https://d.example https://e.example https://f.example' }))).status).toBe(400);
    expect((await ctx.call('POST', '/v1/corrections/requests', ask({ kind: 'organisation_response' }))).status).toBe(400);
    expect((await ctx.call('POST', '/v1/corrections/requests', ask({ ip: '1.2.3.4' }))).status).toBe(400);
    const rows = (await ctx.db.query<any>(`SELECT * FROM corr_requests`)).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: reference, status: 'received', origin: 'public', requester_email: null, requester_name: null, subject_type: 'im_cases', subject_title: 'Sample published case' });
    expect(Object.keys(rows[0])).not.toContain('ip');
    // the inbox is told a request is waiting, without its content
    const mail = ctx.sent.find((m) => m.subject.includes(reference))!;
    expect(mail.text).not.toContain('3 May 2024');
  });

  it('rate-limits, checks the captcha when configured, and can be switched off', async () => {
    const ctx = await setup();
    await seed(ctx);
    for (let i = 0; i < 5; i++) expect((await ctx.call('POST', '/v1/corrections/requests', ask({ message: `Message number ${i} about the wrong date.` }))).status).toBe(201);
    expect((await ctx.call('POST', '/v1/corrections/requests', ask({ message: 'Message number 6 about the wrong date.' }))).status).toBe(429);
    const strict = await setup({}, { captcha: async (t) => t === 'good' });
    await seed(strict);
    expect((await strict.call('POST', '/v1/corrections/requests', ask())).status).toBe(400);
    expect((await strict.call('POST', '/v1/corrections/requests', ask({ captchaToken: 'good' }))).status).toBe(201);
    await strict.db.query(`UPDATE settings SET value = '{"open": false}' WHERE key = 'corrections.intake'`);
    expect((await strict.call('POST', '/v1/corrections/requests', ask({ message: 'While closed, nothing is stored.', captchaToken: 'good' }))).status).toBe(503);
  });
});

describe('M7.5 review, decisions, public history', () => {
  it('mirrors requests into the review list by dataset area, without contact details', async () => {
    const ctx = await setup();
    const { rec } = await seed(ctx);
    await ctx.call('POST', '/v1/corrections/requests', ask({ email: 'person@example.org', name: 'A Person' }));
    await ctx.call('POST', '/v1/corrections/requests', ask({ dataset: 'law-and-standards', record_id: rec, message: 'The adoption date of this law is wrong.' }));
    const r = await syncReview(ctx.db);
    expect(r.reconciliation.every((x) => x.ok)).toBe(true);
    const tasks = (await ctx.db.query<any>(`SELECT * FROM rev_tasks WHERE queue = 'correction_request' ORDER BY area`)).rows;
    expect(tasks.map((t) => [t.area, t.kind, t.dataset])).toEqual([['hub', 'correction', 'law-and-standards'], ['incidents', 'correction', 'incident-map']]);
    expect(JSON.stringify(tasks)).not.toContain('person@example.org');
    expect(tasks[1].link).toMatch(/^#\/corrections\/CR-/);
    expect((await syncReview(ctx.db)).stats.correction_request).toMatchObject({ created: 0, updated: 0 });
  });

  it('limits requests to the person\'s areas, shows contact only to those who decide, requires reasons', async () => {
    const ctx = await setup();
    const { rec } = await seed(ctx);
    const a = await json(await ctx.call('POST', '/v1/corrections/requests', ask({ email: 'person@example.org' })));
    await ctx.call('POST', '/v1/corrections/requests', ask({ dataset: 'law-and-standards', record_id: rec, message: 'The adoption date of this law is wrong.' }));
    const editor = await staffCaller(ctx, 'editor'), analyst = await staffCaller(ctx, 'analyst'), advisor = await staffCaller(ctx, 'advisor');
    expect((await json(await editor('GET', '/corrections'))).items.map((i: any) => i.dataset)).toEqual(['law-and-standards']);
    expect((await json(await analyst('GET', '/corrections'))).items.map((i: any) => i.dataset)).toEqual(['incident-map']);
    expect((await json(await advisor('GET', '/corrections'))).items).toEqual([]);
    expect((await editor('GET', `/corrections/${a.reference}`)).status).toBe(404);
    const one = await json(await analyst('GET', `/corrections/${a.reference}`));
    expect(one.contact.email).toBe('person@example.org');
    expect(one.request.fingerprint).toBeUndefined();
    expect(one.record).toMatchObject({ public: true, page_url: '/registry/incident-map/case/?id=IM-AAAAA1' });
    expect((await analyst('POST', `/corrections/${a.reference}/decision`, { status: 'accepted', reason: '' })).status).toBe(400);
    expect((await analyst('POST', `/corrections/${a.reference}/decision`, { status: 'published', reason: 'Not a decision for a correction.' })).status).toBe(400);
    expect((await analyst('POST', `/corrections/${a.reference}/decision`, { status: 'accepted', reason: 'The court decision is dated 3 May 2024.' })).status).toBe(200);
    const log = (await ctx.db.query<any>(`SELECT from_status, to_status, reason FROM corr_decisions WHERE request_id = $1 ORDER BY id`, [a.reference])).rows;
    expect(log.map((l) => l.to_status)).toEqual(['received', 'accepted']);
    await expect(ctx.db.query(`DELETE FROM corr_decisions WHERE request_id = $1`, [a.reference])).rejects.toThrow(/append-only/);
  });

  it('publishes a dated entry linked to a record version; published entries are final; history follows the record', async () => {
    const ctx = await setup();
    await seed(ctx);
    const a = await json(await ctx.call('POST', '/v1/corrections/requests', ask()));
    const analyst = await staffCaller(ctx, 'analyst');
    const { recordVersion } = await import('../src/modules/publishing/versions.js');
    await recordVersion(ctx.db, 'im_cases', 'IM-AAAAA1', { by: 'test', origin: 'test' });
    const bad = await analyst('POST', '/corrections/entries', { dataset: 'incident-map', record_id: 'IM-AAAAA1', kind: 'correction', entry_date: '2026-11-23', summary: 'Date corrected.', version: 9 });
    expect((await json(bad)).error).toBe('unknown_version');
    expect((await analyst('POST', '/corrections/entries', { dataset: 'incident-map', record_id: 'IM-AAAAA1', kind: 'correction', entry_date: '2026-11-23', summary: 'Asked by person@example.org.' })).status).toBe(400);
    expect((await analyst('POST', '/corrections/entries', { dataset: 'incident-map', record_id: 'IM-BBBBB2', kind: 'correction', entry_date: '2026-11-23', summary: 'Not public.' })).status).toBe(404);
    const e = await json(await analyst('POST', '/corrections/entries', { dataset: 'incident-map', record_id: 'IM-AAAAA1', kind: 'correction', entry_date: '2026-11-23',
      summary: 'The date of the decision was corrected from 2023 to 3 May 2024.', fields: ['Decision date'], version: 1, request_id: a.reference }));
    // a draft is not public
    expect((await json(await ctx.call('GET', '/v1/corrections/records/incident-map/IM-AAAAA1'))).corrections).toEqual([]);
    // owner policy (24 Nov 2026): an Incident Map correction is proposed as high-impact and is published by a second person
    expect((await ctx.db.query<any>(`SELECT high_impact FROM corr_entries WHERE id = $1`, [e.id])).rows[0].high_impact).toBe(true);
    expect((await json(await analyst('POST', `/corrections/entries/${e.id}/publish`))).error).toBe('second_person_required');
    await expect(ctx.db.query(`UPDATE corr_entries SET state = 'published', published_by = created_by, published_at = now() WHERE id = $1`, [e.id])).rejects.toThrow(/corr_entry_high_impact_second_person/);
    const second = await staffCaller(ctx, 'analyst', 'Second analyst');
    expect((await second('POST', `/corrections/entries/${e.id}/publish`)).status).toBe(200);
    // an existing Incident Map correction (im_corrections) is part of the same history
    await ctx.db.query(`INSERT INTO im_corrections (case_id, date, note, created_by) VALUES ('IM-AAAAA1', '2026-10-01', 'Earlier correction of the sector.', 'Editor')`);
    const h = await json(await ctx.call('GET', '/v1/corrections/records/incident-map/IM-AAAAA1'));
    expect(h.corrections.map((c: any) => [c.date, c.text])).toEqual([['2026-11-23', 'The date of the decision was corrected from 2023 to 3 May 2024.'], ['2026-10-01', 'Earlier correction of the sector.']]);
    expect(h.corrections[0]).toMatchObject({ kind: 'correction', fields: ['Decision date'], record_version: 1 });
    expect(JSON.stringify(h)).not.toMatch(/CR-|request|Test analyst/);
    expect((await json(await ctx.call('GET', '/v1/corrections/recent'))).items[0]).toMatchObject({ dataset: 'incident-map', record: { id: 'IM-AAAAA1' } });
    // final: no edit, no delete; withdrawal only with a public note
    expect((await analyst('PUT', `/corrections/entries/${e.id}`, { summary: 'Changed afterwards.' })).status).toBe(409);
    await expect(ctx.db.query(`UPDATE corr_entries SET summary = 'Changed quietly.' WHERE id = $1`, [e.id])).rejects.toThrow(/never edited/);
    await expect(ctx.db.query(`DELETE FROM corr_entries WHERE id = $1`, [e.id])).rejects.toThrow(/never deleted/);
    expect((await analyst('POST', `/corrections/entries/${e.id}/withdraw`, { note: 'x' })).status).toBe(400);
    expect((await analyst('POST', `/corrections/entries/${e.id}/withdraw`, { note: 'Entered on the wrong case.' })).status).toBe(200);
    expect((await json(await ctx.call('GET', '/v1/corrections/records/incident-map/IM-AAAAA1'))).corrections[0].withdrawn).toMatchObject({ note: 'Entered on the wrong case.' });
    // unpublishing the record hides its history
    await ctx.db.query(`UPDATE im_cases SET state = 'unpublished' WHERE id = 'IM-AAAAA1'`);
    expect((await ctx.call('GET', '/v1/corrections/records/incident-map/IM-AAAAA1')).status).toBe(404);
    expect((await json(await ctx.call('GET', '/v1/corrections/recent'))).items).toEqual([]);
  });

  it('publishes an organisation response only with consent, after a person reviewed it', async () => {
    const ctx = await setup();
    await seed(ctx);
    const send = (o: Record<string, unknown>) => ctx.call('POST', '/v1/corrections/requests', ask({ kind: 'organisation_response', dataset: 'enforcement', record_id: 'EN-00000001', organisation: 'Sample Authority', ...o }));
    const none = await json(await send({ message: 'Our position: the investigation was closed without a finding.' }));
    const yes = await json(await send({ message: 'We appealed the decision on 1 June 2026; the appeal is pending.', consent_publish: true, email: 'press@authority.example' }));
    const editor = await staffCaller(ctx, 'editor');
    const r1 = await json(await editor('GET', `/corrections/${none.reference}`));
    expect(r1.request).toMatchObject({ kind: 'organisation_response', consent_publish: false });
    expect((await editor('POST', `/corrections/${none.reference}/response`, {})).status).toBe(200);
    expect((await json(await editor('POST', `/corrections/${none.reference}/response/publish`, { reason: 'Reviewed against the record.' }))).error).toBe('no_consent');
    await expect(ctx.db.query(`UPDATE corr_responses SET state = 'published', published_by = 'x', published_at = now(), identity_check = 'Checked in the test.' WHERE request_id = $1`, [none.reference])).rejects.toThrow(/corr_response_published_with_consent/);
    // a shortened text needs a public note
    expect((await json(await editor('POST', `/corrections/${yes.reference}/response`, { public_text: 'We appealed the decision; the appeal is pending.' }))).error).toBe('edit_note_required');
    expect((await editor('POST', `/corrections/${yes.reference}/response`, { public_text: 'We appealed the decision; the appeal is pending.', edit_note: 'Shortened with the organisation\'s agreement.' })).status).toBe(200);
    // owner policy (24 Nov 2026): published only after a person recorded how the identity was checked
    expect((await json(await editor('POST', `/corrections/${yes.reference}/response/publish`, { reason: 'Matches the organisation named in the record.' }))).error).toBe('identity_not_checked');
    expect((await editor('POST', `/corrections/${yes.reference}/response`, { public_text: 'We appealed the decision; the appeal is pending.', edit_note: 'Shortened with the organisation\'s agreement.',
      identity_check: 'Reply received from an address on the authority\'s official domain.' })).status).toBe(200);
    expect((await editor('POST', `/corrections/${yes.reference}/response/publish`, { reason: 'Matches the organisation named in the record.' })).status).toBe(200);
    const h = await json(await ctx.call('GET', '/v1/corrections/records/enforcement/EN-00000001'));
    expect(h.responses).toEqual([expect.objectContaining({ organisation: 'Sample Authority', text: 'We appealed the decision; the appeal is pending.', edit_note: 'Shortened with the organisation\'s agreement.' })]);
    expect(JSON.stringify(h)).not.toContain('press@authority.example');
    expect((await ctx.db.query<any>(`SELECT status FROM corr_requests WHERE id = $1`, [yes.reference])).rows[0].status).toBe('published');
  });

  it('retention erases contact details after a decision, and empties spam', async () => {
    const ctx = await setup();
    await seed(ctx);
    const a = await json(await ctx.call('POST', '/v1/corrections/requests', ask({ email: 'person@example.org', name: 'A Person' })));
    const b = await json(await ctx.call('POST', '/v1/corrections/requests', ask({ message: 'Buy cheap things at our shop today.', email: 'bot@example.org' })));
    const analyst = await staffCaller(ctx, 'analyst');
    await analyst('POST', `/corrections/${a.reference}/decision`, { status: 'rejected', reason: 'The sources give 2023.' });
    await analyst('POST', `/corrections/${b.reference}/decision`, { status: 'spam', reason: 'Advertising.' });
    expect(await runRetention(ctx.db)).toMatchObject({ correctionContactsErased: 0, correctionSpamErased: 0 });
    await ctx.db.query(`UPDATE corr_requests SET decided_at = now() - interval '100 days'`);
    expect(await runRetention(ctx.db)).toMatchObject({ correctionContactsErased: 2, correctionSpamErased: 1 });
    const rows = (await ctx.db.query<any>(`SELECT id, requester_email, requester_name, message FROM corr_requests ORDER BY id`)).rows;
    for (const r of rows) expect(r.requester_email).toBeNull();
    expect(rows.find((r) => r.id === b.reference).message).toBeNull();
    expect(rows.find((r) => r.id === a.reference).message).toContain('wrong');
  });
});

describe('M7.6 News', () => {
  it('an article note enters its public correction history, linked to the version', async () => {
    const ctx = await setup();
    const sid = (await ctx.db.query<{ id: string }>(`INSERT INTO news_stories (status, slug, headline, body, category, published_at) VALUES ('published','sample-article','Sample article','Body.','policy', now()) RETURNING id`)).rows[0]!.id;
    const v = await editStory(ctx.db, sid, { headline: 'Sample article, corrected' }, 'Eddie Editor', { kind: 'correction', text: 'The headline named the wrong ministry.' });
    const h = await json(await ctx.call('GET', '/v1/corrections/records/news/sample-article'));
    expect(h.record).toMatchObject({ page_url: '/news/sample-article/' });
    expect(h.corrections).toEqual([expect.objectContaining({ kind: 'correction', text: 'The headline named the wrong ministry.', record_version: v })]);
    // the article's own corrections list is unchanged
    expect((await json(await ctx.call('GET', '/v1/news/article/sample-article'))).corrections?.[0]?.text ?? (await json(await ctx.call('GET', '/v1/news/article/sample-article'))).article?.corrections?.[0]?.text).toBe('The headline named the wrong ministry.');
  });

  it('offers newly published records to the editors, never publishes, withdraws what stopped being public', async () => {
    const ctx = await setup();
    await ctx.db.query(`UPDATE settings SET value = jsonb_build_object('since', (now() - interval '1 hour')::text) WHERE key = 'news.dataset_updates'`);
    await seed(ctx);
    await ctx.db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now())`);
    await ctx.db.query(`INSERT INTO algo_sources (id, name, kind, url, ingested, refresh_mode) VALUES ('nl-reg','Sample register','official_register','https://register.example.org',true,'automatic')`);
    for (const id of ['AR-1', 'AR-2']) await ctx.db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, first_seen, last_seen)
      VALUES ($1,'system','nl-reg',$1,$2, now(),'NL','national','Body','System','s1','s1')`, [id, `https://register.example.org/e#${id}`]);
    const r = await refreshDatasetUpdates(ctx.db);
    expect(r).toMatchObject({ created: 3, grouped: 1 });   // case, law record, enforcement record; one Register group
    expect((await refreshDatasetUpdates(ctx.db))).toMatchObject({ created: 0, grouped: 0 });
    const editor = await staffCaller(ctx, 'editor');
    const list = await json(await editor('GET', '/news/dataset-updates'));
    expect(list.items.map((i: any) => i.dataset).sort()).toEqual(['algorithm-register', 'enforcement', 'incident-map', 'law-and-standards']);
    expect(list.items.find((i: any) => i.dataset === 'algorithm-register')).toMatchObject({ item_count: 2 });
    const im = list.items.find((i: any) => i.dataset === 'incident-map');
    expect((await editor('POST', `/news/dataset-updates/${im.id}/dismiss`, { reason: '' })).status).toBe(400);
    const off = await json(await editor('POST', `/news/dataset-updates/${im.id}/offer`));
    const story = (await ctx.db.query<any>(`SELECT status, published_at FROM news_stories WHERE id = $1`, [off.story_id])).rows[0];
    expect(story).toMatchObject({ status: 'discovered', published_at: null });
    expect((await ctx.db.query<any>(`SELECT url, source_id FROM news_items WHERE story_id = $1`, [off.story_id])).rows[0]).toMatchObject({ source_id: 'aipolicy-datasets', url: 'https://aipolicy.ai/registry/incident-map/case/?id=IM-AAAAA1' });
    await ctx.db.query(`UPDATE obs_records SET state = 'unpublished' WHERE id = 'EN-00000001'`);
    expect((await refreshDatasetUpdates(ctx.db)).withdrawn).toBe(1);
    const en = (await json(await editor('GET', '/news/dataset-updates?state=all'))).items.find((i: any) => i.dataset === 'enforcement');
    expect(en.state).toBe('withdrawn');
    expect((await editor('POST', `/news/dataset-updates/${en.id}/offer`)).status).toBe(409);
    expect((await (await staffCaller(ctx, 'analyst'))('GET', '/news/dataset-updates')).status).toBe(403);
  });
});

describe('M7.7 Weekly', () => {
  it('collects newly published records of every dataset, gates on publication at approval and before sending', async () => {
    const ctx = await setup();
    await seed(ctx);
    const today = new Date().toISOString().slice(0, 10);
    // the Bias Registry: a report never appears; only a live pulse would
    await ctx.call('POST', '/v1/reports', (await import('./helpers.js')).validReport());
    const id = await createEdition(ctx.db, 'test', { start: today, end: today });
    await prepare(ctx.db, null, id, ctx.cfg, 'test', { generate: false });
    const cands = (await ctx.db.query<any>(`SELECT ref, module, eligible, cite FROM newsletter_candidates WHERE edition_id = $1 ORDER BY ref`, [id])).rows;
    expect(cands.filter((c) => c.module === 'datasets' && !c.ref.startsWith('figures:')).map((c) => c.ref)).toEqual(['dataset:enforcement:EN-00000001', 'dataset:incident-map:IM-AAAAA1']);
    // aipolicy Monthly (245): one figures item per listed database with published records, never for the Bias Registry
    expect(cands.filter((c) => c.ref.startsWith('figures:')).map((c) => c.ref)).toEqual(expect.arrayContaining(['figures:enforcement', 'figures:incident-map', 'figures:law-and-standards']));
    expect(cands.some((c) => c.ref === 'figures:bias-registry')).toBe(false);
    expect(cands.some((c) => c.module === 'registry')).toBe(false);
    expect(cands.find((c) => c.module === 'datasets').cite).toMatch(/^D\d+$/);
    expect(await stillPublic(ctx.db, 'registry:report:1')).toBe(false);
    expect(await stillPublic(ctx.db, 'unknown:1')).toBe(false);
    // an included record unpublished after the edition was written: approval refused, sending held back
    await ctx.db.query(`UPDATE newsletter_candidates SET included = true WHERE edition_id = $1 AND ref = 'dataset:incident-map:IM-AAAAA1'`, [id]);
    await ctx.db.query(`INSERT INTO newsletter_versions (edition_id, version, content, content_hash, source, checks) VALUES ($1, 1, '{"headline":"x"}', 'h', 'system', '{"ok": true, "items": []}')`, [id]);
    await ctx.db.query(`UPDATE newsletter_editions SET status = 'awaiting_approval', current_version = 1 WHERE id = $1`, [id]);
    await ctx.db.query(`UPDATE im_cases SET state = 'unpublished' WHERE id = 'IM-AAAAA1'`);
    await expect(approve(ctx.db, id, 1, 'Ada Admin')).rejects.toMatchObject({ code: 'no_longer_public' });
    // approved before the record was withdrawn: held back at send time
    await ctx.db.query(`UPDATE im_cases SET state = 'published' WHERE id = 'IM-AAAAA1'`);
    await ctx.db.query(`UPDATE newsletter_candidates SET eligible = true, included = true WHERE edition_id = $1 AND ref = 'dataset:incident-map:IM-AAAAA1'`, [id]);
    await approve(ctx.db, id, 1, 'Ada Admin');
    await ctx.db.query(`UPDATE im_cases SET state = 'unpublished' WHERE id = 'IM-AAAAA1'`);
    await expect(sendEdition(ctx.db, ctx.mail ?? (async () => {}), ctx.cfg, id)).rejects.toMatchObject({ code: 'no_longer_public' });
    expect((await ctx.db.query<any>(`SELECT status, block_reason FROM newsletter_editions WHERE id = $1`, [id])).rows[0]).toMatchObject({ status: 'blocked' });
    const gate = await publicGate(ctx.db, id, 'collection');
    expect(gate.checked).toBeGreaterThan(0);
  });
});

describe('Corrections policy approved on 24 Nov 2026 (migration 201)', () => {
  it('sets the answer due date in working days, allows one appeal within 30 days, decided by another person', async () => {
    const ctx = await setup();
    await seed(ctx);
    expect((await ctx.db.query<any>(`SELECT aip_add_working_days('2026-11-20'::date, 10)::text AS a, aip_add_working_days('2026-11-20'::date, 3)::text AS b`)).rows[0]).toEqual({ a: '2026-12-04', b: '2026-11-25' });
    const corr = await json(await ctx.call('POST', '/v1/corrections/requests', ask()));
    const resp = await json(await ctx.call('POST', '/v1/corrections/requests', ask({ kind: 'organisation_response', dataset: 'enforcement', record_id: 'EN-00000001', organisation: 'Sample Authority', message: 'Our position on this record is attached.' })));
    const due = (await ctx.db.query<any>(`SELECT id, answer_due_on::text AS d, aip_add_working_days(created_at::date, 10)::text AS ten, aip_add_working_days(created_at::date, 3)::text AS three FROM corr_requests`)).rows;
    const byId = Object.fromEntries(due.map((r: any) => [r.id, r]));
    expect(byId[corr.reference].d).toBe(byId[corr.reference].ten);
    expect(byId[resp.reference].d).toBe(byId[resp.reference].three);
    await syncReview(ctx.db);
    const task = (await ctx.db.query<any>(`SELECT priority, reasons FROM rev_tasks WHERE queue = 'correction_request' AND legacy_id = $1`, [resp.reference])).rows[0];
    expect(task.priority).toBe(2);
    expect(task.reasons).toContain(`Answer due by ${byId[resp.reference].d}`);
    const first = await staffCaller(ctx, 'analyst', 'First analyst'), other = await staffCaller(ctx, 'analyst', 'Other analyst');
    expect((await json(await first('POST', `/corrections/${corr.reference}/appeal`, { note: 'The requester asks for a second review.' }))).error).toBe('not_decided');
    expect((await first('POST', `/corrections/${corr.reference}/decision`, { status: 'rejected', reason: 'The record\'s source supports the date as published.' })).status).toBe(200);
    expect((await json(await first('GET', `/corrections/${corr.reference}`))).request.appeal_possible).toBe(true);
    expect((await first('POST', `/corrections/${corr.reference}/appeal`, { note: 'The requester asks for a second review.' })).status).toBe(200);
    expect((await json(await first('POST', `/corrections/${corr.reference}/appeal`, { note: 'Again.' }))).error).toBe('already_appealed');
    expect((await json(await first('POST', `/corrections/${corr.reference}/decision`, { status: 'rejected', reason: 'Confirmed on second review.' }))).error).toBe('second_person_required');
    expect((await other('POST', `/corrections/${corr.reference}/decision`, { status: 'accepted', reason: 'On second review the later source is right.' })).status).toBe(200);
    const r = (await ctx.db.query<any>(`SELECT status, appeal_original_decider, appeal_decided_at FROM corr_requests WHERE id = $1`, [corr.reference])).rows[0];
    expect(r).toMatchObject({ status: 'accepted', appeal_original_decider: 'First analyst' });
    expect(r.appeal_decided_at).not.toBeNull();
    // too late after 30 days
    const late = await json(await ctx.call('POST', '/v1/corrections/requests', ask({ message: 'Another detail of this case is wrong.' })));
    await first('POST', `/corrections/${late.reference}/decision`, { status: 'rejected', reason: 'Supported by the source.' });
    await ctx.db.query(`UPDATE corr_requests SET decided_at = now() - interval '31 days' WHERE id = $1`, [late.reference]);
    expect((await json(await other('POST', `/corrections/${late.reference}/appeal`, { note: 'The requester asks for a second review.' }))).error).toBe('appeal_too_late');
  });
});
