// AI Policy News, publication: versions, slugs, approval, scheduling, publication, corrections, unpublishing, archive.
// Every change to an article's text or metadata is saved as a numbered version with who made it; the original source
// items are never changed. Approval is a person's decision (or automatic publication for stories that qualify).
import type { Db } from '../db.js';
import { slugOf } from '../intel/taxonomy.js';
import { newsSettings } from './config.js';
import { regionsOf } from './stages.js';

const EDITABLE = ['headline', 'dek', 'body', 'category', 'tags', 'jurisdictions', 'event_date', 'image_asset_id', 'breaking', 'priority'] as const;
type Editable = (typeof EDITABLE)[number];
const SNAP = `headline, dek, body, category, tags, jurisdictions, regions, event_date, image_asset_id, breaking, scheduled_for, slug, status, words`;

export async function saveVersion(db: Db, storyId: string, source: 'ai' | 'editor' | 'system', editor: string | null, note: string | null) {
  const s = (await db.query<any>(`SELECT ${SNAP}, version FROM news_stories WHERE id = $1`, [storyId])).rows[0];
  if (!s) return null;
  const last = (await db.query<{ v: number | null }>(`SELECT max(version) AS v FROM news_story_versions WHERE story_id = $1`, [storyId])).rows[0]?.v ?? 0;
  const v = last + 1;
  const { version: _v, ...data } = s;
  await db.query(`INSERT INTO news_story_versions (story_id, version, data, source, editor, note) VALUES ($1,$2,$3::jsonb,$4,$5,$6)`, [storyId, v, JSON.stringify(data), source, editor, note]);
  await db.query(`UPDATE news_stories SET version = $2 WHERE id = $1`, [storyId, v]);
  return v;
}

const RESERVED = new Set(['section', 'sections', 'search', 'region', 'regions', 'briefing', 'bookmarks', 'article', 'page', 'tag', 'country', 'latest', 'feed', 'sitemap']);
export async function slugFor(db: Db, headline: string) {
  let base = slugOf(headline).split('-').slice(0, 10).join('-').slice(0, 80) || 'story';
  if (RESERVED.has(base)) base = `${base}-story`;   // words the site uses for its own pages
  for (let i = 0; i < 50; i++) {
    const s = i ? `${base}-${i + 1}` : base;
    if (!(await db.query(`SELECT 1 FROM news_stories WHERE slug = $1`, [s])).rows.length) return s;
  }
  return `${base}-${Date.now().toString(36)}`;
}

const words = (s: string | null) => (s ?? '').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** An editor's change. Published articles get a public "updated" time and, if given, a correction or update note. */
export async function editStory(db: Db, id: string, patch: Partial<Record<Editable, any>>, by: string, note?: { kind: 'correction' | 'update'; text: string } | null) {
  const s = (await db.query<any>('SELECT * FROM news_stories WHERE id = $1', [id])).rows[0];
  if (!s) throw new Error('not found');
  const cols = (Object.keys(patch) as Editable[]).filter((k) => EDITABLE.includes(k));
  if (!cols.length && !note) return s.version;
  const vals = cols.map((k) => patch[k]);
  const extra: string[] = [];
  if (cols.includes('jurisdictions')) { extra.push(`regions = $${cols.length + 2}`); vals.push(regionsOf(patch.jurisdictions ?? [])); }
  if (cols.includes('body')) { extra.push(`words = $${cols.length + 2 + (cols.includes('jurisdictions') ? 1 : 0)}`); vals.push(words(patch.body)); }
  const set = [...cols.map((k, i) => `${k} = $${i + 2}`), ...extra, 'edited = true', 'updated_at = now()'];
  if (s.status === 'published' && cols.some((k) => ['headline', 'dek', 'body', 'event_date'].includes(k))) set.push('public_updated_at = now()');
  await db.query(`UPDATE news_stories SET ${set.join(', ')} WHERE id = $1`, [id, ...vals]);
  if (note?.text) await db.query(`UPDATE news_stories SET corrections = corrections || $2::jsonb, public_updated_at = now() WHERE id = $1`, [id, JSON.stringify([{ at: new Date().toISOString(), kind: note.kind, text: note.text }])]);
  // A slug is fixed once published (links must keep working); before that it follows the headline.
  if (cols.includes('headline') && s.status !== 'published' && !s.published_at) await db.query(`UPDATE news_stories SET slug = $2 WHERE id = $1`, [id, await slugFor(db, patch.headline)]);
  // Re-approval: text changed after approval means the approval no longer covers what would be published.
  if (['approved', 'scheduled'].includes(s.status) && cols.some((k) => ['headline', 'dek', 'body'].includes(k)))
    await db.query(`UPDATE news_stories SET status = 'awaiting_verification', approved_by = NULL, approved_at = NULL, scheduled_for = NULL WHERE id = $1`, [id]);
  const v = await saveVersion(db, id, 'editor', by, note?.text ?? `Edited: ${cols.join(', ')}`);
  // M7.6: the note also enters the article's public correction history (corr_entries), linked to this version.
  if (s.status === 'published' && note?.text && note.text.trim().length >= 5) await db.query(`INSERT INTO corr_entries (dataset, subject_type, subject_id, kind, entry_date, summary, version, version_source, origin, state, created_by, published_by, published_at)
    VALUES ('news', 'news_stories', $1, $2, current_date, $3, $4, CASE WHEN $4::int IS NULL THEN NULL ELSE 'news_story_versions' END, 'news.editStory', 'published', $5, $5, now())`, [id, note.kind === 'update' ? 'update' : 'correction', note.text.trim().slice(0, 1000), v, by]);
  return v;
}

