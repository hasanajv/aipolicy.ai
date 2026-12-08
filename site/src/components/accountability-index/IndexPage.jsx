// The aipolicy AI Accountability Index (Phase 6, 7 Dec 2026): table + map, one jurisdiction, and the indicator list of
// the method page. Reads the public API (/v1/accountability-index…), published editions only; "not yet scored" and
// "not recorded" are shown neutrally, never as 0. Every indicator links to the records behind it.
import { useEffect, useState } from 'preact/hooks';
import T from '../../content/accountability-index.json';
import { API_BASE } from '../../lib/api.js';
import { CountMap } from '../dbviz/Charts.jsx';

const P = T.page, J = T.jurisdiction, M = T.method;
const get = (path) => fetch(`${API_BASE}/v1/accountability-index${path}`, { credentials: 'omit' }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
const fmt = (v) => (v == null ? '—' : (Math.round(v * 10) / 10).toLocaleString('en-GB'));
const signed = (v) => (v == null ? '—' : `${v > 0 ? '+' : ''}${fmt(v)}`);
const recorded = (u) => Object.values(u.pillars).reduce((a, p) => a + p.recorded, 0);
const total = (u) => Object.values(u.pillars).reduce((a, p) => a + p.of, 0);
const fill = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));

/** United States: state laws beside the federal-only score (owner decision, 8 Dec 2026). */
function Subnational({ s }) {
  if (!s) return null;
  return (
    <section class="hb-card" style="margin-bottom:16px">
      <h2>{P.subnationalTitle}</h2>
      <p class="aai-muted">{s.note}</p>
      <p><strong>{s.count}</strong> {fill(P.subnationalLaws, { states: s.states })}</p>
      {s.laws.length > 0 && <ul class="aai-refs">{s.laws.map((l) => <li key={l.id}><a href={l.page}>{l.title}</a> ({l.place}){l.official_url && <> · <a href={l.official_url} rel="noopener">{J.officialSource}</a></>}</li>)}</ul>}
    </section>
  );
}

function useData(path) {
  const [s, set] = useState({ loading: true });
  useEffect(() => { if (path == null) return; get(path).then((data) => set({ data }), (e) => set({ error: e })); }, [path]);
  return s;
}

