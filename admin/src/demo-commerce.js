// Demo backend for Commerce (aipolicy 2.0 Phase 6). SAMPLE DATA ONLY: invented customers, a sample licence and sample
// invoices (every answer says `demo: true`, and the pages show "Sample data"). Nothing is live, nothing is saved beyond
// this browser tab, no payment is made. The catalogue matches migration 301: drafts WITHOUT prices (prices are the
// owner's decision), so no subscription is shown as sold. Shapes follow api/src/admin/commerce.ts.
const today = () => new Date().toISOString().slice(0, 10);
const plus = (d) => new Date(Date.now() + d * 86400_000).toISOString().slice(0, 10);
const nowIso = () => new Date().toISOString();
const period = () => new Date().toISOString().slice(0, 7);
let seq = 100;
const id = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;

const FEATURES = ['ask_aipolicy', 'premium_databases', 'advanced_analytics', 'premium_downloads', 'premium_reports', 'api_access', 'institutional_admin'];
const product = (key, name, kind, audience, billing, entitlements, sort) => ({ id: id(), key, name, kind, audience, billing, entitlements, allowances: {}, description: 'DRAFT wording for the owner.',
  price_usd: null, price_set_by: null, price_set_at: null, stripe_price_id: null, trial_days: 0, trial_authorised_by: null, status: 'draft', published_at: null, retired_at: null, sort, created_at: nowIso(), updated_at: nowIso(), history: [] });
const state = {
  settings: { trials_enabled: false, grace_days: 0, premium_endpoints: [], updated_by: 'migration 301', updated_at: nowIso() },
  products: [
    product('individual_monthly', 'Individual (monthly)', 'plan', 'individual', 'month', ['ask_aipolicy', 'advanced_analytics', 'premium_reports'], 10),
    product('individual_annual', 'Individual (annual)', 'plan', 'individual', 'year', ['ask_aipolicy', 'advanced_analytics', 'premium_reports'], 20),
    product('institutional', 'Institutional licence', 'plan', 'institutional', 'invoice', ['ask_aipolicy', 'advanced_analytics', 'premium_reports', 'premium_downloads', 'institutional_admin'], 30),
    product('data_licence_institutional', 'Data licence (institutional)', 'data_licence', 'institutional', 'invoice', ['premium_downloads'], 40),
    product('api_access_monthly', 'API access (monthly)', 'api_access', 'professional', 'month', ['api_access'], 50),
  ],
  orgs: [], deals: [], licences: [], invoices: [], keys: [], notes: [], contacts: [], snapshots: [],
};
const org = (name, segment, country, domain) => { const o = { id: id(), name, kind: 'organisation', segment, country, domain, renewal_owner: 'Demo finance administrator', created_at: nowIso(), archived_at: null }; state.orgs.push(o); return o; };
const uni = org('Sample University (demo)', 'academic', 'CH', 'uni.example');
const ngo = org('Sample Civil Society Network (demo)', 'civil_society', 'DE', 'ngo.example');
const vendor = org('Sample Vendor AG (demo)', 'company', 'AT', 'vendor.example');
state.contacts.push({ id: id(), organisation_id: uni.id, name: 'Sample Contact', role: 'Library', email: 'library@uni.example', created_at: nowIso(), erased_at: null });
state.notes.push({ id: 1, organisation_id: uni.id, kind: 'call', body: 'Sample note: asked about seats for the research group.', author: 'Demo finance administrator', deal_id: null, at: nowIso() });
const lic = { id: id(), reference: `LIC-${new Date().getFullYear()}-0001`, organisation_id: uni.id, organisation: uni.name, product: 'institutional', product_name: 'Institutional licence',
  entitlements: state.products[2].entitlements, seats: 10, seats_used: 3, domain: 'uni.example', auto_join: true, starts_on: plus(-60), ends_on: plus(305), status: 'active',
  terms: { use: 'academic', redistribution: 'internal', geography: 'worldwide', update_frequency: 'monthly', datasets: [{ dataset: 'incident-map', scope: 'published_records' }, { dataset: 'bias-registry', scope: 'aggregates_only' }],
    attribution_required: true, third_party: 'Texts and data from other sources keep their own terms (see each source); this licence does not relicense them.', base_licences: { 'incident-map': 'CC-BY-4.0', 'bias-registry': 'CC-BY-4.0' } },
  contract_value_usd: 1000, signed_on: plus(-65), access_before_payment: false, paid: true, gives_access: true, created_at: nowIso(),
  seat_holders: [1, 2, 3].map((n) => ({ id: n, account: `reader 0a1b2c${n}d`, how: n === 1 ? 'admin' : 'domain', assigned_by: 'Demo finance administrator', assigned_at: nowIso(), released_at: null })),
  events: [{ kind: 'created', actor: 'Demo finance administrator', reason: null, at: nowIso() }, { kind: 'activate', actor: 'Demo finance administrator', reason: 'Sample: contract signed', at: nowIso() }] };
