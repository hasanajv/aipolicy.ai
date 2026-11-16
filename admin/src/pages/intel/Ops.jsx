// Intelligence Hub → AI & costs, Analytics, Briefings and Audit trail.
import { useState, useEffect } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Field, toast, errText, ago, fmtDateTime } from '../../ui.jsx';
import { DayBars, Meter, GRADE, num } from './common.jsx';

// ---------------------------------------------------------------- AI processing configuration
export function AiConfig({ me }) {
  const { data, loading, reload } = useLoad('/intel/ai');
  const admin = me.role === 'admin';
  const [rules, setRules] = useState(null);
  const [limit, setLimit] = useState('');
  const [prices, setPrices] = useState('');
  useEffect(() => { if (data) { setRules({ autoPublish: data.rules.enabled, minConfidence: data.rules.minConfidence, grades: data.rules.grades }); setLimit(String(data.limits.extractionsPerDay ?? 300)); setPrices(Object.entries(data.prices ?? {}).map(([m, p]) => `${m} ${p.input} ${p.output}`).join('\n')); } }, [data]);
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!data || !rules) return <div class="card"><Empty title="Could not load the AI settings" /></div>;
  const put = async (path, body, msg) => { const r = await api('PUT', path, body); if (!r.ok) return toast(r.status === 403 ? 'Only admins can change this.' : errText(r), 'bad'); toast(msg); reload(); };
  const parsePrices = () => Object.fromEntries(prices.split('\n').map((l) => l.trim().split(/\s+/)).filter((x) => x.length === 3 && !isNaN(+x[1]) && !isNaN(+x[2])).map(([m, i, o]) => [m, { input: +i, output: +o }]));
  const total = data.usage.reduce((a, u) => ({ calls: a.calls + u.calls, input: a.input + u.input_tokens, output: a.output + u.output_tokens, failures: a.failures + u.failures }), { calls: 0, input: 0, output: 0, failures: 0 });
  return (
    <div class="stack">
      <PageHeader title="AI & costs" sub="Which models process documents, the prompts they follow, when (if ever) results may be published without a person, and what it costs. Changes here are logged." />
      <div class="grid grid--4">
        <div class="card card__pad stat"><span>AI calls (30 days)</span><strong>{num(total.calls)}</strong><small class="muted">{num(total.failures)} failed</small></div>
        <div class="card card__pad stat"><span>Tokens in / out</span><strong style="font-size:17px">{num(total.input)} / {num(total.output)}</strong></div>
        <div class="card card__pad stat"><span>Estimated cost (30 days)</span><strong>{data.estimatedCost30d == null ? '—' : `$${data.estimatedCost30d.toFixed(2)}`}</strong><small class="muted">{data.estimatedCost30d == null ? 'Enter prices below to estimate' : 'from the prices below'}</small></div>
        <div class="card card__pad stat"><span>Semantic search</span><strong style="font-size:17px">{data.embeddings ? 'On' : 'Off'}</strong><small class="muted">{data.embeddings ? 'embedding model configured' : 'full-text search only'}</small></div>
      </div>
      <section class="card"><div class="card__head"><h2>Providers and models</h2></div>
        <div class="card__pad stack" style="gap:8px">
          <ul style="margin:0; padding-left:18px">{(data.providers.providers ?? []).map((p) => <li><strong>{p.name}</strong>: {p.model ?? '—'} — {p.configured ? 'configured' : 'not configured'}</li>)}</ul>
          {!data.providers.enabled && <div class="notice notice--warn"><Icon name="alert" size={16} /><span>AI is switched off (AI_ENABLED=0). Documents wait until it is on.</span></div>}
          {data.notes.map((n) => <p class="muted" style="margin:0; font-size:12.5px">{n}</p>)}
        </div></section>
      <section class="card"><div class="card__head"><h2>Automatic publication</h2><span class={`pill pill--${data.rules.enabled ? 'new' : 'ok'}`}>{data.rules.enabled ? 'ON' : 'Off — a person verifies everything'}</span></div>
        <div class="card__pad stack" style="gap:12px">
          <div class="notice notice--warn"><Icon name="alert" size={18} /><span><strong>Use with care.</strong> When on, proposals that meet every rule below are published without a person. Proposals with any review reason — a new legal instrument, a change of status or legal dates, a value from a non-official source, removed values, low or medium confidence — always wait for a person, whatever you set here.</span></div>
          <label class="check"><input type="checkbox" disabled={!admin} checked={rules.autoPublish} onChange={(e) => setRules({ ...rules, autoPublish: e.currentTarget.checked })} />Publish proposals automatically when they meet the rules</label>
          <div class="grid grid--2" style="gap:12px">
            <Field label="Minimum confidence"><select class="select" disabled={!admin} value={rules.minConfidence} onChange={(e) => setRules({ ...rules, minConfidence: e.currentTarget.value })}><option value="high">High only</option><option value="medium">Medium or high</option></select></Field>
            <fieldset class="ih-finding"><legend>Source grades allowed</legend>{['A', 'B', 'C', 'D'].map((g) => <label class="check"><input type="checkbox" disabled={!admin} checked={rules.grades.includes(g)} onChange={(e) => setRules({ ...rules, grades: e.currentTarget.checked ? [...rules.grades, g] : rules.grades.filter((x) => x !== g) })} />{GRADE[g]}</label>)}</fieldset>
          </div>
          {admin ? <div><Button variant="primary" disabled={!rules.grades.length} onClick={() => put('/intel/ai/rules', rules, rules.autoPublish ? 'Automatic publication is ON' : 'Saved — a person verifies everything')}>Save rules</Button></div> : <p class="muted" style="margin:0; font-size:13px">Only admins can change these rules.</p>}
          {data.rules.updated && <p class="muted" style="margin:0; font-size:12px">Last changed by {data.rules.updated.updated_by} on {fmtDateTime(data.rules.updated.updated_at)}.</p>}
        </div></section>
      <div class="grid grid--2">
        <section class="card card__pad stack" style="gap:10px"><h2 class="nr-h" style="margin:0">Processing limit</h2>
          <Field label="Documents processed by AI per day" hint="When reached, processing waits until the next day (nothing is lost)."><input class="input" type="number" min="0" max="20000" disabled={!admin} value={limit} onInput={(e) => setLimit(e.currentTarget.value)} /></Field>
          {admin && <div><Button onClick={() => put('/intel/ai/limits', { extractionsPerDay: Number(limit) }, 'Limit saved')}>Save limit</Button></div>}</section>
        <section class="card card__pad stack" style="gap:10px"><h2 class="nr-h" style="margin:0">Prices for the cost estimate</h2>
          <Field label="One model per line: name, US$ per million input tokens, per million output tokens" hint="Use * for any model. Example: gpt-6-luna 1.25 10"><textarea class="textarea" disabled={!admin} value={prices} onInput={(e) => setPrices(e.currentTarget.value)} /></Field>
          {admin && <div><Button onClick={() => put('/intel/ai/prices', parsePrices(), 'Prices saved')}>Save prices</Button></div>}</section>
      </div>
      <section class="card card__pad"><h2 class="nr-h">Usage per day (30 days)</h2><DayBars label="AI calls per day" rows={data.daily} series={[{ key: 'calls', label: 'calls', tone: 'a' }]} /></section>
      <section class="card"><div class="card__head"><h2>Usage by task</h2></div>
        {!data.usage.length ? <p class="card__pad muted" style="margin:0">No AI calls yet.</p> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="AI usage by task"><table class="t t--mini"><thead><tr><th>Task</th><th>Provider · model</th><th>Calls</th><th>Failed</th><th>Tokens in</th><th>Tokens out</th><th>Average time</th></tr></thead>
            <tbody>{data.usage.map((u) => <tr><td>{u.task}</td><td>{u.provider} · {u.model}</td><td>{num(u.calls)}</td><td>{num(u.failures)}</td><td>{num(u.input_tokens)}</td><td>{num(u.output_tokens)}</td><td>{(u.avg_ms / 1000).toFixed(1)} s</td></tr>)}</tbody></table></div>}</section>
      <section class="card"><div class="card__head"><h2>Prompts</h2><span class="muted" style="font-size:12px">Read-only: prompts are files in the code repository, versioned with it</span></div>
        <div class="card__pad stack" style="gap:10px">{data.prompts.map((p) => <details class="ih-box"><summary><strong>{p.name}</strong> <span class="muted">· version {p.version} · {p.file}</span></summary><pre class="ih-pre">{p.text}</pre></details>)}</div></section>
    </div>
  );
}