/** The next free publication slot (UTC) at or after `from`: one story per slot. */
export async function nextSlot(db: Db, from = new Date()) {
  const s = await newsSettings(db);
  const taken = new Set((await db.query<{ t: string }>(`SELECT scheduled_for AS t FROM news_stories WHERE status = 'scheduled' AND scheduled_for > now()`)).rows.map((r) => new Date(r.t).toISOString()));
  for (let d = 0; d < 7; d++) for (const t of s.slots.times) {
    const [h, m] = t.split(':').map(Number);
    const at = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + d, h!, m!));
    if (at > from && !taken.has(at.toISOString())) return at;
  }
  return new Date(from.getTime() + 3600_000);
}

export async function approve(db: Db, id: string, by: string, when: 'now' | 'slot' | Date) {
  const s = (await db.query<any>('SELECT * FROM news_stories WHERE id = $1', [id])).rows[0];
  if (!s) throw new Error('not found');
  if (!['generated', 'awaiting_verification', 'approved', 'scheduled'].includes(s.status)) throw Object.assign(new Error(`cannot approve from ${s.status}`), { code: 'wrong_status' });
  if (!s.headline || !s.body) throw Object.assign(new Error('no article text'), { code: 'incomplete' });
  const blocking = (s.quality?.checks ?? []).filter((c: any) => !c.ok && c.severity === 'block' && !c.overridden);
  if (blocking.length) throw Object.assign(new Error(`blocked by checks: ${blocking.map((c: any) => c.label).join('; ')}`), { code: 'checks_failed', checks: blocking });
  if (!(await db.query('SELECT 1 FROM news_items WHERE story_id = $1 LIMIT 1', [id])).rows.length) throw Object.assign(new Error('an article needs at least one traceable source'), { code: 'no_source' });
  const at = when === 'now' ? null : when === 'slot' ? await nextSlot(db) : when;
  await db.query(`UPDATE news_stories SET status = $2, approved_by = $3, approved_at = now(), scheduled_for = $4, decided_by = $3, decided_at = now(), updated_at = now() WHERE id = $1`,
    [id, at ? 'scheduled' : 'approved', by, at]);
  if (!at) await publishNow(db, id);
  await saveVersion(db, id, 'system', by, at ? `Approved, scheduled for ${at.toISOString()}` : 'Approved and published');
  return { status: at ? 'scheduled' : 'published', at: at?.toISOString() ?? null };
}

async function publishNow(db: Db, id: string) {
  await db.query(`UPDATE news_stories SET status = 'published', published_at = coalesce(published_at, now()), scheduled_for = NULL, updated_at = now() WHERE id = $1`, [id]);
  await rebuildSite(db);
}

/** Every minute: publish scheduled stories that are due, and stories approved automatically (at the next slot). */
export async function publishDue(db: Db) {
  const auto = (await db.query<{ id: string }>(`SELECT id FROM news_stories WHERE status = 'approved' AND approved_by = 'automatic publication' AND scheduled_for IS NULL AND published_at IS NULL`)).rows;
  for (const a of auto) await db.query(`UPDATE news_stories SET status = 'scheduled', scheduled_for = $2 WHERE id = $1`, [a.id, await nextSlot(db)]);
  const due = (await db.query<{ id: string }>(`SELECT id FROM news_stories WHERE status = 'scheduled' AND scheduled_for <= now()`)).rows;
  for (const d of due) { await publishNow(db, d.id); await saveVersion(db, d.id, 'system', null, 'Published at its scheduled time'); }
  return { scheduledAutomatically: auto.length, published: due.length };
}

export async function unpublish(db: Db, id: string, by: string, reason: string) {
  await db.query(`UPDATE news_stories SET status = 'awaiting_verification', approved_by = NULL, approved_at = NULL, scheduled_for = NULL, review_reasons = array_append(review_reasons, 'unpublished'), updated_at = now() WHERE id = $1`, [id]);
  await saveVersion(db, id, 'editor', by, `Taken off the site: ${reason}`);
  await rebuildSite(db);
}
export async function archive(db: Db, id: string, by: string) {
  await db.query(`UPDATE news_stories SET status = 'archived', archived_at = now(), updated_at = now() WHERE id = $1`, [id]);
  await saveVersion(db, id, 'editor', by, 'Archived');
  await rebuildSite(db);
}
export async function reject(db: Db, id: string, by: string, reason: string) {
  await db.query(`UPDATE news_stories SET status = 'rejected', reject_reason = $2, rejected_by_ai = false, decided_by = $3, decided_at = now(), updated_at = now() WHERE id = $1`, [id, reason, by]);
}

/** The website's article pages are built ahead of time. When SITE_REBUILD_HOOK is set (a deploy hook URL), a rebuild is
 *  requested after a publication change, at most every 10 minutes; until then the site's live article page serves it. */
let lastRebuild = 0;
async function rebuildSite(_db: Db) {
  const hook = process.env.SITE_REBUILD_HOOK;
  if (!hook || Date.now() - lastRebuild < 600_000) return false;
  lastRebuild = Date.now();
  try { await fetch(hook, { method: 'POST', signal: AbortSignal.timeout(10_000) }); return true; } catch { return false; }
}
