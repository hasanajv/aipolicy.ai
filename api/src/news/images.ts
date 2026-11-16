// AI Policy News images: only images we have permission to use appear on the site.
//
//   1. publisher or official image   the preview image a source published with its article is recorded as a candidate.
//      It is approved automatically only when an admin has recorded a licence for that source (for example a
//      government whose photographs are public domain, or an institution with a CC BY reuse policy). Otherwise it
//      waits for an editor's licence decision and is never shown.
//   2. licensed image API             Openverse (openly licensed images with machine-readable licences), on request.
//   3. no image                       the site shows a designed typographic cover for the story's category.
// AI illustrations are never made automatically; an editor may request one for a specific story (labelled as such).
// Approved images are downloaded once (deduplicated by content hash) and stored as AVIF, WebP and JPEG in three widths.
import crypto from 'node:crypto';
import sharp from 'sharp';
import type { Db } from '../db.js';
import type { Fetcher } from './ingest.js';
import { publicHttpUrl, safeFetch, UA } from './web.js';

const WIDTHS = [480, 960, 1600] as const;
const MAX_BYTES = 15 * 1024 * 1024;
const GENERIC = /logo|favicon|placeholder|default|fallback|sprite|avatar|icon|blank|spacer|\.svg(\?|$)/i;
const OFFICIAL = new Set(['government', 'regulator', 'parliament', 'court', 'multilateral', 'standards']);

/** Record the images the story's sources published, approving those whose source licence is on record. */
export async function gatherImages(db: Db, storyId: string, alt: string | null, fetcher: Fetcher = fetch) {
  const rows = (await db.query<any>(`SELECT t.image_url, i.url AS page, x.name, x.category, x.image_policy, x.image_licence, x.image_licence_url, x.image_attribution, x.image_policy_set_by,
      (SELECT count(*)::int FROM news_item_texts t2 JOIN news_items i2 ON i2.id = t2.item_id WHERE t2.image_url = t.image_url AND i2.source_id = i.source_id) AS reuse
    FROM news_items i JOIN news_sources x ON x.id = i.source_id JOIN news_item_texts t ON t.item_id = i.id WHERE i.story_id = $1 AND t.image_url IS NOT NULL ORDER BY x.tier`, [storyId])).rows;
  let added = 0, approved = 0;
  for (const r of rows) {
    if (GENERIC.test(r.image_url) || r.reuse >= 3) continue;   // a logo, or a picture a site puts on many pages
    const licensed = r.image_policy === 'licensed' && r.image_licence;
    const ins = (await db.query<{ id: number }>(`INSERT INTO news_image_assets (story_id, kind, url, page_url, source_name, licence, licence_url, attribution, status, reason, alt)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (story_id, url) DO NOTHING RETURNING id`,
      [storyId, OFFICIAL.has(r.category) ? 'official' : 'publisher', r.image_url, r.page, r.name, licensed ? r.image_licence : null, licensed ? r.image_licence_url : null,
        licensed ? (r.image_attribution || `Photo: ${r.name}`) : null, 'candidate', licensed ? null : 'No licence on record for this source: needs an editor’s decision', alt])).rows[0];
    if (!ins) continue;
    added++;
    if (licensed) {
      try { await approveImage(db, ins.id, { by: `source licence (${r.image_policy_set_by ?? 'admin'})`, reason: `Licence recorded for ${r.name}: ${r.image_licence}` }, fetcher); approved++; } catch { /* stays a candidate */ }
    }
  }
  return { added, approved };
}

