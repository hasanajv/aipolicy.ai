// The news digest's first release (lead decision of 1 Dec 2026): one day, approved under the AI-checked basis only when the
// program check of EVERY item passes (page answers, publisher headline found, date inside the window, source not refused
// by robots.txt), recorded as verdicts; then the news first release is closed and every later day is the owner's.
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import type { Db } from '../src/db.js';
import type { HttpClient } from '../src/core/http.js';
import { newsFirstRelease, newsFirstReleaseOpen } from '../src/jobs/news-first-release.js';

const page = (title: string) => `<html><head><title>${title}</title></head><body><h1>${title}</h1><p>Story text.</p></body></html>`;
function fakeHttp(pages: Record<string, string | null>): HttpClient {
  return { purpose: 'news', userAgent: 't', robotsAgent: 't',
    request: async (url: string) => { const html = pages[url]; const body = Buffer.from(html ?? 'not found');
      return { url, finalUrl: url, status: html == null ? 404 : 200, ok: html != null, notModified: false, headers: new Headers(), contentType: 'text/html', mime: 'text/html', etag: null, lastModified: null,
        body, bytes: body.length, retrievedAt: new Date(), attempts: 1, ms: 1 }; },
    robots: async () => ({ allowed: true, status: 'ok' as any, sitemaps: [], crawlDelayMs: 0 }), raw: async () => new Response('') } as unknown as HttpClient;
}
async function digest(db: Db, day: string, items: { headline: string; url: string; hoursAgo: number }[]) {
  await db.query(`INSERT INTO news_digests (day, status, rule_version, built_at) VALUES ($1, 'pending', 'top5-v2 (1 Dec 2026)', now())`, [day]);
  for (const [i, it] of items.entries())
    await db.query(`INSERT INTO news_digest_items (day, rank, headline, source_name, url, published_at) VALUES ($1,$2,$3,'Publisher',$4, now() - make_interval(hours => $5))`, [day, i + 1, it.headline, it.url, it.hoursAgo]);
}

describe('news digest first release', () => {
  it('approves the day only when every item passes, records the verdicts, and closes the first release', async () => {
    const { db } = await setup();
    await digest(db, '2026-12-01', [{ headline: 'EU envoy sets out AI strategy', url: 'https://news.example.org/a', hoursAgo: 5 }, { headline: 'Regulator fines AI firm', url: 'https://news.example.org/b', hoursAgo: 10 }]);
    expect(await newsFirstReleaseOpen(db)).toBe(true);
    const http = fakeHttp({ 'https://news.example.org/a': page('EU envoy sets out AI strategy'), 'https://news.example.org/b': page('Regulator fines AI firm — Publisher') });
    const dry = await newsFirstRelease(db, { confirm: false, http });
    expect(dry).toMatchObject({ dry_run: true, all_pass: true, would_approve: 2 });
    expect((await db.query<any>(`SELECT count(*)::int AS n FROM news_digest_items WHERE status = 'approved'`)).rows[0].n).toBe(0);
    const r: any = await newsFirstRelease(db, { confirm: true, http });
    expect(r).toMatchObject({ all_pass: true, approved: 2, closed: true });
    const items = (await db.query<any>(`SELECT status, reviewed_by FROM news_digest_items ORDER BY rank`)).rows;
    expect(items.every((i) => i.status === 'approved' && i.reviewed_by === 'aipolicy first release — AI-checked')).toBe(true);
    expect((await db.query<any>(`SELECT count(*)::int AS n FROM aip_verdicts v JOIN aip_verify_campaigns c ON c.id = v.campaign_id WHERE c.target_id = 'news' AND v.verdict = 'confirmed'`)).rows[0].n).toBe(2);
    expect(await newsFirstReleaseOpen(db)).toBe(false);
    // the next day is the owner's
    await digest(db, '2026-12-02', [{ headline: 'Another story', url: 'https://news.example.org/c', hoursAgo: 2 }]);
    expect((await newsFirstRelease(db, { day: '2026-12-02', confirm: true, http: fakeHttp({ 'https://news.example.org/c': page('Another story') }) }) as any).refused).toMatch(/closed/);
  });

  it('leaves the day for the owner when one item fails (headline missing, page gone, or outside the window)', async () => {
    const { db } = await setup();
    await digest(db, '2026-12-01', [{ headline: 'Story one', url: 'https://news.example.org/1', hoursAgo: 3 }, { headline: 'Story two', url: 'https://news.example.org/2', hoursAgo: 50 }]);
    const r: any = await newsFirstRelease(db, { confirm: true, http: fakeHttp({ 'https://news.example.org/1': page('A different headline'), 'https://news.example.org/2': page('Story two') }) });
    expect(r.all_pass).toBe(false);
    expect(r.approved).toBe(0);
    expect(r.checks.map((c: any) => c.problems.join(' '))).toEqual([expect.stringMatching(/headline was not found/), expect.stringMatching(/outside the 36-hour window/)]);
    expect((await db.query<any>(`SELECT count(*)::int AS n FROM news_digest_items WHERE status = 'pending'`)).rows[0].n).toBe(2);
    expect(await newsFirstReleaseOpen(db)).toBe(false);   // closed all the same: the owner approves this day and every later one
  });
});