// ---------------------------------------------------------------- analytics and system performance
export function Analytics() {
  const { data: a, loading } = useLoad('/intel/analytics');
  if (loading && !a) return <div class="card"><Loading rows={8} /></div>;
  if (!a) return <div class="card"><Empty title="Could not load analytics" /></div>;
  const pct = (v) => (v == null ? '—' : `${v}%`);
  const maxW = Math.max(1, ...a.publicationsPerWeek.map((w) => w.n));
  return (
    <div class="stack">
      <PageHeader title="Analytics" sub="How well the system works: crawling, processing, verification, publication, AI usage and coverage. Last 30 days unless stated." />
      <div class="grid grid--4">
        <div class="card card__pad stat"><span>Crawl success rate</span><strong>{pct(a.crawlSuccessRate)}</strong><small class="muted">{num(a.crawls30d)} crawls</small></div>
        <div class="card card__pad stat"><span>Processing success rate</span><strong>{pct(a.processingSuccessRate)}</strong><small class="muted">{num(a.processed30d)} processed · {num(a.processingFailures30d)} failed</small></div>
        <div class="card card__pad stat"><span>Duplicates / not relevant</span><strong>{pct(a.duplicateRate)} / {pct(a.irrelevantRate)}</strong><small class="muted">of {num(a.documents)} documents</small></div>
        <div class="card card__pad stat"><span>Verification turnaround (median)</span><strong>{a.verification.medianHours == null ? '—' : `${a.verification.medianHours} h`}</strong><small class="muted">{a.verification.approved} approved · {a.verification.rejected} rejected · {a.verification.automatic} automatic</small></div>
        <div class="card card__pad stat"><span>AI calls</span><strong>{num(a.ai.calls)}</strong><small class="muted">{num(a.ai.input_tokens)} tokens in · {num(a.ai.failures)} failed</small></div>
        <div class="card card__pad stat"><span>Countries with verified records</span><strong>{a.coverage.withVerified}</strong><small class="muted">of {a.coverage.total}</small></div>
        <div class="card card__pad stat"><span>Hub page views (30 days)</span><strong>{a.engagement.pageViews30d == null ? '—' : num(a.engagement.pageViews30d)}</strong><small class="muted">cookieless counter</small></div>
        <div class="card card__pad stat"><span>Search performance</span><strong>—</strong><small class="muted">not measured (queries are not logged)</small></div>
      </div>
      <div class="grid grid--2">
        <section class="card card__pad"><h2 class="nr-h">Records published per week</h2>
          {!a.publicationsPerWeek.length ? <p class="muted" style="margin:0">None yet.</p> : <ul class="ih-hbars">{a.publicationsPerWeek.map((w) => <li><span>{w.week}</span><i style={`--w:${(w.n / maxW) * 100}%`} aria-hidden="true" /><b>{w.n}</b></li>)}</ul>}</section>
        <section class="card card__pad"><h2 class="nr-h">Coverage scores</h2>
          <ul class="ih-hbars">{a.coverage.distribution.map((d) => <li><span>{d.from}–{d.to === 100 ? 100 : d.to - 1}</span><i style={`--w:${(d.countries / Math.max(1, a.coverage.total)) * 100}%`} aria-hidden="true" /><b>{d.countries}</b></li>)}</ul>
          <p class="muted" style="margin:8px 0 0; font-size:12.5px">Countries per coverage band (0–100).</p></section>
        <section class="card"><div class="card__head"><h2>Least reliable sources</h2></div>
          {!a.sourceReliability.length ? <p class="card__pad muted" style="margin:0">No crawls in 30 days.</p> :
            <div class="table-wrap" tabIndex={0} role="region" aria-label="Source reliability"><table class="t t--mini"><thead><tr><th>Source</th><th>Crawls</th><th>Succeeded</th></tr></thead>
              <tbody>{a.sourceReliability.map((s) => <tr><td><a href={`#/hub/sources/${encodeURIComponent(s.id)}`}>{s.name}</a></td><td>{s.crawls}</td><td><Meter value={Math.round((s.ok / s.crawls) * 100)} label="Success %" /></td></tr>)}</tbody></table></div>}</section>
        <section class="card"><div class="card__head"><h2>Languages</h2></div>
          {!a.languages.length ? <p class="card__pad muted" style="margin:0">No documents yet.</p> :
            <div class="table-wrap" tabIndex={0} role="region" aria-label="Documents by language"><table class="t t--mini"><thead><tr><th>Language</th><th>Documents</th><th>Behind a record</th></tr></thead>
              <tbody>{a.languages.map((l) => <tr><td>{l.language}</td><td>{num(l.documents)}</td><td>{num(l.used)}</td></tr>)}</tbody></table></div>}</section>
      </div>
      {a.notes.map((n) => <p class="muted" style="margin:0; font-size:12.5px">{n}</p>)}
    </div>
  );
}

