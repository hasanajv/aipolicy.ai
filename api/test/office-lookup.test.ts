// Phase 9 (Monday prompt of 7 Dec 2026): "Look up a public office" and charts others can embed. docs/OFFICE-LOOKUP.md,
// docs/CHART-EMBEDS.md, migration 382. The rules under test:
//   * search forgives accents, any official language, abbreviations, small typos and partial names; browse is
//     country → level → region → office, alphabetical; the search runs in the browser (no endpoint exists);
//   * the index is built from the register only; automatic merges are logged and must be checked (< 2% wrong) before the
//     tool can go live; unclear merges stay separate; a body without live systems is kept (never deleted);
//   * office pages show only visible systems with their public coding (withheld keyword-rule codes stay withheld), rights
//     and routes from PUBLISHED Where to turn routes of that country and level (federal and regional kept apart), or the
//     plain "not yet checked" answer; held routes never appear;
//   * letter templates are live only when both checks passed (the database refuses otherwise); a changed law takes a
//     template offline; no judging words; the letter is assembled in the browser and nothing is sent;
//   * embeds: only live series; fixed editions only for frozen (kind b) series; "no longer published" instead of numbers;
//     loads are counted per chart, domain and month only.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import type { Db } from '../src/db.js';
import { fold, prepare, search, browse, editDistance } from '../../site/src/lib/office-search.js';
import { assembleLetter, fillSentence } from '../../site/src/lib/office-letter.js';
import { buildIndex, abbreviationsOf, writeSeries } from '../src/algorithms/office-lookup/build.js';
import { applyLive, liveStatus } from '../src/algorithms/office-lookup/live.js';
import { officeDetail } from '../src/algorithms/office-lookup/read.js';
import { loadTemplates, recordCheck, monthlyRecheck, judgingWords, TEMPLATES_FILE } from '../src/algorithms/office-lookup/templates.js';
import { monthlyOfficeLookup } from '../src/algorithms/office-lookup/monthly.js';
import { embedChart, parseChartId, hostOf, countLoad, loadsReport, embedSvg, creditLine, EMBED_LICENCE } from '../src/modules/embeds/index.js';

// ------------------------------------------------------------------ fixtures (invented bodies, example.org addresses)
let seq = 0;
async function register(db: Db) {
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('2026-11','baseline', now()) ON CONFLICT DO NOTHING`);
  await db.query(`INSERT INTO algo_sources (id, name, kind, url, ingested, refresh_mode) VALUES ('t-reg','Sample register (test)','official_register','https://register.example.org',true,'automatic') ON CONFLICT DO NOTHING`);
}
async function sys(db: Db, o: { j: string; level?: string; unit?: string | null; body: string; name?: string; lang?: string; hidden?: boolean; withdrawn?: boolean; policy?: [string, string] }) {
  const id = `AR-${crypto.createHash('sha1').update(`ofl-${seq++}`).digest('hex').slice(0, 10).toUpperCase()}`;
  await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, subnational_unit, public_body, name_original, language, first_seen, last_seen, body_norm,
      policy_area, policy_area_basis, hidden_at, withdrawn_at, description_original)
    VALUES ($1,'official_register','t-reg',$1,$2, now(), $3, $4, $5, $6, $7, $8, '2026-11', '2026-11', $9, $10, $11, $12, $13, 'Described by the register (test).')`,
    [id, `https://register.example.org/e/${id}`, o.j, o.level ?? 'national', o.unit ?? null, o.body, o.name ?? `System ${seq}`, o.lang ?? null,
      o.body.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim(),
      o.policy?.[0] ?? 'not_coded', o.policy?.[1] ?? 'not_coded', o.hidden ? new Date().toISOString() : null, o.withdrawn ? new Date().toISOString() : null]);
  return id;
}
let rseq = 0;
async function route(db: Db, sid: string, country: string, o: { unit?: string | null; type?: string; published?: boolean; name?: string } = {}) {
  const id = `WT-${crypto.createHash('sha1').update(`wtt-${rseq++}`).digest('hex').slice(0, 10).toUpperCase()}`;
  await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, country, state, origin, created_by, created_by_kind) VALUES ($1,'where-to-turn','wtt_routes',$1,$2,$3,'candidate','manual','test','person')`,
    [id, o.name ?? `Authority of ${country} (test)`, country]);
  await db.query(`INSERT INTO wtt_routes (id, subnational_unit, authority_name, authority_type, legal_basis_law, legal_basis_article, legal_basis_quote, channel, complaint_page_url, date_retrieved, check_status)
    VALUES ($1,$2,$3,$4,'Sample Act (test)','Art. 1','the quoted words (test)','online form','https://dpa.example.org/complaint','2026-12-01','passed')`, [id, o.unit ?? null, o.name ?? `Authority of ${country} (test)`, o.type ?? 'data_protection']);
  if (o.published !== false) await db.query(`UPDATE obs_records SET state = 'published', approval_basis = 'person', approved_by = 'test', published_by = 'test', approved_by_staff = $2, published_by_staff = $2, approved_at = now(), published_at = now(), first_published_at = now() WHERE id = $1`, [id, sid]);
  return id;
}
async function staffId(db: Db) {
  return (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Office tester','super_admin','x',false) RETURNING id`, [`ofl-${crypto.randomBytes(4).toString('hex')}@staff.test`])).rows[0]!.id;
}
const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ofl-')), 'office-lookup-live.json');

