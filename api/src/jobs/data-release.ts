// npm run data:release -- --apply <manifest.json> [--no-live] [--confirm-approvals] [--only <step,...>] [--report <file>] [--preview-dir <dir>]
//
// The versioned, replayable DATA RELEASE (technical backbone review of 1 Dec 2026, item 10: "a versioned data-release
// manifest that first-data.sh replays"). A manifest (api/data/releases/<date>.json) lists the data steps of a release in
// order; this job performs them on a migrated database:
//   migrate · provisions-import · intake-candidates · sources-sync · observatories-collect · observatories-backfill · news-digest ·
//   verification-import · first-release-matrix · first-release-trackers · close-first-release · accuracy-corrections ·
//   standing-corrections · text-versions-backfill · text-versions-import · text-versions-history-export · state-duties-import · state-duties-search-places · state-duties-first-release ·
//   checks · preview-exports
// Rules (owner decisions of 1 Dec 2026, docs/architecture/DECISIONS.md):
//   * every step is idempotent (imports never overwrite, collectors never create a key twice, verdict files are imported
//     once, approvals only touch candidates that pass every condition), so replaying a release changes nothing;
//   * AI is never called (AI_ENABLED is forced to 0 for this process);
//   * live steps fetch public sources only, through the platform's collector client (robots.txt honoured); --no-live
//     skips them (a CI replay of the deterministic steps);
//   * the approval steps are DRY RUNS unless --confirm-approvals is given: they print what would be approved and why the
//     rest stays in review; with it, the approvals are recorded under the AI-check account ("aipolicy first release —
//     AI-checked"), each naming its verdicts; closing a first release happens only with --confirm-approvals and only for
//     targets that had at least one AI-checked approval;
//   * nothing is deleted; each step writes one activity-log row (admin_audit, actor "data release <date>").
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { hasEmail, scrubContactDeep } from '../core/contact-scrub.js';

const API_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DATA_DIR = path.join(API_DIR, 'data');

export interface Step { id: string; kind: string; live?: boolean; description?: string; [k: string]: any }
export interface Manifest { release: string; manifest_version: number; title?: string; steps: Step[] }
export interface RunOptions { live: boolean; confirmApprovals: boolean; only?: string[] | null; log?: (s: string) => void; previewDir?: string }

const sha256 = (f: string) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const dataPath = (p: string) => (path.isAbsolute(p) ? p : path.join(DATA_DIR, p));

// ------------------------------------------------------------------ Provision Matrix
/** Laws of a release without a record reference get the record a person created from their intake candidate. */
async function resolveIntakeLaws(db: Db, rel: any) {
  for (const L of rel.laws) {
    if (L.law.record_id || L.law.record_id_prefix || L.law.record_key) continue;
    const r = (await db.query<{ id: string }>(`SELECT r.id::text AS id FROM intel_proposals p JOIN intel_records r ON r.id = p.target_id
        WHERE p.extras->>'matrix_law' = $1 AND p.status = 'approved' AND r.deleted_at IS NULL AND r.merged_into IS NULL ORDER BY p.decided_at DESC LIMIT 1`, [L.law.key])).rows[0];
    // or a record with the law's official address (approved from any candidate)
    const byUrl = r ? null : (await db.query<{ id: string }>(`SELECT id::text AS id FROM intel_records WHERE official_url = $1 AND deleted_at IS NULL AND merged_into IS NULL`, [L.law.source_url])).rows;
    if (r) L.law.record_id = r.id;
    else if (byUrl?.length === 1) L.law.record_id = byUrl[0]!.id;
  }
  return rel;
}

async function provisionsImport(db: Db, step: Step) {
  const { importRelease } = await import('../modules/datasets/law-provisions/store.js');
  const { readRelease } = await import('./law-provisions-import.js');
  const out: any[] = [];
  for (const f of step.files as { file: string; sha256?: string }[]) {
    const file = dataPath(f.file);
    if (f.sha256 && sha256(file) !== f.sha256) throw new Error(`${f.file} differs from the manifest (sha256); rebuild it (scripts/law-provisions-integrate.mjs) or update the manifest`);
    const rel = await resolveIntakeLaws(db, readRelease(file));
    const r = await importRelease(db, rel);
    // Cells already present that differ from this file: on a database that held release 1 before the patch, these are the
    // corrections a person makes with "Correct" in the admin (never by this job).
    const differs: { cell: string; db_value: string; release_value: string }[] = [];
    for (const L of rel.laws) {
      const rows = (await db.query<{ provision_key: string; value: string; quote: string | null; note: string | null; articles: string | null; quote_translation: string | null; structured: unknown }>(
        `SELECT provision_key, value, quote, note, articles, quote_translation, structured FROM lpm_cells WHERE law_id = $1`, [L.law.key])).rows;
      const canon = (v: unknown): string => JSON.stringify(v ?? {}, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));
      for (const c of L.cells) {
        const row = rows.find((x) => x.provision_key === c.provision);
        if (row && (row.value !== c.value || (row.note ?? null) !== (c.note || null) || (row.quote ?? null) !== (c.quote || null) || (row.articles ?? null) !== (c.articles || null)
            || (row.quote_translation ?? null) !== (c.translation || null) || canon(row.structured) !== canon(c.structured ?? {})))
          differs.push({ cell: `${L.law.key}/${c.provision}`, db_value: row.value, release_value: c.value });
      }
    }
    out.push({ file: f.file, release: rel.release, ...r, differs_from_release: differs,
      ...(differs.length ? { action_for_a_person: 'These cells were imported earlier with other values. A person applies the release values with "Correct" in the admin (Law & Standards → Provision Matrix) after reading each against the official text.' } : {}) });
  }
  return out;
}

