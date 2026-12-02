// Settings → Cost Control Centre → Ask aipolicy (aipolicy 2.0 Phase 5; docs/RESEARCH-ASSISTANT.md §8; COST-CONTROLS.md
// §3). Read-only: the month's Ask ledger (US$3 per paying account, revenue-backed), cost against revenue, usage per
// account under a PSEUDONYM, accounts at their limit, requests by mode and refusals by reason. No question text is ever
// stored, so none can be shown. Finance area (Super, Platform and Finance Administrators). Live data from
// GET /admin/api/cost-control/ask-usage; the demo build shows clearly labelled sample data.
import { useState } from 'preact/hooks';
import { useLoad, PageHeader, Loading, Empty, Pill, Confirm, toast, api } from '../../ui.jsx';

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
  if (!rows?.length) return <p class="muted" style="margin:0; padding:14px 16px">{empty}</p>;
  return <div class="table-wrap"><table class="t"><thead><tr>{cols.map((c) => <th scope="col" style={c.num ? 'text-align:right' : ''}>{c.label}</th>)}</tr></thead>
    <tbody>{rows.map((r) => <tr>{cols.map((c) => <td style={c.num ? 'text-align:right' : ''}>{c.render ? c.render(r) : r[c.key] ?? '—'}</td>)}</tr>)}</tbody></table></div>;
}
function Stat({ label, value, note, tone }) {
  return <div class="card ask-stat" data-tone={tone}><span class="ask-stat__k">{label}</span><strong>{value}</strong>{note && <span class="muted" style="font-size:12.5px; line-height:1.45">{note}</span>}</div>;
}
const Grid = ({ children }) => <div class="ask-grid">{children}</div>;

/** One free question per free account (owner, 2 Dec 2026): usage and the daily overall cap. Only a Super Administrator
 *  changes the cap (with a reason; activity log). The estimate shows the cap the budget arithmetic gives today. */
