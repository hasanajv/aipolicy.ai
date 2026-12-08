// An observatory's trackers (docs/OBSERVATORIES.md §3): tabs, one panel per tracker. A table tracker has search, filters
// (with counts), sort and pages, a details row with every field and its note ("as stated"), and — for the model tracker —
// a side-by-side comparison the reader chooses (≤ 4). Profiles list one entity per card with its items over time; the
// calendar lists conferences soonest first. Nothing is ranked: the sorts are the API's (date, name, title).
import XP from '../../../content/explorer.json';
import { hasNotYet } from '../../explorer/ids.js';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { useGet, dateText, rangeText, num, fill, toCsv, download, plainQuote } from './data.js';
import { API_BASE } from '../../../lib/api.js';
import { RiskRegister } from '../../observatories/RiskRegister.jsx';   // the risk register's category cards (step 2, §29)

/** The reader's view of a tracker lives in the address (?t=<tracker>&q=…&<filter>=…&sort=…&page=…), so it can be shared. */
const readUrl = () => { try { return Object.fromEntries(new URLSearchParams(location.search)); } catch { return {}; } };
function writeUrl(tracker, p) {
  try {
    const u = new URL(location.href);
    u.search = qsOf({ t: tracker, ...Object.fromEntries(Object.entries(p).filter(([k, v]) => !(k === 'page' && v === 1))) });
    history.replaceState(null, '', u.toString());
  } catch { /* not in a browser */ }
}

const qsOf = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
const today = () => new Date().toISOString().slice(0, 10);

/** The item's name: the model as named, or — while a reviewer has not named it — the source's own title. */
const nameOf = (it) => (it.values.source_title && /^Possible model announcement/.test(it.title) ? it.values.source_title : it.values.model ?? it.title);

function StateChip({ it, O }) {
  if (!it.review_state) return null;
  return <span class={`obs-state obs-state--${it.review_state}`}>{O.preview.state[it.review_state] ?? it.review_state}</span>;
}
function Evidence({ code, O }) {
  if (!code) return null;
  return <span class="obs-evidence" title={O.trackers.evidence}>{O.evidenceClasses[code] ?? code}</span>;
}

/** One value of a field, by its kind. */
function Value({ f, it, compact, O }) {
  const v = it.values[f.key];
  const lab = it.labels?.[f.key];
  // A view over Law & Standards (migration 355): the link to the database record exists only once that record is
  // published; until then the record is a candidate in the Law & Standards review (wording DRAFT, content/arms/observatories.json).
  if (f.key === 'ls_url' && (v == null || v === '')) return <span class="obs-none obs-none--candidate">{O?.trackers?.lsCandidate ?? 'Candidate — awaiting review in Law & Standards'}</span>;
  if (v == null || (Array.isArray(v) && !v.length) || v === '') return <span class="obs-none" aria-label="not stated">—</span>;
  if (f.kind === 'date') return <span class="obs-date">{dateText(v)}{f.key === 'date' && it.date_basis === 'repository_created' && <span class="obs-date__basis"> ({O?.trackers?.repositoryCreated ?? 'repository created'})</span>}</span>;
  if (f.kind === 'enum' && v === 'not_found' && it.values.checked) return <span class="obs-tag obs-tag--not-found" title={f.note ?? undefined}>{fill(O?.trackers?.notFoundAsOf ?? 'Not found as of {date}', { date: dateText(it.values.checked).replace(/ ([A-Z][a-z]{2})[a-z]+ /, ' $1 ') })}</span>;
  if (f.kind === 'enum') return <span class={`obs-tag obs-tag--${String(v).replace(/_/g, '-')}`}>{lab ?? v}</span>;
  if (f.kind === 'enum_list') return <span class="obs-tags">{(lab ?? v).slice(0, compact ? 3 : 99).map((x) => <span class="obs-tag">{x}</span>)}{compact && v.length > 3 && <span class="obs-more">+{v.length - 3}</span>}</span>;
  if (f.kind === 'url') return <a href={v} target="_blank" rel="noopener noreferrer" class="obs-ext">{(() => { try { return new URL(v).hostname.replace(/^www\./, ''); } catch { return 'Open'; } })()}</a>;
  if (f.kind === 'list') {
    if (f.key === 'authors') return <span>{v.slice(0, compact ? 3 : 99).join(', ')}{compact && v.length > 3 ? ' et al.' : ''}</span>;
    return <ul class="obs-vlist">{v.slice(0, compact ? 2 : 99).map((x) => <li>{x}</li>)}{compact && v.length > 2 && <li class="obs-more">+{v.length - 2} more</li>}</ul>;
  }
  const text = String(v);
  return <span>{compact && text.length > 160 ? `${text.slice(0, 157)}…` : text}</span>;
}

