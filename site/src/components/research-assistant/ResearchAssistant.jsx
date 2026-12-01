// /research-assistant/ — "Ask aipolicy" research assistant (in build; docs/RESEARCH-ASSISTANT.md). Reads
// /v1/research-assistant: guided research over published records (no AI) — map a question by the written keyword rules,
// see what each database can and cannot answer, count, compare (never rank), list and cite records, export (reader
// account) and save sessions (reader account). The answer in words (AI) is shown only when the API says it can run; while
// AI is paused the page is the guided mode only. Wording: content/research-assistant.json. Same building blocks and
// colours as the intelligence pages (hd-panel, cy-table, cy-btn, hb-field).
import { useEffect, useState } from 'preact/hooks';
import { API_BASE, apiEnabled } from '../../lib/api.js';
import { isSignedIn, onAccountChange, readerToken } from '../../lib/account.js';
import T from '../../content/research-assistant.json';
import { brandify } from '../Brand.jsx';

const BASE = '/v1/research-assistant';
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? `{${k}}`));
const num = (n) => Number(n ?? 0).toLocaleString('en');
const pubN = (n) => (n === 1 ? T.results.published1 : fill(T.results.published, { n: num(n) }));

async function call(path, { method = 'GET', body, auth = false, raw = false } = {}) {
  if (!apiEnabled) return { ok: false, status: 0, data: null };
  try {
    const token = auth ? readerToken() : '';
    const res = await fetch(`${API_BASE}${BASE}${path}`, {
      method, credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (raw) return { ok: res.ok, status: res.status, res };
    let data = null; try { data = await res.json(); } catch {}
    return { ok: res.ok, status: res.status, data };
  } catch { return { ok: false, status: 0, data: null }; }
}

function useSigned() {
  const [s, set] = useState(false);
  useEffect(() => { set(isSignedIn()); return onAccountChange(() => set(isSignedIn())); }, []);
  return s;
}

export default function ResearchAssistant() {
  const [meta, setMeta] = useState(null), [state, setState] = useState(apiEnabled ? 'loading' : 'offline');
  const [text, setText] = useState(''), [ds, setDs] = useState([]), [jur, setJur] = useState([]), [sector, setSector] = useState(''), [from, setFrom] = useState(''), [to, setTo] = useState('');
  const [plan, setPlan] = useState(null), [query, setQuery] = useState(null), [useWords, setUseWords] = useState(true);
  const [res, setRes] = useState(null), [page, setPage] = useState(1), [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const signed = useSigned();

  useEffect(() => {
    if (!apiEnabled) return;
    call('/meta').then((r) => {
      if (!r.ok || !r.data) return setState('error');
      if (!r.data.visible) return setState('hidden');
      setMeta(r.data); setState('ready');
    });
  }, []);
  if (state !== 'ready') return <p class="hb-empty" role="status" data-state={state}>{brandify(T.state[state] ?? T.state.loading)}</p>;

  const names = new Map(meta.datasets.map((d) => [d.id, d.name]));
  const jname = new Map(meta.jurisdictions.map((j) => [j.code, j.name]));
  const year = (v) => (/^\d{4}$/.test(v) ? Number(v) : null);
  const choices = () => ({ ...(ds.length ? { datasets: ds } : {}), ...(jur.length ? { jurisdictions: jur } : {}), ...(sector ? { sectors: [sector] } : {}), from: year(from), to: year(to) });

  async function map(e) {
    e?.preventDefault();
    setErr(''); setRes(null);
    if (!text.trim() && !ds.length) return setErr(T.step1.need);
    setBusy('plan');
    const r = await call('/plan', { method: 'POST', body: { text: text.trim(), choices: choices() } });
    setBusy('');
    if (!r.ok) return setErr(T.state.error);
    setPlan(r.data); setQuery(r.data.query); setUseWords(true);
  }
  const effective = () => (query ? { ...query, words: useWords ? query.words : [] } : null);
  async function show(p = 1) {
    const q = effective();
    if (!q) return;
    setBusy('results'); setErr('');
    const r = await call('/results', { method: 'POST', body: { query: q, page: p } });
    setBusy('');
    if (!r.ok) return setErr(T.state.error);
    setRes(r.data); setPage(p);
  }
  const toggleDs = (id, on) => setQuery((q) => ({ ...q, datasets: on ? [...new Set([...q.datasets, id])] : q.datasets.filter((x) => x !== id) }));

  return (
    <div class="ci cv ra" data-research-assistant>
      <section class="hd-panel" role="note" data-in-build>
        <p class="hd-note" style="margin:0">{T.notice}</p>
      </section>

      <section class="hd-panel" aria-labelledby="ra-s1">
        <h2 class="hd-h" id="ra-s1">{T.step1.title}</h2>
        <form onSubmit={map}>
          <label class="hb-field ra-wide"><span>{T.step1.label}</span>
            <textarea rows={3} maxLength={1000} placeholder={T.step1.placeholder} value={text} onInput={(e) => setText(e.currentTarget.value)} data-ra-text /></label>
          <fieldset class="ra-checks"><legend>{T.step1.databases}</legend>
            {meta.datasets.map((d) => <label><input type="checkbox" checked={ds.includes(d.id)} onChange={(e) => setDs(e.currentTarget.checked ? [...ds, d.id] : ds.filter((x) => x !== d.id))} /> {d.name}</label>)}
          </fieldset>
          <div class="pf-form ci-filters">
            <label class="hb-field"><span>{T.step1.jurisdictions}</span>
              <select onChange={(e) => { const v = e.currentTarget.value; if (v && !jur.includes(v) && jur.length < 12) setJur([...jur, v]); e.currentTarget.value = ''; }}>
                <option value="">{T.step1.jurisdictionAdd}</option>
                {meta.jurisdictions.map((j) => <option value={j.code}>{j.name}</option>)}
              </select></label>
            <label class="hb-field"><span>{T.step1.sector}</span>
              <select value={sector} onChange={(e) => setSector(e.currentTarget.value)}><option value="">{T.step1.anySector}</option>{meta.sectors.map((s) => <option value={s.code}>{s.label}</option>)}</select></label>
            <label class="hb-field ra-year"><span>{T.step1.from}</span><input type="text" inputMode="numeric" maxLength={4} value={from} onInput={(e) => setFrom(e.currentTarget.value)} /></label>
            <label class="hb-field ra-year"><span>{T.step1.to}</span><input type="text" inputMode="numeric" maxLength={4} value={to} onInput={(e) => setTo(e.currentTarget.value)} /></label>
          </div>
          {!!jur.length && <p class="ra-chips">{jur.map((c) => <button type="button" class="cy-btn ra-chip" aria-label={fill(T.step1.remove, { name: jname.get(c) ?? c })} onClick={() => setJur(jur.filter((x) => x !== c))}>{jname.get(c) ?? c} ×</button>)}</p>}
          <button class="cy-btn cy-btn--solid" type="submit" disabled={busy === 'plan'} data-ra-map>{busy === 'plan' ? T.step1.busy : T.step1.go}</button>
        </form>
        {err && <p class="hd-note" role="alert">{err}</p>}
      </section>

      {plan && <Plan plan={plan} query={query} names={names} jname={jname} meta={meta} useWords={useWords} setUseWords={setUseWords} toggleDs={toggleDs} onShow={() => show(1)} busy={busy === 'results'} />}
      {res && <Results res={res} names={names} page={page} onPage={show} />}
      {res && <Exporter query={effective()} signed={signed} />}
      <Sessions signed={signed} current={{ text, query: effective(), choices: choices() }} onOpen={(s) => { setText(s.statement ?? ''); const c = s.choices?.choices ?? {}; setDs(c.datasets ?? []); setJur(c.jurisdictions ?? []); setSector(c.sectors?.[0] ?? ''); setFrom(c.from ? String(c.from) : ''); setTo(c.to ? String(c.to) : ''); if (s.choices?.query?.datasets) { setQuery({ jurisdictions: [], sectors: [], words: [], from: null, to: null, ...s.choices.query }); setPlan(null); } }} />
      {meta.ai_mode?.available && <AiAnswer jurisdictions={query?.jurisdictions ?? jur} datasets={query?.datasets ?? ds} />}
      <Catalogue meta={meta} />
    </div>
  );
}

function Plan({ plan, query, names, jname, meta, useWords, setUseWords, toggleDs, onShow, busy }) {
  const S = T.step2, m = plan.matched;
  const sname = new Map(meta.sectors.map((s) => [s.code, s.label]));
  return (
    <section class="hd-panel" aria-labelledby="ra-s2" data-ra-plan>
      <h2 class="hd-h" id="ra-s2">{S.title}</h2>
      <p class="hd-note">{S.rulesNote}</p>
      {plan.matched_nothing && <p class="cy-line" role="status" data-ra-nothing>{S.matchedNothing}</p>}
      <h3 class="hb-h3">{S.why}</h3>
      <ul class="ra-list">{plan.datasets.map((d) => <li data-dataset={d.dataset}>
        <label><input type="checkbox" checked={query.datasets.includes(d.dataset)} onChange={(e) => toggleDs(d.dataset, e.currentTarget.checked)} /> <strong>{names.get(d.dataset) ?? d.dataset}</strong></label>
        <span class="pf-sub">{d.reason === 'rule' ? d.themes.map((t) => fill(S.reason.rule, { theme: S.themes[t.theme] ?? t.theme, term: t.term })).join(' ') : S.reason[d.reason]}</span>
      </li>)}</ul>
      <h3 class="hb-h3">{S.found}</h3>
      <dl class="ra-dl">
        <div><dt>{S.jurisdictions}</dt><dd>{query.jurisdictions.length ? query.jurisdictions.map((c) => jname.get(c) ?? c).join(', ') : '—'}</dd></div>
        <div><dt>{S.sectors}</dt><dd>{query.sectors.length ? query.sectors.map((c) => sname.get(c) ?? c).join(', ') : '—'}</dd></div>
        <div><dt>{S.years}</dt><dd>{[query.from != null && fill(S.yearsFrom, { from: query.from }), query.to != null && fill(S.yearsTo, { to: query.to })].filter(Boolean).join(' ') || '—'}</dd></div>
        {!!query.words?.length && <div><dt>{S.words}</dt><dd>{query.words.join(', ')} <label class="ra-inline"><input type="checkbox" checked={useWords} onChange={(e) => setUseWords(e.currentTarget.checked)} /> {S.useWords}</label></dd></div>}
      </dl>
      {!!m.fields.length && <details class="ra-details"><summary>{S.fields} ({m.fields.length})</summary>
        <ul class="ra-list">{m.fields.map((f) => <li><strong>{names.get(f.dataset) ?? f.dataset}</strong> · {f.label}{f.via === 'value' ? ` · ${fill(S.fieldValue, { value: f.value })}` : ''}{f.description && <span class="pf-sub">{f.description}</span>}</li>)}</ul></details>}
      <p><button class="cy-btn cy-btn--solid" type="button" disabled={busy || !query.datasets.length} onClick={onShow} data-ra-show>{busy ? S.busy : S.go}</button></p>
    </section>
  );
}

function Results({ res, names, page, onPage }) {
  const R = T.results;
  return (
    <section class="hd-panel" aria-labelledby="ra-s3" data-ra-results>
      <h2 class="hd-h" id="ra-s3">{R.title}</h2>
      {!!res.not_available?.length && <p class="hd-note">{fill(R.notAvailable, { ids: res.not_available.join(', ') })}</p>}
      {res.datasets.map((d) => <article class="ra-block" data-dataset={d.dataset}>
        <h3 class="hb-h3"><a href={d.page_url}>{d.name}</a></h3>
        <p class="cy-line">
          {d.published != null && <strong>{pubN(d.published)}</strong>}
          {d.published_without_words != null && <span class="pf-sub">{fill(R.withoutWords, { n: num(d.published_without_words) })}</span>}
          {d.published_without_sector_filter != null && <span class="pf-sub">{fill(R.withoutSector, { n: num(d.published_without_sector_filter) })}</span>}
        </p>
        {d.limits.map((l) => <p class="hd-note" data-limit={l}>{T.limits[l] ?? l}</p>)}
        {d.by_jurisdiction && <div class="hd-scroll"><table class="cy-table pf-table"><caption class="visually-hidden">{R.byJurisdiction}</caption>
          <thead><tr><th scope="col">{R.colJurisdiction}</th><th scope="col" class="n">{R.colPublished}</th></tr></thead>
          <tbody>{d.by_jurisdiction.map((j) => <tr><th scope="row">{j.name}</th><td class="n" data-th={R.colPublished}>{j.published ? num(j.published) : <span class="cy-none">{j.published_any ? T.limits.no_match : T.limits.no_records_published}</span>}</td></tr>)}</tbody></table></div>}
        {!!d.by_year?.length && <details class="ra-details"><summary>{R.byYear}</summary>
          <table class="cy-table pf-table"><thead><tr><th scope="col">{R.colYear}</th><th scope="col" class="n">{R.colPublished}</th></tr></thead>
            <tbody>{d.by_year.map((y) => <tr><th scope="row">{y.year}</th><td class="n" data-th={R.colPublished}>{num(y.published)}</td></tr>)}</tbody></table>
          {!!d.without_year && <p class="hd-note">{fill(R.noYear, { n: num(d.without_year) })}</p>}</details>}
        {!!d.records?.length && <>
          <h4 class="ra-h4">{R.records} <span class="pf-sub" style="display:inline">{R.order}</span></h4>
          <ol class="ra-records" start={(page - 1) * (d.page_size ?? 20) + 1}>{d.records.map((r) => <li data-record={r.id}>
            <a href={r.url}><strong>{r.title}</strong></a>
            <span class="pf-sub">{[r.id, r.country_name, r.year].filter((x) => x != null && x !== '').join(' · ')}</span>
            {r.summary && <p class="ra-summary">{r.summary}</p>}
            <p class="pf-sub">{R.sources}: {r.sources.length ? r.sources.map((s, i) => <>{i ? ' · ' : ''}<a href={s.url} rel="noopener nofollow" target="_blank">{s.publisher || s.title || new URL(s.url).hostname}</a></>) : R.noSources}</p>
            <p class="pf-sub">{r.licence && brandify(fill(R.licence, { id: r.licence }))}{r.source_licence && ` · ${fill(R.sourceLicence, { l: r.source_licence })}`}</p>
            <details class="ra-details"><summary>{R.cite}</summary><p class="ra-cite">{brandify(r.citation)}</p></details>
            {!!r.related?.length && <details class="ra-details"><summary>{R.related} ({r.related.length})</summary>
              <ul class="ra-list">{r.related.map((x) => <li>{x.relation_label}: <a href={x.url}>{x.title}</a> <span class="pf-sub" style="display:inline">({names.get(x.dataset) ?? x.dataset})</span></li>)}</ul></details>}
          </li>)}</ol>
          {d.published > (d.page_size ?? 20) && <p class="ra-pager">
            <button class="cy-btn" type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>{R.prev}</button>
            <span>{fill(R.page, { p: page })}</span>
            <button class="cy-btn" type="button" disabled={page * (d.page_size ?? 20) >= d.published} onClick={() => onPage(page + 1)}>{R.next}</button></p>}
        </>}
        {!!d.fields?.length && <details class="ra-details"><summary>{R.fields}</summary>
          <dl class="ra-dl">{d.fields.map((f) => <div><dt>{f.label}</dt><dd>{f.description ?? '—'}{f.values && <span class="pf-sub">{f.values.map((v) => v.label).join(' · ')}</span>}</dd></div>)}</dl>
          {d.dictionary_url && <p class="pf-sub"><a href={`${API_BASE}${d.dictionary_url}`}>{T.catalogue.dictionary}</a></p>}</details>}
      </article>)}
      <details class="ra-details" open><summary class="hd-h">{R.notes}</summary>
        <ul class="cv-how">{Object.values(res.notes).map((n) => <li>{n}</li>)}</ul></details>
    </section>
  );
}

function Exporter({ query, signed }) {
  const E = T.export;
  const [busy, setBusy] = useState(''), [msg, setMsg] = useState('');
  async function go(format) {
    setBusy(format); setMsg('');
    const r = await call(`/export?format=${format}`, { method: 'POST', body: { query }, auth: true, raw: true });
    setBusy('');
    if (!r.ok) return setMsg(E.failed);
    const blob = await r.res.blob();
    const name = /filename="([^"]+)"/.exec(r.res.headers.get('content-disposition') ?? '')?.[1] ?? `aipolicy-research.${format}`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  }
  return (
    <section class="hd-panel" aria-labelledby="ra-ex" data-ra-export>
      <h2 class="hd-h" id="ra-ex">{E.title}</h2>
      {!signed ? <p class="cy-line">{E.signedOut} <a class="cy-btn" href={`/account/?next=${encodeURIComponent('/research-assistant/')}`}>{E.signIn}</a></p>
        : <p class="ra-chips">{['csv', 'xlsx', 'json', 'r'].map((f) => <button class="cy-btn" type="button" disabled={!!busy} onClick={() => go(f)}>{busy === f ? E.preparing : E[f]}</button>)}</p>}
      {msg && <p class="hd-note" role="alert">{msg}</p>}
    </section>
  );
}

function Sessions({ signed, current, onOpen }) {
  const S = T.sessions;
  const [items, setItems] = useState(null), [name, setName] = useState(''), [msg, setMsg] = useState('');
  const load = async () => { const r = await call('/sessions', { auth: true }); setItems(r.ok ? r.data.items : []); };
  useEffect(() => { if (signed) load(); else setItems(null); }, [signed]);
  async function save() {
    if (!name.trim()) return;
    const body = { title: name.trim(), statement: current.text.trim() || null, choices: { choices: current.choices, ...(current.query ? { query: current.query } : {}) } };
    const r = await call('/sessions', { method: 'POST', body, auth: true });
    setMsg(r.ok ? S.saved : r.status === 409 ? S.limit : T.state.error);
    if (r.ok) { setName(''); load(); }
  }
  async function del(id) { const r = await call(`/sessions/${id}`, { method: 'DELETE', auth: true }); if (r.ok) load(); }
  return (
    <section class="hd-panel" aria-labelledby="ra-ss" data-ra-sessions>
      <h2 class="hd-h" id="ra-ss">{S.title}</h2>
      {!signed ? <p class="cy-line">{S.signedOut} <a class="cy-btn" href={`/account/?next=${encodeURIComponent('/research-assistant/')}`}>{T.export.signIn}</a></p> : <>
        <p class="hd-note">{S.note}</p>
        <div class="pf-form"><label class="hb-field"><span>{S.name}</span><input type="text" maxLength={120} value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>
          <button class="cy-btn" type="button" disabled={!name.trim()} onClick={save}>{S.save}</button></div>
        {msg && <p class="hd-note" role="status">{msg}</p>}
        {items && (items.length ? <ul class="ra-list">{items.map((s) => <li><strong>{s.title}</strong> <span class="pf-sub" style="display:inline">{s.updated_at.slice(0, 10)}</span>
          <span class="ra-chips"><button class="cy-btn" type="button" onClick={() => onOpen(s)}>{S.open}</button><button class="cy-btn" type="button" onClick={() => del(s.id)}>{S.delete}</button></span></li>)}</ul> : <p class="cy-line">{S.none}</p>)}
      </>}
    </section>
  );
}

function AiAnswer({ datasets, jurisdictions }) {
  const A = T.ai;
  const [q, setQ] = useState(''), [busy, setBusy] = useState(false), [a, setA] = useState(null), [err, setErr] = useState('');
  async function go(e) {
    e.preventDefault();
    setBusy(true); setErr(''); setA(null);
    const r = await call('/answer', { method: 'POST', auth: true, body: { question: q.trim(), ...(datasets?.length ? { datasets } : {}), ...(jurisdictions?.length ? { jurisdictions } : {}) } });
    setBusy(false);
    if (!r.ok) return setErr(A.unavailable);
    setA(r.data);
  }
  const byId = new Map((a?.sources ?? []).map((s) => [s.id, s]));
  return (
    <section class="hd-panel" aria-labelledby="ra-ai" data-ra-ai>
      <h2 class="hd-h" id="ra-ai">{A.title}</h2>
      <p class="hd-note">{A.note}</p>
      <form onSubmit={go}><label class="hb-field ra-wide"><span>{A.label}</span><textarea rows={2} maxLength={500} value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
        <button class="cy-btn cy-btn--solid" type="submit" disabled={busy || q.trim().length < 8}>{busy ? A.busy : A.go}</button></form>
      {err && <p class="hd-note" role="alert">{err}</p>}
      {a && <>
        {a.insufficient && <p class="cy-line">{A.insufficient}</p>}
        <ul class="ra-list">{a.statements.map((s) => <li data-kind={s.kind}><strong>{A.kinds[s.kind]}:</strong> {s.text} {s.cites.map((c) => <a href={byId.get(c)?.url}>[{c}]</a>)}</li>)}</ul>
        {!!a.limits.length && <><h3 class="hb-h3">{A.limits}</h3><ul class="ra-list">{a.limits.map((l) => <li>{l}</li>)}</ul></>}
        {!!a.sources.length && <><h3 class="hb-h3">{A.sources}</h3><ul class="ra-list">{a.sources.map((s) => <li>[{s.id}] <a href={s.url}>{s.title}</a></li>)}</ul></>}
      </>}
    </section>
  );
}

function Catalogue({ meta }) {
  const C = T.catalogue;
  const yn = (b) => (b ? C.yes : C.no);
  return (
    <details class="hd-panel ra-details" data-ra-catalogue>
      <summary class="hd-h">{C.title}</summary>
      {meta.datasets.map((d) => <article class="ra-block" data-dataset={d.id}>
        <h3 class="hb-h3">{d.page_url ? <a href={d.page_url}>{d.name}</a> : d.name}</h3>
        <p class="pf-sub">{d.can.list_records ? C.lists : C.noList}{d.can.list_records && ` · ${C.jurisdiction}: ${yn(d.can.jurisdiction)} · ${C.year}: ${yn(d.can.year)} · ${C.sector}: ${yn(d.can.sector)} · ${C.words}: ${yn(d.can.words)}`}</p>
        {d.missing_data && <p class="pf-sub">{fill(C.missing, { n: num(d.missing_data.published), nj: num(d.missing_data.without_jurisdiction), ny: num(d.missing_data.without_year) })}{d.missing_data.without_sector != null && fill(C.missingSector, { ns: num(d.missing_data.without_sector) })}</p>}
        {d.limits.map((l) => <p class="hd-note" data-limit={l}>{T.limits[l] ?? l}</p>)}
        {d.coverage && <p class="hd-note"><strong>{C.coverage}:</strong> {d.coverage}</p>}
        {!!d.limitations?.length && <><p class="hd-note" style="margin-bottom:2px"><strong>{C.limitations}:</strong></p><ul class="cv-how">{d.limitations.map((l) => <li>{l}</li>)}</ul></>}
        <p class="pf-sub">{[d.methodology_url && <a href={d.methodology_url}>{C.method}</a>, d.dictionary_url && <a href={`${API_BASE}${d.dictionary_url}`}>{C.dictionary}</a>].filter(Boolean).map((x, i) => <>{i ? ' · ' : ''}{x}</>)}{d.licence && <> · {C.licence}: {d.licence.licence_name ?? d.licence.name ?? d.licence.id}</>}</p>
      </article>)}
      <ul class="cv-how">{Object.values(meta.notes).map((n) => <li>{n}</li>)}</ul>
    </details>
  );
}
