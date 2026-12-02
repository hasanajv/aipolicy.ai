// AI Law Provision Matrix — the public view (/ai-law-provisions/), design pass of 1 Dec 2026 (design/design-pass/matrix.html).
// Reads GET /v1/law-provisions/matrix once: approved answers only. One screen:
//   * the matrix: every published law × the 31 provisions as marks (the shape carries the value, the colour repeats it),
//     provisions grouped by theme; AI-specific laws first, general laws relevant to AI (scope_type
//     general_law_ai_relevant: GDPR, BIPA) in their own labelled group behind a divider, with a filter;
//   * Compare, drawn ON the matrix: pick up to four laws by their column heads; the chosen columns are framed, rows that
//     differ get a red band and a red line between the chosen laws, the margin carries "N of 31 differ";
//   * "Differences only"; the comparison sheet (the list form, and the main view on phones);
//   * the cell detail (article, exact quotation in the original language, working translation marked not official,
//     checks, codebook version, approval basis): a side sheet, a bottom sheet on phones;
//   * "Compare definitions": the ai_definition answers side by side (GET /v1/law-provisions/matrix?provisions=ai_definition).
// Counting rules (content/law-provisions-method.json, section 8; methodology audit A7, A8):
//   * every figure is a plain count of published answers; general laws are never counted into AI-law figures;
//   * a provision differs only when every chosen law has a published answer and the values are not all the same; a law
//     without a published answer shows "No published answer" and the row is not counted as a difference.
// Defensive against an older API: a law without scope_type is AI-specific; cells_published is counted from the cells.
// Wording: content/law-provisions.json (DRAFT; new strings under "design", docs/WORDING-PACK-DESIGN-PASS.md).
// Changes over time (S2, package P5): while the history is public (feature provisionHistory, and the API serves
// `history_count`), a cell with more than one published version carries a small "history" mark and its detail draws
// the history strip (HistoryStrip.jsx; content/law-provisions-changes.json, DRAFT).
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { API_BASE } from '../../lib/api.js';
import { apiEnabled, fill, fmtDate, readState, useJson, writeState } from '../dbviz/lib.js';
import T from '../../content/law-provisions.json';
import { Mark, Value, VALUE_KEYS, valueLabel } from './marks.jsx';
import HistoryStrip from './HistoryStrip.jsx';
import StateDutiesStrip from '../state-duties/StateDutiesStrip.jsx';   // S3: "Duties on the state under this law" (a link; shown only while the feature operates)
import HC from '../../content/law-provisions-changes.json';
import { on as featureOn } from '../../lib/features.js';
import X from '../../content/explorer.json';   // "Copy citation" and the citation format, shared with the explorer
import { publicOrigin } from '../../lib/app-mode.js';
import '../../styles/ds.css';
import '../../styles/provisions-ds.css';

const D = T.design;
const KEYS = ['view', 'laws', 'diff', 'scope', 'law', 'p', 'cell'];
const LETTERS = 'ABCD';
const METHOD_HREF = '/ai-law-provisions/methodology/';
export const isGeneral = (l) => l?.scope_type === 'general_law_ai_relevant';
/** A law's name for a column head: without its parenthesis, cut to what the slanted head holds (full name in the title). */
export const headName = (l, n = 25) => { const s = String(l.short_name ?? l.id).replace(/\s*\([^)]*\)\s*$/, '').trim(); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };
const cut = (s, n) => (s && s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, '')}…` : s ?? '');
const langName = (code) => { try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code; } catch { return code; } };
const joinNames = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${D.sheet.and} ${a.at(-1)}`);

/** The compare rule (one place): 'diff' | 'same' | 'none' (a chosen law has no published answer: not compared). */
export function compareRow(cells, chosen, p) {
  const vals = chosen.map((l) => cells?.[l.id]?.[p]?.value);
  if (vals.some((v) => !v)) return 'none';
  return new Set(vals).size > 1 ? 'diff' : 'same';
}

/** Which group a definition belongs to, by a written rule on the term the answer records (structured.term):
 *  'general' when one of the terms defined is artificial intelligence, an AI system or an AI model as such;
 *  'narrow' when only a narrower technology or service is defined; 'none' when the answer is "Not found". */
export function definitionGroup(cell) {
  if (!cell || cell.value === 'absent' || cell.value === 'not_applicable') return 'none';
  const term = String(cell.structured?.term ?? '');
  const parts = term.split(/[;,]/).flatMap((x) => [x.replace(/\([^)]*\)/g, ''), ...[...x.matchAll(/\(([^)]*)\)/g)].map((m) => m[1])]).map((x) => x.trim().toLowerCase()).filter(Boolean);
  const general = /^(artificial intelligence|ai)( system| model|-related technology)?s?$|^(sistema|sistemi|modello|modelli) di intelligenza artificiale$|^intelligenza artificiale$/;
  return parts.some((x) => general.test(x)) ? 'general' : 'narrow';
}