/** The first cell: the item's title (linked to its source), its source's words where our title is generic, badges. */
function ItemCell({ def, it, O, compare }) {
  const f = def.fields.find((x) => x.key === (def.columns[0]?.key ?? def.columns[0]));
  const href = f?.link ? it.values[f.link] : null;
  const srcTitle = it.values.source_title;
  const generic = srcTitle && /^Possible model announcement/.test(it.title);
  return (
    <div class="obs-item">
      {compare}
      <div class="obs-item__body">
        <p class="obs-item__title">{href ? <a href={href} target="_blank" rel="noopener noreferrer">{generic ? srcTitle : it.values[f.key] ?? it.title}</a> : (it.values[f?.key] ?? it.title)}</p>
        {generic && <p class="obs-item__sub">{it.title}</p>}
        <p class="obs-item__meta">
          {it.badges?.map((b) => <span class="obs-badge" title={def.badges.find((x) => x.label === b)?.note}>{b}{def.badges.find((x) => x.label === b)?.note ? ` — ${def.badges.find((x) => x.label === b).note}` : ''}</span>)}
          <Evidence code={it.evidence_class} O={O} />
          <StateChip it={it} O={O} />
        </p>
      </div>
    </div>
  );
}

function Details({ def, it, O }) {
  return (
    <dl class="obs-details">
      {def.fields.filter((f) => !['source_title', 'abstract', 'abstract_licence', 'quote', 'disclosed'].includes(f.key)).map((f) => (
        <div><dt>{f.label}</dt><dd><Value f={f} it={it} O={O} />{f.note && it.values[f.key] != null && (!Array.isArray(it.values[f.key]) || it.values[f.key].length) && <span class="obs-note-inline">{f.note}</span>}</dd></div>
      ))}
      {it.date_basis === 'repository_created' && <div><dt>Date</dt><dd><span class="obs-note-inline">{O?.trackers?.repositoryCreatedNote}</span></dd></div>}
      {it.date_basis === 'first_source' && <div><dt>Date</dt><dd><span class="obs-note-inline">Date of the first source; the announcement date is set by the reviewer.</span></dd></div>}
    </dl>
  );
}

/** The row's detail drawer: the item, the source's own words, every field with its note, the source links. */
function Drawer({ def, it, O, onClose }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', k);
    document.getElementById('obs-drawer-close')?.focus();
    return () => removeEventListener('keydown', k);
  }, []);
  const quote = it.values.quote ?? it.values.source_title ?? null;
  const src = it.values.source_url ?? it.values.official_url ?? it.values.url ?? null;
  return (
    <div class="obs-drawer" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside class="obs-drawer__panel" data-no-justify role="dialog" aria-modal="true" aria-labelledby="obs-drawer-h">
        <div class="obs-drawer__head">
          <p class="obs-drawer__k">{def.label}</p>
          <button type="button" id="obs-drawer-close" class="obs-drawer__close" onClick={onClose} aria-label="Close">×</button>
        </div>
        <h3 id="obs-drawer-h" class="obs-drawer__title">{nameOf(it)}</h3>
        <p class="obs-item__meta">{it.date && <span class="obs-date">{dateText(it.date)}</span>}{it.badges?.map((b) => <span class="obs-badge">{b}</span>)}<Evidence code={it.evidence_class} O={O} /><StateChip it={it} O={O} /></p>
        {quote && <blockquote class="obs-quote"><span class="obs-quote__label">{O.feed.inWords}</span>“{quote}”</blockquote>}
        {it.values.abstract && <div class="obs-drawer__abstract"><p class="obs-quote__label">{def.fields.find((f) => f.key === 'abstract')?.label}</p><p>{it.values.abstract}</p>
          {it.values.abstract_licence && <p class="obs-small">{it.values.abstract_licence}</p>}</div>}
        <Details def={def} it={it} O={O} />
        {src && <p class="obs-drawer__src"><a href={src} target="_blank" rel="noopener noreferrer" class="obs-ext">{O.trackers.openSource} ↗</a></p>}
        <p class="obs-small">ID {it.id}</p>
      </aside>
    </div>
  );
}

