// AI Law Provision Matrix — DETECTION of a changed text and the RE-CODE QUEUE (S2; docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md
// §2.6). Package P2 (the stub of P0 filled); jobs/provision-matrix-text-watch.ts (runTextWatch, runTextQueue) calls them. The admin router (P4) calls listSignals / openTask / decideTask.
//
// What the database already keeps (migration 367): lpm_text_signals is append-only (only task_id may be set, once); one
// open lpm_recode_tasks row per law (partial unique index lpm_recode_tasks_one_open); 'no_text_change' needs the person,
// the time and the reason; no row is deleted. No AI anywhere in this file; modules/changes is read in SQL only (rule R4).
import type { Db } from '../../../db.js';
import crypto from 'node:crypto';
import { createHttpClient, type Fetcher } from '../../../core/http.js';
import { LpmError, type Actor } from './store.js';
import { registerTextVersion, textFiles, type TextVersionInput } from './text-versions.js';

export const SIGNAL_KINDS = ['document_changed', 'file_hash_changed', 'record_changed', 'relationship_added', 'scheduled_change', 'amendment_check_due', 'manual'] as const;
export type SignalKind = (typeof SIGNAL_KINDS)[number];
export const TASK_STATUSES = ['open', 'no_text_change', 'text_confirmed', 'awaiting_coding', 'coded', 'in_review', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
/** "all" | "dates_only" | a list of provision keys. */
export type TaskScope = 'all' | 'dates_only' | string[];

export interface SignalRow { id: string; law_id: string; text_version_id: string | null; kind: SignalKind; detail: string | null; evidence: Record<string, unknown>; detected_at: string; run_id: string | null; task_id: string | null }
export interface TaskRow { id: string; law_id: string; from_text_version_id: string | null; to_text_version_id: string | null; status: TaskStatus; scope: TaskScope;
  decided_by_name: string | null; decided_at: string | null; decision_note: string | null; run_id: string | null; created_at: string; updated_at: string }
export interface WatchCounts { current_texts: number; signals: number; file_hash_changed: number; scheduled_change: number; amendment_check_due: number; record_changed: number; relationship_added: number; unreachable: number }

const sha = (s: string | Buffer) => crypto.createHash('sha256').update(s).digest('hex');
/** "Normalise as at saving": a saved text is the words of the official text, so a fetched page is compared by its words —
 *  tags, scripts and styles removed, entities of spacing read as spaces, whitespace collapsed (NFKC). A PDF or other
 *  binary answer is compared by its bytes. */
export function normaliseText(body: Buffer, mime = ''): string {
  if (/pdf|octet-stream|zip|msword|officedocument/i.test(mime)) return body.toString('base64');
  let t = body.toString('utf8');
  if (/html|xml/i.test(mime) || /^\s*</.test(t)) t = t.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
  return t.normalize('NFKC').replace(/\s+/g, ' ').trim();
}
const SIG_COLS = `id::text AS id, law_id, text_version_id, kind, detail, evidence, detected_at, run_id::text AS run_id, task_id::text AS task_id`;
const TASK_COLS = `id::text AS id, law_id, from_text_version_id, to_text_version_id, status, scope, decided_by_name, decided_at, decision_note, run_id::text AS run_id, created_at, updated_at`;
const FREQ_DAYS: Record<string, number> = { weekly: 7, monthly: 31, quarterly: 92, half_yearly: 183, yearly: 366, annual: 366 };

/** One signal per law, kind and run at most (idempotent within a run). Returns the new row, or null when there was one. */
async function signal(db: Pick<Db, 'query'>, s: { law_id: string; text_version_id: string | null; kind: SignalKind; detail: string; evidence: Record<string, unknown>; run_id: number | null }): Promise<SignalRow | null> {
  if (s.run_id != null && (await db.query(`SELECT 1 FROM lpm_text_signals WHERE law_id = $1 AND kind = $2 AND run_id = $3`, [s.law_id, s.kind, s.run_id])).rows.length) return null;
  return (await db.query<SignalRow>(`INSERT INTO lpm_text_signals (law_id, text_version_id, kind, detail, evidence, run_id) VALUES ($1,$2,$3,$4,$5::jsonb,$6) RETURNING ${SIG_COLS}`,
    [s.law_id, s.text_version_id, s.kind, s.detail, JSON.stringify(s.evidence), s.run_id])).rows[0] ?? null;
}

/**
 * Phase 2 (after law-recheck): for every CURRENT text version — fetch source_url, normalise as at saving, compare the
 * sha256 with lpm_text_files (file_hash_changed: a signal, not a conclusion); next_change_on <= today (scheduled_change);
 * amendment check not completed or older than the target's interval (amendment_check_due); the re-check flags of
 * migration 342 (record_changed / relationship_added). One signal per law, kind and run at most (idempotent).
 * A fetched text whose hash was already signalled for that text version (and a person decided it) is not signalled again:
 * a page that only changed its layout is dismissed once, with its reason.
 */
export async function watchTexts(db: Db, o: { runId: number; fetcher?: Fetcher; now: Date }): Promise<{ counts: WatchCounts; signals: SignalRow[]; errors: string[] }> {
  const today = o.now.toISOString().slice(0, 10);
  const texts = (await db.query<{ id: string; law_id: string; source_url: string; next_change_on: string | null; next_change_note: string | null; next_change_url: string | null;
    amendment_check_on: string | null; amendment_check_result: string | null; recheck_reason: string | null; recheck_at: string | null; flagged: number }>(`SELECT t.id, t.law_id, t.source_url, t.next_change_on, t.next_change_note, t.next_change_url,
      to_char(t.amendment_check_on, 'YYYY-MM-DD') AS amendment_check_on, t.amendment_check_result, l.recheck_reason, l.recheck_at,
      (SELECT count(*)::int FROM lpm_cells c WHERE c.law_id = l.id AND c.recheck) AS flagged
    FROM lpm_text_versions t JOIN lpm_laws l ON l.id = t.law_id WHERE t.is_current AND l.matrix_role = 'current' ORDER BY l.position, l.id`)).rows;
  const freq = (await db.query<{ f: string | null }>(`SELECT default_frequency AS f FROM aip_targets WHERE id = 'law-text-versions'`)).rows[0]?.f ?? 'monthly';
  const interval = FREQ_DAYS[freq] ?? 31;
  const counts: WatchCounts = { current_texts: texts.length, signals: 0, file_hash_changed: 0, scheduled_change: 0, amendment_check_due: 0, record_changed: 0, relationship_added: 0, unreachable: 0 };
  const signals: SignalRow[] = [], errors: string[] = [];
  const add = (r: SignalRow | null) => { if (r) { signals.push(r); counts.signals++; (counts as any)[r.kind] = ((counts as any)[r.kind] ?? 0) + 1; } };
  const http = createHttpClient({ purpose: 'hub', fetcher: o.fetcher, timeoutMs: 30_000, maxBytes: 25_000_000, gapMs: o.fetcher ? 0 : undefined });
  for (const t of texts) {
    // 1. the official text as published now, against the saved copy
    try {
      const res = await http.request(t.source_url, { accept: 'text/html,application/xhtml+xml,text/plain,application/pdf;q=0.9,*/*;q=0.5' });
      if (!res.ok) { counts.unreachable++; errors.push(`${t.id}: the official address answered ${res.status}`); }
      else {
        const now = sha(normaliseText(res.body, res.mime));
        let saved: { name: string; sha256: string; normalised: string }[] = [];
        try { saved = (await textFiles(db, t.id)).map((f) => ({ name: f.file_name, sha256: f.sha256, normalised: sha(normaliseText(Buffer.from(f.text, 'utf8'), 'text/plain')) })); }
        catch (e) { errors.push(`${t.id}: ${(e as Error).message}`); }
        const seen = (await db.query(`SELECT 1 FROM lpm_text_signals WHERE text_version_id = $1 AND kind = 'file_hash_changed' AND evidence->>'new_sha256' = $2`, [t.id, now])).rows.length > 0;
        if (!saved.some((f) => f.normalised === now) && !seen)
          add(await signal(db, { law_id: t.law_id, text_version_id: t.id, kind: 'file_hash_changed', run_id: o.runId,
            detail: saved.length ? 'The official text as published now does not match the saved text word for word (a signal, not a conclusion: pages change their layout).' : 'No saved text to compare with: the official text as published now was recorded for the next comparison.',
            evidence: { url: t.source_url, final_url: res.finalUrl, mime: res.mime, bytes: res.bytes, new_sha256: now, saved: saved.map((f) => ({ file: f.name, sha256: f.sha256, normalised_sha256: f.normalised })), retrieved_at: res.retrievedAt.toISOString() } }));
      }
    } catch (e) { counts.unreachable++; errors.push(`${t.id}: ${(e as Error).message}`); }
    // 2. a change of the text already enacted, due now
    if (t.next_change_on && t.next_change_on.slice(0, 10) <= today.slice(0, t.next_change_on.length))
      add(await signal(db, { law_id: t.law_id, text_version_id: t.id, kind: 'scheduled_change', run_id: o.runId, detail: `A change of the text enacted earlier applies from ${t.next_change_on}.${t.next_change_note ? ` ${t.next_change_note}` : ''}`,
        evidence: { next_change_on: t.next_change_on, note: t.next_change_note, url: t.next_change_url } }));
    // 3. the amendment check
    const stale = t.amendment_check_on ? (Date.parse(today) - Date.parse(t.amendment_check_on)) / 86_400_000 > interval : true;
    if (t.amendment_check_result !== 'complete' || stale)
      add(await signal(db, { law_id: t.law_id, text_version_id: t.id, kind: 'amendment_check_due', run_id: o.runId,
        detail: t.amendment_check_result !== 'complete' ? 'The check for amending acts of this text is not completed.' : `The last check for amending acts (${t.amendment_check_on}) is older than ${interval} days.`,
        evidence: { amendment_check_on: t.amendment_check_on, amendment_check_result: t.amendment_check_result, interval_days: interval } }));
    // 4. the flags migration 342 already sets (the Law & Standards record changed, or a relationship was added)
    if (t.recheck_reason || t.flagged > 0) {
      const rel = /relationship|amends|replaces|supersedes|updates/i.test(t.recheck_reason ?? '');
      add(await signal(db, { law_id: t.law_id, text_version_id: t.id, kind: rel ? 'relationship_added' : 'record_changed', run_id: o.runId, detail: t.recheck_reason ?? `${t.flagged} answer(s) flagged for re-check.`,
        evidence: { recheck_reason: t.recheck_reason, recheck_at: t.recheck_at, cells_flagged: t.flagged } }));
    }
  }
  return { counts, signals, errors };
}

/** Phase 4 (after change-detect): document_changed signals from chg_changes of the chg_watches registered for current texts. */
export async function signalsFromChanges(db: Db, o: { runId: number; now: Date }): Promise<SignalRow[]> {
  // read in SQL only (rule R4): a change of the document at a current text's address that no signal names yet
  const rows = (await db.query<{ law_id: string; text_version_id: string; change_id: string; kind: string; detected_at: string; stats: unknown; url: string }>(`SELECT t.law_id, t.id AS text_version_id, ch.id::text AS change_id,
      ch.kind, ch.detected_at, ch.stats, d.url FROM lpm_text_versions t JOIN lpm_laws l ON l.id = t.law_id JOIN doc_documents d ON d.url_key = aip_url_key(t.source_url)
      JOIN chg_changes ch ON ch.document_id = d.id WHERE t.is_current AND l.matrix_role = 'current' AND ch.detected_at <= $1::timestamptz AND ch.detected_at >= coalesce(t.coded_on::timestamptz, t.retrieved_at)
        AND NOT EXISTS (SELECT 1 FROM lpm_text_signals s WHERE s.text_version_id = t.id AND s.kind = 'document_changed' AND s.evidence->'change_ids' ? ch.id::text)
      ORDER BY t.law_id, ch.id`, [o.now.toISOString()])).rows;
  const byText = new Map<string, typeof rows>();
  for (const r of rows) byText.set(r.text_version_id, [...(byText.get(r.text_version_id) ?? []), r]);
  const out: SignalRow[] = [];
  for (const [tv, list] of byText) {
    const r = await signal(db, { law_id: list[0]!.law_id, text_version_id: tv, kind: 'document_changed', run_id: o.runId,
      detail: `Change detection saw ${list.length} change(s) of the document at the official address (${list.map((x) => x.kind).join(', ')}).`,
      evidence: { change_ids: list.map((x) => x.change_id), url: list[0]!.url, changes: list.map((x) => ({ id: x.change_id, kind: x.kind, detected_at: x.detected_at, stats: x.stats })) } });
    if (r) out.push(r);
  }
  return out;
}

/** Each current text version registers (once) a chg_watches row for its source address, so change detection watches it.
 *  The watch is kept under the law's Law & Standards record (the subjects change detection knows), role "official_url"
 *  when it is the record's own address, otherwise "claim_source" (the address the matrix's answers rest on). */
export async function registerTextWatches(db: Db): Promise<{ added: number }> {
  const r = await db.query(`INSERT INTO chg_watches (subject_type, subject_id, url, url_key, role)
    SELECT DISTINCT 'intel_records', l.record_id::text, t.source_url, aip_url_key(t.source_url), CASE WHEN aip_url_key(coalesce(r.official_url, '')) = aip_url_key(t.source_url) THEN 'official_url' ELSE 'claim_source' END
      FROM lpm_text_versions t JOIN lpm_laws l ON l.id = t.law_id JOIN intel_records r ON r.id = l.record_id WHERE t.is_current AND l.matrix_role = 'current'
    ON CONFLICT (subject_type, subject_id, url_key) DO UPDATE SET active = true WHERE NOT chg_watches.active RETURNING id`);
  return { added: r.rows.length };
}

/** Every law with a signal not yet attached to a task gets, or keeps, its ONE open task; the signals are attached to it. */
export async function queueTasks(db: Db, o: { runId: number }): Promise<{ laws_with_signals: number; tasks_opened: number; tasks_kept: number }> {
  const laws = (await db.query<{ law_id: string }>(`SELECT DISTINCT law_id FROM lpm_text_signals WHERE task_id IS NULL ORDER BY law_id`)).rows.map((r) => r.law_id);
  let opened = 0, kept = 0;
  for (const law of laws) {
    await db.transaction(async (tx) => {
      let task = (await tx.query<{ id: string }>(`SELECT id::text AS id FROM lpm_recode_tasks WHERE law_id = $1 AND status NOT IN ('no_text_change','done') FOR UPDATE`, [law])).rows[0]?.id;
      if (task) kept++;
      else {
        task = (await tx.query<{ id: string }>(`INSERT INTO lpm_recode_tasks (law_id, from_text_version_id, status, run_id) VALUES ($1, (SELECT id FROM lpm_text_versions WHERE law_id = $1 AND is_current), 'open', $2) RETURNING id::text AS id`,
          [law, o.runId])).rows[0]!.id;
        opened++;
      }
      await tx.query(`UPDATE lpm_text_signals SET task_id = $2::bigint WHERE law_id = $1 AND task_id IS NULL`, [law, task]);
    });
  }
  return { laws_with_signals: laws.length, tasks_opened: opened, tasks_kept: kept };
}

const SCOPE = (s: TaskScope) => (s === 'all' || s === 'dates_only' || (Array.isArray(s) && s.every((x) => typeof x === 'string' && /^[a-z][a-z0-9_]{2,40}$/.test(x))) ? s : null);
async function taskRow(db: Pick<Db, 'query'>, id: string): Promise<TaskRow> {
  const t = (await db.query<TaskRow>(`SELECT ${TASK_COLS} FROM lpm_recode_tasks WHERE id = $1::bigint`, [id])).rows[0];
  if (!t) throw new LpmError('not_found', 'No such re-code task.', 404);
  return t;
}

/** A person adds a signal by hand (kind 'manual') and opens or keeps the law's task. */
export async function openTask(db: Db, lawId: string, detail: string, actor: Actor, scope: TaskScope = 'all'): Promise<TaskRow> {
  if (actor.kind !== 'person' || !actor.staffId) throw new LpmError('person_required', 'Only a signed-in person opens a re-code task.', 403);
  const why = String(detail ?? '').trim();
  if (why.length < 5) throw new LpmError('reason_required', 'Say what was noticed (at least a few words).');
  if (!SCOPE(scope)) throw new LpmError('invalid', 'scope is "all", "dates_only" or a list of question keys.');
  const id = await db.transaction(async (tx) => {
    const law = (await tx.query<{ id: string; tv: string | null }>(`SELECT l.id, (SELECT t.id FROM lpm_text_versions t WHERE t.law_id = l.id AND t.is_current) AS tv FROM lpm_laws l WHERE l.id = $1`, [lawId])).rows[0];
    if (!law) throw new LpmError('not_found', 'No such law in the matrix.', 404);
    let task = (await tx.query<{ id: string }>(`SELECT id::text AS id FROM lpm_recode_tasks WHERE law_id = $1 AND status NOT IN ('no_text_change','done') FOR UPDATE`, [lawId])).rows[0]?.id;
    if (!task) task = (await tx.query<{ id: string }>(`INSERT INTO lpm_recode_tasks (law_id, from_text_version_id, status, scope) VALUES ($1,$2,'open',$3::jsonb) RETURNING id::text AS id`, [lawId, law.tv, JSON.stringify(scope)])).rows[0]!.id;
    await tx.query(`INSERT INTO lpm_text_signals (law_id, text_version_id, kind, detail, evidence, task_id) VALUES ($1,$2,'manual',$3,$4::jsonb,$5::bigint)`, [lawId, law.tv, why, JSON.stringify({ by: actor.name }), task]);
    return task;
  });
  return taskRow(db, id);
}

/**
 * A person decides a task: 'no_text_change' (reason required: e.g. layout only) closes it; 'new_text_version' registers
 * the text (text-versions.ts registerTextVersion, stage 'amended' with its amending act) and moves the task to
 * 'awaiting_coding' (AI off) — the importer (jobs/law-text-version-import.ts) then brings the candidates.
 */
export async function decideTask(db: Db, taskId: string, d: { decision: 'no_text_change'; reason: string } | { decision: 'new_text_version'; text: TextVersionInput; scope?: TaskScope; reason?: string }, actor: Actor): Promise<TaskRow> {
  if (actor.kind !== 'person' || !actor.staffId) throw new LpmError('person_required', 'Only a signed-in person decides a re-code task.', 403);
  if (!/^\d+$/.test(String(taskId))) throw new LpmError('not_found', 'No such re-code task.', 404);
  const t = await taskRow(db, taskId);
  if (t.status === 'no_text_change' || t.status === 'done') throw new LpmError('invalid', `The task is closed (${t.status}).`, 409);
  if (d?.decision === 'no_text_change') {
    const why = String(d.reason ?? '').trim();
    if (why.length < 5) throw new LpmError('reason_required', 'Say why the text did not change (for example: only the page layout changed).');
    await db.query(`UPDATE lpm_recode_tasks SET status = 'no_text_change', decided_by_staff = $2::uuid, decided_by_name = $3, decided_at = now(), decision_note = $4, updated_at = now() WHERE id = $1::bigint`, [taskId, actor.staffId, actor.name, why]);
    return taskRow(db, taskId);
  }
  if (d?.decision !== 'new_text_version') throw new LpmError('invalid', 'decision is no_text_change or new_text_version.');
  const scope = d.scope ?? 'all';
  if (!SCOPE(scope)) throw new LpmError('invalid', 'scope is "all", "dates_only" or a list of question keys.');
  if (d.text?.law_id && d.text.law_id !== t.law_id) throw new LpmError('invalid', 'The new text belongs to the task\'s law.');
  const tv = await registerTextVersion(db, { ...d.text, law_id: t.law_id, stage: d.text?.stage ?? 'amended' }, actor);
  await db.query(`UPDATE lpm_recode_tasks SET status = 'awaiting_coding', to_text_version_id = $2, scope = $3::jsonb, decided_by_staff = $4::uuid, decided_by_name = $5, decided_at = now(),
      decision_note = NULLIF($6, ''), updated_at = now() WHERE id = $1::bigint`, [taskId, tv.id, JSON.stringify(scope), actor.staffId, actor.name, String(d.reason ?? '').trim()]);
  return taskRow(db, taskId);
}

export async function listSignals(db: Db, f: { lawId?: string; open?: boolean } = {}): Promise<{ signals: SignalRow[]; tasks: TaskRow[] }> {
  const p: unknown[] = [];
  let ws = 'TRUE', wt = 'TRUE';
  if (f.lawId) { p.push(f.lawId); ws += ` AND s.law_id = $${p.length}`; wt += ` AND law_id = $${p.length}`; }
  if (f.open) { ws += ` AND (s.task_id IS NULL OR EXISTS (SELECT 1 FROM lpm_recode_tasks t WHERE t.id = s.task_id AND t.status NOT IN ('no_text_change','done')))`; wt += ` AND status NOT IN ('no_text_change','done')`; }
  const signals = (await db.query<SignalRow>(`SELECT ${SIG_COLS.split(', ').map((c) => `s.${c}`).join(', ')} FROM lpm_text_signals s WHERE ${ws} ORDER BY s.detected_at DESC, s.id DESC LIMIT 500`, p)).rows;
  const tasks = (await db.query<TaskRow>(`SELECT ${TASK_COLS} FROM lpm_recode_tasks WHERE ${wt} ORDER BY (status IN ('no_text_change','done')), updated_at DESC LIMIT 300`, p)).rows;
  return { signals, tasks };
}
