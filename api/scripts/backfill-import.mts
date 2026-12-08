// Backfill importer (Track B1 of docs/prompts/DATASET-EXCELLENCE-PLAN.md): fills EMPTY fields of existing records from a
// checked backfill file, one field per line, with field-level provenance (migration 388).
//
//   npx tsx scripts/backfill-import.mts --db <DATABASE_URL> --file data/research-2026-12/<dataset>/backfill-<...>.jsonl [--dry] [--report <file.json>] [--no-migrate]
//
// Before anything is written:
//   - the independent check file <file>-check.md must exist and state that the batch PASSED (a HELD batch is refused);
//   - the research lint (modules/research-data/lint.ts, backfill mode) must find no error in the file.
// Then only lines with check_result pass or verified_via_proxy are imported (pending, fail and missing-value lines are not).
// For each record, in one transaction:
//   - a value the dataset's own rules would reject (e.g. an assessment date for an assessment not stated as completed) is
//     not forced in: it is listed under "blocked" with the rule;
//   - each field is filled only when it is empty; a field that already holds a value is NEVER overwritten: the line is
//     listed under "conflicts" in the report (an editor decides);
//   - the write goes through the dataset's own path, so the record gets a new version (rec_versions) whose reason names
//     the research line, source, quotation, archived copy and check result; the trail of the dataset is kept;
//   - an archive_url that is not an address ("not saved", "not checked") is kept as the archive note, never as an address;
//   - one rec_field_provenance row per filled field carries the evidence and the version it created. Every value is
//     labelled "not yet reviewed by a person" until a person confirms it.
// Datasets: Algorithm Register entries (AR-, algo_systems), Impact Assessments (IA-, observatory records) and
// Accountability & Remedy mechanisms (AM-, observatory records; rules in modules/research-data/backfill-accountability.ts) and
// Evaluations (EV-, observatory records; rules in modules/research-data/backfill-evaluations.ts) and Enforcement &
// Litigation (EN-, observatory records; rules in modules/research-data/backfill-enforcement.ts) and AI Incident Map cases
// (IM-, im_cases; rules in modules/research-data/backfill-incidents.ts). Other record
// types are reported as "unsupported" and left alone. Rules in Practice lines name their table ("table": gov_observations,
// std_adoptions, sd_delivery; rules in modules/research-data/backfill-rules-in-practice.ts): a confirmed observation gets a
// new proposal and a published delivery record a candidate version, both waiting for a person. Idempotent: a line already imported (provenance row exists) is skipped.
// Runs the pending migrations first (388 creates the provenance table). PGlite: openDb takes the folder's lock.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../src/db.js';
import { openDb } from '../src/open-db.js';
import { migrate } from '../src/migrate.js';
import { lintBatch } from '../src/modules/research-data/lint.js';
import { recordVersion } from '../src/modules/publishing/versions.js';
import { BACKFILL_CHECK_RESULTS, NOT_REVIEWED_LABEL, backfillGate, proxyNameOf } from '../src/modules/research-data/field-provenance.js';
import '../src/modules/datasets/index.js';   // registers every observatory's version subject
import { IMPACT_ASSESSMENTS } from '../src/modules/datasets/impact-assessments/definition.js';
import { applyCheckCorrections, loadRecord } from '../src/modules/observatory/store.js';
import { ACCOUNTABILITY } from '../src/modules/datasets/accountability/definition.js';
import { ACC_FIELDS, applyAccountabilityFill, type AccLine } from '../src/modules/research-data/backfill-accountability.js';
import { EVALUATIONS } from '../src/modules/datasets/evaluations/definition.js';
import { EV_FIELDS, applyEvaluationFill, type EvLine } from '../src/modules/research-data/backfill-evaluations.js';
import { ENFORCEMENT } from '../src/modules/datasets/enforcement/definition.js';
import { EN_FIELDS, applyEnforcementFill, type EnLine } from '../src/modules/research-data/backfill-enforcement.js';
import { IM_FIELDS, applyIncidentFill, type ImLine } from '../src/modules/research-data/backfill-incidents.js';
import { RIP_APPLY, RIP_FIELDS, ripTableOf, type RipLine } from '../src/modules/research-data/backfill-rules-in-practice.js';

const API = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const DRY = process.argv.includes('--dry');
export const ACTOR = `import (backfill B1, independent check passed; ${NOT_REVIEWED_LABEL})`;