function Compare({ src, def, ids, O, onRemove }) {
  const r = useGet(src, ids.length ? `/trackers/${def.key}/compare?ids=${ids.join(',')}` : null);
  if (!ids.length) return null;
  const items = r.data?.items ?? [];
  return (
    <section class="obs-compare" aria-labelledby={`cmp-${def.key}`}>
      <h4 id={`cmp-${def.key}`} class="obs-h4">{O.trackers.compareTitle}</h4>
      <p class="obs-small">{def.compare.note}</p>
      {r.state === 'loading' && !items.length ? <p class="obs-small">{O.loading}</p> : (
        <div class="obs-table-wrap"><table class="obs-table obs-table--compare">
          <thead><tr><th scope="col"><span class="visually-hidden">Field</span></th>{items.map((it) => <th scope="col">
            <span class="obs-compare__name">{nameOf(it)}</span><button type="button" class="obs-linkbtn" onClick={() => onRemove(it.id)}>{O.trackers.compareRemove}</button></th>)}</tr></thead>
          <tbody>{def.compare.fields.map((k) => { const f = def.fields.find((x) => x.key === k); return f && (
            <tr><th scope="row">{f.label}{f.note && <span class="obs-note-inline">{f.note}</span>}</th>{items.map((it) => <td><Value f={f} it={it} O={O} /></td>)}</tr>); })}</tbody>
        </table></div>
      )}
    </section>
  );
}

