// Article text behind a news item, read only when the item becomes evidence for a selected story. robots.txt is
// honoured; nothing behind a login or paywall is fetched. Cached for 30 days (news_item_texts), then deleted.
import type { Db } from '../db.js';
import { politeGet, robotsAllowed, articleText, ogImage } from './web.js';
import type { Fetcher } from './ingest.js';

export async function textOf(db: Db, item: { id: string; url: string }, fetcher: Fetcher): Promise<string> {
  const cached = (await db.query<{ text: string | null }>('SELECT text FROM news_item_texts WHERE item_id = $1', [item.id])).rows[0];
  if (cached) return cached.text ?? '';
  let text = '', status = 'ok', image: string | null = null;
  try {
    if (!(await robotsAllowed(item.url, fetcher))) status = 'robots';
    else {
      const { res, body, tooLarge } = await politeGet(item.url, fetcher, 'text/html,application/xhtml+xml');
      status = !res.ok ? `http_${res.status}` : tooLarge ? 'too_large' : 'ok';
      if (status === 'ok') { text = articleText(body); image = ogImage(body, item.url); if (!text) status = 'empty'; }
    }
  } catch { status = 'error'; }
  await db.query('INSERT INTO news_item_texts (item_id, text, status, image_url) VALUES ($1,$2,$3,$4) ON CONFLICT (item_id) DO NOTHING', [item.id, text || null, status, image]);
  return text;
}