interface Line {
  id: string; record_id: string; field: string; value: unknown; quote: string; source_url: string; archive_url?: string | null; archive_note?: string | null;
  basis?: string | null; translation?: string | { text?: string } | null; check_result: string; check_note?: string | null; checked_on?: string | null; checked_by?: string | null;
  retrieved?: string | null; official_url?: string | null; proxy_name?: string | null;
  // spellings of other research files: "checked" for checked_on, "date_basis" for basis, "language" of the source
  checked?: string | null; date_basis?: string | null; language?: string | null; missing_reason?: string | null;
  check_date?: string | null; check_by?: string | null; proxy_note?: string | null; note?: string | null; table?: string | null;
}
const isEmpty = (v: unknown) => v == null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && !v.length);
const translationOf = (t: Line['translation']) => (t == null ? null : typeof t === 'string' ? t : t.text ?? null);
const short = (s: string, n = 300) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Gate: the check file must exist and say PASSED; a HELD batch is refused. */
export function gateOf(file: string) {
  const check = file.replace(/\.jsonl$/, '-check.md');
  return backfillGate(fs.existsSync(check) ? fs.readFileSync(check, 'utf8') : null);
}

// ------------------------------------------------------------------ the datasets
interface Fill { line: Line; value: string }
interface Outcome { filled: Fill[]; conflicts: { line: Line; existing: unknown }[]; blocked?: { line: Line; rule: string }[]; version: number | null; derived?: { field: string; from: unknown; to: unknown }[]; subjectId?: string }
interface Target { subjectType: string; fields: Record<string, true>; apply(db: Db, id: string, fills: Line[], note: string): Promise<Outcome | null> }

/** The record as stored before the backfill, as a version of its own when none records it yet (a record never versioned,
 *  or changed since by a path without a hook), so the backfill's version shows exactly what it changed. */
const before = (db: Db, t: string, id: string) => recordVersion(db, t, id, { by: 'versions (state before backfill B1)', reason: 'The record as stored before the backfill B1; no version recorded it yet', origin: 'backfill' });
const latestVersion = async (db: Db, t: string, id: string) =>
  Number((await db.query<{ v: number | null }>(`SELECT max(version) AS v FROM rec_versions WHERE subject_type = $1 AND subject_id = $2`, [t, id])).rows[0]?.v ?? 0) || null;

/** Algorithm Register entries: four date columns of algo_systems. */
const REGISTER: Target = {
  subjectType: 'algo_systems',
  fields: { start_date: true, end_date: true, source_updated: true, first_published: true },
  async apply(db, id, lines, note) {
    const cur = (await db.query<Record<string, unknown>>(`SELECT id, start_date, end_date, source_updated, first_published FROM algo_systems WHERE id = $1`, [id])).rows[0];
    if (!cur) return null;
    const out: Outcome = { filled: [], conflicts: [], version: null };
    await before(db, 'algo_systems', id);
    for (const l of lines) {
      if (!isEmpty(cur[l.field])) { out.conflicts.push({ line: l, existing: cur[l.field] }); continue; }
      const value = String(l.value);
      // the WHERE repeats the emptiness test: a concurrent write never gets overwritten
      const r = await db.query(`UPDATE algo_systems SET "${l.field}" = $2${l.field === 'start_date' ? `, start_year = CASE WHEN $2 ~ '^\\d{4}' THEN substr($2, 1, 4)::int ELSE start_year END` : ''}, updated_at = now()
        WHERE id = $1 AND ("${l.field}" IS NULL OR btrim("${l.field}") = '') RETURNING id`, [id, value]);
      if (r.rows.length) out.filled.push({ line: l, value });
      else out.conflicts.push({ line: l, existing: '(filled meanwhile)' });
    }
    if (out.filled.length) {
      await recordVersion(db, 'algo_systems', id, { by: ACTOR, reason: note, origin: 'backfill-import' });
      await db.query(`INSERT INTO algo_admin_log (system_id, actor, action, note) VALUES ($1, $2, 'backfill', $3)`, [id, ACTOR, short(note, 2000)]);
      out.version = await latestVersion(db, 'algo_systems', id);
    }
    return out;
  },
};

