// Revenue analytics (brief Pillar 7 "Revenue analytics"; docs/COMMERCE.md §11). Computed live from the payments,
// refunds, invoices, licences, deals and subscriptions — never typed in — and kept in four separate kinds:
//   ACTUAL      money received in the month, net of refunds (= the Ask ledger's revenue source, collectedRevenue)
//   INVOICED    what was billed in the month: institutional invoices issued, and Stripe charges attempted
//   CONTRACTED  signed contracts: active licences' contract values, and what of them is not invoiced yet; deals won
//   PROJECTED   estimates only, labelled as such and never spent against: MRR/ARR run-rate, renewals due, weighted pipeline
// Costs beside revenue: the operational AI ledger (US$40), the Ask aipolicy ledger and the platform's fixed costs.
import type { Db } from '../db.js';
import { collectedRevenue } from '../account/entitlements.js';
import { ledgerStatus } from '../ai/budget.js';

const m2 = (x: unknown) => Math.round(Number(x ?? 0) * 100) / 100;

export async function revenueReport(db: Db, period: string) {
  const [y, m] = period.split('-').map(Number) as [number, number];
  const start = new Date(Date.UTC(y, m - 1, 1)).toISOString(), end = new Date(Date.UTC(y, m, 1)).toISOString();
  const between = [start, end];
  const one = async <T = any>(sql: string, p: unknown[] = between) => (await db.query<T>(sql, p)).rows[0] as T;
  const many = async <T = any>(sql: string, p: unknown[] = between) => (await db.query<T>(sql, p)).rows;

  // ---- actual (collected)
  const subs = await one(`SELECT coalesce(sum(amount_usd - amount_refunded_usd), 0) AS usd, count(*)::int AS n FROM subscription_payments WHERE status = 'paid' AND refunded_at IS NULL AND currency = 'usd' AND paid_at >= $1 AND paid_at < $2`);
  const inv = await one(`SELECT coalesce(sum(paid_amount_usd), 0) AS usd, count(*)::int AS n FROM commerce_invoices WHERE status = 'paid' AND paid_on >= $1::date AND paid_on < $2::date`);
  const refunds = await one(`SELECT coalesce(sum(amount_usd), 0) AS usd, count(*)::int AS n FROM commerce_refunds WHERE at >= $1 AND at < $2`);
  const collected = await collectedRevenue(db, period);
  const byKind = await many(`SELECT coalesce(pr.kind, 'unknown') AS kind, coalesce(sum(p.amount_usd - p.amount_refunded_usd), 0) AS usd FROM subscription_payments p LEFT JOIN commerce_products pr ON pr.id = p.product_id
      WHERE p.status = 'paid' AND p.refunded_at IS NULL AND p.paid_at >= $1 AND p.paid_at < $2 GROUP BY 1
    UNION ALL SELECT 'institutional', coalesce(sum(i.paid_amount_usd), 0) FROM commerce_invoices i WHERE i.status = 'paid' AND i.paid_on >= $1::date AND i.paid_on < $2::date`);
  const byProduct = await many(`SELECT key, name, sum(usd) AS usd FROM (
        SELECT pr.key, pr.name, p.amount_usd - p.amount_refunded_usd AS usd FROM subscription_payments p JOIN commerce_products pr ON pr.id = p.product_id
         WHERE p.status = 'paid' AND p.refunded_at IS NULL AND p.paid_at >= $1 AND p.paid_at < $2
        UNION ALL SELECT pr.key, pr.name, i.paid_amount_usd FROM commerce_invoices i JOIN commerce_licences l ON l.id = i.licence_id JOIN commerce_products pr ON pr.id = l.product_id
         WHERE i.status = 'paid' AND i.paid_on >= $1::date AND i.paid_on < $2::date
        UNION ALL SELECT '(no product)', 'Invoices without a licence', i.paid_amount_usd FROM commerce_invoices i WHERE i.licence_id IS NULL AND i.status = 'paid' AND i.paid_on >= $1::date AND i.paid_on < $2::date
      ) x GROUP BY 1, 2 ORDER BY 3 DESC`);

  // ---- invoiced
  const issued = await one(`SELECT coalesce(sum(amount_usd), 0) AS usd, count(*)::int AS n FROM commerce_invoices WHERE status IN ('issued','paid','written_off') AND issued_on >= $1::date AND issued_on < $2::date`);
  const billed = await one(`SELECT coalesce(sum(amount_usd), 0) AS usd, count(*)::int AS n FROM subscription_payments WHERE coalesce(paid_at, failed_at, created_at) >= $1 AND coalesce(paid_at, failed_at, created_at) < $2`);

  // ---- contracted
  const contracts = await one(`SELECT coalesce(sum(l.contract_value_usd), 0) AS usd, count(*)::int AS n,
        coalesce(sum(greatest(0, l.contract_value_usd - coalesce((SELECT sum(i.amount_usd) FROM commerce_invoices i WHERE i.licence_id = l.id AND i.status IN ('issued','paid')), 0))), 0) AS not_invoiced
      FROM commerce_licences l WHERE l.status IN ('active','suspended') AND l.contract_value_usd IS NOT NULL`, []);
  const won = await one(`SELECT coalesce(sum(value_usd), 0) AS usd, count(*)::int AS n FROM commerce_deals WHERE stage = 'won' AND closed_at >= $1 AND closed_at < $2`);

  // ---- recurring revenue (run-rate from what paying subscribers actually pay now)
  const mrrSubs = await one(`SELECT coalesce(sum(CASE WHEN s.billing_interval = 'year' THEN (p.amount_usd - p.amount_refunded_usd) / 12 ELSE p.amount_usd - p.amount_refunded_usd END), 0) AS usd, count(DISTINCT s.id)::int AS n
      FROM account_subscriptions s JOIN LATERAL (SELECT * FROM subscription_payments p WHERE p.subscription_id = s.id AND p.status = 'paid' AND p.refunded_at IS NULL AND p.period_start <= now() AND p.period_end > now() ORDER BY p.paid_at DESC LIMIT 1) p ON true
      WHERE s.status = 'active' AND coalesce(s.billing_interval, 'month') IN ('month','year') AND s.current_period_end > now()`, []);
  const mrrLic = await one(`SELECT coalesce(sum(l.contract_value_usd / greatest(1, round((l.ends_on - l.starts_on + 1) / 30.4375))), 0) AS usd, count(*)::int AS n FROM commerce_licences l
      WHERE l.status = 'active' AND l.contract_value_usd IS NOT NULL AND l.starts_on <= current_date AND l.ends_on >= current_date`, []);
  const mrr = m2(Number(mrrSubs.usd) + Number(mrrLic.usd));
  const renewalsDue = await one(`SELECT coalesce(sum(p.amount_usd), 0) AS usd, count(*)::int AS n FROM account_subscriptions s
      JOIN LATERAL (SELECT amount_usd FROM subscription_payments p WHERE p.subscription_id = s.id AND p.status = 'paid' AND p.refunded_at IS NULL ORDER BY p.paid_at DESC LIMIT 1) p ON true
      WHERE s.status = 'active' AND NOT s.cancel_at_period_end AND coalesce(s.billing_interval, 'month') IN ('month','year') AND s.current_period_end BETWEEN now() AND now() + interval '30 days'`, []);
  const licRenewals = await many(`SELECT l.reference, o.name AS organisation, l.ends_on, l.contract_value_usd FROM commerce_licences l JOIN commerce_organisations o ON o.id = l.organisation_id
      WHERE l.status = 'active' AND l.ends_on BETWEEN current_date AND current_date + 90 ORDER BY l.ends_on`, []);
  const pipeline = await one(`SELECT coalesce(sum(value_usd * coalesce(probability_pct, 0) / 100.0), 0) AS usd, coalesce(sum(value_usd), 0) AS open_usd, count(*)::int AS n FROM commerce_deals WHERE stage NOT IN ('won','lost')`, []);

  // ---- churn, renewals, failures
  const activeAtStart = await one(`SELECT count(DISTINCT s.id)::int AS n FROM account_subscriptions s WHERE EXISTS (SELECT 1 FROM subscription_payments p WHERE p.subscription_id = s.id AND p.status IN ('paid','refunded') AND p.period_start <= $1 AND p.period_end > $1)`, [start]);
  const ended = await one(`SELECT count(DISTINCT subscription_id)::int AS n FROM subscription_events WHERE kind IN ('cancel','expire','refund') AND from_status IN ('active','past_due','trialing','suspended') AND at >= $1 AND at < $2`);
  const renewed = await one(`SELECT count(*)::int AS n FROM subscription_events WHERE kind = 'renew' AND at >= $1 AND at < $2`);
  const failed = await one(`SELECT count(*)::int AS n, coalesce(sum(amount_usd), 0) AS usd FROM subscription_payments WHERE status = 'failed' AND failed_at >= $1 AND failed_at < $2`);
  const pastDue = await one(`SELECT count(*)::int AS n FROM account_subscriptions WHERE status = 'past_due'`, []);
  const outstanding = await one(`SELECT count(*)::int AS n, coalesce(sum(amount_usd), 0) AS usd, count(*) FILTER (WHERE due_on < current_date)::int AS overdue_n,
      coalesce(sum(amount_usd) FILTER (WHERE due_on < current_date), 0) AS overdue_usd FROM commerce_invoices WHERE status = 'issued'`, []);
  const statusCounts = await many(`SELECT status, count(*)::int AS n FROM account_subscriptions GROUP BY 1 ORDER BY 1`, []);

  // ---- costs beside revenue
  const ledger = await ledgerStatus(db, period);
  const fixed = await one(`SELECT coalesce(sum(amount_usd), 0) AS usd, count(*) FILTER (WHERE amount_usd IS NULL)::int AS not_entered FROM platform_costs p
      WHERE p.period = $1 OR (p.period IS NULL AND NOT EXISTS (SELECT 1 FROM platform_costs o WHERE o.period = $1 AND o.category = p.category AND o.label = p.label))`, [period]).catch(() => ({ usd: 0, not_entered: 0 }));
  const opAi = m2(ledger.operational.spentUsd + ledger.operational.reservedUsd), askAi = m2(ledger.ask.spentUsd + ledger.ask.reservedUsd);

  return {
    period, computed_at: new Date().toISOString(), currency: 'usd',
    actual: { total_usd: collected, subscriptions_usd: m2(subs.usd), subscription_payments: subs.n, invoices_paid_usd: m2(inv.usd), invoices_paid: inv.n, refunds_usd: m2(refunds.usd), refunds: refunds.n,
      by_kind: byKind.filter((r: any) => Number(r.usd) > 0).map((r: any) => ({ kind: r.kind, usd: m2(r.usd) })),
      note: 'Money received this month, net of refunds made this month. The Ask aipolicy ledger spends against this figure only.' },
    invoiced: { total_usd: m2(Number(issued.usd) + Number(billed.usd)), institutional_invoices_usd: m2(issued.usd), institutional_invoices: issued.n, stripe_charges_usd: m2(billed.usd), stripe_charges: billed.n,
      note: 'Billed this month: institutional invoices issued and Stripe charges attempted (paid, failed or pending). Not money received.' },
    contracted: { active_contracts_usd: m2(contracts.usd), active_contracts: contracts.n, not_yet_invoiced_usd: m2(contracts.not_invoiced), deals_won_usd: m2(won.usd), deals_won: won.n,
      note: 'Signed contracts (active licences) and deals won this month. Not money received.' },
    projected: { mrr_usd: mrr, mrr_subscriptions_usd: m2(mrrSubs.usd), paying_subscriptions: mrrSubs.n, mrr_licences_usd: m2(mrrLic.usd), active_licences: mrrLic.n, arr_usd: m2(mrr * 12),
      renewals_next_30_days_usd: m2(renewalsDue.usd), renewals_next_30_days: renewalsDue.n, licence_renewals_next_90_days: licRenewals.map((r: any) => ({ reference: r.reference, organisation: r.organisation, ends_on: String(r.ends_on instanceof Date ? r.ends_on.toISOString().slice(0, 10) : r.ends_on).slice(0, 10), contract_value_usd: r.contract_value_usd == null ? null : m2(r.contract_value_usd) })),
      pipeline_weighted_usd: m2(pipeline.usd), pipeline_open_usd: m2(pipeline.open_usd), open_deals: pipeline.n,
      note: 'Estimates (run-rate and pipeline). Never spent against.' },
    subscriptions: { by_status: statusCounts, active_at_month_start: activeAtStart.n, ended_this_month: ended.n, churn_pct: activeAtStart.n ? Math.round(ended.n / activeAtStart.n * 1000) / 10 : null, renewals: renewed.n,
      failed_payments: failed.n, failed_payments_usd: m2(failed.usd), past_due_now: pastDue.n },
    outstanding_invoices: { count: outstanding.n, usd: m2(outstanding.usd), overdue: outstanding.overdue_n, overdue_usd: m2(outstanding.overdue_usd) },
    by_product: byProduct.map((r: any) => ({ key: r.key, name: r.name, usd: m2(r.usd) })),
    costs: { operational_ai_usd: opAi, operational_cap_usd: ledger.operational.capUsd, ask_ai_usd: askAi, ask_allocation_usd: m2(ledger.ask.allocationUsd), ask_paying_accounts: ledger.ask.payingAccounts,
      fixed_platform_usd: m2(fixed.usd), fixed_lines_not_entered: fixed.not_entered,
      contribution_usd: m2(collected - opAi - askAi - Number(fixed.usd)),
      note: 'Contribution = actual revenue − operational AI − Ask aipolicy AI − fixed platform costs entered for the month. Lines not entered make it incomplete.' },
  };
}