// ------------------------------------------------------------------ search (runs in the reader's browser)
describe('office search and browse', () => {
  const offices = [
    { id: 'PO-1', jurisdiction: 'CH', country_name: 'Switzerland', level: 'national', region: '', name: 'Bundesamt für Zoll und Grenzsicherheit (BAZG)',
      names: ['Office fédéral de la douane et de la sécurité des frontières (OFDF)', 'Ufficio federale della dogana e della sicurezza dei confini (UDSC)'], abbreviations: ['BAZG', 'OFDF', 'UDSC'] },
    { id: 'PO-2', jurisdiction: 'CH', country_name: 'Switzerland', level: 'regional', region: 'ZH', name: 'Kantonales Steueramt Zürich', names: [], abbreviations: [] },
    { id: 'PO-3', jurisdiction: 'NL', country_name: 'Netherlands', level: 'local', region: 'Utrecht', name: 'Gemeente Utrecht', names: [], abbreviations: [] },
    { id: 'PO-4', jurisdiction: 'GB', country_name: 'United Kingdom', level: 'national', region: '', name: 'HM Revenue and Customs', names: [], abbreviations: ['HMRC'], type_label: 'Tax or customs' },
    { id: 'PO-5', jurisdiction: 'NL', country_name: 'Netherlands', level: 'national', region: '', name: 'Belastingdienst', names: ['Netherlands Tax Administration'], abbreviations: [] },
  ];
  const p = offices.map(prepare);
  const ids = (q: string, o?: any) => search(p, q, o).map((x: any) => x.id);
  it('ignores accents both ways (Zurich = Zürich, ß = ss)', () => {
    expect(ids('Steueramt Zurich')).toContain('PO-2');
    expect(ids('ZÜRICH')).toContain('PO-2');
    expect(fold('Straße')).toBe('strasse');
  });
  it('finds an office in any official language the sources use', () => {
    expect(ids('douane')[0]).toBe('PO-1');
    expect(ids('dogana')[0]).toBe('PO-1');
    expect(ids('Zoll')[0]).toBe('PO-1');
  });
  it('finds an office by abbreviation', () => {
    for (const a of ['BAZG', 'ofdf', 'UDSC']) expect(ids(a)[0]).toBe('PO-1');
    expect(ids('hmrc')[0]).toBe('PO-4');
  });
  it('forgives small typos', () => {
    expect(ids('Belastingdeinst')).toContain('PO-5');   // two letters swapped
    expect(ids('Steuramt')).toContain('PO-2');          // a letter missing
    expect(ids('Utrekht')).toContain('PO-3');           // a letter wrong
    expect(editDistance('abcd', 'abdc')).toBe(1);
  });
  it('finds an office by a partial name', () => {
    expect(ids('Steueramt')).toContain('PO-2');
    expect(ids('tax')).toEqual(expect.arrayContaining(['PO-4', 'PO-5']));
    expect(ids('Utrecht')[0]).toBe('PO-3');
  });
  it('limits to the country the reader chose (no location is detected) and finds nothing for nonsense', () => {
    expect(ids('tax', { country: 'GB' })).toEqual(['PO-4']);
    expect(ids('qqqqzzzz')).toEqual([]);
  });
  it('browses country → level → region → office, alphabetically', () => {
    const b = browse(offices);
    expect(b.map((c: any) => c.country)).toEqual(['NL', 'CH', 'GB']);   // Netherlands, Switzerland, United Kingdom
    expect(b[0]!.levels.map((l: any) => l.level)).toEqual(['national', 'local']);
  });
  it('has no network request: the search module only computes', () => {
    const src = fs.readFileSync(new URL('../../site/src/lib/office-search.js', import.meta.url), 'utf8');
    expect(src).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie/);
  });
});

