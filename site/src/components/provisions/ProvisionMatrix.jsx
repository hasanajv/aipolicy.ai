// AI Law Provision Matrix — the public view (/ai-law-provisions/). Reads GET /v1/law-provisions/matrix once: approved
// cells only. Four views of the same cells: the matrix (laws × provisions), one law, two to four laws side by side
// (with "differences only"), and one provision across every law. A cell opens a panel with the article, the exact
// words of the official text and the link. A value is always shown as a mark AND a word, never by colour alone.
// Wording: content/law-provisions.json (DRAFT). Colours: the database pages' validated palette (dbviz/lib.js).
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { API_BASE } from '../../lib/api.js';
import { CAT, NEUTRAL, apiEnabled, fill, fmtDate, readState, useJson, writeState } from '../dbviz/lib.js';
import T from '../../content/law-provisions.json';

const KEYS = ['view', 'law', 'laws', 'p', 'diff', 'theme'];
const VIEWS = ['matrix', 'law', 'compare', 'provision'];
/** Mark, colour and tint per value. The colour sits on the mark; the words stay in the text ink. */
const VALUE = {
  present: { mark: '●', color: CAT[0], tint: '#DFF0F1' },
  partial: { mark: '◐', color: CAT[1], tint: '#F5EBD6' },
  absent: { mark: '○', color: '#6B6F7A', tint: '#F1EEE6' },
  not_applicable: { mark: '–', color: '#6B6F7A', tint: 'transparent' },
  unclear: { mark: '?', color: CAT[2], tint: '#E6E8F4' },
};
const label = (v) => T.legend[v] ?? v;
const cut = (s, n) => (s && s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s ?? '');

function Chip({ value, recheck, small }) {
  if (!value) return <span class={`lpm-chip lpm-chip--none${small ? ' lpm-chip--sm' : ''}`}><span class="lpm-chip__mark" aria-hidden="true">·</span>{T.legend.none}</span>;
  const m = VALUE[value] ?? VALUE.unclear;
  return <span class={`lpm-chip lpm-chip--${value}${small ? ' lpm-chip--sm' : ''}`} style={`--lpm-tint:${m.tint}`}>
    <span class="lpm-chip__mark" style={`color:${m.color}`} aria-hidden="true">{m.mark}</span>{label(value)}{recheck && <span class="lpm-chip__re" title={T.legend.recheckDef}>↻<span class="visually-hidden"> {T.legend.recheck}</span></span>}</span>;
}

function structuredRows(provision, s) {
  const out = [];
  for (const f of provision?.structured ?? []) {
    const v = s?.[f.key];
    if (v == null || v === '') continue;
    if (f.kind === 'dates' && Array.isArray(v)) out.push([f.label, <ul class="lpm-dates">{v.map((d) => <li><span class="lpm-dates__d">{/^\d{4}-\d{2}-\d{2}$/.test(d.date) ? fmtDate(d.date) : d.date}</span><span>{d.what}</span></li>)}</ul>]);
    else if (Array.isArray(v)) out.push([f.label, <ul class="lpm-list">{v.map((x) => <li>{String(x)}</li>)}</ul>]);
    else if (f.kind === 'date') out.push([f.label, fmtDate(v)]);
    else if (f.kind === 'number') out.push([f.label, Number(v).toLocaleString('en')]);
    else out.push([f.label, String(v)]);
  }
  return out;
}

