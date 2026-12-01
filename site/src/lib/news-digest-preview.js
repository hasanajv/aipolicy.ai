// The owner's REVIEW PREVIEW of the daily top AI stories (docs/NEWS-DIGEST.md; the pattern of obs-review-preview.js).
// Off unless the site is built with PUBLIC_NEWS_DIGEST_REVIEW_PREVIEW=1 — NEVER for production. Then the news page is
// built with the day's selection from the file named by NEWS_DIGEST_REVIEW_PREVIEW_FILE (written by
// `npm run news:digest-preview-export` in api/), under the label "Review preview — selected by the rules, not yet
// approved or published". Read at build time only; with the flag off nothing is read and the page shows approved days.
import fs from 'node:fs';

export const digestReviewPreview = import.meta.env.PUBLIC_NEWS_DIGEST_REVIEW_PREVIEW === '1';

/** The preview digest or null when the preview is off. A build with the flag but no file fails. */
export function previewDigest() {
  if (!digestReviewPreview) return null;
  const file = process.env.NEWS_DIGEST_REVIEW_PREVIEW_FILE;
  if (!file || !fs.existsSync(file)) throw new Error('PUBLIC_NEWS_DIGEST_REVIEW_PREVIEW=1 needs NEWS_DIGEST_REVIEW_PREVIEW_FILE: the JSON written by `npm run news:digest-preview-export -- --out <file>` (api/).');
  const d = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (d.mode !== 'review_preview') throw new Error('NEWS_DIGEST_REVIEW_PREVIEW_FILE is not a review-preview file.');
  return { day: d.day, sources: d.sources, items: d.items };
}
