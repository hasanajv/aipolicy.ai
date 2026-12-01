// npm run news:first-release -- [--day YYYY-MM-DD] [--confirm]
//
// The FIRST RELEASE of the daily "Top 5 in AI" digest (lead decision of 1 Dec 2026, under the owner's delegation of the
// first release: "approve whatever you think you are confident. Only when monthly updates happen, then I would want a human
// to check them and then approve from the admin"). One day only — the first — and only when a PROGRAM CHECK of each of its
// items passes; every later day is the owner's one-click approval (AI Policy News → Daily runs). No AI is called.
//
// The program check, per item (each recorded as a verdict in the verification store, target 'news'):
//   1. the source is not refused by robots.txt (the register's last crawl status, and the platform client honours robots);
//   2. the item's address is fetched (the platform's collector client) and answers;
//   3. the publisher's own headline, as listed, is found on the page (letters compared after the shared quote form;
//      case ignored);
//   4. the item's date lies inside the digest's window (36 hours before the digest was built, not after it).
// The day is approved under the AI-check account ("aipolicy first release — AI-checked") only if ALL items pass; otherwise
// nothing is written to the day and it waits for the owner. Either way, with --confirm the news first release is then
// closed: news was registered before it had a first-release path (aip_targets.news.first_release_open = false since
// migration 357 and that flag cannot be reopened), so the news first release counts as open while its
// first_release_closed_at is NULL and no day was ever published, and closing it stamps first_release_closed_at/by.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { createHttpClient, type HttpClient } from '../core/http.js';
import { fetchText, quoteForm } from '../modules/observatories/quoted.js';
import { createCampaign, addVerdicts, type VerdictInput } from '../modules/verification/store.js';
import { aiCheckAccount, FIRST_RELEASE_ACCOUNT } from '../modules/verification/ai-check-account.js';
import { approveDigest } from '../news/digest.js';

export const NEWS_WINDOW_HOURS = 36;
const CHECKER = 'program';   // the news-digest program check (no AI): headline on the page, date in the window, robots.txt
const form = (s: string) => quoteForm(s).toLowerCase();