/** Impact Assessments (observatory records): the quoted texts with their status and source, dates, document address. */
const IA_COMPANIONS: Record<string, (url: string) => Record<string, string>> = {
  risks_text: (url) => ({ risks_status: 'stated', risks_source: url }),
  mitigation_text: (url) => ({ mitigation_status: 'stated', mitigation_source: url }),
  conclusion_stated: (url) => ({ conclusion_source: url }),
};
const IA_COMPLETED_ONLY = new Set(['assessed_on', 'conclusion_stated']);
const ASSESSMENTS: Target = {
  subjectType: IMPACT_ASSESSMENTS.recordType,
  fields: { risks_text: true, mitigation_text: true, conclusion_stated: true, assessed_on: true, published_on: true, document_url: true },
  async apply(db, id, lines, note) {
    const cur = await loadRecord(db, IMPACT_ASSESSMENTS, id) as Record<string, any> | null;
    if (!cur) return null;
    const out: Outcome = { filled: [], conflicts: [], blocked: [], version: null, derived: [] };
    const fields: Record<string, unknown> = {};
    for (const l of lines) {
      if (!isEmpty(cur[l.field])) { out.conflicts.push({ line: l, existing: cur[l.field] }); continue; }
      // The registry's own rules (migration 105) are never bent to fit a value: the completion status and the public
      // availability are not inferred from a filled field. Such a value waits for an editor.
      if (IA_COMPLETED_ONLY.has(l.field) && cur.completion_status !== 'completed') { out.blocked!.push({ line: l, rule: `ia_planned_is_not_completed: an assessment date and a conclusion are recorded only for an assessment a source states is completed (completion: ${cur.completion_status ?? 'empty'})` }); continue; }
      if (l.field === 'document_url') { out.blocked!.push({ line: l, rule: `ia_document_with_address: a document address goes with the availability "published" or "summary published" (availability: ${cur.document_availability ?? 'empty'}); an editor sets both` }); continue; }
      const value = String(l.value);
      fields[l.field] = value;
      // the companion status and source are filled only where empty ("not_stated" in a status is the missing-value answer)
      for (const [k, v] of Object.entries(IA_COMPANIONS[l.field]?.(l.source_url) ?? {})) {
        const c = cur[k];
        if (isEmpty(c) || (k.endsWith('_status') && c === 'not_stated')) fields[k] = v;
      }
      out.filled.push({ line: l, value });
    }
    if (!out.filled.length) return out;
    await before(db, IMPACT_ASSESSMENTS.recordType, id);
    await applyCheckCorrections(db, IMPACT_ASSESSMENTS, id, { fields }, ACTOR, note, { allowPublished: true });
    const after = await loadRecord(db, IMPACT_ASSESSMENTS, id) as Record<string, any>;
    // fields derived by the dataset's own rule (date_key from the assessment date) are reported, never hidden
    for (const k of ['date_key']) if (String(cur[k] ?? '') !== String(after[k] ?? '')) out.derived!.push({ field: k, from: cur[k] ?? null, to: after[k] ?? null });
    for (const f of out.filled) if (String(after[f.line.field] ?? '') !== f.value) throw new Error(`${id}.${f.line.field}: the stored value differs from the line after the write (${String(after[f.line.field]).slice(0, 60)})`);
    out.version = await latestVersion(db, IMPACT_ASSESSMENTS.recordType, id);
    return out;
  },
};
/** Accountability & Remedy mechanisms: content texts, legal basis, status, evidence of use, instrument dates (events). */
const MECHANISMS: Target = {
  subjectType: ACCOUNTABILITY.recordType,
  fields: ACC_FIELDS,
  async apply(db, id, lines, note) {
    const plan = await applyAccountabilityFill(db, id, lines as unknown as AccLine[], ACTOR, note);
    if (!plan) return null;
    return { filled: plan.filled as unknown as Fill[], conflicts: plan.conflicts as unknown as Outcome['conflicts'], blocked: plan.blocked as unknown as Outcome['blocked'], derived: plan.derived,
      version: plan.filled.length ? await latestVersion(db, ACCOUNTABILITY.recordType, id) : null };
  },
};
/** Evaluation & Audit records: content texts, version and test date with their status and source, developer,
 *  independence, publication date (rules in modules/research-data/backfill-evaluations.ts; outcomes wait for a person). */
const EVALUATION_RECORDS: Target = {
  subjectType: EVALUATIONS.recordType,
  fields: EV_FIELDS,
  async apply(db, id, lines, note) {
    const plan = await applyEvaluationFill(db, id, lines as unknown as EvLine[], ACTOR, note);
    if (!plan) return null;
    return { filled: plan.filled as unknown as Fill[], conflicts: plan.conflicts as unknown as Outcome['conflicts'], blocked: plan.blocked as unknown as Outcome['blocked'], derived: plan.derived,
      version: plan.filled.length ? await latestVersion(db, EVALUATIONS.recordType, id) : null };
  },
};
/** Enforcement & Litigation records: dates, decision codes, appeal, legal frameworks (rules in
 *  modules/research-data/backfill-enforcement.ts; amounts and lines the check held wait for an editor). */