// ------------------------------------------------------------------ the index, merges, coverage
describe('institution index', () => {
  it('groups written forms, logs automatic merges, proposes variants without merging, keeps gone bodies', async () => {
    const { db } = await setup();
    await register(db);
    await sys(db, { j: 'CH', body: 'Bundesamt für Zoll und Grenzsicherheit (BAZG)', lang: 'de' });
    await sys(db, { j: 'CH', body: 'Bundesamt fur Zoll und Grenzsicherheit (BAZG)', lang: 'de' });   // same after normalisation: automatic merge
    await sys(db, { j: 'CH', body: 'Bundesamt für Zoll und Grenzsicherheit', lang: 'de' });          // without the abbreviation: only proposed
    await sys(db, { j: 'CH', level: 'regional', unit: 'ZH', body: 'Kantonales Steueramt Zürich' });
    const gone = await sys(db, { j: 'CH', body: 'Sample office that withdrew everything (test)', withdrawn: true });
    await sys(db, { j: 'CH', body: 'Hidden office (test)', hidden: true });
    const r = await buildIndex(db);
    expect(r.bodies).toBe(3);    // BAZG, without abbreviation, Steueramt (withdrawn-only body is gone; hidden is not indexed)
    expect(r.auto_merges).toBe(1);
    expect(r.auto_unchecked).toBe(1);
    expect(r.proposals).toBe(1);
    const bazg = (await db.query<any>(`SELECT * FROM ofl_bodies WHERE name LIKE '%(BAZG)'`)).rows[0];
    expect(bazg.systems).toBe(2);
    expect(bazg.abbreviations).toEqual(['BAZG']);
    expect((await db.query(`SELECT 1 FROM ofl_bodies WHERE name LIKE 'Hidden%'`)).rows).toHaveLength(0);
    expect((await db.query<any>(`SELECT gone_at FROM ofl_bodies WHERE name LIKE 'Sample office that withdrew%'`)).rows[0].gone_at).not.toBeNull();
    await expect(db.query(`DELETE FROM ofl_bodies`)).rejects.toThrow(/never deleted/);
    expect(gone).toMatch(/^AR-/);
    // a merge the checker marks "different" splits the forms on the next build (never guessed together)
    await db.query(`UPDATE ofl_merges SET status = 'checked_different', checked_by = 'checker (test)', checked_at = now() WHERE kind = 'auto_same_norm'`);
    const r2 = await buildIndex(db);
    expect(r2.bodies).toBe(4);
    expect(abbreviationsOf('Office fédéral de la douane (OFDF)')).toEqual(['OFDF']);
    expect(abbreviationsOf('HMRC')).toEqual(['HMRC']);
  });

  it('writes the coverage note and monthly points', async () => {
    const { db } = await setup();
    await register(db);
    await sys(db, { j: 'CH', body: 'Office A (test)' });
    await buildIndex(db);
    const cov = (await db.query<any>(`SELECT levels FROM ofl_coverage WHERE jurisdiction = 'CH'`)).rows[0];
    expect(cov.levels).toEqual(['national']);
    const n = await writeSeries(db, { now: new Date('2026-12-07T00:00:00Z') });
    expect(n).toBe(4);
    expect((await db.query<any>(`SELECT value::int AS v FROM ts_points WHERE dataset = 'office-lookup' AND measure = 'offices' AND breakdown = 'total'`)).rows[0].v).toBe(1);
  });
});