// ---------------------------------------------------------------- AI briefings
export function IntelBriefings() {
  const { data, loading, reload } = useLoad('/intel/briefings');
  const [country, setCountry] = useState('');
  const request = async (c) => { const r = await api('POST', '/intel/briefings', { country: c || null }); if (!r.ok) return toast(errText(r), 'bad'); toast('Queued — the draft appears here when the worker has written it'); reload(); };
  return (
    <div class="stack">
      <PageHeader title="AI briefings" sub="Country intelligence briefings and the global briefing, drafted by AI from verified records only. Every paragraph cites its records; a person publishes it." />
      <section class="card card__pad stack" style="gap:10px">
        <div class="row" style="align-items:flex-end">
          <Field label="Country code" hint="Leave empty for the global briefing (last 30 days)."><input class="input" style="width:120px" maxLength={3} value={country} onInput={(e) => setCountry(e.currentTarget.value.toUpperCase())} /></Field>
          <Button variant="primary" onClick={() => request(country)}>{country ? `Draft a briefing for ${country}` : 'Draft the global briefing'}</Button>
        </div></section>
      <div class="card">{loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="note" title="No briefings yet" /> :
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Briefings"><table class="t"><thead><tr><th>Briefing</th><th>Scope</th><th>Status</th><th>Checks</th><th>Created</th></tr></thead>
          <tbody>{data.items.map((b) => <tr><td><a href={`#/hub/briefings/${b.id}`}><strong>{b.title}</strong></a></td><td>{b.scope === 'global' ? 'Global' : b.country_name}</td><td>{b.status}</td>
            <td style="font-size:12.5px">{b.checks?.dropped ? `${b.checks.dropped} uncited paragraph(s) removed` : 'all cited'}{b.checks?.unknownNumbers?.length ? ` · numbers to check: ${b.checks.unknownNumbers.join(', ')}` : ''}</td><td class="muted">{ago(b.created_at)} · {b.created_by}</td></tr>)}</tbody></table></div>}</div>
    </div>
  );
}

