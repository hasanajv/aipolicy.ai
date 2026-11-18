// Import of a repository snapshot of the AI Incident Map (api/data/incident-map/snapshot-<id>/).
//
//   npm run incidents:import-snapshot [-- <snapshot folder>] [--publish-established | --publish-preview]
//
// Upsert by `key`. The publication rule decides everything here:
//   - DEFAULT: every new case arrives `in_review`. Nothing is public until a person publishes it in the admin panel.
//   - --publish-established (for the preview/demo database ONLY): new cases with evidence grade A, collector
//     confidence high and an established legal status are published, with the publisher recorded as
//     "import (preview)". Everything else stays in review.
//   - --publish-preview (for the preview/demo database ONLY): publishes every case that passes the five blocking
//     points of the pre-publication checklist (required fields complete; at least one source that was reachable when
//     it was collected; the legal status has a source; the organisation's position is present when the matter is
//     alleged, pending or reported), whatever its status group. Evidence grade C with another status than "reported
//     only" is a warning, not a blocking point (since 18 November 2026: the public definition of grade C says the
//     status is shown as the sources report it). Publisher "import (preview)" as well.
//   - Both flags are REFUSED when NODE_ENV=production, unless INCIDENTS_ALLOW_PREVIEW_PUBLISH=1 is set for the command
//     (assertPreviewAllowed). A mistake is undone in the admin panel: Cases → select → "Unpublish selected" (admin).
//   - The hold list (hold_reason on a snapshot case, from <research folder>/build/hold.json): a held case is never
//     published by either flag. It stays in review with "Held for editorial decision: <reason>" shown to the editors.
//     A case the import itself published earlier and that is now held goes back to review. A hold that came from
//     the hold list is lifted when the list of a later snapshot no longer has the case (never a hold an editor set
//     or decided by hand), and the case can then be published by a preview flag like any other.
//   - A case that is already in the database NEVER changes its editorial state through the default import. With one
//     of the two preview flags, a case that is still in review and that no person has ever touched (no edit, no
//     note, no decision) may be published by the same rule. A case a person published, edited, rejected or
//     unpublished is never moved.
//   - A field an editor changed in the admin panel is never overwritten (im_cases.edited_fields; the sources and the
//     timeline each count as one field).
//   - A case that a PERSON published is not changed at all by an import: if the snapshot now differs, the difference
//     is kept on the case (import_pending) for a person to look at and apply (Apply / Set aside in the editor).
//   - A case the IMPORT ITSELF published (publisher "import (preview)", preview database) follows the snapshot: a
//     re-import, with or without a flag, updates it (status, title, summary, sources, timeline …), except the fields
//     an editor changed. No person ever approved its text, so the researchers' file stays its authority. If nobody
//     has touched it and the new row no longer passes the blocking points, it goes back to review.
// Safe to run again and again while the collectors are still adding cases.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { SNAPSHOT_ID, TEXT_FIELDS, ARRAY_FIELDS, NUMBER_FIELDS, INTERNAL_FIELDS } from './constants.js';
import { snapshotDir, isEstablishedForPreview } from './build-snapshot.js';
import { publicId, type CaseRow } from './validate.js';
import { addHistory, addChange, checklist, diffFields, setFields, replaceSources, replaceTimeline, sourcesOf, timelineOf, sourceContent, eventContent, ensureFeeds, yearOf, shapeRow, type FieldDiff } from './store.js';

export const PREVIEW_PUBLISHER = 'import (preview)';
const sha = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');
const IMPORT_FIELDS: string[] = [...TEXT_FIELDS, ...ARRAY_FIELDS, ...NUMBER_FIELDS, 'related', ...INTERNAL_FIELDS];

/** Read a snapshot folder and check its files against the checksums in its manifest. */
export function readSnapshot(dir: string): { manifest: any; rows: CaseRow[] } {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const b = fs.readFileSync(path.join(dir, 'cases.json.gz'));
  if (sha(b) !== manifest.files?.['cases.json.gz']?.sha256) throw new Error('snapshot file cases.json.gz does not match the checksum in manifest.json');
  const rows = JSON.parse(zlib.gunzipSync(b).toString('utf8')) as CaseRow[];
  if (rows.length !== manifest.counts?.cases) throw new Error(`snapshot has ${rows.length} cases, its manifest says ${manifest.counts?.cases}`);
  return { manifest, rows };
}

