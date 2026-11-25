// Research tools: report builder (/reports, printable + Word), Ask aipolicy: research assistant (in build) and the methodology page.
import { useState } from 'preact/hooks';
import { T, useApi, useMeta, post, apiUrl, fmtDate, recordHref, countryHref, fill, apiEnabled } from './lib.js';
import { State, Ext, VerifyBadge, ImplBadge, StatusBadge } from './ui.jsx';
import COUNTRIES from '../../data/hub-countries.json';
import DownloadLink from '../account/DownloadLink.jsx';
import LicenceText from '../LicenceText.jsx';
import { Brand, brandify } from '../Brand.jsx';

const C = T.common;

function Multi({ label, options, value, onChange, size = 6 }) {
  return <label class="hb-field" style="max-width:none;flex:1 1 220px"><span>{label}</span>
    <select multiple size={size} onChange={(e) => onChange([...e.currentTarget.selectedOptions].map((o) => o.value))}>{options.map(([v, l]) => <option value={v} selected={value.includes(v)}>{l}</option>)}</select></label>;
}

function Reports() {
  const R = T.reports;
  const meta = useMeta();
  const [f, setF] = useState({ countries: [], groups: [], sectors: [], kinds: [], from: '', to: '', title: '' });
  const [rep, setRep] = useState(null), [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const body = () => Object.fromEntries(Object.entries(f).filter(([, v]) => (Array.isArray(v) ? v.length : v)));
  const build = async (e) => {
    e.preventDefault();
    if (!f.countries.length && !f.groups.length && !f.sectors.length) return setErr(R.pick);
    setErr(''); setBusy('json');
    const res = await post('/reports', body()).catch(() => null);
    setBusy('');
    if (!res?.ok) return setErr(C.error);
    setRep(await res.json());
  };
  const word = async () => {
    setBusy('docx');
    const res = await post('/reports', { ...body(), format: 'docx' }).catch(() => null);
    setBusy('');
    if (!res?.ok) return setErr(C.error);
    const blob = await res.blob(), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `aipolicy-intelligence-report-${new Date().toISOString().slice(0, 10)}.docx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const exportQs = f.countries.length ? `?country=${f.countries.join(',')}` : '';
  return (
    <>
      <form class="hb-card hb-section" onSubmit={build} data-no-print aria-labelledby="rep-h">
        <h2 class="hb-h3" id="rep-h">{R.title}</h2>
        <div style="display:flex;flex-wrap:wrap;gap:12px">
          <Multi label={R.countries} options={COUNTRIES.map((c) => [c.code, c.name])} value={f.countries} onChange={(v) => setF({ ...f, countries: v.slice(0, 60) })} size={8} />
          <Multi label={R.regions} options={(meta?.groups ?? []).map((g) => [g.code, g.name])} value={f.groups} onChange={(v) => setF({ ...f, groups: v.slice(0, 8) })} size={8} />
          {!!meta?.sectors && <Multi label={R.sectors} options={meta.sectors.map((s) => [s.code, s.name])} value={f.sectors} onChange={(v) => setF({ ...f, sectors: v.slice(0, 8) })} size={8} />}
          <Multi label={R.kinds} options={Object.entries(C.kinds)} value={f.kinds} onChange={(v) => setF({ ...f, kinds: v })} size={8} />
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:12px;align-items:flex-end">
          <label class="hb-field"><span>{R.from}</span><input type="date" value={f.from} onInput={(e) => setF({ ...f, from: e.currentTarget.value })} /></label>
          <label class="hb-field"><span>{R.to}</span><input type="date" value={f.to} onInput={(e) => setF({ ...f, to: e.currentTarget.value })} /></label>
          <label class="hb-field" style="max-width:none;flex:2 1 260px"><span>{R.titleLabel}</span><input type="text" maxLength={200} value={f.title} onInput={(e) => setF({ ...f, title: e.currentTarget.value })} /></label>
          <button class="hb-btn" type="submit" disabled={!!busy || !apiEnabled}>{busy === 'json' ? R.building : R.build}</button>
        </div>
        {err && <p class="hb-note" role="alert" style="margin-top:12px">{err}</p>}
        <p class="hb-small" style="margin:14px 0 0"><strong>{R.export}:</strong> <DownloadLink href={apiUrl(`/export.csv${exportQs}`)}>{R.csv}</DownloadLink> · <DownloadLink href={apiUrl(`/export.json${exportQs}`)}>{R.json}</DownloadLink> <span class="hb-muted">— {R.exportNote}</span></p>
      </form>
      {rep && <article class="hb-card hb-report" aria-labelledby="rep-title">
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end" data-no-print>
          <button type="button" class="hb-btn hb-btn--ghost" onClick={() => print()}>{C.print}</button>
          <button type="button" class="hb-btn" onClick={word} disabled={!!busy}>{busy === 'docx' ? R.building : R.word}</button>
        </div>
        <h2 id="rep-title" style="margin-top:8px">{rep.title}</h2>
        <p class="hb-small hb-muted"><Brand /> Intelligence Hub · {R.extracted} {rep.extracted_at.slice(0, 16).replace('T', ' ')} UTC</p>
        <h3>{R.method}</h3><p style="line-height:1.6">{rep.methodology}</p>
        <h3>{R.limits}</h3><ul>{rep.limitations.map((l) => <li>{l}</li>)}</ul>
        {rep.sections.map((sec) => <section><h2><a href={countryHref(sec.country.slug)}>{sec.country.name}</a></h2>
          {!sec.records.length ? <p class="hb-empty">{R.noRecords}</p> : sec.records.map((r) => <div style="margin-bottom:14px">
            <h3><a href={recordHref(r.id)}>{r.title}</a></h3>
            <p class="hb-small hb-muted" style="margin:0">{[r.type, r.status, ...Object.entries(r.dates).map(([k, v]) => `${T.record.dates[k]} ${fmtDate(v)}`)].filter(Boolean).join(' · ')}</p>
            {r.summary && <p style="margin:6px 0 0;line-height:1.6">{r.summary} <span class="hb-label-ai">{r.summary_origin === 'editor' ? C.editorLabel.split(' — ')[0] : 'AI'}</span></p>}
            <p class="hb-small" style="margin:4px 0 0">{C.sources}: {r.refs.map((n) => <a href={`#ref-${n}`}>[{n}]</a>)}{r.verified ? ` · ${C.verified} ${fmtDate(r.verified)}` : ''}</p>
          </div>)}</section>)}
        {rep.comparison?.countries?.length > 1 && <section><h2>{R.comparison}</h2><div class="hb-table-wrap" tabindex="0" role="region" aria-label={R.comparison}><table class="hb-table"><caption class="visually-hidden">{R.comparison}</caption><thead><tr><th scope="col">{T.compare.dimension}</th>{rep.comparison.countries.map((c) => <th scope="col">{c.name}</th>)}</tr></thead>
          <tbody>{['ai_law', 'model', 'strategy', 'stage', 'f_transparency', 'f_human_oversight', 'f_risk_based'].filter((k) => k in rep.comparison.dimensions).map((k) => <tr><th scope="row">{rep.comparison.dimensions[k]}</th>{rep.comparison.countries.map((c) => { const v = c.dims[k]?.value; return <td>{C.yesNo[v] ?? meta?.stages?.[v]?.label ?? String(v)}</td>; })}</tr>)}</tbody></table></div></section>}
        {!!rep.developments.length && <section><h2>{T.developments.title}</h2><ul>{rep.developments.map((d) => <li>{fmtDate(d.event_on)} {d.country ? `(${d.country}) ` : ''}{d.headline}</li>)}</ul></section>}
        <section><h2>{R.references}</h2><ol class="refs">{rep.references.map((r) => <li id={`ref-${r.n}`}>{[r.publisher, r.title].filter(Boolean).join(': ')} <Ext href={r.url}>{r.url}</Ext>{r.grade ? ` · grade ${r.grade}` : ''}{r.retrieved_at ? ` · retrieved ${fmtDate(r.retrieved_at)}` : ''}</li>)}</ol></section>
      </article>}
    </>
  );
}