async function intakeCandidates(db: Db, step: Step, release: string) {
  const spec = JSON.parse(fs.readFileSync(dataPath(step.file), 'utf8')) as { candidates: any[] };
  const textsDir = path.join(DATA_DIR, 'law-provisions/texts');
  const norm = (s: string) => s.normalize('NFKC').replace(/\s+/g, ' ').trim();
  const out: any[] = [];
  for (const c of spec.candidates) {
    const evidence = c.evidence.map((e: any) => {
      const text = norm(fs.readFileSync(path.join(textsDir, e.text_file), 'utf8'));
      return { field: e.field, quote: e.quote, url: c.fields.official_url, source_title: c.fields.original_title ?? c.fields.title, publisher: c.publisher, grade: 'A',
        quote_found: text.includes(norm(e.quote)), checked_in: `api/data/law-provisions/texts/${e.text_file}` };
    });
    const missing = evidence.filter((e: any) => !e.quote_found);
    if (missing.length) { out.push({ matrix_law: c.matrix_law, refused: `quotation not found in the saved official text: ${missing.map((e: any) => e.field).join(', ')}` }); continue; }
    const rec = (await db.query<{ id: string }>(`SELECT id::text AS id FROM intel_records WHERE deleted_at IS NULL AND official_url = $1 LIMIT 1`, [c.fields.official_url])).rows[0];
    if (rec) { out.push({ matrix_law: c.matrix_law, existing_record: rec.id }); continue; }
    const prop = (await db.query<{ id: string; status: string }>(`SELECT id::text AS id, status FROM intel_proposals WHERE action = 'create' AND (extras->>'matrix_law' = $1 OR fields->>'official_url' = $2) ORDER BY created_at LIMIT 1`,
      [c.matrix_law, c.fields.official_url])).rows[0];
    if (prop) {
      // The same instrument is already in the intake (e.g. from the research snapshot): no second candidate. A pending one gains
      // the matrix key and the verified quotations (added, never replacing anything), so the reviewer sees them.
      let enriched = false;
      if (prop.status === 'pending') {
        await db.query(`UPDATE intel_proposals SET extras = coalesce(extras, '{}'::jsonb) || $2::jsonb,
            evidence = coalesce(evidence, '[]'::jsonb) || (SELECT coalesce(jsonb_agg(e), '[]'::jsonb) FROM jsonb_array_elements($3::jsonb) e WHERE NOT coalesce(evidence, '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('quote', e->'quote'))),
            review_reasons = (SELECT array_agg(DISTINCT x) FROM unnest(review_reasons || $4::text[]) x)
          WHERE id = $1::uuid AND NOT (coalesce(extras, '{}'::jsonb) ? 'matrix_law')`,
          [prop.id, JSON.stringify({ matrix_law: c.matrix_law, data_release: release, review_note: c.review_note }), JSON.stringify(evidence), ['Law & Standards record needed by the AI Law Provision Matrix', 'Verbatim quotations from the official text added by the data release']]);
        enriched = (await db.query(`SELECT 1 FROM intel_proposals WHERE id = $1::uuid AND extras->>'matrix_law' = $2`, [prop.id, c.matrix_law])).rows.length > 0;
      }
      out.push({ matrix_law: c.matrix_law, existing_proposal: prop.id, status: prop.status, enriched_with_quotations: enriched });
      continue;
    }
    const r = await db.query<{ id: string }>(`INSERT INTO intel_proposals (target_type, action, country, kind, title, fields, extras, evidence, checks, confidence, impact, review_reasons, status, origin)
      VALUES ('record','create',$1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb,$7::jsonb,'high','high',$8,'pending',$9) RETURNING id::text AS id`,
      [c.country, c.fields.kind, c.fields.title, JSON.stringify(c.fields), JSON.stringify({ matrix_law: c.matrix_law, data_release: release, review_note: c.review_note }),
        JSON.stringify(evidence), JSON.stringify({ quote_rule: 'each quotation found word for word in the saved official text', checked_on: new Date().toISOString().slice(0, 10) }),
        ['Law & Standards record needed by the AI Law Provision Matrix', ...(/NEEDS A PERSON/.test(c.review_note ?? '') ? ['Needs a person: status and entry into force not verified'] : [])],
        `import:data-release-${release}`]);
    out.push({ matrix_law: c.matrix_law, proposal: r.rows[0]!.id, created: true });
  }
  return out;
}

// ------------------------------------------------------------------ observatories and news (live)
async function observatoriesCollect(db: Db) {
  const { prepareObservatories, collectNow, observatoryStatus } = await import('./observatories-collect.js');
  const prepared = await prepareObservatories(db);
  const runs = await collectNow(db);
  const summary = runs.map((r: any) => ({ dataset: r.dataset, source: r.source_id, ok: r.ok !== false, created: r.created ?? r.candidates ?? r.proposals ?? null, error: r.error ?? null }));
  return { prepared: Object.keys(prepared), sources: runs.length, failed: summary.filter((x) => !x.ok), runs: summary, status: await observatoryStatus(db) };
}

async function observatoriesBackfill(db: Db) {
  const { runBackfill } = await import('./observatories-backfill.js');
  return runBackfill(db);
}

