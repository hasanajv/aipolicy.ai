// npm run first-release:approve -- --target <dataset> [--confirm]
//
// The FIRST RELEASE of an observatory tracker, approved under the owner's decision of 1 Dec 2026 ("First-release approval
// delegated to the lead engineer … Only when monthly updates happen, then I would want a human to check them and then
// approve from the admin"). The generic counterpart of provisions:approve-first-release (the Provision Matrix), reading the
// verdicts from the verification store (aip_verify_campaigns / aip_verdicts, migration 360), never from files.
//
// An item is approved only when ALL of this holds (the same four conditions as the matrix tool); everything else stays in
// the review queue for a person, with the reason:
//   1. CONFIRMED by the independent check: it has verdicts, and the latest verdict of every field checked is 'confirmed';
//   2. UNCHANGED since it was checked: no content change (edit, correction) after the check that confirmed it;
//   3. the QUOTE CHECK passes: no verdict found its quotation missing, and the server checklist has no open blocking item
//      (quotation length and licence, required fields, an official source) and no open warning other than reachability;
//   4. RE-CHECKED if changed: a change after the first check is covered only by a later re-check campaign confirming it.
//   5. the SAME ITEM that was checked (data-release replay, 1 Dec 2026): the verdicts are matched by stable keys (the item id is
//      md5 of dataset and origin key; Frontier names by title and source address), the verdict's source address is among
//      the item's sources, and the value the checker saw (or the value it verified) is still in the item. An item collected
//      again from a source that now says something else stays in review ("differs from the version that was checked").
// The release gate (lead decision of 1 Dec 2026): a first-release campaign must reach the target's minimum precision on its
// FINAL verdicts (after the checker's corrections and re-check; "needs a person" is not decided and stays in review). With
// fewer than 20 decided verdicts only items individually confirmed in the re-check are released (flag small_sample). The
// first-pass precision of the collector is a rule-quality metric ("rule review needed" in System health), not a gate.
// And the guard conditions the database enforces too (migration 359): the target's first release is open, the item was
// never published and did not come in with a monthly run (no run_id). A first-release campaign whose FINAL precision misses
// the target's minimum blocks the whole release (modules/verification/release-gate.ts).
// Without --confirm nothing is written (a dry run). With it, each item is published under the AI-check account with
// basis 'first_release_ai_checked' and its verdict ids (approval_ref); the activity log gets one entry per target with
// every item and its verdict ids. AI is not called here: the verdicts are already stored.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { observatory } from '../modules/observatory/registry.js';
import { publishFirstReleaseAiChecked, ObservatoryError } from '../modules/observatory/store.js';
import { aiCheckAccount } from '../modules/verification/ai-check-account.js';
import { SCAFFOLD_DATASETS } from '../modules/targets/registry.js';
import { sameUrlKey } from '../modules/verification/store.js';
import { campaignGate, type CampaignGate } from '../modules/verification/release-gate.js';

/** Text forms compared by condition 5: case, spacing, typographic quotes and dashes do not count. */
export const compareForm = (x: string) => x.normalize('NFKC').replace(/[\u2018\u2019\u201b\u2032]/g, "'").replace(/[\u201c\u201d\u201f\u2033]/g, '"').replace(/[\u2010-\u2015\u2212]/g, '-')
  .replace(/\s+/g, ' ').trim().toLowerCase();