const ENFORCEMENT_RECORDS: Target = {
  subjectType: ENFORCEMENT.recordType,
  fields: EN_FIELDS,
  async apply(db, id, lines, note) {
    const plan = await applyEnforcementFill(db, id, lines as unknown as EnLine[], ACTOR, note);
    if (!plan) return null;
    return { filled: plan.filled as unknown as Fill[], conflicts: plan.conflicts as unknown as Outcome['conflicts'], blocked: plan.blocked as unknown as Outcome['blocked'], derived: plan.derived,
      version: plan.filled.length ? await latestVersion(db, ENFORCEMENT.recordType, id) : null };
  },
};
/** AI Incident Map cases: region, city, investigation date, developer, place, outcome (rules in
 *  modules/research-data/backfill-incidents.ts; written through the map's own path: im_history, record version, im_changes). */
const INCIDENT_CASES: Target = {
  subjectType: 'im_cases',
  fields: IM_FIELDS,
  async apply(db, id, lines, note) {
    if (!(await db.query(`SELECT 1 FROM im_cases WHERE id = $1`, [id])).rows.length) return null;
    await before(db, 'im_cases', id);
    const plan = await applyIncidentFill(db, id, lines as unknown as ImLine[], ACTOR, note);
    if (!plan) return null;
    return { filled: plan.filled as unknown as Fill[], conflicts: plan.conflicts as unknown as Outcome['conflicts'], blocked: plan.blocked as unknown as Outcome['blocked'],
      version: plan.filled.length ? await latestVersion(db, 'im_cases', id) : null };
  },
};
const TARGETS: Record<string, Target> = { AR: REGISTER, IA: ASSESSMENTS, AM: MECHANISMS, EV: EVALUATION_RECORDS, EN: ENFORCEMENT_RECORDS, IM: INCIDENT_CASES };
/** Rules in Practice (Governance Implementation, Standards Implementation, Duties on the State delivery records). */
const ripTarget = (t: keyof typeof RIP_FIELDS): Target => ({
  subjectType: t, fields: RIP_FIELDS[t],
  async apply(db, id, lines, note) {
    const r = await RIP_APPLY[t](db, id, lines as unknown as RipLine[], ACTOR, note);
    if (!r) return null;
    return { filled: r.filled as unknown as Fill[], conflicts: r.conflicts as unknown as Outcome['conflicts'], blocked: r.blocked as unknown as Outcome['blocked'], derived: r.derived,
      version: r.version ?? (r.filled.length && t === 'std_adoptions' ? await latestVersion(db, t, id) : null), subjectId: r.subjectId };
  },
});
const RIP_TARGETS: Record<string, Target> = { gov_observations: ripTarget('gov_observations'), std_adoptions: ripTarget('std_adoptions'), sd_delivery: ripTarget('sd_delivery') };
/** The target of a line: its table (Rules in Practice) or its record id's prefix; grouped by "<table or prefix>:<id>". */
const targetOf = (l: Line): Target | undefined => { const t = ripTableOf(l); return t ? RIP_TARGETS[t] : TARGETS[l.record_id.slice(0, 2)]; };
const groupKey = (l: Line) => `${ripTableOf(l) ?? l.record_id.slice(0, 2)}:${l.record_id}`;

