// Admin: record counts for the menu of the 8 databases and 4 observatories (Monday prompt, Phase 1, 7 Dec 2026;
// docs/PHASE1-PLAN.md §4 C). Read-only, counts only, for every signed-in staff member (the menu shows them to everyone).
//
//   GET /grouping/counts   { items: { <dataset id>: { reviewed, awaiting_review, held } }, grouping }
//
// Keyed by the OLD dataset ids (ds_datasets.id / obs_records.dataset), which stay; the admin menu adds them up per new
// entry (admin/src/main.jsx entryCounts). Presentation only: no table, id or record changes.
//   reviewed         published, and a person reviewed it (human_review = individually_reviewed; a confirmed Governance value)
//   awaiting_review  published, no individual review recorded yet (decision P: "Published, awaiting your review")
//   held             held for review by the independent source check (pub_holds, state 'held')
// `reviewed` is null where the dataset's table has no review record (nothing is guessed).
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import type { AdminEnv } from './auth.js';
import type { Db } from '../db.js';
import { publicGrouping } from '../modules/datasets/grouping.js';

export interface GroupingCount { reviewed: number | null; awaiting_review: number; held: number }

const REVIEWED = (type: string, id: string) => `EXISTS (SELECT 1 FROM ev_verification v WHERE v.current AND v.subject_type = ${type} AND v.subject_id = ${id}
    AND v.dimension = 'human_review' AND v.value = 'individually_reviewed')`;

/** Per dataset id: reviewed / published awaiting review / held. Tables that do not exist are skipped. */
export async function groupingCounts(db: Db): Promise<Record<string, GroupingCount>> {
  const has = async (t: string) => (await db.query<{ t: string | null }>(`SELECT to_regclass($1)::text AS t`, [t])).rows[0]?.t != null;
  const items: Record<string, GroupingCount> = {};
  const put = (id: string, reviewed: number | null, awaiting: number) => {
    const cur = items[id] ?? { reviewed: null, awaiting_review: 0, held: 0 };
    cur.reviewed = reviewed == null ? cur.reviewed : (cur.reviewed ?? 0) + reviewed;
    cur.awaiting_review += awaiting;
    items[id] = cur;
  };
  /** one dataset from one table: pub = the "published" condition, rev = the "reviewed" condition (or null) */
  const one = async (id: string, table: string, pub: string, rev: string | null, ev = !!rev) => {
    if (!(await has(table)) || (ev && !(await has('ev_verification')))) return;
    const r = (await db.query<{ rev: number; n: number }>(`SELECT count(*) FILTER (WHERE ${rev ?? 'false'})::int AS rev, count(*)::int AS n FROM ${table} r WHERE ${pub}`)).rows[0];
    put(id, rev ? Number(r?.rev ?? 0) : null, Number(r?.n ?? 0) - (rev ? Number(r?.rev ?? 0) : 0));
  };
  await one('law-and-standards', 'intel_records', `r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`, REVIEWED(`'intel_records'`, 'r.id::text'));
  await one('law-provisions', 'lpm_cells', `r.state = 'published'`, null);
  await one('state-duties', 'sd_duties', `r.state = 'published'`, null);
  await one('governance-implementation', 'gov_observations', `r.review_state = 'confirmed'`, 'true', false);
  await one('algorithm-register', 'algo_systems', `r.hidden_at IS NULL AND r.withdrawn_at IS NULL`, REVIEWED(`'algo_systems'`, 'r.id::text'));
  await one('incident-map', 'im_cases', `r.state = 'published'`, REVIEWED(`'im_cases'`, 'r.id::text'));
  if ((await has('obs_records')) && (await has('ev_verification'))) {
    const rows = (await db.query<{ dataset: string; rev: number; n: number }>(`SELECT r.dataset, count(*) FILTER (WHERE ${REVIEWED('r.record_type', 'r.id::text')})::int AS rev,
        count(*)::int AS n FROM obs_records r WHERE r.state = 'published' GROUP BY 1`)).rows;
    for (const x of rows) put(x.dataset, Number(x.rev), Number(x.n) - Number(x.rev));
  }
  if (await has('pub_holds')) {
    const rows = (await db.query<{ dataset: string; n: number }>(`SELECT dataset, count(*)::int AS n FROM pub_holds WHERE state = 'held' GROUP BY 1`)).rows;
    for (const x of rows) { put(x.dataset, null, 0); items[x.dataset]!.held += Number(x.n); }
  }
  return items;
}

export function groupingCountsAdmin(deps: Deps) {
  const app = new Hono<AdminEnv>();
  app.get('/counts', async (c) => c.json({ items: await groupingCounts(deps.db), grouping: publicGrouping() }));
  return app;
}