const leaves = (v: unknown, out: string[] = []): string[] => {
  if (v == null) return out;
  if (Array.isArray(v)) { for (const x of v) leaves(x, out); out.push(v.map(String).join(',')); return out; }
  if (typeof v === 'object') { for (const x of Object.values(v as object)) leaves(x, out); return out; }
  const t = String(v); out.push(t); if (/^-?\d+\.\d*?0+$/.test(t)) out.push(String(Number(t)));   // numeric 7.650 also reads as 7.65
  return out;
};
/** The parts of a checker's "stored"/"verified" value (" | " separated); each must be found in the item. */
export function valueParts(v: string | null | undefined): string[] {
  return (v ?? '').split(' | ').map((x) => compareForm(x)).filter((x) => x.length >= 1 && !/^(found verbatim|found)$/.test(x));
}
/** Every part is in the item: a short part (under 4 characters, e.g. "9") only as a whole value, a longer one anywhere in its text. */
export function holdsValue(itemText: string, v: string | null | undefined, values: Set<string> = new Set()) {
  const one = (p: string): boolean => {
    if (values.has(p) || (p.length >= 4 && itemText.includes(p))) return true;
    if (/^-?\d+(\.\d+)?$/.test(p) && values.has(String(Number(p)))) return true;   // "8.0" is the stored "8"
    // "value (qualifier)": both held — "done (2024-08-07)" = status and date; "33.21 (b)" = value and its flag ("2025:b")
    const m = /^(.+?) \(([^()]+)\)$/.exec(p);
    if (m) return one(m[1]!) && (one(m[2]!) || itemText.includes(`:${m[2]}`));
    if (p === 'kept') return true;   // a rule decision "kept": the item is here as a candidate
    return false;
  };
  const parts = valueParts(v);
  return parts.length > 0 && parts.every(one);
}
/** A verdict's source and an item's source are the same document: same host, and one path is the other or contains it
 *  (a publication's landing page and its HTML version; an API dataset address with or without its query). */
export function sameDocument(a: string, b: string) {
  const split = (u: string): [string, string] => { const k = sameUrlKey(u).replace(/\?.*$/, ''); const i = k.indexOf('/'); return i < 0 ? [k, ''] : [k.slice(0, i), k.slice(i)]; };
  const [ha, pa] = split(a), [hb, pb] = split(b);
  return !!ha && ha === hb && (pa === pb || pb.startsWith(`${pa}/`) || pa.startsWith(`${pb}/`));
}

/** History actions that do not change what was checked. */
const NO_CONTENT_CHANGE = ['created', 'seeded', 'collected', 'submitted', 'approved_published', 'reopened'];

/** Condition 5: null when the item is the one checked, else the reason it stays in review. */
async function sameAsChecked(db: Db, d: NonNullable<ReturnType<typeof observatory>>, id: string, verdictIds: number[]): Promise<string | null> {
  // the item as it stands: common columns, its record type's columns and its sources (as snapshotSql, but LEFT JOIN)
  const snap = (await db.query<{ snap: any }>(`SELECT to_jsonb(o) || coalesce(to_jsonb(x) - 'id', '{}'::jsonb) || jsonb_build_object('sources',
      coalesce((SELECT jsonb_agg(jsonb_build_object('url', s.url, 'title', s.title, 'date', s.date, 'quote', s.quote)) FROM obs_sources s WHERE s.record_id = o.id), '[]'::jsonb)) AS snap
    FROM obs_records o LEFT JOIN ${d.recordType} x ON x.id = o.id WHERE o.id = $1`, [id])).rows[0]?.snap;
  if (!snap) return 'the item could not be read';
  const urls = [...(snap.sources ?? []).map((x: any) => String(x.url ?? '')), String(snap.origin_ref ?? '')].filter(Boolean);
  // the registered sources the item was collected from: a verdict may have read their data release (e.g. the MITRE ATLAS
  // release file of the same distribution folder as the registry's data address)
  const registry = (await db.query<{ u: string }>(`SELECT unnest(ARRAY[r.data_url, r.api_url, r.feed_url]) AS u FROM src_sources r
      WHERE r.id IN (SELECT s.source_id FROM obs_sources s WHERE s.record_id = $1 AND s.source_id IS NOT NULL)`, [id])).rows.map((r) => r.u).filter(Boolean);
  const dir = (u: string) => sameUrlKey(u).replace(/\?.*$/, '').replace(/\/[^/]*$/, '');
  const all = leaves(snap);
  const text = compareForm(all.join(' \n '));
  const values = new Set(all.map(compareForm));
  const vs = (await db.query<{ id: number; field: string; expected: string | null; found: string | null; source_url: string | null }>(
    `SELECT id::int AS id, field, expected, found, source_url FROM aip_verdicts WHERE id = ANY($1::bigint[])`, [verdictIds])).rows;
  for (const v of vs) {
    if (v.source_url && !urls.some((u) => sameDocument(u, v.source_url!)) && !text.includes(compareForm(sameUrlKey(v.source_url)))
        && !registry.some((u) => sameDocument(u, v.source_url!) || dir(u) === dir(v.source_url!)))
      return `matched by its key, but the verdict's source (${v.source_url}) is not among the item's sources`;
    if (!v.expected && !v.found) continue;
    if (!holdsValue(text, v.expected, values) && !holdsValue(text, v.found, values)) return `differs from the version that was checked (${v.field}: checked "${(v.found ?? v.expected ?? '').slice(0, 80)}")`;
  }
  return null;
}