function structuredRows(provision, s) {
  const out = [];
  for (const f of provision?.structured ?? []) {
    const v = s?.[f.key];
    if (v == null || v === '') continue;
    if (f.kind === 'dates' && Array.isArray(v)) out.push([f.label, <ul class="mx-dates">{v.map((d) => <li><span class="ds-mono">{/^\d{4}-\d{2}-\d{2}$/.test(d.date) ? fmtDate(d.date) : d.date}</span> {d.what}</li>)}</ul>]);
    else if (Array.isArray(v)) out.push([f.label, v.map(String).join('; ')]);
    else if (f.kind === 'date') out.push([f.label, fmtDate(v)]);
    else if (f.kind === 'number') out.push([f.label, Number(v).toLocaleString('en')]);
    else out.push([f.label, String(v)]);
  }
  return out;
}

function ScopeTag({ law, L }) {
  return isGeneral(law) ? <span class="ds-tag mx-gentag">{L.kindGeneral}</span> : null;
}

/** The exact words: original language first; a working translation is marked as not official. */
function Words({ cell, law, clamp }) {
  if (!cell?.quote) return null;
  return (
    <>
      <blockquote class={`ds-quote${clamp ? ' mx-clamp' : ''}`} lang={cell.quote_language || law.language || 'en'}>“<mark>{cell.quote}</mark>”
        {!clamp && <footer>{[law.short_name, cell.articles, D.zoom.exact].filter(Boolean).join(' · ')}{cell.quote_language && cell.quote_language !== 'en' ? ` · ${D.zoom.original}: ${langName(cell.quote_language)}` : ''}</footer>}
      </blockquote>
      {cell.quote_translation && <p class={`mx-tr${clamp ? ' mx-clamp' : ''}`}><span class="mx-tr__k">{T.cell.translation}</span> {cell.quote_translation}</p>}
    </>
  );
}

/** "Copy citation" for one cell (UX review, 2 Dec 2026; usability review 2, task 1.2: a cell could not be cited). The same
 *  citation format as every database record in the explorer (content/explorer.json text.citeText); the address is the
 *  cell's own link (?cell=…), on the website's address in the app. */
function CiteCell({ law, provision, cell }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    const url = `${publicOrigin()}${location.pathname}${location.search}`;
    const text = fill(X.text.citeText, { year: String(cell.coded_on ?? '').slice(0, 4) || new Date().getUTCFullYear(), title: `${law.short_name}, ${cell.articles || provision.label}: ${provision.label}`,
      name: T.page.title, id: `${law.id}~${provision.key}`, url, date: fmtDate(new Date().toISOString().slice(0, 10)) });
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2400); } catch { window.prompt(X.ui.copyCite, text); }
  };
  return <button type="button" class="ds-btn ds-btn--line mx-btn-s" onClick={copy} aria-live="polite">{done ? '✓ ' + X.ui.copyCite : X.ui.copyCite}</button>;
}

