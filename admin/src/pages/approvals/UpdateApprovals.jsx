// Update approvals: the Update Approval Centre (aipolicy 2.0 Phase 4, WP4.4; brief Part VII 7.7;
// docs/AGENTS-AND-APPROVALS.md). Everything awaiting a person's decision from the monthly cycle and the other pipelines,
// in one place (GET /admin/api/update-approvals): every database's Approvals list, the observatories (each pointing to
// its own database), the owner's per-database decision of finished monthly update runs, news articles, aipolicy Monthly
// drafts, Knowledge Engine cross-database duplicates and AI outputs — grouped by cycle or by database, with counts and
// ages. A batch decision needs a reason and is the SAME per-item decision repeated, through each queue's own route and
// checks (POST /update-approvals/batch); refused items are listed with the reason. Owner decision 17 (8 Dec 2026): research
// records not yet decided go to the independent judges, so this list is information, not a queue waiting for the owner.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pill, Chips, Confirm, HowTo, toast, errText, fmtDateTime } from '../../ui.jsx';
// The items' states in plain words (admin UX review, 2 Dec 2026); an unknown state is shown as it comes.
const STATE_WORDS = { candidate: 'new, not yet public', pending: 'waiting to be checked', in_review: 'being reviewed', awaiting_approval: 'ready to be decided', 'awaiting approval': 'ready to be decided',
  'waiting for the owner': 'not yet decided (the independent judges decide)', 'awaiting verification': 'facts being checked', held: 'held by a check (the independent judges decide)' };

const SRC_TONE = { database: 'info', held: 'bad', cycle: 'work', news: 'new', newsletter: 'info', knowledge: 'off', ai_output: 'work' };
const SRC_SHORT = { database: 'Database', held: 'Held', cycle: 'Monthly update', news: 'News', newsletter: 'Newsletter', knowledge: 'Duplicates', ai_output: 'AI output' };
const ageText = (d) => (d == null ? '—' : d === 0 ? 'today' : d === 1 ? '1 day' : `${d} days`);
const OUTCOME = { done: ['ok', 'Done'], refused: ['bad', 'Refused'], failed: ['bad', 'Failed'], not_batchable: ['off', 'Own screen'] };