function Ask() {
  const A = T.ask;
  const [q, setQ] = useState(''), [country, setCountry] = useState('');
  const [res, setRes] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const go = async (text) => {
    const question = (text ?? q).trim();
    if (question.length < 8) return;
    setQ(question); setBusy(true); setErr(''); setRes(null);
    const r = await post('/ask', { question, ...(country ? { filters: { country: [country] } } : {}) }).catch(() => null);
    setBusy(false);
    if (!r) return setErr(A.unavailable);
    if (r.status === 429) return setErr(A.rateLimited);
    if (!r.ok) return setErr(A.unavailable);
    setRes(await r.json());
  };
  const src = (id) => res?.sources.find((s) => s.id === id);
  return (
    <div class="hb-ask">
      <p class="hb-note" role="note"><strong>{A.badge}.</strong> {A.notice}</p>
      <form class="hb-card hb-section" onSubmit={(e) => { e.preventDefault(); go(); }}>
        <label for="ask-q" class="hb-h3" style="display:block">{A.label}</label>
        <textarea id="ask-q" maxLength={500} placeholder={A.placeholder} value={q} onInput={(e) => setQ(e.currentTarget.value)} />
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-top:10px">
          <label class="hb-field"><span>{A.filters}</span><select value={country} onChange={(e) => setCountry(e.currentTarget.value)}><option value="">{C.all}</option>{COUNTRIES.map((c) => <option value={c.code}>{c.name}</option>)}</select></label>
          <button class="hb-btn" type="submit" disabled={busy || q.trim().length < 8}>{busy ? A.asking : A.ask}</button>
        </div>
        <div style="margin-top:12px;display:flex;flex-wrap:wrap;gap:6px">{A.examples.map((x) => <button type="button" class="hb-btn hb-btn--ghost" style="font-weight:600;font-size:13px" onClick={() => go(x)}>{x}</button>)}</div>
      </form>
      <div aria-live="polite">
        {busy && <p class="hb-muted">{A.asking}</p>}
        {err && <p class="hb-empty" role="alert">{err}</p>}
        {res && <section class="hb-section" aria-label="Answer">
          {res.paragraphs.map((p) => <div class={`hb-para hb-para--${p.kind}`}><small>{p.kind === 'fact' ? A.fact : A.analysis}</small>{p.text}{' '}
            {p.cites.map((c) => { const s = src(c); return s?.record_id ? <a class="hb-cite" href={recordHref(s.record_id)} title={s.title}>[{c}]</a> : <span class="hb-cite">[{c}]</span>; })}</div>)}
          {!!res.gaps.length && <div class="hb-card" style="margin-top:12px"><h3 class="hb-h3">{A.gaps}</h3><ul style="margin:0;padding-left:18px;line-height:1.6">{res.gaps.map((g) => <li>{g}</li>)}</ul></div>}
          {!!res.sources.length && <div class="hb-card" style="margin-top:12px"><h3 class="hb-h3">{A.sources}</h3><ol style="margin:0;padding-left:18px;font-size:14px;line-height:1.6;word-break:break-word">{res.sources.map((s) => <li value={undefined}><strong>[{s.id}]</strong> {s.record_id ? <a href={recordHref(s.record_id)}>{s.title}</a> : s.title}{s.country ? ` · ${s.country}` : ''}{s.status ? ` · ${s.status}` : ''}{s.verified ? ` · ${C.verified} ${fmtDate(s.verified)}` : ''}{s.url && <> · <Ext href={s.url}>{C.source}</Ext></>}{s.excerpt && <blockquote class="hb-quote">{s.excerpt}…</blockquote>}</li>)}</ol></div>}
          {!!res.followups?.length && <div style="margin-top:12px"><h3 class="hb-h3">{A.followups}</h3>{res.followups.map((x) => <button type="button" class="hb-btn hb-btn--ghost" style="margin:0 6px 6px 0;font-weight:600;font-size:13px" onClick={() => go(x)}>{x}</button>)}</div>}
        </section>}
      </div>
    </div>
  );
}

