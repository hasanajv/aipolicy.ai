// Duties on the state — the MONTHLY CHECK by program (S3; docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §3.5).
// Package P8; jobs/state-duties-check.ts (runStateDutiesCheck and the job state_duties_check_unit) calls these. No AI: it
// runs with AI off. Every outcome is a CANDIDATE for a person, never a publication:
//   a passage matched                          → a lead (sd_searches.result 'possible_notice' with the passage); no status;
//   every required place read, nothing matched → a candidate "no official notice found as of [today]" (delivery.ts proposeAsOfRenewal);
//   a required place unreachable               → no candidate; the unit is in the "blocked" lane (the old "as of" stays).
// A deadline passing changes nothing by itself. A page the program cannot read as text (a PDF, a scan) counts as
// unreachable: it can never support "no official notice found".
import crypto from 'node:crypto';
import type { Db } from '../../../db.js';
import { createHttpClient, realFetcher, type Fetcher } from '../../../core/http.js';
import { proposeAsOfRenewal, recordSearch } from './delivery.js';

export interface UnitToCheck { delivery_id: string; duty_id: string; unit_code: string; period: string; due_on: string | null; status: string }
export interface PlaceToRead { id: string; url: string; kind: string; language: string | null; search_terms: string[]; required: boolean }
export type UnitOutcome =
  | { kind: 'lead'; delivery_id: string; place_id: string; passage: string }
  | { kind: 'as_of_renewal'; delivery_id: string; as_of: string; version_id: string }
  | { kind: 'blocked'; delivery_id: string; unreachable: string[] }
  | { kind: 'no_candidate'; delivery_id: string; reason: string };

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Tracked units not done whose duty is due within `withinDays` (60) or whose deadline has passed (design §3.5 step 1). */
export async function unitsToCheck(db: Db, o: { now: Date; withinDays?: number }): Promise<UnitToCheck[]> {
  const end = isoDay(new Date(o.now.getTime() + (o.withinDays ?? 60) * 86_400_000));
  return (await db.query<UnitToCheck>(`SELECT x.id::text AS delivery_id, x.duty_id, x.unit_code, x.period, x.due_on, x.status
      FROM sd_delivery x JOIN sd_units u ON u.duty_id = x.duty_id AND u.unit_code = x.unit_code JOIN sd_duties d ON d.id = x.duty_id
     WHERE u.tracked AND d.state = 'published' AND x.state = 'published' AND x.status NOT IN ('done','done_after_deadline')
       AND x.due_on IS NOT NULL AND aip_partial_date_cmp(x.due_on, $1) <= 0
     ORDER BY x.due_on, x.duty_id, x.unit_code`, [end])).rows;
}

/** The active places of a unit: its own, the group places ('each …') of its law's jurisdiction, scoped by duty_ids. */
export async function placesOf(db: Pick<Db, 'query'>, deliveryId: string): Promise<PlaceToRead[]> {
  return (await db.query<PlaceToRead>(`SELECT p.id, p.url, p.kind, p.language, p.search_terms, p.required
      FROM sd_delivery x JOIN sd_units u ON u.duty_id = x.duty_id AND u.unit_code = x.unit_code
      JOIN sd_duties d ON d.id = x.duty_id JOIN lpm_laws l ON l.id = d.law_id
      JOIN sd_search_places p ON p.active AND (p.duty_ids IS NULL OR x.duty_id = ANY(p.duty_ids))
       AND ((p.unit_code = u.unit_code AND p.jurisdiction = u.jurisdiction) OR (p.unit_code LIKE 'each %' AND u.unit_code <> 'self' AND p.jurisdiction = l.jurisdiction))
     WHERE x.id = $1::bigint ORDER BY p.required DESC, p.id`, [deliveryId])).rows;
}

/** The readable text of a page: tags, scripts and styles removed, entities of the common kind decoded, spaces folded. */
export function pageText(html: string): string {
  return html.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/\s+/g, ' ').trim();
}

/** Looks for the place's terms in a page's text by program; returns the first matching passage (≤ 600 characters) or null. */
export function matchTerms(text: string, terms: string[]): string | null {
  const t = text.replace(/\s+/g, ' ');
  const low = t.toLocaleLowerCase();
  let best = -1;
  for (const term of terms) {
    const k = term.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
    if (!k) continue;
    const i = low.indexOf(k);
    if (i >= 0 && (best < 0 || i < best)) best = i;
  }
  if (best < 0) return null;
  const start = Math.max(0, best - 250);
  return t.slice(start, start + 600).trim();
}

/** Reads every place of one unit, writes one sd_searches row per place, and returns the outcome (a candidate at most). */
export async function checkUnit(db: Db, deliveryId: string, o: { runId: number; collectorJobId?: number | null; fetcher: Fetcher; now: Date }): Promise<UnitOutcome> {
  const places = await placesOf(db, deliveryId);
  const today = isoDay(o.now);
  const http = createHttpClient({ purpose: 'collector', fetcher: realFetcher(o.fetcher), timeoutMs: 30_000, maxBytes: 6_000_000, retries: 1 });
  const unreachable: string[] = [];
  let lead: { place_id: string; passage: string } | null = null;
  for (const p of places) {
    let result: 'nothing_found' | 'possible_notice' | 'unreachable' = 'unreachable', status: number | null = null, sha: string | null = null, passage: string | null = null;
    try {
      const r = await http.request(p.url, { accept: 'text/html,application/xhtml+xml,text/plain;q=0.9' });
      status = r.status;
      if (r.ok && /html|text\/plain|xml/.test(r.mime || r.contentType || '')) {
        sha = crypto.createHash('sha256').update(r.body).digest('hex');
        passage = matchTerms(pageText(r.body.toString('utf8')), p.search_terms ?? []);
        result = passage ? 'possible_notice' : 'nothing_found';
      }
    } catch (e) { status = (e as { status?: number }).status ?? null; }
    await recordSearch(db, { delivery_id: deliveryId, place_id: p.id, searched_on: today, terms: p.search_terms ?? [], result, http_status: status, page_sha256: sha, hit_passage: passage, run_id: o.runId, collector_job_id: o.collectorJobId ?? null });
    if (result === 'possible_notice' && !lead) lead = { place_id: p.id, passage: passage! };
    if (result === 'unreachable' && p.required) unreachable.push(p.id);
  }
  if (lead) return { kind: 'lead', delivery_id: deliveryId, ...lead };
  if (unreachable.length) return { kind: 'blocked', delivery_id: deliveryId, unreachable };
  if (!places.length) return { kind: 'no_candidate', delivery_id: deliveryId, reason: 'no search place is declared for this unit' };
  try {
    const v = await proposeAsOfRenewal(db, deliveryId, today, { runId: o.runId, collectorJobId: o.collectorJobId ?? null });
    return { kind: 'as_of_renewal', delivery_id: deliveryId, as_of: today, version_id: v.id };
  } catch (e) { return { kind: 'no_candidate', delivery_id: deliveryId, reason: (e as Error).message }; }
}
