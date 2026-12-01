// Compare jurisdictions (/research/compare/?j=EU,US,GB,CN): the canonical side-by-side comparison of Research & Analysis
// (owner decisions of 1 Dec 2026; replaces /intelligence-hub/compare/ and the jurisdiction mode of
// /intelligence-hub/profiles/compare/, which forward here). GET /v1/analysis/comparison: rows grouped by topic, one
// column per jurisdiction in the reader's order. Every cell: the count (the number the database's own list shows for the
// same filter) linking to that list, and the records behind it, each linked to its page and its source. On a phone the
// table becomes one card per row. The address holds the selection (shareable); CSV export from the API.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Figure, MethodSheet } from '../ds/Figure.jsx';
import { A, C, FG, fill, num, fmtDate, flagOf, safeHref, apiHref, NAME, useAnalysis, useJurisdictions, Status, Provenance, readQuery, writeQuery, codesFrom, Picker, Chips } from './lib.jsx';

const K = A.compare;
const PRESETS = K.presetList.filter(([, cs]) => cs.every((c) => NAME[c]));

function Cell({ cell, name, row }) {
  if (!cell) return <td data-th={name} class="an-c an-c--na"><span class="an-muted">{K.notApplicable}</span></td>;
  const href = safeHref(cell.href);
  return (
    <td data-th={name} class={cell.n ? 'an-c' : 'an-c an-c--zero'} data-n={cell.n}>
      {cell.n ? <p class="an-c__n">{href ? <a href={href} title={K.openList}>{num(cell.n)}</a> : <strong>{num(cell.n)}</strong>}</p>
        : <p class="an-c__none">{C.noRecord}</p>}
      {/* Federal and state laws apart (usability review 1 Dec 2026, fix 12): the two parts add up to the count above. */}
      {cell.split && cell.n > 0 && <p class="an-c__note" data-split>{fill(K.split, { national: num(cell.split.national), subnational: num(cell.split.subnational) })}</p>}
      {row.id === 'law_via_eu' && cell.n > 0 && <p class="an-c__note">{K.viaEuNote}</p>}
      {!!cell.items.length && <ul class="an-c__items">{cell.items.map((x) => (
        <li>{safeHref(x.href) ? <a href={x.href}>{x.title}</a> : <span>{x.title}</span>}
          {/* Only the parts that exist are joined, so a record without a date or note never shows a stray separator. */}
          {(() => { const meta = [x.date ? fmtDate(x.date) : null, x.note].filter((v) => v && v !== 'null').join(' · '); const src = safeHref(x.source_url);
            return (meta || src) && <span class="an-c__meta">{meta}{src && <>{meta ? ' · ' : ''}<a href={src} rel="noopener nofollow" target="_blank">{C.source}<span class="visually-hidden"> ({x.title})</span></a></>}</span>; })()}</li>))}
      </ul>}
      {/* A phone shows two records per cell (styles/analysis.css), so it says how many more from there. */}
      {[[cell.more, ''], [cell.items.length ? cell.n - Math.min(2, cell.items.length) : 0, ' an-c__more--phone']].map(([m, cls]) => m > 0 && (
        <p class={`an-c__more${cls}`}>{href ? <a href={href}>{fill(K.more, { n: num(m) })} →</a> : fill(K.more, { n: num(m) })}</p>))}
    </td>
  );
}

