// Settings → Cost Control Centre → Ask aipolicy (aipolicy 2.0 Phase 5; docs/RESEARCH-ASSISTANT.md §8; COST-CONTROLS.md
// §3). Read-only: the month's Ask ledger (US$3 per paying account, revenue-backed), cost against revenue, usage per
// account under a PSEUDONYM, accounts at their limit, requests by mode and refusals by reason. No question text is ever
// stored, so none can be shown. Finance area (Super, Platform and Finance Administrators). Live data from
// GET /admin/api/cost-control/ask-usage; the demo build shows clearly labelled sample data.
import { useState } from 'preact/hooks';
import { useLoad, PageHeader, Loading, Empty, Pill, api } from '../../ui.jsx';

const usd = (n, d = 2) => (n == null ? '—' : `$${Number(n).toFixed(d)}`);
const REASON = {
  signed_out: 'Signed out', not_entitled: 'No paid subscription', invalid: 'Invalid request', question_too_long: 'Question too long', conversation_too_long: 'Conversation too long',
  instruction_like: 'Instruction aimed at the system', rate_limited_minute: 'Rate limit (minute)', rate_limited_hour: 'Rate limit (hour)', rate_limited_day: 'Rate limit (day)',
  rate_limited_address: 'Rate limit (address)', daily_ceiling: 'Platform daily ceiling', allowance_exhausted: 'Monthly allowance used up', revenue_allocation: 'Revenue-backed allocation used up',
  switched_off: 'Ask switched off', model_price_unconfirmed: 'Model price not confirmed (catalogue)', ai_unavailable: 'AI unavailable', duplicate_request: 'Duplicate request', concurrency: 'Too many at once',
  free_question_used: 'Free question already used (paywall)', free_daily_cap: 'Daily cap on free questions', free_ai_off: 'Free question while AI is off',
};
const CHANNEL = { research: 'Ask aipolicy', hub: 'Hub alias (/v1/intel/ask)' };

function Table({ cols, rows, empty }) {
  if (!rows?.length) return <p class="muted" style="margin:0">{empty}</p>;
  return <div class="table-wrap"><table class="t"><thead><tr>{cols.map((c) => <th scope="col" style={c.num ? 'text-align:right' : ''}>{c.label}</th>)}</tr></thead>
    <tbody>{rows.map((r) => <tr>{cols.map((c) => <td style={c.num ? 'text-align:right' : ''}>{c.render ? c.render(r) : r[c.key] ?? '—'}</td>)}</tr>)}</tbody></table></div>;
}
function Stat({ label, value, note }) {
  return <div class="card" style="padding:14px 16px; display:flex; flex-direction:column; gap:4px"><span class="muted" style="font-size:12.5px">{label}</span><strong style="font-size:20px">{value}</strong>{note && <span class="muted" style="font-size:12px">{note}</span>}</div>;
}

/** One free question per free account (owner, 2 Dec 2026): usage and the daily overall cap. Only a Super Administrator
 *  changes the cap (with a reason; activity log). The estimate shows the cap the budget arithmetic gives today. */
function FreeQuestions({ f, canEdit, onSaved }) {
  const [cap, setCap] = useState(String(f.daily_cap));
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState(null);
  const e = f.estimate || {};
  const save = async (ev) => {
    ev.preventDefault();
    const r = await api('PUT', '/cost-control/ask-usage/free', { dailyCap: Number(cap), reason });
    setMsg(r.ok ? { ok: true, text: `Saved: ${r.data.daily_cap} free questions a day.` } : { ok: false, text: r.data?.error === 'super_admin_only' ? 'Only a Super Administrator can change the cap.' : 'Not saved: give a whole number and a reason.' });
    if (r.ok) { setReason(''); onSaved?.(); }
  };
  return (
    <>
      <h2 class="h2" style="margin:18px 0 8px">Free questions (one per free account)</h2>
      <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:10px">
        <Stat label="Today (UTC)" value={`${f.today} / ${f.daily_cap}`} note={f.today >= f.daily_cap ? 'Cap reached: "Free questions are used up for today"' : 'free questions against the daily cap'} />
        <Stat label="This month" value={f.month.questions} note={`${f.month.answered} answered · cost ${usd(f.month.cost_usd, 4)} (operational ledger, share "manual")`} />
        <Stat label="Accounts that used theirs" value={f.accounts_used_ever} note="all time; no account is shown" />
        <Stat label="Derived cap from the budget" value={e.derived_daily_cap == null ? '—' : e.derived_daily_cap}
          note={e.reserved_usd == null ? `No price for ${e.model} in the catalogue` : `${usd(e.free_budget_usd)} a month ÷ ${e.days} days ÷ ${usd(e.reserved_usd, 4)} reserved per answer (${e.model}${e.price_confirmed ? '' : ', price not confirmed'})`} />
      </div>
      <div class="card" style="margin-top:10px; display:flex; flex-direction:column; gap:10px">
        <p class="muted" style="margin:0">Arithmetic: half of the operational "manual" share ({usd(e.manual_share_usd)} → {usd(e.free_budget_usd)} a month) ÷ {e.days} days ÷ the gateway's reservation for one answer
          (≈{e.input_tokens} input + {e.output_tokens} output tokens × {e.attempts} attempt(s){e.price_per_mtok ? ` at ${usd(e.price_per_mtok.input)} / ${usd(e.price_per_mtok.output)} per million tokens` : ''}). Default {e.default_daily_cap} a day (docs/COST-CONTROLS.md §4a). Paying subscribers are not affected.</p>
        {canEdit ? <form onSubmit={save} style="display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end">
          <label class="field" style="margin:0"><span>Daily cap (free questions a day)</span><input type="number" min="0" max="10000" step="1" value={cap} onInput={(ev) => setCap(ev.currentTarget.value)} /></label>
          <label class="field" style="margin:0; flex:1 1 260px"><span>Reason (activity log)</span><input type="text" minLength={3} maxLength={500} required value={reason} onInput={(ev) => setReason(ev.currentTarget.value)} /></label>
          <button class="btn btn--primary" type="submit">Save the cap</button>
        </form> : <p class="muted" style="margin:0">Only a Super Administrator changes the cap.{f.updated_by ? ` Last set by ${f.updated_by}.` : ''}</p>}
        {msg && <p role="status" style={`margin:0; color:${msg.ok ? 'var(--ok, #2F5D62)' : 'var(--bad, #B23B2E)'}`}>{msg.text}</p>}
      </div>
    </>
  );
}