async function newsDigest(db: Db) {
  const { syncSources, loadSources, ingestSource } = await import('../news/ingest.js');
  const { NEWS_SOURCE_WHERE } = await import('../news/jobs.js');
  const { dateUndated, normaliseItems, clusterItems, markRepeats, preScoreStories } = await import('../news/stages.js');
  const { newsSettings } = await import('../news/config.js');
  const { buildDailyDigest } = await import('../news/digest.js');
  await syncSources(db, loadSources());
  const srcs = (await db.query<any>(`SELECT id, kind, feed_url, query, jurisdiction, ai_only, etag, last_modified, homepage, newsroom_url, discover, purpose, name FROM news_sources WHERE active AND ${NEWS_SOURCE_WHERE} ORDER BY tier, id`)).rows;
  let i = 0, added = 0, threw = 0;
  const worker = async () => { while (i < srcs.length) { const s = srcs[i++]; try { added += (await ingestSource(db, s, fetch)).added; } catch { threw++; } } };
  await Promise.all(Array.from({ length: 8 }, worker));
  const statuses = (await db.query(`SELECT last_status, count(*)::int AS n FROM news_sources WHERE active AND ${NEWS_SOURCE_WHERE} GROUP BY 1 ORDER BY 2 DESC`)).rows;
  const s = await newsSettings(db);
  const stages = { dates: await dateUndated(db, fetch, 60), normalise: await normaliseItems(db, s.thresholds.maxAgeHours, null), cluster: await clusterItems(db), repeats: await markRepeats(db),
    prescore: await preScoreStories(db, s.thresholds.preScore) };
  const digest = await buildDailyDigest(db, { by: 'data release (engineer run)' });
  return { crawl: { sources: srcs.length, added, threw, statuses }, stages, digest };
}

// ------------------------------------------------------------------ verification and first release
async function verificationImport(db: Db, step: Step) {
  const { importVerdictFolder } = await import('../modules/verification/store.js');
  const r = await importVerdictFolder(db, dataPath(step.folder), { by: 'data release', relativeTo: API_DIR });
  const matched = (await db.query(`SELECT c.target_id, count(*)::int AS verdicts, count(v.pid)::int AS with_item, count(*) FILTER (WHERE v.raw->>'matched_by' = 'unmatched')::int AS unmatched
      FROM aip_verdicts v JOIN aip_verify_campaigns c ON c.id = v.campaign_id GROUP BY 1 ORDER BY 1`)).rows;
  return { files: r, by_target: matched };
}

/**
 * The independent checks of a batch, in order: a later file OVERRIDES an earlier one for every cell it names (batch 3: the
 * blind check overrides the first check for the GDPR, Peru, India and the NYC rules, and re-checks the changed cells of the
 * others). Several rows of one file for one cell (the blind check's task A and task B) all have to confirm it. A row with
 * `final_verdict` is confirmed only by "confirmed" (a blind value may differ from the coder's and be confirmed as
 * defensible: the coder's value is what was confirmed). Task B and patch rows are re-checks.
 */
export function mergeChecks(files: any[][]) {
  const out = new Map<string, { law: string; provision_key: string; coder_value?: string; your_value?: string; agree: boolean; rechecked?: boolean }>();
  for (const rows of files) {
    const byCell = new Map<string, any[]>();
    for (const c of rows) { const k = `${c.law}/${c.provision_key ?? c.provision}`; byCell.set(k, [...(byCell.get(k) ?? []), c]); }
    for (const [k, cs] of byCell) {
      const ok = cs.every((c) => (c.final_verdict ? c.final_verdict === 'confirmed' : c.agree === true));
      const coder = cs.find((c) => c.coder_value)?.coder_value;
      const [law, provision_key] = k.split('/') as [string, string];
      out.set(k, { law, provision_key, coder_value: coder, ...(cs.some((c) => c.final_verdict) ? {} : { your_value: cs[0].your_value }), agree: ok,
        rechecked: cs.some((c) => c.rechecked === true || c.task === 'A' || c.task === 'B' || c.task === 'patch-1-2') });
    }
  }
  return [...out.values()];
}

async function firstReleaseMatrix(db: Db, step: Step, o: RunOptions) {
  const { approveFirstRelease } = await import('./law-provisions-approve-first-release.js');
  const relFile = dataPath(step.release);
  const files: string[] = (Array.isArray(step.confirmed) ? step.confirmed : [step.confirmed]).map(dataPath);
  const rel = await resolveIntakeLaws(db, JSON.parse(fs.readFileSync(relFile, 'utf8')));
  const confirmed = mergeChecks(files.map((f) => JSON.parse(fs.readFileSync(f, 'utf8'))));
  const chkFile = files[files.length - 1]!;
  const r: any = await approveFirstRelease(db, rel, confirmed, { confirm: o.confirmApprovals,
    checkFile: { path: files.map((f) => path.relative(API_DIR, f)).join(' + '), sha256: files.length === 1 ? sha256(chkFile) : crypto.createHash('sha256').update(files.map(sha256).join(',')).digest('hex') } });
  const reasons: Record<string, number> = {};
  for (const s of r.stay_in_review ?? []) reasons[s.reason] = (reasons[s.reason] ?? 0) + 1;
  return { ...r, stay_in_review_by_reason: reasons };
}

