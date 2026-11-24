// Website rebuild after publication (owner decision D3, 24 Nov 2026; docs/SEO-ARCHITECTURE.md §2.4 item 5).
// The website's pages are built ahead of time. When SITE_REBUILD_HOOK is set (a Netlify deploy hook URL), the worker
// job "seo-rebuild" asks for a rebuild AT MOST EVERY 6 HOURS and ONLY IF SOMETHING CHANGED: it compares the hash of the
// SEO manifest (every dataset's published, eligible and built-noindex items with their dates, merges and key redirects,
// and the published news) with the hash of the last rebuild it asked for. Publication code may call requestSiteRebuild
// to record why (News does); it never calls the hook itself. Until the next build, the live templates serve new records.
import type { Db } from '../../db.js';

export const REBUILD_MIN_HOURS = 6;

/** Records that a publication change happened (shown in the job result); the next due check decides. */
export async function requestSiteRebuild(db: Db, reason: string) {
  await db.query(`UPDATE seo_site_state SET pending_reason = coalesce(pending_reason, $1) WHERE id = 1`, [reason.slice(0, 200)]);
}

export interface RebuildOptions {
  hook?: string | null;
  /** The current manifest hash (computed only when a rebuild could be requested). */
  hash: () => Promise<string>;
  now?: Date;
  fetcher?: (url: string, init: RequestInit) => Promise<{ ok: boolean; status: number }>;
  minHours?: number;
}
export type RebuildResult = { action: 'disabled' | 'throttled' | 'unchanged' | 'requested' | 'failed'; next_possible_at?: string; status?: number; reason?: string | null };

export async function maybeRebuildSite(db: Db, o: RebuildOptions): Promise<RebuildResult> {
  const hook = o.hook === undefined ? process.env.SITE_REBUILD_HOOK : o.hook;
  if (!hook) return { action: 'disabled' };
  const now = o.now ?? new Date();
  const s = (await db.query<any>(`SELECT * FROM seo_site_state WHERE id = 1`)).rows[0] ?? {};
  const gap = (o.minHours ?? REBUILD_MIN_HOURS) * 3600_000;
  if (s.rebuild_requested_at && now.getTime() - new Date(s.rebuild_requested_at).getTime() < gap)
    return { action: 'throttled', next_possible_at: new Date(new Date(s.rebuild_requested_at).getTime() + gap).toISOString(), reason: s.pending_reason ?? null };
  const hash = await o.hash();
  await db.query(`UPDATE seo_site_state SET rebuild_checked_at = $1 WHERE id = 1`, [now.toISOString()]);
  if (s.manifest_hash === hash) { await db.query(`UPDATE seo_site_state SET pending_reason = NULL WHERE id = 1`); return { action: 'unchanged' }; }
  const fetcher = o.fetcher ?? ((url: string, init: RequestInit) => fetch(url, init));
  let status = 0;
  try { status = (await fetcher(hook, { method: 'POST', signal: AbortSignal.timeout(10_000) })).status; } catch { status = 0; }
  if (status < 200 || status >= 300) {
    // Not recorded as requested: the next check tries again (still at most once per check interval).
    await db.query(`UPDATE seo_site_state SET rebuild_status = $1 WHERE id = 1`, [`failed: ${status || 'no answer'}`]);
    return { action: 'failed', status };
  }
  await db.query(`UPDATE seo_site_state SET manifest_hash = $1, rebuild_requested_at = $2, rebuild_status = 'requested', pending_reason = NULL WHERE id = 1`, [hash, now.toISOString()]);
  return { action: 'requested', status, reason: s.pending_reason ?? null };
}
