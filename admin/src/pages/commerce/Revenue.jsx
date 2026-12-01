// Commerce → Revenue: ACTUAL (collected), INVOICED, CONTRACTED and PROJECTED revenue kept apart; MRR/ARR, churn, renewals,
// failed payments, refunds, outstanding invoices, revenue by product; costs beside revenue (operational AI, Ask aipolicy,
// fixed platform costs). Also: payments set-up and the owner's settings (trials, grace period, premium API endpoints).
import { useState } from 'preact/hooks';
import { useLoad, PageHeader, Loading, Empty, Field, Button, api, toast, errText } from '../../ui.jsx';
import { usd, Stat, Grid, H2, Table, DemoNote, act } from './shared.jsx';

function Settings({ ov, owner, reload }) {
  const s = ov.settings;
  const [grace, setGrace] = useState(String(s.grace_days));
  const [trials, setTrials] = useState(s.trials_enabled);
  const [premium, setPremium] = useState(s.premium_endpoints.join('\n'));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const r = await api('PUT', '/commerce/settings', { grace_days: Number(grace), trials_enabled: trials, premium_endpoints: premium.split(/\s+/).filter(Boolean), reason });
    setBusy(false);
    if (r.ok) { toast('Settings saved'); setReason(''); reload(); } else toast(r.data?.message || errText(r), 'bad');
  };
  return <div class="card card__pad stack" style="gap:10px">
    <p class="muted" style="margin:0">{owner ? 'These are owner decisions. Every change needs a reason and is kept in the history and the activity log.' : 'Owner decisions (Super Administrator). You can read them here.'}</p>
    <Field label="Trials" hint="Off by default. A trial also needs the owner’s authorisation on the product. Trials never include Ask aipolicy."><label style="display:flex; gap:8px; align-items:center"><input type="checkbox" checked={trials} disabled={!owner} onChange={(e) => setTrials(e.currentTarget.checked)} /> Trials allowed</label></Field>
    <Field label="Grace period after a failed payment (days)" hint="0–30. During the grace period the plan’s features stay on, except Ask aipolicy (it needs collected money)."><input class="input" type="number" min="0" max="30" value={grace} disabled={!owner} onInput={(e) => setGrace(e.currentTarget.value)} /></Field>
    <Field label="Premium API endpoints (path prefixes, one per line)" hint="Default: none. A listed prefix needs an API key with an active API access plan. Existing public pages do not send keys: list a path only when it is meant to be paid."><textarea class="input" rows={3} value={premium} disabled={!owner} onInput={(e) => setPremium(e.currentTarget.value)} placeholder="/v1/analysis" /></Field>
    {owner && <><Field label="Reason (kept with the change)"><input class="input" value={reason} onInput={(e) => setReason(e.currentTarget.value)} /></Field>
      <div><Button variant="primary" loading={busy} disabled={reason.trim().length < 3} onClick={save}>Save settings</Button></div></>}
  </div>;
}

