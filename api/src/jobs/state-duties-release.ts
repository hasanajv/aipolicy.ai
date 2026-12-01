// Duties on the state (S3): the DATA-RELEASE steps of a coded release (api/data/state-duties/release-<n>/), called by
// jobs/data-release.ts. Package P7.
//
//   state-duties-import         duties (as candidates; lead decision 9 fills the text version, the anchor's ledger row and
//                               the addressee's entity), then their units, then the declared search places (the places
//                               of 62 rows are scoped by duty_ids, so they follow the duties; the searches name places,
//                               so the places precede the delivery rows), then the delivery rows and their searches.
//                               Rows the release file marks rejected are stored as rejected (never published).
//   state-duties-first-release  the independent check's verdicts (independent-check/verdicts.json) become two
//                               verification campaigns (duties; delivery) of the target state-duties; the rows the check
//                               CONFIRMED are approved on the basis first_release_ai_checked under the AI-check account
//                               (owner's delegation of 1 Dec 2026), each naming its verdicts; every other row stays a
//                               candidate for a person. Then the public switch (sd_settings.public_api) goes on, and the
//                               site's switch file (site/src/content/state-duties-live.json) is written. Without
//                               --confirm-approvals: a dry run that lists what would be approved and why the rest waits.
// Nothing is deleted; every step is idempotent.
import fs from 'node:fs';
import path from 'node:path';
import type { Db } from '../db.js';
import { importDuties, decideDuties, type ImportReport, type StateDutiesRelease } from '../modules/datasets/state-duties/store.js';
import { decideDelivery, importDelivery, type DeliveryFileRow } from '../modules/datasets/state-duties/delivery.js';
import type { DutyInput } from '../modules/datasets/state-duties/codebook.js';
import { seedSearchPlaces } from './state-duties-seed.js';
import { aiCheckAccount } from '../modules/verification/ai-check-account.js';
import { addVerdicts, createCampaign, type Verdict } from '../modules/verification/store.js';

const read = (f: string) => JSON.parse(fs.readFileSync(f, 'utf8'));
const BASIS: Record<string, string> = { stated_in_text: 'stated_in_document', computed_by_aipolicy: 'stated_in_document' };

/** The jurisdiction of each unit as its search places name it (sd_units.jurisdiction; the absence rule matches on it). */
export function unitJurisdictions(places: any[], lawJurisdiction: Record<string, string>) {
  const member = new Map<string, string>();
  for (const p of places) if (p.unit_code !== 'self' && !String(p.unit_code).startsWith('each')) member.set(p.unit_code, p.jurisdiction);
  const selfJ = (lawId: string) => {
    const lj = lawJurisdiction[lawId] ?? '';
    const own = places.filter((p) => p.unit_code === 'self' && Array.isArray(p.duty_ids) && p.duty_ids.some((x: string) => x.startsWith(`SD-${lawId}-`))).map((p) => p.jurisdiction);
    if (new Set(own).size === 1) return own[0];
    const named = [...new Set(places.filter((p) => p.unit_code === 'self' && (p.jurisdiction === lj || lj.includes(p.jurisdiction))).map((p) => p.jurisdiction))];
    return named.length === 1 ? named[0] : lj;
  };
  return { member, selfJ };
}

