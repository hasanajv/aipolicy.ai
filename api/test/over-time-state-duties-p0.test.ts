// Changes over time (S2) and duties on the state (S3), package P0, second pass (migration 372;
// docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md; api/data/state-duties/release-1/LEAD-DECISIONS.md). Both engines.
//   * the date basis 'not_established' (lead decisions 1–2) and the flag of migration 369 are one fact; a stated date is
//     never "not established";
//   * search places name existing duties; superseded_by names a version of the same thing; a saved text never changes;
//   * law links have their own item ids under the gate ('link:<id>'), duties theirs ('SD-…'): listed for the owner and
//     released by their own approval only;
//   * the view aip_public_deadlines (Deadlines Calendar): published duties × units, "not assessed" shown, never hidden;
//   * the closed lists of the codebooks in TypeScript are the CHECK lists of the schema;
//   * every stub of the later packages throws NotBuiltError, and every publish path names a file and function that exist.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { CURRENT_CODEBOOK } from '../src/modules/datasets/law-provisions/codebook.js';
import { importRelease, type Release } from '../src/modules/datasets/law-provisions/store.js';
import { seedSearchPlaces } from '../src/jobs/state-duties-seed.js';
import { PUBLISH_PATHS, adoptIntoRun, gateVerdict } from '../src/modules/publishing/monthly-gate.js';
import { runItems } from '../src/jobs/monthly-update-approve.js';
import { NotBuiltError } from '../src/core/not-built.js';
import * as SD from '../src/modules/datasets/state-duties/index.js';
import * as TV from '../src/modules/datasets/law-provisions/text-versions.js';
import * as VER from '../src/modules/datasets/law-provisions/versions.js';
import * as SIG from '../src/modules/datasets/law-provisions/signals.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const q = (ctx: Ctx, sql: string, p: unknown[] = []) => ctx.db.query<any>(sql, p);
const hex = () => crypto.randomBytes(4).toString('hex');
const KEYS = CURRENT_CODEBOOK.provisions.map((p) => p.key);
const srcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');