state.licences.push(lic);
const inv = (o, l, description, amount, status, extra = {}) => { const i = { id: id(), number: status === 'draft' ? null : `AIP-${new Date().getFullYear()}-${String(state.invoices.length + 1).padStart(4, '0')}`, organisation_id: o.id, organisation: o.name,
  licence_id: l?.id ?? null, licence: l?.reference ?? null, deal_id: null, description, amount_usd: amount, service_start: null, service_end: null, status, issued_on: status === 'draft' ? null : plus(-30), due_on: status === 'draft' ? null : plus(0),
  paid_on: null, paid_amount_usd: null, payment_reference: null, closed_reason: null, overdue: false, created_at: nowIso(), events: [], refunds: [], ...extra }; state.invoices.push(i); return i; };
inv(uni, lic, 'Sample: institutional licence, year 1', 1000, 'paid', { paid_on: today(), paid_amount_usd: 1000, payment_reference: 'sample transfer' });
inv(ngo, null, 'Sample: training workshop', 400, 'issued', { due_on: plus(-3), overdue: true });
state.deals.push({ id: id(), organisation_id: ngo.id, organisation: ngo.name, title: 'Sample: training for policy staff', service: 'training', stage: 'proposal', value_usd: 400, probability_pct: 60, expected_close: plus(20), owner_name: null, engagement: null, created_at: nowIso(), closed_at: null });
state.deals.push({ id: id(), organisation_id: vendor.id, organisation: vendor.name, title: 'Sample: bias audit', service: 'advisory', stage: 'qualified', value_usd: 3000, probability_pct: 30, expected_close: plus(60), owner_name: null,
  engagement: { id: id(), stage: 'conflict_check', independence: 'pending' }, created_at: nowIso(), closed_at: null });

const productView = (p) => ({ ...p, sellable: false, not_sellable_because: p.status === 'retired' ? 'not_published' : p.price_usd == null ? 'price_not_set' : p.billing === 'invoice' ? 'contact_sales' : !p.stripe_price_id ? 'not_set_up_for_payment' : p.status !== 'published' ? 'not_published' : null });
const orgView = (o) => ({ ...o, active_licences: state.licences.filter((l) => l.organisation_id === o.id && l.status === 'active').length, open_deals: state.deals.filter((d) => d.organisation_id === o.id && !['won', 'lost'].includes(d.stage)).length,
  outstanding_usd: state.invoices.filter((i) => i.organisation_id === o.id && i.status === 'issued').reduce((t, i) => t + i.amount_usd, 0) });

