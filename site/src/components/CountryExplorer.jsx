// Intelligence Hub: the living country database (website and app).
// Reads GET /v1/hub/countries and /v1/hub/countries/:code (api/src/routes/hub.ts). Everything shown was approved by a
// person on the Policy desk and links to its source. Without a connected API, or before anything is published,
// it renders nothing: it never shows invented entries.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import T from '../content/intel-ui.json';
import { apiEnabled, API_BASE } from '../lib/api.js';
import '../styles/country-explorer.css';

const L = T.explorer;
const REGIONS = ['Europe', 'Americas', 'Asia', 'Africa', 'Oceania', 'Global'];
// One hue, light to dark, by number of published entries. 0 = outlined "not yet covered".
const STEPS = [[1, 'ce-s1', '1'], [2, 'ce-s2', '2–3'], [4, 'ce-s3', '4–6'], [7, 'ce-s4', '7+']];
const step = (n) => (n <= 0 ? 'ce-s0' : [...STEPS].reverse().find(([min]) => n >= min)[1]);
const get = async (path) => {
  const res = await fetch(`${API_BASE}${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
};
const fmt = (d) => {
  if (!d) return null;
  const [y, m, day] = d.split('-');
  if (!m) return y;
  return new Date(Date.UTC(+y, +m - 1, +(day || 1))).toLocaleDateString('en-GB', { day: day ? 'numeric' : undefined, month: 'short', year: 'numeric', timeZone: 'UTC' });
};
const topic = (t) => t.replace(/_/g, ' ');

function Instrument({ d }) {
  const dates = [[L.introduced, d.introduced_on], [L.adopted, d.adopted_on], [L.effective, d.effective_on]].filter(([, v]) => v);
  return (
    <article class="ce-doc">
      <div class="ce-doc__top">
        <span class={`ce-stage ce-stage--${d.stage.replace(/\s+/g, '-').toLowerCase()}`}>{d.stage}</span>
        <span class="ce-doc__type">{d.type}{d.binding === true ? ` · ${L.binding}` : d.binding === false ? ` · ${L.nonBinding}` : ''}</span>
      </div>
      <h4 class="ce-doc__title">{d.title}</h4>
      {d.original_title && d.original_title !== d.title && <p class="ce-doc__orig">{d.original_title}</p>}
      {d.authority && <p class="ce-doc__auth">{d.authority}</p>}
      {d.summary && <p class="ce-doc__sum">{d.summary}</p>}
      {!!dates.length && <dl class="ce-dates">{dates.map(([k, v]) => <div><dt>{k}</dt><dd>{fmt(v)}</dd></div>)}</dl>}
      {d.next_milestone && <p class="ce-next"><strong>{L.next}:</strong> {d.next_milestone}{d.next_milestone_on ? ` (${fmt(d.next_milestone_on)})` : ''}</p>}
      {!!d.topics?.length && <div class="ce-topics">{d.topics.map((t) => <span>{topic(t)}</span>)}</div>}
      <details class="ce-more">
        <summary>{L.sources} ({(d.sources?.length || 0) || (d.sourceUrl ? 1 : 0)}){d.timeline?.length > 1 ? ` · ${L.history}` : ''}</summary>
        <ul class="ce-src">{(d.sources?.length ? d.sources : d.sourceUrl ? [{ url: d.sourceUrl, publisher: new URL(d.sourceUrl).hostname, official: true }] : []).map((s) => (
          <li><a href={s.url} target="_blank" rel="noopener noreferrer">{s.publisher}</a>{s.official && <span class="ce-off">{L.official}</span>}</li>
        ))}</ul>
        {d.timeline?.length > 1 && <ol class="ce-time">{d.timeline.map((e) => <li><time datetime={e.at}>{fmt(e.at.slice(0, 10))}</time> {e.to || e.action}{e.note ? `: ${e.note}` : ''}</li>)}</ol>}
        {d.lastVerifiedAt && <p class="ce-verified">{L.verified}: {fmt(d.lastVerifiedAt.slice(0, 10))}</p>}
      </details>
    </article>
  );
}

export default function CountryExplorer({ variant }) {
  const [list, setList] = useState(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('');
  const [show, setShow] = useState('all');
  const [sel, setSel] = useState(null);
  const [detail, setDetail] = useState(null);
  const panel = useRef(null);

  useEffect(() => { if (apiEnabled) get('/v1/hub/countries').then((d) => setList(d.items)).catch(() => setFailed(true)); }, []);
  useEffect(() => {
    if (!sel) return setDetail(null);
    setDetail('loading');
    // On narrow screens the details sit below the map: bring them into view.
    if (panel.current && matchMedia('(max-width: 900px)').matches) requestAnimationFrame(() => panel.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }));
    get(`/v1/hub/countries/${sel}`).then(setDetail).catch(() => setDetail('error'));
  }, [sel]);

  const rows = useMemo(() => (list ?? []).filter((c) => (!region || c.region === region)
    && (!q || c.name.toLowerCase().includes(q.trim().toLowerCase()) || c.code === q.trim().toUpperCase())
    && (show === 'all' || (show === 'binding' && c.binding > 0) || (show === 'progress' && c.in_progress > 0) || (show === 'none' && !c.instruments))), [list, q, region, show]);

  // Nothing published yet (or no API): render nothing rather than an empty map.
  if (!apiEnabled || failed || !list || !list.some((c) => c.instruments > 0)) return null;
  const covered = list.filter((c) => c.instruments > 0).length;
  const total = list.reduce((a, c) => a + c.instruments, 0);
  const current = list.find((c) => c.code === sel);

  return (
    <section class={`ce${variant === 'app' ? ' ce--app' : ''}`} aria-labelledby="ce-title">
      <div class="ce__inner">
        <p class="ce-eyebrow">{L.eyebrow}</p>
        <h2 id="ce-title" class="ce-title">{L.title}</h2>
        <p class="ce-lede">{L.lede}</p>
        <dl class="ce-stats">
          <div><dt>{L.countriesLabel}</dt><dd>{list.length}</dd></div>
          <div><dt>{L.coveredLabel}</dt><dd>{covered}</dd></div>
          <div><dt>{L.instrumentsLabel}</dt><dd>{total}</dd></div>
        </dl>

        <div class="ce-controls">
          <label class="ce-search"><span class="visually-hidden">{L.search}</span>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="9" r="5.5" /><path d="M13.2 13.2 17 17" /></svg>
            <input data-bare type="search" placeholder={L.search} value={q} onInput={(e) => setQ(e.currentTarget.value)} />
          </label>
          <div class="ce-chips" role="group" aria-label={L.allRegions}>
            {['', ...REGIONS].map((r) => <button type="button" class={`ce-chip${region === r ? ' is-on' : ''}`} aria-pressed={region === r} onClick={() => setRegion(r)}>{r ? L.regions[r] : L.allRegions}</button>)}
          </div>
          <div class="ce-chips" role="group" aria-label={L.show}>
            {Object.entries(L.filters).map(([k, v]) => <button type="button" class={`ce-chip${show === k ? ' is-on' : ''}`} aria-pressed={show === k} onClick={() => setShow(k)}>{v}</button>)}
          </div>
        </div>

        <div class="ce-body">
          <div class="ce-map">
            {REGIONS.filter((r) => rows.some((c) => c.region === r)).map((r) => (
              <div class="ce-region">
                <h3 class="ce-region__name">{L.regions[r]}</h3>
                <ul class="ce-tiles">{rows.filter((c) => c.region === r).map((c) => (
                  <li><button type="button" class={`ce-tile ${step(c.instruments)}${sel === c.code ? ' is-sel' : ''}`} aria-pressed={sel === c.code}
                    aria-label={`${c.name}: ${c.instruments ? `${c.instruments} ${L.instrumentsLabel}` : L.legendNone}`} title={`${c.name} · ${c.instruments || L.legendNone}`}
                    onClick={() => setSel(sel === c.code ? null : c.code)}>{c.code}</button></li>
                ))}</ul>
              </div>
            ))}
            <div class="ce-legend" aria-hidden="true">
              <span>{L.legendTitle}</span>
              <i class="ce-tile ce-s0" /><span>{L.legendNone}</span>
              {STEPS.map(([, cls, label]) => <><i class={`ce-tile ${cls}`} /><span>{label}</span></>)}
            </div>
          </div>

          <div ref={panel} class={`ce-panel${sel ? ' is-open' : ''}`} aria-live="polite">
            {!sel ? <p class="ce-pick">{L.pick}</p> : <>
              <div class="ce-panel__head">
                <div><p class="ce-panel__region">{current?.subregion || L.regions[current?.region]}</p><h3 class="ce-panel__name">{current?.name}</h3></div>
                <button type="button" class="ce-close" onClick={() => setSel(null)}>{L.close}</button>
              </div>
              {detail === 'loading' && <p class="ce-pick" role="status">{L.loading}</p>}
              {detail === 'error' && <p class="ce-pick" role="alert">{L.error}</p>}
              {detail && typeof detail === 'object' && (!detail.instruments.length ? <p class="ce-pick">{L.notCovered}</p> :
                <div class="ce-docs">{detail.instruments.map((d) => <Instrument d={d} />)}</div>)}
            </>}
          </div>
        </div>
      </div>
    </section>
  );
}
