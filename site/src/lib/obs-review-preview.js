// The owner's REVIEW PREVIEW of the observatories (docs/OBSERVATORIES.md §10). Off unless the site is built with
// PUBLIC_OBS_REVIEW_PREVIEW=1 — NEVER for production. Then the observatory pages are built with the collected candidates
// of the snapshot file named by OBS_REVIEW_PREVIEW_FILE (written by `npm run observatories:preview-export` in api/), under
// the label "Review preview — collected, not yet reviewed or published". Read at build time only; with the flag off,
// nothing is read and the pages show published items from the API.
import fs from 'node:fs';

export const reviewPreview = import.meta.env.PUBLIC_OBS_REVIEW_PREVIEW === '1';

let cache;
/** The snapshot ({ index, observatories }) or null when the preview is off. A build with the flag but no file fails. */
export function previewSnapshot() {
  if (!reviewPreview) return null;
  if (cache) return cache;
  const file = process.env.OBS_REVIEW_PREVIEW_FILE;
  if (!file || !fs.existsSync(file)) throw new Error('PUBLIC_OBS_REVIEW_PREVIEW=1 needs OBS_REVIEW_PREVIEW_FILE: the JSON written by `npm run observatories:preview-export -- --out <file>` (api/).');
  cache = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (cache.mode !== 'review_preview') throw new Error('OBS_REVIEW_PREVIEW_FILE is not a review-preview snapshot.');
  return cache;
}