export default function Revenue({ owner }) {
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const { data: d, loading, reload } = useLoad(`/commerce/revenue?period=${period}`);
  const { data: ov, reload: reloadOv } = useLoad('/commerce/overview');
  if (loading && !d) return <div class="card"><Loading rows={6} /></div>;
  if (!d) return <div class="card"><Empty title="Could not load the revenue figures" /></div>;
  const A = d.actual, I = d.invoiced, C = d.contracted, P = d.projected, S = d.subscriptions, O = d.outstanding_invoices, K = d.costs;
  return <>
    <PageHeader title="Revenue" sub="Computed from payments, invoices, licences and deals — never typed in. Actual, invoiced, contracted and projected revenue are kept apart; only actual (collected) revenue funds Ask aipolicy." />
    <DemoNote d={d} />
    {ov && <div class={`notice ${ov.payments.ready ? '' : 'notice--red'}`} style="margin-bottom:12px">{ov.payments_help}</div>}
    <div class="card" style="display:flex; gap:12px; align-items:center; flex-wrap:wrap">
      <label class="field" style="margin:0"><span>Month (UTC)</span><input type="month" value={period} onInput={(e) => e.currentTarget.value && setPeriod(e.currentTarget.value)} /></label>
      <Button size="sm" onClick={() => act('POST', '/commerce/revenue/snapshot', { period }, 'Figures frozen for ' + period, reload)}>Freeze this month’s figures</Button>
    </div>
    <H2>Actual — money received</H2>
    <Grid>
      <Stat label="Collected (net of refunds)" value={usd(A.total_usd)} note={A.note} />
      <Stat label="Subscriptions (Stripe)" value={usd(A.subscriptions_usd)} note={`${A.subscription_payments} payment(s)`} />
      <Stat label="Institutional invoices paid" value={usd(A.invoices_paid_usd)} note={`${A.invoices_paid} invoice(s)`} />
      <Stat label="Refunds this month" value={usd(A.refunds_usd)} note={`${A.refunds} refund(s)`} />
    </Grid>
    <H2>Invoiced — billed, not necessarily received</H2>
    <Grid>
      <Stat label="Invoiced this month" value={usd(I.total_usd)} note={I.note} />
      <Stat label="Institutional invoices issued" value={usd(I.institutional_invoices_usd)} note={`${I.institutional_invoices} invoice(s)`} />
      <Stat label="Stripe charges attempted" value={usd(I.stripe_charges_usd)} note={`${I.stripe_charges} charge(s)`} />
      <Stat label="Outstanding invoices" value={usd(O.usd)} note={`${O.count} open; ${O.overdue} overdue (${usd(O.overdue_usd)})`} tone={O.overdue ? 'warn' : undefined} />
    </Grid>
    <H2>Contracted — signed, not necessarily invoiced</H2>
    <Grid>
      <Stat label="Active contracts (licences)" value={usd(C.active_contracts_usd)} note={`${C.active_contracts} licence(s)`} />
      <Stat label="Not yet invoiced" value={usd(C.not_yet_invoiced_usd)} />
      <Stat label="Deals won this month" value={usd(C.deals_won_usd)} note={`${C.deals_won} deal(s)`} />
    </Grid>
    <H2>Projected — estimates, never spent against</H2>
    <Grid>
      <Stat label="MRR (run-rate)" value={usd(P.mrr_usd)} note={`subscriptions ${usd(P.mrr_subscriptions_usd)} · licences ${usd(P.mrr_licences_usd)}`} />
      <Stat label="ARR (MRR × 12)" value={usd(P.arr_usd)} />
      <Stat label="Renewals due in 30 days" value={usd(P.renewals_next_30_days_usd)} note={`${P.renewals_next_30_days} subscription(s)`} />
      <Stat label="Weighted pipeline" value={usd(P.pipeline_weighted_usd)} note={`${P.open_deals} open deal(s), ${usd(P.pipeline_open_usd)} unweighted`} />
    </Grid>
    <H2>Subscriptions</H2>
    <Grid>
      <Stat label="Paying subscriptions" value={P.paying_subscriptions} />
      <Stat label="Churn this month" value={S.churn_pct == null ? '—' : `${S.churn_pct} %`} note={`${S.ended_this_month} ended of ${S.active_at_month_start} at the start`} />
      <Stat label="Renewals this month" value={S.renewals} />
      <Stat label="Failed payments" value={S.failed_payments} note={`${usd(S.failed_payments_usd)}; ${S.past_due_now} past due now`} tone={S.past_due_now ? 'warn' : undefined} />
    </Grid>
    <H2>Revenue by product (collected)</H2>
    <div class="card"><Table empty="Nothing collected this month." rows={d.by_product} cols={[{ label: 'Product', render: (r) => r.name }, { label: 'Collected', num: true, render: (r) => usd(r.usd) }]} /></div>
    <H2>Licence renewals in the next 90 days</H2>
    <div class="card"><Table empty="None." rows={P.licence_renewals_next_90_days} cols={[{ label: 'Licence', key: 'reference' }, { label: 'Customer', key: 'organisation' }, { label: 'Ends', key: 'ends_on' }, { label: 'Contract', num: true, render: (r) => usd(r.contract_value_usd) }]} /></div>
    <H2>Costs beside revenue</H2>
    <Grid>
      <Stat label="Operational AI (US$40 ledger)" value={usd(K.operational_ai_usd, 4)} note={`cap ${usd(K.operational_cap_usd)}`} />
      <Stat label="Ask aipolicy AI" value={usd(K.ask_ai_usd, 4)} note={`allocation ${usd(K.ask_allocation_usd)} for ${K.ask_paying_accounts} paying account(s)`} />
      <Stat label="Fixed platform costs" value={usd(K.fixed_platform_usd)} note={K.fixed_lines_not_entered ? `${K.fixed_lines_not_entered} line(s) not entered: incomplete` : 'all lines entered'} />
      <Stat label="Contribution" value={usd(K.contribution_usd)} note={K.note} />
    </Grid>
    <H2>Owner’s settings</H2>
    {ov ? <Settings ov={ov} owner={owner} reload={reloadOv} /> : <Loading rows={2} />}
  </>;
}
