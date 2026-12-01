// The record contract in WARN MODE (technical backbone review of 1 Dec 2026, §1; migration 362). Each check returns its
// violations; nothing here fails a build. test/record-contract.test.ts prints them, and `npm run contract:report` writes
// docs/architecture/RECORD-CONTRACT-STATUS.md. Checks marked "enforced" are already held by database triggers and tested
// elsewhere (first-release-guard, gate-by-stamp).
import type { Db } from '../../db.js';

export interface ContractCheck { id: number; title: string; status: 'ok' | 'warn' | 'enforced'; violations: string[]; note?: string }
type Q = Pick<Db, 'query'>;
const rows = async <T>(db: Q, sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows as T[];

/** Tables holding history or evidence of records (no CASCADE may run into them from a family table). */
const CHILD_RE = /(_history|_sources|_evidence|_events|_changes|_links|_versions)$/;
const EXEMPT_BASIS = new Set(['approval_basis', 'confirmation_basis', 'authority_basis', 'selection_basis']);

export async function recordContract(db: Q): Promise<ContractCheck[]> {
  const types = await rows<{ code: string; family_table: string; dataset_id: string | null; is_database: boolean }>(db, `SELECT code, family_table, dataset_id, is_database FROM aip_record_types ORDER BY code`);
  const registered = new Set(types.flatMap((t) => [t.code, t.family_table]));
  const families = [...new Set(types.map((t) => t.family_table))];
  const allTables = [...new Set([...types.map((t) => t.code), ...families])];
  const cols = await rows<{ table_name: string; column_name: string; data_type: string; udt_name: string; is_generated: string }>(db,
    `SELECT table_name, column_name, data_type, udt_name, is_generated FROM information_schema.columns WHERE table_schema = 'public'`);
  const colsOf = (t: string) => cols.filter((c) => c.table_name === t);
  const out: ContractCheck[] = [];

  // 1. every catalog table with state plus published_at / approved_at is registered
  const views = new Set((await rows<{ v: string }>(db, `SELECT table_name AS v FROM information_schema.views WHERE table_schema = 'public'`)).map((r) => r.v));
  const candidates = [...new Set(cols.map((c) => c.table_name))].filter((t) => !views.has(t)).filter((t) => colsOf(t).some((c) => c.column_name === 'state') && colsOf(t).some((c) => ['published_at', 'approved_at'].includes(c.column_name)));
  const unregistered = candidates.filter((t) => !registered.has(t)).sort();
  out.push({ id: 1, title: 'Every catalog table with a state and a publication or approval date is registered in aip_record_types', status: unregistered.length ? 'warn' : 'ok', violations: unregistered });

  // 2. required columns; date columns have _precision and _basis siblings
  const v2: string[] = [];
  for (const t of allTables) {
    const names = new Set(colsOf(t).map((c) => c.column_name));
    for (const need of t === 'obs_records' || families.includes(t) ? ['run_id', 'collector_job_id'] : []) if (names.size && !names.has(need) && ['obs_records', 'gov_observations', 'lpm_cells', 'lpm_threshold_values'].includes(t)) v2.push(`${t}: no ${need}`);
    for (const c of names) if (/(_on|_date)$/.test(c) || c === 'date_key') {
      const missing = [`${c}_precision`, `${c}_basis`].filter((x) => !names.has(x));
      if (missing.length) v2.push(`${t}.${c}: missing ${missing.join(', ')}`);
    }
  }
  out.push({ id: 2, title: 'Required columns exist; every *_on, *_date and date_key column has _precision and _basis siblings', status: v2.length ? 'warn' : 'ok', violations: v2 });

  // 3. published rows without an establishing evidence row (quote, retrieved_at, URL)
  const v3: string[] = [];
  const obsCols = new Set(colsOf('obs_sources').map((c) => c.column_name));
  for (const r of await rows<{ dataset: string; n: number }>(db, `SELECT o.dataset, count(*)::int AS n FROM obs_records o WHERE o.state = 'published'
      AND NOT EXISTS (SELECT 1 FROM obs_sources s WHERE s.record_id = o.id AND coalesce(btrim(s.quote), '') <> '' AND coalesce(s.url, '') <> '') GROUP BY 1 ORDER BY 1`)) v3.push(`${r.dataset}: ${r.n} published record(s) without a quoted source`);
  if (!obsCols.has('retrieved_at')) {
    const n = (await rows<{ n: number }>(db, `SELECT count(*)::int AS n FROM obs_records WHERE state = 'published'`))[0]!.n;
    v3.push(`obs_sources has no retrieved_at: ${n} published observatory record(s) cannot prove when their quote was read (backfill as retrieved_at_estimated)`);
  }
  const lpmCols = new Set(colsOf('lpm_cells').map((c) => c.column_name));
  if (!lpmCols.has('retrieved_at')) v3.push(`lpm_cells has no retrieved_at and no text hash: ${(await rows<{ n: number }>(db, `SELECT count(*)::int AS n FROM lpm_cells WHERE state = 'published'`))[0]!.n} published cell(s)`);
  out.push({ id: 3, title: 'No published row lacks an establishing evidence row with quote, retrieved_at and URL (aip_evidence)', status: v3.length ? 'warn' : 'ok', violations: v3, note: 'aip_evidence does not exist yet (contract C).' });

  // 4. DELETE raises on every family table; no CASCADE from a family table into history or evidence
  const delTrig = new Set((await rows<{ t: string }>(db, `SELECT c.relname AS t FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid WHERE NOT g.tgisinternal AND (g.tgtype & 8) = 8`)).map((r) => r.t));
  const v4: string[] = allTables.filter((t) => cols.some((c) => c.table_name === t) && !delTrig.has(t)).map((t) => `${t}: no BEFORE DELETE guard`);
  for (const r of await rows<{ child: string; parent: string; con: string }>(db, `SELECT ch.relname AS child, pa.relname AS parent, k.conname AS con FROM pg_constraint k
      JOIN pg_class ch ON ch.oid = k.conrelid JOIN pg_class pa ON pa.oid = k.confrelid WHERE k.contype = 'f' AND k.confdeltype = 'c' AND pa.relname = ANY($1::text[]) ORDER BY 2, 1`, [allTables]))
    if (CHILD_RE.test(r.child) || r.child.startsWith('lpm_')) v4.push(`ON DELETE CASCADE ${r.parent} → ${r.child} (${r.con}): should be RESTRICT`);
  out.push({ id: 4, title: 'DELETE raises on every family table; no CASCADE from a family table into its history or evidence', status: v4.length ? 'warn' : 'ok', violations: v4 });

  // 5–6. enforced by the database (migrations 358–359)
  const trig = new Set((await rows<{ t: string }>(db, `SELECT tgname AS t FROM pg_trigger WHERE NOT tgisinternal`)).map((r) => r.t));
  const need5 = ['obs_records_first_release_guard', 'lpm_cells_first_release_guard', 'lpm_threshold_values_first_release_guard', 'mu_dataset_approvals_person_only', 'mu_item_approvals_person_only',
    // S2 / S3 (migrations 367, 369): the first-release guard is part of each table's guard trigger
    'lpm_cell_versions_guard', 'lpm_law_links_guard', 'sd_duties_guard', 'sd_duty_versions_guard', 'sd_delivery_guard', 'sd_delivery_versions_guard'];
  out.push({ id: 5, title: 'An AI approval is refused for a run item, an already-published item and after first_release_open = false', status: need5.every((t) => trig.has(t)) ? 'enforced' : 'warn',
    violations: need5.filter((t) => !trig.has(t)).map((t) => `missing trigger ${t}`), note: 'test/first-release-guard.test.ts' });
  const need6 = ['obs_records_run_gate', 'gov_observations_run_gate', 'lpm_cells_run_gate', 'lpm_threshold_values_run_gate',
    'lpm_cell_versions_guard', 'lpm_law_links_guard', 'sd_duties_guard', 'sd_duty_versions_guard', 'sd_delivery_guard', 'sd_delivery_versions_guard'];
  out.push({ id: 6, title: 'The gate works by run_id; every publish path is gated', status: need6.every((t) => trig.has(t)) ? 'enforced' : 'warn',
    violations: [...need6.filter((t) => !trig.has(t)).map((t) => `missing trigger ${t}`), 'intel_proposals → intel_records: gated in applyProposal (TypeScript), no database trigger yet'], note: 'test/gate-by-stamp.test.ts' });

  // 7. the dividing rule
  const v7: string[] = [];
  for (const t of types.filter((x) => !x.is_database && x.family_table === 'obs_records')) {
    const legal = colsOf(t.code).filter((c) => /^(legal_|statute|article)/.test(c.column_name)).map((c) => c.column_name);
    if (legal.length) v7.push(`${t.code} (observatory type) has legal columns: ${legal.join(', ')}`);
  }
  for (const v of ['obsv_ls_thresholds', 'obsv_ls_export_controls']) if (!views.has(v)) v7.push(`observatory view ${v} is not an SQL view`);
  if (!trig.has('ogm_investments_only')) v7.push('Strategic Measures has no ogm_investments_only guard');
  out.push({ id: 7, title: 'Dividing rule: no legal subtypes in observatory types; observatory views of database types are SQL views', status: v7.length ? 'warn' : 'ok', violations: v7 });

  // 8. every *_basis column uses the enum
  const v8 = cols.filter((c) => allTables.includes(c.table_name) && /_basis$|^date_basis$/.test(c.column_name) && !EXEMPT_BASIS.has(c.column_name) && c.udt_name !== 'aip_date_basis')
    .map((c) => `${c.table_name}.${c.column_name}: ${c.udt_name}, not aip_date_basis`);
  out.push({ id: 8, title: 'Every date *_basis column uses aip_date_basis (catalog check)', status: v8.length ? 'warn' : 'ok', violations: v8 });

  // 9. every *_precision column is generated
  const v9 = cols.filter((c) => allTables.includes(c.table_name) && c.column_name.endsWith('_precision') && c.is_generated !== 'ALWAYS').map((c) => `${c.table_name}.${c.column_name}: not generated`);
  out.push({ id: 9, title: 'Every *_precision column is generated from its date', status: v9.length ? 'warn' : 'ok', violations: v9 });

  // 10. one shared history trigger writes one row per update
  const updTrig = new Set((await rows<{ t: string }>(db, `SELECT c.relname AS t FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid WHERE NOT g.tgisinternal AND (g.tgtype & 16) = 16 AND g.tgname LIKE '%history%'`)).map((r) => r.t));
  const v10 = allTables.filter((t) => cols.some((c) => c.table_name === t) && !updTrig.has(t)).map((t) => `${t}: history written by application code, not by a shared trigger`);
  out.push({ id: 10, title: 'An update writes exactly one history row (diff and snapshot) through a shared trigger', status: v10.length ? 'warn' : 'ok', violations: v10 });
  return out;
}

export function contractMarkdown(checks: ContractCheck[], o: { engine: string; database: string; at: string }) {
  const lines = [`# Record contract — status (warn mode)`, '',
    `Generated by \`npm run contract:report\` on ${o.at} against ${o.database} (${o.engine}). The contract is the technical backbone review of 1 Dec 2026, §1 "Record contract";`,
    'it runs in WARN mode: every rule below is reported, none fails a build yet (migration 362, test/record-contract.test.ts). "enforced" = already held by database triggers and tested.', '',
    '| # | Rule | Status | Violations |', '|---|---|---|---|',
    ...checks.map((c) => `| ${c.id} | ${c.title} | ${c.status} | ${c.violations.length} |`), ''];
  for (const c of checks) {
    lines.push(`## ${c.id}. ${c.title}`, '', `Status: **${c.status}**${c.note ? ` — ${c.note}` : ''}`, '');
    if (c.violations.length) lines.push(...c.violations.slice(0, 80).map((v) => `- ${v}`), ...(c.violations.length > 80 ? [`- … and ${c.violations.length - 80} more`] : []), '');
    else lines.push('No violation.', '');
  }
  return lines.join('\n');
}
