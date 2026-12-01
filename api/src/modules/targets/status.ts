// Per-target "last updated", staleness and public update label (migration 361 aip_target_status; technical backbone review
// of 1 Dec 2026, G2/G3/D9). Read by GET /v1/datasets, System health and the alert e-mails. SQL only.
import type { Db } from '../../db.js';

export interface TargetStatus {
  target_id: string; kind: string; label: string; frequency: string; custom_days: number | null; public_frequency: string; interval_days: number | null; sla_days: number;
  last_run_at: string | null; last_approval_at: string | null; last_published_change: string | null; last_updated: string | null;
  sources_linked: number; sources_failing: number; failing_sources: string[]; queue_size: number | null; stale: boolean; status: 'ok' | 'stale' | 'not_started' | 'not_scheduled'; stale_reason: string | null;
}
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

export async function targetStatus(db: Pick<Db, 'query'>): Promise<TargetStatus[]> {
  const ok = (await db.query<{ t: string | null }>(`SELECT to_regclass('aip_target_status')::text AS t`)).rows[0]?.t;
  if (!ok) return [];
  return (await db.query<any>(`SELECT * FROM aip_target_status ORDER BY target_id`)).rows.map((r) => ({ ...r, last_run_at: iso(r.last_run_at), last_approval_at: iso(r.last_approval_at),
    last_published_change: iso(r.last_published_change), last_updated: iso(r.last_updated), failing_sources: r.failing_sources ?? [] }));
}

export interface TargetCheck { key: string; category: 'platform'; severity: 'warning' | 'critical'; title: string; detail: string | null; link: string; capability: string }
/** One alert per stale target (target:stale:<id>) and per target with sources failing twice or more in a row (source:broken:<id>). */
export async function targetChecks(db: Pick<Db, 'query'>, rows?: TargetStatus[]): Promise<TargetCheck[]> {
  const out: TargetCheck[] = [];
  for (const t of rows ?? await targetStatus(db)) {
    if (t.stale && t.kind !== 'observatory_view') out.push({ key: `target:stale:${t.target_id}`, category: 'platform', severity: 'warning', title: `Stale: ${t.label}`,
      detail: t.stale_reason, link: t.kind === 'matrix' ? '#/monthly-update' : `#/db/${t.target_id}`, capability: 'health:view' });
    if (t.sources_failing > 0) out.push({ key: `source:broken:${t.target_id}`, category: 'platform', severity: 'warning',
      title: `${t.sources_failing} source${t.sources_failing === 1 ? '' : 's'} of ${t.label} failed twice or more in a row`,
      detail: `${t.failing_sources.slice(0, 8).join(', ')}${t.failing_sources.length > 8 ? ' …' : ''} — check the address or the connector (Sources).`, link: '#/sources', capability: 'health:view' });
  }
  return out;
}