// Show what exists first (owner, 2 Dec 2026): a tracker whose rows can be "not yet assessed" opens on "Evidence first"
// (the API's sort=content: Done, Partly, the rest, then the rows not yet assessed, alphabetical within); those rows are
// set apart under a quiet separator and folded after a few. The tracker's own sorts stay in the sort control.
const SF = XP.showFirst;
const firstEmpty = (items) => items.findIndex((x) => x.empty);
function TablePanel({ src, def, O, preview }) {
  const content = hasNotYet(def);
  const defSort = content ? 'content' : def.default_sort;
  const sorts = content ? [{ key: 'content', label: SF.evidenceFirst }, ...def.sorts] : def.sorts;
  const [showEmpty, setShowEmpty] = useState(false);
  const [p, setP] = useState(() => {
    const u = readUrl();
    if (u.t !== def.key) return { q: '', sort: defSort, page: 1 };
    const f = Object.fromEntries(def.filters.filter((x) => u[x.field]).map((x) => [x.field, u[x.field]]));
    return { q: u.q ?? '', sort: sorts.some((s) => s.key === u.sort) ? u.sort : defSort, page: Math.max(1, Number(u.page) || 1), ...f };
  });
  const [qIn, setQIn] = useState(p.q);
  const [busyCsv, setBusyCsv] = useState(false);
  const [copied, setCopied] = useState(false);
  const exportCsv = async () => {
    setBusyCsv(true);
    const all = [];
    for (let page = 1; page <= 50; page++) {
      const x = await src.get(`/trackers/${def.key}?${qsOf({ ...p, page, pageSize: 100 })}`);
      if (!x.data) break;
      all.push(...x.data.items);
      if (all.length >= x.data.total) break;
    }
    download(`aipolicy-${def.observatory ?? 'observatory'}-${def.key}${preview ? '-review-preview' : ''}-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(def, all, preview ? [['review_state', (it) => it.review_state ?? '']] : []));
    setBusyCsv(false);
  };
  const copyLink = async () => { try { await navigator.clipboard.writeText(location.href); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard refused */ } };
  const [open, setOpen] = useState(null);
  const [cmp, setCmp] = useState([]);
  // About 12 rows at first, so the table does not dominate the page; "Show more" opens 25, then 50 rows a page.
  const SIZES = [12, 25, 50];
  const [size, setSize] = useState(() => (SIZES.includes(Number(readUrl().rows)) ? Number(readUrl().rows) : 12));
  useEffect(() => { writeUrl(def.key, { ...p, ...(size !== 12 ? { rows: size } : {}) }); }, [p, size]);
  const path = `/trackers/${def.key}?${qsOf({ ...p, pageSize: size })}`;
  const r = useGet(src, path);
  useEffect(() => { const t = setTimeout(() => setP((x) => (x.q === qIn.trim() || (qIn.trim().length === 1) ? x : { ...x, q: qIn.trim(), page: 1 })), 300); return () => clearTimeout(t); }, [qIn]);
  const d = r.data;
  const cols = def.columns.map((c) => def.fields.find((f) => f.key === (c.key ?? c))).filter(Boolean);
  const filtered = Object.keys(p).some((k) => !['sort', 'page'].includes(k) && p[k]);
  const toggle = (id) => setCmp((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : xs.length >= def.compare.max ? xs : [...xs, id]));
  if (r.state === 'failed') return <p class="obs-small" role="alert">{O.failed}</p>;
  if (r.state === 'ok' && d && d.total === 0 && !filtered) return <p class="obs-empty-line">{O.trackers.empty} <a href="#related">{O.empty.related} →</a></p>;
  return (
    <div class="obs-tracker">
      <div class="obs-controls" role="search">
        <label class="obs-field obs-field--search"><span class="obs-field__label">{O.trackers.search}</span>
          <input type="search" value={qIn} placeholder={O.trackers.searchPlaceholder} onInput={(e) => setQIn(e.currentTarget.value)} /></label>
        {def.filters.map((x) => {
          const opts = d?.facets?.[x.field] ?? [];
          return (
            <label class="obs-field"><span class="obs-field__label">{x.label}</span>
              <select value={p[x.field] ?? ''} onChange={(e) => setP({ ...p, [x.field]: e.currentTarget.value, page: 1 })}>
                <option value="">{O.trackers.all}</option>
                {opts.map((o) => <option value={o.value}>{o.label} ({num(o.n)})</option>)}
                {p[x.field] && !opts.some((o) => o.value === p[x.field]) && <option value={p[x.field]}>{p[x.field]}</option>}
              </select></label>
          );
        })}
        {sorts.length > 1 && <label class="obs-field"><span class="obs-field__label">{O.trackers.sort}</span>
          <select value={p.sort} onChange={(e) => setP({ ...p, sort: e.currentTarget.value, page: 1 })}>{sorts.map((s) => <option value={s.key}>{s.label}</option>)}</select></label>}
        <div class="obs-tools">
          {filtered && <button type="button" class="obs-tool" onClick={() => { setQIn(''); setP({ q: '', sort: p.sort, page: 1 }); }}>{O.trackers.reset}</button>}
          <button type="button" class="obs-tool" onClick={copyLink}>{copied ? O.trackers.copied : O.trackers.share}</button>
          <button type="button" class="obs-tool obs-tool--dark" disabled={busyCsv || !d?.total} onClick={exportCsv}>{busyCsv ? O.loading : O.trackers.csv}</button>
        </div>
      </div>
      {def.open_data && src.mode === 'api' && <p class="obs-small obs-opendata">{O.trackers.openData}: <a href={`${API_BASE}${def.open_data.path}?format=json`}>JSON</a> · <a href={`${API_BASE}${def.open_data.path}?format=csv`}>CSV</a> · <a href={`${API_BASE}${def.open_data.path}?format=datapackage`}>{O.trackers.dataPackage}</a> — {O.trackers.openDataNote}</p>}
      {def.compare && <p class="obs-small obs-compare-hint">{fill(O.trackers.compareHint, { max: def.compare.max })}{cmp.length > 0 && <> · <strong>{cmp.length}</strong> <button type="button" class="obs-linkbtn" onClick={() => setCmp([])}>{O.trackers.compareClear}</button></>}</p>}
      {def.compare && <Compare src={src} def={def} ids={cmp} O={O} onRemove={(id) => setCmp((xs) => xs.filter((x) => x !== id))} />}
      {!d ? <p class="obs-small" aria-busy="true">{O.loading}</p> : (
        <>
          <p class="obs-count" aria-live="polite">{d.total ? fill(O.trackers.showing, { from: num((d.page - 1) * d.pageSize + 1), to: num(Math.min(d.total, d.page * d.pageSize)), total: num(d.total) }) : O.trackers.none}</p>
          {d.items.length > 0 && <div class="obs-table-wrap"><table class={`obs-table obs-table--rows${r.loading ? ' is-loading' : ''}`}>
            <thead><tr>{cols.map((c) => <th scope="col">{c.label}</th>)}<th scope="col"><span class="visually-hidden">{O.trackers.details}</span></th></tr></thead>
            <tbody>
              {d.items.filter((it, i) => !(p.sort === 'content' && it.empty && !showEmpty && i >= firstEmpty(d.items) + 3)).map((it, i) => [
                p.sort === 'content' && i === firstEmpty(d.items) && <tr class="obs-sep"><th scope="rowgroup" colSpan={cols.length + 1}>{fill(SF.notYet, { n: num(d.items.filter((x) => x.empty).length) })}</th></tr>,
                <tr class={`${it.review_state ? `is-${it.review_state}` : ''}${it.empty ? ' is-empty' : ''}`}>
                  {cols.map((c, i) => <td data-label={c.label} class={i === 0 ? 'obs-td-item' : `obs-td-${c.kind}`}>{i === 0 ? <ItemCell def={def} it={it} O={O} compare={def.compare && (
                    <input type="checkbox" class="obs-check" checked={cmp.includes(it.id)} disabled={!cmp.includes(it.id) && cmp.length >= def.compare.max} aria-label={`${O.trackers.compare}: ${nameOf(it)}`} onChange={() => toggle(it.id)} />)} /> : <Value f={c} it={it} compact O={O} />}</td>)}
                  <td class="obs-td-more"><button type="button" class="obs-linkbtn" aria-haspopup="dialog" onClick={() => setOpen(it)}>{O.trackers.details} →</button></td>
                </tr>,
              ])}
            </tbody>
          </table></div>}
          {p.sort === 'content' && d.items.filter((x) => x.empty).length > 3 && <p class="obs-small"><button type="button" class="obs-linkbtn" aria-expanded={showEmpty ? 'true' : 'false'} onClick={() => setShowEmpty(!showEmpty)}>
            {showEmpty ? SF.showFewer : fill(SF.showAll, { n: num(d.items.filter((x) => x.empty).length) })}</button></p>}
          {(d.total > d.pageSize || size > SIZES[0]) && (
            <div class="obs-tablefoot">
              {d.total > d.page * d.pageSize && size < SIZES.at(-1) && <button type="button" class="obs-more-btn" onClick={() => { const next = SIZES[SIZES.indexOf(size) + 1]; setSize(next); setP({ ...p, page: 1 }); }}>
                {fill(O.trackers.showMore, { n: num(Math.min(d.total - d.pageSize, SIZES[SIZES.indexOf(size) + 1] - size)) })}</button>}
              {size > SIZES[0] && <button type="button" class="obs-linkbtn" onClick={() => { setSize(SIZES[0]); setP({ ...p, page: 1 }); }}>{O.trackers.showFewer}</button>}
              {d.total > d.pageSize && <nav class="obs-pager" aria-label="Pages">
                <button type="button" disabled={d.page <= 1} onClick={() => setP({ ...p, page: d.page - 1 })}>← {O.trackers.prev}</button>
                <span>{d.page} / {Math.ceil(d.total / d.pageSize)}</span>
                <button type="button" disabled={d.page * d.pageSize >= d.total} onClick={() => setP({ ...p, page: d.page + 1 })}>{O.trackers.next} →</button>
              </nav>}
            </div>
          )}
        </>
      )}
      {open && <Drawer def={def} it={open} O={O} onClose={() => setOpen(null)} />}
    </div>
  );
}

const identifierHref = (x) => (!x ? null : x.scheme === 'ror' ? `https://ror.org/${x.value}` : x.scheme === 'huggingface:org' ? `https://huggingface.co/${x.value}` : null);

function ProfilesPanel({ src, def, O }) {
  const [p, setP] = useState({ q: '', page: 1 });
  const [qIn, setQIn] = useState('');
  useEffect(() => { const t = setTimeout(() => setP((x) => (x.q === qIn.trim() || qIn.trim().length === 1 ? x : { q: qIn.trim(), page: 1 })), 300); return () => clearTimeout(t); }, [qIn]);
  const r = useGet(src, `/trackers/${def.key}?${qsOf({ ...p, pageSize: 12 })}`);
  const d = r.data;
  const cols = def.columns.map((c) => def.fields.find((f) => f.key === (c.key ?? c))).filter(Boolean);
  if (r.state === 'failed') return <p class="obs-small" role="alert">{O.failed}</p>;
  if (d && d.total === 0 && !p.q) return <p class="obs-empty-line">{O.trackers.empty} <a href="#related">{O.empty.related} →</a></p>;
  return (
    <div class="obs-tracker">
      <div class="obs-controls" role="search"><label class="obs-field obs-field--search"><span class="obs-field__label">{O.trackers.search}</span>
        <input type="search" value={qIn} placeholder={O.trackers.searchPlaceholder} onInput={(e) => setQIn(e.currentTarget.value)} /></label></div>
      {!d ? <p class="obs-small">{O.loading}</p> : (
        <>
          <p class="obs-count">{d.total ? fill(O.trackers.showing, { from: num((d.page - 1) * d.pageSize + 1), to: num(Math.min(d.total, d.page * d.pageSize)), total: num(d.total) }) : O.trackers.none}</p>
          <ul class="obs-profiles" data-no-justify>
            {d.profiles.map((pr) => {
              const idHref = identifierHref(pr.identifier);
              return (
                <li class="obs-profile">
                  <h4 class="obs-profile__name">{pr.name}{pr.country && <span class="obs-profile__country">{pr.country}</span>}</h4>
                  <p class="obs-small">{fill(O.trackers.profileItems, { n: num(pr.items_count), label: d.items_label })}{pr.first && ` · ${fill(O.trackers.profileSpan, { first: dateText(pr.first), latest: dateText(pr.latest) })}`}</p>
                  {idHref && <p class="obs-small"><a href={idHref} target="_blank" rel="noopener noreferrer" class="obs-ext">{pr.identifier.scheme === 'ror' ? `ROR ${pr.identifier.value}` : `huggingface.co/${pr.identifier.value}`}</a></p>}
                  <ol class="obs-profile__items">
                    {pr.items.slice(0, 6).map((it) => <li><span class="obs-date">{dateText(it.date)}</span><span class="obs-profile__item">{nameOf(it)}</span>
                      {cols.filter((c) => c.kind === 'enum').slice(0, 1).map((c) => <Value f={c} it={it} compact />)}<StateChip it={it} O={O} /></li>)}
                    {pr.items.length > 6 && <li class="obs-more">+{pr.items.length - 6}</li>}
                  </ol>
                </li>
              );
            })}
          </ul>
          {d.total > d.pageSize && (
            <nav class="obs-pager" aria-label="Pages">
              <button type="button" disabled={d.page <= 1} onClick={() => setP({ ...p, page: d.page - 1 })}>← {O.trackers.prev}</button>
              <span>{d.page} / {Math.ceil(d.total / d.pageSize)}</span>
              <button type="button" disabled={d.page * d.pageSize >= d.total} onClick={() => setP({ ...p, page: d.page + 1 })}>{O.trackers.next} →</button>
            </nav>
          )}
          <p class="obs-small">{d.note}</p>
        </>
      )}
    </div>
  );
}

/** A linked view: the items are a database's records (owner decision of 1 Dec 2026). Counts and facets only; every count
 *  opens the database with the same filter. */
function LinkPanel({ src, def, O }) {
  const r = useGet(src, `/trackers/${def.key}`);
  const d = r.data;
  const db = def.database ?? d?.database;
  if (r.state === 'failed') return <p class="obs-small" role="alert">{O.failed}</p>;
  if (!d || !db) return <p class="obs-small">{O.loading}</p>;
  const href = (extra = {}) => { const q = new URLSearchParams(Object.entries({ ...(db.params ?? {}), ...extra }).filter(([, v]) => v)).toString(); return `${db.href}${q ? `?${q}` : ''}`; };
  const facetParam = { topics: 'topics', policy_topics: 'topics', type: 'type', open_access: 'open_access' };
  return (
    <div class="obs-linkpanel" data-no-justify>
      <p class="obs-linkpanel__lead"><strong class="obs-linkpanel__n">{num(d.total)}</strong> {fill(O.trackers.linkCount, { db: db.label })}</p>
      <p><a class="obs-more-btn obs-linkpanel__open" href={href()}>{fill(O.trackers.linkOpen, { db: db.label })} →</a></p>
      {Object.entries(d.facets ?? {}).filter(([k, v]) => facetParam[k] && v.length).map(([k, v]) => (
        <div class="obs-linkpanel__facet"><p class="obs-upkeep__k">{def.filters?.find((f) => f.field === k)?.label ?? def.fields?.find((f) => f.key === k)?.label ?? k}</p>
          <ul class="obs-linkpanel__chips">{v.map((x) => <li><a class="obs-chip" href={href({ [facetParam[k]]: x.value })}>{x.label} <span class="obs-chip__n">{num(x.n)}</span></a></li>)}</ul></div>))}
      <p class="obs-small">{O.trackers.linkNote}</p>
    </div>
  );
}

function CalendarPanel({ src, def, O }) {
  const r = useGet(src, `/trackers/${def.key}?pageSize=100`);
  const d = r.data;
  if (r.state === 'failed') return <p class="obs-small" role="alert">{O.failed}</p>;
  if (!d) return <p class="obs-small">{O.loading}</p>;
  if (!d.total) return <p class="obs-empty-line">{O.trackers.empty} <a href="#related">{O.empty.related} →</a></p>;
  const t = today();
  const up = d.items.filter((it) => (it.values.end_date ?? it.date ?? '') >= t), past = d.items.filter((it) => (it.values.end_date ?? it.date ?? '') < t).reverse();
  const row = (it) => {
    const [y, m, dd] = String(it.date ?? '').split('-');
    return (
      <li class={`obs-cal__item${it.review_state ? ` is-${it.review_state}` : ''}`}>
        <div class="obs-cal__date is-dark" aria-hidden="true"><span class="obs-cal__day">{dd ? Number(dd) : '—'}</span><span class="obs-cal__mon">{m ? new Date(`${y}-${m}-01T00:00:00Z`).toLocaleString('en', { month: 'short', timeZone: 'UTC' }) : ''} {y}</span></div>
        <div class="obs-cal__body">
          <p class="obs-item__title"><a href={it.values.official_url} target="_blank" rel="noopener noreferrer">{it.title}</a></p>
          <p class="obs-small"><strong>{rangeText(it.date, it.values.end_date)}</strong>{it.values.location && ` · ${it.values.location}`}{it.values.organiser && ` · ${it.values.organiser}`}</p>
          <blockquote class="obs-quote obs-quote--small"><span class="obs-quote__label">{def.fields.find((f) => f.key === 'quote')?.label}</span> “{plainQuote(it.values.quote)}”</blockquote>
          <p class="obs-item__meta"><Evidence code={it.evidence_class} O={O} /><StateChip it={it} O={O} /></p>
        </div>
      </li>
    );
  };
  return (
    <div class="obs-cal">
      {up.length > 0 && <><h4 class="obs-h4">{O.trackers.upcoming}</h4><ol class="obs-cal__list">{up.map(row)}</ol></>}
      {past.length > 0 && <><h4 class="obs-h4">{O.trackers.past}</h4><ol class="obs-cal__list obs-cal__list--past">{past.map(row)}</ol></>}
    </div>
  );
}

export function TrackersSection({ src, overview, O, preview }) {
  const trackers = overview?.trackers ?? [];
  const [tab, setTab] = useState(() => {
    const h = readUrl().t; return trackers.some((t) => t.key === h) ? h : trackers[0]?.key;
  });
  const cur = useMemo(() => trackers.find((t) => t.key === tab) ?? trackers[0], [tab, trackers]);
  if (!trackers.length) return null;
  const onKey = (e, i) => {
    if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
    const n = trackers[(i + (e.key === 'ArrowRight' ? 1 : trackers.length - 1)) % trackers.length];
    setTab(n.key);
    document.getElementById(`obs-tab-${n.key}`)?.focus();
  };
  return (
    <div class="obs-trackers">
      <div class="obs-tabs" role="tablist" aria-label={O.trackers.title}>
        {trackers.map((t, i) => <button type="button" role="tab" id={`obs-tab-${t.key}`} aria-selected={t.key === cur.key} aria-controls={`obs-panel-${t.key}`} tabindex={t.key === cur.key ? 0 : -1}
          class="obs-tab" onClick={() => { setTab(t.key); writeUrl(t.key, {}); }} onKeyDown={(e) => onKey(e, i)}>{t.label}{t.items != null && <span class="obs-tab__n">{num(t.items)}</span>}</button>)}
      </div>
      <div class="obs-panel" role="tabpanel" id={`obs-panel-${cur.key}`} aria-labelledby={`obs-tab-${cur.key}`}>
        <p class="obs-panel__desc">{cur.description.replace(/^DRAFT — /, '')}</p>
        {cur.notes.length > 0 && <ul class="obs-panel__notes">{cur.notes.map((n) => <li>{n.replace(/^DRAFT — /, '')}</li>)}</ul>}
        {(cur.upkeep || cur.inclusion?.length > 0) && (
          <details class="obs-upkeep">
            <summary>{O.trackers.upkeep}{cur.upkeep && <span class="obs-upkeep__path">{O.trackers.upkeepPath?.[cur.upkeep.path] ?? cur.upkeep.path}</span>}
              {overview.collection?.last_successful && <span class="obs-upkeep__last">{O.status.collection}: {dateText(overview.collection.last_successful.slice(0, 10))}</span>}</summary>
            {cur.inclusion?.length > 0 && <><p class="obs-upkeep__k">{O.trackers.inclusion}</p><ul>{cur.inclusion.map((x) => <li>{x.replace(/^DRAFT — /, '')}</li>)}</ul></>}
            {cur.upkeep && <dl class="obs-upkeep__dl">
              <div><dt>{O.trackers.upkeep}</dt><dd>{fill(O.trackers.load, { items: cur.upkeep.load.items, minutes: num(cur.upkeep.load.minutes) })}</dd></div>
              <div><dt>{O.trackers.onBreak}</dt><dd>{cur.upkeep.onBreak}</dd></div>
              <div><dt>{O.trackers.maintainer}</dt><dd>{cur.upkeep.maintainer}</dd></div>
            </dl>}
          </details>
        )}
        {cur.display === 'risk_register' && <RiskRegister key={`rr-${cur.key}`} src={src} def={cur} O={O} />}
        {cur.view === 'link' ? <LinkPanel key={cur.key} src={src} def={cur} O={O} /> : cur.view === 'profiles' ? <ProfilesPanel key={cur.key} src={src} def={cur} O={O} /> : cur.view === 'calendar' ? <CalendarPanel key={cur.key} src={src} def={cur} O={O} /> : <TablePanel key={cur.key} src={src} def={{ ...cur, observatory: overview.key }} O={O} preview={preview} />}
      </div>
    </div>
  );
}