export type PreviewMode = 'established' | 'preview' | null;
// Evidence grade C with a status other than "reported only" is NOT here (it was between the audit of 18 November 2026 and
// the owner's decision of the same day): the public definition of grade C now says that the status shown is as the press
// or NGO sources report it, and the checklist lists the combination as a warning that does not block.
const BLOCKING = ['required', 'source', 'status_source', 'subject_position'];
/** Would the import publish this snapshot row in the given preview mode? */
export function previewPublishable(row: CaseRow, mode: PreviewMode): boolean {
  if (row.hold_reason) return false;
  if (mode === 'established') return isEstablishedForPreview(row);
  if (mode !== 'preview') return false;
  const open = checklist({ ...row, status_source_url: row.sources[0]?.url ?? null, sources: row.sources.map((s) => ({ ...s, ok: null })) }).filter((x) => !x.ok).map((x) => x.id);
  return !open.some((id) => BLOCKING.includes(id));
}
const PREVIEW_NOTE: Record<string, string> = {
  established: 'Published by the import with --publish-established (preview database): evidence grade A, collector confidence high, established legal status.',
  preview: 'Published by the import with --publish-preview (preview database): the case passes the blocking points of the pre-publication checklist. No person has reviewed it.',
};

/**
 * The two preview flags publish cases no person has reviewed. They are for the preview/demo database only, so on a
 * production server (NODE_ENV=production) they are REFUSED, unless the operator sets INCIDENTS_ALLOW_PREVIEW_PUBLISH=1
 * for that one command, knowingly. Checked inside importSnapshot, so no caller can forget it.
 */
export function assertPreviewAllowed(mode: PreviewMode, env: NodeJS.ProcessEnv = process.env): void {
  if (!mode) return;
  if (env.NODE_ENV === 'production' && env.INCIDENTS_ALLOW_PREVIEW_PUBLISH !== '1') {
    throw Object.assign(new Error(`--publish-${mode} is refused on a production server: it would publish every case that passes the automatic rule without a person having reviewed it. `
      + 'Run the import without the flag (cases arrive in review). If this really is a preview database, set INCIDENTS_ALLOW_PREVIEW_PUBLISH=1 for this one command.'), { code: 'preview_publish_refused' });
  }
}

export interface ImportResult { published_existing: number; held: number; withdrawn_held: number; hold_lifted: number; updated_published: number; withdrawn_unpublishable: number; snapshot: string; in_snapshot: number; added: number; added_in_review: number; added_published: number; updated: number; unchanged: number; kept_editor_fields: number; published_differs: number;
  total: number; by_state: Record<string, number> }