// ------------------------------------------------------------------ the run
async function main() {
  const fileArg = arg('--file');
  const dbUrl = arg('--db') ?? process.env.DATABASE_URL;
  if (!fileArg || !dbUrl) { console.error('usage: --db <DATABASE_URL> --file <backfill.jsonl> [--dry] [--report <file.json>]'); process.exit(2); }
  const file = path.resolve(API, fileArg);
  const rel = path.relative(API, file);
  const gate = gateOf(file);
  if (!gate.ok) { console.error(`NOT IMPORTED: ${gate.reason}`); process.exit(3); }
  const lines = fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l) as Line);
  const lint = lintBatch(rel, lines as unknown as Record<string, unknown>[]);
  if (lint.summary.errors) { console.error(`NOT IMPORTED: research lint found ${lint.summary.errors} errors ${JSON.stringify(lint.summary.byRule)}`); process.exit(4); }

  for (const l of lines) {
    if (l.archive_url && !/^https?:\/\//i.test(l.archive_url)) { l.archive_note ??= l.archive_url; l.archive_url = null; }
    l.checked_on ??= l.checked ?? l.check_date ?? null; l.checked_by ??= l.check_by ?? (l as { checker?: string }).checker ?? null; l.basis ??= l.date_basis ?? null;
    // the proxy named in the researcher's own reader note ("... checked via <proxy>. Readers can verify it at ...")
    l.proxy_name ??= l.check_result === 'verified_via_proxy' ? proxyNameOf(l) : null;
  }
  const take = lines.filter((l) => (BACKFILL_CHECK_RESULTS as readonly string[]).includes(l.check_result) && !isEmpty(l.value) && !l.missing_reason);
  const unsupported = take.filter((l) => !targetOf(l)?.fields[l.field]);
  const byRecord = new Map<string, Line[]>();
  for (const l of take) if (!unsupported.includes(l)) byRecord.set(groupKey(l), [...(byRecord.get(groupKey(l)) ?? []), l]);

  const db = await openDb(dbUrl);
  const report = { file: rel, gate: gate.reason, dry: DRY, lines: lines.length, eligible: take.length, unsupported: unsupported.map((l) => ({ id: l.id, record_id: l.record_id, field: l.field })),
    records: 0, filled: {} as Record<string, number>, conflicts: [] as unknown[], blocked: [] as unknown[], not_found: [] as string[], already: 0, derived: [] as unknown[], versions: 0 };
  try {
    // --no-migrate: leave pending migrations to the job that writes them (a migration is frozen once applied); the
    // provenance table of migration 388 must exist
    if (process.argv.includes('--no-migrate')) await db.query(`SELECT 1 FROM rec_field_provenance LIMIT 1`);
    else {
      const applied = await migrate(db);
      if (applied.length) console.log(`migrations applied: ${applied.join(', ')}`);
    }
    const done = new Set((await db.query<{ research_line: string }>(`SELECT research_line FROM rec_field_provenance WHERE research_file = $1`, [rel])).rows.map((r) => r.research_line));
    for (const [key, all] of byRecord) {
      const id = all[0]!.record_id;
      const pending = all.filter((l) => !done.has(l.id));
      report.already += all.length - pending.length;
      if (!pending.length) continue;
      const target = targetOf(all[0]!)!;
      const note = `Backfill B1 (${rel}), independent check passed, ${NOT_REVIEWED_LABEL}. ` + pending.map((l) =>
        `${l.field} = ${short(Array.isArray(l.value) ? l.value.join('; ') : String(l.value), 120)} [line ${l.id}; ${l.check_result}; source ${l.source_url}${l.archive_url ? `; archive ${l.archive_url}` : ''}; quote "${short(l.quote, 160)}"]`).join(' ');
      try {
        await db.transaction(async (tx) => {
          const res = await target.apply(tx, id, pending, short(note, 3900));
          if (!res) { report.not_found.push(key); return; }
          for (const c of res.conflicts) report.conflicts.push({ record_id: id, field: c.line.field, line: c.line.id, existing: c.existing, proposed: c.line.value });
          for (const d of res.derived ?? []) report.derived.push({ record_id: id, ...d });
          for (const b of res.blocked ?? []) report.blocked.push({ record_id: id, field: b.line.field, line: b.line.id, value: b.line.value, rule: b.rule });
          for (const f of res.filled) {
            const l = f.line;
            await tx.query(`INSERT INTO rec_field_provenance (subject_type, subject_id, field, value, quote, translation, source_url, archive_url, archive_note, basis, check_result,
                official_url, proxy_name, check_note, checked_on, retrieved, checked_by, research_file, research_line, version, imported_by)
              VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::date,$16::date,$17,$18,$19,$20,$21)`,
              [target.subjectType, res.subjectId ?? id, l.field, f.value, l.quote, translationOf(l.translation), l.source_url, l.archive_url ?? null, l.archive_note ?? null, l.basis ?? null, l.check_result,
                l.official_url ?? null, l.proxy_name ?? null, l.check_note ?? null, l.checked_on ?? null, l.retrieved ?? null, l.checked_by ?? null, rel, l.id, res.version, ACTOR]);
            report.filled[l.field] = (report.filled[l.field] ?? 0) + 1;
          }
          if (res.filled.length) { report.records++; if (res.version) report.versions++; }
          if (DRY) throw Object.assign(new Error('dry run'), { dry: true });
        });
      } catch (e) { if (!(e as { dry?: boolean }).dry) throw e; }
    }
  } finally { await db.close(); }
  const out = arg('--report');
  if (out) fs.writeFileSync(path.resolve(out), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ ...report, unsupported: report.unsupported.length, conflicts: report.conflicts.length, blocked: report.blocked.length, derived: report.derived.length }, null, 1));
}
await main();
