// Admin: AI Law Provision Matrix — text versions, the text watch and the review of answer versions (S2;
// docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §2.9). Mounted at /admin/api/law-provisions/versions behind the
// Law & Standards area ('hub'; admin/routes.ts and the /law-provisions row of admin/permissions.ts already cover the
// prefix: GET = hub:view, everything else = hub:edit). Package P4 (the stub of P0 filled).
//
//   GET  /signals                        laws with signals, the signal list with its evidence, task status, public_history (the switch)
//   GET  /tasks        POST /tasks       the re-code queue; open a task by hand (kind 'manual')
//   POST /tasks/:id/decide               { decision: 'no_text_change' | 'new_text_version', reason?, … }
//   GET  /text-versions  POST /text-versions      per law, the list; register a new text version
//   POST /text-versions/:id/files        upload or fetch the saved text
//   GET  /queue                          candidate versions grouped by task and by run
//   GET  /diff?law=&from=&to=            the published answer on the old text beside the candidate on the new text
//   POST /decide                         { ids, decision: 'approve' | 'reject' | 'withdraw', reason?, correction? }
//   GET  /timeline?law=&provision=       every version of one answer, all states (admin: names are shown here only)
//   POST /import-text-version            administrators (isAdminRole): load coded answers of a text version as candidates
//   PUT  /public-api-history             { on } — Super Administrator only (staff.superAdmin), like PUT /law-provisions/public-api
// A person's approval only: the AI-check account has no session and is refused by the database for everything but a
// first coding (migration 367).
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, isAdminRole, type AdminEnv } from './auth.js';
import { LpmError, type Actor } from '../modules/datasets/law-provisions/store.js';
import { cellTimeline, decideVersions, diffClass, publishVersion } from '../modules/datasets/law-provisions/versions.js';
import { addTextFile, lawTextVersions, registerTextVersion, textFiles, textVersion } from '../modules/datasets/law-provisions/text-versions.js';
import { decideTask, listSignals, openTask } from '../modules/datasets/law-provisions/signals.js';
import { citedSpans, norm, segment, type TextStyle } from '../modules/datasets/law-provisions/quote-check.js';
import { CURRENT_CODEBOOK } from '../modules/datasets/law-provisions/codebook.js';
import { importTextVersion, type TextVersionCoding } from '../jobs/law-text-version-import.js';

export const VERSIONS_ADMIN_ROUTES: readonly (readonly ['get' | 'post' | 'put', string])[] = [
  ['get', '/signals'], ['get', '/tasks'], ['post', '/tasks'], ['post', '/tasks/:id/decide'], ['get', '/text-versions'], ['post', '/text-versions'], ['post', '/text-versions/:id/files'],
  ['get', '/queue'], ['get', '/diff'], ['post', '/decide'], ['post', '/import-text-version'], ['put', '/public-api-history'], ['get', '/timeline'],
];

/** A seeded random sample (the same sample for the same seed: a reviewer can say which five were read). */
export function seededSample<T>(xs: T[], n: number, seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const rnd = () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a.slice(0, n);
}

/** The cited article of a saved text with the quotation marked: the reviewer reads the answer in place (the same cutting as quote-check.ts). */
function inPlace(files: { file_name: string; text: string }[], style: string | null, articles: string | null, quote: string | null) {
  if (!style || !files.length || !articles) return null;
  try {
    const spans = files.flatMap((f) => segment(style as TextStyle, f.text, f.file_name));
    const ids = citedSpans(style as TextStyle, articles, spans.map((x) => x.id));
    const hit = spans.filter((x) => ids.includes(x.id));
    if (!hit.length) return { spans: [], found: false };
    const q = quote ? norm(quote) : null;
    return { spans: hit.slice(0, 3).map((x) => ({ id: x.id, text: x.text.length > 6000 ? `${x.text.slice(0, 6000)}…` : x.text })), found: q ? hit.some((x) => norm(x.text).includes(q)) : null };
  } catch { return null; }
}