/** The cell detail: a side sheet (a bottom sheet on phones). Esc or × closes; focus returns to where it was opened. */
function CellZoom({ law, provision, cell, L, onClose }) {
  const x = useRef(null);
  useEffect(() => { x.current?.focus({ preventScroll: true }); }, [law.id, provision.key]);
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  const Z = D.zoom, C = T.cell;
  const rows = cell ? structuredRows(provision, cell.structured) : [];
  const quoteChecked = cell?.quote && (cell.value === 'present' || cell.value === 'partial');
  return (
    <aside class="mx-zoom" role="dialog" aria-modal="false" aria-labelledby="mx-zoom-h" data-no-justify>
      <div class="mx-zoom__top"><p class="ds-key">{Z.key} · {law.short_name}</p><button type="button" class="mx-x" ref={x} onClick={onClose} aria-label={Z.close}>×</button></div>
      <h2 id="mx-zoom-h">{provision.label}</h2>
      <p class="mx-zoom__q">{provision.question}</p>
      {isGeneral(law) && <p class="mx-zoom__gen"><ScopeTag law={law} L={L} /> {L.generalLine}</p>}
      <div class="mx-zoom__v"><Value v={cell?.value} size={16} /><span class="mx-zoom__a">{cell ? cell.articles || Z.noArticle : ''}</span></div>
      {!cell && <p class="mx-zoom__n">{T.legend.noneDef}</p>}
      {cell?.under_recheck && <p class="mx-zoom__flag">{C.recheck}</p>}
      <Words cell={cell} law={law} />
      {rows.length > 0 && <dl class="mx-kv"><dt class="mx-kv__h">{C.structured}</dt>{rows.map(([k, v]) => <><dt>{k}</dt><dd>{v}</dd></>)}</dl>}
      {cell?.note && <p class="mx-zoom__n"><b>{C.note}.</b> {cell.note}</p>}
      {featureOn('provisionHistory') && cell?.history_count > 1 && <HistoryStrip lawId={law.id} provisionKey={provision.key} />}
      {cell?.value === 'absent' && <p class="mx-zoom__n mx-zoom__n--muted">{C.absentNote}</p>}
      {cell && (
        <>
          <p class="ds-key ds-key--ink mx-zoom__k">{Z.checks}</p>
          <ul class="mx-checks">
            {quoteChecked && <li><span class="ds-tick" aria-hidden="true"></span><span>{Z.checkQuote}</span></li>}
            <li><span class="ds-tick" aria-hidden="true"></span><span>{fill(Z.checkText, { text: law.text_version })}</span></li>
            <li><span class="ds-tick" aria-hidden="true"></span><span>{fill(Z.codedOn, { date: fmtDate(cell.coded_on) })} · {fill(Z.codebook, { v: cell.codebook_version ?? law.codebook_version ?? '' })} · {fill(C.coded, { date: fmtDate(cell.coded_on), v: cell.version }).split(' · ').pop()}</span></li>
          </ul>
          <p class="ds-key ds-key--ink mx-zoom__k">{Z.basis}</p>
          <p class="mx-zoom__n">{cell.approved_on ? `${fill(Z.approved, { date: fmtDate(cell.approved_on) })}. ` : ''}{cell.approval_basis_label ?? Z.basisText} <a href={`${METHOD_HREF}#approval`}>{D.notes.methodLink} →</a></p>
          <div class="mx-zoom__btns">
            <a class="ds-btn ds-btn--ink mx-btn-s" href={cell.source_url || law.source_url} target="_blank" rel="noopener noreferrer">{C.source} <span aria-hidden="true">↗</span></a>
            {law.record_page && <a class="ds-btn ds-btn--line mx-btn-s" href={law.record_page}>{C.record}</a>}
            <CiteCell law={law} provision={provision} cell={cell} />
          </div>
        </>
      )}
      <p class="mx-zoom__notice"><b>{T.common.notice}</b></p>
    </aside>
  );
}

/** "Compare definitions": the exact words of each law's definition, grouped. General laws stand apart and are not counted. */
function Definitions({ data, laws, book, L, onOpen }) {
  const { data: own } = useJson('/v1/law-provisions/matrix?provisions=ai_definition');
  const cells = own?.cells ?? data.cells;
  const prov = (book?.provisions ?? data.provisions).find((p) => p.key === 'ai_definition') ?? { key: 'ai_definition', label: '' };
  const cellOf = (l) => cells?.[l.id]?.ai_definition ?? null;
  const ai = laws.filter((l) => !isGeneral(l)), gen = laws.filter(isGeneral);
  const G = D.definitions;
  const groups = ['general', 'narrow', 'none'].map((k) => ({ k, laws: ai.filter((l) => cellOf(l) && definitionGroup(cellOf(l)) === k) }));
  const unpublished = ai.filter((l) => !cellOf(l));
  const Card = ({ l }) => { const c = cellOf(l); return (
    <article class="mx-def">
      <header><p class="mx-def__j">{l.jurisdiction}</p><h4>{l.short_name}</h4><ScopeTag law={l} L={L} /></header>
      <p class="mx-def__v"><Value v={c?.value} />{c?.articles && <span class="mx-art">{c.articles}</span>}</p>
      {c?.structured?.term && <p class="mx-def__t"><span class="mx-tr__k">{G.term}</span> {c.structured.term}</p>}
      {c?.quote ? <Words cell={c} law={l} clamp /> : c ? <p class="mx-def__n">{cut(c.note, 220)}</p> : <p class="mx-def__n">{T.legend.noneDef}</p>}
      {c && <button type="button" class="mx-open" onClick={(e) => onOpen(l, prov, e.currentTarget)}>{D.sheet.read}</button>}
    </article>); };
  return (
    <section class="mx-defs" aria-labelledby="mx-defs-h">
      <div class="ds-sec-head"><div><p class="ds-key">{G.key}</p><h2 id="mx-defs-h">{G.title}</h2></div><p>{G.intro} {G.rule}</p></div>
      {prov.question && <p class="mx-defs__q"><b>{prov.label}.</b> {prov.question}</p>}
      {groups.map((g) => g.laws.length > 0 && (
        <section class="mx-defgroup" aria-labelledby={`mx-defg-${g.k}`}>
          <header class="mx-defgroup__h"><h3 id={`mx-defg-${g.k}`}>{G.groups[g.k].title}</h3><span class="mx-count">{g.laws.length === 1 ? G.countOne : fill(G.count, { n: g.laws.length })}</span><p>{G.groups[g.k].text}</p></header>
          <div class="mx-defgrid">{g.laws.map((l) => <Card l={l} />)}</div>
        </section>))}
      {unpublished.length > 0 && <p class="ds-note">{D.legend.none}: {unpublished.map((l) => l.short_name).join(', ')}</p>}
      {gen.length > 0 && (
        <section class="mx-defgroup mx-defgroup--gen" aria-labelledby="mx-defg-gen">
          <header class="mx-defgroup__h"><h3 id="mx-defg-gen">{G.generalTitle}</h3><span class="mx-count">{gen.length === 1 ? G.countOne : fill(G.count, { n: gen.length })}</span><p>{L.generalLine} {G.generalNote}</p></header>
          <div class="mx-defgrid">{gen.map((l) => <Card l={l} />)}</div>
        </section>)}
      {!ai.length && !gen.length && <p class="mx-state">{D.scope.empty}</p>}
    </section>
  );
}