/** Reads the release's duties file into the store's shape (units attached, file vocabularies mapped). */
export function readDutiesRelease(file: any, places: any[], lawJurisdiction: Record<string, string>, countryName: Record<string, string>): StateDutiesRelease {
  const { member, selfJ } = unitJurisdictions(places, lawJurisdiction);
  const units = new Map<string, any[]>();
  for (const u of file.units) units.set(u.duty_id, [...(units.get(u.duty_id) ?? []), u]);
  const duties: DutyInput[] = file.duties.map((d: any) => ({
    id: d.id, law_id: d.law_id, text_version_id: d.text_version_id ?? null, duty_type: d.duty_type, addressee_as_written: d.addressee_as_written, addressee_kind: d.addressee_kind, addressee_group: d.addressee_group,
    addressee_entity_id: d.addressee_entity_id ?? null, what: d.what, articles: d.articles, quote: d.quote, quote_language: d.quote_language, quote_translation: d.quote_translation, source_url: d.source_url,
    deadline_kind: d.deadline_kind, deadline_on: d.deadline_kind === 'none_stated' ? null : d.deadline_on, deadline_on_basis: d.deadline_on ? BASIS[d.deadline_on_basis] ?? d.deadline_on_basis ?? 'stated_in_document' : null,
    deadline_computed: d.deadline_kind === 'relative' && !!d.deadline_on, deadline_rule_text: d.deadline_rule_text, deadline_anchor: d.deadline_anchor, deadline_offset: d.deadline_offset,
    deadline_anchor_version_id: d.deadline_anchor_version_id ?? null, deadline_anchor_provision: d.deadline_anchor_cell?.provision ?? null,
    deadline_articles: d.deadline_articles, deadline_quote: d.deadline_quote, recurrence: d.recurrence,
    note: [d.note, d.deadline_kind === 'relative' && d.deadline_computation ? d.deadline_computation : null].filter(Boolean).join(' ') || null,
    coded_on: d.coded_on, coder: d.coder, retrieved_at: d.retrieved_at, text_file_sha256: d.text_file_sha256, quote_check: /^verbatim/.test(d.quote_check ?? '') ? 'pass' : 'not_checked',
    created_by_kind: d.created_by_kind ?? 'ai_model', recheck: d.recheck === true, recheck_reason: d.recheck_reason ?? null,
    state: d.state === 'rejected' ? 'rejected' : 'candidate', review_note: d.review_note ?? null,
    units: (units.get(d.id) ?? []).map((u) => ({ unit_code: u.unit_code, unit_name: u.unit_name, country: u.country ?? null, tracked: u.tracked !== false,
      jurisdiction: u.unit_code === 'self' ? selfJ(d.law_id) : member.get(u.unit_code) ?? countryName[u.country] ?? u.unit_name })),
  }));
  return { release: file.release, codebook_version: file.codebook_version, coded_on: file.coded_on, coder: file.coder, laws: file.laws.map((l: any) => ({ law_id: l.law_id, first_release: l.sd_law_scope?.first_release_open !== false })), duties };
}

export interface ImportStep { duties: string; delivery: string; places: string }
/** Step state-duties-import: duties → units → search places → delivery rows and searches. */
export async function stateDutiesImport(db: Db, files: ImportStep, by: string) {
  const dutiesFile = read(files.duties), placesFile = read(files.places), deliveryFile = read(files.delivery);
  const places = Array.isArray(placesFile) ? placesFile : placesFile.places;
  const lawJ = Object.fromEntries((await db.query<{ id: string; jurisdiction: string }>(`SELECT id, jurisdiction FROM lpm_laws`)).rows.map((r) => [r.id, r.jurisdiction]));
  const countryName = Object.fromEntries((await db.query<{ code: string; name: string }>(`SELECT code, name FROM countries`)).rows.map((r) => [r.code, r.name]));
  const rel = readDutiesRelease(dutiesFile, places, lawJ, countryName);
  const duties: ImportReport = await importDuties(db, rel, { kind: 'system', name: by });
  if (duties.problems.length) throw new Error(`The duties file has ${duties.problems.length} problem(s); nothing was written: ${duties.problems.slice(0, 10).map((p) => `${p.id}: ${p.problem}`).join('; ')}`);
  const placesReport = await seedSearchPlaces(db, { places, by });
  const delivery = await importDelivery(db, deliveryFile.rows as DeliveryFileRow[]);
  if (delivery.problems.length) throw new Error(`${delivery.problems.length} delivery row(s) could not be loaded: ${delivery.problems.slice(0, 10).map((p) => `${p.row}: ${p.problem}`).join('; ')}`);
  const { ids, ...rest } = delivery;
  return { release: rel.release, duties, places: placesReport, delivery: { ...rest, ids_loaded: Object.keys(ids).length } };
}

