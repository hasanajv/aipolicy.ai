// AIPolicy News → AI costs: recorded usage and cost per call (from the usage log), prices, and a cost simulator.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Field, toast } from '../../ui.jsx';
import { DayCols, Cost, num, usd, msg } from './common.jsx';

const TASK = { 'news.assess': 'Assessment (batched)', 'news.write': 'Article writing', 'news.verify': 'Second review', 'news.daily': 'Daily Briefing', 'news.embed': 'Headline embeddings', 'news.image': 'Illustration (on request)' };
const GROUP = { classification: 'Classification', generation: 'Generation', verification: 'Verification', briefing: 'Daily Briefing' };

export default function Costs({ me }) {
  const [days, setDays] = useState(30);
  const { data, loading, reload } = useLoad(`/news/costs?days=${days}`);
  const admin = me.role === 'admin';
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!data) return <div class="card"><Empty title="Could not load costs" /></div>;
  const sp = data.spend, b = data.budget;
  return (
    <div class="stack">
      <PageHeader title="AI costs" sub="Every AI call is recorded with its model and tokens; its cost is worked out from the price table when the call is made. Limits are enforced by the server before each call: when one is reached, jobs wait instead of calling the model."
        actions={<div class="chips">{[7, 30, 90].map((d) => <button type="button" class="chip" aria-pressed={days === d} onClick={() => setDays(d)}>{d} days</button>)}</div>} />
      {sp.unpricedDay > 0 && <div class="notice notice--warn"><Icon name="alert" size={18} /><span>{sp.unpricedDay} call{sp.unpricedDay === 1 ? '' : 's'} today used a model without a price, so today’s total is incomplete. Add its price below.</span></div>}
      <div class="grid grid--4">
        <div class="card card__pad stat"><span>Today</span><strong>{usd(sp.today, 2)}</strong><small class="muted">{b.dailyUsd != null ? `limit $${b.dailyUsd}` : 'no daily limit'} · {num(sp.callsToday)} calls{b.maxCallsPerDay != null ? ` of ${num(b.maxCallsPerDay)}` : ''}</small></div>
        <div class="card card__pad stat"><span>This month</span><strong>{usd(sp.month, 2)}</strong><small class="muted">{b.monthlyUsd != null ? `limit $${b.monthlyUsd}` : 'no monthly limit'}</small></div>
        <div class="card card__pad stat"><span>Average per article</span><strong>{data.perArticle.avgUsd == null ? 'price not set' : usd(data.perArticle.avgUsd)}</strong><small class="muted">writing and review · {num(data.perArticle.articles)} articles</small></div>
        <div class="card card__pad stat"><span>Assessment per story</span><strong>{data.assessPerStory == null ? '—' : usd(data.assessPerStory)}</strong><small class="muted">batched, economical model</small></div>
      </div>
      <div class="grid grid--2">
        <section class="card card__pad"><h2 class="nr-h">Cost per day</h2><DayCols label={`AI cost per day, last ${days} days`} rows={data.daily} series={[{ key: 'usd', label: 'US dollars', tone: 'a' }]} fmt={(v) => usd(v, 2)} /></section>
        <section class="card card__pad"><h2 class="nr-h">By stage</h2>
          <table class="t t--mini"><tbody>{Object.entries(GROUP).map(([k, v]) => <tr><td>{v}</td><td class="num">{usd(data.groups[k] ?? 0)}</td></tr>)}</tbody></table>
          <p class="muted" style="margin:8px 0 0; font-size:12.5px">Image storage: {num(data.imageStorage.images)} images, {(data.imageStorage.bytes / 1e6).toFixed(1)} MB (stored once, in three widths and three formats). Crawling has no per-request fee.</p></section>
      </div>
      <section class="card"><div class="card__head"><h2>By model</h2></div>
        {!data.byModel.length ? <p class="card__pad muted" style="margin:0">No calls in this period.</p> :
          <div class="table-wrap"><table class="t"><thead><tr><th>Model</th><th class="num">Requests</th><th class="num">Failed</th><th class="num">Input tokens</th><th class="num">Cached</th><th class="num">Output tokens</th><th class="num">Total tokens</th><th class="num">Cost</th></tr></thead>
            <tbody>{data.byModel.map((m) => <tr><td>{m.model ?? '—'}</td><td class="num">{num(m.calls)}</td><td class="num">{num(m.failures)}</td><td class="num">{num(m.input)}</td><td class="num">{num(m.cached)}</td><td class="num">{num(m.output)}</td><td class="num">{num(m.input + m.output)}</td><td class="num"><Cost v={m.usd} unpriced={m.unpriced} /></td></tr>)}</tbody></table></div>}
      </section>
      <section class="card"><div class="card__head"><h2>By task</h2></div>
        {!data.byTask.length ? <p class="card__pad muted" style="margin:0">No calls in this period.</p> :
          <div class="table-wrap"><table class="t"><thead><tr><th>Task</th><th class="num">Requests</th><th class="num">Input tokens</th><th class="num">Output tokens</th><th class="num">Average time</th><th class="num">Cost</th></tr></thead>
            <tbody>{data.byTask.map((t) => <tr><td>{TASK[t.task] ?? t.task}</td><td class="num">{num(t.calls)}</td><td class="num">{num(t.input)}</td><td class="num">{num(t.output)}</td><td class="num">{t.avg_ms == null ? '—' : `${(t.avg_ms / 1000).toFixed(1)} s`}</td><td class="num"><Cost v={t.usd} /></td></tr>)}</tbody></table></div>}
      </section>
      <Prices prices={data.prices} note={data.pricesNote} admin={admin} onSaved={reload} />
      <Simulator models={data.models} prices={data.prices} />
    </div>
  );
}