export default function Compare() {
  const [codes, setCodes] = useState(null), [differ, setDiffer] = useState(false), [copied, setCopied] = useState(false);
  useEffect(() => { const q = readQuery(); setCodes(codesFrom(q.j ?? q.countries)); setDiffer(q.differ === '1'); }, []);
  const save = (c, d = differ) => { setCodes(c); setDiffer(d); writeQuery({ j: c, differ: d ? '1' : '' }); };
  const list = codes ?? [];
  const meta = useJurisdictions();
  const has = useMemo(() => (meta ? Object.fromEntries(meta.jurisdictions.map((j) => [j.code, j.has_records])) : null), [meta]);
  const s = useAnalysis(list.length >= 2 ? `/comparison?j=${list.join(',')}` : null);
  const d = s.data;
  const js = d?.jurisdictions ?? [];
  const groups = useMemo(() => {
    if (!d) return [];
    const differs = (r) => new Set(js.map((j) => (j.cells[r.id] ? j.cells[r.id].n : 'na'))).size > 1;
    return Object.entries(d.sections).map(([id, label]) => ({ id, label, rows: d.rows.filter((r) => r.section === id && (!r.eu_only || js.some((j) => j.eu_member)) && (!differ || differs(r))) })).filter((g) => g.rows.length);
  }, [d, differ]);
  // The headline of the figure: in how many rows the counts differ (the rule of "Only rows where the counts differ").
  const diff = useMemo(() => {
    if (!d) return null;
    const rows = d.rows.filter((r) => !r.eu_only || js.some((j) => j.eu_member));
    return { n: rows.filter((r) => new Set(js.map((j) => (j.cells[r.id] ? j.cells[r.id].n : 'na'))).size > 1).length, m: rows.length };
  }, [d]);
  const copy = async () => { try { await navigator.clipboard.writeText(location.href); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard refused */ } };
  return (
    <div class="an" data-compare>
      <section class="an-panel" aria-labelledby="an-pick-h">
        <h2 class="an-h" id="an-pick-h">{K.pick}</h2>
        <p class="an-note">{K.pickHint}</p>
        <Chips codes={list} label={C.jurisdictions} onRemove={(c) => save(list.filter((x) => x !== c))} />
        <Picker id="cmp" taken={list} has={has} onPick={(c) => save([...list, c].slice(0, 4))} />
        <div class="an-presets"><p class="an-field" id="an-presets"><span>{C.presets}</span></p>
          <ul aria-labelledby="an-presets">{PRESETS.map(([label, cs]) => <li><button type="button" class="an-btn an-btn--ghost" aria-pressed={cs.join() === list.join() ? 'true' : 'false'} onClick={() => save(cs)}>{label}</button></li>)}</ul></div>
        {list.length >= 4 && <p class="an-note">{K.full}</p>}
      </section>

      {codes !== null && list.length < 2 ? <p class="an-empty" role="status" data-empty>{list.length ? K.needOneMore : K.needTwo}</p> : <Status s={s}>{d && <>
        <div class="an-toolbar" role="group" aria-label={K.pick}>
          <label class="an-check"><input type="checkbox" checked={differ} onChange={(e) => save(list, e.currentTarget.checked)} /> {K.onlyDiffer}</label>
          <span class="an-toolbar__sp" />
          <button type="button" class="an-btn an-btn--ghost" onClick={copy}>{copied ? K.copied : K.share}</button>
          <a class="an-btn an-btn--ghost" href={apiHref(`/comparison.csv?j=${list.join(',')}`)} download>{K.csv}</a>
        </div>
        <Figure class="an-fig an-fig--cmp" no={fill(FG.no, { n: 1 })} kicker={K.title} title={js.map((j) => j.name).join(' · ')}
          headline={diff ? { value: fill(FG.compare.headline, { n: num(diff.n), m: num(diff.m) }), text: FG.compare.headlineText } : undefined}
          tabs={{ chart: FG.tabs.comparison, method: FG.tabs.method }} foot={fill(FG.compare.foot, { n: js.length })}
          chart={<>
            <nav class="an-topics" aria-label={K.topic}>{groups.map((g) => <a href={`#an-s-${g.id}`}>{g.label}</a>)}</nav>
        <div class="an-cmp-wrap">
          <table class="an-cmp" style={`--cols:${js.length}`}>
            <caption class="visually-hidden">{A.compare.title}: {js.map((j) => j.name).join(', ')}</caption>
            <thead><tr><th scope="col" class="an-cmp__rowh">{K.topic}</th>{js.map((j) => <th scope="col" data-code={j.code}>{flagOf(j.code) && <span aria-hidden="true">{flagOf(j.code)} </span>}{j.name}</th>)}</tr></thead>
            {groups.map((g) => (
              <tbody id={`an-s-${g.id}`} data-section={g.id}>
                <tr class="an-cmp__sec"><th scope="colgroup" colSpan={js.length + 1}>{g.label}</th></tr>
                {g.rows.map((r) => (
                  <tr data-row={r.id}>
                    <th scope="row" class="an-cmp__rowh"><span class="an-cmp__label">{r.label}</span>
                      <details class="an-rule"><summary>{K.rule}</summary><p>{r.rule}</p></details></th>
                    {js.map((j) => <Cell cell={j.cells[r.id]} name={j.name} row={r} />)}
                  </tr>))}
              </tbody>))}
          </table>
        </div>
          </>}
          method={<>
            <MethodSheet rows={[{ k: C.method, v: K.observatoryNote }, { k: FG.trends.computed, v: <Provenance d={d} /> }]} />
          </>} />
        <p class="an-note an-fig__after">{K.noRanking}</p>
      </>}</Status>}
    </div>
  );
}