function CellPanel({ law, provision, cell, onClose, onProvision }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    ref.current?.focus();
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = ''; prev?.focus?.(); };
  }, []);
  const C = T.cell;
  const rows = cell ? structuredRows(provision, cell.structured) : [];
  return (
    <div class="lpm-panel__back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside class="lpm-panel" role="dialog" aria-modal="true" aria-labelledby="lpm-panel-h">
        <header class="lpm-panel__head">
          <div><p class="lpm-panel__law">{law.short_name} · {law.jurisdiction}</p><h2 id="lpm-panel-h">{provision.label}</h2></div>
          <button type="button" class="lpm-x" ref={ref} onClick={onClose} aria-label={C.close}>×</button>
        </header>
        <div class="lpm-panel__body">
          <p class="lpm-q">{provision.question}</p>
          <p><Chip value={cell?.value} recheck={cell?.under_recheck} /></p>
          {!cell && <p class="lpm-muted">{T.legend.noneDef}</p>}
          {cell?.under_recheck && <p class="lpm-flag">{C.recheck}</p>}
          {cell?.articles && <dl class="lpm-kv"><dt>{C.article}</dt><dd>{cell.articles}</dd></dl>}
          {cell?.quote && <figure class="lpm-quote"><figcaption>{C.quote}</figcaption><blockquote lang={cell.quote_language || 'en'}>{cell.quote}</blockquote>
            {cell.quote_translation && <><figcaption class="lpm-quote__tr">{C.translation}</figcaption><p class="lpm-quote__trtext">{cell.quote_translation}</p></>}</figure>}
          {rows.length > 0 && <dl class="lpm-kv"><dt class="lpm-kv__h">{C.structured}</dt>{rows.map(([k, v]) => <><dt>{k}</dt><dd>{v}</dd></>)}</dl>}
          {cell?.note && <dl class="lpm-kv"><dt>{C.note}</dt><dd>{cell.note}</dd></dl>}
          {cell?.value === 'absent' && <p class="lpm-muted">{C.absentNote}</p>}
          {cell && <p class="lpm-actions"><a class="lpm-btn lpm-btn--ink" href={cell.source_url} target="_blank" rel="noopener noreferrer">{C.source} <span aria-hidden="true">↗</span></a></p>}
          <dl class="lpm-kv lpm-kv--foot">
            <dt>{C.textVersion}</dt><dd>{law.text_version}</dd>
            {cell && <><dt class="visually-hidden">{T.summary.codedOne}</dt><dd>{fill(C.coded, { date: fmtDate(cell.coded_on), v: cell.version })}</dd></>}
          </dl>
          <p class="lpm-links">
            <button type="button" class="lpm-link" onClick={() => onProvision(provision.key)}>{C.seeAll} →</button>
            {law.record_page && <a class="lpm-link" href={law.record_page}>{C.record} →</a>}
          </p>
          <p class="lpm-muted lpm-panel__notice"><strong>{T.common.notice}</strong></p>
        </div>
      </aside>
    </div>
  );
}

function Legend({ values }) {
  return (
    <details class="lpm-legend" open>
      <summary>{T.legend.title}</summary>
      <dl>{values.map((v) => <div><dt><Chip value={v.key} small /></dt><dd>{v.definition}</dd></div>)}
        <div><dt><span class="lpm-chip lpm-chip--sm"><span class="lpm-chip__re" aria-hidden="true">↻</span>{T.legend.recheck}</span></dt><dd>{T.legend.recheckDef}</dd></div></dl>
    </details>
  );
}

/** One row of detail: a provision of one law (used by the one-law view and, stacked, on small screens). */
function DetailRow({ heading, cell, onOpen }) {
  return (
    <button type="button" class="lpm-row" onClick={onOpen}>
      <span class="lpm-row__h">{heading}</span>
      <span class="lpm-row__v"><Chip value={cell?.value} recheck={cell?.under_recheck} small /></span>
      <span class="lpm-row__d">{cell?.articles && <span class="lpm-row__a">{cell.articles}</span>}{cell ? <span class="lpm-row__q">{cut(cell.quote_translation || cell.quote || cell.note, 150)}</span> : null}</span>
      <span class="lpm-row__go" aria-hidden="true">›</span>
    </button>
  );
}