export async function newsFirstReleaseOpen(db: Pick<Db, 'query'>) {
  const t = (await db.query<{ closed: string | null }>(`SELECT first_release_closed_at::text AS closed FROM aip_targets WHERE id = 'news'`)).rows[0];
  const published = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM news_digests WHERE status = 'published' OR published_at IS NOT NULL`)).rows[0]!.n;
  return !!t && !t.closed && published === 0;
}

export async function newsFirstRelease(db: Db, o: { day?: string | null; confirm: boolean; http?: HttpClient }) {
  const day = o.day ?? (await db.query<{ d: string | null }>(`SELECT max(day)::text AS d FROM news_digests`)).rows[0]?.d;
  if (!day) return { refused: 'No digest has been built yet.' };
  if (!(await newsFirstReleaseOpen(db))) return { day, refused: 'The first release of the news digest is closed: every day is approved by the owner (AI Policy News → Daily runs).' };
  const d = (await db.query<{ status: string; built_at: string }>(`SELECT status, built_at FROM news_digests WHERE day = $1`, [day])).rows[0];
  if (!d) return { day, refused: 'No digest for this day.' };
  const items = (await db.query<{ id: string; rank: number; headline: string; url: string; source_id: string | null; source_name: string; published_at: string | null; status: string }>(
    `SELECT id::text, rank, headline, url, source_id, source_name, published_at, status FROM news_digest_items WHERE day = $1 ORDER BY rank`, [day])).rows;
  if (!items.length) return { day, refused: 'The day has no items.' };
  const http = o.http ?? createHttpClient({ purpose: 'news' });
  const built = new Date(d.built_at).getTime();
  const checks: (VerdictInput & { ok: boolean; problems: string[] })[] = [];
  for (const it of items) {
    const problems: string[] = [];
    const src = it.source_id ? (await db.query<{ last_status: string | null }>(`SELECT last_status FROM news_sources WHERE id = $1`, [it.source_id])).rows[0] : null;
    if (src?.last_status === 'robots') problems.push('the source is refused by robots.txt');
    const page = await fetchText(http, it.url, { maxBytes: 5_000_000 });
    if (!page.ok) problems.push(`the page did not answer (${page.error ?? page.status})`);
    const found = page.ok && form(page.text).includes(form(it.headline));
    if (page.ok && !found) problems.push('the publisher\'s headline was not found on the page');
    const at = it.published_at ? new Date(it.published_at).getTime() : NaN;
    const inWindow = Number.isFinite(at) && at <= built + 3600e3 && at >= built - NEWS_WINDOW_HOURS * 3600e3;
    if (!inWindow) problems.push(`the date ${it.published_at ?? '(none)'} is outside the ${NEWS_WINDOW_HOURS}-hour window before ${d.built_at}`);
    checks.push({ ok: !problems.length, problems, pid: `news-digest:${day}/${it.id}`, subjectRef: `${day} #${it.rank} ${it.source_name}`, field: 'headline on page, date in window, robots',
      verdict: problems.length ? (page.ok ? 'not_found' : 'unreachable') : 'confirmed', expected: it.headline, found: found ? it.headline : null, sourceUrl: it.url, quoteFound: page.ok ? found : null,
      retrievedAt: new Date().toISOString(), note: problems.join('; ') || 'headline found on the page; date inside the window; source allowed by robots.txt', raw: { final_verdict: problems.length ? 'needs_person' : 'confirmed', rank: it.rank, published_at: it.published_at } });
  }
  const allPass = checks.every((c) => c.ok);
  const summary = checks.map((c) => ({ item: c.subjectRef, ok: c.ok, problems: c.problems }));
  if (!o.confirm) return { day, dry_run: true, items: items.length, all_pass: allPass, would_approve: allPass ? items.length : 0, checks: summary };

  // the verdicts are recorded whatever the outcome (append-only)
  const campaign = await createCampaign(db, { targetId: 'news', kind: 'first_release', checker: CHECKER, sampler: 'all', n: items.length, createdBy: 'news:first-release',
    note: `Program check of the digest of ${day} (headline on the page, date in the window, robots.txt); no AI.` });
  const ids = await addVerdicts(db, campaign, checks.map(({ ok: _ok, problems: _p, ...v }) => v));
  const staff = await aiCheckAccount(db);
  let approved = 0;
  if (allPass && d.status === 'pending') {
    const r = await approveDigest(db, day, FIRST_RELEASE_ACCOUNT.name, []);
    approved = r.approvedNow;
  }
  await db.query(`INSERT INTO admin_audit (actor_id, actor_name, action, target, detail) VALUES ($1,$2,$3,'news',$4::jsonb)`,
    [staff.id, staff.name, allPass ? `News digest ${day}: first-release approval (AI-checked, program check): ${approved} items` : `News digest ${day}: program check failed — left for the owner`,
      JSON.stringify({ basis: 'first_release_ai_checked', day, campaign, verdicts: ids, approval_ref: `aip_verdicts:${ids.join(',')}`, checks: summary })]);
  // close the news first release: every later day is the owner's one-click approval
  await db.query(`UPDATE aip_targets SET first_release_closed_at = now(), first_release_closed_by = $1 WHERE id = 'news' AND first_release_closed_at IS NULL`,
    ['news:first-release (lead engineer, owner decision of 1 Dec 2026)']);
  await db.query(`INSERT INTO admin_audit (actor_id, actor_name, action, target, detail) VALUES (NULL,$1,'First release closed','news',$2::jsonb)`,
    ['news:first-release', JSON.stringify({ note: `After the digest of ${day}: every later day is approved by the owner.` })]);
  return { day, dry_run: false, all_pass: allPass, approved, campaign, verdicts: ids, checks: summary, closed: true };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.env.AI_ENABLED = '0';
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const args = process.argv.slice(2);
  const day = args.includes('--day') ? args[args.indexOf('--day') + 1] : null;
  const db = await openDb(loadConfig().databaseUrl);
  try { console.log(JSON.stringify(await newsFirstRelease(db, { day, confirm: args.includes('--confirm') }), null, 1)); }
  finally { await db.close(); }
}