export default function ProvisionMatrix({ labels }) {
  const L = labels ?? { kindAi: D.summary.aiLaws, kindGeneral: D.scope.generalTag, generalLine: '' };
  const [st, setSt] = useState({});
  const [open, setOpen] = useState(null);   // { law, p }
  const [all, setAll] = useState(false);     // comparison sheet: every differing provision
  const opener = useRef(null), root = useRef(null), ready = useRef(false);
  useEffect(() => {
    const s = readState(KEYS);
    setSt(s); ready.current = true;
    if (s.cell) { const [law, p] = s.cell.split('~'); if (law && p) setOpen({ law, p }); }
    // the bar sticks under the site header, whatever its height
    const head = document.querySelector('header.site-header');
    const top = () => root.current?.style.setProperty('--mx-top', `${head?.offsetHeight ?? 0}px`);
    top(); addEventListener('resize', top);
    return () => removeEventListener('resize', top);
  }, []);
  const set = (patch) => setSt((s) => { const n = { ...s, ...patch }; writeState(n, KEYS); return n; });
  const { data, error, loading } = useJson(apiEnabled ? '/v1/law-provisions/matrix' : null);
  const { data: book } = useJson(apiEnabled ? '/v1/law-provisions/codebook' : null);

  const lawsAll = data?.laws ?? [];
  const provisions = useMemo(() => {
    const full = new Map((book?.provisions ?? []).map((p) => [p.key, p]));
    return (data?.provisions ?? []).map((p) => ({ ...p, ...(full.get(p.key) ?? {}) }));
  }, [data, book]);
  // keep exactly one cell in the tab order (roving tabindex, kept in the DOM so that arrow keys cost no re-render)
  useEffect(() => {
    const t = root.current?.querySelector('table.mx'); if (!t) return;
    if (!t.querySelector('.mx-cell[tabindex="0"]')) t.querySelector('.mx-cell')?.setAttribute('tabindex', '0');
  });

  if (!apiEnabled) return <p class="mx-state">{T.states.offline}</p>;
  if (error === 404) return <p class="mx-state">{T.states.notPublished}</p>;
  if (error && !data) return <p class="mx-state" role="alert">{T.states.error}</p>;
  if (loading && !data) return <p class="mx-state" aria-busy="true">{T.states.loading}</p>;
  if (!lawsAll.length) return <p class="mx-state">{T.states.empty}</p>;

  const themes = data.themes ?? [];
  const cellOf = (l, p) => data.cells?.[l]?.[p] ?? null;
  const cellsOf = (ls) => ls.flatMap((l) => Object.values(data.cells?.[l.id] ?? {}));
  const scope = st.scope === 'ai' || st.scope === 'general' ? st.scope : '';
  const aiAll = lawsAll.filter((l) => !isGeneral(l)), genAll = lawsAll.filter(isGeneral);
  const ai = scope === 'general' ? [] : aiAll, gen = scope === 'ai' ? [] : genAll;
  const laws = [...ai, ...gen];
  const byRef = (ref) => laws.find((l) => l.id === ref || l.record_key === ref || l.record_id === ref);
  // chosen laws: ?laws=a,b (at most four) · ?laws=none · ?law=a (from a record page) · otherwise the first three in page order
  const chosen = (st.laws === 'none' ? [] : st.laws ? st.laws.split(',').map(byRef).filter(Boolean) : st.law && byRef(st.law) ? [byRef(st.law)] : laws.slice(0, 3)).slice(0, 4);
  const on = chosen.length >= 2;
  const view = st.view === 'definitions' ? 'definitions' : 'matrix';
  const diffOnly = on && st.diff === '1';
  const state = Object.fromEntries(provisions.map((p) => [p.key, on ? compareRow(data.cells, chosen, p.key) : 'same']));
  const nDiff = provisions.filter((p) => state[p.key] === 'diff').length, nNone = on ? provisions.filter((p) => state[p.key] === 'none').length : 0;
  const rows = provisions.filter((p) => !diffOnly || state[p.key] === 'diff');
  const firstRow = rows[0]?.key, lastRow = rows.at(-1)?.key;
  // the columns as drawn: AI-specific laws, the divider, the general laws
  const cols = [...ai.map((l) => ({ l })), ...(ai.length && gen.length ? [{ gap: true }] : []), ...gen.map((l) => ({ l }))];
  const selIdx = cols.map((c, i) => (c.l && chosen.includes(c.l) ? i : -1)).filter((i) => i >= 0);
  const lo = Math.min(...selIdx), hi = Math.max(...selIdx);
  const toggle = (l) => {
    const ids = chosen.map((x) => x.id);
    const next = ids.includes(l.id) ? ids.filter((x) => x !== l.id) : ids.length < 4 ? [...ids, l.id] : ids;
    set({ laws: next.length ? next.join(',') : 'none', law: '' }); setAll(false);
  };
  const openCell = (l, p, from) => { opener.current = from ?? document.activeElement; setOpen({ law: l.id, p: p.key }); set({ cell: `${l.id}~${p.key}` }); };
  const closeCell = () => { setOpen(null); set({ cell: '' }); const el = opener.current; opener.current = null; (el?.isConnected ? el : root.current?.querySelector('.mx-cell[tabindex="0"]'))?.focus?.({ preventScroll: true }); };
  const openLaw = open && lawsAll.find((l) => l.id === open.law), openProv = open && provisions.find((p) => p.key === open.p);
  const qs = new URLSearchParams({ ...(on ? { laws: chosen.map((l) => l.id).join(',') } : {}), ...(scope ? { scope_type: scope === 'ai' ? 'ai_specific' : 'general_law_ai_relevant' } : {}) }).toString();
  const csv = `${API_BASE}/v1/law-provisions/matrix.csv${qs ? `?${qs}` : ''}`, json = `${API_BASE}/v1/law-provisions/matrix${qs ? `?${qs}` : ''}`;
  const S = D.summary, C = D.compare;

  // arrow keys move between cells (Home / End: first / last law of the row); the focused cell is the one in the tab order
  const onKey = (e) => {
    const b = e.target.closest?.('.mx-cell'); if (!b) return;
    const move = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0], Home: [0, -99], End: [0, 99] }[e.key];
    if (!move) return;
    e.preventDefault();
    const r = rows.findIndex((p) => p.key === b.dataset.p), c = laws.findIndex((l) => l.id === b.dataset.l);
    const nr = Math.max(0, Math.min(rows.length - 1, r + move[0])), nc = Math.max(0, Math.min(laws.length - 1, c + move[1]));
    e.currentTarget.querySelector(`.mx-cell[data-l="${laws[nc].id}"][data-p="${rows[nr].key}"]`)?.focus();
  };
  const onFocus = (e) => {
    const b = e.target.closest?.('.mx-cell'); if (!b) return;
    e.currentTarget.querySelectorAll('.mx-cell[tabindex="0"]').forEach((x) => { if (x !== b) x.setAttribute('tabindex', '-1'); });
    b.setAttribute('tabindex', '0');
  };
  const cellLabel = (l, p, c) => fill(c?.articles ? D.grid.cellArticle : D.grid.cell, { law: l.short_name, provision: p.label, value: valueLabel(c?.value), article: c?.articles }) + (c?.history_count > 1 && featureOn('provisionHistory') ? ` ${HC.ui.historyMarkLabel}.` : '');
  const colCls = (i) => { const c = cols[i]; const sel = selIdx.includes(i); return `${c.l && isGeneral(c.l) ? ' is-gen' : ''}${sel ? ' is-sel' : on && !c.gap ? ' is-off' : ''}`; };

  const figs = (ls) => { const cs = cellsOf(ls); return { laws: ls.length, cells: cs.length, quoted: cs.filter((c) => c.quote).length, recheck: cs.filter((c) => c.under_recheck).length }; };
  const main = ai.length ? figs(ai) : figs(gen), genF = figs(gen);
  const sheetRows = on ? provisions.filter((p) => state[p.key] === 'diff') : chosen.length === 1 ? provisions : [];

  return (
    <div class={`mx-root${open ? ' has-zoom' : ''}`} ref={root} data-no-justify>
      <div class="ds-wrap ds-wrap--r">
        <ul class="mx-sum" aria-label={S.label}>
          <li><b>{main.laws}</b>{ai.length ? S.aiLaws : S.generalLaws}</li>
          <li><b>{provisions.length}</b>{S.provisions}</li>
          <li><b>{main.cells}</b>{S.answers}</li>
          <li><b>{main.quoted}</b>{S.quoted}</li>
        </ul>
        <p class="ds-note mx-sum__meta">
          {data.coded_from === data.coded_to ? fill(T.summary.codedOne, { from: fmtDate(data.coded_from) }) : fill(T.summary.coded, { from: fmtDate(data.coded_from), to: fmtDate(data.coded_to) })} · {fill(T.summary.codebook, { v: data.codebook_version })}
          {main.recheck ? ` · ${fill(T.summary.recheck, { n: main.recheck })}` : ''}
          {!ai.length && gen.length ? ` · ${S.generalOnly}` : ''}
        </p>
        {ai.length > 0 && gen.length > 0 && <p class="mx-sum__gen"><span class="ds-tag mx-gentag">{L.kindGeneral}</span> {fill(gen.length === 1 ? S.generalOne : S.generalMany, { n: gen.length, cells: genF.cells })}</p>}
        <div class="mx-notes">
          <p><b>{T.common.notice}</b> {T.common.noticeLong}</p>
          <p><b>{D.notes.checkedTitle}</b> {D.notes.checked} <a href={METHOD_HREF}>{D.notes.methodLink} →</a></p>
        </div>
      </div>

      <div class="mx-bar" data-no-print>
        <div class="ds-wrap ds-wrap--r mx-bar__in">
          <div class="mx-tabs" role="tablist" aria-label={D.tabs.label}>
            {['matrix', 'definitions'].map((v) => <button type="button" role="tab" id={`mx-tab-${v}`} aria-selected={view === v} aria-controls="mx-panel" class="ds-tb" onClick={() => set({ view: v === 'matrix' ? '' : v })}>{D.tabs[v]}</button>)}
          </div>
          {genAll.length > 0 && (
            <div class="mx-scope" role="group" aria-label={D.scope.label}>
              <span class="mx-scope__k">{D.scope.label}</span>
              {[['', D.scope.all], ['ai', D.scope.ai], ['general', D.scope.general]].map(([k, t]) => <button type="button" class="ds-tb" aria-pressed={scope === k} onClick={() => { set({ scope: k, laws: '', law: '' }); setAll(false); }}>{t}</button>)}
            </div>)}
          <div class="mx-dl"><a class="ds-btn ds-btn--line mx-btn-s" href={csv} title={T.download.csvNote}>{T.download.csv}</a><a class="mx-dl__json" href={json}>{D.download.json}</a><span class="mx-dl__n">{D.download.note}</span></div>
        </div>
      </div>

      <div id="mx-panel" role="tabpanel" aria-labelledby={`mx-tab-${view}`}>
        {view === 'definitions' ? <div class="ds-wrap ds-wrap--r"><Definitions data={data} laws={laws} book={book} L={L} onOpen={openCell} /></div> : (
          <>
            <div class="ds-wrap ds-wrap--r">
              <div class="mx-cmp">
                <p class="ds-key mx-cmp__k">{C.key}</p>
                <div class="mx-sel" aria-live="polite">
                  {chosen.map((l, k) => <button type="button" class="mx-lawchip" onClick={() => toggle(l)} aria-label={fill(C.remove, { law: l.short_name })}><span class="ds-num">{LETTERS[k]}</span>{headName(l, 34)}{isGeneral(l) && <span class="mx-lawchip__g">{D.scope.generalTag}</span>}</button>)}
                  {on ? <span class="mx-sel__n"><b>{fill(C.differ, { n: nDiff, total: provisions.length })}</b>{nNone > 0 && <> · {fill(C.notCompared, { n: nNone })}</>}{nDiff === 0 && nNone === 0 && <> · {T.compare.same}</>}</span>
                    : <span class="mx-sel__n">{chosen.length ? C.one : C.none}</span>}
                  {chosen.length >= 4 && <span class="mx-sel__n">{T.compare.max}</span>}
                </div>
                <div class="mx-cmp__r">
                  <label class="mx-sw"><input type="checkbox" checked={st.diff === '1'} disabled={!on} onChange={(e) => set({ diff: e.currentTarget.checked ? '1' : '' })} /><span>{C.diffOnly}</span></label>
                  <button type="button" class="ds-tb" onClick={() => { set({ laws: 'none', law: '', diff: '' }); setAll(false); }} disabled={!chosen.length}>{C.clear}</button>
                </div>
              </div>
              <ul class="mx-legend" aria-label={D.legend.label}>
                {(data.values?.map((v) => v.key) ?? VALUE_KEYS).map((k) => <li><Value v={k} /></li>)}
                <li><Value v={null} /></li>
                {(main.recheck > 0 || genF.recheck > 0) && <li><span class="mx-re" aria-hidden="true">↻</span>{T.legend.recheck}</li>}
                {featureOn('provisionHistory') && Object.values(data.cells ?? {}).some((r) => Object.values(r).some((c) => c?.history_count > 1)) && <li><span class="mx-hist mx-hist--legend" aria-hidden="true"></span>{HC.ui.historyMarkLabel} · <a href="/ai-law-provisions/changes/">{HC.page.title}</a></li>}
                <li class="ds-note">{D.legend.shape}</li>
              </ul>
              <p class="ds-note mx-hint">{C.hint} {C.keys}</p>
            </div>

            <div class="ds-wrap mx-gridwrap">
              {laws.length === 0 ? <p class="mx-state">{D.scope.empty}</p> : (
                <div class="mx-scroll" tabIndex={0} role="region" aria-label={T.matrix.caption}>
                  <div class={`mx-stage${on ? ' is-cmp' : ''}`} style={`--n:${laws.length}; --gaps:${cols.length - laws.length}`}>
                    <table class="mx" onKeyDown={onKey} onFocusCapture={onFocus}>
                      <caption class="ds-sr">{T.matrix.caption}</caption>
                      <colgroup><col class="mx-c0" />{cols.map((c) => <col class={c.gap ? 'mx-cg' : 'mx-cl'} />)}</colgroup>
                      <thead>
                        <tr class="mx-heads">
                          <th scope="col" class="mx-corner">{T.matrix.provision}</th>
                          {cols.map((c, i) => c.gap ? <td class="mx-gap" aria-hidden="true"></td> : (() => { const k = chosen.indexOf(c.l); return (
                            <th scope="col" class={colCls(i)}>
                              <button type="button" class="mx-colh" aria-pressed={k >= 0} disabled={k < 0 && chosen.length >= 4} onClick={() => toggle(c.l)} title={`${c.l.short_name} · ${c.l.jurisdiction}`}
                                aria-label={fill(C.pick, { law: c.l.short_name, jurisdiction: c.l.jurisdiction }) + (isGeneral(c.l) ? ` ${L.kindGeneral}.` : '')}>
                                {k >= 0 ? <span class="ds-num">{LETTERS[k]}</span> : <i>{c.l.country ?? ''}</i>}{headName(c.l)}
                              </button>
                            </th>); })())}
                        </tr>
                        {gen.length > 0 && (
                          <tr class="mx-groups" aria-hidden="true">
                            <td></td>
                            {cols.map((c, i) => <td class={c.gap ? 'mx-gap' : colCls(i)}>{c.l && c.l === ai[0] && <span class="mx-grp">{S.aiLaws} · {ai.length}</span>}{c.l && c.l === gen[0] && <span class="mx-grp mx-grp--gen">{D.scope.general} · {gen.length}</span>}</td>)}
                          </tr>)}
                      </thead>
                      {themes.map((t) => { const rs = rows.filter((p) => p.theme === t.key); if (!rs.length) return null; return (
                        <tbody>
                          <tr class="mx-theme"><th scope="rowgroup">{t.label}</th>{cols.map((c, i) => <td class={`${c.gap ? 'mx-gap' : colCls(i)}${rs[0].key === firstRow ? ' is-first' : ''}`}></td>)}</tr>
                          {rs.map((p) => { const s = state[p.key]; return (
                            <tr class={on ? `is-${s}` : ''}>
                              <th scope="row" title={p.question}>{p.label}</th>
                              {cols.map((c, i) => { const ln = on && s === 'diff' && i >= lo && i <= hi ? ` is-ln${i === lo ? ' is-ln-a' : ''}${i === hi ? ' is-ln-b' : ''}` : '';
                                if (c.gap) return <td class={`mx-gap${ln}`} aria-hidden="true"></td>;
                                const cell = cellOf(c.l.id, p.key);
                                return (
                                  <td class={`${colCls(i)}${ln}${p.key === lastRow ? ' is-last' : ''}`}>
                                    <button type="button" class={`mx-cell${open && open.law === c.l.id && open.p === p.key ? ' is-open' : ''}`} tabIndex={-1} data-l={c.l.id} data-p={p.key} aria-label={cellLabel(c.l, p, cell)} title={`${valueLabel(cell?.value)}${cell?.articles ? ` · ${cell.articles}` : ''}`}
                                      onClick={(e) => openCell(c.l, p, e.currentTarget)}><Mark v={cell?.value} />{cell?.under_recheck && <span class="mx-re" aria-hidden="true">↻</span>}{cell?.history_count > 1 && featureOn('provisionHistory') && <span class="mx-hist" aria-hidden="true" title={HC.ui.historyMarkLabel}></span>}</button>
                                  </td>); })}
                            </tr>); })}
                        </tbody>); })}
                    </table>
                    {on && <div class="mx-dim" aria-hidden="true"><span>{fill(C.margin, { n: nDiff, total: provisions.length })}</span></div>}
                  </div>
                </div>)}
              <p class="ds-note mx-foot">{D.grid.foot}</p>
              {data.values && (
                <details class="ds-alt mx-values"><summary>{T.legend.title}</summary>
                  <dl>{data.values.map((v) => <div><dt><Value v={v.key} /></dt><dd>{(book?.values ?? data.values).find((x) => x.key === v.key)?.definition ?? v.definition}</dd></div>)}
                    <div><dt><Value v={null} /></dt><dd>{T.legend.noneDef}</dd></div>
                    <div><dt><span class="mx-v"><span class="mx-re" aria-hidden="true">↻</span>{T.legend.recheck}</span></dt><dd>{T.legend.recheckDef}</dd></div></dl>
                </details>)}
            </div>

            <section class="ds-band ds-band--tint mx-sheet" id="comparison" aria-labelledby="mx-sheet-h">
              <div class="ds-wrap ds-wrap--r">
                <div class="ds-sec-head"><div><p class="ds-key">{D.sheet.key}</p>
                  <h2 id="mx-sheet-h">{on ? fill(D.sheet.titleLaws, { laws: joinNames(chosen.map((l) => headName(l, 40))) }) : chosen.length === 1 ? fill(D.sheet.oneTitle, { law: chosen[0].short_name }) : D.sheet.title}</h2></div>
                  <p>{chosen.length === 1 ? D.sheet.oneIntro : D.sheet.intro}</p></div>
                {chosen.length === 0 && <p class="ds-note">{D.sheet.choose}</p>}
                {chosen.length === 1 && featureOn('stateDuties') && <StateDutiesStrip law={chosen[0].id} />}
                {on && nDiff === 0 && <p class="ds-note">{nNone ? fill(C.notCompared, { n: nNone }) : T.compare.same}</p>}
                {(all ? sheetRows : sheetRows.slice(0, 4)).map((p) => (
                  <article class="mx-dcard">
                    <div class="mx-dcard__p"><p class="ds-key">{themes.find((t) => t.key === p.theme)?.label}</p><h3>{p.label}</h3><p>{p.question}</p></div>
                    <div class="mx-dcard__l" style={`--k:${chosen.length}`}>
                      {chosen.map((l, k) => { const c = cellOf(l.id, p.key); return (
                        <div class="mx-dcard__c">
                          <h4>{on && <span class="ds-num">{LETTERS[k]}</span>}{headName(l, 40)}{isGeneral(l) && <span class="mx-lawchip__g">{D.scope.generalTag}</span>}</h4>
                          <p class="mx-dcard__v"><Value v={c?.value} size={14} /></p>
                          {c?.articles && <p class="mx-art">{c.articles}</p>}
                          {c?.quote ? <Words cell={c} law={l} clamp /> : <p class="mx-dcard__n">{c ? cut(c.note, 260) : T.legend.noneDef}</p>}
                          {c && <button type="button" class="mx-open" onClick={(e) => openCell(l, p, e.currentTarget)}>{D.sheet.read}</button>}
                        </div>); })}
                    </div>
                  </article>))}
                {!all && sheetRows.length > 4 && <button type="button" class="ds-tb mx-more" onClick={() => setAll(true)}>{fill(on ? D.sheet.showAll : D.sheet.showAllOne, { n: sheetRows.length })}</button>}
              </div>
            </section>
          </>
        )}
      </div>

      {open && openLaw && openProv && <CellZoom law={openLaw} provision={openProv} cell={cellOf(openLaw.id, openProv.key)} L={L} onClose={closeCell} />}
    </div>
  );
}
