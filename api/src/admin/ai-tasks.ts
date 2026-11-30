// M4.7 admin AI page: the task registry (per-task model and limits) and the AI operations list. Mounted below
// /automation (area `automation`: administrators), so the route table's /automation row guards it.
// The master control (pause, daily and monthly ceiling for all AI) is shown read-only here and is changed only on the
// existing AI control (PUT /automation/ai-control): nothing on this page can switch AI on or raise a ceiling.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { readAiControl, aiSpentToday, aiSpentThisMonth } from '../ai/control.js';
import { readAiTasks, taskUsage, writeAiTask } from '../ai/tasks.js';
import { listAiOperations, decideAiOperation } from '../ai/operations.js';
import { catalogPrices } from '../ai/catalogue.js';

const money = (max: number) => z.number().min(0).max(max).nullable().optional();

export function aiTasksAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();

  app.get('/tasks', async (c) => {
    const tasks = await readAiTasks(db, true);
    const items = [];
    for (const t of tasks) items.push({ ...t, usage: await taskUsage(db, t.task) });
    const control = await readAiControl(db, !!deps.cfg.ai.startPaused, true);
    return c.json({ control: { paused: control.paused, dailyUsd: control.dailyUsd, monthlyUsd: control.monthlyUsd, spentTodayUsd: await aiSpentToday(db), spentMonthUsd: await aiSpentThisMonth(db), editable_here: false },
      tasks: items,
      history: (await db.query<any>(`SELECT task, previous, next, reason, changed_by, changed_at FROM ai_task_history ORDER BY changed_at DESC, id DESC LIMIT 50`)).rows
        .map((r) => ({ ...r, changed_at: new Date(r.changed_at).toISOString() })),
      notes: ['The master control (pause, daily and monthly ceiling for all AI) applies first and is changed only in AI & automation.',
        'A task limit can only refuse more calls, never allow more.', 'AI outputs are kept apart from the records; accepting one does not change a record.'] });
  });

  app.put('/tasks/:task', async (c) => {
    const task = c.req.param('task');
    const b = z.object({ enabled: z.boolean().optional(), openai_model: z.string().trim().regex(/^[A-Za-z0-9._:-]{2,80}$/).nullable().optional(),
      max_output_tokens: z.number().int().min(100).max(64000).nullable().optional(), daily_usd: money(1000), monthly_usd: money(10000),
      max_calls_per_day: z.number().int().min(0).max(100000).nullable().optional(), note: z.string().trim().max(500).nullable().optional(),
      reason: z.string().trim().min(3).max(500) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    const { reason, ...patch } = b.data;
    if (patch.openai_model) {
      const prices = await catalogPrices(db, true);   // the model catalogue: priced and available models only
      const base = patch.openai_model.replace(/-\d{4}-\d{2}-\d{2}$/, '');
      if (!(patch.openai_model in prices) && !(base in prices)) return c.json({ error: 'unpriced', message: `No price is set for ${patch.openai_model}: add its price first (a model whose cost cannot be counted is refused).` }, 400);
    }
    const saved = await writeAiTask(db, task, patch, reason, c.get('staff').name);
    if (!saved) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'changed an AI task limit', `${task}: ${Object.keys(patch).join(', ') || 'no field'} — ${reason}`);
    return c.json(saved);
  });

  app.get('/operations', async (c) => c.json(await listAiOperations(db, { state: c.req.query('state'), task: c.req.query('task'), limit: Number(c.req.query('limit')) || 50 })));

  app.post('/operations/:id/decision', async (c) => {
    const id = Number(c.req.param('id'));
    const b = z.object({ decision: z.enum(['accepted', 'rejected']), note: z.string().trim().min(3).max(1000) }).strict().safeParse(await readJson(c));
    if (!Number.isInteger(id) || !b.success) return c.json({ error: 'invalid' }, 400);
    if (!(await decideAiOperation(db, id, b.data.decision, b.data.note, c.get('staff').name))) return c.json({ error: 'not_open' }, 409);
    await audit(deps, c.get('staff'), `${b.data.decision} an AI output`, `operation ${id}: ${b.data.note}`);
    return c.json({ ok: true });
  });

  return app;
}