/** Download, convert and store an image; returns its content hash and size. Reuses stored files with the same hash. */
export async function storeImage(db: Db, url: string, fetcher: Fetcher = fetch) {
  const u = publicHttpUrl(url);
  if (!u) throw new Error('not a public http(s) address');
  const res = await safeFetch(u.toString(), fetcher, { headers: { 'User-Agent': UA, Accept: 'image/avif,image/webp,image/jpeg,image/png,image/*' }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = res.headers.get('content-type') ?? '';
  if (!/^image\/(jpeg|png|webp|avif|gif)/.test(type)) throw new Error(`not an image (${type || 'no type'})`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error('image larger than 15 MB');
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  const meta = await sharp(buf).metadata();
  if (!meta.width || !meta.height) throw new Error('unreadable image');
  if (meta.width < 400) throw new Error(`too small (${meta.width} px wide)`);
  const have = (await db.query(`SELECT 1 FROM news_image_variants WHERE sha256 = $1 LIMIT 1`, [sha])).rows.length;
  if (!have) {
    for (const w of WIDTHS) {
      if (w > meta.width && w !== WIDTHS[0]) continue;
      const base = sharp(buf).rotate().resize({ width: Math.min(w, meta.width), withoutEnlargement: true });
      for (const [format, out] of [['avif', base.clone().avif({ quality: 52 })], ['webp', base.clone().webp({ quality: 74 })], ['jpeg', base.clone().jpeg({ quality: 78, mozjpeg: true })]] as const) {
        const { data, info } = await out.toBuffer({ resolveWithObject: true });
        await db.query(`INSERT INTO news_image_variants (sha256, width, format, data, height, bytes) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`, [sha, info.width, format, data, info.height, data.length]);
      }
    }
  }
  return { sha, width: meta.width, height: meta.height, mime: type.split(';')[0]! };
}

/** Approve an image for publication. A licence and a credit line are required. */
export async function approveImage(db: Db, id: number, d: { by: string; reason?: string; licence?: string; licence_url?: string; attribution?: string; creator?: string; copyright_holder?: string; alt?: string }, fetcher: Fetcher = fetch) {
  const a = (await db.query<any>('SELECT * FROM news_image_assets WHERE id = $1', [id])).rows[0];
  if (!a) throw new Error('not found');
  const licence = d.licence ?? a.licence, attribution = d.attribution ?? a.attribution;
  if (!licence || !attribution) throw Object.assign(new Error('A licence and a credit line are required before an image can be used'), { code: 'licence_required' });
  const f = a.sha256 ? { sha: a.sha256, width: a.width, height: a.height, mime: a.mime } : await storeImage(db, a.url, fetcher);
  await db.query(`UPDATE news_image_assets SET status = 'approved', licence = $2, licence_url = coalesce($3, licence_url), attribution = $4, creator = coalesce($5, creator), copyright_holder = coalesce($6, copyright_holder),
      sha256 = $7, width = $8, height = $9, mime = $10, retrieved_at = now(), decided_by = $11, decided_at = now(), reason = coalesce($12, reason), alt = coalesce($13, alt) WHERE id = $1`,
    [id, licence, d.licence_url ?? null, attribution, d.creator ?? null, d.copyright_holder ?? null, f.sha, f.width, f.height, f.mime, d.by, d.reason ?? null, d.alt ?? null]);
  await db.query(`UPDATE news_stories SET image_asset_id = $2, updated_at = now() WHERE id = $1 AND (image_asset_id IS NULL OR $3)`, [a.story_id, id, true]);
  return { id, sha: f.sha };
}

export async function rejectImage(db: Db, id: number, by: string, reason: string) {
  const a = (await db.query<any>(`UPDATE news_image_assets SET status = 'rejected', decided_by = $2, decided_at = now(), reason = $3 WHERE id = $1 RETURNING story_id`, [id, by, reason])).rows[0];
  if (a) await db.query(`UPDATE news_stories SET image_asset_id = NULL WHERE id = $1 AND image_asset_id = $2`, [a.story_id, id]);
  return !!a;
}

/** Openly licensed images from Openverse (no key needed for low volumes). Candidates only: an editor approves. */
export async function searchOpenverse(db: Db, storyId: string, query: string, fetcher: Fetcher = fetch) {
  const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query.slice(0, 120))}&license=cc0,pdm,by,by-sa&page_size=12&mature=false`;
  const res = await fetcher(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Openverse HTTP ${res.status}`);
  const j: any = await res.json();
  let added = 0;
  for (const x of (j.results ?? []) as any[]) {
    if (!x.url || (x.width && x.width < 800)) continue;
    const licence = `${String(x.license ?? '').toUpperCase() === 'PDM' ? 'Public Domain Mark' : String(x.license ?? '').toUpperCase() === 'CC0' ? 'CC0' : `CC ${String(x.license).toUpperCase()}`}${x.license_version ? ` ${x.license_version}` : ''}`;
    const r = await db.query(`INSERT INTO news_image_assets (story_id, kind, url, page_url, source_name, creator, licence, licence_url, attribution, width, height, status, reason, alt)
      VALUES ($1,'licensed_api',$2,$3,$4,$5,$6,$7,$8,$9,$10,'candidate','Openly licensed (Openverse): check that it shows this story',$11) ON CONFLICT (story_id, url) DO NOTHING RETURNING id`,
      [storyId, x.url, x.foreign_landing_url ?? null, x.source ?? x.provider ?? 'Openverse', x.creator ?? null, licence, x.license_url ?? null,
        x.attribution ? String(x.attribution).replace(/\s+/g, ' ').slice(0, 300) : `${x.title ?? 'Image'} by ${x.creator ?? 'unknown'}, ${licence}`, x.width ?? null, x.height ?? null, x.title ?? null]);
    if (r.rows.length) added++;
  }
  return { added };
}

export interface PublicImage { src: string; width: number; height: number; widths: number[]; alt: string; credit: string; licence: string | null; licenceUrl: string | null; sourceUrl: string | null; kind: string }
/** The approved image of a story, for the public site; null when there is none (the site shows a designed cover). */
export async function publicImageOf(db: Db, assetId: number | null): Promise<PublicImage | null> {
  if (!assetId) return null;
  const a = (await db.query<any>(`SELECT a.*, (SELECT array_agg(DISTINCT v.width ORDER BY v.width) FROM news_image_variants v WHERE v.sha256 = a.sha256) AS widths FROM news_image_assets a WHERE a.id = $1 AND a.status = 'approved'`, [assetId])).rows[0];
  if (!a?.sha256 || !a.widths?.length) return null;
  const credit = a.kind === 'generated' ? 'Illustration: AI-generated for AIPolicy News' : a.attribution;
  return { src: `/v1/news/images/${a.sha256}`, width: a.width, height: a.height, widths: a.widths, alt: a.alt ?? '', credit, licence: a.licence, licenceUrl: a.licence_url, sourceUrl: a.page_url, kind: a.kind };
}