// ------------------------------------------------------------------ office page, rights, live threshold
describe('office pages and the go-live threshold', () => {
  it('shows visible systems with public coding only, federal and cantonal rights apart, never a held route', async () => {
    const ctx = await setup();
    const { db } = ctx;
    const sid = await staffId(db);
    await register(db);
    await sys(db, { j: 'CH', body: 'Federal Office (test)', policy: ['tax_and_revenue', 'rule'] });          // keyword-rule code: withheld
    await sys(db, { j: 'CH', body: 'Federal Office (test)', policy: ['tax_and_revenue', 'source_field'] });  // the register's own: shown
    await sys(db, { j: 'CH', body: 'Federal Office (test)', hidden: true });
    await sys(db, { j: 'CH', level: 'regional', unit: 'ZH', body: 'Cantonal Office (test)' });
    await route(db, sid, 'CH', { name: 'Federal data protection authority (test)' });
    await route(db, sid, 'CH', { name: 'Held route (test)', published: false });
    await buildIndex(db);
    const fed = (await db.query<{ id: string }>(`SELECT id FROM ofl_bodies WHERE name = 'Federal Office (test)'`)).rows[0]!.id;
    const can = (await db.query<{ id: string }>(`SELECT id FROM ofl_bodies WHERE name = 'Cantonal Office (test)'`)).rows[0]!.id;
    const d = (await officeDetail(db, fed))!;
    expect(d.systems).toHaveLength(2);
    expect(d.systems.filter((s) => s.policy_area).map((s) => s.policy_area!.code)).toEqual(['tax_and_revenue']);
    expect(d.rights.routes.map((r) => r.authority)).toEqual(['Federal data protection authority (test)']);
    expect(JSON.stringify(d)).not.toMatch(/Held route/);
    expect(d.coverage!.not_covered.map((x) => [x.level, x.text])).toEqual([['local', 'no_list_found_in_sources']]);   // national and regional lists are in our sources
    // a cantonal office of a federal country: the federal route does not apply; the plain answer with the national DPA
    const c = (await officeDetail(db, can))!;
    expect(c.rights.routes).toEqual([]);
    expect(c.rights.dpa?.authority).toBe('Federal data protection authority (test)');
    expect(c.rights.rule).toBe('regional');
    expect(c.templates).toEqual([]);
  });

  it('stays off below 10 countries and until every automatic merge is checked (under 2% wrong)', async () => {
    const ctx = await setup();
    const { db, app } = ctx;
    const sid = await staffId(db);
    await register(db);
    const countries = ['AT', 'BE', 'CH', 'DE', 'DK', 'ES', 'FI', 'FR', 'IE'];
    for (const j of countries) { await sys(db, { j, body: `Office of ${j} (test)` }); await route(db, sid, j); }
    await sys(db, { j: 'NL', body: 'Gemeente Test' }); await sys(db, { j: 'NL', body: 'gemeente test' });   // one automatic merge
    await buildIndex(db);
    const file = tmpFile();
    let s = await applyLive(db, { file });
    expect(s.met).toBe(false);
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).countries).toEqual([]);
    expect((await app.request('/v1/office-lookup/countries')).status).toBe(404);
    expect((await app.request('/v1/office-lookup/search?q=tax')).status).toBe(404);   // there is no search endpoint at all
    await route(db, sid, 'NL');
    s = await applyLive(db, { file });
    expect(s.countries).toHaveLength(10);
    expect(s.merges.unchecked).toBe(1);
    expect(s.met).toBe(false);
    await db.query(`UPDATE ofl_merges SET status = 'checked_different' WHERE kind = 'auto_same_norm'`);   // 1 of 1 wrong: 100% > 2%
    expect((await liveStatus(db)).met).toBe(false);
    await db.query(`UPDATE ofl_merges SET status = 'checked_same' WHERE kind = 'auto_same_norm'`);
    s = await applyLive(db, { file });
    expect(s.met).toBe(true);
    const site = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(site.countries).toHaveLength(10);
    expect(site.offices.length).toBeGreaterThanOrEqual(10);
    const res = await app.request('/v1/office-lookup/countries');
    expect(res.status).toBe(200);
    const id = site.offices[0].id;
    const page = await (await app.request(`/v1/office-lookup/offices/${id}`)).json() as any;
    expect(page.how_we_know.systems.from).toBe('Global Algorithm Register');
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('admin: fix a name (logged), check a merge, record a dated coverage check; the monthly step reports its counts', async () => {
    const ctx = await setup();
    const { db } = ctx;
    await register(db);
    await sys(db, { j: 'CH', body: 'Office A (test)' }); await sys(db, { j: 'CH', body: 'office a (test)' });
    await buildIndex(db);
    const call = await staffCaller(ctx, 'admin');
    const list = await (await call('GET', '/office-lookup/bodies?country=CH')).json() as any;
    expect(list.total).toBe(1);
    const id = list.items[0].id;
    expect((await call('PATCH', `/office-lookup/bodies/${id}`, { website: 'mailto:someone@example.org' })).status).toBe(400);
    expect((await call('PATCH', `/office-lookup/bodies/${id}`, { abbreviations: ['OA'], website: 'https://office-a.example.org', note: 'test' })).status).toBe(200);
    await buildIndex(db);
    const one = await (await call('GET', `/office-lookup/bodies/${id}`)).json() as any;
    expect(one.body.abbreviations).toEqual(['OA']);
    expect(one.changes.map((x: any) => x.field).sort()).toEqual(['abbreviations', 'website']);
    const m = one.merges[0];
    expect((await call('POST', `/office-lookup/merges/${m.id}`, { status: 'unclear' })).status).toBe(200);
    expect((await call('PUT', '/office-lookup/coverage/CH', { checks: [{ claim: 'no_list:regional', url: 'https://canton.example.org/', checked_on: '2026-12-07' }] })).status).toBe(200);
    const cov = (await db.query<any>(`SELECT checks FROM ofl_coverage WHERE jurisdiction = 'CH'`)).rows[0];
    expect(cov.checks[0].checked_on).toBe('2026-12-07');
    const r = await monthlyOfficeLookup(db, { runId: null, fetcher: async () => ({ ok: false, status: 404, text: async () => '' }) });
    expect(r.counts.broken_links).toBe(1);
    expect(r.counts.offices).toBe(2);   // the unclear merge keeps the two forms apart
    expect(r.summary).toMatch(/Office lookup/);
  });
});