export function lawProvisionVersionsAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const actorOf = (c: any): Actor => { const s = c.get('staff'); return { kind: 'person', name: s.name, staffId: s.id }; };
  const fail = (c: any, e: unknown) => {
    if (e instanceof LpmError) return c.json({ error: e.code, message: e.message }, e.status);
    const pg = e as { code?: string; constraint?: string; message?: string };
    if (pg?.code === '23514' || pg?.code === '23505' || pg?.code === '23502' || pg?.code === '22P02' || pg?.code === '23503')
      return c.json({ error: 'invalid', message: `The database refused it: ${String(pg.message ?? pg.constraint ?? 'a rule of the matrix').replace(/^[a-z_]+: /, '')}` }, 400);
    throw e;
  };
  const lawRef = (v: string | undefined) => (v && /^[a-z0-9][a-z0-9-]{1,59}$/.test(v) ? v : undefined);

  // ---------- the text watch
  app.get('/signals', async (c) => {
    const r = await listSignals(db, { lawId: lawRef(c.req.query('law')), open: c.req.query('open') === '1' });
    const laws = (await db.query<any>(`SELECT l.id, l.short_name, l.jurisdiction, (SELECT t.id FROM lpm_text_versions t WHERE t.law_id = l.id AND t.is_current) AS current_text FROM lpm_laws l ORDER BY l.position, l.id`)).rows;
    const byLaw = laws.map((l) => ({ ...l, signals: r.signals.filter((s) => s.law_id === l.id).length, open_task: r.tasks.find((t) => t.law_id === l.id && !['no_text_change', 'done'].includes(t.status)) ?? null }));
    // the public history switch as it stands, so the screen shows one honest toggle (admin UX review, 2 Dec 2026)
    const publicHistory = (await db.query<{ on: boolean }>(`SELECT public_api_history AS on FROM lpm_settings WHERE id`)).rows[0]?.on === true;
    return c.json({ ...r, laws: byLaw, public_history: publicHistory, can: { decide: true, import: isAdminRole(c.get('staff').role), switch: c.get('staff').superAdmin === true } });
  });
  app.get('/tasks', async (c) => c.json({ tasks: (await listSignals(db, { lawId: lawRef(c.req.query('law')), open: c.req.query('open') === '1' })).tasks }));
  app.post('/tasks', async (c) => {
    const b = (await readJson(c)) as { law?: unknown; detail?: unknown; scope?: unknown } | undefined;
    if (!b || typeof b.law !== 'string' || typeof b.detail !== 'string') return c.json({ error: 'invalid', message: '{ law, detail, scope? } is required' }, 400);
    try {
      const t = await openTask(db, b.law, b.detail, actorOf(c), (b.scope ?? 'all') as any);
      await audit(deps, c.get('staff'), 'Provision Matrix: re-code task opened by hand', `lpm_recode_tasks:${t.id}`, { law: b.law, detail: b.detail });
      return c.json({ task: t });
    } catch (e) { return fail(c, e); }
  });
  app.post('/tasks/:id/decide', async (c) => {
    const b = (await readJson(c)) as any;
    if (!b || typeof b.decision !== 'string') return c.json({ error: 'invalid', message: '{ decision: no_text_change | new_text_version, reason?, text?, scope? } is required' }, 400);
    try {
      const t = await decideTask(db, c.req.param('id'), b, actorOf(c));
      await audit(deps, c.get('staff'), `Provision Matrix: re-code task decided (${b.decision})`, `lpm_recode_tasks:${t.id}`, { reason: b.reason ?? null, text: t.to_text_version_id });
      return c.json({ task: t });
    } catch (e) { return fail(c, e); }
  });

  // ---------- text versions
  app.get('/text-versions', async (c) => {
    const law = lawRef(c.req.query('law'));
    if (!law) return c.json({ error: 'invalid', message: 'law is required' }, 400);
    const tvs = await lawTextVersions(db, law);
    const files = (await db.query<any>(`SELECT id::text AS id, text_version_id, file_name, sha256, bytes, storage, source_url, retrieved_at, position FROM lpm_text_files WHERE text_version_id = ANY($1::text[]) ORDER BY position, id`, [tvs.map((t) => t.id)])).rows;
    const counts = (await db.query<any>(`SELECT text_version_id, state, count(*)::int AS n FROM lpm_cell_versions WHERE law_id = $1 GROUP BY 1, 2`, [law])).rows;
    const links = (await db.query<any>(`SELECT id::text AS id, from_law_id, to_law_id, relation, basis, quote, source_url, state, note FROM lpm_law_links WHERE from_law_id = $1 OR to_law_id = $1 ORDER BY id`, [law])).rows;
    return c.json({ law, text_versions: tvs.map((t) => ({ ...t, files: files.filter((f) => f.text_version_id === t.id), answers: Object.fromEntries(counts.filter((x) => x.text_version_id === t.id).map((x) => [x.state, x.n])) })), links });
  });
  app.post('/text-versions', async (c) => {
    const b = (await readJson(c)) as any;
    if (!b || typeof b !== 'object') return c.json({ error: 'invalid', message: 'the text version is required' }, 400);
    try {
      const t = await registerTextVersion(db, b, actorOf(c));
      await audit(deps, c.get('staff'), 'Provision Matrix: text version registered', `lpm_text_versions:${t.id}`, { stage: t.stage, official_ref: t.official_ref });
      return c.json({ text_version: t });
    } catch (e) { return fail(c, e); }
  });
  app.post('/text-versions/:id/files', async (c) => {
    const b = (await readJson(c)) as any;
    if (!b || typeof b.file_name !== 'string' || typeof b.contents !== 'string') return c.json({ error: 'invalid', message: '{ file_name, contents, storage, source_url?, retrieved_at } is required' }, 400);
    try {
      const f = await addTextFile(db, c.req.param('id'), { file_name: b.file_name, contents: b.contents, storage: b.storage === 'repo' ? 'repo' : 'evidence', source_url: b.source_url ?? null, retrieved_at: b.retrieved_at ?? new Date().toISOString() }, actorOf(c));
      await audit(deps, c.get('staff'), 'Provision Matrix: saved text of a text version', `lpm_text_versions:${c.req.param('id')}`, { file: f.file_name, sha256: f.sha256 });
      return c.json({ file: f });
    } catch (e) { return fail(c, e); }
  });

  // ---------- the review queue: candidates grouped by text version and run, with what each differs in
  app.get('/queue', async (c) => {
    const rows = (await db.query<any>(`SELECT v.id::text AS id, v.law_id, v.provision_key, v.text_version_id, v.change_kind, v.carried_forward, v.value, v.structured, v.articles, v.quote, v.note, v.change_reason,
        v.quote_check, v.run_id::int AS run_id, v.created_at, v.content_hash, t.is_current, t.seq, p.value AS prev_value, p.structured AS prev_structured, p.articles AS prev_articles, p.quote AS prev_quote, p.content_hash AS prev_hash,
        (SELECT k.id::text FROM lpm_recode_tasks k WHERE k.to_text_version_id = v.text_version_id ORDER BY k.id DESC LIMIT 1) AS task_id
      FROM lpm_cell_versions v JOIN lpm_text_versions t ON t.id = v.text_version_id LEFT JOIN lpm_cell_versions p ON p.id = v.prev_version_id
      WHERE v.state = 'candidate' ORDER BY v.law_id, t.seq, v.provision_key, v.version_no`)).rows;
    const lane = (r: any) => (r.change_kind === 'correction' ? 'correction' : r.change_kind === 'first_coding' && !r.is_current ? 'back_coding' : r.carried_forward ? 'carried_forward' : 'differs');
    const items = rows.map((r) => ({ ...r, lane: lane(r), class: r.prev_hash ? diffClass({ value: r.prev_value, structured: r.prev_structured, articles: r.prev_articles, quote: r.prev_quote, content_hash: r.prev_hash }, r) : null }));
    const groups = new Map<string, any>();
    for (const i of items) {
      const k = `${i.text_version_id}|${i.run_id ?? ''}`;
      if (!groups.has(k)) groups.set(k, { text_version_id: i.text_version_id, law_id: i.law_id, run_id: i.run_id, task_id: i.task_id, items: [] as any[] });
      groups.get(k).items.push(i);
    }
    const out = [...groups.values()].map((g) => {
      const carried = g.items.filter((i: any) => i.lane === 'carried_forward');
      return { ...g, counts: Object.fromEntries(['differs', 'carried_forward', 'correction', 'back_coding'].map((l) => [l, g.items.filter((i: any) => i.lane === l).length])),
        sample: seededSample(carried.map((i: any) => i.id), 5, `${g.text_version_id}|${g.run_id ?? ''}|${carried.length}`) };
    });
    return c.json({ groups: out, total: items.length });
  });

  // ---------- the diff view: the published answer on the old text beside the candidate (or published answer) on the new
  app.get('/diff', async (c) => {
    const law = lawRef(c.req.query('law'));
    if (!law) return c.json({ error: 'invalid', message: 'law is required' }, 400);
    const tvs = await lawTextVersions(db, law);
    const to = tvs.find((t) => t.id === c.req.query('to')) ?? [...tvs].reverse().find((t) => t.state !== 'planned') ?? tvs.at(-1);
    const from = tvs.find((t) => t.id === c.req.query('from')) ?? [...tvs].reverse().find((t) => to && t.seq < to.seq);
    if (!to) return c.json({ error: 'not_found', message: 'this law has no text version' }, 404);
    const latest = async (tv: string | undefined, states: string[]) => (tv ? new Map((await db.query<any>(`SELECT DISTINCT ON (v.provision_key) v.id::text AS id, v.provision_key, v.change_kind, v.carried_forward, v.state, v.value, v.structured,
        v.articles, v.quote, v.quote_translation, v.note, v.content_hash, v.change_reason, v.approval_basis, v.approved_by_name, v.approved_at, v.codebook_version, v.quote_check
      FROM lpm_cell_versions v WHERE v.text_version_id = $1 AND v.state = ANY($2::text[]) ORDER BY v.provision_key, (v.state = 'candidate') DESC, v.version_no DESC`, [tv, states])).rows.map((r) => [r.provision_key as string, r])) : new Map<string, any>());
    const left = await latest(from?.id, ['published']), right = await latest(to.id, ['candidate', 'published']);
    let filesTo: { file_name: string; text: string }[] = [], filesFrom: { file_name: string; text: string }[] = [], textProblem: string | null = null;
    try { filesTo = await textFiles(db, to.id); if (from) filesFrom = await textFiles(db, from.id); } catch (e) { textProblem = (e as Error).message; }
    const toTv = await textVersion(db, to.id), fromTv = from ? await textVersion(db, from.id) : null;
    const questions = CURRENT_CODEBOOK.provisions.filter((p) => left.has(p.key) || right.has(p.key)).map((p) => {
      const a = left.get(p.key) ?? null, b = right.get(p.key) ?? null;
      return { provision: p.key, label: p.label, class: diffClass(a, b, !a || !b || a.codebook_version === b.codebook_version), from: a, to: b,
        in_place: b ? inPlace(filesTo, toTv?.text_style ?? null, b.articles, b.quote) : null, in_place_from: a && fromTv ? inPlace(filesFrom, fromTv.text_style ?? null, a.articles, a.quote) : null };
    });
    return c.json({ law, from: from ?? null, to, text_versions: tvs.map((t) => ({ id: t.id, seq: t.seq, stage: t.stage, standing: t.standing, state: t.state, is_current: t.is_current })), questions, text_problem: textProblem });
  });

  app.get('/timeline', async (c) => {
    const law = lawRef(c.req.query('law')), prov = c.req.query('provision');
    if (!law || !prov) return c.json({ error: 'invalid', message: 'law and provision are required' }, 400);
    return c.json({ versions: await cellTimeline(db, law, prov) });
  });

  app.post('/decide', async (c) => {
    const b = (await readJson(c)) as { ids?: unknown; decision?: unknown; reason?: unknown; correction?: unknown } | undefined;
    if (!b || !Array.isArray(b.ids) || !['approve', 'reject', 'withdraw'].includes(String(b.decision))) return c.json({ error: 'invalid', message: '{ ids: [...], decision: approve | reject | withdraw, reason? } is required' }, 400);
    const ids = (b.ids as unknown[]).map(String).slice(0, 500);
    const reason = typeof b.reason === 'string' ? b.reason : '';
    try {
      const r = b.decision === 'approve'
        ? await publishVersion(db, ids, actorOf(c), { reviewNote: reason || undefined, ...(typeof b.correction === 'string' && b.correction.trim() ? { correction: { summary: b.correction } } : {}) })
        : await decideVersions(db, ids, b.decision as 'reject' | 'withdraw', actorOf(c), reason);
      const done = 'published' in r ? r.published : r.done;
      await audit(deps, c.get('staff'), `Provision Matrix history: ${b.decision} (${done.length} answer version${done.length === 1 ? '' : 's'})`, 'lpm_cell_versions', { ids: ids.slice(0, 200), reason: reason || null });
      return c.json({ done, refused: r.refused });
    } catch (e) { return fail(c, e); }
  });

  app.post('/import-text-version', async (c) => {
    const s = c.get('staff');
    if (!isAdminRole(s.role)) return c.json({ error: 'forbidden', message: 'Administrators only' }, 403);
    const b = (await readJson(c)) as { coding?: TextVersionCoding; task_id?: string } | undefined;
    if (!b?.coding) return c.json({ error: 'invalid', message: '{ coding, task_id? } is required' }, 400);
    try {
      const r = await importTextVersion(db, b.coding, actorOf(c), { taskId: b.task_id ?? null });
      await audit(deps, s, 'Provision Matrix: coded answers of a text version imported as candidates', `lpm_text_versions:${r.text_version_id}`, { candidates: r.candidates, carried_forward: r.carried_forward });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });

  app.put('/public-api-history', async (c) => {
    const s = c.get('staff');
    if (!s.superAdmin) return c.json({ error: 'forbidden', message: 'Super Administrator only' }, 403);
    const b = (await readJson(c)) as { on?: unknown } | undefined;
    if (typeof b?.on !== 'boolean') return c.json({ error: 'invalid', message: '{ on: true | false } is required' }, 400);
    if (b.on) {
      const n = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM lpm_cell_versions v JOIN lpm_text_versions t ON t.id = v.text_version_id WHERE v.state = 'published' AND NOT t.is_current`)).rows[0]!.n;
      if (!n) return c.json({ error: 'invalid', message: 'No answer of an earlier text is published yet: the history has nothing to show (content rule 1).' }, 409);
    }
    await db.query(`UPDATE lpm_settings SET public_api_history = $1, updated_by = $2, updated_at = now() WHERE id`, [b.on, s.name]);
    await audit(deps, s, `Provision Matrix: public history switched ${b.on ? 'on' : 'off'}`, 'lpm_settings', { on: b.on });
    return c.json({ public_api_history: b.on });
  });
  return app;
}
