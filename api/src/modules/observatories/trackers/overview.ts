// One observatory's overview and the index of the six, as the public API serves them (mode 'public') and as the owner's
// review preview shows them (mode 'preview': candidates counted too; never served by the public API). No AI.
import type { Db } from '../../../db.js';
import type { IntelObservatory } from '../definitions.js';
import { product } from './registry.js';
import { productCounts, publicTracker, type Mode } from './query.js';
import { briefingStatus } from './method.js';
import { developmentsHidden } from '../../datasets/grouping.js';

const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
export const dsRow = async (db: Db, o: IntelObservatory) => (await db.query<any>(`SELECT id, name, short_name, status, description, coverage, update_policy, limitations, licence, licence_name, licence_url, citation, updated_at
  FROM ds_datasets WHERE id = $1`, [o.id])).rows[0] ?? null;

export type Live = { trackers: Awaited<ReturnType<typeof productCounts>>; latest_activity: string | null; developments: number };
export async function liveCounts(db: Db, o: IntelObservatory, mode: Mode = 'public'): Promise<Live> {
  const p = product(o.slug)!;
  const trackers = await productCounts(db, p, mode);
  const states = mode === 'public' ? `('published')` : `('candidate','in_review','published')`;
  const dev = (await db.query<{ n: number; last: string | null }>(`SELECT count(*)::int AS n, max(t.event_date) FILTER (WHERE t.event_date <= to_char(now(), 'YYYY-MM-DD')) AS last FROM obs_records o JOIN obd_developments t ON t.id = o.id
    WHERE o.dataset = 'observatory-developments' AND o.state IN ${states} AND t.observatory = $1 AND NOT $2::boolean`, [o.slug, mode === 'public' && developmentsHidden(o.slug)])).rows[0]!;
  const latest = [dev.last, ...trackers.map((t) => t.latest)].filter((x): x is string => !!x).sort().at(-1) ?? null;
  return { trackers, latest_activity: latest, developments: dev.n };
}

export function head(o: IntelObservatory, ds: any) {
  const p = product(o.slug)!;
  return { id: o.slug, key: o.slug, dataset_id: o.id, name: ds.name, short_name: ds.short_name, position: o.position, status: ds.status, wording: o.wording, stage: p.stage, tagline: p.tagline,
    description: ds.description, api: `/v1/observatories/${o.slug}` };
}

/** An item of GET /v1/observatories. */
export function indexItem(o: IntelObservatory, ds: any, l: Live) {
  const p = product(o.slug)!;
  return { ...head(o, ds), trackers: p.trackers.map((t) => ({ key: t.key, label: t.label, view: t.view, items: l.trackers.find((x) => x.tracker === t.key)?.items ?? null })),
    planned: p.planned, published_items: l.trackers.reduce((a, t) => a + t.items, 0) + l.developments, latest_activity: l.latest_activity };
}

/** GET /v1/observatories/{key}. */
export async function overview(db: Db, o: IntelObservatory, ds: any, l: Live) {
  const p = product(o.slug)!;
  const collection = (await db.query<{ last: string | null }>(`SELECT max(a.started_at) AS last FROM src_attempts a JOIN obs_dataset_sources l ON l.source_id = a.source_id
    WHERE l.dataset = ANY($1::text[]) AND l.collect AND a.kind = 'collection' AND a.ok`, [[...new Set(p.trackers.map((t) => t.dataset))]])).rows[0]!.last;
  return { ...head(o, ds), coverage: ds.coverage, update_policy: ds.update_policy, limitations: ds.limitations, licence: ds.licence ? { id: ds.licence, name: ds.licence_name, url: ds.licence_url } : null,
    citation: ds.citation, monitors: o.monitors, planned: p.planned,
    trackers: p.trackers.map((t) => ({ ...publicTracker(t), items: l.trackers.find((y) => y.tracker === t.key)?.items ?? null, api: `/v1/observatories/${o.slug}/trackers/${t.key}` })),
    charts: p.charts.map((ch) => ({ id: ch.id, label: ch.label, kind: ch.kind, rule: ch.rule })), published_items: l.trackers.reduce((a, t) => a + t.items, 0) + l.developments,
    latest_activity: l.latest_activity, briefing: await briefingStatus(db, o),
    collection: { last_successful: iso(collection), schedule: 'monthly cycle', note: collection ? null : 'Collection starts with the first monthly update; every item is checked against its source before it is published (first release: an independent AI check or a person; monthly updates: approved by a person).' },
    lead_chart: p.leadChart, questions: (p.questions ?? []).map((q) => ({ id: q.id, question: q.question, charts: q.charts, headlines: q.headlines ?? [], method: q.method })),
    sections: ['summary', ...((p.questions ?? []).length ? ['questions'] : []), 'feed', 'trackers', 'indicators', 'briefing', 'method', 'related'], updated_at: iso(ds.updated_at) };
}

