// Review: every item waiting for a person, from every existing review queue, in one list (M1.12, read view). Grouped
// and filtered by dataset, priority, risk, automation class, age, reviewer, source authority and verification (brief
// §14.5). Each task opens the existing review screen, where the decision is taken as before; nothing is approved or
// rejected here. Each person sees only the tasks of their own areas. The Bias Registry appears as a count with a link:
// no report content is copied into this list.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pager, Search, useDebounced, toast, errText, ago } from '../../ui.jsx';
import { Select, num } from '../intel/common.jsx';

const GROUP_LABEL = { dataset: 'Dataset', queue: 'Queue', priority: 'Priority', risk: 'Risk', class: 'Automation class', age: 'Age', reviewer: 'Reviewer', authority: 'Source authority', verification: 'Claim support' };
const RISK = { high: 'High', normal: 'Normal', low: 'Low' };
const AGE = { today: 'Today', 'this week': 'This week', 'this month': 'This month', older: 'Older', unknown: 'Unknown' };
const STATE = { open: 'Open', assigned: 'Assigned', deferred: 'Deferred', needs_evidence: 'Needs evidence', resolved: 'Resolved' };
const VALUE = { tier1_official_primary: 'Tier 1 · official primary', tier2_igo: 'Tier 2 · intergovernmental', tier3_reputable_secondary: 'Tier 3 · reputable secondary', tier4_other: 'Tier 4 · other',
  supported: 'Supported', partly_supported: 'Partly supported', not_stated: 'Not stated', contradicted: 'Contradicted', not_assessed: 'Not assessed', 'not derived': 'Not derived (not a published record)', not_recorded: 'Not recorded' };

export default function Review() {
  const [f, setF] = useState({ q: '', group: 'dataset', dataset: '', queue: '', class: '', risk: '', age: '', reviewer: '', state: '', page: 1 });
  const q = useDebounced(f.q);
  const qs = new URLSearchParams(Object.entries({ ...f, q }).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data: d, loading, reload } = useLoad(`/review${qs ? `?${qs}` : ''}`);
  const [busy, setBusy] = useState(false);
  const set = (p) => setF({ ...f, page: 1, ...p });
  const sync = async () => { setBusy(true); const r = await api('POST', '/review/sync'); setBusy(false); if (!r.ok) return toast(errText(r), 'bad'); toast(`Review list in step: ${num(r.data.open)} open task(s) for you`); reload(); };
  const label = (g, k) => (g === 'dataset' ? d?.options.datasetLabels[k] ?? k : g === 'queue' ? d?.options.queues.find((x) => x.id === k)?.label ?? k : g === 'class' ? d?.options.classes[k] ?? k
    : g === 'risk' ? RISK[k] ?? k : g === 'age' ? AGE[k] ?? k : g === 'priority' ? `Priority ${k}` : VALUE[k] ?? k);
  const groupFilter = { dataset: 'dataset', queue: 'queue', class: 'class', risk: 'risk', age: 'age', reviewer: 'reviewer' }[f.group];
  return (
    <div class="stack">
      <PageHeader title="Review" sub="Everything waiting for a person, from every review queue you have access to. Open a task to decide it in its own screen; the rules of each dataset apply there as before."
        actions={<Button loading={busy} onClick={sync}><Icon name="refresh" size={15} />Refresh the list</Button>} />
      <div class="toolbar" style="margin:0; flex-wrap:wrap">
        <Search value={f.q} onInput={(x) => set({ q: x })} placeholder="Search a task" />
        <Select label="Group by" value={f.group} onChange={(x) => set({ group: x || 'dataset' })} options={GROUP_LABEL} all="Dataset" />
        <Select label="Dataset" value={f.dataset} onChange={(x) => set({ dataset: x })} options={Object.fromEntries((d?.options.datasets ?? []).map((x) => [x.id, x.label]))} />
        <Select label="Class" value={f.class} onChange={(x) => set({ class: x })} options={d?.options.classes ?? {}} />
        <Select label="Risk" value={f.risk} onChange={(x) => set({ risk: x })} options={RISK} />
        <Select label="State" value={f.state} onChange={(x) => set({ state: x })} options={{ all: 'All, including resolved', ...STATE }} all="Open (not resolved)" />
      </div>
      {loading && !d ? <div class="card"><Loading /></div> : d && <>
        <section class="card card__pad"><h2 class="nr-h">By {GROUP_LABEL[d.group].toLowerCase()}</h2>
          {!d.groups.length ? <p class="muted" style="margin:0">Nothing is waiting.</p> :
            <div class="row" style="flex-wrap:wrap; gap:8px">{d.groups.map((g) => <button type="button" class="tag" style="cursor:pointer" disabled={!groupFilter}
              onClick={() => groupFilter && set({ [groupFilter]: f[groupFilter] === g.key ? '' : g.key })} aria-pressed={groupFilter ? f[groupFilter] === g.key : undefined}>
              <strong>{label(d.group, g.key)}</strong> · {num(g.tasks)} task{g.tasks === 1 ? '' : 's'}{g.items !== g.tasks ? ` (${num(g.items)} items)` : ''}</button>)}</div>}
          <p class="muted" style="margin:10px 0 0; font-size:12.5px">Mirrored from the queues every 10 minutes{d.last_sync ? `; last ${ago(d.last_sync)}` : ''}. Class A: fully automatable · B: AI-assisted, a person approves · C: a person decides.</p>
        </section>
        <div class="card">
          {!d.items.length ? <Empty icon="check" title="No task matches" text="Change the filters, or refresh the list." /> : <>
            <div class="table-wrap" tabIndex={0} role="region" aria-label="Review tasks"><table class="t"><thead><tr><th>Task</th><th>Dataset</th><th>Class</th><th>Priority · risk</th><th>Age</th><th>Reviewer</th><th>Checks</th></tr></thead>
              <tbody>{d.items.map((t) => <tr>
                <td style="max-width:420px"><a href={t.link}><strong>{t.title}</strong></a>{t.item_count > 1 && <span class="tag" style="margin-left:6px">{num(t.item_count)} items</span>}
                  <div class="muted" style="font-size:12.5px">{d.options.kinds[t.kind] ?? t.kind} · {STATE[t.state] ?? t.state} ({t.native_state}){t.reasons?.length ? ` · ${t.reasons.slice(0, 2).join(' · ')}` : ''}</div></td>
                <td style="font-size:13px">{d.options.datasetLabels[t.dataset] ?? t.dataset}</td>
                <td><span class="pill pill--off" title={d.options.classes[t.automation_class]}>{t.automation_class}</span></td>
                <td style="font-size:13px">{t.priority} · {RISK[t.risk]}</td>
                <td style="font-size:13px">{t.opened_at ? ago(t.opened_at) : '—'}</td>
                <td style="font-size:13px">{t.assignee ?? 'unassigned'}</td>
                <td style="font-size:12.5px">{t.authority || t.verification ? <>{VALUE[t.authority] ?? t.authority ?? '—'}<br />{VALUE[t.verification] ?? t.verification ?? '—'}</> : '—'}</td>
              </tr>)}</tbody></table></div>
            <Pager page={d.page} total={d.total} pageSize={d.pageSize} onPage={(page) => setF({ ...f, page })} />
          </>}
        </div>
      </>}
    </div>
  );
}