// ------------------------------------------------------------------ letter templates
describe('letter templates', () => {
  it('load offline; the database refuses live without both checks; a changed law takes a template offline', async () => {
    const { db } = await setup();
    const r = await loadTemplates(db);
    expect(r.added).toBeGreaterThanOrEqual(5);
    expect((await db.query(`SELECT 1 FROM ofl_letter_templates WHERE status <> 'offline'`)).rows).toHaveLength(0);
    await expect(db.query(`UPDATE ofl_letter_templates SET status = 'live' WHERE id = 'eu-gdpr'`)).rejects.toThrow(/both checks/);
    expect((await recordCheck(db, 'eu-gdpr', 'law', { status: 'passed', by: 'checker (test)', date: '2026-12-07' }, { lawHash: 'h0' }))!.status).toBe('offline');
    expect((await recordCheck(db, 'eu-gdpr', 'translation', { status: 'doubt', by: 'checker 2 (test)', date: '2026-12-07' }))!.status).toBe('offline');
    expect((await recordCheck(db, 'eu-gdpr', 'translation', { status: 'passed', by: 'checker 2 (test)', date: '2026-12-07' }))!.status).toBe('live');
    const f = await monthlyRecheck(db, async () => ({ ok: true, status: 200, text: async () => '<p>an amended text</p>' }));
    expect(f.flagged.map((x) => x.id)).toEqual(['eu-gdpr']);
    expect((await db.query<any>(`SELECT status FROM ofl_letter_templates WHERE id = 'eu-gdpr'`)).rows[0].status).toBe('rechecking');
    await expect(db.query(`DELETE FROM ofl_letter_templates`)).rejects.toThrow(/never deleted/);
  });

  it('uses no ratings or judging words (templates and the tool wording) and never claims a system was used', () => {
    const data = JSON.parse(fs.readFileSync(TEMPLATES_FILE, 'utf8'));
    for (const t of data.templates) for (const l of t.languages) for (const s of l.sentences) {
      expect(judgingWords(s.text), `${t.id}/${s.id}`).toEqual([]);
      expect(s.text).not.toMatch(/\b(you used|was used on me|you have used)\b/i);
    }
    const wording = fs.readFileSync(new URL('../../site/src/content/office-lookup.json', import.meta.url), 'utf8');
    const words = judgingWords(Object.values(flat(JSON.parse(wording))).join(' '));
    expect(words).toEqual([]);
    expect(judgingWords('This office is risky')).toEqual(['risky']);
  });

  it('assembles the letter in the browser only: nothing is sent or stored', () => {
    const data = JSON.parse(fs.readFileSync(TEMPLATES_FILE, 'utf8'));
    const t = data.templates.find((x: any) => x.id === 'eu-gdpr');
    const letter = assembleLetter(t, 'en', { office: 'Sample office', name: 'A. Reader', date: '7 December 2026' })!;
    expect(letter.text).toMatch(/^To: Sample office/);
    expect(letter.text).toMatch(/________/);   // the address left empty becomes a blank to fill by hand
    expect(fillSentence('{office} {unknown}', { office: 'X' })).toBe('X ');
    for (const f of ['../../site/src/lib/office-letter.js', '../../site/src/components/office-lookup/LetterBuilder.jsx']) {
      const src = fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
      expect(src, f).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie|<form[^>]*action|navigator\.share|apiUrl|API_BASE/);
    }
  });
});
function flat(o: any, out: Record<string, string> = {}, p = ''): Record<string, string> {
  if (typeof o === 'string') out[p] = o;
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!k.startsWith('_')) flat(v, out, `${p}.${k}`);
  return out;
}

