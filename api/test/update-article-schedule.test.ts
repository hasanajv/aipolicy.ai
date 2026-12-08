// "aipolicy update" articles spread over the weeks after a job (Monday prompt of 7 Dec 2026, Phase 5 step 4b): an article
// may be scheduled; it waits as "scheduled" (not public), the news publisher releases it when due, the weekly limit is
// counted around the date it appears, and the monthly import writes articles from committed files (once). No network.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';
import { writeUpdateArticle, listUpdateArticles } from '../src/news/update-articles.js';
import { publishDue } from '../src/news/publish.js';
import { monthlyImport } from '../src/jobs/monthly-import.js';

const DAY = 86_400_000;
const launch = (name: string) => ({ name, path: '/intelligence-hub/law-and-standards/bills/', one_line: 'Where each AI bill stands, step by step, with the date of each step and a link to the official record.', records: 11, jurisdictions: 2 });
const bill = (i: number) => ({ bill: `Bill ${i}`, jurisdiction: 'Example State', stage_label: 'passed the Senate', date: '2026-11-30', path: '/intelligence-hub/record/?id=b' });

describe('Phase 5: scheduled "aipolicy update" articles', () => {
  it('a scheduled article is not public until due, then the news publisher publishes it', async () => {
    const ctx = await setup();
    const { db } = ctx;
    const at = new Date(Date.now() + 3 * DAY);
    const r = await writeUpdateArticle(db, 'launch', 'launch:test-bills', launch('Bills step by step'), { by: 'test', scheduledFor: at });
    expect(r.created).toBe(true);
    const s1 = (await db.query<any>(`SELECT status, published_at, scheduled_for FROM news_stories WHERE id = $1`, [r.article.story_id])).rows[0];
    expect(s1.status).toBe('scheduled');
    expect(s1.published_at).toBeNull();
    expect(new Date(s1.scheduled_for).toISOString()).toBe(at.toISOString());
    expect(JSON.stringify(await (await ctx.callAnon('GET', '/v1/news?category=aipolicy-update')).json())).not.toContain('Bills step by step');
    const l = await listUpdateArticles(db);
    expect(l.items.find((x: any) => x.id === Number(r.article.id))?.state).toBe('scheduled');
    expect(l.counts.scheduled).toBe(1);
    // due: the publisher releases it
    await db.query(`UPDATE news_stories SET scheduled_for = now() - interval '1 minute' WHERE id = $1`, [r.article.story_id]);
    expect((await publishDue(db)).published).toBeGreaterThanOrEqual(1);
    expect((await db.query<any>(`SELECT status FROM news_stories WHERE id = $1`, [r.article.story_id])).rows[0].status).toBe('published');
    expect((await listUpdateArticles(db)).items.find((x: any) => x.id === Number(r.article.id))?.state).toBe('published');
    // a date in the past publishes at once
    const p = await writeUpdateArticle(db, 'launch', 'launch:test-past', launch('Compare proposals'), { by: 'test', scheduledFor: new Date(Date.now() - DAY) });
    expect((await db.query<any>(`SELECT status FROM news_stories WHERE id = $1`, [p.article.story_id])).rows[0].status).toBe('published');
  });

  it('the weekly limit counts articles on the dates they appear', async () => {
    const { db } = await setup();
    const in20 = (d: number) => new Date(Date.now() + (20 + d) * DAY);
    for (let i = 0; i < 3; i++) expect((await writeUpdateArticle(db, 'bill_stage', `bill:s${i}`, bill(i), { by: 'test', scheduledFor: in20(i) })).created).toBe(true);
    // three in the week around day 20 to 22: a fourth on day 23 is refused, one today and one on day 40 are not
    expect((await writeUpdateArticle(db, 'bill_stage', 'bill:s3', bill(3), { by: 'test', scheduledFor: in20(3) })).skipped).toMatch(/weekly_limit/);
    expect((await writeUpdateArticle(db, 'bill_stage', 'bill:now', bill(4), { by: 'test' })).created).toBe(true);
    expect((await writeUpdateArticle(db, 'bill_stage', 'bill:s40', bill(5), { by: 'test', scheduledFor: in20(20) })).created).toBe(true);
  });

  it('the monthly import writes update articles from committed files, once', async () => {
    const { db } = await setup();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ua-import-'));
    const m = path.join(dir, '2026-12');
    fs.mkdirSync(path.join(m, 'update-articles'), { recursive: true });
    fs.writeFileSync(path.join(m, 'update-articles', 'a.json'), JSON.stringify({ kind: 'launch', subject_key: 'launch:test-import', facts: launch('Bills step by step') }));
    fs.writeFileSync(path.join(m, 'update-articles', 'b.json'), JSON.stringify({ kind: 'launch', subject_key: 'launch:test-import-later', publish_at: new Date(Date.now() + 5 * DAY).toISOString(), facts: launch('Compare proposals') }));
    fs.writeFileSync(path.join(m, 'manifest.json'), JSON.stringify({ month: '2026-12', steps: [
      { id: 'update-a', importer: 'update-article', file: 'update-articles/a.json' },
      { id: 'update-b', importer: 'update-article', file: 'update-articles/b.json' },
      { id: 'update-h', importer: 'update-article', file: 'update-articles/h.json' }] }));
    fs.writeFileSync(path.join(m, 'update-articles', 'h.json'), JSON.stringify({ kind: 'launch', subject_key: 'launch:test-import-held', hold: 'Wording to check by the owner.', facts: launch('Held tool') }));
    const r1 = await monthlyImport(db, { dir });
    expect(r1.loaded.map((x) => x.counts.state)).toEqual(['published', 'scheduled', 'held']);
    expect(r1.loaded[2]!.counts.held_reason).toBe('Wording to check by the owner.');
    const r2 = await monthlyImport(db, { dir });
    expect(r2.loaded).toEqual([]);
    expect(r2.skipped.length).toBe(3);
    expect((await db.query<any>(`SELECT count(*)::int AS n FROM news_update_articles WHERE subject_key LIKE 'launch:test-import%'`)).rows[0].n).toBe(3);
    // a round-up is never written from a file
    fs.writeFileSync(path.join(m, 'update-articles', 'c.json'), JSON.stringify({ kind: 'roundup', subject_key: 'roundup:2026-12', facts: {} }));
    fs.writeFileSync(path.join(m, 'manifest.json'), JSON.stringify({ month: '2026-12', steps: [{ id: 'update-c', importer: 'update-article', file: 'update-articles/c.json' }] }));
    await expect(monthlyImport(db, { dir })).rejects.toThrow(/round-up/);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