function Table({ units }) {
  const C = P.columns;
  const rows = [...units].sort((a, b) => (a.scored === b.scored ? (a.scored ? (a.rank - b.rank) || a.name.localeCompare(b.name) : a.name.localeCompare(b.name)) : a.scored ? -1 : 1));
  return (
    <div class="aai-wrap">
      <table class="aai-table">
        <thead><tr><th>{C.jurisdiction}</th><th class="num">{C.score}</th><th>{C.rank}</th><th class="num">{C.gap}</th><th class="num">{C.coverage}</th></tr></thead>
        <tbody>
          {rows.map((u) => (
            <tr key={u.code}>
              <td><a href={`/research/index/jurisdiction/?code=${encodeURIComponent(u.code)}`}>{u.name}</a></td>
              <td class="num">{u.scored ? <><span class="aai-bar" style={`width:${Math.round(u.score * 0.6)}px`} aria-hidden="true" /> {fmt(u.score)}</> : <span class="aai-muted">{P.notScored}</span>}</td>
              <td>{u.scored ? u.rank_text : '—'}</td>
              <td class="num">{u.scored ? signed(u.gap) : '—'}</td>
              <td class="num">{recorded(u)} / {total(u)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Overview() {
  const ix = useData('');
  const eds = useData('/editions');
  const cor = useData('/corrections');
  if (ix.loading) return <p class="aai-muted">{P.loading}</p>;
  if (ix.error) return <p class="aai-muted aai-state">{P.unavailable}</p>;
  const d = ix.data, countries = d.units.filter((u) => u.kind === 'country'), states = d.units.filter((u) => u.kind === 'us_state');
  return (
    <>
      <p class="aai-muted">{d.label} · {d.edition} (version {d.version})</p>
      <p class="aai-state">{d.units.some((u) => u.scored) ? fill(P.summary, { scored: d.units.filter((u) => u.scored).length, units: d.units.length }) : P.noneScored}</p>
      <section class="hb-card" style="margin-bottom:16px">
        <h2>{P.mapTitle}</h2><p class="aai-muted">{P.mapSub}</p>
        <CountMap items={countries.map((u) => ({ code: u.code, label: u.name, n: u.scored ? 1 : 0 }))} binary={{ yes: P.mapYes, no: P.mapNo }}
          onPick={(c) => { location.href = `/research/index/jurisdiction/?code=${encodeURIComponent(c)}`; }} />
      </section>
      <section class="hb-card" style="margin-bottom:16px">
        <h2>{P.tableTitle}</h2>
        <Table units={countries} />
        <p class="aai-muted">{P.gapHelp}</p>
        <p class="aai-muted">{P.incidentsNote}</p>
      </section>
      <Subnational s={countries.find((u) => u.code === 'US')?.subnational} />
      {states.length > 0 && <section class="hb-card" style="margin-bottom:16px"><h2>{P.usStatesTitle}</h2><Table units={states} /></section>}
      <section class="hb-card" style="margin-bottom:16px">
        <h2>{P.changesTitle}</h2>
        {!d.changes.length ? <p>{P.noChanges}</p> : (
          <ul>{d.changes.slice(0, 60).map((c, i) => <li key={i}><strong>{c.unit}</strong>{c.indicator ? ` · ${c.indicator}` : ''}: {c.from == null ? J.notRecorded : fmt(c.from)} → {c.to == null ? J.notRecorded : fmt(c.to)}. {c.why}</li>)}</ul>
        )}
      </section>
      <section class="hb-card" style="margin-bottom:16px">
        <h2>{P.downloadsTitle}</h2>
        <ul><li><a href={`${API_BASE}/v1/accountability-index/download.csv`}>{P.csv}</a></li><li><a href={`${API_BASE}/v1/accountability-index/download.xlsx`}>{P.xlsx}</a></li></ul>
        <h2>{P.historyTitle}</h2>
        <ul>{(eds.data?.items ?? []).map((e) => <li key={`${e.edition}-${e.version}`}>{e.edition} · version {e.version} · {e.label}{e.status === 'superseded' ? ' (replaced by a later version)' : ''}</li>)}</ul>
        <h2>{P.correctionsTitle}</h2>
        {(cor.data?.items ?? []).length ? <ul>{cor.data.items.map((c, i) => <li key={i}>{c.corrected_on} · {c.unit}{c.indicator_id ? ` · ${c.indicator_id}` : ''}: {c.what}</li>)}</ul> : <p>{P.noCorrections}</p>}
        <p>{P.challengeText} <a href="/contact/?topic=index-challenge">{P.challenge}</a></p>
      </section>
    </>
  );
}

function Unit() {
  const [code, setCode] = useState(null);
  useEffect(() => { try { setCode(String(new URLSearchParams(location.search).get('code') ?? '').toUpperCase()); } catch { setCode(''); } }, []);
  const u = useData(code ? `/unit/${encodeURIComponent(code)}` : null);
  if (code === '') return <p><a href="/research/index/">{J.back}</a></p>;
  if (u.loading) return <p class="aai-muted">{P.loading}</p>;
  if (u.error) return <p class="aai-muted aai-state">{P.unavailable} <a href="/research/index/">{J.back}</a></p>;
  const d = u.data, x = d.unit;
  const pillars = Object.entries(x.pillars);
  const names = { rules: '1. Rules', practice: '2. Rules in practice', visible: '3. Visible systems', tested: '4. Tested systems', enforcement: '5. Enforcement', redress: '6. Redress' };
  const score = d.over_time.filter((p) => p.measure === 'score');
  return (
    <>
      <h2>{x.name}</h2>
      <p>{x.scored ? <>{P.columns.score}: <strong>{fmt(x.score)}</strong> · {P.columns.rank}: {x.rank_text} · {P.columns.gap}: {signed(x.gap)}</> : <><span class="aai-muted">{P.notScored}</span> · {P.columns.coverage}: {recorded(x)} / {total(x)}</>}</p>
      <Subnational s={x.subnational} />
      {!x.scored && <section class="hb-card" style="margin-bottom:16px"><h3>{J.missingTitle}</h3><ul>{x.missing.map((m) => <li key={m.pillar}>{names[m.pillar]}: {m.indicators.join(', ')}</li>)}</ul></section>}
      <h3>{J.pillarsTitle}</h3>
      <div class="aai-pillars">{pillars.map(([k, p]) => <div class="hb-card" key={k}><strong>{names[k]}</strong><p>{p.score == null ? <span class="aai-muted">{x.scored ? '—' : P.notScored}</span> : fmt(p.score)} · {p.recorded} / {p.of}</p></div>)}</div>
      <h3 style="margin-top:20px">{J.indicatorsTitle}</h3>
      {d.indicators.map((i) => {
        const v = x.indicators[i.id];
        return (
          <div class="aai-ind" key={i.id}>
            <h3>{i.id} · {i.name}: {v.value == null ? <span class="aai-muted">{J.notRecorded}</span> : fmt(v.value)}</h3>
            <p class="aai-muted">{i.rule}</p>
            {v.evidence.length > 0 && <ul class="aai-refs">{v.evidence.map((r) => <li key={`${r.dataset}:${r.id}`}><a href={r.page}>{r.title}</a>{r.via && <> · <em>{P.viaEu}</em></>}{r.official_url && <> · <a href={r.official_url} rel="noopener">{J.officialSource}</a></>}<br /><span class="aai-muted">{r.quote ? `“${r.quote.length > 400 ? r.quote.slice(0, 400) + '…' : r.quote}”` : P.noQuote}</span></li>)}</ul>}
            {v.n > v.evidence.length && <p class="aai-muted">{v.n} {J.records}</p>}
          </div>
        );
      })}
      <h3>{J.overTimeTitle}</h3>
      <p class="aai-muted">{J.overTimeNote}</p>
      {score.length ? <ul>{score.map((p) => <li key={p.period}>{p.period}: {fmt(p.value)}</li>)}</ul> : <p>—</p>}
      <p><a href="/research/index/">{J.back}</a> · <a href={`/contact/?topic=index-challenge&j=${encodeURIComponent(x.code)}`}>{P.challenge}</a></p>
    </>
  );
}

function Method() {
  const m = useData('/method');
  if (m.loading || m.error) return null;
  const C = M.columns;
  return (
    <section class="hb-card">
      <h2>{M.indicatorsTitle}</h2>
      <div class="aai-wrap">
        <table class="aai-table">
          <thead><tr><th>{C.id}</th><th>{C.rule}</th><th>{C.source}</th><th>{C.missing}</th>{m.data.data_today_edition && <th class="num">{C.dataToday} ({m.data.data_today_edition})</th>}</tr></thead>
          <tbody>{m.data.indicators.map((i) => <tr key={i.id}><td><strong>{i.id}</strong> {i.name}</td><td>{i.rule}</td><td>{i.database}</td><td>{i.not_recorded}</td>{m.data.data_today_edition && <td class="num">{i.data_today ?? '—'}</td>}</tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}

export default function IndexPage({ view }) {
  if (view === 'unit') return <Unit />;
  if (view === 'method') return <Method />;
  return <Overview />;
}