export default function UpdateApprovals() {
  const { data, loading, reload } = useLoad('/update-approvals');
  const { data: batches, reload: reloadBatches } = useLoad('/update-approvals/batches');
  const [view, setView] = useState('cycle');
  const [sel, setSel] = useState({});
  const [dialog, setDialog] = useState(null);   // 'approve' | 'reject'
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <div class="card"><Empty icon="alert" title="Could not load the approvals" text="Try again in a moment." /></div>;

  const items = data.items;
  const groups = view === 'cycle' ? data.groups.byCycle : data.groups.byDatabase;
  const keyOf = (i) => (view === 'cycle' ? (i.run_id ? `run:${i.run_id}` : { news: 'daily-news', knowledge: 'knowledge-sync', ai_output: 'ai-outputs', newsletter: 'newsletter' }[i.source] ?? 'no-run') : i.database ?? `source:${i.source}`);
  const chosen = items.filter((i) => sel[i.uid]);
  const canApprove = chosen.length > 0 && chosen.some((i) => i.batch.approve);
  const canReject = chosen.length > 0 && chosen.some((i) => i.batch.reject);
  const toggle = (i) => setSel((s) => ({ ...s, [i.uid]: !s[i.uid] }));
  const toggleGroup = (g) => {
    const xs = items.filter((i) => keyOf(i) === g.key && (i.batch.approve || i.batch.reject));
    const all = xs.every((i) => sel[i.uid]);
    setSel((s) => ({ ...s, ...Object.fromEntries(xs.map((i) => [i.uid, !all])) }));
  };
  const run = async (decision, reason) => {
    const list = chosen.filter((i) => (decision === 'approve' ? i.batch.approve : i.batch.reject)).slice(0, data.batch_max);
    setBusy(true);
    const r = await api('POST', '/update-approvals/batch', { decision, reason, items: list.map((i) => ({ source: i.source, database: i.database, id: i.id, kind: i.kind, run_id: i.run_id })) });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    setDialog(null); setSel({}); setResult({ ...r.data, decision });
    toast(`${r.data.done} decided, ${r.data.refused} refused or left for their own screen`, r.data.refused ? 'bad' : 'ok');
    reload(); reloadBatches();
  };

  return (
    <div class="stack">
      <PageHeader title="Update approvals" sub="Everything not yet decided, from the monthly cycle and every other pipeline, in one place. Research records go to the independent judges, who publish or reject each one with a reason (your decision 17 of 8 Dec 2026), so nothing here waits for you. If you decide an item yourself, it goes through its database's own checks." />
      <HowTo id="update-approvals">
        <ul>
          <li>Each row is something new or changed that is not yet decided. <b>Open</b> shows it in full, where you can approve or reject it on its own if you want to.</li>
          <li>To decide many at once, tick them (or "Select the … decidable"), then <b>Approve selected</b> or <b>Reject selected</b>. You give one reason; each item still goes through its own checks.</li>
          <li>Some items (newsletter editions, law proposals, held records) can only be decided on their own screen: their row says so.</li>
        </ul>
      </HowTo>
      {data.demo && <div class="notice notice--warn" role="note"><Icon name="alert" size={18} />Sample data (demo build): invented items. Nothing is live, published or saved.</div>}
      <section class="card card__pad">
        <div class="grid grid--4" style="gap:12px">
          <div class="stat"><strong>{data.totals.waiting}</strong><span>waiting for a decision</span></div>
          <div class="stat"><strong>{data.totals.batchable}</strong><span>can be decided here in a batch</span></div>
          <div class="stat"><strong class={data.totals.older_than_14_days ? 'is-red' : ''}>{data.totals.older_than_14_days}</strong><span>waiting more than 14 days</span></div>
          <div class="stat"><strong>{ageText(data.totals.oldest_days)}</strong><span>oldest item</span></div>
        </div>
        <ul style="margin:12px 0 0; padding-left:18px">{data.sources.map((s) => <li><strong>{s.label}</strong>: {s.status === 'ok' ? `${s.count} waiting` : s.status === 'not_in_your_role' ? <span class="muted">not part of your role</span> : <span style="color:var(--red)">could not be read</span>}{s.note ? <span class="muted"> — {s.note}</span> : null}</li>)}</ul>
      </section>
      {data.observatories?.length > 0 && <section class="card card__pad"><h2 class="nr-h">Observatories</h2>
        <p class="muted" style="margin:0 0 8px">An observatory publishes nothing itself: its new records are decided in the database it points to.</p>
        <ul style="margin:0; padding-left:18px">{data.observatories.map((o) => <li><a href={o.link}>{o.label}</a>: {o.waiting} waiting, decided in {o.points_to.join(' and ')}</li>)}</ul></section>}

      <div class="toolbar ua-bar" style="margin:0; flex-wrap:wrap; gap:10px">
        <Chips label="Group by" value={view} onChange={setView} items={[{ id: 'cycle', label: 'By cycle' }, { id: 'database', label: 'By database' }]} />
        <span class="muted">{chosen.length} selected</span>
        <Button variant="primary" disabled={!data.can.decide || !canApprove} onClick={() => setDialog('approve')}>Approve selected…</Button>
        <Button variant="danger" disabled={!data.can.decide || !canReject} onClick={() => setDialog('reject')}>Reject selected…</Button>
        {chosen.length > 0 && <Button variant="ghost" onClick={() => setSel({})}>Clear</Button>}
      </div>
      {!data.can.decide && <p class="muted" style="margin:0">Your role can read this list but not decide.</p>}

      {result && <section class="card card__pad"><h2 class="nr-h">Last batch: {result.done} done, {result.refused} not done</h2>
        <ul style="margin:0; padding-left:18px">{result.results.filter((x) => x.outcome !== 'done').map((x) => <li><Pill tone={OUTCOME[x.outcome][0]}>{OUTCOME[x.outcome][1]}</Pill> {SRC_SHORT[x.source]} {x.database ?? ''} {x.id}: {x.message}</li>)}</ul>
        {result.refused === 0 && <p class="muted" style="margin:0">Every item was decided through its own route.</p>}</section>}

      {!items.length ? <div class="card"><Empty icon="check" title="Nothing is waiting" text="No item of your areas waits for a decision." /></div>
        : groups.map((g) => {
          const xs = items.filter((i) => keyOf(i) === g.key).sort((a, b) => (b.age_days ?? -1) - (a.age_days ?? -1));
          return <section class="card card__pad">
            <div class="ph" style="margin:0 0 8px"><div><h2 class="nr-h" style="margin:0">{g.label}{g.link && <> · <a href={g.link} style="font-weight:400">open the run</a></>}</h2>
              <p class="muted" style="margin:2px 0 0">{g.count} waiting · oldest {ageText(g.oldest_days)} · {g.by_kind.map((k) => `${k.n} ${SRC_SHORT[k.source] ?? k.source}`).join(', ')}</p></div>
              {g.batchable > 0 && data.can.decide && <Button size="sm" variant="ghost" onClick={() => toggleGroup(g)}>Select the {g.batchable} decidable</Button>}</div>
            <div class="table-wrap"><table class="t"><thead><tr><th scope="col"><span class="sr">Select</span></th><th scope="col">Item</th><th scope="col">From</th><th scope="col">Where it stands</th><th scope="col" style="text-align:right">Waiting</th><th scope="col">Decide</th></tr></thead>
              <tbody>{xs.map((i) => <tr>
                <td>{(i.batch.approve || i.batch.reject) && data.can.decide ? <input type="checkbox" aria-label={`Select ${i.title}`} checked={!!sel[i.uid]} onChange={() => toggle(i)} /> : null}</td>
                <td><strong>{i.title}</strong>{i.detail && <div class="muted" style="font-size:12px">{i.detail}</div>}</td>
                <td><Pill tone={SRC_TONE[i.source]}>{SRC_SHORT[i.source]}</Pill>{i.database_label && <div class="muted" style="font-size:12px">{i.database_label}</div>}</td>
                <td>{i.state ? (STATE_WORDS[i.state] ?? i.state) : '—'}</td>
                <td style="text-align:right">{ageText(i.age_days)}</td>
                <td>{i.link && <a class="btn btn--secondary btn--sm" href={i.link}>Open</a>}{!(i.batch.approve && i.batch.reject) && i.why_not_batch && <div class="muted" style="font-size:12px">{i.why_not_batch}</div>}</td>
              </tr>)}</tbody></table></div>
          </section>;
        })}

      <section class="card card__pad"><h2 class="nr-h">Recent batch decisions</h2>
        {!batches?.items?.length ? <p class="muted" style="margin:0">No batch decision yet.</p>
          : <div class="table-wrap"><table class="t"><thead><tr><th scope="col">When</th><th scope="col">By</th><th scope="col">Decision</th><th scope="col">Reason</th><th scope="col" style="text-align:right">Done / items</th></tr></thead>
            <tbody>{batches.items.map((b) => <tr><td>{fmtDateTime(b.created_at)}</td><td>{b.decided_by}</td><td>{b.decision}</td><td>{b.reason}</td><td style="text-align:right">{b.done} / {b.items}</td></tr>)}</tbody></table></div>}
      </section>
      <section class="card card__pad"><h2 class="nr-h">Rules</h2><ul style="margin:0">{data.rules.map((r) => <li>{r}</li>)}</ul></section>

      <Confirm open={!!dialog} title={dialog === 'approve' ? 'Approve the selected items?' : 'Reject the selected items?'} confirmLabel={dialog === 'approve' ? 'Approve' : 'Reject'} danger={dialog === 'reject'} busy={busy}
        reason reasonMin={3} reasonLabel="Reason (kept with every item and in the activity log)" onClose={() => setDialog(null)} onConfirm={(reason) => run(dialog, reason)}>
        <p style="margin:0">{chosen.filter((i) => (dialog === 'approve' ? i.batch.approve : i.batch.reject)).length} item(s) will be decided one by one, each through its own database's route and checks, as your decision. Items that must be decided on their own screen are skipped.{dialog === 'approve' ? ' Approving publishes an item only if it passes its database\'s checks.' : ''}</p>
      </Confirm>
    </div>
  );
}