async function person(ctx: Ctx) {
  return (await q(ctx, `INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Test Reviewer','super_admin','x',false) RETURNING id`, [`r-${hex()}@staff.test`])).rows[0].id as string;
}
async function run(ctx: Ctx) {
  return (await q(ctx, `INSERT INTO mu_runs (status, requested_by, requested_at, started_at, finished_at, ai_paused) VALUES ('completed','Test', now(), now(), now(), true) RETURNING id::int AS id`)).rows[0].id as number;
}
/** A coded law (answers "absent", candidates), its current text version, and its state-duties scope. */
async function scope(ctx: Ctx) {
  const key = `test-act-${hex()}`;
  const rec = (await q(ctx, `INSERT INTO intel_records (kind, subtype, country, title, status, binding, state, published_at, official_url) VALUES ('legal','law','NL',$1,'in_force',true,'published', now(), 'https://law.example.org/act') RETURNING id`, [`Act ${key}`])).rows[0].id;
  const rel: Release = { release: 'test', codebook_version: CURRENT_CODEBOOK.version, coded_on: '2026-12-01', coder: 'Test coder',
    laws: [{ law: { key, record_id: rec, short: 'Test Act', jurisdiction: 'Testland', text_version: 'As enacted', language: 'en', source_url: 'https://law.example.org/act' },
      cells: KEYS.map((k) => ({ provision: k, value: 'absent' as const, note: 'Not found in the text.' })) }] };
  await importRelease(ctx.db, rel);
  const tv = `${key}@as-enacted`;
  await q(ctx, `INSERT INTO lpm_text_versions (id, law_id, seq, stage, text_form, standing, language, source_url, retrieved_at, is_current) VALUES ($1,$2,10,'adopted','official_journal','law','en','https://law.example.org/act', now(), true)`, [tv, key]);
  await q(ctx, `INSERT INTO sd_law_scope (law_id) VALUES ($1)`, [key]);
  return { law: key, tv, rec: rec as string };
}
async function duty(ctx: Ctx, s: { law: string; tv: string }, n: number, o: Record<string, any> = {}) {
  const id = `SD-${s.law}-${String(n).padStart(3, '0')}`;
  const none = o.deadline_kind === 'none_stated';
  await q(ctx, `INSERT INTO sd_duties (id, law_id, text_version_id, codebook_version, duty_type, addressee_as_written, addressee_kind, what, articles, quote, source_url, deadline_kind, deadline_on, deadline_on_basis, deadline_quote, recurrence,
      coded_on, coder, retrieved_at, state, approved_by_staff, approved_at, run_id)
    VALUES ($1,$2,$3,1,'guidance','The Authority','single_body','Issue guidelines.','Article 6(5)','The Authority shall, no later than 2 February 2026, provide guidelines.','https://law.example.org/act',$4,$5,$6,$7,$8,
      '2026-12-01','Test coder', now(), $9, $10, $11, $12)`,
    [id, s.law, s.tv, o.deadline_kind ?? 'absolute', none ? null : (o.deadline_on ?? '2026-02-02'), none ? null : (o.deadline_on_basis ?? 'stated_in_document'), none ? null : 'no later than 2 February 2026', o.recurrence ?? null,
      o.state ?? 'candidate', o.staff ?? null, o.staff ? new Date().toISOString() : null, o.run_id ?? null]);
  return id;
}
async function unit(ctx: Ctx, dutyId: string, code = 'self', jurisdiction = 'Testland') {
  await q(ctx, `INSERT INTO sd_units (duty_id, unit_code, unit_name, jurisdiction) VALUES ($1,$2,$3,$4)`, [dutyId, code, code === 'self' ? 'The Authority' : `Member ${code}`, jurisdiction]);
}
const EVIDENCE = ['https://authority.example.org/guidelines', 'The Authority today published its guidelines.', 'regulator_site', '2026-12-01T10:00:00Z'];
/** A delivery record with an official source; `basis` / `flag` / `delivered_on` as given. */
async function delivery(ctx: Ctx, dutyId: string, o: Record<string, any> = {}) {
  return (await q(ctx, `INSERT INTO sd_delivery (duty_id, unit_code, period, due_on, due_on_basis, status, delivered_on, delivered_on_basis, delivered_on_not_established, evidence_url, evidence_quote, evidence_kind, evidence_retrieved_at,
      evidence_date, evidence_date_basis, as_of, state, approved_by_staff, approved_at)
    VALUES ($1,$2,'once','2026-02-02',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'2026-12-01',$14,$15,$16) RETURNING id::int AS id`,
    [dutyId, o.unit_code ?? 'self', o.due_on_basis ?? 'stated_in_document', o.status ?? 'done', o.delivered_on ?? null, o.basis ?? null, o.flag ?? false, ...EVIDENCE,
      o.evidence_date ?? null, o.evidence_date ? (o.evidence_date_basis ?? 'publication_metadata') : null, o.state ?? 'candidate', o.staff ?? null, o.staff ? new Date().toISOString() : null])).rows[0].id as number;
}

