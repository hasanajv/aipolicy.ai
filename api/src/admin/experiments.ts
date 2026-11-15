// Research → Experiments. Mounted at /admin/api/experiments (roles: admin, analyst).
//
// Lifecycle, matching the Research method on the website (Question → Method → Evidence → Publish):
//   draft ──submit──▶ review ──approve (another person)──▶ approved ──launch──▶ live ⇄ paused ──▶ closed
//                       └──return with a note──▶ draft
// Approval fixes the protocol: a SHA-256 fingerprint of the question, hypotheses, analysis plan, target sample,
// consent text and the full design is stored, and nothing in it can be edited afterwards. To change a study
// after approval, duplicate it into a new draft.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { workbook, XLSX } from './excel.js';
import { audit, type AdminEnv } from './auth.js';
import { designSchema, protocolHash, questionsFor, type Design } from '../experiments/design.js';

const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'experiment';

const editSchema = z.object({
  title: z.string().trim().min(3).max(140),
  summary: z.string().trim().max(800),
  question: z.string().trim().max(1500),
  hypotheses: z.string().trim().max(3000),
  analysis_plan: z.string().trim().max(4000),
  target_n: z.number().int().min(10).max(100_000),
  minutes: z.number().int().min(1).max(60),
  jurisdictions: z.array(z.string().trim().min(1).max(40)).max(40),
  consent_text: z.string().trim().max(4000),
  thanks_text: z.string().trim().max(1500),
  design: designSchema,
}).partial().strict();

/** What must be filled in before a study can go to review. Plain-language, shown in the panel. */
function missing(e: any): string[] {
  const out: string[] = [];
  if (!e.summary) out.push('A public description for respondents');
  if (!e.question) out.push('The research question');
  if (!e.hypotheses) out.push('Hypotheses');
  if (!e.analysis_plan) out.push('The analysis plan');
  if (!e.consent_text) out.push('Consent text');
  const d = e.design as Design;
  if (!d.questions.length) out.push('At least one question');
  for (const c of d.conditions) if (!questionsFor(d, c.id).length) out.push(`Questions for version “${c.name}”`);
  return out;
}

const VERB: Record<string, string> = {
  submit: 'sent an experiment for review', return: 'returned an experiment for changes', approve: 'approved an experiment (protocol locked)',
  launch: 'launched an experiment', pause: 'paused an experiment', close: 'closed an experiment',
};