function revenue(p) {
  const paid = state.invoices.filter((i) => i.status === 'paid' && i.paid_on?.slice(0, 7) === p);
  const issued = state.invoices.filter((i) => ['issued', 'paid', 'written_off'].includes(i.status) && i.issued_on?.slice(0, 7) === p);
  const open = state.invoices.filter((i) => i.status === 'issued');
  const collected = paid.reduce((t, i) => t + i.paid_amount_usd, 0);
  const active = state.licences.filter((l) => l.status === 'active');
  const mrrLic = active.reduce((t, l) => t + (l.contract_value_usd ?? 0) / 12, 0);
  const pipe = state.deals.filter((d) => !['won', 'lost'].includes(d.stage));
  return { demo: true, period: p, computed_at: nowIso(), currency: 'usd',
    actual: { total_usd: collected, subscriptions_usd: 0, subscription_payments: 0, invoices_paid_usd: collected, invoices_paid: paid.length, refunds_usd: 0, refunds: 0, by_kind: collected ? [{ kind: 'institutional', usd: collected }] : [], note: 'Sample: money received this month, net of refunds.' },
    invoiced: { total_usd: issued.reduce((t, i) => t + i.amount_usd, 0), institutional_invoices_usd: issued.reduce((t, i) => t + i.amount_usd, 0), institutional_invoices: issued.length, stripe_charges_usd: 0, stripe_charges: 0, note: 'Sample: billed, not money received.' },
    contracted: { active_contracts_usd: active.reduce((t, l) => t + (l.contract_value_usd ?? 0), 0), active_contracts: active.length, not_yet_invoiced_usd: 0, deals_won_usd: 0, deals_won: 0, note: 'Sample: signed contracts.' },
    projected: { mrr_usd: Math.round(mrrLic * 100) / 100, mrr_subscriptions_usd: 0, paying_subscriptions: 0, mrr_licences_usd: Math.round(mrrLic * 100) / 100, active_licences: active.length, arr_usd: Math.round(mrrLic * 1200) / 100,
      renewals_next_30_days_usd: 0, renewals_next_30_days: 0, licence_renewals_next_90_days: [], pipeline_weighted_usd: pipe.reduce((t, d) => t + (d.value_usd ?? 0) * (d.probability_pct ?? 0) / 100, 0), pipeline_open_usd: pipe.reduce((t, d) => t + (d.value_usd ?? 0), 0), open_deals: pipe.length,
      note: 'Estimates (run-rate and pipeline). Never spent against.' },
    subscriptions: { by_status: [], active_at_month_start: 0, ended_this_month: 0, churn_pct: null, renewals: 0, failed_payments: 0, failed_payments_usd: 0, past_due_now: 0 },
    outstanding_invoices: { count: open.length, usd: open.reduce((t, i) => t + i.amount_usd, 0), overdue: open.filter((i) => i.overdue).length, overdue_usd: open.filter((i) => i.overdue).reduce((t, i) => t + i.amount_usd, 0) },
    by_product: collected ? [{ key: 'institutional', name: 'Institutional licence', usd: collected }] : [],
    costs: { operational_ai_usd: 0, operational_cap_usd: 40, ask_ai_usd: 0, ask_allocation_usd: 0, ask_paying_accounts: 0, fixed_platform_usd: 0, fixed_lines_not_entered: 5, contribution_usd: collected,
      note: 'Sample: contribution = actual revenue − operational AI − Ask aipolicy AI − fixed platform costs entered.' } };
}