async function firstReleaseTrackers(db: Db, step: Step, o: RunOptions) {
  const { firstReleaseApprove } = await import('./first-release-approve.js');
  const out: any[] = [];
  for (const t of step.targets as string[]) {
    try {
      const r: any = await firstReleaseApprove(db, t, { confirm: o.confirmApprovals });
      const reasons: Record<string, number> = {};
      for (const s of r.stay_in_review ?? []) { const k = String(s.reason).replace(/\(.*$/, '').replace(/:.*$/, '').trim(); reasons[k] = (reasons[k] ?? 0) + 1; }
      out.push({ target: t, refused: r.refused ?? null, candidates: r.candidates ?? 0, would_approve: r.would_approve ?? null, approved: r.approved ?? null, stay_in_review: (r.stay_in_review ?? []).length,
        stay_in_review_by_reason: reasons, items_left: r.stay_in_review });
    } catch (e) { out.push({ target: t, error: (e as Error).message }); }
  }
  return out;
}

async function closeFirstReleases(db: Db, step: Step, o: RunOptions) {
  const { closeFirstRelease } = await import('../modules/targets/seed.js');
  if (!o.confirmApprovals) return { skipped: 'dry run: first releases are closed only with --confirm-approvals' };
  const out: any[] = [];
  for (const t of step.targets as string[]) {
    const n = t === 'law-provision-matrix'
      ? (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM lpm_cells WHERE approval_basis = 'first_release_ai_checked'`)).rows[0]!.n
      : (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = $1 AND approval_basis = 'first_release_ai_checked'`, [t])).rows[0]!.n;
    if (step.only_after_approvals && n === 0) { out.push({ target: t, closed: false, reason: 'no AI-checked approval: its first release has not happened; it stays open' }); continue; }
    const r = await closeFirstRelease(db, t, { id: null, name: 'data release (lead engineer, owner decision of 1 Dec 2026)' }, `First release done: ${n} items approved on the AI-checked basis; from now on a person approves every item.`);
    out.push({ target: t, ai_checked_approvals: n, closed: r.closed, ...(r.closed ? {} : { note: 'already closed' }) });
  }
  return out;
}

// ------------------------------------------------------------------ duties on the state (S3)
/** A step's file, checked against the manifest's sha256 when one is given. */
function checkedFile(f: { file: string; sha256?: string }) {
  const file = dataPath(f.file);
  if (f.sha256 && sha256(file) !== f.sha256) throw new Error(`${f.file} differs from the manifest (sha256); update the manifest after a checked change`);
  return file;
}
async function stateDutiesImportStep(db: Db, step: Step, release: string) {
  const { stateDutiesImport } = await import('./state-duties-release.js');
  return stateDutiesImport(db, { duties: checkedFile(step.duties), delivery: checkedFile(step.delivery), places: checkedFile(step.places) }, `data release ${release}`);
}
async function stateDutiesFirstReleaseStep(db: Db, step: Step, o: RunOptions, release: string) {
  const { stateDutiesFirstRelease } = await import('./state-duties-release.js');
  const verdicts = checkedFile(step.verdicts);
  return stateDutiesFirstRelease(db, { verdicts, verdicts_rel: path.relative(API_DIR, verdicts), sha256: sha256(verdicts), delivery: checkedFile(step.delivery),
    site_file: step.site_file ? path.resolve(API_DIR, step.site_file) : null }, { confirm: o.confirmApprovals, by: `data release ${release}` });
}