export default function ProvisionMatrix() {
  const [st, setSt] = useState({ view: 'matrix' });
  const [open, setOpen] = useState(null);   // { law, provision }
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const s = readState(KEYS);
    setSt({ view: VIEWS.includes(s.view) ? s.view : s.law ? 'law' : s.p ? 'provision' : 'matrix', ...s });
    const mq = matchMedia('(max-width: 820px)');
    const on = () => setNarrow(mq.matches);
    on(); mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const set = (patch) => setSt((s) => { const n = { ...s, ...patch }; writeState(n, KEYS); return n; });
  const { data, error, loading } = useJson(apiEnabled ? '/v1/law-provisions/matrix' : null);
  const { data: book } = useJson(apiEnabled ? '/v1/law-provisions/codebook' : null);

  const laws = data?.laws ?? [];
  const lawByRef = (ref) => laws.find((l) => l.id === ref || l.record_key === ref || l.record_id === ref);
  const provisions = useMemo(() => {
    const full = new Map((book?.provisions ?? []).map((p) => [p.key, p]));
    return (data?.provisions ?? []).map((p) => ({ ...p, ...(full.get(p.key) ?? {}) }));
  }, [data, book]);
  const themes = data?.themes ?? [];
  const cellOf = (l, p) => data?.cells?.[l]?.[p] ?? null;

  if (!apiEnabled) return <p class="lpm-state">{T.states.offline}</p>;
  if (error === 404) return <p class="lpm-state">{T.states.notPublished}</p>;
  if (error && !data) return <p class="lpm-state">{T.states.error}</p>;
  if (loading && !data) return <p class="lpm-state" aria-busy="true">{T.states.loading}</p>;
  if (!laws.length) return <p class="lpm-state">{T.states.empty}</p>;

  const all = laws.flatMap((l) => Object.values(data.cells[l.id] ?? {}));
  const S = T.summary;
  const law = lawByRef(st.law) ?? laws[0];
  const chosen = (st.laws ? st.laws.split(',').map(lawByRef).filter(Boolean) : laws.slice(0, 3)).slice(0, 4);
  const prov = provisions.find((p) => p.key === st.p) ?? provisions[0];
  const shownThemes = st.theme ? themes.filter((t) => t.key === st.theme) : themes;
  const view = narrow && st.view === 'matrix' ? 'law' : st.view;
  const openCell = (l, p) => setOpen({ law: l, provision: p });
  const csv = `${API_BASE}/v1/law-provisions/matrix.csv${view === 'compare' && chosen.length ? `?laws=${chosen.map((l) => l.id).join(',')}` : ''}`;
  const toggleLaw = (id) => {
    const ids = chosen.map((l) => l.id);
    const next = ids.includes(id) ? ids.filter((x) => x !== id) : ids.length < 4 ? [...ids, id] : ids;
    set({ laws: next.join(',') });
  };
  const differs = (p) => new Set(chosen.map((l) => cellOf(l.id, p.key)?.value ?? 'none')).size > 1;
  const compareRows = provisions.filter((p) => (!st.theme || p.theme === st.theme));
  const diffCount = compareRows.filter(differs).length;

  return (
    <div class="lpm">
      <p class="lpm-draft">{T.common.draft}</p>
      <p class="lpm-plain">{T.page.plain}</p>
      <ul class="lpm-sum" aria-label={T.common.name}>
        <li><strong>{laws.length}</strong> {S.laws}</li>
        <li><strong>{provisions.length}</strong> {S.provisions}</li>
        <li><strong>{all.length}</strong> {S.cells}</li>
        <li><strong>{all.filter((c) => c.quote).length}</strong> {S.quoted}</li>
        <li class="lpm-sum__meta">{data.coded_from === data.coded_to ? fill(S.codedOne, { from: fmtDate(data.coded_from) }) : fill(S.coded, { from: fmtDate(data.coded_from), to: fmtDate(data.coded_to) })} · {fill(S.codebook, { v: data.codebook_version })}
          {all.some((c) => c.under_recheck) ? ` · ${fill(S.recheck, { n: all.filter((c) => c.under_recheck).length })}` : ''}</li>
      </ul>

      <div class="lpm-bar" data-no-print>
        <div class="lpm-tabs" role="tablist" aria-label={T.views.label}>
          {VIEWS.filter((v) => !(narrow && v === 'matrix')).map((v) => <button type="button" role="tab" aria-selected={view === v} class={view === v ? 'is-on' : ''} onClick={() => set({ view: v })}>{T.views[v]}</button>)}
        </div>
        <label class="lpm-pick"><span>{T.matrix.theme}</span>
          <select value={st.theme ?? ''} onChange={(e) => set({ theme: e.currentTarget.value })}><option value="">{T.matrix.showAll}</option>{themes.map((t) => <option value={t.key}>{t.label}</option>)}</select></label>
        <a class="lpm-btn" href={csv} title={T.download.csvNote}>{T.download.csv}</a>
      </div>

      {view === 'matrix' && (
        <div class="lpm-scroll" tabIndex={0} role="region" aria-label={T.matrix.caption}>
          <table class="lpm-grid">
            <caption class="visually-hidden">{T.matrix.caption}</caption>
            <thead><tr><th scope="col" class="lpm-grid__corner">{T.matrix.provision}</th>
              {laws.map((l) => <th scope="col"><button type="button" class="lpm-colh" onClick={() => set({ view: 'law', law: l.id })} title={l.title}><span class="lpm-colh__j">{l.jurisdiction}</span>{l.short_name}</button></th>)}</tr></thead>
            {shownThemes.map((t) => (
              <tbody>
                <tr class="lpm-grid__theme"><th scope="colgroup" colSpan={laws.length + 1}>{t.label}</th></tr>
                {provisions.filter((p) => p.theme === t.key).map((p) => (
                  <tr>
                    <th scope="row"><button type="button" class="lpm-rowh" onClick={() => set({ view: 'provision', p: p.key })} title={p.question}>{p.label}</button></th>
                    {laws.map((l) => { const c = cellOf(l.id, p.key); const m = c ? VALUE[c.value] : null; return (
                      <td><button type="button" class={`lpm-cell lpm-cell--${c?.value ?? 'none'}`} style={m ? `--lpm-tint:${m.tint}` : ''} onClick={() => openCell(l, p)}
                        aria-label={fill(T.matrix.open, { law: l.short_name, provision: p.label, value: c ? label(c.value) : T.legend.none })} title={c ? `${label(c.value)}${c.articles ? ` · ${c.articles}` : ''}` : T.legend.none}>
                        {c ? <><span class="lpm-cell__mark" style={`color:${m.color}`} aria-hidden="true">{m.mark}</span><span class="lpm-cell__t">{label(c.value)}</span>{c.under_recheck && <span class="lpm-cell__re" aria-hidden="true">↻</span>}</> : <span class="lpm-cell__t lpm-cell__t--none">·</span>}
                      </button></td>); })}
                  </tr>))}
              </tbody>))}
          </table>
        </div>
      )}

      {view === 'law' && (
        <section class="lpm-view">
          <label class="lpm-pick lpm-pick--wide"><span>{T.law.pick}</span>
            <select value={law.id} onChange={(e) => set({ law: e.currentTarget.value })}>{laws.map((l) => <option value={l.id}>{l.jurisdiction} — {l.short_name}</option>)}</select></label>
          <div class="lpm-lawbox">
            <h2>{law.title}</h2>
            <dl class="lpm-kv">
              <dt>{T.law.textCoded}</dt><dd>{law.text_version}</dd>
              <dt>{T.law.language}</dt><dd>{law.language_note || law.language.toUpperCase()}</dd>
              <dt>{T.law.official}</dt><dd><a href={law.source_url} target="_blank" rel="noopener noreferrer">{law.source_url.replace(/^https:\/\//, '').slice(0, 70)}</a>{law.source_note && <span class="lpm-muted"> {law.source_note}</span>}</dd>
              <dt>{T.law.record}</dt><dd>{[law.status && `${T.law.status}: ${law.status.replace(/_/g, ' ')}`, law.in_force_on && `${T.law.inForce}: ${fmtDate(law.in_force_on)}`].filter(Boolean).join(' · ')} {law.record_page && <a href={law.record_page}>{T.law.openRecord} →</a>}</dd>
            </dl>
          </div>
          {shownThemes.map((t) => (
            <div class="lpm-group"><h3>{t.label}</h3>
              {provisions.filter((p) => p.theme === t.key).map((p) => <DetailRow heading={p.label} cell={cellOf(law.id, p.key)} onOpen={() => openCell(law, p)} />)}</div>))}
        </section>
      )}

      {view === 'compare' && (
        <section class="lpm-view">
          <fieldset class="lpm-laws"><legend>{T.compare.pick}</legend>
            {laws.map((l) => { const on = chosen.some((x) => x.id === l.id); return <label class={`lpm-lawchip${on ? ' is-on' : ''}`}><input type="checkbox" checked={on} disabled={!on && chosen.length >= 4} onChange={() => toggleLaw(l.id)} />{l.short_name}</label>; })}
            {chosen.length >= 4 && <p class="lpm-muted">{T.compare.max}</p>}
          </fieldset>
          {chosen.length < 2 ? <p class="lpm-state">{T.compare.need}</p> : <>
            <label class="lpm-check"><input type="checkbox" checked={st.diff === '1'} onChange={(e) => set({ diff: e.currentTarget.checked ? '1' : '' })} />{T.compare.diff}</label>
            <p class="lpm-muted" aria-live="polite">{diffCount ? fill(T.compare.diffNote, { n: diffCount, total: compareRows.length }) : T.compare.same}</p>
            <div class="lpm-cmp" style={`--lpm-n:${chosen.length}`}>
              <div class="lpm-cmp__head" aria-hidden="true"><span></span>{chosen.map((l) => <span><small>{l.jurisdiction}</small>{l.short_name}</span>)}</div>
              {shownThemes.map((t) => { const rows = compareRows.filter((p) => p.theme === t.key && (st.diff !== '1' || differs(p))); if (!rows.length) return null; return (
                <div class="lpm-cmp__theme"><h3>{t.label}</h3>
                  {rows.map((p) => (
                    <div class={`lpm-cmp__row${differs(p) ? ' is-diff' : ''}`}>
                      <h4><button type="button" class="lpm-rowh" onClick={() => set({ view: 'provision', p: p.key })}>{p.label}</button></h4>
                      {chosen.map((l) => { const c = cellOf(l.id, p.key); return (
                        <button type="button" class="lpm-cmp__cell" onClick={() => openCell(l, p)} aria-label={fill(T.matrix.open, { law: l.short_name, provision: p.label, value: c ? label(c.value) : T.legend.none })}>
                          <span class="lpm-cmp__law">{l.short_name}</span>
                          <Chip value={c?.value} recheck={c?.under_recheck} small />
                          {c?.articles && <span class="lpm-row__a">{c.articles}</span>}
                          {c && <span class="lpm-row__q">{cut(c.quote_translation || c.quote || c.note, 130)}</span>}
                        </button>); })}
                    </div>))}
                </div>); })}
            </div></>}
        </section>
      )}

      {view === 'provision' && prov && (
        <section class="lpm-view">
          <label class="lpm-pick lpm-pick--wide"><span>{T.provision.pick}</span>
            <select value={prov.key} onChange={(e) => set({ p: e.currentTarget.value })}>{themes.map((t) => <optgroup label={t.label}>{provisions.filter((p) => p.theme === t.key).map((p) => <option value={p.key}>{p.label}</option>)}</optgroup>)}</select></label>
          <div class="lpm-lawbox"><h2>{prov.label}</h2>
            <dl class="lpm-kv"><dt>{T.provision.question}</dt><dd>{prov.question}</dd>{prov.definition && <><dt>{T.provision.definition}</dt><dd>{prov.definition}</dd></>}</dl></div>
          <div class="lpm-group"><h3>{T.provision.across}</h3>
            {laws.map((l) => <DetailRow heading={<><small>{l.jurisdiction}</small>{l.short_name}</>} cell={cellOf(l.id, prov.key)} onOpen={() => openCell(l, prov)} />)}</div>
        </section>
      )}

      {book?.values && <Legend values={book.values} />}
      <section class="lpm-method"><h2>{T.method.title}</h2><ul>{T.method.items.map((x) => <li>{x}</li>)}</ul><p class="lpm-muted">{T.method.limits}</p>
        <p class="lpm-muted"><strong>{T.common.notice}</strong> {T.common.noticeLong}</p></section>
      {open && <CellPanel law={open.law} provision={open.provision} cell={cellOf(open.law.id, open.provision.key)} onClose={() => setOpen(null)} onProvision={(k) => { setOpen(null); set({ view: 'provision', p: k }); }} />}
    </div>
  );
}
