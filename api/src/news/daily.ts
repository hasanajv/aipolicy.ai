// The Daily Briefing: a short summary of the day's published articles, made once a day from published material only.
// Every sentence refers to one published article; numbers must appear in those articles. It is published
// automatically when all checks pass, otherwise it waits for an editor.
//
// aipolicy 2.0 (WP4.3, docs/NEWS-DAILY.md): the Daily Briefing is a second daily AI product and stays OFF. It runs only
// while the setting `news.briefing` is {"enabled": true} (default false, migration 298) — and its AI task news.daily is
// switched off in the task registry as well (migration 268). Mode A's daily AI work is window.ts.
import { z } from 'zod';
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import { getPrompt } from '../ai/prompts.js';
import { unknownNumbers } from '../ai/grounding.js';
import { budgetGate, newsSettings } from './config.js';
import { notify } from './push.js';

const schema = z.object({ headline: z.string().max(140), intro: z.string().max(500), items: z.array(z.object({ id: z.string(), text: z.string().max(400) })).max(10) });

export async function briefingEnabled(db: Db) {
  return (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'news.briefing'`)).rows[0]?.value?.enabled === true;
}

export async function makeDailyBriefing(db: Db, ai: Ai, day = new Date().toISOString().slice(0, 10)) {
  if (!(await briefingEnabled(db))) return { skipped: 'The Daily Briefing is switched off (aipolicy 2.0: one daily AI window for news only)' };
  const exists = (await db.query(`SELECT 1 FROM news_briefings WHERE day = $1`, [day])).rows.length;
  if (exists) return { skipped: 'exists' };
  const arts = (await db.query<any>(`SELECT id, headline, dek, category, jurisdictions, body FROM news_stories WHERE status = 'published' AND category IS DISTINCT FROM 'aipolicy-update' AND published_at > ($1::date + interval '1 day' - interval '24 hours') AND published_at <= $1::date + interval '1 day'
    ORDER BY editorial_score DESC NULLS LAST LIMIT 10`, [day])).rows;
  if (arts.length < 2) return { skipped: 'fewer than two articles published' };
  const s = await newsSettings(db);
  await budgetGate(db, s, s.models.write);
  const r = await ai.json({ task: 'news.daily', prompt: await getPrompt(db, 'news-daily'), schema, model: s.models.write ?? undefined, effort: 'low', maxTokens: 2500, ref: `daily:${day}`, 
    input: { day, articles: arts.map((a) => ({ id: a.id, headline: a.headline, subtitle: a.dek, category: a.category, countries: a.jurisdictions, first_paragraph: (a.body ?? '').split('\n\n')[0] })) } });
  const ids = new Set(arts.map((a) => a.id));
  // Ids belong in the id field only: remove any the model wrote into a sentence.
  const clean = (t: string) => t.replace(/\s*\((?:article\s+)?id:?\s*[0-9a-f-]{8,}\)/gi, '').replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '').replace(/\s+([.,;])/g, '$1').trim();
  const items = r.data.items.filter((i) => ids.has(i.id)).map((i) => ({ ...i, text: clean(i.text) }));
  r.data.intro = clean(r.data.intro);
  const texts = arts.map((a) => [a.headline, a.dek, a.body].join(' '));
  const nums = unknownNumbers([r.data.headline, r.data.intro, ...items.map((i) => i.text)].join(' '), texts);
  const checks = { ok: !nums.length && items.length >= 2 && items.length === r.data.items.length, unknownNumbers: nums, droppedItems: r.data.items.length - items.length };
  await db.query(`INSERT INTO news_briefings (day, headline, intro, items, status, checks, model, published_at) VALUES ($1,$2,$3,$4::jsonb,$5,$6::jsonb,$7,$8)`,
    [day, r.data.headline, r.data.intro, JSON.stringify(items.map((i) => ({ story_id: i.id, text: i.text }))), checks.ok ? 'published' : 'draft', JSON.stringify(checks), r.model, checks.ok ? new Date() : null]);
  // Readers who asked for it get a notification once the briefing is published (nothing is sent when push is not set up).
  if (checks.ok) await notify(db, 'briefing', { title: r.data.headline, body: r.data.intro.slice(0, 160), url: '/news/briefing/' }, 'daily briefing').catch(() => null);
  return { status: checks.ok ? 'published' : 'draft', items: items.length };
}