export interface FirstReleaseItem { id: string; verdicts: number[] }
export interface FirstReleaseResult { target: string; dry_run: boolean; refused?: string; candidates?: number; would_approve?: number; approved?: number; items?: FirstReleaseItem[];
  stay_in_review: { id: string; reason: string }[]; campaigns?: unknown[]; gates?: CampaignGate[]; flags?: string[] }
export async function firstReleaseApprove(db: Db, targetId: string, o: { confirm: boolean; limit?: number }): Promise<FirstReleaseResult> {
  if (!SCAFFOLD_DATASETS.includes(targetId)) throw new Error(`first-release:approve works on the observatory scaffold datasets; ${targetId} is not one (the Provision Matrix has provisions:approve-first-release).`);
  const d = observatory(targetId);
  if (!d) throw new Error(`no observatory definition for ${targetId}`);
  const t = (await db.query<{ first_release_open: boolean }>(`SELECT first_release_open FROM aip_targets WHERE id = $1`, [targetId])).rows[0];
  if (!t) throw new Error(`${targetId} is not in aip_targets`);
  const base = { target: targetId, dry_run: !o.confirm };
  if (!t.first_release_open) return { ...base, refused: 'The first release of this target is closed: every item is approved by a person.', would_approve: 0, stay_in_review: [] };
  const campaigns = (await db.query<{ campaign_id: string; kind: string; passes: boolean; precision: string | null; decided: number; min_precision: string | null }>(
    `SELECT campaign_id::text, kind, passes, precision::text, decided, min_precision::text FROM aip_quality_metrics WHERE target_id = $1 ORDER BY checked_at`, [targetId])).rows;
  if (!campaigns.length) return { ...base, refused: 'No verification campaign is stored for this target (npm run verification:import).', would_approve: 0, stay_in_review: [] };
  // The release gate on the FINAL verdicts (after the checker's corrections and re-check); the first-pass precision is a
  // rule-quality metric shown in System health ("rule review needed"), not a gate (lead decision of 1 Dec 2026).
  const gates = await Promise.all(campaigns.filter((c) => c.kind === 'first_release').map((c) => campaignGate(db, Number(c.campaign_id))));
  const failing = gates.filter((g) => !g.release_ok);
  if (failing.length) return { ...base, refused: `Blocked: campaign(s) ${failing.map((g) => `#${g.campaign_id} (final precision ${g.final.precision?.toFixed(4) ?? 'n/a'} on ${g.final.decided} decided, minimum ${g.min_precision ?? 'none'})`).join(', ')} miss the target's minimum precision after the re-check. A rule review is needed before any first-release approval.`, would_approve: 0, stay_in_review: [], campaigns, gates };
  const smallSample = gates.some((g) => g.small_sample);
  const flags = [...(gates.some((g) => g.rule_review_needed) ? ['rule_review_needed'] : []), ...(smallSample ? ['small_sample: only items confirmed in the re-check'] : [])];

  const items = (await db.query<{ id: string; state: string }>(`SELECT o.id, o.state FROM obs_records o
      WHERE o.dataset = $1 AND o.state IN ('candidate','in_review') AND o.first_published_at IS NULL AND o.run_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM pub_holds h WHERE h.subject_id = o.id AND h.state = 'held') ORDER BY o.id LIMIT $2`, [targetId, o.limit ?? 5000])).rows;
  const approve: FirstReleaseItem[] = [];
  const stay: { id: string; reason: string }[] = [];
  for (const it of items) {
    const vs = (await db.query<{ id: number; field: string; verdict: string; quote_found: boolean | null; rechecked: boolean; checked_at: string; kind: string }>(
      `SELECT v.id::int AS id, v.field, v.verdict, v.quote_found, v.rechecked, c.checked_at, c.kind FROM aip_verdicts v JOIN aip_verify_campaigns c ON c.id = v.campaign_id
        WHERE v.pid = $1 AND c.target_id = $2 AND c.status = 'completed' ORDER BY c.checked_at, v.id`, [it.id, targetId])).rows;
    if (!vs.length) { stay.push({ id: it.id, reason: 'not checked by the independent check' }); continue; }
    const latest = new Map<string, (typeof vs)[number]>();
    for (const v of vs) latest.set(v.field, v);
    const open = [...latest.values()].filter((v) => v.verdict !== 'confirmed');
    if (!open.length && smallSample && [...latest.values()].some((v) => !v.rechecked)) { stay.push({ id: it.id, reason: 'small verification sample: only items individually confirmed in the re-check are released' }); continue; }
    if (open.length) { stay.push({ id: it.id, reason: `not confirmed by the independent check: ${open.map((v) => `${v.field} → ${v.verdict}`).join('; ').slice(0, 300)}` }); continue; }
    if (vs.some((v) => v.quote_found === false)) { stay.push({ id: it.id, reason: 'a quotation was not found word for word' }); continue; }
    const same = await sameAsChecked(db, d, it.id, [...latest.values()].map((v) => v.id));
    if (same) { stay.push({ id: it.id, reason: same }); continue; }
    const checkedAt = Math.min(...[...latest.values()].map((v) => new Date(v.checked_at).getTime()));
    const change = (await db.query<{ at: string | null }>(`SELECT max(at) AS at FROM obs_history WHERE record_id = $1 AND NOT (action = ANY($2::text[]))`, [it.id, NO_CONTENT_CHANGE])).rows[0]?.at;
    if (change && new Date(change).getTime() > checkedAt) {
      const rechecked = [...latest.values()].every((v) => v.kind === 'recheck' && new Date(v.checked_at).getTime() >= new Date(change).getTime());
      if (!rechecked) { stay.push({ id: it.id, reason: 'changed after the independent check and not re-checked' }); continue; }
    }
    approve.push({ id: it.id, verdicts: [...latest.values()].map((v) => v.id) });
  }
  if (!o.confirm) return { ...base, candidates: items.length, would_approve: approve.length, stay_in_review: stay, campaigns, gates, flags };

  const staff = await aiCheckAccount(db);
  const actor = { kind: 'ai_check' as const, name: staff.name, staffId: staff.id };
  const done: FirstReleaseItem[] = [];
  for (const a of approve) {
    try {
      await publishFirstReleaseAiChecked(db, d, a.id, actor, { approvalRef: `aip_verdicts:${a.verdicts.join(',')}`,
        note: 'First release: confirmed by the independent check (verdicts in the verification store); approved under the owner\'s decision of 1 Dec 2026.' });
      done.push(a);
    } catch (e) {
      const extra = e instanceof ObservatoryError ? ((e.extra.open as string[] | undefined)?.join('; ') ?? (e.extra.message as string | undefined)) : null;
      stay.push({ id: a.id, reason: `${(e as Error).message}${extra ? `: ${extra}` : ''}`.slice(0, 300) });
    }
  }
  await db.query(`INSERT INTO admin_audit (actor_id, actor_name, action, target, detail) VALUES ($1,$2,$3,$4,$5::jsonb)`,
    [staff.id, staff.name, `First-release approval (AI-checked): ${done.length} items`, targetId,
      JSON.stringify({ basis: 'first_release_ai_checked', campaigns: campaigns.map((c) => Number(c.campaign_id)), gates, flags, approved: done, left_in_review: stay.slice(0, 2000) })]);
  return { ...base, candidates: items.length, approved: done.length, items: done, stay_in_review: stay, campaigns, gates, flags };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  await import('../modules/datasets/index.js');
  const arg = (n: string) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
  const target = arg('target');
  if (!target) { console.error('usage: first-release:approve -- --target <dataset> [--confirm]   (dry run without --confirm)'); process.exit(2); }
  const db = await openDb(loadConfig().databaseUrl);
  try { console.log(JSON.stringify(await firstReleaseApprove(db, target, { confirm: process.argv.includes('--confirm') }), null, 1)); }
  finally { await db.close(); }
}