function Prices({ prices, note, admin, onSaved }) {
  const [rows, setRows] = useState(null);
  const cur = rows ?? Object.entries(prices).map(([model, p]) => ({ model, input: p.input, cached: p.cached ?? '', output: p.output, per_image: p.per_image }));   // per_image (images without token counts) is kept as it is
  const set = (i, k, v) => setRows(cur.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const save = async () => {
    const body = Object.fromEntries(cur.filter((r) => r.model.trim()).map((r) => [r.model.trim(), { input: Number(r.input), output: Number(r.output), ...(r.cached !== '' ? { cached: Number(r.cached) } : {}), ...(r.per_image != null ? { per_image: Number(r.per_image) } : {}) }]));
    const r = await api('PUT', '/news/prices', body);
    if (!r.ok) return toast(msg(r), 'bad');
    toast('Prices saved; new calls are costed with them'); setRows(null); onSaved();
  };
  return <section class="card"><div class="card__head"><h2>Prices (US dollars per million tokens)</h2></div>
    <div class="card__pad stack" style="gap:10px">
      {note && <p class="muted" style="margin:0; font-size:13px">{note}</p>}
      <div class="table-wrap"><table class="t t--mini"><thead><tr><th>Model</th><th class="num">Input</th><th class="num">Cached input</th><th class="num">Output</th></tr></thead>
        <tbody>{cur.map((r, i) => <tr><td>{admin ? <input class="input" value={r.model} onInput={(e) => set(i, 'model', e.currentTarget.value)} aria-label="Model" /> : r.model}</td>
          {['input', 'cached', 'output'].map((k) => <td class="num">{admin ? <input class="input" style="width:110px; text-align:right" type="number" step="0.001" min="0" value={r[k]} onInput={(e) => set(i, k, e.currentTarget.value)} aria-label={`${r.model} ${k}`} /> : r[k] === '' ? '—' : r[k]}</td>)}</tr>)}</tbody></table></div>
      {admin ? <div class="row"><Button onClick={() => setRows([...cur, { model: '', input: '', cached: '', output: '' }])}><Icon name="plus" size={15} />Add a model</Button>{rows && <Button variant="primary" onClick={save}>Save prices</Button>}</div>
        : <p class="muted" style="margin:0; font-size:12.5px">Only admins can change prices.</p>}
    </div></section>;
}

function Simulator({ models, prices }) {
  const ids = Object.keys(prices).filter((m) => !m.startsWith('text-embedding'));
  const [f, setF] = useState({ sources: 150, crawlsPerDay: 24, candidatesPerDay: 400, assessedShare: 0.3, selectedPerDay: 5, words: 250, assessModel: models.assess ?? ids[0] ?? '', writeModel: models.write ?? ids[0] ?? '', verifyModel: models.verify ?? ids[0] ?? '', verifyShare: 0.5, imagesPerDay: 2 });
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k, numeric = true) => (e) => setF({ ...f, [k]: numeric ? Number(e.currentTarget.value) : e.currentTarget.value });
  const run = async () => { setBusy(true); const r = await api('POST', '/news/costs/simulate', f); setBusy(false); if (!r.ok) return toast(msg(r), 'bad'); setRes(r.data); };
  const Model = ({ k, label }) => <Field label={label}><input class="input" list="nw-models" value={f[k]} onInput={set(k, false)} /></Field>;
  return <section class="card"><div class="card__head"><h2>Cost simulator</h2></div>
    <div class="card__pad stack" style="gap:12px">
      <p class="muted" style="margin:0; font-size:13px">An estimate of monthly spend. Tokens per call come from measured averages of the last 30 days where there are enough calls, otherwise from stated assumptions; each line says which.</p>
      <datalist id="nw-models">{ids.map((m) => <option value={m} />)}</datalist>
      <div class="nw-form">
        <Field label="Monitored sources"><input class="input" type="number" min="1" value={f.sources} onInput={set('sources')} /></Field>
        <Field label="Crawls per source per day"><input class="input" type="number" min="0.1" step="0.1" value={f.crawlsPerDay} onInput={set('crawlsPerDay')} /></Field>
        <Field label="Candidate stories per day"><input class="input" type="number" min="0" value={f.candidatesPerDay} onInput={set('candidatesPerDay')} /></Field>
        <Field label="Share sent to AI assessment (0–1)"><input class="input" type="number" min="0" max="1" step="0.05" value={f.assessedShare} onInput={set('assessedShare')} /></Field>
        <Field label="Articles written per day"><input class="input" type="number" min="0" value={f.selectedPerDay} onInput={set('selectedPerDay')} /></Field>
        <Field label="Article length (words)"><input class="input" type="number" min="100" value={f.words} onInput={set('words')} /></Field>
        <Field label="Share with a second review (0–1)"><input class="input" type="number" min="0" max="1" step="0.05" value={f.verifyShare} onInput={set('verifyShare')} /></Field>
        <Field label="Approved images per day"><input class="input" type="number" min="0" value={f.imagesPerDay} onInput={set('imagesPerDay')} /></Field>
        <Model k="assessModel" label="Assessment model" /><Model k="writeModel" label="Writing model" /><Model k="verifyModel" label="Review model" />
      </div>
      <div><Button variant="primary" loading={busy} onClick={run}>Estimate</Button></div>
      {res && <div class="stack" style="gap:10px">
        <table class="t"><thead><tr><th>AI (LLM)</th><th>Model</th><th class="num">Calls / month</th><th class="num">Input tokens</th><th class="num">Output tokens</th><th class="num">Estimate</th><th>Basis</th></tr></thead>
          <tbody>{res.llm.lines.map((l) => <tr><td>{l.label}</td><td class="muted">{l.model}</td><td class="num">{num(l.calls)}</td><td class="num">{num(l.inputTokens)}</td><td class="num">{num(l.outputTokens)}</td><td class="num">{l.usd == null ? <span class="muted">price not set</span> : usd(l.usd, 2)}</td><td class="muted" style="font-size:12.5px">{l.basis}</td></tr>)}
            <tr><td colSpan={5}><strong>AI total per month</strong></td><td class="num"><strong>{res.llm.totalUsd == null ? 'incomplete' : usd(res.llm.totalUsd, 2)}</strong></td><td class="muted" style="font-size:12.5px">{res.llm.unpriced.length ? `no price for ${res.llm.unpriced.join(', ')}` : ''}</td></tr></tbody></table>
        <p style="margin:0; font-size:13px"><strong>Crawling:</strong> {num(res.crawling.requestsPerMonth)} requests a month, about {res.crawling.estimatedGb} GB. {res.crawling.note}</p>
        <p style="margin:0; font-size:13px"><strong>Images:</strong> {num(res.images.perMonth)} a month, about {res.images.storageMb} MB of storage. {res.images.note}</p>
        <p class="muted" style="margin:0; font-size:12.5px">{res.caveat}</p>
      </div>}
    </div></section>;
}
