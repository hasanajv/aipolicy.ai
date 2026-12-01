// Account deletion and running Stripe subscriptions (aipolicy 2.0 Phase 6 follow-up; docs/COMMERCE.md §4, §14).
//
// When a reader deletes the account (DELETE /v1/account/me), every running Stripe subscription of that account is set to
// cancel at the end of the period already paid for (the same call as the reader's own "Cancel", so nothing is refunded or
// charged by this step). The billing records themselves stay under the pseudonymous billing customer (migration 302).
//
// Deletion never waits on or fails because of Stripe: when payments are not set up, Stripe does not answer in time or
// answers with an error, the subscription is left running and is a PENDING cancellation — defined by its state, so no
// extra table is needed: provider 'stripe', no account any more (account_id NULL), still running, not set to cancel. The
// daily "commerce-sweep" job retries them (retryDeletionCancellations) and the admin's reconciliation lists them
// (Commerce → Subscriptions → "Deleted accounts still billed in Stripe").
import type { Db } from '../db.js';
import { providerOf, type CommerceConfig } from './stripe.js';
import { logEvent } from './lifecycle.js';
import { log } from '../core/log.js';

type Q = Pick<Db, 'query'>;
const RUNNING = `('active','trialing','past_due','suspended')`;
/** How long a deletion waits for Stripe before it records the cancellation as pending and carries on. */
const STRIPE_WAIT_MS = 8_000;

/** The pending cancellations (subscriptions of deleted accounts still running in Stripe), for the retry and the admin. */
export const PENDING_SQL = `SELECT id::int AS id, plan, status, provider_ref, current_period_end FROM account_subscriptions
  WHERE provider = 'stripe' AND account_id IS NULL AND status IN ${RUNNING} AND NOT cancel_at_period_end
    AND provider_ref IS NOT NULL AND provider_ref NOT LIKE 'one_time:%' ORDER BY id`;

async function cancelOne(db: Q, cfg: CommerceConfig, s: { id: number; status: string; provider_ref: string }, actor: string): Promise<boolean> {
  const provider = providerOf(cfg);
  const who = { source: 'system' as const, actor };
  if (!provider) {
    await logEvent(db, s.id, 'cancel_on_deletion_pending', s.status, s.status, { ...who, reason: 'payments are not set up' });
    return false;
  }
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      provider.setCancelAtPeriodEnd(s.provider_ref, true),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), STRIPE_WAIT_MS); }),
    ]);
  } catch (e) {
    log('warn', 'commerce: cancellation after account deletion pending', { subscription: s.id, error: (e as Error).message === 'timeout' ? 'timeout' : (e as Error).name });
    await logEvent(db, s.id, 'cancel_on_deletion_pending', s.status, s.status, { ...who, reason: 'the payment provider did not confirm; retried daily' });
    return false;
  } finally { if (timer) clearTimeout(timer); }
  await db.query('UPDATE account_subscriptions SET cancel_at_period_end = true, updated_at = now() WHERE id = $1', [s.id]);
  await logEvent(db, s.id, 'cancel_scheduled', s.status, s.status, { ...who, reason: 'the reader account was deleted' });
  return true;
}

/**
 * Before the reader account is deleted: ask Stripe to cancel its running subscriptions at the end of the paid period.
 * Never throws (a database or provider error only leaves the cancellation pending); returns what happened.
 */
export async function cancelOnAccountDeletion(db: Q, cfg: CommerceConfig, accountId: string): Promise<{ cancelled: number; pending: number }> {
  let cancelled = 0, pending = 0;
  try {
    const subs = (await db.query<{ id: number; status: string; provider_ref: string }>(`SELECT id::int AS id, status, provider_ref FROM account_subscriptions
        WHERE account_id = $1 AND provider = 'stripe' AND status IN ${RUNNING} AND NOT cancel_at_period_end AND provider_ref IS NOT NULL AND provider_ref NOT LIKE 'one_time:%'`, [accountId])).rows;
    for (const s of subs) {
      try { if (await cancelOne(db, cfg, s, 'account deletion')) cancelled++; else pending++; }
      catch (e) { pending++; log('error', 'commerce: cancellation after account deletion not recorded', { subscription: s.id, error: (e as Error).name }); }
    }
  } catch (e) { log('error', 'commerce: subscriptions of a deleted account not read', { error: (e as Error).name }); }
  return { cancelled, pending };
}

/** The daily retry of pending cancellations (no-op while payments are not set up: nothing can be cancelled then). */
export async function retryDeletionCancellations(db: Q, cfg: CommerceConfig): Promise<{ retried: number; cancelled: number; pending: number }> {
  const rows = (await db.query<{ id: number; status: string; provider_ref: string }>(PENDING_SQL)).rows;
  if (!rows.length || !providerOf(cfg)) return { retried: 0, cancelled: 0, pending: rows.length };
  let cancelled = 0;
  for (const s of rows) if (await cancelOne(db, cfg, s, 'daily retry after account deletion')) cancelled++;
  return { retried: rows.length, cancelled, pending: rows.length - cancelled };
}