function Methodology() {
  const M = T.methodology;
  const s = useApi('/methodology');
  const d = s.data;
  const toc = [['status', M.statusTitle], ['discovery', M.discoveryTitle], ['sources', M.tiersTitle], ['verification', M.outcomesTitle], ['confidence', M.confidenceTitle], ['statuses', M.statuses], ['implementation', M.implTitle], ['statistics', M.statsTitle], ['monitoring', M.monthlyTitle], ['ai', M.aiTitle], ['indicators', M.indicators], ['limits', M.limits]];
  const Prose = ({ items }) => <div class="hb-prose">{items.map((x) => <p>{brandify(x)}</p>)}</div>;
  return (
    <>
      <nav aria-label={M.toc}><ul class="hb-toc">{toc.map(([id, l]) => <li><a href={`#${id}`}>{l}</a></li>)}</ul></nav>
      <section class="hb-section" id="status"><h2 class="hb-h2">{M.statusTitle}</h2><Prose items={M.statusText} /></section>
      <section class="hb-section" id="discovery"><h2 class="hb-h2">{M.discoveryTitle}</h2><Prose items={M.discoveryText} />
        <div class="hb-grid hb-grid--2" style="margin-top:14px">{M.discoveryCols.map(([h, items]) => <div class="hb-card"><h3 class="hb-h3">{h}</h3><ul class="hb-plain">{items.map((x) => <li>{brandify(x)}</li>)}</ul></div>)}</div></section>
      <State s={s}>{d && <>
        <section class="hb-section" id="sources"><h2 class="hb-h2">{M.tiersTitle}</h2><Prose items={M.tiersText} />
          <dl class="hb-kv" data-tiers>{Object.values(d.sourceTiers).map((v) => <><dt>{v.label}</dt><dd>{v.definition}</dd></>)}</dl>
          <h3 class="hb-h3" style="margin-top:18px">{M.checkTitle}</h3><p class="hb-sub">{M.checkText}</p>
          <ul class="hb-plain">{Object.values(d.checkOutcomes).map((l) => <li>{l}</li>)}</ul></section>
        <section class="hb-section" id="verification"><h2 class="hb-h2">{M.outcomesTitle}</h2><Prose items={M.outcomesText} />
          <dl class="hb-vf-legend" data-outcomes>{Object.entries(d.verificationOutcomes).map(([k, v]) => <div><dt><VerifyBadge outcome={k} label={v.label} /></dt><dd>{v.definition}</dd></div>)}
            <div><dt><VerifyBadge outcome={null} label={d.notVerified.label} /></dt><dd>{d.notVerified.definition}</dd></div></dl></section>
        <section class="hb-section" id="confidence"><h2 class="hb-h2">{M.confidenceTitle}</h2><Prose items={M.confidenceText} />
          <dl class="hb-kv">{M.confidences.map(([t, x]) => <><dt>{t}</dt><dd>{x}</dd></>)}</dl></section>
        <section class="hb-section" id="statuses"><h2 class="hb-h2">{M.statuses}</h2><Prose items={M.statusesText} />
          <p class="hb-note"><strong>{M.proposalRuleTitle}</strong> {M.proposalRule}</p>
          <div class="hb-table-wrap" tabindex="0" role="region" aria-label={M.statuses}><table class="hb-table"><caption class="visually-hidden">{M.statuses}</caption>
            <thead><tr><th scope="col">{M.statusCols[0]}</th><th scope="col">{M.statusCols[1]}</th><th scope="col">{M.statusCols[2]}</th></tr></thead>
            <tbody>{Object.entries(d.legalStatuses).sort((a, b) => a[1].order - b[1].order).map(([k, v]) => <tr><th scope="row"><StatusBadge kind="legal" status={k} meta={{ statuses: { legal: { [k]: v.label } } }} /></th><td>{M.statusGroups[v.group]}</td><td>{v.definition}</td></tr>)}</tbody></table></div>
          <p class="hb-small hb-muted" style="margin:10px 0 0">{M.policyStatuses} {Object.values(d.policyStatuses).join(' · ')}.</p></section>
        <section class="hb-section" id="implementation"><h2 class="hb-h2">{M.implTitle}</h2><Prose items={M.implText} />
          <dl class="hb-vf-legend">{Object.entries(d.implementationStates).map(([k, v]) => <div><dt><ImplBadge state={k} meta={{ implementationStates: d.implementationStates }} /></dt><dd>{v.definition}</dd></div>)}</dl></section>
        <section class="hb-section" id="statistics"><h2 class="hb-h2">{M.statsTitle}</h2><Prose items={M.statsText} />
          <dl class="hb-kv">{Object.entries(d.statistics).map(([k, v]) => <><dt id={`stat-${k}`}>{v.label}{v.of ? <span class="hb-small hb-muted"> ({fill(M.statOf, { what: v.of })})</span> : null}</dt><dd>{v.definition}</dd></>)}</dl>
          <h3 class="hb-h3" style="margin-top:18px">{M.mapTitle}</h3><p class="hb-sub">{M.mapText}</p>
          <dl class="hb-kv">{Object.values(d.mapMetrics).map((v) => <><dt>{v.label}</dt><dd>{v.definition}</dd></>)}</dl></section>
      </>}</State>
      <section class="hb-section" id="monitoring"><h2 class="hb-h2">{M.monthlyTitle}</h2><Prose items={M.monthlyText} /><ol class="hb-plain">{M.monthlySteps.map((x) => <li>{brandify(x)}</li>)}</ol><p class="hb-note" style="margin-top:14px">{M.monthlyNote}</p></section>
      <section class="hb-section" id="ai"><h2 class="hb-h2">{M.aiTitle}</h2><Prose items={M.aiParas} /></section>
      <State s={s}>{d && <section class="hb-section" id="indicators"><h2 class="hb-h2">{M.indicators}</h2><p class="hb-sub">{M.indicatorsText}</p>
        <details class="hb-legendbox"><summary>{M.indicatorsOpen}</summary>
          <dl class="hb-kv" style="margin-top:10px">{Object.entries(d.indicators).map(([k, v]) => <><dt id={`ind-${k}`}>{v.label}</dt><dd>{v.rule}</dd></>)}
            <dt id="ind-institution">{M.institutionRule}</dt><dd>{d.institutionRule}</dd>
            <dt id="ind-eu_law">{T.map.euApplies}</dt><dd>{d.groups.find((g) => g.code === 'eu')?.definition}</dd></dl></details>
        <details class="hb-legendbox" id="stages"><summary>{M.stages}</summary><p class="hb-note" style="margin-top:10px">{d.stageNote}</p><dl class="hb-kv">{Object.values(d.stages).sort((a, b) => a.order - b.order).map((v) => <><dt>{v.label}</dt><dd>{v.rule}</dd></>)}</dl></details>
        <details class="hb-legendbox" id="grades"><summary>{M.grades}</summary><p class="hb-sub" style="margin-top:10px">{M.gradesNote}</p><dl class="hb-kv">{Object.entries(d.grades).map(([k, v]) => <><dt>{k} — {v.label}</dt><dd>{v.definition}</dd></>)}</dl></details>
        <details class="hb-legendbox" id="findings"><summary>{M.findings}</summary><dl class="hb-kv" style="margin-top:10px">{Object.values(d.findings).map((v) => <><dt>{v.label}</dt><dd>{v.definition}</dd></>)}</dl></details>
        <details class="hb-legendbox" id="regions"><summary>{M.regions}</summary><dl class="hb-kv" style="margin-top:10px">{d.groups.map((g) => <><dt>{g.name} <span class="hb-small hb-muted">({fill(M.members, { n: g.members })})</span></dt><dd>{g.definition}{g.sourceUrl && <> <Ext href={g.sourceUrl}>{C.source}</Ext></>}</dd></>)}</dl></details>
      </section>}</State>
      <section class="hb-section" id="limits"><h2 class="hb-h2">{M.limits}</h2><ul class="hb-plain" style="max-width:820px">{M.limitsList.map((x) => <li>{brandify(x)}</li>)}</ul>
        <p class="hb-note" style="margin-top:14px" data-licence><LicenceText text={M.licence} /></p></section>
    </>
  );
}

const VIEWS = { reports: Reports, ask: Ask, methodology: Methodology };
export default function Tools({ view }) { const V = VIEWS[view]; return V ? <V /> : null; }