// ------------------------------------------------------------------ checks
const PERSONAL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
export async function releaseChecks(db: Db, step: Step) {
  const q = async (sql: string, p: unknown[] = []) => (await db.query<any>(sql, p)).rows;
  const ai = `SELECT id FROM staff_users WHERE account_kind = 'ai_check'`;
  const checks: Record<string, unknown> = {};
  // 1. the AI-check account approved nothing outside a first release
  checks.ai_check_outside_first_release = {
    obs_records: (await q(`SELECT count(*)::int AS n FROM obs_records WHERE (approved_by_staff IN (${ai}) OR published_by_staff IN (${ai})) AND coalesce(approval_basis,'') <> 'first_release_ai_checked'`))[0].n,
    obs_records_with_run: (await q(`SELECT count(*)::int AS n FROM obs_records WHERE approval_basis = 'first_release_ai_checked' AND run_id IS NOT NULL`))[0].n,
    lpm_cells: (await q(`SELECT count(*)::int AS n FROM lpm_cells WHERE approved_by_staff IN (${ai}) AND coalesce(approval_basis,'') <> 'first_release_ai_checked'`))[0].n,
    lpm_cells_with_run: (await q(`SELECT count(*)::int AS n FROM lpm_cells WHERE approval_basis = 'first_release_ai_checked' AND run_id IS NOT NULL`))[0].n,
    lpm_threshold_values: (await q(`SELECT count(*)::int AS n FROM lpm_threshold_values WHERE approved_by_staff IN (${ai}) OR approval_basis = 'first_release_ai_checked'`))[0].n,
    monthly_approvals: (await q(`SELECT (SELECT count(*) FROM mu_dataset_approvals WHERE staff_id IN (${ai}))::int + (SELECT count(*) FROM mu_item_approvals WHERE staff_id IN (${ai}))::int AS n`))[0].n,
    // the AI-check account approves at most ONE news day (the first release), and only items whose program-check verdict is confirmed
    news_digest_days_outside_first_release: (await q(`SELECT count(DISTINCT i.day)::int - least(count(DISTINCT i.day), 1)::int AS n FROM news_digest_items i WHERE i.reviewed_by IN (SELECT name FROM staff_users WHERE account_kind = 'ai_check')`))[0].n,
    news_digest_items_without_confirmed_verdict: (await q(`SELECT count(*)::int AS n FROM news_digest_items i WHERE i.reviewed_by IN (SELECT name FROM staff_users WHERE account_kind = 'ai_check')
      AND NOT EXISTS (SELECT 1 FROM aip_verdicts v JOIN aip_verify_campaigns c ON c.id = v.campaign_id WHERE c.target_id = 'news' AND v.pid = 'news-digest:' || i.day::text || '/' || i.id::text AND v.verdict = 'confirmed')`))[0].n,
    intel_proposals: (await q(`SELECT count(*)::int AS n FROM intel_proposals WHERE reviewer IN (SELECT name FROM staff_users WHERE account_kind = 'ai_check')`))[0].n,
    // duties on the state (S3): the AI-check account approves first-release rows only, never a run item
    sd_rows: (await q(`SELECT (SELECT count(*) FROM sd_duties WHERE approved_by_staff IN (${ai}) AND (approval_basis <> 'first_release_ai_checked' OR run_id IS NOT NULL))
      + (SELECT count(*) FROM sd_delivery WHERE approved_by_staff IN (${ai}) AND (approval_basis <> 'first_release_ai_checked' OR run_id IS NOT NULL))
      + (SELECT count(*) FROM sd_duty_versions WHERE approved_by_staff IN (${ai}) AND change_kind <> 'first_coding')
      + (SELECT count(*) FROM sd_delivery_versions WHERE approved_by_staff IN (${ai}) AND change_kind <> 'first_record') AS n`))[0].n,
  };
  // 2. every AI-checked approval names verdicts that exist, are confirmed and are about that item
  const refs = async (table: string, pidExpr: string) => {
    const rows = await q(`SELECT id::text AS id, approval_ref, ${pidExpr} AS pid FROM ${table} WHERE approval_basis = 'first_release_ai_checked'`);
    let missing = 0, bad = 0;
    for (const r of rows) {
      const ids = /^aip_verdicts:([\d,]+)$/.exec(r.approval_ref ?? '')?.[1]?.split(',').map(Number) ?? [];
      if (!ids.length) { missing++; continue; }
      const vs = await q(`SELECT pid, verdict FROM aip_verdicts WHERE id = ANY($1::bigint[])`, [ids]);
      if (vs.length !== ids.length || vs.some((v: any) => v.verdict !== 'confirmed' || v.pid !== r.pid)) bad++;
    }
    return { approved: rows.length, without_verdict_ref: missing, ref_not_confirmed_or_other_item: bad };
  };
  checks.verdict_refs = { obs_records: await refs('obs_records', 'id'), lpm_cells: await refs('lpm_cells', `'lpm:' || law_id || '/' || provision_key`),
    sd_duties: await refs('sd_duties', `'sd:' || id`), sd_delivery: await refs('sd_delivery', `'sd_delivery:' || id`) };
  // 3. first releases closed after they happened
  checks.first_release = await q(`SELECT t.id, t.first_release_open, t.first_release_closed_at IS NOT NULL AS closed,
      CASE WHEN t.id = 'law-provision-matrix' THEN (SELECT count(*) FROM lpm_cells WHERE approval_basis = 'first_release_ai_checked')
           WHEN t.id = 'news' THEN (SELECT count(*) FROM news_digest_items WHERE reviewed_by IN (SELECT name FROM staff_users WHERE account_kind = 'ai_check'))
           WHEN t.id = 'state-duties' THEN (SELECT count(*) FROM sd_duties WHERE approval_basis = 'first_release_ai_checked') + (SELECT count(*) FROM sd_delivery WHERE approval_basis = 'first_release_ai_checked')
           ELSE (SELECT count(*) FROM obs_records o WHERE o.dataset = t.id AND o.approval_basis = 'first_release_ai_checked') END::int AS ai_checked
    FROM aip_targets t WHERE t.first_release_open OR t.first_release_closed_at IS NOT NULL ORDER BY t.id`);
  // 3b. the Provision Matrix's first release is per law (migration 363): closed after the law's approval run; an AI-checked
  //     cell of a law must have been approved while the law was open (before its closing)
  // 3c. S2: every published answer is in the ledger (the mirror), and the AI-check account approved first codings only
  if ((await q(`SELECT to_regclass('lpm_cell_versions') IS NOT NULL AS ok`))[0].ok) checks.ledger = (await q(`SELECT
      (SELECT count(*)::int FROM lpm_cells WHERE state = 'published') AS published_cells, (SELECT count(*)::int FROM lpm_cells_unmirrored()) AS published_cells_not_in_ledger,
      (SELECT ledger_mirror FROM lpm_settings WHERE id) AS mirror_on, (SELECT public_api_history FROM lpm_settings WHERE id) AS public_history_on,
      (SELECT count(*)::int FROM lpm_cell_versions WHERE state = 'published') AS published_versions,
      (SELECT count(*)::int FROM lpm_cell_versions WHERE approval_basis = 'first_release_ai_checked' AND change_kind <> 'first_coding') AS ai_checked_not_first_coding,
      (SELECT count(*)::int FROM lpm_cell_versions WHERE approved_by_staff IN (${ai}) AND approval_basis <> 'first_release_ai_checked') AS ai_check_outside_first_release`))[0];
  checks.law_first_release = await q(`SELECT l.id, l.scope_type, l.first_release_open, l.first_release_closed_by,
      (SELECT count(*)::int FROM lpm_cells c WHERE c.law_id = l.id AND c.approval_basis = 'first_release_ai_checked') AS ai_checked,
      (SELECT count(*)::int FROM lpm_cells c WHERE c.law_id = l.id AND c.approval_basis = 'first_release_ai_checked' AND c.approved_at > l.first_release_closed_at) AS ai_checked_after_closing,
      (SELECT count(*)::int FROM lpm_cells c WHERE c.law_id = l.id AND c.state = 'candidate') AS in_review
    FROM lpm_laws l ORDER BY l.scope_type, l.position, l.id`);
  // 4. nothing personal in the public exports (in-process requests to the public API, anonymous)
  checks.public_exports = await publicExportScan(db);
  // 5. row counts of the deterministic steps
  const e = step.expect ?? {};
  const cells = (await q(`SELECT count(*)::int AS n FROM lpm_cells`))[0].n, laws = (await q(`SELECT count(*)::int AS n FROM lpm_laws`))[0].n;
  const files = (await q(`SELECT DISTINCT regexp_replace(source_file, '^.*/', '') AS f FROM aip_verify_campaigns WHERE source_file IS NOT NULL`)).map((r: any) => r.f);
  const intake = (await q(`SELECT count(*)::int AS n FROM intel_proposals WHERE extras ? 'matrix_law'`))[0].n;
  checks.expect = { lpm_cells: { found: cells, min: e.lpm_cells_min, ok: cells >= (e.lpm_cells_min ?? 0) }, lpm_laws: { found: laws, min: e.lpm_laws_min, ok: laws >= (e.lpm_laws_min ?? 0) },
    verify_files: { missing: (e.verify_campaign_files ?? []).filter((f: string) => !files.includes(f)) }, intake_candidates: { found: intake, expected: e.intake_candidates, ok: intake >= (e.intake_candidates ?? 0) } };
  return checks;
}