export async function importSnapshot(db: Db, o: { dir?: string; publishEstablished?: boolean; publish?: PreviewMode; by?: string; env?: NodeJS.ProcessEnv } = {}): Promise<ImportResult> {
  assertPreviewAllowed(o.publish ?? (o.publishEstablished ? 'established' : null), o.env);   // before anything is read or written
  const dir = o.dir ?? snapshotDir(SNAPSHOT_ID);
  const { manifest, rows } = readSnapshot(dir);
  const by = o.by ?? 'import';
  const mode: PreviewMode = o.publish ?? (o.publishEstablished ? 'established' : null);
  const res: ImportResult = { published_existing: 0, held: 0, withdrawn_held: 0, hold_lifted: 0, updated_published: 0, withdrawn_unpublishable: 0, snapshot: manifest.snapshot, in_snapshot: rows.length, added: 0, added_in_review: 0, added_published: 0, updated: 0, unchanged: 0, kept_editor_fields: 0, published_differs: 0, total: 0, by_state: {} };
  await ensureFeeds(db);
  for (const row of rows) {
    await db.transaction(async (tx) => {
      const existing = (await tx.query<any>(`SELECT * FROM im_cases WHERE key = $1`, [row.key])).rows[0];
      if (!existing) {
        // The id comes from the key. Should two keys ever share six characters, the later one gets eight.
        let id = row.id || publicId(row.key);
        if ((await tx.query(`SELECT 1 FROM im_cases WHERE id = $1`, [id])).rows.length) id = publicId(row.key, 8);
        const publish = previewPublishable(row, mode);
        await tx.query(`INSERT INTO im_cases (id, key, title, country, year, collector, state, import_snapshot, imported_at, created_by, status_source_url, published_at, published_by, first_published_at, public_updated_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now(),$9,$10, CASE WHEN $11 THEN now() END, CASE WHEN $11 THEN $12 END, CASE WHEN $11 THEN now() END, CASE WHEN $11 THEN now() END)`,
          [id, row.key, row.title, row.country, yearOf(row.date_key) ?? yearOf(row.date_start), row.collector, publish ? 'published' : 'in_review', manifest.snapshot, by, row.sources[0]?.url ?? null, publish, PREVIEW_PUBLISHER]);
        await setFields(tx, id, Object.fromEntries(IMPORT_FIELDS.map((f) => [f, (row as any)[f]])));
        await replaceSources(tx, id, row.sources);
        await replaceTimeline(tx, id, row.timeline);
        if (row.hold_reason) { await tx.query(`UPDATE im_cases SET hold_reason = $2 WHERE id = $1`, [id, row.hold_reason]); res.held++; }
        await addHistory(tx, id, by, 'imported', [], `From snapshot ${manifest.snapshot}${row.collector ? ` (collector: ${row.collector})` : ''}. State: ${publish ? 'published' : 'in review'}.`);
        if (publish) {
          await addHistory(tx, id, PREVIEW_PUBLISHER, 'published', [{ field: 'state', from: 'in_review', to: 'published' }], PREVIEW_NOTE[mode!]);
          await addChange(tx, id, 'added', null, PREVIEW_PUBLISHER, true);   // baseline: part of the first dataset, not news
        }
        res.added++; if (publish) res.added_published++; else res.added_in_review++;
        return;
      }
      const cur = shapeRow(existing);
      // Has a PERSON ever touched this case (an edit, a note, a decision)? What the import and the monthly check write does not count,
      // and neither does the import taking back its own publication (hold list, or a row that no longer passes).
      const personTouched = !!cur.edited_at || !!(await tx.query(`SELECT 1 FROM im_history WHERE case_id = $1 AND action NOT IN ('imported','import_update','flag','link_check','import_withdrawn') AND actor <> $2
        AND NOT (action = 'unpublished' AND note LIKE 'The import had published this case for the preview%') LIMIT 1`, [cur.id, PREVIEW_PUBLISHER])).rows.length;
      const holdDecided = (cur.edited_fields ?? []).includes('hold_reason');
      // A hold that came from the hold list goes when the list no longer has the case. A hold an editor set or decided by hand stays.
      if (!row.hold_reason && cur.hold_reason && !holdDecided) {
        await tx.query(`UPDATE im_cases SET hold_reason = NULL WHERE id = $1`, [cur.id]);
        await addHistory(tx, cur.id, by, 'flag', [], `No longer on the hold list (snapshot ${manifest.snapshot}): the hold was lifted. It was: ${String(cur.hold_reason).slice(0, 600)}`);
        cur.hold_reason = null;
        res.hold_lifted++;
      }
      // The hold list is the researchers' and the lead's: it is taken over unless an editor has decided the hold in the panel.
      if (row.hold_reason && !holdDecided) {
        if (cur.hold_reason !== row.hold_reason) {
          await tx.query(`UPDATE im_cases SET hold_reason = $2 WHERE id = $1`, [cur.id, row.hold_reason]);
          await addHistory(tx, cur.id, by, 'flag', [], `Held for editorial decision: ${row.hold_reason}`);
        }
        res.held++;
        // A case the import itself published, and nobody has touched since, goes back to review.
        if (cur.state === 'published' && cur.published_by === PREVIEW_PUBLISHER && !cur.edited_at) {
          await tx.query(`UPDATE im_cases SET state = 'in_review', published_at = NULL, published_by = NULL, first_published_at = NULL, public_updated_at = NULL WHERE id = $1`, [cur.id]);
          await tx.query(`DELETE FROM im_changes WHERE case_id = $1`, [cur.id]);
          await addHistory(tx, cur.id, by, 'unpublished', [{ field: 'state', from: 'published', to: 'in_review' }], 'The import had published this case for the preview; it is now on the hold list and is back in review.');
          cur.state = 'in_review'; cur.published_by = null;
          res.withdrawn_held++;
        }
      }
      const edited = new Set<string>(cur.edited_fields ?? []);
      const patch = Object.fromEntries(IMPORT_FIELDS.filter((f) => !edited.has(f)).map((f) => [f, (row as any)[f]]));
      const diff: FieldDiff[] = diffFields(cur, patch);
      const oldSources = (await sourcesOf(tx, cur.id)).map(sourceContent), newSources = row.sources.map(sourceContent);
      const oldTimeline = (await timelineOf(tx, cur.id)).map(eventContent), newTimeline = row.timeline.map(eventContent);
      const srcChanged = !edited.has('sources') && JSON.stringify(oldSources) !== JSON.stringify(newSources);
      const tlChanged = !edited.has('timeline') && JSON.stringify(oldTimeline) !== JSON.stringify(newTimeline);
      if (srcChanged) diff.push({ field: 'sources', from: `${oldSources.length} sources`, to: `${newSources.length} sources` });
      if (tlChanged) diff.push({ field: 'timeline', from: `${oldTimeline.length} events`, to: `${newTimeline.length} events` });
      if (edited.size && IMPORT_FIELDS.concat('sources', 'timeline').some((f) => edited.has(f))) res.kept_editor_fields++;
      // Preview flags only: a case nobody has touched may be published by the rule (a hold an editor set by hand still stops it).
      const publishNow = !!mode && !personTouched && cur.state === 'in_review' && !cur.hold_reason && previewPublishable(row, mode);
      // A case the import itself published follows the snapshot; a case a person published never does.
      const importOwned = cur.state === 'published' && cur.published_by === PREVIEW_PUBLISHER;
      const promote = async () => {
        if (!publishNow) return;
        await tx.query(`UPDATE im_cases SET state = 'published', published_at = now(), published_by = $2, first_published_at = coalesce(first_published_at, now()) WHERE id = $1`, [cur.id, PREVIEW_PUBLISHER]);
        await addHistory(tx, cur.id, PREVIEW_PUBLISHER, 'published', [{ field: 'state', from: 'in_review', to: 'published' }], PREVIEW_NOTE[mode!]);
        await addChange(tx, cur.id, 'added', null, PREVIEW_PUBLISHER, true);
        res.published_existing++;
      };
      if (!diff.length) { res.unchanged++; if (cur.import_pending) await tx.query(`UPDATE im_cases SET import_pending = NULL WHERE id = $1`, [cur.id]); await promote(); return; }
      if (cur.state === 'published' && !importOwned) {
        // Never change what the public sees without a person: keep the difference for the editor.
        const pending = { snapshot: manifest.snapshot, at: new Date().toISOString(), fields: diff, values: Object.fromEntries(diff.filter((d) => d.field !== 'sources' && d.field !== 'timeline').map((d) => [d.field, d.to])),
          ...(srcChanged ? { sources: row.sources } : {}), ...(tlChanged ? { timeline: row.timeline } : {}) };
        if (JSON.stringify(cur.import_pending?.fields ?? null) !== JSON.stringify(diff)) {
          await tx.query(`UPDATE im_cases SET import_pending = $2::jsonb WHERE id = $1`, [cur.id, JSON.stringify(pending)]);
          await addHistory(tx, cur.id, by, 'import_update', diff, `Snapshot ${manifest.snapshot} differs from this published case. Nothing was changed: the difference waits for an editor.`);
        }
        res.published_differs++;
        return;
      }
      await setFields(tx, cur.id, Object.fromEntries(diff.filter((d) => d.field !== 'sources' && d.field !== 'timeline').map((d) => [d.field, d.to])), `import_snapshot = '${String(manifest.snapshot).replace(/[^0-9A-Za-z._-]/g, '')}', imported_at = now()`);
      if (srcChanged) {
        await replaceSources(tx, cur.id, row.sources);
        // The status source follows the first source unless an editor chose one that is still there.
        if (!edited.has('status_source_url') && !row.sources.some((s) => s.url === cur.status_source_url)) await tx.query(`UPDATE im_cases SET status_source_url = $2 WHERE id = $1`, [cur.id, row.sources[0]?.url ?? null]);
      }
      if (tlChanged) await replaceTimeline(tx, cur.id, row.timeline);
      await addHistory(tx, cur.id, by, 'import_update', diff, `Updated from snapshot ${manifest.snapshot}. The editorial state (${cur.state}) was not changed.`);
      if (cur.state === 'published') {
        await tx.query(`UPDATE im_cases SET public_updated_at = now(), import_pending = NULL WHERE id = $1`, [cur.id]);
        res.updated_published++;
        // Published by the rule, never looked at by a person, and the new row no longer passes the rule: back to review, as a first import would leave it.
        if (!personTouched && !edited.size && !previewPublishable(row, 'preview')) {
          await tx.query(`UPDATE im_cases SET state = 'in_review', published_at = NULL, published_by = NULL, first_published_at = NULL, public_updated_at = NULL WHERE id = $1`, [cur.id]);
          await tx.query(`DELETE FROM im_changes WHERE case_id = $1`, [cur.id]);
          await addHistory(tx, cur.id, by, 'import_withdrawn', [{ field: 'state', from: 'published', to: 'in_review' }], `The import had published this case for the preview. With snapshot ${manifest.snapshot} it no longer passes the blocking points of the checklist and is back in review.`);
          res.withdrawn_unpublishable++;
        }
      }
      res.updated++;
      await promote();
    });
  }
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('incidents.import', $1::jsonb, $2, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [JSON.stringify({ snapshot: manifest.snapshot, built_at: manifest.built_at, data_as_of: manifest.data_as_of, imported_at: new Date().toISOString(), cases: rows.length, preview_mode: mode }), by]);
  const states = (await db.query<{ state: string; n: number }>(`SELECT state, count(*)::int AS n FROM im_cases GROUP BY 1`)).rows;
  res.by_state = Object.fromEntries(states.map((s) => [s.state, s.n]));
  res.total = states.reduce((n, s) => n + s.n, 0);
  return res;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const dirArg = args.find((a) => !a.startsWith('--'));
  const publish: PreviewMode = args.includes('--publish-preview') ? 'preview' : args.includes('--publish-established') ? 'established' : null;
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  try { assertPreviewAllowed(publish); } catch (e) { console.error((e as Error).message); process.exit(1); }   // before the database is even opened
  const db = await openDb(loadConfig().databaseUrl);
  await migrate(db);
  const r = await importSnapshot(db, { dir: dirArg ? path.resolve(dirArg) : undefined, publish, by: 'npm run incidents:import-snapshot' });
  console.log(`AI Incident Map: snapshot ${r.snapshot}, ${r.in_snapshot} cases.`);
  console.log(`  ${r.added} added (${r.added_in_review} in review${publish ? `, ${r.added_published} published by --publish-${publish}` : ''}), ${r.updated} updated, ${r.unchanged} unchanged.`);
  if (r.published_existing) console.log(`  ${r.published_existing} cases that were in review and untouched by a person were published by --publish-${publish}.`);
  if (r.updated_published) console.log(`  ${r.updated_published} cases the import itself had published were updated from the snapshot${r.withdrawn_unpublishable ? `; ${r.withdrawn_unpublishable} of them no longer pass the blocking points and went back to review` : ''}.`);
  if (r.hold_lifted) console.log(`  ${r.hold_lifted} cases are no longer on the hold list: the hold was lifted.`);
  if (r.held) console.log(`  ${r.held} cases are held for an editorial decision (hold list): they stay in review${r.withdrawn_held ? `; ${r.withdrawn_held} that the import had published went back to review` : ''}.`);
  if (r.published_differs) console.log(`  ${r.published_differs} published cases differ from the snapshot: NOT changed. Open them in the admin panel to apply the difference.`);
  if (r.kept_editor_fields) console.log(`  ${r.kept_editor_fields} cases have fields an editor changed: those fields were kept.`);
  console.log(`  In the database now: ${Object.entries(r.by_state).map(([s, n]) => `${n} ${s.replace('_', ' ')}`).join(', ') || 'no cases'}.`);
  if (!publish) console.log('  Nothing is public until a person publishes it: admin panel → Bias Reports → Incident Map → Review queue.');
  else console.log('  --publish-established and --publish-preview are for the preview/demo database only. On the live server run the import without it.');
  await db.close();
}