export default function AskUsage() {
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const { data: d, loading, reload } = useLoad(`/cost-control/ask-usage?period=${period}`);
  if (loading && !d) return <div class="card"><Loading rows={6} /></div>;
  if (!d) return <div class="card"><Empty title="Could not load the Ask aipolicy usage" /></div>;
  const L = d.ledger, C = d.cost_vs_revenue;
  return (
    <>
      <PageHeader title="Ask aipolicy usage" sub="The research assistant chat: paying subscribers (US$3 of AI cost per account a month, funded by collected revenue) and one free question per free account (operational ledger, daily cap). Read-only except the cap." />
      {d.demo && <p class="muted" role="note" style="margin:0 0 12px"><strong>Sample data</strong> (demo build): invented figures, nothing is live.</p>}
      <div class="card" style="display:flex; gap:12px; align-items:center; flex-wrap:wrap">
        <label class="field" style="margin:0"><span>Month (UTC)</span><input type="month" value={period} onInput={(e) => e.currentTarget.value && setPeriod(e.currentTarget.value)} /></label>
        <p class="muted" style="margin:0; flex:1 1 300px">{d.privacy} While AI is off, answers are evidence-only (the published records, no AI cost).</p>
      </div>
      <h2 class="h2" style="margin:18px 0 8px">Ledger</h2>
      <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:10px">
        <Stat label="Paying accounts" value={L.paying_accounts} note={`× ${usd(L.per_user_usd)} = ${usd(L.paying_cap_usd)} cap`} />
        <Stat label="Collected revenue" value={usd(L.revenue_usd)} note={`reserve ${usd(L.reserve_usd)}; revenue-backed ${usd(L.revenue_backed_usd)}`} />
        <Stat label="Allocation (the lower of the two)" value={usd(L.allocation_usd)} note={L.allocation_usd > 0 ? `${L.pct} % used` : 'No allocation: every AI request is refused'} />
        <Stat label="Spent / reserved" value={`${usd(L.spent_usd, 4)} / ${usd(L.reserved_usd, 4)}`} note={`${usd(L.remaining_usd)} left; ${L.in_flight} in flight`} />
      </div>
      <h2 class="h2" style="margin:18px 0 8px">Cost against revenue</h2>
      <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:10px">
        <Stat label="Ask AI cost" value={usd(C.ask_ai_cost_usd, 4)} note={`operational AI (separate ledger): ${usd(d.operational_spent_usd)}`} />
        <Stat label="Contribution after Ask AI cost" value={usd(C.contribution_after_ask_ai_usd)} />
        <Stat label="Cost per paying account" value={C.cost_per_paying_account_usd == null ? '—' : usd(C.cost_per_paying_account_usd, 4)} />
        <Stat label="Unused allowances" value={usd(C.unused_allowances_usd)} note={`${d.users_at_limit} account(s) at their limit`} />
      </div>
      {d.free && <FreeQuestions f={d.free} canEdit={!!d.can_edit_free} onSaved={reload} />}
      <h2 class="h2" style="margin:18px 0 8px">Usage per account (pseudonymous)</h2>
      <div class="card">
        <Table empty="No Ask aipolicy use this month." rows={d.users} cols={[
          { label: 'Reader', key: 'reader' }, { label: 'AI answers', key: 'ai_answers', num: true }, { label: 'Evidence-only answers', key: 'evidence_answers', num: true },
          { label: 'Refusals', key: 'refusals', num: true }, { label: 'Spent', num: true, render: (r) => usd(r.spent_usd, 4) }, { label: 'Reserved', num: true, render: (r) => usd(r.reserved_usd, 4) },
          { label: 'Left', num: true, render: (r) => usd(r.remaining_usd) }, { label: 'Limit', render: (r) => (r.at_limit ? <Pill tone="bad">reached</Pill> : '—') }]} />
      </div>
      <h2 class="h2" style="margin:18px 0 8px">Requests and refusals</h2>
      <div class="card" style="display:flex; flex-direction:column; gap:12px">
        <p style="margin:0">{d.requests.ai} AI answers · {d.requests.evidence_only} evidence-only answers this month.</p>
        <Table empty="No refusals this month." rows={d.refusals} cols={[{ label: 'Reason', render: (r) => REASON[r.reason] ?? r.reason }, { label: 'Where', render: (r) => CHANNEL[r.channel] ?? r.channel }, { label: 'Count', key: 'n', num: true }]} />
      </div>
    </>
  );
}