/** Requests every public download anonymously and looks for e-mail addresses, staff names and internal review fields. */
export async function publicExportScan(db: Db, cfg?: import('../config.js').Config) {
  const { createApp } = await import('../app.js');
  const { loadConfig } = await import('../config.js');
  // Anonymous requests from a fresh documentation address each (TEST-NET-3), so the download rate limits do not hide a file.
  // downloadsOpen: the scan reads the files a signed-in reader gets (downloads need a free account since 8 Dec 2026).
  const app = createApp({ cfg: { ...(cfg ?? loadConfig()), trustProxy: true, downloadsOpen: true }, db, mail: async () => {}, captcha: async () => true, ai: null });
  let n = 0;
  const get = async (p: string) => { const r = await app.request(p, { headers: { 'x-forwarded-for': `203.0.113.${(n++ % 250) + 1}` } }); return { status: r.status, body: await r.text() }; };
  const staff = (await db.query<{ name: string }>(`SELECT DISTINCT name FROM staff_users WHERE coalesce(account_kind,'person') <> 'ai_check' AND name ~ '\\s'`)).rows.map((r) => r.name).filter((n) => n.length >= 6);
  const paths = ['/v1/law-provisions/matrix', '/v1/law-provisions/matrix.csv', '/v1/law-provisions/history.csv', '/v1/law-provisions/history.json', '/v1/law-provisions/text-versions.csv', '/v1/law-provisions/law-links.csv',
    '/v1/news/digest', '/v1/news/digests', '/v1/observatories',
    // duties on the state (S3): the open downloads and the deadline list (404 while switched off)
    '/v1/state-duties/duties.csv', '/v1/state-duties/delivery.csv', '/v1/state-duties/delivery-history.csv', '/v1/state-duties/searches.csv', '/v1/state-duties/deadlines', '/v1/state-duties/deadlines.ics'];
  const obs = JSON.parse((await get('/v1/observatories')).body || '{}');
  for (const o of obs.items ?? obs.observatories ?? obs ?? []) for (const t of o.trackers ?? []) if (t.view === 'table') for (const f of ['json', 'csv', 'datapackage']) paths.push(`/v1/observatories/${o.key}/trackers/${t.key}/data?format=${f}`);
  // every database download (CC BY 4.0; free with a reader account, owner decision 4 of 8 Dec 2026)
  const { OBSERVATORY_DEFS } = await import('../modules/datasets/index.js');
  for (const base of ['/v1/intel', '/v1/algorithms', '/v1/incidents', ...OBSERVATORY_DEFS.map((d) => d.apiPath)]) paths.push(`${base}/export.csv`, `${base}/export.json`);
  paths.push('/v1/intel/institutions/export.json');
  const found: { path: string; status: number; problem: string }[] = [];
  const notRead: Record<string, number> = {};
  let read = 0;
  for (const p of paths) {
    const r = await get(p);
    if (r.status !== 200) { notRead[p] = r.status; continue; }
    read++;
    const emails = hasEmail(r.body).filter((m) => !/\.(png|jpe?g|svg|gif|webp)$/i.test(m));
    if (emails.length) found.push({ path: p, status: r.status, problem: `e-mail-like strings: ${emails.slice(0, 5).join(', ')}` });
    const names = staff.filter((n) => r.body.includes(n));
    if (names.length) found.push({ path: p, status: r.status, problem: `staff names: ${names.slice(0, 5).join(', ')}` });
    for (const k of ['review_note', 'editor_notes', 'reviewer', 'approved_by_staff', 'password', 'totp']) if (r.body.includes(`"${k}"`) || new RegExp(`(^|,)${k}(,|$)`, 'm').test(r.body)) found.push({ path: p, status: r.status, problem: `internal field ${k}` });
  }
  return { paths: paths.length, read_200: read, not_read: notRead, problems: found };
}