export function IntelBriefing({ id }) {
  const { data, loading } = useLoad(`/intel/briefings/${id}`);
  const [busy, setBusy] = useState('');
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!data) return <><PageHeader title="Briefing not found" /><div class="card"><Empty title="Check the address, or go back to the list." /></div></>;
  const b = data.briefing;
  const src = Object.fromEntries((b.content.sources ?? []).map((s) => [s.id, s]));
  const act = async (a) => { setBusy(a); const r = await api('POST', `/intel/briefings/${id}/${a}`); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); toast(a === 'publish' ? 'Published on the website' : 'Rejected'); location.hash = '#/hub/briefings'; };
  return (
    <div class="stack">
      <PageHeader back={{ href: '#/hub/briefings', label: 'AI briefings' }} title={b.title} sub={`${b.scope === 'global' ? 'Global' : b.country} · data up to ${fmtDateTime(b.data_cutoff)} · ${b.ai_model ?? ''} · ${b.status}`}
        actions={b.status === 'draft' && <><Button variant="primary" loading={busy === 'publish'} onClick={() => act('publish')}>Publish</Button><Button variant="ghost" loading={busy === 'reject'} onClick={() => act('reject')}>Reject</Button></>} />
      {(b.checks?.dropped > 0 || b.checks?.unknownNumbers?.length > 0) && <div class="notice notice--warn"><Icon name="alert" size={16} /><span>{b.checks.dropped ? `${b.checks.dropped} paragraph(s) without a valid citation were removed. ` : ''}{b.checks.unknownNumbers?.length ? `Numbers not found in the sources: ${b.checks.unknownNumbers.join(', ')} — check them.` : ''}</span></div>}
      <section class="card card__pad stack" style="gap:14px">
        {b.content.sections.map((s) => <div><h2 style="font-size:16px; margin:0 0 6px">{s.heading}</h2>{s.paragraphs.map((p) => <p style="margin:0 0 8px">{p.kind === 'analysis' && <span class="tag" style="margin-right:6px">Analysis</span>}{p.text} <span class="muted" style="font-size:12px">[{p.cites.map((c) => src[c]?.record_id ? <a href={`#/hub/records/${src[c].record_id}`} title={src[c].title}>{c}</a> : c).reduce((a, x, i) => (i ? [...a, ', ', x] : [x]), [])}]</span></p>)}</div>)}
        {b.content.gaps?.length > 0 && <div><h2 style="font-size:16px; margin:0 0 6px">Gaps</h2><ul style="margin:0; padding-left:18px">{b.content.gaps.map((g) => <li>{g}</li>)}</ul></div>}
      </section>
      <section class="card"><div class="card__head"><h2>Sources</h2></div><ol class="card__pad" style="margin:0; padding-left:40px; font-size:13px">{(b.content.sources ?? []).map((s) => <li value={undefined}><strong>{s.id}</strong> {s.record_id ? <a href={`#/hub/records/${s.record_id}`}>{s.title}</a> : s.title}</li>)}</ol></section>
    </div>
  );
}

// ---------------------------------------------------------------- audit trail
export function IntelAudit() {
  const { data, loading } = useLoad('/intel/audit');
  return (
    <div class="stack">
      <PageHeader title="Audit trail" sub="Every significant action in the Intelligence Hub: who, what, when, and the values before and after. Record histories (with restore) are on each record’s page." />
      <div class="card">{loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="list" title="Nothing logged yet" /> :
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Audit trail"><table class="t t--mini"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
          <tbody>{data.items.map((a) => <tr><td style="white-space:nowrap">{fmtDateTime(a.at)}</td><td>{a.actor}</td><td>{a.action}</td><td style="max-width:220px; overflow-wrap:anywhere">{a.target ?? '—'}</td>
            <td style="max-width:360px">{a.detail ? <details><summary>Show</summary><pre class="ih-pre">{JSON.stringify(a.detail, null, 1)}</pre></details> : '—'}</td></tr>)}</tbody></table></div>}</div>
    </div>
  );
}