describe('lead decisions of the state-duties release-1 run (migration 372)', () => {
  it('"done (date not established)": the basis not_established and the flag are one fact; a stated date is never "not established"', async () => {
    const ctx = await setup();
    const s = await scope(ctx);
    const id = await duty(ctx, s, 1);
    await unit(ctx, id); await unit(ctx, id, 'DE', 'Germany'); await unit(ctx, id, 'FR', 'France'); await unit(ctx, id, 'IT', 'Italy');
    // the basis alone: the flag follows; the page's own date is kept apart (evidence_date)
    const a = await delivery(ctx, id, { basis: 'not_established', evidence_date: '2026-03' });
    expect((await q(ctx, `SELECT delivered_on, delivered_on_basis::text AS basis, delivered_on_not_established AS flag, evidence_date, evidence_date_precision FROM sd_delivery WHERE id = $1`, [a])).rows[0])
      .toEqual({ delivered_on: null, basis: 'not_established', flag: true, evidence_date: '2026-03', evidence_date_precision: 'month' });
    // the flag alone (the form of migration 369): the basis follows
    const b = await delivery(ctx, id, { unit_code: 'DE', flag: true });
    expect((await q(ctx, `SELECT delivered_on_basis::text AS basis, delivered_on_not_established AS flag FROM sd_delivery WHERE id = $1`, [b])).rows[0]).toEqual({ basis: 'not_established', flag: true });
    // never with a date; never on the due date or the page date; never on a duty's deadline
    await expect(delivery(ctx, id, { unit_code: 'FR', basis: 'not_established', delivered_on: '2026-01-20' })).rejects.toThrow(/not_established_basis_fits|date_or_not_established/);
    await expect(delivery(ctx, id, { unit_code: 'FR', delivered_on: '2026-01-20', basis: 'official_announcement', due_on_basis: 'not_established' })).rejects.toThrow(/stated_dates_are_established/);
    await expect(delivery(ctx, id, { unit_code: 'FR', delivered_on: '2026-01-20', basis: 'official_announcement', evidence_date: '2026-01', evidence_date_basis: 'not_established' })).rejects.toThrow(/stated_dates_are_established/);
    await expect(duty(ctx, s, 2, { deadline_on_basis: 'not_established' })).rejects.toThrow(/stated_dates_are_established/);
    // a date found later: a stated basis with the flag still set is a contradiction and refused; the writer clears the flag
    await expect(q(ctx, `UPDATE sd_delivery SET delivered_on = '2026-01-20', delivered_on_basis = 'official_announcement' WHERE id = $1`, [a])).rejects.toThrow(/date_or_not_established|not_established_basis_fits/);
    await expect(q(ctx, `UPDATE sd_delivery SET delivered_on_basis = 'official_announcement' WHERE id = $1`, [a])).rejects.toThrow(/not_established_basis_fits|date_bases/);
    await q(ctx, `UPDATE sd_delivery SET delivered_on = '2026-01-20', delivered_on_basis = 'official_announcement', delivered_on_not_established = false WHERE id = $1`, [a]);
    expect((await q(ctx, `SELECT delivered_on, delivered_on_basis::text AS basis, delivered_on_not_established AS flag FROM sd_delivery WHERE id = $1`, [a])).rows[0]).toEqual({ delivered_on: '2026-01-20', basis: 'official_announcement', flag: false });
    // done_after_deadline is never said without an established date
    await expect(q(ctx, `UPDATE sd_delivery SET status = 'done_after_deadline' WHERE id = $1`, [b])).rejects.toThrow(/sd_after_deadline_fits/);
    // the ledger keeps the same rule
    const v = (await q(ctx, `INSERT INTO sd_delivery_versions (delivery_id, change_kind, status, due_on, due_on_basis, delivered_on_basis, evidence_url, evidence_quote, evidence_kind, evidence_retrieved_at, as_of)
      VALUES ($1,'first_record','done','2026-02-02','stated_in_document','not_established',$2,$3,$4,$5,'2026-12-01') RETURNING id::int AS id, delivered_on_not_established AS flag`, [b, ...EVIDENCE])).rows[0];
    expect(v.flag).toBe(true);
    // the origin of a researched row, and the Commission's statement as the only evidence
    await q(ctx, `UPDATE sd_delivery SET origin = 'ai_research' WHERE id = $1`, [b]);
    await expect(q(ctx, `UPDATE sd_delivery SET status = 'as_reported_by_commission' WHERE id = $1`, [b])).rejects.toThrow(/sd_commission_report_fits/);
    await q(ctx, `UPDATE sd_delivery SET status = 'as_reported_by_commission', evidence_kind = 'eu_institution', evidence_url = 'https://digital-strategy.ec.europa.eu/en/policies/ai-act-governance' WHERE id = $1`, [b]);
  });

  it('a search place names duties that exist (loaded after them); a yearly duty may state no first date', async () => {
    const ctx = await setup();
    const s = await scope(ctx);
    const place = (duty_ids: unknown) => ({ id: `P-${hex()}`, jurisdiction: 'Testland', unit_code: 'self', body: 'The Authority', name: 'Guidance page', url: 'https://authority.example.org/', kind: 'regulator_site', duty_ids });
    const d1 = `SD-${s.law}-001`;
    await expect(seedSearchPlaces(ctx.db, { places: [place([d1])], by: 'test' })).rejects.toThrow(/names duties that do not exist .*load the duties first/);
    await expect(q(ctx, `INSERT INTO sd_search_places (id, jurisdiction, unit_code, duty_ids, body, name, url, kind) VALUES ('P-EMPTY-1','Testland','self','{}','B','N','https://a.example.org/','regulator_site')`)).rejects.toThrow(/empty duty_ids/);
    await duty(ctx, s, 1);
    expect(await seedSearchPlaces(ctx.db, { places: [place([d1]), place(null)], by: 'test' })).toMatchObject({ added: 2 });
    const yearly = await duty(ctx, s, 2, { deadline_kind: 'none_stated', recurrence: 'P1Y' });
    expect((await q(ctx, `SELECT deadline_kind, deadline_on, recurrence FROM sd_duties WHERE id = $1`, [yearly])).rows[0]).toEqual({ deadline_kind: 'none_stated', deadline_on: null, recurrence: 'P1Y' });
  });
});

