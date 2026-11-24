// aipolicy Monthly (owner, 24 Nov 2026; migration 245; docs/AIPOLICY-MONTHLY.md): a finished monthly update run produces
// a DRAFT built from what was published in the period (and only that) plus the month's AI Policy News articles; with AI
// paused no model is called; the public gate runs before approval and before sending; nothing goes out without approval.
import { describe, it, expect } from 'vitest';
import { setup, staffCaller, validReport } from './helpers.js';
import { fakeAi } from '../src/ai/llm.js';
import { weeklyTick } from '../src/weekly/run.js';
import { sendEdition, monthlyPeriod } from '../src/weekly/editions.js';

const json = async (r: Response) => (await r.json()) as any;
// Any AI call would fail the test: AI stays paused, the draft is built from templates.
const noAi = fakeAi((task) => { throw new Error(`no AI call expected (${task})`); });

async function seed(ctx: any) {
  const q = (sql: string, p: unknown[] = []) => ctx.db.query(sql, p);
  // Incident Map: published in the period; in review (never public); published before the period and updated in it.
  await q(`INSERT INTO im_cases (id, key, title, summary, country, state, published_at, first_published_at) VALUES
    ('IM-AAAAA1','k1','Published case of the month','A published summary.','GB','published', now(), now()),
    ('IM-BBBBB2','k2','Case still in review','Not public.','DE','in_review', NULL, NULL),
    ('IM-CCCCC3','k3','Older case updated this month','Older published summary.','FR','published', now() - interval '60 days', now() - interval '60 days')`);
  await q(`INSERT INTO rec_versions (subject_type, subject_id, version, snapshot, changes, content_hash, pub_state, native_state, changed_by, origin, at) VALUES
    ('im_cases','IM-CCCCC3',1,'{}','{}','a','published','published','test','test', now() - interval '60 days'),
    ('im_cases','IM-CCCCC3',2,'{}','{"summary":{"from":"x","to":"y"}}','b','published','published','test','test', now())`);
  await q(`INSERT INTO intel_records (kind, subtype, country, title, summary, state, published_at) VALUES ('legal','law','FR','Sample AI law published this month','Its published summary.','published', now()),
    ('legal','law','IT','Draft record not verified','Not public.','awaiting_verification', NULL)`);
  // AI Policy News: one published article in the period (with its approved summary), one draft.
  await q(`INSERT INTO news_stories (status, slug, headline, dek, body, category, jurisdictions, published_at) VALUES
    ('published','month-article','Regulator publishes AI guidance','The approved summary of the article.','Body text.','policy','{EU}', now()),
    ('awaiting_verification','draft-article','Unpublished draft article','Draft dek.','Draft body.','policy','{EU}', NULL)`);
  // Subscribers: one confirmed (monthly, the default), one carried over with the old weekly value, one pending.
  await q(`INSERT INTO subscriptions (email, email_hash, status, unsub_token_hash, confirmed_at) VALUES ('reader@example.org','h1','confirmed','t1',now()), ('pending@example.org','h2','pending','t2',null)`);
  await q(`INSERT INTO subscriptions (email, email_hash, status, unsub_token_hash, confirmed_at, frequency) VALUES ('old-weekly@example.org','h3','confirmed','t3',now(),'weekly')`);
}