export function experimentsAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const log = (id: string, actor: string, action: string, note?: string | null) =>
    db.query('INSERT INTO experiment_events (experiment_id, actor, action, note) VALUES ($1,$2,$3,$4)', [id, actor, action, note ?? null]);
  const load = async (id: string) => (/^[0-9a-f-]{36}$/i.test(id) ? (await db.query<any>('SELECT * FROM experiments WHERE id = $1', [id])).rows[0] ?? null : null);
  const out = (e: any) => ({
    ...e, created_at: iso(e.created_at), updated_at: iso(e.updated_at), approved_at: iso(e.approved_at), launched_at: iso(e.launched_at), closed_at: iso(e.closed_at),
  });

  app.get('/', async (c) => {
    const { rows } = await db.query<any>(`SELECT e.id, e.slug, e.title, e.status, e.target_n, e.minutes, e.created_by, e.updated_at, e.launched_at, e.closed_at,
        jsonb_array_length(e.design->'questions') AS questions, jsonb_array_length(e.design->'conditions') AS versions,
        (SELECT count(*)::int FROM experiment_responses r WHERE r.experiment_id = e.id) AS responses
      FROM experiments e ORDER BY CASE e.status WHEN 'live' THEN 0 WHEN 'review' THEN 1 WHEN 'approved' THEN 2 WHEN 'paused' THEN 3 WHEN 'draft' THEN 4 ELSE 5 END, e.updated_at DESC`);
    return c.json({ items: rows.map(out) });
  });

  app.post('/', async (c) => {
    const body = z.object({ title: z.string().trim().min(3).max(140) }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: ['title'] }, 400);
    const s = c.get('staff');
    const base = slugify(body.data.title);
    for (let i = 0; i < 50; i++) {
      const slug = i ? `${base}-${i + 1}` : base;
      const { rows } = await db.query<{ id: string }>('INSERT INTO experiments (slug, title, created_by) VALUES ($1,$2,$3) ON CONFLICT (slug) DO NOTHING RETURNING id', [slug, body.data.title, s.name]);
      if (rows[0]) {
        await log(rows[0].id, s.name, 'created');
        await audit(deps, s, 'created an experiment', body.data.title);
        return c.json({ id: rows[0].id }, 201);
      }
    }
    return c.json({ error: 'exists' }, 409);
  });

  app.get('/:id', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const events = (await db.query<any>('SELECT actor, action, note, at FROM experiment_events WHERE experiment_id = $1 ORDER BY at DESC, id DESC', [e.id])).rows;
    const counts = (await db.query<{ condition: string; n: number }>('SELECT condition, count(*)::int AS n FROM experiment_responses WHERE experiment_id = $1 GROUP BY condition', [e.id])).rows;
    return c.json({ ...out(e), missing: missing(e), events: events.map((x) => ({ ...x, at: iso(x.at) })), responsesByVersion: Object.fromEntries(counts.map((r) => [r.condition, r.n])),
      fingerprintOk: e.prereg_hash ? e.prereg_hash === protocolHash(e) : null });
  });

  app.put('/:id', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    if (e.status !== 'draft') return c.json({ error: 'locked' }, 409);
    const body = editSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')), messages: body.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    const d = { ...body.data } as Record<string, unknown>;
    const cols = Object.keys(d);
    if (!cols.length) return c.json({ ok: true });
    const sets = cols.map((k, i) => `${k} = $${i + 2}${k === 'design' ? '::jsonb' : ''}`);
    await db.query(`UPDATE experiments SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, [e.id, ...cols.map((k) => (k === 'design' ? JSON.stringify(d[k]) : d[k]))]);
    return c.json({ ok: true });
  });

  /** Status changes. Each checks where the study is now, who may do it, and logs the step. */
  const transition = (action: string, from: string[], to: string, rule?: (e: any, staff: { name: string }, note?: string) => Response | null | Promise<Response | null>) =>
    app.post(`/:id/${action}`, async (c) => {
      const e = await load(c.req.param('id'));
      if (!e) return c.json({ error: 'not_found' }, 404);
      if (!from.includes(e.status)) return c.json({ error: 'wrong_status', status: e.status }, 409);
      const note = ((await readJson(c)) as { note?: string } | undefined)?.note?.toString().trim().slice(0, 2000) || undefined;
      const s = c.get('staff');
      const stop = rule ? await rule(e, s, note) : null;
      if (stop) return stop;
      await db.query(`UPDATE experiments SET status = $2, updated_at = now() WHERE id = $1`, [e.id, to]);
      await log(e.id, s.name, action, note);
      await audit(deps, s, VERB[action] ?? action, e.title);
      return c.json({ ok: true });
    });

  transition('submit', ['draft'], 'review', async (e, s) => {
    const m = missing(e);
    if (m.length) return Response.json({ error: 'incomplete', missing: m }, { status: 400 });
    await db.query('UPDATE experiments SET submitted_by = $2 WHERE id = $1', [e.id, s.name]);
    return null;
  });
  transition('return', ['review'], 'draft', (_e, _s, note) => (note ? null : Response.json({ error: 'reason_required' }, { status: 400 })));
  transition('approve', ['review'], 'approved', async (e, s) => {
    // Four-eyes rule: the person who submitted a study cannot approve it.
    if (e.submitted_by === s.name) return Response.json({ error: 'second_person_required' }, { status: 403 });
    await db.query('UPDATE experiments SET approved_by = $2, approved_at = now(), prereg_hash = $3 WHERE id = $1', [e.id, s.name, protocolHash(e)]);
    return null;
  });
  transition('launch', ['approved', 'paused'], 'live', async (e) => {
    if (e.prereg_hash !== protocolHash(e)) return Response.json({ error: 'protocol_changed' }, { status: 409 });
    await db.query('UPDATE experiments SET launched_at = COALESCE(launched_at, now()) WHERE id = $1', [e.id]);
    return null;
  });
  transition('pause', ['live'], 'paused');
  transition('close', ['live', 'paused', 'approved'], 'closed', async (e) => { await db.query('UPDATE experiments SET closed_at = now() WHERE id = $1', [e.id]); return null; });

  app.post('/:id/duplicate', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const s = c.get('staff');
    const title = `${e.title} (new version)`.slice(0, 140);
    for (let i = 2; i < 60; i++) {
      const { rows } = await db.query<{ id: string }>(`INSERT INTO experiments (slug, title, summary, question, hypotheses, analysis_plan, target_n, minutes, jurisdictions, consent_text, thanks_text, design, created_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13) ON CONFLICT (slug) DO NOTHING RETURNING id`,
        [`${e.slug.replace(/-v\d+$/, '')}-v${i}`, title, e.summary, e.question, e.hypotheses, e.analysis_plan, e.target_n, e.minutes, e.jurisdictions, e.consent_text, e.thanks_text, JSON.stringify(e.design), s.name]);
      if (rows[0]) {
        await log(rows[0].id, s.name, 'created', `copied from ${e.slug}`);
        await audit(deps, s, 'duplicated an experiment', e.title);
        return c.json({ id: rows[0].id }, 201);
      }
    }
    return c.json({ error: 'exists' }, 409);
  });

  app.delete('/:id', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    if (e.status !== 'draft') return c.json({ error: 'locked' }, 409);
    await db.query('DELETE FROM experiments WHERE id = $1', [e.id]);
    await audit(deps, c.get('staff'), 'deleted a draft experiment', e.title);
    return c.body(null, 204);
  });

  // Results: distributions per question and version. Free-text answers are listed (newest first).
  app.get('/:id/results', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const d = e.design as Design;
    const { rows } = await db.query<{ condition: string; answers: Record<string, any>; submitted_on: string }>(
      'SELECT condition, answers, submitted_on::text AS submitted_on FROM experiment_responses WHERE experiment_id = $1 ORDER BY id DESC', [e.id]);
    const versions = d.conditions.map((v) => ({ id: v.id, name: v.name, n: rows.filter((r) => r.condition === v.id).length }));
    const questions = d.questions.map((q) => {
      const per = d.conditions.filter((v) => !q.conditions.length || q.conditions.includes(v.id)).map((v) => {
        const rs = rows.filter((r) => r.condition === v.id && r.answers[q.id] !== undefined);
        if (q.type === 'single' || q.type === 'multi') {
          const counts = Object.fromEntries((q.options ?? []).map((o) => [o.code, 0]));
          for (const r of rs) for (const code of [].concat(r.answers[q.id])) counts[code] = (counts[code] ?? 0) + 1;
          return { version: v.id, answered: rs.length, counts };
        }
        if (q.type === 'scale') {
          const vals = rs.map((r) => Number(r.answers[q.id]));
          const mean = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
          const sd = vals.length > 1 ? Math.sqrt(vals.reduce((a, b) => a + (b - mean!) ** 2, 0) / (vals.length - 1)) : null;
          const counts: Record<string, number> = {};
          for (let i = q.scale!.min; i <= q.scale!.max; i++) counts[i] = vals.filter((x) => x === i).length;
          return { version: v.id, answered: rs.length, mean, sd, counts };
        }
        return { version: v.id, answered: rs.length, texts: rs.slice(0, 100).map((r) => String(r.answers[q.id])) };
      });
      return { id: q.id, type: q.type, prompt: q.prompt, options: q.options ?? [], scale: q.scale ?? null, perVersion: per };
    });
    const daily: Record<string, number> = {};
    for (const r of rows) daily[r.submitted_on] = (daily[r.submitted_on] ?? 0) + 1;
    return c.json({ total: rows.length, target: e.target_n, versions, questions, daily: Object.entries(daily).sort().map(([day, n]) => ({ day, n })) });
  });

  /** The responses as a table (newest first, month only), for reading in the panel. */
  app.get('/:id/responses', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const d = e.design as Design;
    const p = Math.max(1, Number(c.req.query('page')) || 1);
    const total = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM experiment_responses WHERE experiment_id = $1', [e.id])).rows[0]!.n;
    const { rows } = await db.query<any>(`SELECT condition, answers, meta, to_char(submitted_on, 'YYYY-MM') AS month FROM experiment_responses WHERE experiment_id = $1 ORDER BY id DESC LIMIT 50 OFFSET $2`, [e.id, (p - 1) * 50]);
    const vname = Object.fromEntries(d.conditions.map((v) => [v.id, v.name]));
    const label = (q: any, code: string) => q.options?.find((o: any) => o.code === code)?.label ?? code;
    return c.json({ total, page: p, pageSize: 50, questions: d.questions.map((q) => ({ id: q.id, prompt: q.prompt, type: q.type })),
      items: rows.map((r, i) => ({ n: total - (p - 1) * 50 - i, version: vname[r.condition] ?? r.condition, month: r.month, channel: r.meta?.channel ?? null,
        answers: Object.fromEntries(d.questions.map((q) => { const v = r.answers[q.id]; return [q.id, v === undefined ? null : q.type === 'multi' ? (v as string[]).map((x) => label(q, x)).join('; ') : q.type === 'single' ? label(q, v) : v]; })) })) });
  });

  /** Excel: responses (labels, not codes), a summary per question and version, the codebook, daily counts and the history. */
  app.get('/:id/responses.xlsx', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const d = e.design as Design;
    const { rows } = await db.query<{ condition: string; answers: Record<string, any>; meta: any; submitted_on: string }>(
      'SELECT condition, answers, meta, submitted_on::text AS submitted_on FROM experiment_responses WHERE experiment_id = $1 ORDER BY random()', [e.id]);
    const vname = Object.fromEntries(d.conditions.map((v) => [v.id, v.name]));
    const label = (q: any, code: string) => q.options?.find((o: any) => o.code === code)?.label ?? code;
    const respCols = [{ header: 'Respondent', key: 'n', width: 11 }, { header: 'Version', key: 'version', width: 22 }, { header: 'Month', key: 'month', width: 10 },
      { header: 'Channel', key: 'channel', width: 10 }, { header: 'Time taken (s, rounded)', key: 'dur', width: 12 },
      ...d.questions.map((q) => ({ header: `${q.id}: ${q.prompt}`.slice(0, 120), key: q.id, width: q.type === 'longtext' ? 60 : 28 }))];
    const responses = rows.map((r, i) => ({ n: i + 1, version: vname[r.condition] ?? r.condition, month: r.submitted_on.slice(0, 7), channel: r.meta?.channel ?? '', dur: r.meta?.durationBucketSec ?? '',
      ...Object.fromEntries(d.questions.map((q) => { const v = r.answers[q.id]; return [q.id, v === undefined ? '' : q.type === 'multi' ? (v as string[]).map((x) => label(q, x)).join('; ') : q.type === 'single' ? label(q, v) : v]; })) }));
    const summary: Record<string, unknown>[] = [];
    for (const q of d.questions) for (const v of d.conditions.filter((v) => !q.conditions.length || q.conditions.includes(v.id))) {
      const rs = rows.filter((r) => r.condition === v.id && r.answers[q.id] !== undefined);
      if (q.type === 'single' || q.type === 'multi') for (const o of q.options ?? []) {
        const n = rs.filter((r) => ([] as string[]).concat(r.answers[q.id]).includes(o.code)).length;
        summary.push({ q: q.id, prompt: q.prompt, version: v.name, answer: o.label, n, pct: rs.length ? Math.round((n / rs.length) * 1000) / 10 : 0, answered: rs.length });
      } else if (q.type === 'scale') {
        const vals = rs.map((r) => Number(r.answers[q.id])); const mean = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
        const sd = vals.length > 1 ? Math.sqrt(vals.reduce((a, b) => a + (b - mean!) ** 2, 0) / (vals.length - 1)) : null;
        summary.push({ q: q.id, prompt: q.prompt, version: v.name, answer: 'mean (sd)', n: mean == null ? '' : `${mean.toFixed(2)} (${sd?.toFixed(2) ?? '–'})`, pct: '', answered: rs.length });
      } else summary.push({ q: q.id, prompt: q.prompt, version: v.name, answer: 'free text: see Responses', n: rs.length, pct: '', answered: rs.length });
    }
    const codebook = d.questions.flatMap((q) => (q.options?.length ? q.options.map((o) => ({ q: q.id, type: q.type, prompt: q.prompt, code: o.code, label: o.label, versions: q.conditions.map((x) => vname[x] ?? x).join('; ') || 'all' }))
      : [{ q: q.id, type: q.type, prompt: q.prompt, code: q.scale ? `${q.scale.min}–${q.scale.max}` : '', label: q.scale ? `${q.scale.minLabel ?? ''} … ${q.scale.maxLabel ?? ''}` : '(text)', versions: q.conditions.map((x) => vname[x] ?? x).join('; ') || 'all' }]));
    const daily: Record<string, number> = {}; for (const r of rows) daily[r.submitted_on] = (daily[r.submitted_on] ?? 0) + 1;
    const history = (await db.query<any>(`SELECT at::text AS at, actor, action, note FROM experiment_events WHERE experiment_id = $1 ORDER BY at, id`, [e.id])).rows;
    const file = await workbook(`aipolicy Research: ${e.title}`, [
      `${rows.length} responses${e.target_n ? ` of a target of ${e.target_n}` : ''}. Versions: ${d.conditions.map((v) => `${v.name} (${rows.filter((r) => r.condition === v.id).length})`).join(', ')}.`,
      'Rows are shuffled and dates are given by month only, so no row can be linked to a person by order or time.',
      e.prereg_hash ? `Pre-registered protocol fingerprint (SHA-256): ${e.prereg_hash}` : 'Protocol not yet locked by pre-registration.',
    ], [
      { name: 'Responses', rows: responses, columns: respCols },
      { name: 'Summary', rows: summary, columns: [{ header: 'Question', key: 'q', width: 10 }, { header: 'Question text', key: 'prompt', width: 50 }, { header: 'Version', key: 'version', width: 20 },
        { header: 'Answer', key: 'answer', width: 34 }, { header: 'Count / mean', key: 'n', width: 14 }, { header: '% of answered', key: 'pct', width: 12 }, { header: 'Answered', key: 'answered', width: 10 }] },
      { name: 'Codebook', rows: codebook, columns: [{ header: 'Question', key: 'q', width: 10 }, { header: 'Type', key: 'type', width: 10 }, { header: 'Question text', key: 'prompt', width: 50 },
        { header: 'Code', key: 'code', width: 12 }, { header: 'Label', key: 'label', width: 40 }, { header: 'Shown in versions', key: 'versions', width: 24 }] },
      { name: 'Daily', rows: Object.entries(daily).sort().map(([day, n]) => ({ day, n })), columns: [{ header: 'Day', key: 'day', width: 12 }, { header: 'Responses', key: 'n', width: 12 }] },
      { name: 'Change log', rows: history, columns: [{ header: 'When', key: 'at', width: 22 }, { header: 'Who', key: 'actor', width: 18 }, { header: 'What', key: 'action', width: 30 }, { header: 'Note', key: 'note', width: 60 }] },
    ]);
    await audit(deps, c.get('staff'), 'downloaded experiment responses (Excel)', e.title, { rows: rows.length });
    return c.body(new Uint8Array(file), 200, { 'Content-Type': XLSX, 'Content-Disposition': `attachment; filename="aipolicy-experiment-${e.slug}-${new Date().toISOString().slice(0, 10)}.xlsx"` });
  });

  app.get('/:id/responses.csv', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    const d = e.design as Design;
    const { rows } = await db.query<{ condition: string; answers: Record<string, any>; meta: any; submitted_on: string }>(
      'SELECT condition, answers, meta, submitted_on::text AS submitted_on FROM experiment_responses WHERE experiment_id = $1 ORDER BY random()', [e.id]);
    const cols = ['version', 'submitted_month', 'channel', 'duration_bucket_sec'];
    for (const q of d.questions) {
      if (q.type === 'multi') for (const o of q.options ?? []) cols.push(`${q.id}__${o.code}`);
      else cols.push(q.id);
    }
    const cell = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n\r]|^[=+\-@\t]/.test(s) ? `"${(/^[=+\-@\t]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s; };
    const lines = rows.map((r) => {
      const rec: Record<string, unknown> = { version: r.condition, submitted_month: r.submitted_on.slice(0, 7), channel: r.meta?.channel ?? '', duration_bucket_sec: r.meta?.durationBucketSec ?? '' };
      for (const q of d.questions) {
        const v = r.answers[q.id];
        if (q.type === 'multi') for (const o of q.options ?? []) rec[`${q.id}__${o.code}`] = v === undefined ? '' : (v as string[]).includes(o.code) ? 1 : 0;
        else rec[q.id] = v ?? '';
      }
      return cols.map((k) => cell(rec[k])).join(',');
    });
    await audit(deps, c.get('staff'), 'downloaded experiment responses', e.title, { rows: rows.length });
    return c.body([cols.join(','), ...lines].join('\r\n') + '\r\n', 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="aipolicy-experiment-${e.slug}-${new Date().toISOString().slice(0, 10)}.csv"` });
  });

  return app;
}