describe('S2/S3 integrity fixes (migration 372)', () => {
  it('superseded_by names a version of the same answer, duty or delivery record; a saved text never changes', async () => {
    const ctx = await setup();
    const s = await scope(ctx);
    const v = async (provision: string) => (await q(ctx, `INSERT INTO lpm_cell_versions (law_id, provision_key, codebook_version, text_version_id, change_kind, value, source_url, note, coded_on, coder)
      VALUES ($1,$2,$3,$4,'first_coding','absent','https://law.example.org/act','Not found.','2026-12-01','Test coder') RETURNING id::int AS id`, [s.law, provision, CURRENT_CODEBOOK.version, s.tv])).rows[0].id as number;
    const a = await v(KEYS[0]!), b = await v(KEYS[1]!), a2 = await v(KEYS[0]!);
    const sup = (t: string, id: number, by: number) => q(ctx, `UPDATE ${t} SET superseded_at = now(), superseded_by = $2 WHERE id = $1`, [id, by]);
    await expect(sup('lpm_cell_versions', a, b)).rejects.toThrow(/superseded only by a version of the same answer/);
    await expect(sup('lpm_cell_versions', a, a)).rejects.toThrow(/cannot supersede itself/);
    await sup('lpm_cell_versions', a, a2);
    // duties
    const d1 = await duty(ctx, s, 1), d2 = await duty(ctx, s, 2);
    const dv = async (d: string) => (await q(ctx, `INSERT INTO sd_duty_versions (duty_id, law_id, text_version_id, codebook_version, change_kind, content) VALUES ($1,$2,$3,1,'first_coding','{"what":"x"}') RETURNING id::int AS id`, [d, s.law, s.tv])).rows[0].id as number;
    const x1 = await dv(d1), x2 = await dv(d2), x3 = await dv(d1);
    await expect(sup('sd_duty_versions', x1, x2)).rejects.toThrow(/superseded only by a version of the same duty/);
    await sup('sd_duty_versions', x1, x3);
    // delivery records
    await unit(ctx, d1); await unit(ctx, d1, 'DE', 'Germany');
    const r1 = await delivery(ctx, d1, { status: 'not_assessed' }), r2 = await delivery(ctx, d1, { unit_code: 'DE', status: 'not_assessed' });
    const rv = async (r: number) => (await q(ctx, `INSERT INTO sd_delivery_versions (delivery_id, change_kind, status) VALUES ($1,'first_record','not_assessed') RETURNING id::int AS id`, [r])).rows[0].id as number;
    const y1 = await rv(r1), y2 = await rv(r2);
    const y3 = (await q(ctx, `INSERT INTO sd_delivery_versions (delivery_id, change_kind, prev_version_id, status) VALUES ($1,'status_change',$2,'not_yet_due') RETURNING id::int AS id`, [r1, y1])).rows[0].id as number;
    await expect(sup('sd_delivery_versions', y1, y2)).rejects.toThrow(/superseded only by a version of the same delivery/);
    await sup('sd_delivery_versions', y1, y3);
    // the saved text named by a row is evidence
    const f = (await q(ctx, `INSERT INTO lpm_text_files (text_version_id, file_name, sha256, bytes, storage, retrieved_at) VALUES ($1,'act.txt',$2,100,'repo', now()) RETURNING id::int AS id`, [s.tv, 'a'.repeat(64)])).rows[0].id;
    await expect(q(ctx, `UPDATE lpm_text_files SET sha256 = $2 WHERE id = $1`, [f, 'b'.repeat(64)])).rejects.toThrow(/text_file_frozen/);
    await q(ctx, `UPDATE lpm_text_files SET position = 1 WHERE id = $1`, [f]);
    // the reference of a rebuilt ledger row to its trail line is RESTRICT
    expect((await q(ctx, `SELECT confdeltype FROM pg_constraint WHERE conname = 'lpm_cell_versions_reconstructed_from_fk'`)).rows).toEqual([{ confdeltype: 'r' }]);
  });

  it('law links and duties have their own item ids under the gate: listed for the owner, released by their own approval only', async () => {
    const ctx = await setup();
    const a = await scope(ctx), b = await scope(ctx), who = await person(ctx), r = await run(ctx);
    // a link derived from a Law & Standards relationship names it by its (bigint) id; the old uuid column stays empty
    const rel = (await q(ctx, `INSERT INTO intel_relationships (from_id, to_id, type) VALUES ($1,$2,'replaces') RETURNING id::text AS id`, [b.rec, a.rec])).rows[0].id as string;
    await expect(q(ctx, `INSERT INTO lpm_law_links (from_law_id, to_law_id, relation, basis, relationship_id) VALUES ($1,$2,'replaced_by','aipolicy_grouping', gen_random_uuid())`, [a.law, b.law])).rejects.toThrow(/relationship_id_unused/);
    const link = (await q(ctx, `INSERT INTO lpm_law_links (from_law_id, to_law_id, relation, basis, intel_relationship_id, run_id) VALUES ($1,$2,'replaced_by','aipolicy_grouping',$3,$4) RETURNING id::int AS id`, [a.law, b.law, rel, r])).rows[0].id as number;
    // a ledger row of the same run with the SAME numeric id space
    const cv = (await q(ctx, `INSERT INTO lpm_cell_versions (id, law_id, provision_key, codebook_version, text_version_id, change_kind, value, source_url, note, coded_on, coder, run_id)
      VALUES ($1,$2,$3,$4,$5,'first_coding','absent','https://law.example.org/act','Not found.','2026-12-01','Test coder',$6) RETURNING id::int AS id`, [link, a.law, KEYS[0], CURRENT_CODEBOOK.version, a.tv, r])).rows[0].id as number;
    expect(cv).toBe(link);
    expect(await runItems(ctx.db, r, 'law-text-versions')).toEqual([String(cv), `link:${link}`]);
    expect(await gateVerdict(ctx.db, 'law-text-versions', `link:${link}`)).toEqual({ run: r });
    const publishLink = () => q(ctx, `UPDATE lpm_law_links SET state = 'published', approved_by_staff = $2, approved_at = now() WHERE id = $1`, [link, who]);
    // approving the ledger row with that number does not release the link
    await q(ctx, `INSERT INTO mu_item_approvals (run_id, dataset, item_id, decision, staff_id, staff_name, staff_role) VALUES ($1,'law-text-versions',$2,'approved',$3,'Test Owner','super_admin')`, [r, String(cv), who]);
    await expect(publishLink()).rejects.toThrow(/monthly_approval_required/);
    await q(ctx, `INSERT INTO mu_item_approvals (run_id, dataset, item_id, decision, staff_id, staff_name, staff_role) VALUES ($1,'law-text-versions',$2,'approved',$3,'Test Owner','super_admin')`, [r, `link:${link}`, who]);
    expect(await gateVerdict(ctx.db, 'law-text-versions', `link:${link}`)).toBeNull();
    await publishLink();

    // a duty a run brought in (a moved deadline) is listed under its own id and waits for the run
    const r2 = await run(ctx);
    const d = await duty(ctx, a, 1, { run_id: r2 });
    const free = await duty(ctx, a, 2);
    expect(await runItems(ctx.db, r2, 'state-duties')).toEqual([d]);
    expect(await gateVerdict(ctx.db, 'state-duties', d)).toEqual({ run: r2 });
    await expect(q(ctx, `UPDATE sd_duties SET state = 'published', approved_by_staff = $2, approved_at = now() WHERE id = $1`, [d, who])).rejects.toThrow(/monthly_approval_required/);
    // adopted into a run by a person: then it waits too
    expect(await adoptIntoRun(ctx.db, 'state-duties', [free], r2)).toBe(1);
    expect(await runItems(ctx.db, r2, 'state-duties')).toEqual([d, free].sort());
  });

  it('the Deadlines Calendar view lists published duties × units with a deadline; "not assessed" is shown, never hidden', async () => {
    const ctx = await setup();
    const s = await scope(ctx), who = await person(ctx);
    const d1 = await duty(ctx, s, 1, { state: 'published', staff: who });
    await unit(ctx, d1); await unit(ctx, d1, 'DE', 'Germany');
    await delivery(ctx, d1, { delivered_on: '2026-01-20', basis: 'official_announcement', state: 'published', staff: who });
    await delivery(ctx, d1, { unit_code: 'DE', status: 'not_assessed' });   // a candidate: not shown as such
    const cand = await duty(ctx, s, 2);                                     // a candidate duty: not in the view
    await unit(ctx, cand);
    const none = await duty(ctx, s, 3, { state: 'published', staff: who, deadline_kind: 'none_stated', recurrence: 'P1Y' });   // listed on the law's page only
    await unit(ctx, none);
    const rows = (await q(ctx, `SELECT kind, jurisdiction, duty_id, unit_code, period, due_on, due_on_precision, status, as_of::text AS as_of FROM aip_public_deadlines WHERE law_id = $1 ORDER BY duty_id, unit_code`, [s.law])).rows;
    expect(rows).toEqual([
      { kind: 'duty_on_government', jurisdiction: 'Testland', duty_id: d1, unit_code: 'DE', period: 'once', due_on: '2026-02-02', due_on_precision: 'day', status: 'not_assessed', as_of: null },
      { kind: 'duty_on_government', jurisdiction: 'Testland', duty_id: d1, unit_code: 'self', period: 'once', due_on: '2026-02-02', due_on_precision: 'day', status: 'done', as_of: '2026-12-01' }]);
  });
});