// ------------------------------------------------------------------ S2: the history files of the release (package P3)
/** history.csv, text-versions.csv and law-links.csv exactly as the public API serves them (public laws, published
 *  versions, no names), with their sha256; nothing when the public history is off (content rule 1). */
async function historyExport(db: Db, dir: string) {
  const H = await import('../routes/law-provisions-history.js');
  if (!(await H.publicHistoryOn(db))) return { skipped: 'the public history is off (lpm_settings.public_api_history): no history file is released' };
  fs.mkdirSync(dir, { recursive: true });
  const rows = await H.publicHistory(db), tvs = await H.publicTextVersions(db), links = await H.publicLawLinks(db);
  const files = [['ai-law-provisions-history.csv', H.historyCsv(rows)], ['ai-law-provisions-text-versions.csv', H.textVersionsCsv(tvs)], ['ai-law-provisions-law-links.csv', H.lawLinksCsv(links)]] as const;
  const staff = (await db.query<{ name: string }>(`SELECT name FROM staff_users WHERE coalesce(account_kind,'person') <> 'ai_check' AND name ~ '\\s'`)).rows.map((r) => r.name).filter((n) => n.length >= 6);
  return { dir, versions: rows.length, text_versions: tvs.length, links: links.length, by_kind: rows.reduce((m: Record<string, number>, r: any) => ({ ...m, [r.change_kind]: (m[r.change_kind] ?? 0) + 1 }), {}),
    files: files.map(([name, body]) => { const f = path.join(dir, name); fs.writeFileSync(f, body);
      return { file: name, bytes: Buffer.byteLength(body), sha256: sha256(f), staff_names: staff.filter((n) => body.includes(n)), emails: [...new Set(body.match(PERSONAL) ?? [])].slice(0, 5) }; }) };
}

// ------------------------------------------------------------------ review-preview files (never production)
/** The two review-preview files the preview builds read (docs/OBSERVATORIES.md §21, docs/NEWS-DIGEST.md), scanned for
 *  anything personal: they are baked into published preview pages. */
async function previewExports(db: Db, dir: string) {
  const { buildPreview } = await import('./observatories-preview-export.js');
  const { previewDigest } = await import('../news/digest.js');
  fs.mkdirSync(dir, { recursive: true });
  const obs = scrubContactDeep(await buildPreview(db));   // no contact data in a published preview either
  const obsFile = path.join(dir, 'observatories-preview.json');
  fs.writeFileSync(obsFile, JSON.stringify(obs));
  const d = scrubContactDeep(await previewDigest(db, null));
  const newsFile = path.join(dir, 'news-digest-preview.json');
  if (d) fs.writeFileSync(newsFile, JSON.stringify({ ...d, generated_at: new Date().toISOString(), label: 'Review preview — selected by the rules, not yet approved or published' }));
  const staff = (await db.query<{ name: string; email: string }>(`SELECT name, email FROM staff_users WHERE coalesce(account_kind,'person') <> 'ai_check'`)).rows;
  const scan = (f: string) => {
    if (!fs.existsSync(f)) return { file: f, missing: true };
    const body = fs.readFileSync(f, 'utf8');
    const emails = [...new Set(body.match(PERSONAL) ?? [])];
    const names = staff.filter((x) => x.name.length >= 6 && /\s/.test(x.name) && body.includes(x.name)).map((x) => x.name);
    const internal = ['review_note', 'editor_notes', 'approved_by_staff', 'published_by_staff', 'password_hash'].filter((k) => body.includes(`"${k}"`));
    return { file: f, kb: Math.round(fs.statSync(f).size / 1024), emails: emails.slice(0, 10), staff_names: names, internal_fields: internal, sha256: sha256(f) };
  };
  return { observatories: Object.keys(obs.observatories), news_day: d?.day ?? null, news_items: d?.items?.length ?? 0, files: [scan(obsFile), scan(newsFile)] };
}