function FreeQuestions({ f, canEdit, onSaved }) {
  const [cap, setCap] = useState(String(f.daily_cap));
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState(null);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const e = f.estimate || {};
  const valid = /^\d+$/.test(String(cap).trim()) && Number(cap) <= 10000 && reason.trim().length >= 3;
  const review = (ev) => { ev.preventDefault(); if (!valid) { setMsg({ ok: false, text: 'Give a whole number (0 to 10,000) and a short reason.' }); return; } setMsg(null); setAsk(true); };
  const save = async () => {
    setBusy(true);
    const r = await api('PUT', '/cost-control/ask-usage/free', { dailyCap: Number(cap), reason });
    setBusy(false); setAsk(false);
    if (!r.ok) { setMsg({ ok: false, text: r.data?.error === 'super_admin_only' ? 'Only a Super Administrator can change the cap.' : 'Not saved: give a whole number and a reason.' }); return; }
    toast(`Saved: ${r.data.daily_cap} free questions a day, from now on.`);
    setReason(''); onSaved?.();
  };
  return (
    <>
      <h2 class="h2" style="margin:22px 0 4px">Free questions</h2>
      <p class="muted" style="margin:0 0 10px">Every free account may ask one question. To keep costs safe there is also a limit on how many free questions all accounts together may ask per day (the daily cap).</p>
      <Grid>
        <Stat label="Asked today" value={`${f.today} / ${f.daily_cap}`} tone={f.today >= f.daily_cap ? 'warn' : undefined} note={f.today >= f.daily_cap ? 'The cap is reached: new free questions are told "used up for today".' : 'free questions so far today, against the daily cap (UTC day)'} />
        <Stat label="This month" value={f.month.questions} note={`${f.month.answered} answered · AI cost ${usd(f.month.cost_usd, 4)}`} />
        <Stat label="Accounts that used theirs" value={f.accounts_used_ever} note="since the start; no account is named" />
        <Stat label="Suggested daily cap" value={e.derived_daily_cap == null ? '—' : e.derived_daily_cap}
          note={e.reserved_usd == null ? `Cannot be worked out: no price for ${e.model} in the model list` : `what the budget allows${e.price_confirmed ? '' : ' (the model price is not confirmed yet)'}`} />
      </Grid>
      <div class="card card__pad" style="margin-top:10px; display:flex; flex-direction:column; gap:12px">
        <details><summary style="font-size:13.5px">How the suggested cap is worked out</summary><p class="muted" style="margin:8px 0 0; font-size:13px">Half of the operational "manual" share ({usd(e.manual_share_usd)} → {usd(e.free_budget_usd)} a month) ÷ {e.days} days ÷ the gateway's reservation for one answer
          (≈{e.input_tokens} input + {e.output_tokens} output tokens × {e.attempts} attempt(s){e.price_per_mtok ? ` at ${usd(e.price_per_mtok.input)} / ${usd(e.price_per_mtok.output)} per million tokens` : ''}). Default {e.default_daily_cap} a day (docs/COST-CONTROLS.md §4a). Paying subscribers are not affected.</p></details>
        {canEdit ? <form onSubmit={review} style="display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end">
          <label class="field" style="margin:0; flex:0 1 200px"><span>Daily cap (free questions a day)</span><input type="number" inputMode="numeric" min="0" max="10000" step="1" value={cap} onInput={(ev) => setCap(ev.currentTarget.value)} /></label>
          <label class="field" style="margin:0; flex:1 1 260px"><span>Why (kept in the activity log)</span><input type="text" minLength={3} maxLength={500} required value={reason} placeholder="For example: launch week, more interest expected" onInput={(ev) => setReason(ev.currentTarget.value)} /></label>
          <button class="btn btn--primary" type="submit" disabled={String(cap) === String(f.daily_cap)} title={String(cap) === String(f.daily_cap) ? 'Change the number first' : ''}>Change the cap…</button>
        </form> : <p class="muted" style="margin:0">Only a Super Administrator changes the cap.{f.updated_by ? ` Last set by ${f.updated_by}.` : ''}</p>}
        {msg && <p role="alert" class="err" style="margin:0">{msg.text}</p>}
      </div>
      <Confirm open={ask} title={`Change the daily cap from ${f.daily_cap} to ${cap}?`} confirmLabel="Change the cap" busy={busy} onClose={() => setAsk(false)} onConfirm={save}>
        <p>{Number(cap) === 0 ? 'No free question will be answered from now on, until you raise the cap again.' : `From now on, at most ${cap} free questions are answered per day across all free accounts.`} Paying subscribers are not affected. You can change it back at any time.</p>
        {e.derived_daily_cap != null && Number(cap) > e.derived_daily_cap && <p class="notice notice--warn" style="margin:0">This is above what the budget suggests ({e.derived_daily_cap}). AI stops by itself when the monthly limit is reached.</p>}
      </Confirm>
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
      <PageHeader title="Ask aipolicy usage" sub="How much the research assistant chat is used and what it costs this month. Paying subscribers have up to US$3 of AI per account a month, paid from what they paid; every free account may ask one question, within a daily cap. This page only reads, except the daily cap." />
      {d.demo && <p class="notice notice--warn" role="note" style="margin:0 0 12px"><strong>Sample data</strong>&nbsp;(demo build): invented figures, nothing is live.</p>}
      <div class="card card__pad" style="display:flex; gap:16px; align-items:flex-end; flex-wrap:wrap">
        <label class="field" style="margin:0; flex:0 0 auto"><span>Month</span><input type="month" value={period} onInput={(e) => e.currentTarget.value && setPeriod(e.currentTarget.value)} /></label>
        <p class="muted" style="margin:0; flex:1 1 300px; font-size:13.5px"><strong style="color:var(--ink)">Privacy:</strong> {d.privacy} While AI is off, answers quote the published records only and cost nothing.</p>
      </div>
      <h2 class="h2" style="margin:22px 0 4px">Money for AI answers (paying subscribers)</h2>
      <p class="muted" style="margin:0 0 10px">AI answers are paid from subscription revenue actually collected, never more than US$3 per paying account. With no paying account, no AI answer can be given.</p>
      <Grid>
        <Stat label="Paying accounts" value={L.paying_accounts} note={`× ${usd(L.per_user_usd)} = at most ${usd(L.paying_cap_usd)} for AI`} />
        <Stat label="Revenue collected" value={usd(L.revenue_usd)} note={`kept in reserve ${usd(L.reserve_usd)}; usable for AI ${usd(L.revenue_backed_usd)}`} />
        <Stat label="Available for AI this month" value={usd(L.allocation_usd)} tone={L.allocation_usd > 0 ? undefined : 'off'} note={L.allocation_usd > 0 ? `the lower of the two above · ${L.pct} % used` : 'Nothing available, so every AI request is refused.'} />
        <Stat label="Spent so far" value={usd(L.spent_usd, 4)} note={`${usd(L.reserved_usd, 4)} held for answers being written (${L.in_flight}) · ${usd(L.remaining_usd)} left`} />
      </Grid>
      <h2 class="h2" style="margin:22px 0 8px">Cost against revenue</h2>
      <Grid>
        <Stat label="AI cost of Ask aipolicy" value={usd(C.ask_ai_cost_usd, 4)} note={`the platform's other AI work is counted apart: ${usd(d.operational_spent_usd)}`} />
        <Stat label="Revenue left after that cost" value={usd(C.contribution_after_ask_ai_usd)} />
        <Stat label="AI cost per paying account" value={C.cost_per_paying_account_usd == null ? '—' : usd(C.cost_per_paying_account_usd, 4)} note={C.cost_per_paying_account_usd == null ? 'no paying account yet' : undefined} />
        <Stat label="Allowances not used" value={usd(C.unused_allowances_usd)} note={`${d.users_at_limit} account${d.users_at_limit === 1 ? '' : 's'} at their US$3 limit`} />
      </Grid>
      {d.free && <FreeQuestions f={d.free} canEdit={!!d.can_edit_free} onSaved={reload} />}
      <h2 class="h2" style="margin:22px 0 4px">Use per account</h2>
      <p class="muted" style="margin:0 0 10px">Accounts appear under a made-up name, never their e-mail. "Answers from records" are answers that quote the published records without AI.</p>
      <div class="card">
        <Table empty="No Ask aipolicy use this month." rows={d.users} cols={[
          { label: 'Account', key: 'reader' }, { label: 'AI answers', key: 'ai_answers', num: true }, { label: 'Answers from records', key: 'evidence_answers', num: true },
          { label: 'Refused', key: 'refusals', num: true }, { label: 'Spent', num: true, render: (r) => usd(r.spent_usd, 4) }, { label: 'Held', num: true, render: (r) => usd(r.reserved_usd, 4) },
          { label: 'Left', num: true, render: (r) => usd(r.remaining_usd) }, { label: 'US$3 limit', render: (r) => (r.at_limit ? <Pill tone="bad">reached</Pill> : <span class="muted">not reached</span>) }]} />
      </div>
      <h2 class="h2" style="margin:22px 0 4px">Questions not answered, and why</h2>
      <p class="muted" style="margin:0 0 10px">A refusal is normal: it is how the limits protect the budget. A sudden rise in one reason is worth a look.</p>
      <div class="card" style="display:flex; flex-direction:column; gap:12px">
        <p style="margin:0; padding:14px 16px 0">This month: {d.requests.ai} AI answers · {d.requests.evidence_only} answers from records.</p>
        <Table empty="No question was refused this month." rows={[...(d.refusals ?? [])].sort((a, b) => b.n - a.n)} cols={[{ label: 'Reason', render: (r) => REASON[r.reason] ?? r.reason }, { label: 'Where', render: (r) => CHANNEL[r.channel] ?? r.channel }, { label: 'Times', key: 'n', num: true }]} />
      </div>
    </>
  );
}