describe('the contract with packages P1–P5 and P7–P10', () => {
  it('the closed lists in TypeScript are the CHECK lists of the schema', async () => {
    const ctx = await setup();
    const listOf = async (table: string, column: string) => {
      const defs = (await q(ctx, `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'c'`, [table])).rows.map((r: any) => r.def as string);
      // the column's own list: CHECK ((col = ANY (ARRAY['a'::text, …]))) — not a rule that names some of its values
      const re = new RegExp(`^CHECK \\(\\(${column} = ANY \\(ARRAY\\[([^\\]]*)\\]\\)\\)\\)$`);
      const hit = defs.map((d) => re.exec(d)).find(Boolean);
      expect(hit, `${table}.${column}`).toBeTruthy();
      return [...hit![1]!.matchAll(/'([^']*)'/g)].map((m) => m[1]);
    };
    const keys = (xs: readonly ({ key: string } | string)[]) => xs.map((x) => (typeof x === 'string' ? x : x.key));
    expect(await listOf('sd_duties', 'duty_type')).toEqual(keys(SD.DUTY_TYPES));
    expect(await listOf('sd_duties', 'addressee_kind')).toEqual([...SD.ADDRESSEE_KINDS]);
    expect(await listOf('sd_duties', 'deadline_kind')).toEqual([...SD.DEADLINE_KINDS]);
    expect(await listOf('sd_duties', 'deadline_anchor')).toEqual([...SD.DEADLINE_ANCHORS]);
    expect(await listOf('sd_delivery', 'status')).toEqual(keys(SD.DELIVERY_STATUSES));
    expect(await listOf('sd_delivery_versions', 'status')).toEqual(keys(SD.DELIVERY_STATUSES));
    expect(await listOf('sd_delivery', 'evidence_kind')).toEqual([...SD.EVIDENCE_KINDS]);
    expect(await listOf('sd_search_places', 'kind')).toEqual([...SD.EVIDENCE_KINDS]);
    expect(await listOf('sd_delivery', 'origin')).toEqual([...SD.DELIVERY_ORIGINS]);
    expect(await listOf('sd_searches', 'result')).toEqual([...SD.SEARCH_RESULTS]);
    expect(await listOf('sd_duty_versions', 'change_kind')).toEqual([...SD.DUTY_CHANGE_KINDS]);
    expect(await listOf('sd_delivery_versions', 'change_kind')).toEqual([...SD.DELIVERY_CHANGE_KINDS]);
    expect(await listOf('lpm_text_versions', 'stage')).toEqual([...TV.STAGES]);
    expect(await listOf('lpm_text_versions', 'text_form')).toEqual([...TV.TEXT_FORMS]);
    expect(await listOf('lpm_text_versions', 'standing')).toEqual([...TV.STANDINGS]);
    expect(await listOf('lpm_text_versions', 'standing_reason')).toEqual([...TV.STANDING_REASONS]);
    expect(await listOf('lpm_cell_versions', 'change_kind')).toEqual([...VER.CHANGE_KINDS]);
    expect(await listOf('lpm_cell_versions', 'state')).toEqual([...VER.VERSION_STATES]);
    expect(await listOf('lpm_cell_versions', 'approval_basis')).toEqual([...VER.APPROVAL_BASES]);
    expect(await listOf('lpm_text_signals', 'kind')).toEqual([...SIG.SIGNAL_KINDS]);
    expect(await listOf('lpm_recode_tasks', 'status')).toEqual([...SIG.TASK_STATUSES]);
    expect(SD.EVIDENCED_STATUSES).toEqual(['done', 'done_after_deadline', 'partly', 'as_reported_by_commission']);
    expect(VER.versionPid({ law_id: 'eu-ai-act', provision_key: 'incident_reporting', text_version_id: 'eu-ai-act@2024-oj', version_no: 2 })).toBe('lpm:eu-ai-act/incident_reporting@2024-oj#2');
  });

  it('every stub throws NotBuiltError until its package lands; every publish path names a file and a function that exist', async () => {
    const stubs: [string, () => unknown][] = [
      // P1 and P2 have landed (text-versions.ts, versions.ts, signals.ts, law-text-version-import.ts): their functions are tested in law-*.test.ts
      // P7 and P8 have landed too (modules/datasets/state-duties/*): their functions are tested in state-duties*.test.ts
    ];
    for (const [name, call] of stubs) {
      const pkg = name.split(' ')[0]!;
      let err: unknown;
      try { await call(); } catch (e) { err = e; }
      expect(err, name).toBeInstanceOf(NotBuiltError);
      expect((err as NotBuiltError).pkg, name).toBe(pkg);
    }
    // the publish paths the gate names are real files exporting the named function (the stubs of P1 and P7 included)
    for (const p of PUBLISH_PATHS) {
      const [file, fn] = p.fn.split(' ');
      const f = path.join(srcDir, file!);
      expect(fs.existsSync(f), p.fn).toBe(true);
      if (fn && /^[A-Za-z]+$/.test(fn)) expect(fs.readFileSync(f, 'utf8'), p.fn).toMatch(new RegExp(`export (async )?function ${fn}\\b`));
    }
  });
});
