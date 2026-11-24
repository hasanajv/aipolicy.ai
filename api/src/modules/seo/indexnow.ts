// IndexNow (owner decision D6, 24 Nov 2026; docs/SEO-ARCHITECTURE.md §2.8): tells the search engines that take part
// (Bing, Yandex, Seznam, Naver …, through api.indexnow.org) which addresses of aipolicy.ai were added, changed or removed.
//
// Only addresses that really exist are sent: the worker job "indexnow" reads the LIVE site's sitemaps (the deployed
// build, so a page is announced only once it is online), compares them with the sitemaps it saw at its last notification
// and sends the difference — new addresses, addresses whose lastmod changed, and addresses that left the sitemaps
// (published, modified, removed). The first run only records what is there. Before sending, it checks that the key file
// https://aipolicy.ai/<key>.txt holds the key. Nothing about visitors is read, sent or kept; the key is public by design.
// Off unless INDEXNOW_KEY is set (deploy/setup.sh writes it on the production server).
import type { Db } from '../../db.js';

export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
const BATCH = 10_000;
type Fetcher = (url: string, init?: RequestInit) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>;

export function parseSitemap(xml: string): { kind: 'index' | 'urlset'; entries: { loc: string; lastmod: string | null }[] } {
  const kind = /<sitemapindex\b/.test(xml) ? 'index' : 'urlset';
  const entries = [...xml.matchAll(/<(?:url|sitemap)>([\s\S]*?)<\/(?:url|sitemap)>/g)].map((m) => ({
    loc: (/<loc>([^<]+)<\/loc>/.exec(m[1]!)?.[1] ?? '').replace(/&amp;/g, '&').trim(),
    lastmod: /<lastmod>([^<]+)<\/lastmod>/.exec(m[1]!)?.[1]?.trim() ?? null,
  })).filter((e) => e.loc);
  return { kind, entries };
}

/** Every address of the live sitemaps under `site` (index and its files; other hosts are ignored). */
export async function liveSitemap(site: string, fetcher: Fetcher): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  const get = async (url: string) => { const r = await fetcher(url, { signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return r.text(); };
  const index = parseSitemap(await get(`${site}/sitemap-index.xml`));
  const files = index.kind === 'index' ? index.entries.map((e) => e.loc).filter((u) => u.startsWith(`${site}/`)) : [];
  if (index.kind === 'urlset') for (const e of index.entries) out[e.loc] = e.lastmod;
  for (const f of files) for (const e of parseSitemap(await get(f)).entries) if (e.loc.startsWith(`${site}/`)) out[e.loc] = e.lastmod;
  return out;
}

export function sitemapDiff(before: Record<string, string | null>, after: Record<string, string | null>) {
  const added = Object.keys(after).filter((u) => !(u in before));
  const changed = Object.keys(after).filter((u) => u in before && after[u] && after[u] !== before[u]);
  const removed = Object.keys(before).filter((u) => !(u in after));
  return { added, changed, removed };
}

export interface IndexNowOptions { key?: string | null; site?: string; fetcher?: Fetcher; now?: Date }
export async function notifyIndexNow(db: Db, o: IndexNowOptions = {}) {
  const key = o.key === undefined ? process.env.INDEXNOW_KEY : o.key;
  if (!key) return { action: 'disabled' as const };
  if (!/^[A-Za-z0-9-]{8,128}$/.test(key)) return { action: 'invalid_key' as const };
  const site = (o.site ?? 'https://aipolicy.ai').replace(/\/$/, '');
  const fetcher: Fetcher = o.fetcher ?? ((url, init) => fetch(url, init));
  const now = (o.now ?? new Date()).toISOString();
  const setStatus = (status: string, extra: Record<string, unknown> = {}) =>
    db.query(`UPDATE seo_site_state SET indexnow_status = $1, indexnow_at = $2${extra.snapshot ? ', sitemap_snapshot = $3::jsonb, indexnow_last = $4::jsonb' : ''} WHERE id = 1`,
      extra.snapshot ? [status, now, JSON.stringify(extra.snapshot), JSON.stringify(extra.last ?? null)] : [status, now]);
  let after: Record<string, string | null>;
  try { after = await liveSitemap(site, fetcher); } catch (e) { await setStatus(`sitemaps not read: ${(e as Error).message.slice(0, 160)}`); return { action: 'failed' as const, error: 'sitemaps' }; }
  const s = (await db.query<{ sitemap_snapshot: Record<string, string | null> | null }>(`SELECT sitemap_snapshot FROM seo_site_state WHERE id = 1`)).rows[0];
  if (!s?.sitemap_snapshot) { await setStatus('baseline recorded', { snapshot: after, last: { added: 0, changed: 0, removed: 0, sent: 0 } }); return { action: 'baseline' as const, urls: Object.keys(after).length }; }
  const d = sitemapDiff(s.sitemap_snapshot, after);
  const urls = [...d.added, ...d.changed, ...d.removed];
  const counts = { added: d.added.length, changed: d.changed.length, removed: d.removed.length, sent: 0 };
  if (!urls.length) { await setStatus('nothing changed'); return { action: 'unchanged' as const }; }
  try {
    const k = await fetcher(`${site}/${key}.txt`, { signal: AbortSignal.timeout(10_000) });
    if (!k.ok || (await k.text()).trim() !== key) { await setStatus('key file missing or different on the site'); return { action: 'failed' as const, error: 'key_file' }; }
  } catch { await setStatus('key file not read'); return { action: 'failed' as const, error: 'key_file' }; }
  const host = new URL(site).host;
  for (let i = 0; i < urls.length; i += BATCH) {
    const r = await fetcher(INDEXNOW_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({ host, key, keyLocation: `${site}/${key}.txt`, urlList: urls.slice(i, i + BATCH) }) }).catch(() => ({ ok: false, status: 0, text: async () => '' }));
    if (!(r.status === 200 || r.status === 202)) { await setStatus(`IndexNow answered ${r.status || 'nothing'}; tried again next run`); return { action: 'failed' as const, error: 'indexnow', status: r.status, ...counts }; }
    counts.sent += Math.min(BATCH, urls.length - i);
  }
  await setStatus('sent', { snapshot: after, last: counts });
  return { action: 'sent' as const, ...counts };
}
