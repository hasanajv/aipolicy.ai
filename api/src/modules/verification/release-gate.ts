// The first-release gate of a verification campaign (lead decision of 1 Dec 2026, under the owner's delegation of the
// first release; docs/OBSERVATORIES.md "First-release approval of the trackers").
//
// Two different numbers, never mixed:
//   * RELEASE PRECISION — over the FINAL verdicts (after the checker's corrections and re-check: `final_verdict`), the
//     share confirmed among the decided ones. "Needs a person", unreachable and out of scope are not decided: those items
//     simply stay in review. This number gates a release (at least the target's min_precision, on at least 20 decided).
//     With fewer than 20 decided the release is SMALL-SAMPLE: only items individually confirmed in the re-check
//     (every latest verdict confirmed AND rechecked) may be approved, and the target is flagged.
//   * FIRST-PASS PRECISION — over the checker's FIRST verdicts on what the collector produced: a measure of the collection
//     rules, not of the items released (the items were corrected and re-checked since). Below the target's min_precision
//     it raises "rule review needed" in System health; it does not block the release of re-checked items.
import type { Db } from '../../db.js';

const DECIDED = new Set(['confirmed', 'wrong', 'contradicted', 'unverifiable', 'not_found', 'corrected']);
export const MIN_DECIDED = 20;

export interface CampaignGate { campaign_id: number; target_id: string; min_precision: number | null;
  final: { decided: number; confirmed: number; undecided: number; precision: number | null };
  first_pass: { decided: number; confirmed: number; precision: number | null };
  small_sample: boolean; release_ok: boolean; rule_review_needed: boolean }

const ratio = (k: number, n: number) => (n ? k / n : null);

/** Release and first-pass precision of one campaign (verdicts' raw final_verdict when the checker gave one). */
export async function campaignGate(db: Pick<Db, 'query'>, campaignId: number): Promise<CampaignGate> {
  const c = (await db.query<{ target_id: string; min_precision: string | null }>(`SELECT c.target_id, t.min_precision::text FROM aip_verify_campaigns c LEFT JOIN aip_targets t ON t.id = c.target_id WHERE c.id = $1`, [campaignId])).rows[0];
  if (!c) throw new Error(`no campaign ${campaignId}`);
  const rows = (await db.query<{ verdict: string; first_verdict: string | null; final: string | null }>(
    `SELECT verdict, lower(first_verdict) AS first_verdict, lower(raw->>'final_verdict') AS final FROM aip_verdicts WHERE campaign_id = $1`, [campaignId])).rows;
  const final = { decided: 0, confirmed: 0, undecided: 0 }, first = { decided: 0, confirmed: 0 };
  for (const r of rows) {
    const f = r.final ?? r.verdict;
    if (DECIDED.has(f)) { final.decided++; if (f === 'confirmed') final.confirmed++; } else final.undecided++;
    const p = r.first_verdict === 'true' ? 'confirmed' : r.first_verdict === 'false' ? 'contradicted' : (r.first_verdict ?? r.verdict);   // the matrix files: agree true/false
    if (DECIDED.has(p)) { first.decided++; if (p === 'confirmed') first.confirmed++; }
  }
  const min = c.min_precision == null ? null : Number(c.min_precision);
  const fp = ratio(final.confirmed, final.decided), pp = ratio(first.confirmed, first.decided);
  const small = final.decided < MIN_DECIDED;
  return { campaign_id: campaignId, target_id: c.target_id, min_precision: min,
    final: { ...final, precision: fp }, first_pass: { ...first, precision: pp }, small_sample: small,
    release_ok: small || min == null || (fp ?? 0) >= min,
    rule_review_needed: min != null && first.decided > 0 && (pp ?? 0) < min };
}

/** Every first-release campaign's gate (for System health and the admin). */
export async function firstReleaseGates(db: Pick<Db, 'query'>): Promise<CampaignGate[]> {
  const ids = (await db.query<{ id: number }>(`SELECT id::int AS id FROM aip_verify_campaigns WHERE kind = 'first_release' AND status = 'completed' ORDER BY target_id, id`).catch(() => ({ rows: [] as { id: number }[] }))).rows;
  const out: CampaignGate[] = [];
  for (const { id } of ids) out.push(await campaignGate(db, id));
  return out;
}