export function commerceDemo({ method, seg, q, body, me, can, ok, bad, log }) {
  if (seg[0] !== 'commerce') return null;
  if (!can('commerce')) return bad(403, 'not_allowed');
  const owner = me.accountRole === 'super_admin';
  const [, a, b, c, d] = seg;
  const NOT_OWNER = bad(403, 'not_allowed', { message: 'Prices, publishing, trials, the grace period and premium endpoints are the owner’s decisions (Super Administrator).' });
  if (method === 'GET') {
    if (a === 'overview') return ok({ demo: true, payments: { ready: false, reason: 'not_configured', webhook: false }, payments_help: 'Demo build: payments are not set up (no Stripe key). Everything else works.', counts: {}, settings: state.settings, can_decide: owner });
    if (a === 'settings') return ok({ ...state.settings, can_decide: owner });
    if (a === 'revenue' && !b) return ok(revenue(q.period || period()));
    if (a === 'revenue' && b === 'snapshots') return ok({ demo: true, snapshots: state.snapshots });
    if (a === 'products' && !b) return ok({ demo: true, products: state.products.map(productView), features: FEATURES, can_decide: owner, note: 'Prices are the owner’s decision: a product without a price cannot be published or sold.' });
    if (a === 'products') { const p = state.products.find((x) => x.id === b); return p ? ok({ demo: true, ...productView(p) }) : bad(404, 'not_found'); }
    if (a === 'subscriptions' && !b) return ok({ demo: true, subscriptions: [], privacy: 'Subscribers are shown by a pseudonym; no e-mail address, no card data (Stripe holds payment details). Demo: nothing has been sold — no prices are set.' });
    if (a === 'subscriptions') return bad(404, 'not_found');
    if (a === 'reconciliation') return ok({ demo: true, price_mismatch: [], active_without_paid_period: [], webhook_events_to_check: [], active_licences_without_paid_invoice: [], deleted_accounts_still_billed: [], note: 'Sample: nothing to check.' });
    if (a === 'webhook-events') return ok({ demo: true, events: [], note: 'Only the event id, type, object id and outcome are kept; never the content.' });
    if (a === 'organisations' && !b) { const s = (q.q || '').toLowerCase(); return ok({ demo: true, organisations: state.orgs.filter((o) => !s || o.name.toLowerCase().includes(s) || (o.domain ?? '').includes(s)).map(orgView) }); }
    if (a === 'organisations') { const o = state.orgs.find((x) => x.id === b); if (!o) return bad(404, 'not_found');
      return ok({ demo: true, ...o, contacts: state.contacts.filter((x) => x.organisation_id === o.id), notes: state.notes.filter((n) => n.organisation_id === o.id), deals: state.deals.filter((x) => x.organisation_id === o.id),
        licences: state.licences.filter((l) => l.organisation_id === o.id).map((l) => ({ id: l.id, reference: l.reference, status: l.status, seats: l.seats, starts_on: l.starts_on, ends_on: l.ends_on, contract_value_usd: l.contract_value_usd, product: l.product_name })),
        invoices: state.invoices.filter((i) => i.organisation_id === o.id) }); }
    if (a === 'deals') return ok({ demo: true, deals: state.deals, firewall: 'Advisory deals show only whether the Advisory independence review is cleared; a deal cannot be won before it is. The CRM holds no Registry case or research data.' });
    if (a === 'licences' && !b) return ok({ demo: true, licences: state.licences });
    if (a === 'licences') { const l = state.licences.find((x) => x.id === b); return l ? ok({ demo: true, ...l, invoices: state.invoices.filter((i) => i.licence_id === l.id) }) : bad(404, 'not_found'); }
    if (a === 'invoices' && !b) return ok({ demo: true, invoices: state.invoices.filter((i) => !q.status || i.status === q.status), note: 'Contracted (licence value) → invoiced (issued) → collected (paid). Invoices are voided or written off, never deleted.' });
    if (a === 'invoices') { const i = state.invoices.find((x) => x.id === b); return i ? ok({ demo: true, ...i }) : bad(404, 'not_found'); }
    if (a === 'api-keys') return ok({ demo: true, keys: state.keys, premium_endpoints: ['/v1/commerce/api/plan', ...state.settings.premium_endpoints], note: 'Keys are stored as a hash; a key is shown once. Demo keys are not real.' });
    return bad(404, 'not_found');
  }
  // ---- changes (sample only; reloading the page resets everything)
  if (a === 'settings') { if (!owner) return NOT_OWNER; Object.assign(state.settings, { trials_enabled: body.trials_enabled ?? state.settings.trials_enabled, grace_days: body.grace_days ?? state.settings.grace_days, premium_endpoints: body.premium_endpoints ?? state.settings.premium_endpoints, updated_by: me.name, updated_at: nowIso() }); log('changed commerce settings (demo)'); return ok(state.settings); }
  if (a === 'products' && !b) { const p = product(body.key, body.name, body.kind, body.audience ?? null, body.billing, body.entitlements ?? [], 100); state.products.push(p); log('created commerce product (demo)', p.key); return ok(productView(p), 201); }
  if (a === 'products') {
    const p = state.products.find((x) => x.id === b);
    if (!p) return bad(404, 'not_found');
    const hist = (action, reason) => p.history.unshift({ action, actor: me.name, reason: reason ?? null, at: nowIso() });
    if (method === 'PUT') { Object.assign(p, body); hist('edited'); return ok(productView(p)); }
    if (!owner) return NOT_OWNER;
    if (c === 'price') { p.price_usd = body.price_usd; p.price_set_by = me.name; hist('price_set', body.reason); log('set a product price (demo)', p.key); return ok(productView(p)); }
    if (c === 'publish') { if (p.price_usd == null) return bad(409, 'price_not_set', { message: 'Set a price before publishing.' }); p.status = 'published'; hist('published', body.reason); return ok(productView(p)); }
    if (c === 'retire') { p.status = 'retired'; hist('retired', body.reason); return ok(productView(p)); }
    if (c === 'trial') { p.trial_days = body.days; p.trial_authorised_by = body.days ? me.name : null; hist(body.days ? 'trial_authorised' : 'trial_withdrawn', body.reason); return ok(productView(p)); }
  }
  if (a === 'organisations' && !b) { const o = org(body.name, body.segment, body.country ?? null, body.domain ?? null); return ok(o, 201); }
  if (a === 'organisations' && c === 'contacts') { const x = { id: id(), organisation_id: b, name: body.name, role: body.role ?? null, email: body.email ?? null, created_at: nowIso(), erased_at: null }; state.contacts.push(x); return ok(x, 201); }
  if (a === 'organisations' && c === 'notes') { const n = { id: state.notes.length + 1, organisation_id: b, kind: body.kind ?? 'note', body: body.body, author: me.name, deal_id: null, at: nowIso() }; state.notes.unshift(n); return ok(n, 201); }
  if (a === 'organisations' && c === 'archive') { const o = state.orgs.find((x) => x.id === b); if (o) o.archived_at = nowIso(); return ok(o); }
  if (a === 'contacts' && c === 'erase') { const x = state.contacts.find((y) => y.id === b); if (x) Object.assign(x, { name: null, email: null, role: null, erased_at: nowIso() }); return ok({ id: b, erased: true }); }
  if (a === 'deals' && !b) { const o = state.orgs.find((x) => x.id === body.organisation_id); const dl = { id: id(), organisation: o?.name, stage: 'lead', engagement: null, created_at: nowIso(), closed_at: null, ...body }; state.deals.push(dl); return ok(dl, 201); }
  if (a === 'deals' && c === 'stage') { const dl = state.deals.find((x) => x.id === b); if (!dl) return bad(404, 'not_found');
    if (body.stage === 'won' && dl.service === 'advisory' && dl.engagement?.independence !== 'cleared') return bad(409, 'independence_not_cleared', { message: 'An advisory deal can be won only after its Advisory engagement’s independence review is cleared.' });
    dl.stage = body.stage; if (['won', 'lost'].includes(body.stage)) dl.closed_at = nowIso(); return ok(dl); }
  if (a === 'licences' && c === 'status') { const l = state.licences.find((x) => x.id === b); if (!l) return bad(404, 'not_found'); l.status = { activate: 'active', suspend: 'suspended', reactivate: 'active', cancel: 'cancelled', expire: 'expired' }[body.action]; l.gives_access = l.status === 'active' && l.paid; l.events.push({ kind: body.action, actor: me.name, reason: body.reason, at: nowIso() }); return ok(l); }
  if (a === 'licences' && c === 'access-before-payment') { if (!owner) return NOT_OWNER; const l = state.licences.find((x) => x.id === b); l.access_before_payment = body.allow; return ok(l); }
  if (a === 'licences' && c === 'seats' && !d) return bad(404, 'no_reader_account', { message: 'Demo: there are no real reader accounts.' });
  if (a === 'licences' && c === 'seats') { const l = state.licences.find((x) => x.id === b); const s = l?.seat_holders.find((x) => String(x.id) === d); if (s) { s.released_at = nowIso(); l.seats_used--; } return ok({ released: d }); }
  if (a === 'licences' && !b) return bad(400, 'invalid', { message: 'Demo: creating a licence needs the live server.' });
  if (a === 'invoices' && !b) { const o = state.orgs.find((x) => x.id === body.organisation_id); if (!o) return bad(404, 'not_found'); const i = inv(o, null, body.description, body.amount_usd, 'draft'); return ok(i, 201); }
  if (a === 'invoices') {
    const i = state.invoices.find((x) => x.id === b);
    if (!i) return bad(404, 'not_found');
    if (c === 'issue') { Object.assign(i, { status: 'issued', number: `AIP-${new Date().getFullYear()}-${String(state.invoices.length + 10).padStart(4, '0')}`, issued_on: today(), due_on: body.due_on }); return ok(i); }
    if (c === 'paid') { Object.assign(i, { status: 'paid', paid_on: body.paid_on, paid_amount_usd: body.amount_usd, payment_reference: body.reference ?? null, overdue: false }); return ok(i); }
    if (c === 'void' || c === 'write-off') { Object.assign(i, { status: c === 'void' ? 'void' : 'written_off', closed_reason: body.reason }); return ok(i); }
    if (c === 'refund') { i.refunds.push({ amount_usd: body.amount_usd, reason: body.reason, at: nowIso() }); return ok(i); }
  }
  if (a === 'api-keys' && !b) return bad(400, 'invalid', { message: 'Demo: keys are issued on the live server only.' });
  if (a === 'api-keys' && c === 'revoke') return bad(404, 'not_found');
  if (a === 'revenue' && b === 'snapshot') { state.snapshots.unshift({ id: state.snapshots.length + 1, period: body.period, note: body.note ?? null, taken_by: me.name, taken_at: nowIso() }); return ok({ id: state.snapshots.length, period: body.period }, 201); }
  if (a === 'sweep') return ok({ cancelled: 0, expired: 0, licences: 0 });
  return bad(404, 'not_found');
}
