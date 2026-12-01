// Settings → Sources & data quality → Analysis engine (aipolicy 2.0 Phase 3, WP3.3; docs/ANALYSIS-METHODOLOGY.md). The public
// features of Research & Analysis, each switched on or off by the owner (owner decisions of 1 Dec 2026). Every
// output of the engine (signals, early-warning indicators, benchmark dimension values, effectiveness tables, the
// policy–technology gap, comparison data, timelines, trends) with its last computation, the content hash of its inputs,
// its query version and coverage; the switches (benchmark ranking OFF); the methodology parts awaiting the owner's
// approval; the settings; the runs; the one AI task (registered switched off). Read from /admin/api/analysis. No AI.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pill, Dialog, Confirm, toast, errText, fmtDateTime } from '../../ui.jsx';
import { num } from '../intel/common.jsx';

const PART = { signals: 'Signals', early_warning: 'Early warning', benchmark: 'Global AI Governance Benchmark', effectiveness: 'Governance effectiveness', policy_tech_gap: 'Policy–technology gap', outputs: 'Tables, timelines, trends; reproducibility' };
const SETTING = {
  signal_recent_months: 'Signals: "recent" = last N complete months', ew_window_months: 'Early warning: window (months)', ew_min_count: 'Early warning: minimum records to assess',
  ew_change_threshold: 'Early warning: threshold (share of change, 0.5 = +50 %)', benchmark_min_coverage: 'Benchmark: minimum coverage for a dimension value (0–1)',
  benchmark_min_dimensions: 'Benchmark ranking (unpublished): minimum dimensions', gap_min_technology_records: 'Gap: minimum technology records per pair',
};
const short = (h) => (h ? h.replace(/^sha256:/, '').slice(0, 12) + '…' : '—');
const flat = (o, pre = '') => Object.entries(o ?? {}).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? flat(v, `${pre}${k}.`) : [[`${pre}${k}`, v]]));

function OutputDetail({ id }) {
  const { data, loading } = useLoad(`/analysis/outputs/${id}`);
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data?.output) return <div class="card"><Empty icon="search" title="Not computed yet" text='Use "Recompute" on the Analysis engine page.' /></div>;
  const text = JSON.stringify(data.result, null, 1);
  return (
    <div class="stack">
      <PageHeader title={`Analysis output: ${id.replace(/_/g, ' ')}`} back={{ href: '#/analysis-engine', label: 'Analysis engine' }}
        sub={`${data.query_version} · reference month ${data.reference_month} · computed ${fmtDateTime(data.computed_at)} by ${data.computed_by} · input hash ${data.input_hash}`} />
      <div class="grid grid--2">
        <section class="card card__pad"><h2 class="nr-h">Coverage</h2><dl class="kv">{flat(data.coverage).map(([k, v]) => <div><dt>{k.replace(/_/g, ' ')}</dt><dd>{typeof v === 'number' ? num(v) : String(v)}</dd></div>)}</dl></section>
        <section class="card card__pad"><h2 class="nr-h">Inputs read (published records)</h2><dl class="kv">{Object.entries(data.input_counts ?? {}).map(([k, v]) => <div><dt>{k.replace(/_/g, ' ')}</dt><dd>{num(v)}</dd></div>)}</dl>
          <p class="muted" style="font-size:12px">Configuration used: <code>{JSON.stringify(data.config)}</code></p></section>
      </div>
      <section class="card card__pad"><h2 class="nr-h">Result (as stored; the public API serves it under /v1/analysis)</h2>
        <pre style="max-height:520px; overflow:auto; font-size:12px; white-space:pre-wrap">{text.length > 200000 ? text.slice(0, 200000) + '\n… (shortened here; the full result is in the API)' : text}</pre></section>
    </div>
  );
}

export default function AnalysisEngine({ id }) {
  return id ? <OutputDetail id={id} /> : <Overview />;
}