// ------------------------------------------------------------------ first release
const VERDICT: Record<string, Verdict> = { confirmed: 'confirmed', corrected: 'corrected', not_confirmed: 'needs_person' };
/** The fields that carry a delivery record's claim: a row is approved only when none of them was corrected or left unconfirmed. */
const CLAIM_FIELDS = ['status', 'evidence_quote', 'delivered_on'];

export interface FirstReleaseStep { verdicts: string; delivery: string; verdicts_rel: string; sha256: string; site_file?: string | null }

/** The campaigns of the independent check (one per kind), imported once (by file and target). */
async function importCampaigns(db: Db, v: any, step: FirstReleaseStep, deliveryIds: Map<string, string>) {
  const out: Record<string, { campaign: number; created: boolean; verdicts: number }> = {};
  for (const kind of ['duties', 'delivery'] as const) {
    const source = `${step.verdicts_rel}#${kind}`;
    const old = (await db.query<{ id: number }>(`SELECT id::int AS id FROM aip_verify_campaigns WHERE source_file = $1 AND target_id = 'state-duties'`, [source])).rows[0];
    if (old) { out[kind] = { campaign: old.id, created: false, verdicts: (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM aip_verdicts WHERE campaign_id = $1`, [old.id])).rows[0]!.n }; continue; }
    const id = await createCampaign(db, { targetId: 'state-duties', kind: 'first_release', checker: 'ai:claude-opus-5.5', ruleVersion: 'state-duties-codebook-1', sampler: 'all', checkedAt: `${v.checked_on}T18:00:00Z`,
      sourceFile: source, sourceSha256: step.sha256, note: `${v.checker}. ${kind === 'duties' ? 'Duties: quotation, deadline, addressee (and inclusion, type).' : 'Delivery: status, evidence words, delivery date (and the absence and no-claim rules).'}`, createdBy: 'data release (state duties, first release)' });
    const rows = (v[kind] as any[]).flatMap((e) => {
      const pid = kind === 'duties' ? `sd:${e.row}` : deliveryIds.has(e.row) ? `sd_delivery:${deliveryIds.get(e.row)}` : null;
      return Object.entries(e.fields ?? {}).map(([field, fv]) => ({ pid, subjectRef: e.row, field, verdict: VERDICT[String(fv)] ?? 'needs_person', expected: e.claimed_status ?? null, note: e.reason ?? e.note ?? null, raw: e }));
    });
    await addVerdicts(db, id, rows);
    out[kind] = { campaign: id, created: true, verdicts: rows.length };
  }
  return out;
}

/** Step state-duties-first-release (dry run unless confirm). */
export async function stateDutiesFirstRelease(db: Db, step: FirstReleaseStep, o: { confirm: boolean; by: string }) {
  const v = read(step.verdicts), rows = read(step.delivery).rows as DeliveryFileRow[];
  const fileRow = new Map(rows.map((r) => [r.id, r]));
  const deliveryIds = new Map<string, string>();
  for (const r of rows) {
    const x = (await db.query<{ id: string }>(`SELECT id::text AS id FROM sd_delivery WHERE duty_id = $1 AND unit_code = $2 AND period = $3`, [r.duty_id, r.unit_code, r.period])).rows[0];
    if (x) deliveryIds.set(r.id, x.id);
  }
  if (!deliveryIds.size) throw new Error('No delivery record of the release is loaded: run state-duties-import first.');
  const campaigns = o.confirm ? await importCampaigns(db, v, step, deliveryIds) : null;
  const verdictIds = async (pid: string) => (await db.query<{ id: string; field: string; verdict: string }>(`SELECT v.id::text AS id, v.field, v.verdict FROM aip_verdicts v JOIN aip_verify_campaigns c ON c.id = v.campaign_id
      WHERE c.target_id = 'state-duties' AND c.source_file LIKE $2 AND v.pid = $1 ORDER BY v.id`, [pid, `${step.verdicts_rel}#%`])).rows;
  const stay: { row: string; reason: string }[] = [];

  // duties: the check confirmed every field; the program check of the quotation passed; still a candidate
  const dutyRows = new Map((await db.query<any>(`SELECT id, state, quote_check FROM sd_duties`)).rows.map((r) => [r.id, r]));
  const dutyOk: string[] = [];
  for (const e of v.duties as any[]) {
    const d = dutyRows.get(e.row);
    if (!d) stay.push({ row: e.row, reason: 'not loaded' });
    else if (d.state !== 'candidate') stay.push({ row: e.row, reason: `already ${d.state}` });
    else if (e.verdict !== 'confirmed') stay.push({ row: e.row, reason: `independent check: ${e.verdict} (${Object.entries(e.fields ?? {}).filter(([, x]) => x !== 'confirmed').map(([k]) => k).join(', ')}); waits for a person` });
    else if (d.quote_check !== 'pass') stay.push({ row: e.row, reason: 'the quotation did not pass the program check' });
    else dutyOk.push(e.row);
  }
  // delivery: confirmed, or corrected only in a note (every claim field confirmed); the record says what was checked
  const delRows = new Map((await db.query<any>(`SELECT x.id::text AS id, x.state, x.status, d.id AS duty_id FROM sd_delivery x JOIN sd_duties d ON d.id = x.duty_id`)).rows.map((r) => [r.id, r]));
  const deliveryOk: { row: string; id: string; duty: string }[] = [];
  const checked = new Set<string>();
  for (const e of v.delivery as any[]) {
    checked.add(e.row);
    const id = deliveryIds.get(e.row), x = id ? delRows.get(id) : null;
    const f = e.fields ?? {};
    const claimOk = CLAIM_FIELDS.every((k) => f[k] === undefined || f[k] === 'confirmed');
    const fileStatus = fileRow.get(e.row)?.status;
    if (!x) stay.push({ row: e.row, reason: 'not loaded' });
    else if (x.state !== 'candidate') stay.push({ row: e.row, reason: `already ${x.state}` });
    else if (!(e.verdict === 'confirmed' || (e.verdict === 'corrected' && claimOk))) stay.push({ row: e.row, reason: `independent check: ${e.verdict} (${Object.entries(f).filter(([, y]) => y !== 'confirmed').map(([k]) => k).join(', ')}); waits for a person` });
    else if (!claimOk) stay.push({ row: e.row, reason: 'a claim field was not confirmed' });
    else if (x.status !== fileStatus) stay.push({ row: e.row, reason: `loaded as ${x.status}, not ${fileStatus} (the database's rule refused the file's status); waits for a person` });
    else if (!dutyOk.includes(x.duty_id) && dutyRows.get(x.duty_id)?.state !== 'published') stay.push({ row: e.row, reason: `its duty ${x.duty_id} is not approved` });
    else deliveryOk.push({ row: e.row, id: id!, duty: x.duty_id });
  }
  const unchecked = rows.filter((r) => !checked.has(r.id) && deliveryIds.has(r.id) && delRows.get(deliveryIds.get(r.id)!)?.state === 'candidate');
  const report: any = { confirm: o.confirm, campaigns, duties: { would_approve: dutyOk.length }, delivery: { would_approve: deliveryOk.length, not_in_the_check: unchecked.length },
    stay_in_review: stay, stay_in_review_by_reason: stay.reduce((a: Record<string, number>, s) => { const k = s.reason.replace(/\(.*$/, '').replace(/ SD-.*$/, '').trim(); a[k] = (a[k] ?? 0) + 1; return a; }, {}),
    not_in_the_check_note: 'Delivery rows the independent check did not list one by one (the untracked units, all "not yet checked by aipolicy") stay candidates; the public pages show such a unit as "Not yet checked by aipolicy" all the same.' };
  if (!o.confirm) return { ...report, dry_run: true };

  const ai = await aiCheckAccount(db);
  const actor = { kind: 'ai_check' as const, name: ai.name, staffId: ai.id };
  const refs: Record<string, string> = {};
  const refOf = async (pid: string) => { const vs = (await verdictIds(pid)).filter((x) => x.verdict === 'confirmed'); return vs.length ? `aip_verdicts:${vs.map((x) => x.id).join(',')}` : null; };
  for (const id of dutyOk) { const r = await refOf(`sd:${id}`); if (r) refs[id] = r; }
  const dd = await decideDuties(db, dutyOk.filter((id) => refs[id]), 'approve', actor, undefined, { approvalRefs: refs });
  const drefs: Record<string, string> = {};
  const published = new Set((await db.query<{ id: string }>(`SELECT id FROM sd_duties WHERE state = 'published'`)).rows.map((r) => r.id));
  for (const x of deliveryOk) { if (!published.has(x.duty)) continue; const r = await refOf(`sd_delivery:${x.id}`); if (r) drefs[x.id] = r; }
  const dl = await decideDelivery(db, Object.keys(drefs), 'approve', actor, undefined, { approvalRefs: drefs });
  report.duties.approved = dd.done.length; report.duties.refused = dd.refused;
  report.delivery.approved = dl.done.length; report.delivery.refused = dl.refused;
  // the public switch: on once the first release is approved (content rule 1: shown only when it operates)
  if (dd.done.length || (await db.query(`SELECT 1 FROM sd_duties WHERE state = 'published' LIMIT 1`)).rows.length) {
    await db.query(`UPDATE sd_settings SET public_api = true, updated_by = $1, updated_at = now() WHERE id AND NOT public_api`, [o.by]);
  }
  report.public_api = (await db.query<{ on: boolean }>(`SELECT public_api AS on FROM sd_settings WHERE id`)).rows[0]?.on === true;
  if (step.site_file) report.site_file = await writeSiteSwitch(db, step.site_file);
  report.published = (await db.query(`SELECT (SELECT count(*)::int FROM sd_duties WHERE state = 'published') AS duties, (SELECT count(*)::int FROM sd_delivery WHERE state = 'published') AS delivery_records,
      (SELECT count(*)::int FROM sd_units u JOIN sd_duties d ON d.id = u.duty_id WHERE d.state = 'published') AS units_of_published_duties`)).rows[0];
  report.published_by_status = (await db.query(`SELECT status, count(*)::int AS n FROM sd_delivery WHERE state = 'published' GROUP BY 1 ORDER BY 1`)).rows;
  return report;
}

/**
 * The site's switch file (site/src/content/state-duties-live.json, read by features.json `onWhenData`): the laws whose
 * duties are public while the public API is on, an empty list while it is off. The site shows the pages exactly then.
 */
export async function writeSiteSwitch(db: Db, file: string) {
  const on = (await db.query<{ on: boolean }>(`SELECT public_api AS on FROM sd_settings WHERE id`)).rows[0]?.on === true;
  const laws = on ? (await db.query<{ law_id: string; short_name: string; jurisdiction: string; duties: number }>(`SELECT d.law_id, l.short_name, l.jurisdiction, count(*)::int AS duties
      FROM sd_duties d JOIN lpm_laws l ON l.id = d.law_id WHERE d.state = 'published' GROUP BY 1, 2, 3, l.position ORDER BY l.position NULLS LAST, 1`)).rows : [];
  const body = { _note: 'Written by the data-release step state-duties-first-release (api/src/jobs/state-duties-release.ts) from the database: the laws whose duties on the state are public while the public API is switched on (sd_settings.public_api); empty while it is off. features.json "stateDuties" is on exactly while this list has an entry (onWhenData). Do not edit by hand.', laws };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(body, null, 1) + '\n');
  return { file, public_api: on, laws: laws.length };
}

// npm run state-duties:site-switch [-- <file>]: rewrites the site's switch file from the database (after the owner turns
// the public API on or off in the admin).
if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const file = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? new URL('../../../site/src/content/state-duties-live.json', import.meta.url).pathname;
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const db = await openDb(loadConfig().databaseUrl);
  try { console.log(JSON.stringify(await writeSiteSwitch(db, path.resolve(file)))); } finally { await db.close(); }
}