// ------------------------------------------------------------------ embeds
describe('chart embeds', () => {
  async function series(db: Db, kind: 'a' | 'b', months: string[]) {
    for (const [i, m] of months.entries()) await db.query(`INSERT INTO ts_points (dataset, measure, breakdown, breakdown_value, period, value, unit, kind, snapshot_id) VALUES ('enforcement', $1, 'total', '', $2::date, $3, 'records', $4, $5)`,
      [kind === 'b' ? 'records' : 'decisions', `${m}-01`, 10 + i, kind, kind === 'b' ? 'enforcement@1' : null]);
  }
  it('serves live series, fixed editions only for frozen series, and "no longer published" otherwise', async () => {
    const ctx = await setup();
    const { db, app } = ctx;
    expect(parseChartId('ot.enforcement.records.b')).toEqual({ key: 'enforcement', measure: 'records', kind: 'b', currency: null });
    expect(parseChartId('../etc')).toBeNull();
    await series(db, 'b', ['2026-09', '2026-10', '2026-11', '2026-12']);
    await series(db, 'a', ['2026-01', '2026-02']);   // only 2 months: not shown
    const latest = await embedChart(db, 'ot.enforcement.records.b', null) as any;
    expect(latest.published).toBe(true);
    expect(latest.points).toHaveLength(4);
    const fixed = await embedChart(db, 'ot.enforcement.records.b', '2026-10') as any;
    expect(fixed.points.map((p: any) => p.period)).toEqual(['2026-09', '2026-10']);
    expect(fixed.mode).toBe('fixed');
    expect((await embedChart(db, 'ot.enforcement.decisions.a', null) as any).published).toBe(false);
    expect((await embedChart(db, 'ot.enforcement.nothing.b', null) as any).published).toBe(false);
    const res = await app.request('/v1/embeds/ot.enforcement.records.b?edition=2026-11');
    const body = await res.json() as any;
    expect(body.credit).toBe(creditLine('AI Enforcement & Litigation Tracker', 'November 2026').replace('AI Enforcement & Litigation Tracker', body.dataset));
    // CC BY 4.0 and the credit line "Source: AIPolicy (aipolicy.ai)" (owner decision 2 of 8 Dec 2026)
    expect(EMBED_LICENCE).toBe('CC BY 4.0');
    expect(body.credit).toBe(`Source: AIPolicy (aipolicy.ai), ${body.dataset}, data as of November 2026, CC BY 4.0`);
    expect(res.headers.get('set-cookie')).toBeNull();
    const svg = await app.request('/v1/embeds/ot.enforcement.records.b.svg');
    expect(svg.headers.get('content-type')).toMatch(/image\/svg\+xml/);
    expect(await svg.text()).toMatch(/^<svg[^>]+role="img"/);
    expect(embedSvg(latest, 'credit')).toMatch(/credit<\/text><\/svg>$/);
  });
  it('the embed page is the only framable answer, sets no cookie, counts loads per chart, domain and month only', async () => {
    const ctx = await setup();
    const { db, app } = ctx;
    await series(db, 'b', ['2026-09', '2026-10', '2026-11']);
    expect(hostOf('https://news.example.com/2026/12/article?id=1')).toBe('news.example.com');
    expect(hostOf('javascript:alert(1)')).toBe('');
    const r = await app.request('/v1/embeds/page/ot.enforcement.records.b/?edition=2026-10&back=/enforcement/', { headers: { referer: 'https://news.example.com/a/b?c=d' } });
    expect(r.status).toBe(200);
    expect(r.headers.get('x-frame-options')).toBeNull();
    expect(r.headers.get('content-security-policy')).toMatch(/frame-ancestors \*/);
    expect(r.headers.get('content-security-policy')).not.toMatch(/script-src/);
    expect(r.headers.get('set-cookie')).toBeNull();
    const html = await r.text();
    expect(html).not.toMatch(/<script/i);
    expect(html).toMatch(/<svg[^>]+role="img"/);
    expect(html).toMatch(/<table>/);
    expect(html).toMatch(/data as of October 2026/);
    expect(html).toContain('Source: AIPolicy (aipolicy.ai)');
    expect(html).toContain('CC BY 4.0');
    expect(html).toMatch(/href="https:\/\/aipolicy\.ai\/enforcement\/"/);
    // an unpublished chart: the message and a link, no numbers
    const gone = await (await app.request('/v1/embeds/page/ot.enforcement.nothing.b/')).text();
    expect(gone).toMatch(/This chart is no longer published/);
    expect(gone).not.toMatch(/<svg|<table/);
    // every other answer keeps its frame protection
    for (const path of ['/v1/embeds/ot.enforcement.records.b', '/v1/embeds/ot.enforcement.records.b.svg', '/v1/series/enforcement', '/v1/health', '/v1/intel/export.csv', '/v1/account/me', '/v1/embeds/page-not/ot.enforcement.records.b/']) {
      const x = await app.request(path);
      expect(x.headers.get('content-security-policy') ?? '', path).toMatch(/frame-ancestors 'none'/);
      expect(x.headers.get('x-frame-options'), path).not.toBeNull();
    }
    await countLoad(db, 'ot.enforcement.records.b', 'news.example.com');
    const rows = await loadsReport(db);
    expect(rows).toEqual([{ chart_id: 'ot.enforcement.records.b', host: 'news.example.com', month: new Date().toISOString().slice(0, 7), n: 2 }]);
    const cols = (await db.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_name = 'emb_loads' ORDER BY ordinal_position`)).rows.map((x) => x.column_name);
    expect(cols).toEqual(['chart_id', 'host', 'month', 'n']);
  });
});