// ------------------------------------------------------------------ the runner
export async function applyRelease(db: Db, manifest: Manifest, o: RunOptions) {
  const log = o.log ?? ((s: string) => console.error(s));
  const results: { id: string; kind: string; status: 'done' | 'skipped' | 'failed'; ms: number; result?: unknown; error?: string }[] = [];
  for (const step of manifest.steps) {
    if (o.only && !o.only.includes(step.id)) continue;
    if (step.live && !o.live) { results.push({ id: step.id, kind: step.kind, status: 'skipped', ms: 0, result: 'live step skipped (--no-live)' }); continue; }
    const t0 = Date.now();
    log(`[data-release ${manifest.release}] ${step.id} …`);
    try {
      let result: unknown;
      switch (step.kind) {
        case 'migrate': { const { migrate } = await import('../migrate.js'); await migrate(db); result = (await db.query(`SELECT max(version) AS head, count(*)::int AS applied FROM schema_migrations`)).rows[0]; break; }
        case 'provisions-import': result = await provisionsImport(db, step); break;
        case 'intake-candidates': result = await intakeCandidates(db, step, manifest.release); break;
        case 'sources-sync': { const { runSourcesSync } = await import('./sources-sync.js'); result = await runSourcesSync(db, `data release ${manifest.release}`); break; }
        case 'observatories-collect': result = await observatoriesCollect(db); break;
        case 'observatories-backfill': result = await observatoriesBackfill(db); break;
        case 'news-digest': result = await newsDigest(db); break;
        case 'verification-import': result = await verificationImport(db, step); break;
        case 'first-release-matrix': result = await firstReleaseMatrix(db, step, o); break;
        case 'first-release-trackers': result = await firstReleaseTrackers(db, step, o); break;
        case 'close-first-release': result = await closeFirstReleases(db, step, o); break;
        case 'news-first-release': { const { newsFirstRelease } = await import('./news-first-release.js'); result = await newsFirstRelease(db, { confirm: o.confirmApprovals }); break; }
        case 'accuracy-corrections': { const { applyAccuracyCorrections } = await import('./accuracy-corrections.js'); result = await applyAccuracyCorrections(db, step as any, { file: dataPath(step.file) }); break; }
        // corrections of a law's legal standing (released matrix texts and notes, Law & Standards records); before text-versions-backfill
        case 'standing-corrections': { const { applyStandingCorrections } = await import('./standing-corrections.js'); result = await applyStandingCorrections(db, step as any, { file: dataPath(step.file) }); break; }
        // S2 (migration 368) and S3 (migration 370): the hand-checked seed files are read here, at data-release time, never in SQL.
        case 'text-versions-backfill': {
          if (step.file && step.sha256 && sha256(dataPath(step.file)) !== step.sha256) throw new Error(`${step.file} differs from the manifest (sha256)`);
          const { backfillTextVersions } = await import('./law-text-versions-backfill.js'); result = await backfillTextVersions(db, { seedFile: step.file ? dataPath(step.file) : undefined, by: `data release ${manifest.release}` }); break; }
        // S2 (package P1): back-coded earlier texts as candidates; with --confirm-approvals approved on the AI-checked basis (decision D1), then the public history switch
        case 'text-versions-import': { const { runTextVersionsImport } = await import('./law-text-version-import.js'); result = await runTextVersionsImport(db, step as any, { confirm: o.confirmApprovals, resolve: dataPath, release: manifest.release }); break; }
        // S2 (package P3): the history files of the release (history.csv, text-versions.csv, law-links.csv), as the public API serves them
        case 'text-versions-history-export': result = await historyExport(db, o.previewDir ?? path.resolve(step.dir ?? 'preview')); break;
        case 'state-duties-search-places': { const { seedSearchPlaces } = await import('./state-duties-seed.js'); result = await seedSearchPlaces(db, { file: step.file ? dataPath(step.file) : undefined, by: `data release ${manifest.release}` }); break; }
        // S3 duties on the state (package P7): the coded release, then its first release (api/src/jobs/state-duties-release.ts)
        case 'state-duties-import': result = await stateDutiesImportStep(db, step, manifest.release); break;
        case 'state-duties-first-release': result = await stateDutiesFirstReleaseStep(db, step, o, manifest.release); break;
        case 'checks': result = await releaseChecks(db, step); break;
        case 'preview-exports': result = await previewExports(db, o.previewDir ?? path.resolve(step.dir ?? 'preview')); break;
        default: throw new Error(`unknown step kind ${step.kind}`);
      }
      results.push({ id: step.id, kind: step.kind, status: 'done', ms: Date.now() - t0, result });
      await db.query(`INSERT INTO admin_audit (actor_id, actor_name, action, target, detail) VALUES (NULL, $1, $2, $3, $4::jsonb)`,
        [`data release ${manifest.release}`, `Data release ${manifest.release}: step ${step.id}${['first-release-matrix', 'first-release-trackers', 'close-first-release', 'news-first-release', 'state-duties-first-release', 'text-versions-import'].includes(step.kind) && !o.confirmApprovals ? ' (dry run)' : ''}`, step.kind,
          JSON.stringify({ manifest_version: manifest.manifest_version, live: o.live, confirm_approvals: o.confirmApprovals, ms: Date.now() - t0, summary: JSON.stringify(result).slice(0, 4000) })]);
    } catch (e) {
      results.push({ id: step.id, kind: step.kind, status: 'failed', ms: Date.now() - t0, error: (e as Error).stack?.slice(0, 2000) ?? String(e) });
      log(`[data-release] ${step.id} FAILED: ${(e as Error).message}`);
      if (!step.continue_on_error) break;
    }
  }
  return { release: manifest.release, manifest_version: manifest.manifest_version, at: new Date().toISOString(), live: o.live, confirm_approvals: o.confirmApprovals, steps: results };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.env.AI_ENABLED = '0';   // no step calls an AI provider; this makes sure nothing could
  const args = process.argv.slice(2);
  const arg = (n: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
  const file = arg('apply');
  if (!file) { console.error('usage: data:release -- --apply <manifest.json> [--no-live] [--confirm-approvals] [--only <step,...>] [--report <file.json>] [--preview-dir <dir>]'); process.exit(2); }
  const manifest = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) as Manifest;
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  await import('../modules/datasets/index.js');
  const db = await openDb(loadConfig().databaseUrl);
  let code = 0;
  try {
    const r = await applyRelease(db, manifest, { live: !args.includes('--no-live'), confirmApprovals: args.includes('--confirm-approvals'), only: arg('only')?.split(',') ?? null,
      previewDir: arg('preview-dir') ? path.resolve(arg('preview-dir')!) : undefined });
    const out = JSON.stringify(r, null, 1);
    if (arg('report')) { fs.writeFileSync(arg('report')!, out); console.log(`report: ${arg('report')}`); } else console.log(out);
    for (const s of r.steps) console.log(`${s.status.padEnd(7)} ${s.id} (${Math.round(s.ms / 1000)} s)`);
    if (r.steps.some((s) => s.status === 'failed')) code = 1;
  } finally { await db.close(); }
  process.exit(code);
}