function Overview() {
  const { data: s, loading, reload } = useLoad('/analysis/summary');
  const [busy, setBusy] = useState('');
  const [read, setRead] = useState(null);
  const [approve, setApprove] = useState(null);
  const [toggle, setToggle] = useState(false);
  const [feature, setFeature] = useState(null);
  const [cfg, setCfg] = useState(null);
  const [preview, setPreview] = useState(null);
  const recompute = async (force) => {
    setBusy(force ? 'force' : 'run');
    const r = await api('POST', '/analysis/recompute', { force });
    setBusy('');
    if (!r.ok) return toast(errText(r), 'bad');
    const re = Object.entries(r.data.outputs).filter(([, v]) => v.recomputed).map(([k]) => k);
    toast(re.length ? `Recomputed: ${re.join(', ')}` : 'Nothing changed: every output reused (same input hash)');
    reload();
  };
  const openPart = async (m) => { const r = await api('GET', `/analysis/methodology/${m.part}/${m.version}`); if (!r.ok) return toast(errText(r), 'bad'); setRead({ ...m, body: r.data.body }); };
  const doApprove = async (note) => {
    const r = await api('POST', `/analysis/methodology/${approve.part}/${approve.version}/approve`, { note });
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast('Methodology approved'); setApprove(null); reload();
  };
  const doToggle = async () => {
    const r = await api('PUT', '/analysis/switches/benchmark_ranking', { on: !s.switches.benchmark_ranking });
    setToggle(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(r.data.switches.benchmark_ranking ? 'Benchmark ranking switched on' : 'Benchmark ranking switched off'); reload();
  };
  const doFeature = async () => {
    const r = await api('PUT', `/analysis/features/${feature.id}`, { on: !feature.on });
    setFeature(null);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(`${feature.label}: ${feature.on ? 'withdrawn from the website' : 'published on the website'}`); reload();
  };
  const saveCfg = async () => {
    const r = await api('PUT', '/analysis/config', cfg);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast('Settings saved: they apply at the next refresh'); setCfg(null); reload();
  };
  const loadPreview = async () => { const r = await api('GET', '/analysis/benchmark/ranking-preview'); if (!r.ok) return toast(errText(r), 'bad'); setPreview(r.data); };
  return (
    <div class="stack">
      <PageHeader title="Analysis engine" sub="Signals, early-warning indicators, the Global AI Governance Benchmark (dimension values only), governance effectiveness, the policy–technology gap, comparison data, timelines and trends. Published records only, written rules, no AI; each output is stored with its query version and the content hash of its inputs and is recomputed only when they change (monthly cycle)."
        actions={s?.can_recompute && <><Button loading={busy === 'run'} onClick={() => recompute(false)}><Icon name="refresh" size={15} />Recompute</Button><Button variant="ghost" loading={busy === 'force'} onClick={() => recompute(true)}>Force</Button></>} />
      {s?.sample && <div class="card card__pad" role="note"><Pill tone="work">Sample data</Pill> Demo build: every figure, hash and name on this page is invented (sample shapes, not live data).</div>}
      {loading && !s ? <div class="card"><Loading /></div> : s && <>
        <section class="card card__pad" data-features>
          <h2 class="nr-h">Public features (Research &amp; Analysis)</h2>
          <p class="muted" style="font-size:13px; margin:0 0 8px">What the website and the public API show. A feature that is off disappears from the Research &amp; Analysis page and its API answers "not published". Only a Super Administrator (the owner) switches a feature. Default: on only where the data is real and the method is shown (DRAFT until approved).</p>
          <div class="table-wrap"><table class="t"><thead><tr><th>Feature</th><th>On the website</th><th>Default</th><th>Outputs</th><th></th></tr></thead>
            <tbody>{(s.features ?? []).map((f) => <tr data-feature={f.id}><td><strong>{f.label}</strong></td>
              <td>{f.on ? <Pill tone="ok">published</Pill> : <Pill tone="off">off</Pill>}</td><td class="muted">{f.default ? 'on' : 'off'}</td>
              <td class="muted" style="font-size:12px">{f.outputs.join(', ')}</td>
              <td>{s.can_approve && <Button size="sm" variant={f.on ? 'ghost' : 'secondary'} onClick={() => setFeature(f)}>{f.on ? 'Switch off' : 'Switch on'}</Button>}</td></tr>)}</tbody></table></div>
        </section>
        <section class="card card__pad">
          <h2 class="nr-h">Outputs</h2>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Analysis outputs"><table class="t"><thead><tr><th>Output</th><th>Query version</th><th>Last computation</th><th>Last checked</th><th>Input hash</th><th>Coverage</th><th>Stored</th></tr></thead>
            <tbody>{s.outputs.map((o) => <tr>
              <td><a href={`#/analysis-engine/${o.id}`}><strong>{o.label}</strong></a></td>
              <td>{o.last?.query_version ?? '—'}</td>
              <td>{o.last ? <>{fmtDateTime(o.last.computed_at)}<div class="muted" style="font-size:12px">{o.last.computed_by} · {o.last.duration_ms ?? '—'} ms · ref. {o.last.reference_month}</div></> : <span class="muted">not computed</span>}</td>
              <td>{fmtDateTime(o.last?.last_checked_at)}</td>
              <td><code title={o.last?.input_hash}>{short(o.last?.input_hash)}</code></td>
              <td style="font-size:12px; max-width:340px">{o.last ? flat(o.last.coverage).filter(([, v]) => typeof v === 'number').slice(0, 6).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${num(v)}`).join(' · ') : '—'}</td>
              <td>{num(o.stored_versions)}</td></tr>)}</tbody></table></div>
        </section>
        <div class="grid grid--2">
          <section class="card card__pad"><h2 class="nr-h">Switches</h2>
            <p style="margin:0 0 8px">Benchmark ranking: <Pill tone={s.switches.benchmark_ranking ? 'bad' : 'ok'}>{s.switches.benchmark_ranking ? 'ON' : 'OFF'}</Pill> {s.ranking_published ? <Pill tone="bad">published</Pill> : <Pill tone="off">not published</Pill>}</p>
            <p class="muted" style="font-size:13px; margin:0 0 8px">No overall ranking is published until the owner approves the benchmark methodology. Only a Super Administrator can switch it on, and only while the benchmark part of the current definitions is approved. The public API gives dimension values with coverage, not ranks.</p>
            <div class="toolbar" style="margin:0">{s.can_approve && <Button variant="secondary" onClick={() => setToggle(true)}>{s.switches.benchmark_ranking ? 'Switch off' : 'Switch on'}</Button>}
              {<Button variant="ghost" onClick={loadPreview}>Internal preview of the ordering</Button>}</div>
          </section>
          <section class="card card__pad"><h2 class="nr-h">AI task</h2>
            {s.ai_task ? <p style="margin:0"><strong>{s.ai_task.task}</strong> — {s.ai_task.label} <Pill tone={s.ai_task.enabled ? 'bad' : 'off'}>{s.ai_task.enabled ? 'on' : 'off'}</Pill> <span class="muted">mode {s.ai_task.mode}</span><br /><span class="muted" style="font-size:12px">{s.ai_task.note}</span></p> : <p class="muted">Not registered.</p>}
            <p class="muted" style="font-size:12px">Every number of the engine is computed without AI. The summary task is registered switched off (monthly cycle only).</p>
          </section>
        </div>
        <section class="card card__pad"><h2 class="nr-h">Methodology awaiting the owner's approval</h2>
          <p class="muted" style="font-size:13px; margin:0 0 8px">Generated from the definitions the engine applies (docs/ANALYSIS-METHODOLOGY.md). A changed rule gives a new draft version that needs a new approval.</p>
          <div class="table-wrap"><table class="t"><thead><tr><th>Part</th><th>Version</th><th>Status</th><th>Content hash</th><th></th></tr></thead>
            <tbody>{s.methodology.map((m) => <tr><td>{PART[m.part] ?? m.part}</td><td>{m.version ?? '—'}</td>
              <td>{m.status === 'approved' ? <Pill tone="ok">approved</Pill> : <Pill tone="work">draft</Pill>}{m.approved_by ? <div class="muted" style="font-size:12px">{m.approved_by}, {fmtDateTime(m.approved_at)}</div> : null}</td>
              <td><code title={m.content_hash}>{short(m.content_hash)}</code></td>
              <td><div class="toolbar" style="margin:0">{m.version && <Button size="sm" variant="ghost" onClick={() => openPart(m)}>Read</Button>}{s.can_approve && m.version && m.status !== 'approved' && <Button size="sm" onClick={() => setApprove(m)}>Approve</Button>}</div></td></tr>)}</tbody></table></div>
        </section>
        <section class="card card__pad"><h2 class="nr-h">Settings</h2>
          <dl class="kv">{Object.entries(SETTING).map(([k, l]) => <div><dt>{l}</dt><dd>{cfg ? <input type="number" step="any" value={cfg[k] ?? s.config[k]} onInput={(e) => setCfg({ ...cfg, [k]: Number(e.currentTarget.value) })} aria-label={l} /> : String(s.config[k])}
            {s.config[k] !== s.config_defaults[k] ? <span class="muted"> (default {String(s.config_defaults[k])})</span> : null}</dd></div>)}
            <div><dt>Major enforcement thresholds (own currency)</dt><dd style="font-size:13px">{Object.entries(s.config.enforcement_thresholds).map(([c, v]) => `${c} ${num(v)}`).join(' · ')}</dd></div></dl>
          {s.can_configure && <div class="toolbar" style="margin:8px 0 0">{cfg ? <><Button onClick={saveCfg}>Save</Button><Button variant="ghost" onClick={() => setCfg(null)}>Cancel</Button></> : <Button variant="secondary" onClick={() => setCfg({})}>Edit</Button>}</div>}
        </section>
        <section class="card card__pad"><h2 class="nr-h">Runs</h2>
          {!s.runs.length ? <p class="muted" style="margin:0">Not run yet. The refresh is a stage of the monthly cycle (mode B), scheduled in Phase 4; until then use "Recompute".</p>
            : <ul style="margin:0">{s.runs.map((r) => <li>{fmtDateTime(r.finished_at ?? r.started_at)} · {r.run_by} · mode {r.mode}{r.error ? <Pill tone="bad">failed</Pill> : ''}
              {r.stats?.recomputed ? ` · recomputed ${r.stats.recomputed.length ? r.stats.recomputed.join(', ') : 'nothing'}` : ''}{r.stats?.new_methodology_drafts ? ` · ${r.stats.new_methodology_drafts} new methodology draft(s)` : ''}</li>)}</ul>}
        </section>
      </>}
      <Dialog open={!!read} title={read ? `${PART[read.part]} — version ${read.version}` : ''} onClose={() => setRead(null)} wide>
        {read && <pre style="white-space:pre-wrap; font-size:13px; max-height:70vh; overflow:auto">{read.body}</pre>}
      </Dialog>
      <Confirm open={!!approve} title={approve ? `Approve "${PART[approve.part]}" version ${approve.version}` : ''} confirmLabel="Approve" reason reasonMin={3} reasonLabel="Note (kept with the approval)"
        onConfirm={doApprove} onClose={() => setApprove(null)}>
        <p>You approve this exact text (content hash {short(approve?.content_hash)}). A later change of the rules gives a new draft that needs a new approval.</p>
      </Confirm>
      <Confirm open={toggle} title={s?.switches?.benchmark_ranking ? 'Switch the benchmark ranking off' : 'Switch the benchmark ranking on'} danger={!s?.switches?.benchmark_ranking} confirmLabel="Confirm" onConfirm={doToggle} onClose={() => setToggle(false)}>
        <p>{s?.switches?.benchmark_ranking ? 'The public API stops publishing the ordering at once.' : 'The public API will publish an ordering of jurisdictions by the mean of their dimension values. This is refused unless the benchmark methodology is approved.'}</p>
      </Confirm>
      <Confirm open={!!feature} title={feature ? `${feature.on ? 'Withdraw' : 'Publish'} "${feature.label}"` : ''} danger={!!feature && !feature.on && !feature.default} confirmLabel="Confirm" onConfirm={doFeature} onClose={() => setFeature(null)}>
        <p>{feature?.on ? 'The feature leaves the website and its public API answers "not published" at once. Nothing is deleted; it can be switched on again.'
          : feature?.default ? 'The feature returns to the website with its published method.' : 'This feature is off by default because the data held today does not support it (see the methodology, section 0). Publish it only after reading its method and its output below.'}</p>
      </Confirm>
      <Dialog open={!!preview} title="Internal preview — not published" onClose={() => setPreview(null)} wide>
        {preview && <><p class="muted">{preview.note}</p>{!preview.ranking.length ? <p>No jurisdiction has values in enough dimensions.</p>
          : <table class="t"><thead><tr><th>Order</th><th>Jurisdiction</th><th>Dimensions with a value</th><th>Mean</th></tr></thead><tbody>{preview.ranking.map((r) => <tr><td>{r.rank}</td><td>{r.name} ({r.code})</td><td>{r.dimensions_with_value}</td><td>{r.mean}</td></tr>)}</tbody></table>}</>}
      </Dialog>
    </div>
  );
}
