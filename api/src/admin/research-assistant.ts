// "Ask aipolicy" research assistant (in build) in the admin: usage overview (counts only) and the switch that hides the
// page (docs/RESEARCH-ASSISTANT.md §6). Mounted below /automation (area `automation`: administrators), so the route
// table's /automation row guards it. Nothing here switches AI on: the AI answering mode is the task `ask_aipolicy` on
// Settings → AI tasks, under the owner's master control; this page only shows its state.
//
// Privacy: the overview never returns a question, a filter value, a reader or the content of a saved session — only
// counts per day, event and database, and the number of saved sessions.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { readAiTasks, taskFor } from '../ai/tasks.js';
import { readAiControl } from '../ai/control.js';
import { pageSetting, setPageVisible, usageOverview, aiAvailability, ASK_TASK, catalogue } from '../modules/research-assistant/index.js';

export function researchAssistantAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();

  app.get('/', async (c) => {
    const days = Number(c.req.query('days')) || 30;
    const t = taskFor(await readAiTasks(db, true), ASK_TASK);
    const control = await readAiControl(db, !!deps.cfg.ai.startPaused, true);
    return c.json({
      page: { ...(await pageSetting(db)), url: '/research-assistant/', in_build: true },
      ai_mode: { ...(await aiAvailability(db, deps.ai, !!deps.cfg.ai.startPaused)), ai_paused: control.paused, task: t ? { task: t.task, enabled: t.enabled, daily_usd: t.daily_usd, monthly_usd: t.monthly_usd, max_calls_per_day: t.max_calls_per_day } : null,
        changed_on: 'Settings → AI tasks (task ask_aipolicy) and AI & automation (master control)' },
      usage: await usageOverview(db, days),
      notes: ['Counts only. No question, filter, reader or address is recorded; a question is stored only in a session a signed-in reader saved, and only that reader can read it.',
        'Hiding the page makes the public API answer "not available"; readers can still list and delete their saved sessions.'],
    });
  });

  // "Data it uses" (owner, 25 Nov 2026: "make sure I see where the Research Assistant is and if he is feeding itself with
  // platform databases, too"): every platform database the assistant reads, with the PUBLISHED records it can see now
  // (the same catalogue as GET /v1/research-assistant/meta, counted live), and when its word search was last refreshed.
  app.get('/sources', async (c) => {
    const cat = await catalogue(db, { dictionaries: [], registryCellMin: deps.cfg.registryCellMin });
    const idx = Object.fromEntries((await db.query<{ dataset: string; doc_type: string; n: number; at: string }>(`SELECT dataset, doc_type, count(*)::int AS n, max(indexed_at) AS at FROM search_documents GROUP BY 1, 2`)).rows.map((r) => [`${r.doc_type}|${r.dataset}`, r]));
    const sync = (await db.query<{ at: string | null; ok: boolean | null }>(`SELECT finished_at AS at, ok FROM job_runs WHERE job = 'search-sync' AND finished_at IS NOT NULL ORDER BY started_at DESC LIMIT 1`)).rows[0] ?? null;
    const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
    const datasets = cat.datasets.map((d: any) => {
      const words = Object.values(idx).filter((r: any) => r.dataset === d.id) as any[];
      return { id: d.id, number: d.number, name: d.name, published: d.missing_data?.published ?? null, lists_records: d.can.list_records, filters: Object.entries(d.can).filter(([k, v]) => v && k !== 'list_records').map(([k]) => k),
        limits: d.limits, page_url: d.page_url, word_search: { documents: words.reduce((a, r) => a + r.n, 0), last_indexed_at: iso(words.map((r) => r.at).sort().at(-1) ?? null) } };
    });
    return c.json({ generated_at: cat.generated_at, published_only: true, datasets, search_sync: sync ? { at: iso(sync.at), ok: sync.ok } : null,
      notes: ['The assistant reads published records only, through each database\'s own public rule. Records in review, held, rejected or withdrawn are never seen.',
        'Counts are live: a record the moment it is published is counted; one taken off the site is no longer counted.',
        'Words in a question are matched in the public search index (published records only), refreshed every few minutes by the search reconciliation.',
        'The Bias Registry gives aggregate figures only; the Governance Implementation Observatory gives indicator values, not records.',
        'Not read: unpublished drafts, Bias Registry reports, news drafts, internal notes, reader data.'] });
  });

  app.post('/page', async (c) => {
    const b = z.object({ visible: z.boolean(), reason: z.string().trim().min(3).max(500) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    await setPageVisible(db, b.data.visible, c.get('staff').name);
    await audit(deps, c.get('staff'), b.data.visible ? 'showed the research assistant page' : 'hid the research assistant page', b.data.reason);
    return c.json(await pageSetting(db));
  });
  return app;
}
