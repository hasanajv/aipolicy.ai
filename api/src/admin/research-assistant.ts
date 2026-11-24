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
import { pageSetting, setPageVisible, usageOverview, aiAvailability, ASK_TASK } from '../modules/research-assistant/index.js';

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

  app.post('/page', async (c) => {
    const b = z.object({ visible: z.boolean(), reason: z.string().trim().min(3).max(500) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    await setPageVisible(db, b.data.visible, c.get('staff').name);
    await audit(deps, c.get('staff'), b.data.visible ? 'showed the research assistant page' : 'hid the research assistant page', b.data.reason);
    return c.json(await pageSetting(db));
  });
  return app;
}