describe('aipolicy Monthly: automatic draft after a monthly update', () => {
  it('migration 245: new subscribers default to monthly; existing editions are weekly; the schedule is monthly', async () => {
    const ctx = await setup();
    await ctx.db.query(`INSERT INTO subscriptions (email, email_hash, status, unsub_token_hash) VALUES ('x@example.org','hx','pending','tx')`);
    expect((await ctx.db.query<any>(`SELECT frequency FROM subscriptions WHERE email_hash = 'hx'`)).rows[0].frequency).toBe('monthly');
    const s = (await ctx.db.query<any>(`SELECT value FROM settings WHERE key = 'newsletter.schedule'`)).rows[0].value;
    expect(s).toMatchObject({ cadence: 'monthly', afterMonthlyUpdate: true, monthDay: null });
    expect(s.weekday).toBeUndefined();
    expect((await ctx.db.query<any>(`SELECT name, update_frequency FROM ds_datasets WHERE id = 'weekly'`)).rows[0]).toEqual({ name: 'aipolicy Monthly', update_frequency: 'monthly' });
    // Period: since the previous monthly edition, otherwise the calendar month (the month before, early in a month).
    expect(await monthlyPeriod(ctx.db, '2026-11-24')).toEqual({ start: '2026-11-01', end: '2026-11-24' });
    expect(await monthlyPeriod(ctx.db, '2026-12-03')).toEqual({ start: '2026-11-01', end: '2026-12-03' });
    await ctx.db.query(`INSERT INTO newsletter_editions (period_start, period_end, created_by, cadence) VALUES ('2026-10-01','2026-10-28','t','monthly'), ('2026-11-10','2026-11-16','t','weekly')`);
    expect(await monthlyPeriod(ctx.db, '2026-11-24')).toEqual({ start: '2026-10-29', end: '2026-11-24' });
  });

  it('a completed run produces a draft with only published items and the month\'s news; nothing is sent without approval', async () => {
    const ctx = await setup({ SMTP_URL: 'smtp://mail.example' }, { ai: noAi });
    const sent: any[] = [];
    const mail = async (m: any) => { sent.push(m); };
    await seed(ctx);
    await ctx.call('POST', '/v1/reports', validReport());   // a Bias Registry report: never in the newsletter
    const boss = await staffCaller(ctx, 'admin', 'Owner Admin');
    const ownerId = (await ctx.db.query<any>(`SELECT id FROM staff_users WHERE name = 'Owner Admin'`)).rows[0].id;
    // Nothing to draft while no run has finished.
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM newsletter_editions`)).rows[0].n).toBe(0);
    await ctx.db.query(`INSERT INTO mu_runs (status, requested_by, requested_by_id, ai_paused, finished_at, started_at) VALUES ('running','Owner Admin',$1,true,NULL,now())`, [ownerId]);
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM newsletter_editions`)).rows[0].n).toBe(0);   // still running
    const run = (await ctx.db.query<any>(`UPDATE mu_runs SET status = 'completed', finished_at = now() RETURNING id::int AS id`)).rows[0].id;

    const out = await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    expect(out.autoDraft).toMatchObject({ run, outcome: 'drafted' });
    const ed = (await ctx.db.query<any>(`SELECT * FROM newsletter_editions`)).rows;
    expect(ed).toHaveLength(1);
    expect(ed[0]).toMatchObject({ cadence: 'monthly', status: 'awaiting_approval', current_version: 1, approved_version: null });
    expect(Number(ed[0].mu_run_id)).toBe(run);
    const id = ed[0].id;
    const v = (await ctx.db.query<any>(`SELECT content, source, checks FROM newsletter_versions WHERE edition_id = $1 AND version = 1`, [id])).rows[0];
    expect(v.source).toBe('system');
    expect(v.checks.ok).toBe(true);
    const c = v.content;
    expect(c.drafting).toBe('template');
    const text = JSON.stringify(c);
    // Published items only.
    const im = c.datasets.find((d: any) => d.id === 'incident-map');
    expect(im.items.map((i: any) => [i.label, i.heading])).toEqual([['New', 'Published case of the month'], ['Updated', 'Older case updated this month']]);
    expect(c.datasets.find((d: any) => d.id === 'law-and-standards').items.map((i: any) => i.heading)).toEqual(['Sample AI law published this month']);
    for (const hidden of ['Case still in review', 'Draft record not verified', 'Unpublished draft article', 'Draft dek.']) expect(text).not.toContain(hidden);
    // The Bias Registry: no report, nothing but a published aggregate (none exists yet, so nothing at all).
    expect(c.datasets.some((d: any) => d.id === 'bias-registry')).toBe(false);
    const cands = (await ctx.db.query<any>(`SELECT ref FROM newsletter_candidates WHERE edition_id = $1`, [id])).rows.map((r: any) => r.ref);
    expect(cands.filter((r: string) => r.startsWith('registry:'))).toEqual([]);
    // The month's news: headline, date, link, its own approved summary.
    expect(c.news).toHaveLength(1);
    expect(c.news[0]).toMatchObject({ headline: 'Regulator publishes AI guidance', summary: 'The approved summary of the article.' });
    expect(c.news[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // Figures counted from the published records only (the in-review case is not counted).
    const fig = c.at_a_glance.find((a: any) => a.label === 'AI Incident Map');
    expect(fig.text).toContain('Published records now: 2, in 2 jurisdictions.');
    expect(fig.text).toContain('Newly published in the period: 1.');
    expect(fig.text).toContain('Updated in the period: 1.');
    // Rendered with links to the records and the article; the template disclosure, not the AI one.
    const html = await (await boss('GET', `/newsletter/editions/${id}/preview/email`)).text();
    expect(html).toContain('aipolicy MONTHLY');
    expect(html).toContain('In the news this month');
    expect(html).toContain('https://aipolicy.ai/news/month-article/');
    expect(html).toContain('/registry/incident-map/case/?id=IM-AAAAA1');
    expect(html).toContain('without AI-written text');
    expect(html).not.toContain('AI-assisted editorial briefing');

    // The owner is told: in the admin (newsletter centre, review list) and, with an e-mail service, by e-mail. No subscriber got anything.
    expect(sent.map((m) => m.subject)).toEqual([expect.stringMatching(/^aipolicy Monthly draft ready for review \(awaiting approval\)$/)]);
    expect(sent[0].text).toContain(`monthly update #${run}`);
    expect(sent.some((m) => /reader@|old-weekly@|pending@/.test(m.to))).toBe(false);
    const ov = await json(await boss('GET', '/newsletter/overview'));
    expect(ov).toMatchObject({ publication: 'aipolicy Monthly', cadence: 'monthly' });
    expect(ov.current).toMatchObject({ id, mu_run_id: run, run_link: `#/monthly-update/${run}` });
    expect(ov.autoDrafts[0]).toMatchObject({ run_id: run, outcome: 'drafted', edition_id: id, run_link: `#/monthly-update/${run}` });
    expect((await json(await boss('GET', `/newsletter/editions/${id}`))).monthlyUpdate).toMatchObject({ id: run, status: 'completed', link: `#/monthly-update/${run}` });

    // Handled once: another tick does nothing new.
    sent.length = 0;
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM newsletter_editions`)).rows[0].n).toBe(1);
    expect(sent).toEqual([]);

    // Not sent without approval: scheduling is refused, a direct send is refused, the worker sends nothing.
    expect((await boss('POST', `/newsletter/editions/${id}/schedule`, { now: true })).status).toBe(409);
    await expect(sendEdition(ctx.db, mail, ctx.cfg, id)).rejects.toMatchObject({ code: 'not_approved' });
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    expect(sent).toEqual([]);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM newsletter_deliveries`)).rows[0].n).toBe(0);

    // The owner asks for the draft again; the public gate runs before approval: a record unpublished meanwhile blocks it.
    expect((await boss('POST', `/newsletter/editions/${id}/regenerate`, {})).status).toBe(200);
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    expect((await ctx.db.query<any>(`SELECT current_version FROM newsletter_editions WHERE id = $1`, [id])).rows[0].current_version).toBe(2);
    await ctx.db.query(`UPDATE im_cases SET state = 'unpublished' WHERE id = 'IM-AAAAA1'`);
    const refused = await boss('POST', `/newsletter/editions/${id}/approve`, { version: 2 });
    expect(refused.status).toBe(409);
    expect((await json(refused)).error).toBe('no_longer_public');
    // Drafted again without it, approved, sent to confirmed subscribers (the carried-over weekly ones included).
    await boss('POST', `/newsletter/editions/${id}/regenerate`, {});
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    const v3 = (await ctx.db.query<any>(`SELECT content FROM newsletter_versions WHERE edition_id = $1 AND version = 3`, [id])).rows[0].content;
    expect(JSON.stringify(v3)).not.toContain('Published case of the month');
    expect((await boss('POST', `/newsletter/editions/${id}/approve`, { version: 3 })).status).toBe(200);
    // Approved, then a record it cites stops being public: held back at send time by the gate.
    await ctx.db.query(`UPDATE im_cases SET state = 'unpublished' WHERE id = 'IM-CCCCC3'`);
    expect((await boss('POST', `/newsletter/editions/${id}/schedule`, { now: true })).status).toBe(200);
    sent.length = 0;
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg).catch(() => null);
    expect(sent).toEqual([]);
    expect((await ctx.db.query<any>(`SELECT status FROM newsletter_editions WHERE id = $1`, [id])).rows[0].status).toBe('blocked');
    await ctx.db.query(`UPDATE im_cases SET state = 'published' WHERE id = 'IM-CCCCC3'`);
    await boss('POST', `/newsletter/editions/${id}/regenerate`, {});
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    expect((await boss('POST', `/newsletter/editions/${id}/approve`, { version: 4 })).status).toBe(200);
    expect((await boss('POST', `/newsletter/editions/${id}/schedule`, { now: true })).status).toBe(200);
    sent.length = 0;
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    expect(sent.map((m) => m.to).sort()).toEqual(['old-weekly@example.org', 'reader@example.org']);
    expect(sent[0].subject).toMatch(/^aipolicy Monthly No\. 1: What was published/);
    expect(sent[0].headers['List-Id']).toBe('aipolicy Monthly <monthly.aipolicy.ai>');
    const list = await json(await ctx.call('GET', '/v1/newsletter/editions'));
    expect(list.items[0]).toMatchObject({ number: 1, cadence: 'monthly', publication: 'aipolicy Monthly' });
  });

  it('keeps the Weekly archive as published', async () => {
    const ctx = await setup();
    const e = (await ctx.db.query<any>(`INSERT INTO newsletter_editions (number, status, period_start, period_end, created_by, cadence, current_version, approved_version, approved_hash, distributed_at)
      VALUES (7, 'distributed', '2026-11-10', '2026-11-16', 'schedule', 'weekly', 1, 1, 'h', now()) RETURNING id`)).rows[0].id;
    const content = { headline: 'An old weekly edition', intro: 'Intro.', editorial_note: '', key_developments: [], at_a_glance: [], sections: [], watch_next: [], platform: [] };
    await ctx.db.query(`INSERT INTO newsletter_versions (edition_id, version, content, content_hash, source) VALUES ($1, 1, $2::jsonb, 'h', 'ai')`, [e, JSON.stringify(content)]);
    const html = await (await ctx.call('GET', '/v1/newsletter/editions/7.html')).text();
    expect(html).toContain('aipolicy WEEKLY');
    expect(html).toContain('Your Weekly Briefing on Global Artificial Intelligence');
    expect(html).toContain('aipolicy Weekly is an AI-assisted editorial briefing: written with AI');
    expect(html).not.toContain('MONTHLY');
    expect((await json(await ctx.call('GET', '/v1/newsletter/editions/7'))).cadence).toBe('weekly');
  });
});
